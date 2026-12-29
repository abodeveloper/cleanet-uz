# A command in any wording: `prepare_action`

Applies to: `backend/src/modules/ai-assistant/actions/action-form.ts`, `backend/src/modules/ai-assistant/ai-assistant.service.ts`, `backend/src/modules/ai-assistant/tools/assistant-tool-loop.ts`
Guard specs: `backend/src/modules/ai-assistant/actions/action-form.spec.ts`, `backend/src/modules/ai-assistant/ai-assistant-stream.spec.ts`
Last verified: 2026-12-29

## Any wording: `prepare_action` (owner 2026-12-29)

The owner: «vazifa bersam qila olmayman deyapti». Measured: 30 of 67 ordinary commands matched no phrase rule, went to
the tool loop WITHOUT any action, and the prompt told the model to say it could not. Now:

- The tool loop offers `prepare_action` (`actions/action-form.ts`) with the kinds open to this employee. The model only
  SPLITS the sentence: kind, order, person, when, text. `commandOf` checks every piece against the employee's own words
  (`grounded`; an order number and a name may also come from an earlier answer or a tool result; an amount and a time may
  not) and writes ONE template command, which goes through the same model-free path (`AssistantActionService.prepare` →
  `propose` / `proposeExplicit`). A card of another type than the kind is refused.
- Money kinds are NOT offered: neither the kind nor the amount of a money action comes from the model
  ([`actions-alerts.md`](actions-alerts.md) «Money actions»); the model shows how to type it.
- The text of a message, note, reminder or reason must be one UNBROKEN piece of the employee's sentence (`quoted`): with a
  plain word check «emas» could be dropped and the opposite sent.
- After a server question the question itself says which command goes on (`kindOfAsk`): the first sentence was read by the
  model, no rule knows it. Card answers and refusals are never cached (`acted`).
- A card or a server question → template text, the model's text is dropped. A refusal → its reason goes back to the
  model, which looks up the missing order or asks. Several jobs in one sentence → up to `MAX_ACTION_CARDS` cards.
- An action question that no rule reads goes to the tool loop first; the old plan path is the fallback.
- «Chiqim yoza olasanmi?» gets a template answer (`abilityOf`, `abilityAnswer`): yes with an example, money switched off,
  or no permission. With details it is a polite command (`politeCommand`).
- **A new action adds its kind to `RULES` in `action-form.ts`** and a full example to `action-form.spec.ts`, which proves
  that the template is read by the rules.
- Rejected: more phrases (added five times, still 45% missed); letting the model give ids, amounts or dates.
- Still not actions, the assistant says so and names the page: adding a customer or an employee, prices, salary, advance,
  bonus, penalty, discount, changing an address, closing an order.
- Real model run (owner's yes, 2026-12-29): 80 sentences, about $0.10, no false card. Reading the answers found six faults;
  a ban written only in the kind's description was ignored once («yangi mijoz qo'sh» opened an order), so `onlyCustomer`
  checks it on the server.
