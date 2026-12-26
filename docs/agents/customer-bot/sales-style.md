# Customer bot: how the AI sells

Applies to: `backend/src/modules/customer-bot-ai/customer-bot-ai-rules.ts`, `backend/src/modules/telegram-bot/customer-bot-ai-reply.service.ts`, `backend/src/modules/telegram-bot/telegram-customer-bot.service.ts`
Guard specs: `backend/src/modules/telegram-bot/button-hints.spec.ts`, `backend/src/modules/telegram-bot/ai-reply-render.spec.ts`, `backend/src/modules/customer-bot-ai/customer-bot-ai-rules.spec.ts`, `backend/src/modules/customer-bot-ai/price-list.spec.ts`, `backend/src/modules/telegram-bot/kabinet-links.spec.ts`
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

- Writing the address IS consent (`saysWhere`), spoken item names count («odeyal», «shtor» — `itemWords`). Before, «Sergeli 5-mavze,
  indinga» got «operator qo'ng'iroq qiladi» with no number asked: the order was lost. «Mayli» with no item named asks no number (`knownOrder`).

## Buttons are never silent (owner, 2026-12-26: «birdaniga tugmalar chiqib qolyapti, hech nima demay»)
- An order has TWO ways: write it in the chat or press «Buyurtma berish». The greeting and the first order button in a talk say both.
- The SERVER adds the sentence (`explainButtons`): only it knows which button is shown. After that the order button comes only with a
  new sum and one short line. The lines are stripped from the AI memory (`withoutButtonHints`), or the model repeats them.
- A phone question is answered with the number itself (`aiPhones`); «Aloqa» stays only if it holds more (`contactMore`).
- An unlinked customer who asks for his order or debt gets the number button and then the answer in the chat (`askPhone`).

## Found by talking to the real model as a picky customer (2026-12-26)
- «Operator bog'lanadi» to a customer with no number is false (`CALLS_YOU_RE`); «operatorimiz shu yerga yozib beradi» makes the intent
  `operator`, so the message really goes (`OPERATOR_WRITES_RE`). «Operatorga xabar berdik» is said once, not in every reply.
- An empty company field is never told as «kiritilmagan» (`NOT_FILLED`). The final-sum note depends on the unit (`finalSumNote`).
- «5 kg», «2 ta ko'rpa» give a sum by types, as sizes in m² do; a Russian reply names the service in Russian (`estimateNameIn`).
- AI down or over its budget: «Savolingiz operatorga yuborildi» plus the order button (`aiPassedOn`), not «keyinroq yozing».

## Rejected
- An order button under every reply with the same sentence — the customer stops reading it.
- Asking the number as soon as sizes are known — the customer is still asking about the price.
- Sending a guest to the Kabinet form to finish — he would type everything again.
