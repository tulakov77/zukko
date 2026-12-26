# Zukko

Test yechish va imtihonga tayyorlanish uchun oflayn PWA. Kutubxonasiz, yigʻish bosqichisiz oddiy JavaScript. Muloqot, interfeys
va kod izohlari oʻzbekcha (lotin).

**Repo ochiq**, `main` ildizi GitHub Pages da chiqadi: https://tulakov77.github.io/zukko/. Push qilingan har narsa darhol hammaga
koʻrinadi. Shaxsiy maʼlumot, email, kompyuterdagi yoʻllar va haqiqiy imtihon savollari repoga yozilmaydi.

## Fayllar

| Joy | Vazifasi |
|---|---|
| `index.html`, `styles.css` | Qobiq va koʻrinish |
| `app.js` | Butun ilova: sahifalar (`VIEW`), mashgʻulot, saqlash (IndexedDB `zukko`), import va eksport |
| `parser.js` | Test matni tahlili va Word jadvali importi. Brauzerda ham, Node da ham ishlaydi |
| `sw.js` | Oflayn kesh |
| `tools\` | Lokal server, versiya, belgilar, QR, sinov |
| `yoriqnoma\` | QR kodli yoʻriqnoma va namuna test |

## Ishga tushirish va sinash

```powershell
node tools/serve.js
node tools/sinov_parser.js
```

- Lokal manzil: http://localhost:8123.
- `parser.js` oʻzgarsa, `tools\sinov_parser.js` ga misol qoʻshing. Sinov hujjatlarini `tools\sinov\make_fixtures.js` yasaydi.
- `app.js` uchun avtomatik sinov yoʻq: oʻzgargan sahifani brauzerda telefon oʻlchamida ochib koʻring.

## Test qoliplari

- Belgili: `?` savol, `+` toʻgʻri, `-` notoʻgʻri, `!` izoh, `@` boʻlim. HEMIS: `====`, `#`, `++++`.
- Boʻsh qatordan keyingi belgisiz qator — `?` tushib qolgan savol. Javobdan keyingisi — `-` tushib qolgan javob. Ikkalasi ham
  ogohlantirish bilan olinadi. Boshida boʻsh joy bor qator — oldingisining davomi.
- Word jadvalida toʻgʻri javob aniq koʻrsatilmagan boʻlsa, taxmin qilinmaydi.
- Savol identifikatori matnidan hisoblanadi (`hash`): bu hisob oʻzgarsa, foydalanuvchilarning natijalari savollardan uziladi.

## Tuzoqlar

- **Har nashrdan oldin** `node tools/versiya.js X.Y.Z`. U `app.js` dagi `VERSION` va `sw.js` dagi kesh nomini birga almashtiradi.
  Kesh nomi oʻzgarmasa, oʻrnatilgan ilovalar eski nusxada qoladi.
- Yangi fayl qoʻshilsa, `sw.js` dagi `FILES` ga ham yozing, aks holda oflayn ochilmaydi.
- IndexedDB tuzilishi oʻzgarsa, versiyani oshirib, eski maʼlumotni koʻchiring: natijalar faqat foydalanuvchi qurilmasida turadi.
- Foydalanuvchi matni HTML ga faqat `esc()` orqali qoʻyiladi.
- Tashqi kutubxona, shrift yoki CDN qoʻshilmaydi: ilova internetsiz ishlashi kerak.

## Soʻramasdan qilinmaydi

- Commit va push, har safar alohida soʻraladi. Commit xabari: `1.1.0: nima oʻzgardi`, `Co-Authored-By` qatori yozilmaydi,
  muallif local `tulakov77` va GitHub ning noreply manzili.
