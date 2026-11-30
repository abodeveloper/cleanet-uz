# Cleanet mobile app: guide

**Mobile development is FROZEN (2026-11-01, owner decision).** WEB is finished first;
mobile comes later, not in parallel. Do not write new features or screens into
`mobile/`, do not adapt them "for mobile too" (do not plan «mobilda ham» — «on mobile too»), and do not hand-fix mobile when the
shared `frontend/src/modules/*` change. Rationale:
[ADR 0010](../docs/decisions/0010-auth-ui-platform.md#mobile-development-freeze).
What follows is a reference for the existing app.

Expo (SDK 54) + React Native 0.81 + expo-router. **Before writing code read the
documentation of exactly this version:** https://docs.expo.dev/versions/v54.0.0/

## Stack

| Layer | Choice | Why |
| --- | --- | --- |
| Navigation | `expo-router` (file-based) | Routes are written the same as on web: deep links and AI links work on both platforms |
| Styling | NativeWind v4 (Tailwind) | Web token names (`bg-card`, `text-muted-foreground`) work as-is; no runtime computation |
| Data | `@tanstack/react-query` | Same cache keys as web: shared hooks work unchanged |
| Sheets | RN `Modal` (`~/components/ui/Sheet`) | Bottom sheet. `@gorhom/bottom-sheet` was removed because it was never opened in this app |
| Lists | `@shopify/flash-list` | Smooth scrolling in long queues |
| Animation | `react-native-reanimated` | Skeleton, toast and layout transitions do not block the UI thread |
| Charts | `react-native-svg` (our own primitives) | No heavy chart library needed; colours come from theme tokens |
| Realtime | `react-native-sse` | The browser `EventSource` does not exist in RN; the backend SSE endpoint is the same |
| Push | `expo-notifications` + Expo Push | SSE does not work while the app is closed: the message arrives as a system banner |

## Code SHARED with web (IMPORTANT)

`frontend/src/modules/*` is the domain layer: axios calls, zod schemas, types and
react-query hooks. It has no DOM and no react-router, so it runs in React Native
unchanged and **is never copied**. Metro aliases are in `metro.config.js`, the
TypeScript counterpart in `tsconfig.json`. Translations are shared too
(`frontend/src/i18n/locales`). There are NO copies: Metro links the very same files.

| Import | Comes from |
| --- | --- |
| `@/modules/*` | `frontend/src/modules` (shared) |
| `@/schemas/*`, `@/api/types` | `frontend/src` (pure zod/types) |
| `@/api`, `@/lib`, `@/stores`, `@/i18n`, `@/components` | mobile `src/` (platform-specific: axios client with SecureStore token, toast, i18n store, design system) |
| `~/*` | mobile `src/` |
| `shared-locales/*` | `frontend/src/i18n/locales` (translations) |
| `lucide-react` | automatically mapped to `lucide-react-native` |

If a shared file asks for a package such as `react`, Metro takes it from the
**mobile** `node_modules`: otherwise the app would have two Reacts and hooks would
break (`resolveRequest` in `metro.config.js`).

**The shared layer must not depend on UI.** If a file in `modules/*` imports a web
component (e.g. `@/components/ui/badge`), mobile cannot read it. Keep pure
data/logic in a separate file and let web layer its own styling on top. Samples:
`modules/reports/waiver-type-ids.ts` and `modules/notifications/notification-icons.ts`.

**Two files are tied to web: do not import them:**
- `modules/auth/hooks/useAuthMutations.ts` (react-router-dom)
- `modules/notifications/hooks/useRealtimeStream.tsx` (import.meta + sonner)

So instead of the **barrels** `@/modules/auth` and `@/modules/notifications` use a
deep import (`@/modules/auth/api/auth.api`).
(Docs follow the code: the real file is `.tsx`. The comment in `metro.config.js` still
says `useRealtimeStream.ts`: a stale name in code, to fix in a separate job.)

## Account shell (profile / settings)

One model, no duplicates:

| Point | Job |
| --- | --- |
| `AppTopBar` avatar | Settings (Account) |
| `AppTopBar` bell | Notifications: the **only** entry |
| «Yana» profile card + Hisob | Settings + **sign out** |
| Settings | Profile, password, theme/language, company… |

Theme/language only in Settings. Notifications are not repeated in the «Yana» list.
Sign-out is not in Settings, only in «Yana».

## Dashboard (home screen)

The same mobile shape for every role (not a 1:1 of the web grid):

1. **Quick action** (CTA): new order / cash / tasks
2. **Attention**: work that needs a hand now (`AttentionRow`)
3. **Metrics**: in `MetricGrid`, same sections as on web (owner: «Moliya» + «Ish jarayoni»; driver: «Yetkazish shoshilinchligi»)
4. **My stats**: `MyStatsSection` (`variant="pay"` for operator/cashier)

**Content is the same as web.** The role switch in `app/(tabs)/index.tsx` covers the
same eight roles as `frontend/src/pages/DashboardPage.tsx`, and each role file reads
side by side with the web panel. If you add a metric to a web panel, add it to the
mobile file too, otherwise the employee sees a different number on the phone.

Field staff's CTA is the task list (`TasksHero`), same as the web hero button.

**No capability that does not exist on web is created on mobile.** A short-ID scanner
(camera + manual entry) used to be here; web has no such flow, so an employee would
work differently on a phone. It was removed; a new feature goes to web first, then
mobile.

**Trap:** `MetricGrid` splits children into rows of two. A fragment (`<>…</>`) counts
as ONE child, so it is unwrapped (`flattenCards`) so conditional cards do not fall
into one column.

Bottom-bar badges (`useTabBadges`): workflow / calls / cash / tasks, from the same
source as the web sidebar queues.

## Menu: DERIVED from the web MENU

`src/lib/role-access.ts` (`mobile/src/lib/role-access.ts`) is a re-export of `frontend/src/lib/role-access.ts`. So a
new sidebar item appears in the mobile «Yana» list immediately. `src/lib/nav.ts`
only decides which of them go into the bottom bar. Mobile routes are written like
web paths (`/my-account`, `/debtors`, `/cash-handover` …).

**At most 5 items in the bottom bar** (the last is «Yana»). A hard limit: from the
sixth, labels shrink to unreadable.

## Translations

Translation files are shared with web (`frontend/src/i18n/locales`). A new key goes
into **all four languages**; mobile-only text goes into the `mobile.*` section.

`t()` has NO `defaultValue`: if a key is missing the key itself shows on screen.
`npm run check:i18n` (written `mobile/npm run check:i18n` in the old docs: run inside `mobile/`) catches this before the build.

## UI rules

- Screens take components only from `~/components/ui`. Do not create new variants:
  extend the existing one (the project's general rule: reuse existing components).
- Touch target at least 44 pt (`Button`, `ListRow` are tuned for it).
- A haptic after an important action (`haptic="success"`): in the workshop the action
  is felt even without looking at the screen.
- An irreversible action goes through `ConfirmSheet`: accidental taps are likelier on
  mobile than with a mouse.
- Colour only from theme tokens (`bg-card`, `text-destructive`). Dark mode works by
  itself.
- **Radius: three roles, no others:** container (card/sheet) `rounded-2xl` 14px,
  control (button/input/chip) `rounded-xl` 12px, small icon wrapper `rounded-lg`
  10px, pill (badge/avatar/FAB) `rounded-full`. Before, one screen had five different
  corners and sizes were twice the web's: mobile looked like a different product.
- **A number over an icon (`CountBadge ring`):** the badge sits at the top-right
  corner of the ICON, not of the icon wrapper, and gets a ring in the panel colour. A
  badge without a ring merges with the focus pill, and on the wrapper corner it
  "hangs" («osilib») detached from the icon (both happened).

### Opacity scale (trap)

A value not divisible by 5 such as `bg-primary/12` does NOT exist in default
Tailwind: the class silently drops and the background becomes transparent (status
pills had turned into plain text). `tailwind.config.js` opens the full 0–100 scale,
but still use 5-step values.

### Shape of a list screen

Web has a table + pagination; mobile uses neither (11 columns do not fit 390 pt, a
page number is too small for a finger). Infinite scroll instead, but `InfiniteList`
gives back three things the table gave: a **result panel** (how many found +
clear filter), **date sections** (`groupByDate`: Bugun/Kecha/date) and **swipe
actions** (`swipeActions`) + a «Yuqoriga» button on a long list. A new list screen
must provide all three.

The order is always the same: `AppTopBar/ScreenHeader` → `SearchField` → `FilterBar`
(date + extra filters + sort) → `FilterChips` (main filter) → `InfiniteList` → `Fab`.

Sorting on web works by clicking a column header; mobile has no table, so the sort
chip in `FilterBar` opens a sheet (`useListFilters(..., { sort })`). The column list
matches the web page; the backend `sortBy` values are shared.

- **The create action is in the `Fab`, not the header.** On a 390 pt screen the
  top-right corner is the farthest point from the thumb. If you add a `Fab`, pass
  `hasFab` to the list, otherwise the last card sits under the button.
- Filter state is in `useListFilters` (`~/lib/use-list-filters`). The `params` shape
  equals web `useListFilters`: one backend contract.
- An empty result with a filter on shows `common.emptyFiltered.*` and a «clear» button.

### Action conditions are not written in two places

«Bu tugma qachon ko'rinadi» ("When is this button visible") conditions live in a shared module:
`modules/orders/order-actions.ts` → `resolveOrderActions(order, roles)`. The web page
and the mobile action sheet BOTH call this function.

Before, mobile computed on its own ("show if not closed" — «yopilmagan bo'lsa ko'rsat») and so offered «close» («yopish») for an
unwashed order and «assign a courier» («yetkazuvchi tayinlash») for an unpackaged one: the employee got a server
error. A new action's condition goes into that module, not into a screen.

### Do not "translate" a web component («tarjima qilmang»)

Copying web visuals one-to-one does not work on mobile. Example: the 10-step
horizontal stepper in order details: labels do not fit 390 pt, unlabeled dots say
nothing and repeat the status pill above. The mobile variant must answer another
question: **what is happening now and what is next**: the status name, a progress
line, «Keyingisi: …» (`OrderStatusCard`). Same data, different shape.

### Date/time fields

Screens do NOT use `@react-native-community/datetimepicker` directly: use `DateField`
(date or `mode="datetime"`) and `DatetimeField` (`datetime-local` text value). Two
reasons, both real bugs:

- **Android has no `mode="datetime"`.** The library has only `date` and `time`
  dialogs; passing `datetime` crashes the app on dismissal with «Cannot read property
  'dismiss' of undefined». The shared component opens the date → time chain
  imperatively on Android.
- **The iOS `display="inline"` picker does not close itself.** Without an «Qo'llash»
  (apply) button the user cannot leave it (it was so on 7 screens).

### Tone plumbing

`Card tone="destructive"` does not fill the card: it puts a coloured stripe on the
left edge. Also pass `iconTone` to the `CardHeader` inside, or a red card shows a
green icon.

For a one-line warning use **`Callout`**, not a card.

### No shadow on a rounded surface on Android (trap)

The Android system shadow (`elevation`) ignores colour and leaves a **dark smudge** on
rounded corners. So `shadow.card` and `shadow.overlay` (toast) are `elevation: 0` on
Android: the card is separated by a 1px border (Material 3 «outlined card»). iOS keeps
a soft coloured shadow. `shadow.float` (round FAB) and `shadow.bar` (rectangular
panel) stay: no artefact on these shapes.

Second rule: shadow and clipping not in one View:

- the outer View: shadow + `rounded-*` + background + border (NO `overflow-hidden`)
- the inner View: `overflow-hidden rounded-*`, with the child that needs clipping
  (tone line, press layer) inside

If clipping is not needed (`MetricCard`), do not set `overflow-hidden` at all; give
the press layer its own `rounded-*`.

### Size traps

- `MetricCard` shrinks the value font by the number of characters
  (`adjustsFontSizeToFit` does not work in RN Web). The label always reserves two
  lines so numbers align across side-by-side cards. **`MetricGrid` picks the step**,
  not the card: the size for the longest value applies to all, otherwise «37» next to
  «4 820 000 so'm» would get two fonts and two heights. So **do not mix money and
  count cards in one grid**: counts would drop to the money size and look tiny (the
  platform dashboard has two grids).
- `SegmentedControl` scrolls horizontally with more than 3 (or very long) labels.
- The bottom bar height must fit icon + label + react-navigation's 5px (see the
  comment in `app/(tabs)/_layout.tsx`), else the label is squeezed by flex and
  clipped.
- Tab label abbreviations are in `TAB_LABEL_OVERRIDE` in `nav.ts`: menu names do not
  change.

## Visual check

`./scripts/web-preview.sh` exports the app to `react-native-web`
(`.expo/web-preview`). Then open it in Playwright at 390×844 and take screenshots:
static files and API responses can both be served with `page.route` (no server
needed). **Look** at layout/style bugs this way, do not guess.

Note: the export is for checking only: the target platform is mobile.
`react-native-web` draws some things differently (e.g. the `Switch` thumb colour), so
confirm suspicious native-specific cases with `npm run bundle:check` and on a device.

## Realtime and push

They complement each other and both connect in `RealtimeBridge` in `app/_layout.tsx`:

- **SSE** (`useRealtimeStream`): while the app is open: the unread count, toast, task
  lists and operation boards refresh. When the app goes to background the connection
  closes (battery); on return it reconnects and active queries refresh.
- **Push** (`usePushNotifications`): while the app is closed. The token is sent to the
  server on every login and deleted on sign-out: if another employee logs in on the
  same phone, the previous one's alerts must not reach them.
- When the app is in the foreground the push banner is **not shown**: there is already
  an SSE toast (`setNotificationHandler`).
- Deep link: `data.url` (same as web), fallback `orderId` / `customerId`
  (`notification-href.ts`). Tapping an SSE toast goes to the same path.

Backend side: `NotificationChannel.PUSH` (the fourth channel), `channels/push.channel.ts` (`notifications/channels/push.channel.ts`),
table `user_push_tokens`. Push obeys the topic setting: a company can turn it off in
«Sozlamalar → Bildirishnomalar», so the "Notification topics" («Bildirishnoma mavzulari») rule applies to push when
you add a notification (see [notifications/](../docs/agents/notifications/README.md)).
No push to customers: they do not use the app.

## Commands

- `npm start`: Metro
- `npm run check`: i18n guard + TypeScript
- `npm run bundle:check`: actually builds the iOS and Android bundles (alias and Hermes
  problems show up here)
