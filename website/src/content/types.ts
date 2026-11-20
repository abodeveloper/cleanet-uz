/** Bosh sahifaning butun matni. Yangi til — shu shaklda yangi fayl. */
export type ModuleIcon =
  | 'orders'
  | 'requests'
  | 'logistics'
  | 'gps'
  | 'qr'
  | 'cash'
  | 'payroll'
  | 'attendance'
  | 'insights'
  | 'ai'
  | 'customers'
  | 'control';

export type JourneyStage = {
  step: string;
  rail: string;
  title: string;
  text: string;
  points: string[];
};

import type { Story } from '@/components/v2/FeatureStory';

export type Dict = {
  meta: { title: string; description: string; keywords: string[]; ogTitle: string };
  nav: { how: string; features: string; pricing: string; faq: string; login: string; demo: string; menu: string };
  hero: {
    badge: string;
    badgeTag: string;
    /** Sarlavha: oddiy qism + urg'u + oddiy qism. */
    titleBefore: string;
    titleAccent: string;
    titleAfter: string;
    sub: string;
    ctaPrimary: string;
    ctaSecondary: string;
    screenAlt: string;
    chips: { title: string; text: string; tone: 'crit' | 'warn' | 'ok' }[];
    facts: { value: string; label: string }[];
    board: {
      live: string;
      summary: string;
      lanes: string[];
      late: string;
      urgent: string;
      cash: string;
      currency: string;
    };
  };
  stories: Story[];
  pain: { eyebrow: string; title: string; items: { old: string; title: string; text: string }[] };
  journey: {
    eyebrow: string;
    title: string;
    text: string;
    stages: JourneyStage[];
    chat: { channel: string; customer: string; time: string; q: string; ai: string; aiName: string; reply: string; leadTitle: string; leadText: string };
    map: { title: string; who: string; eta: string; ok: string };
    scan: { title: string; brand: string; intake: string; customer: string; phone: string; date: string; item: string; scanned: string; yes: string; no: string };
    wash: { title: string; before: string; after: string; chips: string[] };
    rack: { title: string; here: string; when: string; ready: string; /** «{n} ta» — `{n}` o'rniga son qo'yiladi. */ count: string };
    pay: { title: string; items: string; line: string; lineHint: string; discount: string; paid: string; due: string; click: string; delivered: string; stars: string };
  };
  owner: {
    eyebrow: string;
    title: string;
    lead: string;
    verdict: string;
    verdictHint: string;
    problems: { title: string; meta: string; action: string; tone: 'crit' | 'warn' }[];
    metrics: { label: string; value: string; change: string; good: boolean }[];
    ai: { title: string; hint: string; q: string; stages: string[]; answer: string; reasons: string[] };
    cash: { eyebrow: string; title: string; lead: string; places: { name: string; amount: string; note: string; warn?: boolean }[] };
  };
  modules: { eyebrow: string; title: string; more: string; items: { icon: ModuleIcon; title: string; text: string; href?: string }[] };
  steps: { eyebrow: string; title: string; items: { n: string; title: string; text: string }[]; ready: { label: string; ok: boolean }[]; okText: string; todoText: string };
  quote: { tag: string; text: string; author: string; value: string; valueLabel: string };
  pricing: { eyebrow: string; title: string; lead: string; mainTitle: string; mainHint: string; main: string[]; cta: string; extraTitle: string; extraHint: string; extra: string[] };
  faq: { eyebrow: string; title: string; items: { q: string; a: string }[] };
  final: {
    eyebrow: string;
    title: string;
    text: string;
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
  footer: { tagline: string; product: string; resources: string; company: string; blog: string; guides: string; contact: string; privacy: string; offer: string; rights: string };
  lang: { label: string; other: string };
};
