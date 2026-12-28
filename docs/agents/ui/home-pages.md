# Home pages by role

Applies to: `frontend/src/pages/dashboard/**`, `frontend/src/components/common/HomeCard.tsx`, `frontend/src/modules/orders/hooks/useNextDriverStop.ts`
Guard specs: `frontend/src/pages/dashboard/office-todo.spec.ts`, `frontend/src/pages/dashboard/home-lists.spec.ts`, `frontend/src/modules/operations/logistics-home.spec.ts`, `frontend/src/modules/payroll/pay-period.spec.ts`
Last verified: 2026-12-28

Owner, 2026-12-27: asked whether every home page is ideal. Only the operator's was; the others showed zeros, two
contradicting numbers or a button that led elsewhere. Mockups: `docs/mockups/2026-12-27-bosh-sahifalar.html` and the
`-<role>-kompyuter.png` / `-telefon.png` files. The operator's page is described in
[inbox-workspace.md](../leads/inbox-workspace.md), the worker's content in [start-order.md](../workshop/start-order.md).

## One look for every role
- The same green `DashboardHero` and ONE column of `HomeSection`s. Rejected by the owner: two columns side by side and
  an own card colour for the workshop worker («yonma-yon chiqishi chalg'ityabdi»). `/` for a new role follows this too.
- The hero names the person's most important work; its button opens exactly that work. The button carries the name of
  the page it opens. While the numbers load it only greets: «hammasi joyida» must never flash before the data.
- Work to do is one `TodoList`: a row is a link, five rows, the rest behind «Yana N ta». What is in order becomes ONE
  green line (`clear`), never a card. An unknown number (no access, failed request) is not called «joyida».
- A company without a single order gets one sentence (`NoNumbersYet`), not zero cards.
- Every number says its period, and a comparison is with yesterday UP TO THIS TIME (`yesterday` in `getDashboard`):
  against the full day every morning looked like a drop.

## Owner and manager: one list, live numbers first
- `useOfficeTodo` collects, `officeTodo` decides (pure, tested). A finding of the analysis is skipped when the list has a
  live number for the same area (`COVERED`), also when that number is zero: findings are refreshed hourly and stood next
  to a live number that said the opposite. A new check with a live twin is added to `COVERED`.
- The list appears at once, after all requests ended: piece by piece it jumped and showed a finding that then vanished.
- «Kechikkan» has one definition: the deadline day is before today. The finding (`overdueOpen`), the count and the list
  `/orders?deadline=overdue` give the same number. `sortBy=deadline` is the pure deadline order; without it urgent orders
  come first and an urgent one was shown as «eng eskisi».
- Money rows (pay, expenses, debt, cash) only for the owner; the manager's response has no company money
  ([permissions-and-rules.md](../permissions-and-rules.md)). The money field in `homeDay` is called `todayRevenue` on
  purpose: the hiding list looks at field NAMES.
- Owner: `ReadinessCard` is on top only when something blocks the work, otherwise near the bottom.
- `washerKpiItems` is ALL time; the card «Bugun yuvilgan» uses `todayWashed` (the work log, as on the workshop page).

## Logistics on the home page (2026-12-28, the owner picked drawing A)
Mockups: `docs/mockups/2026-12-28-bosh-sahifada-logistika-*.png`. Pure — `modules/operations/logistics-home.ts`; the
numbers are the board's own ([desk-menu-demand.md](../logistics/desk-menu-demand.md)).
- Owner and manager: ONE row (`logisticsRow`). Red counts only the problems TOLD to this person (`holder.yours`); the
  text names the two main kinds and says who is solving the rest. «sizga chiqdi» when all of them came up from the
  office, «sizni kutyapti» when the person stands in the office step (a manager, or the owner of a company without an
  operator). A manager without the right to act reads «ofisda turibdi»: nothing waits for a person who only watches.
- Nothing told to them, but others are solving something: a grey row (`tone: 'none'`). It is not counted in «N ta ish
  sizni kutyapti» (`waitingRows`), and the hero says «Sizni kutayotgan ish yo'q», not «Hammasi joyida».
- It replaced the rows «mijoz topilmagan» and «yetkazish kechikkan»: every late delivery is among the board's problems.
- Operator: `LogisticsSection` under the waiting customers — three rows with the button that closes them, the rest is a
  link. Own orders first, then those without an operator, then colleagues' (`operatorProblems`, `opener`); a missing map pin is last. The hint says «79 tadan 60 tasi sizda», the menu shows 79. A problem that
  went up to the owner STAYS here: if it vanished the operator would think it was solved. The row and the dialogs are the
  board's (`ProblemRow`, `useDesk`). An order shown here is not repeated in «Buyurtmalarim» (`shownAbove`); its counts are
  unchanged. The card «Yetkazish kechikkan» left «Umumiy ishlar».
- Rejected: B, a separate section with today's stops and drivers (a longer page, no closing button); C, the chain
  driver → office → owner in three numbers (the most space, above all on a phone).

## Cashier
- First the money to receive, one row per person (`handoversByPerson`), then «Bugungi kassa», then pay, expenses and
  debt (debt once). No all-time sums. The four facts always add up to «Kassada bo'lishi kerak»: the third one is the
  remainder (expenses, pay, refunds, transfers), so a new kind of movement cannot break the sum.

## On-site washer and driver
- Washer: the next customer, «Yo'lga chiqdim» (same confirmation and request as the task card; only for a visit of today
  or earlier), today's own customers, money in hand, free jobs. `onSiteDay` drops colleagues' work: the server's
  `working` list contains it so that others can join.
- Driver: the next address comes from the same order as «Hozir» (`useNextDriverStop`); actions stay in «Hozir»
  ([trips-duty-screens.md](../logistics/trips-duty-screens.md)).
