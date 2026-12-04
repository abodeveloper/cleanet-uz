# Eskiz SMS — contract rules

Applies to: `backend/src/modules/sms/**`, `backend/src/modules/promo-sms/**`, `backend/src/modules/notifications/channels/sms.channel.ts`
Guard specs: `backend/src/modules/sms/customer-sms.spec.ts`, `backend/src/modules/sms/eskiz-sms.util.spec.ts`
Last verified: 2026-12-02

Source: the contract №3096-2026, 24.11.2026, between Eskiz (BEST INTERNET SOLUTION XK) and SAFURA 64 MCHJ
(Cleanet) (12 months, renews itself; cancellation — 30 days in advance, in writing). READ this before
touching any code that sends SMS: breaking a rule ends in a penalty and the service being cut off.
Operational rules for the SMS code are in [sms/README.md](sms/README.md).

## What you MAY send

| Rule | Clause | In code |
|---|---|---|
| ONLY service (informational) SMS: confirmation code, order status, payment/debt reminder | 4.1.5, 3.1 | the templates in `sms/customer-sms.ts` (order status, time, payment, debt, cancellation, the cabinet login code `login_code`, the phone-changed warning `phone_changed`) + `passwordResetSmsText` |
| The text must relate to our service | 2.5 | Only about an order / debt / login |
| The phone is in the right format | 2.2 | `toEskizMobilePhone` (998XXXXXXXXX) |

## Promo SMS — the agreement with Eskiz (2026-11-28)

The Eskiz support service (Bunyod, Telegram, 2026-11-28, a screenshot is with the owner) wrote that promo SMS
is possible: the text passes moderation through «Mening matnlarim» and is then sent through the cabinet or
the API; promo is on a separate tariff from service SMS; the alpha-name can be replaced with each company's
name (otherwise 4546). «Qo'shimcha shartnoma kerak emas, faqat yetkazilgan SMS uchun haq olinadi» — the
owner's message after talking to Eskiz (NOT a written confirmation; contract 2.10 says ALL sent SMS are
charged).

The contract TEXT is unchanged — the prohibition table below stays in force for the service-SMS path, and
promo goes ONLY through a SEPARATE path. The promo path's operating rules (consent, balance, distribution,
send) are in [sms/promo-and-balance.md](sms/promo-and-balance.md).

## What is FORBIDDEN to send (service SMS path)

| Prohibition | Clause | Consequence |
|---|---|---|
| **Advertising** through a service template (promo, discount, news) — advertising only through the separate path and only to those who agreed | 2.2, 4.1.5, 4.1.9 | 30 BHM penalty (5.5), cut-off (4.5.2) |
| SMS to a person who did not consent, SPAM | 2.2, 4.1.2, 4.1.8 | 30 BHM penalty |
| SMS continuing to a person who opted out | 2.6, 4.1.3 | Complaints, and we compensate the damage |
| Passing the codes of other international services (Telegram, Google, Facebook, Instagram, WhatsApp, taxi, payment systems, games…) through our gateway | 4.1.6 | A penalty of 100 000 so'm per SMS, blocking with no warning (4.1.7) |
| Text that is unlawful, insulting, political, inciting religious hatred, erotic, etc. | 2.4 | Cut-off, damages |

Therefore:
- **NO advertising / mass SMS on the service SMS path** (places such as Reklama, the win-back list,
  «Mijozlarga yozish»). The advertising path (above) is now built — `modules/promo-sms`; it goes ONLY
  through that separate path and only to those who agreed.
- A service SMS comes only from a specific event (this customer's this order).
- **NO free-text SMS** — only the `sms/customer-sms.ts` templates (Eskiz moderation requires this too). A new
  template — only with service content.
- The text must not contain «chegirma», «aksiya», «%», «bonus», «sovg'a», «skidka» (guard:
  `sms/customer-sms.spec.ts`).

## Consent and opt-out

- **Consent** (2.2, 4.1.8): the subscriber must first be on the list in OUR system. A customer SMS goes only to
  a person who has a customer card in the company (gave the number himself, placed an order) — not to a
  stranger's number. A staff OTP — only to the number of an active staff member in the system. The only
  exception is the code for signing in / signing up to the cabinet from a browser (2026-11-26): the number's
  OWNER requests the code himself on the site (consent is the request itself); other SMS go to this number
  only after the code is entered correctly and a card is opened. The daily limits per number and per company
  (5 / 50) and the IP limit catch abuse.
- **Opt-out** (2.6, 4.1.3, 4.2.5): if the customer says «SMS yubormang» or Eskiz sends such a letter — the customer
  card gets «SMS yubormaslik» (`customers.sms_opt_out`) and `CustomerSmsService.claim` NEVER issues an SMS to
  him again (trace `opted_out`). The mark is removed only by hand.

## Money

- 100% prepayment, every top-up at least 300 000 so'm (3.2). When the balance runs out SMS does not go — the trace
  is `failed`, Telegram continues.
- Service SMS price (without VAT): 95 so'm (base), Perfectum 110, Uzmobile 145, Ucell and Beeline 160, Mobiuz 170.
  The advertising type is much more expensive (340–370) — one more reason not to send advertising.
- The bill covers ALL sent SMS (including undelivered, 2.10) — so not sending twice (`dedupe_key`) and the monthly
  limit matter.
- The invoice is electronic (Didox), signed within 10 days, paid within 15 days (3.5–3.7).

## Other

- Eskiz may see the content (2.8); an SMS that does not match an approved template is rejected.
- Eskiz may change the price/limit with 5 days' warning (4.5.3).
- Open question: SMS from the Cleanet account on behalf of OTHER companies (carpet-washing workshops) — to be
  clarified with Eskiz under 2.5 («content matches the customer's service» («kontent buyurtmachi xizmatiga mos»)) (the company name at the start of
  every template changes).

## Eskiz moderation guideline (how a template is submitted)

- The text goes to moderation AS IT IS — exactly as it reaches the subscriber («EcoWash Navoiy: #12434 …»). A
  text submitted with a mask (`{raqam}`, `#NAME#`, `[order_id]`) is rejected; the moderator marks the variable
  places himself. Moderation takes from 1 hour to 1 working day.
- The API (`POST /api/user/template`) DROPS the note (`comment`), found 2026-12-01. A text with a variable
  part (platform templates) is added ONLY in my.eskiz.uz with the note; the API path is used only for
  promo texts, which are full and fixed (2026-12-02).
- Every confirmation-code SMS states the resource name (project / site / bot) and WHAT the code is for, otherwise
  the operators do not accept it.

## Characters and price (Eskiz «Как тарифицируются SMS», sms-symbols.pdf)

- Latin (1 SMS = 160, then 153 per part): only `A–Z a–z 0–9`, space, a new line and `. , ! ? : ; ' " @ # $ % & ( ) * + - / < = > _`;
  `{ } [ ] \ ^` — two places each.
- ONE other character — Cyrillic, «» “” ‘’, a long dash, «…», «№», `` ` ``, `~`, `|`, «€», emoji (two places) — and
  the WHOLE SMS goes on the Unicode tariff (70, then 67).
- In code: counting is `smsSegments` (exactly Eskiz's set), every value passes `smsPlain` (« » → ", — → -, № → No,
  … → ...). Templates are 1 SMS (guard `customer-sms.spec.ts`).
