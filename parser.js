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

  /* ---------- Word jadvali ----------
     Jadval qatori test boʻladi: savol katagi + kamida ikki javob katagi.
     Toʻgʻri javob shu tartibda izlanadi: sarlavhadagi «Toʻgʻri javob» ustuni
     (javob matni yoki A/B/1/2 kaliti), javob oldidagi * yoki # belgisi,
     qatorda yolgʻiz ajratilgan (qalin, rangli, fonli) javob.
     Topilmasa taxmin qilinmaydi: savol belgisiz chiqadi va tahlilchi ogohlantiradi. */

  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function decode(s) {
    return s.replace(/&(#x?[0-9a-fA-F]+|[a-z]+);/g, function (all, n) {
      if (n.charAt(0) !== '#') return ENT[n] || all;
      return String.fromCodePoint(n.charAt(1) === 'x' ? parseInt(n.slice(2), 16) : parseInt(n.slice(1), 10));
    });
  }

  // Ichma-ich jadvallarni hisobga olib, faqat tashqi teglarni ajratadi
  function topLevel(xml, tag) {
    var re = new RegExp('<w:' + tag + '[ >]|</w:' + tag + '>', 'g'), out = [], depth = 0, start = 0, m;
    while ((m = re.exec(xml))) {
      if (m[0].charAt(1) !== '/') { if (depth++ === 0) start = m.index; }
      else if (depth > 0 && --depth === 0) out.push(xml.slice(start, m.index + m[0].length));
    }
    return out;
  }

  function hexColor(v) {
    if (!/^[0-9A-Fa-f]{6}$/.test(v || '')) return null;
    return [0, 2, 4].map(function (i) { return parseInt(v.substr(i, 2), 16); });
  }
  // Fon: oqdan farqli har qanday rang. Matn rangi: qora-kulrang emas, aniq rang.
  function isFill(v) { var c = hexColor(v); return !!c && Math.min(c[0], c[1], c[2]) < 0xF0; }
  function isInk(v) { var c = hexColor(v); return !!c && Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) > 0x50; }
  function attr(xml, tag, name) {
    var m = new RegExp('<w:' + tag + ' [^>]*w:' + name + '="([^"]*)"').exec(xml);
    return m ? m[1] : null;
  }
  function runMarked(rPr) {
    if (!rPr) return false;
    if (/<w:b\/>|<w:b w:val="(?:1|true|on)"\/>/.test(rPr)) return true;
    var hl = attr(rPr, 'highlight', 'val');
    if (hl && hl !== 'none') return true;
    return isFill(attr(rPr, 'shd', 'fill')) || isInk(attr(rPr, 'color', 'val'));
  }

  function cellInfo(tc) {
    var tcPr = /^<w:tc[ >][\s\S]*?(<w:tcPr>[\s\S]*?<\/w:tcPr>)/.exec(tc);
    var marked = !!tcPr && isFill(attr(tcPr[1], 'shd', 'fill'));
    var paras = [];
    (tc.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).forEach(function (p) {
      var s = '';
      (p.match(/<w:r[ >][\s\S]*?<\/w:r>/g) || []).forEach(function (r) {
        var t = '', m, re = /<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br[^>]*\/>/g;
        while ((m = re.exec(r))) t += m[1] !== undefined ? decode(m[1]) : m[0].indexOf('<w:tab') === 0 ? ' ' : '\n';
        var rPr = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(r);
        if (t.trim() && runMarked(rPr && rPr[0])) marked = true;
        s += t;
      });
      s = clean(s).split('\n').map(function (l) { return l.replace(/[ \t]+/g, ' ').trim(); }).filter(Boolean).join('\n');
      if (s) paras.push(s);
    });
    return { t: paras.join('\n'), m: marked };
  }

  var H_SKIP = /^(№|n|no|#|t\/?r|т\/?р)\.?$|bob\b|боб\b|bo.?lim|бўлим|булим|раздел|qiyin|қийин|кийин|сложн|daraja|даража|ball|балл|mavzu|мавзу|тема/;
  var H_BAD = /noto|нотў|нотуғ|нотуг|неправ|невер|incorrect|wrong|muqobil|муқобил|мукобил|дистрак|distrak|альтерн|alternat/;
  var H_OK = /to.?g.?ri|тўғри|туғри|тугри|правил|верн|correct|kalit|калит|ключ/;
  var H_Q = /savol|савол|вопрос|topshiri|топшири|задани|question|test|тест/;
  var H_ANS = /javob|жавоб|ответ|variant|вариант|answer|^[a-fа-е][).]?$/;
  function headClass(t) {
    t = t.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!t) return '';
    if (H_SKIP.test(t)) return 'skip';
    if (H_BAD.test(t)) return 'a';
    if (H_OK.test(t)) return 'ok';
    if (H_Q.test(t)) return 'q';
    if (H_ANS.test(t)) return 'a';
    return '';
  }
  function headerOf(cells) {
    // Sarlavha: qisqa yorliqlar, soʻroq belgisi yoʻq, boʻsh boʻlmagan kataklarning yarmidan koʻpi taniladi
    if (!cells.every(function (c) { return c.t.length <= 40 && c.t.indexOf('?') < 0; })) return null;
    var cls = cells.map(function (c) { return headClass(c.t); });
    var filled = cells.filter(function (c) { return c.t; }).length;
    var known = cls.filter(function (c) { return c; }).length;
    return (cls.indexOf('q') >= 0 || cls.indexOf('ok') >= 0) && known * 2 > filled ? cls : null;
  }

  var LAT = 'abcdef', CYR = 'абвгде';
  // «B», «b)», «2» → javob tartibi; variantlar sonidan oshsa — kalit yaroqsiz (-1)
  function keyIndex(v, count) {
    var m = /^\s*([A-Fa-fА-Еа-е]|\d)\s*[).]?\s*$/.exec(v);
    if (!m) return null;
    var c = m[1].toLowerCase(), i = /\d/.test(c) ? +c - 1 : LAT.indexOf(c) >= 0 ? LAT.indexOf(c) : CYR.indexOf(c);
    return i >= 0 && i < count ? i : -1;
  }
  var MARK = /^(?:[*#]\s*|\+\s+)/;
  function stripAns(t) { return t.replace(MARK, '').replace(/^[A-Fa-fА-Еа-е]\)\s+/, '').trim(); }

  function rowQuestion(cells, head) {
    var q = '', ans = [], cols, i, keyed = false, badKey = false;
    if (head) {
      var qcol = head.indexOf('q'), ccol = head.indexOf('ok');
      if (qcol < 0) for (i = 0; i < head.length; i++) if (head[i] !== 'skip' && head[i] !== 'ok') { qcol = i; break; }
      q = cells[qcol] ? cells[qcol].t : '';
      cols = [];
      for (i = 0; i < head.length; i++) {
        if (i === qcol || i === ccol || head[i] === 'skip') continue;
        if (head[i] === 'a' || i > qcol) cols.push(i);
      }
      var vals = cols.map(function (c) { return cells[c] || { t: '', m: false }; }).filter(function (c) { return c.t; });
      if (ccol >= 0) {
        var v = cells[ccol] ? cells[ccol].t : '', k = vals.length > 1 ? keyIndex(v, vals.length) : null;
        if (k !== null) {
          // Ustunda harf yoki raqam: u javob emas, kalit
          ans = vals.map(function (c, j) { return { t: stripAns(c.t), ok: j === k }; });
          keyed = k >= 0; badKey = k < 0;
        } else {
          if (v) ans.push({ t: stripAns(v), ok: true });
          vals.forEach(function (c) { ans.push({ t: stripAns(c.t), ok: false }); });
          keyed = !!v;
        }
        return { q: q, answers: ans.filter(function (a) { return a.t; }), keyed: keyed, badKey: badKey };
      }
      ans = vals;
    } else {
      for (i = 0; i < cells.length; i++) {
        var t = cells[i].t;
        if (!t || /^\d{1,4}[.)]?$/.test(t)) continue;
        if (!q) q = t; else ans.push(cells[i]);
      }
    }
    // Sarlavhada toʻgʻri javob ustuni yoʻq: belgi yoki ajratishdan izlanadi
    var marks = ans.filter(function (c) { return MARK.test(c.t); }).length;
    var fmt = ans.filter(function (c) { return c.m; }).length;
    var out = ans.map(function (c) {
      return { t: stripAns(c.t), ok: marks ? MARK.test(c.t) : fmt === 1 && c.m };
    }).filter(function (a) { return a.t; });
    keyed = out.some(function (a) { return a.ok; });
    return { q: q, answers: out, keyed: keyed, badKey: false };
  }

  function docxTables(xml) {
    var items = [];
    topLevel(String(xml || ''), 'tbl').forEach(function (tbl) {
      var rows = topLevel(tbl.replace(/^<w:tbl[ >]/, ''), 'tr').map(function (tr) {
        return topLevel(tr.replace(/^<w:tr[ >]/, ''), 'tc').map(cellInfo);
      });
      var head = null, found = [];
      rows.forEach(function (cells, r) {
        if (!cells.length) return;
        var h = headerOf(cells);
        if (h && (!head || r === 0 || h.join() === head.join())) { head = h; return; }
        var it = rowQuestion(cells, head);
        if (it.q && it.answers.length >= 2) found.push(it);
      });
      var keyed = found.filter(function (it) { return it.keyed; }).length;
      // Sarlavhasiz jadval test hisoblanadi, agar qatorlarning kamida yarmida kalit topilsa:
      // aks holda bu oddiy maʼlumot jadvali (masalan, yillar boʻyicha koʻrsatkichlar)
      if (head ? found.length >= 1 : found.length >= 2 && keyed * 2 >= found.length) items = items.concat(found);
    });
    if (!items.length) return null;
    var lines = [], nokey = 0, badKey = 0;
    items.forEach(function (it) {
      if (!it.keyed) nokey++;
      if (it.badKey) badKey++;
      lines.push('? ' + it.q.split('\n').join('\n  '));
      it.answers.forEach(function (a) { lines.push((a.ok ? '+ ' : '- ') + a.t.split('\n').join('\n  ')); });
      lines.push('');
    });
    return { text: lines.join('\n'), count: items.length, nokey: nokey, badKey: badKey };
  }

  return { parse: parse, serialize: serialize, normAnswer: normAnswer, hash: hash, docxTables: docxTables };
});
