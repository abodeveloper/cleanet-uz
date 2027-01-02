# Online customer payments — Click or Rahmat

Applies to: `backend/src/modules/rahmat/**`, `backend/src/modules/click/**`, `backend/src/common/payments/online-provider.ts`, `backend/src/modules/payments/payments.service.ts`, `frontend/src/components/company-click/**`
Guard specs: `backend/src/modules/rahmat/rahmat.util.spec.ts`, `backend/src/modules/rahmat/rahmat.int.spec.ts`, `backend/src/modules/ledger/cash-scenarios.int.spec.ts`
Last verified: 2027-01-02

## One button (owner, 2027-01-02)
- `pickOnlineProvider` decides in ONE place: Rahmat ready → Rahmat, else Click, else nothing. Every caller asks
  `CompanyOnlinePayService`. Rejected: two buttons side by side — Rahmat's page already offers Click and cards.
- Companies on Click see no change. Cleanet subscription and SMS top-up stay on the platform's Click account.
- An unopened link moves to the company's current provider on the next request (`moveLinkTo`); sum and type stay.
- `ONLINE_PAY_PROVIDERS` is the list behind every overpayment guard. Never write `'click'` in a new guard.

## Settings page (owner picked layout A, 2027-01-02)
- «Sozlamalar → Onlayn to‘lov» (`OnlinePaySettings`): one sentence on top says which system customers pay through now, below
  it one row per system with its state and ONE button. «Ulash» opens that system in the same place (`?pay=rahmat`).
- The guide is not a separate card: each step (contract, keys, tax codes or the address, turning on) holds its own fields.
  Turning Rahmat on checks the keys on the server; a wrong key saves nothing and the typed values stay.
- States come from one pure function, `onlinePayOverview`. Rahmat is not mentioned at all until Cleanet opens it.
- Loading is one card in the shape of this page; a failed load says so with a retry. Before, each form drew its own big
  «yuklanmoqda» card and a failed load spun forever.
- Rejected: two tabs, and choice cards «qaysi tizim» — a card looks as if pressing it turns the system on.

## How Rahmat (Multicard) differs from Click
- No Prepare step: the callback comes AFTER the debit and our answer decides the money. `success: false` returns it to
  the customer; an unexpected error must be thrown (HTTP 500), never turned into a refusal.
- Check and write happen under one lock (`settleRahmatPayment`): status, exact sum in tiyin, order balance. A repeated
  `uuid` on a completed payment answers success; another `uuid` is a second payment and is refused.
- The sum is frozen on their side, so the customer gets OUR address (`/rahmat/pay/:paymentId`) and the invoice opens on
  tap. `isInvoiceUsable` compares sum and expiry. Rejected: putting their URL in the QR — it dies after a day and
  survives a changed sum.
- `RahmatPayService.reconcile` (every 5 minutes) never writes money. Paid on their side without a callback →
  `unconfirmed`: the owner presses «To'langan deb yozish» (`confirmIssue` asks Rahmat again first). Paid here but
  reverted there → `reverted`; paid there but no longer needed → `unmatched`. Rejected: crediting from the poll —
  the docs do not say how a frozen debit looks in it.
- A paid payment whose status Rahmat does not tell is marked `unchecked` and asked again hourly for 7 days; the owner
  does not see it. Rejected: leaving it unmarked — fifty of them blocked the check for every later payment.
- `closeStaleInvoices` (every minute) cancels the invoice of a closed link or a changed sum, so nobody pays in vain.
- The fiscal receipt carries one line equal to the payment: an advance or a partial payment does not match item prices.

## Keys and access
- `rahmatSecretKey` is `select: false`: endpoints that return a whole company never carry it. Code that needs it asks
  with `ONLINE_PAY_COLUMNS`.
- The super admin opens Rahmat per company (`companies.rahmat_allowed`, closed by default): company page →
  «Imkoniyatlar» → «Chegaralar» (owner, 2027-01-02). Closing it also turns off `rahmatOnlineEnabled`: the button goes
  back to Click; keys stay, and a payment under way is still accepted (`configFor` ignores both flags). Rejected: one
  server variable — it opened every company at once, a first try needs exactly one.
- A 403 without JSON is their firewall, not a wrong key (`RAHMAT_BLOCKED`).

## Not verified yet
Written from docs.multicard.uz on 2027-01-02 while their sandbox answered 403. Before the first company turns it on,
check against the sandbox (`RAHMAT_API_URL`): sign-in, invoice, callback signature, behaviour on HTTP 500, what a
frozen debit looks like in the invoice status, refund, and whether their firewall lets our server in.
Mobile (frozen) reads `clickOnlineReady` and still says «Click» on a Rahmat link; the link itself works.
Keys are stored per company, which fits both one shared application and one per company.
