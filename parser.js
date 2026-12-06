/* Zukko: test matnini tahlil qilish.
   Ikki qolip tushuniladi:
   1) belgili:  ? savol,  + toʻgʻri javob,  - notoʻgʻri javob,  ! izoh,  @ boʻlim
   2) HEMIS:    savol ==== javob ==== #toʻgʻri javob ++++
   Brauzerda ham, Node'da ham ishlaydi. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ZukkoParser = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var OK_MARKS = '+#';
  var BAD_MARKS = '-=–—−';

  function hash(s) {
    var h1 = 0x811c9dc5, h2 = 0x9747b28c;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193);
      h2 = Math.imul(h2 ^ c, 0x5bd1e995);
      h2 ^= h2 >>> 13;
    }
    return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
  }

  // Koʻrinmas belgilar kod orqali yasaladi: manbada koʻrinmaydigan belgi qolmasin.
  var NBSP = new RegExp('[' + String.fromCharCode(0xA0, 0x2007, 0x202F) + ']', 'g');
  var ZERO = new RegExp('[' + String.fromCharCode(0xFEFF, 0x200B, 0x200C, 0x200D) + ']', 'g');

  function clean(text) {
    return String(text || '')
      .replace(ZERO, '')
      .replace(/\r\n?/g, '\n')
      .replace(NBSP, ' ');
  }

  function isHemis(text) {
    return /^[ \t]*(\+{4,}|={4,})[ \t]*$/m.test(text);
  }

  function parseHemis(lines, raw, warn) {
    var parts = [[]], startLine = 1;
    function flush(lineNo) {
      var texts = parts.map(function (p) {
        return p.map(function (l) { return l.trim(); }).join('\n').trim();
      });
      parts = [[]];
      var q = texts[0], from = startLine;
      startLine = lineNo + 1;
      if (texts.every(function (t) { return !t; })) return;
      var answers = [];
      for (var i = 1; i < texts.length; i++) {
        var t = texts[i];
        if (!t) continue;
        var ok = t.charAt(0) === '#';
        if (ok) t = t.slice(1).trim();
        if (t) answers.push({ t: t, ok: ok });
      }
      raw.push({ q: q, answers: answers, hint: '', cat: '', line: from });
    }
    for (var n = 0; n < lines.length; n++) {
      var s = lines[n].trim();
      if (/^\+{4,}$/.test(s)) flush(n + 1);
      else if (/^={4,}$/.test(s)) parts.push([]);
      else parts[parts.length - 1].push(lines[n]);
    }
    flush(lines.length);
  }

  function parseMarked(lines, raw, warn) {
    var cur = null, last = null, cat = '', orphan = 0, blank = true;
    for (var n = 0; n < lines.length; n++) {
      var s = lines[n].trim();
      if (!s) { blank = true; continue; }
      var afterBlank = blank, indented = /^[ \t]/.test(lines[n]);
      blank = false;
      var m = s.charAt(0), rest = s.slice(1).trim();
      if (m === '?') {
        cur = { q: rest, answers: [], hint: '', cat: cat, line: n + 1 };
        raw.push(cur);
        last = { o: cur, k: 'q' };
      } else if (m === '@') {
        cat = rest;
        last = null;
      } else if (cur && (OK_MARKS.indexOf(m) >= 0 || BAD_MARKS.indexOf(m) >= 0)) {
        var a = { t: rest, ok: OK_MARKS.indexOf(m) >= 0 };
        cur.answers.push(a);
        last = { o: a, k: 't' };
      } else if (cur && m === '!') {
        cur.hint = cur.hint ? cur.hint + '\n' + rest : rest;
        last = { o: cur, k: 'hint' };
      } else if (last && indented) {
        // Boshida boʻsh joy bor qator: oldingi savol yoki javobning davomi
        last.o[last.k] = last.o[last.k] ? last.o[last.k] + '\n' + s : s;
      } else if (cur && cur.answers.length && afterBlank) {
        // Boʻsh qatordan keyingi belgisiz qator: «?» tushib qolgan savol
        warn(n + 1, '«?» belgisi yoʻq. Qator yangi savol deb olindi.');
        cur = { q: s, answers: [], hint: '', cat: cat, line: n + 1 };
        raw.push(cur);
        last = { o: cur, k: 'q' };
      } else if (last && last.k === 't') {
        // Javobdan keyingi belgisiz qator: «-» tushib qolgan javob
        warn(n + 1, '«-» belgisi yoʻq. Qator notoʻgʻri javob deb olindi.');
        var w = { t: s, ok: false };
        cur.answers.push(w);
        last = { o: w, k: 't' };
      } else if (last) {
        last.o[last.k] = last.o[last.k] ? last.o[last.k] + '\n' + s : s;
      } else {
        orphan++;
        if (orphan <= 3) warn(n + 1, 'Savoldan oldin kelgan qator tashlab ketildi. Savol «?» bilan boshlanadi.');
      }
    }
  }

  function parse(text) {
    var src = clean(text), lines = src.split('\n');
    var raw = [], warnings = [];
    function warn(line, msg) { warnings.push({ line: line, msg: msg }); }
    var format = isHemis(src) ? 'hemis' : 'belgili';
    if (format === 'hemis') parseHemis(lines, raw, warn); else parseMarked(lines, raw, warn);

    var questions = [], seen = {}, skipped = 0;
    raw.forEach(function (r) {
      var answers = r.answers.filter(function (a) { return a.t; });
      var okCount = answers.filter(function (a) { return a.ok; }).length;
      if (!r.q) { skipped++; warn(r.line, 'Savol matni boʻsh.'); return; }
      if (!answers.length) { skipped++; warn(r.line, 'Savolda javob yoʻq.'); return; }
      if (!okCount) {
        skipped++;
        warn(r.line, format === 'hemis'
          ? 'Toʻgʻri javob belgilanmagan. Uni «#» bilan belgilang.'
          : 'Toʻgʻri javob belgilanmagan. Uni «+» bilan belgilang.');
        return;
      }
      var type = okCount === answers.length ? 'input' : okCount > 1 ? 'multi' : 'single';
      var key = r.q + '\n' + answers.map(function (a) { return (a.ok ? '+' : '-') + a.t; }).sort().join('\n');
      var id = hash(key);
      if (seen[id]) { seen[id]++; id += '_' + seen[id]; warn(r.line, 'Bu savol takrorlangan.'); } else seen[id] = 1;
      questions.push({ id: id, q: r.q, answers: answers, type: type, hint: r.hint || '', cat: r.cat || '' });
    });
    return { format: format, questions: questions, warnings: warnings, skipped: skipped };
  }

  function serialize(questions) {
    var out = [], cat = '';
    questions.forEach(function (q) {
      if ((q.cat || '') !== cat) { cat = q.cat || ''; out.push('@ ' + cat, ''); }
      out.push('? ' + q.q.split('\n').join('\n  '));
      q.answers.forEach(function (a) { out.push((a.ok ? '+ ' : '- ') + a.t.split('\n').join('\n  ')); });
      if (q.hint) q.hint.split('\n').forEach(function (h) { out.push('! ' + h); });
      out.push('');
    });
    return out.join('\n').replace(/\n+$/, '\n');
  }

  function normAnswer(s) {
    return String(s).toLowerCase()
      .replace(/[ʻʼ‘’`´']/g, "'")
      .replace(/ё/g, 'е')
      .replace(/\s+/g, ' ')
      .replace(/(\d),(\d)/g, '$1.$2')
      .trim()
      .replace(/[.!?;:]+$/, '')
      .trim();
  }

  return { parse: parse, serialize: serialize, normAnswer: normAnswer, hash: hash };
});
