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
| `traccar` | Tracker protokolini o'qiydi va backend'ga uzatadi | Ha — **5013 UDP** |
| `tracker-relay` | Trackerlar ulanadigan TCP port; paketni Traccar'ga (va ixtiyoriy SinoTrack'ga) beradi | Ha — **5013 TCP** |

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

## Ikki platforma: Cleanet + SinoTrack (ixtiyoriy)

ST-901 faqat **bitta** server manzilini saqlaydi (SMS `804`). Mashinani
Cleanet'da ham, SinoTrack'ning o'z platformasida (VIP.SinoTrack.com,
SinoTrack PRO ilovasi) ham ko'rish uchun 5013 portida **`tracker-relay`**
turadi: u trackerdan kelgan har paketni o'zgartirmasdan Traccar'ga VA
SinoTrack serveriga yuboradi, ikkalasining buyrug'ini esa trackerga.

```
tracker ◄─► tracker-relay (5013) ◄─► Traccar ──► Cleanet
                                ◄─► 45.112.204.246:8090 (SinoTrack)
```

Yoqish — `.env` ga bitta qator va qayta ishga tushirish:

```bash
TRACKER_MIRROR=45.112.204.246:8090
```

```bash
docker compose up -d
docker compose logs tracker-relay --tail 5
#   «nusxa: 45.112.204.246:8090» qatori chiqishi kerak.
```

**SinoTrack manzilini trackerning O'ZIDAN oling** — qurilmaga SMS `RCONF`
yuboring va javobdagi server IP va portini yozing (biz ulamasdan OLDIN).
Manzil partiyaga qarab turlicha: qo'llanmadagi `45.112.204.242` bizning
ST-901M da noto'g'ri bo'lib chiqqan, uniki `45.112.204.246:8090` edi.

**`.env` o'zgarsa — `restart` EMAS, `up -d`:** `docker compose restart`
konteynerni eski muhit qiymatlari bilan qayta ishga tushiradi, yangi
`TRACKER_MIRROR` o'qilmaydi. To'g'risi:

```bash
docker compose up -d tracker-relay
```

Tekshirish — trackerdan keyingi paket kelganda logda:

```bash
docker compose logs tracker-relay --tail 20
#   tracker ulandi
#   nusxa ulandi: 45.112.204.246:8090       ← nusxa ketyapti
#   nusxa xatosi: connect ETIMEDOUT …       ← serverdan SinoTrack'ka yo'l yopiq
nc -vz 45.112.204.246 8090                   # serverning o'zidan tekshirish
```

Trackerga yuboriladigan SMS **o'zgarmaydi** (`8040000 <server-IP> 5013`).
SinoTrack'ga kirish — qo'llanmadagidek: login — tracker ID, parol — `123456`.

Bilish kerak:
- **Ikkala ilova ham boshqaradi:** SinoTrack ilovasidan yuborilgan buyruq
  (dvigatelni o'chirish, tezlik signali, parol, yuborish oralig'i) relay
  orqali trackerga yetadi. Lekin SinoTrack'dan qilingan amal Cleanet
  jurnaliga «kim, nega» bo'lib yozilmaydi va Cleanet'dagi dvigatel holati
  uni ko'rmaydi — muhim amalni Cleanet'dan qiling. Logda
  «nusxa serveridan trackerga: N bayt» qatori chiqadi.
- SinoTrack serveri ishlamasa Cleanet'ga ta'siri yo'q. Teskarisi esa
  bunday emas: bizning server to'xtasa SinoTrack ham ma'lumot olmaydi.
- SinoTrack o'z signallarini (tezlik, silkinish …) o'zi yuboradi, shuning
  uchun bir hodisa haqida ikki joydan xabar kelishi mumkin.
- `TRACKER_MIRROR` bo'sh bo'lsa relay oddiy o'tkazgich bo'lib qoladi.

---

## Dvigatelni bloklash (ixtiyoriy)

Cleanet'dagi «Dvigatelni bloklash» tugmasi buyruqni Traccar orqali
trackerga yuboradi. Buning uchun backend Traccar API'siga kira olishi
kerak — `.env` ga token qo'shing va qayta ishga tushiring:

```bash
openssl rand -hex 24          # natijani nusxalang
nano .env                     # TRACCAR_API_TOKEN=<natija>
docker compose up -d
```

Bir xil token Traccar'ga `WEB_SERVICE_ACCOUNT_TOKEN` bo'lib, backend'ga
`TRACCAR_API_TOKEN` bo'lib boradi (docker-compose.yml). Traccar API'si
(8082) tashqariga ochilmaydi. Token bo'sh bo'lsa tugma ishlayveradi, lekin
faqat SMS yo'li bilan (`9400000` / `9410000`).

Mashinada rele (tracker'ning sariq simi) ulangan bo'lishi SHART. Birinchi
marta mashina TURGAN holda sinab ko'ring: bloklang, o't oldirib ko'ring,
keyin yoqing. Tracker server orqali javob bermasa, SMS yo'lidan foydalaning.

---

## Qisqacha ro'yxat

- [ ] `.env`: `TRACKER_SECRET`, `TRACKER_HOST`, `TRACKER_PORT=5013`
- [ ] `ufw allow 5013/tcp` va `5013/udp` (+ provayder firewall'i)
- [ ] `docker compose up -d`
- [ ] `traccar-db` → Exited (0), `traccar` logida «Liquibase … successful»
- [ ] Tashqaridan `nc -vz <IP> 5013` ishlaydi
- [ ] Birinchi tracker xaritada ko'rindi
