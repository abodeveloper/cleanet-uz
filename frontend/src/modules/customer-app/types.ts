import type { CustomerDiscountLine } from '@/modules/item-labels/types';
import type { SocialKind } from '@/modules/auth/schemas/contact-links-form';
/** Kabinet tillari — bot uz/ru, kirill va inglizcha faqat Kabinetda (bot o'zbekcha yozadi). */
export type CustomerAppLocale = 'uz' | 'ru' | 'uz-cyrl' | 'uz-new' | 'en';

export type CustomerAppSession =
  /** Raqami ulanmagan — mehmon tokeni (ochiq ma'lumot; eski serverda yo'q). */
  | { linked: false; locale: CustomerAppLocale; companyName: string; guestToken?: string; brandColor?: string | null }
  | { linked: true; locale: CustomerAppLocale; companyName: string; token: string; brandColor?: string | null };

/** Brauzerda (Telegramsiz) ochilgan Kabinet. */
export interface CustomerAppWebBoot {
  companyName: string;
  /** Kabinet rangi (rahbar sozlamasi; `null` — standart). Eski serverda yo'q. */
  brandColor?: string | null;
  linked: false;
  guestToken: string;
  /** Korxona «Mijozlarga SMS» ni yoqqan — SMS kod bilan kirish bor. */
  webLogin: boolean;
  botUsername: string | null;
  /** Korxona boti ulangan — Telegram orqali kirish bor (SMS'dan mustaqil). */
  telegramLogin?: boolean;
}

/** Kod yuborildi — raqam bazada bo'lmasa ham javob shu. */
export interface CustomerAppCodeSent {
  ok: true;
  /** Yashirin raqam: «+998 90 *** ** 67». */
  phone: string;
  expiresInSeconds: number;
  resendInSeconds: number;
}

export interface CustomerAppOrderSummary {
  orderNumber: number;
  createdAt: string;
  status: string;
  /** Mijoz tilidagi holat — bot bilan bitta manbadan. */
  statusTitle: string;
  statusHint: string;
  /** Qarz to'lash muddati o'tgan bo'lsa — necha kun (Toshkent kuni). Eski serverda yo'q. */
  overdueDays?: number | null;
  emoji: string;
  fulfillmentMode: 'workshop' | 'on_site';
  /** Bosqich rasmi — server hal qiladi (`customerStageScene`). Eski serverda yo'q. */
  stageScene?: string | null;
  /** Hozir mijozga kelayotgan xodim (yo'lga chiqqan bo'lsa). Eski serverda yo'q. */
  courier?: CustomerAppCourier | null;
  /** Asosiy buyum turi — rasm shunga mos (eski serverda yo'q). */
  itemKind?: 'carpet' | 'quilt' | 'curtain' | 'other' | null;
  closed: boolean;
  cancelled: boolean;
  itemCount: number;
  total: number;
  paid: number;
  remaining: number;
  /** Xodim so'ragan, hali to'lanmagan oldindan to'lov (eski serverda yo'q). */
  advancePay?: { amount: number; inProgress: boolean } | null;
  /** Yopilgan, hali baholanmagan (va baho yoqilgan) buyurtma. */
  canRate: boolean;
  /** Yakunlangan, 30 kun ichida — «Shikoyat qilish» (eski serverda yo'q). */
  canComplain?: boolean;
}

export interface CustomerAppCourier {
  kind: 'driver' | 'master';
  name: string;
  phone: string | null;
  state: 'coming' | 'arrived';
  /** «3,9 km · 12 daqiqa» — joy ma'lum bo'lsa (botdagi hisob bilan bir). */
  eta?: string | null;
}

/** Past baho sababi — botdagi tugmalar bilan bir ro'yxat (`RATING_REASONS`). */
export const CUSTOMER_APP_RATING_REASONS = [
  'late',
  'stain',
  'damaged',
  'service',
  'price',
  'other',
] as const;
export type CustomerAppRatingReason = (typeof CUSTOMER_APP_RATING_REASONS)[number];

export interface CustomerAppProgress {
  /** `at` — qadam boshlangan payt, faqat aniq yozilgan bo'lsa (eski serverda yo'q). */
  stages: { title: string; state: 'done' | 'current' | 'todo'; at?: string | null }[];
  schedule: { label: string; value: string } | null;
}

export type CustomerAppActiveOrder = CustomerAppOrderSummary & CustomerAppProgress;

/** Kabinet ko'rinishi — rahbar sozlaydi. Eski serverda yo'q. */
export interface CustomerAppBrand {
  /** `mark` — faqat belgi (yonida nom), `wordmark` — nom logotipda, `auto` — shakldan. */
  logo: 'auto' | 'mark' | 'wordmark';
  /** `#rrggbb` yoki `null` — standart rang. */
  color: string | null;
  slogan: string;
  tagline: string | null;
}

export interface CustomerAppAddress {
  key: string;
  kind: 'home' | 'previous';
  address: string;
  /** Faqat ANIQ nuqta — taxminiy nuqta yuborilmaydi. */
  location: { lat: number; lng: number } | null;
}

export interface CustomerAppOverview {
  /** Mehmon (raqamsiz) — shaxsiy ma'lumot yo'q (server `guestOverview`). */
  guest?: true;
  /** Faqat mehmonga: AI suhbati yoqilgan — kirgach ochiladi. Eski serverda yo'q. */
  aiChat?: boolean;
  company: { name: string; logoUrl: string | null; phone: string | null; botLink?: string | null };
  brand?: CustomerAppBrand;
  customer: { fullName: string; phone?: string | null; /** Qo'shimcha raqam (eski serverda yo'q). */ phone2?: string | null; /** Raqamni SMS kod bilan almashtirish bor (eski serverda yo'q). */ phoneChangeSms?: boolean; /** Aksiya SMS'iga rozilik — `null`: korxonada SMS o'chiq (savol yo'q). Eski serverda yo'q. */ promoSms?: { consent: boolean; optedOut: boolean } | null; /** Ism hali kiritilmagan (eski serverda yo'q). */ nameUnknown?: boolean; since?: string | null; /** Bekor qilinmagan buyurtmasi yo'q. Eski serverda yo'q. */ isNew?: boolean };
  addresses?: CustomerAppAddress[];
  /**
   * Shaxsiy ma'lumotlarga rozilik (eski serverda yo'q — darvoza yo'q).
   * `askPromo` — kirish/rozilik oynasida aksiya SMS belgisi ko'rsatiladimi.
   */
  privacy?: CustomerAppPrivacyState;
  /** O'rtacha baho va soni (kichik namunada `null`). */
  ratings?: { avg: number; count: number } | null;
  account: {
    /** Yopilgan buyurtmalar qarzi. */
    debt: number;
    debtDue: string | null;
    /** Muddat o'tgan bo'lsa — necha kun (server hisobi). Eski serverda yo'q. */
    debtOverdueDays?: number | null;
    /** Ochiq buyurtmalar qoldig'i — hali qarz emas. */
    openDue: number;
    canPayOnline: boolean;
  };
  active: CustomerAppActiveOrder[];
  /** Operator hali ko'rmagan so'rov — ikkinchisi yuborilmaydi. */
  request: {
    id: string;
    createdAt: string | null;
    services: string[];
    /** Miqdor bilan (eski serverda yo'q). */
    items?: { name: string; detail: string | null }[];
    /** Eski serverda yo'q. */
    mode?: 'workshop' | 'on_site' | null;
    /** Standart yoki tezkor; so'ralmagan bo'lsa `null`. Eski serverda yo'q. */
    orderType?: 'standard' | 'express' | null;
    /** «Bugun» / «Ertaga» / «Qo'ng'iroqda kelishiladi». */
    when?: string;
    address?: string | null;
    /** Operator hozir ishlamasa — qachon qo'ng'iroq qilishi. */
    nextCall?: string | null;
    /** Operator hali bog'lanmagan — mijoz o'zgartira oladi. */
    canEdit?: boolean;
    /** Tahrir formasi uchun xom qiymatlar (o'girilmaydi). */
    draft?: {
      fulfillmentMode: 'workshop' | 'on_site' | null;
      orderType?: 'standard' | 'express' | null;
      serviceIds: string[];
      items: { serviceId: string; sizes: { w: number; l: number }[]; count: number | null; addonIds?: string[] }[];
      location: { lat: number; lng: number } | null;
      addressText: string | null;
      when: CustomerAppRequestWhen;
      comment: string | null;
    };
  } | null;
  /** Buyurtma berish yoqilgan va chat to'silmagan. */
  ordering: boolean;
  /** O'qilmagan xabarlar soni (qo'ng'iroqcha). Eski serverda yo'q. */
  unreadMessages?: number;
  orders: CustomerAppOrderSummary[];
  /** «Oila a'zosi»: kartalar tanlovi va kim kuzatadi. Eski serverda yo'q. */
  viewer?: CustomerAppViewer;
}

export interface CustomerAppFamilyCard {
  customerId: string;
  name: string;
  /** Shu Telegram'ning o'z kartasi. */
  self: boolean;
  /** Bu karta xabarlari botda o'chirilgan. */
  muted: boolean;
  /** Hozir ko'rilayotgan karta. */
  current: boolean;
}

export interface CustomerAppViewer {
  /** Oila a'zosining kartasi ko'rilyapti — profil va manzil o'zgarmaydi. */
  family: boolean;
  cards: CustomerAppFamilyCard[];
  /** Egasiga: kartani kim kuzatadi (oila a'zosi kartasida bo'sh). */
  followers: { id: string; phone: string; name: string | null; note: string | null }[];
}

export interface CustomerAppOrderDetail
  extends CustomerAppOrderSummary,
    CustomerAppProgress {
  /** Buyumlar hali yo'q — nima kutilayotgani (server, holatga qarab); bekorda `null`. */
  itemsEmptyText?: string | null;
  /** Narxga kirgan qo'shimcha xizmatlar. Eski serverda yo'q. */
  addons?: string[];
  /** Alohida hisoblangan ishlar — o'z narxi bilan. Eski serverda yo'q. */
  works?: { label: string; sum: number }[];
  addonsSeparate?: boolean;
  items: {
    /** Eski serverda yo'q — buyum tanlovi chizilmaydi. */
    id?: string;
    name: string;
    /** Buyum turi (rasm). Eski serverda yo'q. */
    kind?: string | null;
    measure: string;
    rate: string | null;
    sum: number;
    terminal: 'cancelled' | 'lost' | null;
    /** Guruhlash uchun xom qiymatlar — eski serverda yo'q. */
    unit?: 'm2' | 'kg' | 'pc' | null;
    amount?: number | null;
    size?: string | null;
  }[];
  billing: {
    subtotal: number;
    /** Chegirma + kechish — mijozga bitta «Chegirma». */
    discount: number;
    /** Manbasi bilan: foiz, summa, qo'shimcha (kechish). Eski serverda yo'q. */
    discounts?: CustomerDiscountLine[];
    debtDue: string | null;
    /** Bonus: ishlatilgani va kalit (faqat o'z kartasida, ochiq buyurtmada). Eski serverda yo'q. */
    bonus?: { amount: number; optOut: boolean; canToggle: boolean };
  };
  canPay: boolean;
  /** «Qanday to'laysiz?» — server ro'yxati (`customerPayMethods`). Eski serverda yo'q. */
  payMethods?: CustomerPayMethod[];
  /** Korxonaning onlayn to'lov tizimi; `rahmat` — tanlovsiz oyna. Eski serverda yo'q. */
  payProvider?: 'click' | 'rahmat' | null;
  rating: { stars: number; comment: string | null } | null;
  /** Buyumsiz bekor qilinganda — nima so'ralgan edi (so'rov xizmatlari, manzil). Eski serverda yo'q. */
  requested?: { services: string[]; address: string | null } | null;
}

export interface CustomerAppPayment {
  id: string;
  amount: number;
  method: string;
  type: 'order' | 'advance' | 'debt_repayment' | string;
  status: 'completed' | 'pending' | 'refunded' | string;
  at: string;
  orderNumber: number;
}

export interface CustomerAppCatalogService {
  id: string;
  /** BUYUM nomi, turi bilan («Gilam», «Ko‘rpa (2 kishilik)») — mijoz tilida. */
  name: string;
  /** Bir buyumning turlarini yig'ish kaliti (`groupServices`). Eski serverda yo'q. */
  groupKey?: string;
  /** Buyumning o'zi, turisiz («Ko‘rpa»); `name` — turi bilan. Eski serverda yo'q. */
  itemName?: string;
  /** Turi («2 kishilik»). Eski serverda yo'q. */
  variant?: string | null;
  /** O'lchami va turi alohida — faqat ikkalasi ham bor turda. */
  sizeName?: string;
  typeName?: string;
  /** Xizmat nomi («Gilam yuvish»). Eski serverda yo'q. */
  serviceName?: string;
  /** Buyum turi (rasm). Eski serverda yo'q. */
  kind?: string | null;
  /** Rahbar yozgan tavsif (nima kiradi). Eski serverda yo'q. */
  description?: string | null;
  /** «11 000 so‘m/m²» yoki `null` — narxi kelishiladi. */
  price: string | null;
  /** Kalkulyator uchun raqam va birlik. Eski serverda yo'q. */
  rate?: number | null;
  /** Tezkor (sexda) narxi — standartdan farqli bo'lsa. Eski serverda yo'q. */
  expressPrice?: string | null;
  expressRate?: number | null;
  unit?: 'sq_meter' | 'piece' | 'kg' | string;
  /** Qo'shimcha xizmatlar (faqat sexda) — narxi birlikka. Eski serverda yo'q. */
  addons?: { id: string; name: string; rate: number; price: string; per?: 'piece' }[];
}

/** Korxona e'loni (aksiya, yangilik, ish tartibi) — rahbar «E'lonlar» da yozadi. */
export interface CustomerAppAnnouncement {
  id: string;
  kind: 'promo' | 'news' | 'notice';
  title: string;
  body: string;
  photo: string | null;
  button: 'order' | 'details' | 'none';
  /** «Buyurtma berish» shu xizmatni oldindan tanlaydi; `kind` — rasmsiz e'londa buyum rasmi. */
  service: { id: string; name: string; kind?: string | null } | null;
  startsAt: string;
  endsAt: string | null;
  pinned: boolean;
}

/** Maqola kartasi — bosh sahifa va ro'yxat; matni alohida so'raladi. */
export interface CustomerAppArticleCard {
  id: string;
  title: string;
  summary: string;
  photo: string | null;
  /** O'qish vaqti (server hisobi). */
  minutes: number;
  publishedAt: string | null;
  service: { id: string; name: string; kind?: string | null } | null;
}

export interface CustomerAppArticle extends CustomerAppArticleCard {
  sections: { title: string; text: string; photo: string | null }[];
}

/** Korxona ishlari — «oldin / keyin» juftligi (`/uploads/portfolio/...`). */
export interface CustomerAppWork {
  id: string;
  before: string;
  after: string;
  title: string | null;
  /** Ish haqida 1–2 jumla. Eski serverda yo'q. */
  description?: string | null;
  /** Faol xizmatga bog'langan bo'lsa — «Shunday buyurtma berish». */
  service: { id: string; name: string; price: string | null } | null;
}

export interface CustomerAppCatalog {
  /** SMS kod bilan kirish bor (Telegram'da «Boshqa raqam bilan»). Eski serverda yo'q. */
  smsLogin?: boolean;
  workshop: CustomerAppCatalogService[];
  onSite: CustomerAppCatalogService[];
  portfolio: CustomerAppWork[];
  /** Tayyor bo'lish muddati (kun); `null` — korxona kun aytmaydi. Eski serverda yo'q. */
  leadDays?: { standard: number | null; express: number | null };
  /** Olib ketish kunlari — sex kalendari bo'yicha. Eski serverda yo'q. */
  pickup?: { canToday: boolean; canTomorrow: boolean; note: string | null };
  contact: {
    name: string;
    phone: string | null;
    /** Asosiy raqamdan tashqari raqamlar. */
    phones: string[];
    /** Ijtimoiy tarmoqlar — korxona qo'shgan tartibda; `url` serverda yasalgan. */
    socials: { kind: SocialKind; display: string; url: string }[];
    address: string | null;
    location: { lat: number; lng: number } | null;
    /** Bot tavsifi (BotFather) — Kabinet ATAYLAB ko'rsatmaydi, eski server uchun qoldi. */
    description: string | null;
    /** «Biz haqimizda». Eski serverda yo'q. */
    about?: {
      logoUrl: string | null;
      logo?: 'auto' | 'mark' | 'wordmark';
      /** Rahbar yozgan matn (bir necha qator); bot tavsifi EMAS. */
      text: string | null;
      tagline: string | null;
      foundedYear: number | null;
      /** Yakunlangan buyurtmalar, server pastga yaxlitlagan (ekranda «+»); kichik son — `null`. */
      ordersDone: number | null;
    };
    hours: string | null;
    /** Ish kunlari, soati va dam olish kunlari — alohida qatorlar. Eski serverda yo'q. */
    hoursView?: { days: string; time: string; off: string | null; close: string } | null;
    openNow: boolean | null;
    /** Nega yopiq: «Bugun bayram — …». */
    closedReason?: string | null;
    /** «Operator ertaga (dushanba) 09:00 dan keyin qo'ng'iroq qiladi.» */
    nextCall?: string | null;
  };
}

export type CustomerAppRequestWhen = 'today' | 'tomorrow' | 'agree';

export interface CustomerAppRequestInput {
  /** Har xizmat bo'yicha miqdor — o'lchamlar (m²) yoki soni. */
  items?: { serviceId: string; count?: number; sizes?: { w: number; l: number }[]; addonIds?: string[] }[];
  fulfillmentMode: 'workshop' | 'on_site' | null;
  /** Faqat tezkor narxi bor sex xizmati tanlanganda yuboriladi. */
  orderType?: 'standard' | 'express';
  serviceIds: string[];
  location: { lat: number; lng: number } | null;
  addressText: string | null;
  when: CustomerAppRequestWhen;
  comment: string | null;
  /** Forma e'londan ochilgan (`?ann=`) — murojaat manbasi. Faqat yangi so'rovda. */
  announcementId?: string | null;
  /** Forma maqola ostidan ochilgan (`?art=`). */
  articleId?: string | null;
  /** «Aksiya va chegirmalar haqida SMS olaman» — mijoz o'zi belgilaydi. */
  promoSms?: boolean;
  /** «Tekshirish» dan o'tgan promokod — yuborishda server yana tekshiradi. */
  promoCode?: string | null;
}

/** Kabinetga aksiya (bonus yoki kod) — matnni ekran yozadi. */
export interface CustomerAppPromo {
  code: string | null;
  rewardType: 'percent' | 'amount';
  rewardValue: string;
  maxDiscount: string | null;
  /** Eng kam buyurtma summasi — undan kichik narxda chegirma yo'q (server qoidasi). */
  minOrderAmount: string | null;
}

/**
 * Kabinetdan birinchi buyurtma bonusi va do'st sovg'asi (havola bilan kelgan,
 * hali buyurtmasi yo'q mijoz). Ikkalasi ham o'zi qo'llanadi.
 */
export interface CustomerAppPromoOffers {
  bonus: CustomerAppPromo | null;
  friend: { referrer: string | null; promotion: CustomerAppPromo } | null;
}

/**
 * «Do'stingizni taklif qiling» — `program: null` bo'lsa taklif kartasi chiqmaydi,
 * lekin ishlab topilgan `reward` ko'rinadi.
 */
export type CustomerAppReferral =
  | { program: null; reward?: { amount: string | null; until: string } | null }
  | {
      program: { friend: CustomerAppPromo; referrerAmount: string | null; referrerDays: number };
      /** Botga shaxsiy havola (`?start=r_<kod>`). */
      link: string;
      /** Ishlatilmagan mukofot — keyingi buyurtmaga o'zi qo'llanadi. */
      reward: { amount: string | null; until: string } | null;
      /** Buyurtma bergan do'stlar — faqat ism. */
      friends: { name: string; status: 'ordered' | 'rewarded' }[];
      /** Botni ochgan, hali buyurtma bermaganlar soni. */
      visited: number;
    };

/** «Bonus va promokodlar» — faqat o'z kartasida; dastur o'chiq — `program: null`. */
/** Xodim bergan chegirma — keyingi buyurtmada o'zi qo'llanadi. */
export type CustomerAppGift = {
  id: string;
  rewardType: 'percent' | 'amount';
  rewardValue: number;
  /** Shaxsiy promokod; `null` — keyingi buyurtmaga o'zi qo'llanadi. */
  code: string | null;
  /** `null` — muddatsiz. */
  expiresAt: string | null;
};

export type CustomerAppBonus =
  | { program: null; gifts?: CustomerAppGift[] }
  | {
      program: { maxPayPercent: number; cashbackPercent: number; birthdayGift: number };
      gifts?: CustomerAppGift[];
      /** `YYYY-MM-DD`; bir marta kiritiladi. */
      birthDate: string | null;
      available: number;
      nextExpiry: { amount: number; at: string } | null;
      history: {
        id: string;
        kind: 'kabinet' | 'birthday' | 'manual' | 'cashback' | 'referral';
        amount: number;
        remaining: number;
        expiresAt: string;
        burned: number;
        /** Buyurtma puli qaytarilgani uchun qaytib olingani. */
        reclaimed: number;
        reclaimedAt: string | null;
        note: string | null;
        createdAt: string;
      }[];
      /** Bonus ishlatilgan buyurtmalar. */
      spent: { orderNumber: number; amount: number; at: string }[];
    };

/** Kod nega yaramadi (server `PromotionRejection`). */
export type CustomerAppPromoRejection =
  | 'not_found'
  | 'inactive'
  | 'not_started'
  | 'expired'
  | 'limit_reached'
  | 'customer_limit'
  | 'not_new_customer'
  | 'order_closed'
  | 'already_applied';

export type CustomerAppPromoCheck =
  | { ok: true; promotion: CustomerAppPromo }
  | { ok: false; reason: CustomerAppPromoRejection };

/** To'lov tizimi: `soon` — logotip bilan ko'rinadi, bosib bo'lmaydi. */
export interface CustomerPayMethod {
  id: 'click' | 'payme' | string;
  state: 'ready' | 'soon';
}

/** Botdagi to'lov tugmalari bilan BITTA qaror (`resolvePayLink`). */
export type CustomerAppPayResult =
  | { kind: 'unavailable' }
  | { kind: 'in_progress'; amount: number }
  | { kind: 'gone'; paid: boolean }
  | { kind: 'link'; url: string; amount: number; remaining: number };

/** Kabinetdagi «Xabarlar» — botda yuborilgan xabarning nusxasi (HTML'siz). */
export interface CustomerAppMessage {
  id: string;
  kind: 'on_way' | 'arrived' | 'ready' | 'schedule' | 'done' | 'debt' | 'pickup_reminder' | 'request' | 'opened' | 'other' | string;
  orderNumber: number | null;
  title: string;
  facts: [string, string][];
  note: string | null;
  at: string;
  read: boolean;
}

export interface CustomerAppMessages {
  unread: number;
  items: CustomerAppMessage[];
}

/** «Manzillarim» — mijoz xaritada belgilagan, nomlangan manzil. */
export interface CustomerAppSavedAddress {
  id: string;
  label: 'home' | 'work' | 'other';
  name: string | null;
  address: string;
  /** Xodim telefonda yozgan manzilda nuqta bo'lmasligi mumkin. */
  location: { lat: number; lng: number } | null;
  /** Asosiy — haydovchi odatda shu yerga boradi (eski serverda yo'q). */
  main?: boolean;
  entrance: string | null;
  floor: string | null;
  apartment: string | null;
  landmark: string | null;
  hasLift: boolean | null;
  /** Haydovchi o'qiydigan to'liq matn. */
  full: string;
}

export interface CustomerAppLinks {
  telegram: { username: string | null } | null;
  instagram: string[];
}

export type CustomerAppSavedAddressInput = Omit<CustomerAppSavedAddress, 'id' | 'location' | 'full' | 'hasLift' | 'main'> & {
  lat: number;
  lng: number;
};

export interface CustomerAppGeoHit {
  lat: number;
  lng: number;
  displayName: string;
}

/** Mijoz so'rovni bekor qilgach ixtiyoriy tanlaydigan sabab. */
export const CUSTOMER_APP_CANCEL_REASONS = ['price', 'schedule', 'went_elsewhere', 'not_needed', 'mistake'] as const;
export type CustomerAppCancelReason = (typeof CUSTOMER_APP_CANCEL_REASONS)[number];

export interface CustomerAppPrivacyState {
  consented: boolean;
  at: string | null;
  askPromo: boolean;
}

/** «Maxfiylik siyosati» — korxona nomi va telefoni server matnida. */
export interface CustomerAppPrivacyPolicy {
  version: number;
  updatedAt: string;
  title: string;
  intro: string;
  sections: { title: string; items: string[] }[];
}

/** Kabinet AI suhbati (faqat brauzer) — `GET|POST /customer-app/ai/chat`. */
export type CustomerAppAiMessage = {
  id: string;
  from: 'me' | 'ai' | 'operator';
  text: string;
  at: string;
  /** Faqat oxirgi yangi AI javobida — tugmalar qayta ochilganda ham chiqadi. Eski serverda yo'q. */
  extra?: { actions: CustomerAppAiAction[]; order: CustomerAppAiOrderDraft | null; estimate: CustomerAppAiEstimate | null };
};

export type CustomerAppAiAction = 'order' | 'prices' | 'orders' | 'pay' | 'contact';

/** AI yig'gan buyurtma qoralamasi — Kabinet formasini oldindan to'ldiradi. */
export type CustomerAppAiOrderDraft = {
  mode: 'workshop' | 'on_site' | null;
  serviceIds: string[];
  when: 'today' | 'tomorrow' | 'agree';
  addressText: string | null;
  comment: string | null;
  /** Mijoz suhbatda so'ragani. Eski serverda yo'q. */
  express?: boolean;
  addons?: { serviceId: string; addonId: string }[];
};

export type CustomerAppAiChat = {
  enabled: boolean;
  messages: CustomerAppAiMessage[];
};

/** Mijoz aytgan o'lcham (server hisobi) — forma o'lchamlari shundan. */
export type CustomerAppAiEstimate = {
  serviceId: string;
  widthM: number | null;
  lengthM: number | null;
  count: number;
  parts?: Array<{ widthM: number; lengthM: number; count: number }>;
};

export type CustomerAppAiTurn = {
  status: 'answered' | 'operator' | 'unavailable' | 'limit' | 'off' | 'busy';
  message: CustomerAppAiMessage | null;
  actions: CustomerAppAiAction[];
  order: CustomerAppAiOrderDraft | null;
  estimate: CustomerAppAiEstimate | null;
};
