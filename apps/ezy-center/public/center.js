'use strict';
// eZy Center UI. All text from the system/network is inserted with textContent.

const $ = sel => document.querySelector(sel);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  kids.forEach(k => n.append(k));
  return n;
};
const api = (path, opts) => fetch(path, opts).then(r => r.json().then(j => (r.ok ? j : Promise.reject(j))));
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 3000);
}

// ---------------------------------------------------------------- navigation
const loaded = {};
function show(page) {
  if (!document.getElementById('page-' + page)) page = 'welcome';
  document.querySelectorAll('.page').forEach(s => { s.hidden = s.id !== 'page-' + page; });
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('active', a.dataset.page === page));
  if (!loaded[page] && loaders[page]) { loaded[page] = true; loaders[page](); }
}
window.addEventListener('hashchange', () => show(location.hash.slice(1)));

// ---------------------------------------------------------------- launch buttons
document.addEventListener('click', e => {
  const b = e.target.closest('[data-launch]');
  if (!b) return;
  api(`/api/launch?app=${encodeURIComponent(b.dataset.launch)}`, { method: 'POST' })
    .then(() => toast('Opening…'))
    .catch(() => toast('That tool is not available on this system'));
});

// ---------------------------------------------------------------- web links (opened in eZy Browser)
document.addEventListener('click', e => {
  const b = e.target.closest('[data-open]');
  if (!b) return;
  api(`/api/open?link=${encodeURIComponent(b.dataset.open)}`, { method: 'POST' })
    .then(() => toast('Opening in eZy Browser…'))
    .catch(() => toast('Could not open the browser'));
});

async function copyText(text, done) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = el('textarea', { value: text });
    document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast(done);
}

// ---------------------------------------------------------------- status (shared)
let statusPromise;
const getStatus = () => (statusPromise ||= api('/api/status'));
let pendingPromise;
const getPending = () => (pendingPromise ||= api('/api/pending').then(r => r.count).catch(() => 0));

async function loadWelcome() {
  const s = await getStatus().catch(() => null);
  if (s) {
    $('#side-version').textContent = s.os;
    document.querySelectorAll('.live-only').forEach(n => { n.hidden = !s.live; });
    if (!s.live) getPending().then(setUpdateBadge);
  }
  api('/api/autostart').then(a => { $('#show-at-login').checked = a.enabled; }).catch(() => {});
}
$('#show-at-login').addEventListener('change', e => {
  api(`/api/autostart?enabled=${e.target.checked ? 1 : 0}`, { method: 'POST' }).catch(() => toast('Could not save'));
});

function setUpdateBadge(n) {
  const b = $('#nav-updates');
  b.hidden = !n; b.textContent = n;
}

// ---------------------------------------------------------------- security
async function loadSecurity() {
  const s = await getStatus().catch(() => null);
  const list = $('#sec-list');
  if (!s) { $('#sec-summary').textContent = 'Could not read the security status.'; return; }
  s.pendingUpdates = await getPending();
  const items = [
    ['Firewall', s.firewall.enabled && s.firewall.active ? 'ok' : s.live ? 'warn' : 'bad',
      s.firewall.active ? 'On — all unsolicited incoming connections are blocked.' : s.firewall.enabled ? 'Enabled, starts at next boot.' : 'Off. Turn it on in Firewall settings.'],
    ['AppArmor app confinement', s.apparmor.active ? 'ok' : s.live ? 'info' : 'bad',
      s.apparmor.active ? 'Active — apps are limited to what they need.' : s.live ? 'Paused in the live session; active after installation.' : 'Not active.'],
    ['Automatic security updates', s.autoUpdates ? (s.live ? 'info' : 'ok') : 'bad',
      s.autoUpdates ? (s.live ? 'On after installation (paused in the live session).' : 'On — security fixes install daily.') : 'Off.'],
    ['Pending updates', s.pendingUpdates ? 'warn' : 'ok',
      s.pendingUpdates ? `${s.pendingUpdates} update(s) waiting. Open Updates to install them.` : 'Everything is up to date.'],
    ['Disk encryption', s.encryption ? 'ok' : s.live ? 'info' : 'warn',
      s.encryption ? 'Your disk is encrypted (LUKS).' : s.live ? 'Choose "Encrypt system" in the installer to protect your files if the PC is lost.' : 'Not encrypted. Files can be read if this PC is stolen.'],
    ['Secure Boot', s.secureBoot ? 'ok' : 'info',
      s.firmware === 'BIOS' ? 'Not available (legacy BIOS boot).' : s.secureBoot ? 'On — only signed boot software can start.' : 'Off in firmware settings.'],
    ['Kernel hardening', s.hardening.kptr_restrict === '2' && s.hardening.unprivileged_bpf_disabled !== '0' ? 'ok' : 'warn',
      `Kernel pointer hiding ${s.hardening.kptr_restrict}, ptrace scope ${s.hardening.ptrace_scope}, ASLR ${s.hardening.randomize_va_space}.`],
    ['Wi-Fi privacy', s.wifiPrivacy ? 'ok' : 'info', s.wifiPrivacy ? 'Random MAC address per Wi-Fi network.' : 'Default MAC address.']
  ];
  list.replaceChildren(...items.map(([name, level, text]) =>
    el('div', { className: 'sec-item' }, el('div', { className: 'dot ' + level }), el('div', {}, el('strong', { textContent: name }), el('span', { textContent: text })))));
  const bad = items.filter(i => i[1] === 'bad').length;
  $('#sec-summary').textContent = bad ? `${bad} item(s) need your attention.` : 'Your system is protected.';
}

// ---------------------------------------------------------------- updates
async function loadUpdates() {
  const s = await getStatus().catch(() => ({}));
  if (s.live) {
    // Live session: nothing can be installed here (see the "live version" card)
    $('#sys-update-text').textContent = 'Install eZy OS to receive updates.';
    ['#btn-system-update', '#btn-refresh-updates', '#btn-ezy-update'].forEach(id => { $(id).hidden = true; });
  } else {
    refreshSystemUpdates();
    // Check online automatically when the last check is older than 6 hours
    const last = s.lastRefresh ? Date.parse(s.lastRefresh) : 0;
    if (Date.now() - last > 6 * 3600 * 1000) runTask('check', 'Checking for updates');
  }
  api('/api/ezy-release').then(r => {
    const t = $('#ezy-update-text');
    if (r.error) { t.textContent = `Installed: eZy OS ${r.installed}. ${r.error}.`; return; }
    if (r.updateAvailable) {
      t.textContent = `eZy OS ${r.latest} is available (you have ${r.installed}).`;
      const n = $('#ezy-notes'); n.hidden = false; n.textContent = r.notes || 'No release notes.';
      $('#btn-ezy-update').hidden = false;
    } else {
      t.textContent = `You have the latest eZy OS (${r.installed}).`;
    }
  }).catch(() => { $('#ezy-update-text').textContent = 'Could not check for eZy OS updates.'; });
  pollJob();
}

async function refreshSystemUpdates() {
  $('#sys-update-text').textContent = 'Loading…';
  const list = await api('/api/updates').catch(() => null);
  const ul = $('#update-list');
  if (!list) { $('#sys-update-text').textContent = 'Could not read the update list.'; return; }
  setUpdateBadge(list.length);
  const sec = list.filter(p => p.security).length;
  $('#sys-update-text').textContent = list.length
    ? `${list.length} update(s) available${sec ? `, ${sec} of them security fixes` : ''}.`
    : 'Your system is up to date.';
  ul.replaceChildren(...list.slice(0, 300).map(p => el('li', {},
    el('strong', { textContent: p.name }),
    el('span', { textContent: p.version ? `${p.from} → ${p.version}` : '', className: p.security ? 'sec' : '' }))));
  $('#btn-system-update').hidden = list.length === 0;
}

function runTask(task, title) {
  api(`/api/run?task=${task}`, { method: 'POST' })
    .then(() => { $('#job-title').textContent = title; pollJob(); })
    .catch(() => toast('Another update is already running'));
}
$('#btn-system-update').addEventListener('click', () => runTask('system', 'Installing system & app updates'));
$('#btn-ezy-update').addEventListener('click', () => runTask('ezy', 'Installing eZy OS update'));
$('#btn-refresh-updates').addEventListener('click', () => runTask('check', 'Checking for updates'));

async function pollJob() {
  const j = await api('/api/job').catch(() => null);
  if (!j || (!j.running && j.code === null)) return;
  $('#job-card').hidden = false;
  const log = $('#job-log');
  const atEnd = log.scrollTop + log.clientHeight >= log.scrollHeight - 20;
  log.textContent = j.log;
  if (atEnd) log.scrollTop = log.scrollHeight;
  const st = $('#job-state');
  document.querySelectorAll('#btn-system-update, #btn-ezy-update, #btn-refresh-updates').forEach(b => { b.disabled = j.running; });
  if (j.running) { st.textContent = 'running'; st.className = 'pill run'; setTimeout(pollJob, 1000); return; }
  st.textContent = j.code === 0 ? 'done' : 'failed';
  st.className = 'pill ' + (j.code === 0 ? 'ok' : '');
  if (j.code === 0) {
    statusPromise = null; refreshSystemUpdates();
    toast(j.task === 'check' ? 'Update check finished' : 'Updates installed');
  }
}

// ---------------------------------------------------------------- what's new
async function loadWhatsNew() {
  const c = await api('/api/changelog').catch(() => ({ text: 'Could not load the changelog.' }));
  $('#changelog').textContent = c.text;
}

// ---------------------------------------------------------------- help & about
async function loadSupport() {
  const r = await api('/api/support').catch(() => ({ email: '' }));
  document.querySelectorAll('[data-open="gmail"]').forEach(b => { b.hidden = !r.email; });
  $('#btn-copy-mail').hidden = !r.email;
  $('#support-line').hidden = !r.email;
  if (r.email) $('#support-mail').textContent = r.email;
}

async function loadHelp() {
  loadSupport();
  const r = await api('/api/sysinfo').catch(() => ({ text: 'Could not read the system details.' }));
  $('#sysinfo').textContent = r.text;
}
$('#btn-copy-info').addEventListener('click', () => copyText($('#sysinfo').textContent, 'System details copied'));
$('#btn-copy-mail').addEventListener('click', () => copyText($('#support-mail').textContent, 'Email address copied'));

async function loadAbout() {
  loadSupport();
  const s = await getStatus().catch(() => null);
  if (s) $('#about-version').textContent = `${s.os} · Easy · Private · Secure`;
}

const loaders = { welcome: loadWelcome, updates: loadUpdates, security: loadSecurity, whatsnew: loadWhatsNew, help: loadHelp, about: loadAbout };
loaded.welcome = true;
loadWelcome();
show(location.hash.slice(1) || 'welcome');
