# Phone screens and page help

Applies to: `frontend/src/components/common/ListToolbar.tsx`, `frontend/src/components/common/FilterSheet.tsx`, `frontend/src/components/common/list-sort.ts`, `frontend/src/components/common/HeaderActions.tsx`, `frontend/src/components/orders/OrderPhoneCard.tsx`, `frontend/src/pages/tasks/TaskCardFooter.tsx`, `frontend/src/components/layout/HeaderUserMenu.tsx`, `frontend/src/modules/guide/**`, `frontend/src/components/guide/**`, `frontend/src/index.css`
Guard specs: `frontend/src/modules/guide/staff-guides.spec.ts`; the look — `scripts/ui-check.mjs` (skill `ui-check`)
Last verified: 2027-01-02

## Phone

Most staff work from a phone, so every screen is checked at 360 px, per role.

- A page never scrolls sideways (2026-12-19). `src/index.css` gives every direct child of a
  `.grid` `min-width: 0`, because an unbounded phone column grew to its longest `truncate`
  line and the browser shrank the whole page. `<main>` is also `overflow-x-clip`. Rejected:
  writing `grid-cols-1` by hand in ~190 places (forgotten in the next one); `overflow-hidden`
  on `<main>` (breaks `sticky` panels).
- A list table becomes cards (2026-12-19): `<Table phone="cards">` shows the first named
  column as the title, the rest under it in two columns with their names, actions last; only
  the sort buttons of the header stay. These rows stay GLUED in one frame and desktop stays a
  table: separate cards are for `/orders` only (owner, 2026-12-20). Names come from the header (`cardCells`). Comparison
  tables in reports keep `phone="scroll"`. The order list has its own card,
  `OrderPhoneCard` (next item). Rejected: a
  12-column table scrolled sideways; a hand-written `label` on every cell.
  A cell with long text («old → new» in the journal) takes the full row: put `data-wide` on its
  first child (`AuditDetailStack` does it) — at half width it ran off the edge (2026-12-23).
- Fixed words are never cut with «…» (owner, 2026-12-23: «Qadoq…» with free space next to it):
  a button, chip, stage or reason name wraps or is as wide as its text. `truncate` is only for
  text people typed (a chat title, a name in a tight row).
- Order card (owner, 2026-12-20): each order is a SEPARATE card (`PaginatedListView`
  `phoneCards`; glued rows were rejected) with only what a decision needs: number, urgent or
  on-site badge, customer, sum, balance, status, ONE deadline line and the warnings. Place of
  work, all dates, created time, call and delete are in the «⋯» sheet. A tap on the card opens
  the order. Rejected: a tap opening the sheet (one more tap to reach the order); delete on the
  card (pressed by accident).
- The header has no menu button: the menu is «Menyu» (`nav.menu`, menu icon) in the bottom bar, which is
  highlighted when the open page is not one of the bottom tabs. Owner, 2026-12-23: «Boshqa» with three dots did not
  say what it opens; it opens the WHOLE menu, not leftovers.
- The header shows the logo and the word «Cleanet», no company name (`SidebarBrand` `compact`; owner, 2026-12-23): next
  to the buttons a long name read «Tosh Pr…». The company name stands in full in the profile sheet (`HeaderUserMenu`), in its
  OWN row below the person's card, never as a third line under name and role, and at the top of «Menyu». Rejected the same day: the company name instead of the word «Cleanet». With both scanners
  on, the phone shows ONE scan button that reads the customer QR and the item label (`useHeaderScans`), otherwise
  «Cleanet» itself is cut; the desktop keeps two. Do not add a fifth control here.
- Page actions (owner, 2026-12-20): `PageHeader` `primary` is ONE button next to the title
  with a short name on phone («Yangi»), `menu` goes under «⋯»; desktop shows them all.
  `outline` marks a single secondary action, `overflow` keeps a rare one under «⋯» on desktop
  too. `help` is a «?» by the title on phone and a named button on desktop. `inline` is for a
  button that is an icon on phone (`.phone-icon`: Excel export, refresh); its name stays in a
  `<span>` for a screen reader. `action` is only for a control that needs its own row: the date
  range of a report. Rejected: every button in its own full row — it pushed the list down by two.
- Back (owner picked it from four drawings, 2026-12-20): «← Xodimlar» in its own row ABOVE the
  title, with the name of the page it returns to; 40 px tap area (`BackButton`), no fill
  even on hover — a grey box stuck out of the page edge and touched the card below (owner,
  2026-12-23); the text darkens and the arrow shifts instead. Below it the list
  page header unchanged: small green icon, title (`TitleRow`), description, «⋯» at the right. The
  same on desktop, on every inner page and form (`PageHeader` `back`, `DetailHeader`, the order
  page). The description says what the page holds, never the list name. Rejected: «←» in the title
  row, bordered or borderless (it sticks to the icon, «xunuk»); a round white button; a thin
  divider; back in the logo row (takes the logo's place on phone); a 20 px link (hard to tap);
  a full-width «Orqaga» button on forms.
- The date range button on a report page has two lines on phone: the period name above, the dates below (`DateRangeFilter`,
  2027-01-01). In one line the name was cut to «Oxirgi…».
- `MetricCard` goes two per row, the label wraps
  and is never cut, an odd last card takes the full row.
- A mark stays with its word (owner, 2026-12-23): «?» after a label or a star after a name is
  glued to the LAST WORD with `HintedLabel` / `TextWithMark` (`components/common/HintedLabel.tsx`).
  In its own flex column the mark flew to the card edge as soon as the label took two lines.
  «?» also opens on a tap, and tooltips and menus keep a gap from the screen edge
  (`collisionPadding`). Guard: `hinted-label.spec.ts`.
- Text a person must read is not cut on phone (2026-12-23): page description, problem title,
  urgent reason wrap to as many lines as needed, because `title` does not open on a tap.
  A control next to a text goes to its own row when the text gets under ~100 px.
- Filters open in ONE bottom sheet (`FilterSheet`, owner 2026-12-20): choices are visible
  buttons, the calendar opens only under «Boshqa oraliq», sorting is there too (`ListToolbar`
  `sort`, built with `listSort`; a card list has no header). A choice works at once, so the
  count on the bottom button is the list's own total; the button only closes the sheet.
  Chosen filters stay under the search, each with its ✕. The button is an icon: with a label
  the search was too narrow (owner, 2026-12-20). Desktop keeps filters in a row and the
  search takes the rest of the width.
  Every `ListToolbar` does this; give it to the list as `PaginatedListView` `toolbar` or
  `above`, or to `ListCard` (or pass `total`), otherwise the button has no count. `DateRangeFilter` alone opens its own sheet.
  Rejected: a sheet on desktop too (one click more for nothing); filters unfolding above the
  list (they pushed it down and the calendar was cut off).
- `/orders` has NO status filter (owner, 2026-12-20): the stage tabs and «Diqqat» are enough.
  It appears only when the page is opened with `?status=`, so the list is never cut silently.

- Header (owner, 2026-12-20): 64 px on phone too (56 px looked small); brand, AI pill, bell
  and picture only.
- Profile sheet (owner, 2026-12-20): one plain list that fits the screen. The name row opens
  Profil; language is one row that unfolds in place; theme is three icons in its row.
  Rejected: language and theme tiles on top — they took half of the sheet for something
  changed once, and pushed the personal items out of sight.
- Main action of a work card (owner, 2026-12-20): on phone `TaskCardFooter` keeps the main
  BUTTON above the bottom bar while its card is on screen; notes, undo and secondary actions
  stay at the end of the card. It appears only once the top 8rem of the card shows, so it never hides the
  number of the order it belongs to. The card needs `overflow-clip`, not `overflow-hidden`.
  Rejected: one page-level bar — with several cards it is unclear whose button it is.
- The bottom bar keeps its labels off the screen edge (`safe-tabbar`); a full-height page
  subtracts `--tabbar-height`, not a hand-written number.
- Touch targets (2026-12-20): `Button` `sm` is 36 px high on phone. A small mark that must
  stay small (help «?», order number, photo chip) gets the `.tap` class: same look, wider
  touch area. A search hint is at most ~25 characters, otherwise it is cut at 360 px.

## Page help (owner, 2026-12-20)

`PageHeader` has no «Sahifa haqida» button: it only sent a ready question to the assistant.
The assistant window offers that question first on every page (`pageHow`). On `/orders` the
status glossary is a small «?» by the title (`StatusGlossaryDialog compact`), not a button
next to the main action.

## «Qanday ishlaydi?»: staff guides (owner, 2027-01-02)

`docs/manual` was never linked from the app and went stale in 18 days. Staff now learn on the page they work
on: «?» by the title opens ready steps, it does not ask the assistant. One sheet (`GuideButton`), one registry
(`STAFF_GUIDES`): driver («Hozir»), workshop worker (line pages, «Tsexga qabul», «Tsexdan berish»), operator
(home, «Suhbatlar», new order, ready orders, ratings), cashier, manager and owner (home and the pages where they decide).
- Office positions share `StaffGuideButton`: the page passes `now` per position, a position missing there keeps the
  page's old help (`fallback`). `money` adds the «Pul yo'li» drawing at the bottom.
- «Kassaga topshirish» (`MyCashGuideButton`): a driver sees the whole driver guide, other collectors only the cash
  situation, because they have no guide of their own yet.
- Organised by SITUATION, not by screen. The one the person is in now stands on top and open (`currentDriverGuide`;
  for the others the page decides); the rest is closed in «Kun tartibi» and «Kutilmagan holat».
  It is fixed when the sheet opens: rows must not jump while someone reads.
- **A worker sees only their own work** (`GuideNeed`, `guideForNeeds`): jobs come from `useMyWorkshopLines`, intake and
  dispatch from the configurable permission, never from the role name.
- **One «?» per page.** Where a page already had the status glossary (`StatusGlossaryDialog`), these roles open it from the
  bottom of the guide; other roles keep the old «?» (`fallback`). Rejected: two «?» side by side.
- **A button name is never typed into a step.** The text holds `{{name}}`, `GuideStep.names` maps it to the
  button's own translation key, so a renamed button renames itself in the guide.
- `staff-guides.spec.ts` starts from the pages of THAT position and fails when a named button is not drawn there: a key
  that exists in the dictionary may be dead (`dispatch.duty.startAttendance`, `tasks.driver.nowScreen.startTrip`).
  It cannot see a changed RULE: whoever changes the behaviour edits the step too.
- The AI reads the same text: `cd frontend && npm run gen:guide` writes `staff-guide.generated.ts` (one situation = one
  line, because `focusContent` picks lines and used to cut the steps in half). The spec is red when it is stale.
- Rejected: fixing `docs/manual` chapter by chapter; tours on first sign-in (people skip them); a second copy for the AI.
