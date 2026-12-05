/**
 * EZY Browser — Built-in Site Registry & Dynamic Pages
 * Implements Part 3 & Part 6 Specifications:
 * - New Tab Page with 8 shortcut tiles, clock and greeting
 * - Privacy page listing the protections eZy OS really enforces
 * - Settings Page with Search, Accent color picker, and "Check Security" audit
 * - Deceptive / Phishing Warning Page (Red-themed, "Go back to safety")
 * - Connection Error Page ("Can't reach this site", "Try again")
 * - Password Vault, Bookmarks, and Downloads Pages
 */

window.EZY_SITES = {

  'ezy://newtab': {
    title: 'New Tab',
    favicon: '◈',
    isNewTab: true
  },

  'ezy://privacy': {
    title: 'Privacy & Security Report',
    favicon: '🛡️',
    render: () => `
      <div class="page-wrapper">
        <div style="margin-bottom:24px;">
          <div class="page-title">Privacy &amp; Security</div>
          <div style="font-size:13px;color:var(--text-3);margin-top:4px;">These protections are enforced by eZy OS for every website you open (system policy: /etc/chromium/policies/managed/ezy-privacy.json).</div>
        </div>

        <div class="settings-group">
          <div class="settings-group-label">Active protections</div>
          <div class="setting-row">
            <div class="setting-text">
              <div class="setting-name">🔒 HTTPS-only browsing</div>
              <div class="setting-desc">Websites are always loaded over an encrypted connection. If a site has no HTTPS, eZy warns you before opening it.</div>
            </div>
            <span class="ezy-btn ezy-btn-primary" style="font-size:11.5px;padding:3px 10px;cursor:default;">On</span>
          </div>
          <div class="setting-row">
            <div class="setting-text">
              <div class="setting-name">🍪 Third-party cookies blocked</div>
              <div class="setting-desc">Advertisers cannot follow you from one website to another with cookies.</div>
            </div>
            <span class="ezy-btn ezy-btn-primary" style="font-size:11.5px;padding:3px 10px;cursor:default;">On</span>
          </div>
          <div class="setting-row">
            <div class="setting-text">
              <div class="setting-name">📵 No browser telemetry</div>
              <div class="setting-desc">Usage statistics, crash uploads and account sign-in/sync are switched off. Nothing about your browsing is sent to eZy or Google.</div>
            </div>
            <span class="ezy-btn ezy-btn-primary" style="font-size:11.5px;padding:3px 10px;cursor:default;">On</span>
          </div>
          <div class="setting-row">
            <div class="setting-text">
              <div class="setting-name">🌐 WebRTC IP-leak protection</div>
              <div class="setting-desc">Websites cannot discover your local network address through video-call features.</div>
            </div>
            <span class="ezy-btn ezy-btn-primary" style="font-size:11.5px;padding:3px 10px;cursor:default;">On</span>
          </div>
          <div class="setting-row">
            <div class="setting-text">
              <div class="setting-name">🔎 Private search</div>
              <div class="setting-desc">Searches go to DuckDuckGo, which does not build a profile of you.</div>
            </div>
            <span class="ezy-btn ezy-btn-primary" style="font-size:11.5px;padding:3px 10px;cursor:default;">On</span>
          </div>
          <div class="setting-row">
            <div class="setting-text">
              <div class="setting-name">📍 Location and notifications blocked</div>
              <div class="setting-desc">Websites cannot ask for your location or send pop-up notifications.</div>
            </div>
            <span class="ezy-btn ezy-btn-primary" style="font-size:11.5px;padding:3px 10px;cursor:default;">On</span>
          </div>
          <div class="setting-row">
            <div class="setting-text">
              <div class="setting-name">💾 History stays on this PC</div>
              <div class="setting-desc">Your eZy history and bookmarks are stored only on this computer and can be wiped below.</div>
            </div>
            <span class="ezy-btn ezy-btn-primary" style="font-size:11.5px;padding:3px 10px;cursor:default;">On</span>
          </div>
        </div>

        <div class="settings-group">
          <div class="settings-group-label">Local Data & Cache</div>
          <div class="setting-row">
            <div class="setting-text">
              <div class="setting-name">Purge All Browsing History & Cookies</div>
              <div class="setting-desc">Instantly erases cache, session tokens, and local offline data from disk.</div>
            </div>
            <button class="ezy-btn ezy-btn-danger" onclick="EzyApp.clearBrowsingData()">Purge Now</button>
          </div>
        </div>
      </div>
    `
  },

  'ezy://settings': {
    title: 'Settings',
    favicon: '⚙️',
    render: () => `
      <div class="page-wrapper">
        <div class="page-title" style="margin-bottom:20px;">Browser Settings</div>

        <!-- Security Check (Part 6 Specification) -->
        <div class="settings-group" style="border:1px solid var(--accent);background:var(--accent-soft);">
          <div class="setting-row" style="border-bottom:none;">
            <div>
              <div class="setting-name" style="font-size:15px;font-weight:600;">🛡️ Security Check</div>
              <div class="setting-desc" id="security-check-desc">Comprehensive audit of passwords, updates, permissions, and extension integrity.</div>
            </div>
            <button class="ezy-btn ezy-btn-primary" id="btn-security-check" onclick="EzyApp.runSecurityCheck()">Check Security</button>
          </div>
        </div>

        <!-- Appearance (Part 4 Specification) -->
        <div class="settings-group">
          <div class="settings-group-label">Appearance & Theme</div>

          <div class="setting-row">
            <div>
              <div class="setting-name">Color Theme</div>
              <div class="setting-desc">Matte charcoal dark, clean light, or stealth private mode</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="ezy-btn" onclick="EzyApp.setTheme('dark')">Dark</button>
              <button class="ezy-btn" onclick="EzyApp.setTheme('light')">Light</button>
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-name">Primary Accent Color</div>
              <div class="setting-desc">Choose from curated high-contrast modern accents</div>
            </div>
            <div class="accent-picker">
              <div class="accent-dot" style="background:#4F6BFF;" onclick="EzyApp.setAccent('blue')" title="Blue-violet (Default)"></div>
              <div class="accent-dot" style="background:#8B5CF6;" onclick="EzyApp.setAccent('violet')" title="Violet"></div>
              <div class="accent-dot" style="background:#EC4899;" onclick="EzyApp.setAccent('pink')" title="Pink"></div>
              <div class="accent-dot" style="background:#F97316;" onclick="EzyApp.setAccent('orange')" title="Orange"></div>
              <div class="accent-dot" style="background:#10B981;" onclick="EzyApp.setAccent('green')" title="Green"></div>
              <div class="accent-dot" style="background:#14B8A6;" onclick="EzyApp.setAccent('teal')" title="Teal"></div>
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div class="setting-name">Vertical Workspaces & Tabs Drawer</div>
              <div class="setting-desc">Show vertical tabs list on the left with Personal, Work, and Study hubs</div>
            </div>
            <label class="ezy-toggle">
              <input type="checkbox" onchange="EzyApp.toggleSidebar()">
              <span class="toggle-track"></span>
            </label>
          </div>
        </div>

        <!-- Search Engine -->
        <div class="settings-group">
          <div class="settings-group-label">Search Engine</div>
          <div class="setting-row">
            <div>
              <div class="setting-name">Default Search Engine</div>
              <div class="setting-desc">Used for searches in the omnibox and new tab</div>
            </div>
            <select class="perm-select" style="font-size:13px;padding:6px 10px;" onchange="EzyApp.setSearchEngine(this.value)">
              <option value="duckduckgo" ${EzyApp.searchEngine==='duckduckgo'?'selected':''}>DuckDuckGo (Private)</option>
              <option value="brave" ${EzyApp.searchEngine==='brave'?'selected':''}>Brave Search (Independent)</option>
              <option value="google" ${EzyApp.searchEngine==='google'?'selected':''}>Google</option>
              <option value="bing" ${EzyApp.searchEngine==='bing'?'selected':''}>Bing</option>
            </select>
          </div>
        </div>

        <!-- Performance / Memory Saver -->
        <div class="settings-group">
          <div class="settings-group-label">Performance & Memory Saver</div>
          <div class="setting-row">
            <div>
              <div class="setting-name">Sleeping Tabs (RAM Saver)</div>
              <div class="setting-desc">Puts inactive tabs to sleep after 4 minutes, saving up to 65% memory</div>
            </div>
            <label class="ezy-toggle">
              <input type="checkbox" checked onchange="EzyApp.toast('Memory saver state updated', 'info')">
              <span class="toggle-track"></span>
            </label>
          </div>
        </div>

        <!-- About -->
        <div class="settings-group">
          <div class="settings-group-label">About Browser</div>
          <div class="setting-row">
            <div>
              <div class="setting-name">EZY Browser Pro</div>
              <div class="setting-desc">Version 1.2 · Designed for privacy, speed, and zero bloatware</div>
            </div>
            <span class="ezy-btn ezy-btn-primary" style="font-size:11.5px;padding:3px 10px;cursor:default;">Up to date</span>
          </div>
        </div>
      </div>
    `
  },

  'ezy://warning': {
    title: 'Warning: Deceptive Site Ahead',
    favicon: '⚠️',
    render: () => `
      <div class="page-wrapper" style="padding-top:40px;">
        <div class="warning-page-wrapper" style="border-color:var(--red);">
          <div class="warning-icon">🛑</div>
          <div class="warning-title" style="color:var(--red);">Deceptive or Malicious Site Ahead</div>
          <div class="warning-desc">
            eZy Browser stopped this page. Attackers on this site may attempt to trick you into downloading dangerous software, disclosing credentials, or exposing financial data.
          </div>
          <div style="display:flex;justify-content:center;gap:12px;">
            <button class="ezy-btn ezy-btn-primary" style="background:var(--red);padding:10px 24px;font-size:14px;" onclick="EzyApp.navigate('ezy://newtab')">
              Go back to safety
            </button>
            <button class="ezy-btn" onclick="EzyApp.toast('Bypass prevented by security administrator policy', 'warning')">
              Advanced Details
            </button>
          </div>
        </div>
      </div>
    `
  },

  'ezy://error': {
    title: 'Site Unreachable',
    favicon: '🌐',
    render: () => `
      <div class="page-wrapper" style="padding-top:40px;">
        <div class="warning-page-wrapper">
          <div class="warning-icon">🔌</div>
          <div class="warning-title">Can't reach this site</div>
          <div class="warning-desc">
            The server took too long to respond, or the domain could not be resolved by DNS over HTTPS (DoH). Check your connection or proxy settings.
          </div>
          <button class="ezy-btn ezy-btn-primary" style="padding:10px 24px;" onclick="EzyApp.reload()">
            Try again
          </button>
        </div>
      </div>
    `
  },

  'ezy://passwords': {
    title: 'Password Vault',
    favicon: '🔑',
    render: () => EzyApp ? EzyApp.renderPasswordsPage() : ''
  },

  'ezy://bookmarks': {
    title: 'Bookmarks',
    favicon: '⭐',
    render: () => EzyApp ? EzyApp.renderBookmarksPage() : ''
  },

  'ezy://downloads': {
    title: 'Downloads',
    favicon: '📥',
    render: () => EzyApp ? EzyApp.renderDownloadsPage() : ''
  },

  'ezy://history': {
    title: 'History',
    favicon: '🕒',
    render: () => EzyApp ? EzyApp.renderHistoryPage() : ''
  }
};
