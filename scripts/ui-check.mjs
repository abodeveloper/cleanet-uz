/**
 * Ekran tekshiruvi — egasi ko'rmasdan oldin mexanik kamchiliklarni topadi.
 * Qachon va qanday ishlatish: .claude/skills/ui-check/SKILL.md
 *
 *   node scripts/ui-check.mjs driver                    menyudagi hamma sahifa
 *   node scripts/ui-check.mjs driver /tasks /my-work    faqat shu sahifalar
 *   node scripts/ui-check.mjs driver '/tasks::Filtrlar' tugma bosilgandan keyin
 *   node scripts/ui-check.mjs --selftest                topqichlar ishlaydimi
 *
 * Parametrlar: --base=http://localhost:5173 --width=360 --out=<papka>
 *   --shots=all  topilmasi yo'q sahifalar ham rasmga tushsin
 *   --full       rasm butun sahifa bo'yicha (asosiy tugma qayerda?)
 * Sahifalar ro'yxati menyudan OLINADI, bu yerda yozilmaydi: qo'lda yozilgan
 * ro'yxat eskirib, yuvuvchining asosiy sahifasini o'tkazib yuborgan edi.
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) =>
  args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const [role, ...wanted] = args.filter((a) => !a.startsWith('--'));
const selftest = args.includes('--selftest');
const BASE = opt('base', 'http://localhost:5173').replace(/\/$/, '');
const WIDTH = Number(opt('width', '360'));
const MOBILE = WIDTH < 1024;
const OUT = opt('out', join(tmpdir(), 'cleanet-ui-check'));
const MAX_LINES = 40;

const stop = (message) => {
  console.error(message);
  process.exit(2);
};

if (!['localhost', '127.0.0.1'].includes(new URL(BASE).hostname)) {
  stop('Faqat localhost tekshiriladi: skript namuna hisoblar bilan kiradi.');
}
if (!role && !selftest) stop("Rolni yozing: node scripts/ui-check.mjs driver [sahifa ...]");

/** Kutubxona loyihaga qo'shilmagan (yangi bog'liqlik egasi ruxsati bilan). */
function loadPlaywright() {
  const cache = join(homedir(), '.npm/_npx');
  const roots = [
    process.env.PLAYWRIGHT_ROOT,
    ...(existsSync(cache) ? readdirSync(cache).map((d) => join(cache, d, 'node_modules')) : []),
  ].filter((r) => r && existsSync(join(r, 'playwright-core')));
  for (const root of roots) {
    const { chromium } = createRequire(join(root, 'x.js'))('playwright-core');
    if (existsSync(chromium.executablePath())) return chromium;
  }
  return stop('playwright topilmadi. Bir marta: npx playwright install chromium');
}

/** Namuna hisoblar faqat seed faylidan o'qiladi, hech qayerga yozilmaydi. */
async function login(name) {
  // Kirish 15 daqiqada 20 marta bilan cheklangan: avvalgi kirish qayta ishlatiladi.
  const cache = join(tmpdir(), `cleanet-ui-check-${name}-${new URL(BASE).port}.json`);
  if (existsSync(cache)) {
    const saved = JSON.parse(readFileSync(cache, 'utf8'));
    const probe = await fetch(`${BASE}/api/auth/me`, {
      headers: { authorization: `Bearer ${saved.accessToken}` },
    }).catch(() => stop(`${BASE} ishlamayapti.`));
    if (probe.ok) return saved;
  }
  const seed = readFileSync(
    fileURLToPath(new URL('../backend/scripts/seed-demo-lifecycle.py', import.meta.url)),
    'utf8',
  );
  const password = seed.match(/PASS = "(.+?)"/)?.[1];
  const phone =
    seed.match(new RegExp(`"${name}": "(\\+998\\d+)"`))?.[1] ??
    seed.match(new RegExp(`"${name}": \\{[^}]*?"phone": "(\\+998\\d+)"`))?.[1];
  if (!password || !phone) stop(`«${name}» namuna hisobi seed faylida yo'q.`);
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ phone, password }),
  }).catch(() => stop(`${BASE} ishlamayapti.`));
  if (res.status === 429) stop('Kirish cheklovi: 15 daqiqadan keyin qayta ishga tushiring.');
  if (!res.ok) stop(`«${name}» kira olmadi: ${res.status}`);
  const auth = await res.json();
  writeFileSync(cache, JSON.stringify(auth), { mode: 0o600 });
  return auth;
}

/** Brauzer ichida ishlaydi. Har topilma: [tur, matn]. */
function inspect({ minTarget }) {
  const found = [];
  const text = (e) =>
    (e.getAttribute?.('aria-label') || e.innerText || e.placeholder || e.className || '')
      .toString().trim().replace(/\s+/g, ' ').slice(0, 50);
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.opacity !== '0';
  };
  const scrolls = (e) => {
    for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) {
      if (getComputedStyle(x).overflowX !== 'visible') return true;
    }
    return false;
  };
  const all = [...document.querySelectorAll('body *')].filter(visible);

  // isMobile'da keng kontent innerWidth'ni ham kengaytiradi — ekran o'lchami to'g'ri.
  const limit = Math.min(innerWidth, screen.width) + 1;
  const wide = all.filter((e) => e.getBoundingClientRect().right > limit && !scrolls(e));
  for (const e of wide.filter((e) => !wide.some((x) => x !== e && e.contains(x))).slice(0, 3)) {
    found.push(['KENG', text(e)]);
  }

  const pen = document.createElement('canvas').getContext('2d');
  for (const e of all) {
    const s = getComputedStyle(e);
    if (e.matches('input,textarea') && e.placeholder && !e.value) {
      pen.font = s.font;
      const room = e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      if (e.matches('input') && pen.measureText(e.placeholder).width > room + 1) {
        found.push(['KESILGAN', `${e.placeholder} (maydon ko'rsatmasi)`]);
      }
      continue;
    }
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || e.closest('.sr-only')) continue;
    const t = e.textContent.trim();
    if (['hidden', 'clip'].includes(s.overflowX) && e.scrollWidth > e.clientWidth + 1) {
      // Jadval va ro'yxatda yuzlab nom bitta sababdan kesiladi — bitta qator.
      found.push(['KESILGAN', t.slice(0, 60), `${e.className}|${e.parentElement?.className}`]);
    }
    if (/^[a-z][a-zA-Z]+(\.[a-zA-Z_]+)+$/.test(t)) found.push(['TARJIMASIZ', t]);
  }

  const small = new Set();
  if (minTarget) {
    for (const e of all.filter((x) => x.matches('button,a[href],[role=tab],[role=checkbox],[role=switch],select'))) {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      // Gap ichidagi havola — matn; ko'rinmas kengaytma (::after) ham hisob.
      if (s.display === 'inline' || e.disabled) continue;
      const a = getComputedStyle(e, '::after');
      const grow = a.content !== 'none' && a.position === 'absolute'
        ? -2 * Math.min(0, parseFloat(a.top) || 0) : 0;
      const label = e.closest('label')?.getBoundingClientRect();
      const side = Math.max(Math.min(r.width, r.height) + grow, label ? label.height : 0);
      // Bir xil ko'rinishdagi tugmalar bitta kamchilik: sababi bitta joyda.
      if (side < minTarget && !small.has(e.className)) {
        small.add(e.className);
        found.push(['KICHIK TUGMA', `${text(e)} ${Math.round(r.width)}×${Math.round(r.height)}`, String(e.className)]);
      }
    }
  }
  return found;
}

/**
 * Karta ustiga borilganda orqa fonga qo'shilib ketmaydimi (egasi, 2027-01-02).
 * Rangni klassdan o'qib bo'lmaydi: yarim shaffof rang ostidagiga qarab o'zgaradi —
 * shuning uchun sichqon haqiqatan olib boriladi va ranglar qatlamma-qatlam qo'shiladi.
 */
async function hoverBlends(page) {
  // Mavzu hisobga bog'liq: bir rolda faqat qorong'i tekshirilib, yorug'dagi xato o'tib ketardi.
  const dark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  const setDark = (on) => page.evaluate((v) => document.documentElement.classList.toggle('dark', v), on);
  const found = [...(await blendsNow(page, setDark, false)), ...(await blendsNow(page, setDark, true))];
  await setDark(dark);
  const names = new Set();
  return found.filter(([, , cls]) => !names.has(cls) && names.add(cls));
}

async function blendsNow(page, setDark, dark) {
  const still = await page.addStyleTag({ content: '*{transition:none!important}' });
  await setDark(dark);
  await page.evaluate(() => {
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const paint = (e) => {
      const layers = [];
      for (let x = e; x; x = x.parentElement) layers.unshift(getComputedStyle(x).backgroundColor);
      for (const c of ['#fff', ...layers]) {
        pen.fillStyle = c;
        pen.fillRect(0, 0, 1, 1);
      }
      return [...pen.getImageData(0, 0, 1, 1).data];
    };
    /** Kartaning rangi orqasidagidan necha birlik farq qiladi. */
    window.__gap = (e) => {
      const behind = paint(e.parentElement);
      return Math.max(...paint(e).map((v, i) => Math.abs(v - behind[i])));
    };
    const click = 'a[href],button,[role=button]';
    const seen = new Set();
    document.querySelectorAll('main *').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.width < 120 || r.height < 48 || seen.has(e.className)) return;
      if (!e.matches(click) && !e.parentElement.matches(click) && !e.querySelector(':scope > button.absolute')) return;
      if (window.__gap(e) <= 6) return;
      seen.add(e.className);
      e.setAttribute('data-hover-check', '');
    });
  });
  const found = [];
  for (const card of (await page.$$('[data-hover-check]')).slice(0, 40)) {
    const at = await card.evaluate((e) => {
      e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect();
      return [r.left + 10, r.top + r.height / 2];
    });
    await page.mouse.move(...at);
    const bad = await card.evaluate((e) =>
      e.matches(':hover') && window.__gap(e) <= 6 ? [e.innerText.trim().replace(/\s+/g, ' ').slice(0, 50), String(e.className)] : null);
    if (bad) found.push(['FONGA QO\'SHILDI', ...bad]);
  }
  await page.mouse.move(0, 0);
  await page.evaluate(() =>
    document.querySelectorAll('[data-hover-check]').forEach((e) => e.removeAttribute('data-hover-check')));
  await still.evaluate((e) => e.remove());
  await page.evaluate(() => scrollTo(0, 0));
  return found;
}

/** Uzun ism va manzil kelsa ham sahifa kengaymasligi kerak. */
const stretch = () =>
  document.querySelectorAll('main .truncate, main [class*=line-clamp]').forEach((e) => {
    if (!e.children.length) e.textContent = `${e.textContent} Kechadan mashinada turibdi `.repeat(4);
  });

const chromium = loadPlaywright();
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: WIDTH, height: MOBILE ? 740 : 800 },
  isMobile: MOBILE,
  hasTouch: MOBILE,
  deviceScaleFactor: MOBILE ? 2 : 1,
  reducedMotion: 'reduce',
});
const page = await context.newPage();
const minTarget = MOBILE ? 36 : 0;

if (selftest) {
  await page.setContent(`<meta name="viewport" content="width=device-width"><main>
    <input placeholder="Buyurtma raqami, mijoz yoki buyum kodi" style="width:120px">
    <button style="width:24px;height:24px;padding:0">x</button>
    <p>orders.filters.title</p>
    <h2 style="width:80px;overflow:hidden;white-space:nowrap">Juda uzun sarlavha matni</h2>
    <style>body{background:#eef2f2}.karta{display:block;width:200px;height:60px;background:#fff}
      .yomon:hover{background:rgb(226 234 234/.4)}.yaxshi:hover{box-shadow:0 2px 9px #0003}</style>
    <a href="#" class="karta yomon">Yomon</a><a href="#" class="karta yaxshi">Yaxshi</a>
    <div style="width:700px">cho'zilgan</div></main>`);
  const kinds = new Set((await page.evaluate(inspect, { minTarget: 36 })).map(([k]) => k));
  const blends = (await hoverBlends(page)).map(([, t]) => t).join();
  await browser.close();
  const missing = ['KENG', 'KESILGAN', 'TARJIMASIZ', 'KICHIK TUGMA'].filter((k) => !kinds.has(k));
  if (blends !== 'Yomon') missing.push(`FONGA QO'SHILDI (${blends})`);
  if (missing.length) stop(`Topqich ishlamadi: ${missing.join(', ')}`);
  console.log('Topqichlar ishlayapti.');
  process.exit(0);
}

const auth = await login(role);
await context.addInitScript(
  (s) => localStorage.setItem('cleanet-auth', s),
  JSON.stringify({ state: { token: auth.accessToken, user: auth.user }, version: 0 }),
);
let live = [];
page.on('pageerror', (e) => live.push(['XATO', e.message.slice(0, 120)]));
page.on('response', (r) => {
  const u = new URL(r.url());
  if (u.pathname.startsWith('/api') && r.status() >= 400) {
    live.push(['SERVER', `${r.status()} ${u.pathname.replace(/[0-9a-f-]{36}/g, ':id')}`]);
  }
});

const settle = async () => {
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
};
const open = async (path) => {
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page
    .waitForFunction(() => !document.getElementById('splash'), { timeout: 15000 })
    .catch(() => live.push(['XATO', 'sahifa ochilmadi']));
  await settle();
};

async function menuPaths() {
  await open('/');
  if (MOBILE) await page.locator('nav.fixed button').last().click().catch(() => {});
  for (let i = 0; i < 12; i++) {
    const closed = page.locator('nav button[aria-expanded="false"]:visible').first();
    if (!(await closed.count())) break;
    await closed.click({ timeout: 1500 }).catch(() => {});
  }
  const links = await page.$$eval('nav a[href^="/"]', (a) => a.map((x) => x.getAttribute('href')));
  return [...new Set(['/', ...links])];
}

const paths = wanted.length ? wanted : await menuPaths();
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const seen = new Map();
const shots = [];

for (const [i, entry] of paths.entries()) {
  const [path, ...clicks] = entry.split('::');
  live = [];
  await open(path);
  for (const name of clicks) {
    await page.locator('button:visible, a:visible, [role=tab]:visible')
      .filter({ hasText: name }).or(page.getByLabel(name)).first()
      .click({ timeout: 4000 })
      .catch(() => live.push(['XATO', `«${name}» tugmasi topilmadi`]));
    // So'rov bosishdan keyin boshlanadi: tarmoq bir zum «jim» ko'rinadi.
    await page.waitForTimeout(400);
    await settle();
  }
  const found = await page.evaluate(inspect, { minTarget });
  const at = new URL(page.url()).pathname;
  // Barmoqda «ustiga borish» yo'q — faqat kompyuter kengligida.
  if (!MOBILE) found.push(...(await hoverBlends(page)));
  // Guruh sahifasi o'z ichki sahifasiga o'tsa — bu odatiy holat.
  if (!clicks.length && !at.startsWith(path.split('?')[0])) found.push(['BOSHQA SAHIFA', `${path} → ${at}`]);
  const file = join(OUT, `${i}.png`);
  await page.screenshot({ path: file, fullPage: args.includes('--full') });
  if (!found.some(([k]) => k === 'KENG')) {
    await page.evaluate(stretch);
    const long = await page.evaluate(inspect, { minTarget: 0 });
    found.push(...long.filter(([k]) => k === 'KENG').map(([, t]) => ['UZUN MATNDA KENG', t]));
  }
  found.push(...live);
  if (found.length || opt('shots') === 'all') shots.push({ file, entry });
  for (const [kind, t, same] of found) {
    const id = `${kind}|${same ?? t}`;
    const row = seen.get(id) ?? { key: `${kind}: ${t}`, where: new Set() };
    row.where.add(entry.replace(/[0-9a-f-]{36}/g, ':id'));
    seen.set(id, row);
  }
}

if (shots.length) {
  const sheet = await browser.newPage({ viewport: { width: 1480, height: 400 } });
  await sheet.setContent(
    `<body style="margin:0;display:flex;flex-wrap:wrap;align-items:flex-start;gap:10px;font:16px sans-serif;background:#222;color:#fff">${shots
      .map(({ file, entry }) =>
        `<div style="width:${MOBILE ? 360 : 730}px">${entry}<img style="width:100%" src="data:image/png;base64,${readFileSync(file).toString('base64')}"></div>`)
      .join('')}`,
  );
  await sheet.screenshot({ path: join(OUT, 'hammasi.png'), fullPage: true });
}
await browser.close();

const order = ['XATO', 'SERVER', 'KENG', 'UZUN MATNDA KENG', 'BOSHQA SAHIFA', 'TARJIMASIZ', 'KESILGAN', "FONGA QO'SHILDI", 'KICHIK TUGMA'];
const lines = [...seen.values()]
  .sort(({ key: a }, { key: b }) => order.indexOf(a.split(':')[0]) - order.indexOf(b.split(':')[0]))
  .map(({ key, where }) => `${key}  [${where.size > 3 ? `${where.size} sahifa` : [...where].join(' ')}]`);
console.log(lines.slice(0, MAX_LINES).join('\n'));
if (lines.length > MAX_LINES) console.log(`… yana ${lines.length - MAX_LINES} ta`);
console.log(`${role}: ${paths.length} sahifa, ${lines.length} topilma${shots.length ? `, rasm: ${join(OUT, 'hammasi.png')}` : ''}`);
process.exit(lines.length ? 1 : 0);
