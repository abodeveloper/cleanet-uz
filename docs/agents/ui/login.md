# Login page

Applies to: `frontend/src/pages/LoginPage.tsx`, `frontend/src/components/login/**`, `frontend/src/components/preferences/**`, `frontend/src/lib/login-remember.ts`
Guard specs: `frontend/src/components/login/login-page.spec.ts`, `frontend/src/modules/face-auth/face-login.spec.ts`
Last verified: 2026-12-22

Face challenge and device sessions: [auth.md](../auth.md).

## Layout and behaviour (owner, 2026-12-22)
- **Form on the left, one example on the right.** `LoginForm` / `PasswordResetFlow` sit on the plain card surface;
  `LoginShowcase` is shown from `lg`. Below `lg` only the form. Rejected: a full-width centred card, a dark brand
  scene, and the old feature list, which named things the product does not have (branches) and never mentioned the AI.
- **The panel tells one story: the AI checked every area and found a problem in the WORKSHOP.** Six areas, five of them
  «Joyida», the workshop one linked to a card: which orders are late, at which stage, what to do first. Light
  background (owner, 2026-12-22, second round). Rejected: a dark panel; a problem about customers (the workshop is the
  daily pain); a panel of staff roles; the carpet's journey; a phone with an AI chat; three unrelated findings with a
  cash shortage and a revenue answer.
- The panel promises only what the product does: late orders are a real analysis finding, and the assistant can mark an
  order urgent after a confirmation. It is a DRAWING: fixed numbers in the locale files, no request, hidden from
  screen readers, labelled «Namuna» because staff see it daily and must not take the numbers for their own.
- **An error is shown once, inside the form.** `useLogin` has no toast: on a phone the toast covered the language switch.
- The language is chosen BEFORE signing in, so validation texts come from `t()` (`login-schemas.ts`), not from the
  Uzbek-only `loginSchema`.
- `HeaderPreferences`: the language button shows the full name (three Uzbek scripts look the same as «UZ»). A
  pick-one menu uses `DropdownMenuRadioItem`: check on the right, selected row filled.
- `login.form.forgot*` and `login.form.description` are used only by the frozen mobile app (same locale files): do not
  delete them because web has no user. The web reset flow uses `login.reset.*`.
