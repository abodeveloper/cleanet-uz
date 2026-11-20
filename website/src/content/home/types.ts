/**
 * Bosh sahifaning butun matni (maket yozuvlari ham). Tartib — strategiya
 * hujjati bo'yicha: birinchi ekran → farq → AI'ning 4 bloki → tizimning
 * 8 yo'nalishi → bitta tizim → ishga tushirish, narx, savollar, demo.
 */
export type Block = {
  id: string;
  tag: string;
  title: string;
  text: string;
  points: string[];
  /** Tizim yo'nalishlarida: «AI bu yerda» qatori. */
  ai?: string;
  more: string;
  href: string;
};

export type HomeContent = {
  meta: { title: string; description: string; keywords: string[]; ogTitle: string };
  nav: { ai: string; platform: string; pricing: string; faq: string; login: string; demo: string; menu: string; lang: string };
  hero: {
    badge: string;
    title: string;
    sub: string;
    cta: string;
    cta2: string;
    note: string;
    dash: {
      menu: string[];
      title: string;
      period: string;
      verdict: string;
      problems: { title: string; meta: string; page: string; tone: 'crit' | 'warn' }[];
      metrics: { label: string; value: string; change: string; good: boolean }[];
    };
    phone: { bot: string; today: string; title: string; lines: string[]; time: string; ask: string; open: string };
  };
  diff: { tag: string; title: string; text: string; oldTitle: string; old: string[]; neu: string[] };
  ai: { tag: string; title: string; text: string; blocks: Block[] };
  aiMocks: {
    forecast: { caption: string; value: string; next: string; today: string; cards: { label: string; value: string }[] };
    seller: { shop: string; status: string; msgs: { me: boolean; text: string }[]; cardTitle: string; cardText: string; send: string; notes: { meta: string; title: string }[] };
    assistant: { title: string; q: string; a: string; chart: string; days: string[]; chips: string[] };
    inbox: { title: string; waiting: string; items: { name: string; meta: string }[]; ad: string; msgs: { me: boolean; text: string }[]; foot: string; footHint: string; action: string };
  };
  platform: { tag: string; title: string; aiLabel: string; blocks: Block[] };
  mocks: {
    order: { title: string; customer: string; status: string; steps: string[]; items: { name: string; size: string; qty: string; status: string; tone: 'info' | 'ok' | 'mute' }[]; ready: string; readyValue: string; rack: string; rackValue: string; label: { brand: string; customer: string; item: string; calc: string; sum: string; sumValue: string } };
    route: { title: string; sub: string; first: { title: string; meta: string; eta: string; ok: string; action: string }; rest: { n: string; title: string; meta: string; late?: boolean }[] };
    map: { car: string; moving: string; street: string; area: string; driver: string; alert: string; alertText: string };
    customers: { title: string; chips: string[]; rows: { name: string; meta: string; stage: string; tone: 'ok' | 'warn' | 'info' | 'crit' }[]; ad: string; adCost: string };
    cabinet: { shop: string; hello: string; order: string; status: string; ready: string; due: string; dueValue: string; pay: string; works: string; notes: { meta: string; title: string; text?: string }[]; rating: string };
    cash: { total: string; totalValue: string; places: { name: string; value: string; note?: string; warn?: boolean }[]; day: string; dayText: string; dayStatus: string };
    team: { title: string; came: string; rows: { name: string; role: string; time: string; via: string; late?: string }[]; pay: string; payValue: string; payStatus: string };
    audit: { title: string; rows: { time: string; who: string; what: string; hint?: string }[]; ready: string };
  };
  oneSystem: { tag: string; title: string; text: string; before: string; after: string; rows: [string, string][] };
  start: { tag: string; title: string; steps: { title: string; text: string }[] };
  pricing: { tag: string; title: string; name: string; price: string; includes: string; cta: string };
  faq: { tag: string; title: string; items: { q: string; a: string }[] };
  final: {
    title: string;
    text: string;
    alt: string;
    name: string;
    namePh: string;
    phone: string;
    phonePh: string;
    size: string;
    sizes: string[];
    submit: string;
    sending: string;
    privacy: string;
    sent: string;
    error: string;
    phoneError: string;
  };
  footer: { tagline: string; ai: string; platform: string; contact: string; rights: string; contactItems: string[] };
};
