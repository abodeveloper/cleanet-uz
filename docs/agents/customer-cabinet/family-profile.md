# Customer cabinet: family members and the customer's own profile

Applies to: `backend/src/modules/customer-family/**`, `backend/src/modules/telegram-bot/customer-profile.service.ts`, `backend/src/modules/customer-app/customer-app-login.service.ts`, `backend/src/modules/customer-app/customer-app.controller.ts`, `frontend/src/pages/customer-app/family.tsx`, `frontend/src/components/customers/CustomerFamilyCard.tsx`
Guard specs: `backend/src/modules/customer-family/family-copies.spec.ts`, `backend/src/modules/customer-family/customer-family.int.spec.ts`, `backend/src/modules/customer-app/customer-app-family.spec.ts`, `backend/src/modules/telegram-bot/customer-profile.int.spec.ts`, `backend/src/modules/customer-app/customer-app-login.int.spec.ts`
Last verified: 2026-11-30

Read before touching «yaqin» (a relative who follows the orders), the customer's own profile
editing or changing the main phone number. Code rules for sending the verification code
are in [../sms/kabinet-web-login](../sms/kabinet-web-login.md) — only the limits that matter here
are repeated as a pointer. Tokens: [auth-and-access](auth-and-access.md).

> **Turned OFF 2026-12-02 (owner).** `FAMILY_SWITCH.enabled = false` (server) and
> `CUSTOMER_FAMILY_ENABLED = false` (frontend). While off: no adding (staff or code → `FAMILY_OFF`,
> no SMS sent), `canFollow` is false for another card (an open relative token dies → own card),
> `cardsFor` returns only the own card, `followersOf` is empty, `familyChatsFor` returns no chats
> (no bot copies). Table and links stay; specs switch the flag on. Why: the main case (order placed
> from another number) is covered by «Boshqa raqam bilan kirish»; following was rarely needed and made
> every Kabinet screen depend on «whose card is open» (duplicate chip, «Buyurtmalarim» on a relative's
> card). Rejected: deleting the code at once — kept to reverse with one PR. Delete if nobody asks for it.

## Family: one Telegram follows several cards (agreed with the owner 2026-11-23)
- The owner's use case: «onamning buyurtmasini o'z telefonimdan» («my mother's order from my own phone»).
- Table `customer_family_links` (migration `1793700000000`, module `modules/customer-family`): a card
  (the owner of the orders) + the follower's PHONE (`member_phone`). A follower = the card in THIS
  company whose MAIN number is that and whose Telegram is linked — even if he enters the bot later,
  the card appears by itself.
- Who adds: (1) STAFF — customer card → «Kabinetdan kuzatadiganlar» (`CustomerFamilyCard`,
  `/customers/:id/family`, operator / manager / owner, `@ManagerGate`); (2) the CUSTOMER himself by a
  code (below, `added_by_kind = 'customer'`). At most `FAMILY_MAX_MEMBERS` (5) people; not his own number.
- Who removes: staff, the owner of the card (cabinet «Profil» → the relative's row) or the follower
  himself («Kuzatishni to'xtatish»). Nothing is deleted: `removed_at`; every change is in the audit log.
- **Adding by code** («Profil → Yaqinimning buyurtmalarini kuzatish», in Telegram and in a browser):
  the signed-in customer enters the relative's number → the code goes to the card OWNER (consent comes
  from the data owner) → only the requester can use it (`requester_id`) →
  `CustomerFamilyService.addByCustomer` (`added_by_kind = 'customer'`; same rules as staff adding —
  `familyAddBlock`; audit action `family_add_code`). Here the customer IS told the number is not in the DB;
  so each requester is limited to 5 attempts a day, including not-found ones (the `none` row) —
  `FAMILY_DAILY` — so numbers cannot be probed. The code goes ONLY through the company bot
  (`kabinetFamilyCode`); an owner not linked to the bot gets nothing and the requester sees `CODE_NOT_SENT`
  (owner's decision 2026-12-04: the family SMS ~~`smsFamilyCode`~~ / `family_code` was removed; rejected —
  keeping it as the fallback). The bot text shows the last digits of the requester's number («**-45-67»,
  `smsPhoneTail`), NOT his name (the customer writes his own name). A card owner adding a follower on his own — not built
  (as of 2026-11-30, not re-verified).
- Token: `sub` — the card being viewed, `self` — his own (`resolve` checks link activity on EVERY
  request — a removed link kills the token). Switching cards: «Profil → Kimning buyurtmalari»
  (`CardsGroup`, `POST /customer-app/cards/switch`).
- UI (2026-11-25 / 28): the buttons «Men · Zuhra» at the top of home were rejected; each relative row has
  «⋯» → a centered window (`RelativeSheet`): a «Botga xabar kelsin» SWITCH (not a tappable row),
  «Buyurtmalarini ko'rish», «Kuzatishni to'xtatish» — with several relatives each is managed in its own
  place. There is no separate «Oila a'zosi» section any more. On home, only when a relative's card is
  open, one row «Zuhra buyurtmalari», «O'zimnikiga qaytish» (`FamilyCardLine`).
- Wording: the customer is told «yaqin», NOT «oila a'zosi» (cabinet; bot: «👪 Yaqiningiz: …»), and
  NEVER «karta» (owner, 2026-11-26) — «buyurtmalari». Code names are historical (`Card*`).
- On a relative's card: orders, debt, requests, payments, ratings — yes; name, number, address — no
  (`assertOwnCard`, `FAMILY_READ_ONLY`). The bot's «Buyurtmalarim» shows only the person's own card;
  a relative's card is cabinet-only.
- **Copies of messages:** EVERY Telegram message to the customer is copied to followers
  (`NotificationsService.withFamilyCopies`, `familyChatsFor`): at the start «👪 Oila a'zosi: Zuhra
  Karimova», WITHOUT buttons (rating/pay buttons are bound to the owner's chat); not if the follower muted
  the card (`muted`). If the owner has no Telegram, the router still makes a Telegram copy with `to: ''`
  (the owner's SMS is separate); followers who deleted the bot message still get one entry in «Xabarlar»
  (not for an SMS-only customer with no follower). «Kuzatadi» messages (`familyNotice`) are not copied.
- A relative submitting a request from the owner's card: his OWN AI conversation lead stays with him
  (`submit` → `reuse`).

## The customer edits his own profile (agreed 2026-11-23; «Profil» → «Tahrirlash»)
- Source section name: «Profilni mijoz o'zi tahrirlaydi» («the customer edits the profile himself»).
- `CustomerProfileService` is in the bot module; the cabinet uses it too.
- The customer writes by himself: the name (2–60 characters, `nameUnknown` drops) and the EXTRA number
  (`phoneNumber2`, not equal to the main, empty removes).
- The MAIN number is NOT typed: it is the customer's identity. «Almashtirish» →
  `POST /customer-app/profile/phone` (the mark `markKabinetPhoneChangeIntent`) → `requestContact` → the bot
  accepts the person's OWN contact (`user_id`). If the number is on another card it does NOT swap («operator bilan bog'laning» — merging is the owner's decision).
- Every change goes to the customer card's audit log (no actor, note «Mijozning o'zi o'zgartirdi»).
  Guard: `customer-profile.int.spec.ts`.
- The change screen is «Profil → Telefon raqamim» (`PhoneSheet`; in «Tahrirlash» the number is shown
  only). Two ways, whichever exists: the Telegram contact and, anywhere (in Telegram too), an SMS code —
  `customer.phoneChangeSms`.

## New number by SMS code (2026-11-27, agreed with the owner)
- `POST /customer-app/profile/phone/code|verify`, code purpose `phone`. The code goes ONLY by SMS to the NEW
  number (the bot would send to the OLD number owner's chat — not proof).
- Limits equal the login code's (cooldown per number and 5 a day, the company's daily SMS, 5 a day per
  requester) — the values live in [kabinet-web-login](../sms/kabinet-web-login.md#code-rules).
- A number on another card — `PHONE_TAKEN`. When confirmed, the old number stays as the extra (if the
  extra was empty — `changePhone(..., { via: 'sms' })`), the current session moves to the new number, other
  devices are signed out, and a warning goes to the OLD number's Telegram chat ONLY (`kabinetPhoneChanged`).
  It names the company's contact number to call (bot «Aloqa» number `customerPhone`, else `phone`; owner
  2026-12-04 — «korxonaga qo'ng'iroq qiling» alone did not say where). A customer without the bot gets
  no warning: the SMS ~~`phone_changed`~~ / ~~`smsPhoneChanged`~~ was removed by the owner on 2026-12-04
  (rejected: keeping it as the fallback for customers without the bot).
- Guard: `customer-app-login.int.spec.ts`.
