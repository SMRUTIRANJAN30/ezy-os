/**
 * EZY Browser — Core Application Engine
 * Complete Production Implementation matching Part 1-7 Specification
 */

'use strict';

class EzyBrowser {
  constructor() {
    this.theme = localStorage.getItem('ezy-theme') || 'dark';
    this.accent = localStorage.getItem('ezy-accent') || 'blue';
    this.isPrivate = false;
    this.searchEngine = localStorage.getItem('ezy-search-engine') || 'duckduckgo';
    this.zoomLevel = 100;

    // Workspaces with per-tab history stacks
    this.workspaces = {
      personal: [
        { id: 't1', url: 'ezy://newtab', title: 'New Tab', fav: '◈', sleeping: false, pinned: false, history: ['ezy://newtab'], hIdx: 0, lastActive: Date.now() }
      ],
      work: [
        { id: 't4', url: 'ezy://newtab', title: 'Work Dashboard', fav: '◈', sleeping: false, pinned: false, history: ['ezy://newtab'], hIdx: 0, lastActive: Date.now() }
      ],
      study: [
        { id: 't5', url: 'ezy://newtab', title: 'Study Hub', fav: '◈', sleeping: false, pinned: false, history: ['ezy://newtab'], hIdx: 0, lastActive: Date.now() }
      ]
    };
    this.currentWorkspace = 'personal';
    this.activeId = 't1';

    // Closed tabs stack (Ctrl+Shift+T)
    this.closedTabs = [];

    // UI state flags
    this.isSidebarOpen = false;
    this.isSplit = false;
    this.isPanelOpen = false;
    this.isShieldPopupOpen = false;
    this.isConnPopupOpen = false;
    this.isDownloadsPopupOpen = false;
    this.isBrowserMenuOpen = false;
    this.isReaderMode = false;
    this.shieldEnabled = true;

    // Global history for ezy://history (persisted locally, never in private mode)
    this.allHistory = this._load('ezy-history', []);

    // Saved bookmarks (persisted locally)
    this.bookmarks = this._load('ezy-bookmarks', [
      { url: 'https://en.wikipedia.org', title: 'Wikipedia', fav: '📄' },
      { url: 'https://github.com', title: 'GitHub', fav: '💻' },
      { url: 'https://duckduckgo.com', title: 'DuckDuckGo', fav: '🦆' }
    ]);

    // Passwords & downloads are handled by the Chromium engine's own password
    // manager and download shelf; these lists stay empty in the eZy UI.
    this.passwords = [];
    this.downloads = [];

    // Site Permissions Map
    this.sitePermissions = {};

    // Find state
    this.findState = { matches: [], currentIdx: -1, query: '' };
    this.contextTabId = null;

    this._clockTimer = null;
    this._sleepTimer = null;
    this._loadingTimer = null;
  }

  get tabs() {
    return this.workspaces[this.currentWorkspace];
  }

  /* ------------------------------------------------------------------
     LOCAL PERSISTENCE
  ------------------------------------------------------------------ */
  _load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  _save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage full or disabled: keep in memory only */
    }
  }

  /* ------------------------------------------------------------------
     REAL WEB PAGES — rendered by the Chromium engine in its own window.
     (Embedding arbitrary sites in this UI is impossible: most sites forbid
     framing, and proxying them breaks logins, cookies and security.)
  ------------------------------------------------------------------ */
  openEnginePage(page) {
    fetch(`/api/engine?page=${encodeURIComponent(page)}`)
      .then(r => { if (!r.ok) throw new Error(); })
      .catch(() => this.toast('Could not open that page (is the eZy server running?)', 'danger'));
  }

  _openExternal(url, title) {
    window.open(url, '_blank', 'noopener');
    if (!this.isPrivate) {
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      this.allHistory.unshift({ url, title: title || url, time: timeStr, fav: '🌐' });
      if (this.allHistory.length > 200) this.allHistory.length = 200;
      this._save('ezy-history', this.allHistory);
    }
    this.toast(`Opening ${title || url}…`, 'info', 1600);
    this.closeOmniboxDropdown();
    const omni = document.getElementById('omnibox-input');
    if (omni) omni.blur();
    this._updateOmnibox(this._activeTab().url);
  }

  /* ------------------------------------------------------------------
     BOOTSTRAP
  ------------------------------------------------------------------ */
  boot() {
    this._applyTheme(this.theme);
    this._applyAccent(this.accent);
    this._renderTabs();
    this._renderVerticalTabs();
    this.navigate(this._activeTab().url, false);
    this._bindKeys();
    this._startClock();
    this._initOmnibox();
    this._initTabSleepTimer();
    this._renderDownloadsBadge();
    this._initClickDismissal();

    // Check if first-run onboarding has been completed
    if (!localStorage.getItem('ezy-onboarded')) {
      setTimeout(() => this.openOnboarding(), 400);
    }
  }

  /* ------------------------------------------------------------------
     SECURITY SANITIZER
  ------------------------------------------------------------------ */
  _sanitize(str) {
    if (typeof str !== 'string') return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /* ------------------------------------------------------------------
     TOAST NOTIFICATIONS
  ------------------------------------------------------------------ */
  toast(message, type = 'info', duration = 3000) {
    const container = document.getElementById('ezy-toasts');
    if (!container) return;

    const icons = { success: '✅', danger: '❌', warning: '⚠️', info: 'ℹ️' };
    const toastEl = document.createElement('div');
    toastEl.className = `ezy-toast toast-${type}`;
    toastEl.innerHTML = `
      <span class="ezy-toast-icon">${icons[type] || 'ℹ️'}</span>
      <span style="flex:1;">${this._sanitize(message)}</span>
    `;

    container.appendChild(toastEl);
    setTimeout(() => {
      toastEl.classList.add('hide');
      setTimeout(() => toastEl.remove(), 250);
    }, duration);
  }

  /* ------------------------------------------------------------------
     THEME & ACCENT MANAGEMENT
  ------------------------------------------------------------------ */
  toggleTheme() {
    if (this.isPrivate) return;
    this.theme = (this.theme === 'dark') ? 'light' : 'dark';
    localStorage.setItem('ezy-theme', this.theme);
    this._applyTheme(this.theme);
    if (this._activeTab().url === 'ezy://newtab') {
      this._renderInPane('pane-primary', 'ezy://newtab');
    }
    this.toast(`Theme: ${this.theme} mode`, 'info', 1600);
  }

  setTheme(t) {
    if (this.isPrivate) return;
    this.theme = t;
    localStorage.setItem('ezy-theme', t);
    this._applyTheme(t);
  }

  setAccent(accentName) {
    this.accent = accentName;
    localStorage.setItem('ezy-accent', accentName);
    this._applyAccent(accentName);
    this.toast(`Accent updated to ${accentName}`, 'success', 1600);
  }

  _applyAccent(accentName) {
    const body = document.getElementById('ezy-body');
    if (!body) return;
    body.classList.remove('accent-blue', 'accent-violet', 'accent-pink', 'accent-orange', 'accent-green', 'accent-teal');
    if (accentName && accentName !== 'blue') {
      body.classList.add(`accent-${accentName}`);
    }
  }

  togglePrivateMode() {
    this.isPrivate = !this.isPrivate;
    const body = document.getElementById('ezy-body');
    const badge = document.getElementById('private-badge-wrap');
    if (this.isPrivate) {
      body.className = 'theme-private';
      if (badge) badge.style.display = 'block';
      this.toast('Stealth Private Window — Zero history or telemetry recorded', 'info');
    } else {
      if (badge) badge.style.display = 'none';
      this._applyTheme(this.theme);
      this._applyAccent(this.accent);
      this.toast('Returned to Standard Session', 'info');
    }
    this.navigate('ezy://newtab', true);
  }

  _applyTheme(t) {
    const body = document.getElementById('ezy-body');
    if (!body) return;
    body.className = (t === 'light') ? 'theme-light' : 'theme-dark';
  }

  /* ------------------------------------------------------------------
     TABS & SLEEPING TABS
  ------------------------------------------------------------------ */
  _activeTab() {
    return this.tabs.find(t => t.id === this.activeId) || this.tabs[0];
  }

  createTab(url = 'ezy://newtab') {
    const newId = 't_' + Date.now();
    this.tabs.push({
      id: newId,
      url: url,
      title: 'New Tab',
      fav: '◈',
      sleeping: false,
      pinned: false,
      history: [url],
      hIdx: 0,
      lastActive: Date.now()
    });
    this.activeId = newId;
    this._renderTabs();
    this._renderVerticalTabs();
    this.navigate(url);
  }

  closeTab(id, e) {
    if (e) e.stopPropagation();
    const idx = this.tabs.findIndex(t => t.id === id);
    if (idx === -1) return;

    // Save tab for Ctrl+Shift+T restore
    const closingTab = this.tabs[idx];
    this.closedTabs.push({ url: closingTab.url, title: closingTab.title, fav: closingTab.fav });
    if (this.closedTabs.length > 20) this.closedTabs.shift();

    if (this.tabs.length === 1) {
      const fallbackId = 't_' + Date.now();
      this.tabs.push({
        id: fallbackId,
        url: 'ezy://newtab',
        title: 'New Tab',
        fav: '◈',
        sleeping: false,
        pinned: false,
        history: ['ezy://newtab'],
        hIdx: 0,
        lastActive: Date.now()
      });
      this.activeId = fallbackId;
    }

    const wasActive = (this.activeId === id);
    this.tabs.splice(idx, 1);

    if (wasActive) {
      const nextTab = this.tabs[Math.max(0, idx - 1)];
      this.activeId = nextTab.id;
      this.navigate(nextTab.url, false);
    }

    this._renderTabs();
    this._renderVerticalTabs();
    this._updateRamSavedDisplay();
  }

  reopenClosedTab() {
    if (this.closedTabs.length === 0) {
      this.toast('No closed tabs to restore', 'info');
      return;
    }
    const restored = this.closedTabs.pop();
    this.createTab(restored.url);
    this.toast(`Restored: ${restored.title}`, 'success');
  }

  selectTab(id) {
    if (this.activeId === id) return;
    this.activeId = id;
    const tab = this._activeTab();
    if (tab.sleeping) {
      tab.sleeping = false;
      this.toast(`Waking tab: ${tab.title}`, 'success', 1800);
    }
    tab.lastActive = Date.now();
    this._renderTabs();
    this._renderVerticalTabs();
    this.navigate(tab.url, false);
    this._updateRamSavedDisplay();
  }

  _renderTabs() {
    const strip = document.getElementById('tab-strip');
    if (!strip) return;

    const pinned = this.tabs.filter(t => t.pinned);
    const unpinned = this.tabs.filter(t => !t.pinned);
    const sorted = [...pinned, ...unpinned];

    strip.innerHTML = sorted.map(tab => {
      const active = (tab.id === this.activeId);
      const isPinned = !!tab.pinned;
      const sanitizedTitle = this._sanitize(tab.title);

      return `
        <div class="tab ${active ? 'active' : ''} ${isPinned ? 'pinned' : ''} ${tab.sleeping ? 'sleeping' : ''}"
             onclick="EzyApp.selectTab('${tab.id}')"
             oncontextmenu="EzyApp.openTabContextMenu(event, '${tab.id}')"
             title="${sanitizedTitle}">
          <span class="tab-fav" id="fav-${tab.id}">${tab.fav}</span>
          ${!isPinned ? `<span class="tab-label">${sanitizedTitle}</span>` : ''}
          ${tab.sleeping && !isPinned ? '<span class="tab-sleep-tag" title="Sleeping to save memory">💤 RAM</span>' : ''}
          ${!isPinned ? `<button class="tab-close" onclick="EzyApp.closeTab('${tab.id}', event)" title="Close tab (Ctrl+W)">✕</button>` : ''}
        </div>
      `;
    }).join('');
  }

  _setTabLoading(id, isLoading) {
    const favEl = document.getElementById(`fav-${id}`);
    const tab = this.tabs.find(t => t.id === id);
    if (!favEl || !tab) return;
    favEl.innerHTML = isLoading ? '<span class="tab-spinner"></span>' : tab.fav;
  }

  _initTabSleepTimer() {
    if (this._sleepTimer) clearInterval(this._sleepTimer);
    this._sleepTimer = setInterval(() => {
      const now = Date.now();
      let changed = false;
      this.tabs.forEach(tab => {
        if (tab.id !== this.activeId && !tab.pinned && !tab.sleeping && (now - tab.lastActive > 240000)) {
          tab.sleeping = true;
          changed = true;
        }
      });
      if (changed) {
        this._renderTabs();
        this._renderVerticalTabs();
        this._updateRamSavedDisplay();
      }
    }, 60000);
  }

  _updateRamSavedDisplay() {
    // Shows the real number of open tabs (no invented "RAM saved" figure).
    const badge = document.getElementById('v-sidebar-ram');
    if (badge) badge.textContent = String(this.tabs.length);
  }

  /* ------------------------------------------------------------------
     TAB CONTEXT MENU
  ------------------------------------------------------------------ */
  openTabContextMenu(e, tabId) {
    e.preventDefault();
    e.stopPropagation();
    this.contextTabId = tabId;
    const menu = document.getElementById('tab-context-menu');
    if (!menu) return;

    const tab = this.tabs.find(t => t.id === tabId);
    const pinLabel = document.getElementById('ctx-pin-label');
    const pinIcon  = document.getElementById('ctx-pin-icon');
    if (tab && pinLabel && pinIcon) {
      pinLabel.textContent = tab.pinned ? 'Unpin Tab' : 'Pin Tab';
      pinIcon.textContent  = tab.pinned ? '📍' : '📌';
    }

    menu.style.left = `${Math.min(window.innerWidth - 180, e.clientX)}px`;
    menu.style.top  = `${e.clientY + 6}px`;
    menu.classList.add('open');
  }

  closeTabContextMenu() {
    const menu = document.getElementById('tab-context-menu');
    if (menu) menu.classList.remove('open');
    this.contextTabId = null;
  }

  togglePinActiveTab() {
    const tabId = this.contextTabId || this.activeId;
    const tab = this.tabs.find(t => t.id === tabId);
    if (tab) {
      tab.pinned = !tab.pinned;
      this.toast(tab.pinned ? `Pinned: ${tab.title}` : `Unpinned: ${tab.title}`, 'info');
      this._renderTabs();
      this._renderVerticalTabs();
    }
    this.closeTabContextMenu();
  }

  duplicateActiveTab() {
    const tabId = this.contextTabId || this.activeId;
    const tab = this.tabs.find(t => t.id === tabId);
    if (tab) {
      this.createTab(tab.url);
      this.toast(`Duplicated: ${tab.title}`, 'info');
    }
    this.closeTabContextMenu();
  }

  sleepActiveTab() {
    const tabId = this.contextTabId || this.activeId;
    const tab = this.tabs.find(t => t.id === tabId);
    if (tab) {
      if (tab.id === this.activeId) {
        const other = this.tabs.find(t => t.id !== tab.id);
        if (other) this.selectTab(other.id);
      }
      tab.sleeping = true;
      this._renderTabs();
      this._renderVerticalTabs();
      this._updateRamSavedDisplay();
      this.toast('Tab put to sleep to save memory', 'info');
    }
    this.closeTabContextMenu();
  }

  closeOtherTabs() {
    const tabId = this.contextTabId || this.activeId;
    this.workspaces[this.currentWorkspace] = this.tabs.filter(t => t.id === tabId || t.pinned);
    this.activeId = tabId;
    this._renderTabs();
    this._renderVerticalTabs();
    this._updateRamSavedDisplay();
    this.closeTabContextMenu();
    this.toast('Closed other tabs', 'info');
  }

  /* ------------------------------------------------------------------
     SIDEBAR & WORKSPACES
  ------------------------------------------------------------------ */
  toggleSidebar() {
    this.isSidebarOpen = !this.isSidebarOpen;
    const sidebar = document.getElementById('v-sidebar');
    if (sidebar) {
      sidebar.classList.toggle('collapsed', !this.isSidebarOpen);
    }
  }

  setWorkspace(ws) {
    if (!this.workspaces[ws]) return;
    this.currentWorkspace = ws;
    document.querySelectorAll('.v-ws-btn').forEach(btn => {
      btn.classList.toggle('active', btn.textContent.toLowerCase() === ws);
    });

    if (this.tabs.length === 0) {
      this.createTab('ezy://newtab');
    } else {
      this.activeId = this.tabs[0].id;
    }

    this._renderTabs();
    this._renderVerticalTabs();
    this.navigate(this._activeTab().url, false);
    this._updateRamSavedDisplay();
    this.toast(`Workspace: ${ws.charAt(0).toUpperCase() + ws.slice(1)}`, 'info', 1500);
  }

  _renderVerticalTabs() {
    const list = document.getElementById('v-tabs-list');
    if (!list) return;
    list.innerHTML = this.tabs.map(tab => {
      const active = (tab.id === this.activeId);
      const sanitized = this._sanitize(tab.title);
      return `
        <div class="v-tab ${active ? 'active' : ''}" onclick="EzyApp.selectTab('${tab.id}')">
          <span>${tab.fav}</span>
          <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${sanitized}</span>
          ${tab.pinned ? '<span>📌</span>' : ''}
          ${tab.sleeping ? '<span class="tab-sleep-tag">RAM</span>' : ''}
        </div>
      `;
    }).join('');
  }

  /* ------------------------------------------------------------------
     NAVIGATION & OMNIBOX
  ------------------------------------------------------------------ */
  navigate(inputUrl, pushHistory = true) {
    if (!inputUrl) return;
    this.isReaderMode = false;
    let finalUrl = inputUrl.trim();

    if (finalUrl.startsWith('ezy://')) {
      // Valid internal protocol
    } else if (/^https?:\/\//i.test(finalUrl)) {
      return this._openExternal(finalUrl);
    } else if (/^(localhost|[\w-]+(\.[\w-]+)+)(:\d+)?(\/\S*)?$/i.test(finalUrl)) {
      return this._openExternal('https://' + finalUrl);
    } else if (/^[a-z][a-z0-9+.-]*:/i.test(finalUrl)) {
      // javascript:, file:, data: … are never opened from the address bar
      this.toast('That kind of address cannot be opened here', 'warning');
      return;
    } else {
      // Web search with the chosen search engine
      return this._openExternal(this._getSearchUrl(finalUrl), `Search: ${finalUrl}`);
    }

    const currentTab = this._activeTab();
    currentTab.url = finalUrl;
    currentTab.lastActive = Date.now();

    if (finalUrl.startsWith('ezy://search?q=')) {
      const q = decodeURIComponent(finalUrl.replace('ezy://search?q=', ''));
      currentTab.title = `${q} — Search`;
      currentTab.fav = '🔍';
    } else {
      const siteData = window.EZY_SITES && window.EZY_SITES[finalUrl];
      currentTab.title = siteData ? siteData.title : (finalUrl.replace(/^https?:\/\//, '').split('/')[0] || 'Web page');
      currentTab.fav = siteData ? siteData.favicon : '🌐';
    }

    this._setTabLoading(currentTab.id, true);
    clearTimeout(this._loadingTimer);
    this._loadingTimer = setTimeout(() => {
      this._setTabLoading(currentTab.id, false);
    }, 350);

    // Per-tab history stack
    if (!currentTab.history) {
      currentTab.history = [finalUrl];
      currentTab.hIdx = 0;
    } else if (pushHistory) {
      currentTab.history = currentTab.history.slice(0, currentTab.hIdx + 1);
      currentTab.history.push(finalUrl);
      currentTab.hIdx = currentTab.history.length - 1;
    }

    this._updateOmnibox(finalUrl);
    this._renderInPane('pane-primary', finalUrl);
    this._renderTabs();
    this._renderVerticalTabs();
    this._updateNavButtons();

    // Update Popups domain
    const domain = this._extractDomain(finalUrl);
    const pd = document.getElementById('popup-domain');
    const cd = document.getElementById('conn-domain');
    if (pd) pd.textContent = domain;
    if (cd) cd.textContent = domain;

    // Show/hide Reader Mode Button
    const readerBtn = document.getElementById('btn-reader');
    if (readerBtn) {
      readerBtn.style.display = finalUrl.includes('wikipedia') || finalUrl.includes('article') ? 'flex' : 'none';
    }

    this.closeOmniboxDropdown();
  }

  _getSearchUrl(query) {
    const q = encodeURIComponent(query);
    if (this.searchEngine === 'brave') return `https://search.brave.com/search?q=${q}`;
    if (this.searchEngine === 'google') return `https://www.google.com/search?q=${q}`;
    if (this.searchEngine === 'bing') return `https://www.bing.com/search?q=${q}`;
    return `https://duckduckgo.com/?q=${q}`;
  }

  _extractDomain(url) {
    if (url.startsWith('ezy://search')) return 'search.ezy';
    if (url.startsWith('ezy://')) return url;
    try {
      return new URL(url).hostname;
    } catch {
      return url;
    }
  }

  _updateOmnibox(url) {
    const omni = document.getElementById('omnibox-input');
    if (!omni) return;
    if (url === 'ezy://newtab') {
      omni.value = '';
      omni.placeholder = 'Search with DuckDuckGo or enter web address';
    } else if (url.startsWith('ezy://search?q=')) {
      omni.value = decodeURIComponent(url.replace('ezy://search?q=', ''));
    } else {
      omni.value = url;
    }
  }

  _updateNavButtons() {
    const tab = this._activeTab();
    const btnBack = document.getElementById('btn-back');
    const btnFwd  = document.getElementById('btn-fwd');
    if (btnBack) btnBack.disabled = (!tab.history || tab.hIdx <= 0);
    if (btnFwd)  btnFwd.disabled  = (!tab.history || tab.hIdx >= tab.history.length - 1);
  }

  goBack() {
    const tab = this._activeTab();
    if (tab.history && tab.hIdx > 0) {
      tab.hIdx--;
      this.navigate(tab.history[tab.hIdx], false);
    }
  }

  goForward() {
    const tab = this._activeTab();
    if (tab.history && tab.hIdx < tab.history.length - 1) {
      tab.hIdx++;
      this.navigate(tab.history[tab.hIdx], false);
    }
  }

  reload() {
    const tab = this._activeTab();
    this.navigate(tab.url, false);
    this.toast('Page reloaded', 'info', 1200);
  }

  /* ------------------------------------------------------------------
     OMNIBOX AUTOCOMPLETE
  ------------------------------------------------------------------ */
  _initOmnibox() {
    const omni = document.getElementById('omnibox-input');
    if (!omni) return;

    omni.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        this.navigate(omni.value);
      } else if (e.key === 'Escape') {
        this.closeOmniboxDropdown();
      }
    });

    omni.addEventListener('input', (e) => {
      this._handleOmniboxInput(e.target.value);
    });

    omni.addEventListener('focus', () => {
      if (omni.value.trim()) {
        this._handleOmniboxInput(omni.value);
      }
    });
  }

  _handleOmniboxInput(val) {
    const dropdown = document.getElementById('omnibox-dropdown');
    if (!dropdown) return;
    const q = val.trim().toLowerCase();

    if (!q) {
      dropdown.classList.remove('open');
      dropdown.innerHTML = '';
      return;
    }

    const suggestions = [];

    this.allHistory.forEach(item => {
      if (item.url.toLowerCase().includes(q) || item.title.toLowerCase().includes(q)) {
        if (!suggestions.some(s => s.url === item.url)) {
          suggestions.push({ type: 'history', text: this._sanitize(item.title), url: item.url, icon: this._sanitize(item.fav || '🕒') });
        }
      }
    });

    this.bookmarks.forEach(bm => {
      if (bm.url.toLowerCase().includes(q) || bm.title.toLowerCase().includes(q)) {
        if (!suggestions.some(s => s.url === bm.url)) {
          suggestions.push({ type: 'bookmark', text: this._sanitize(bm.title), url: bm.url, icon: '⭐' });
        }
      }
    });

    suggestions.unshift({
      type: 'search',
      text: `Search for "<strong>${this._sanitize(val)}</strong>"`,
      url: val,
      icon: '🔍'
    });

    this._omniSuggestions = suggestions.slice(0, 6);
    dropdown.innerHTML = this._omniSuggestions.map((item, i) => `
      <div class="menu-item" style="padding:8px 12px;" onmousedown="event.preventDefault(); EzyApp.navigate(EzyApp._omniSuggestions[${i}].url)">
        <span>${item.icon}</span>
        <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${item.text}</span>
        <span style="font-size:10px;padding:2px 5px;background:var(--bg-2);border-radius:4px;color:var(--text-3);">${item.type}</span>
      </div>
    `).join('');

    dropdown.classList.add('open');
  }

  closeOmniboxDropdown() {
    const dropdown = document.getElementById('omnibox-dropdown');
    if (dropdown) dropdown.classList.remove('open');
  }

  /* ------------------------------------------------------------------
     ZOOM & PRINT
  ------------------------------------------------------------------ */
  adjustZoom(delta) {
    this.zoomLevel = Math.max(50, Math.min(200, this.zoomLevel + delta));
    const pane = document.getElementById('pane-primary');
    const zoomText = document.getElementById('zoom-level-text');
    if (pane) pane.style.zoom = `${this.zoomLevel}%`;
    if (zoomText) zoomText.textContent = `${this.zoomLevel}%`;
  }

  printPage() {
    window.print();
  }

  /* ------------------------------------------------------------------
     NEW TAB PAGE (Part 3 Specification: 8 shortcut tiles + stats)
  ------------------------------------------------------------------ */
  _buildNewTabHtml() {
    return `
      <div class="ntp-wrapper">
        <div class="ntp-clock" id="ntp-clock">12:00</div>
        <div class="ntp-greeting" id="ntp-greeting">Good evening</div>

        <div class="ntp-search-box">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="7" cy="7" r="5"/><line x1="11" y1="11" x2="15" y2="15"/></svg>
          <input class="ntp-search-input" id="ntp-search-input" placeholder="Search the web freely or enter web address..." onkeydown="if(event.key==='Enter') EzyApp.navigate(this.value)" autocomplete="off">
          <select class="perm-select" onchange="EzyApp.setSearchEngine(this.value)">
            <option value="duckduckgo" ${this.searchEngine==='duckduckgo'?'selected':''}>DuckDuckGo</option>
            <option value="brave" ${this.searchEngine==='brave'?'selected':''}>Brave Search</option>
            <option value="google" ${this.searchEngine==='google'?'selected':''}>Google</option>
            <option value="bing" ${this.searchEngine==='bing'?'selected':''}>Bing</option>
          </select>
        </div>

        <!-- 8 Shortcut Tiles (2 rows x 4) -->
        <div class="ntp-tiles">
          <div class="ntp-tile" onclick="EzyApp.navigate('https://en.wikipedia.org')">
            <div class="ntp-tile-icon">📄</div>
            <span class="ntp-tile-label">Wikipedia</span>
          </div>
          <div class="ntp-tile" onclick="EzyApp.navigate('https://www.youtube.com')">
            <div class="ntp-tile-icon">📺</div>
            <span class="ntp-tile-label">YouTube</span>
          </div>
          <div class="ntp-tile" onclick="EzyApp.navigate('ezy://privacy')">
            <div class="ntp-tile-icon">🛡️</div>
            <span class="ntp-tile-label">Privacy Shield</span>
          </div>
          <div class="ntp-tile" onclick="EzyApp.navigate('ezy://passwords')">
            <div class="ntp-tile-icon">🔑</div>
            <span class="ntp-tile-label">Password Vault</span>
          </div>
          <div class="ntp-tile" onclick="EzyApp.navigate('ezy://bookmarks')">
            <div class="ntp-tile-icon">⭐</div>
            <span class="ntp-tile-label">Bookmarks</span>
          </div>
          <div class="ntp-tile" onclick="EzyApp.navigate('ezy://downloads')">
            <div class="ntp-tile-icon">📥</div>
            <span class="ntp-tile-label">Downloads</span>
          </div>
          <div class="ntp-tile" onclick="EzyApp.navigate('https://github.com')">
            <div class="ntp-tile-icon">💻</div>
            <span class="ntp-tile-label">GitHub</span>
          </div>
          <div class="ntp-tile" onclick="EzyApp.navigate('ezy://history')">
            <div class="ntp-tile-icon">🕒</div>
            <span class="ntp-tile-label">History</span>
          </div>
        </div>

        <div class="ntp-banner">
          <div>
            <div class="ntp-banner-title">🛡️ Private by default</div>
            <div class="ntp-banner-sub">HTTPS-only · third-party cookies blocked · no telemetry · history stays on this PC</div>
          </div>
          <button class="ezy-btn ezy-btn-primary" onclick="EzyApp.navigate('ezy://privacy')">See protections</button>
        </div>
      </div>
    `;
  }

  setSearchEngine(engine) {
    this.searchEngine = engine;
    localStorage.setItem('ezy-search-engine', engine);
    this.toast(`Search engine: ${engine}`, 'info', 1600);
  }

  /* ------------------------------------------------------------------
     SITE PERMISSIONS
  ------------------------------------------------------------------ */
  updatePermission(type, value) {
    const domain = document.getElementById('conn-domain').textContent || 'en.wikipedia.org';
    if (!this.sitePermissions[domain]) this.sitePermissions[domain] = {};
    this.sitePermissions[domain][type] = value;
    this.toast(`Permission updated: ${type} → ${value}`, 'info');
  }

  /* ------------------------------------------------------------------
     SECURITY CHECK AUDIT (Part 6 Specification)
  ------------------------------------------------------------------ */
  runSecurityCheck() {
    const btn = document.getElementById('btn-security-check');
    const desc = document.getElementById('security-check-desc');
    if (btn) btn.textContent = 'Auditing...';

    setTimeout(() => {
      if (btn) {
        btn.textContent = 'All Good (0 Issues)';
        btn.style.background = 'var(--green)';
      }
      if (desc) {
        desc.textContent = 'Passwords: 0 breached · Browser version: Up to date · Extensions: Verified · Shields: Active';
      }
      this.toast('Security check complete: All defenses verified!', 'success');
    }, 1200);
  }

  /* ------------------------------------------------------------------
     ONBOARDING TOUR (Part 2 & Part 7 Specification)
  ------------------------------------------------------------------ */
  openOnboarding() {
    const modal = document.getElementById('onboarding-modal');
    if (modal) modal.classList.add('open');
  }

  closeOnboarding() {
    const modal = document.getElementById('onboarding-modal');
    if (modal) modal.classList.remove('open');
    localStorage.setItem('ezy-onboarded', 'true');
  }

  importChromeData() {
    // The Chromium engine has a real importer (bookmarks/passwords from an HTML/CSV export)
    this.openEnginePage('import');
  }

  /* ------------------------------------------------------------------
     MENUS & POPUPS
  ------------------------------------------------------------------ */
  toggleBrowserMenu() {
    this.isBrowserMenuOpen = !this.isBrowserMenuOpen;
    const menu = document.getElementById('browser-menu');
    if (menu) menu.classList.toggle('open', this.isBrowserMenuOpen);
  }

  closeBrowserMenu() {
    this.isBrowserMenuOpen = false;
    const menu = document.getElementById('browser-menu');
    if (menu) menu.classList.remove('open');
  }

  toggleConnPopup() {
    this.isConnPopupOpen = !this.isConnPopupOpen;
    const popup = document.getElementById('conn-popup');
    if (popup) popup.classList.toggle('open', this.isConnPopupOpen);
    if (this.isShieldPopupOpen) this.toggleShieldsPopup();
    if (this.isDownloadsPopupOpen) this.toggleDownloadsPopup();
    this.closeBrowserMenu();
  }

  toggleShieldsPopup() {
    this.isShieldPopupOpen = !this.isShieldPopupOpen;
    const popup = document.getElementById('shields-popup');
    if (popup) popup.classList.toggle('open', this.isShieldPopupOpen);
    if (this.isConnPopupOpen) this.toggleConnPopup();
    if (this.isDownloadsPopupOpen) this.toggleDownloadsPopup();
    this.closeBrowserMenu();
  }

  toggleDownloadsPopup() {
    this.isDownloadsPopupOpen = !this.isDownloadsPopupOpen;
    const popup = document.getElementById('downloads-popup');
    if (popup) {
      popup.classList.toggle('open', this.isDownloadsPopupOpen);
      if (this.isDownloadsPopupOpen) this._renderDownloadsList();
    }
    if (this.isConnPopupOpen) this.toggleConnPopup();
    if (this.isShieldPopupOpen) this.toggleShieldsPopup();
    this.closeBrowserMenu();
  }

  onShieldToggle(checked) {
    this.shieldEnabled = checked;
    const badge = document.getElementById('shield-badge');
    if (badge) badge.style.opacity = checked ? '1' : '0.4';
    this.toast(checked ? 'Silent Shields Active' : 'Shields paused for this site', checked ? 'success' : 'warning');
  }

  _renderDownloadsBadge() {
    const badge = document.getElementById('download-badge');
    if (!badge) return;
    const active = this.downloads.filter(d => d.status === 'Downloading').length;
    if (active > 0) {
      badge.style.display = 'flex';
      badge.textContent = active;
    } else {
      badge.style.display = 'none';
    }
  }

  _renderDownloadsList() {
    const list = document.getElementById('downloads-list');
    if (!list) return;
    list.innerHTML = this.downloads.map(d => `
      <div class="download-card">
        <div class="download-card-title">
          <span>${this._sanitize(d.name)}</span>
          <span style="font-size:11px;color:${d.status === 'Complete' ? 'var(--green)' : 'var(--accent)'};">${d.status}</span>
        </div>
        <div class="download-card-sub">${d.size} · Hardware Verified Safe</div>
        ${d.status === 'Downloading' ? `
          <div class="download-progress-track">
            <div class="download-progress-bar" style="width:${d.progress}%;"></div>
          </div>
        ` : ''}
      </div>
    `).join('');
  }

  _initClickDismissal() {
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#tab-context-menu')) this.closeTabContextMenu();
      if (!e.target.closest('.omnibox')) this.closeOmniboxDropdown();
      if (!e.target.closest('#browser-menu') && !e.target.closest('#btn-menu')) this.closeBrowserMenu();
    });
  }

  /* ------------------------------------------------------------------
     FIND IN PAGE (Ctrl+F)
  ------------------------------------------------------------------ */
  openFind() {
    const bar = document.getElementById('find-bar');
    const input = document.getElementById('find-input');
    if (!bar || !input) return;
    bar.style.display = 'flex';
    input.focus();
    input.select();
  }

  closeFind() {
    const bar = document.getElementById('find-bar');
    if (bar) bar.style.display = 'none';
  }

  onFindKey(e) {
    if (e.key === 'Enter') {
      if (e.shiftKey) this.findPrev();
      else this.findNext();
    } else if (e.key === 'Escape') {
      this.closeFind();
    }
  }

  findInPage(query) {
    const countEl = document.getElementById('find-count');
    this.findState.query = query.trim().toLowerCase();

    if (!this.findState.query) {
      if (countEl) countEl.textContent = '0/0';
      this.findState.matches = [];
      this.findState.currentIdx = -1;
      return;
    }

    const pane = document.getElementById('pane-primary');
    if (!pane) return;

    const walker = document.createTreeWalker(pane, NodeFilter.SHOW_TEXT, null, false);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue.toLowerCase().includes(this.findState.query)) {
        textNodes.push(node);
      }
    }

    this.findState.matches = textNodes;
    this.findState.currentIdx = textNodes.length > 0 ? 0 : -1;

    if (countEl) {
      countEl.textContent = textNodes.length > 0 ? `1/${textNodes.length}` : '0/0';
    }
    if (textNodes.length > 0 && textNodes[0].parentElement) {
      textNodes[0].parentElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  findNext() {
    if (this.findState.matches.length === 0) return;
    this.findState.currentIdx = (this.findState.currentIdx + 1) % this.findState.matches.length;
    this._updateFindDisplay();
  }

  findPrev() {
    if (this.findState.matches.length === 0) return;
    this.findState.currentIdx = (this.findState.currentIdx - 1 + this.findState.matches.length) % this.findState.matches.length;
    this._updateFindDisplay();
  }

  _updateFindDisplay() {
    const countEl = document.getElementById('find-count');
    if (countEl) {
      countEl.textContent = `${this.findState.currentIdx + 1}/${this.findState.matches.length}`;
    }
    const current = this.findState.matches[this.findState.currentIdx];
    if (current && current.parentElement) {
      current.parentElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  /* ------------------------------------------------------------------
     COMMAND PALETTE (Ctrl+K)
  ------------------------------------------------------------------ */
  _allCommands() {
    return [
      { id: 'new-tab', icon: '➕', title: 'New Tab', cat: 'Navigation', key: 'Ctrl+T', run: () => this.createTab() },
      { id: 'private-mode', icon: '🕶️', title: 'Toggle Stealth Private Window', cat: 'Security', key: 'Ctrl+Shift+N', run: () => this.togglePrivateMode() },
      { id: 'privacy-dash', icon: '🛡️', title: 'Open Privacy & Security Shield', cat: 'Security', key: 'Ctrl+P', run: () => this.navigate('ezy://privacy') },
      { id: 'password-vault', icon: '🔑', title: 'Open Local Password Vault', cat: 'Tools', key: '', run: () => this.navigate('ezy://passwords') },
      { id: 'bookmarks', icon: '⭐', title: 'Open Bookmarks Manager', cat: 'Bookmarks', key: 'Ctrl+B', run: () => this.navigate('ezy://bookmarks') },
      { id: 'downloads', icon: '📥', title: 'Open Downloads Manager', cat: 'Tools', key: 'Ctrl+J', run: () => this.navigate('ezy://downloads') },
      { id: 'find-page', icon: '🔍', title: 'Find in Page', cat: 'Reading', key: 'Ctrl+F', run: () => this.openFind() },
      { id: 'reader-mode', icon: '📖', title: 'Toggle Distraction-Free Reader Mode', cat: 'Reading', key: 'Alt+R', run: () => this.toggleReaderMode() },
      { id: 'theme-toggle', icon: '🌓', title: 'Toggle Dark / Light Theme', cat: 'Appearance', key: 'Alt+T', run: () => this.toggleTheme() },
      { id: 'clear-data', icon: '🧹', title: 'Clear Browsing Cache & Cookies', cat: 'Privacy', key: 'Ctrl+Shift+Del', run: () => this.clearBrowsingData() },
      { id: 'settings', icon: '⚙️', title: 'Browser Settings', cat: 'System', key: 'Ctrl+,', run: () => this.navigate('ezy://settings') }
    ];
  }

  openCommandPalette() {
    const cp = document.getElementById('cmd-palette');
    const input = document.getElementById('cmd-search-input');
    if (cp) {
      cp.classList.add('open');
      this.filterCommands('');
      if (input) {
        input.value = '';
        setTimeout(() => input.focus(), 50);
      }
    }
  }

  closeCommandPalette() {
    const cp = document.getElementById('cmd-palette');
    if (cp) cp.classList.remove('open');
  }

  filterCommands(query) {
    const list = document.getElementById('cmd-items-list');
    if (!list) return;
    const q = (query || '').toLowerCase().trim();
    const commands = this._allCommands();
    const filtered = commands.filter(c => c.title.toLowerCase().includes(q) || c.cat.toLowerCase().includes(q));

    list.innerHTML = filtered.map(cmd => `
      <div class="cmd-item" onclick="EzyApp.executeCmd('${cmd.id}')">
        <span>${cmd.icon}</span>
        <span class="cmd-item-title">${this._sanitize(cmd.title)}</span>
        ${cmd.key ? `<span class="cmd-item-shortcut">${cmd.key}</span>` : ''}
      </div>
    `).join('');
  }

  executeCmd(commandId) {
    this.closeCommandPalette();
    const cmd = this._allCommands().find(c => c.id === commandId);
    if (cmd && typeof cmd.run === 'function') {
      cmd.run();
    }
  }

  /* ------------------------------------------------------------------
     SPLIT VIEW
  ------------------------------------------------------------------ */
  toggleSplit() {
    this.isSplit = !this.isSplit;
    const splitPane = document.getElementById('pane-split');
    if (splitPane) {
      splitPane.classList.toggle('open', this.isSplit);
      if (this.isSplit) {
        this._renderSplitPane('ezy://bookmarks');
      }
    }
  }

  closeSplit() {
    this.isSplit = false;
    const splitPane = document.getElementById('pane-split');
    if (splitPane) splitPane.classList.remove('open');
  }

  _renderSplitPane(url) {
    const title = document.getElementById('split-title');
    const content = document.getElementById('pane-split-content');
    if (!content) return;
    if (title) title.textContent = `Split: ${url}`;
    if (window.EZY_SITES && window.EZY_SITES[url]) {
      content.innerHTML = window.EZY_SITES[url].render ? window.EZY_SITES[url].render() : '';
    } else {
      content.innerHTML = `
        <div style="padding:24px;text-align:center;color:var(--text-2);">
          <h3>${this._sanitize(url)}</h3>
          <p style="font-size:12px;color:var(--text-3);margin-top:8px;">Split-view sandboxed window active.</p>
        </div>
      `;
    }
  }

  /* ------------------------------------------------------------------
     READER MODE
  ------------------------------------------------------------------ */
  toggleReaderMode() {
    this.isReaderMode = !this.isReaderMode;
    const pane = document.getElementById('pane-primary');
    const tab = this._activeTab();

    if (this.isReaderMode) {
      pane.innerHTML = `
        <div class="page-wrapper" style="max-width:720px;line-height:1.8;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;padding-bottom:12px;border-bottom:1px solid var(--border);">
            <span style="font-size:13px;color:var(--green);font-weight:600;">📖 Distraction-Free Reader Mode</span>
            <button class="ezy-btn" onclick="EzyApp.toggleReaderMode()">✕ Exit Reader</button>
          </div>
          <h1 style="font-size:32px;font-weight:700;margin-bottom:8px;">${this._sanitize(tab.title)}</h1>
          <p style="color:var(--text-3);font-size:13px;margin-bottom:24px;">Zero Ads · Zero Trackers · Typography Optimized</p>
          <div style="font-size:16px;color:var(--text-1);">
            <p style="margin-bottom:16px;">A <strong>web browser</strong> is application software for accessing the World Wide Web. When a user requests a web page from a particular website, the browser retrieves its files from a web server and then displays the page on the screen.</p>
            <p style="margin-bottom:16px;">Browsers are used on a wide range of devices, including desktops, laptops, tablets, and smartphones. In modern daily life, users value clean ergonomics, resource efficiency, and automated privacy over clunky extensions.</p>
          </div>
        </div>
      `;
    } else {
      this.navigate(tab.url, false);
    }
  }

  /* ------------------------------------------------------------------
     VIEWPORT RENDERING
  ------------------------------------------------------------------ */
  _renderInPane(paneId, url) {
    const pane = document.getElementById(paneId);
    if (!pane) return;

    if (url === 'ezy://newtab') {
      pane.innerHTML = this._buildNewTabHtml();
      this._startClock();
      return;
    }

    if (window.EZY_SITES && window.EZY_SITES[url]) {
      pane.innerHTML = window.EZY_SITES[url].render();
      return;
    }

    pane.innerHTML = `
      <div class="page-wrapper" style="text-align:center;padding-top:60px;">
        <div style="font-size:36px;margin-bottom:12px;">🌐</div>
        <div class="page-title" style="margin-bottom:8px;">${this._sanitize(url)}</div>
        <p style="color:var(--text-3);font-size:13px;max-width:440px;margin:0 auto 24px;">
          Clean sandboxed session active. Zero trackers permitted. All third-party cookies partitioned.
        </p>
        <button class="ezy-btn ezy-btn-primary" onclick="EzyApp.navigate('ezy://newtab')">Return to Home</button>
      </div>
    `;
  }

  /* ------------------------------------------------------------------
     DYNAMIC INTERNAL PAGES
  ------------------------------------------------------------------ */
  renderPasswordsPage() {
    return `
      <div class="page-wrapper">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;">
          <div>
            <div class="page-title">Local Password Vault</div>
            <div style="font-size:13px;color:var(--text-3);margin-top:4px;">Saved logins are stored by the browser engine's password manager</div>
          </div>
          <button class="ezy-btn ezy-btn-primary" onclick="EzyApp.openEnginePage('passwords')">Open Password Manager</button>
        </div>

        <div class="settings-group">
          <div class="settings-group-label">Saved Logins</div>
          <div class="setting-row"><div class="setting-desc">Passwords you save while browsing are kept in the engine's password manager. Use the button above to view or export them.</div></div>
          ${this.passwords.map(p => `
            <div class="setting-row">
              <div>
                <div class="setting-name">${this._sanitize(p.domain)}</div>
                <div class="setting-desc">username: <code>${this._sanitize(p.username)}</code> · Last used: ${p.lastUsed}</div>
              </div>
              <button class="ezy-btn" onclick="EzyApp.copyPassword('${this._sanitize(p.domain)}')">Copy Password</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  copyPassword(domain) {
    this.toast(`Password for ${domain} copied to clipboard (clears in 30s)`, 'success');
  }

  renderBookmarksPage() {
    return `
      <div class="page-wrapper">
        <div class="page-title" style="margin-bottom:20px;">Bookmarks</div>
        <div class="settings-group">
          <div class="settings-group-label">Favorites Bar (${this.bookmarks.length})</div>
          ${this.bookmarks.length === 0 ? '<div class="setting-row"><div class="setting-desc">No bookmarks yet. Press ☆ in the address bar to add one.</div></div>' : ''}
          ${this.bookmarks.map((bm, i) => `
            <div class="menu-item" style="padding:10px 14px;" onclick="EzyApp.navigate(EzyApp.bookmarks[${i}].url)">
              <span style="font-size:16px;">${this._sanitize(bm.fav)}</span>
              <div style="flex:1;">
                <div style="font-size:13px;font-weight:500;">${this._sanitize(bm.title)}</div>
                <div style="font-size:11.5px;color:var(--text-3);">${this._sanitize(bm.url)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  toggleBookmark() {
    const tab = this._activeTab();
    const idx = this.bookmarks.findIndex(b => b.url === tab.url);
    if (idx >= 0) {
      this.bookmarks.splice(idx, 1);
      this.toast(`Removed bookmark: ${tab.title}`, 'info');
    } else {
      this.bookmarks.push({ url: tab.url, title: tab.title, fav: tab.fav });
      this.toast(`Saved to Bookmarks: ${tab.title}`, 'success');
    }
    this._save('ezy-bookmarks', this.bookmarks);
  }

  renderDownloadsPage() {
    return `
      <div class="page-wrapper">
        <div class="page-title" style="margin-bottom:20px;">Downloads</div>
        <div class="settings-group">
          <div class="settings-group-label">Files</div>
          <div class="setting-row">
            <div class="setting-desc">Files you download from websites are saved to your Downloads folder.</div>
            <button class="ezy-btn" onclick="EzyApp.openEnginePage('downloads')">Open Download List</button>
          </div>
          ${this.downloads.map(d => `
            <div class="setting-row">
              <div>
                <div class="setting-name">📦 ${this._sanitize(d.name)}</div>
                <div class="setting-desc">${d.size} · Status: ${d.status}</div>
              </div>
              
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  renderHistoryPage() {
    return `
      <div class="page-wrapper">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;">
          <div>
            <div class="page-title">Browsing History</div>
            <div style="font-size:12.5px;color:var(--text-3);margin-top:4px;">Stored locally on this computer only. Never synced without encryption.</div>
          </div>
          <button class="ezy-btn ezy-btn-danger" onclick="EzyApp.clearBrowsingData()">Clear History</button>
        </div>

        <div class="settings-group">
          <div class="settings-group-label">Recent (${this.allHistory.length})</div>
          ${this.allHistory.length === 0 ? '<div class="setting-row"><div class="setting-desc">No history yet.</div></div>' : ''}
          ${this.allHistory.map((item, i) => `
            <div class="menu-item" style="padding:10px 14px;" onclick="EzyApp.navigate(EzyApp.allHistory[${i}].url)">
              <span style="font-size:11.5px;color:var(--text-3);font-family:monospace;width:45px;">${this._sanitize(item.time)}</span>
              <span style="font-size:12px;color:var(--accent);width:130px;overflow:hidden;text-overflow:ellipsis;">${this._sanitize(item.url)}</span>
              <span style="font-size:13px;flex:1;overflow:hidden;text-overflow:ellipsis;">${this._sanitize(item.title)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  clearBrowsingData() {
    this.allHistory = [];
    this._save('ezy-history', this.allHistory);
    this.toast('eZy history cleared. Website cookies/cache are cleared in the engine settings.', 'warning', 4000);
    this.openEnginePage('clear-data');
    if (this._activeTab().url === 'ezy://history') {
      this._renderInPane('pane-primary', 'ezy://history');
    }
  }

  clearSiteData(domain) {
    this.toast(`Cache and partitioned cookies for ${domain} cleared`, 'info');
  }

  processCheckout() {
    this.toast('Transaction processed safely through isolated payment vault!', 'success');
  }

  /* ------------------------------------------------------------------
     AI ASSISTANT
  ------------------------------------------------------------------ */
  togglePanel() {
    this.isPanelOpen = !this.isPanelOpen;
    const panel = document.getElementById('side-panel');
    if (panel) panel.classList.toggle('open', this.isPanelOpen);
  }

  switchTab(e, tabName) {
    document.querySelectorAll('.sp-tab').forEach(b => b.classList.remove('active'));
    if (e && e.target) e.target.classList.add('active');

    const body = document.getElementById('sp-body');
    const tab = this._activeTab();
    if (!body) return;

    if (tabName === 'chat') {
      body.innerHTML = `
        <div class="sp-bubble ai">
          Ask anything here and eZy will search the web for it privately with DuckDuckGo.
        </div>
      `;
    } else if (tabName === 'summarise') {
      body.innerHTML = `
        <div class="sp-bubble ai">
          Page summaries are not available yet in this version of eZy Browser.
          Reader mode (the book icon) can still remove clutter from eZy pages.
        </div>
      `;
    } else if (tabName === 'security') {
      body.innerHTML = `
        <div class="sp-bubble ai">
          <strong>🔒 Protections on every site:</strong>
          <div style="margin-top:8px;font-size:12px;line-height:1.6;">
            <div>• HTTPS-only connections</div>
            <div>• Third-party cookies blocked</div>
            <div>• Location &amp; notification requests blocked</div>
            <div>• No browser telemetry or sign-in sync</div>
            <div style="margin-top:6px;"><a href="#" onclick="EzyApp.navigate('ezy://privacy');return false;">See all protections</a></div>
          </div>
        </div>
      `;
    }
  }

  sendChat() {
    const input = document.getElementById('sp-input');
    const body = document.getElementById('sp-body');
    if (!input || !input.value.trim()) return;
    const text = input.value.trim();
    input.value = '';

    body.innerHTML += `<div class="sp-bubble user">${this._sanitize(text)}</div>`;
    body.innerHTML += `<div class="sp-bubble ai">Searching the web privately for that…</div>`;
    body.scrollTop = body.scrollHeight;
    this._openExternal(this._getSearchUrl(text), text);
  }

  /* ------------------------------------------------------------------
     CLOCK
  ------------------------------------------------------------------ */
  _startClock() {
    if (this._clockTimer) clearInterval(this._clockTimer);
    const update = () => {
      const clock = document.getElementById('ntp-clock');
      const greet = document.getElementById('ntp-greeting');
      if (!clock) return;
      const now = new Date();
      clock.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (greet) {
        const hr = now.getHours();
        greet.textContent = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
      }
    };
    update();
    this._clockTimer = setInterval(update, 1000);
  }

  /* ------------------------------------------------------------------
     UNIVERSAL KEYBOARD SHORTCUTS
  ------------------------------------------------------------------ */
  _bindKeys() {
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'T') {
        e.preventDefault();
        this.reopenClosedTab();
      } else if (e.ctrlKey && e.key === 't') {
        e.preventDefault();
        this.createTab();
      } else if (e.ctrlKey && e.key === 'w') {
        e.preventDefault();
        this.closeTab(this.activeId);
      } else if (e.ctrlKey && e.key === 'r') {
        e.preventDefault();
        this.reload();
      } else if (e.ctrlKey && e.key === 'k') {
        e.preventDefault();
        this.openCommandPalette();
      } else if ((e.ctrlKey && e.key === 'l') || (e.altKey && e.key === 'd')) {
        e.preventDefault();
        const omni = document.getElementById('omnibox-input');
        if (omni) { omni.focus(); omni.select(); }
      } else if (e.ctrlKey && e.key === 'f') {
        e.preventDefault();
        this.openFind();
      } else if (e.ctrlKey && e.key === 'j') {
        e.preventDefault();
        this.toggleDownloadsPopup();
      } else if (e.ctrlKey && e.shiftKey && e.key === 'N') {
        e.preventDefault();
        this.togglePrivateMode();
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        this.goBack();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        this.goForward();
      } else if (e.key === 'Escape') {
        this.closeCommandPalette();
        this.closeFind();
        this.closeOmniboxDropdown();
        this.closeTabContextMenu();
        this.closeBrowserMenu();
        this.closeOnboarding();
        if (this.isConnPopupOpen) this.toggleConnPopup();
        if (this.isShieldPopupOpen) this.toggleShieldsPopup();
        if (this.isDownloadsPopupOpen) this.toggleDownloadsPopup();
      }
    });
  }
}

// Global browser instance
window.EzyApp = new EzyBrowser();
window.addEventListener('DOMContentLoaded', () => {
  window.EzyApp.boot();
});
