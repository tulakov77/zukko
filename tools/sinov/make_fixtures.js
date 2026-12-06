// Sinov fayllarini yasaydi: hemis_namuna.docx (HEMIS qolipi) va cp1251.txt
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  files.forEach(([name, text]) => {
    const data = Buffer.from(text, 'utf8'), comp = zlib.deflateRawSync(data), nm = Buffer.from(name, 'utf8');
    const crc = zlib.crc32(data) >>> 0;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28);
    ch.writeUInt32LE(offset, 42);
    parts.push(lh, nm, comp); central.push(ch, nm);
    offset += 30 + nm.length + comp.length;
  });
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat(parts.concat([cd, end]));
}
const p = t => '<w:p><w:r><w:t xml:space="preserve">' + t + '</w:t></w:r></w:p>';
const lines = ['Soliq nima?', '====', '#Majburiy toʻlov', '====', 'Ixtiyoriy toʻlov', '====', 'Xayriya &amp; sovgʻa', '++++',
  'QQS stavkasi necha foiz?', '====', '15', '====', '#12', '====', '20', '++++'];
const body = lines.map(p).join('') +
  '<w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:r><w:t>Ikki</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve"> boʻlakli savol?</w:t></w:r></w:p>' +
  p('====') + p('#Ha') + p('====') + p('Yoʻq');
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr/></w:body></w:document>';
const ct = '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>';
fs.writeFileSync(path.join(__dirname, 'hemis_namuna.docx'), zip([['[Content_Types].xml', ct], ['word/document.xml', xml]]));

const ru = '? Столица Узбекистана?' + String.fromCharCode(13, 10) + '+ Ташкент' + String.fromCharCode(13, 10) + '- Самарканд' + String.fromCharCode(13, 10);
const bytes = Buffer.from(Array.from(ru, ch => { const c = ch.charCodeAt(0); return c >= 0x410 && c <= 0x44F ? c - 0x350 : c; }));
fs.writeFileSync(path.join(__dirname, 'cp1251.txt'), bytes);
console.log('tayyor');
