import { NotificationChannel } from '../../common/enums';

// Har bir korxona sozlaydigan "mavzu" — bir yoki bir nechta bildirishnoma turini qamraydi.
// Xom hodisa turlari emas, admin uchun tushunarli guruhlar.

export type NotificationTopicKey =
  // Xodimlar (ichki)
  | 'new_order'
  | 'pickup'
  | 'intake'
  | 'wash_queue'
  | 'packaging'
  | 'order_ready'
  | 'delivery'
  | 'payments'
  | 'warehouse'
  | 'followup'
  | 'quality'
  | 'debt'
  | 'security'
  // Mijozlar (tashqi)
  | 'customer_pickup'
  | 'customer_delivery'
  | 'customer_ready'
  | 'customer_debt';

export type NotificationAudience = 'staff' | 'customer';

// Mavzuga kiruvchi bitta bildirishnoma tavsifi (matn + kimga + qachon).
// `id` — ixtiyoriy turg'un kalit: frontend shu bo'yicha i18n'dan tarjima oladi
// (`notificationSettings.examples.<id>`), topilmasa quyidagi matn zaxira bo'ladi.
export interface NotificationExample {
  id?: string;
  text: string;
  who: string;
  when: string;
}

export interface NotificationTopic {
  key: NotificationTopicKey;
  audience: NotificationAudience;
  // Shu mavzu uchun mos kanallar (UI matritsasi shularni ko'rsatadi).
  channels: NotificationChannel[];
  // Shu mavzuga kiruvchi bildirishnomalar (foydalanuvchiga ko'rsatiladi).
  examples: NotificationExample[];
}

const STAFF_CHANNELS: NotificationChannel[] = [
  NotificationChannel.IN_APP,
  NotificationChannel.SMS,
  NotificationChannel.TELEGRAM,
];
const CUSTOMER_CHANNELS: NotificationChannel[] = [
  NotificationChannel.SMS,
  NotificationChannel.TELEGRAM,
];

export const NOTIFICATION_TOPICS: NotificationTopic[] = [
  {
    key: 'new_order',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        text: 'Yangi ochiq buyurtma',
        who: 'Barcha haydovchilar',
        when: 'Haydovchisiz (ochiq) oddiy buyurtma yaratilganda',
      },
      {
        text: '⚡ Tezkor ochiq buyurtma (oddiydan ajralib turadi)',
        who: 'Barcha haydovchilar',
        when: 'Haydovchisiz tezkor (express) buyurtma yaratilganda',
      },
      {
        text: 'Haydovchi buyurtmani oldi',
        who: 'Operator va admin',
        when: "Haydovchi ochiq buyurtmani o'ziga olganda",
      },
      {
        text: 'Tezkor buyurtma hali olinmadi',
        who: 'Barcha haydovchilar va operator',
        when: 'Tezkor buyurtma 20 daqiqadan beri olinmay turganda',
      },
    ],
  },
  {
    key: 'pickup',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        text: 'Sizga buyurtmani olib kelish tayinlandi',
        who: 'Tayinlangan haydovchi',
        when: 'Operator haydovchini biriktirganda',
      },
      {
        text: 'Olib kelish vaqti yaqinlashdi (qancha qolgani bilan)',
        who: 'Haydovchi va operator',
        when: 'Belgilangan vaqtga ~1 soat va ~15 daqiqa qolganda',
      },
    ],
  },
  {
    key: 'intake',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'intake_pickup',
        text: 'Sexga buyurtma keldi — qabul qiling',
        who: 'Admin va qadoqlovchi',
        when: 'Haydovchi mijozdan olib kelib sexga topshirganda',
      },
      {
        id: 'intake_rework',
        text: 'Qayta yuvishga buyum keldi — qabul qiling',
        who: 'Admin va qadoqlovchi',
        when: 'Haydovchi buyumni qayta yuvishga qaytarganda',
      },
      {
        id: 'intake_not_accepted',
        text: 'Mijoz qabul qilmadi — qaytdi, qabul qiling',
        who: 'Admin va qadoqlovchi',
        when: 'Haydovchi mijozdan qaytarib kelganda',
      },
    ],
  },
  {
    key: 'wash_queue',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        text: 'Yuvish navbatiga yangi buyumlar tushdi',
        who: 'Yuvuvchilar',
        when: 'Haydovchi mijozdan buyumlarni qabul qilganda',
      },
      {
        id: 'rewash_driver',
        text: 'Siz yuvgan buyum mijozdan qaytdi — haydovchi qayta yuvishga yubordi',
        who: 'Buyumni yuvgan yuvuvchi',
        when: 'Haydovchi buyumni mijozdan qayta yuvishga qaytarganda',
      },
      {
        id: 'rewash_packager',
        text: 'Siz yuvgan buyum qadoqlashda qadoqlovchi tomonidan qayta yuvishga yuborildi',
        who: 'Buyumni yuvgan yuvuvchi',
        when: 'Qadoqlovchi qadoqlash paytida qayta yuvishga yuborganda',
      },
      {
        text: "Buyurtmaga yangi buyumlar qo'shildi",
        who: 'Yuvuvchilar',
        when: "Mavjud buyurtmaga yangi buyum qo'shilganda",
      },
      {
        text: "Yuvuvchi qo'shilishni so'radi",
        who: 'Asosiy yuvuvchi',
        when: "Boshqa yuvuvchi shu buyumga qo'shilishni so'raganda",
      },
      {
        text: "Siz yuvishga qo'shildingiz",
        who: "Qo'shilgan yuvuvchi",
        when: "Asosiy yuvuvchi sizni qo'shganda yoki so'rovingiz tasdiqlanganda",
      },
    ],
  },
  {
    key: 'packaging',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        text: 'Buyum qadoqlashga tayyor',
        who: 'Qadoqlovchilar',
        when: "Buyum yuvilib bo'lganda",
      },
      {
        text: "Qadoqlovchi qo'shilishni so'radi",
        who: 'Asosiy qadoqlovchi',
        when: "Boshqa qadoqlovchi shu buyumga qo'shilishni so'raganda",
      },
      {
        text: "Siz qadoqlashga qo'shildingiz",
        who: "Qo'shilgan qadoqlovchi",
        when: "Asosiy qadoqlovchi sizni qo'shganda yoki so'rovingiz tasdiqlanganda",
      },
    ],
  },
  {
    key: 'order_ready',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        text: 'Buyurtma tayyor — yetkazishni rejalashtiring',
        who: 'Operator va admin',
        when: 'Buyurtmaning barcha buyumlari qadoqlanganda',
      },
    ],
  },
  {
    key: 'delivery',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        text: 'Sizga buyurtmani yetkazish tayinlandi',
        who: 'Tayinlangan haydovchi',
        when: 'Operator buyurtma tayyor bo‘lgach yetkazishni rejalashtirganda',
      },
      {
        text: "Yetkazish vaqti o'zgardi",
        who: 'Tayinlangan haydovchi',
        when: "Operator yetkazish vaqtini o'zgartirganda",
      },
      {
        text: 'Yetkazish vaqti yaqinlashdi (qancha qolgani bilan)',
        who: 'Haydovchi va operator',
        when: 'Belgilangan vaqtga ~1 soat va ~15 daqiqa qolganda',
      },
      {
        text: 'Buyurtma yetkazildi',
        who: 'Operator va admin',
        when: "Haydovchi buyurtmani yetkazib bo'lganda",
      },
      {
        text: 'Buyurtma yetkazishdan qaytdi',
        who: 'Operator va admin',
        when: "Buyurtma yetkazib bo'lmay qaytarilganda",
      },
      {
        id: 'returned_for_rewash',
        text: 'Buyum(lar) qayta yuvishga qaytdi',
        who: 'Operator va admin',
        when: "Mijoz ba'zi buyumlarni qayta yuvishga qaytarganda",
      },
    ],
  },
  {
    key: 'payments',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        text: "To'lov qabul qilindi",
        who: 'Hisobchi va admin',
        when: "Buyurtma uchun to'lov qabul qilinganda",
      },
      {
        text: "Haydovchi mijozdan to'lov oldi",
        who: 'Hisobchi va admin',
        when: "Haydovchi mijozdan to'lovni qabul qilganda",
      },
      {
        text: 'Topshirgan naqd pulingiz qabul qilindi',
        who: 'Naqdni topshirgan haydovchi',
        when: 'Kassa haydovchidan naqd pulni qabul qilganda',
      },
      {
        text: "Qarz to'landi",
        who: 'Hisobchi va admin',
        when: "Mijoz qarzini to'laganda",
      },
      {
        text: 'Qoldiq summa kechib yuborildi',
        who: 'Hisobchi va admin',
        when: 'Operator qoldiq summani kechib yuborganda',
      },
      {
        text: 'Buyurtma yopildi',
        who: 'Operator, hisobchi va admin',
        when: "Buyurtma to'liq yopilganda",
      },
    ],
  },
  {
    key: 'warehouse',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        text: 'Buyurtmani omborga joylashtiring',
        who: 'Qadoqlovchilar',
        when: "Buyurtmani omborga qo'yish so'ralganda",
      },
      {
        text: 'Buyurtma omborga joylandi',
        who: 'Operator va admin',
        when: 'Qadoqlovchi buyurtmani omborga joylashtirganda',
      },
      {
        text: 'Ertaga topshirish kerak',
        who: 'Operator va admin',
        when: 'Skladdan topshirish sanasidan bir kun oldin',
      },
      {
        text: 'Bugun topshirish kerak',
        who: 'Operator va admin',
        when: 'Skladdan topshirish kuni ertalab',
      },
    ],
  },
  {
    key: 'followup',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        text: "Qayta qo'ng'iroq vaqti keldi",
        who: "Mas'ul operator va admin",
        when: "Rejalashtirilgan qayta qo'ng'iroq vaqti kelganda",
      },
    ],
  },
  {
    key: 'quality',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        text: "Sifat baholash qo'ng'irog'i vaqti keldi",
        who: 'Operator va admin',
        when: 'Buyurtma yetkazilgach, ertasi kuni belgilangan vaqtda',
      },
      {
        text: "Sifat bo'yicha shikoyat keldi",
        who: 'Operator va admin',
        when: "Mijoz sifat qo'ng'irog'ida norozilik bildirganda",
      },
    ],
  },
  {
    key: 'debt',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        text: 'Mijoz qarzi muddati ertaga',
        who: 'Hisobchi va admin',
        when: "Qarz to'lash muddatidan bir kun oldin",
      },
      {
        text: 'Mijoz qarzi muddati bugun',
        who: 'Hisobchi va admin',
        when: "Qarz to'lash muddati kelgan kuni ertalab",
      },
    ],
  },
  {
    key: 'customer_pickup',
    audience: 'customer',
    channels: CUSTOMER_CHANNELS,
    examples: [
      {
        text: 'Haydovchimiz buyurtmangizni olishga chiqdi',
        who: 'Mijoz (SMS/Telegram)',
        when: "Haydovchi mijozga yo'lga chiqqanda",
      },
    ],
  },
  {
    key: 'customer_delivery',
    audience: 'customer',
    channels: CUSTOMER_CHANNELS,
    examples: [
      {
        text: 'Buyurtmangiz yetkazishga tayyor',
        who: 'Mijoz (SMS/Telegram)',
        when: 'Yetkazish rejalashtirilganda',
      },
      {
        text: "Buyurtmangiz yetkazish uchun yo'lga chiqdi",
        who: 'Mijoz (SMS/Telegram)',
        when: 'Haydovchi yetkazishga chiqqanda',
      },
      {
        text: 'Yetkazish vaqti yangilandi',
        who: 'Mijoz (SMS/Telegram)',
        when: "Yetkazish vaqti o'zgartirilganda",
      },
    ],
  },
  {
    key: 'security',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'security_new_device',
        text: 'Yangi qurilmadan kirish',
        who: 'Admin',
        when: 'Xodim tanishmagan qurilmadan tizimga kirganda',
      },
      {
        id: 'security_login_bruteforce',
        text: 'Ko‘p marta noto‘g‘ri kirish',
        who: 'Admin',
        when: '15 daqiqada 5+ muvaffaqiyatsiz login urinishi',
      },
    ],
  },
  {
    key: 'customer_ready',
    audience: 'customer',
    channels: CUSTOMER_CHANNELS,
    examples: [
      {
        text: 'Buyurtmangiz yakunlandi — rahmat!',
        who: 'Mijoz (SMS/Telegram)',
        when: "Buyurtma to'liq yopilganda",
      },
      {
        text: "Buyurtmangiz ertaga topshirishga tayyor bo'ladi",
        who: 'Mijoz (SMS/Telegram)',
        when: 'Skladdan topshirishga bir kun qolganda',
      },
      {
        text: 'Buyurtmangizni bugun olib ketishingiz mumkin',
        who: 'Mijoz (SMS/Telegram)',
        when: 'Skladdan topshirish kuni',
      },
    ],
  },
  {
    key: 'customer_debt',
    audience: 'customer',
    channels: CUSTOMER_CHANNELS,
    examples: [
      {
        text: "Qarz to'lash muddatingiz ertaga tugaydi",
        who: 'Mijoz (SMS/Telegram)',
        when: 'Qarz muddatidan bir kun oldin',
      },
      {
        text: "Bugun qarzni to'lash muddati",
        who: 'Mijoz (SMS/Telegram)',
        when: 'Qarz muddati kelgan kuni',
      },
    ],
  },
];

// In-app bildirishnoma `type` qiymatini mavzuga bog'laydi.
// Yangi tur qo'shilsa shu yerga qo'shiladi; topilmasa — 'new_order' emas, xavfsizlik uchun
// har doim ko'rsatiladigan fallback (pastdagi resolver default=true beradi).
export const TOPIC_BY_TYPE: Record<string, NotificationTopicKey> = {
  order_created: 'new_order',
  order_claimed: 'new_order',
  express_waiting: 'new_order',

  pickup_driver_assigned: 'pickup',
  pickup_reminder: 'pickup',

  intake_pending: 'intake',

  pickup_items_recorded: 'wash_queue',
  order_items_added: 'wash_queue',
  item_rewash: 'wash_queue',
  washer_join_requested: 'wash_queue',
  washer_joined: 'wash_queue',

  item_washed: 'packaging',
  packager_join_requested: 'packaging',
  packager_joined: 'packaging',

  order_packaged: 'order_ready',

  delivery_driver_assigned: 'delivery',
  delivery_rescheduled: 'delivery',
  delivery_reminder: 'delivery',
  delivery_completed: 'delivery',
  returned_from_delivery: 'delivery',
  returned_for_rewash: 'delivery',
  on_site_rewash_requested: 'pickup',

  payment_received: 'payments',
  order_closed: 'payments',
  payment_collected_by_driver: 'payments',
  payment_handover_confirmed: 'payments',
  debt_repaid: 'payments',
  amount_waived: 'payments',

  storage_requested: 'warehouse',
  storage_confirmed: 'warehouse',
  storage_retrieval_prior: 'warehouse',
  storage_retrieval_today: 'warehouse',

  followup_reminder: 'followup',

  quality_call_reminder: 'quality',
  quality_complaint: 'quality',

  debt_reminder: 'debt',

  security_new_device: 'security',
  security_login_bruteforce: 'security',
};

export function topicForType(type: string): NotificationTopicKey | null {
  return TOPIC_BY_TYPE[type] ?? null;
}
