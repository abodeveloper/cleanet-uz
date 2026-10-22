# Cleanet — serverga qo'yish (deploy) qo'llanmasi

Bu papkadagi fayllar loyihani **bitta serverda** to'liq ishga tushirish uchun
yetarli. Uch konteyner ko'tariladi:

| Konteyner  | Vazifasi                                              | Tashqariga ochiqmi |
|------------|-------------------------------------------------------|--------------------|
| `postgres` | Ma'lumotlar bazasi                                     | Yo'q               |
| `backend`  | NestJS API + cron vazifalar + Telegram/telefoniya      | Yo'q               |
| `web`      | Caddy: HTTPS, React SPA statikasi, `/api` proksisi     | Ha (80, 443)       |
| `traccar`  | Mashinalardagi GPS trackerlarni qabul qiladi           | Ha (5013, tracker) |
| `traccar-db` | Bir martalik: Postgres'da `traccar` bazasini ochadi  | Yo'q               |

HTTPS sertifikati **avtomatik** olinadi va yangilanadi (Let's Encrypt).

> Bu fayl serverni **bir marta** tayyorlash haqida. Har safargi yangi versiya
> chiqarish — reliz oldidagi guardlar, zaxira, migratsiya, smoke-test,
> ortga qaytarish va integratsiyalarni ulash — alohida:
> [`RELEASE.md`](./RELEASE.md).

---

## 1. Nima sotib olish kerak

### Server
Boshlanish uchun **2 vCPU / 4 GB RAM / 40 GB SSD**, Ubuntu 24.04.
5 ta korxona uchun bu ortig'i bilan yetadi (odatdagi yuk ~10% dan past).

Tavsiya: **Hetzner Cloud CX22** (~€4.35/oy, Germaniya/Finlyandiya).
Bir tugma bilan kuchaytiriladi, kunlik avtomatik backup +20% narxga.

Muqobil: `ahost.uz`, `pscloud.uz`, `smartcloud.uz` — O'zbekistonda, TAS-IX,
Uzcard/Humo bilan to'lanadi, tezligi mahalliy foydalanuvchi uchun ~5× yaxshi,
narxi ~3-5× qimmat.

### Domen
Ikkita subdomen kerak (bitta domen yetadi):
- `app.sizningdomen.uz` — xodimlar ishlaydigan veb-ilova
- `api.sizningdomen.uz` — mobil ilova, Telegram va telefoniya webhook'lari

---

## 2. Serverni birinchi marta tayyorlash

SSH orqali serverga kiring (`ssh root@SERVER_IP`) va quyidagilarni bajaring.

```bash
# Tizimni yangilash
apt update && apt upgrade -y

# 2 GB swap — 4 GB RAM'li serverda frontend build qilishda asqotadi
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile
swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab

# Docker
curl -fsSL https://get.docker.com | sh

# Faervol: faqat SSH va veb ochiq. Postgres tashqariga UMUMAN chiqmaydi.
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw --force enable
```

---

## 3. DNS sozlash

Domen boshqaruv panelida ikkita **A-yozuvi** yarating va ikkalasini ham
serveringiz IP manziliga qarating:

```
app.sizningdomen.uz   A   SERVER_IP
api.sizningdomen.uz   A   SERVER_IP
```

DNS tarqalishini kuting (odatda 5-30 daqiqa). Tekshirish: `dig +short app.sizningdomen.uz`

> **Muhim:** DNS tayyor bo'lmasa Caddy sertifikat ololmaydi va sayt ochilmaydi.
> Shu sababli 4-qadamdan oldin tekshiring.

---

## 4. Kodni serverga olib chiqish

```bash
mkdir -p /opt && cd /opt
git clone <repo-manzili> cleanet-uz
cd cleanet-uz/deploy

cp .env.example .env
nano .env
```

`.env` da to'ldirish shart bo'lgan qatorlar:

```bash
# Kuchli qiymatlarni SHU YERDA, serverda yarating:
openssl rand -hex 32      # → JWT_SECRET
openssl rand -base64 24   # → DB_PASSWORD
```

Domenlarni ham o'zingiznikiga almashtiring (`APP_DOMAIN`, `API_DOMAIN`,
`FRONTEND_URL`, `CORS_ORIGINS`, `PUBLIC_API_BASE_URL`).

---

## 5. Ishga tushirish

```bash
cd /opt/cleanet-uz/deploy
docker compose up -d --build
```

Birinchi qurish 5-10 daqiqa oladi. Kuzatish:

```bash
docker compose logs -f
```

Migratsiyalar konteyner ishga tushganda **avtomatik** bajariladi
(`backend/docker-entrypoint.sh`), qo'lda hech narsa qilish shart emas.

Tayyor bo'lgach `https://app.sizningdomen.uz` ochiladi.

---

## 6. Birinchi super admin

Production'da demo ma'lumot (`SEED_DATA`) yaratilmaydi, shuning uchun
platforma egasi hisobini bir marta qo'lda yaratasiz:

```bash
docker compose exec \
  -e SUPER_ADMIN_PHONE=+998901234567 \
  -e SUPER_ADMIN_PASSWORD='juda-kuchli-parol' \
  -e SUPER_ADMIN_NAME='Ism Familiya' \
  backend node dist/src/scripts/create-super-admin.js
```

Skript xavfsiz: shu telefon bilan foydalanuvchi bor bo'lsa hech narsani
o'zgartirmaydi. Shundan keyin korxonalarni panel orqali qo'shasiz
(«Korxonalar → Yangi», keyin «Rahbar tayinlash»).

---

## 7. Zaxira nusxa (backup) — birinchi kunda sozlang

```bash
crontab -e
# quyidagi qatorni qo'shing (har kuni soat 02:00 da):
0 2 * * * /opt/cleanet-uz/deploy/backup.sh >> /var/log/cleanet-backup.log 2>&1
```

Zaxira `/var/backups/cleanet` ga tushadi va 14 kun saqlanadi: baza
(`pg_dump`) + yuklangan rasmlar va qo'ng'iroq yozuvlari.

> **Serverning o'zidagi zaxira — zaxira emas.** Kamida haftada bir marta
> `scp` bilan boshqa joyga ko'chiring yoki provayder snapshot'ini yoqing.

**Tiklash:**
```bash
docker compose exec -T postgres pg_restore -U cleanet -d cleanet_erp --clean < db_2026-08-29_0200.dump
```

---

## 8. Yangilanish chiqarish

```bash
cd /opt/cleanet-uz
git pull
cd deploy
docker compose up -d --build
```

Migratsiyalar o'zi ishlaydi. Baza va yuklangan fayllar Docker volume'da —
qayta qurishda **yo'qolmaydi**.

> Yangilanishdan **oldin** zaxira oling: `./backup.sh`

---

## 9. Mobil ilova

Mobil ilova serverga qo'yilmaydi — u do'konlarga chiqadi. API manzilini
ko'rsatish kerak:

```bash
cd mobile
EXPO_PUBLIC_API_URL=https://api.sizningdomen.uz eas build --platform android
```

`api.` subdomeni aynan shuning uchun kerak: mobil ilova `/api` prefiksisiz,
to'g'ridan-to'g'ri ildizga murojaat qiladi.

---

## 9.1. GPS tracker (Traccar)

Mashinadagi tracker joyni SIM orqali serverning **5013** portiga yuboradi,
Traccar uni Cleanet backend'iga beradi. Yoqish uchun:

```bash
# deploy/.env
TRACKER_SECRET=$(openssl rand -hex 24)   # bo'sh bo'lsa nuqtalar qabul qilinmaydi
TRACKER_HOST=<serverning tashqi IP'si>   # trackerga SMS bilan yuboriladigan manzil
TRACKER_PORT=5013

# faervol — faqat tracker porti
ufw allow 5013/tcp && ufw allow 5013/udp
```

Traccar o'z jadvallarini o'sha Postgres'dagi alohida `traccar` bazasida
saqlaydi — uni `traccar-db` servisi birinchi `docker compose up` da o'zi
ochadi. U faqat oraliq bufer (7 kunda tozalanadi); asl nusxa Cleanet
bazasida, shuning uchun `backup.sh` unga tegmaydi. Traccar'ning veb-paneli
(8082) tashqariga ochilmaydi.

---

## 10. Foydali buyruqlar

```bash
docker compose ps                    # holat
docker compose logs -f backend       # backend loglari
docker compose restart backend       # qayta ishga tushirish
docker compose exec postgres psql -U cleanet -d cleanet_erp   # bazaga kirish
docker stats                         # resurs sarfi
df -h                                # disk to'lganini tekshirish
```

---

## 11. O'sish rejasi

| Korxona soni | Server                      | Nima o'zgaradi                          |
|--------------|-----------------------------|------------------------------------------|
| 5-20         | CX22 (2 vCPU / 4 GB)        | Hech narsa                               |
| 20-50        | CX32 (4 vCPU / 8 GB)        | Panelda «Rescale», ~2 daqiqa to'xtash    |
| 50-150       | CPX41 (8 vCPU / 16 GB)      | Postgres sozlamalarini moslash           |
| 150+         | Bazani alohida serverga     | Backend'ni 2 nusxa qilish mumkin\*       |

\* **Diqqat:** backend ichida cron vazifalar bor (obuna tekshiruvi,
bildirishnoma eslatmalari, jurnal tozalash). Ikkinchi nusxa qo'shsangiz
cron'lar ikki marta ishlab ketadi — ularni alohida bitta konteynerga
ajratish kerak bo'ladi. 150 korxonagacha bu masala umuman turmaydi.

Disk to'lsa (yuklangan rasmlar + qo'ng'iroq yozuvlari o'sadi) — Hetzner
panelida Volume qo'shiladi, ma'lumot yo'qolmaydi.

---

## 12. Muammo bo'lsa

| Belgi                              | Sabab / yechim                                        |
|------------------------------------|-------------------------------------------------------|
| Sayt ochilmaydi, sertifikat xatosi | DNS hali serverga qaramayapti — `dig` bilan tekshiring |
| `502 Bad Gateway`                  | backend ko'tarilmadi — `docker compose logs backend`   |
| Login ishlamaydi, CORS xatosi      | `.env` dagi `CORS_ORIGINS` domeni noto'g'ri            |
| Telegram bot javob bermaydi        | `PUBLIC_API_BASE_URL` `https://api...` bo'lishi shart  |
| Bildirishnomalar real vaqtda kelmaydi | SSE oqimi — Caddy buni o'zi to'g'ri uzatadi, backend loglarini tekshiring |
