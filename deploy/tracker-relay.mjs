// ─────────────────────────────────────────────────────────────
// GPS tracker relay — bitta trackerni IKKI serverga ulash.
//
// SinoTrack ST-901 faqat BITTA server manzilini saqlaydi (SMS `804`).
// Mashinani ham Cleanet'da, ham SinoTrack'ning o'z platformasida
// (VIP.SinoTrack.com, SinoTrack PRO) ko'rish uchun tracker shu relay'ga
// ulanadi va u har bir paketni o'zgartirmasdan ikki joyga yuboradi:
//
//   tracker ◄─► relay ◄─► Traccar (ASOSIY)
//                    ◄─► MIRROR  (nusxa, masalan SinoTrack)
//
// - IKKALA server ham trackerga gapira oladi: SinoTrack ilovasidan
//   yuborilgan buyruq (dvigatel, tezlik signali, parol, yuborish oralig'i)
//   trackerga yetadi — foydalanuvchi bilan kelishilgan. Trackerning
//   javobi esa oddiy paket bo'lib ikkala serverga ham ketadi.
//   SinoTrack'dan qilingan amal Cleanet jurnaliga «kim, nega» bo'lib
//   YOZILMAYDI (Cleanet'da kutilayotgan buyruq yo'q — javob e'tiborsiz).
// - H02 da server oddiy paketga javob bermaydi, shuning uchun ikki
//   manbaning yozuvi trackerda aralashmaydi; buyruqlar kamdan-kam.
// - Nusxa ixtiyoriy va IKKINCHI darajali: u ishlamasa yoki uzilsa ham
//   asosiy ulanish to'xtamaydi, nusxa keyingi paketda qayta ulanadi.
// - Traccar uzilsa tracker ulanishi ham yopiladi — tracker o'zi qayta
//   ulanadi va o'zida to'plangan nuqtalarni qayta yuboradi.
// - MIRROR bo'sh bo'lsa relay oddiy o'tkazgich bo'lib qoladi.
//
// Sozlash (muhit o'zgaruvchilari, docker-compose.yml → tracker-relay):
//   LISTEN_PORT — tracker ulanadigan port (5013)
//   PRIMARY     — Traccar, host:port (traccar:5013)
//   MIRROR      — nusxa, host:port (masalan 45.112.204.246:8090) yoki bo'sh
// ─────────────────────────────────────────────────────────────
import net from 'node:net';

const LISTEN_PORT = Number(process.env.LISTEN_PORT || 5013);
const PRIMARY = parseTarget(process.env.PRIMARY || 'traccar:5013');
const MIRROR = process.env.MIRROR ? parseTarget(process.env.MIRROR) : null;

/** Nusxa ulanmaguncha xotirada ushlanadigan eng ko'p bayt (tracker uchun ko'p). */
const MIRROR_BUFFER_MAX = 64 * 1024;
/** Nusxa yiqilgach qayta urinishdan oldingi kutish — har paketda urinmasin. */
const MIRROR_RETRY_MS = 30_000;
/** Shuncha vaqt jim qolgan ulanish yopiladi (tracker ACC o'chiqda 180 s da yuboradi). */
const IDLE_TIMEOUT_MS = 15 * 60_000;

function parseTarget(value) {
  const at = value.lastIndexOf(':');
  const host = value.slice(0, at);
  const port = Number(value.slice(at + 1));
  if (!host || !Number.isInteger(port) || port <= 0) {
    throw new Error(`Noto'g'ri manzil: "${value}" (kutilgan: host:port)`);
  }
  return { host, port };
}

function log(...parts) {
  console.log(new Date().toISOString(), ...parts);
}

/** Bitta tracker ulanishi uchun nusxa: dangasa ulanadi, yiqilsa jim qoladi. */
function createMirror(label, onReply) {
  let socket = null;
  let connected = false;
  let pending = [];
  let pendingBytes = 0;
  let retryAt = 0;
  // Ulanish davomida nusxaga ketgan bayt — logda «nusxa ishlayaptimi?» javobi.
  let sent = 0;

  const reset = () => {
    socket = null;
    connected = false;
    pending = [];
    pendingBytes = 0;
  };

  const connect = () => {
    socket = net.connect(MIRROR);
    socket.setNoDelay(true);
    socket.on('connect', () => {
      connected = true;
      log(`[${label}] nusxa ulandi: ${MIRROR.host}:${MIRROR.port}`);
      for (const chunk of pending) socket.write(chunk);
      sent += pendingBytes;
      pending = [];
      pendingBytes = 0;
    });
    // Nusxa serveridan kelgan buyruq trackerga o'tadi (ikki tomonlama).
    socket.on('data', (chunk) => onReply?.(chunk));
    socket.on('error', (err) => {
      log(`[${label}] nusxa xatosi: ${err.message}`);
    });
    socket.on('close', () => {
      if (connected) log(`[${label}] nusxa uzildi — ${sent} bayt yuborilgan edi`);
      else retryAt = Date.now() + MIRROR_RETRY_MS;
      sent = 0;
      reset();
    });
  };

  return {
    write(chunk) {
      if (connected) {
        socket.write(chunk);
        sent += chunk.length;
        return;
      }
      if (!socket) {
        if (Date.now() < retryAt) return;
        connect();
      }
      if (pendingBytes + chunk.length <= MIRROR_BUFFER_MAX) {
        pending.push(chunk);
        pendingBytes += chunk.length;
      }
    },
    close() {
      socket?.end();
    },
  };
}

const server = net.createServer((device) => {
  const label = `${device.remoteAddress}:${device.remotePort}`;
  log(`[${label}] tracker ulandi`);
  device.setNoDelay(true);
  device.setKeepAlive(true, 60_000);
  device.setTimeout(IDLE_TIMEOUT_MS, () => device.destroy());

  const primary = net.connect(PRIMARY);
  primary.setNoDelay(true);
  const mirror = MIRROR
    ? createMirror(label, (chunk) => {
        if (device.destroyed) return;
        log(`[${label}] nusxa serveridan trackerga: ${chunk.length} bayt`);
        device.write(chunk);
      })
    : null;

  device.on('data', (chunk) => {
    primary.write(chunk);
    mirror?.write(chunk);
  });
  // Traccar → tracker: javoblar va Traccar'dan yuborilgan buyruqlar.
  primary.pipe(device);

  const closeAll = () => {
    device.destroy();
    primary.destroy();
    mirror?.close();
  };
  device.on('error', (err) => log(`[${label}] tracker xatosi: ${err.message}`));
  primary.on('error', (err) => log(`[${label}] Traccar xatosi: ${err.message}`));
  device.on('close', closeAll);
  primary.on('close', closeAll);
});

server.listen(LISTEN_PORT, () => {
  const target = MIRROR ? `${MIRROR.host}:${MIRROR.port}` : 'yo\'q';
  log(
    `Tracker relay: :${LISTEN_PORT} → ${PRIMARY.host}:${PRIMARY.port}, nusxa: ${target}`,
  );
});

// Tracker ulanishlari uzoq yashaydi — ularni kutmasdan chiqamiz,
// trackerlar o'zi qayta ulanadi.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => process.exit(0));
}
