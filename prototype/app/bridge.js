// Hopover prototype bridge: tells the shell which screen is open and carries the theme choice.
(function () {
  var file = location.pathname.split('/').pop() || '';
  var name = decodeURIComponent(file.replace(/\.html$/, ''));
  var theme = location.pathname.indexOf('/s/light/') >= 0 ? 'light' : 'dark';
  var h = location.hash.slice(1);
  window.__hopPref = (h === 'light' || h === 'dark' || h === 'system') ? h : 'system';
  function post(m) { try { parent.postMessage(m, '*'); } catch (e) {} }
  window.hopTheme = function (p) { window.__hopPref = p; post({ hop: 'pref', pref: p }); };
  addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.hop === 'pref') {
      window.__hopPref = d.pref;
      if (window.__dcInst && window.__dcInst.state) { delete window.__dcInst.state.theme; window.__dcInst.forceUpdate(); }
    }
  });
  post({ hop: 'at', screen: name, theme: theme });
  // keep the theme choice on every link inside the app
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    if (/^[A-Za-z0-9-]+\.html$/.test(href)) { e.preventDefault(); location.href = href + '#' + window.__hopPref; }
  }, true);
  // screens that move on by themselves in the real app
  var AUTO = { 'Splash': ['Welcome', 3400], 'Loading': ['Here', 1900], 'Photo-uploading': ['Photos', 2800] };
  if (AUTO[name]) setTimeout(function () { location.href = AUTO[name][0] + '.html#' + window.__hopPref; }, AUTO[name][1]);
})();
