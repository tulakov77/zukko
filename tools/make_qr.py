# QR kodni SVG qilib yasaydi va o'qilishini tekshiradi:
#   python tools/make_qr.py https://tulakov77.github.io/zukko/ yoriqnoma/qr.svg
import sys
import cv2
import numpy as np

url, out = sys.argv[1], sys.argv[2]

params = cv2.QRCodeEncoder_Params()
params.correction_level = cv2.QRCODE_ENCODER_CORRECT_LEVEL_Q
img = cv2.QRCodeEncoder_create(params).encode(url)          # 0 = qora modul, 255 = oq
if img.ndim == 3:
    img = img[:, :, 0]

# Chetdagi oq hoshiyani olib tashlab, faqat modullar matritsasini qoldiramiz
rows = np.where((img < 128).any(axis=1))[0]
cols = np.where((img < 128).any(axis=0))[0]
m = img[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1] < 128
n = m.shape[0]
assert m.shape[0] == m.shape[1] and (n - 21) % 4 == 0, m.shape

# Tekshiruv: 4 modulli hoshiya bilan kattalashtirib, qayta o'qiymiz
quiet = 4
big = np.full(((n + 2 * quiet) * 10,) * 2, 255, np.uint8)
for y in range(n):
    for x in range(n):
        if m[y, x]:
            big[(y + quiet) * 10:(y + quiet + 1) * 10, (x + quiet) * 10:(x + quiet + 1) * 10] = 0
text, _, _ = cv2.QRCodeDetector().detectAndDecode(big)
assert text == url, 'QR qayta o\'qilmadi: %r' % text

# Ketma-ket qora modullar bitta to'rtburchak bo'lib yoziladi
rects = []
for y in range(n):
    x = 0
    while x < n:
        if m[y, x]:
            x0 = x
            while x < n and m[y, x]:
                x += 1
            rects.append('M%d %dh%dv1h-%dz' % (x0 + quiet, y + quiet, x - x0, x - x0))
        else:
            x += 1
size = n + 2 * quiet
svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" shape-rendering="crispEdges">'
       '<rect width="%d" height="%d" fill="#fff"/><path fill="#18202F" d="%s"/></svg>\n') % (size, size, size, size, ''.join(rects))
with open(out, 'w', encoding='utf-8') as f:
    f.write(svg)
cv2.imwrite(out[:-4] + '.png', big)
print('modullar: %dx%d, o\'qildi: %s' % (n, n, text))
