# Configurable action permissions, manager permissions, internal rulebook

Applies to: `backend/src/common/permissions/**`, `backend/src/common/decorators/requires-action.decorator.ts`, `backend/src/common/guards/action-permission.guard.ts`, `backend/src/modules/notifications/notification-recipients.service.ts`, `backend/src/common/rules/**`, `backend/src/modules/rules/**`, `frontend/src/lib/role-access.ts`, `frontend/src/components/settings/ActionPermissionMatrix.tsx`, `frontend/src/pages/company-detail/audit-format.ts`, `frontend/src/pages/RulesPage.tsx`, `frontend/src/modules/rules/**`
Guard specs: `backend/src/common/permissions/action-permissions.spec.ts`, `backend/src/common/permissions/manager-permissions.spec.ts`, `backend/src/common/guards/action-permission.guard.spec.ts`, `frontend/src/modules/companies/action-permissions-sync.spec.ts`, `backend/src/common/rules/default-rulebook.spec.ts`, `backend/src/common/rules/rulebook.spec.ts`, `frontend/src/modules/rules/utils/rule-text.spec.ts`
Last verified: 2026-11-30

Rationale and rejected alternatives: [`docs/decisions/0005-ai-assistant.md`](../decisions/0005-ai-assistant.md)
(sections on warehouse+dispatch, manager permissions, and the rulebook). The warehouse physical-state
rules («Omborda» scope, the two warehouse sections) are in
[`workshop/warehouse-and-location.md`](workshop/warehouse-and-location.md).

## Configurable action permissions

For some actions the list of roles comes from a COMPANY SETTING — work is split differently in
each company (intake is done by a packager in one, a washer in another).

- **Single source:** `backend/src/common/permissions/action-permissions.ts`
  (`COMPANY_ACTION_CATALOG`). Each action has `defaultRoles` (an unconfigured company) and
  `assignableRoles` (what the setting may choose). **The owner is always allowed** — not stored in
  the list; `resolveActionRoles` adds the owner.
- Storage: `companies.action_permissions` (JSONB). Empty array = «only the owner»; a missing key =
  «default roles» («default rollar»).
- UI: «Sozlamalar → Ish qoidalari»; every change goes to the domain audit.
- **Workshop grants are read by JOB, not by role** (owner, 2026-12-21, «Tsex xodimi»): a stored
  `washer` grant means «those who wash», `packager` — «those who pack». The check takes the person's
  acting roles (`workshopActingRoles`, from `users.workshop_jobs`; nothing set = the main job) — a
  person who washes and packs gets both. `CompanyPermissionsService.actingRolesFor` reads the role
  and jobs from the DATABASE (callers may pass a role swapped by `actAsWorkshop`); the session list
  (`allowedActions`) and `byAction` recipients use the same. Storage did not change — no migration.
  UI: one «Tsex xodimi» card with «Kimlar» (`applyWorkshopGrantMode`: wash / pack / all / selected).
  Old cards could save the two sides differently (washer = selected, packager = all): the card
  shows «Har xil (avvalgi sozlama)» and changes nothing until another option is picked.
  A person whose section jobs leave out their main job (main job packing, washes only) no longer
  gets the `packager` grant — the jobs, not the stored role, decide.
  Rejected: copying grants per person — same meaning, only the reading changed.

### A new action needs ALL FOUR wirings (else the permission works by half)

1. Endpoint — `@RequiresAction(...)` instead of `@Roles(...)`, plus `ActionPermissionGuard` on the
   controller. Hiding a menu item is NOT protection.
2. Frontend menu/route — `lib/role-access.ts` (`canDoAction`; the perms parameter comes from
   `/companies/branding`).
3. Notification recipients — `notification-recipients.service.ts` (`companyPermissions.rolesFor`),
   otherwise an allowed employee gets no message.
4. AI knowledge base — the «who can do it» text in `knowledge/index.ts`
   ([`ai-assistant/README.md`](ai-assistant/README.md)).

NOT configurable (2026-12-23): «Joyini yozish» for an item without a place (`setItemPlace`) — owner, washer, packager,
the people who stand next to it ([workshop/items-and-places.md](workshop/items-and-places.md)).

This also applies to `COMPANY_ACTIONS.RULES_EDIT` («Ichki tartib-qoidalar» editing; default owner
only, the setting can give it to the manager). READING the rulebook is open to every role.

### Never write a ROLE NAME in text for a configurable action (IMPORTANT)

«Qadoqlovchi omborga joylashtirishini kutmoqda» is false: who puts an item into the warehouse comes
from the `WAREHOUSE_DISPATCH` setting and may be a washer or the owner. Write it ROLE-LESS:
«Buyurtma omborga joylashtirilishi kutilmoqda». Applies to status, hint and notification examples.
Exception: text that does not depend on a configurable role («Yuvuvchi hozir yuvyapti» — the washing
role is not configurable). The same rule holds for rulebook templates (below). Historical name
`WAREHOUSE_PLACE` no longer exists in code (merged, see below).

### Warehouse and dispatch are ONE action

`WAREHOUSE_DISPATCH` (`warehouse_dispatch`) covers: putting into the warehouse, handing from the
workshop to a driver/customer, and confirming a customer's self-pickup. Intake (`INTAKE_CONFIRM`) stays
separate — it is the other end of the flow. Why: ADR 0005.

- Migration `1790100000000-MergeWarehouseDispatchAction` merged the old JSONB keys as a UNION, not
  an intersection (an intersection would strip existing employees of the right and work would stop).
- The old codes (`warehouse_place`, `dispatch_confirm`) remain ONLY in the audit log: the frontend
  `frontend/src/pages/company-detail/audit-format.ts` must still read their names, so their
  translations are not deleted. (The backend `assistant-audit-format.ts` is a different file.)

## Manager permissions: control, eight switches

`MANAGER_PERMISSION_GROUPS`, «Sozlamalar → Ish qoidalari → Menejer huquqlari» (agreed with the
owner 2026-11-09). The manager is CONTROL: viewing is always open, every WRITE action is off by
default and turned on per position. Workshop work (washing/packaging) and money actions do not exist
for the manager.

- `@ManagerGate(action)` (`requires-action.decorator.ts`) stands next to `@Roles` and checks ONLY the
  manager — operator and others are unchanged. The controller must carry `ActionPermissionGuard`.
- Five actions (`manager_*`) are in the catalog: `MANAGER_ORDERS`, `MANAGER_ORDER_CANCEL`,
  `MANAGER_CUSTOMERS`, `MANAGER_STAFF_PAY`, `MANAGER_ATTENDANCE`. The rest are existing actions
  (intake, warehouse, urgent …): other roles get them in the «Kim nima qiladi» POSITION cards
  (`ActionPermissionMatrix`); the manager ONLY in the «Menejer huquqlari» card. The manager card is
  absent from the matrix on purpose. A full action x role matrix was rejected as «juda sodda».
  (A count of the remaining actions was not verified — read `MANAGER_PERMISSION_GROUPS`.)
- Screen: `managerMay` (`role-access.ts`), buttons `useManagerAccess()`.
- With pay switched off the amount does not leave the server (`stripStaffPay`, the «Xodimlar» report).
- A new write endpoint opened to the manager gets `@ManagerGate`, or is added to `NOT_GATED` with a
  reason. Guards: `common/permissions/manager-permissions.spec.ts` (reads every controller) and
  frontend `action-permissions-sync.spec.ts` (groups are equal on both sides).

## Internal rulebook (`/rules`) — CONTENT, not settings

`/rules` holds the company's internal rules and employee duties. An employee reads their duty here;
the AI assistant answers with exactly this company's rule
([`ai-assistant/README.md`](ai-assistant/README.md)).

- **Text lives in a table.** `field_rules` / `timing_rules` are tens of bytes of settings, a guide is
  tens of kilobytes; the `companies` row is read on almost every request, so the text is in
  `company_rule_sections`.
- **The template is in CODE, never seeded:** `backend/src/common/rules/default-rulebook.ts` →
  `DEFAULT_RULEBOOK`. Same model as `action_permissions` — «no key = default» («kalit yo'q = default»): an untouched company
  has an EMPTY table and the template is returned on read; editing a section writes ONLY that
  section; «Shablonga qaytarish» = deleting the override row; an improved template updates every
  untouched section everywhere.
- Merging is in one place: `common/rules/rulebook.ts` → `resolveRulebook`. A new read point calls it;
  never read the table and merge yourself (`rules.service.ts`).
- **An empty column means «take the template's» («shablonnikini ol»).** `title`/`body`/`roles` may be `null` in an override.
  So merely moving a section up does not freeze its text (`loadOrCreateRow` deliberately does not copy
  the text) and checks run on the REAL value, not the raw column.
- A workshop person sees sections by JOB (`actingRolesFor` → `sectionsForRole` takes several
  roles); the web page does not re-filter by role for a non-editor. The editor groups them under
  «Tsex xodimi» as «Yuvadiganlar» / «Qadoqlaydiganlar» (owner, 2026-12-21).
- **Visibility has two sources.** A template section is routed by `roles` (exact roles) or `action`
  (a configurable action): who must read the «Sexga qabul» rule depends on the company
  (`INTAKE_CONFIRM`), so no role is hard-coded. A company-provided `roles` REPLACES the template
  audience (does not add).
- **An employee sees ONLY their own** (`listForUser` → `sectionsForRole`): shared sections plus their
  role's. (The server used to send everything and the page split it «Menga tegishli / Hammasi».) Both
  views remain ONLY for the editor (`/rules/manage`), who edits every role's sections. Mobile is read
  only; it has no section picker.
- **Do not name a role of a configurable action in a template.** «Qadoqlovchi omborga qo'yadi» is
  false in half of the companies; write such a section in the second person («siz»). EXCEPTION: a
  section written for exactly that role (`roles: [WASHER]`) may name it — it is about the role's own,
  non-configurable work («buyumning asosiy yuvuvchisi»). General rule above.
- **Use the system's OWN term.** If the screen says «Kechish», the rule says «kechish», not «kechirim».
  The employee reads the rule and must find the button at once. Page and button names go in `«...»`.
  Every rule also states its consequence («belgilang» is not enough: pay, KPI, penalty, the term told
  to the customer). General copy rules: `cleanet-copy` skill.
- **Guard** `common/rules/default-rulebook.spec.ts` catches three errors: (a) the role name of a
  configurable action's performer in text; (b) a term that does not exist in the system
  (`kechirim` → `kechish` map); (c) a `«...»` page/button name absent from `uz-latn.ts` or not in
  the `UI_TERMS` list. The third is two-way: red when the UI name changes AND when a new name is
  written but not recorded in the template.
- **Text format — restricted markdown, NOT WYSIWYG, on purpose.** Parser
  `frontend/src/modules/rules/utils/rule-text.ts` (`## ` heading, `- ` list, `1. ` steps,
  `**bold**`); web and mobile only apply styles; the file imports no UI; guard `rule-text.spec.ts`.
- **The module can be switched off:** `companies.internal_rules_enabled`, default `true` — a
  deliberate exception to «defaults are today's behaviour» (same reason as `quality_call_enabled`):
  the module only SHOWS text and changes no flow. Off → the menu item disappears (`NavFlags.internalRules`),
  the page itself closes the route, the AI stops quoting rules. The text is NOT deleted.
- **Notification is NOT automatic.** A separate action `POST /rules/announce` («Xodimlarga xabar
  berish»), topic `rules`.
- Editing is on the PAGE itself (`/rules`), not in settings; settings only hold the switch and the edit
  right: «Sozlamalar → Ish qoidalari → Ichki tartib-qoidalar».
- Rules set working ORDER, never PERMISSION: whatever the text says («kassir buyurtmani o'chira
  oladi»), permission always comes from `action_permissions` — the prompt says so.
- Changes go to `domain_audit_logs` (`entity_type = 'company_rules'`, `diffFields` shape;
  `rules.service.ts`).
- Mobile (`mobile/app/rules.tsx`) is read-only; mobile work is stopped (no new work).

## Company money is closed to the manager (owner, 2026-12-25) and the operator (2026-12-30)
- Revenue, profit, expenses, average check and total debt never leave the server for a manager: `withoutCompanyMoney`
  (`reports/company-money-visibility.ts`) zeroes them and sets `moneyHidden`; the web hides those blocks instead of showing «0 so'm».
  Not a switch: the owner decided it for every company. Before, the overview page showed it while the AI refused.
- Covers the orders and staff reports too (2026-12-30): what an operator, driver or cashier brought in adds up to
  revenue. The web hides those cards by `moneyHidden` or `useManagerAccess().companyMoney`. An operator keeps their OWN results.
- Lead results, one operator's lead results and the won-back total on «Yo'qotilgan» too (owner, 2027-01-02): order sums by
  source add up to revenue. AI `lead_results` uses the same filter.
- Staff pay is a separate switch (`stripStaffPay`); it also drops `payBreakdown` (daily rate, salary).
- Stays visible: one order's sum, catalog prices, and an ad campaign's result on «Reklama» (the manager runs the ads).
  The order total of people who came WITHOUT an ad is company money: the server sends `null`, the AI tool leaves it out (2027-01-01).
