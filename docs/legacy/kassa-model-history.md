Legacy: the completed migration plan and work order of the cash model; it no longer matches the code (`pendingCashOut`, `awaiting_cash_ack` are gone).
Moved here 2026-11-30 from `kassa-model.md` (K12 partial, K14); the text below is verbatim Uzbek.
Current rules: [cash-model.md](../agents/money/cash-model.md).

## Hozirgidan nima o'zgaradi (K:121-139)

**Olib tashlanadi** (tushunish qiyin bo'lgan qismlar):
- «Tasdiqlanmagan chiqim kassadan ayiriladi» va undan kelib chiqqan
  istisnolar (`pendingCashOut`, tasdiqda yopilgan kunga yozish ruxsati).
- Chiqimni rahbar oldindan tasdiqlashi (korxona puli uchun) — o'rniga
  keyingi ko'rib chiqish. `EXPENSE_APPROVE` huquqi «ko'rib chiqish» bo'ladi.
- Alohida `awaiting_cash_ack` belgisi — u `pending` holatining o'zi bo'ladi.

**Qo'shiladi:**
- «Yopilgan kunni tuzatish» — alohida jadvalsiz: chiqim/oylik yozuvi
  yopishga bog'lanadi (`cash_close_id`), xato chiqim — `voided_close_id`.
  Daftar uni manbadan aynan qayta quradi; kun qayta ochilsa bog'lanish
  tozalanib, oddiy yozuvga qaytadi.
- Kassirning yagona «Kutilayotganlar» ro'yxati.

**Saqlanadi** (to'g'ri ishlaydi, testlangan): daftar, ikki tomonlama
o'tkazma, kunlar zanjiri, kamomad sababi va xabari, egasiz kassa qoidasi,
takroriy bosishdan himoya.

## Ish tartibi (tasdiqdan keyin) (K:165-174)

1. Backend: 1-qoida (pul joyi) + «Pul o'zimda qoldi».
2. Backend: 2–3-qoida (chiqim holatlari, ko'rib chiqish), eski
   ayirish mantiqini olib tashlash.
3. Backend: 4-qoida (tuzatish yozuvi + daftar + qayta qurish).
4. Web + mobil: holat nomlari, «Kutilayotganlar», tuzatish oynasi.
5. Jadvaldagi 21 holat — integratsiya testi (haqiqiy Postgres), keyin
   ekranlar suratga olinib tekshiriladi.
6. `docs/agents/money.md`, AI bilim bazasi va «Qanday ishlaydi?» yo'riqnomasi yangilanadi.
