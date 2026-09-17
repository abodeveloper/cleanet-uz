/**
 * Koddan AVTOMATIK chiqariladigan «tizim faktlari».
 * Manba — common/enums (yagona haqiqat). Bu blok hech qachon qo‘lda yozilmaydi:
 * enum o‘zgarsa, AI ko‘radigan ro‘yxat ham o‘zi o‘zgaradi (drift yo‘q).
 *
 * Bu yerda faqat KODLAR ro‘yxati (to‘liq, dolzarb). Ularning ma’nosi
 * (tushuntirish) curated KNOWLEDGE_SECTIONS da — va knowledge-sync testi
 * har bir kod tushuntirilganini kafolatlaydi.
 */
import {
  CancelReasonCategory,
  ExpensePaidBy,
  ExpenseStatus,
  OrderFulfillmentMode,
  OrderType,
  OrderLifecycleStatus,
  PaymentMethod,
  RewashCategory,
  ServiceUnitType,
  SubscriptionState,
  UserRole,
  ServiceFulfillmentScope,
} from '../../../common/enums';

type FactGroup = {
  label: string;
  values: string[];
};

/** Har guruh — enum qiymatlaridan (Object.values) to‘g‘ridan-to‘g‘ri. */
export const SYSTEM_FACT_GROUPS: FactGroup[] = [
  { label: 'Rollar', values: Object.values(UserRole) },
  {
    label: 'Buyurtma statuslari (kod)',
    values: Object.values(OrderLifecycleStatus),
  },
  { label: 'Bajarish turi', values: Object.values(OrderFulfillmentMode) },
  { label: 'Buyurtma turi', values: Object.values(OrderType) },
  { label: 'To‘lov usullari', values: Object.values(PaymentMethod) },
  { label: 'Chiqim holatlari', values: Object.values(ExpenseStatus) },
  { label: 'Chiqimni kim to‘lagan', values: Object.values(ExpensePaidBy) },
  { label: 'Xizmat birliklari', values: Object.values(ServiceUnitType) },
  {
    label: 'Xizmat bajarish doirasi',
    values: Object.values(ServiceFulfillmentScope),
  },
  { label: 'Qayta yuvish sabablari', values: Object.values(RewashCategory) },
  {
    label: 'Bekor qilish sabablari',
    values: Object.values(CancelReasonCategory),
  },
  { label: 'Obuna holatlari', values: Object.values(SubscriptionState) },
];

/** Sync testi shu ro‘yxat asosida har bir kodni tekshiradi. */
export const ALL_SYSTEM_FACT_CODES: string[] = SYSTEM_FACT_GROUPS.flatMap(
  (g) => g.values,
);

export function buildSystemFactsBlock(): string {
  const lines = SYSTEM_FACT_GROUPS.map(
    (g) => `- ${g.label}: ${g.values.join(', ')}`,
  );
  return [
    '### Tizim faktlari (koddan avtomatik — har doim dolzarb)',
    'Quyidagi kodlar tizimda mavjud bo‘lgan to‘liq ro‘yxat. Boshqa status/rol/usulni o‘ylab topmang.',
    ...lines,
  ].join('\n');
}
