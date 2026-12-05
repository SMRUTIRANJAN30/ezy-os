const http = require('http');
const fs = require('fs');
const path = require('path');
const https = require('https');
const { URL } = require('url');
const { spawn } = require('child_process');

// Browser engine + profile, provided by the ezy-browser launcher
const ENGINE = process.env.EZY_ENGINE || '';
const ENGINE_PROFILE = process.env.EZY_PROFILE || '';

// Engine pages the UI may open. Fixed list: no user input reaches the command line.
const ENGINE_PAGES = {
  'new-window': ['--new-window', 'about:blank'],
  'downloads':  ['chrome://downloads'],
  'passwords':  ['chrome://password-manager/passwords'],
  'extensions': ['chrome://extensions'],
  'import':     ['chrome://settings/importData'],
  'clear-data': ['chrome://settings/clearBrowserData'],
  'settings':   ['chrome://settings']
};

const PORT = process.env.PORT || 3030;
const PUBLIC_DIR = path.resolve(__dirname);
// Listen on loopback only: the browser UI is local, nothing else may reach it.
const HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function fetchJson(targetUrl) {
  return new Promise((resolve) => {
    try {
      const client = targetUrl.startsWith('https') ? https : http;
      client.get(targetUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 EzyBrowser/1.0'
        }
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            resolve(JSON.parse(data));
          } catch {
            resolve(null);
          }
        });
      }).on('error', () => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Allow': 'GET, HEAD' });
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host}`);

  // 1. LIVE SEARCH API (Supports real search queries)
  if (parsedUrl.pathname === '/api/search') {
    const q = parsedUrl.searchParams.get('q');
    if (!q || !q.trim()) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing query parameter q' }));
      return;
    }

    const query = q.trim();

    try {
      // Fetch in parallel: Wikipedia OpenSearch + DuckDuckGo Instant Answer
      const [wikiSearch, ddgData] = await Promise.all([
        fetchJson(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=8&format=json`),
        fetchJson(`https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1`)
      ]);

      const results = [];
      let instantAnswer = null;

      // Check DuckDuckGo instant answer
      if (ddgData && ddgData.Heading && (ddgData.Abstract || ddgData.AbstractText)) {
        instantAnswer = {
          heading: ddgData.Heading,
          snippet: ddgData.Abstract || ddgData.AbstractText,
          source: ddgData.AbstractSource || 'DuckDuckGo Knowledge',
          url: ddgData.AbstractURL || '',
          image: ddgData.Image ? (ddgData.Image.startsWith('http') ? ddgData.Image : `https://duckduckgo.com${ddgData.Image}`) : null
        };
      }

      // Format Wikipedia search results
      if (Array.isArray(wikiSearch) && wikiSearch.length >= 4) {
        const titles = wikiSearch[1] || [];
        const snippets = wikiSearch[2] || [];
        const urls = wikiSearch[3] || [];

        for (let i = 0; i < titles.length; i++) {
          results.push({
            title: titles[i],
            snippet: snippets[i] || `Read comprehensive encyclopedia analysis on ${titles[i]} with zero ad-tracking or commercial profiling.`,
            url: urls[i]
          });
        }
      }

      // If instant answer was not available from DDG, try Wikipedia summary of top result
      if (!instantAnswer && results.length > 0) {
        const topTitle = results[0].title;
        const wikiSummary = await fetchJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`);
        if (wikiSummary && wikiSummary.extract) {
          instantAnswer = {
            heading: wikiSummary.title,
            snippet: wikiSummary.extract,
            source: 'Wikipedia Encyclopedia',
            url: wikiSummary.content_urls ? wikiSummary.content_urls.desktop.page : results[0].url,
            image: wikiSummary.thumbnail ? wikiSummary.thumbnail.source : null
          };
        }
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        query: query,
        instantAnswer: instantAnswer,
        results: results
      }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Search failed', details: e.message }));
    }
    return;
  }

  // 2. OPEN AN ENGINE PAGE (web pages cannot open chrome:// URLs themselves)
  if (parsedUrl.pathname === '/api/engine') {
    // Only the eZy UI itself may ask (blocks other websites from triggering it)
    const site = req.headers['sec-fetch-site'];
    const args = ENGINE_PAGES[parsedUrl.searchParams.get('page')];
    if (site !== 'same-origin' || !args || !ENGINE) {
      res.writeHead(site !== 'same-origin' ? 403 : 400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false }));
      return;
    }
    const engineArgs = ENGINE_PROFILE ? [`--user-data-dir=${ENGINE_PROFILE}`, ...args] : args;
    const child = spawn(ENGINE, engineArgs, { detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  // 3. STATIC FILES (only files inside the app folder)
  let pathname;
  try {
    pathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=UTF-8' });
    res.end('400 Bad Request');
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  const filePath = path.resolve(PUBLIC_DIR, '.' + pathname);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=UTF-8' });
    res.end('403 Forbidden');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
        res.end('404 Not Found — eZy Browser');
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=UTF-8' });
        res.end(`500 Server Error: ${err.code}`);
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`eZy Browser server running at: http://${HOST}:${PORT}`);
});
