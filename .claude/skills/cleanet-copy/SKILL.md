---
name: cleanet-copy
description: Rules for writing or reviewing ANY user-facing text in Cleanet — notifications (in-app, Telegram, push, SMS), customer bot messages and buttons, UI labels, callouts (InfoCallout), error messages, empty states, settings examples. Use when adding a message, changing existing text, or on complaints like «matn yaxshi yozilmagan», «tushunarsiz», "content".
---

# Cleanet copy rules

Text is part of the interface. The reader must understand at once **what
happened, what they must do, and why**. Every rule here came from a real
complaint (the history is in `docs/agents/` and `docs/decisions/`). The product
speaks Uzbek: every example below is quoted verbatim in «…»; write new copy in
Uzbek (and its other locales), never in English.

## 0. Three questions before writing
1. **Is it NEWS for this reader?** The customer handed over the carpet himself —
   «sexga qabul qilindi» is not news to him. A reminder on the same day about a
   deadline that was just agreed is noise. Not news → no message.
2. **Does it leak something the owner has not decided?** A discrepancy, an
   estimated amount (unmeasured item), an unchecked state never reaches the customer.
3. **Who reads it — the doer, a watcher, or the customer?** They never get the
   SAME text (see §2).

## 1. Every message answers WHO, HOW MUCH, FOR WHOM
- **Who did it** — ROLE + NAME: «Haydovchi Bekzod Ergashev». The order is
  deliberate: stage first, then the name.
- **How much** — money always as an exact number: «To'lanadi: 268 000 so'm».
- **Which customer / order** — «№ 25» (`orderNoSign`); the customer name only
  WITH a label: «Mijoz: Sardor Rahimov» (a bare name raises "who is this?").
  Counts carry a label too: «Buyumlar soni: 3 ta», not «3 ta buyum».

«Haydovchi buyurtmani qabul qildi» is useless — a company has dozens of drivers.

## 2. Title and body
- **Title — what HAPPENED** (one event). Body — details and the NEXT STEP.
- A word in the title is NOT repeated in the body («…rahmat!» + «Rahmat!» — no).
- About another employee's work, the actor is the title's subject
  («{{actor}} to'lovni qabul qildi»). About the reader's own task, the title is an
  instruction and the actor goes to the body («{{actor}} tayinladi»).
- **Instructions go ONLY to the doer.** Watchers (owner/operator) get a separate
  `_watch` variant: no instruction, or their OWN action («Haydovchi tayinlang»).
  Never tell the owner «O'zingizga oling».
- Order-level messages carry no actor («Buyurtma tayyor» — whoever packed the
  last item did not pack the whole order).

## 3. To the customer (company bot, SMS)
Shape — `telegram-copy.ts` / `notifyCustomer`:

```
🧺 <Korxona>

✅ <b>№ 2 buyurtmangiz yakunlandi — qarz qoldi</b>   ← ONE emoji, in the title

│ Jami: <b>280 000 so'm</b>                          ← facts in a CARD
│ To'landi: <b>20 000 so'm</b>                          (`customerFacts` → fact/card)
│ Qarz: <b>260 000 so'm</b>
│ To'lash muddati: <b>20-oktabr (ertaga)</b>

Qarzni muddatigacha to'lashingizni so'raymiz.      ← next step (`note`)
Qarz holati — «💳 Hisobim» bo'limida.
```

- A fact is `Label: <b>value</b>` — the eye lands on the value. No emoji on fact
  lines (`iconLine` / `iconBullet` are NOT used in customer text).
- **Without money, date or deadline the message is half-done.** With debt: total,
  paid, debt AND due date. On the way: the amount to pay (so they prepare cash).
- A date agreed by day — WITHOUT time: `formatBusinessDay` («20-oktabr (ertaga)»).
  `formatBusinessDate` adds the time («Ertaga 05:00»).
- Every text in TWO languages: `{ uz, ru }` and `L('…', '…')`; facts are built
  SEPARATELY per language (currency «so'm/сум» and dates depend on it).
- No internal terms to the customer («PENDING», "reconcile") — use what they see:
  the button name `cbtn('ACCOUNT')` → «💳 Hisobim».
- Buttons short, at most 2 per row, ONE green primary action on screen
  (`style: 'success'`).
- SMS — one line, Uzbek, facts separated by commas, a full stop at the end; order
  number in SMS is «#12434» (the «№» sign pushes SMS to UCS-2 — see
  `docs/agents/eskiz-sms-rules.md`).
- Customer text uses the apostrophe `‘` (o‘, g‘, to‘lov) — the whole bot does. A
  plain `'` mixed in shows up inside one message («To'lanadi: … so‘m»).
- No full stop at the end of a title. One concept — one word: for on-site washing
  the customer always sees «yuvuvchi» (ru «мойщик», en «washer»; «usta» was removed
  by the owner, 2026-11-23).
- A staff phone number reaches the customer ONLY in «yo'lga chiqdi / yo'lda»
  messages (driver or washer, `comingFacts`) — owner's decision: the customer talks
  to the person on the way directly. Elsewhere only the name.

## 4. To staff (in-app notification, Telegram, push)
- Body — facts separated by `·` in the template only (the reader sees one fact per line; everywhere else
  «A · B» is banned, see `docs/agents/ui/text.md`): amount · method · «Mijoz: …» · next step. The
  frontend drops empty parts itself — do not add a key per combination.
- **Send raw values, not finished text:** `amount` (number), `method: 'cash'`
  (code). Names and formatting happen in the frontend, in the reader's language.
- **The currency word lives ONLY in the template** («{{amount}} so'm»). The
  renderer never calls `formatMoney` — it would print «so'm so'm».
- Do not send a parameter whose count is 0 («0 ta buyum» must not appear).
- **Numbers come from the EVENT** (`event.metadata`, `metaNum`), not the order row —
  the row may not be committed yet.
- A duration over a day is shown in days: «1 kun 15 soat», not «39 soat».

## 5. Interface text (web and mobile)
- **Verdict in words FIRST, numbers are its proof.** «50 000 so'm kam chiqdi», below
  it «Bo'lishi kerak edi …, sanaldi …». A grid of numbers does not answer "what do I
  do?".
- **The state must be TRUE.** An open link is NOT «to'lov kutilmoqda» («Mijoz botda
  havolani ochgan — hali to'lamagan»). A button that cannot be used is not shown.
- **No ROLE NAME for a configurable action.** «Qadoqlovchi omborga qo'yadi» is false
  in half the companies. Role-free: «Buyurtma omborga joylashtirilishi kutilmoqda».
- **The system's OWN term.** If the screen says «Kechish», the text says «kechish»
  (not «kechirim»). Page and button names go in «…», exactly as in the menu.
- **Write from the ORDER's point of view, not the item's** when the answer is
  order-level («Buyurtma omborda»).
- Human units: «1 soat 51 daqiqa» (`durationText`); places on a map.
- Callouts/warnings — only `InfoCallout` (compact inside a dialog by itself).
- A hint is short: ONE line. «Izoh ko'payib ketgan» is a frequent complaint. Longer
  explanations go to the «Qanday ishlaydi?» sheet.
- Empty state — one sentence, not zero-value cards.

## 6. Translation and technical rules
- Every new key in **all four locales**: `frontend/src/i18n/locales/{uz-latn,uz-cyrl,ru,en}.ts`.
  Put the key in the right object — search by line start (`^  section: {`),
  otherwise it lands in a nested object with the same name.
- `t()` has NO `defaultValue` — a missing key prints the key itself.
- Notifications: key in `NOTIFICATION_MESSAGE_KEYS`, type in `TOPIC_BY_TYPE`,
  example in `notification-topics.ts` → `examples` (+ all four locales
  `notificationSettings.examples.<id>`), watcher copy via `addWatchers` and
  `WATCH_LEVEL_BY_TYPE`.
- Activity-log event text: `describeOrderActivity` + all four locales
  `orderDetail.activity.*` and `auditHub.orders.activity.*` + an icon.

## 7. Verification
- **Look at it.** Render the bot message (temporary spec with `router.resolve(...)`
  → `outbound[0].text` and `meta.textRu`) and take a headless screenshot of the
  screen. You cannot judge clarity from the code.
- Guards: `npm test` (backend: `notification-messages-coverage`,
  `notification-topics-coverage`, `notification-customer-journey`,
  `telegram-customer-copy`), `mobile: npm run check:i18n`.

## Checklist (after writing)
- [ ] News for the reader? Not a repeat?
- [ ] Who / how much / for whom — all present, with labels?
- [ ] Title = what happened; body = details + next step; no repeated word?
- [ ] Instructions only to the doer? No role name for a configurable action?
- [ ] Money exact, date in the right shape (day or with time)?
- [ ] Two languages (bot) / four locales (interface)?
- [ ] Is the state true — does the text say what is really happening?
- [ ] Looked at it rendered?
