# Login page

Applies to: `frontend/src/pages/LoginPage.tsx`, `frontend/src/components/login/**`, `frontend/src/components/preferences/**`, `frontend/src/lib/login-remember.ts`
Guard specs: `frontend/src/components/login/login-page.spec.ts`, `frontend/src/modules/face-auth/face-login.spec.ts`
Last verified: 2026-12-22

Face challenge and device sessions: [auth.md](../auth.md).

## Layout and behaviour (owner, 2026-12-22)
- **Form on the left, one example on the right.** `LoginForm` / `PasswordResetFlow` sit on the plain card surface;
  `LoginShowcase` (from `lg`) shows a sample «Bugungi tahlil» card, an AI answer and four areas. Below `lg` only the form.
  The owner picked this from three drawings. Rejected: a full-width centred card and a dark brand scene; also the old
  feature list, which named things the product does not have (branches) and never mentioned the AI.
- The cards are a DRAWING: fixed sample numbers in the locale files, no request, hidden from screen readers.
- **An error is shown once, inside the form.** `useLogin` has no toast: on a phone the toast covered the language switch.
- The language is chosen BEFORE signing in, so validation texts come from `t()` (`login-schemas.ts`), not from the
  Uzbek-only `loginSchema`.
- `HeaderPreferences`: the language button shows the full name (three Uzbek scripts look the same as «UZ»). A
  pick-one menu uses `DropdownMenuRadioItem`: check on the right, selected row filled.
- `login.form.forgot*` and `login.form.description` are used only by the frozen mobile app (same locale files): do not
  delete them because web has no user. The web reset flow uses `login.reset.*`.
