// eZy Center - local backend (listens on 127.0.0.1 only, runs as the desktop user)
// Reads real system state and starts a fixed set of actions. Root work is done
// only by /usr/lib/ezy/ezy-update through pkexec (password prompt).
'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');

const PORT = Number(process.env.PORT || 3040);
const HOST = '127.0.0.1';
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const SHARE = process.env.EZY_SHARE || '/usr/share/ezy-os';
const UPDATER = '/usr/lib/ezy/ezy-update';
const CHECKER = '/usr/lib/ezy/ezy-check-updates';

const MIME = {
  '.html': 'text/html; charset=UTF-8', '.css': 'text/css; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.json': 'application/json'
};

// ---------------------------------------------------------------- helpers
const readText = (p, fallback = '') => { try { return fs.readFileSync(p, 'utf8'); } catch { return fallback; } };
const exists = p => { try { fs.accessSync(p); return true; } catch { return false; } };
const isLive = () => exists('/run/live/medium');

function run(cmd, args, timeout = 20000) {
  return new Promise(resolve => {
    execFile(cmd, args, { timeout, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      resolve({ ok: !err, code: err ? (err.code ?? 1) : 0, out: String(stdout || '') });
    });
  });
}

function parseEnvFile(text) {
  const out = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

// Compare versions like 2.0.0 / v2.1.0 / 2.1.0-1 (numeric parts, then suffix)
function compareVersions(a, b) {
  const norm = v => String(v || '0').replace(/^v/i, '').split(/[.+~-]/).map(x => (/^\d+$/.test(x) ? Number(x) : x));
  const pa = norm(a), pb = norm(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0, y = pb[i] ?? 0;
    if (x === y) continue;
    if (typeof x === 'number' && typeof y === 'number') return x < y ? -1 : 1;
    return String(x) < String(y) ? -1 : 1;
  }
  return 0;
}

function getJson(url) {
  return new Promise(resolve => {
    const req = https.get(url, { headers: { 'User-Agent': 'EzyCenter', 'Accept': 'application/vnd.github+json' }, timeout: 10000 }, res => {
      let data = '';
      res.on('data', c => { data += c; if (data.length > 2e6) req.destroy(); });
      res.on('end', () => { try { resolve({ status: res.statusCode, body: JSON.parse(data) }); } catch { resolve({ status: res.statusCode, body: null }); } });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve({ status: 0, body: null }));
  });
}

async function installedEzyVersion() {
  const r = await run('dpkg-query', ['-W', '-f=${Version}', 'ezy-desktop']);
  return r.ok && r.out.trim() ? r.out.trim() : readText(path.join(SHARE, 'VERSION')).trim() || 'unknown';
}

// ---------------------------------------------------------------- status
async function systemStatus() {
  const osr = parseEnvFile(readText('/etc/os-release'));
  const ufwConf = parseEnvFile(readText('/etc/ufw/ufw.conf'));
  // Fast checks only: the slow update list is /api/pending, loaded separately
  const [ufwActive, aaActive, kernel, lsblk, aptCfg] = await Promise.all([
    run('systemctl', ['is-active', 'ufw'], 5000),
    run('systemctl', ['is-active', 'apparmor'], 5000),
    run('uname', ['-r'], 5000),
    run('lsblk', ['-rno', 'TYPE'], 5000),
    run('apt-config', ['dump'], 10000)
  ]);
  const efi = exists('/sys/firmware/efi');
  let secureBoot = null;
  if (efi) {
    try {
      const f = fs.readdirSync('/sys/firmware/efi/efivars').find(n => n.startsWith('SecureBoot-'));
      if (f) { const b = fs.readFileSync('/sys/firmware/efi/efivars/' + f); secureBoot = b[b.length - 1] === 1; }
    } catch { /* unreadable */ }
  }
  const sysctl = k => readText('/proc/sys/' + k.replace(/\./g, '/')).trim();
  const stamp = ['/var/lib/apt/periodic/update-success-stamp', '/var/cache/apt/pkgcache.bin'].find(exists);
  return {
    os: osr.PRETTY_NAME || 'Linux', kernel: kernel.out.trim(), ezyVersion: await installedEzyVersion(),
    live: isLive(), firmware: efi ? 'UEFI' : 'BIOS', secureBoot,
    firewall: { enabled: ufwConf.ENABLED === 'yes', active: ufwActive.out.trim() === 'active' },
    apparmor: { kernel: readText('/sys/module/apparmor/parameters/enabled').trim() === 'Y', active: aaActive.out.trim() === 'active' },
    encryption: lsblk.out.split('\n').some(t => t.trim() === 'crypt'),
    autoUpdates: /APT::Periodic::Unattended-Upgrade "1"/.test(aptCfg.out),
    lastRefresh: stamp ? fs.statSync(stamp).mtime.toISOString() : null,
    hardening: {
      kptr_restrict: sysctl('kernel.kptr_restrict'), ptrace_scope: sysctl('kernel.yama.ptrace_scope'),
      unprivileged_bpf_disabled: sysctl('kernel.unprivileged_bpf_disabled'), randomize_va_space: sysctl('kernel.randomize_va_space')
    },
    wifiPrivacy: exists('/etc/NetworkManager/conf.d/90-ezy-privacy.conf')
  };
}

async function listUpdates() {
  const r = await run('apt', ['list', '--upgradable'], 60000);
  return r.out.split('\n').filter(l => l.includes('[upgradable from')).map(l => {
    const m = l.match(/^([^/]+)\/(\S+)\s+(\S+)\s+\S+\s+\[upgradable from:\s*([^\]]+)\]/);
    return m ? { name: m[1], suite: m[2], version: m[3], from: m[4], security: /security/.test(m[2]) } : { name: l };
  });
}

async function ezyRelease() {
  const conf = parseEnvFile(readText('/etc/ezy/update.conf'));
  const repo = conf.EZY_REPO || '';
  const installed = await installedEzyVersion();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return { installed, error: 'No update source configured' };
  const r = await getJson(`https://api.github.com/repos/${repo}/releases/latest`);
  if (r.status === 404) return { installed, repo, error: 'No eZy OS release published yet' };
  if (!r.body || !r.body.tag_name) return { installed, repo, error: 'Could not reach the update server (offline?)' };
  const latest = r.body.tag_name.replace(/^v/i, '');
  const deb = (r.body.assets || []).find(a => /^ezy-desktop_.+_all\.deb$/.test(a.name));
  return {
    installed, repo, latest, name: r.body.name || r.body.tag_name, notes: r.body.body || '',
    published: r.body.published_at, url: r.body.html_url,
    updateAvailable: compareVersions(installed, latest) < 0 && !!deb, hasPackage: !!deb
  };
}

async function pendingCount() {
  if (isLive()) return 0;
  const r = await run('apt', ['list', '--upgradable'], 60000);
  return r.out.split('\n').filter(l => l.includes('[upgradable from')).length;
}

// Plain-text summary a user can paste into a support email
async function sysInfo() {
  const osr = parseEnvFile(readText('/etc/os-release'));
  const mem = readText('/proc/meminfo');
  const kb = k => { const m = mem.match(new RegExp('^' + k + ':\\s+(\\d+)', 'm')); return m ? Number(m[1]) : 0; };
  const gb = n => (n / 1048576).toFixed(1) + ' GB';
  const cpu = (readText('/proc/cpuinfo').match(/^model name\s*:\s*(.+)$/m) || [])[1] || 'unknown';
  const cores = (readText('/proc/cpuinfo').match(/^processor\s*:/gm) || []).length;
  const [kernel, gpu, disk, virt, up] = await Promise.all([
    run('uname', ['-r'], 5000), run('sh', ['-c', 'lspci 2>/dev/null | grep -Ei "vga|3d|display" | cut -d: -f3-'], 5000),
    run('df', ['-h', '--output=size,avail', '/'], 5000), run('systemd-detect-virt', [], 5000), run('uptime', ['-p'], 5000)
  ]);
  const d = disk.out.trim().split('\n').pop() || '';
  return [
    `System:   ${osr.PRETTY_NAME || 'eZy OS'} (eZy package ${await installedEzyVersion()})`,
    `Mode:     ${isLive() ? 'live session (USB/DVD)' : 'installed'}, ${exists('/sys/firmware/efi') ? 'UEFI' : 'BIOS'}`,
    `Machine:  ${virt.out.trim() === 'none' || !virt.out.trim() ? 'real PC' : 'virtual machine (' + virt.out.trim() + ')'}`,
    `Kernel:   ${kernel.out.trim()}`,
    `CPU:      ${cpu.trim()} (${cores} threads)`,
    `Memory:   ${gb(kb('MemTotal'))} total, ${gb(kb('MemAvailable'))} free`,
    `Graphics: ${gpu.out.trim().replace(/\n\s*/g, '; ') || 'unknown'}`,
    `Disk /:   ${d.trim().split(/\s+/).join(' size, ') + ' free'}`,
    `Uptime:   ${up.out.trim()}`
  ].join('\n');
}

// Web pages eZy Center may open in eZy Browser (fixed list, never user input)
// Support address: SUPPORT_EMAIL in /etc/ezy/support.conf (shown on Help and About)
const supportMail = () => {
  const m = parseEnvFile(readText('/etc/ezy/support.conf')).SUPPORT_EMAIL || '';
  return /^[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}$/i.test(m) ? m : '';
};
const LINKS = {
  gmail: () => supportMail() && 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(supportMail()) + '&su=' + encodeURIComponent('eZy OS help'),
  issues: () => 'https://github.com/SMRUTIRANJAN30/ezy-os/issues',
  github: () => 'https://github.com/SMRUTIRANJAN30/ezy-os',
  website: () => 'https://trysomenew.netlify.app/ezy-os'
};

// ---------------------------------------------------------------- jobs (one at a time)
const job = { running: false, task: null, code: null, log: '' };
function startJob(task) {
  if (job.running) return false;
  Object.assign(job, { running: true, task, code: null, log: '' });
  const args = task === 'check' ? [CHECKER] : [UPDATER, task];
  const child = spawn('pkexec', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const add = d => { job.log += d.toString(); if (job.log.length > 400000) job.log = job.log.slice(-300000); };
  child.stdout.on('data', add);
  child.stderr.on('data', add);
  child.on('error', e => { add(`\nCould not start updater: ${e.message}\n`); job.running = false; job.code = 1; });
  child.on('close', code => {
    job.running = false;
    job.code = code;
    if (code === 126 || code === 127) add('\nAuthentication was cancelled or failed.\n');
  });
  return true;
}

// Desktop tools eZy Center may open (fixed list, never user input)
const LAUNCH = {
  install:  () => isLive() ? ['ezy-install', []] : null,
  software: () => ['gnome-software', []],
  backup:   () => ['timeshift-launcher', []],
  firewall: () => ['gufw', []],
  printers: () => ['system-config-printer', []],
  bluetooth:() => ['blueman-manager', []],
  settings: () => ['xfce4-settings-manager', []],
  browser:  () => ['ezy-browser', []],
  terminal: () => ['xfce4-terminal', []]
};

// ---------------------------------------------------------------- HTTP
const sendJson = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}`);
  const p = url.pathname;
  try {
    if (p.startsWith('/api/')) {
      // Only the eZy Center page itself may call the API (blocks other websites)
      if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return sendJson(res, 403, { error: 'forbidden' });
      const write = req.method === 'POST';
      if (write && req.headers['sec-fetch-site'] !== 'same-origin') return sendJson(res, 403, { error: 'forbidden' });

      if (p === '/api/status' && !write) return sendJson(res, 200, await systemStatus());
      if (p === '/api/updates' && !write) return sendJson(res, 200, await listUpdates());
      if (p === '/api/pending' && !write) return sendJson(res, 200, { count: await pendingCount() });
      if (p === '/api/support' && !write) return sendJson(res, 200, { email: supportMail() });
      if (p === '/api/sysinfo' && !write) return sendJson(res, 200, { text: await sysInfo() });
      if (p === '/api/open' && write) {
        const make = LINKS[url.searchParams.get('link')];
        const link = make && make();
        if (!link) return sendJson(res, 400, { error: 'unknown link' });
        const child = spawn('ezy-browser', [link], { detached: true, stdio: 'ignore' });
        child.on('error', () => {});
        child.unref();
        return sendJson(res, 200, { ok: true });
      }
      if (p === '/api/ezy-release' && !write) return sendJson(res, 200, await ezyRelease());
      if (p === '/api/changelog' && !write) return sendJson(res, 200, { text: readText(path.join(SHARE, 'CHANGELOG.md'), 'No changelog found.') });
      if (p === '/api/job' && !write) return sendJson(res, 200, job);
      if (p === '/api/autostart') {
        // Per-user override of /etc/xdg/autostart/ezy-welcome.desktop
        const dir = path.join(process.env.XDG_CONFIG_HOME || path.join(require('os').homedir(), '.config'), 'autostart');
        const file = path.join(dir, 'ezy-welcome.desktop');
        if (write) {
          const enabled = url.searchParams.get('enabled') === '1';
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(file, `[Desktop Entry]
Type=Application
Name=eZy Welcome
Exec=ezy-center --welcome
Hidden=${enabled ? 'false' : 'true'}
`);
          return sendJson(res, 200, { enabled });
        }
        return sendJson(res, 200, { enabled: !/^Hidden=true/m.test(readText(file)) });
      }
      if (p === '/api/run' && write) {
        const task = url.searchParams.get('task');
        if (!['system', 'ezy', 'check'].includes(task)) return sendJson(res, 400, { error: 'unknown task' });
        return sendJson(res, startJob(task) ? 200 : 409, job);
      }
      if (p === '/api/launch' && write) {
        const entry = LAUNCH[url.searchParams.get('app')];
        const cmd = entry && entry();
        if (!cmd) return sendJson(res, 400, { error: 'not available' });
        const child = spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore' });
        child.on('error', () => {});
        child.unref();
        return sendJson(res, 200, { ok: true });
      }
      return sendJson(res, 404, { error: 'not found' });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    let rel = decodeURIComponent(p);
    if (rel === '/') rel = '/index.html';
    const file = path.resolve(PUBLIC_DIR, '.' + rel);
    if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  } catch (e) {
    sendJson(res, 500, { error: e.message });
  }
});

if (require.main === module) {
  server.listen(PORT, HOST, () => console.log(`eZy Center on http://${HOST}:${PORT}`));
}
module.exports = { compareVersions, parseEnvFile };
