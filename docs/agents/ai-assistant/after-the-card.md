# After the card: result, memory, corrections

Applies to: `backend/src/modules/ai-assistant/actions/done-actions.ts`, `backend/src/modules/ai-assistant/actions/card-result.ts`, `backend/src/modules/ai-assistant/actions/assistant-action-use.service.ts`, `backend/src/entities/assistant-action-use.entity.ts`, `frontend/src/modules/ai-assistant/action-spoken.ts`, `frontend/src/modules/ai-assistant/card-text.ts`, `frontend/src/modules/ai-assistant/ask-history.ts`, `frontend/src/components/ai/AssistantActionCard.tsx`
Guard specs: `backend/src/modules/ai-assistant/actions/done-actions.spec.ts`, `frontend/src/modules/ai-assistant/action-spoken.spec.ts`, `backend/src/modules/ai-assistant/actions/assistant-money-actions.int.spec.ts` (run it yourself)
Last verified: 2026-12-30

Owner, 2026-12-30: after «Bajarish» the assistant did not know whether it was pressed, said «let me check», searched again and
sometimes corrected the wrong thing. It must behave like a person who has just done the job.

- **Every confirmed card is written down** (`assistant_action_uses.summary`, `doneSummaryUz`), not only money and orders. The
  prompt gets the last ones of this person as facts (`doneBlock`, 24 h), so they are known in another chat, by voice and in
  Telegram without a tool. A write error never turns a done action into a failed one (`remember`); a deleted reminder or watch is
  marked (`undone`).
- **The result is SAID** as its own message (`appendResult`, `actionSpoken`): what was done, plus «just say so» only for things
  that can be changed in the chat. A sent message or money gets no such promise. The message is not sent back as history
  (`result`): the card's state already carries it. «Check the card…» disappears once the card is settled (`answerText`).
- **«Rostdan bosdimmi?», «bajarildimi?»** — answered without the model from the card's state (`actionResultAnswer`); with no card
  in the talk, from the last written action. Another order number in the question → a normal status question.
- **A correction belongs to the card** (`cardInTalk`, `correctionOf`), confirmed or still waiting: «yo'q, soat 17 da», «haydovchini
  Rustamga almashtir». The DAY of the previous card is kept («Ertaga 16:00» → «Ertaga 17:00»); if «ertaga» was said on another
  day, nothing is guessed and the model asks. A bare «bekor qil» is not a rule: cancel the order or undo the last step?
- A waiting card travels in the history with its type and text (`about`). A corrected card closes the old one of the same order
  and type (`withReplacedCards`).
- **Live voice:** Google documents an `input` event but not its shape, so it is not sent. The APP reads the result aloud with the
  microphone closed (`tellTalk`), and the model gets it as `done_since_last_answer` with the next answer. Not heard live yet.
- Rejected: asking the model to remember from the chat (it did not), a tool call for every «done?» (slow, and it listed only money
  and orders).
