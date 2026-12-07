// Tahlilchi sinovi: node tools/sinov_parser.js
const P = require('../parser.js');
let ok = 0, bad = 0;
function t(name, cond, extra) {
  if (cond) ok++; else { bad++; console.log('XATO:', name, extra === undefined ? '' : JSON.stringify(extra)); }
}

// 1. Belgili qolip
let r = P.parse('? Poytaxt?\n+ Toshkent\n- Samarqand\n- Buxoro\n! Izoh matni\n\n? Ikki daryo\n+ Amudaryo\n+ Sirdaryo\n- Zarafshon\n\n? Yil?\n+ 1991\n');
t('belgili: 3 savol', r.questions.length === 3, r);
t('belgili: qolip', r.format === 'belgili');
t('single', r.questions[0].type === 'single');
t('multi', r.questions[1].type === 'multi');
t('input', r.questions[2].type === 'input');
t('izoh', r.questions[0].hint === 'Izoh matni');
t('ogohlantirish yoq', r.warnings.length === 0, r.warnings);

// 2. HEMIS qolipi
r = P.parse('Savol bir\n====\n#Togri\n====\nNotogri 1\n====\nNotogri 2\n++++\nSavol ikki\nikkinchi qator\n====\nA\n====\n# B\n++++\n');
t('hemis: 2 savol', r.questions.length === 2, r);
t('hemis: qolip', r.format === 'hemis');
t('hemis: togri javob', r.questions[0].answers[0].ok && r.questions[0].answers[0].t === 'Togri');
t('hemis: # dan keyin boshliq', r.questions[1].answers[1].ok && r.questions[1].answers[1].t === 'B');
t('hemis: kop qatorli savol', r.questions[1].q === 'Savol ikki\nikkinchi qator');

// 3. HEMIS: oxirgi ++++ yoq, CRLF, BOM
r = P.parse('﻿S1\r\n====\r\n#a\r\n====\r\nb\r\n++++\r\nS2\r\n====\r\n#c\r\n====\r\nd');
t('hemis: oxirgi blok', r.questions.length === 2, r);

// 4. Xatolar
r = P.parse('? Javobsiz\n\n? Togrisi yoq\n- a\n- b\n\n? Yaxshi\n+ a\n- b\n');
t('xato: 1 savol qoladi', r.questions.length === 1, r);
t('xato: 2 tashlab ketilgan', r.skipped === 2);
t('xato: 2 ogohlantirish', r.warnings.length === 2, r.warnings);
t('xato: qator raqami', r.warnings[0].line === 1 && r.warnings[1].line === 3, r.warnings);

// 5. Savoldan oldingi qator
r = P.parse('Sarlavha\n? S\n+ a\n- b');
t('yetim qator', r.questions.length === 1 && r.warnings.length === 1, r);

// 6. Veral (= notogri), uzun tire, kop qatorli javob
r = P.parse('? S\n= a\n+ b\n– c\n  davomi\n');
t('veral va tire', r.questions[0].answers.length === 3 && r.questions[0].answers[1].ok && !r.questions[0].answers[2].ok, r);
t('kop qatorli javob', r.questions[0].answers[2].t === 'c\ndavomi');

// 6a. Belgisi tushib qolgan qatorlar
r = P.parse('? S1\n+ a\n- b\n\nS2 belgisiz\n+ c\nd belgisiz\n- e\n');
t('tushgan ?: 2 savol', r.questions.length === 2 && r.questions[1].q === 'S2 belgisiz', r);
t('tushgan -: 3 javob', r.questions[1].answers.length === 3 && !r.questions[1].answers[1].ok && r.questions[1].type === 'single', r.questions[1]);
t('tushgan: 2 ogohlantirish', r.warnings.length === 2 && r.warnings[0].line === 5 && r.warnings[1].line === 7, r.warnings);
r = P.parse('? S1\n\nmatn davomi\n+ a\n- b\n');
t('javobsiz savoldan keyin: davom', r.questions.length === 1 && r.questions[0].q === 'S1\nmatn davomi' && !r.warnings.length, r);
r = P.parse(P.serialize(P.parse('S a\nb\n====\n#x\ny\n====\nz\n++++').questions));
t('kop qatorli aylanma', r.questions.length === 1 && r.questions[0].q === 'S a\nb' && r.questions[0].answers[0].t === 'x\ny' && r.questions[0].answers.length === 2 && !r.warnings.length, r);

// 7. Bolim
r = P.parse('@ Tarix\n? S1\n+ a\n- b\n? S2\n+ a\n- c\n@ Geografiya\n? S3\n+ a\n- b\n');
t('bolim', r.questions[0].cat === 'Tarix' && r.questions[1].cat === 'Tarix' && r.questions[2].cat === 'Geografiya', r);

// 8. Aylanma: serialize -> parse bir xil id beradi
const src = '@ Tarix\n? S1\nikki qator\n+ a\n- b\n! izoh\n? S2\n+ x\n+ y\n- z\n@ \n? S3\n+ 5\n';
const a = P.parse(src), b = P.parse(P.serialize(a.questions));
t('aylanma: soni', a.questions.length === 3 && b.questions.length === 3, b);
t('aylanma: id', a.questions.map(q => q.id).join() === b.questions.map(q => q.id).join());
t('aylanma: bolim', b.questions[2].cat === '' && b.questions[0].cat === 'Tarix', b.questions);
t('aylanma: izoh', b.questions[0].hint === 'izoh');

// 9. Takror savol
r = P.parse('? S\n+ a\n- b\n? S\n+ a\n- b\n');
t('takror: har xil id', r.questions.length === 2 && r.questions[0].id !== r.questions[1].id, r);

// 10. Javob tartibi id ga tasir qilmaydi, mazmun tasir qiladi
const i1 = P.parse('? S\n+ a\n- b\n').questions[0].id, i2 = P.parse('? S\n- b\n+ a\n').questions[0].id, i3 = P.parse('? S\n+ b\n- a\n').questions[0].id;
t('id: tartib', i1 === i2);
t('id: mazmun', i1 !== i3);

// 11. Matnli javobni solishtirish
t('norm: registr', P.normAnswer('  Toshkent. ') === P.normAnswer('toshkent'));
t('norm: tutuq', P.normAnswer('Oʻzbekiston') === P.normAnswer("O'zbekiston"));
t('norm: vergul', P.normAnswer('3,14') === P.normAnswer('3.14'));

// 12. Bosh matn
r = P.parse('');
t('bosh', r.questions.length === 0 && r.warnings.length === 0);

// 13. Word jadvali
const run = (s, rPr) => '<w:r>' + (rPr ? '<w:rPr>' + rPr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + s + '</w:t></w:r>';
const cell = (s, rPr) => '<w:tc><w:tcPr><w:tcW w:w="100"/></w:tcPr>' + String(s).split('\n').map(x => '<w:p>' + run(x, rPr) + '</w:p>').join('') + '</w:tc>';
const row = cs => '<w:tr><w:trPr/>' + cs.map(c => Array.isArray(c) ? cell(c[0], c[1]) : cell(c)).join('') + '</w:tr>';
const tbl = rs => '<w:tbl><w:tblPr/><w:tblGrid/>' + rs.map(row).join('') + '</w:tbl>';
const doc = b => '<w:document><w:body><w:p>' + run('Sarlavha') + '</w:p>' + b + '</w:body></w:document>';
const qs = x => P.parse(P.docxTables(doc(x)).text).questions;

let d = P.docxTables(doc(tbl([['№', 'Savollar', "To'g'ri javob", 'Muqobil javob', 'Muqobil javob'],
  ['1', 'Poytaxt?', '*Toshkent', 'Samarqand', 'Buxoro'], ['2', 'Daryo &amp; koʻl?', 'Amudaryo', 'Orol', 'Qora dengiz']])));
let q = P.parse(d.text).questions;
t('jadval: sarlavhali, 2 savol', d.count === 2 && d.nokey === 0 && q.length === 2, d);
t('jadval: toʻgʻri ustun, * olib tashlandi', q[0].answers[0].ok && q[0].answers[0].t === 'Toshkent' && !q[0].answers[1].ok, q[0]);
t('jadval: entity', q[1].q === 'Daryo & koʻl?', q[1].q);

q = qs(tbl([['Тест топшириғи', 'Тўғри жавоб', 'Нотўғри жавоб', 'Нотўғри жавоб'], ['Савол?', 'Ҳа', 'Йўқ', 'Билмайман']]));
t('jadval: kirill, «Нотўғри» toʻgʻri ustun emas', q.length === 1 && q[0].answers.filter(a => a.ok).length === 1 && q[0].answers[0].t === 'Ҳа', q);

d = P.docxTables(doc(tbl([['Savol', 'A', 'B', 'C', 'Javob kaliti'], ['S1?', 'a1', 'b1', 'c1', 'B'], ['S2?', 'a2', 'b2', 'c2', 'F'], ['S3?', 'a3', 'b3', 'c3', '3)']])));
q = P.parse(d.text).questions;
t('jadval: harf kaliti', q.length === 2 && q[0].answers[1].ok && q[0].answers[1].t === 'b1' && q[1].answers[2].ok, q);
t('jadval: yoʻq variant (F) kalit boʻlmaydi', d.nokey === 1 && d.badKey === 1, d);

q = qs(tbl([['1', 'Rang?', 'Qizil', '# Koʻk', 'Yashil'], ['2', 'Son?', 'Bir', 'Ikki', '*Uch']]));
t('jadval: sarlavhasiz, belgili', q.length === 2 && q[0].answers[1].ok && q[0].answers[1].t === 'Koʻk' && q[1].answers[2].ok, q);

q = qs(tbl([[['Savol bir?', '<w:b/>'], 'x', ['y', '<w:b/>'], 'z'], [['Savol ikki?', '<w:b/>'], ['p', '<w:highlight w:val="yellow"/>'], 'q', 'r']]));
t('jadval: ajratilgan javob (qalin, sariq)', q.length === 2 && q[0].answers[1].ok && q[1].answers[0].ok && q[0].answers.filter(a => a.ok).length === 1, q);

q = qs(tbl([['S?', ['a', '<w:color w:val="FF0000"/>'], ['b', '<w:color w:val="0D0D0D"/>'], 'c'], ['T?', 'd', ['e', '<w:color w:val="C00000"/>'], 'f']]));
t('jadval: qizil rang belgi, deyarli qora emas', q.length === 2 && q[0].answers[0].ok && !q[0].answers[1].ok && q[1].answers[1].ok, q);

t('jadval: maʼlumot jadvali test emas', P.docxTables(doc(tbl([['Koʻrsatkich', '2021', '2022'], ['Daromad', '10', '12'], ['Xarajat', '9', '11']]))) === null);
t('jadval: ikki ustunli glossariy test emas', P.docxTables(doc(tbl([['Atama', 'Taʼrif'], ['Soliq', 'Majburiy toʻlov']]))) === null);

d = P.docxTables(doc(tbl([['Savol', '1-javob', '2-javob', '3-javob'], ['S?', 'a', 'b', 'c']])));
r = P.parse(d.text);
t('jadval: kalitsiz savol taxmin qilinmaydi', d.nokey === 1 && r.questions.length === 0 && r.skipped === 1 && r.warnings.length === 1, r);

q = qs(tbl([['№', 'Savol', "To'g'ri javob", 'Muqobil'], ['1', 'Koʻp\nqatorli', 'Bir\nikki', 'Uch']]) + tbl([['Savol', "To'g'ri javob", 'Muqobil', 'Muqobil'], ['Ikkinchi?', 'ha', 'yoʻq', 'balki']]));
t('jadval: koʻp qatorli katak va ikki jadval', q.length === 2 && q[0].q === 'Koʻp\nqatorli' && q[0].answers[0].t === 'Bir\nikki', q);

const ichki = '<w:tc><w:p>' + run('Ichki') + '</w:p>' + tbl([['x', 'y']]) + '<w:p/></w:tc>';
d = P.docxTables(doc('<w:tbl><w:tr>' + cell('Savol?') + ichki + cell('*Toʻgʻri') + cell('Xato') + '</w:tr><w:tr>' + cell('Yana?') + cell('a') + cell('*b') + cell('c') + '</w:tr></w:tbl>'));
t('jadval: ichma-ich jadval qatorni buzmaydi', d && d.count === 2, d);

t('jadval: jadvalsiz hujjat', P.docxTables(doc('<w:p>' + run('? S') + '</w:p>')) === null);

console.log(bad ? `${bad} ta XATO, ${ok} ta o'tdi` : `Hammasi o'tdi: ${ok}`);
process.exit(bad ? 1 : 0);
