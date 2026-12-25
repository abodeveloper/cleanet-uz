# Glossary — UI term ↔ doc term ↔ code

Applies to: `docs/agents/**`, `frontend/src/i18n/locales/uz-latn.ts`, `backend/src/common/enums/index.ts`
Guard specs: `backend/src/agent-docs.spec.ts`, `scripts/docs-refs.mjs`
Last verified: 2026-11-30

Agent docs are written in English; the product speaks Uzbek. Every doc uses the
English term from this table, so a reader can map a rule to the screen (Uzbek, as
the user sees it) and to the code. User-facing strings inside docs stay in Uzbek,
verbatim, in «…». When a UI term is missing here, add it here first — one term,
one meaning across all docs.

## Roles (`UserRole`)
| UI (uz) | Doc term | Code |
|---|---|---|
| rahbar | owner | `COMPANY_ADMIN` |
| menejer | manager | `MANAGER` |
| operator | operator | `OPERATOR` |
| kassir | cashier | `CASHIER` |
| haydovchi | driver | `DRIVER` |
| yuvuvchi | washer | `WASHER` |
| joyida yuvuvchi | on-site washer | `ON_SITE_WASHER` |
| qadoqlovchi | packager | `PACKAGER` |
| tsex xodimi | workshop worker (web position of washer + packager) | `positionKey`, `WORKSHOP_POSITION` |
| asosiy ishi | main job (the stored washer/packager role) | `RoleField` |
| super admin | super admin (platform) | `SUPER_ADMIN` |
| sozlanadigan amal | configurable action | `COMPANY_ACTION_CATALOG` |

## Orders and workshop
| UI (uz) | Doc term | Code |
|---|---|---|
| buyurtma | order | `orders` |
| buyum | item | `order_items` |
| tsex (the place) | workshop | — |
| olib ketib yuvish | workshop (fulfillment) | `OrderFulfillmentMode.WORKSHOP` |
| joyida yuvish | on-site (fulfillment) | `OrderFulfillmentMode.ON_SITE` |
| standart / tezkor | standard / express (order type) | `OrderType` |
| shoshilinch | urgent (dispatch flag) | `orders.is_urgent` |
| tayyor bo'lish muddati | ready-by date | `orders.promised_at` |
| kelishilgan vaqt | agreed time window | `*_scheduled_at`, `*_window_end`, `*_window_kind` |
| olib kelish / yetkazish | pickup / delivery | — |
| tsexga qabul | intake | `INTAKE_CONFIRM` |
| yuvish / qayta yuvish | washing / rewash | — |
| qadoqlash | packaging | — |
| qadoqlash javoni | packaging rack | `packaging_rack` |
| yuvish bo'limi | wash line | `companies.wash_lines`, `services.wash_line_id` |
| quritish joyi | drying slot | `companies.drying_locations` |
| ombor | warehouse (storage) | `orders.warehouse_location`, `stored_at` |
| tsexdan berish | workshop dispatch | `WAREHOUSE_DISPATCH` |
| chiqib ketgan buyum | terminal item (cancelled / lost) | `TERMINAL_ITEM_STATUSES` |
| topilmagan buyum ishi («Topilmagan buyumlar»; before 2026-12-25 «Yo'qotishlar») | loss case | `order_item_loss_cases` |
| yorliq / isbot | label / proof scan | `order_items.label_code`, `label_proofs` |
| buyurtma tarixi (jurnal) | activity log | `order_activity_logs` |
| nazorat jurnali | audit log | `domain_audit_logs` |
| ishga tayyorlik | readiness | `common/settings/company-readiness.ts` |

## Money and payroll
| UI (uz) | Doc term | Code |
|---|---|---|
| kassa (pul joyi) | cash place | `money_places` |
| Asosiy kassa / Rahbar kassasi | main drawer / owner cash | `MoneyPlaceKind` |
| daftar | ledger | `ledger_entries` |
| kunlik yopish | day close | `cash_close_records` |
| kamomad / ortiqcha | shortage / surplus | `CASH_OVER_SHORT` |
| pul topshirish | money transfer | `money_transfers` |
| chiqim / kirim | expense / income | `expenses`, `payments` |
| kechish | waiver | `waived_amount` |
| qarz | debt | — |
| rahbar hisobi | owner account | `owner_movements` |
| boshlang'ich qoldiq | opening balance | `money_places.opening_balance` |
| ish haqi / maosh | pay / salary | `payroll` module |
| muhrlash | sealing (period close) | — |
| rag'bat, mukofot, jarima | incentive, bonus, penalty | `payroll_adjustments` |
| to'lov kuni | payday | — |

## Customers, leads, channels
| UI (uz) | Doc term | Code |
|---|---|---|
| mijoz | customer | `customers` |
| murojaat | lead | `customer_order_requests` |
| Murojaatlar (sahifa) | lead inbox | `/order-requests` |
| qiziqqan / mijoz / doimiy / yo'qotilgan | prospect / customer / regular / lapsed | `common/utils/customer-stage.util.ts` |
| qo'ng'iroq natijasi | call outcome | — |
| reklama | campaign | `marketing_campaigns` |
| mijoz boti | customer bot | `modules/telegram-bot` |
| Kabinet | customer cabinet (Telegram Mini App + web) | `modules/customer-app` |
| e'lon | announcement | `announcements` |
| maqola, «Foydali maslahatlar» | article | `articles` |
| SMS xabarnoma | promo SMS | `modules/promo-sms` |
| «SMS xizmati» (super admin menyusi, 2026-12-07) | platform SMS overview: every company's SMS money, spend and what it sent (view-only) | `PlatformSmsPage`, `/platform/sms`, `PlatformSmsOverviewService` |
| «SMS» bo‘limi: «Hisob», «Xabarnomalar», «Avtomatik xabarlar» (2026-12-06) | SMS section: money home, promo SMS, customer messages (Telegram + SMS) | `pages/sms`, `/sms`, `/promo-sms`, `/sms/auto` |
| «Tekin SMS: yo‘q — hamma SMS balansdan» (super admin SMS «Shartlar»; was «Tannarxda, balansdan») | at-cost SMS billing | `companies.sms_billing = 'at_cost'` |
| ~~Mijozlarga xabarlar (Sozlamalar)~~ → «SMS → Avtomatik xabarlar» (2026-12-06) | customer messages page | `CustomerMessagesTab`, `/sms/auto` (old `?tab=sms` redirects) |
| SMS jo‘natma («Jo‘natmalar», «Yangi SMS jo‘natma»; was «tarqatma» until 2026-11-30) | distribution | `promo_sms_campaigns` |
| baho / shikoyat | rating / complaint | `customer_rating`, `quality_complaints` |

## Logistics, vehicles, attendance
| UI (uz) | Doc term | Code |
|---|---|---|
| reys | route (the day's stop plan) | `driver_route` |
| safar | trip | `driver_trips` |
| to'xtash | pause | `driver_trip_pauses` |
| ish kuni (haydovchi) | duty day | `driver_duty_days` |
| taqsimlash | dispatch (assignment) | `companies.dispatch_rules` |
| navbat | pool (unassigned queue) | — |
| tashrif | visit | `order_visits` |
| xizmat hududi | service area | `companies.service_area` |
| mashina / hudud | vehicle / zone | `vehicles`, `vehicle_zones` |
| davomat | attendance | `attendance_records` |
| keldim / ketdim | check-in / check-out | — |
| qurilma (planshet) | kiosk | `attendance/kiosk` |

## Other screens
| UI (uz) | Doc term | Code |
|---|---|---|
| Tahlil | Insights page | `/insights` |
| topilma | finding | `business_findings` |
| AI yordamchi | AI assistant | `modules/ai-assistant` |
| Ish qoidalari | Work rules (settings page) | `components/settings/WorkRulesSections.tsx` |
| ichki tartib-qoidalar | internal rulebook | `modules/rules` |
