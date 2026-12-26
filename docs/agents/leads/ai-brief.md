# AI brief: order draft and short summary for the operator

Applies to: `backend/src/modules/customer-bot-ai/lead-brief-rules.ts`, `backend/src/modules/telegram-bot/lead-brief.service.ts`, `frontend/src/components/order-requests/LeadSummary.tsx`
Guard specs: `backend/src/modules/customer-bot-ai/lead-brief-rules.spec.ts`, `backend/src/modules/telegram-bot/lead-brief.int.spec.ts`
Last verified: 2026-12-26

Read before changing what the AI reads from a chat for staff, how «Nima xohlaydi» fills itself, or the summary above the chat.

Owner, 2026-12-26: the operator should not read a long chat to open an order. One model call gives BOTH the draft and the
summary (two calls would double the cost). Nothing is sent to the customer; the operator confirms the order.

- **When** (`LeadBriefService.refresh`, `POST /order-requests/:id/ai-brief`): the operator OPENS the lead and there is a
  message newer than `ai_brief.covers`; not more often than `BRIEF_MIN_GAP_MS`; one run per lead at a time; only a company
  with the customer AI on (bot or Instagram), inside the monthly AI budget. Rejected: on every message — most chats are
  answered by the AI and nobody opens them.
- **The model proposes, the code checks** (`judgeBrief`): the item is named by the customer (Russian text: the model maps the
  name), the count and sizes are in his words, the address is a piece of his text. What is not grounded is dropped silently.
  The type of a rug is not saved: the customer did not say it.
- **The day and hour are found by the server, not the model** (`agreedDay`): the last named day counted from the date of THAT
  message; an operator's offer counts only after the customer's «ha / xo'p». Stored as `preferred_on` / `preferred_time`, above
  `preferred_when`, which is relative to the day the lead was opened («ertaga» written three days later looked past).
- **Written into the lead's own empty fields** (`briefPatch`), so «Nima xohlaydi» and the order window fill with no second
  place. The customer's form and staff edits win; the AI updates only what it wrote itself (`filled`). The block says
  «AI yozishmadan yig'di, tekshirib oling».
- **Checked with the real model, 2026-12-26** (DeepInfra, about $0.001 per call), what the code adds because of it:
  sizes the model leaves out are taken from the text when there is one m² item (`addSaidSizes`); pieces of a per-kilogram
  service go to `pieces` (`count` there is kilograms); «kelishildi» needs a human offer and a human «ha» (`hasAgreement`).
- **No «ertaga» in a stored summary** (`withRealDay`): it means another day tomorrow, so a date is written; if the model's day
  differs from the server's («indinga» written as «ertaga») the line is dropped.
- Summary: three short lines (asked, agreed, not clear), only from `BRIEF_SUMMARY_MIN` messages; a line with a number that is
  not in the chat is dropped. One line on a phone, opens on tap. Internal notes are NOT given to the AI.
