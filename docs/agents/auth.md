# Face login and device sessions

Applies to: `backend/src/modules/face-auth/**`, `backend/src/modules/auth/**`, `backend/models/face/**`, `backend/src/common/services/security-alert.service.ts`, `frontend/src/components/face-auth/**`, `frontend/src/modules/face-auth/**`, `frontend/src/modules/sessions/**`, `frontend/src/components/users/ActiveSessionsCard.tsx`
Guard specs: `backend/src/modules/face-auth/face-rules.spec.ts`, `backend/src/modules/face-auth/face-login-flow.spec.ts`, `backend/src/modules/face-auth/face-attempts.spec.ts`, `backend/src/modules/auth/session-revoke.spec.ts`, `frontend/src/modules/face-auth/face-login.spec.ts`
Last verified: 2026-11-30

New decisions and rules for this area go in THIS file, not in `AGENTS.md`.
Rationale ("why") for most rules below: [ADR 0010](../decisions/0010-auth-ui-platform.md).

## Face login: a password alone is not enough

Company setting `companies.face_login_required` (default `false` = today's
behaviour). When on, login = password + a face check done ON THE SERVER. The goal
is one thing: a stranger who learned the password must not get in. The device's
own Face ID does NOT do this (it verifies the device owner, not the account
owner), hence the server-side check.

**Two steps; the token is issued only in the second:**
1. `POST /auth/login`: correct password returns NOT a token but
   `{ faceRequired: true, challenge: { id, action, expiresAt } }`.
2. `POST /auth/login/face` (multipart: `challengeId`, `front`, `action`): a frame
   with a correct gaze and the requested action performed (`turn_left` /
   `turn_right`). On success the token carries `face: true`.

**Tokens are issued ONLY by `AuthService.signToken`.** `FaceAuthService` just
returns the user as "passed". Every path that RE-issues a token (profile, avatar)
must pass the current token's `face` flag along, otherwise saving a profile
would log the user out in a face-required company. A new token-issuing path must
pass the flag. Guard: `face-login-flow.spec.ts`.

**A token without face is NOT accepted** (`jwt.strategy.ts`): setting on and
`face` missing → 401. Consequence: turning the setting on closes EVERY session
opened with a password (the owner's too). Delay is at most
`SESSION_CHECK_TTL_MS`; the cache key includes the flag. Super admin is
exempt (see below).

## Decisions agreed with the user (ask before changing)

- **An employee with no face enrolled CANNOT log in** (message «Rahbaringizga
  murojaat qiling»). Why: [ADR 0010](../decisions/0010-auth-ui-platform.md#face-photo-storage-and-attempt-frames).
- **The photo is NEVER written to `/uploads`** (it is served publicly). Matching
  uses the face template (`embedding`, 128 numbers). A downscaled copy of the
  ENROLLED frame (480 px, `FACE_PHOTO_MAX_PX`, no EXIF) lives in the database
  (`user_face_profiles.photo`, `bytea`, `select: false`) so the owner can check
  whose face was enrolled. Served only by `GET /face-auth/users/:userId/photo`:
  owner, own company, with token, `no-store`; the client opens it as a blob and
  does not cache it (`FacePhotoLightbox`). Never expose a public URL. Templates
  enrolled before the photo was kept have `hasPhoto: false` until re-enrolled.
- **Rejected-attempt frames are kept ONLY for security reasons**
  (`isSecurityReject`: face mismatch / liveness failed / the two frames are
  different people). Quality errors (dark, «yuz topilmadi») and successful logins
  are NOT stored. Photos (two frames), not video; only the OWNER sees them;
  `FACE_ATTEMPT_RETENTION_DAYS` = 90 days at most.
- **Consent is mandatory** (`consent_at`): the face is biometric data. The consent
  text is DELIBERATELY SHORT: that the photo is stored and that login/attendance
  take pictures. The term («90 kun») and details are NOT in it, but the text must
  not hide storage. Guard: `face-login.spec.ts` checks "saved + photographed" in
  the consent text («saqlanadi + suratga olinadi») and «90» in `secureNote` / `privacy`.
- **The owner cannot ENABLE the setting without their own face**
  (`assertCanEnable`) and cannot delete their own face while it is on (would lock
  themselves out).
- **Super admin is never face-checked** (platform account). The platform can only
  turn the setting OFF (`PATCH /companies/:id`, `false`) to rescue a company whose
  owners are all locked out; turning it on is the owner's alone. UI: the company
  page on the platform shows a warning and the «Yuz orqali kirishni o'chirish»
  button (`useDisableCompanyFaceLogin`).
- **OTP password reset does not bypass the check**: it issues no token; login
  still goes through both steps.
- **An old client** (does not send `faceCapable`) gets no token, only «Ilovani yangilang». It used to save a tokenless reply as «kirdim» («I logged in»). (Mobile is frozen but this is a server rule.)

## Attempt incidents: a work queue, not a log (IMPORTANT)

Most rejections are the employee themselves. One row and one alert per attempt
would bury a real attack in noise. So: `face_attempt_incidents` (INCIDENT) +
`face_login_attempts` (attempts and frames), `FaceAttemptsService`.
- Attempts on one account within 15 minutes (`FACE_INCIDENT_GROUP_MS`) = ONE incident.
- **Auto-close only on a hard FACT** (`attemptExplainedBySuccess`, pure function):
  the same challenge passed, OR the person logged in with a face within 30 minutes
  (`FACE_INCIDENT_AUTO_CLOSE_MS`) and the face template of the rejected frame is
  that person's. NOT by device/IP (shared PC and Wi-Fi in a workshop; a colleague's
  attack would be hidden). For liveness (`spoof`) face matching does NOT apply
  (the on-screen picture IS the employee's face): closed only by that same challenge.
- **One alert per incident, only if the challenge ended WITHOUT passing**
  (attempts used up: immediately; abandoned: after the window, via the `notifyDue`
  cron). `notified_at` is claimed atomically. If the employee passes on the next
  try, no alert is sent. The owner's queue shows only incidents that were alerted.
- Owner decision: «Xodimning o'zi» / «Begona odam». **«Xodimning o'zi» deletes the
  frames AND the templates IMMEDIATELY** (also on auto-close): no reason to keep
  biometrics unless it is a stranger. «Begona»: evidence kept 90 days; the dialog
  offers next steps (sign out of all devices, new password). A decision is final.
- **Risk level is NOT a verdict** (`assessIncidentRisk`, pure function). The system
  never says "stranger" itself: a face mismatch only means "the model did not
  recognise". «Yuqori xavf» comes from facts: the face resembles the enrolled one
  not at all (`FACE_STRANGER_SIMILARITY` = 0.2), not live but the face is the
  employee's (on-screen picture), other accounts were tried from the same IP
  within 10 minutes. An "unknown device" (absent from login history) alone is NOT
  high risk, only a reason («Notanish qurilma» — «unknown device»); with no login history it is not mentioned at all. The
  level sets queue order, alert title («ehtimol, parol boshqa odamda») and reason
  text; the owner decides. A «probably the employee» label is deliberately absent.
- More than 20 attempts per account per day (`FACE_ATTEMPT_PHOTOS_PER_DAY`) are
  recorded without photos. An error in this service must NOT change the login
  response (the attacker must not see a difference; the employee must still get in).
- UI: «Sozlamalar → Yuz orqali kirish», below it `FaceIncidentsCard` («Qaror kutmoqda | Tarix», plain-words summary first). The alert link is
  `?tab=face-login&incident=<id>` (owner only; no link for the account holder).
  Resolve: `POST` `incidents/:id/resolve` on `face-auth.controller.ts`.

## One pure verdict function

`face-auth/face-rules.ts` → `judgeChallenge` (thresholds live there too). The
ORDER is deliberate: first QUALITY (no face / small / not looking straight: retry,
no signal), then the ACTION, then SECURITY (frames are different people /
liveness / face mismatch). Otherwise a real employee in a dark room would be
reported as a "stranger" («begona yuz» — «foreign face»). A security reject fires `security_face_rejected`
(owners + account holder): password right, face wrong = sign of a stolen password.
The user sees ONE identical message for all three security reasons (do not tell an
attacker which check caught them).

**A challenge is single-use:** 2 minutes (`FACE_CHALLENGE_TTL_MS`), 3 attempts
(`FACE_CHALLENGE_MAX_ATTEMPTS`); the attempt is counted BEFORE frame analysis by an
atomic `UPDATE` (the heavy model call cannot be repeated endlessly). The action is
random, so a pre-recorded video does not know the direction.

**The frame MUST NOT be mirrored (IMPORTANT).** The server reads the turn direction
from 5 landmarks (`headPose` → `yaw`, `expectedYawSign`): when a person turns to
THEIR left the nose shifts right in the picture. The web view is drawn mirrored
(`FaceCameraView`, `-scale-x-100`) but `capture()` takes the frame UNmirrored.
Adding a mirror to the canvas makes every second login fail with «buyruq bajarilmadi». Guard: `face-login.spec.ts`.

## Models

`backend/models/face` (+ `NOTICE.md`): YuNet (detection), SFace fp32 (template),
MiniFASNet ×2 (liveness); all commercially licensed. SFace is 38 MB and NOT in the
repo: `npm run face:models` (also in the Dockerfile). InsightFace weights are
non-commercial: not used. On a server without models (`engineReady = false`) the
setting cannot be enabled. A change of `FACE_MODEL_VERSION` makes old templates
count as "not enrolled".

## Camera screen and enrollment UI

**The camera screen is FULL-SCREEN** (`FaceScanScreen`, shared by the login challenge
and enrollment): dark background, big circle in the middle (ring = progress), steps
on top, one main button at the bottom. The shell sets the `dark` class itself (dark
even in a light theme) and is portaled into `document.body` (a `fixed` screen inside
the login card's `transform` does not cover the viewport). The note about stored
frames appears ONLY at login and says it openly: if the face is not confirmed, the
frames are kept 90 days for the owner. In the settings tab use a soft background
(`bg-muted/40`), not borders (`border` looks harsh in the dark theme).

**The ONLY place a face is enrolled: «Sozlamalar → Xodimlar yuzlari»**
(`?tab=faces`, `StaffFacesCard`). A face belongs to the employee and is enrolled
once; two INDEPENDENT features use it: face login and attendance. Do NOT put a second
copy of the list into other tabs; instead the face opens WHERE it is shown via
`useStaffFace` (view, enroll/replace, delete: one hook with its dialogs). The
attendance table's «Yuz» cell uses it: «Kiritilgan» opens a menu (view photo /
replace / delete), «Yuzni kiritish» opens the camera at once. A new place that shows
face state must use `useStaffFace`; do not write your own dialog (consent, cache and
alert rules would diverge). The «Yuz orqali kirish» tab shows state in its steps and
links to the list (`FACES_TAB_HREF`). Cache keys are shared (`face-staff.ts`); a
face change also refreshes the attendance queries.
- Owner evidence: the old tab sent people to another feature's page that is switched off for face enrolment; the owner said «juda chalkash — bular mustaqil funksiyalar» («very confusing — these are independent features»). An interim variant had only a link to another tab; the owner: «kiritilgan yuzni o'sha joyning o'zida ko'rmoqchi bo'ladi-ku» («they want to see the enrolled face right in that place»).

**Staff list, only when the setting is ON.** A face-less employee cannot log in, so
this is an ACCOUNT state: in the «Hisob» column a red «Kira olmaydi — yuzi yo'q»
instead of «Ochiq» (click opens the enroll dialog via `useStaffFace`), and in the
filter «Yuzi kiritilmagan» (`isActive=no_face`). `GET /users` sends `faceMissing`
only for `faceLoginRequired` companies. There is deliberately NO separate «Yuz»
column (table is already full; most companies never use faces; with attendance only,
a face-less employee still logs in).

**Settings tab:** «Sozlamalar → Yuz orqali kirish» (`FaceLoginSettingsTab`): switch,
steps, rejected attempts. Before enabling, the steps show how many employees have no
face. After enabling the client signs itself out (does not wait for the server
reject). Mobile has LOGIN only (two photos via the system camera,
`expo-image-picker`; no new native module for a live view); enrollment and the
setting are web-only. Pure layer shared by web and mobile:
`frontend/src/modules/face-auth/face-login.ts`.

## Guessing a password or a reset code (2026-12-25)

- **Reset code** (`AuthOtpService`): at most `OTP_DAILY_MAX` codes per phone per day on
  EVERY channel (the cap used to cover paid SMS only, so a Telegram-linked account
  could be guessed for days); an attempt is counted BEFORE comparing by an atomic
  `UPDATE` (parallel requests used to pass the limit); the code comes from `randomInt`.
  It stays 4 digits: the approved Eskiz template fixes the length.
- **Login** (`LoginAttempts`): `LOGIN_MAX_FAILURES` wrong passwords per PHONE in
  `LOGIN_WINDOW_MS`, on top of the per-IP `@Throttle`. Past the limit only an address
  the person logged in from in the last 30 days still works (`hasRecentLoginFrom`).
  Rejected: locking the account for everybody, because a stranger could then keep an
  employee out on purpose. An unknown phone gets the same answer.
- Kept in memory (one backend instance); a deploy resets it.
- **Common passwords** (`isCommonPassword`): refused wherever a password is SET
  (`IsNotCommonPassword` on the DTO) — ten tries are enough for `123456`. Not checked at
  login, so nobody with an old simple password is shut out. Rejected: requiring capitals
  and symbols, because staff type the password on a phone.
- Guards: `auth-security.int.spec.ts` (real Postgres, run it yourself),
  `login-attempts.spec.ts`, `common-password.spec.ts`.

## A staff record inside another response (2026-12-29)
- `User` is joined into orders, payments and the activity log and goes out whole. `passwordHash` is `select: false`
  (read only by `AuthService.passwordMatches`) and `User.toJSON` drops `USER_PRIVATE_FIELDS`: salary, chat id, schedule.
- A new private column on `User` goes into `USER_PRIVATE_FIELDS`. Spreading (`{ ...user }`) skips `toJSON`: do it only
  where the role check already allows those fields (`UsersService`).
- Rejected: a `select` list in every query; over 60 places join a staff record and one forgotten list leaks again.

## Device sessions: a password change signs the others OUT

Every login is a `user_sessions` row; the token carries `sid`; `JwtStrategy` checks
on each request that the row is not closed. (Before: tokens were signature-only, so a
second device worked up to 7 days after a password change.)
- The bug was shown by the owner as «parol o'zgarsa profildan chiqib ketmayapti» («after a password change the other profile is not signed out»).

**When a session closes** (`SessionRevokeReason`):
- the user changed their password: all EXCEPT the current device (`exceptSessionId`);
- reset by SMS, or owner/platform set a new password: ALL;
- account blocked or employee dismissed: ALL (else an old stolen session would
  revive on reopening);
- role changed (2026-12-25): ALL. Permissions come from the role IN THE TOKEN, so a
  demoted manager kept manager rights for up to 7 days. `JwtStrategy` also rejects a
  token whose role differs from the database (safety net for other paths). Rejected:
  silently swapping in the new role, because the open screen would keep the old menu;
- manually: «Chiqish», «Chiqarish», «Boshqa qurilmalardan chiqish».

**Closing does THREE things together** (`SessionsService.close`), else «chiqarildi» ("signed out")
is half-done: the row + the check cache (the next request is 401 at once, no 30 s
wait); a `session_revoked` event on the open SSE stream, which is then cut (screen
goes to login); the push token registered by that session is deleted (the signed-out
phone gets no alerts).

**Old tokens (no `sid`)**: tokens signed before `users.legacy_tokens_invalid_before`
are rejected. If the current token is old, a password change closes it too, so
`changePassword` returns a new token for this device and the client MUST SAVE it.
The column becomes redundant once old tokens expire (token TTL 7 days); cleanup is a
separate task.

**First login is NOT a "new device" («yangi qurilma»).** `users.first_login_at` is written atomically
(`markFirstLogin`); the first login sends the owner `security_first_login` («Xodim birinchi marta kirdi»); «Yangi qurilmadan kirish» only for someone who logged in
before. In the staff list «Faollik» column «Hali kirmagan» (yellow, «Hisob ochilgan: …») is distinct from "long absent" (`hasNeverSignedIn`, web and mobile). Migration `1792560000000-UserFirstLogin` backfills existing staff from the journal, sessions and last activity.

**There is deliberately NO "one account, one device" limit** («Bitta akkaunt — bitta qurilma»; agreed with the
user). If ever needed: "one web + one phone" («bitta web + bitta telefon»). Several people on one login show in
the «Faol qurilmalar» list; the owner signs them out.

**Profile reaches other devices at once.** `updateProfile`, avatar set/delete call
`announceProfile` → the stream gets `{ kind: 'profile' }` (no data, just "re-fetch");
the client refreshes with `GET /auth/me` (web `useRealtimeStream`, mobile
`use-realtime-stream`). Fallback: the web page also re-fetches on open and on window
refocus (at most once a minute): catches a dropped stream and the company logo. A
new path that changes the profile must call `announceProfile`. Why: the client kept the profile (photo, company name) in its own memory with the token and did not «qayta so'ra» («re-request») it, so a photo changed on one device stayed stale on the other until the next login (found by the owner).

**Rules:**
- A new password-changing path must call `sessions.revokeAll(...)` (the guard looks
  for it after `\w+.passwordHash =`).
- Every token-issuing place is `signToken(user, sid, face)`: pass `sid` (profile/avatar
  re-issue), else the device "disappears" from the list.
- A new SSE connection must subscribe to the session channel too.
- A token in the address (`?token=`) works ONLY on `STREAM_PATH`
  (`streamQueryToken`, 2026-12-25): addresses land in server logs and shared links,
  the token lives 7 days. Before that every endpoint accepted it.
  Guard: `stream-token.spec.ts`.

**UI:** web «Sozlamalar → Qurilmalar» (`?tab=devices`) and «Faol qurilmalar» on the
staff page (owner only): one component `ActiveSessionsCard`; mobile
`app/settings/devices.tsx`. Shared layer `modules/sessions` (device name
`describeSession`). Mobile login sends `clientPlatform` and `deviceName` (RN gives
no browser User-Agent).
