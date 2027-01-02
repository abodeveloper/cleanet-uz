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

## How Rahmat (Multicard) differs from Click
- No Prepare step: the callback comes AFTER the debit and our answer decides the money. `success: false` returns it to
  the customer; an unexpected error must be thrown (HTTP 500), never turned into a refusal.
- Check and write happen under one lock (`settleRahmatPayment`): status, exact sum in tiyin, order balance. A repeated
  `uuid` on a completed payment answers success; another `uuid` is a second payment and is refused.
- The sum is frozen on their side, so the customer gets OUR address (`/rahmat/pay/:paymentId`) and the invoice opens on
  tap. `isInvoiceUsable` compares sum and expiry. Rejected: putting their URL in the QR — it dies after a day and
  survives a changed sum.
- `RahmatPayService.reconcile` (every 5 minutes) asks for payments whose callback never came and closes invoices of
  rejected links. A mismatch is only flagged (`external_issue`) and shown to the owner; money is never moved by itself.
- The fiscal receipt carries one line equal to the payment: an advance or a partial payment does not match item prices.

## Not verified yet
Written from docs.multicard.uz on 2027-01-02 while their sandbox answered 403. Before the first company turns it on,
check against the sandbox (`RAHMAT_API_URL`): sign-in, invoice, callback signature, behaviour on HTTP 500, refund.
Keys are stored per company, which fits both one shared application and one per company.
