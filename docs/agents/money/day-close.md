# Day close — counting, shortage, reopening

Applies to: `backend/src/modules/reports/cash-close*.ts`, `backend/src/modules/reports/payment-source.ts`, `backend/src/common/services/period-lock.service.ts`, `backend/src/entities/cash-close-record.entity.ts`, `frontend/src/pages/finance/CashClosePage.tsx`, `frontend/src/modules/reports/close-day-verdict.ts`
Guard specs: `backend/src/modules/reports/cash-close-shortage.spec.ts`, `backend/src/modules/ledger/cash-close-difference.spec.ts`, `frontend/src/modules/reports/close-day-verdict.spec.ts`
Last verified: 2026-12-23

Day close = «Kunlik yopish» (`modules/reports/cash-close.service.ts`). The cash rules
(closed-day correction, shift handover, shortage owner) are in [cash-model.md](cash-model.md);
screens are in [owner-and-screens.md](owner-and-screens.md). Why: [ADR 0009](../../decisions/0009-money-attendance.md).

## Close is PER CASH PLACE

- Each place closes its own day; figures and lists come EXACTLY from that place's ledger rows (net by source), so the sum always
  matches the list. Only the place's owner closes it; an owner only views a cashier's close; reopening is the owner's.
- The difference is written to THAT place.
- Money a driver has not yet handed over and unconfirmed expenses stay COMPANY-wide (they are in no place yet).
- Old closes without a place belong to «Asosiy kassa».
- **The period lock looks only at old company-wide closes** (`placeId: IsNull()`, `common/services/period-lock.service.ts`):
  one cashier closing their day must not lock the whole company — the expected sum is a snapshot, later movement
  falls into tomorrow's balance.
- The old «Pul chiqarish» (collection) button is removed — «Pul topshirish» replaced it (the endpoint stays for backward compatibility).

## Owner cash is NOT closed daily — close is only for workshop drawers

Day close is the report of the person holding the drawer to the owner; the owner has no second person to report to in their own
pocket. The page opens the workshop drawer (`resolvePlace`) for an owner too, the picker lists only `cash_drawer`, and `save()`
rejects owner cash (`cash-close.service.ts`: non-CASH_DRAWER rejected). If an owner's money differs from the books, that is
«Pul olish / kiritish» in the owner account ([owner-and-screens.md](owner-and-screens.md)), not a shortage. Old records stay in
history and can be reopened.

## Close and handover are SEPARATE actions

Close = count the money and confirm the books (the difference is written). Handover = give money to another person.
- `save()` hands over nothing. On a closed day the button «Pulni rahbarga topshirish» opens the plain «Pul topshirish» dialog (two-way
  rule). The button shows ONLY on TODAY: the money is given from cash that is there now; a past day's money has already rolled into the next day.
- Before this rule: if the owner closed the day the money moved to their own drawer at once (they manage both sides); on reopening the handover stayed and the drawer showed «bo'lishi kerak: 0» («should be: 0»), which the owner called «nomuvofiqlik» («inconsistency»). A past day's «Pulni rahbarga topshirish» button gave the false impression «o'sha kunning pulini beraman» («I hand over THAT day's money»).
- `reopen()` only reverses the difference record — it does NOT touch handovers (independent money movements).
- `handoverAmount` / `handoverToPlaceId` stay in the DTO but are IGNORED (declared only in `SaveCashCloseInput`, never read): old
  mobile apps still send them, and removing them would make the server reject the request as "extra field" («maydon ortiqcha») so a cashier could not close.
  The former «Qaysi rahbarga» choice (several owners) no longer exists.
- `cash_close_records.handover_transfer_id` stays for old records.

## Days form a CHAIN

Each day starts from the previous day's counted money. So: only the LAST closed day can be reopened, and if a later day is
closed the earlier one cannot be closed (`laterClosedDate`; `save()` and `reopen()` reject it on the server; the response carries
`canReopen` and `laterClosedDate`).
A reopened day is counted AFRESH: `reopen()` clears the count (`counted_cash` = `null`, migration `1792490000000`) — otherwise the old
count would be compared with the new books and show a false «surplus».
- A day that has not come yet cannot be closed (`assertDayStarted`, 2026-12-23): closing tomorrow locked today, because
  «a later day is closed». A date that is not in the calendar gets a clear refusal, not «Ichki server xatosi».
- Closing and reopening one place wait for each other (`lockPlace`): the lock is per PLACE, not per day, because days are a chain.
- Reopening does not cancel a penalty written for that day's shortage — that is the owner's decision. If the shortage is gone and the
  penalty is still in force, the owner sees a warning on the day page (`penaltyLeft`, 2026-12-23).
- Evidence for the chain rule: earlier any past day could be reopened and closed with another sum, so the «kun boshidagi pul» («money at the start of the day») of later closed days shifted and their differences became false — the owner noticed it himself.

## Staff-held money is SEPARATE

A payment lands in the drawer when CONFIRMED (`confirmedAt`, in the confirming person's drawer) — money a driver is carrying is in no
drawer yet. ONE rule (`modules/reports/payment-source.ts` → `isCollectedByStaff`: collector ≠ confirmer):
- Why staff-held money is separate: it used to vanish inside plain «Naqd kirim» in the day figures and the cashier asked «haydovchidan olgan pulim qayerda?» («where is the money I took from the driver?»). The pending row exists because without it the owner got no full answer to «pul qayerda?» («where is the money?») from «Kassalar».
- day close shows the row «Haydovchi va xodimlardan qabul qilingan» (`staffCashIn`); the place statement shows «Topshirdi: Haydovchi …»;
- the payment TITLE comes from the payment type (`payments.type`): «Buyurtma uchun to'lov», «Avans olindi», «Qarz to'landi» — a debt
  payment is distinct from an at-pickup payment (`movement-text.ts` → `PAYMENT_TITLE`);
- money NOT YET received is a separate row in «Kassalar»: «Xodimlar qo'lida — N kishi», the amount and a «Qabul qilish» link
  (`StaffCashStrip`, a card on mobile). It is in no drawer and not in «Korxonadagi jami pul».

## Shortage is a JOB, not a state

A difference must lead to follow-up, the way loss cases do.
- Why the shortage is a job: the difference used to be written and nothing worked with it afterwards; the owner: «qaysi kunda kamomad chiqqanini tahlil qilib bo'lmaydi» («you cannot analyse on which day the shortage appeared»).
- **Reason is MANDATORY**: closing with a difference without a note is refused (decided on the server, `save()`; web and mobile only show it).
- **The owner is notified** (`cash_close_shortage` / `cash_close_surplus`, topic `cashbox`, `MoneyPlacesService.notifyCashCloseDifference`) —
  not the person who closed.
- **Profit-and-loss:** `cashShortage` / `cashSurplus` (`CASH_OVER_SHORT`, net) are subtracted from profit (`reports.service.ts`).
  Everywhere that shows profit uses `cashDifference` — the overview once skipped it and «Hisobotlar» gave two different profits (2026-12-23).
- **Liability:** `payroll_adjustments.cash_close_id` — «Javobgarlikka yozish» on the day page links a penalty («Kassa yetishmovchiligi») to this close.
  NOT mandatory (like compensation/penalty — the owner's decision) and only on a day closed by a cashier. A linked penalty is not deleted but cancelled
  (`isSystemAdjustment`).
- Mobile has no history (only the mandatory reason) — analysis is done on a computer.
- Guard: `modules/reports/cash-close-shortage.spec.ts`.
- The «Yopilgan kunlar» list and screens: [owner-and-screens.md](owner-and-screens.md).
