import { matchesAny } from '../actions/action-text.util';
import type { AssistantDataToolName } from './assistant-tool.types';

/**
 * Xodim O'ZI haqida so'rayapti. Umumiy qoidalardan OLDIN turadi: «maoshim
 * qachon beriladi» kassirda hamma xodim qoldig'iga tushmasin.
 */
export const OWN_QUESTIONS: Array<[RegExp, AssistantDataToolName[]]> = [
  [
    /tarifim|necha foiz ol|(m2|m²|metr|dona|kv).{0,25}(uchun|ga).{0,20}(qancha|necha).{0,12}(olaman|beriladi|toladi)|моя ставка|my rate/,
    ['my_rates'],
  ],
  [
    /maoshim|oyligim|ish haqim|avans(im|\s*old)|hisobim|jarimam|qancha (pul )?(ishlab topdim|topdim)|моя зарплата|мой аванс|my (salary|pay)/,
    ['my_pay'],
  ],
  [
    /kechik(dim|ganman|ishlarim)|davomatim|ishim soat|soat nechada ish|necha kun ishladim|kelmagan kunlarim|я опоздал|my attendance/,
    ['my_attendance'],
  ],
  [/murojaat(lar)?im|qongiroqlarim|мои обращени|my leads/, ['my_leads']],
  [/ishim(ni)? qayt|menga qaytgan|qayta yuvish jarima/, ['my_rewash']],
  [/(benzin|chiqim|xarajat)\S* (pulim|im)|chiqimim|xarajatim/, ['my_expenses']],
  [/qaysi mashina(da|m)|mashinam|safarim/, ['my_vehicle']],
  [
    /nima(ni)? yuv(ay|aman|ishim|amiz)|nima(ni)? qadoqla(y|yman|shim)|nima ish bor|qanday ish bor|nima qilay|nima qilishim|qayerga boraman|qayerga borishim|keyingi (manzil|mijoz|buyurtma|ish)|ishlarim|vazifalarim|navbatim|что мне делать|куда ехать|мои задачи|my tasks/,
    ['my_tasks'],
  ],
];

/** Javob xodimning o'z ma'lumotidan — umumiy gap bilan yozib bo'lmaydi. */
export function isOwnQuestion(message: string): boolean {
  return OWN_QUESTIONS.some(([re]) => matchesAny(re, message));
}
