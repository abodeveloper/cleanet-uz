/**
 * Development: demo mashinalarni JONLI yurgizadi — xuddi Traccar kabi
 * nuqtalarni `POST /vehicle-tracking/traccar` ga (`X-Tracker-Secret`)
 * yuboradi. Ya'ni bazaga o'zi yozmaydi: qabul qilish, tezlik qoidasi,
 * xabarlar va xarita HAQIQIY yo'ldan o'tadi.
 *
 * Ishlatish (avval `npm run db:seed-logistics`, backend ishlab turgan bo'lsin):
 *   npm run tracker:simulate                  — Damas va Labo yuradi
 *   npm run tracker:simulate -- --speeding    — Damas 95 km/soat (tezlik qoidasi yoniq bo'lsa xabar)
 *   npm run tracker:simulate -- --minutes 5   — 5 daqiqadan keyin to'xtaydi
 *
 * To'xtatilsa (Ctrl+C) mashinalar jim qoladi — «signal yo'q» holati
 * sozlamadagi muddatdan (standart 15 daqiqa) keyin chiqadi.
 * Cobalt (DEMOT3) ataylab yurgizilmaydi — u oflayn mashina namunasi.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { DEMO_VEHICLES, PLACES } from './demo-logistics-fixtures';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Simulyator faqat lokal uchun.');
}

const env = Object.fromEntries(
  readFileSync(join(__dirname, '../.env'), 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const API = process.env.API_URL ?? `http://localhost:${env.PORT ?? 3000}`;
const SECRET = process.env.TRACKER_SECRET ?? env.TRACKER_SECRET;
if (!SECRET) throw new Error('TRACKER_SECRET .env da yo‘q — server nuqtalarni qabul qilmaydi.');

const args = process.argv.slice(2);
const speeding = args.includes('--speeding');
const minutesArg = args.indexOf('--minutes');
const stopAt = minutesArg >= 0 ? Date.now() + Number(args[minutesArg + 1]) * 60_000 : Infinity;
const TICK_MS = 10_000;
const KNOT_KMH = 1.852;

type Car = {
  trackerId: string;
  name: string;
  route: { lat: number; lng: number }[];
  leg: number;
  progress: number;
  kmh: number;
};

const cars: Car[] = [
  { def: DEMO_VEHICLES[0], route: [PLACES[9], PLACES[4], PLACES[0], PLACES[8], PLACES[7]], kmh: speeding ? 95 : 42 },
  { def: DEMO_VEHICLES[1], route: [PLACES[9], PLACES[1], PLACES[5], PLACES[2]], kmh: 35 },
].map(({ def, route, kmh }) => ({ trackerId: def.tracker, name: def.name, route, leg: 0, progress: 0, kmh }));

function step(car: Car) {
  const a = car.route[car.leg % car.route.length];
  const b = car.route[(car.leg + 1) % car.route.length];
  const km = Math.hypot((b.lat - a.lat) * 111, (b.lng - a.lng) * 83.5) || 0.1;
  car.progress += (car.kmh * TICK_MS) / 3_600_000 / km;
  if (car.progress >= 1) {
    car.leg += 1;
    car.progress = 0;
  }
  const f = car.progress;
  const course = (Math.atan2((b.lng - a.lng) * 83.5, (b.lat - a.lat) * 111) * 180) / Math.PI;
  return {
    lat: a.lat + (b.lat - a.lat) * f,
    lng: a.lng + (b.lng - a.lng) * f,
    course: (course + 360) % 360,
  };
}

async function send(car: Car) {
  const p = step(car);
  const res = await fetch(`${API}/vehicle-tracking/traccar`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-tracker-secret': SECRET },
    body: JSON.stringify({
      device: { uniqueId: car.trackerId },
      position: {
        latitude: p.lat,
        longitude: p.lng,
        speed: car.kmh / KNOT_KMH,
        course: p.course,
        fixTime: new Date().toISOString(),
        valid: true,
        attributes: { ignition: true, batteryLevel: 95 },
      },
    }),
  });
  if (!res.ok) throw new Error(`${car.name}: ${res.status} ${await res.text()}`);
  return p;
}

async function tick() {
  const parts: string[] = [];
  for (const car of cars) {
    try {
      const p = await send(car);
      parts.push(`${car.name} ${p.lat.toFixed(4)},${p.lng.toFixed(4)} ${car.kmh} km/soat`);
    } catch (e) {
      parts.push(`${car.name}: ✗ ${(e as Error).message}`);
    }
  }
  console.log(`${new Date().toLocaleTimeString('uz-UZ')}  ${parts.join('  ·  ')}`);
  if (Date.now() >= stopAt) {
    console.log('⏹ Vaqt tugadi — mashinalar jim qoladi.');
    process.exit(0);
  }
}

console.log(`▶ ${API} ga har ${TICK_MS / 1000} soniyada nuqta yuborilyapti (Ctrl+C — to'xtatish).`);
void tick();
setInterval(() => void tick(), TICK_MS);
