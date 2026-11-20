# Cleanet sayti (cleanet.uz)

Sotuv sayti — Next.js 16 (App Router), statik HTML, GSAP animatsiyalari.
Ilova (`frontend/`) va backend'dan alohida: o'z konteyneri, o'z domeni.

## Ishga tushirish

```bash
npm install
npm run dev        # http://localhost:3100
npm run build && npm start
```

## Tuzilma

| Joy | Nima |
|---|---|
| `src/content/uz.ts`, `ru.ts` | Butun matn. Yangi matn ikkala tilga yoziladi (`types.ts` shakli majbur qiladi) |
| `src/app/(uz)/` | O'zbekcha — ildizda `/`, `<html lang="uz">` |
| `src/app/(ru)/ru/` | Ruscha — `/ru`, `<html lang="ru">` |
| `src/components/` | Bo'limlar. `Journey.tsx` — «Gilam yo'li» skroll hikoyasi |
| `src/app/sitemap.ts`, `robots.ts` | Yangi sahifa qo'shilsa `sitemap.ts` dagi `PAGES` ga yoz |
| `src/components/JsonLd.tsx` | schema.org: Organization, WebSite, SoftwareApplication, FAQPage |
| `src/components/OgImage.tsx` | Ulashilganda chiqadigan rasm (har til o'z matni bilan) |
| `src/app/api/demo/route.ts` | Demo formasi → Telegram chat |

## Muhit o'zgaruvchilari

| Nom | Vazifa |
|---|---|
| `SITE_URL` | Kanonik domen (standart `https://cleanet.uz`). Build paytida kerak |
| `NEXT_PUBLIC_APP_URL` | «Kirish» tugmasi (standart `https://app.cleanet.uz`) |
| `DEMO_TELEGRAM_BOT_TOKEN`, `DEMO_TELEGRAM_CHAT_ID` | Demo so'rovlari shu chatga tushadi. Bo'sh bo'lsa forma «yuborib bo'lmadi» deydi |

## Serverga qo'yish (hali ulanmagan)

`deploy/docker-compose.yml` ga xizmat va `deploy/Caddyfile` ga domen
qo'shiladi:

```yaml
website:
  build: { context: ../website, args: { SITE_URL: https://cleanet.uz } }
  environment:
    DEMO_TELEGRAM_BOT_TOKEN: ${DEMO_TELEGRAM_BOT_TOKEN}
    DEMO_TELEGRAM_CHAT_ID: ${DEMO_TELEGRAM_CHAT_ID}
  restart: unless-stopped
```

```caddy
cleanet.uz, www.cleanet.uz {
	encode zstd gzip
	reverse_proxy website:3100
}
```

Agar hozir ilova `cleanet.uz` da tursa, avval u `app.cleanet.uz` ga
ko'chiriladi (`APP_DOMAIN`), Telegram webhook, Mini App va Meta havolalari
ham yangilanadi.

## Hali qilinmagan

- Mijoz fikri — namuna, haqiqiy bilan almashtirish kerak.
- Narx raqamlari yo'q (tarif har korxonaga alohida).
- Imkoniyat sahifalari (`/imkoniyatlar/...`), blog, `/privacy`, `/oferta`.
