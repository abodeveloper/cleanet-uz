# Super admin «SMS» page

Applies to: `frontend/src/components/platform/PlatformSmsTab.tsx`, `backend/src/modules/sms/sms-code-templates.service.ts`
Guard specs: `backend/src/modules/sms/sms-code-templates.service.spec.ts`
Last verified: 2026-12-06

Built from the mock-up the owner approved on 2026-12-06. Money rules: `promo-and-balance.md`; templates and policy: `customer-sms.md`.

Four cards, in working order:
1. `SmsStatusCard` — the platform switch, then the Eskiz verdict in words (`eskiz-health`): «Eskiz'da N so'm
   yetmaydi — korxonalarning aksiya SMS'lari yopiq». When Eskiz is above the reserve, it says how much is left
   for promo instead (`eskizCoversPromo` uses `eskiz − reserve`). The four numbers sit under the verdict.
2. `SmsMoneyCard` — every money rule with one «Saqlash»: markup, part prices, the monthly free parts (the
   platform default when a plan has no number; it moved here from «Ulanish»), minimum top-up, the gift, the
   Eskiz reserve and the Click switch. Hints are under (i). The Eskiz price check is at the bottom.
3. `SmsConnectCard` — email, API password and sender, with the test SMS in the same card.
4. `SmsTemplatesCard` — templates that are not approved stay open under «E'tibor kerak». Approved ones are
   folded by group, and company code texts are one folded row. The platform company is left out of
   `companySamples`, because it has no customers.

Rejected: the old «1 Ulash · 2 Sinab · 3 Shablonlar» strip, which did not match the card order; all 28
templates open (the page was ~6 700 px); the reserve called «Kirish kodlari zaxirasi» (it guards order SMS
too and closes promo). The sample company «EcoWash Navoiy» stays: Eskiz approved the texts with it, and
`matchEskizTemplate` compares the full text.

Cards use `DetailSection` (icon, title, one hint line), the same as every titled card. The owner asked
for one card header everywhere. A folded group shows its rows under a top border with spacing, and the
row button has no browser focus outline.
