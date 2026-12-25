# AI assistant: help per role

Applies to: `backend/src/modules/ai-assistant/actions/office-report-rules.ts`, `backend/src/modules/ai-assistant/actions/phone-ask.ts`, `backend/src/modules/ai-assistant/actions/assistant-contact.service.ts`, `backend/src/modules/ai-assistant/actions/suggestion-roles.ts`
Guard specs: `backend/src/modules/ai-assistant/actions/office-report-rules.spec.ts`
Last verified: 2026-12-25

Read before changing what the assistant does for a driver, washer, packager, on-site washer, operator or cashier: problem
reports to the office, phone numbers, suggestion buttons.

## Role test of 2026-12-25 (59 real questions, eight roles)
Owner asked to widen the assistant for every role overnight. What real questions showed, and the fix:
- **«Mashinam buzildi», «mijoz uyida yo'q», «kela olmayman», «shampun tugadi»** got advice only; the office never knew.
  `parseOfficeReport` → card `tell_office` UNDER the normal answer (`officeCard`); the model is told about the card in
  advance. «Rahbarga ayt: …» is the card at once. A conditional («buzilsa nima qilaman») is a question, no card.
  Rejected: sending without the button; letting field staff write to any colleague.
- **Expense by a driver / washer** was refused although the screen lets every role write one. Now allowed; it is always
  their own money awaiting approval (`FIELD_ROLES`, the service rule is unchanged).
- **«Telefonini ber»** got the last four digits, because phones never go to the model. `AssistantContactService` answers from
  the database without the model (roles of `GET customers`); the assistant's turns are redacted before they return to
  the provider.
- **«Qachon tayyor bo'ladi?»** — `order_lookup` had no promised date and no pickup window at all; it now has both, with a
  «passed» mark.
- **Debt of a customer without closed debt** — unpaid sums of open orders instead of «not found».
- **An operator without `promotions_manage`** sees the promotions in force (what a customer may be told), never the results.
- **Suggestions** the role cannot do, or fake reports («topshirdim»), are dropped (`suggestionsFor`).
- «Umidga ayt … tugatsin» reaches Umid as «tugating» (`toYou`).
- Assigning without a name lists the names; an on-site order says that a washer, not a driver, is assigned.

## Second role test, the same night (47 sloppy, mixed-language questions)
- **An operator retells a phone call** («odam telefon qildi 3 ta gilam ertaga obketing dedi») is a new order; before, the
  model collected the address and said «yozildi» with no card. `foldText` opens «obket/opkel», `ORDER_CAME` and
  `PICKUP_WANTED` cover «bitta ayol zakaz berdi», «olib ketishimizni so'rayapti».
- **«… keyinroq dedi, indinga qayta tel qil»** about a customer with no open lead → a call is scheduled (`planCall`).
- **A card that is not there.** The model said «pastdagi «Bajarish» ni bosing» or «eslatma qo'ydim» without a card.
  `withoutPhantomCard` removes such sentences on the server and says that nothing was done. Conditional sentences stay.
- **«Yo'q, 10 da eslat»** right after a reminder card moves the time (`movedReminder`), the old card closes.
- Small purchases without a verb («qog'oz va ruchka 45 ming») are an expense; «1 millionga yetsa ayt» is a metric watch.
- **Answer language** follows the script of the question (`answerLocale`): Russian or Uzbek Cyrillic; Latin text keeps the
  interface language.
- `orders_by_month` — orders of the last 12 months; «nechta buyurtma bo'ldi» no longer triggers `my_recent_actions`.

## A message to the customer (`message_customer`, 2026-12-25)
- «Mijozga ayt, 10 daqiqada boraman», «№ 6 mijoziga yoz: …», «Kamolaga yoz gilami tayyor», «сообщи клиенту, что …» →
  a card, then the company bot (`StaffToCustomerService`). Rules only (`parseCustomerMessage`): the text is the staff
  member's own words, the model never writes to a customer. The customer sees who wrote.
- Who may: owner, manager (`MANAGER_CUSTOMERS`), operator; driver and on-site washer only for the customer of an order
  that is theirs NOW (`ownOrders`), checked again on confirm. «Mijozga» without a name — the order the driver is heading
  to, otherwise the card asks which one; it never guesses.
- Not linked to the bot → the reason and «qo'ng'iroq qiling». Rejected: SMS (free text needs an Eskiz template and money).
- The line is saved without a lead: attached, it would count as «operator took the talk» and the AI would stop answering.

## Third role test, the same night
- **«Unga ertaga 11 da qo'ng'iroq rejala», «uni shoshilinch qil»** — a pronoun at the start is replaced with the ONE
  customer or order of the previous answer (`withSubject`, `AssistantContactService.subject`); several → no guess.
- **An address** is answered from the database without a model, like a phone (`parseAddressAsk`): personal data stays
  here. Driver and on-site washer get the phone and the address only of their own current orders; workshop staff — neither.
- A ready order counts its stage from `readyAt` when there is no journal row (one order showed «6 kun» and «10 kun»).

## Fourth role test, the same night
- **A message to all staff or one position** (`message_group`, `parseStaffBroadcast`): owner, manager, operator; the card
  shows how many people get it, the receivers are read again on confirm, one-time. The AI used to send people to the
  announcements page, which is for customers.
- **Work is told, not done** («yo'lga chiqdim», «№ 8 ni tsexga topshirdim»): `workReportAnswer` names the page and the
  button without a model. Rejected: doing it from the chat — those steps ask for a photo, a place or money on screen.
- **A report's period follows its time** (`periodOf`): evening — today, morning — yesterday, weekly — the last 7 days,
  monthly — last month. «Har dushanba ertalab» used to send the zeros of the day that had just begun.
- `day_plan` for a driver and on-site washer shows only their own stops.

## Order talk (fifth test, the same night)
- «Yangi zakaz» alone starts the talk. The name is asked ONCE: an address written instead of it used to be ignored and
  the question went round in circles; now the card says the name is missing.
- «Bugun kech 7 da» is 19:00; «divan yuvdirmoqchi uyida» is on-site; «bekor qil kerakmas» after a card stops the talk.
- «Xuddi oldingidek» takes the items of the customer's last order (`lastItemsOf`), written in the note, not priced.
- **Recording a complaint** (`open_complaint`, `parseComplaintOpen`): office roles; the order number or a customer with one
  order, otherwise the card asks. It calls the screen's own `openFromStaff` (`manual`), so the owner is notified as usual.
- **Help examples** («Nima so'rash mumkin?») for these actions must be understood by the server in all four languages:
  guard `help-examples.spec.ts` reads the locale files. The four starters on the empty chat are the owner's choice.

## Sixth test: long sentences as if dictated
- A phone said in words («to'qson bir yuz yigirma uch qirq besh oltmish yetti») becomes digits before anything else
  (`spokenPhoneToDigits`, only the full 2+3+2+2 shape).
- **«Aziza shanba kuni soat 11 da kelinglar deyapti»** — a card moves her only movable order (`parseCustomerMove`); no such
  order → an ordinary question, the model is not told that an action failed.
- The model gets today's, tomorrow's and the day after's dates (`calendarLine`); before, it called «indinga» tomorrow.
- «Hammasini o'chir» after the reminder list clears the reminders. An operator is not offered to message the operators
  about a customer who does not answer.

## Staff who work in Russian (seventh test)
- **Names in the database's spelling** (`fixSpelling`): «Камола», «заказ Сардора», «Умид Кодиров» found nobody because the
  names are stored in Latin. Every tool search, the customer finder and the staff picker go through it; an exact match
  wins, Russian case endings are cut only for Cyrillic words («Kamola» is never «Kamol»).
- «Новый заказ», «нет, в 11» after a reminder card, «Клиент Азиза просит приехать в субботу в 11», «Я выехал» work like
  the Uzbek ones; buttons are named as on that person's screen (`WORK_BUTTONS`, guard `help-examples.spec.ts`).

## After the daily limit commands still work (2026-12-25)
- Commands use no model and never counted, but the field was closed: a driver with five questions a day could not write an
  expense. The field stays open for `user_daily` and `company_monthly` (`commandsOnly`), voice stays off (it costs money).
  «Mashinam buzildi» reaches the office too, without advice. `role_off` still closes everything.

## Money: which way it went (2026-12-25)
- «Kamola 100 ming berib ketdi» opened an EXPENSE card («ketdi»). `GAVE_US` reads money that came to us as a debt payment;
  rule 0 stays: only a cashier gets the card, a driver is sent to the order page, others hear that a cashier receives.
- «№ 13 dan 408 ming click orqali tushdi» on a closed order with a debt is a debt payment; on an open order the AI still
  does not take it. «Qarzini hammasini to'ladi» = the whole debt, shown on the card.
- Without the word «qarz» the giver may be staff: «Bekzod 200 ming berdi» with an employee Bekzod gets no card, the answer names
  «To'lov qabul qilish» (`notFromCustomer`). Money from the owner goes to «Pul kiritish».

## «Birinchisini shoshilinch qil» (2026-12-25)
- `withListedOrder` turns «birinchisi / ikkinchisi» into the order in that ROW of the previous answer's table or list. Numbers
  inside prose do not count, a row with two numbers or a shorter list changes nothing: the AI asks. «Ikkinchi buyurtma» stays
  «№ 2» (`spokenOrderToDigits`), only the «-si» form points at the list.

## Order status without the model (2026-12-25)
- «№ 12 holati», «12-buyurtma qayerda», «№ 7 tayyormi» are answered from the database (`order-status-ask.ts`): instant, and
  they work after the daily limit or when the provider is down. Any wider question («nega kechikyapti») stays with the model;
  so does on-site washing (other stages). Money is shown to office roles only.
- `findAssistantSummary` subtracts `waivedAmount`: the AI used to call a forgiven sum a debt.
- «Sardorning buyurtmasi qayerda» works the same way for office roles when the name matches ONE customer (open orders, up to
  three; else the last one). A staff-like «Bekzod qayerda» (no order word) or two namesakes go to the model.
- «Mashinam buzildi», «shampun tugadi»: when the model fails, the «Idoraga xabar» card is still shown (`cardOnly`).
- «Kamolaning qarzi qancha» (`quick-asks.ts`): owner, cashier and operator only, one matching customer and no staff member of
  that name. Debt is `debtBalance` (closed orders); unpaid money on open orders is listed separately, never added to it.
- «Eslatmalarimni ko'rsat» lists the person's own reminders without the model; with a day («bugungi») it goes to the model.

## Negated commands (2026-12-25)
- «№ 12 ni shoshilinch qilma», «ertaga ko'chirma», «hisobot yuborma» opened a card for the forbidden thing: the rules look at
  the word stem. `noActionAnswer` (`negation.ts`) answers «hech narsa o'zgartirmadim» before any rule. A negation inside a message
  («Umidga ayt … yuvmasin», «izohiga yoz: …») is text, the command stays. Moving to «kecha» is refused the same way.

## Who the talk is about (2026-12-25)
- «Telefonini ber», «unga ayt» take the customer NAMED IN THE TEXT of the previous answer, links only if the text names nobody
  (`talkedAbout`): a debtor's link once gave a different person's phone. «Unga ayt» also finds the one staff member the answer
  names in full. Several customers named → «unga» is not guessed.
- `overview_stats` gives staff pay to the owner only.
- A driver or on-site washer asking «pul olishim kerakmi», «kimdan qancha pul olaman» gets the unpaid sums of their own deliveries
  and visits from the database (`isCollectAsk`): the model once said «shart emas» about an unpaid 204 000. «Qachon pul olaman»
  is about pay and stays with the model.

## Dialect and spoken spelling (2026-12-25)
- The model understands dialect; the model-free rules do not: «ertan soat uchda eslat» made a card for TODAY. `plainUzbek`
  (`common/utils/uz-dialect.util.ts`) turns common dialect words and verb forms into the literary form before the staff rules
  (message and history), and before the day/order rules of the customer AI. Add a word from a real failure, not from a dictionary,
  and only when it has no second meaning («kesin», «gal» are deliberately narrow or absent).
- The customer model gets the literary form as a note next to the original text; the stored message and the operator's comment
  keep the customer's own words.

## Undo directions (2026-12-25)
- Every card was confirmed on a database copy and compared with SQL. Two undo commands were missing: «№ 16 dan haydovchini olib
  tashla» (`release` on `assign_driver`: the order goes back to the queue; refused if somebody else holds it by then) and
  «hisobotni to'xtat» (only self-arriving reports). «Sardor eslatmasini o'chir» now offers only the reminders that name Sardor.
- After the order card is confirmed, «dushanba kuni soat 10 da» offers to move the time of the NEW order (`openedOrder`).
- «Ikkita palos»: the model returns «2 ta palos», which is not the employee's text and was dropped, so the item vanished from the
  order note. The rule-read item is used when the model's is rejected.
