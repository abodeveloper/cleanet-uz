# GPS tracker (Traccar) — serverda bir martalik sozlash

Cleanet'ning yangi versiyasida «Mashinalar» bo'limi bor. Mashinaga
o'rnatilgan GPS tracker (SinoTrack ST-901 va shunga o'xshashlar) joyni
SIM-karta orqali serverning **5013** portiga yuboradi. Serverdagi
**Traccar** konteyneri uni qabul qilib, Cleanet backend'iga ichki tarmoq
orqali beradi.

Kod allaqachon serverga chiqqan (CI deploy). Quyidagilar faqat **bir marta**
qilinadi. Ishga taxminan 10 daqiqa ketadi.

---

## Nima o'zgardi (ma'lumot uchun)

`deploy/docker-compose.yml` ga ikkita yangi servis qo'shilgan:

| Servis | Vazifasi | Tashqariga ochiq |
|---|---|---|
| `traccar-db` | Bir martalik: o'sha Postgres ichida alohida `traccar` bazasini ochadi (baza bo'lsa, unga tegmaydi) va to'xtaydi | Yo'q |
| `traccar` | Trackerlardan joyni qabul qiladi va backend'ga uzatadi | Ha — **5013 (TCP va UDP)** |

- Traccar alohida `traccar` bazasini ishlatadi. Bu bazadagi ma'lumot
  vaqtinchalik: 7 kunda o'zi tozalanadi. Asl nusxa Cleanet bazasida
  saqlanadi, shuning uchun `backup.sh` ni o'zgartirish **shart emas**.
- Traccar'ning veb-paneli (8082) tashqariga **ochilmaydi** va ochish kerak
  emas.

---

## 1-qadam. `.env` ga uchta qator qo'shish

```bash
cd /opt/cleanet-uz/deploy

# Sir yaratib oling (natijani nusxalang):
openssl rand -hex 24

nano .env
```

`.env` ga quyidagilarni qo'shing yoki to'ldiring:

```bash
TRACKER_SECRET=<yuqoridagi openssl natijasi>
TRACKER_HOST=<serverning TASHQI IP manzili>
TRACKER_PORT=5013
```

- `TRACKER_SECRET` — Traccar va backend o'rtasidagi sir. **Bo'sh qolsa,
  tracker nuqtalari qabul qilinmaydi.** `.env` ichida `$(openssl …)` deb
  yozmang — fayl buyruqni bajarmaydi, tayyor qiymatni qo'ying.
- `TRACKER_HOST` — trackerga SMS bilan yuboriladigan manzil. Serverning
  tashqi IP'si bo'lishi kerak (masalan `185.12.34.56`), `localhost` emas.
  Tashqi IP'ni bilish: `curl -4 ifconfig.me`.

---

## 2-qadam. Portni ochish

Server faervolida:

```bash
ufw allow 5013/tcp
ufw allow 5013/udp
ufw status
```

> Agar server bulut provayderida bo'lsa (Hetzner, DigitalOcean, AWS va
> h.k.) va provayder panelida ham firewall / security group bo'lsa, o'sha
> yerda ham **5013 TCP va UDP** ni oching. Aks holda tracker serverga
> yetib kelmaydi.

---

## 3-qadam. Qayta ishga tushirish

```bash
cd /opt/cleanet-uz/deploy
docker compose up -d
```

`.env` o'zgargani uchun `backend` va `traccar` konteynerlari yangi
qiymatlar bilan qayta yaratiladi. Migratsiyalar (yangi jadvallar) backend
ishga tushganda o'zi bajariladi.

---

## 4-qadam. Tekshirish

```bash
# 1) traccar-db muvaffaqiyatli tugaganmi (Exited (0) bo'lishi kerak)
docker compose ps -a traccar-db

# 2) traccar ishlayaptimi va bazaga ulandimi
docker compose ps traccar
docker compose logs traccar --tail 50
#   «Liquibase: Update has been successful» qatori bo'lsa — bazaga ulandi.
#   «ERROR» / «Connection refused» bo'lmasligi kerak.

# 3) backend sirni ko'ryaptimi (bo'sh bo'lmasligi kerak, qiymatni chiqarmaydi)
docker compose exec backend sh -c 'test -n "$TRACKER_SECRET" && echo OK || echo BOSH'

# 4) port tashqaridan ochiqmi — BOSHQA kompyuterdan:
nc -vz <server-IP> 5013
```

Hammasi joyida bo'lsa, Cleanet'da (web) **«Operatsiyalar → Mashinalar»**
bo'limida mashina qo'shilganda «Serverda tracker qabul qilish hali
yoqilmagan» degan ogohlantirish chiqmaydi. Uning o'rniga tracker'ga yuboriladigan tayyor SMS buyrug'i
ko'rinadi.

---

## 5-qadam. Birinchi trackerni ulash (rahbar bilan birga)

1. Cleanet'da: «Mashinalar» → **«Mashina qo'shish»** → nomi, davlat raqami
   va **Tracker ID** (qurilma yorlig'idagi «ID» raqami).
2. Mashina sahifasida tayyor SMS buyrug'i chiqadi
   (`8040000 <IP> 5013` ko'rinishida). Uni **tracker ichidagi SIM-karta
   raqamiga** oddiy SMS bilan yuboring.
3. Bir necha daqiqada mashina xaritada paydo bo'ladi.

Tracker ulanmasa:

```bash
docker compose logs traccar --tail 100 | grep -i <tracker-ID>
```

- **Hech narsa chiqmasa** — tracker serverga yetib kelmayapti. Port,
  provayder firewall'i, SIM-kartada internet va balans, SMS'dagi IP
  to'g'riligini tekshiring.
- **Tracker ID chiqsa, lekin Cleanet'da ko'rinmasa** — Cleanet'da
  kiritilgan Tracker ID qurilmanikiga mos emas (raqamni solishtiring) yoki
  `TRACKER_SECRET` bo'sh.

---

## Qisqacha ro'yxat

- [ ] `.env`: `TRACKER_SECRET`, `TRACKER_HOST`, `TRACKER_PORT=5013`
- [ ] `ufw allow 5013/tcp` va `5013/udp` (+ provayder firewall'i)
- [ ] `docker compose up -d`
- [ ] `traccar-db` → Exited (0), `traccar` logida «Liquibase … successful»
- [ ] Tashqaridan `nc -vz <IP> 5013` ishlaydi
- [ ] Birinchi tracker xaritada ko'rindi
