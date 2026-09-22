# Cleanet — GitHub Actions CI/CD

`master`ga push qilinganda: backend test+build, frontend test+build, mobil
i18n/TypeScript tekshiruvi — hammasi o'tsa, avtomatik serverga chiqariladi
(`.github/workflows/ci-cd.yml`). Boshqa branch yoki Pull Request — faqat
test, deploy YO'Q.

Qo'lda deploy (`RELEASE.md`dagi runbook) bilan **parallel ishlaydi** — bir
xil narsani ikki marta qilishning oldini olish uchun ikkalasi ham bir xil
buyruqlarni bajaradi (`deploy/ci-deploy.sh` ↔ RELEASE.md 2-bo'limi).

---

## Qanday ishlaydi

1. GitHub Actions serverga **cheklangan** SSH kalit bilan kiradi — bu kalit
   qanday buyruq yuborilishidan qat'iy nazar faqat bitta skriptni
   (`/root/cleanet-uz/deploy/ci-deploy.sh`) ishga tushira oladi. Bu
   serverdagi `~/.ssh/authorized_keys`da `command=` bilan majburlangan:

   ```
   command="/root/cleanet-uz/deploy/ci-deploy.sh",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty ssh-ed25519 AAAA...
   ```

   Ya'ni bu kalit sizib chiqsa ham, tajovuzkor serverda faqat shu deploy
   skriptini ishga tushira oladi — boshqa hech qanday root buyruq emas.

2. `ci-deploy.sh` bajaradigan ish (log: `/var/log/cleanet-ci-deploy.log`):
   - `./backup.sh` — zaxira, **istisnosiz** (RELEASE.md qoidasi shu yerda ham amal qiladi)
   - `git reset --hard origin/master` — serverda hech qanday qo'lda
     o'zgarish bo'lmasligi kerak, shuning uchun `pull` emas `reset --hard`
   - `docker compose up -d --build`
   - HTTP orqali sog'lomlik tekshiruvi (`curl` konteyner ICHIDAN,
     `docker compose exec backend curl ... /companies/branding` — 401/404
     ham "javob berdi" hisoblanadi, faqat ulanolmaslik xato deb topiladi).
     Log qatoridan emas — Nest ko'p marshrut loglagani uchun tail oynasi
     yetarli bo'lmasligi mumkin.

---

## GitHub repo'da sozlash kerak bo'lgan secret'lar

**Settings → Secrets and variables → Actions → New repository secret:**

| Nom | Qiymat |
|---|---|
| `DEPLOY_HOST` | Server IP (masalan `77.237.233.131`) |
| `DEPLOY_USER` | `root` |
| `DEPLOY_SSH_KEY` | Faqat shu deploy uchun yaratilgan **cheklangan** SSH private kalit (yuqoridagi `command=` bilan serverga qo'shilgan) — repo maintainer'dan so'rang, u faqat shu maqsadda yaratilgan va boshqa joyda ishlatilmaydi |

Kalitni almashtirish kerak bo'lsa: yangi juftlik yarating, ochiq qismini
serverdagi `authorized_keys`ga (yuqoridagi `command=` shakli bilan)
qo'shing, eski yozuvni o'chiring, `DEPLOY_SSH_KEY` secret'ini yangilang.

---

## Nima uchun testlar "to'liq checkout" talab qiladi (frontend)

`frontend/`dagi drift-guard testlari (masalan
`modules/orders/utils/warehouse-retrieval.spec.ts`) qo'shni `backend/` va
`mobile/` manba fayllarini o'qib solishtiradi — bu ataylab shunday
(CLAUDE.md: "Mobil ilova ↔ web ulashilgan qatlami"). GitHub Actions
`actions/checkout@v4` butun repo'ni oladi, shuning uchun bu muammo emas —
lekin xuddi shu sabab bilan `frontend/Dockerfile` ham `deploy/docker-compose.yml`da
`context: ..` (repo ildizi) bilan chaqiriladi, faqat `frontend/` emas.

---

## Muammo bo'lsa

| Belgi | Qayerga qarash |
|---|---|
| Actions'da "backend"/"frontend"/"mobile" job qizil | GitHub Actions loglarining o'zi — bu shunchaki lokal `npm test`/`npm run build`/`npm run check` |
| "deploy" job qizil, testlar yashil | `ssh root@SERVER "tail -100 /var/log/cleanet-ci-deploy.log"` |
| Deploy "muvaffaqiyatli" deb yozdi, lekin sayt ishlamayapti | Baribir qo'lda tekshiring: `docker compose ps`, `docker compose logs backend --tail 50` |
| SSH kalit ishlamayapti (`Permission denied`) | `DEPLOY_SSH_KEY` secret noto'g'ri kiritilgan yoki server tomonidagi `authorized_keys` yozuvi mos emas |
