// eZy OS website: live release info from GitHub, small UI touches.
(function () {
  var REPO = 'SMRUTIRANJAN30/ezy-os';
  var $ = function (id) { return document.getElementById(id); };

  $('yr').textContent = new Date().getFullYear();

  // Nav border when scrolled
  var nav = document.querySelector('.nav');
  var onScroll = function () { nav.classList.toggle('scrolled', window.scrollY > 8); };
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // Reveal on scroll
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    document.querySelectorAll('.feat, .steps li, .panel, .nitem, .checks li, .dl, .head').forEach(function (el) {
      el.classList.add('reveal'); io.observe(el);
    });
  }

  // Latest release (falls back to the static links if the API is unavailable)
  var gb = function (n) { return (n / 1073741824).toFixed(1) + ' GB'; };
  fetch('https://api.github.com/repos/' + REPO + '/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
    .then(function (r) { if (!r.ok) throw r.status; return r.json(); })
    .then(function (rel) {
      var v = (rel.tag_name || '').replace(/^v/, '');
      var iso = null, sha = null;
      (rel.assets || []).forEach(function (a) {
        if (/\.iso$/.test(a.name)) iso = a;
        if (/\.iso\.sha256$/.test(a.name)) sha = a;
      });
      document.querySelector('[data-rel="label"]').textContent = 'eZy OS ' + v + ' is available';
      $('dl-version').textContent = 'eZy OS ' + v;
      $('hero-dl-txt').textContent = 'Download eZy OS ' + v + ' (latest)';
      $('f-ver').textContent = v;
      if (rel.published_at) {
        $('f-date').textContent = new Date(rel.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
      }
      if (iso) {
        $('dl-iso').href = $('hero-dl').href = iso.browser_download_url;
        $('dl-iso').textContent = 'Download latest ISO (' + gb(iso.size) + ')';
        $('f-size').textContent = gb(iso.size);
        $('hero-meta').textContent = 'Version ' + v + ' · ' + gb(iso.size) + ' ISO · Free and open source';
      }
      if (sha) $('dl-sha').href = sha.browser_download_url;
    })
    .catch(function () { /* keep static links to the releases page */ });
})();

// "What's new" describes 2.2: mark it as upcoming while an older release is the latest.
(function () {
  fetch('https://api.github.com/repos/SMRUTIRANJAN30/ezy-os/releases/latest')
    .then(function (r) { return r.json(); })
    .then(function (rel) {
      var p = (rel.tag_name || '').replace(/^v/, '').split('.').map(Number);
      if (p[0] < 2 || (p[0] === 2 && p[1] < 2)) document.getElementById('wn-tag').textContent = 'Coming next';
    }).catch(function () {});
})();
