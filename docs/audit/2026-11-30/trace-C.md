# Trace C — ai-assistant, action-permissions, internal-rules

Short names: AI = `docs/agents/ai-assistant/`; PR = `providers-keys-pricing.md`; UL = `usage-limits.md`; AN = `analytics-insights.md`; HC = `health-checks.md`; TC = `tool-calling.md`; CH = `chat-answers-and-ui.md`; AC = `actions-alerts.md`; RM = `README.md`; PRM = `docs/agents/permissions-and-rules.md`; ADR = `docs/decisions/0005-ai-assistant.md`.

| Unit ID | Source line | Target |
|---|---|---|
| A1 | ai-assistant.md:5-16 | AI/RM (Knowledge sync; link to `.claude/rules/ai-knowledge.md`; REDUNDANT C-R1) |
| A2 | ai-assistant.md:13-16 | AI/RM (Knowledge sync: explanations are manual) |
| A3 | ai-assistant.md:18-23 | AI/RM (Knowledge sync; link to rule file; C-R1/C-R3) |
| A4 | ai-assistant.md:24-27 | AI/RM (Knowledge sync: `npm run test:knowledge`) |
| A5 | ai-assistant.md:28-29 | AI/RM (Overview: hybrid retrieval, default model; subjective claim flagged) |
| A6 | ai-assistant.md:31-40 | AI/PR (Provider selection) |
| A7 | ai-assistant.md:41-47 | AI/PR (AI tasks) + ADR (AI tasks each have their own provider) |
| A8 | ai-assistant.md:47-58 | AI/PR (AI tasks: `AiEngine \| null`, no silent fallback) |
| A9 | ai-assistant.md:58-62 | AI/PR (Provider selection: one JSON schema, `usage`; Keys: encryption) |
| A10 | ai-assistant.md:64-72 | AI/UL (Accounting; log retention per C-S5) |
| A11 | ai-assistant.md:73-95 | AI/UL (Limits: three tiers) + ADR (AI limits are three tiers) |
| A12 | ai-assistant.md:95-109 | AI/UL (Accounting: side spend, `recordSystem`/`recordSide`/`embedTokens`) |
| A13 | ai-assistant.md:109-117 | AI/UL (Accounting: who pays follows the key) + ADR (AI limits) |
| A14 | ai-assistant.md:117-124 | AI/UL (Own key failure) |
| A15 | ai-assistant.md:124-130 | AI/PR (AI tasks: search cool-down per key; voice own key) + ADR (AI tasks) |
| A16 | ai-assistant.md:127-130 | AI/UL (Limits: staff-total removed) + ADR (AI limits) |
| A17 | ai-assistant.md:130-140 | AI/PR (Platform AI settings screen; `PlatformAiTab` per C-S3) + ADR (AI tasks: keep hints) |
| A18 | ai-assistant.md:132-140 | AI/PR (Pricing: provider cache priced separately) |
| A19 | ai-assistant.md:141-149 | AI/UL (Limits: employee sees own limit, `AI_LIMIT` fields) |
| A20 | ai-assistant.md:150-153 | AI/UL (Limits: «To'xtatish» stops server) + ADR (AI limits) |
| A21 | ai-assistant.md:154-159 | AI/UL (Per-company settings; `OverrideRow` phrase dropped per C-S4) |
| A22 | ai-assistant.md:160-168 | AI/UL (AI switch; column `companies.ai_enabled`, field `aiEnabled` verified) |
| A23 | ai-assistant.md:168-181 | AI/PR (Pricing: price bound to the task) + ADR (AI tasks) |
| A24 | ai-assistant.md:181-182 | AI/UL (Company page and platform screens; guard spec in header) |
| A25 | ai-assistant.md:183-192 | AI/AN (Daily metrics) |
| A26 | ai-assistant.md:194-206 | AI/AN (Findings lifecycle) |
| A27 | ai-assistant.md:207-218 | AI/AN (Findings lifecycle: thresholds are company settings) |
| A28 | ai-assistant.md:220-240 | AI/AN (Insights page) + ADR (Insights page) |
| A29 | ai-assistant.md:241-250 | AI/AN (Insights page: restrained row, one line) + ADR (Insights page) |
| A30 | ai-assistant.md:251-260 | AI/AN (Unusual day) |
| A31 | ai-assistant.md:261-269 | AI/AN (Forecast) |
| A32 | ai-assistant.md:270-278 | AI/AN (Chat tools `kpi_trend`, `forecast`, `anomalies`) |
| A33 | ai-assistant.md:279-292 | AI/AN (Weekly brief) |
| A34 | ai-assistant.md:294-302 | AI/HC (intro; count removed, `checks()` is the source — C-S1) |
| A35 | ai-assistant.md:304-317 | AI/HC (Money — on the payroll rhythm) |
| A36 | ai-assistant.md:319-330 | AI/HC (Seasonality) |
| A37 | ai-assistant.md:332-348 | AI/HC (Staff and transport) |
| A38 | ai-assistant.md:350-363 | AI/HC (Customers and services; lead checks added per C-S1) |
| A39 | ai-assistant.md:365-370 | AI/HC (Invariants) |
| A40 | ai-assistant.md:371-390 | AI/HC (Finding TEXT; general copy rules → `cleanet-copy`, C-R7) + ADR (Insights page) |
| A41 | ai-assistant.md:391-412 | AI/TC (Tool calling is the model's job) + ADR (The model picks tools itself) |
| A42 | ai-assistant.md:413-420 | AI/TC (A data question MUST call a tool first) + ADR (The model picks tools itself) |
| A43 | ai-assistant.md:421-428 | AI/TC (Internal codes; suggested questions) + ADR (The model picks tools itself) |
| A44 | ai-assistant.md:429-435 | AI/TC (A guide question gets NO tool; eval delay) + ADR (The model picks tools itself) |
| A45 | ai-assistant.md:436-444 | AI/TC (Conversation, suggestions, feedback) |
| A46 | ai-assistant.md:445-470 | AI/TC (Search and detail tools; list kept, C-R8 reduced to invariants) |
| A47 | ai-assistant.md:471-486 | AI/CH (Tables and charts) |
| A48 | ai-assistant.md:487-492 | AI/CH (OpenUI visual block, one line) + ADR (OpenUI uses the library's own components) |
| A49 | ai-assistant.md:493-498 | AI/CH (OpenUI: one catalog source; guard location per C-S7) |
| A50 | ai-assistant.md:499-508 | AI/CH (OpenUI: server check) |
| A51 | ai-assistant.md:509-513 | AI/CH (OpenUI: chart data goes to the model) |
| A52 | ai-assistant.md:514-521 | AI/CH (OpenUI: theme tokens) + ADR (OpenUI) |
| A53 | ai-assistant.md:522-530 | AI/CH (OpenUI: screen) |
| A54 | ai-assistant.md:531-535 | AI/TC (Eval) |
| A55 | ai-assistant.md:536-547 | AI/TC (Drill-down) |
| A56 | ai-assistant.md:548-555 | AI/CH (Answer STAGES on screen) |
| A57 | ai-assistant.md:556-566 | AI/CH (Answer TEXT streams too) |
| A58 | ai-assistant.md:567-582 | AI/AN (Morning analysis message) |
| A59 | ai-assistant.md:583-602 | AI/AC (Actions are proposals; full 9-action table per C-S2) + ADR (AI actions) |
| A60 | ai-assistant.md:603-609 | AI/AC (Explicit requests run WITHOUT the model) + ADR (AI actions) |
| A61 | ai-assistant.md:610-624 | AI/AC (`watch_order`) |
| A62 | ai-assistant.md:625-656 | AI/AC (Stage D) + ADR (AI actions) |
| A63 | ai-assistant.md:657-673 | AI/AC (Own reminders and watches: view and delete) |
| A64 | ai-assistant.md:674-688 | AI/AC («Eslatmalar» list) + ADR (Assistant UI) |
| A65 | ai-assistant.md:689-695 | AI/AC (message text: new state in the title) + ADR (Assistant UI); dark-mode `ring-1` gap dropped per C-R10 |
| A66 | ai-assistant.md:696-719 | AI/AC (Stage E metric watch) + ADR (AI actions) |
| A67 | ai-assistant.md:720-732 | AI/CH (Threads: server-side, 30 days) + ADR (Assistant UI) |
| A68 | ai-assistant.md:733-742 | AI/CH (Error notice and run meta; trimmed per C-R9) |
| A69 | ai-assistant.md:743-751 | AI/CH (`/assistant` page; «4.1rem» detail dropped per C-R9) |
| A70 | ai-assistant.md:752-760 | AI/CH (Expanded panel) + ADR (Assistant UI); «Keyingi bosqich» → open question in AI/RM and ADR (C-S6) |
| A71 | ai-assistant.md:761-765 | AI/RM (Page vocabulary: menu is the source) |
| A72 | ai-assistant.md:767-773 | AI/RM (Page vocabulary: route access ≠ menu) |
| A73 | ai-assistant.md:771-773 | AI/RM (Page vocabulary: server does not trust client) |
| A74 | ai-assistant.md:775-779 | AI/RM (one line + link to `.claude/rules/ai-knowledge.md`; REDUNDANT C-R2) |
| A75 | ai-assistant.md:780-786 | AI/RM (Page vocabulary: label equals sidebar name) |
| A76 | ai-assistant.md:787-792 | AI/RM (Page vocabulary: `pagesForRole` vs `collectAssistantLinks`) |
| A77 | ai-assistant.md:794-800 | AI/RM (Knowledge sync: which guard runs where, C-S7; REDUNDANT C-R2) |
| P1 | action-permissions.md:5-16 | PRM (Configurable action permissions) |
| P2 | action-permissions.md:18-29 | PRM (A new action needs ALL FOUR wirings) |
| P3 | action-permissions.md:31-45 | PRM (Manager permissions) + ADR (Manager permissions: eight switches); count «to'qqiztasi» unverified, C-S10 |
| P4 | action-permissions.md:47-53 | PRM (Never write a ROLE NAME in text; single home, C-R4) |
| P5 | action-permissions.md:55-61 | PRM (Warehouse and dispatch are ONE action) + ADR (Warehouse and dispatch) |
| P6 | action-permissions.md:63-68 | PRM (Migration `1790100000000`; full path of `audit-format.ts`, C-S9) + ADR (Warehouse and dispatch) |
| P7 | action-permissions.md:70-77 | moved: docs/agents/workshop/warehouse-and-location.md (C-S8 `stored_at` correction handled there) |
| P8 | action-permissions.md:78-80 | moved: docs/agents/workshop/warehouse-and-location.md |
| P9 | action-permissions.md:81-91 | moved: docs/agents/workshop/warehouse-and-location.md |
| P10 | action-permissions.md:93-100 | moved: docs/agents/workshop/warehouse-and-location.md |
| P11 | action-permissions.md:102-105 | moved: docs/agents/workshop/warehouse-and-location.md |
| P12 | action-permissions.md:107-113 | moved: docs/agents/workshop/warehouse-and-location.md |
| R1 | internal-rules.md:5-9 | PRM (Internal rulebook: content, not settings) |
| R2 | internal-rules.md:11-14 | PRM (text lives in a table, one line) + ADR (Internal rulebook) |
| R3 | internal-rules.md:16-27 | PRM (template is in code, never seeded; `resolveRulebook`) |
| R4 | internal-rules.md:29-33 | PRM (An empty column means «take the template's») |
| R5 | internal-rules.md:35-39 | PRM (Visibility has two sources) |
| R6 | internal-rules.md:41-46 | PRM (An employee sees ONLY their own) + ADR (Internal rulebook) |
| R7 | internal-rules.md:48-52 | PRM (exception kept under the role-name rule; REDUNDANT C-R4, single home above) |
| R8 | internal-rules.md:54-61 | PRM (Use the system's OWN term) |
| R9 | internal-rules.md:63-68 | PRM (Guard `default-rulebook.spec.ts`) |
| R10 | internal-rules.md:70-76 | PRM (Text format: restricted markdown) + ADR (Internal rulebook) |
| R11 | internal-rules.md:78-83 | PRM (The module can be switched off) |
| R12 | internal-rules.md:85-87 | PRM (one line under the four wirings; REDUNDANT C-R5) |
| R13 | internal-rules.md:89-92 | PRM (Notification is NOT automatic) + ADR (Internal rulebook) |
| R14 | internal-rules.md:94-96 | PRM (mobile read-only) + ADR (Internal rulebook) |
| R15 | internal-rules.md:98-105 | AI/RM (Company rulebook is the third knowledge layer) + ADR (The company rulebook is a separate retriever); «answer not cached» not code-verified |
| R16 | internal-rules.md:107-110 | PRM (Rules set working ORDER, never PERMISSION) + AI/RM + ADR (separate retriever); prompt sentence unverified |
| R17 | internal-rules.md:112-115 | PRM (Editing is on the PAGE itself) + ADR (Internal rulebook) |
| R18 | internal-rules.md:117-118 | PRM (Changes go to `domain_audit_logs`) |
| C-S1 | ai-assistant.md:294-302 | AI/HC (count removed; `checks()` named as the source; lead/customer checks added) |
| C-S2 | ai-assistant.md:583-602 | AI/AC (Action table with all 9 actions: roles and gates) |
| C-S3 | ai-assistant.md:130-140 | AI/PR (`PlatformAiTab`; `AiTaskChoice`) |
| C-S4 | ai-assistant.md:154 | AI/UL (`OverrideRow` phrase dropped, approved) |
| C-S5 | ai-assistant.md:~64 | AI/UL (log retention `ai_assistant_log_retention_days`, default 7, 0 = never) |
| C-S6 | ai-assistant.md:760 | AI/RM + ADR (Assistant UI): money actions = open question |
| C-S7 | ai-assistant.md:794-800 | AI/RM (Knowledge sync: which guard runs where) |
| C-S8 | action-permissions.md:70-77 | moved: docs/agents/workshop/warehouse-and-location.md |
| C-S9 | action-permissions.md:63-68 | PRM (full path `frontend/src/pages/company-detail/audit-format.ts`) |
| C-S10 | action-permissions.md:31-40 | PRM (count of remaining actions removed; flagged unverified) |
| C-S11 | internal-rules.md:117-118 | PRM (mobile read-only status; mobile stopped) |
| C-R1 | ai-assistant.md:5-27 | AI/RM (one pointer to `.claude/rules/ai-knowledge.md`; only deeper mechanics kept) |
| C-R2 | ai-assistant.md:775-779, 794-800 | AI/RM (rule file is the single home; guard placement kept) |
| C-R3 | ai-assistant.md:18-23 | PRM (four wirings, single home) + AI/RM link |
| C-R4 | internal-rules.md:48-52 | PRM (single home for the role-name rule) |
| C-R5 | internal-rules.md:85-87 | PRM (`RULES_EDIT` under the four wirings) |
| C-R6 | action-permissions.md:78-80, 93-105 | moved: docs/agents/workshop/warehouse-and-location.md |
| C-R7 | ai-assistant.md:371-390 | AI/HC (only finding-specific text rules kept; link to `cleanet-copy`) |
| C-R8 | ai-assistant.md:445-470 | AI/TC (tool names point to `assistant-tool.definitions.ts`; invariants kept) |
| C-R9 | ai-assistant.md:733-760 | AI/CH (UI detail trimmed: «4.1rem» dropped; error kinds kept briefly) |
| C-R10 | ai-assistant.md:689-695 | dropped (dark-mode `ring-1 ring-border` UI detail; approved) |
