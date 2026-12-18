import { renderToStaticMarkup } from 'react-dom/server';
import { QRCodeSVG } from 'qrcode.react';
import { mediaUrl } from '@/lib/media-url';
import { formatNumber } from '@/lib/number-format';
import { formatPhoneDisplay } from '@/lib/phone';
import { formatDateValue } from '@/lib/format-date';
import { itemNameFromService } from '@/modules/item-labels/item-name';
import { itemMeasure } from '@/modules/item-labels/item-measure';
import type {
  CustomerDiscountLine,
  ItemLabel,
  OrderSummaryLabel,
} from '@/modules/item-labels';
import { ensureLocale } from '@/i18n/resources';
import { translateIn } from '@/i18n/translate';
import type { Locale } from '@/i18n/types';

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

type LabelText = (key: string, params?: Record<string, string | number>) => string;

/**
 * Qog'oz tili — KORXONA sozlamasi (`companies.print_locale`), chop etayotgan
 * xodimning interfeys tili EMAS: xodimlar har xil tilda ishlaydi, mijoz
 * qo'lidagi yorliq va chek esa korxonada bir xil chiqsin. Hujjat bir
 * zumda (sinxron) chiziladi, shuning uchun til shu yerda eslab qolinadi.
 */
let paperLocale: Locale = 'uz-Latn';

function paperText(locale: Locale): LabelText {
  paperLocale = locale;
  return (key, params) => translateIn(locale, key, params);
}

/** Sana o'zbekcha yozilishidek: «3-noyabr 2026» (kun va oy chiziqcha bilan). */
function printDate(value: string | Date, withTime = false) {
  const text = formatDateValue(value, paperLocale, { absolute: true, withTime });
  return paperLocale.startsWith('uz') ? text.replace(/^(\d{1,2}) /, '$1-') : text;
}

/**
 * Tutuq belgisi bir xil: bazadagi «Ko'rpa» va tarjimadagi «To‘landi» bitta
 * chekda aralashib turmasin. Faqat matnga (teglar ichiga emas) va lotin
 * o'zbekchada. Yangi alifboda bazadagi matn O'GIRILMAYDI — yorliq kodida
 * «CH» bo'lishi mumkin.
 */
function typeset(body: string) {
  if (paperLocale !== 'uz-Latn') return body;
  return body.replace(/>([^<]*)</g, (_, text: string) =>
    `>${text.replace(/([A-Za-z])'([A-Za-z])/g, '$1‘$2')}<`,
  );
}

/** Narx NIMANING narxi ekani bilan: «6 m² × 15 000 so'm» — yolg'iz «Narx» tushunarsiz edi. */
function priceText(
  label: ItemLabel,
  t: LabelText,
  money: (v: string | number) => string,
) {
  if (!label.unitPrice) return null;
  const qty =
    label.unitType === 'piece'
      ? t('itemLabels.pieces', { n: label.quantity })
      : label.area
        ? `${Number(label.area)} ${label.unitType === 'kg' ? 'kg' : 'm²'}`
        : null;
  const price = qty ? `${qty} × ${money(label.unitPrice)}` : money(label.unitPrice);
  return label.pieceWorks ? `${price} + ${money(label.pieceWorks)}` : price;
}

/**
 * Uch qavat: tepada logo va korxona nomi («5/6» o'ngda), o'rtada QR va kim
 * (katta №, mijoz, telefon), pastda chiziq ostida NIMA — buyum nomi va
 * o'lchami, yakuniy yorliqda narx hisobi va ramkada summa. Buyum nomi xizmat
 * nomidan («Gilam yuvish» → «Gilam»). «5/6», narx va summa FAQAT qadoqdagi
 * yakuniy yorliqda: oldinroq ular yolg'on qolardi. Termoprinter faqat qora
 * chizadi. QR ichida FAQAT kod.
 */
function labelHtml(label: ItemLabel, t: LabelText) {
  const qr = renderToStaticMarkup(
    <QRCodeSVG value={label.code} size={96} level="M" marginSize={0} />,
  );
  const money = (value: string | number) =>
    t('itemLabels.money', { n: formatNumber(Number(value)) });
  const who = [
    label.customerName ? [t('itemLabels.fieldCustomer'), label.customerName] : null,
    !label.final && label.customerPhone
      ? [t('itemLabels.fieldPhone'), formatPhoneDisplay(label.customerPhone)]
      : null,
    // Qachon olingani: omborda uzoq turgan gilamni topganda ham kerak.
    label.pickedUpAt
      ? [
          t('itemLabels.fieldPickedUp'),
          printDate(label.pickedUpAt),
        ]
      : null,
  ].filter((r): r is string[] => r !== null);
  const item = itemNameFromService(label.serviceName, label.itemName);
  // Donada narx qatori sonni aytadi — «2 dona» ikki marta yozilmasin.
  const measure =
    label.final && label.unitType === 'piece' && label.unitPrice ? null : itemMeasure(label, t);
  const price = label.final ? priceText(label, t, money) : null;
  const count =
    label.final && label.itemNumber
      ? `<span class="count">${label.itemNumber}/${label.itemCount}</span>`
      : '';
  return `<section class="label tag">
    ${brandHtml(label.companyName, label.companyLogoUrl, count)}
    <div class="body">
      <div class="qr">${qr}<strong>${escapeHtml(label.code)}</strong></div>
      <div class="info">
        <strong class="id${label.shortId.length > 5 ? ' long' : ''}"><small>№</small>${escapeHtml(label.shortId)}</strong>
        ${who
          .map(([k, v]) => `<p><i>${escapeHtml(k)}</i><b>${escapeHtml(v)}</b></p>`)
          .join('')}
      </div>
    </div>
    <div class="what">
      <div class="item">
        <b>${escapeHtml(item ?? '')}</b>
        ${measure ? `<span>${escapeHtml(measure)}</span>` : ''}
      </div>
      ${price ? `<p class="price">${escapeHtml(price)}</p>` : ''}
      ${
        label.final && label.lineTotal != null
          ? `<div class="total"><span>${escapeHtml(t('itemLabels.fieldTotal'))}</span><b>${escapeHtml(money(label.lineTotal))}</b></div>`
          : ''
      }
    </div>
  </section>`;
}

/**
 * Brend qatori ilova shrifti (Inter) bilan — Arial'da korxona nomi
 * oddiy matndek ko'rinardi. Shrift kelmasa (internetsiz) Arial'ga tushadi;
 * chop etish shrift yuklanishini kutadi (`printHtml`).
 */
const BRAND_FONT =
  'https://fonts.googleapis.com/css2?family=Inter:wght@700;800&display=block';

const STYLE = `
  @import url("${BRAND_FONT}");
  @page { size: 58mm 60mm; margin: 0; }
  * { box-sizing: border-box; margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { background: #fff; color: #000; }
  body { font-family: Arial, Helvetica, sans-serif; }
  .label { width: 58mm; height: 60mm; overflow: hidden; display: flex;
    flex-direction: column; page-break-after: always; }
  .brand { flex: none; height: 6mm; margin: 0 2mm; display: flex; align-items: center;
    gap: 1.2mm; border-bottom: 0.3mm solid #000; }
  .logo { flex: none; display: grid; place-items: center; width: 4.6mm; height: 4.6mm;
    border-radius: 1.1mm; overflow: hidden; }
  .logo img { display: block; width: 100%; height: 100%; object-fit: cover;
    filter: grayscale(1); }
  .brand strong { min-width: 0; flex: 1; font-family: "Inter", Arial, sans-serif;
    font-size: 8pt; font-weight: 800; letter-spacing: -0.01em; line-height: 1;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  header { flex: none; display: flex; align-items: center; justify-content: space-between;
    gap: 1mm; margin-bottom: 1.2mm; }
  .id { font-size: 12pt; font-weight: 700; line-height: 1; white-space: nowrap; }
  .id.long { font-size: 10pt; }
  .id small { font-size: 1em; font-weight: 400; margin-right: 0.6mm; }
  .count { flex: none; padding: 0.4mm 1mm; border: 0.3mm solid #000; border-radius: 0.8mm;
    font-size: 7.5pt; font-weight: 700; line-height: 1; }
`;

/** Buyum yorlig'i: uch qavat — kim kimniki (QR, №, mijoz), pastda NIMA (buyum, o'lcham, summa). */
const TAG_STYLE = `
  .tag { padding: 1.5mm 2.5mm 2mm; }
  .tag .brand { margin: 0; }
  .tag .body { flex: 1; min-height: 0; display: flex; align-items: center; gap: 2.5mm; }
  .tag .qr { flex: none; width: 24mm; display: flex; flex-direction: column; align-items: center;
    gap: 0.8mm; }
  .tag .qr svg { display: block; width: 24mm; height: 24mm; }
  .tag .qr strong { font: 700 8pt/1 "Courier New", monospace; letter-spacing: 0.4mm; }
  .tag .info { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 1mm; }
  .tag .id { font-size: 15pt; margin-bottom: 0.6mm; }
  .tag .id.long { font-size: 12pt; }
  .tag .id small { font-size: 0.7em; }
  .tag .info p { font-size: 7pt; line-height: 1.2; }
  .tag .info i { display: block; font-style: normal; font-size: 5.5pt; line-height: 1.2; }
  .tag .info b { font-weight: 700; overflow: hidden; overflow-wrap: anywhere;
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
  .tag .what { flex: none; border-top: 0.3mm solid #000; padding-top: 1.2mm;
    display: flex; flex-direction: column; gap: 0.8mm; }
  .tag .item { display: flex; align-items: baseline; justify-content: space-between; gap: 1.5mm; }
  .tag .item b { min-width: 0; font-size: 10pt; font-weight: 700; line-height: 1.1;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tag .item span { flex: none; font-size: 7.5pt; font-weight: 700; white-space: nowrap; }
  .tag .price { font-size: 6.5pt; text-align: right; }
  .tag .total { display: flex; align-items: center; justify-content: space-between;
    padding: 0.9mm 1.5mm; border: 0.4mm solid #000; border-radius: 1mm; }
  .tag .total span { font-size: 7pt; }
  .tag .total b { font-size: 10pt; font-weight: 700; }
`;

function brandHtml(name: string | null, logoUrl: string | null, aside = '') {
  const logo = mediaUrl(logoUrl);
  return `<div class="brand">
      ${logo ? `<span class="logo"><img src="${escapeHtml(logo)}" alt="" /></span>` : ''}
      <strong>${escapeHtml(name ?? '')}</strong>
      ${aside}
    </div>`;
}

type SummaryLine = OrderSummaryLabel['lines'][number];

function measureText(unitType: SummaryLine['unitType'], measure: number, t: LabelText) {
  const n = formatNumber(measure);
  if (unitType === 'piece') return t('itemLabels.pieces', { n });
  if (unitType === 'kg') return `${n} kg`;
  return `${n} m²`;
}

/** 58×60 ga xizmatlar qismida shuncha qator sig'adi (sarlavha + narx qatorlari). */
const SUMMARY_LINE_BUDGET = 7;

/**
 * Xizmat sarlavhasi («Gilam · 3 ta») va ostida NARX bo'yicha qatorlar — gilamlar
 * har xil narxda yuvilishi mumkin. Joy yetmasa avval ko'p narxli xizmat bitta
 * jami qatorga yig'iladi, keyin qolgan xizmatlar «Yana N ta xizmat» bo'ladi —
 * summa baribir «Jami» da to'g'ri.
 */
function summaryLinesHtml(lines: SummaryLine[], works: OrderSummaryLabel['works'], t: LabelText) {
  const num = (n: number) => formatNumber(n);
  const sum = (label: string, value: number, cls = '') =>
    `<div class="sum ${cls}"><span>${escapeHtml(label)}</span><span>${escapeHtml(num(value))}</span></div>`;
  // Ishlar ham shu joydan oladi; uchtadan oshsa — bitta jami qator.
  const extra = !works?.length
    ? []
    : works.length > 3
      ? [sum(t('itemLabels.summary.works'), works.reduce((a, w) => a + w.total, 0))]
      : works.map((w) => sum(`${w.name} · ${measureText(w.unitType, w.measure, t)} × ${num(w.price)}`, w.total, 'work'));
  const limit = SUMMARY_LINE_BUDGET - extra.length;
  const collapsed = new Set<SummaryLine>();
  const cost = (l: SummaryLine) => 1 + (collapsed.has(l) ? 1 : l.rows.length);
  const used = () => lines.reduce((a, l) => a + cost(l), 0);
  for (const l of [...lines].sort((x, y) => y.rows.length - x.rows.length)) {
    if (used() <= limit) break;
    if (l.rows.length > 1) collapsed.add(l);
  }
  const shown: SummaryLine[] = [];
  let budget = limit;
  for (const [i, l] of lines.entries()) {
    const reserve = i < lines.length - 1 ? 1 : 0; // «Yana …» qatoriga joy
    if (cost(l) > budget - reserve) break;
    shown.push(l);
    budget -= cost(l);
  }
  const hidden = lines.slice(shown.length);
  const html = shown.map((l) => {
    const name = itemNameFromService(l.name) ?? l.name;
    const piece = l.unitType === 'piece';
    const title = piece
      ? name
      : `${name} · ${t('itemLabels.summary.count', { n: l.count })}`;
    if (collapsed.has(l)) {
      return `<div class="line"><b>${escapeHtml(title)}</b>${sum(
        measureText(l.unitType, l.rows.reduce((a, r) => a + r.measure, 0), t),
        l.total,
      )}</div>`;
    }
    const many = l.rows.length > 1;
    const rows = l.rows
      .map((r) => {
        const prefix = many && !piece ? `${t('itemLabels.summary.count', { n: r.count })} · ` : '';
        return sum(`${prefix}${measureText(l.unitType, r.measure, t)} × ${num(r.unitPrice)}`, r.total);
      })
      .join('');
    return `<div class="line"><b>${escapeHtml(title)}</b>${rows}</div>`;
  });
  if (hidden.length) {
    html.push(
      `<div class="line more">${sum(
        t('itemLabels.summary.moreServices', { n: hidden.length }),
        hidden.reduce((a, l) => a + l.total, 0),
      )}</div>`,
    );
  }
  if (extra.length) html.push(`<div class="line more">${extra.join('')}</div>`);
  return html.join('');
}

function discountLabel(d: CustomerDiscountLine, t: LabelText) {
  if (d.kind === 'percent') return `${t('itemLabels.summary.discount')} ${d.percent}%${d.washOnly ? ` (${t('itemLabels.summary.discountWash')})` : ''}`;
  if (d.kind === 'extra') return t('itemLabels.summary.discountExtra');
  if (d.kind === 'bonus') return t('itemLabels.summary.discountBonus');
  return t('itemLabels.summary.discount');
}

/**
 * Buyurtma cheki: xizmatlar (miqdor × narx = summa), chegirma MANBASI bilan,
 * to'lov usuli, pastda ramkada «Qoldiq» — haydovchi mijozdan shuni oladi.
 */
function orderSummaryHtml(s: OrderSummaryLabel, t: LabelText) {
  const num = (n: number) => formatNumber(n);
  const row = (label: string, value: string, cls = '') =>
    `<div class="sum ${cls}"><span>${escapeHtml(label)}</span><span>${escapeHtml(value)}</span></div>`;
  const date = printDate(new Date(), true);
  const method =
    s.paidMethods.length === 1
      ? ` (${t(`itemLabels.summary.method.${s.paidMethods[0]}`)})`
      : '';
  const due =
    s.remaining > 0
      ? `<span>${escapeHtml(t('itemLabels.summary.remaining'))}</span><strong>${escapeHtml(t('itemLabels.money', { n: num(s.remaining) }))}</strong>`
      : `<strong class="done">${escapeHtml(t('itemLabels.summary.paidFull'))}</strong>`;
  const lines = summaryLinesHtml(s.lines, s.works, t);
  return `<section class="label receipt">
    ${brandHtml(s.companyName, s.companyLogoUrl)}
    <div class="summary">
      <header>
        <strong class="id"><small>№</small>${escapeHtml(String(s.orderNumber))}</strong>
        <span class="count">${escapeHtml(t('itemLabels.summary.items', { n: s.itemCount }))}</span>
      </header>
      <div class="who">
        ${s.customerName ? row(t('itemLabels.fieldCustomer'), s.customerName) : ''}
        ${row(t('itemLabels.summary.date'), date)}
      </div>
      <div class="lines">${lines}</div>
      <div class="rows">
        ${s.discounts.length ? row(t('itemLabels.summary.subtotal'), num(s.subtotal)) : ''}
        ${s.discounts.map((d) => row(discountLabel(d, t), `−${num(d.amount)}`)).join('')}
        ${row(t('itemLabels.summary.total'), num(s.total), 'strong')}
        ${s.paid > 0 ? row(t('itemLabels.summary.paid') + method, num(s.paid)) : ''}
      </div>
      <div class="due">${due}</div>
    </div>
  </section>`;
}

const SUMMARY_STYLE = `
  .receipt { padding-top: 1.5mm; }
  .summary { flex: 1; min-height: 0; padding: 1.2mm 2mm 1.6mm; display: flex;
    flex-direction: column; }
  .summary header { margin-bottom: 0.3mm; }
  .summary .who { margin-bottom: 0.6mm; }
  .summary .who .sum span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis;
    font-weight: 700; }
  .lines { border-top: 0.25mm dashed #000; padding-top: 0.6mm; overflow: hidden; }
  .line { margin-bottom: 0.6mm; }
  .line .sum { padding-left: 1.5mm; }
  .line.more .sum { padding-left: 0; }
  .sum.work span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .line b { display: block; font-size: 6.5pt; white-space: nowrap; overflow: hidden;
    text-overflow: ellipsis; }
  .rows { flex: 1; border-top: 0.25mm dashed #000; padding-top: 0.6mm; margin-top: 0.2mm; }
  .sum { display: flex; justify-content: space-between; gap: 2mm; font-size: 6.3pt;
    line-height: 1.3; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .sum.strong { font-weight: 700; font-size: 6.8pt; }
  .due { display: flex; align-items: baseline; justify-content: space-between; gap: 2mm;
    margin-top: 0.8mm; padding: 0.9mm 1.4mm; border: 0.35mm solid #000;
    border-radius: 1mm; font-size: 7pt; font-weight: 700; }
  .due strong { font-size: 10.5pt; font-variant-numeric: tabular-nums; }
  .due strong.done { font-size: 8.5pt; width: 100%; text-align: center; }
`;

export function orderSummaryDocument(summary: OrderSummaryLabel, locale: Locale) {
  const t = paperText(locale);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${STYLE}${SUMMARY_STYLE}</style></head><body>${typeset(orderSummaryHtml(summary, t))}</body></html>`;
}

/**
 * Qog'oz tili interfeysnikidan boshqa bo'lsa, uning lug'ati hali kelmagan
 * bo'lishi mumkin. Yuklanmasa ham chop etiladi (ochiq tilda): yorliq kodi
 * allaqachon chiqarilgan, qog'ozsiz qolgani yomonroq.
 */
const paperReady = (locale: Locale) => ensureLocale(locale).catch(() => undefined);

/** Sexdan berishda: buyurtma yorlig'i. */
export async function printOrderSummary(summary: OrderSummaryLabel, locale: Locale) {
  await paperReady(locale);
  printHtml(orderSummaryDocument(summary, locale));
}

export function itemLabelsDocument(labels: ItemLabel[], locale: Locale) {
  const t = paperText(locale);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${STYLE}${TAG_STYLE}</style></head><body>${typeset(
    labels.map((label) => labelHtml(label, t)).join(''),
  )}</body></html>`;
}

/** Sexdagi USB yorliq printeri: brauzerning oddiy chop etish oynasi. */
function printHtml(html: string) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.srcdoc = html;
  frame.onload = () => {
    // Brend shrifti yuklanguncha kutiladi, aks holda birinchi yorliq Arial'da
    // chiqardi; internet bo'lmasa 1,5 soniyadan keyin baribir chop etiladi.
    const fonts = frame.contentDocument?.fonts.ready ?? Promise.resolve();
    const timeout = new Promise((resolve) => setTimeout(resolve, 1500));
    void Promise.race([fonts, timeout]).then(() => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    });
    setTimeout(() => frame.remove(), 60_000);
  };
  document.body.appendChild(frame);
}

/** Sexdagi USB yorliq printeri: brauzerning oddiy chop etish oynasi. */
export async function printItemLabels(labels: ItemLabel[], locale: Locale) {
  if (labels.length === 0) return;
  await paperReady(locale);
  printHtml(itemLabelsDocument(labels, locale));
}
