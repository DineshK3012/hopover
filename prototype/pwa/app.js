// Hopover app layer: runs inside every screen. Fills the kit's screens with live demo data and makes them work.
(function () {
  var H = window.HOP, P = H.P;
  var NAME = decodeURIComponent((location.pathname.split('/').pop() || '').replace(/\.html$/, ''));
  var THEME = location.pathname.indexOf('/s/light/') >= 0 ? 'light' : 'dark';
  var inShell = window.parent !== window;
  function post(m) { if (inShell) try { parent.postMessage(m, '*'); } catch (e) {} }
  window.__hopPref = H.pref();
  try { if (inShell && parent.document.body.classList.contains('phone')) document.documentElement.classList.add('ph'); } catch (e) {}
  function zoomFit() {
    if (!document.documentElement.classList.contains('ph')) return;
    var w = document.documentElement.clientWidth || innerWidth, h = document.documentElement.clientHeight || innerHeight;
    var z = Math.min(.9, Math.max(.82, w / 430)), st = document.documentElement.style;
    st.setProperty('--z', z); st.setProperty('--zw', (w / z) + 'px'); st.setProperty('--zh', (h / z) + 'px');
  }
  zoomFit(); addEventListener('resize', zoomFit);
  var hop = window.hop = {
    go: function (to, mode) { if (inShell) post({ hop: 'nav', to: to, mode: mode || 'push' }); else location.href = to + '.html'; },
    toast: function (t) { if (inShell) post({ hop: 'toast', text: t }); },
    setTheme: function (p) { try { localStorage.setItem('hop-theme', p); } catch (e) {} window.__hopPref = p; post({ hop: 'pref', pref: p }); }
  };
  window.hopTheme = hop.setTheme;

  // per-screen UI choices (toggles, segments) are kept on the phone
  var UIK = 'hop-ui-' + NAME;
  window.__restoreState = function () { try { var o = JSON.parse(localStorage.getItem(UIK) || '{}'); delete o.theme; return o; } catch (e) { return {}; } };
  window.__saveState = function (st) { try { var o = Object.assign({}, st); delete o.theme; localStorage.setItem(UIK, JSON.stringify(o)); } catch (e) {} };

  // every in-app link goes through the shell, so screens slide like a native app
  document.addEventListener('click', function (e) {
    if (e.hopDone) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var m = (a.getAttribute('href') || '').match(/^([A-Za-z0-9-]+)\.html$/);
    if (!m) return;
    e.preventDefault();
    hop.go(m[1], a.closest('.tabbar,.seg') ? 'tab' : 'push');
  });
  function done(e) { e.preventDefault(); e.hopDone = true; }

  // ---------- text and photo substitution ----------
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function subst(root, pairs, cls) {
    pairs = pairs.filter(function (p) { return p[1] != null && p[0] !== String(p[1]); });
    if (pairs.length) {
      var map = {}; pairs.forEach(function (p) { map[p[0]] = String(p[1]); });
      var keys = Object.keys(map).sort(function (a, b) { return b.length - a.length; });
      var re = new RegExp(keys.map(esc).join('|'), 'g');
      var rep = function (v) { return v.replace(re, function (k) { return map[k]; }); };
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n, list = [];
      while ((n = w.nextNode())) list.push(n);
      list.forEach(function (n) { var v = rep(n.data); if (v !== n.data) n.data = v; });
      root.querySelectorAll('[aria-label],[placeholder]').forEach(function (el) {
        ['aria-label', 'placeholder'].forEach(function (a) { var v = el.getAttribute(a); if (v) { var r = rep(v); if (r !== v) el.setAttribute(a, r); } });
      });
      root.querySelectorAll('textarea').forEach(function (t) { t.value = t.textContent; });
    }
    if (cls) {
      var hits = Object.keys(cls).map(function (k) { return [k, cls[k], [].slice.call(root.querySelectorAll('.' + k))]; });
      hits.forEach(function (h) { h[2].forEach(function (el) { el.classList.remove(h[0]); el.classList.add(h[1]); }); });
    }
  }
  function D(p) {
    return [['Mila, 27', p.n + ', ' + p.age], ['Product designer · St Petersburg', p.job + ' · ' + p.city], ['Designer · St Petersburg', p.jobS + ' · ' + p.city],
      ['Window seat + a sketchbook. I draw the gate crowd, never their faces.', p.a1], ['Window seat + a sketchbook', p.a1s], ['Best airport ritual', p.q1],
      ["A layover I'd happily repeat", p.q2], ['Six hours in Doha, one bad coffee, one great stranger and a long talk about fonts.', p.a2],
      ['What are you sketching today?', p.open[0]], ['Window or aisle, honestly?', p.open[1]], ['Coffee at Runway Café?', p.open[2]],
      ["A fintech PM who reads on layovers? What's in your bag?", p.note], ['“My airport ritual… filter coffee and a window seat”', '“' + p.q1 + '… ' + p.a1s.toLowerCase() + '”'],
      ['“Your bookshop hack is real. Coffee before we board?”', '“' + p.note + '”'], ['Filter coffee: how strong?', p.open[0]], ['Best seat in T3?', p.open[1]],
      ['Designing anything fun?', p.open[2]], ['her prompt', p.pro + ' prompt'], ['~45 min', p.free], ['~45m', p.freeS], ['~40 min', p.ov], ['2 min', p.walk], ['Mila', p.n]];
  }
  function N(p) {
    var t = [['Cole, 34', p.n + ', ' + p.age], ['Founder, climate tech · Denver', p.role + ' · ' + p.city], ['Founder · climate tech startup, Denver', p.roleL + ', ' + p.city],
      ['Fundraising, Hiring', p.help2], ['Fundraising', p.help[0]], ['Hiring early teams', p.help[1]], ['Go-to-market in India', p.help[2]],
      ['Design partners', p.look[0]], ['A founding ops lead', p.look[1]], ['Climate tech', p.ind], ['Happy to talk design partners. Find me at The Book Lounge.', p.meetLine],
      ["Hi Cole, I'm a product lead in fintech, here for about an hour. Would love 15 min on how you found your first design partners.", 'Hi ' + p.n + ", I'm a product lead in fintech, here for about an hour. Would love 15 min on " + p.topic + '.'],
      ['why him', 'why ' + p.obj], ['~1h', p.freeS], ['~55 min', p.ov], ['Cole', p.n]];
    var e0 = [['2021–now', 'Founder & CEO, grid battery startup', 'Seed-funded · 18 people'], ['2015–21', 'Energy consultant', 'Utilities and solar parks across the American Southwest'], ['2013', 'B.Tech, electrical engineering', '']];
    e0.forEach(function (row, i) { row.forEach(function (s, j) { if (s) t.push([s, p.exp[i][j]]); }); });
    return t;
  }
  function C(p) { var she = p.pro === 'her'; return [["He isn't told", she ? "She isn't told" : "He isn't told"], ["He can't see you", she ? "She can't see you" : "He can't see you"], ['Ryan', p.n], ['his prompt', p.pro + ' prompt'], ['“Best layover hack…”', '“' + p.q1 + '…”'], ['Dating · ', p.mode === 'n' ? 'Networking · ' : 'Dating · '], ['~40 min', p.free]]; }
  function ME() { var m = H.s.me; return [['Anastasia, 31', m.name + ', ' + m.age], ['Anastasia', m.name], ['ananya@', m.name.toLowerCase() + '@']]; }
  function pick(mode) { var f = H.s.focus, p = P[f]; if (p && p.mode === mode && p.replies) return f; return mode === 'n' ? 'cole' : 'mila'; }

  var D_SCREENS = ['Here', 'Profile-detail', 'Like-sheet', 'Match', 'Chat-new-match', 'Photo-viewer'];
  var N_SCREENS = ['Here-networking', 'Profile-detail-networking', 'Connect-sheet', 'Networking-match'];
  var C_SCREENS = ['Chat-thread', 'Meetup-propose', 'Meetup-confirmed', 'Meetup-checkin', 'Share-meetup', 'Report', 'Block-confirm', 'Safety-sheet', 'Report-sent'];
  var MEET = ['Meetup-confirmed', 'Meetup-checkin', 'Share-meetup'];

  function personFor() {
    var s = H.s;
    if (NAME === 'Here') return H.deck('d')[0];
    if (NAME === 'Here-networking') return H.deck('n')[0];
    if (MEET.indexOf(NAME) >= 0 && s.meetup) return s.meetup.pid;
    if (D_SCREENS.indexOf(NAME) >= 0) return pick('d');
    if (N_SCREENS.indexOf(NAME) >= 0) return pick('n');
    if (C_SCREENS.indexOf(NAME) >= 0 && !(s.chats[s.focus] && s.matches.concat(['ethan', 'vera']).indexOf(s.focus) >= 0)) return 'ryan';
    return s.focus && P[s.focus] ? s.focus : 'ryan';
  }

  // ---------- my photo ----------
  function myPhotoCss() {
    var ph = H.s.me.photo, st = document.getElementById('hop-me');
    if (!st) { st = document.createElement('style'); st.id = 'hop-me'; document.head.appendChild(st); }
    st.textContent = ph ? 'html .pt-1,html .pt-4{background-image:url(' + ph + ')!important;background-size:cover;background-position:center}' : '';
  }
  function choosePhoto() {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var img = new Image(), url = URL.createObjectURL(f);
      img.onload = function () {
        var k = Math.min(1, 720 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        H.load(); H.s.me.photo = c.toDataURL('image/jpeg', .82); H.save(); myPhotoCss(); hop.toast('Main photo updated');
      };
      img.src = url;
    };
    inp.click();
  }

  // ---------- trip clock ----------
  function hm(min) { return Math.floor(min / 60) + ':' + String(min % 60).padStart(2, '0'); }
  function tick() {
    var left = H.tripLeft(), t = hm(left);
    document.querySelectorAll('.flap[data-trip]').forEach(function (f) {
      var ds = f.querySelectorAll('i'), digits = t.replace(':', '');
      if (ds.length === 3) { ds[0].textContent = digits[0]; ds[1].textContent = digits[1]; ds[2].textContent = digits[2]; }
      f.setAttribute('aria-label', t);
    });
    document.querySelectorAll('[data-meet]').forEach(function (f) {
      var m = H.s.meetup; if (!m) return;
      var sec = Math.max(0, Math.round((m.at - Date.now()) / 1000)), mm = String(Math.min(99, Math.floor(sec / 60))).padStart(2, '0'), ss = String(sec % 60).padStart(2, '0');
      var ds = f.querySelectorAll('i'), all = mm + ss;
      if (ds.length === 4) ds.forEach(function (d, i) { d.textContent = all[i]; });
    });
  }
  setInterval(tick, 1000);

  function msgPreview(pid) { var l = H.last(pid); return l ? (l[0] === 'm' ? 'You: ' : '') + l[1] : ''; }
  function clock(t) { var d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

  // ---------- like / pass ----------
  function doLike(id, note) {
    H.load(); var s = H.s, p = P[id];
    if (s.liked.indexOf(id) < 0) s.liked.push(id);
    if (note) s.notes[id] = note;
    if (p.likesYou || p.matchOnLike) {
      H.save(); H.match(id);
      H.say(id, 't', p.note); if (note) H.say(id, 'm', note);
      H.load(); H.s.unread[id] = 1; H.save();
      hop.go(p.mode === 'n' ? 'Networking-match' : 'Match', 'push');
      return true;
    }
    H.save();
    if (p.likeBack) post({ hop: 'likeback', pid: id, ms: p.likeBack });
    hop.toast((p.mode === 'n' ? 'Request sent to ' : 'Like sent to ') + p.n + '. You will hear if ' + (p.pro === 'her' ? 'she' : 'he') + ' says yes.');
    return false;
  }
  function doPass(id) { H.load(); if (H.s.passed.indexOf(id) < 0) H.s.passed.push(id); H.save(); }

  // ---------- screen binders ----------
  var B = {};
  function deckBinder(mode, empty) {
    return function (root) {
      var ids = H.deck(mode);
      if (!ids.length) { hop.go(empty, 'replace'); return; }
      var id = ids[0];
      H.load(); H.s.focus = id; H.s.mode = mode; H.save();
      var chip = [].slice.call(root.querySelectorAll('.chip')).find(function (c) { return /here now|open to meet/.test(c.textContent); });
      if (chip) chip.lastChild.data = mode === 'd' ? '1 of ' + ids.length + ' here now' : '1 of ' + ids.length + ' open to meet';
      var card = root.querySelector('.ticket'), link = card && card.querySelector('a.hc');
      if (window.__swapIn && card) { card.animate([{ opacity: 0, transform: 'scale(.94) translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)' }); window.__swapIn = 0; }
      function next(dir) {
        if (dir > 0) { if (doLike(id, '')) return; } else doPass(id);
        card.style.transition = 'transform .32s cubic-bezier(.4,0,.2,1), opacity .32s';
        card.style.transform = 'translateX(' + (dir * 130) + '%) rotate(' + (dir * 14) + 'deg)'; card.style.opacity = '0';
        setTimeout(function () { window.__swapIn = 1; window.__dcInst.forceUpdate(); }, 300);
      }
      var passBtn = root.querySelector('button[aria-label^="Pass on"]');
      if (passBtn) passBtn.addEventListener('click', function () { next(-1); });
      // swipe the card: right to like, left to pass
      if (card) {
        var x0 = null, y0 = 0, dx = 0, moved = false;
        card.addEventListener('pointerdown', function (e) { if (e.target.closest('button,.stub a')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; moved = false; card.style.transition = 'none'; });
        card.addEventListener('pointermove', function (e) {
          if (x0 == null) return; dx = e.clientX - x0;
          if (!moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - y0)) { moved = true; try { card.setPointerCapture(e.pointerId); } catch (er) {} }
          if (moved) card.style.transform = 'translateX(' + dx + 'px) rotate(' + (dx / 22) + 'deg)';
        });
        var end = function () {
          if (x0 == null) return; x0 = null;
          if (moved && Math.abs(dx) > 90) next(dx > 0 ? 1 : -1);
          else { card.style.transition = 'transform .3s cubic-bezier(.34,1.56,.64,1)'; card.style.transform = ''; }
        };
        card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
        card.addEventListener('click', function (e) { if (moved) { done(e); e.stopPropagation(); moved = false; } }, true);
        card.style.touchAction = 'pan-y';
      }
    };
  }
  B['Here'] = deckBinder('d', 'Empty-here');
  B['Here-networking'] = deckBinder('n', 'Empty-here');

  B['Profile-detail'] = function (root) {
    var id = pick('d');
    var pass = root.querySelector('button[aria-label^="Pass on"]');
    if (pass) pass.addEventListener('click', function () { doPass(id); hop.go('Here', 'back'); });
  };

  function sheetSend(root, areaSel, id, after) {
    var ta = root.querySelector(areaSel);
    root.querySelectorAll('a.btn').forEach(function (a) {
      if (!/Match|Networking-match/.test(a.getAttribute('href') || '')) return;
      var withNote = /btn-primary/.test(a.className);
      a.addEventListener('click', function (e) { done(e); if (!doLike(id, withNote && ta ? ta.value.trim() : '')) hop.go(after, 'back'); });
    });
    return ta;
  }
  B['Like-sheet'] = function (root) {
    var id = pick('d'), ta = sheetSend(root, '#ls-note', id, 'Here');
    var count = [].slice.call(root.querySelectorAll('*')).find(function (el) { return !el.children.length && /^\d+\/140$/.test(el.textContent.trim()); });
    ta.value = ''; var upd = function () { if (count) count.textContent = ta.value.length + '/140'; }; upd();
    ta.addEventListener('input', upd);
    root.querySelectorAll('button.chip').forEach(function (c) { c.addEventListener('click', function () { ta.value = c.textContent.trim(); upd(); ta.focus(); }); });
  };
  B['Connect-sheet'] = function (root) {
    var id = pick('n'); sheetSend(root, '#cs-note', id, 'Here-networking');
    var chips = root.querySelectorAll('button[role=radio]');
    chips.forEach(function (c) { c.addEventListener('click', function () { chips.forEach(function (x) { x.classList.toggle('on', x === c); x.setAttribute('aria-checked', x === c); }); }); });
  };
  B['Networking-match'] = function (root) {
    var id = pick('n');
    root.querySelectorAll('button.btn').forEach(function (b) {
      if (/Exchange contact/.test(b.textContent)) b.addEventListener('click', function () { H.say(id, 'm', 'Here is my contact card. Let us stay in touch.'); post({ hop: 'sent', pid: id, text: 'contact' }); hop.toast('Contact card sent to ' + P[id].n); });
    });
  };
  B['Chat-new-match'] = function (root) {
    var id = pick('d');
    root.querySelectorAll('button.chip, a.chip').forEach(function (c) {
      c.addEventListener('click', function (e) { done(e); H.say(id, 'm', c.textContent.trim()); post({ hop: 'sent', pid: id, text: c.textContent }); hop.go('Chat-thread', 'push'); });
    });
  };

  B['Likes'] = function (root) {
    var cards = root.querySelectorAll('a.lk'); if (!cards.length) return;
    var tplD = cards[0], tplN = cards[1] || cards[0], grid = tplD.parentNode;
    var tabs = root.querySelectorAll('[role=tab]'), which = window.__likesTab || 0;
    var s = H.s;
    var likedYou = Object.keys(P).filter(function (id) { var p = P[id]; return p.likesYou && s.matches.indexOf(id) < 0 && s.passed.indexOf(id) < 0 && s.blocked.indexOf(id) < 0; });
    var youLiked = s.liked.filter(function (id) { return s.matches.indexOf(id) < 0; });
    if (tabs[0]) tabs[0].textContent = 'Liked you (' + likedYou.length + ')';
    tabs.forEach(function (t, i) {
      t.classList.toggle('on', i === which); t.setAttribute('aria-selected', i === which);
      t.addEventListener('click', function () { window.__likesTab = i; window.__dcInst.forceUpdate(); });
    });
    var list = which ? youLiked : likedYou;
    grid.innerHTML = '';
    list.forEach(function (id) {
      var p = P[id], c = (p.mode === 'n' ? tplN : tplD).cloneNode(true);
      c.setAttribute('href', p.mode === 'n' ? 'Profile-detail-networking.html' : 'Profile-detail.html');
      c.setAttribute('aria-label', p.n + ', ' + p.age + '. Open profile');
      var ph = c.querySelector('.photo'); ph.className = ph.className.replace(/pt-\d+/, 'pt-' + p.ph);
      c.querySelector('.over span').textContent = p.n + ', ' + p.age;
      c.querySelector('.t-label').textContent = which ? 'Waiting for a like back' : p.via;
      c.querySelector('q').textContent = which ? (s.notes[id] || p.a1s) : p.note;
      var chips = c.querySelectorAll('.chip'), last = chips[chips.length - 1];
      last.className = 'chip t-mono'; last.style.cssText = 'margin-top:auto;align-self:flex-start;height:26px;font:500 13px/1 var(--mono)'; last.textContent = p.free;
      c.addEventListener('click', function () { H.load(); H.s.focus = id; H.save(); });
      grid.appendChild(c);
    });
    if (!list.length) grid.innerHTML = '<p class="t-small" style="grid-column:1/-1;text-align:center;margin:40px 0">' + (which ? 'No likes waiting. Go say hi to someone on Here.' : 'No new likes right now. Likes from people in your zone show up here.') + '</p>';
  };

  B['Chats'] = function (root) {
    var s = H.s;
    var pin = root.querySelector('a[href^="Meetup-confirmed"]');
    if (pin) {
      if (s.meetup && s.matches.indexOf(s.meetup.pid) >= 0) {
        subst(pin, [['Meetup with Ryan', 'Meetup with ' + P[s.meetup.pid].n], ['Runway Café', s.meetup.place], ['in 18 min', 'in ' + Math.max(0, Math.round((s.meetup.at - Date.now()) / 60000)) + ' min']]);
      } else pin.remove();
    }
    var rows = root.querySelectorAll('a.row.ch'); if (!rows.length) return;
    var tpl = rows[0], parent = tpl.parentNode, sec2 = parent.querySelectorAll('.sec')[1];
    [rows[0], rows[1], rows[2]].forEach(function (r) { if (r) r.remove(); });
    var ids = s.matches.filter(function (id) { return s.blocked.indexOf(id) < 0; })
      .sort(function (a, b) { return ((H.last(b) || [0, 0, 0])[2]) - ((H.last(a) || [0, 0, 0])[2]); });
    ids.forEach(function (id) {
      var p = P[id], r = tpl.cloneNode(true), un = s.unread[id] || 0;
      r.dataset.pid = id;
      var av = r.querySelector('.avatar'); av.className = av.className.replace(/pt-\d+/, 'pt-' + p.ph);
      r.querySelector('.nm').firstChild.data = p.n + ' ';
      var msg = r.querySelector('.msg'); msg.textContent = msgPreview(id); msg.style.color = un ? '' : 'var(--text-2)';
      r.querySelector('.t-label').textContent = p.free;
      var ct = r.querySelector('.ct');
      if (un) { ct.textContent = un; ct.setAttribute('aria-label', un + ' unread'); } else ct.replaceWith(Object.assign(document.createElement('span'), { style: 'height:22px' }));
      parent.insertBefore(r, sec2 || null);
    });
    parent.querySelectorAll('a.row.ch').forEach(function (r) {
      var pid = r.dataset.pid || (/Ethan/.test(r.textContent) ? 'ethan' : /Vera/.test(r.textContent) ? 'vera' : '');
      r.addEventListener('click', function () { H.load(); H.s.focus = pid; H.save(); });
    });
    var q = root.querySelector('input[type=search]');
    if (q) q.addEventListener('input', function () { var v = q.value.toLowerCase(); parent.querySelectorAll('a.row.ch').forEach(function (r) { r.style.display = r.textContent.toLowerCase().indexOf(v) >= 0 ? '' : 'none'; }); });
  };

  var typingEl = null;
  B['Chat-thread'] = function (root) {
    var id = personFor(), p = P[id];
    H.load(); H.s.unread[id] = 0; H.save();
    if (p.old) { var hd = root.querySelector('header .t-label span'); if (hd) hd.textContent = p.old; }
    var box = root.querySelector('.msgs'); typingEl = box.querySelector('.typing'); if (typingEl) typingEl.remove();
    function draw() {
      H.load();
      [].slice.call(box.children).slice(1).forEach(function (c) { c.remove(); });
      var msgs = H.s.chats[id] || [], lastT = 0;
      msgs.forEach(function (m, i) {
        if (m[2] - lastT > 5 * 60000) {
          var st = document.createElement('div'); st.className = 'stamp';
          st.style.cssText = 'align-self:center;display:flex;align-items:center;gap:10px';
          st.innerHTML = '<i style="width:40px;height:1px;background:var(--line-2)"></i>' + (i ? clock(m[2]) : 'Today · ' + clock(m[2])) + '<i style="width:40px;height:1px;background:var(--line-2)"></i>';
          box.appendChild(st);
        }
        lastT = m[2];
        var b = document.createElement('div'); b.className = 'bub ' + (m[0] === 'm' ? 'out' : 'in'); b.textContent = m[1]; box.appendChild(b);
      });
      var lm = msgs[msgs.length - 1];
      if (lm && lm[0] === 'm') { var sn = document.createElement('div'); sn.className = 'stamp'; sn.style.cssText = 'align-self:flex-end'; sn.textContent = 'Delivered · ' + clock(lm[2]); box.appendChild(sn); }
      if (typingEl && window.__typing === id) box.appendChild(typingEl);
      box.scrollTop = box.scrollHeight;
    }
    window.__drawChat = draw; draw();
    var form = root.querySelector('form.cmp'), inp = form && form.querySelector('input'), sendBtn = form && form.querySelector('button[aria-label=Send]');
    function send(text) { text = (text || '').trim(); if (!text) return; H.say(id, 'm', text); draw(); post({ hop: 'sent', pid: id, text: text }); }
    if (form) {
      form.addEventListener('submit', function (e) { e.preventDefault(); send(inp.value); inp.value = ''; });
      sendBtn.addEventListener('click', function () { send(inp.value); inp.value = ''; inp.focus(); });
      inp.setAttribute('enterkeyhint', 'send');
      form.querySelector('button[aria-label="Add photo"]').addEventListener('click', function () { hop.toast('Photos in chat come in the real app'); });
    }
    root.querySelectorAll('button.chip').forEach(function (c) {
      if (/Share my zone/.test(c.textContent)) c.addEventListener('click', function () { send("I'm in Zone B, after security, near the bookshop."); });
    });
    if (p.old) { if (form) form.style.display = 'none'; root.querySelectorAll('.sg').forEach(function (c) { c.style.display = 'none'; }); }
  };

  B['Meetup-propose'] = function (root) {
    var id = personFor(), msgs = H.s.chats[id] || [];
    var them = msgs.filter(function (m) { return m[0] === 't'; }).pop(), mine = msgs.filter(function (m) { return m[0] === 'm'; }).pop();
    subst(root, [['Runway Café works. See you there.', them ? them[1] : ''], ['Grabbing a table by the window.', mine ? mine[1] : '']]);
    var send = [].slice.call(root.querySelectorAll('a.btn')).find(function (a) { return /Meetup-confirmed/.test(a.getAttribute('href')); });
    send && send.addEventListener('click', function (e) {
      var pl = root.querySelector('input[name=place]:checked'), wh = root.querySelector('input[name=when]:checked');
      var place = pl ? pl.getAttribute('aria-label') : 'Runway Café';
      var whenTxt = wh ? wh.closest('label').textContent.trim() : 'In 15 min', mins = parseInt((whenTxt.match(/\d+/) || [5])[0], 10);
      var walk = { 'Runway Café': '4 min', 'The Book Lounge': '6 min', 'Food Hall B': '2 min' }[place] || '4 min';
      H.load(); H.s.meetup = { pid: id, place: place, walk: walk, at: Date.now() + mins * 60000 }; H.save();
      var txt = 'Meetup suggested: ' + place + ' · ' + (/Now/.test(whenTxt) ? 'now' : whenTxt.toLowerCase());
      H.say(id, 'm', txt); post({ hop: 'sent', pid: id, text: 'meet' });
    });
  };
  B['Meetup-confirmed'] = function (root) {
    var m = H.s.meetup; if (!m) { hop.go('Chats', 'replace'); return; }
    var f = [].slice.call(root.querySelectorAll('.flap')).find(function (x) { return x.querySelectorAll('i').length === 4; });
    if (f) f.setAttribute('data-meet', '');
    root.querySelectorAll('button.btn').forEach(function (b) {
      if (/Cancel meetup/.test(b.textContent)) b.addEventListener('click', function () { var pid = m.pid; H.load(); H.s.meetup = null; H.save(); H.say(pid, 'm', 'Sorry, I have to cancel our meetup.'); post({ hop: 'sent', pid: pid, text: 'cancel' }); hop.toast('Meetup cancelled'); hop.go('Chat-thread', 'back'); });
    });
  };
  B['Share-meetup'] = function (root) {
    root.querySelectorAll('button').forEach(function (b) {
      var t = b.textContent.trim();
      if (t === 'Copy link') b.addEventListener('click', function () { try { navigator.clipboard.writeText(location.origin + '/'); } catch (e) {} hop.toast('Link copied'); });
      if (t === 'Share') b.addEventListener('click', function () { var m = H.s.meetup; if (navigator.share && m) navigator.share({ title: 'My Hopover meetup', text: H.s.me.name + ' is meeting ' + P[m.pid].n + ' at ' + m.place + ', Delhi T3.' }).catch(function () {}); else hop.toast('Shared with your trusted contacts'); });
    });
  };
  B['Block-confirm'] = function (root) {
    var id = H.s.focus;
    var blk = [].slice.call(root.querySelectorAll('a.btn')).find(function (a) { return a.textContent.trim() === 'Block'; });
    blk && blk.addEventListener('click', function (e) { done(e); H.load(); if (H.s.blocked.indexOf(id) < 0) H.s.blocked.push(id); H.s.matches = H.s.matches.filter(function (x) { return x !== id; }); if (H.s.meetup && H.s.meetup.pid === id) H.s.meetup = null; H.save(); hop.toast(P[id].n + ' is blocked'); hop.go('Chats', 'tab'); });
  };
  B['Report'] = function (root) {
    var id = H.s.focus, a = [].slice.call(root.querySelectorAll('a.btn')).find(function (x) { return /Report-sent/.test(x.getAttribute('href')); });
    a && a.addEventListener('click', function () { var cb = root.querySelector('input.cb'); if (cb && cb.checked) { H.load(); if (H.s.blocked.indexOf(id) < 0) H.s.blocked.push(id); H.s.matches = H.s.matches.filter(function (x) { return x !== id; }); H.save(); } });
  };
  B['Blocked-people'] = function (root) {
    var rows = [].slice.call(root.querySelectorAll('.row, li')).filter(function (r) { return /Jake|Caleb|Luke/.test(r.textContent); });
    if (!rows.length) return;
    var tpl = rows[0], par = tpl.parentNode, box = par.closest('section,.glass') || par;
    var label = [].slice.call(root.querySelectorAll('h2,.t-label')).find(function (h) { return /When the list is empty/.test(h.textContent); });
    var emptyCard = label && label.nextElementSibling;
    rows.forEach(function (r) { r.remove(); });
    if (label) label.remove();
    if (!H.s.blocked.length) { if (box !== root) box.remove(); return; }
    if (emptyCard) emptyCard.remove();
    H.s.blocked.forEach(function (id) {
      var p = P[id], r = tpl.cloneNode(true);
      subst(r, [['Jake', p.n]], { 'pt-8': 'pt-' + p.ph });
      r.querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { H.load(); H.s.blocked = H.s.blocked.filter(function (x) { return x !== id; }); H.save(); hop.toast(p.n + ' is unblocked'); window.__dcInst.forceUpdate(); }); });
      par.appendChild(r);
    });
  };
  B['Safety-centre'] = function (root) {
    var a = [].slice.call(root.querySelectorAll('a,button')).find(function (x) { return /Blocked people/.test(x.textContent); });
    if (!a) return;
    var w = document.createTreeWalker(a, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) if (/^\s*\d+\s*$/.test(n.data)) n.data = String(H.s.blocked.length);
  };
  B['Empty-here'] = function (root) {
    root.querySelectorAll('button.btn').forEach(function (b) {
      if (/Notify me/.test(b.textContent)) b.addEventListener('click', function () { hop.toast('We will ping you when someone new checks in'); });
      if (/Widen/.test(b.textContent)) b.addEventListener('click', function () { H.load(); H.s.passed = []; H.save(); hop.toast('Showing everyone in T3 again'); hop.go('Here', 'replace'); });
    });
  };
  B['Settings'] = function (root) {
    var blk = [].slice.call(root.querySelectorAll('a.sr')).find(function (a) { return /Blocked people/.test(a.textContent); });
    if (blk) blk.querySelector('.v').textContent = H.s.blocked.length;
    var about = [].slice.call(root.querySelectorAll('.grp')).pop();
    if (about && !root.querySelector('#hop-reset')) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'sr'; b.id = 'hop-reset';
      b.innerHTML = 'Reset demo data<span class="v">Prototype only</span>';
      b.addEventListener('click', function () { H.reset(); post({ hop: 'reset' }); });
      about.appendChild(b);
      var standalone = false; try { standalone = parent.matchMedia('(display-mode: standalone)').matches || parent.navigator.standalone === true; } catch (e) {}
      if (!standalone && inShell) {
        var ib = document.createElement('button'); ib.type = 'button'; ib.className = 'sr';
        ib.innerHTML = 'Install on this phone<span class="v">Home Screen</span>';
        ib.addEventListener('click', function () { post({ hop: 'install' }); });
        about.appendChild(ib);
      }
    }
  };
  B['Name'] = function (root) {
    var inp = root.querySelector('#nm-first'); if (!inp) return;
    inp.value = H.s.me.name;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n, nodes = [];
    while ((n = w.nextNode())) if (n.data.trim() === H.s.me.name) nodes.push(n);
    inp.addEventListener('input', function () { var v = inp.value.trim() || 'Anastasia'; H.load(); H.s.me.name = v.charAt(0).toUpperCase() + v.slice(1); H.save(); nodes.forEach(function (x) { x.data = H.s.me.name; }); });
  };
  B['Birthday'] = function (root) {
    var d = root.querySelector('#bd-d'), m = root.querySelector('#bd-m'), y = root.querySelector('#bd-y'); if (!d) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n, ageN = [], shownN = [];
    while ((n = w.nextNode())) { if (n.data.trim() === String(H.s.me.age)) ageN.push(n); if (/^Shown as/.test(n.data.trim())) shownN.push(n); }
    function upd() {
      var dd = +d.value, mm = +m.value, yy = +y.value; if (!(dd && mm && yy > 1900)) return;
      var t = new Date(), age = t.getFullYear() - yy - ((t.getMonth() + 1 < mm || (t.getMonth() + 1 === mm && t.getDate() < dd)) ? 1 : 0);
      if (age < 1 || age > 99) return;
      H.load(); H.s.me.age = age; H.save();
      ageN.forEach(function (x) { x.data = String(age); }); shownN.forEach(function (x) { x.data = 'Shown as “' + H.s.me.name + ', ' + age + '”'; });
    }
    [d, m, y].forEach(function (i) { i.addEventListener('input', upd); });
    var cb = root.querySelector('.bd-cal');
    if (cb) cb.addEventListener('click', function () {
      var t = new Date(), mx = new Date(t.getFullYear() - 18, t.getMonth(), t.getDate()), mn = new Date(t.getFullYear() - 90, 0, 1);
      var cur = (+d.value && +m.value && +y.value > 1900) ? new Date(+y.value, +m.value - 1, +d.value) : new Date(t.getFullYear() - 25, 0, 1);
      if (cur > mx) cur = mx;
      openCalendar({ title: 'Your birthday', value: cur, min: mn, max: mx, onPick: function (dt) {
        d.value = String(dt.getDate()).padStart(2, '0'); m.value = String(dt.getMonth() + 1).padStart(2, '0'); y.value = dt.getFullYear();
        upd(); H.load(); H.s.me.bday = +dt; H.save();
      } });
    });
  };
  function photoPick(root) {
    root.querySelectorAll('.pt-1').forEach(function (el) {
      if (!el.closest('.ph-s, .ph, [class*=photo]')) return;
      el.addEventListener('click', function (e) { done(e); e.stopPropagation(); choosePhoto(); }, true);
    });
    root.querySelectorAll('.ph-add').forEach(function (b) { b.addEventListener('click', function () { choosePhoto(); }); });
  }
  B['Photos'] = photoPick; B['Edit-profile'] = photoPick;

  // ---------- calendar sheet (date fields) ----------
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  var CHEV_L = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"></path></svg>';
  var CHEV_R = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"></path></svg>';
  function day0(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function openCalendar(o) {
    var root = document.querySelector('x-dc > div.lo') || document.body;
    var min = day0(o.min), max = day0(o.max), sel = day0(o.value), view = new Date(sel.getFullYear(), sel.getMonth(), 1), today = day0(new Date());
    var sc = document.createElement('div'); sc.className = 'cal-scrim'; sc.setAttribute('role', 'dialog'); sc.setAttribute('aria-modal', 'true'); sc.setAttribute('aria-label', o.title);
    var years = []; for (var y = max.getFullYear(); y >= min.getFullYear(); y--) years.push(y);
    sc.innerHTML = '<div class="cal"><div class="grab"></div><p class="cal-ttl"></p><div class="cal-hd">' +
      '<span class="sel-wrap"><select class="cm" aria-label="Month">' + MONTHS.map(function (m, i) { return '<option value="' + i + '">' + m + '</option>'; }).join('') + '</select></span>' +
      '<span class="sel-wrap"><select class="cy" aria-label="Year">' + years.map(function (y) { return '<option>' + y + '</option>'; }).join('') + '</select></span>' +
      '<span class="sp"></span><button type="button" class="icon-btn pv" aria-label="Previous month">' + CHEV_L + '</button><button type="button" class="icon-btn nx" aria-label="Next month">' + CHEV_R + '</button></div>' +
      '<div class="cal-wk">' + ['Mo','Tu','We','Th','Fr','Sa','Su'].map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div><div class="cal-days"></div>' +
      '<div class="cal-ft"><button type="button" class="btn btn-glass cx">Cancel</button><button type="button" class="btn btn-primary ok">Done</button></div></div>';
    sc.querySelector('.cal-ttl').textContent = o.title;
    var days = sc.querySelector('.cal-days'), cm = sc.querySelector('.cm'), cy = sc.querySelector('.cy'), pv = sc.querySelector('.pv'), nx = sc.querySelector('.nx');
    function draw() {
      if (view < new Date(min.getFullYear(), min.getMonth(), 1)) view = new Date(min.getFullYear(), min.getMonth(), 1);
      if (view > new Date(max.getFullYear(), max.getMonth(), 1)) view = new Date(max.getFullYear(), max.getMonth(), 1);
      cm.value = view.getMonth(); cy.value = view.getFullYear();
      pv.disabled = view <= new Date(min.getFullYear(), min.getMonth(), 1); nx.disabled = view >= new Date(max.getFullYear(), max.getMonth(), 1);
      var first = (new Date(view.getFullYear(), view.getMonth(), 1).getDay() + 6) % 7, n = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate(), h = '';
      for (var i = 0; i < first; i++) h += '<span></span>';
      for (var d = 1; d <= n; d++) {
        var dt = new Date(view.getFullYear(), view.getMonth(), d), c = [];
        if (+dt === +today) c.push('today'); if (+dt === +sel) c.push('sel');
        h += '<button type="button" data-d="' + d + '" class="' + c.join(' ') + '"' + (dt < min || dt > max ? ' disabled' : '') + ' aria-label="' + d + ' ' + MONTHS[view.getMonth()] + ' ' + view.getFullYear() + '">' + d + '</button>';
      }
      days.innerHTML = h;
    }
    days.addEventListener('click', function (e) { var b = e.target.closest('button[data-d]'); if (!b || b.disabled) return; sel = new Date(view.getFullYear(), view.getMonth(), +b.dataset.d); draw(); });
    cm.addEventListener('change', function () { view = new Date(view.getFullYear(), +cm.value, 1); draw(); });
    cy.addEventListener('change', function () { view = new Date(+cy.value, view.getMonth(), 1); draw(); });
    pv.addEventListener('click', function () { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); draw(); });
    nx.addEventListener('click', function () { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); draw(); });
    function close() { sc.classList.remove('on'); setTimeout(function () { sc.remove(); }, 380); }
    sc.addEventListener('click', function (e) { if (e.target === sc) close(); });
    sc.querySelector('.cx').addEventListener('click', close);
    sc.querySelector('.ok').addEventListener('click', function () { o.onPick(sel); close(); });
    draw(); root.appendChild(sc); requestAnimationFrame(function () { sc.classList.add('on'); });
  }
  var SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], WD = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  function flightLabel(d) {
    var t = day0(new Date()), diff = Math.round((day0(d) - t) / 864e5);
    return (diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : WD[d.getDay()]) + ', ' + d.getDate() + ' ' + SHORT[d.getMonth()];
  }
  B['Flight-manual'] = function (root) {
    var inp = root.querySelector('#fm-date'); if (!inp) return;
    H.load(); var cur = H.s.flightDate ? new Date(H.s.flightDate) : new Date();
    if (day0(cur) < day0(new Date())) cur = new Date();
    inp.value = flightLabel(cur);
    function open(e) { if (e) e.preventDefault(); inp.blur();
      var mx = new Date(); mx.setDate(mx.getDate() + 30);
      openCalendar({ title: 'Flight date', value: cur, min: new Date(), max: mx, onPick: function (d) { cur = d; inp.value = flightLabel(d); H.load(); H.s.flightDate = +d; H.save(); } });
    }
    inp.addEventListener('click', open); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') open(e); });
  };
  B['Loading'] = function () { H.load(); if (!H.s.onboarded) { H.s.onboarded = true; H.s.tripEnd = Date.now() + 72 * 60000; H.save(); } };
  B['Account-deleted'] = function () { H.reset(); };
  B['Trip-ended'] = function () { H.load(); H.s.onboarded = false; H.save(); };

  // ---------- after every render ----------
  window.__afterRender = function () {
    H.load();
    var root = document.querySelector('x-dc > div.lo') || document.body;
    var pairs = ME(), cls = {}, id = personFor(), p = P[id];
    if (p && p.replies) {
      if (D_SCREENS.indexOf(NAME) >= 0) { pairs = pairs.concat(D(p)); cls['pt-2'] = 'pt-' + p.ph; cls['lf-4'] = 'lf-' + p.lf; }
      else if (N_SCREENS.indexOf(NAME) >= 0) { pairs = pairs.concat(N(p)); cls['pt-5'] = 'pt-' + p.ph; cls['lf-1'] = 'lf-' + p.lf; }
      else if (C_SCREENS.indexOf(NAME) >= 0) {
        pairs = pairs.concat(C(p)); cls['pt-3'] = 'pt-' + p.ph;
        if (MEET.indexOf(NAME) >= 0 && H.s.meetup) pairs.push(['Runway Café', H.s.meetup.place], ['4 min', H.s.meetup.walk]);
      }
    } else if (p && p.old && NAME === 'Chat-thread') { pairs = pairs.concat([['Ryan', p.n], ['his prompt', p.pro + ' prompt']]); cls['pt-3'] = 'pt-' + p.ph; }
    if (cls['pt-2'] === 'pt-2') delete cls['pt-2'];
    Object.keys(cls).forEach(function (k) { if (cls[k] === k) delete cls[k]; });
    subst(root, pairs, cls);
    root.querySelectorAll('.flap[aria-label="1:12"]').forEach(function (f) { f.setAttribute('data-trip', ''); });
    root.querySelectorAll('[aria-label*="1 hour 12 minutes"]').forEach(function (a) { a.setAttribute('aria-label', 'Trip pass: ' + hm(H.tripLeft()) + ' left'); });
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) if (n.data.indexOf('1:12') >= 0) n.data = n.data.replace('1:12', hm(H.tripLeft()));
    // tab badges
    var s = H.s, likes = Object.keys(P).filter(function (k) { return P[k].likesYou && s.matches.indexOf(k) < 0 && s.passed.indexOf(k) < 0; }).length;
    var unread = Object.keys(s.unread).reduce(function (a, k) { return a + (s.unread[k] || 0); }, 0);
    root.querySelectorAll('.tabbar .tab').forEach(function (t) {
      var href = t.getAttribute('href') || '', pip = t.querySelector('.pip');
      if (/Likes/.test(href) && pip) pip.style.display = likes ? '' : 'none';
      if (/Chats/.test(href)) { if (!pip && unread) { pip = document.createElement('span'); pip.className = 'pip'; t.insertBefore(pip, t.firstChild); } if (pip) pip.style.display = unread ? '' : 'none'; }
    });
    myPhotoCss(); tick();
    // areas that scroll up and down must never wiggle sideways
    root.querySelectorAll('*').forEach(function (el) {
      var cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY) && cs.overflowX !== 'hidden' && el.scrollWidth - el.clientWidth < 48) el.style.overflowX = 'hidden';
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight - el.clientHeight > 0 && el.scrollHeight - el.clientHeight <= 3) el.style.overflowY = 'hidden';
    });
    if (B[NAME]) try { B[NAME](root); } catch (e) { window.__bindErr = String(e); console.error(e); }
    if (!window.__atSent) { window.__atSent = 1; requestAnimationFrame(function () { post({ hop: 'at', screen: NAME, theme: THEME }); }); }
  };

  // messages from the app shell
  addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.hop === 'pref') { window.__hopPref = d.pref; if (window.__dcInst && window.__dcInst.state) { delete window.__dcInst.state.theme; window.__dcInst.forceUpdate(); } }
    if (d.hop === 'typing') { window.__typing = d.on ? d.pid : null; if (NAME === 'Chat-thread' && window.__drawChat) window.__drawChat(); }
    if (d.hop === 'msg' || d.hop === 'state') {
      H.load();
      if (NAME === 'Chat-thread' && window.__drawChat) { if (d.pid === H.s.focus) { H.s.unread[d.pid] = 0; H.save(); } window.__typing = null; window.__drawChat(); }
      else if (['Chats', 'Likes', 'You', 'Settings', 'Blocked-people'].indexOf(NAME) >= 0 && window.__dcInst) window.__dcInst.forceUpdate();
    }
  });

  // screens that move on by themselves
  var AUTO = { 'Splash': [function () { return H.s.onboarded ? 'Here' : 'Welcome'; }, 3200], 'Loading': ['Here', 1900], 'Photo-uploading': ['Photos', 2600] };
  if (AUTO[NAME]) setTimeout(function () { var t = AUTO[NAME][0]; hop.go(typeof t === 'function' ? t() : t, 'replace'); }, AUTO[NAME][1]);
})();
// if a screen fails to render, still tell the shell it is ready
addEventListener('load', function () { setTimeout(function () { if (!window.__atSent && window.parent !== window) { window.__atSent = 1; var n = decodeURIComponent((location.pathname.split('/').pop() || '').replace(/\.html$/, '')); parent.postMessage({ hop: 'at', screen: n, theme: location.pathname.indexOf('/s/light/') >= 0 ? 'light' : 'dark' }, '*'); } }, 1200); });
