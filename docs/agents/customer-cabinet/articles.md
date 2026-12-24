# Articles «Maqolalar» — evergreen tips for customers

Applies to: `backend/src/modules/articles/**`, `backend/src/modules/customer-app/customer-app-articles.service.ts`, `frontend/src/modules/articles/**`, `frontend/src/pages/articles/**`, `frontend/src/pages/customer-app/articles.tsx`, `frontend/src/components/articles/ArticleCover.tsx`
Guard specs: `backend/src/modules/articles/article-rules.spec.ts`, `backend/src/modules/articles/articles.int.spec.ts`, `frontend/src/modules/articles/samples.spec.ts`
Last verified: 2026-12-24

Read before touching the «Maqolalar» page, the «Foydali maslahatlar» block of the cabinet or the
bot message of an article. Announcements: [screens](screens-and-announcements.md).

## Why separate from announcements (owner, 2026-12-24)
An announcement is a TIME-BOXED message (promo, news, working hours): 800 characters, one photo, a
validity date. An article («Gilam uzoq xizmat qilishi uchun 5 ta qoida») has no end date and is long.
Rejected: a fourth announcement kind — the article page said «Amal qiladi … dan boshlab» and it
competed with promos in one carousel. The owner picked variant A (one big article + rows) of three.

## Data
- `articles`: title, `summary` (one sentence — home card and bot message), cover, `sections` jsonb
  (`ArticleSection`: title, text, photo), one service, `status` (draft / published), `published_at`
  (set once; editing never moves it). `article_views` — one row per customer, guests are not counted.
- A request sent from the form under an article (`?art=`) gets `customer_order_requests.article_id`
  + `article_title` (a copy). «Buyurtma» = those requests that became `converted`. The first source wins:
  a request that already has an announcement is not re-tagged.
- Owner only (`/articles`), like announcements: speaking to customers in the company's name.

## Bot message
- Optional and short: title + `summary` + one «O'qish» button (`/articles/<id>`). It is a hidden
  `announcements` row (`article_id`), so the queue, night pause, opt-out and `ANNOUNCEMENT_BOT_WEEKLY_MAX`
  are SHARED (`assertBotPlan`). Every announcement query must skip these rows (`articleId: IsNull()`).
  Rejected: a second queue — its rules would drift apart.
- Until it is sent, edits reach it; going back to draft removes it; a sent one never changes.

## Screens
- Owner list: published / draft tabs, readers and orders per row, «Tayyor namunalar» beside it. A row
  opens the form (no separate view page). Samples are CONTENT in `samples.ts` (uz, ru), not i18n keys;
  a sample disappears once an article with its title exists. No prices, promises or strong chemicals.
- «AI yozib bersin» (`ARTICLE_AI_INSTRUCTION`, `SystemTextService`) returns a draft into the form and never
  saves; the owner reads and publishes. Existing text is replaced only after a question. Tried with the real
  model (2026-12-24): a topic asking for a discount, a guarantee and chlorine was ignored. Language —
  `articleLanguage`: a Russian topic gives a Russian article, Cyrillic Uzbek is written in Latin.
- Services are offered per item (`serviceBaseName`), not per variant. In the cabinet a variant is preselected
  only if the item has ONE: otherwise a random price group would be ordered.
- Cabinet: home shows 3 (first one big), «Hammasi» when there are more; `/articles`, `/articles/:id`.
  Sections are numbered only when every one has a title. Without a cover `ArticleCover` draws the item
  (service, else the word in the title). «Olib ketamiz» is said only for a workshop service.
