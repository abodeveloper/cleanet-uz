# Login page

Applies to: `frontend/src/pages/LoginPage.tsx`, `frontend/src/components/login/**`, `frontend/src/components/preferences/**`, `frontend/src/lib/login-remember.ts`
Guard specs: `frontend/src/components/login/login-page.spec.ts`, `frontend/src/modules/face-auth/face-login.spec.ts`
Last verified: 2026-12-22

Face challenge and device sessions: [auth.md](../auth.md).

## Layout and behaviour (owner, 2026-12-22)
- **Form on the left, one example on the right.** `LoginForm` / `PasswordResetFlow` sit on the plain card surface;
  `LoginShowcase` is shown from `lg`. Below `lg` only the form. Rejected: a full-width centred card, a dark brand
  scene, and the old feature list, which named things the product does not have (branches) and never mentioned the AI.
- **The panel is a picture: the AI in the centre takes signals from the whole company and names problems**
  (owner, 2026-12-22, after several rejected rounds; «AI kuchli va aqlli» is the feeling wanted). Signals: customer chat,
  driver, attendance by face, cash, customer rating, and the workshop one in amber. Below: the main finding (an order that
  may be late) and a list of short findings (`FINDINGS`: order count, rewash, packing). Drawings are in `showcase-art.tsx`.
- **Every card says WHAT it is in full words** (owner, 2026-12-22): «Mijoz bahosi», «To‘lov qabul qilindi», «№ 128
  buyurtma», never a bare number or name. No button on the finding: nothing can be pressed before sign-in.
- Rejected for the panel: a dark background; a problem about customers; a panel of staff roles; the carpet's journey; a
  phone with an AI chat; tiles «Joyida» with a list of late orders; a big revenue chart with signal rows (the AI was not
  felt). A new idea is agreed in words first, then drawn once, then built.
- The panel promises only what the product does: latest start time ([start-order.md](../workshop/start-order.md)),
  order count against the previous 30 days, unusual rewash count and stuck stage are real checks.
  No arrival time in minutes: the product does not calculate one. It is a DRAWING: fixed names and numbers in the
  locale files, no request, hidden from screen readers. The «Namuna» label was removed as unnecessary (owner,
  2026-12-22). The brand name in the title wears the primary colour.
- Six signals need room; on a small laptop four stay (`FULL` in `LoginShowcase.tsx`). Text is never scaled down. The dots
  move along the lines only when the system allows motion.
- **An error is shown once, inside the form.** `useLogin` has no toast: on a phone the toast covered the language switch.
- The language is chosen BEFORE signing in, so validation texts come from `t()` (`login-schemas.ts`), not from the
  Uzbek-only `loginSchema`.
- `HeaderPreferences`: the language button shows the full name (three Uzbek scripts look the same as «UZ»). A
  pick-one menu uses `DropdownMenuRadioItem`: check on the right, selected row filled.
- `login.form.forgot*` and `login.form.description` are used only by the frozen mobile app (same locale files): do not
  delete them because web has no user. The web reset flow uses `login.reset.*`.
