# Brand, naming, alphabets and fonts

Applies to: `frontend/src/i18n/**`, `frontend/src/lib/number-format.ts`, `frontend/src/lib/print-item-labels.tsx`, `frontend/src/index.css`, `frontend/src/components/preferences/**`, `frontend/src/components/settings/PrintLocaleCard.tsx`, `frontend/src/components/item-labels/**`, `brand/**`
Guard specs: `frontend/src/i18n/new-alphabet.spec.ts`, `backend/src/common/settings/print-locale.spec.ts`, `backend/src/common/utils/order-no-sign.spec.ts`
Last verified: 2026-11-30

Cross-cutting basics (Uzbek-only text, four locales, no `uz-New` file, no
`defaultValue` in `t()`, «№ 12» not «#12» except SMS) are in `AGENTS.md`; this file
holds the detail. Rationale: [ADR 0010](../../decisions/0010-auth-ui-platform.md).
Writing user-facing copy: skill `cleanet-copy`.

## Brand name and mark

- **The brand is «Cleanet»**; slogan «Gilam yuvish biznesini boshqarish». The name
  has no «ERP» ON PURPOSE: the buyer is a workshop owner and does not use the
  abbreviation. «ERP» stays only in marketing text and technical places.
- **The mark is separated from the name on purpose.** The carpet rhombus inside a
  water drop does not change when the name changes, so its component is `BrandMark`
  (not a brand-name component; see `frontend/src/components/common/PlatformLogo.tsx`)
  and its files sit in the `brand/` root nameless (`mark.svg`, `tile.svg`,
  `icon.svg` …). Logos WITH the name live in `brand/<name>/` (source: `brand/<nom>/`): `brand/cleanet/` is
  current; `brand/alouddin/` is a reviewed second variant, kept on purpose. A new
  name goes into `BRANDS` in `brand/build-lockups.py`.
- **Internal identifiers are «cleanet» too:** `localStorage` / persist keys
  (`cleanet-auth`, `cleanet-theme`, `cleanet-locale`, `cleanet-sidebar`,
  `cleanet-assistant-thread`, `cleanet-login-phone`, `cleanet-login-remember`; i.e. the `-login-*` family), the
  database name (`cleanet_erp`) and the JWT sample secret (`cleanet-dev-secret…`).
  The Docker compose project name `cleanet` is set only in `deploy/docker-compose.yml`
  (the root `docker-compose.yml` has no `name:`; its container is `cleanet-postgres`).

## Order number: «№ 12», not «#12»

Agreed with the user 2026-11-16, in every language and on every screen, Telegram,
push and AI answers. EXCEPTION: SMS keeps «#12434» (`smsOrderNo` in
`backend/src/modules/sms/customer-sms.ts`).
- A NON-BREAKING space after the sign (written `№\u00a0${n}` in code) so «№» is never left at a line
  end. Not «№: 12».
- Input accepts both signs (`extractOrderRef`; search uses `[#№]`). If the AI writes
  «#12» the server converts to «№ 12» (`orderNoSign`).
- Guard `order-no-sign.spec.ts` reads backend and frontend sources (excluded:
  `url(#id)`, `&#…;`).

## «Tsex», not «sex»

Owner, 2026-12-21: in Latin Uzbek «sex» reads as the English word, so the place is written
«Tsex» (tsexga, tsexda, tsexdan) in uz-latn, the bot, server messages and cleanet.uz.
Cyrillic is «цех» (the old «Сех» spelling was fixed); ru/en unchanged.
- Where the place is obvious, it is not named at all: the ORDER TYPE is «Olib ketib yuvish»
  (never «Tsexda yuvish»), to the customer «bizga / bizdan olib keling», «O‘zimizda yuvamiz»,
  «Buyurtmangiz yuvilmoqda»; inside the workshop «Qabul joyi», not «Tsexdagi qabul joyi».
- Spoken aloud it is «sex» (owner 2026-12-29): `docs/agents/ai-assistant/voice-talk.md`; the spelling does not change.
- The word stays where two places must be told apart: «Tsexga topshirish» (the driver also hands
  over to the customer), «Tsexdan berish» next to «Ombordan berish», «Buyum tsexga yetib kelmadi».
- Kept on purpose: website addresses (`/imkoniyatlar/sex`) and SEO `keywords` (people search
  «sex»); the AI assistant's search keywords keep «sex» next to «tsex».
- Rejected: «Ustaxona», «Yuvishxona», «Yuvish markazi», «Ishlab chiqarish» (owner: «yoqmadi»),
  dropping the word everywhere (unclear where two places meet), a per-company word (every text
  becomes a template). Comparison page: artifact «Sex so‘zi o‘rniga».

## Alphabets and locales

- **Fifth locale `uz-New` («Özbek»)**, agreed 2026-11-18 (law O'RQ–1184: o‘→ö,
  g‘→ğ, sh→ş, ch→ç). It has NO file and must not get one:
  `i18n/new-alphabet.ts` (`toNewAlphabet`) derives it from `uz-latn`, so new text is
  written to `uz-latn` only (guards stay «to'rtala til» — "all four locales"). Not converted: parameters,
  links, technical text and `FOREIGN_WORDS` (Chrome, Merchant …): add a foreign word
  with sh/ch to that list when you add it to `uz-latn`; sections in
  `SKIPPED_SECTIONS` are skipped. Locale names (`locale` section) are in their own
  script. Web UI only: server texts (Telegram, push, AI) and names in the database
  stay in the old script; mobile has no choice of it. Guard: `new-alphabet.spec.ts`.
- **Currency word:** `formatMoney` (`number-format.ts`) writes «söm» in `uz-New`,
  otherwise «so'm». Hand-built «so'm» strings in code are NOT converted: use
  `formatMoney`.
- **Codes and the law date:** `users.preferred_locale` is 10 characters
  (`uz-Latn`, `uz-Cyrl`, `uz-New`). The law takes effect 22 April 2027. In `LanguageSwitcher` the Uzbek variants are told apart by a
  script BADGE, not by a script name in parentheses.
- **Label and receipt language is a COMPANY setting, not the employee's**
  (`companies.print_locale`, default `uz-Latn`; «Ish qoidalari → Nazorat → Chek va yorliq tili», `PrintLocaleCard`; agreed 2026-11-18: staff work in different
  languages, the customer's paper is in one). Printing uses `usePrintLocale()` +
  `translateIn`, never `useLocaleStore`. Names from the database are not translated
  (a label code may contain «CH»). The payslip (`payroll-payslip-print`) stays in the
  EMPLOYEE's language. Guard: `print-locale.spec.ts`.

## Fonts

**Body text is Inter; only the «Cleanet» logotype is Plus Jakarta Sans**
(`--font-sans` / `font-brand` in `index.css`; agreed 2026-11-18). Jakarta has NO
Cyrillic, so Russian text would fall back to a system font and Uzbek Cyrillic would
mix two fonts in one word (a Chrome check: 18 of 24 glyphs fell to the system font).
- Never put `font-brand` on translatable or database names (a company name may be
  Cyrillic).
- The label brand line (`BRAND_FONT` in `print-item-labels.tsx`) and mobile use Inter;
  mobile has no Jakarta at all.
- Mobile imports a font by weight path (`@expo-google-fonts/inter/400Regular`);
  importing from the package root pulls 18 TTF files (6 MB) into the app.
