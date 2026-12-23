# Text on screen: separators, green text, tight rows

Applies to: `frontend/src/modules/text/join-text.ts`, `frontend/src/pages/**`, `frontend/src/components/**`, `frontend/src/i18n/locales/**`
Guard specs: `no-dot-separators.spec.ts`, `customer-no-dots.spec.ts`, `join-text.spec.ts`
Last verified: 2026-12-23

## Rules (owner, 2026-12-22)
- **No «A · B» in titles, names and descriptions.** A page title is one thing («Dazmol»); its section goes into the
  description sentence (`pageIntro` in `WorkshopLinePage.tsx`). A place with its area reads «Nozik qabuli, C»
  (`placeWithArea`). Two facts on one line are two spans apart, or one string from `frontend/src/modules/text/join-text.ts`:
  `joinLabels` (translated labels: commas, lower case inside the line), `joinSentences` («Yopdi: Umid. Izoh: …»),
  `withRole`; names and free notes — plain `join(', ')`. A count goes in brackets: «Arxiv (3)». Guard for all staff
  pages since 2026-12-23: `no-dot-separators.spec.ts`. Rejected: one comma rule everywhere — «A, Yopdi: B» read as a
  broken sentence.
- **Two dots stay, both DATA.** A stored address splits on « · » (`ADDRESS_SEP`, `splitFullAddress`), shown through
  `addressText`; staff notification templates (`notif.*`, `NOTIFY_SEP` on the server) split on it and drop empty facts,
  the reader sees one fact per line. So a single fact never contains « · »: «№ 10 · Abbos» came out as two lines.
- **The customer Kabinet and the customer bot follow the same rule** (2026-12-23). Server text: commas, «№ 12: holat,
  summa», a count or a note in brackets, a bilingual label with a slash («Til / Язык»). Stored text (address, old request
  details) goes to the customer through `withoutDots`; an AI answer passes it too. The old button text stays in
  `aliases`: an old keyboard may still be on the phone. Item variants that contain a comma are joined with «; »
  (`joinVariants`). Guard: `customer-no-dots.spec.ts`.
- **Name + role is «Umid Qodirov (Yuvuvchi)»; reasons are commas, the free note comes after a colon**
  (`formatRewashDisplay`).
- **A start → end range is `formatRangeCompact`** («16-dek, 04:30 → 08:30»); two full dates took three lines on a phone.
- **A description says what happens on this page**, in a full sentence. «Faqat parda» was rejected as unclear.
- **Green text is `text-primary` = `--text-color-primary`** (`#0a7a2e` on light, 5:1). The brand green `#14d34b` is
  2:1 on white: only for fills, borders and the logo (`text-[var(--color-primary)]` on a dark surface).
- **A card row with an edit action** uses `RowEditButton`: a pencil on the phone, a named button from `sm`. A named button
  at 360 px squeezed the value into three lines.
- **Four tabs on the phone** are equal columns with the count below (`phoneFourTabs`): side by side, the last tab left
  the screen.
- **Phone table cards**: `phoneHideEmpty` on `Table` drops «—» fields and lifts a lone «⋯» menu beside the card title.
