# Notifications — index

Applies to: `backend/src/modules/notifications/**`, `backend/src/common/outbox/**`, `backend/src/modules/platform-outbox/**`, `frontend/src/modules/notifications/**`
Guard specs: none (each file below lists its own)
Last verified: 2026-11-30

Order activity log, event delivery, topics, personal watch levels, message text and the
customer journey. Wording rules for any user-facing text are in the `cleanet-copy` skill
(`.claude/skills/cleanet-copy/SKILL.md`); this folder holds the mechanics. Decision
rationale: [ADR 0008](../../decisions/0008-leads-notifications.md) (sections A and F).

| File | Read when |
|---|---|
| [activity-log-and-outbox.md](activity-log-and-outbox.md) | Adding an `OrderActivityType` or an activity-log entry (migration + three screen updates), writing an outbox consumer or handler, a timed reminder, a message that did not arrive |
| [topics-and-watch-levels.md](topics-and-watch-levels.md) | Adding a notification type, topic or watch level; changing «Sozlamalar → Bildirishnomalar» or «Bildirishnomalarim» |
| [message-copy-and-journey.md](message-copy-and-journey.md) | Writing a message text or a router branch; any message that goes to the customer (bot or SMS) |

Neighbours: lead notifications (`forLead`, `order_request_*`) — [../leads/inbox-workspace.md](../leads/inbox-workspace.md);
customer SMS contract — [../eskiz-sms-rules.md](../eskiz-sms-rules.md).
