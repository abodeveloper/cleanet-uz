# Trace E — customer bot / cabinet / SMS

Every audit unit of `E-customer-sms.md` exactly once. Source = frozen snapshot `source/<file>:line`.

| Unit ID | Source line | Target |
|---|---|---|
| B1 | customer-bot.md:7 | docs/agents/customer-bot/runtime-and-copy.md (+ ADR: Bot split) |
| B2 | customer-bot.md:31 | docs/agents/customer-bot/runtime-and-copy.md |
| B3 | customer-bot.md:35 | docs/agents/customer-bot/runtime-and-copy.md |
| B4 | customer-bot.md:44 | docs/agents/customer-bot/runtime-and-copy.md |
| B5 | customer-bot.md:50 | docs/agents/customer-bot/profile-content.md (+ ADR: Bot profile and webhook) |
| B6 | customer-bot.md:65 | docs/agents/customer-bot/runtime-and-copy.md (+ ADR: Bot profile and webhook) |
| B7 | customer-bot.md:75 | docs/agents/customer-bot/runtime-and-copy.md (+ ADR: Restrained bot look) |
| B8 | customer-bot.md:85 | docs/agents/customer-bot/runtime-and-copy.md |
| B9 | customer-bot.md:95 | docs/agents/customer-bot/runtime-and-copy.md |
| B10 | customer-bot.md:109 | docs/agents/customer-bot/runtime-and-copy.md |
| B11 | customer-bot.md:117 | docs/agents/customer-bot/runtime-and-copy.md (+ ADR: Restrained bot look) |
| B12 | customer-bot.md:124 | REMOVED (approved E-S17; migration-export rule already lives in .claude/rules/migrations.md — redundant) |
| B13 | customer-bot.md:129 | docs/agents/customer-bot/runtime-and-copy.md |
| B14 | customer-bot.md:134 | docs/agents/customer-bot/runtime-and-copy.md |
| B15 | customer-bot.md:142 | docs/agents/customer-bot/runtime-and-copy.md |
| B16 | customer-bot.md:151 | docs/agents/customer-bot/rating-quality.md |
| B17 | customer-bot.md:158 | docs/agents/customer-bot/rating-quality.md (+ ADR: Rating, complaint and quality call are one job) |
| B18 | customer-bot.md:176 | docs/agents/customer-bot/rating-quality.md |
| B19 | customer-bot.md:183 | docs/agents/customer-bot/rating-quality.md |
| B20 | customer-bot.md:193 | docs/agents/customer-bot/rating-quality.md |
| B21 | customer-bot.md:196 | docs/agents/customer-bot/rating-quality.md |
| B22 | customer-bot.md:200 | docs/agents/customer-bot/rating-quality.md |
| B23 | customer-bot.md:205 | docs/agents/customer-bot/rating-quality.md |
| B24 | customer-bot.md:209 | docs/agents/customer-bot/rating-quality.md |
| B25 | customer-bot.md:211 | MERGED into B23 (approved E-R1) -> docs/agents/customer-bot/rating-quality.md |
| B26 | customer-bot.md:215 | docs/agents/customer-bot/rating-quality.md (+ ADR: Rating, complaint and quality call are one job) |
| B27 | customer-bot.md:223 | docs/agents/customer-bot/rating-quality.md |
| B28 | customer-bot.md:225 | docs/agents/customer-bot/rating-quality.md |
| B29 | customer-bot.md:237 | docs/agents/customer-bot/rating-quality.md |
| B30 | customer-bot.md:239 | docs/agents/customer-bot/rating-quality.md |
| B31 | customer-bot.md:248 | docs/agents/customer-bot/rating-quality.md (+ ADR: Rating, complaint and quality call are one job) |
| B32 | customer-bot.md:263 | docs/agents/customer-bot/payments-balance.md |
| B33 | customer-bot.md:268 | docs/agents/customer-bot/payments-balance.md |
| B34 | customer-bot.md:276 | docs/agents/customer-bot/payments-balance.md (+ ADR: One payment request) |
| B35 | customer-bot.md:283 | docs/agents/customer-bot/payments-balance.md (+ ADR: One payment request) |
| B36 | customer-bot.md:302 | docs/agents/customer-bot/payments-balance.md (+ ADR: One payment request) |
| B37 | customer-bot.md:320 | docs/agents/customer-bot/profile-content.md (+ ADR: Portfolio not from order photos) |
| B38 | customer-bot.md:332 | docs/agents/customer-bot/profile-content.md (STALE rewritten, approved E-S3: «Ishlarimiz» is NOT in the menu) |
| B39 | customer-bot.md:328,336 | docs/agents/customer-bot/profile-content.md |
| B40 | customer-bot.md:343 | docs/agents/customer-bot/payments-balance.md (+ ADR: One payment request) |
| B41 | customer-bot.md:356 | docs/agents/customer-bot/payments-balance.md (+ ADR: One payment request) |
| B42 | customer-bot.md:370 | docs/agents/customer-bot/payments-balance.md |
| B43 | customer-bot.md:374 | docs/agents/customer-bot/profile-content.md |
| B44 | customer-bot.md:386 | docs/agents/customer-bot/profile-content.md |
| B45 | customer-bot.md:391 | docs/agents/customer-bot/profile-content.md (+ ADR: Portfolio not from order photos) |
| B46 | customer-bot.md:397 | docs/agents/customer-bot/profile-content.md |
| B47 | customer-bot.md:401 | docs/agents/customer-bot/profile-content.md |
| B48 | customer-bot.md:406 | docs/agents/customer-bot/profile-content.md (+ ADR: Portfolio not from order photos) |
| B49 | customer-bot.md:415 | REMOVED (approved E-R2: file name is visible in code; mobile paused) |
| B50 | customer-bot.md:417 | REMOVED as duplicate (approved E-R3); one copy kept -> docs/agents/customer-cabinet/screens-and-announcements.md («Aloqa») |
| B51 | customer-bot.md:431 | docs/agents/customer-bot/ai-guards.md (STALE rewritten, approved E-S9) |
| B52 | customer-bot.md:436 | docs/agents/customer-bot/ai-guards.md (+ ADR: Customer AI) |
| B53 | customer-bot.md:458 | docs/agents/customer-bot/ai-guards.md |
| B54 | customer-bot.md:473 | docs/agents/customer-bot/ai-guards.md |
| B55 | customer-bot.md:479 | docs/agents/customer-bot/ai-guards.md |
| B56 | customer-bot.md:481 | docs/agents/customer-bot/ai-guards.md |
| B57 | customer-bot.md:486 | docs/agents/customer-bot/ai-guards.md |
| B58 | customer-bot.md:492 | docs/agents/customer-bot/ai-guards.md |
| B59 | customer-bot.md:506 | docs/agents/customer-bot/ai-guards.md |
| B60 | customer-bot.md:512 | docs/agents/customer-bot/ai-guards.md |
| B61 | customer-bot.md:534 | docs/agents/customer-bot/ai-guards.md (+ ADR: Customer AI) |
| B62 | customer-bot.md:548 | docs/agents/customer-bot/ai-guards.md |
| B63 | customer-bot.md:553 | docs/agents/customer-bot/ai-guards.md |
| B64 | customer-bot.md:564 | docs/agents/customer-bot/ai-guards.md (+ ADR: Customer AI) |
| B65 | customer-bot.md:568 | docs/agents/customer-bot/ai-guards.md |
| B66 | customer-bot.md:573 | REMOVED (approved E-S10: temporary production-testing note, unverifiable) |
| B67 | customer-bot.md:578 | docs/agents/customer-bot/ai-sales-agent.md |
| B68 | customer-bot.md:583 | docs/agents/customer-bot/ai-sales-agent.md (+ ADR: Customer AI) |
| B69 | customer-bot.md:590 | docs/agents/customer-bot/ai-sales-agent.md |
| B70 | customer-bot.md:596 | docs/agents/customer-bot/ai-sales-agent.md |
| B71 | customer-bot.md:601 | docs/agents/customer-bot/ai-sales-agent.md (+ ADR: Customer AI) |
| B72 | customer-bot.md:610 | docs/agents/customer-bot/ai-guards.md |
| B73 | customer-bot.md:621 | docs/agents/customer-bot/ai-sales-agent.md |
| B74 | customer-bot.md:626 | docs/agents/customer-bot/ai-sales-agent.md |
| B75 | customer-bot.md:635 | docs/agents/customer-bot/ai-sales-agent.md |
| B76 | customer-bot.md:639 | docs/agents/customer-bot/ai-guards.md |
| B77 | customer-bot.md:642 | docs/agents/customer-bot/ai-guards.md |
| B78 | customer-bot.md:654 | docs/agents/customer-bot/ai-sales-agent.md |
| B79 | customer-bot.md:661 | MERGED into B53 (approved E-R4) -> docs/agents/customer-bot/ai-guards.md |
| B80 | customer-bot.md:663 | docs/agents/customer-bot/ai-guards.md |
| B81 | customer-bot.md:665 | docs/agents/customer-bot/ai-sales-agent.md (+ ADR: Customer AI) |
| B82 | customer-bot.md:673 | docs/agents/customer-bot/ai-guards.md |
| B83 | customer-bot.md:678 | docs/agents/customer-bot/ai-guards.md |
| B84 | customer-bot.md:680 | MERGED into B53 (approved E-R4) -> docs/agents/customer-bot/ai-guards.md |
| B85 | customer-bot.md:669-end | docs/agents/customer-bot/ai-guards.md (Guard specs header) |
| C1 | customer-cabinet.md:5 | docs/agents/customer-cabinet/auth-and-access.md (STALE intro rewritten, approved E-S6/E-S8; tab list now «Profil») |
| C2 | customer-cabinet.md:13 | docs/agents/customer-cabinet/auth-and-access.md |
| C3 | customer-cabinet.md:16 | docs/agents/customer-cabinet/auth-and-access.md |
| C4 | customer-bot.md→cab.:21 | docs/agents/customer-cabinet/auth-and-access.md (STALE rewritten, approved E-S1: allow-list lives in the guard) |
| C5 | customer-cabinet.md:~34 | docs/agents/customer-cabinet/auth-and-access.md (kept: frontend `NotLinked` still implements the old-server wall; verified in `CustomerAppPage.tsx`) |
| C6 | customer-cabinet.md:40 | docs/agents/customer-cabinet/auth-and-access.md |
| C7 | customer-cabinet.md:46 | docs/agents/customer-cabinet/auth-and-access.md |
| C8 | customer-cabinet.md:58 | docs/agents/customer-cabinet/auth-and-access.md |
| C9 | customer-cabinet.md:67 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C10 | customer-cabinet.md:77 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C11 | customer-cabinet.md:81 | docs/agents/customer-cabinet/screens-and-announcements.md (+ ADR: Cabinet visual direction) |
| C12 | customer-cabinet.md:106 | docs/agents/customer-cabinet/screens-and-announcements.md (+ ADR: Cabinet visual direction) |
| C13 | customer-cabinet.md:112 | docs/agents/customer-cabinet/screens-and-announcements.md (STALE rewritten, approved E-S7: «yangi jadvalsiz» removed; + ADR: Cabinet visual direction) |
| C14 | customer-cabinet.md:~125 | docs/agents/customer-cabinet/screens-and-announcements.md (Languages; STALE rewritten, approved E-S5/E-S6: five languages) |
| C15 | customer-cabinet.md:151 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C16 | customer-cabinet.md:~160 | docs/agents/customer-bot/profile-content.md (Bot avatar) |
| C17 | customer-cabinet.md:170 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C18 | customer-cabinet.md:190 | docs/agents/customer-cabinet/screens-and-announcements.md (STALE rewritten, approved E-S5: five languages) |
| C19 | customer-cabinet.md:190-201 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C20 | customer-cabinet.md:202 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C21 | customer-cabinet.md:204 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C22 | customer-cabinet.md:212 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C23 | customer-cabinet.md:218 | docs/agents/customer-cabinet/screens-and-announcements.md (ca-preview line removed, approved E-S11) |
| C24 | customer-cabinet.md:240 | docs/agents/customer-cabinet/screens-and-announcements.md («Aloqa»; + ADR: Cabinet visual direction; merged with B50 per E-R3) |
| C25 | customer-cabinet.md:243 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C26 | customer-cabinet.md:252 | docs/agents/customer-cabinet/family-profile.md |
| C27 | customer-cabinet.md:~259 | docs/agents/customer-cabinet/family-profile.md (STALE rewritten, approved E-S4) |
| C28 | customer-cabinet.md:292 | docs/agents/customer-cabinet/family-profile.md |
| C29 | customer-cabinet.md:305 | docs/agents/customer-cabinet/family-profile.md |
| C30 | customer-cabinet.md:315 | docs/agents/customer-cabinet/auth-and-access.md (+ ADR: Cabinet visual direction) |
| C31 | customer-cabinet.md:317 | docs/agents/customer-cabinet/auth-and-access.md |
| C32 | customer-cabinet.md:321 | docs/agents/customer-cabinet/auth-and-access.md (Guard specs header) |
| C33 | customer-cabinet.md:328 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C34 | customer-cabinet.md:340 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C35 | customer-cabinet.md:349 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C36 | customer-cabinet.md:362 | docs/agents/customer-cabinet/screens-and-announcements.md |
| C37 | customer-cabinet.md:372 | docs/agents/customer-cabinet/screens-and-announcements.md (Not built; flagged UNVERIFIED) |
| S1 | sms-kabinet-web.md:7 | REMOVED (approved E-R5: duplicate of the Eskiz contract file) |
| S2 | sms-kabinet-web.md:~15 | REMOVED (approved E-R5: duplicate of the Eskiz contract file) |
| S3 | sms-kabinet-web.md:~31 | docs/agents/sms/customer-sms.md |
| S4 | sms-kabinet-web.md:34 | docs/agents/sms/customer-sms.md (merged with S13, approved E-R7) |
| S5 | sms-kabinet-web.md:37 | docs/agents/sms/customer-sms.md |
| S6 | sms-kabinet-web.md:62 | docs/agents/sms/customer-sms.md |
| S7 | sms-kabinet-web.md:79 | docs/agents/sms/customer-sms.md (+ ADR: Kabinet in a browser) |
| S8 | sms-kabinet-web.md:88 | docs/agents/sms/customer-sms.md |
| S9 | sms-kabinet-web.md:92 | docs/agents/sms/customer-sms.md (approved E-S14: active temporary fallback, open debt, log text mismatch noted) |
| S10 | sms-kabinet-web.md:97 | docs/agents/sms/customer-sms.md |
| S11 | sms-kabinet-web.md:104 | docs/agents/sms/customer-sms.md (merged with S17, approved E-R8) |
| S12 | sms-kabinet-web.md:108 | docs/agents/sms/customer-sms.md |
| S13 | sms-kabinet-web.md:113 | MERGED into S4 (approved E-R7) -> docs/agents/sms/customer-sms.md |
| S14 | sms-kabinet-web.md:115 | docs/agents/sms/customer-sms.md |
| S15 | sms-kabinet-web.md:123 | REMOVED (approved E-S12: outdated test-account status, unverifiable) |
| S16 | sms-kabinet-web.md:129 | docs/agents/sms/kabinet-web-login.md |
| S17 | sms-kabinet-web.md:139 | MERGED into S11 (approved E-R8) -> docs/agents/sms/customer-sms.md |
| S18 | sms-kabinet-web.md:142 | docs/agents/sms/kabinet-web-login.md (+ ADR: Kabinet in a browser) |
| S19 | sms-kabinet-web.md:161 | docs/agents/sms/kabinet-web-login.md |
| S20 | sms-kabinet-web.md:165 | docs/agents/sms/kabinet-web-login.md |
| S21 | sms-kabinet-web.md:174 | docs/agents/sms/kabinet-web-login.md |
| S22 | sms-kabinet-web.md:182 | docs/agents/sms/kabinet-web-login.md |
| S23 | sms-kabinet-web.md:188 | docs/agents/customer-cabinet/screens-and-announcements.md (brand color on first open; + ADR: Cabinet visual direction) |
| S24 | sms-kabinet-web.md:194 | docs/agents/sms/kabinet-web-login.md |
| S25 | sms-kabinet-web.md:204 | docs/agents/sms/kabinet-web-login.md (+ ADR: Cabinet visual direction) |
| S26 | sms-kabinet-web.md:209 | docs/agents/sms/kabinet-web-login.md (+ ADR: Kabinet in a browser) |
| S27 | sms-kabinet-web.md:216 | docs/agents/sms/kabinet-web-login.md |
| S28 | sms-kabinet-web.md:222 | docs/agents/customer-cabinet/family-profile.md |
| S29 | sms-kabinet-web.md:231 | docs/agents/sms/kabinet-web-login.md |
| S30 | sms-kabinet-web.md:235 | docs/agents/sms/kabinet-web-login.md |
| S31 | sms-kabinet-web.md:240 | docs/agents/sms/kabinet-web-login.md |
| S32 | sms-kabinet-web.md:241-244 | docs/agents/sms/kabinet-web-login.md (STALE rewritten, approved E-S2: six tokenless routes) |
| E1 | eskiz-sms-rules.md:1 | docs/agents/eskiz-sms-rules.md |
| E2 | eskiz-sms-rules.md:8 | docs/agents/eskiz-sms-rules.md |
| E3 | eskiz-sms-rules.md:16 | docs/agents/eskiz-sms-rules.md (agreement summary) + docs/agents/sms/promo-and-balance.md (promo path rules; + ADR: Promo SMS) |
| E4 | eskiz-sms-rules.md:36 | docs/agents/sms/promo-and-balance.md |
| E5 | eskiz-sms-rules.md:47 | docs/agents/sms/promo-and-balance.md (+ ADR: Promo SMS) |
| E6 | eskiz-sms-rules.md:94 | docs/agents/sms/promo-and-balance.md (one copy kept; duplicate in sms-kabinet-web removed, approved E-R6) |
| E7 | eskiz-sms-rules.md:104 | docs/agents/sms/promo-and-balance.md |
| E8 | eskiz-sms-rules.md:112 | docs/decisions/0007-customer-channels.md (Promo SMS; dated measurement) |
| E9 | eskiz-sms-rules.md:114 | docs/agents/sms/promo-and-balance.md |
| E10 | eskiz-sms-rules.md:118 | docs/agents/eskiz-sms-rules.md |
| E11 | eskiz-sms-rules.md:129 | docs/agents/eskiz-sms-rules.md (STALE rewritten, approved E-S13: promo path is built) |
| E12 | eskiz-sms-rules.md:138 | docs/agents/eskiz-sms-rules.md |
| E13 | eskiz-sms-rules.md:153 | docs/agents/eskiz-sms-rules.md |
| E14 | eskiz-sms-rules.md:155 | docs/agents/sms/promo-and-balance.md + docs/agents/eskiz-sms-rules.md (two different minimums stated explicitly) |
| E15 | eskiz-sms-rules.md:164 | docs/agents/eskiz-sms-rules.md |
| E16 | eskiz-sms-rules.md:173 | docs/agents/eskiz-sms-rules.md |
| E17 | eskiz-sms-rules.md:182 | docs/agents/eskiz-sms-rules.md |
