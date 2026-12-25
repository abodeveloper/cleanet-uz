import { UserRole } from '../../../common/enums';
import { extractOrderRef } from '../tools/assistant-message.util';
import { foldText, isQuestionLike, matchesAny } from './action-text.util';

/**
 * Dala va tsex xodimi muammoni AYTADI — «mashinam buzildi», «mijoz uyida
 * yo'q», «bugun kela olmayman». Ilgari AI faqat maslahat berardi, idorada esa
 * hech kim bilmasdi (2026-12-25). Endi karta: kimga va aynan qaysi gap borishi
 * ko'rinadi, xodim bosgandagina yuboriladi.
 */
export const OFFICE_TOPICS = [
  'vehicle',
  'customer_absent',
  'absence',
  'late',
  'item',
  'equipment',
  'message',
] as const;
export type OfficeTopic = (typeof OFFICE_TOPICS)[number];
export type OfficeTarget = 'owner' | 'manager' | 'operator' | 'office';

export type OfficeReport = {
  topic: OfficeTopic;
  to: OfficeTarget;
  text: string;
  orderRef: string | null;
};

const TOPICS: Array<[RegExp, Exclude<OfficeTopic, 'message'>]> = [
  [
    /((?<!yuvish )mashina\S*|moshina\S*|labo|damas|gazel\S*|balon\S*|gildirak\S*|motor\S*|akkumulyator\S*)\s+(\S+\s+){0,2}(buzil(?!ma)|yurma|yonma|teshil(?!ma)|yoril(?!ma)|otdi|ochib|tortma|ishlama|zavod bolma)|(benzin|yoqilg|metan|propan|salyarka)\S*\s+(\S+\s+){0,2}(tugad|tugab|qolma)|avariya|dtp|машина\s+(слома|не завод)|(car|van|truck)\s+(broke|won.?t start)|колесо|авари/,
    'vehicle',
  ],
  [
    /(?<!men )(?<![a-z])uyida\s+(hech kim\s+)?yoq|mijoz\S*\s+(\S+\s+){0,3}(yoq ekan|yoq|ochma|kotarma|chiqma|javob berma)|eshik\S*\s+(\S+\s+)?ochma|(клиент\S*|дома)\s+(\S+\s+){0,2}(нет|не открыва|не отвеча)|никого нет дома/,
    'customer_absent',
  ],
  [
    /kasal(man|landim| bolib)|betob|(?<![a-z])(mazam|tobim) yoq|(ishga|bugun|ertaga)\s+(\S+\s+){0,3}(kela?\s?olma|kelolma|chiqa?\s?olma|chiqolma|borolma)|заболел|не (смогу|выйду)|болею/,
    'absence',
  ],
  [/kech(ik)?(aman|yapman|ib qol)|probka\S*|опаздыва|в пробке/, 'late'],
  [
    /yorli[gq]\S*\s+(\S+\s+)?(yoq|tushib|yoqol(?!ma)|oqilma)|(gilam|korpa|buyum|parda|adyol|yorliq)\S*\s+(\S+\s+){0,2}(yirtil(?!ma)|yirtiq|kuyib|kuydi|yoqol(?!ma)|topilma|rangi (ket(?!ma)|ochd)|buzil(?!ma)|yetishma)|ковер\S*\s+(порва|пропа)|не хватает ковр/,
    'item',
  ],
  [
    /(stanok|apparat|kir yuvish mashina|quritgich|nasos|shampun|kimyo|poroshok|suv|svet|tok|gaz)\S*\s+(\S+\s+){0,2}(buzil(?!ma)|ishlama|tugad|tugab|qolma|yoq|ochdi|ochib|kelma)|(вода|свет|порошок|станок)\S*\s+(кончи|нет|слома|отключ)/,
    'equipment',
  ],
];

const TO: Array<[RegExp, OfficeTarget]> = [
  [/^(rahbar|direktor|xojayin|boshliq|egasi|начальник|директор)/, 'owner'],
  [/^(menejer|menedjer|менеджер)/, 'manager'],
  [/^(operator|оператор)/, 'operator'],
  [/^(ofis|idora|офис)/, 'office'],
];
const TELL =
  /^\s*(rahbar\S*|direktor\S*|xo[‘'`’]?jayin\S*|boshliq\S*|menejer\S*|menedjer\S*|operator\S*|ofis\S*|idora\S*|начальник\S*|директор\S*|менеджер\S*|оператор\S*)\s+(?:ayt|yoz|xabar\s+(?:ber|yubor)|yetkaz|скажи|передай|сообщи)(?:ib\s+qo[‘'`’]?y|ing|gin)?(?!\p{L})\s*[:,—-]?\s*(.+)$/iu;

/** Mijozga aytiladigan gap yoki maslahat so'rovi emas — FAKT aytilgan. */
export function parseOfficeReport(message: string): OfficeReport | null {
  const text = message.replace(/\s+/g, ' ').trim();
  if (text.length > 400) return null;
  const orderRef = extractOrderRef(text);
  const ref = orderRef && /^\d+$/.test(orderRef) ? orderRef : null;
  const tell = TELL.exec(text);
  if (tell) {
    const to = TO.find(([re]) => re.test(foldText(tell[1])))?.[1] ?? 'office';
    return tell[2].trim().length < 3
      ? null
      : { topic: 'message', to, text: tell[2].trim(), orderRef: ref };
  }
  // «Mashina buzilsa nima qilaman?» — savol: maslahat beriladi, xabar ketmaydi.
  if (/(?<![a-z])\p{L}+(sa|sam|sang)(?![a-z])/u.test(foldText(text)))
    return null;
  // «… nima qilay» — fakt ham bor: xabar ham, maslahat ham kerak (`withAdvice`).
  const fact = text.replace(
    /[,.]?\s*(endi\s+)?(nima qil\S*|qanday qil\S*|что делать)\s*\??\s*$/iu,
    '',
  );
  // «Hech kim yo'q» dagi «kim» — savol so'zi emas.
  if (!fact.trim() || isQuestionLike(fact.replace(/hech\s+kim/gi, ' '))) {
    return null;
  }
  const topic = TOPICS.find(([re]) => matchesAny(re, fact))?.[1];
  return topic
    ? { topic, to: 'office', text: fact.trim(), orderRef: ref }
    : null;
}

/** Kimga boradi — lavozimlar, birinchisida odam bo'lmasa keyingisi. */
export function officeRoles(
  r: Pick<OfficeReport, 'topic' | 'to'>,
): UserRole[][] {
  const lead = [UserRole.MANAGER, UserRole.COMPANY_ADMIN];
  if (r.to === 'owner') return [[UserRole.COMPANY_ADMIN]];
  if (r.to === 'manager') return [[UserRole.MANAGER], [UserRole.COMPANY_ADMIN]];
  if (r.to === 'operator') return [[UserRole.OPERATOR], lead];
  // Mijoz bilan gaplashadigan — operator; qolgani boshqaruvniki.
  return r.topic === 'customer_absent'
    ? [[UserRole.OPERATOR, UserRole.MANAGER], [UserRole.COMPANY_ADMIN]]
    : [lead];
}
