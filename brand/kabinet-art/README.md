# Kabinet rasmlari (3D)

Mijoz Kabinetidagi plitkalar va xizmat kartalari uchun hajmli 3D rasmlar.
Hamma korxonada bir xil ko'rinadi. Rasm yo'q joyda hozircha kod bilan chizilgan
oddiy chizma turadi.

## Qanday tayyorlanadi
1. Quyidagi **umumiy uslub** matnini har bir rasm promptining oxiriga qo'shing.
   Shunda hamma rasm bir to'plamdek chiqadi.
2. Rasmni AI vositasida yarating (ChatGPT/DALL·E, Midjourney, Ideogram va h.k.).
3. Talablar:
   - **orqa fon shaffof** (PNG);
   - kvadrat, kamida **1024×1024**;
   - buyum markazda, chetlarda ~8% bo'sh joy qolsin.
4. Fayllarni shu papkaga yuboring (nomi jadvaldagidek). Men ularni `.webp` ga
   o'tkazaman, `frontend/public/kabinet/` ga qo'yaman va
   `frontend/src/pages/customer-app/kabinet-art.tsx` dagi `READY` ro'yxatiga yozaman.

**Muhim — rang:** har korxonaning o'z rangi bor (yashil, ko'k, qizil...). Shuning
uchun rasmlarda brend rangi BO'LMASIN. Ranglar betaraf: oq, krem, och kulrang,
yog'och rangi. Gilamlarning o'z naqsh ranglari (qizil, ko'k, oltin) bo'lishi mumkin.
Odam rasmi yo'q (multfilm odam «bachkana» ko'rinadi). Rasmda yozuv ham, logo ham yo'q.

## Umumiy uslub (har promptga qo'shiladi)
```
3D clay render, soft studio lighting, gentle shadow under the object, smooth
rounded shapes, high detail, clean premium mobile-app illustration style,
neutral palette (white, cream, light grey, natural wood), no text, no logo,
no people, isolated on a transparent background, centered, square 1:1
```

## Rasmlar

| Fayl | Qayerda | Prompt (umumiy uslubdan oldin) |
|---|---|---|
| `banner-slogan.png` | 1-slayd: korxona shiori | `a beautiful oriental carpet unrolled on a clean wooden floor in a bright cosy room corner, sparkling clean, a few soft light sparkles` |
| `banner-pickup.png` | 2-slayd: «Uyingizdan olib ketamiz» | `a small clean white delivery van with a rolled carpet on the roof rack, parked next to a cosy house door` |
| `banner-price.png` | 3-slayd: «Narxini oldindan biling» | `a measuring tape and a simple calculator lying on a folded carpet corner` |
| `banner-notify.png` | 4-slayd: «Tayyor bo'lsa — darhol xabar» | `a smartphone standing upright with a blank glowing screen and a small notification bell, a clean rolled carpet tied with a ribbon beside it` |
| `tile-order.png` | «Buyurtma berish» plitkasi | `a white clipboard with a checklist of three ticked boxes and a small round plus badge, next to a neatly rolled oriental carpet` |
| `tile-orders.png` | «Buyurtmalarim» plitkasi | `a closed cardboard parcel tied with a ribbon, a small alarm clock leaning on it, a folded clean carpet beside` |
| `tile-services.png` | «Xizmatlar» plitkasi (katta) | `a stack of freshly cleaned textiles: a rolled oriental carpet with fringes, a folded quilt and a folded curtain, with a soft soap-foam brush and a few bubbles` |
| `item-carpet.png` | Gilam / palos xizmati | `a neatly rolled oriental wool carpet with a red and navy medallion pattern, golden border and white fringes at the ends` |
| `item-quilt.png` | Ko'rpa / yostiq xizmati | `a thick folded quilt (duvet) with soft stitched squares and a fluffy pillow on top` |
| `item-curtain.png` | Parda xizmati | `light linen curtains hanging on a short rod, softly gathered folds` |
| `item-sofa.png` | Divan / mebel xizmati | `a small modern fabric sofa with two cushions, light beige upholstery` |
| `item-pillow.png` | Yostiq | `two soft white bed pillows stacked, slightly puffed` |
| `item-blanket.png` | Adyol | `a neatly folded fluffy blanket in warm beige with a short fringe` |
| `item-mattress.png` | Matras, to'shak | `a single quilted white mattress, three-quarter view` |
| `item-car_seat.png` | Avto chexol | `a car front seat with a clean grey fabric cover` |
| `item-toy.png` | Yumshoq o'yinchoq | `a sitting light-brown teddy bear, clean and fluffy` |
| `item-other.png` | Boshqa buyumlar | `a neat stack of folded towels and blankets with a few soap bubbles` |

Slayd rasmlari slaydning o'ng tomonida turadi: buyum rasmning o'ng-pastki qismida bo'lsa yaxshi.
