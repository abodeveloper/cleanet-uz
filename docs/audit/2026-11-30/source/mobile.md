# Mobil ilova ↔ web ulashilgan qatlam

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## Mobil ilova ↔ web ulashilgan qatlami

**MOBIL ISHLAB CHIQISH TO'XTATILGAN (2026-11-01, foydalanuvchi qarori).** Avval
WEB to'liq tugallanadi va tizim to'g'ri quriladi, mobil keyin qilinadi — parallel
EMAS. Yangi funksiya va ekranni `mobile/` ga yozma, web bilan birga moslashtirma,
«mobilda ham» deb reja tuzma. Ulashilgan `frontend/src/modules/*` o'zgarsa mobilni
qo'lda to'g'rilash ham shart emas. Foydalanuvchi ochiq aytmaguncha to'xtab turadi.

`mobile/` — Expo (SDK 54) + expo-router + NativeWind. Unda **web bilan
ulashilgan domen qatlami** ishlatiladi: `frontend/src/modules/*` (axios
chaqiruvlari, zod sxemalari, tiplar, react-query hooklari) va
`frontend/src/i18n/locales` (tarjimalar). Nusxa YO'Q — Metro aliaslari
orqali o'sha fayllarning o'zi bog'lanadi (`mobile/metro.config.js`).

**Amaliy oqibati:** backend shartnomasi yoki menyu o'zgarsa, web va mobil
BIR VAQTDA yangilanadi. Modulga o'zgartirish kiritayotganda ikkala
platformani ham nazarda tuting.

- `mobile/src/lib/role-access.ts` — `frontend/src/lib/role-access.ts` ning
  re-eksporti. Sidebarga qo'shilgan yangi band mobil «Yana» ro'yxatida
  o'z-o'zidan chiqadi; mobil marshrutlari ham web yo'llari bilan bir xil
  yozilgan (`/my-account`, `/debtors`, `/cash-handover` ...).
- Platformaga bog'liq qismlar mobil `src/` da: axios mijozi (SecureStore
  token'i), toast, i18n do'koni, dizayn tizimi.
- **Ikki fayl mobilda import qilinmaydi** (web'ga bog'langan):
  `modules/auth/hooks/useAuthMutations.ts` va
  `modules/notifications/hooks/useRealtimeStream.ts`. Ularni chiqaradigan
  barellar o'rniga chuqur import ishlatiladi.
- Yangi tarjima kaliti **to'rtala tilga** qo'shiladi; mobil-only matnlar
  `mobile.*` bo'limida. Guard: `mobile/npm run check:i18n`.

**Push bildirishnoma — to'rtinchi kanal.** `NotificationChannel.PUSH` mobil
ilovaga boradi (`notifications/channels/push.channel.ts`, `user_push_tokens`).
U ham mavzu sozlamasiga bo'ysunadi, ya'ni yangi bildirishnoma qo'shganda
«Bildirishnoma mavzulari» qoidasi push'ga ham taalluqli. Mijozga push yo'q —
u ilovadan foydalanmaydi.

Batafsil: `mobile/AGENTS.md`.

**Ulashilgan qatlam UI'ga bog'lanmasin.** `modules/*` dagi fayl web
komponentini import qilsa (masalan `@/components/ui/badge`), mobil uni
o'qiy olmaydi. Shu sababli sof ma'lumot/mantiq alohida faylga ajratiladi
va web ustiga o'z uslubini qo'yadi — namunalar:
`modules/reports/waiver-type-ids.ts` va
`modules/notifications/notification-icons.ts`.
