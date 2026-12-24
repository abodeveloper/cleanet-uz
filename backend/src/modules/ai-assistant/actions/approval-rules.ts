import { ExpenseCategory } from '../../../common/enums';
import { extractOrderRef } from '../tools/assistant-message.util';
import { foldText, isQuestionLike, stripPhones } from './action-text.util';
import { nameHits, peopleIn, wordsOf } from './people-in-text';
import { expenseCategoryOf, parseMoneyAmounts } from './money-action-rules';

/**
 * «Bekzodning benzin chiqimini tasdiqla», «№ 12 kechishini rad et: mijoz pul
 * beraman degan» (rahbar roziligi 2026-12-25). Modelsiz. Summa va odam gapdan
 * emas, kutayotgan so'rovdan olinadi — gap faqat QAYSI biri ekanini aytadi. Sof.
 */
export type ApprovalRequest = {
  kind: 'expense' | 'waiver';
  accept: boolean;
  /** Rad etish sababi — ikki nuqtadan keyingi gap. */
  reason: string | null;
  /** «Hammasini tasdiqla» — bittalab qilinadi. */
  all: boolean;
  orderNumber: number | null;
  amounts: number[];
  category: ExpenseCategory | null;
};

const REJECT =
  /rad (et|qil)(?!il|gan|di|ish)|tasdiqlama(?!gan|di)|отклони(?!л|ть)|откажи|(?<!\p{L})reject(?!ed)/u;
const ACCEPT =
  /tasdiqla(?!n|gan|sh|di|ma|b ber)|tasdiqlab (qoy|ber)|tasdiqlayman|ruxsat ber(?!il|gan|di|ma)|подтверди(?!л|ть)|одобри(?!л|ть)|(?<!\p{L})approve(?!d)/u;
const WAIVER = /kechish|kechilgan|kechir|списан|waiver|write.?off/u;
const EXPENSE = /chiqim|xarajat|harajat|sarf|rasxod|pulini|расход|expense/u;
const ALL = /(?<!\p{L})hamma|barcha|все(?!м)|всё|(?<!\p{L})all(?!\p{L})/u;
const NOT_THIS = /eslat|izoh(ga|iga)|xabar (yubor|yoz)|напомн|remind/u;

export function parseApproval(message: string): ApprovalRequest | null {
  const at = /:(?!\d)/.exec(message);
  const head = at ? message.slice(0, at.index) : message;
  const folded = foldText(head);
  const lower = head.toLowerCase();
  const has = (re: RegExp) => re.test(folded) || re.test(lower);
  if (has(NOT_THIS) || isQuestionLike(head)) return null;
  const reject = has(REJECT);
  if (!reject && !has(ACCEPT)) return null;
  const waiver = has(WAIVER);
  if (!waiver && !has(EXPENSE)) return null;
  const ref = extractOrderRef(stripPhones(head));
  const category = expenseCategoryOf(head);
  return {
    kind: waiver ? 'waiver' : 'expense',
    accept: !reject,
    reason: at
      ? message
          .slice(at.index + 1)
          .trim()
          .slice(0, 300) || null
      : null,
    all: has(ALL),
    orderNumber: ref && /^\d+$/.test(ref) ? Number(ref) : null,
    amounts: parseMoneyAmounts(head),
    category: waiver || category === ExpenseCategory.OTHER ? null : category,
  };
}

export type PendingRequest = {
  id: string;
  amount: number;
  byId: string | null;
  byName: string | null;
  category?: string;
  orderNumber?: number | null;
};

/** «…ning» bo'lsa ham odam emas. */
const NOT_PERSON =
  /^(haydovchi|yuvuvchi|qadoqlovchi|xodim|operator|menejer|kassir|buyurtma|mijoz|korxona|bugun|kecha)/;

/**
 * Gapda aytilgan har belgi mos kelishi shart. Aytilgan ODAM boshqa bo'lsa
 * so'rov olinmaydi: yagona kutayotgan chiqim Bekzodniki bo'lib, «Azizning
 * chiqimini tasdiqla» deyilsa Bekzodniki tasdiqlanib ketmasin.
 */
export function matchPending<T extends PendingRequest>(
  message: string,
  req: ApprovalRequest,
  pending: T[],
  staff: Array<{ id: string; name: string }>,
): T[] {
  const head = message.split(/:(?!\d)/)[0];
  const said = wordsOf(head);
  const people = new Set(peopleIn(said, staff).map((p) => p.id));
  const known = (w: string) => staff.some((p) => nameHits([w], p.name) > 0);
  const stranger = said.some(
    (w) =>
      (/(ov|ev|yev|ova|eva|yeva)(ga|ni|ning|dan)?$/.test(w) ||
        (/\p{L}{3,}ning$/u.test(w) &&
          !NOT_PERSON.test(w) &&
          expenseCategoryOf(w) === ExpenseCategory.OTHER)) &&
      !known(w),
  );
  if (stranger) return [];
  return pending.filter(
    (r) =>
      (!people.size || (r.byId != null && people.has(r.byId))) &&
      (!req.amounts.length || req.amounts.includes(Math.round(r.amount))) &&
      (!req.category || r.category === (req.category as string)) &&
      (req.orderNumber == null || r.orderNumber === req.orderNumber),
  );
}
