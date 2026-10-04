import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';
import type { AssistantToolDefinition } from './assistant-tool.types';

/** Rol bo‘yicha ruxsat etilgan ma'lumot tool'lari. */
export const ASSISTANT_TOOL_DEFINITIONS: AssistantToolDefinition[] = [
  {
    name: 'dashboard_summary',
    description:
      'Bosh sahifa KPI: jami/ochiq buyurtmalar, bugungi ko‘rsatkichlar, mijozlar, daromad, qarz, kechilgan.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.CASHIER],
  },
  {
    name: 'finance_summary',
    description:
      'Moliya jamlanmasi: kirim, chiqim, sof foyda, qarz, kechilgan, to‘lov usullari bo‘yicha.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'overview_stats',
    description:
      'Biznes sharhi KPI: davr bo‘yicha daromad, foyda, buyurtmalar, o‘rtacha chek, WIP, top xodimlar.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'orders_report',
    description:
      'Buyurtmalar tahlili: holat taqsimoti, bekor, rewash, yetkazish va bosqich vaqtlari.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'my_work_stats',
    description:
      'Joriy xodimning o‘z ish/KPI hisoboti: bajarilgan ish, haq, rewash, rolga xos ko‘rsatkichlar.',
    allowedRoles: [
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
      UserRole.DRIVER,
      UserRole.MANAGER, UserRole.OPERATOR,
      UserRole.CASHIER,
    ],
    defaultPeriod: DateRangePeriod.THIS_MONTH,
  },
  {
    name: 'tasks_summary',
    description:
      'Vazifalar doskasi xulosasi: navbat, haydovchi/sex/joyida vazifalar soni (rolga qarab).',
    allowedRoles: [
      UserRole.COMPANY_ADMIN, UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
      UserRole.DRIVER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
    ],
  },
  {
    name: 'order_lookup',
    description:
      'Bitta aniq buyurtma: raqam (#452) yoki UUID bo‘yicha status, summa, to‘lov, mijoz, vaqtlar. ' +
      'Savolda buyurtma raqami bo‘lsa («#123», «123-buyurtma kechikmoqda») ishlating; params.orderRef — raqam. ' +
      'Ko‘p buyurtma bo‘yicha son/holat kerak bo‘lsa — pending_orders.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN, UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
      UserRole.DRIVER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
    ],
  },
  {
    name: 'debtors_summary',
    description:
      'Qarzdorlar jamlanmasi: jami qarz, qarzdorlar soni, muddati o‘tganlar. «Qancha qarz bor», «qarzdorlar» savoliga. ' +
      'Aniq kimlar ekanini so‘rasa — debtors_top; bitta mijoz qarzi — customer_debt_search.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'debtors_top',
    description:
      'Eng katta qarzdorlar ro‘yxati (top N). params: limit, overdueOnly. «Kimning qarzi ko‘p» savoliga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'customer_debt_search',
    description:
      'Mijoz ismi yoki telefon bo‘yicha qarz qidiruv. params: customerSearch. ' +
      'Faqat shu mijozning qarzi so‘ralsa; mijoz haqida umumiy ma’lumot kerak bo‘lsa — customer_lookup.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER, UserRole.OPERATOR],
  },
  {
    name: 'customer_lookup',
    description:
      'Mijoz kartasi: ism yoki telefon bo‘yicha. Javobda telefon maskalanadi (***4567). params: customerSearch. ' +
      'Savolda mijoz ismi/telefoni bo‘lsa ishlating; faqat qarzi kerak bo‘lsa — customer_debt_search.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER, UserRole.OPERATOR],
  },
  {
    name: 'finance_income_period',
    description:
      'Davr bo‘yicha kirim (to‘lovlar): soni va oxirgi to‘lovlar ro‘yxati. params: period.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
    defaultPeriod: DateRangePeriod.TODAY,
  },
  {
    name: 'expenses_summary',
    description:
      'Chiqimlar jamlanmasi: tasdiqlangan, tasdiq kutayotgan, kategoriya bo‘yicha, qaytarilmagan xodim xarajatlari. ' +
      '«Chiqimlar», «xarajatlar» savoliga; alohida chiqimlar ro‘yxati kerak bo‘lsa — expenses_period.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'expenses_period',
    description:
      'Davr bo‘yicha chiqimlar ro‘yxati. params: period, expenseStatus (pending | approved | rejected). ' +
      '«Tasdiq kutayotgan chiqim» — expenseStatus: pending. Faqat jami/kategoriya kerak bo‘lsa — expenses_summary.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
    defaultPeriod: DateRangePeriod.THIS_MONTH,
  },
  {
    name: 'customers_report',
    description:
      'Mijozlar hisoboti: yangi mijozlar, takroriy buyurtma, top mijozlar, qarz aging, sifat qo‘ng‘iroqlari. ' +
      '«Mijozlar statistikasi», «yangi mijozlar», «sifat qo‘ng‘iroqlari» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'pending_orders',
    description:
      'Ochiq buyurtmalar: holat bo‘yicha soni, kechikkan yetkazishlar, 7+ kun ochiq, express navbat. ' +
      '«Ochiq buyurtmalar», «kechikkan yetkazish», «navbatda nechta» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.CASHIER],
  },
];

export function toolsForRole(role: UserRole): AssistantToolDefinition[] {
  return ASSISTANT_TOOL_DEFINITIONS.filter((t) =>
    t.allowedRoles.includes(role),
  );
}
