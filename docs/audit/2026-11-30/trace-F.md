# Trace F — leads-inbox.md + notifications.md

Every audit unit of `F-leads-notifications.md` exactly once. Targets are under `docs/agents/` unless stated; ADR = `docs/decisions/0008-leads-notifications.md` section. DROP = approved F-S*/F-R* removal.

Abbreviations: ALO = notifications/activity-log-and-outbox.md; TWL = notifications/topics-and-watch-levels.md; MCJ = notifications/message-copy-and-journey.md; RL = leads/request-lifecycle.md; PS = leads/people-and-stages.md; IW = leads/inbox-workspace.md; RM = leads/reports-and-marketing.md; MI = leads/meta-instagram.md.

| Unit ID | Source line | Target |
|---|---|---|
| N-1 | n:5-8 | ALO |
| N-2 | n:10-13 | ALO |
| N-3 | n:14-18 | ALO |
| N-4 | n:19-21 | ALO; why → ADR F |
| N-5 | n:22-23 | ALO |
| N-6 | n:24-26 | ALO |
| N-7 | n:28-31 | ALO |
| N-8 | n:33-34 | ALO (Guard specs header, F-R5) |
| N-9 | n:36-49 | ALO; incident list → ADR F |
| N-10 | n:51-54 | ALO (merged with N-9; Guard specs header, F-R5) |
| N-11 | n:56-72 | ALO |
| N-12 | n:75-77 | ALO |
| N-13 | n:78-80 | ALO |
| N-14 | n:81-83 | ALO |
| N-15 | n:84-85 | ALO |
| N-16 | n:87-91 | ALO (Guard specs header, F-R5) |
| N-17 | n:93-96 | TWL |
| N-18 | n:98-100 | TWL |
| N-19 | n:102-109 | TWL (F-S1: TYPE_ICON path rewritten to notification-icons.ts) |
| N-20 | n:111-115 | TWL (one line + cleanet-copy skill pointer, F-R1) |
| N-21 | n:117-121 | TWL (Guard specs header, F-R5) |
| N-22 | n:123-128 | ADR A |
| N-23 | n:130-134 | TWL |
| N-24 | n:136-141 | TWL (table matches ROLE_DEFAULTS) |
| N-25 | n:143-147 | TWL |
| N-26 | n:148-150 | TWL |
| N-27 | n:151-153 | TWL |
| N-28 | n:154-155 | TWL (UNVERIFIED ceiling order kept as flagged) |
| N-29 | n:156-161 | TWL; short-menu-name why → ADR A |
| N-30 | n:163-168 | TWL |
| N-31 | n:170-176 | ALO |
| N-32 | n:178-181 | ALO |
| N-33 | n:183-185 | ALO |
| N-34 | n:187-192 | ALO |
| N-35 | n:194-196 | ALO |
| N-36 | n:198-199 | ALO |
| N-37 | n:202-204 | ALO |
| N-38 | n:205-208 | ALO; "Ilgari…" why → ADR F |
| N-39 | n:209-211 | ALO |
| N-40 | n:212-213 | ALO |
| N-41 | n:214-222 | ALO; 2026-11-23 quote → ADR A |
| N-42 | n:224-225 | DROP (F-S2) |
| N-43 | n:227-231 | MCJ |
| N-44 | n:233-238 | MCJ |
| N-45 | n:239-242 | MCJ (rule kept short; wording in cleanet-copy skill, F-R1) |
| N-46 | n:243-248 | MCJ |
| N-47 | n:249-252 | MCJ (notification-actor.ts helpers kept; F-R1) |
| N-48 | n:253-256 | MCJ (F-R1) |
| N-49 | n:257 | MCJ (F-R1) |
| N-50 | n:258-267 | MCJ; incident → ADR F |
| N-51 | n:268-270 | MCJ (one line, F-R1) |
| N-52 | n:271-275 | MCJ |
| N-53 | n:276-284 | MCJ |
| N-54 | n:285-286 | MCJ |
| N-55 | n:287-292 | MCJ (F-R1) |
| N-56 | n:293-295 | MCJ |
| N-57 | n:297-307 | MCJ |
| N-58 | n:309-313 | MCJ |
| N-59 | n:315-320 | MCJ |
| N-60 | n:321-337 | MCJ |
| N-61 | n:338-345 | MCJ |
| N-62 | n:346-351 | MCJ |
| N-63 | n:353-354 | MCJ |
| N-64 | n:355-359 | MCJ |
| N-65 | n:360-361 | MCJ (F-S3: rewritten to customer-sms.ts templates + eskiz-sms-rules.md link) |
| N-66 | n:364-367 | MCJ |
| N-67 | n:369-375 | MCJ (Guard specs header, F-R5) |
| L-1 | l:5-11 | ADR B; short in RL |
| L-2 | l:12-13 | RL |
| L-3 | l:14-18 | RL; why → ADR B |
| L-4 | l:19-22 | RL (customer text as «№ N», F-S13) |
| L-5 | l:23-30 | RL; why → ADR B |
| L-6 | l:31-32 | RL |
| L-7 | l:33-34 | RL |
| L-8 | l:35-36 | RL |
| L-9 | l:37-42 | RL |
| L-10 | l:43-45 | DROP (F-S4; superseded by INBOX_VIEWS in IW) |
| L-11 | l:46 | RL |
| L-12 | l:47-49 | RL |
| L-13 | l:50-54 | DROP (F-R2) |
| L-14 | l:55-58 | RL; why → ADR B |
| L-15 | l:59-60 | DROP (F-R2) |
| L-16 | l:61-63 | RL |
| L-17 | l:64 | DROP (F-R3, F-S13; same message as L-4 / N-61) |
| L-18 | l:65-68 | IW |
| L-19 | l:69-70 | DROP (F-R3; covered by forLead in IW) |
| L-20 | l:71-72 | RL |
| L-21 | l:73-80 | RL; why → ADR B |
| L-22 | l:81-93 | RL |
| L-23 | l:95-107 | PS |
| L-24 | l:108-111 | ADR C; one line in PS |
| L-25 | l:112-114 | IW |
| L-26 | l:115-118 | IW (merged with L-49, F-R4) |
| L-27 | l:122-132 | RL |
| L-28 | l:133-141 | RL |
| L-29 | l:142-143 | DROP (F-S14) |
| L-30 | l:147-159 | RL (F-S12: link → docs/legacy/lead-marketing-context.md) |
| L-31 | l:160-166 | RL; why → ADR C |
| L-32 | l:167-169 | RL |
| L-33 | l:170-176 | RL; why → ADR B |
| L-34 | l:180-192 | PS; history → ADR C |
| L-35 | l:193-198 | PS |
| L-36 | l:199-203 | PS |
| L-37 | l:204-207 | RL |
| L-38 | l:208-223 | RL |
| L-39 | l:224-227 | PS |
| L-40 | l:228-234 | RM (F-S5: rewritten to «Natijalar» / lead-funnel endpoint) |
| L-41 | l:235-238 | IW (F-S6: full group incl. «E'lonlar», «SMS xabarnoma») |
| L-42 | l:239-267 | RM |
| L-43 | l:268-279 | RM (F-R6: no duplicate in ai-assistant.md) |
| L-44 | l:280-291 | RM |
| L-45 | l:292-298 | IW |
| L-46 | l:299-315 | IW |
| L-47 | l:316-324 | IW |
| L-48 | l:325-339 | IW (merged with L-79, F-R4) |
| L-49 | l:340-346 | IW (merged with L-26, F-R4) |
| L-50 | l:348-356 | ADR D; reverse rule in IW |
| L-51 | l:357-363 | IW |
| L-52 | l:364-374 | IW (F-S7: merged into L-46; removed tabs noted) |
| L-53 | l:375-382 | IW |
| L-54 | l:383-384 | DROP (F-R2) |
| L-55 | l:385-394 | IW; removed hot/warm/cold → ADR D |
| L-56 | l:395-399 | IW (one line, F-R2) |
| L-57 | l:400-418 | IW |
| L-58 | l:419-435 | IW |
| L-59 | l:436-454 | IW (F-S8: «Ro'yxat | Bosqichlar | Jamoa») |
| L-60 | l:455-468 | IW |
| L-61 | l:470-505 | RL; stage steps and board → IW; «Sotuvga aylanish» removal and WhatsApp form rule → RM; reverted first-contact → ADR D |
| L-62 | l:507-542 | RM; side panel and composer → IW; OpenRequestLine → PS |
| L-63 | l:521-527 | DROP (F-S9) |
| L-64 | l:537-539 | DROP (F-S10) |
| L-65 | l:544-570 | RM (F-S11: Direct covered by referral path) |
| L-66 | l:572-592 | RM; scope decisions → ADR E |
| L-67 | l:594-598 | RM (not read by reports as of 2026-11-30) |
| L-68 | l:601-607 | MI |
| L-69 | l:608-612 | MI |
| L-70 | l:613-617 | MI |
| L-71 | l:618-623 | MI |
| L-72 | l:624-632 | MI |
| L-73 | l:633-639 | MI (mid unique index verified) |
| L-74 | l:640-645 | MI; why → ADR E |
| L-75 | l:646-649 | MI |
| L-76 | l:650-656 | MI |
| L-77 | l:657-659 | MI |
| L-78 | l:660-670 | MI |
| L-79 | l:671-677 | MI (merged with L-48, F-R4) |
| L-80 | l:678-685 | MI |
| L-81 | l:686-693 | MI |
| L-82 | l:694-698 | MI; why → ADR E |
| L-83 | l:699-708 | MI |
| L-84 | l:709-710 | MI (Guard specs header) |
