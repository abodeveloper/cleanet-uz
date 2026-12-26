# Customer bot: how the AI sells

Applies to: `backend/src/modules/customer-bot-ai/customer-bot-ai-rules.ts`, `backend/src/modules/telegram-bot/customer-bot-ai-reply.service.ts`, `backend/src/modules/telegram-bot/telegram-customer-bot.service.ts`
Guard specs: `backend/src/modules/customer-bot-ai/customer-bot-ai-rules.spec.ts`, `backend/src/modules/customer-bot-ai/price-list.spec.ts`, `backend/src/modules/telegram-bot/kabinet-links.spec.ts`
Last verified: 2026-12-26

Read before touching the tone of the AI or the way from a talk to an order. Facts and guards: [ai-guards](ai-guards.md),
[ai-sales-agent](ai-sales-agent.md); prices: [price-list](price-list.md).

## Tone (owner, 2026-12-26: «sotuvchilik hissi yo'q, shunchaki javob berib turadi»)
- Cause: the prompt was mostly bans and ended every reply with «nechta, qaysi turdan, o'lchami?» — a questionnaire.
- `salesStyleRules`: every reply = attention to what was said + ONE benefit in the customer's words (free pickup → «siz uydan
  chiqmaysiz») + one EASY offer with its reason («o'lchamini yozsangiz, summasini hisoblab beraman»).
- Hesitation: respect it, one memorable benefit, door left open. BANNED: false urgency, invented discounts, blaming competitors.
- A new customer's Kabinet welcome bonus (`welcomeGift`) is told once; its percent is not a discount (`bonusLimitAsDiscount`).

## Closing
- The order card opens only on consent: a price or «o'ylab ko'raman» message (`HESITATE_RE`) gets an answer, not a card.
- A guest (no linked number) who agrees: `guestOrder` → the bot asks ONLY for the number (`AI_ORDER_CONTACT`), and the card opens
  with everything he already wrote. Before, the AI asked «nechta?» again or sent him to an empty Kabinet form.
- The model's own lines about the number, address or card are cut there (`agreedLead`).
- A service the model left out of the card is taken from the customer's words only when the type is certain (`saidServiceIds`).

## Rejected
- Asking the number as soon as sizes are known — the customer is still asking about the price.
- Sending a guest to the Kabinet form to finish — he would type everything again.
