/* Zukko: testlar va imtihonlar. Hamma maʼlumot shu qurilmada (IndexedDB) saqlanadi. */
(function () {
  'use strict';

  var P = self.ZukkoParser;
  var VERSION = '1.1.0';
  var AUTHOR = 'Toʻlakov Ulugʻbek';
  var DAY = 86400000;
  var BOX_DAYS = [0, 1, 3, 7, 14, 30];
  var TABS = ['home', 'stats', 'settings'];
  var DEF = { theme: 'system', font: 'm', instant: true, autoNext: false, wake: true, cfg: null };
  var DEF_CFG = { mode: 'train', filter: 'all', from: '', to: '', limit: '', shuffleQ: true, shuffleA: true, minutes: '' };

  var app = document.getElementById('app');
  var nav = document.getElementById('nav');
  var fileInput = document.getElementById('file');

  var S = {
    tests: [], prog: {}, attempts: [], set: Object.assign({}, DEF),
    view: { name: 'home', p: {} }, ses: null, res: null, pick: null, installEvt: null, fileMode: 'editor'
  };

  var SAMPLE = [
    '? Oʻzbekiston poytaxti qaysi shahar?',
    '+ Toshkent', '- Samarqand', '- Buxoro', '- Namangan', '',
    '? Oʻzbekiston nechta davlat bilan chegaradosh?',
    '+ 5', '- 4', '- 6', '- 7',
    '! Qozogʻiston, Qirgʻiziston, Tojikiston, Afgʻoniston va Turkmaniston.', '',
    '? Quyidagi shaharlarning qaysilari Oʻzbekistondagi viloyat markazi?',
    '+ Termiz', '+ Guliston', '- Xoʻjand', '- Turkmanobod', '',
    '? Registon maydoni qaysi shaharda joylashgan?',
    '+ Samarqand', '- Buxoro', '- Xiva', '- Qoʻqon',
    '! Registon ansambli uchta madrasadan iborat: Ulugʻbek, Sherdor va Tillakori.', '',
    '? Oʻzbekiston mustaqilligi qaysi yili eʼlon qilingan? Yilni raqam bilan yozing.',
    '+ 1991', ''
  ].join('\n');

  /* ---------- yordamchilar ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function pct(a, b) { return b ? Math.round(a * 100 / b) : 0; }
  function num(v) { var n = parseInt(v, 10); return n > 0 ? n : 0; }
  function testById(id) { for (var i = 0; i < S.tests.length; i++) if (S.tests[i].id === id) return S.tests[i]; return null; }
  function pr(tid, qid) { return (S.prog[tid] && S.prog[tid][qid]) || null; }
  function prw(tid, qid) {
    var t = S.prog[tid] || (S.prog[tid] = {});
    return t[qid] || (t[qid] = { ok: 0, bad: 0 });
  }
  function mastered(t) {
    var n = 0, p = S.prog[t.id] || {};
    t.questions.forEach(function (q) { if (p[q.id] && p[q.id].last === 1) n++; });
    return n;
  }
  var toastTimer;
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2800);
  }

  /* ---------- saqlash ---------- */
  var DB = {
    db: null,
    open: function () {
      return new Promise(function (res, rej) {
        var r = indexedDB.open('zukko', 1);
        r.onupgradeneeded = function () {
          r.result.createObjectStore('tests', { keyPath: 'id' });
          r.result.createObjectStore('kv');
        };
        r.onsuccess = function () { DB.db = r.result; res(); };
        r.onerror = function () { rej(r.error); };
      });
    },
    run: function (store, mode, fn) {
      return new Promise(function (res, rej) {
        var tx = DB.db.transaction(store, mode), rq = fn(tx.objectStore(store));
        tx.oncomplete = function () { res(rq && rq.result); };
        tx.onerror = tx.onabort = function () { rej(tx.error); };
      });
    },
    allTests: function () { return DB.run('tests', 'readonly', function (s) { return s.getAll(); }); },
    putTest: function (t) { return DB.run('tests', 'readwrite', function (s) { return s.put(t); }); },
    delTest: function (id) { return DB.run('tests', 'readwrite', function (s) { return s.delete(id); }); },
    get: function (k) { return DB.run('kv', 'readonly', function (s) { return s.get(k); }); },
    set: function (k, v) { return DB.run('kv', 'readwrite', function (s) { return s.put(v, k); }); }
  };
  function fail(e) { console.error(e); toast('Saqlab boʻlmadi. Qurilma xotirasini tekshiring.'); }
  var progTimer;
  function flushProg() { clearTimeout(progTimer); progTimer = null; DB.set('prog', S.prog).catch(fail); }
  function saveProg() { if (!progTimer) progTimer = setTimeout(flushProg, 400); }
  function saveSet() { DB.set('settings', S.set).catch(fail); }
  function saveAttempts() {
    if (S.attempts.length > 3000) S.attempts = S.attempts.slice(-3000);
    DB.set('attempts', S.attempts).catch(fail);
  }

  /* ---------- sozlamalarni qoʻllash ---------- */
  function applySet() {
    var r = document.documentElement;
    if (S.set.theme === 'system') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', S.set.theme);
    r.setAttribute('data-font', S.set.font);
    var bg = getComputedStyle(r).getPropertyValue('--paper').trim();
    var meta = $('meta[name="theme-color"]');
    if (meta && bg) meta.setAttribute('content', bg);
  }

  /* ---------- ekran oʻchmasligi ---------- */
  var wl = null;
  function wakeOn() {
    if (!S.set.wake || !navigator.wakeLock || wl) return;
    navigator.wakeLock.request('screen').then(function (l) {
      wl = l; l.addEventListener('release', function () { wl = null; });
    }).catch(function () {});
  }
  function wakeOff() { if (wl) { wl.release().catch(function () {}); wl = null; } }

  /* ---------- yoʻnalish ---------- */
  function go(name, p, replace) {
    S.view = { name: name, p: p || {} };
    try { history[replace ? 'replaceState' : 'pushState'](S.view, ''); } catch (e) {}
    render();
    window.scrollTo(0, 0);
  }
  function syncState() { try { history.replaceState(S.view, ''); } catch (e) {} }
  window.addEventListener('popstate', function (e) {
    endSession();
    S.view = e.state && e.state.name ? e.state : { name: 'home', p: {} };
    render();
  });

  function render() {
    var v = S.view;
    if ((v.name === 'quiz' || v.name === 'cards') && !S.ses) v = S.view = { name: 'home', p: {} };
    if (v.name === 'result' && !S.res) v = S.view = { name: 'home', p: {} };
    if (v.name !== 'home') S.pick = null;
    var hasNav = TABS.indexOf(v.name) >= 0;
    nav.hidden = !hasNav;
    document.body.classList.toggle('has-nav', hasNav);
    Array.prototype.forEach.call(nav.children, function (b) {
      if (b.dataset.tab === v.name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    app.innerHTML = (VIEW[v.name] || VIEW.home)(v.p);
    if (AFTER[v.name]) AFTER[v.name](v.p);
  }

  function head(title, extra) {
    return '<header class="top"><button class="back" data-act="back" aria-label="Orqaga">‹</button><h1>' +
      esc(title) + '</h1>' + (extra || '') + '</header>';
  }
  function dock(html) { return '<div class="dock"><div>' + html + '</div></div>'; }
  function sw(label, on, attrs) {
    return '<button class="switch" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" ' + attrs + '><span>' +
      label + '</span><i></i></button>';
  }

  /* ---------- savollar toʻplami ---------- */
  function poolFor(ids, filter) {
    var out = [], now = Date.now();
    ids.forEach(function (tid) {
      var t = testById(tid);
      if (!t) return;
      t.questions.forEach(function (q, i) {
        var r = pr(tid, q.id), keep = true;
        if (filter === 'new') keep = !(r && (r.ok || r.bad));
        else if (filter === 'wrong') keep = !!(r && r.last === 0);
        else if (filter === 'fav') keep = !!(r && r.fav);
        else if (filter === 'due') keep = !!(r && r.due && r.due <= now);
        else if (filter === 'unknown') keep = !(r && r.box > 0);
        if (keep) out.push({ tid: tid, q: q, n: i + 1 });
      });
    });
    return out;
  }
  function buildItems(p, forCount) {
    var c = p.cfg, items = poolFor(p.ids, c.filter);
    if (p.ids.length === 1 && c.filter === 'all' && (num(c.from) || num(c.to))) {
      var a = num(c.from) || 1, b = num(c.to) || Infinity;
      items = items.filter(function (x) { return x.n >= a && x.n <= b; });
    }
    if (c.shuffleQ && !forCount) shuffle(items);
    if (num(c.limit)) items = items.slice(0, num(c.limit));
    return items;
  }
  function dueCards() {
    return poolFor(S.tests.map(function (t) { return t.id; }), 'due');
  }

  /* ---------- sessiya ---------- */
  var tick = null;
  function endSession() {
    if (tick) { clearInterval(tick); tick = null; }
    wakeOff();
    S.ses = null;
  }
  function startSession(p, itemsOverride, replace) {
    var c = p.cfg, items = itemsOverride || buildItems(p);
    if (!items.length) { toast('Bu shartga mos savol yoʻq.'); return; }
    endSession();
    if (c.mode === 'cards') {
      S.ses = { mode: 'cards', p: p, queue: items.slice(), total: items.length, missed: {}, flipped: false, hist: [], start: Date.now() };
      go('cards', {}, replace);
    } else {
      S.ses = {
        mode: c.mode, p: p, i: 0, start: Date.now(), newOk: 0,
        limit: c.mode === 'exam' && num(c.minutes) ? num(c.minutes) * 60 : 0,
        items: items.map(function (x) {
          var order = x.q.answers.map(function (_, k) { return k; });
          if (c.shuffleA && x.q.type !== 'input') shuffle(order);
          return { tid: x.tid, q: x.q, order: order, sel: [], text: '', checked: false, ok: null };
        })
      };
      go('quiz', {}, replace);
      tick = setInterval(paintTimer, 1000);
    }
    wakeOn();
  }
  function paintTimer() {
    var s = S.ses, el = document.getElementById('timer');
    if (!s || s.mode === 'cards') return;
    var passed = Math.floor((Date.now() - s.start) / 1000);
    if (s.limit) {
      var left = s.limit - passed;
      if (left <= 0) { toast('Vaqt tugadi.'); finish(); return; }
      if (el) { el.textContent = fmt(left); el.classList.toggle('low', left <= 60); }
    } else if (el) el.textContent = fmt(passed);
  }
  function answered(it) { return it.q.type === 'input' ? it.text.trim() !== '' : it.sel.length > 0; }
  function grade(it) {
    var q = it.q;
    if (q.type === 'input') {
      var mine = P.normAnswer(it.text);
      return !!mine && q.answers.some(function (a) { return P.normAnswer(a.t) === mine; });
    }
    var right = q.answers.map(function (a, k) { return a.ok ? k : -1; }).filter(function (k) { return k >= 0; });
    return right.length === it.sel.length && right.every(function (k) { return it.sel.indexOf(k) >= 0; });
  }
  function record(it) {
    var s = S.ses, r = prw(it.tid, it.q.id), before = r.last;
    it.ok = grade(it); it.checked = true;
    if (it.ok) r.ok++; else r.bad++;
    r.last = it.ok ? 1 : 0; r.ts = Date.now();
    if (it.ok && before !== 1) s.newOk++;
    saveProg();
  }
  function yourAnswer(it) {
    if (it.q.type === 'input') return it.text.trim() ? [it.text.trim()] : [];
    return it.sel.map(function (k) { return it.q.answers[k].t; });
  }
  function finish() {
    var s = S.ses;
    if (!s) return;
    var done;
    if (s.mode === 'exam') { s.items.forEach(function (it) { if (!it.checked) record(it); }); done = s.items; }
    else done = s.items.filter(function (it) { return it.checked; });
    var ok = done.filter(function (it) { return it.ok; }).length;
    var res = {
      mode: s.mode, p: s.p, total: done.length, ok: ok, newOk: s.newOk,
      dur: Math.round((Date.now() - s.start) / 1000),
      wrong: done.filter(function (it) { return !it.ok; }).map(function (it) {
        return { tid: it.tid, q: it.q, mine: yourAnswer(it) };
      })
    };
    if (done.length) {
      S.attempts.push({ ts: Date.now(), mode: s.mode, ids: s.p.ids, total: res.total, ok: ok, dur: res.dur });
      saveAttempts();
    }
    flushProg();
    endSession();
    S.res = res;
    go('result', {}, true);
  }
  function finishCards() {
    var s = S.ses, missed = Object.keys(s.missed).length;
    var res = { mode: 'cards', p: s.p, total: s.total, ok: s.total - missed, newOk: 0, dur: Math.round((Date.now() - s.start) / 1000), wrong: [] };
    S.attempts.push({ ts: Date.now(), mode: 'cards', ids: s.p.ids, total: res.total, ok: res.ok, dur: res.dur });
    saveAttempts(); flushProg(); endSession();
    S.res = res;
    go('result', {}, true);
  }
  function rate(known) {
    var s = S.ses;
    if (!s || s.mode !== 'cards' || !s.queue.length) return;
    var cur = s.queue.shift(), key = cur.tid + '/' + cur.q.id;
    var old = pr(cur.tid, cur.q.id), prev = old ? Object.assign({}, old) : null;
    var r = prw(cur.tid, cur.q.id), hadMissed = !!s.missed[key];
    if (known) { r.box = Math.min((r.box || 0) + 1, 5); r.due = Date.now() + BOX_DAYS[r.box] * DAY; }
    else { r.box = 0; r.due = Date.now(); s.missed[key] = true; s.queue.push(cur); }
    s.hist.push({ cur: cur, prev: prev, known: known, hadMissed: hadMissed });
    s.flipped = false;
    saveProg();
    if (!s.queue.length) finishCards(); else render();
  }
  function undoCard() {
    var s = S.ses, h = s && s.hist.pop();
    if (!h) return;
    if (h.prev) S.prog[h.cur.tid][h.cur.q.id] = h.prev; else delete S.prog[h.cur.tid][h.cur.q.id];
    if (!h.known) { s.queue.pop(); if (!h.hadMissed) delete s.missed[h.cur.tid + '/' + h.cur.q.id]; }
    s.queue.unshift(h.cur);
    s.flipped = false;
    saveProg(); render();
  }

  /* ---------- fayllar ---------- */
  function decodeText(buf) {
    var u = new Uint8Array(buf);
    if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
    if (u[0] === 0xFE && u[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (e) { return new TextDecoder('windows-1251').decode(buf); }
  }
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function xmlToText(xml) {
    var out = [], paras = xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || [];
    paras.forEach(function (p) {
      var s = '', m, re = /<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br[^>]*\/>|<w:cr\/>/g;
      while ((m = re.exec(p))) s += m[1] !== undefined ? m[1] : m[0].indexOf('<w:tab') === 0 ? ' ' : '\n  ';
      out.push(s.replace(/&(#x?[0-9a-fA-F]+|[a-z]+);/g, function (all, n) {
        if (n.charAt(0) !== '#') return ENT[n] || all;
        return String.fromCodePoint(n.charAt(1) === 'x' ? parseInt(n.slice(2), 16) : parseInt(n.slice(1), 10));
      }));
    });
    return out.join('\n');
  }
  // Hujjatda test jadvali boʻlsa, savollar jadvaldan olinadi, aks holda butun matn
  function docxBody(xml) {
    var tb = P.docxTables(xml);
    if (!tb) return xmlToText(xml);
    var msg = 'Jadvaldan ' + tb.count + ' ta savol olindi.';
    if (tb.nokey) msg += ' ' + tb.nokey + ' tasida toʻgʻri javob topilmadi: uni «+» bilan belgilang.';
    toast(msg);
    return tb.text;
  }
  function docxText(buf) {
    var u8 = new Uint8Array(buf), dv = new DataView(buf), e = u8.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) return Promise.reject(new Error('zip'));
    var n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true), dec = new TextDecoder();
    for (var i = 0; i < n && p + 46 <= u8.length; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      var nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      var off = dv.getUint32(p + 42, true), name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      if (name === 'word/document.xml') {
        var start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
        var data = u8.subarray(start, start + csize);
        if (method === 0) return Promise.resolve(docxBody(dec.decode(data)));
        if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('eski brauzer'));
        var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Response(stream).text().then(docxBody);
      }
      p += 46 + nlen + xlen + clen;
    }
    return Promise.reject(new Error('document.xml'));
  }
  function download(name, text, type) {
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: type }));
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }
  function safeName(s) { return (s || 'test').replace(/[<>:"/|?*]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'test'; }
  function shareFile(name, text) {
    var f = new File([text], name, { type: 'text/plain' });
    return navigator.share({ files: [f], title: name }).catch(function (e) {
      if (e && e.name !== 'AbortError') toast('Ulashib boʻlmadi. «Faylga saqlash»dan foydalaning.');
    });
  }
  function canShareFiles() {
    try { return !!navigator.canShare && navigator.canShare({ files: [new File(['a'], 'a.txt', { type: 'text/plain' })] }); }
    catch (e) { return false; }
  }
  function newId() { return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function importBackup(data) {
    if (!data || data.zukko !== 1 || !Array.isArray(data.tests)) { toast('Bu Zukko zaxira fayli emas.'); return; }
    var jobs = data.tests.filter(function (t) { return t && t.id && Array.isArray(t.questions); }).map(function (t) {
      var i = S.tests.findIndex(function (x) { return x.id === t.id; });
      if (i >= 0) S.tests[i] = t; else S.tests.unshift(t);
      return DB.putTest(t);
    });
    Object.keys(data.prog || {}).forEach(function (tid) { S.prog[tid] = Object.assign(S.prog[tid] || {}, data.prog[tid]); });
    var seen = {};
    S.attempts.forEach(function (a) { seen[a.ts] = 1; });
    (data.attempts || []).forEach(function (a) { if (a && a.ts && !seen[a.ts]) S.attempts.push(a); });
    S.attempts.sort(function (a, b) { return a.ts - b.ts; });
    Promise.all(jobs).then(function () {
      flushProg(); saveAttempts();
      toast(jobs.length + ' ta test tiklandi.');
      go('home', {}, true);
    }).catch(fail);
  }
  fileInput.addEventListener('change', function () {
    var f = fileInput.files[0];
    fileInput.value = '';
    if (!f) return;
    var ext = (f.name.split('.').pop() || '').toLowerCase();
    f.arrayBuffer().then(function (buf) {
      if (ext === 'json') {
        var data;
        try { data = JSON.parse(decodeText(buf)); } catch (e) { toast('Fayl buzilgan: uni oʻqib boʻlmadi.'); return; }
        importBackup(data);
        return;
      }
      if (S.fileMode !== 'editor') { toast('Zaxira fayli .json boʻlishi kerak.'); return; }
      var job;
      if (ext === 'docx') job = docxText(buf);
      else if (ext === 'txt' || ext === 'text' || f.type.indexOf('text/') === 0) job = Promise.resolve(decodeText(buf));
      else { toast('Bu turdagi fayl ochilmaydi. .txt yoki .docx faylni tanlang.'); return; }
      return job.then(function (text) {
        var ta = $('#edText'), ti = $('#edTitle');
        if (!ta) return;
        ta.value = text;
        if (ti && !ti.value.trim()) ti.value = f.name.replace(/\.[^.]+$/, '');
        ON.edText(ta);
      });
    }).catch(function (e) {
      console.error(e);
      toast('Faylni oʻqib boʻlmadi. Uni Word’da .docx yoki .txt qilib qayta saqlab koʻring.');
    });
  });

  /* ---------- koʻrinishlar ---------- */
  var VIEW = {}, AFTER = {};

  VIEW.home = function () {
    var pick = S.pick, h = '<header class="top"><h1 class="brand">Zukko</h1>';
    if (S.tests.length > 1) h += '<button class="link" data-act="pick">' + (pick ? 'Bekor qilish' : 'Bir nechtasini tanlash') + '</button>';
    h += '</header>';
    if (!S.tests.length) {
      return h + '<section class="empty"><h2>Birinchi testingizni qoʻshing</h2>' +
        '<p>Savollarni matn qilib qoʻying yoki .txt, .docx fayldan oching. HEMIS qolipidagi testlar ham oʻqiladi. Hammasi shu qurilmada saqlanadi, internet kerak emas.</p>' +
        '<div class="stack"><button class="btn primary" data-act="add">Test qoʻshish</button>' +
        '<button class="btn" data-act="addSample">Namuna testni qoʻshish</button></div></section>';
    }
    var due = dueCards();
    if (due.length && !pick) {
      h += '<button class="due" data-act="startDue"><b>Takrorlash vaqti keldi</b><span>' + due.length +
        ' ta kartochka kutib turibdi</span></button>';
    }
    h += '<ul class="tests">' + S.tests.map(function (t) {
      var n = t.questions.length, m = mastered(t), on = pick && pick[t.id];
      return '<li><button class="test' + (on ? ' picked' : '') + '" data-act="' + (pick ? 'pickOne' : 'openTest') + '" data-id="' + t.id + '"' +
        (pick ? ' aria-pressed="' + (on ? 'true' : 'false') + '"' : '') + '>' +
        '<span class="t-title">' + esc(t.title) + '</span><span class="t-pct">' + pct(m, n) + ' %</span>' +
        '<span class="t-meta">' + n + ' ta savol, ' + m + ' tasi oʻzlashtirilgan</span>' +
        '<span class="bar"><i style="width:' + pct(m, n) + '%"></i></span></button></li>';
    }).join('') + '</ul>';
    if (pick) {
      var k = Object.keys(pick).length;
      h += dock('<button class="btn primary" data-act="pickGo"' + (k ? '' : ' disabled') + '>' +
        (k ? 'Tanlangan ' + k + ' ta testni boshlash' : 'Testlarni belgilang') + '</button>');
    } else h += dock('<button class="btn primary" data-act="add">Test qoʻshish</button>');
    return h;
  };

  VIEW.test = function (p) {
    var t = testById(p.id);
    if (!t) return head('Test topilmadi') + '<p class="muted">Bu test oʻchirilgan.</p>';
    var n = t.questions.length, m = mastered(t);
    return head(t.title) +
      '<section class="sum"><p class="big">' + m + '<small> / ' + n + '</small></p>' +
      '<p class="muted">savol oʻzlashtirilgan</p><span class="bar"><i style="width:' + pct(m, n) + '%"></i></span></section>' +
      '<div class="stack"><button class="btn primary" data-act="setup" data-id="' + t.id + '">Boshlash</button></div>' +
      '<ul class="menu">' +
      '<li><button data-act="view" data-id="' + t.id + '">Savollarni koʻrish</button></li>' +
      '<li><button data-act="edit" data-id="' + t.id + '">Tahrirlash</button></li>' +
      '<li><button data-act="saveTest" data-id="' + t.id + '">Faylga saqlash</button></li>' +
      (canShareFiles() ? '<li><button data-act="shareTest" data-id="' + t.id + '">Ulashish</button></li>' : '') +
      '<li><button data-act="resetTest" data-id="' + t.id + '">Natijalarni tozalash</button></li>' +
      '<li><button class="danger" data-act="delTest" data-id="' + t.id + '">Testni oʻchirish</button></li></ul>';
  };

  var MODE_NOTE = {
    train: 'Har bir javob darhol tekshiriladi, izohi boʻlsa koʻrsatiladi.',
    exam: 'Natija faqat oxirida koʻrinadi. Vaqt chegarasini qoʻyish mumkin.',
    cards: 'Old tomonda savol, orqada javob. Eslang, oching va «Bilaman» yoki «Bilmayman»ni bosing.'
  };
  VIEW.setup = function (p) {
    var c = p.cfg, ids = p.ids.filter(testById), one = ids.length === 1;
    p.ids = ids;
    if (!ids.length) return head('Test topilmadi');
    var filters = c.mode === 'cards'
      ? [['all', 'Hamma kartochkalar'], ['unknown', 'Hali oʻrganilmaganlar'], ['due', 'Takrorlash vaqti kelganlar'], ['fav', 'Sevimlilar']]
      : [['all', 'Hamma savollar'], ['new', 'Javob berilmaganlar'], ['wrong', 'Xato qilinganlar'], ['fav', 'Sevimlilar']];
    if (!filters.some(function (f) { return f[0] === c.filter; })) c.filter = 'all';
    var h = head(one ? testById(ids[0]).title : ids.length + ' ta test birga');
    h += '<div class="seg" role="group" aria-label="Rejim">' + [['train', 'Mashq'], ['exam', 'Imtihon'], ['cards', 'Kartochkalar']].map(function (m) {
      return '<button data-act="cfg" data-k="mode" data-v="' + m[0] + '" aria-pressed="' + (c.mode === m[0]) + '">' + m[1] + '</button>';
    }).join('') + '</div><p class="mode-note">' + MODE_NOTE[c.mode] + '</p>';
    h += '<h2 class="sec">Qaysi savollar</h2><div class="opts">' + filters.map(function (f) {
      return '<button class="opt" data-act="cfg" data-k="filter" data-v="' + f[0] + '" aria-pressed="' + (c.filter === f[0]) + '"><span>' +
        f[1] + '</span><b>' + poolFor(ids, f[0]).length + '</b></button>';
    }).join('') + '</div>';
    h += '<h2 class="sec">Sozlash</h2><div class="opts">';
    if (one && c.filter === 'all') {
      h += '<div class="field"><label for="cfFrom">Savollar oraligʻi</label>' +
        '<input id="cfFrom" type="number" inputmode="numeric" min="1" placeholder="1" aria-label="Qaysi savoldan" data-on="cfgN" data-k="from" value="' + esc(c.from) + '">' +
        '<span class="dash">–</span>' +
        '<input type="number" inputmode="numeric" min="1" placeholder="' + testById(ids[0]).questions.length + '" aria-label="Qaysi savolgacha" data-on="cfgN" data-k="to" value="' + esc(c.to) + '"></div>';
    }
    h += '<div class="field"><label for="cfLimit">Nechta savol (boʻsh qolsa, hammasi)</label>' +
      '<input id="cfLimit" type="number" inputmode="numeric" min="1" data-on="cfgN" data-k="limit" value="' + esc(c.limit) + '"></div>';
    if (c.mode === 'exam') {
      h += '<div class="field"><label for="cfMin">Vaqt chegarasi, daqiqa</label>' +
        '<input id="cfMin" type="number" inputmode="numeric" min="1" placeholder="yoʻq" data-on="cfgN" data-k="minutes" value="' + esc(c.minutes) + '"></div>';
    }
    h += sw('Savollarni aralashtirish', c.shuffleQ, 'data-act="cfgT" data-k="shuffleQ"');
    if (c.mode !== 'cards') h += sw('Javoblarni aralashtirish', c.shuffleA, 'data-act="cfgT" data-k="shuffleA"');
    h += '</div><p class="warn" id="startHint" hidden>Bu shartga mos savol qolmadi. Boshqa toʻplamni tanlang yoki oraliqni oʻzgartiring.</p>';
    return h + dock('<button class="btn primary" id="startBtn" data-act="start">Boshlash</button>');
  };
  AFTER.setup = function (p) {
    var btn = $('#startBtn');
    if (!btn) return;
    var n = buildItems(p, true).length, word = p.cfg.mode === 'cards' ? 'kartochka' : 'savol';
    btn.disabled = !n;
    btn.textContent = n ? 'Boshlash: ' + n + ' ta ' + word : 'Mos ' + word + ' yoʻq';
    $('#startHint').hidden = !!n;
  };

  VIEW.quiz = function () {
    var s = S.ses, it = s.items[s.i], q = it.q, r = pr(it.tid, q.id), last = s.i === s.items.length - 1;
    var show = it.checked && s.mode === 'train';
    var h = '<header class="qtop"><button class="back" data-act="quit" aria-label="Yopish">✕</button>' +
      '<span class="count">' + (s.i + 1) + ' / ' + s.items.length + '</span><span class="timer" id="timer"></span>' +
      '<button class="star' + (r && r.fav ? ' on' : '') + '" data-act="fav" aria-pressed="' + !!(r && r.fav) + '" aria-label="Sevimlilarga qoʻshish">★</button></header>';
    if (s.items.length > 1 && s.items.length <= 400) {
      h += '<ol class="strip">' + s.items.map(function (x, k) {
        var cls = k === s.i ? 'cur ' : '';
        if (s.mode === 'train') cls += x.checked ? (x.ok ? 'ok' : 'bad') : '';
        else cls += answered(x) ? 'done' : '';
        return '<li><button data-act="jump" data-i="' + k + '" class="' + cls + '"' + (k === s.i ? ' aria-current="step"' : '') + '>' + (k + 1) + '</button></li>';
      }).join('') + '</ol>';
    }
    h += '<article>' + (q.cat ? '<p class="cat">' + esc(q.cat) + '</p>' : '') + '<h2 class="q-text">' + esc(q.q) + '</h2>';
    if (q.type === 'input') {
      h += '<input class="txt' + (show ? (it.ok ? ' ok' : ' bad') : '') + '" id="ansText" data-on="ansText" value="' + esc(it.text) +
        '" placeholder="Javobni yozing" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Javob"' + (show ? ' readonly' : '') + '>';
    } else {
      if (q.type === 'multi') h += '<p class="note">Bir nechta javobni belgilang.</p>';
      h += '<ul class="answers">' + it.order.map(function (k) {
        var a = q.answers[k], sel = it.sel.indexOf(k) >= 0, cls = q.type + (sel ? ' sel' : '');
        if (show) cls += a.ok ? ' right' : sel ? ' wrong' : '';
        return '<li><button class="ans ' + cls + '" data-act="sel" data-a="' + k + '" aria-pressed="' + sel + '"' + (show ? ' disabled' : '') +
          '><span class="box"></span><span class="ans-t"><span>' + esc(a.t) + '</span></span></button></li>';
      }).join('') + '</ul>';
    }
    if (show) {
      h += '<p class="verdict ' + (it.ok ? 'ok">Toʻgʻri' : 'bad">Notoʻgʻri') + '</p>';
      if (!it.ok && q.type === 'input') h += '<p class="note">Toʻgʻri javob: ' + esc(q.answers.map(function (a) { return a.t; }).join(' yoki ')) + '</p>';
      if (q.hint) h += '<p class="hint">' + esc(q.hint) + '</p>';
    }
    h += '</article>';
    if (s.mode === 'train') {
      if (!it.checked) h += dock('<button class="btn primary" id="checkBtn" data-act="check"' + (answered(it) ? '' : ' disabled') + '>Tekshirish</button>');
      else h += dock('<button class="btn primary" id="nextBtn" data-act="' + (last ? 'finish' : 'next') + '">' + (last ? 'Natijani koʻrish' : 'Keyingi savol') + '</button>');
    } else {
      h += dock('<button class="btn" data-act="prev"' + (s.i ? '' : ' disabled') + '>Oldingi</button>' +
        (last ? '<button class="btn primary" data-act="finishAsk">Yakunlash</button>' : '<button class="btn primary" data-act="next">Keyingi</button>'));
    }
    return h;
  };
  AFTER.quiz = function () {
    paintTimer();
    var cur = $('.strip .cur');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
  };

  VIEW.cards = function () {
    var s = S.ses, cur = s.queue[0], q = cur.q, r = pr(cur.tid, q.id);
    var h = '<header class="qtop"><button class="back" data-act="quitCards" aria-label="Yopish">✕</button>' +
      '<span class="count">Qoldi: ' + s.queue.length + '</span><span class="timer"></span>' +
      '<button class="link" data-act="undo"' + (s.hist.length ? '' : ' disabled hidden') + '>Qaytarish</button>' +
      '<button class="star' + (r && r.fav ? ' on' : '') + '" data-act="favCard" aria-pressed="' + !!(r && r.fav) + '" aria-label="Sevimlilarga qoʻshish">★</button></header>';
    if (!s.flipped) {
      h += '<button class="card" id="card" data-act="flip">' + (q.cat ? '<span class="cat">' + esc(q.cat) + '</span>' : '') +
        '<span class="q-text">' + esc(q.q) + '</span><span class="tap">Javobni koʻrish uchun bosing</span></button>';
    } else {
      h += '<button class="card back-side turn" id="card" data-act="flip"><span class="c-q">' + esc(q.q) + '</span>' +
        q.answers.filter(function (a) { return a.ok; }).map(function (a) { return '<span class="c-a">' + esc(a.t) + '</span>'; }).join('') +
        (q.hint ? '<span class="tap">' + esc(q.hint) + '</span>' : '') + '</button>';
    }
    return h + dock('<button class="btn no" data-act="rate" data-v="0">Bilmayman</button><button class="btn yes" data-act="rate" data-v="1">Bilaman</button>');
  };
  AFTER.cards = function () {
    var card = $('#card'), x0 = null, dx = 0;
    if (!card) return;
    card.addEventListener('pointerdown', function (e) { x0 = e.clientX; dx = 0; });
    card.addEventListener('pointermove', function (e) {
      if (x0 === null) return;
      dx = e.clientX - x0;
      if (Math.abs(dx) > 12) card.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 30 + 'deg)';
    });
    function up() {
      if (x0 === null) return;
      x0 = null;
      if (Math.abs(dx) > 90) {
        var known = dx > 0;
        card.dataset.swiped = '1';
        card.style.transform = '';
        card.classList.add(known ? 'go-r' : 'go-l');
        setTimeout(function () { rate(known); }, 160);
      } else card.style.transform = '';
    }
    card.addEventListener('pointerup', up);
    card.addEventListener('pointercancel', function () { x0 = null; card.style.transform = ''; });
    card.addEventListener('click', function (e) {
      if (card.dataset.swiped || Math.abs(dx) > 12) { e.stopPropagation(); dx = 0; }
    }, true);
  };

  VIEW.result = function () {
    var r = S.res, cards = r.mode === 'cards', bad = r.total - r.ok;
    var h = '<header class="top"><h1>' + (cards ? 'Kartochkalar tugadi' : r.mode === 'exam' ? 'Imtihon natijasi' : 'Mashq natijasi') + '</h1></header>';
    h += '<section class="score"><p class="frac">' + r.ok + '<small> / ' + r.total + '</small></p><p class="pct">' +
      (cards ? 'kartochkani birinchi urinishda bildingiz' : pct(r.ok, r.total) + ' % toʻgʻri javob') + '</p></section>';
    h += '<dl class="facts">';
    if (!cards) {
      h += '<div class="' + (bad ? 'is-bad' : '') + '"><dt>Xato javoblar</dt><dd>' + bad + '</dd></div>' +
        '<div class="' + (r.newOk ? 'is-ok' : '') + '"><dt>Yangi oʻzlashtirilgan savollar</dt><dd>' + r.newOk + '</dd></div>';
    } else h += '<div><dt>Qayta koʻrilgan kartochkalar</dt><dd>' + bad + '</dd></div>';
    h += '<div><dt>Sarflangan vaqt</dt><dd>' + fmt(r.dur) + '</dd></div></dl><div class="stack">';
    if (r.wrong.length) h += '<button class="btn primary" data-act="retryWrong">Xatolar ustida ishlash: ' + r.wrong.length + ' ta savol</button>';
    h += '<button class="btn' + (r.wrong.length ? '' : ' primary') + '" data-act="again">Yana boshlash</button>' +
      '<button class="btn" data-act="homeNow">Bosh sahifa</button></div>';
    if (r.wrong.length) {
      h += '<h2 class="sec">Xato qilingan savollar</h2><ul>' + r.wrong.map(function (w) {
        return '<li class="vq"><p class="q-text sm">' + esc(w.q.q) + '</p><ul>' +
          (w.mine.length ? w.mine.filter(function (m) {
            return w.q.type === 'input' || !w.q.answers.some(function (a) { return a.ok && a.t === m; });
          }).map(function (m) { return '<li class="mine">' + esc(m) + '</li>'; }).join('') : '<li>Javob berilmagan</li>') +
          w.q.answers.filter(function (a) { return a.ok; }).map(function (a) { return '<li class="ok">' + esc(a.t) + '</li>'; }).join('') +
          '</ul>' + (w.q.hint ? '<p class="hint">' + esc(w.q.hint) + '</p>' : '') + '</li>';
      }).join('') + '</ul>';
    }
    return h;
  };

  function viewList(p) {
    var t = testById(p.id), needle = (p.s || '').toLowerCase().trim(), shown = 0, total = 0, limit = p.n || 100, h = '';
    t.questions.forEach(function (q, i) {
      var r = pr(t.id, q.id);
      if (p.fav && !(r && r.fav)) return;
      if (needle && (q.q + '\n' + q.answers.map(function (a) { return a.t; }).join('\n')).toLowerCase().indexOf(needle) < 0) return;
      total++;
      if (shown >= limit) return;
      shown++;
      h += '<li class="vq"><div class="vq-h"><span>' + (i + 1) + '-savol' + (q.cat ? ', ' + esc(q.cat) : '') +
        (r && (r.ok || r.bad) ? ', toʻgʻri ' + r.ok + ', xato ' + r.bad : '') + '</span>' +
        '<button class="star' + (r && r.fav ? ' on' : '') + '" data-act="favQ" data-q="' + q.id + '" aria-pressed="' + !!(r && r.fav) + '" aria-label="Sevimlilarga qoʻshish">★</button></div>' +
        '<p class="q-text sm">' + esc(q.q) + '</p><ul>' +
        q.answers.filter(function (a) { return a.ok || !p.onlyOk; }).map(function (a) {
          return '<li' + (a.ok ? ' class="ok"' : '') + '>' + esc(a.t) + '</li>';
        }).join('') + '</ul>' + (q.hint ? '<p class="hint">' + esc(q.hint) + '</p>' : '') + '</li>';
    });
    if (!total) return '<p class="muted" style="padding:1.5rem 0">' + (needle ? 'Bu soʻz boʻyicha savol topilmadi.' : 'Sevimli savollar hali yoʻq. Savol yonidagi yulduzchani bosing.') + '</p>';
    return '<ul>' + h + '</ul>' + (total > shown ? '<div class="stack"><button class="btn" data-act="more">Yana koʻrsatish (' + (total - shown) + ' ta qoldi)</button></div>' : '');
  }
  VIEW.view = function (p) {
    var t = testById(p.id);
    if (!t) return head('Test topilmadi');
    return head(t.title) +
      '<input class="search" type="search" data-on="vSearch" value="' + esc(p.s || '') + '" placeholder="Savol yoki javobdan qidirish" aria-label="Qidirish">' +
      '<div class="chips"><button class="chip" data-act="vT" data-k="onlyOk" aria-pressed="' + !!p.onlyOk + '">Faqat toʻgʻri javoblar</button>' +
      '<button class="chip" data-act="vT" data-k="fav" aria-pressed="' + !!p.fav + '">Sevimlilar</button></div>' +
      '<div id="vlist">' + viewList(p) + '</div>';
  };

  VIEW.editor = function (p) {
    var t = p.id && testById(p.id);
    return head(t ? 'Testni tahrirlash' : 'Yangi test') +
      '<label class="lbl" for="edTitle">Test nomi</label>' +
      '<input class="search" id="edTitle" maxlength="120" autocomplete="off" placeholder="Masalan: Soliq nazariyasi, 1-oraliq">' +
      '<div class="ed-tools"><button class="chip" data-act="openFile">Fayldan ochish (.txt, .docx)</button>' +
      (t ? '' : '<button class="chip" data-act="sample">Namuna qoʻyish</button>') + '</div>' +
      '<label class="lbl" for="edText">Savollar</label>' +
      '<textarea class="ed-text" id="edText" data-on="edText" spellcheck="false" autocapitalize="off" placeholder="? Savol matni&#10;+ Toʻgʻri javob&#10;- Notoʻgʻri javob&#10;- Notoʻgʻri javob"></textarea>' +
      '<div class="ed-status" id="edStatus" aria-live="polite"></div>' +
      '<details class="help"><summary>Savollar qanday yoziladi</summary>' +
      '<pre>? Savol matni\n+ Toʻgʻri javob\n- Notoʻgʻri javob\n- Notoʻgʻri javob\n! Izoh (ixtiyoriy)</pre>' +
      '<p>Bir nechta «+» qoʻyilsa, savol koʻp javobli boʻladi. Faqat «+» javoblar yozilsa, javob klaviaturadan kiritiladi. «@ Boʻlim nomi» qatori undan keyingi savollarni boʻlimga ajratadi.</p>' +
      '<p>HEMIS qolipi ham oʻqiladi: javoblar «====» bilan, savollar «++++» bilan ajratiladi, toʻgʻri javob «#» bilan boshlanadi.</p></details>' +
      dock('<button class="btn primary" data-act="saveEd">Saqlash</button>');
  };
  AFTER.editor = function (p) {
    var t = p.id && testById(p.id), ta = $('#edText'), ti = $('#edTitle');
    if (t) { ti.value = t.title; ta.value = P.serialize(t.questions); edStatus(); }
    else DB.get('draft').then(function (d) {
      if (d && S.view.name === 'editor' && !S.view.p.id && !ta.value) { ta.value = d.text || ''; ti.value = d.title || ''; }
      edStatus();
    });
    ti.addEventListener('input', draftSoon);
  };
  var draftTimer;
  function draftSoon() {
    if (S.view.p.id) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(function () {
      var ta = $('#edText'), ti = $('#edTitle');
      if (ta && S.view.name === 'editor') DB.set('draft', { title: ti.value, text: ta.value }).catch(function () {});
    }, 600);
  }
  function edStatus() {
    var ta = $('#edText'), box = $('#edStatus');
    if (!ta || !box) return null;
    if (!ta.value.trim()) { box.innerHTML = ''; return null; }
    var r = P.parse(ta.value), h = '<p class="' + (r.questions.length ? 'good' : 'muted') + '">' +
      (r.questions.length ? r.questions.length + ' ta savol tayyor.' : 'Hali birorta ham toʻliq savol yoʻq.') +
      (r.format === 'hemis' ? ' HEMIS qolipi aniqlandi.' : '') + '</p>';
    if (r.warnings.length) {
      h += '<ul>' + r.warnings.slice(0, 6).map(function (w) { return '<li>' + w.line + '-qator: ' + esc(w.msg) + '</li>'; }).join('') +
        (r.warnings.length > 6 ? '<li>Yana ' + (r.warnings.length - 6) + ' ta ogohlantirish bor.</li>' : '') + '</ul>';
    }
    box.innerHTML = h;
    return r;
  }

  VIEW.stats = function () {
    var h = '<header class="top"><h1>Statistika</h1></header>';
    var qs = 0, ms = 0;
    S.tests.forEach(function (t) { qs += t.questions.length; ms += mastered(t); });
    if (!S.attempts.length) {
      return h + '<section class="empty"><h2>Hali urinish yoʻq</h2><p>Birorta testni mashq, imtihon yoki kartochka rejimida oʻtkazing. Natijalar shu yerda yigʻiladi.</p></section>';
    }
    var ok = 0, all = 0;
    S.attempts.forEach(function (a) { ok += a.ok; all += a.total; });
    h += '<dl class="facts"><div><dt>Oʻzlashtirilgan savollar</dt><dd>' + ms + ' / ' + qs + '</dd></div>' +
      '<div><dt>Urinishlar</dt><dd>' + S.attempts.length + '</dd></div>' +
      '<div><dt>Berilgan javoblar</dt><dd>' + all + '</dd></div>' +
      '<div><dt>Toʻgʻri javoblar ulushi</dt><dd>' + pct(ok, all) + ' %</dd></div></dl>';
    var t0 = new Date(); t0.setHours(0, 0, 0, 0);
    var days = [], map = {}, max = 1;
    for (var i = 13; i >= 0; i--) {
      var d = new Date(t0.getTime()); d.setDate(d.getDate() - i);
      var o = { d: d, ok: 0, bad: 0 };
      days.push(o); map[d.toDateString()] = o;
    }
    S.attempts.forEach(function (a) {
      var o = map[new Date(a.ts).toDateString()];
      if (o) { o.ok += a.ok; o.bad += a.total - a.ok; }
    });
    days.forEach(function (o) { max = Math.max(max, o.ok + o.bad); });
    h += '<h2 class="sec">Oxirgi 14 kun</h2><div class="days" role="img" aria-label="Oxirgi 14 kundagi toʻgʻri va xato javoblar soni">' + days.map(function (o) {
      var tip = o.d.getDate() + '.' + (o.d.getMonth() + 1) + ': toʻgʻri ' + o.ok + ', xato ' + o.bad;
      if (!o.ok && !o.bad) return '<div class="day" title="' + tip + '"><i class="d-0"></i></div>';
      return '<div class="day" title="' + tip + '">' +
        (o.bad ? '<i class="d-bad" style="height:' + (o.bad * 100 / max) + '%"></i>' : '') +
        (o.ok ? '<i class="d-ok" style="height:' + (o.ok * 100 / max) + '%"></i>' : '') + '</div>';
    }).join('') + '</div><div class="day-l" aria-hidden="true">' + days.map(function (o) { return '<span>' + o.d.getDate() + '</span>'; }).join('') + '</div>' +
      '<p class="legend"><span><i style="background:var(--ink)"></i>toʻgʻri</span><span><i style="background:var(--bad)"></i>xato</span><span>eng koʻpi: kuniga ' + max + ' ta javob</span></p>';
    h += '<h2 class="sec">Testlar boʻyicha</h2><ul class="rows">' + S.tests.slice().sort(function (a, b) {
      return pct(mastered(b), b.questions.length) - pct(mastered(a), a.questions.length);
    }).map(function (t) {
      var n = t.questions.length, m = mastered(t);
      return '<li><div class="r-h"><span>' + esc(t.title) + '</span><b>' + m + ' / ' + n + '</b></div><span class="bar"><i style="width:' + pct(m, n) + '%"></i></span></li>';
    }).join('') + '</ul>';
    return h;
  };

  VIEW.settings = function () {
    var s = S.set, h = '<header class="top"><h1>Sozlamalar</h1></header>';
    function seg(k, items, label) {
      return '<h2 class="sec">' + label + '</h2><div class="seg" role="group" aria-label="' + label + '">' + items.map(function (x) {
        return '<button data-act="setV" data-k="' + k + '" data-v="' + x[0] + '" aria-pressed="' + (s[k] === x[0]) + '">' + x[1] + '</button>';
      }).join('') + '</div>';
    }
    h += seg('theme', [['system', 'Tizimdagidek'], ['light', 'Yorugʻ'], ['dark', 'Qorongʻi']], 'Koʻrinish');
    h += seg('font', [['s', 'Kichik'], ['m', 'Oʻrta'], ['l', 'Katta']], 'Harf oʻlchami');
    h += '<h2 class="sec">Test paytida</h2><div class="opts">' +
      sw('Bitta javobli savolni bosilishi bilan tekshirish', s.instant, 'data-act="setT" data-k="instant"') +
      sw('Toʻgʻri javobdan keyin oʻzi keyingi savolga oʻtish', s.autoNext, 'data-act="setT" data-k="autoNext"') +
      sw('Ekran oʻchib qolmasin', s.wake, 'data-act="setT" data-k="wake"') + '</div>';
    h += '<h2 class="sec">Maʼlumotlar</h2><ul class="menu" style="margin-top:0">' +
      '<li><button data-act="backup">Zaxira nusxani faylga saqlash</button></li>' +
      '<li><button data-act="restore">Zaxira fayldan tiklash</button></li>' +
      (S.installEvt ? '<li><button data-act="install">Ilovani qurilmaga oʻrnatish</button></li>' : '') + '</ul>';
    h += '<p class="about">Testlar va natijalar faqat shu qurilmada saqlanadi, hech qayerga yuborilmaydi. ' +
      'Boshqa qurilmaga oʻtkazish uchun zaxira nusxadan foydalaning.</p>' +
      '<p class="about">Zukko ' + VERSION + '<br>Dasturchi: ' + AUTHOR + '</p>';
    return h;
  };

  /* ---------- amallar ---------- */
  function cfgFor() { return Object.assign({}, DEF_CFG, S.set.cfg || {}, { from: '', to: '', limit: '', filter: 'all' }); }
  function toggleFav(tid, qid) {
    var r = prw(tid, qid);
    r.fav = !r.fav;
    saveProg();
    return r.fav;
  }
  function saveTestText(t) { return P.serialize(t.questions); }

  var ACT = {
    back: function () { history.back(); },
    tab: function (el) { go(el.dataset.tab, {}, TABS.indexOf(S.view.name) >= 0); },
    homeNow: function () { go('home', {}, true); },
    add: function () { go('editor', {}); },
    addSample: function () {
      var t = { id: newId(), title: 'Namuna: Oʻzbekiston', created: Date.now(), updated: Date.now(), questions: P.parse(SAMPLE).questions };
      S.tests.unshift(t);
      DB.putTest(t).catch(fail);
      render();
    },
    openTest: function (el) { go('test', { id: el.dataset.id }); },
    pick: function () { S.pick = S.pick ? null : {}; render(); },
    pickOne: function (el) {
      var id = el.dataset.id;
      if (S.pick[id]) delete S.pick[id]; else S.pick[id] = true;
      render();
    },
    pickGo: function () {
      var ids = S.tests.filter(function (t) { return S.pick[t.id]; }).map(function (t) { return t.id; });
      S.pick = null;
      go('setup', { ids: ids, cfg: cfgFor() });
    },
    startDue: function () {
      var cfg = Object.assign({}, DEF_CFG, { mode: 'cards', filter: 'due' });
      startSession({ ids: S.tests.map(function (t) { return t.id; }), cfg: cfg });
    },
    setup: function (el) { go('setup', { ids: [el.dataset.id], cfg: cfgFor() }); },
    view: function (el) { go('view', { id: el.dataset.id, s: '', onlyOk: false, fav: false, n: 100 }); },
    edit: function (el) { go('editor', { id: el.dataset.id }); },
    saveTest: function (el) {
      var t = testById(el.dataset.id);
      download(safeName(t.title) + '.txt', saveTestText(t), 'text/plain;charset=utf-8');
      toast('Fayl saqlandi: ' + safeName(t.title) + '.txt');
    },
    shareTest: function (el) { var t = testById(el.dataset.id); shareFile(safeName(t.title) + '.txt', saveTestText(t)); },
    resetTest: function (el) {
      var t = testById(el.dataset.id);
      if (!confirm('«' + t.title + '» testi boʻyicha hamma natija, sevimlilar va kartochka holati oʻchiriladi. Davom etilsinmi?')) return;
      delete S.prog[t.id];
      flushProg(); render();
      toast('Natijalar tozalandi.');
    },
    delTest: function (el) {
      var t = testById(el.dataset.id);
      if (!confirm('«' + t.title + '» testi butunlay oʻchiriladi. Uni qaytarib boʻlmaydi. Oʻchirilsinmi?')) return;
      S.tests = S.tests.filter(function (x) { return x.id !== t.id; });
      delete S.prog[t.id];
      DB.delTest(t.id).catch(fail);
      flushProg();
      history.back();
    },

    cfg: function (el) { S.view.p.cfg[el.dataset.k] = el.dataset.v; syncState(); render(); },
    cfgT: function (el) { var c = S.view.p.cfg; c[el.dataset.k] = !c[el.dataset.k]; syncState(); render(); },
    start: function () {
      var p = S.view.p, c = p.cfg;
      S.set.cfg = { mode: c.mode, shuffleQ: c.shuffleQ, shuffleA: c.shuffleA, minutes: c.minutes };
      saveSet();
      startSession(JSON.parse(JSON.stringify(p)));
    },

    sel: function (el) {
      var s = S.ses, it = s.items[s.i], k = +el.dataset.a;
      if (it.checked && s.mode === 'train') return;
      if (it.q.type === 'single') it.sel = [k];
      else { var at = it.sel.indexOf(k); if (at >= 0) it.sel.splice(at, 1); else it.sel.push(k); }
      if (s.mode === 'train' && it.q.type === 'single' && S.set.instant) ACT.check(); else render();
    },
    check: function () {
      var s = S.ses, it = s.items[s.i];
      if (it.checked || !answered(it)) return;
      record(it);
      render();
      var btn = $('#nextBtn');
      if (btn) btn.focus({ preventScroll: true });
      if (S.set.autoNext && it.ok && s.i < s.items.length - 1) {
        var at = s.i;
        setTimeout(function () { if (S.ses === s && s.i === at) ACT.next(); }, 800);
      }
    },
    next: function () { var s = S.ses; if (s.i < s.items.length - 1) { s.i++; render(); window.scrollTo(0, 0); } },
    prev: function () { var s = S.ses; if (s.i > 0) { s.i--; render(); window.scrollTo(0, 0); } },
    jump: function (el) { S.ses.i = +el.dataset.i; render(); window.scrollTo(0, 0); },
    fav: function () { var it = S.ses.items[S.ses.i]; toggleFav(it.tid, it.q.id); render(); },
    finish: function () { finish(); },
    finishAsk: function () {
      var left = S.ses.items.filter(function (it) { return !answered(it); }).length;
      if (left && !confirm(left + ' ta savolga javob berilmagan. Ular xato deb hisoblanadi. Imtihon yakunlansinmi?')) return;
      finish();
    },
    quit: function () {
      var s = S.ses;
      if (s.mode === 'train') { if (s.items.some(function (it) { return it.checked; })) finish(); else history.back(); return; }
      if (confirm('Imtihon yakunlanmagan. Hozir chiqilsa, natija saqlanmaydi. Chiqilsinmi?')) history.back();
    },

    flip: function () { var s = S.ses; s.flipped = !s.flipped; render(); },
    rate: function (el) { rate(el.dataset.v === '1'); },
    undo: function () { undoCard(); },
    favCard: function () { var c = S.ses.queue[0]; toggleFav(c.tid, c.q.id); render(); },
    quitCards: function () { if (S.ses.hist.length) finishCards(); else history.back(); },

    retryWrong: function () {
      var r = S.res, p = JSON.parse(JSON.stringify({ ids: r.p.ids, cfg: r.p.cfg }));
      p.cfg.mode = 'train';
      var items = r.wrong.map(function (w) { return { tid: w.tid, q: w.q, n: 0 }; });
      if (p.cfg.shuffleQ) shuffle(items);
      startSession(p, items, true);
    },
    again: function () { history.back(); },

    vT: function (el) { var p = S.view.p; p[el.dataset.k] = !p[el.dataset.k]; p.n = 100; syncState(); render(); },
    favQ: function (el) {
      var on = toggleFav(S.view.p.id, el.dataset.q);
      el.classList.toggle('on', on); el.setAttribute('aria-pressed', on);
    },
    more: function () { var p = S.view.p; p.n = (p.n || 100) + 200; $('#vlist').innerHTML = viewList(p); },

    openFile: function () { S.fileMode = 'editor'; fileInput.accept = '.txt,.docx,.json,text/plain'; fileInput.click(); },
    sample: function () {
      var ta = $('#edText'), ti = $('#edTitle');
      if (ta.value.trim() && !confirm('Yozilgan matn namuna bilan almashtiriladi. Davom etilsinmi?')) return;
      ta.value = SAMPLE;
      if (!ti.value.trim()) ti.value = 'Namuna: Oʻzbekiston';
      ON.edText(ta);
    },
    saveEd: function () {
      var ta = $('#edText'), ti = $('#edTitle'), title = ti.value.trim(), r = P.parse(ta.value);
      if (!r.questions.length) { toast('Saqlash uchun kamida bitta toʻliq savol kerak.'); ta.focus(); return; }
      if (!title) { toast('Test nomini yozing.'); ti.focus(); return; }
      if (r.skipped && !confirm(r.skipped + ' ta savolda xato bor, ular saqlanmaydi. Qolgan ' + r.questions.length + ' ta savol saqlansinmi?')) return;
      var id = S.view.p.id, t = id && testById(id);
      if (t) {
        t.title = title; t.questions = r.questions; t.updated = Date.now();
        var keep = {}, old = S.prog[t.id] || {};
        r.questions.forEach(function (q) { if (old[q.id]) keep[q.id] = old[q.id]; });
        S.prog[t.id] = keep;
        flushProg();
        DB.putTest(t).then(function () { toast('Test saqlandi.'); history.back(); }).catch(fail);
      } else {
        t = { id: newId(), title: title, created: Date.now(), updated: Date.now(), questions: r.questions };
        S.tests.unshift(t);
        DB.putTest(t).then(function () {
          clearTimeout(draftTimer);
          DB.set('draft', null).catch(function () {});
          toast('Test saqlandi: ' + r.questions.length + ' ta savol.');
          go('test', { id: t.id }, true);
        }).catch(fail);
      }
    },

    setV: function (el) { S.set[el.dataset.k] = el.dataset.v; saveSet(); applySet(); render(); },
    setT: function (el) { S.set[el.dataset.k] = !S.set[el.dataset.k]; saveSet(); render(); },
    backup: function () {
      var d = new Date(), stamp = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      download('Zukko_zaxira_' + stamp + '.json', JSON.stringify({ zukko: 1, saved: Date.now(), tests: S.tests, prog: S.prog, attempts: S.attempts }), 'application/json');
      toast('Zaxira nusxa saqlandi.');
    },
    restore: function () { S.fileMode = 'backup'; fileInput.accept = '.json,application/json'; fileInput.click(); },
    install: function () {
      var e = S.installEvt;
      if (!e) return;
      e.prompt();
      e.userChoice.then(function () { S.installEvt = null; if (S.view.name === 'settings') render(); });
    }
  };

  var ON = {
    cfgN: function (el) {
      var p = S.view.p;
      p.cfg[el.dataset.k] = el.value;
      syncState();
      AFTER.setup(p);
    },
    ansText: function (el) {
      var s = S.ses, it = s.items[s.i];
      it.text = el.value;
      var b = $('#checkBtn');
      if (b) b.disabled = !answered(it);
    },
    edText: function () { edStatus(); draftSoon(); },
    vSearch: function (el) {
      var p = S.view.p;
      p.s = el.value; p.n = 100;
      syncState();
      $('#vlist').innerHTML = viewList(p);
    }
  };

  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    var f = ACT[el.dataset.act];
    if (f) f(el, e);
  });
  document.addEventListener('input', function (e) {
    var k = e.target.dataset && e.target.dataset.on;
    if (k && ON[k]) ON[k](e.target);
  });
  document.addEventListener('keydown', function (e) {
    var s = S.ses, tag = e.target.tagName;
    if (!s || e.ctrlKey || e.altKey || e.metaKey) return;
    if (s.mode === 'cards') {
      if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); ACT.flip(); }
      else if (e.key === 'ArrowRight') rate(true);
      else if (e.key === 'ArrowLeft') rate(false);
      return;
    }
    var it = s.items[s.i];
    if (e.key === 'Enter') {
      if (tag === 'BUTTON') return;
      e.preventDefault();
      if (s.mode === 'train') { if (!it.checked) ACT.check(); else if (s.i === s.items.length - 1) finish(); else ACT.next(); }
      else if (s.i < s.items.length - 1) ACT.next();
      return;
    }
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (/^[1-9]$/.test(e.key)) {
      var btn = document.querySelectorAll('.answers .ans')[+e.key - 1];
      if (btn && !btn.disabled) btn.click();
    } else if (e.key === 'ArrowRight' && (s.mode === 'exam' || it.checked)) ACT.next();
    else if (e.key === 'ArrowLeft') ACT.prev();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { if (progTimer) flushProg(); }
    else if (S.ses) wakeOn();
  });
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    S.installEvt = e;
    if (S.view.name === 'settings') render();
  });
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', applySet);
  }

  /* ---------- ishga tushirish ---------- */
  function boot() {
    DB.open().then(function () {
      return Promise.all([DB.allTests(), DB.get('prog'), DB.get('attempts'), DB.get('settings')]);
    }).then(function (r) {
      S.tests = (r[0] || []).sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
      S.prog = r[1] || {};
      S.attempts = r[2] || [];
      S.set = Object.assign({}, DEF, r[3] || {});
      applySet();
      // Sahifa yangilanganda oʻsha boʻlimda qolish (test va tahrir oynasidan tashqari)
      var st = history.state;
      if (st && st.name && ['quiz', 'cards', 'result', 'editor'].indexOf(st.name) < 0) S.view = { name: st.name, p: st.p || {} };
      syncState();
      render();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    }).catch(function (e) {
      console.error(e);
      app.innerHTML = '<section class="empty"><h2>Xotira ochilmadi</h2><p>Brauzer bu sahifaga maʼlumot saqlashga ruxsat bermadi. Maxfiy (inkognito) rejimdan chiqing yoki boshqa brauzerda oching.</p></section>';
    });
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      // Yangi versiya oʻrnatilsa, sahifa oʻzi yangilanadi (test yoki tahrir paytida emas)
      var hadSW = !!navigator.serviceWorker.controller, reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!hadSW || reloading) return;
        if (S.ses || S.view.name === 'editor') { toast('Yangi versiya tayyor. Ilova qayta ochilganda yangilanadi.'); return; }
        reloading = true;
        location.reload();
      });
      navigator.serviceWorker.register('sw.js').catch(function (e) { console.warn('SW:', e); });
    }
  }
  boot();
})();
