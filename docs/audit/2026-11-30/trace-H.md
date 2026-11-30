# Trace H: auth-security, conventions, platform, mobile

Unit ID = row number of the audit table in `H-auth-conventions-platform.md` (H-1 … H-84). Sources: `conv:` conventions.md, `mob:` mobile.md, `auth:` auth-security.md, `pl:` platform.md (line numbers of the frozen snapshots).
Anchors: A = `docs/agents/auth.md`, P = `docs/agents/platform.md`, B = `docs/agents/ui/i18n-brand.md`, C = `docs/agents/ui/components.md`, M = `mobile/AGENTS.md`, ADR = `docs/decisions/0010-auth-ui-platform.md`.

| Unit ID | Source line | Target |
|---|---|---|
| H-1 | conv:6 | dropped: H-R1 |
| H-2 | conv:8 | docs/agents/ui/i18n-brand.md#brand-name-and-mark (why: ADR#language-alphabet-font-and-the-sign) |
| H-3 | conv:12 | docs/agents/ui/i18n-brand.md#brand-name-and-mark |
| H-4 | conv:20 | docs/agents/ui/i18n-brand.md#brand-name-and-mark (H-S4: `deploy/docker-compose.yml`, no `cleanet_uploads`) |
| H-5 | conv:26 | dropped: H-R1 |
| H-6 | conv:33 | docs/agents/ui/i18n-brand.md#order-number-no-12-not-12 (H-S5: SMS exception added) |
| H-7 | conv:40 | dropped: H-R1 |
| H-8 | conv:41 | docs/agents/ui/i18n-brand.md#alphabets-and-locales |
| H-9 | conv:49 | docs/agents/ui/i18n-brand.md#alphabets-and-locales |
| H-10 | conv:57 | docs/agents/ui/i18n-brand.md#alphabets-and-locales (H-S6: vague TODO replaced by a concrete rule) |
| H-11 | conv:58 | docs/agents/ui/i18n-brand.md#alphabets-and-locales |
| H-12 | conv:62 | docs/agents/ui/i18n-brand.md#fonts |
| H-13 | conv:72 | dropped: H-R1 (kept as one line in ui/components.md header and M#ui-rules) |
| H-14 | conv:73 | docs/agents/ui/components.md#infocallout-the-only-way-to-show-a-note-or-warning |
| H-15 | conv:84 | docs/agents/ui/components.md#unsavedchangesbar-saving-on-a-settings-page |
| H-16 | conv:92 | docs/agents/ui/components.md#settings-page-sections |
| H-17 | conv:97 | docs/agents/ui/components.md#settings-page-sections (why: ADR#ui-patterns-callout-unsaved-bar-detail-page-hints-sections) |
| H-18 | conv:113 | dropped: H-R2 (one pointer line kept in ui/components.md) |
| H-19 | conv:117 | docs/agents/ui/components.md#hinttooltip-an-icon-only-button-gets-a-tooltip |
| H-20 | conv:123 | docs/agents/ui/components.md#detailpage-one-template-for-record-pages |
| H-21 | conv:141 | docs/agents/ui/components.md#illustrations-scenillustration-and-emptystate |
| H-22 | conv:151 | dropped: H-R3 (rule kept: `DOMAIN_PREFIXES`, `emptyDomainFor`; list lives in code) |
| H-23 | conv:163 | docs/agents/ui/components.md#illustrations-scenillustration-and-emptystate |
| H-24 | conv:172 | docs/agents/ui/components.md#illustrations-scenillustration-and-emptystate (guard `loading-state-usage.spec.ts` added) |
| H-25 | conv:178 | docs/agents/ui/components.md#illustrations-scenillustration-and-emptystate |
| H-26 | conv:182 | docs/agents/ui/components.md#illustrations-scenillustration-and-emptystate |
| H-27 | conv:192 | docs/decisions/0010-auth-ui-platform.md#character-style-of-scene-illustrations |
| H-28 | conv:200 | dropped: H-R1 (one line kept in ui/components.md) |
| H-29 | mob:5-11 | docs/decisions/0010-auth-ui-platform.md#mobile-development-freeze (+ mobile/AGENTS.md header) |
| H-30 | mob:13 | mobile/AGENTS.md#code-shared-with-web-important |
| H-31 | mob:19-21 | dropped: H-S1 |
| H-32 | mob:23-26 | mobile/AGENTS.md#menu-derived-from-the-web-menu |
| H-33 | mob:27 | mobile/AGENTS.md#code-shared-with-web-important |
| H-34 | mob:29 | mobile/AGENTS.md#code-shared-with-web-important (H-S2: real file `useRealtimeStream.tsx`) |
| H-35 | mob:33 | mobile/AGENTS.md#translations |
| H-36 | mob:36 | mobile/AGENTS.md#realtime-and-push |
| H-37 | mob:42 | dropped: H-R6 (8) |
| H-38 | mob:44 | mobile/AGENTS.md#code-shared-with-web-important |
| H-39 | auth:5 | docs/agents/auth.md#face-login-a-password-alone-is-not-enough |
| H-40 | auth:13 | docs/agents/auth.md#face-login-a-password-alone-is-not-enough |
| H-41 | auth:20 | docs/agents/auth.md#face-login-a-password-alone-is-not-enough |
| H-42 | auth:27 | docs/agents/auth.md#face-login-a-password-alone-is-not-enough |
| H-43 | auth:34 | docs/agents/auth.md#decisions-agreed-with-the-user-ask-before-changing (why: ADR#face-photo-storage-and-attempt-frames) |
| H-44 | auth:36 | docs/agents/auth.md#decisions-agreed-with-the-user-ask-before-changing (H-S3: `FacePhotoLightbox`, `:userId`) |
| H-45 | auth:48 | docs/agents/auth.md#decisions-agreed-with-the-user-ask-before-changing |
| H-46 | auth:55 | docs/agents/auth.md#attempt-incidents-a-work-queue-not-a-log-important |
| H-47 | auth:76 | docs/agents/auth.md#attempt-incidents-a-work-queue-not-a-log-important |
| H-48 | auth:94 | docs/agents/auth.md#decisions-agreed-with-the-user-ask-before-changing |
| H-49 | auth:100 | docs/agents/auth.md#decisions-agreed-with-the-user-ask-before-changing |
| H-50 | auth:102 | docs/agents/auth.md#decisions-agreed-with-the-user-ask-before-changing (why: ADR#super-admin-face-login-rescue) |
| H-51 | auth:109 | docs/agents/auth.md#decisions-agreed-with-the-user-ask-before-changing |
| H-52 | auth:111 | docs/agents/auth.md#decisions-agreed-with-the-user-ask-before-changing |
| H-53 | auth:114 | docs/agents/auth.md#one-pure-verdict-function |
| H-54 | auth:124 | docs/agents/auth.md#one-pure-verdict-function |
| H-55 | auth:129 | docs/agents/auth.md#one-pure-verdict-function |
| H-56 | auth:136 | docs/agents/auth.md#models |
| H-57 | auth:143 | docs/decisions/0010-auth-ui-platform.md#face-photo-storage-and-attempt-frames (rule: docs/agents/auth.md#camera-screen-and-enrollment-ui) |
| H-58 | auth:154 | docs/agents/auth.md#camera-screen-and-enrollment-ui |
| H-59 | auth:173 | docs/agents/auth.md#camera-screen-and-enrollment-ui |
| H-60 | auth:181 | docs/agents/auth.md#camera-screen-and-enrollment-ui |
| H-61 | auth:189 | docs/agents/auth.md (header Guard specs) |
| H-62 | auth:196 | docs/agents/auth.md#device-sessions-a-password-change-signs-the-others-out |
| H-63 | auth:204 | docs/agents/auth.md#device-sessions-a-password-change-signs-the-others-out |
| H-64 | auth:211 | docs/agents/auth.md#device-sessions-a-password-change-signs-the-others-out |
| H-65 | auth:217 | docs/agents/auth.md#device-sessions-a-password-change-signs-the-others-out (H-S7: shortened, cleanup = separate task) |
| H-66 | auth:223 | docs/agents/auth.md#device-sessions-a-password-change-signs-the-others-out (migration sentence dropped as REDUNDANT) |
| H-67 | auth:233 | docs/decisions/0010-auth-ui-platform.md#device-sessions-model (+ one line in auth.md) |
| H-68 | auth:239 | docs/agents/auth.md#device-sessions-a-password-change-signs-the-others-out |
| H-69 | auth:251 | docs/agents/auth.md#device-sessions-a-password-change-signs-the-others-out (merged with H-41 `signToken` rule) |
| H-70 | auth:258 | docs/agents/auth.md#device-sessions-a-password-change-signs-the-others-out |
| H-71 | pl:5 | docs/agents/platform.md#demo-avatars-drawn-not-photos |
| H-72 | pl:15 | docs/agents/platform.md#file-upload-the-user-comes-from-the-request (why: ADR#upload-tenant-context) |
| H-73 | pl:27 | dropped: H-R4 |
| H-74 | pl:32 | docs/agents/platform.md#platform-super-admin-rules |
| H-75 | pl:41 | docs/agents/platform.md#platform-super-admin-rules |
| H-76 | pl:46 | docs/agents/platform.md#platform-super-admin-rules |
| H-77 | pl:53 | docs/agents/platform.md#platform-super-admin-rules |
| H-78 | pl:59 | docs/agents/platform.md#platform-super-admin-rules (table list: code is ground truth) |
| H-79 | pl:73 | docs/agents/platform.md#platform-super-admin-rules |
| H-80 | pl:83 | docs/agents/platform.md#platform-super-admin-rules |
| H-81 | pl:88 | docs/agents/platform.md#platform-super-admin-rules |
| H-82 | pl:97 | docs/agents/platform.md#platform-super-admin-rules |
| H-83 | pl:103 | moved: docs/agents/orders/intake-and-list.md |
| H-84 | pl:119 | moved: docs/agents/orders/intake-and-list.md (ADR#service-name-vs-item-name keeps the why) |

Additional mapping of `docs/agents/mobile.md` units not covered above: mob:36-40 push + customer push exception → mobile/AGENTS.md#realtime-and-push; mob:44-49 shared layer / no UI → mobile/AGENTS.md#code-shared-with-web-important.
