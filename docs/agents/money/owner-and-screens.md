# Owner account and money screens

Applies to: `backend/src/modules/ledger/owner-money.service.ts`, `backend/src/modules/reports/place-statement.service.ts`, `backend/src/modules/reports/reports.service.ts`, `frontend/src/pages/finance/**`, `frontend/src/components/finance/**`, `frontend/src/modules/money/**`
Guard specs: `backend/src/modules/ledger/cash-integrity.spec.ts`, `frontend/src/modules/money/money-guide.spec.ts`, `frontend/src/modules/money/transfer-lines.spec.ts`, `frontend/src/modules/reports/close-day-verdict.spec.ts`
Last verified: 2026-11-30

Owner account (`owner_movements`) and every money screen. Cash rules: [cash-model.md](cash-model.md); close
logic: [day-close.md](day-close.md). Why: [ADR 0009](../../decisions/0009-money-attendance.md) (sections «Money screens…»).
Menu: section «Moliya» holds two groups — «Kassa va to‘lovlar» = money work only (`financeNavGroup`; renamed from «Moliya» 2026-12-04 so the group does not repeat the section name) and «Ish haqi» (`payrollNavGroup`).

## Owner account

**The owner takes / puts money** (`owner_movements`, `OwnerMoneyService`, `GET|POST /money/owner`, `POST /money/owner/:id/cancel`).
- The record is **neither expense nor income**: in the ledger place ↔ `OWNER_EQUITY` (`deriveFromOwnerMovement`); profit-and-loss
  (`getPnl`) ignores it.
- Owner only, and only from a place they manage (not a cashier's drawer, not Click).
- One cannot take more than the cash there (`assertAvailable` — money is PHYSICALLY taken, same rule as a transfer).
  **Taking "more than profit" («Foydadan ko'p») is NOT blocked, on purpose**: when to take money is the owner's decision, the system only shows.
- Never deleted — cancelled with a reason (reversing entry, drawn struck through in the list).
- Day close has separate rows (`ownerIn` / `ownerOut`) that do not mix into income/expense.

**«Olish mumkin» — from FREE MONEY, NOT from profit** (`OwnerMoneyService.summary`, `GET /money/owner/summary`):
money in hand (drawers + bank + cards) − owed to employees (live balance) − unconfirmed expenses − reserve (`companies.owner_reserve`).
NO period. Click (lands in the bank first) and customer debts (not yet in hand) are excluded.

**Cash-flow is NET by source** (`getCashFlow`): a correction (reversing + new entry) is not counted as both income and expense and a
drawer-to-drawer transfer does not inflate cash both ways. An opening balance entered mid-period is not INCOME — it joins the
"opening balance" figure.
- The opening-balance mark used to stand in three places on the page (header button, under the balance, history row) and the owner was confused («bu doim chiqyapti, faqat boshida emasmi?» — «is it always shown, not only at the start?»); now it is in two. The label is «Boshlang'ich qoldiq: …»; an opening balance entered mid-period is not income and joins «boshidagi qoldiq» («opening balance»).

**Cash movement by CATEGORY** (ДДС) on the «Foyda va zarar» page (`ReportsService.cashFlowCategories`): where it came from / what it
went to. At company level internal transfers (drawer ↔ drawer, Click → bank) are excluded; the opening balance is not income.

**«Oylik / ish haqi» expense is ACCRUAL, not a drawer payment.** Ledger `SALARY_ACCRUAL` (expense ↔ employees' debt); cash leaves when it is
PAID to the employee. In the «Chiqim» list such a row says «Hisoblangan · pul kassadan chiqmagan», not «Kassadan» — otherwise the owner would think salary
left twice. In the «Pul harakati» report, the Click/bank/card cards are drawn only when money touched them (cash always).
Day close has NO Excel export (it repeated the ten rows on screen, headers hard-coded in Uzbek).

## «Rahbar hisobi» — a SEPARATE page

`/finance/owner` (in the menu, owner only; mobile `app/finance/owner.tsx` read-only). Profit, money taken, debts and the owner's take/put history are HERE.
- The main card `OwnerAccountCard` shows the free-money calculation openly as a column, each row linking to its source; the reserve is edited here.
  The debts row (`cashboxes.debts.fromCustomers` — what is owed to employees and from customers; a NEGATIVE employee balance is not hidden, shown as «ortiqcha olgan»)
  lives in this card. Empty money columns are not drawn. Taking/putting money is web-only.
- Ledger check (`LedgerHealth`) appears ONLY when a DIFFERENCE is found; nothing is drawn when all matches.

## Screens: the verdict in WORDS, numbers are the proof

Why: [ADR](../../decisions/0009-money-attendance.md#money-screens-state-the-verdict-in-words-numbers-are-the-proof).
- Why verdict in words: the close page used to be a money-columned table where a good day and a shortage day looked the same and the person had to work out «menga nima qilish kerak?» («what do I have to do?») himself. Check the screen visually (headless) after changing it — «tushunarli» («clear») cannot be known from code.
- **«Yopilgan kunlar»** (`CashCloseHistory`, mobile `closed-days.tsx`): one sentence on top («3 ta kun diqqat talab qiladi» / «Hammasi joyida»),
  each day ONE sentence («50 000 so'm kam chiqdi», «Kun yopilmagan»), the proof on a second line («Bo'lishi kerak edi …, sanaldi …»), the reason and a status mark
  («Hal qilinmagan» / «Izohlangan» / «Xodimdan undirilgan»). The default look is «Diqqat kerak»; a resolved difference is colorless. The verdict is ONE pure function:
  `modules/reports/close-day-verdict.ts` → `closeDayVerdict` / `closeDaysSummary` (web and mobile). No return to a table.
- **Closed-day page:** the big text is the RESULT («50 000 so'm kam chiqdi»), not the counted sum. A fully explained difference is not called «mos» — «Farq to'liq izohlangan».
- **Open day (for the closer):** the COUNT form first (`countFirst`), the books are its explanation. The «Kim qancha» columns have headers.
- **A button that cannot be executed is not shown:** an owner sees «Ko'rish», not «Kunni yopish», in «Bugungi kassa» (`TodayCashCard`, `notClosedWatch`).
- **«Kunlik yopish» layout** (`CashClosePage`): ONE control row (date and place) → the main figure (`MoneyHero`: status, difference and handover chips)
  → two columns: left «Kun hisobi», right the count form if the day is OPEN, or «Yopish natijasi» (should be, counted, difference, reason, recovery) if CLOSED.
  Unhanded-payment and unconfirmed-expense warnings appear ONLY on TODAY'S open day.
- **«Yopilgan kunlar» page** — «Moliya» menu, directly under «Kunlik yopish»; `/finance/closed-days`; owner and cashier (a cashier only their own drawer); mobile
  `app/finance/closed-days.tsx` read-only; `GET /reports/finance/cash-close/history`. It is a CONTINUATION of cash work, not an analysis report: each page answers ONE
  question — «Kunlik yopish»: how do I close the drawer today; «Yopilgan kunlar»: how were past days closed. Old `?view=history` and `/reports/cash-closes` redirect here.
  An empty period shows ONE sentence, not zero cards. One row per day × drawer — should be, counted, difference, who closed, reason, recovered. Days with movement but
  NOT closed also appear — only workshop drawers and only past days (today unclosed is normal; the owner does not close their own pocket daily). Clicking a row opens that day.

## «Kassalar» page

- Top: total money (ONLY when all balances are visible, i.e. for the owner: a half sum would be a false "the company has this much" («korxonada shuncha pul bor»)), then two groups: «Naqd kassalar» and
  «Bank va kartalar». Card actions are always UNDER the card, on one line. A drawer whose balance is hidden has one action — «Shu yerga topshirish»; Click with a hidden balance is not drawn at all.
- A negative CASH balance is always a gap in the books; the card explains it with a warning. Place pickers show the BALANCE beside the name (`MoneyPlaceOptionLabel` — transfer, salary and expense
  dialogs share this one view).
- The total «Korxonadagi jami pul» does NOT show a pending transfer between places (it does not change the total). The card mark says: «… berildi — oluvchi hali tasdiqlamagan» /
  «… kelyapti — «Qabul qildim» kutilmoqda». The list is cards (`PlaceTile`); a place row is COMPACT (name · balance · ›). Setup actions (opening balance, card edit, Click settlement) live on the place history page.
- Everything awaiting acceptance, totals, places and transfers are in ONE list — pending on top. «Kassalar» answers only one question: where is the money.
- **«Pul qoldiqlari» page does NOT exist** — merged into «Kassalar». Its unique parts moved: the debts row (to `OwnerAccountCard`) and the ledger check (`LedgerHealth`, page bottom, owner only).
  The check text is deliberately NARROW («manba yozuvlari bilan mos»): it compares only income, employee debt, opening balance and cash difference. «Qayta hisoblash» needs CONFIRMATION (it rewrites
  the entries that do not match their source) and is web-only. `/finance/ledger` redirects to `/finance/cashboxes`.
- Why «Pul qoldiqlari» was merged: the old page repeated the total from «Kassalar» with less detail and the owner got an answer to «qancha pulim bor?» («how much money do I have?») from two menu items. The owner's history used to sit in a «Topshirishlar» tab inside «Kassalar» — he said «bir-biriga aloqasi yo'q narsalar qorishib ketgan» («unrelated things are mixed up»); «Kassalar» now answers one question: where the money IS.
- **Opening balance on screen is a ONE-TIME setup, not an always-visible concept:** only two places — one row on its own date in history (with the note «tizimni ishlata boshlagan paytda bo'lgan pul — daromad emas») and entry/correction in the
  header «⋯» menu (owner only). Not shown in the places list (web and mobile). Read-only on mobile; entry is web.

## Place history («Kassa tarixi»)

`/finance/cashboxes/:id`, `PlaceStatementService`, `GET /reports/finance/places/:id/statement`. The page spreads the balance over MOVEMENTS: what happened, who did it, how much and the balance after;
on top: period start → came in → went out → period end.
- The source is the LEDGER (the balance too); rows are NET by source (a correction is one row, a fully voided one is invisible), so the newest row's balance equals the balance on the card.
  **Invariant: history = balance.**
- A bank-app style list (`PlaceMovementsList`): groups by DAY, a direction mark on the left (in ↙ green, out ↗ red, cash difference ⚖, opening balance), the amount and «Qoldiq: …» on the right.
- The old money-column table on the place page was disliked by the owner («dizayni umuman yoqmayapti» — «I do not like the design at all»): the same name in every row, in/out only by colour.
- Transfers in the day summary also show the COUNTERPARTY («Berildi: Rahbar kassasi — Abbos»), not two generic «o'tkazma» rows (`modules/money/transfer-lines.ts`, the sum equals the total).
- Movement text comes from ONE pure function — `modules/money/movement-text.ts` → `describeMovement` (web and mobile). A place whose balance is hidden has a hidden history too (`canSeePlaceBalance`).

## Money guide («Qanday ishlaydi?»)

`MoneyGuideButton`, mobile `MoneyGuideSheet`; data in ONE place — `modules/money/money-guide.ts`. Organized by SITUATION, not by screen («Haydovchi pul olib keldi», «Kun oxiri: kassani yopish», «Rahbar o'ziga pul oladi» …):
steps with a link to the page where the work is done. Only situations for the user's role; the current page's situation is FIRST and open. Not an always-visible block — a button in every money page header opens it in a side panel.
No role name for a configurable action in step text. A new money flow = add a situation and text in all four languages. Guard: `modules/money/money-guide.spec.ts`.
Money-page headers carry ONE help button (`showHelp={false}` on `PageHeader`).

## `MoneyHero` visual language

A QUIET white card: icon wrap, label, big (3xl) number, small figures under it, plain buttons on the right. Each page's MOST important number on top: «Kassalar» — the total for an owner, today's drawer and
«Kunni yopish» for a cashier (`TodayCashCard variant="hero"`, for an owner underneath `variant="strip"`); «Kunlik yopish» — the should-be sum and day status; «Rahbar hisobi» — free money and «Pul olish»;
place history — the balance. A green gradient hero is deliberately NOT used (tried, rejected).
