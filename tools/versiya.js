// Versiyani ikki joyda birga almashtiradi (app.js va sw.js): node tools/versiya.js 1.2.3
// sw.js dagi kesh nomi oʻzgarmasa, oʻrnatilgan ilovalar yangi fayllarni kech oladi.
const fs = require('fs');
const path = require('path');
const v = process.argv[2];
if (!/^[0-9]+[.][0-9]+[.][0-9]+([-.][0-9a-z]+)?$/.test(v || '')) { console.error('Versiya kerak, masalan: 1.2.3'); process.exit(1); }
function swap(file, re, to) {
  const f = path.join(__dirname, '..', file);
  const s = fs.readFileSync(f, 'utf8');
  if (!re.test(s)) { console.error(file + ': versiya qatori topilmadi'); process.exit(1); }
  fs.writeFileSync(f, s.replace(re, to));
}
swap('app.js', /var VERSION = '[^']*';/, "var VERSION = '" + v + "';");
swap('sw.js', /var CACHE = 'zukko-[^']*';/, "var CACHE = 'zukko-" + v + "';");
console.log('Versiya: ' + v);
