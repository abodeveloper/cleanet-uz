# Ichki tartib-qoidalar moduli

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## Ichki tartib-qoidalar — MAZMUN, sozlama emas

`/rules` — korxonaning ichki tartib-qoidalari va xodim vazifalari. Xodim
o'z vazifasini shu yerdan o'qiydi, AI yordamchi esa savolga aynan shu
korxonaning qoidasi bilan javob beradi.

**Nega JSONB emas, alohida jadval.** `field_rules` / `timing_rules` — bir
necha o'nlab bayt sozlama, qo'llanma esa o'nlab kilobayt matn. `companies`
qatori deyarli har so'rovda o'qiladi (tenant konteksti, `/companies/branding`),
shuning uchun matn `company_rule_sections` jadvalida.

**Shablon KODDA, bazaga seed QILINMAYDI:**
`backend/src/common/rules/default-rulebook.ts` → `DEFAULT_RULEBOOK`.
Model `action_permissions` bilan bir xil — «kalit yo'q = default»:

- tegilmagan korxonada jadval BO'SH, o'qishda shablon qaytadi;
- korxona bo'limni tahrirlasa FAQAT o'sha bo'lim jadvalga tushadi;
- «Shablonga qaytarish» = override qatorini o'chirish, boshqa hech narsa emas;
- shablon yaxshilansa, tegilmagan bo'limlar hamma korxonada yangilanadi.

Birlashtirish bitta joyda: `common/rules/rulebook.ts` → `resolveRulebook`.
Yangi o'qish nuqtasi yozsang shu funksiyani chaqir, jadvalni o'zing
o'qib merge qilma.

**Bo'sh ustun = «shablonnikini ol».** Override qatorida `title`/`body`/`roles`
`null` bo'lishi mumkin. Shuning uchun bo'limni shunchaki YUQORIGA SURISH
uning matnini muzlatib qo'ymaydi (`loadOrCreateRow` matnni ATAYLAB
ko'chirmaydi) va tekshiruvlar XOM ustun emas, HAQIQIY qiymat ustida
yoziladi.

**Kimga ko'rinishi ikki manbadan.** Shablon bo'limi `roles` (aniq rollar)
yoki `action` (sozlanadigan amal) bilan yo'naltiriladi. Ikkinchisi muhim:
«Sexga qabul» qoidasini kim o'qishi kerakligi korxonaga bog'liq
(`INTAKE_CONFIRM`), shuning uchun rol shablonga qotirilmaydi. Korxona
`roles` bergan bo'lsa u shablon auditoriyasini ALMASHTIRADI (qo'shilmaydi).

**Xodim FAQAT o'ziga tegishlisini ko'radi** (`listForUser` →
`sectionsForRole`): umumiy bo'limlar va o'z roliniki. Ilgari server hamma
bo'limni yuborar, sahifa esa «Menga tegishli / Hammasi» ga bo'linardi —
foydalanuvchi «hammasini ko'rsatish shart emas» degan. Ikki ko'rinish faqat
TAHRIRCHIDA qoldi (`/rules/manage`): u hamma rol bo'limlarini tahrirlaydi.
Mobil faqat o'qiydi — u yerda bo'lim tanlovi umuman yo'q.

**Shablon matnida sozlanadigan amalning ROL NOMINI yozma.** «Qadoqlovchi
omborga qo'yadi» korxonaning yarmida yolg'on. Bunday bo'lim ikkinchi
shaxsda («siz») yoziladi. ISTISNO: bo'lim AYNAN o'sha rolga atalgan
bo'lsa (`roles: [WASHER]`) nomlash mumkin — u yerda gap rolning o'z,
sozlanmaydigan ishi haqida ketadi («buyumning asosiy yuvuvchisi»).

**Matn TIZIMNING O'Z atamasi bilan yoziladi.** Ekranda «Kechish» bo'lsa,
qoidada ham «kechish» — «kechirim» emas. Xodim qoidani o'qib tugmani
ekrandan darhol topishi kerak; yaqin ma'noli boshqa so'z uni izlashga
majbur qiladi va qoidani ishonchsiz qilib qo'yadi. Sahifa va tugma
nomlari `«...»` ichida beriladi.

Har qoida oqibatini ham aytadi («belgilang» yetarli emas: ish haqi, KPI,
jarima, mijozga aytilgan muddat).

**Guard:** `common/rules/default-rulebook.spec.ts` uchta xatoni tutadi —
(a) sozlanadigan amal bajaruvchisining rol nomi matnda; (b) tizimda
mavjud bo'lmagan atama (`kechirim` → `kechish` xaritasi); (c) `«...»`
ichidagi sahifa/tugma nomi `uz-latn.ts` da yo'q, yoki `UI_TERMS`
ro'yxatiga qo'shilmagan. Uchinchisi ikki tomonlama: interfeysdagi nom
o'zgarsa ham, shablonga qayd etilmagan yangi nom yozilsa ham qizil.

**Matn formati — cheklangan markdown, WYSIWYG EMAS va bu ATAYLAB.**
`mobile/` `frontend/src/modules/*` ni AYNAN o'sha fayllar bilan ishlatadi;
`contentEditable` ga asoslangan muharrir React Native'da umuman
ishlamaydi, ya'ni mobil xodim qoidalarni o'qiy olmasdi. Foydalanuvchi
HTML'i esa XSS yuzasi. Parser — `frontend/src/modules/rules/utils/rule-text.ts`
(`## ` sarlavha, `- ` ro'yxat, `1. ` qadamlar, `**qalin**`), web va mobil
faqat uslub qo'yadi. Fayl UI import qilmaydi; guard: `rule-text.spec.ts`.

**Modul o'chirilishi mumkin:** `companies.internal_rules_enabled`, default
**`true`** — «defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB qilingan
istisno (`quality_call_enabled` bilan bir xil sabab): modul faqat matn
KO'RSATADI, birorta oqimni o'zgartirmaydi. O'chirilsa menyu bandi yo'qoladi
(`NavFlags.internalRules`), marshrutni sahifaning o'zi yopadi, AI esa
qoidalardan iqtibos keltirmaydi. Matn O'CHMAYDI.

**Ruxsat:** `COMPANY_ACTIONS.RULES_EDIT` — sozlanadigan amal (default faqat
rahbar, sozlamada menejerga berish mumkin). To'rtala ulash qoidasi shunga
ham taalluqli. O'QISH — hamma rolda.

**Bildirishnoma AVTOMATIK emas.** Rahbar matnni bir necha marta tahrirlaydi;
har saqlashda butun jamoaga xabar ketsa, xabarnoma qiymatini yo'qotardi.
Shuning uchun alohida amal — `POST /rules/announce` («Xodimlarga xabar
berish»), mavzusi `rules`.

**Mobilda faqat O'QISH va bu ataylab:** qo'llanma uzun matn, uni telefonda
yozish amalda ishlamaydi. Rahbar kompyuterda yozadi, xodim ish joyida
telefonda o'qiydi.

**AI yordamchi — bilim bazasining UCHINCHI qatlami.**
`ai-assistant/company-rules-retriever.service.ts` alohida turadi va
`KnowledgeRetrieverService` ga QO'SHILMAYDI: u yerdagi embedding keshi
butun jarayon uchun bitta va statik korpusga moslangan, aralashtirilsa bir
korxonaning qoidasi boshqasining javobiga tushib ketardi. Kesh kaliti —
`companyId + rules_version` (nashr raqami har tahrirda o'sadi). Qoidalar
promptga tushgan javob KESHLANMAYDI — 15 daqiqalik javob keshi eski
qoidani ko'rsatib turardi.

**Qoidalar ish TARTIBINI belgilaydi, RUXSATNI emas.** Korxona matnga
«kassir buyurtmani o'chira oladi» deb yozsa ham, ruxsat har doim
`action_permissions` dan keladi — promptda ham shunday yozilgan. Aks holda
qo'llanma matni himoya qatlamini aylanib o'tadigan yo'lga aylanardi.

Tahrir SAHIFANING o'zida (`/rules`), sozlamalarda emas: qo'llanmani tor
sozlamalar ustunida tahrirlab, keyin boshqa ekranda o'qib ko'rish ikki
nusxa ekran yasagan bo'lardi. Sozlamalarda faqat o'chirgich va tahrir
huquqi: «Sozlamalar → Ish qoidalari → Ichki tartib-qoidalar».

O'zgarishlar `domain_audit_logs` ga tushadi (`entity_type = 'company_rules'`,
`diffFields` shaklida).
