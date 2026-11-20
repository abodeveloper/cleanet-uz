#!/usr/bin/env node
/**
 * ERP ekranlarini sayt uchun suratga oladi (2x, 1440×900).
 *
 * FAQAT vitrina stendida ishlating — alohida baza (`cleanet_showcase`),
 * alohida backend va frontend. Ishchi bazadagi haqiqiy ma'lumot saytga
 * tushmasin.
 *
 *   SHOWCASE_URL=http://localhost:5190 SHOWCASE_PHONE=+998901234567 \
 *   SHOWCASE_PASSWORD=… node scripts/capture-screens.mjs [uz|ru] [nom…]
 *
 * Chrome tizimdagi (macOS) — yuklab olinmaydi. Natija: src/assets/screens/<til>/<nom>.png → keyin scripts/screens-to-webp.py
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = process.env.SHOWCASE_URL ?? 'http://localhost:5190';
const PHONE = process.env.SHOWCASE_PHONE;
const PASSWORD = process.env.SHOWCASE_PASSWORD;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [lang = 'uz', ...only] = process.argv.slice(2);
const LOCALE = { uz: 'uz-Latn', ru: 'ru' }[lang];
if (!LOCALE || !PHONE || !PASSWORD) {
  console.error('Til (uz|ru), SHOWCASE_PHONE va SHOWCASE_PASSWORD kerak.');
  process.exit(1);
}

/** Saytda ishlatiladigan ekranlar. `wait` — xarita va grafiklar chizilishi uchun. */
const SHOTS = [
  { name: 'dashboard', path: '/', wait: 3500 },
  { name: 'orders', path: '/orders?stage=all', wait: 3000 },
  { name: 'requests', path: '/order-requests', wait: 3000 },
  { name: 'logistics', path: '/operations/logistics', wait: 4000 },
  { name: 'map', path: '/operations/logistics/map', wait: 9000 },
  { name: 'vehicles', path: '/vehicles', wait: 4000 },
  { name: 'insights', path: '/insights', wait: 4500 },
  { name: 'cashboxes', path: '/finance/cashboxes', wait: 3500 },
  { name: 'payday', path: '/payroll/payday', wait: 3500 },
  { name: 'attendance', path: '/attendance', wait: 8000 },
  { name: 'warehouse', path: '/warehouse', wait: 3000 },
  { name: 'wash', path: '/workshop/wash', wait: 3000 },
  { name: 'customers', path: '/customers', wait: 3000 },
  { name: 'reports', path: '/reports/overview', wait: 4000 },
  { name: 'order', path: '/orders/1d4dc7c6-c290-492b-a020-2f301f7f802b', wait: 4000 },
  { name: 'rules', path: '/settings?tab=work-rules', wait: 4000 },
  { name: 'audit', path: '/audit/orders', wait: 3500 },
  { name: 'staff', path: '/users', wait: 3500 },
  { name: 'pack', path: '/workshop/pack', wait: 3000 },
  { name: 'intake', path: '/intake', wait: 3000 },
  { name: 'finance', path: '/reports/finance', wait: 4000 },
  { name: 'closeday', path: '/finance/cash-close', wait: 3500 },
  { name: 'bot', path: '/settings?tab=customer-bot', wait: 7000 },
  { name: 'assistant', path: '/assistant', wait: 3500 },
].filter((s) => only.length === 0 || only.includes(s.name));

/** Suratda kerak bo'lmagan suzuvchi tugma va bildirishnomalar. */
const HIDE_CSS = `
  [data-sonner-toaster], .Toastify, [aria-label*="AI"][class*="fixed"], button[class*="fixed"][class*="bottom"] { display: none !important; }
  * { caret-color: transparent !important; }
`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const login = async () => {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: PHONE, password: PASSWORD, faceCapable: true }),
  });
  if (!res.ok) throw new Error(`login ${res.status}`);
  const data = await res.json();
  const token = data.accessToken ?? data.token ?? data.access_token;
  if (!token) throw new Error('token topilmadi');
  return { token, user: data.user };
};

const main = async () => {
  const { token, user } = await login();
  const profile = mkdtempSync(join(tmpdir(), 'cleanet-capture-'));
  const port = 9333 + Math.floor(Math.random() * 400);
  const chrome = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--hide-scrollbars',
    '--force-color-profile=srgb',
    'about:blank',
  ]);
  try {
    let target;
    for (let i = 0; i < 40 && !target; i++) {
      await sleep(250);
      target = await fetch(`http://127.0.0.1:${port}/json/new?${BASE}/login`, { method: 'PUT' })
        .then((r) => r.json())
        .catch(() => undefined);
    }
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let id = 0;
    const pending = new Map();
    ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data);
      // «Sahifadan chiqasizmi?» oynasi navigatsiyani to'sib qo'ymasin.
      if (msg.method === 'Page.javascriptDialogOpening') {
        ws.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: true } }));
      }
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    });
    const send = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const n = ++id;
        const timer = setTimeout(() => {
          pending.delete(n);
          reject(new Error(`${method}: 30 s ichida javob yo'q`));
        }, 30000);
        pending.set(n, (m) => {
          clearTimeout(timer);
          m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result);
        });
        ws.send(JSON.stringify({ id: n, method, params }));
      });

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await sleep(1500);
    const store = {
      'cleanet-auth': { state: { token, user }, version: 0 },
      'cleanet-locale': { state: { locale: LOCALE }, version: 0 },
      'cleanet-theme': { state: { theme: 'light' }, version: 0 },
      'cleanet-sidebar': { state: { collapsed: false }, version: 0 },
    };
    await send('Runtime.evaluate', {
      expression: Object.entries(store)
        .map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(JSON.stringify(v))});`)
        .join(''),
    });

    const out = join(process.cwd(), 'src', 'assets', 'screens', lang);
    mkdirSync(out, { recursive: true });
    for (const shot of SHOTS) {
      await send('Page.navigate', { url: `${BASE}${shot.path}` }).catch((e) => console.log(`… ${shot.name}: ${e.message}`));
      await sleep(shot.wait);
      await send('Runtime.evaluate', {
        expression: `(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(HIDE_CSS)}; document.head.appendChild(s); })()`,
      });
      await sleep(300);
      try {
        const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        writeFileSync(join(out, `${shot.name}.png`), Buffer.from(data, 'base64'));
        console.log(`✓ ${lang}/${shot.name}`);
      } catch (e) {
        console.log(`✗ ${lang}/${shot.name}: ${e.message}`);
      }
    }
    ws.close();
  } finally {
    chrome.kill();
  }
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
