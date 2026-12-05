# Service SMS (Eskiz): templates, policy, short name, traces

Applies to: `backend/src/modules/sms/**`, `backend/src/modules/notifications/channels/sms.channel.ts`, `backend/src/modules/auth/auth-otp.service.ts`, `backend/src/entities/platform-settings.entity.ts`, `frontend/src/components/notifications/CustomerSmsSettingsTab.tsx`, `frontend/src/pages/company-detail/CompanySmsCard.tsx`
Guard specs: `backend/src/modules/sms/customer-sms.spec.ts`, `backend/src/modules/sms/customer-sms.int.spec.ts`, `backend/src/modules/notifications/channels/sms.channel.spec.ts`, `backend/src/modules/sms/eskiz-sms.util.spec.ts`
Last verified: 2026-12-02

Read before touching a customer or staff SERVICE SMS template, the SMS policy, the short name or the
login-code SMS. The Eskiz contract (what is allowed, penalties, characters/price, moderation rules) is
[../eskiz-sms-rules.md](../eskiz-sms-rules.md) — read it FIRST; it is not repeated here. Promo SMS and the
company SMS balance: [promo-and-balance](promo-and-balance.md). Browser login codes:
[kabinet-web-login](kabinet-web-login.md). Rationale: [ADR 0007 — one login template](../../decisions/0007-customer-channels.md#kabinet-in-a-browser-phone--sms-or-a-telegram-ticket).

## The platform's ONE Eskiz account
- On the Eskiz TEST account only «Bu Eskiz dan test» («This is a test from Eskiz») passes; production texts only after the contract and template approval. The customer's SMS-code login: see «Kabinet brauzerda» («Cabinet in a browser») in [kabinet-web-login](kabinet-web-login.md).
- Super admin «Platforma → SMS»: email, API password, sender, and a per-company monthly limit
  `platform_settings.sms_monthly_company_limit` (default 300 parts, 0 = unlimited). Service:
  `modules/sms/EskizSmsService`.
- **Staff password reset** (`AuthOtpService`): Telegram if linked (free), otherwise SMS
  `passwordResetSmsText`; an unsent code is deleted (re-ask with no 60 s wait). The response carries
  `channel`. A password code by SMS: at most 5 a day to one number (`OTP_SMS_DAILY_MAX` — the endpoint is
  open and SMS is paid). (Auth side: see the auth docs.)

## A customer SMS is a FIXED template only (`sms/customer-sms.ts`)
- Eskiz moderates every text, so the router's free text does NOT go by SMS; an SMS outbound with no
  `meta.smsKind` is dropped by `SmsChannel`.
- Kinds (extended 2026-11-25 — all main customer bot messages): `on_way` (pick-up / washer / delivery —
  with the payment sum), `ready`, `pickup_reminder`, `debt`, `schedule` (time set/changed), `visit_failed`,
  `cancelled`, `done` (total, paid, debt, due), `paid`, `refund`, `login_code` (the source list is `CUSTOMER_SMS_KINDS`; ~~`family_code`~~ and ~~`phone_changed`~~ removed 2026-12-04 — the family code and the phone-changed warning go by bot only).
- A new kind needs: the template function + `customerSmsTemplateSamples` + `notifyCustomer(..., { sms })`
  in the router + `settings.platform.smsKind.*` in all four languages.
- **Text rules (agreed with the owner 2026-11-25):**
  - the order number is «#12434» and at the sentence start («EcoWash Navoiy: #12434 buyurtmangiz …»,
    `smsOrderNo`) — a DELIBERATE exception to the UI «№ 12»: «№» would turn the SMS into UCS-2 (70
    characters) and double the price;
  - NO staff NAME («haydovchimiz», «yuvuvchimiz», not «usta»); a phone only in «yo'lga chiqdi»;
  - GSM only (ASCII `'`, `-`; every value passes `smsPlain`); each template is 1 SMS (sample length
    ≤ 135 + the company name ≤ 24).
- **Eskiz moderation practice:** the text goes to moderation AS IT IS (no mask `{raqam}` / `#NAME#` —
  the moderator marks variable parts himself), so the samples in «Platforma → SMS» look like a real SMS
  («EcoWash Navoiy», #12434). A confirmation-code SMS MUST carry the resource name and purpose («EcoWash
  Navoiy: shaxsiy kabinetingizga kirish uchun tasdiqlash kodi» — a lone «kabinet» reads as «ish xonasi»,
  the owner chose «shaxsiy kabinet»; «Cleanet platformasidagi hisobingiz parolini tiklash uchun kod»).
  The moderation-guideline summary itself is in the contract file.
- Guard: `customer-sms.spec.ts` (router/scheduler SMS only with `smsKind`) and `sms.channel.spec.ts`.

## SMS control — three layers, ONE decision place (`CustomerSmsService.policy`; 2026-11-25)
1. Platform switch `platform_settings.sms_enabled` (top of «Platforma → SMS»): off → NO SMS goes
   (`EskizSmsService.deliver` returns `null`; the staff password code goes only through Telegram —
   `isActive`; browser login to the cabinet is closed). Only a test SMS passes (`ignoreSwitch`).
2. Super admin per company: permission `companies.sms_allowed` (default allowed) and its own monthly FREE parts
   `companies.sms_monthly_limit` (empty = the plan's, then the platform's, 0 = unlimited; `inheritLimit`,
   see [platform rules](../platform.md) «Plan limits») — company page → «Obuna» →
   `CompanySmsCard` (`GET /platform/sms/companies/:id`, save `PATCH /companies/:id`, audit log). If the
   permission is taken, the company switch turns off too. Billing mode `companies.sms_billing`
   (2026-11-30): `at_cost` — no free parts, every SMS is charged to the company SMS balance inside
   `claim`/`finish`. Since 2026-12-05 an `included` company also continues from the balance once its free
   parts are used up (status `no_balance` when that runs out; a login code still goes, Cleanet pays) — rules
   in [promo-and-balance](promo-and-balance.md#company-sms-balance-modulessms-balance-2026-11-29).
3. WHICH message goes by SMS — the company's topic × channel table (`company_notification_settings`,
   customer topics, column `sms`) on «Sozlamalar → Mijozlarga xabarlar». The SMS GROUPS
   (`companies.customer_sms_groups`, `CUSTOMER_SMS_GROUPS`) still gate `claim`, but since 2026-12-05 only
   «Kirish kodlari» (`codes`) is shown — the table's «Kabinetga kirish kodi» row; order/schedule/money are
   always on. Migration `1794600000000` moved each company's switched-off groups into the topic table (a
   topic's SMS goes off only when ALL its groups were off — a mixed topic stays on: one extra SMS is
   better than a lost message). Rejected: keeping both — two places decided the same SMS and the owner
   could not tell which one won. With «Kirish kodlari» off, browser login to the cabinet is also gone
   (`webLoginAvailable`).
- A deliberately disabled SMS leaves no trace. Migration `1793730000000`. Guard: `customer-sms.int.spec.ts`.

## The company enables it (`companies.customer_sms_enabled`)
- Default OFF (money). «Sozlamalar → Mijozlarga xabarlar» (tab key still `sms` — Click's return URL and
  notification links use it; in the «Korxona» group next to «Xodimlarga xabarlar», 2026-12-05 owner-approved
  mock-up): EVERYTHING sent to customers on one page — a verdict on top (`SmsVerdict`), «Bu oy» (`SmsMonthCard`) and
  a one-line «SMS balansi» (`SmsBalanceLine` — balance, ≈ order SMS, link to «Obuna»; was the bigger
  ~~`SmsBalanceCard`~~ until 2026-12-06, see `promo-and-balance.md`), then settings:
  the topic × channel table, «Kimga SMS ketadi», the SMS name, the Kabinet link; one `UnsavedChangesBar`
  (`CustomerSmsSettingsTab`). MONEY lives with payments, not here (2026-12-05, owner: «to'lovlar … hammasini
  bu yerga tiqish» is wrong): top-up (`SmsTopupDialog`, preset sums) and the history table
  (`SmsBalanceLedger`) are in «Sozlamalar → Obuna» (`SmsBalanceBillingCard`; `?topup=1` opens the dialog,
  Click returns to `?tab=subscription&smsPaid=1`). «Xodimlarga xabarlar» shows only staff topics and a link here. Units are
  «SMS», not «qism» (a long SMS counts as 2 — said under the meter). The consent count moved off this page
  (the «SMS xabarnoma» page shows it).
- This is the ONE switch also for browser login: off → the browser shows only guest mode
  (see [kabinet-web-login](kabinet-web-login.md)).

## Who gets SMS — the company chooses (`companies.customer_sms_also_telegram`, migration `1793740000000`)
- «Mijozlarga xabarlar» → «Kimga SMS ketadi»: default — only a customer the Telegram bot does not reach;
  on — also a customer on Telegram.
- Router and scheduler ALWAYS queue the SMS (`meta.hasTelegram`); the decision is ONE place —
  `CustomerSmsService.claim` (leaves no trace). The cabinet login code follows the same rule: a code that
  reached the bot also goes by SMS under «hammaga» (so it auto-fills in a browser).

## Trace and duplicates (`sms_messages`, `CustomerSmsService.claim/finish`)
- State (`sent` / `failed` / `no_balance` / `not_configured`; ~~`limit`~~ only on old rows), who paid
  (`billed`), parts count, the last 4 digits of the phone; on a
  queue retry `dedupe_key` (`<activity>:sms:<tel>`) never sends a paid SMS twice. The monthly free parts
  count PARTS (Tashkent month); when they run out SMS continues from the company balance (then stops —
  Telegram continues, login codes still go).

## Code SMS: one template PER COMPANY, «Cleanet» until approved (2026-12-03)
Eskiz answered (2026-12-03): in code (OTP) SMS the company name can NOT be a variable part. The
2026-11-27 «one platform template, company name varies» agreement below no longer holds for the
`COMPANY_FIXED_SMS_KINDS`; the other customer SMS keep it.
- Each company's text (`codeSmsSamples(name)`, the name is FIXED text, only the code varies) is
  added in my.eskiz.uz separately. «Platforma → SMS → Shablonlar → Korxonalarning kod matnlari»
  (`GET /platform/sms/templates/companies`, `SmsCodeTemplatesService.companiesOverview`) lists every
  active company with its code texts, notes and Eskiz state.
- Sending: `SmsCodeTemplatesService.senderName` checks the Eskiz list (`GET /api/user/templates`, cached
  5 min) with `smsSamplePattern` (variable parts as wildcards, so a template written with another code
  still matches). Approved → the company name; otherwise `null` → «Cleanet» (`smsCompanyName(null)`).
  A company rename automatically falls back to «Cleanet» until the new text is approved.
- Rejected: a manual «approved» flag per company (forgotten or wrong → SMS silently rejected); a
  per-company table (the earlier `company_sms_templates`, dropped in `1793790000000`) — the state lives in
  Eskiz, we only read it; the password-reset text as the fallback (it says «parolini tiklash», the customer
  has no password); a nameless text (the Eskiz rules require the resource name).
- The «Cleanet» texts themselves (`codeSmsSamples(null)`, in the main list) need ONE Eskiz approval.
- «Sinov uchun yuborish» opens a dialog: the phone and every variable part (`vars`, filled by
  `fillSmsSample`) can be changed, and for code SMS also the company name (the server rebuilds the text
  with `codeSmsSamples`). If the SMS arrives, Eskiz accepts that form. Free text still never reaches the
  gateway.

## (Superseded for code SMS, see above) One platform template; the company name is the variable part
(agreed with Eskiz 2026-11-27 — the earlier «a template per company» was REMOVED, table
`company_sms_templates` dropped, migration `1793790000000`)
- Text: «EcoWash Navoiy ilovasiga kirish uchun tasdiqlash kodi 4812. Kodni hech kimga bermang.»
  (`smsLoginCode` — NO colon and NO WebOTP line, exactly the agreed text). The note for the moderator is in
  the sample itself (`annotateSmsSample` → `note`: variable parts and why the company name varies — SaaS,
  each company has its own app); the owner copies the text and the note from «Platforma → SMS →
  Shablonlar» into my.eskiz.uz.
- **The SMS short name** — `companies.sms_name` (≤ 24, Latin; migration `1793770000000`), on the company's
  «SMS» page and the super admin company card (`POST /platform/sms/companies/:id/name`); empty = the main
  name (a long one is cut). ALL SMS go under this name (`smsSenderName`).
- **Approved by Eskiz (2026-12-01):** the login code (`smsLoginCode`) and the family consent code
  (~~`smsFamilyCode`~~, removed 2026-12-04, «EcoWash Navoiy: **-45-67 raqamli mijoz buyurtmalaringizni kuzatmoqchi. Rozi
  bo'lsangiz, unga tasdiqlash kodini ayting: 2059») — both now go out with their own text. The temporary
  test mode that sent them with the password-reset text (~~`codeSmsTestFallback`~~,
  the SMS_CODE_TEST_FALLBACK env flag) was removed the same day. Changing either text means a new Eskiz approval.

- **The Eskiz API drops the moderator note** (found 2026-12-01): `POST /api/user/template` takes only
  `template`; the `comment` field is ignored. Templates sent that way had the company name approved as
  FIXED text, so another company's login SMS was rejected «not moderated».
- **Code texts go through the API again (2026-12-04, owner's decision):** in code SMS the company name
  is FIXED text anyway (Eskiz 2026-12-03), so the dropped note does not matter. «Platforma → SMS →
  Shablonlar» has «Eskiz'ga yuborish» on each code text (`POST /platform/sms/templates/eskiz`,
  `SmsCodeTemplatesService.submit` — only our own sample, never one with a company-name variable) and
  «Yuborilmaganlarni yuborish» for every code text not yet in Eskiz (`POST
  /platform/sms/templates/companies/eskiz`, `submitMissing`; a rejected one is not resent). The rule below
  still holds for samples whose company name varies (order SMS).
- **No API submit for platform templates (2026-12-02, owner's decision):** EVERY platform sample has a
  variable part, so ALL of them are added only in my.eskiz.uz («Mening matnlarim») with the note. The
  «Eskiz'ga yuborish» / «Kabinetdan yuborish» buttons, the bulk submit and `POST
  /platform/sms/templates/eskiz` were removed (also ~~`SmsSample.manual`~~, ~~`EskizManualSubmitDialog`~~,
  ~~`SubmitEskizTemplateDto`~~). Rejected: keeping the API path for samples whose only variables are
  numbers — one path is simpler, and a wrong guess about which number Eskiz masks costs a rejected SMS.
- **Login code back on its own template (2026-12-02):** from 2026-12-01 the Kabinet login and
  phone-change codes went out with the password-reset text (~~`loginCodeSms`~~), because the API-made
  login template had «EcoWash Navoiy» fixed. The template was re-added in my.eskiz.uz with the note and
  approved on 2026-12-02, so both codes use `smsLoginCode` again (company name from `smsSenderName`).

## Template state from the Eskiz API
- `GET /platform/sms/templates/eskiz` → Eskiz `GET /api/user/templates` (read only — no submit, see
  above). On the «Platforma → SMS → Shablonlar» card: the state (tasdiqlangan / moderatsiyada / rad etilgan
  / yuborilmagan), «Sinov uchun yuborish», «Izoh», «Nusxa olish»; a not-sent or rejected one says to add it
  in the Eskiz cabinet.
- Matching is by TEXT (`matchEskizTemplate`, whitespace-insensitive); the state word is
  `eskizTemplateState` (only `moderation` is documented — an unknown one is `unknown` and the raw word is
  shown).
