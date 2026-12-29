# Voice talk («Suhbat») — live conversation with the assistant

Applies to: `backend/src/modules/ai-assistant/talk/**`, `backend/src/entities/ai-talk-session.entity.ts`, `frontend/src/modules/ai-assistant/talk/**`, `frontend/src/stores/assistant-talk-store.ts`, `frontend/src/components/ai/AssistantTalkBar.tsx`, `frontend/src/components/ai/AssistantTalkPill.tsx`, `frontend/src/components/ai/AssistantTalkStage.tsx`, `frontend/src/components/ai/AssistantTalkLog.tsx`, `frontend/src/components/ai/TalkSphere.tsx`, `frontend/src/components/ai/TalkSoundBlocked.tsx`
Guard specs: `backend/src/modules/ai-assistant/talk/talk-rules.spec.ts`, `backend/src/modules/ai-assistant/talk/assistant-talk.int.spec.ts` (run it yourself), `frontend/src/modules/ai-assistant/talk/talk-events.spec.ts`, `frontend/src/modules/ai-assistant/talk/lead-number.spec.ts`, `frontend/src/modules/ai-assistant/talk/step-talk.spec.ts`
Last verified: 2026-12-27

Why Gemini Live and not the alternatives:
[ADR 0005](../../decisions/0005-ai-assistant.md#live-voice-talk-gemini-live-is-only-the-voice).

## Who does what

- The live model (`TALK_MODEL`) is ONLY the voice. Its single tool `ask_cleanet` (`TALK_TOOL`)
  is the normal chat question: the browser calls `send()` in `AiAssistantWidget`, so it goes
  through `ask/stream` with the employee's own token. Numbers, permissions, action cards,
  question limits and history therefore have one implementation.
- Audio goes browser ↔ Google directly (WebRTC, `TalkConnection`); no SDK and no media server.
  Our server opens the interaction and hands out a short token (`TALK_TOKEN_SECONDS`).
- Google sends its events on a data channel that GOOGLE opens (`ondatachannel`), not on ours.
- Every `function_call` gets exactly ONE `function_result`, also when the person interrupts,
  the limit is reached or the chat is closed; otherwise the model waits forever.
- An interrupted question must not stay UNANSWERED in the history: the model then answers it
  instead of the new one (4 of 4 real runs, 2026-12-24). `historyOf` puts `STOPPED_NOTE` there;
  the same rule covers «To'xtatish» in the text chat.
- The connection lives in `assistant-talk-store`, outside React: closing the panel or changing
  page does not end the talk. The open chat registers itself with `bindTalkChat`.
- **An answer is never dropped** (2026-12-25): while the data loads the link may blink; `TalkConnection.send`
  keeps a `function_result` until the channel is open again. It used to vanish and the model waited forever.
- **A dead link is noticed in 4 s** (`DISCONNECTED_MS`): the browser says `failed` only after about half a
  minute and the screen kept saying «Tinglayapman». Reconnect waits grow (`RECONNECT_WAITS`): a move from
  Wi-Fi to mobile data takes seconds.
- Blocked sound shows «Ovozni yoqish» (`TalkSoundBlocked`); the screen stays on during a talk (wake lock).
- An order number said in words becomes «№ 12» twice: the live model is told to, and the server does it for
  every question (`spokenOrderToDigits`). «Birinchi buyurtmasi» is left alone: that is a position.
- **A new order always goes in one fixed form** (`NEW_ORDER_LEAD`, 2026-12-27): «Yangi buyurtma och: name, phone,
  address, items, time». The live model used to reword the request every time and the command was not
  recognised. Only new orders: other actions keep the person's own words, a template would change their meaning.
  The form is tested up to the card; whether the live model obeys was NOT checked with a real voice — if it
  does not, the layers in `actions-alerts.md` «Not recognised» catch it.
- **Written «Tsex», spoken «sex»** (owner 2026-12-29: the voice said «teks»). Only text that goes to a voice changes:
  `spokenUzbek` on the server (`/speak`, talk seed), `sayTsex` in the browser (tool results); the transcript and the question
  come back through `writeTsex`. The instruction names the pronunciation too. Not heard on a real voice yet.
- Thinking level is `minimal`: `low` answered in about 11 s, `minimal` in 3–4 s.

## Fallback chain (2026-12-25)

Google Live can be closed: on the free tier the WHOLE project gets 20 talks a day. `StepTalk` then runs speech →
text → assistant → voice in the same screen. It emits Google's own events, so the store and the screen are the
same; `engine: 'steps'` only adds the hint and «To'xtatib, yana gapirish».

- `status` returns `live`, `steps` and `busyUntil`. After a 429 the key is paused until the time Google named
  (`talkQuota`); pressing again does not call Google.
- Falls back on `TALK_BUSY`, `TALK_UNAVAILABLE`, `TALK_NOT_CONFIGURED` and a failed connection; NOT when the
  person's minutes or the AI limit are used up.
- `createVad` adapts to steady workshop noise. Only the first conclusion is spoken (`stepSpeech`).
- Slower than live: about 25 s per question on the free Gemini keys (measured once), against 3-4 s.
- Rejected: speaking the answer while it is still being written: the tool loop may discard a draft, and a wrong
  number said aloud cannot be taken back.

## Screen (owner, 2026-12-24)

- The first look (a plain bar under the chat) was rejected the same day as «juda sodda». Picked
  from three drawings: the green sphere of the login page on a light ground (`AiCore`,
  `.talk-surface`); in dark mode the same screen on deep green.
- `AssistantTalkStage` is the talk screen: `TalkSphere` moves with the REAL loudness (rings =
  the person, rays = Cleanet), the state is always a WORD (`useTalkLabel`). Until the first
  words the sphere is big; then it moves to the top and the conversation runs below it
  (`AssistantTalkLog`, owner 2026-12-25): the person on the right in green, Cleanet on the left in white.
  Before, one caption line showed both speakers alike, cut at two lines, above the answer to an OLDER question.
- The log shows what the assistant was ASKED (the wording of the live model), so a misheard request is seen at once.
  Words not yet in the history come from `pendingLine`; a turn that called the assistant is already there.
- Google sends no interim text (checked on real talks 2026-12-24): while the person speaks there are only dots.
- The log keeps the last QUESTION in view, not the bottom: following the bottom of a long answer
  hid its main number and the confirmation button. Scrolling by hand is respected until the next words.
- «Chat» opens the written chat with `AssistantTalkBar` below it: there the messages from before the talk are.
- Chat closed: `AssistantTalkPill` floats over any page and the talk goes on.
- The talk is an EXTRA, so the empty chat never advertises it (owner, 2026-12-24). A start screen
  with the sphere, «Ovozda gaplashamizmi?» and a big green button was live for a day and
  rejected. The only entry is the quiet «Suhbat» button in the typing field; the word stays
  because the icon alone is mistaken for the dictation microphone. Green there is for «send».
- A number is shown big only when the first sentence has exactly ONE bold number (`leadNumber`);
  with two the screen would have to guess which one matters.
- A confirmation card comes first in the answer card, so its button is visible on a phone.
- Money and order actions are confirmed only by the button on the screen, never by voice.
- The talk ends by itself: day minutes used up, `IDLE_MS` of silence, sign-out, page closed.

## Time and money

- `companies.ai_talk_minutes` (super admin, company page → AI limits) = minutes per person per
  day. 0 = off and is the default: a merge must not switch a paid feature on for everyone.
- Time is measured by the SERVER clock (`ai_talk_sessions`, a beat every `TALK_BEAT_SECONDS`).
  Tokens are reported by the browser (Google gives them only there), so the price is clamped by
  time from both sides (`talkCostUsd`).
- Every way of closing goes through `settle()`; the cost is written with `recordTalk` to
  `ai_usage_days` (`questions = 0`), so the monthly $ and the 80/100% notices see it.
- The server CANNOT cut a connected talk: `DELETE` of the interaction and a second connection
  were both tried on 2026-12-24 and do not stop it. A normal browser stops when a beat answers
  `ended`; a modified one cannot reconnect (short token) and Google drops a connection within
  60 minutes.
- Request limits are per IP and a whole workshop shares one IP: keep the beat limit high.
- Key: the Gemini key of the same source as the chat (`LlmConfig.talk`); none = voice off, no
  silent fallback. Google's FREE tier allows 20 talks a day for the whole project and uses the
  content to improve its products: production needs a key with billing enabled.

## Not verified

Reconnect after a real network change, Safari and iOS, workshop noise, more than two people talking at once.

## Microphone dictation (2026-12-25)
- Owner: the microphone typed fillers and self-corrections word for word, while the live talk understood the meaning. Staff
  dictation now sends `dictationPrompt` in the SAME Gemini request: final version of a self-correction, digits, trade words, staff
  names; never a changed number, day or negation. The person still sees the text before sending. Azure ignores it (no prompt).
- Customer voice messages stay word for word: the operator must see what the customer really said.
- Gemini 3 transcription runs with `thinkingLevel: 'low'` (default thinking took ~19 s for 3 s of speech; `gemini-3.1-flash-lite`
  answered in ~1 s). The free Google tier allows 20 requests a day per model for the whole platform; then fallback models answer.
