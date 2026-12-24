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
