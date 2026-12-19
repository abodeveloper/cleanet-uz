# Shared UI parts and settings page structure

Applies to: `frontend/src/components/common/**`, `frontend/src/components/layout/DashboardLayout.tsx`, `frontend/src/pages/audit/AuditLayout.tsx`, `frontend/src/components/illustrations/**`, `frontend/src/components/settings/WorkRulesSections.tsx`, `frontend/src/components/settings/settings-nav.ts`, `frontend/src/components/settings/SettingsNav.tsx`, `frontend/src/components/settings/customer-bot-sections.ts`, `frontend/src/pages/dashboard/**`, `frontend/src/components/order-requests/InboxListLoading.tsx`, `frontend/src/pages/NotFoundPage.tsx`
Guard specs: `frontend/src/components/common/info-callout-usage.spec.ts`, `frontend/src/components/common/detail-page.spec.ts`, `frontend/src/components/common/loading-state-usage.spec.ts`, `frontend/src/components/illustrations/scene-rules.spec.ts`, `frontend/src/lib/lazy-page.spec.ts`, `frontend/src/lib/load-chunk.spec.ts`
Last verified: 2026-12-18

## Reuse first, create when needed (owner, 2026-12-18)

1. Look for an existing component first (`Card`, `MetricCard`, `Table`, the segment
   tabs in `components/common/segment-tabs.ts`). If it fits the job, use it.
2. If none fits, create a new one and say in one sentence why the existing ones were
   not enough.
3. A new component uses the shared colours, font and spacing (`index.css`). If other
   screens will need it too, it goes into `components/common/`.
4. Never make a copy of an existing component that only looks different.

A layout default here (full width, card structure, page order) may not suit a screen:
do not follow it silently — tell the owner why and propose another solution. Colours,
font, «№ 12» and the four locales stay strict.
Rejected: the former flat ban on new variants — it forced a wrong component onto
screens that needed their own.

Rationale ("why") for the rules below: [ADR 0010](../../decisions/0010-auth-ui-platform.md).
Copy for these parts: skill `cleanet-copy`.

## `InfoCallout`: the only way to show a note or warning

`components/common/InfoCallout.tsx`: `tone` is `info` | `warning` | `primary`,
optional `title` and `icon`. Do NOT draw a yellow/blue `<p>`/`<div>` by hand.
Exception: an ACTION block with a button or list inside (hand-over, Click payment) is
not a note.
- INSIDE a dialog `InfoCallout` is COMPACT by itself (`useInDialog()`: small icon,
  `text-xs`, no shadow). Never give it a separate `className` size inside a dialog;
  if you must, use the `size` prop (`'default'` | `'sm'`).
- Guard: `info-callout-usage.spec.ts`.

## Settings card standard (owner, 2026-12-04)

Every settings card is `Card` → `SectionHeader` → `CardContent`. No hand-made header
(icon box + `<p className="text-base font-semibold">`): the owner saw SMS and
Attendance cards whose icon sat in the middle of a two-line block and looked off.
- `SectionHeader`: icon chip TOP-aligned with the title, description under it, one
  control on the right via `action` (a switch with its state word «Yoqilgan» /
  «O'chirilgan», a count, an «Ochish» button). Meaningful icon colour — `tone`
  (`danger` / `success`), never decorative.
- Saving: a form saves ONLY through `UnsavedChangesBar` (shown when something changed,
  «Bekor qilish» resets). No «Saqlash» button inside a card. Exceptions — actions that
  are not settings: «Parolni yangilash», connect/pay buttons, a dialog's own save.
- Rejected: per-tab header variants (big 48 px «hero» icons, status pill in the title)
  and a «Saqlash» button under every card.

## `UnsavedChangesBar`: saving on a settings page

`components/common/UnsavedChangesBar.tsx` sticks to the screen bottom when there are
changes. It is FULL content width (no right-side gap, owner 2026-12-04; the AI button is
in the header since 2026-12-18, so nothing floats over the bar). Do NOT put the card's OWN «Saqlash» button into a card inside a shared
form: even with a separate endpoint, make it a field of the form and call it from the
page save (`DispatchSettingsCard` → `handleCompanySave` in `SettingsPage.tsx`). No
guard spec: review by hand.

## Sidebar sections

The sidebar (`getNavItems` → `DashboardLayout` `SidebarNav`) groups entries under
non-collapsible section headings (`NavSectionKey`, owner 2026-12-04): untitled top
(home, own pages) · «Kundalik ish» · «Moliya» · «Nazorat» · «Korxona». A new item gets
the `section` of its topic (`inSection`). Rejected: one «Menyu» label over 50+ links.
- **Look (owner, 2026-12-18, after studying shadcn and Linear):** the heading is SMALL and
  PALE, the items are DARK, sections are separated by empty space only. Rejected: divider
  lines, bold black headings, a grey block per section.
- Collapsed sidebar: ONE icon per group, its pages open in a flyout (`CollapsedNavGroup`);
  before, every page was its own icon and the owner had 54. Toggle: the header button or
  Ctrl/⌘+B.
- Top of the sidebar (`SidebarBrand`): the Cleanet mark and name, under it the company name
  in up to two lines. Rejected (owner, 2026-12-19): a 16px company logo before the name — it
  cut the name and read as a second logo.
- The user card is only in the header (`HeaderUserMenu`), not in the sidebar too. Language
  and theme live in that menu; the theme is three inline icons, not a submenu.
- «Nazorat jurnali» is ONE item (`/audit`); the six journals are tabs in
  `pages/audit/AuditLayout.tsx`, each keeping its own `/audit/<name>` route.
- Report items read «… bo‘yicha» so they do not repeat main items («Buyurtmalar»).

## Settings page sections

**Structure (owner, 2026-12-04)** — the single source is `settings-nav.ts`
(`COMPANY_SETTINGS_GROUPS`, `PERSONAL_SETTINGS`, `PLATFORM_SETTINGS_GROUPS`):
- **Personal settings live in the name (avatar) menu** (`HeaderUserMenu`), for every
  role: Profil, Parol, Qurilmalar, Telegram, Bildirishnomalarim. When one of them is
  open, the settings left menu shows ONLY the personal items (never mixed with company
  ones). Staff roles therefore have NO «Sozlamalar» sidebar item (`getNavItems`).
- **Company settings: five groups** — Korxona · Ish qoidalari · Xodimlar · Xavfsizlik ·
  Ulanishlar. The owner's «Sozlamalar» opens `company`. A search box (item names AND
  card titles via `keywordKeys`) shows when a menu has 9+ items.
- Rejected: one list of 20 tabs with personal and company items mixed; the 26-card
  «Ish qoidalari» tab with a scroll-spy picker (~11 screens long).
- **Kept out on purpose:** the rewash rule stays on `/rewash` (rule and month result on
  one page — [rewash.md](../payroll/rewash.md)); incentives stay on `/incentives`.
- `?tab=` values are used by backend notifications (`face-login`, `subscription`,
  `sms`, `company-ai`) — do not rename them. Old `?tab=work-rules` → `rules-who`
  (`LEGACY_TAB_ALIASES`); link to the exact `rules-*` page instead.

Put a new card into the section of ITS topic, not at the end of the list.
- **«Ish qoidalari» has five PAGES** (`components/settings/WorkRulesSections.tsx`,
  ids `who`, `orders`, `places`, `control`, `logistics`; tabs `rules-<id>`):
  «Kim nima qiladi» · «Buyurtma va muddatlar» · «Sexdagi joylar» · «Nazorat» ·
  «Logistika». All five share ONE form and one save bar. (Doc term: Work rules.)
- **«Mijoz boti» has four SECTIONS, one visible at a time**
  (`components/settings/customer-bot-sections.ts`, ids `connect`, `customer`,
  `orders`, `ai`; URL `?section=`; agreed 2026-11-17):
  1. Ulanish: token, username, status; the how-to only for a not-yet-connected bot.
  2. Mijoz ko'radi: greeting, bot description, «ishlarimiz».
  3. Buyurtma va vaqt: features, working hours; the workshop working days and the
     service area are a SHORT view of the data in «Ish qoidalari» with a link, NOT a
     second copy.
  4. AI sotuvchi: only the switch and «AI suhbatlarni ko'rish» (openConversations); a
     note only when an action is needed (owner: «izohlar ko'payib ketdi» — «too many notes»). The price rule has NO option (the variant
     «narx aytmasin, «Narxlar» ga yo'naltirsin» was removed; owner: «nega tanlov?» — «why a choice?», 2026-11-18). «AI
     biladigan narsalar»: service-description state and Q&A with a «qanday ishlaydi»
     example (the AI does not copy an answer verbatim, it restates the meaning in the
     customer's language).
  - The bot status is ONE line on top (`CustomerBotStatusLine`). ONE form: switching a
    section keeps unsaved edits; «Saqlash» is `UnsavedChangesBar`.
- «AI suhbatlar» is not a page: see [leads/](../leads/README.md) (the old
  `/bot-conversations` redirects to `/order-requests?channel=telegram`).

## `HintTooltip`: an icon-only button gets a tooltip

`components/common/HintTooltip.tsx` says on hover what the button does («Ochish»,
«Yig'ish», «Nuqson rasmi»). The browser `title` is late and unstyled; `aria-label`
alone is for screen readers only. KEEP `aria-label` too (mobile/keyboard). No guard.

## `DetailPage`: ONE template for record pages

`components/common/DetailPage.tsx` (agreed 2026-11-28; the sketch is an internal
claude.ai artifact «Umumiy andoza», may not open outside). For ONE record's page
(customer, employee, vehicle, cash place, announcement …) and its edit form:
- `DetailHeader`: a «← <list name>» link («← Ro'yxat nomi») ABOVE the title; identity (picture/icon,
  title, status chips `DetailStatus`, icon facts `DetailFact`); on the right ONE main
  button + «⋯».
- optional summary row, then `DetailLayout`: sections on the left, «Ma'lumot»
  (`DetailFacts`) on the right; each section is a `DetailSection` (icon, name, one
  line of hint).
- A 2–4 option question in a form: `ChoiceCards` (cards with hints); save is sticky at
  the bottom.
- Titled inner cards are `DetailSection` too (Yo'qotish ishi, Buyum, Xodim, Mijoz);
  do not hand-write `Card` + `CardHeader` + `CardTitle` sections. Exception: the
  wash/packaging team card on an item (its own coloured header).
- The order page is the reference sample. A new detail page is built from these parts
  and added to the guard list in `detail-page.spec.ts`.

## Illustrations: `SceneIllustration` and `EmptyState`

Agreed 2026-11-19: items are volumetric, staff are characters, SVG drawn in code, no
library. **The picture must match reality.** Which picture for which state is decided
in ONE pure file, `components/illustrations/scene-rules.ts`: «kun tugadi» only for a
driver who worked today; a clean carpet only for a workshop that washed today; a full
rack only if the warehouse has items; the moon only in the evening (Tashkent time).
Used today: the driver's «Hozir» empty state (no address, carpet in the van = loaded
van `vanLoaded`) and stop/return to workshop, the washing queue, warehouse
sections (`EmptyState` / `PaginatedListView` `emptyIllustration`), «yuvilmoqda» and
«yo'lda» in the customer cabinet. Tables, finance, settings and problem lists get NO
picture.
- **`EmptyState` draws its own picture from the PAGE'S JOB**, not one basket
  everywhere (owner: «Chiqim ham, kassa ham bir xil» — «expenses and cash look identical»): the address maps to a domain (`emptyDomainFor`), every domain has ITS
  OWN picture (guard). A new page section goes into `DOMAIN_PREFIXES`; «not found» is
  `scene="notFound"`; the map is `mapEmpty`. `SearchX` / `ListFilter` are a magnifier
  over the domain's item, `Lock` is an icon. The domain → picture list lives in
  `scene-rules.ts` and its spec; do not copy it here.
- **The picture comes from the SECTION and the STATE, not the page path** (2026-11-22,
  owner: pictures were chosen by page, not by what the part shows). Sections under
  one parent path get their OWN domain (`/follow-ups/quality` → `quality`,
  `/follow-ups/complaints` → `complaints`, `…/quality-results` → `reports`). A "pick
  one" state matches WHAT opens in that pane: a conversation → `pickChat` (Murojaatlar),
  a card/job → `pickItem` (Shikoyatlar). If an empty list and an unselected pane sit
  side by side, only one gets a picture, the other text. Ask: "what is MISSING or
  awaited here now?"
- **Loading follows the same rule** (owner: "if it is a chat, use a chat-shaped
  loader" — «chat bo'lsa chatga mos loading qo'y»): a list is row-shaped skeletons (`InboxListLoading`, same size as
  `RequestRow`, no jumping); a thread is left/right bubbles (`ChatThreadLoading`); a
  workspace is header + chat + right column (`RequestWorkspaceLoading`). A lone «…» or
  a generic «Ma'lumot yuklanmoqda» does not go into a small panel. A hand-written
  `<Skeleton>` on a page is forbidden (guard `loading-state-usage.spec.ts`, allowlist:
  `PlatformAboutPage`, `customer-app/ui`); the shape component lives in `components/`.
- Do not draw an empty state by hand (no dashed box): use `EmptyState`. A
  non-existent address renders `NotFoundPage` (no silent redirect). Inside a known section (2026-11-30,
  owner: «not found pictures are all the same») it draws `searchEmpty` — the magnifier over THAT section's
  item (an SMS jo'natma: an SMS bubble); the lost van `notFound` is only for an unknown address.
- **SMS xabarnoma** (`/promo-sms`, domain `sms`): the empty picture shows what is MISSING —
  `promoSmsEmptyScene` (no text → `smsNoText`, under Eskiz review → `smsModeration`, no consenting
  customers → `smsNoConsent`, all set → `smsNoCampaigns`); the empty list shows «3 qadam» (rules, text,
  consent) with one primary button for the next step instead of zero metric cards. A finished state
  animates once; an ongoing process repeats slowly (`ill-*` CSS, static under reduced
  motion — «kamroq harakat»). A new scene is added to `SCENES` with a decision function and a test.
- **Dashboard green card** (`DashboardHero` → `scene`): large on the right on a wide
  screen; on a phone (and on a tablet if there is an `aside`) a SMALL copy next to the
  title so the buttons stay on the first screen. It is each role's CHARACTER with its
  own items (owner asked "do not just place elements, create a character" («faqat element qo'yib qo'yma, personaj yarat»); the items
  alone were rejected). One `Character` component (outline, clothes, headwear, hands,
  held item): owner `heroOwner` (suit, chart), operator `heroOperator` (headset,
  messages), cashier `heroCashier` (vest, money, till), driver `heroDriver` (cap,
  van), washer `heroWasher` (helmet, brush, carpet), on-site washer `heroOnSite`
  (house, bucket), packager `heroPackager` (apron, rack), super admin `heroPlatform`
  (laptop, companies). This is a role PICTURE, not a state: no data-dependent verdict.
- The card background is dark in both themes (dark green in light, graphite to deep green
  in dark since 2026-12-18; the bright green slab hurt the eyes), so parts must read on
  dark (the till body is white: a green body merged into the background). Green marks sit
  in a white circle. Chosen style and rejected variants:
  [ADR 0010](../../decisions/0010-auth-ui-platform.md#character-style-of-scene-illustrations).
- Guard: `scene-rules.spec.ts`. When checking by headless screenshot, a one-shot
  animation can stay on the first frame: check with `prefers-reduced-motion`.

## Page icons (2026-12-04)

One page — one icon: the sidebar item in `role-access.ts` and the page's
`PageHeader` use the SAME icon, and one icon never stands for two different
pages in one menu (e.g. `Users` was customers, drivers and the workforce report
at once; `HandCoins` was staff accounts and waivers). An icon must match the
meaning (`Wrench` for the price list and `Wind` for washing were replaced).
Rejected: a shared route→icon map module — not worth the indirection for ~50
items; check both places when you add or rename a page.

## Lines and sheet surfaces (2026-12-06)
- A bare `border` / `border-b` / `divide-y` takes `--color-border` from the base layer in `frontend/src/index.css`.
  Before that Tailwind 4 drew it in `currentColor`, nearly black. The owner called these «qora border». Write a
  colour only when the line means something (`border-primary`, `border-destructive`).
- A side sheet whose content is a plain list uses `bg-card` (white). `bg-background` is the grey page colour, and
  next to the page it blends in. A grey sheet is right only when it holds white cards
  (`MoneyGuideButton`, `CustomerResultsPage`).
- Pages are full width (owner 2026-12-06, «hamma sahifa w-full»): no `mx-auto max-w-*` on a page's root. The
  exceptions are the public legal page, `NotFoundPage` and narrow callback screens.

## Look of lists, header and messages (owner, 2026-12-18)
Palette from the logo: green, black, white.
- **Green** is for the main action button, the active menu mark, the page title icon and
  «ready». A selected segment tab and the current page number are BLACK (soft grey
  in dark theme): with both green nobody saw which one was the action.
- `PageHeader`: the icon stands in the title row, green, without a tinted tile.
- List page: search, filters, table and pagination sit in ONE card (`ListToolbar`,
  `PaginatedListView` with `toolbar`). Filters are grey; an active one has a black border
  and its own ✕ (`ClearMark`). Used on `/orders`; other lists move over one by one.
- Every order stage has its own colour and icon in the status badge. A restyle never drops
  icons, warnings or units that were already there.
- Date range: presets plus a two-month calendar (`range-calendar.tsx`, one month on a
  phone). Own grid (`calendar-grid.ts`): no new dependency.
- **AI assistant:** a soft green borderless pill in the header; the label stays (a bare
  icon says nothing to a new employee). The sheen runs once in 7 s and not under reduced
  motion. Rejected: the floating corner button (it covered the last table columns), grey
  ghost text, an outlined white button (it looked like «Sahifa haqida»). On phone the pill
  says «AI»; a lone sparkle in a pale circle was rejected (owner, 2026-12-20).
- **Notifications** (`NotificationBell`): «Hammasi / O'qilmagan» tabs (the server filters,
  `unreadOnly`); unread is a bold title and a dot, not a tinted row; loading is a
  row-shaped skeleton. Toasts (`sonner.tsx`, `NotificationToast`) are white cards with the
  meaning in the icon colour. Rejected: `richColors` (the whole card green or red).
- **Corners in the chat (owner, 2026-12-18):** everything you press is `rounded-md` (same as
  `Button`), every surface (composer, message, card) is `rounded-lg`. `rounded-full` is only for
  counters and the header AI pill. Rejected: pill links next to square suggestions and a round
  send button — three shapes in one answer.
- The page scrollbar stays in place on computers (`index.css`): Radix hid it when a menu opened
  and the docked panel and header jumped 6px. Rejected: `scrollbar-gutter` — Chrome on a Mac
  reserved no space.

## Dark theme (owner, 2026-12-18)
- Surfaces are neutral graphite and get LIGHTER with each layer: page → header and sidebar →
  card → popover (`.dark` in `index.css`). Green only for the action, the active mark and
  «ready». Rejected: the former all-teal theme (`#002a30`) — page, card and button were one
  hue and the owner called it suffocating; also rejected near-black.
- A coloured fill in dark is a soft tint of the same colour, `dark:bg-amber-400/12`. Never
  `*-950` (turns brown on graphite) and never `bg-black/*` (looks like a hole).
- The theme is saved on the account, so two browsers with one login switch each other.

## Opening screen (owner, 2026-12-18)
The logo drop fills with water while the app loads. It lives in `frontend/index.html`, not in
React: the page used to stay blank until the code arrived.
- `hideSplash` (`frontend/src/lib/splash.ts`) closes it after the first render, and
  `holdSplash` keeps it while the first page's chunk is still loading. No minimum
  time on purpose: it would cost everyone time on every refresh.
- `cssAfterSplash` (`frontend/vite.config.ts`) moves the stylesheet link below the splash,
  otherwise the browser paints nothing until the CSS is loaded.
- If the script or the language file fails to load, the splash shows the reason and a retry button.
- The Kabinet (`/tg`, `/c`) shows only the drop, no name: the customer knows the company.

## First load: pages and languages are separate chunks (2026-12-18)
One main file held every page and all four languages (9 MB, 2.35 MB gzip); staff open the
app on phones with slow internet. Now a page downloads only its own code and one language.
- **A page** is `lazyPage(() => import(…))` in `App.tsx` (`frontend/src/lib/lazy-page.tsx`), never a
  static import. Each page has its OWN `Suspense` with `LoadingState`. Rejected: one boundary
  around `<Outlet />` — the router navigates in a transition, so the old page froze and a tap
  looked broken on a slow network.
- `preloadFirstPage` downloads the shell, the page and the language together before the first
  render; otherwise they came one after another.
- **A language:** `t()` stays synchronous. `main.tsx` waits for the saved language and `setLocale`
  switches only after the new one arrived, so the store's `locale` is always loaded. Text in ANOTHER
  language (receipts, the Kabinet) calls `ensureLocale` / `useLocaleLoaded` first; read a
  dictionary with `dictFor`, not `resources[...]`.
- **A chunk that does not load** (`loadChunk` in `frontend/src/lib/load-chunk.ts`): if the server already has another
  version, the tab reloads ONCE per version; if not (no internet), the page shows the
  reason and a button. The response code says nothing: the server answers a missing file with
  `index.html` and 200. Rejected: reloading on every failure — without internet it ends on the
  browser's own error page.
- Wrap every other `import()` of UI code in `loadChunk` too. Guards: `lazy-page.spec.ts`, `load-chunk.spec.ts`.

## Phone

Most staff work from a phone, so every screen is checked at 360 px, per role.

- A page never scrolls sideways (2026-12-19). `src/index.css` gives every direct child of a
  `.grid` `min-width: 0`, because an unbounded phone column grew to its longest `truncate`
  line and the browser shrank the whole page. `<main>` is also `overflow-x-clip`. Rejected:
  writing `grid-cols-1` by hand in ~190 places (forgotten in the next one); `overflow-hidden`
  on `<main>` (breaks `sticky` panels).
- A list table becomes cards (2026-12-19): `<Table phone="cards">` shows the first named
  column as the title, the rest under it in two columns with their names, actions last; only
  the sort buttons of the header stay. Names come from the header (`cardCells`). Comparison
  tables in reports keep `phone="scroll"`. The order list has its own card,
  `OrderPhoneCard`, built from the SAME cells, so no badge or warning is lost. Rejected: a
  12-column table scrolled sideways; a hand-written `label` on every cell.
- The header has no menu button: the menu is «Boshqa» in the bottom bar, which is highlighted
  when the open page is not one of the bottom tabs. The header shows the brand and company.
- Header actions fill their row (`PageHeader`); `MetricCard` goes two per row, the label wraps
  and is never cut, an odd last card takes the full row.
- Filters open in ONE bottom sheet (`FilterSheet`, owner 2026-12-20): choices are visible
  buttons, the calendar opens only under «Boshqa oraliq», sorting is there too (`ListToolbar`
  `sort`, built with `listSort`; a card list has no header). A choice works at once, so the
  count on the bottom button is the list's own total; the button only closes the sheet.
  Chosen filters stay under the search, each with its ✕. The button is an icon: with a label
  the search was too narrow (owner, 2026-12-20). Desktop keeps filters in a row and the
  search takes the rest of the width.
  Every `ListToolbar` does this; give it to the list as `PaginatedListView` `above` (or pass
  `total`), otherwise the button has no count. `DateRangeFilter` alone opens its own sheet.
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
