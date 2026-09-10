# Brend fayllari

**Joriy nom — Cleanet.** Belgi va nom ATAYLAB ajratilgan: `brand/` ildizida
belgi fayllari nomsiz turadi (ular ikkala nom variantida ham bir xil), nom
yozilgan logotiplar esa nomga qarab papkalarga bo'lingan:

```
brand/
  mark.svg, tile.svg, icon.svg …   ← belgi, nomga bog'liq emas
  cleanet/   ← joriy nom bilan logotiplar
  alouddin/  ← eski nom varianti, o'chirilmagan
```

Nom yana o'zgarsa `build-lockups.py` dagi `BRANDS` ga yangi qator qo'shiladi —
belgi fayllariga tegilmaydi.

## Belgi

«Naqsh tomchisi» — suv tomchisi ichida gilam rombi. Bitta shakl: suv (yuvish)
va gilam naqshi. Ingichka detali yo'q, shuning uchun 16px da ham buzilmaydi.

## Yagona manba

Shakl **bitta path** dan iborat (`fill-rule="evenodd"` — romb teshik bo'lib
qoladi). U bir necha joyda takrorlanadi va o'zgartirilsa **hammasi**
yangilanishi kerak:

| Fayl | Nima uchun |
|---|---|
| `mark.svg` | Manba, `currentColor` bilan — rangni ishlatuvchi beradi |
| `mark-color.svg` | Yashil belgi, shaffof fon — hujjat va prezentatsiyalar uchun (`<img>` da `currentColor` qora chiqadi) |
| `favicon.svg` | Yalang'och belgi kvadrat maydonda (64×64, balandligi 58) — favicon |
| `frontend/src/components/common/PlatformLogo.tsx` | Web interfeys (`MARK_PATH`) |
| `mobile/src/components/app/PlatformLogo.tsx` | Mobil ilova (`MARK_PATH`) |
| shu papkadagi qolgan `.svg` fayllar | PNG chiqarish uchun |

Path'ning tabiiy o'lchami 24 birlik to'rda **14.4 × 20** (markazi `12, 12.4`).
Kvadrat maydonga qo'yishda shuning uchun `translate(C/2 − 12s, C/2 − 12.4s)`
ishlatiladi, `s = kerakli_balandlik / 20`.

## Ikki variant — plitkali va yalang'och

`PlatformLogo` ikkala platformada ham `variant` oladi:

- **`tile`** (odatiy) — gradientli plitka ichida oq belgi. To'q yoki rasmli
  fonda, hamda logo yolg'iz turadigan joyda (ilova ikonkasi, splash, bot
  avatari) ishlatiladi: plitka belgini fondan ajratib turadi. Ayirboshlash
  narxi bor — plitka ichida belgi ~45% bo'lib qoladi, shuning uchun juda
  kichik o'lchamda (favicon) plitka emas, yalang'och variant ishlatiladi.
- **`bare`** — plitkasiz yashil belgi. Toza fonda yengilroq ko'rinadi.
  Rombning ichidan FON ko'rinadi, shuning uchun u faqat bir tekis sirtda
  ishlatilsin — rasm yoki naqsh ustida romb yo'qoladi.

Ikkala variantda ham `className` / `size` **tashqi** o'lchamni beradi, ya'ni
`size-10` ikkalasida ham bir xil joy egallaydi. Yalang'och variantda belgi
qutini to'ldiradi, plitkalida esa uning ichida ~45% bo'lib turadi.

Yalang'och belgining rangi web'da `text-primary` (`iconClassName` bilan
almashtiriladi), mobilda `color` prop'i (odatiy `#14d34b`).

### Hozir qayerda nima ishlatilgan

| Joy | Variant |
|---|---|
| Sidebar brendi, sidebar pasti, mobil kirish ekrani | `bare` — yashil |
| Kirish sahifasi sarlavhasi, «Platforma haqida» hero'si | `bare` — oq (`iconClassName="text-white"`) |
| Favicon (web va Expo) | `bare` — 16px da plitka belgini ikki barobar kichraytirib, rombni yo'q qilardi |
| Ilova ikonkasi, splash, Telegram avatari | `tile` — belgi yolg'iz turadi va fondan ajralishi kerak; splash ilova ikonkasidan keyin ochiladi, ikkalasi bir xil ko'rinsin |

**Yalang'och variantga o'tkazganda soya sinflarini olib tashlang**
(`shadow-md`, `shadow-xl` …): plitka yo'q, ya'ni soya ko'rinmaydigan
to'rtburchakning soyasi bo'lib qolardi.

## Ranglar

Gradient `#14d34b → #0f9f3f` (tizimning `--color-primary` va `--color-success`
tokenlari), belgi oq. Yangi rang kiritilmagan — logo almashgani bilan interfeys
qayta bo'yalmaydi.

## Fayllar va ular qayerga ketadi

| Manba | Chiqadigan fayl | Izoh |
|---|---|---|
| `favicon.svg` | `frontend/public/favicon.svg` | To'g'ridan-to'g'ri nusxa, SVG holida |
| `favicon.svg` | `mobile/assets/favicon.png` (64) | Expo web |
| `tile.svg` | `mobile/assets/splash-icon.png` (512) | Shaffof fon — splash rangi `app.json` dan |
| `icon.svg` | `mobile/assets/icon.png` (1024) | iOS: to'la fon, burchakni tizim o'zi kesadi |
| `adaptive.svg` | `mobile/assets/adaptive-icon.png` (1024) | Android adaptive: to'la fon, belgi 43% — xavfsiz zona ichida |
| `avatar.svg` | `avatar-512.png` | Telegram boti; avatar doira bo'lib kesiladi, shuning uchun belgi kichikroq |
| `mark-color.svg` | `mark-512.png` | Yalang'och belgi, shaffof fon — slayd va hujjatlar uchun |

## Logotip — belgi + nom

Belgining o'zi emas, **to'liq logotip** kerak bo'lganda (prezentatsiya, vizitka,
shartnoma sarlavhasi, sayt, homiylik bannerlari) shu fayllar ishlatiladi.
Har nom uchun o'z papkasida bir xil 12 ta fayl — quyida `<nom>` o'rniga
`cleanet` yoki `alouddin` qo'yiladi (`brand/cleanet/cleanet-lockup.svg`).

| Fayl | Nima |
|---|---|
| `<nom>-lockup.svg` | Gorizontal: belgi + nom. Yorug' fon uchun (yashil belgi, to'q nom) |
| `<nom>-lockup-inverse.svg` | O'sha, qorong'i fon uchun (nom oq) |
| `<nom>-lockup-mono.svg` | Bir rangli, `currentColor` — bosma, muhr, bir rangli chop etish |
| `<nom>-lockup-tagline-uz.svg` | Belgi + nom + shior (o'zbekcha). Yorug' fon |
| `<nom>-lockup-tagline-uz-inverse.svg` | O'sha, qorong'i fon |
| `<nom>-lockup-tagline-en.svg` | Inglizcha shior — «Carpet Cleaning Management» |
| `<nom>-lockup-tagline-en-inverse.svg` | O'sha, qorong'i fon |
| `<nom>-lockup-tagline-ru.svg` | Ruscha shior — «Управление ковромоечным бизнесом» |
| `<nom>-lockup-tagline-ru-inverse.svg` | O'sha, qorong'i fon |
| `<nom>-stacked.svg` | Vertikal: belgi tepada, nom pastda. Kvadratga yaqin joyda |
| `<nom>-stacked-inverse.svg` | O'sha, qorong'i fon |
| `<nom>-wordmark.svg` | Faqat nom, belgisiz (`currentColor`) |

**Harflar KONTURGA aylantirilgan** — SVG ichida `<text>` ham, `font-family` ham
yo'q. Shuning uchun logotip Figma'da, bosmaxonada yoki shrift o'rnatilmagan
istalgan kompyuterda **aynan bir xil** chiqadi. Buning narxi: matnni tahrirlab
bo'lmaydi. Nom yoki shior o'zgarsa fayllar qaytadan yasaladi.

**NOM tarjima qilinmaydi.** Shior tilga qarab o'zgaradi, nom esa hamma
variantda bir xil lotincha yoziladi — logotip brend nomi, u
transliteratsiya qilinmaydi (Slack rus interfeysida «Слэк» bo'lib qolmaganidek).

**Kirill uchun shrift boshqacha va bu majburiy.** Plus Jakarta Sans'da kirill
harflari **umuman yo'q**, shuning uchun ruscha shior **Manrope 500** da
yozilgan (OFL, kirilli to'liq, geometrik ko'rinishi Jakarta bilan bir oilada).
Skript uni o'zi yuklab oladi.

**O'zbek kirili (uz-cyrl) hozircha yo'q:** Manrope'da `қ` harfi ham mavjud
emas, ya'ni «бошқариш» so'zini yozib bo'lmaydi. Unga o'zbek kirilini to'liq
qoplaydigan uchinchi shrift kerak (masalan Noto Sans yoki Inter).

**Nisbatlar interfeysdan olingan** (`PlatformBrand.tsx`): belgi balandligi
nomdan 2.27 barobar katta, oraliq nom o'lchamining 0.69 qismi. Ya'ni ekrandagi
lockup bilan bosmadagi logotip bir xil ko'rinadi. Shrift — Plus Jakarta Sans
ExtraBold (800), tracking −0.05em; shior 500 Medium.

### Qayta yasash

`build-lockups.py` — nom, shior yoki nisbatlar o'zgarsa shu skript ishga
tushiriladi. U `fonttools` va `uharfbuzz` talab qiladi (loyiha bog'liqliklari
EMAS, alohida venv'da o'rnatiladi — skript boshidagi izohga qarang). Kerning
HarfBuzz orqali shriftning o'zidan olinadi, qo'lda taxmin qilinmaydi.

Shrift `mobile/node_modules/@expo-google-fonts/plus-jakarta-sans` dan o'qiladi,
ya'ni interfeys va logotip bitta shrift faylidan chiqadi.

## PNG'larni qayta chiqarish

SVG'ni o'zgartirgandan keyin (macOS, qo'shimcha paket kerak emas):

```sh
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
render() { # <svg> <o'lcham> <chiqish>
  printf '<!doctype html><style>html,body{margin:0;background:transparent}img{display:block}</style><img src="file://%s/%s" width="%s" height="%s">' \
    "$PWD" "$1" "$2" "$2" > /tmp/render.html
  "$CHROME" --headless --disable-gpu --hide-scrollbars \
    --default-background-color=00000000 --window-size="$2,$2" \
    --screenshot="$3" --virtual-time-budget=1500 file:///tmp/render.html
}

render brand/icon.svg     1024 "$PWD/mobile/assets/icon.png"
render brand/adaptive.svg 1024 "$PWD/mobile/assets/adaptive-icon.png"
render brand/tile.svg      512 "$PWD/mobile/assets/splash-icon.png"
render brand/favicon.svg    64 "$PWD/mobile/assets/favicon.png"
render brand/avatar.svg    512 "$PWD/brand/avatar-512.png"
render brand/mark-color.svg 512 "$PWD/brand/mark-512.png"
```

**`<!doctype html>` ni tushirib qoldirmang** — quirks rejimida sahifa bo'sh
chiqadi va PNG oq bo'lib qoladi.
