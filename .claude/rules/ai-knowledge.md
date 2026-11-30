---
paths:
  - "backend/src/common/enums/**"
  - "backend/src/modules/ai-assistant/**"
  - "frontend/src/App.tsx"
  - "frontend/src/lib/role-access.ts"
---

# AI assistant knowledge base ↔ code

The in-app AI assistant explains the system to staff; its knowledge MUST stay in
sync with the code. Full rules: `docs/agents/ai-assistant/README.md`.

- Facts (status, role, payment, expense codes) come from the code in
  `knowledge/system-facts.ts` via `Object.values(...)` — never written by hand. A new
  enum category → `SYSTEM_FACT_GROUPS`.
- Explanations are hand-written — `knowledge/index.ts` → `KNOWLEDGE_SECTIONS`. A new
  code in `OrderLifecycleStatus`, `UserRole`, `OrderFulfillmentMode`, `OrderType`,
  `ExpenseStatus`, `ExpensePaidBy` or `PaymentMethod` is explained there.
- A new route in `App.tsx` → the `menus-pages` section. A new sidebar item
  (`role-access.ts` → `getNavItems`) → the `PAGES` fallback (label exactly as in the
  sidebar); a page that is not in the menu never goes into `PAGES`.
- A new configurable action → the "who can do it" text
  (`docs/agents/permissions-and-rules.md`).

Guard: `cd backend && npm run test:ai-sync` (`knowledge-sync.spec.ts`,
`assistant-pages-sync.spec.ts`; also runs in the `npm run build` prebuild) — when
red it names exactly the code or route that is missing.
