import { NotificationChannel } from '../../common/enums';

// Har bir korxona sozlaydigan "mavzu" — bir yoki bir nechta bildirishnoma turini qamraydi.
// Xom hodisa turlari emas, admin uchun tushunarli guruhlar.

export type NotificationTopicKey =
  // Xodimlar (ichki)
  | 'new_order'
  | 'pickup'
  | 'on_site'
  | 'intake'
  | 'wash_queue'
  | 'packaging'
  | 'order_ready'
  | 'delivery'
  /** Logistika taxtasi «Diqqat» — yangi buyurtmadan ALOHIDA sozlanadi. */
  | 'logistics'
  /** Haydovchilar o'rtasida buyurtma berish va qaytarish so'rovlari. */
  | 'driver_transfer'
  | 'payments'
  | 'warehouse'
  | 'promise'
  | 'followup'
  | 'quality'
  | 'debt'
  | 'expense'
  // Kassalar: pul topshirish va qabul qilish (ikki tomonlama).
  | 'cashbox'
  | 'security'
  | 'item_removed'
  // Yo'qotish ISHI — «buyum chiqarildi» dan ataylab alohida mavzu:
  // birinchisi QAYD (buyum oqimdan chiqdi), bu esa TERGOV (kim hal qiladi,
  // muddati o'tdimi). Auditoriyasi ham boshqacha — `LOSS_RESOLVE`.
  | 'losses'
  | 'payroll'
  // Davomat: kechikish, kelmaganlik, joyi shubhali belgilash, eslatma.
  | 'attendance'
  // Mashinalar: GPS tracker signallari va haydovchi almashinuvi.
  | 'vehicles'
  | 'rules'
  | 'subscription'
  // Ertalabki biznes tahlili (AI yordamchi bilan bir xil tekshiruvlar).
  | 'business_health'
  // Xodim AI yordamchidan so'ragan buyurtma kuzatuvi (faqat o'ziga).
  | 'assistant_watch'
  // Mijozlar (tashqi)
  | 'customer_pickup'
  | 'customer_onsite_visit'
  | 'customer_delivery'
  | 'customer_ready'
  | 'customer_debt'
  // Buyurtma bekor qilindi, pul qaytarildi.
  | 'customer_status';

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
  // Push — mobil ilovadagi xodimga. Mijozga push yo'q: u ilovadan
  // foydalanmaydi, unga SMS/Telegram ketadi.
  NotificationChannel.PUSH,
  // SMS xodimga YO'Q: SMS faqat mijozga, qat'iy Eskiz shablonlari bilan
  // (`sms.channel.ts` — `smsKind` siz xabar ketmaydi). Ustun ma'nosiz edi.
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
        id: 'open_order',
        text: 'Yangi ochiq buyurtma',
        who: 'Barcha haydovchilar',
        when: 'Haydovchisiz (ochiq) oddiy buyurtma yaratilganda',
      },
      {
        id: 'order_cancelled_field',
        text: 'Buyurtma bekor qilindi — borish shart emas',
        who: 'Ishi qo‘lida bo‘lgan haydovchi yoki joyida yuvuvchi',
        when: 'Olib ketish, yetkazish yoki tashrifdan oldin buyurtma bekor qilinganda',
      },
      {
        id: 'open_order_express',
        text: '⚡ Tezkor ochiq buyurtma (oddiydan ajralib turadi)',
        who: 'Barcha haydovchilar',
        when: 'Haydovchisiz tezkor (express) buyurtma yaratilganda',
      },
      {
        id: 'order_claimed',
        text: 'Haydovchi buyurtmani oldi',
        who: 'Operator va rahbar',
        when: "Haydovchi ochiq buyurtmani o'ziga olganda",
      },
      {
        id: 'onsite_open',
        text: 'Yangi ochiq joyida yuvish',
        who: 'Barcha joyida yuvuvchilar',
        when: 'Yuvuvchisiz (ochiq) joyida yuvish buyurtmasi yaratilganda',
      },
      {
        id: 'onsite_claimed',
        text: 'Joyida yuvuvchi buyurtmani oldi',
        who: 'Operator va rahbar',
        when: "Yuvuvchi ochiq joyida yuvishni o'ziga olganda",
      },
      {
        id: 'express_waiting',
        text: 'Tezkor buyurtma hali olinmadi',
        who: 'Barcha haydovchilar va operator',
        when: 'Tezkor buyurtma 20 daqiqadan beri olinmay turganda',
      },
      {
        id: 'urgent_waiting',
        text: 'Shoshilinch buyurtma hali olinmadi',
        who: 'Barcha haydovchilar va operator',
        when: 'Shoshilinch buyurtma ~10 daqiqadan beri olinmay turganda',
      },
      {
        id: 'order_marked_urgent',
        text: 'Shoshilinch buyurtma belgilandi',
        who: 'Joriy bosqich xodimlari va operator',
        when: 'Operator/admin buyurtmani shoshilinchga ko‘targanda',
      },
      {
        id: 'order_urgent_cleared',
        text: 'Shoshilinchlik olib tashlandi',
        who: 'Joriy bosqich xodimlari va operator',
        when: 'Shoshilinch bayrog‘i olib tashlanganda',
      },
      {
        id: 'order_type_changed',
        text: 'Buyurtma turi o‘zgardi (standart ↔ tezkor)',
        who: 'Joriy bosqich xodimlari va operator',
        when: 'Tur o‘zgarib, tayyor bo‘lish muddati siljiganda',
      },
      {
        id: 'promise_recalculated',
        text: 'Tayyor bo‘lish muddati o‘zgardi',
        who: 'Operator va rahbar',
        when: 'Mavjud muddat siljiganda (masalan, tur o‘zgarganda) — birinchi olinganda emas',
      },
      {
        id: 'express_stuck_wash',
        text: 'Tezkor yuvish kutmoqda',
        who: 'Yuvuvchilar va operator',
        when: 'Tezkor buyurtma tsexda ~45 daqiqadan beri siljimayotganda',
      },
      {
        id: 'express_stuck_pack',
        text: 'Tezkor qadoqlash kutmoqda',
        who: 'Qadoqlovchilar va operator',
        when: 'Tezkor buyurtma qadoqlashda ~45 daqiqadan beri siljimayotganda',
      },
      {
        id: 'express_stuck_ready',
        text: 'Tezkor yetkazish kutmoqda',
        who: 'Operator va rahbar',
        when: 'Tezkor buyurtma tayyor holatda ~45 daqiqadan beri turib qolganda',
      },
      {
        id: 'urgent_stuck_wash',
        text: 'Shoshilinch buyurtma — yuvish kutmoqda',
        who: 'Yuvuvchilar va operator',
        when: 'Shoshilinch buyurtma tsexda ~25 daqiqadan beri siljimayotganda',
      },
      {
        id: 'urgent_stuck_pack',
        text: 'Shoshilinch buyurtma — qadoqlash kutmoqda',
        who: 'Qadoqlovchilar va operator',
        when: 'Shoshilinch buyurtma qadoqlashda ~25 daqiqadan beri siljimayotganda',
      },
      {
        id: 'urgent_stuck_ready',
        text: 'Shoshilinch buyurtma — yetkazish kutmoqda',
        who: 'Operator va rahbar',
        when: 'Shoshilinch buyurtma tayyor holatda ~25 daqiqadan beri turib qolganda',
      },
    ],
  },
  {
    key: 'logistics',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'logistics_unassigned_overdue',
        text: 'Haydovchisiz kechikkan buyurtma',
        who: 'Avval operator va menejer, hal bo‘lmasa rahbar',
        when: 'Logistika taxtasida kechikkan va haydovchisiz buyurtma paydo bo‘lganda',
      },
      {
        id: 'logistics_vehicle_broken',
        text: 'Mashina yo‘lda buzildi',
        who: 'Avval operator va menejer, hal bo‘lmasa rahbar',
        when: 'Haydovchi «Mashina buzildi» ni bosib, yura olmasligini aytganda',
      },
      {
        id: 'logistics_vehicle_rescue',
        text: 'Buzilgan mashinadan gilamlarni olish',
        who: 'Avval gilamlarni oladigan haydovchi, keyin operator va menejer, oxirida rahbar',
        when: 'Ofis gilamlarni kim olishini tanlaganda va u 15 daqiqada olmasa',
      },
      {
        id: 'logistics_vehicle_unsafe',
        text: 'Mashina yuradi, lekin xavfli',
        who: 'Rahbar va mashinalarni boshqarish huquqi borlar',
        when: 'Haydovchi tormoz, rul yoki shina nosozligini yozganda',
      },
      {
        id: 'logistics_absent_holds',
        text: 'Ishda bo‘lmagan haydovchida buyurtma',
        who: 'Avval operator va menejer, hal bo‘lmasa rahbar',
        when: 'Haydovchi ishda emas, lekin uning nomida ochiq buyurtma bor',
      },
      {
        id: 'logistics_driver_overdue',
        text: 'Haydovchidagi kechikkan vazifa',
        who: 'Avval haydovchi, keyin operator va menejer, oxirida rahbar',
        when: 'Biriktirilgan haydovchining vazifasi muddatidan o‘tganda',
      },
      {
        id: 'logistics_stuck_en_route',
        text: 'Haydovchi mijozga yetib bormadi',
        who: 'Avval haydovchi, keyin operator va menejer, oxirida rahbar',
        when: 'Yo‘lga chiqqanidan beri korxona sozlagan muddatda yetib kelmasa',
      },
      {
        id: 'logistics_stuck_in_van',
        text: 'Buyurtma mashinada tiqilib qoldi',
        who: 'Avval haydovchi, keyin operator va menejer, oxirida rahbar',
        when: 'Korxona sozlagan muddatdan beri mashinada siljimasa',
      },
      {
        id: 'logistics_stuck_handover',
        text: 'Topshirish uzoq kutmoqda',
        who: 'Avval tsexda qabul qiladiganlar, keyin operator va menejer, oxirida rahbar',
        when: 'Tsex ↔ haydovchi topshirishi uzoq ochiq qolganda',
      },
      {
        id: 'logistics_signal_lost',
        text: 'Haydovchidan joy kelmayapti',
        who: 'Avval operator va menejer, hal bo‘lmasa rahbar',
        when: 'Gilam qo‘lida, lekin GPS signali yo‘qolganda',
      },
      {
        id: 'logistics_pause_overrun',
        text: 'Haydovchi to‘xtashdan qaytmadi',
        who: 'Avval haydovchi, keyin operator va menejer, oxirida rahbar',
        when: 'Aytgan to‘xtash vaqtidan 15 daqiqa o‘tib ham yo‘lga tushmasa',
      },
      {
        id: 'logistics_missing_coords',
        text: 'Mijozda xarita nuqtasi yo‘q',
        who: 'Operator va menejer',
        when: 'Ochiq logistika buyurtmasida mijoz koordinatasi bo‘lmasa',
      },
      {
        id: 'logistics_visit_failed',
        text: 'Haydovchi mijozni topa olmadi',
        who: 'Avval operator va menejer, hal bo‘lmasa rahbar',
        when: 'Haydovchi «Bajarilmadi» deb belgilaganda',
      },
      {
        id: 'logistics_visit_mismatch',
        text: 'Tashrif joyi mos kelmadi',
        who: 'Operator, menejer va rahbar',
        when: 'Haydovchi amalni mijoz manzilidan uzoqda qayd etganda',
      },
      {
        id: 'logistics_driver_shortage',
        text: 'Haydovchi yetmayapti',
        who: 'Avval operator va menejer, hal bo‘lmasa rahbar',
        when: 'Qolgan manzillarga ishdagi haydovchilar ish oxirigacha ulgurmasa',
      },
      {
        id: 'off_hours_order_open',
        text: 'Vaqtdan tashqari buyurtma',
        who: 'Ishdagi haydovchilar',
        when: 'Borish vaqtidan tashqariga kelishilgan buyurtma yaqinlashganda',
      },
      {
        id: 'off_hours_order_unclaimed',
        text: 'Vaqtdan tashqari buyurtmani hech kim olmadi',
        who: 'Operator, menejer va rahbar',
        when: 'Vaqtiga 2 soat qolganda ham haydovchi olmagan bo‘lsa',
      },
      {
        id: 'logistics_drivers_called',
        text: 'Ishga chiqish so‘ralmoqda',
        who: 'Ish kunini boshlamagan haydovchilar',
        when: 'Dispetcher «Haydovchilarni chaqirish» ni bosganda',
      },
    ],
  },
  {
    key: 'pickup',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'pickup_assigned',
        text: 'Sizga buyurtmani olib kelish tayinlandi',
        who: 'Tayinlangan haydovchi',
        when: 'Operator haydovchini biriktirganda',
      },
      {
        id: 'pickup_released',
        text: 'Haydovchi olib kelishdan voz kechdi',
        who: 'Operator va rahbar',
        when: "Haydovchi o'zi egallagan buyurtmadan voz kechganda",
      },
      {
        id: 'pickup_to_customer',
        text: 'Olib kelish yoki yetkazish sizdan olindi — mijozning o‘zi',
        who: 'Tayinlangan haydovchi',
        when: 'Usul «mijozning o‘zi» ga o‘zgartirilganda',
      },
      {
        id: 'pickup_unassigned',
        text: 'Olib kelish sizdan olindi',
        who: 'Avvalgi haydovchi',
        when: "Buyurtma boshqa haydovchiga o'tkazilganda yoki bo'shatilganda",
      },
      {
        id: 'pickup_reminder',
        text: 'Olib kelish vaqti yaqinlashdi (qancha qolgani bilan)',
        who: 'Haydovchi va operator',
        when: 'Belgilangan vaqtga ~1 soat va ~15 daqiqa qolganda',
      },
    ],
  },
  {
    key: 'on_site',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'onsite_assigned',
        text: 'Sizga joyida yuvish tayinlandi',
        who: 'Tayinlangan joyida yuvuvchi',
        when: 'Operator joyida yuvuvchini biriktirganda',
      },
      {
        id: 'onsite_released',
        text: 'Joyida yuvuvchi vazifadan voz kechdi',
        who: 'Operator va rahbar',
        when: "Yuvuvchi o'zi egallagan vazifadan voz kechganda",
      },
      {
        id: 'onsite_unassigned',
        text: 'Joyida yuvish sizdan olindi',
        who: 'Avvalgi joyida yuvuvchi',
        when: "Vazifa boshqa yuvuvchiga o'tkazilganda yoki bo'shatilganda",
      },
      {
        id: 'onsite_reminder',
        text: 'Tashrif vaqti yaqinlashdi (qancha qolgani bilan)',
        who: 'Joyida yuvuvchi va operator',
        when: 'Belgilangan vaqtga ~1 soat va ~15 daqiqa qolganda',
      },
      {
        id: 'onsite_rewash_requested',
        text: 'Mijoz shikoyati: qayta yuvish kerak',
        who: 'Tayinlangan joyida yuvuvchi',
        when: 'Yakunlangan joyida yuvish qayta yuvishga ochilganda',
      },
      {
        id: 'onsite_completed',
        text: 'Joyida yuvish yakunlandi',
        who: 'Operator va rahbar',
        when: 'Yuvuvchi mijoz manzilida ishni yakunlaganda',
      },
    ],
  },
  {
    key: 'intake',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'intake_handover_undone',
        text: 'Tsexga topshirish bekor qilindi',
        who: 'Tsexga qabul qiluvchilar',
        when: 'Haydovchi topshirishni bekor qilganda (gilam hali mashinada)',
      },
      {
        id: 'intake_pickup',
        text: 'Tsexga buyurtma keldi — qabul qiling',
        who: 'Rahbar va qadoqlovchi',
        when: 'Haydovchi mijozdan olib kelib tsexga topshirganda',
      },
      {
        id: 'intake_customer_waiting',
        text: 'Mijoz o‘zi olib keladi — kelganda qabul qiling',
        who: 'Rahbar, qadoqlovchi (va sozlangan operator)',
        when: '«Mijoz o‘zi olib keladi» buyurtma ochilganda',
      },
      {
        id: 'intake_rework',
        text: 'Qayta yuvishga buyum keldi — qabul qiling',
        who: 'Rahbar va qadoqlovchi',
        when: 'Haydovchi buyumni qayta yuvishga qaytarganda',
      },
      {
        id: 'intake_not_accepted',
        text: 'Mijoz qabul qilmadi — qaytdi, qabul qiling',
        who: 'Rahbar va qadoqlovchi',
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
        id: 'items_queued',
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
        id: 'items_added',
        text: "Buyurtmaga yangi buyumlar qo'shildi",
        who: 'Yuvuvchilar',
        when: "Mavjud buyurtmaga yangi buyum qo'shilganda",
      },
      {
        id: 'washer_join_requested',
        text: "Yuvuvchi qo'shilishni so'radi",
        who: 'Asosiy yuvuvchi',
        when: "Boshqa yuvuvchi shu buyumga qo'shilishni so'raganda",
      },
      {
        id: 'washer_joined',
        text: "Siz yuvishga qo'shildingiz",
        who: "Qo'shilgan yuvuvchi",
        when: "Asosiy yuvuvchi sizni qo'shganda yoki so'rovingiz tasdiqlanganda",
      },
      {
        id: 'washer_removed',
        text: 'Siz yuvishdan chiqarildingiz yoki so‘rovingiz rad etildi',
        who: 'Chiqarilgan yuvuvchi',
        when: 'Asosiy yuvuvchi yoki rahbar uni buyum jamoasidan chiqarganda',
      },
    ],
  },
  {
    key: 'packaging',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'item_washed',
        text: 'Buyum qadoqlashga tayyor',
        who: 'Qadoqlovchilar',
        when: "Buyum yuvilib bo'lganda",
      },
      {
        id: 'item_work_ready',
        text: 'Qo‘shimcha ish kutmoqda, masalan dazmol',
        who: 'Ish biriktirilgan xodimlar',
        when: 'Buyum navbati shu ishga kelganda',
      },
      {
        id: 'item_works_done',
        text: 'Qo‘shimcha ish tugadi, buyum qadoqlashga tayyor',
        who: 'Qadoqlovchilar',
        when: 'Yuvishdan keyingi oxirgi ish tugaganda',
      },
      {
        id: 'packager_join_requested',
        text: "Qadoqlovchi qo'shilishni so'radi",
        who: 'Asosiy qadoqlovchi',
        when: "Boshqa qadoqlovchi shu buyumga qo'shilishni so'raganda",
      },
      {
        id: 'packager_removed',
        text: 'Siz qadoqlashdan chiqarildingiz yoki so‘rovingiz rad etildi',
        who: 'Chiqarilgan qadoqlovchi',
        when: 'Asosiy qadoqlovchi yoki rahbar uni buyum jamoasidan chiqarganda',
      },
      {
        id: 'packager_joined',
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
        id: 'order_packaged',
        text: 'Buyurtma tayyor — yetkazishni rejalashtiring',
        who: 'Operator va rahbar',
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
        id: 'delivery_assigned',
        text: 'Sizga buyurtmani yetkazish tayinlandi',
        who: 'Tayinlangan haydovchi',
        when: 'Operator buyurtma tayyor bo‘lgach yetkazishni rejalashtirganda',
      },
      {
        id: 'delivery_unassigned',
        text: 'Yetkazish sizdan olindi',
        who: 'Avvalgi haydovchi',
        when: "Yetkazish boshqa haydovchiga o'tkazilganda yoki bo'shatilganda",
      },
      {
        id: 'delivery_pool_open',
        text: 'Yetkazish navbatida yangi buyurtma',
        who: 'Bugun ishdagi haydovchilar',
        when: 'Yetkazish haydovchisiz rejalashtirilganda yoki haydovchi uni qaytarganda',
      },
      {
        id: 'delivery_released',
        text: 'Haydovchi yetkazishdan voz kechdi',
        who: 'Operator va rahbar',
        when: 'Haydovchi o‘zi olgan yetkazishni qaytarganda',
      },
      {
        id: 'delivery_rescheduled',
        text: "Yetkazish vaqti o'zgardi",
        who: 'Tayinlangan haydovchi',
        when: "Operator yetkazish vaqtini o'zgartirganda",
      },
      {
        id: 'pickup_rescheduled',
        text: "Olib kelish vaqti o'zgardi",
        who: 'Tayinlangan haydovchi',
        when: "Operator olib kelish vaqtini o'zgartirganda",
      },
      {
        id: 'on_site_rescheduled',
        text: "Tashrif vaqti o'zgardi",
        who: 'Tayinlangan joyida yuvuvchi',
        when: "Operator tashrif vaqtini o'zgartirganda",
      },
      {
        id: 'delivery_reminder',
        text: 'Yetkazish vaqti yaqinlashdi (qancha qolgani bilan)',
        who: 'Haydovchi va operator',
        when: 'Belgilangan vaqtga ~1 soat va ~15 daqiqa qolganda',
      },
      {
        id: 'delivery_completed',
        text: 'Buyurtma yetkazildi',
        who: 'Operator va rahbar',
        when: "Haydovchi buyurtmani yetkazib bo'lganda",
      },
      {
        id: 'returned_from_delivery',
        text: 'Buyurtma yetkazishdan qaytdi',
        who: 'Operator va rahbar',
        when: "Buyurtma yetkazib bo'lmay qaytarilganda",
      },
      {
        id: 'returned_for_rewash',
        text: 'Buyum(lar) qayta yuvishga qaytdi',
        who: 'Operator va rahbar',
        when: "Mijoz ba'zi buyumlarni qayta yuvishga qaytarganda",
      },
      {
        id: 'dispatch_staff_handed',
        text: 'Buyurtma tsexdan berildi — qabulni tasdiqlang',
        who: 'Tayinlangan haydovchi',
        when: 'Tsex buyurtmani berib yuborganda',
      },
      {
        id: 'dispatch_driver_received',
        text: 'Haydovchi buyurtmani tsexdan kutmoqda — berib yuboring',
        who: 'Tsexdan berish huquqi bor xodimlar',
        when: 'Haydovchi tsexdan olishga tayyorligini bildirganda',
      },
      {
        id: 'dispatch_confirmed',
        text: 'Tsexdan berildi — yo‘lga chiqish mumkin',
        who: 'Operator, rahbar va haydovchi',
        when: 'Tsex berib, haydovchi qabul qilgach',
      },
      {
        id: 'dispatch_undone',
        text: 'Tsexdan berish yoki olish bekor qilindi',
        who: 'Ikkinchi tomon',
        when: 'Bir tomon o‘z tasdig‘ini bekor qilganda yoki haydovchi olmaganini bildirganda',
      },
    ],
  },
  {
    key: 'driver_transfer',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'order_transfer_request',
        text: 'Hamkasbingiz sizga buyurtma bermoqchi',
        who: 'Buyurtma taklif qilingan haydovchi',
        when: 'Haydovchi o‘z buyurtmasini boshqa haydovchiga berishni so‘raganda',
      },
      {
        id: 'order_transfer_rejected',
        text: 'Hamkasbingiz buyurtmani olmadi',
        who: 'Buyurtmani bermoqchi bo‘lgan haydovchi',
        when: 'Taklif rad etilganda yoki 15 daqiqada javob bo‘lmaganda',
      },
      {
        id: 'driver_return_request',
        text: 'Haydovchi biriktirilgan buyurtmani qaytarmoqchi',
        who: 'Operator, menejer va rahbar',
        when: 'Dispetcher biriktirgan buyurtmani haydovchi qaytarishni so‘raganda',
      },
    ],
  },
  {
    key: 'payments',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'payment_received',
        text: "To'lov qabul qilindi",
        who: 'Hisobchi va rahbar',
        when: "Buyurtma uchun to'lov qabul qilinganda",
      },
      {
        id: 'payment_collected_driver',
        text: "Haydovchi mijozdan to'lov oldi",
        who: 'Hisobchi va rahbar',
        when: "Haydovchi mijozdan to'lovni qabul qilganda",
      },
      {
        id: 'payment_collected_onsite',
        text: "Joyida yuvuvchi mijozdan to'lov oldi",
        who: 'Hisobchi va rahbar',
        when: "Joyida yuvuvchi mijozdan to'lovni qabul qilganda",
      },
      {
        id: 'payment_advance_edited',
        text: 'Avans tahrirlandi',
        who: 'Hisobchi va rahbar',
        when: 'Haydovchi yoki tsex stoli kutilayotgan avansni o‘zgartirganda',
      },
      {
        id: 'payment_advance_cancelled',
        text: 'Avans bekor qilindi',
        who: 'Hisobchi va rahbar',
        when: 'Kutilayotgan naqd avans bekor qilinganda',
      },
      {
        id: 'payment_received_click',
        text: 'Mijoz Click orqali to‘ladi',
        who: 'Hisobchi, rahbar va havolani ochgan xodim',
        when: 'Onlayn Click to‘lovi webhook orqali tasdiqlanganda',
      },
      {
        id: 'payment_received_click_advance',
        text: 'Mijoz Click orqali avans to‘ladi',
        who: 'Hisobchi, rahbar va havolani ochgan xodim',
        when: 'Onlayn Click avans to‘lovi webhook orqali tasdiqlanganda',
      },
      {
        id: 'handover_confirmed',
        text: 'Topshirgan naqd pulingiz qabul qilindi',
        who: 'Naqdni topshirgan haydovchi',
        when: 'Kassa haydovchidan naqd pulni qabul qilganda',
      },
      {
        id: 'handover_confirmed_digital',
        text: "Click/terminal to'lovingiz tasdiqlandi",
        who: "To'lovni olgan xodim",
        when: "Kassa Click yoki terminal to'lovini tasdiqlaganda",
      },
      {
        id: 'handover_rejected_penalty',
        text: 'Click/terminal farqi — jarima yozildi',
        who: "To'lovni yig'gan xodim",
        when: 'Kassir firibgarlik/boshqa sabab bilan farqni xodim hisobidan jarima sifatida ayirganda',
      },
      {
        id: 'handover_rejected_debt',
        text: 'Click/terminal tuzatildi — mijoz qarzi qaytdi',
        who: "To'lovni yig'gan xodim",
        when: 'Kassir kam to‘lov yoki xato yozuvni tuzatib, farqni mijoz qarziga qaytarganda',
      },
      {
        id: 'debt_repaid',
        text: "Qarz to'landi",
        who: 'Hisobchi va rahbar',
        when: "Mijoz qarzini to'laganda",
      },
      {
        id: 'amount_waived',
        text: 'Qoldiq summa kechib yuborildi',
        who: 'Hisobchi va rahbar',
        when: 'Operator qoldiq summani kechib yuborganda',
      },
      {
        id: 'waiver_requested',
        text: 'Kechish so‘rovi — tasdiqlang',
        who: 'Hisobchi va rahbar',
        when: 'Haydovchi yoki joyida yuvuvchi limitdan ortiq kechish so‘raganda',
      },
      {
        id: 'waiver_approved',
        text: 'Kechishingiz tasdiqlandi',
        who: 'So‘rov yuborgan xodim',
        when: 'Kassir yoki rahbar kechishni tasdiqlaganda',
      },
      {
        id: 'waiver_rejected',
        text: 'Kechish rad etildi — jarima yozildi',
        who: 'So‘rov yuborgan xodim',
        when: 'Kassir yoki rahbar kechishni rad etganda',
      },
      {
        id: 'payroll_penalty_recorded',
        text: 'Sizga jarima yozildi',
        who: 'Jarima yozilgan xodim',
        when: 'Rahbar yoki kassir xodim hisobiga jarima yozganda',
      },
      {
        id: 'payroll_bonus_recorded',
        text: 'Sizga mukofot yozildi',
        who: 'Mukofot yozilgan xodim',
        when: 'Rahbar yoki kassir xodim hisobiga mukofot yozganda',
      },
      {
        id: 'payroll_penalty_deleted',
        text: 'Sizdagi jarima olib tashlandi',
        who: 'Jarima yozilgan xodim',
        when: 'Rahbar yoki kassir jarima yozuvini o‘chirganda',
      },
      {
        id: 'payroll_bonus_deleted',
        text: 'Sizdagi mukofot olib tashlandi',
        who: 'Mukofot yozilgan xodim',
        when: 'Rahbar yoki kassir mukofot yozuvini o‘chirganda',
      },
      {
        id: 'self_payout_requested',
        text: 'Kassir o‘ziga yoki boshqa kassirga pul berish uchun ruxsat so‘radi',
        who: 'Korxona rahbari',
        when: 'Kassir o‘ziga yoki boshqa kassirga maosh yoki mukofot yozganda',
      },
      {
        id: 'self_payout_approved',
        text: 'So‘rovingiz tasdiqlandi, pulni olishingiz mumkin',
        who: 'So‘rov yuborgan kassir',
        when: 'Rahbar so‘rovni tasdiqlaganda',
      },
      {
        id: 'self_payout_rejected',
        text: 'So‘rovingiz rad etildi',
        who: 'So‘rov yuborgan kassir',
        when: 'Rahbar so‘rovni rad etganda',
      },
      {
        id: 'pay_given',
        text: 'Sizga pul berilgani yozildi',
        who: 'Pul yozilgan xodim',
        when: 'Kassir yoki rahbar xodimga maosh yoki naqd mukofot yozganda',
      },
      {
        id: 'pay_not_received',
        text: 'Xodim pulni olmaganini aytdi',
        who: 'Korxona rahbari va pulni yozgan odam',
        when: 'Xodim yozilgan pulga «Olmadim» deb javob berganda',
      },
      {
        id: 'pay_receipt_decided',
        text: 'Rahbar pul berilgan yoki berilmaganini belgiladi',
        who: 'Xodim va pulni yozgan odam',
        when: 'Rahbar «Olmadim» degan xodim bo‘yicha qaror qilganda',
      },
      {
        id: 'cash_handed_over',
        text: 'Xodim naqd pul topshirdi',
        who: 'Kassirlar',
        when: 'Haydovchi yoki boshqa xodim «Topshirdim»ni bosganda',
      },
      {
        id: 'cash_handover_short',
        text: 'Topshirgan pulingiz kam qabul qilindi',
        who: 'Pulni topshirgan xodim',
        when: 'Kassir kutilganidan kam summani qabul qilganda',
      },
      {
        id: 'cash_handover_disputed',
        text: 'Xodim kam qabul qilinganiga rozi emas',
        who: 'Korxona rahbari va pulni qabul qilgan kassir',
        when: 'Xodim kassir yozgan kamlikka «Noto‘g‘ri» deb javob berganda',
      },
      {
        id: 'cash_handover_decided',
        text: 'Rahbar qolgan pul kimdaligini belgiladi',
        who: 'Kassir va pulni topshirgan xodim',
        when: 'Rahbar kelishilmagan summa bo‘yicha qaror qilganda',
      },
      {
        id: 'order_closed',
        text: 'Buyurtma yopildi',
        who: 'Operator, hisobchi va rahbar',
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
        id: 'storage_requested',
        text: 'Buyurtmani omborga joylashtiring',
        who: 'Omborga joylashtirish huquqi bor xodimlar',
        when: "Buyurtmani omborga qo'yish so'ralganda",
      },
      {
        id: 'storage_confirmed',
        text: 'Buyurtma omborga joylandi',
        who: 'Operator va rahbar',
        when: 'Buyurtma omborga joylashtirilganda',
      },
      {
        id: 'storage_retrieval_prior',
        text: 'Ertaga topshirish kerak',
        who: 'Operator va rahbar',
        when: 'Ombordan topshirish sanasidan bir kun oldin',
      },
      {
        id: 'storage_retrieval_today',
        text: 'Bugun topshirish kerak',
        who: 'Operator va rahbar',
        when: 'Ombordan topshirish kuni ertalab',
      },
    ],
  },
  {
    key: 'promise',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'promise_prior',
        text: 'Ertaga tayyor bo‘lishi kerak',
        who: 'Operator va rahbar',
        when: 'Tayyor bo‘lish muddatidan bir kun oldin',
      },
      {
        id: 'promise_today',
        text: 'Bugun tayyor bo‘lishi kerak',
        who: 'Operator va rahbar',
        when: 'Muddat kuni ertalab',
      },
      {
        id: 'promise_overdue',
        text: 'Tayyor bo‘lish muddati o‘tdi',
        who: 'Operator va rahbar',
        when: 'Muddat o‘tib, buyurtma hali tayyor bo‘lmaganda (har kuni)',
      },
      {
        id: 'workshop_start_today',
        text: 'Bugun nimani boshlash kerak',
        who: 'Tsex xodimlari, har kimga o‘z ishi bo‘yicha',
        when: 'Har kuni ertalab, boshlanishi kerak bo‘lgan buyum bo‘lsa',
      },
      {
        id: 'workshop_start_late',
        text: 'Buyum hali boshlanmagan',
        who: 'Shu ishni qiladigan tsex xodimlari',
        when: 'Muddatga ulgurish uchun boshlash vaqtiga 2 soat qolganda, kuniga bir marta',
      },
    ],
  },
  {
    key: 'followup',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'followup_reminder',
        text: "Qayta qo'ng'iroq vaqti keldi",
        who: "Mas'ul operator va rahbar",
        when: "Rejalashtirilgan qayta qo'ng'iroq vaqti kelganda",
      },
      {
        id: 'order_request_callback',
        text: "Murojaat: belgilangan qayta qo'ng'iroq vaqti keldi",
        who: "Qayta qo'ng'iroqni belgilagan operator",
        when: '«Murojaatlar» da belgilangan vaqt kelganda',
      },
      {
        id: 'bot_order_request',
        text: "Mijoz Telegram botdan buyurtma so'radi — qo'ng'iroq qiling",
        who: 'Operatorlar (operator bo‘lmasa — rahbar va menejer)',
        when: "Mijoz botda «Buyurtma berish» so'rovini yuborganda (so'rov «Murojaatlar» bo'limida)",
      },
      {
        id: 'instagram_request',
        text: "Mijoz Instagram Direct'ga yozdi — yangi murojaat",
        who: 'Operatorlar (operator bo‘lmasa — rahbar va menejer)',
        when: "Ulangan Instagram hisobiga ochiq murojaati yo'q odam yozganda",
      },
      {
        id: 'instagram_message',
        text: "Instagram'dagi mijoz suhbatda yana yozdi",
        who: "Shu murojaat bilan ishlayotgan xodim (bo'lmasa — operatorlar)",
        when: "Ochiq murojaatga yangi Direct xabari kelganda (10 daqiqada ko'pi bilan bir marta)",
      },
      {
        id: 'order_request_assigned',
        text: 'Tizim sizga murojaat berdi — mijozga javob bering',
        who: 'Murojaat berilgan operator',
        when: "«Murojaatlarni tizim taqsimlaydi» yoqilgan korxonada mas'ulsiz murojaat odam kutganda",
      },
      {
        id: 'telegram_message',
        text: 'Mijoz Telegram botda yozdi — operator javobini kutmoqda',
        who: "Shu murojaat bilan ishlayotgan xodim (bo'lmasa — operatorlar)",
        when: "Bot AI o'chiq yoki suhbatni operator olib borayotganda mijoz yozsa (10 daqiqada ko'pi bilan bir marta)",
      },
      {
        id: 'instagram_ai_handoff',
        text: "Instagram'da AI suhbatni operatorga o'tkazdi — mijozga javob bering",
        who: 'Operatorlar (operator bo‘lmasa — rahbar va menejer)',
        when: "Instagram AI yoqilgan, mijoz odam so'raganda yoki AI javob bera olmaganda (murojaatga bir marta)",
      },
      {
        id: 'bot_ai_handoff',
        text: "Telegram botda AI suhbatni operatorga o'tkazdi — mijozga javob bering",
        who: "Murojaat mas'uli (bo'lmasa — operatorlar, ular yo'q bo'lsa rahbar va menejer)",
        when: "Bot AI yoqilgan, mijoz odam so'raganda (chegirma, shikoyat) yoki AI javob bera olmaganda (murojaatga bir marta)",
      },
      {
        id: 'missed_call_request',
        text: "Korxona raqamiga qo'ng'iroq javobsiz qoldi — qayta qo'ng'iroq qiling",
        who: 'Operatorlar (operator bo‘lmasa — rahbar va menejer)',
        when: "Kiruvchi qo'ng'iroqqa javob berilmagan va 3 daqiqa ichida shu raqam bilan gaplashilmaganda",
      },
      {
        id: 'order_request_owed',
        text: 'Mijoz bir kundan beri javobingizni kutyapti',
        who: "Murojaat mas'uli (bo'lmasa — operatorlar, ular yo'q bo'lsa rahbar va menejer)",
        when: 'Mijoz yozgan yoki qo‘ng‘iroq kutgan, lekin 1 kun (keyin yana 3 kun) ichida hech kim javob bermaganda',
      },
      {
        id: 'order_request_slow',
        text: "Murojaatga belgilangan vaqtdan ko'p javob berilmadi",
        who: 'Rahbar va menejer',
        when: "«Mijozga javob muddati» o'tib ketganda (ish vaqtida, standart 15 daqiqa) yoki va'da qilingan qo'ng'iroq vaqti shuncha o'tib, hech kim natija yozmaganda; chorak soatda ko'pi bilan bitta xabar",
      },
      {
        id: 'order_request_soon',
        text: "Mijozga javob berishga bir necha daqiqa qoldi",
        who: "Murojaat mas'uli (bo'lmasa — operatorlar, ular yo'q bo'lsa rahbar va menejer)",
        when: "«Mijozga javob muddati» tugashiga 5 daqiqa qolganda, mijoz hali javob kutayotgan bo'lsa",
      },
      {
        id: 'order_request_late',
        text: 'Mijozga javob kechikdi',
        who: "Murojaat mas'uli (bo'lmasa — operatorlar)",
        when: "«Mijozga javob muddati» o'tishi bilan, ish vaqtida; rahbar va menejerga alohida xabar boradi",
      },
      {
        id: 'order_request_taken',
        text: "Murojaat boshqa xodimga o'tdi yoki navbatga qaytarildi",
        who: "Murojaatning oldingi mas'uli",
        when: "Murojaatni undan boshqa odam olganda, bergan yoki bo'shatganda",
      },
      {
        id: 'order_request_silent',
        text: "Mijoz javob bermadi, murojaat o'zi yopildi",
        who: "Murojaat mas'uli",
        when: "Mijoz sozlamadagi kundan ko'p jim tursa; faqat qo'ng'iroqchada, telefonga bormaydi",
      },
      {
        id: 'ai_lead_started',
        text: 'AI yangi mijoz bilan gaplashyapti',
        who: "Operatorlar (ular yo'q bo'lsa rahbar va menejer)",
        when: "Mijoz botiga yozgan yangi odam narx yoki buyurtma so'raganda; faqat qo'ng'iroqchada, telefonga bormaydi",
      },
      {
        id: 'operator_day_start',
        text: 'Bugun sizda 5 ta ish bor',
        who: "Har operatorga o'z ishi",
        when: "Ish kuni ertalab, «Kunlik eslatma soati» da; ishi bo'lmasa kelmaydi",
      },
    ],
  },
  {
    key: 'quality',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'quality_call_reminder',
        text: "Sifat baholash qo'ng'irog'i vaqti keldi",
        who: 'Operator va rahbar',
        when: 'Buyurtma yetkazilgach, ertasi kuni belgilangan vaqtda',
      },
      {
        id: 'quality_complaint',
        text: "Sifat bo'yicha shikoyat ochildi",
        who: 'Rahbar va menejer',
        when: "Mijoz sifat qo'ng'irog'ida norozilik bildirganda (botda past baho qo'ygan bo'lsa — o'sha shikoyatga qo'shiladi)",
      },
      {
        id: 'quality_complaint_overdue',
        text: 'Shikoyatlar 24 soatdan beri hal qilinmagan',
        who: 'Rahbar va menejer',
        when: "Ochiq shikoyat 24 soat yechimsiz tursa (bitta yig'ilgan xabar)",
      },
      {
        id: 'customer_rating_low',
        text: "Mijoz botda past baho qo'ydi (1–3)",
        who: 'Rahbar va menejer',
        when: 'Buyurtma yopilgach mijoz botda 3 yoki undan past baho berganda',
      },
      {
        id: 'own_order_rating_low',
        text: 'Siz ochgan buyurtma past baho oldi',
        who: 'Buyurtmani ochgan operator',
        when: 'Buyurtma yopilgach mijoz botda 3 yoki undan past baho berganda',
      },
      {
        id: 'customer_gift_given',
        text: 'Xodim mijozga sovg‘a berdi',
        who: 'Korxona rahbari',
        when: 'Boshqa xodim mijozga keyingi buyurtmaga chegirma yoki bonus berganda',
      },
    ],
  },
  {
    key: 'expense',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'expense_pending',
        text: 'Yangi chiqim tasdiq kutmoqda',
        who: 'Chiqimni tasdiqlash huquqi bor xodim (rahbar, sozlamada kassir)',
        when: 'Xodim yoki kassir chiqim kiritganda',
      },
      {
        id: 'expense_cash_ack',
        text: 'Chiqim kassadan berilishini kutmoqda — pul berilganini tasdiqlang',
        who: 'Shu kassaning pulini ushlab turgan odam (kassir; kassirsiz tsexda rahbar)',
        when: 'Pulni o‘zi ushlab turmaydigan odam (operator; kassir ishlaydigan kassada rahbar) chiqim yozganda',
      },
      {
        id: 'expense_approved',
        text: 'Chiqimingiz tasdiqlandi',
        who: 'Chiqimni kiritgan va cho‘ntagidan to‘lagan xodim',
        when: 'Rahbar chiqimni tasdiqlaganda',
      },
      {
        id: 'expense_rejected',
        text: 'Chiqimingiz rad etildi',
        who: 'Chiqimni kiritgan va cho‘ntagidan to‘lagan xodim',
        when: 'Rahbar chiqimni rad etganda (sabab bilan)',
      },
    ],
  },
  {
    key: 'attendance',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'attendance_late',
        text: 'Xodim ishga kechikib keldi',
        who: 'Korxona rahbari va menejer',
        when: 'Xodim ruxsat etilgan vaqtdan keyin kelganini belgilaganda',
      },
      {
        id: 'attendance_early_leave',
        text: 'Xodim ish vaqti tugashidan oldin ketdi',
        who: 'Korxona rahbari va menejer',
        when: 'Xodim ish vaqti tugashidan ancha oldin ketganini belgilaganda',
      },
      {
        id: 'attendance_absent',
        text: 'Xodimlar ishga kelmadi',
        who: 'Korxona rahbari va menejer',
        when: 'Ish boshlanganidan yarim soat o‘tib ham belgilamaganlar bo‘lsa — bitta ro‘yxat bilan',
      },
      {
        id: 'attendance_review_pending',
        text: 'Davomat belgilashi qaroringizni kutmoqda',
        who: 'Korxona rahbari va menejer',
        when: 'Yuz tasdiqlangan, lekin belgilash joyi shubhali bo‘lganda',
      },
      {
        id: 'attendance_face_rejected',
        text: 'Davomatda yuz mos kelmadi',
        who: 'Korxona rahbari va menejer',
        when: 'Kimdir xodimning hisobidan belgilashga urinib, yuzi mos kelmaganda',
      },
      {
        id: 'attendance_reminder',
        text: 'Ishga kelganingizni belgilang',
        who: 'Belgilamagan xodimning o‘zi',
        when: 'Ish vaqti boshlangan, lekin kelgani hali belgilanmagan bo‘lsa',
      },
      {
        id: 'attendance_checkout_reminder',
        text: 'Ketganingizni belgilang',
        who: 'Ketishini belgilamagan xodimning o‘zi',
        when: 'Ish tugaganidan 30 daqiqa o‘tib, ketishi hali belgilanmagan bo‘lsa (kuniga bir marta)',
      },
      {
        id: 'attendance_changed',
        text: 'Davomatingiz o‘zgartirildi',
        who: 'Davomati o‘zgartirilgan xodim',
        when: 'Rahbar yoki menejer vaqtni qo‘lda tuzatganda yoki «kelmadi» deb belgilaganda',
      },
      {
        id: 'attendance_leave_set',
        text: 'Sizga ta’til yozildi',
        who: 'Ta’til yozilgan xodim',
        when: 'Rahbar yoki menejer ta’til, kasallik yoki javob olgan kunlarni yozganda',
      },
      {
        id: 'attendance_leave_changed',
        text: 'Ta’tilingiz o‘zgardi',
        who: 'Ta’tili o‘zgargan xodim',
        when: 'Ta’tilning kunlari yoki haqi o‘zgartirilganda',
      },
      {
        id: 'attendance_leave_cancelled',
        text: 'Ta’tilingiz bekor qilindi',
        who: 'Ta’tili bekor qilingan xodim',
        when: 'Rahbar yoki menejer ta’tilni bekor qilganda',
      },
      {
        id: 'attendance_leave_return',
        text: 'Xodim ta’tildan erta chiqdi',
        who: 'Korxona rahbari va menejer',
        when: 'Ta’tildagi xodim kelganini belgilaganda (bir ta’tilga bir marta)',
      },
    ],
  },
  {
    key: 'vehicles',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'vehicle_power_cut',
        text: 'Tracker quvvatdan uzildi',
        who: 'Mashinalarni boshqarish huquqi borlar',
        when: 'Tracker mashina akkumulyatoridan uzilganda — kimdir uni o‘chirgan bo‘lishi mumkin',
      },
      {
        id: 'vehicle_offline',
        text: 'Trackerdan 1 soatdan beri signal yo‘q',
        who: 'Mashinalarni boshqarish huquqi borlar',
        when: 'Tracker serverga ulanmay qolganiga bir soat bo‘lganda',
      },
      {
        id: 'vehicle_overspeed',
        text: 'Mashina tezlik chegarasidan oshdi',
        who: 'Mashinalarni boshqarish huquqi borlar va mashinani haydayotgan haydovchi',
        when: 'Sozlamada tezlik chegarasi yoqilgan va mashina undan tez yurganda (15 daqiqada bir marta)',
      },
      {
        id: 'vehicle_after_hours',
        text: 'Mashina ish vaqtidan tashqari yurdi',
        who: 'Mashinalarni boshqarish huquqi borlar',
        when: 'Sozlamada ish vaqti yoqilgan va mashina undan tashqarida yurganda (kuniga bir marta)',
      },
      {
        id: 'vehicle_handover_request',
        text: 'Haydovchi mashinani so‘rayapti',
        who: 'Mashina hozir kimda bo‘lsa — o‘sha haydovchi, doimiy haydovchi va mashinalarni boshqarish huquqi borlar',
        when: 'Haydovchi band yoki boshqa odamga biriktirilgan mashinani olmoqchi bo‘lganda (yoki mashina yonida ekani tasdiqlanmaganda)',
      },
      {
        id: 'vehicle_handover_decided',
        text: 'Mashina so‘rovi hal bo‘ldi',
        who: 'So‘ragan haydovchi',
        when: 'So‘rov tasdiqlanganda, rad etilganda yoki muddatida javob bo‘lmaganda',
      },
      {
        id: 'vehicle_assigned',
        text: 'Sizga mashina biriktirildi',
        who: 'Mashina biriktirilgan haydovchi',
        when: 'Rahbar yoki menejer haydovchiga mashina biriktirganda (sababi bilan)',
      },
      {
        id: 'vehicle_not_returned',
        text: 'Kechqurun mashina bazaga qaytmagan',
        who: 'Mashinalarni boshqarish huquqi borlar',
        when: 'Sozlangan soatda mashina «Baza» hududidan tashqarida bo‘lsa (kuniga bitta ro‘yxat)',
      },
      {
        id: 'vehicle_rescue_coming',
        text: 'Buzilgan mashinadagi gilamlarni hamkasbingiz oladi',
        who: 'Mashinasi buzilgan haydovchi',
        when: 'Ofis gilamlarni kim olishini tanlaganda va gilamlar olinganda',
      },
      {
        id: 'vehicle_rescue_cancelled',
        text: 'Gilamlarni olishga bormaysiz',
        who: 'Gilamlarni olishi kerak bo‘lgan haydovchi',
        when: 'Mashina tuzalganda yoki gilamlarni boshqa haydovchi oladigan bo‘lganda',
      },
      {
        id: 'vehicle_unsafe_stop',
        text: 'Xavfli mashina bo‘yicha javob',
        who: 'Nosozlikni yozgan haydovchi',
        when: 'Javobgar odam «Yurmasin» yoki «Sekin tsexga qaytsin» ni bosganda',
      },
      {
        id: 'vehicle_taken',
        text: 'Mashinangizni boshqa haydovchi oldi',
        who: 'Mashinadan ajratilgan haydovchi',
        when: 'Siz ishlatayotgan mashinani boshqa haydovchi tanlaganda yoki unga biriktirilganda',
      },
      {
        id: 'vehicle_driver_conflict',
        text: 'Yo‘ldagi haydovchi mashinasiz qoldi',
        who: 'Mashinalarni boshqarish huquqi borlar',
        when: 'Mashinani boshqa haydovchi olganda, oldingisining yo‘lda buyurtmalari bo‘lsa',
      },
      {
        id: 'vehicle_released_away',
        text: 'Mashina bazadan tashqarida topshirildi',
        who: 'Mashinalarni boshqarish huquqi borlar',
        when: 'Haydovchi «Topshirish» ni bosganda mashina «Baza» hududidan tashqarida bo‘lsa',
      },
      {
        id: 'vehicle_engine_stopped',
        text: 'Mashina dvigatelini bloklash buyrug‘i yuborildi',
        who: 'Dvigatelni bloklash huquqi borlar va mashinani haydayotgan haydovchi',
        when: 'Kimdir mashina sahifasida dvigatelni bloklaganda (amal qilgan odamning o‘ziga emas)',
      },
      {
        id: 'vehicle_engine_resumed',
        text: 'Mashina dvigatelini yoqish buyrug‘i yuborildi',
        who: 'Dvigatelni bloklash huquqi borlar va mashinani haydayotgan haydovchi',
        when: 'Bloklangan dvigatel qayta yoqilganda',
      },
    ],
  },
  {
    key: 'cashbox',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'money_transfer_pending',
        text: 'Sizga pul topshirildi — qabul qiling',
        who: 'Pulni qabul qiladigan kassa egasi (kassir, rahbar)',
        when: 'Kassir rahbarga yoki rahbar kassirga pul topshirganda',
      },
      {
        id: 'money_transfer_confirmed',
        text: 'Topshirgan pulingiz qabul qilindi',
        who: 'Pulni topshirgan xodim',
        when: 'Oluvchi «Qabul qildim» bosganda',
      },
      {
        id: 'money_transfer_rejected',
        text: 'Topshirgan pulingiz rad etildi',
        who: 'Pulni topshirgan xodim',
        when: 'Oluvchi «Rad etish» bosganda (pul beruvchining kassasida qoladi)',
      },
      {
        id: 'money_transfer_cancelled',
        text: 'Sizga topshirilgan pul bekor qilindi',
        who: 'Pulni qabul qilishi kerak bo‘lgan kassa egasi',
        when: 'Topshirgan odam qabul qilinmagan topshirishni bekor qilganda',
      },
      {
        id: 'cash_close_shortage',
        text: 'Kun kamomad bilan yopildi',
        who: 'Korxona rahbari',
        when: 'Kassada sanalgan pul bo‘lishi kerak summadan kam chiqqanda',
      },
      {
        id: 'cash_close_surplus',
        text: 'Kun ortiqcha pul bilan yopildi',
        who: 'Korxona rahbari',
        when: 'Kassada sanalgan pul bo‘lishi kerak summadan ko‘p chiqqanda',
      },
    ],
  },
  {
    key: 'debt',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'debt_reminder_prior',
        text: 'Mijoz qarzi muddati ertaga',
        who: 'Hisobchi va rahbar',
        when: "Qarz to'lash muddatidan bir kun oldin",
      },
      {
        id: 'debt_reminder_today',
        text: 'Mijoz qarzi muddati bugun',
        who: 'Hisobchi va rahbar',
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
        id: 'customer_pickup_en_route',
        text: 'Haydovchimiz yo‘lga chiqdi — ismi va taxminan qancha qolgani',
        who: 'Mijoz (SMS/Telegram)',
        when: "Haydovchi mijozga yo'lga chiqqanda (km/daqiqa — faqat uning yagona ochiq manzili bo‘lsa)",
      },
      {
        id: 'customer_pickup_visit_failed',
        text: 'Haydovchimiz sizni topa olmadi — yangi vaqt kelishiladi',
        who: 'Mijoz (SMS/Telegram)',
        when: 'Haydovchi «Bajarilmadi» (mijoz topilmadi) belgilaganda',
      },
    ],
  },
  {
    key: 'customer_onsite_visit',
    audience: 'customer',
    channels: CUSTOMER_CHANNELS,
    examples: [
      {
        id: 'customer_onsite_en_route',
        text: 'Yuvuvchimiz yo‘lga chiqdi — ismi va taxminan qancha qolgani',
        who: 'Mijoz (SMS/Telegram)',
        when: "Joyida yuvuvchi mijozga yo'lga chiqqanda (km/daqiqa — faqat uning yagona ochiq manzili bo‘lsa)",
      },
    ],
  },
  {
    key: 'customer_delivery',
    audience: 'customer',
    channels: CUSTOMER_CHANNELS,
    examples: [
      {
        id: 'customer_delivery_ready',
        text: 'Yetkazish vaqti belgilandi — vaqt va to‘lanadigan summa',
        who: 'Mijoz (SMS/Telegram)',
        when: 'Yetkazish rejalashtirilganda',
      },
      {
        id: 'customer_delivery_en_route',
        text: "Buyurtmangiz yo'lda — taxminan qancha qolgani va to'lanadigan summa",
        who: 'Mijoz (SMS/Telegram)',
        when: 'Haydovchi yetkazishga chiqqanda (km/daqiqa — faqat uning yagona ochiq manzili bo‘lsa; reysda bir nechtasi bo‘lsa faqat ism)',
      },
      {
        id: 'customer_delivery_arrived',
        text: 'Haydovchi yetib keldi — buyurtmani olishingiz mumkin',
        who: 'Mijoz (SMS/Telegram)',
        when: 'Yetkazishda haydovchi mijoz manzilida 2 daqiqa turganda (joyidan aniqlanadi)',
      },
      {
        id: 'customer_delivery_rescheduled',
        text: 'Yetkazish vaqti yangilandi',
        who: 'Mijoz (SMS/Telegram)',
        when: "Yetkazish vaqti o'zgartirilganda",
      },
    ],
  },
  {
    key: 'item_removed',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'item_lost',
        text: 'Buyum yo‘qolgan deb belgilandi',
        who: 'Rahbar, operator',
        when: 'Gilam topilmasa — qidiruvni oxirgi ma’lum bosqichdan boshlash uchun',
      },
      {
        id: 'item_found',
        text: 'Yo‘qolgan buyum topildi',
        who: 'Rahbar, operator',
        when: 'Buyum oqimga qaytarilganda',
      },
      {
        id: 'item_not_arrived',
        text: 'Buyum tsexga yetib kelmadi',
        who: 'Haydovchi, rahbar, operator',
        when: 'Qabulda haydovchi yozgani bilan kelgani mos kelmasa',
      },
      {
        id: 'item_extra_arrived',
        text: 'Yozilganidan ko‘p buyum keldi',
        who: 'Haydovchi, rahbar, operator',
        when: 'Qabulda ro‘yxatdagidan ortiqcha buyum chiqsa',
      },
      {
        id: 'item_cancelled',
        text: 'Buyum buyurtmadan chiqarildi',
        who: 'Rahbar, operator',
        when: 'Bitta buyum bekor qilinganda (mijoz voz kechdi va h.k.)',
      },
    ],
  },
  {
    key: 'losses',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'loss_case_overdue',
        text: 'Topilmagan buyum ishi muddati o‘tdi',
        who: 'Topilmagan buyum ishini yuritish huquqi bor xodimlar',
        when: 'Tergov muddati o‘tib ketsa (kuniga bir marta)',
      },
      {
        id: 'loss_case_resolved',
        text: 'Topilmagan buyum ishi yopildi',
        who: 'Rahbar',
        when: 'Natija va xulosa yozilganda',
      },
      {
        id: 'loss_case_reopened',
        text: 'Topilmagan buyum ishi qayta ochildi',
        who: 'Topilmagan buyum ishini yuritish huquqi bor xodimlar',
        when: 'Yopilgan ish tovon/jarima tuzatish uchun qayta ochilganda',
      },
    ],
  },
  {
    key: 'payroll',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'payroll_closed_auto',
        text: 'Ish haqi varaqasi tayyor',
        who: 'Rahbar',
        when: 'To‘lov kuni tizim o‘tgan davrni o‘zi muhrlagach',
      },
      {
        id: 'pay_rate_changed',
        text: 'Ish tarifingiz o‘zgardi',
        who: 'Tarifi haqiqatan o‘zgargan xodim (shaxsiy tarifi borlarga korxona tarifi o‘zgarsa bormaydi)',
        when: 'Rahbar yuvish/qadoqlash tarifi yoki foizini o‘zgartirganda — qachondan amal qilishi bilan',
      },
      {
        id: 'rewash_charged',
        text: 'Qayta yuvish uchun hisobingizdan ushlandi',
        who: 'Qaytgan buyumni yuvgan/qadoqlagan xodim',
        when: 'Buyum qayta yuvishga qaytganda — jarima, qaytarilgan ish haqi va oydagi limit holati bilan',
      },
      {
        id: 'rewash_rule_changed',
        text: 'Qayta yuvish qoidasi o‘zgardi',
        who: 'Yuvuvchi, qadoqlovchi, joyida yuvuvchi va menejer',
        when: 'Rahbar qoidani o‘zgartirganda — kuchga kirishidan oldin, qachondan amal qilishi bilan',
      },
      {
        id: 'rewash_rule_cancelled',
        text: 'Qayta yuvish qoidasidagi o‘zgarish bekor qilindi',
        who: 'Yuvuvchi, qadoqlovchi, joyida yuvuvchi va menejer',
        when: 'Rahbar hali kuchga kirmagan o‘zgarishni bekor qilganda',
      },
      {
        id: 'pay_rate_cancelled',
        text: 'Rejalashtirilgan tarif o‘zgarishi bekor qilindi',
        who: 'O‘zgarish haqida xabar olgan xodimlar',
        when: 'Rahbar hali kuchga kirmagan o‘zgarishni bekor qilganda',
      },
      {
        id: 'pay_base_changed',
        text: 'Asosiy maoshingiz o‘zgardi',
        who: 'Maoshi o‘zgargan xodim',
        when: 'Rahbar asosiy maoshni (oyiga yoki ishlagan kuni uchun) o‘zgartirganda',
      },
      {
        id: 'incentive_rule_changed',
        text: 'Rag‘bat qoidasi o‘zgardi',
        who: 'Qoida tegishli xodimlar (yuvuvchilar)',
        when: 'Rahbar rag‘batni yaratganda, o‘zgartirganda, to‘xtatganda yoki qayta yoqqanda — qachondan amal qilishi bilan',
      },
      {
        id: 'incentive_team_reached',
        text: 'Jamoa rejaga yetdi',
        who: 'Qoida tegishli xodimlar',
        when: 'Davr (kun, hafta yoki oy) davomida jamoa jami pog‘ona chegarasiga yetganda (pog‘ona boshiga bir marta)',
      },
      {
        id: 'incentive_goal_reached',
        text: 'Shaxsiy maqsadga yetdingiz',
        who: 'Maqsadga yetgan xodimning o‘zi',
        when: 'Davr davomida xodimning o‘z natijasi pog‘ona chegarasiga yetganda (pog‘ona boshiga bir marta)',
      },
      {
        id: 'incentive_awarded',
        text: 'Rag‘bat hisobga tushdi',
        who: 'Rag‘bat olgan xodim',
        when: 'Davr (kun, hafta yoki oy) tugagach (00:05 dan keyin)',
      },
      {
        id: 'incentive_missed',
        text: 'Rag‘bat olinmadi',
        who: 'Jamoa rejaga yetgan kuni minimumga yetmagan xodim',
        when: 'Kun yopilgach',
      },
      {
        id: 'incentive_cancelled',
        text: 'Rag‘bat bekor qilindi',
        who: 'Rag‘bati bekor qilingan xodim',
        when: 'Rahbar kunlik natijani sabab bilan bekor qilganda',
      },
    ],
  },
  {
    key: 'security',
    audience: 'staff',
    channels: STAFF_CHANNELS,
    examples: [
      {
        id: 'security_first_login',
        text: 'Xodim birinchi marta kirdi',
        who: 'Rahbar',
        when: 'Yangi xodim hisobiga birinchi marta kirganda',
      },
      {
        id: 'security_new_device',
        text: 'Yangi qurilmadan kirish',
        who: 'Rahbar',
        when: 'Xodim tanishmagan qurilmadan tizimga kirganda',
      },
      {
        id: 'security_login_bruteforce',
        text: 'Ko‘p marta noto‘g‘ri kirish',
        who: 'Rahbar',
        when: '15 daqiqada 5+ muvaffaqiyatsiz login urinishi',
      },
      {
        id: 'security_face_rejected',
        text: 'Yuz tasdiqlanmadi',
        who: 'Rahbar va akkaunt egasi',
        when: 'Parol to‘g‘ri kiritilib, yuz mos kelmaganda',
      },
    ],
  },
  {
    key: 'rules',
    audience: 'staff',
    // SMS yo'q: qo'llanma matni xabarga sig'maydi, xodim uni ilovada ochadi.
    channels: [
      NotificationChannel.IN_APP,
      NotificationChannel.PUSH,
      NotificationChannel.TELEGRAM,
    ],
    examples: [
      {
        id: 'rules_updated',
        text: 'Ichki tartib-qoidalar yangilandi',
        who: 'Qoidalar tegishli bo‘lgan xodimlar',
        when: 'Rahbar «Xodimlarga xabar berish» tugmasini bosganda',
      },
    ],
  },
  {
    key: 'business_health',
    audience: 'staff',
    // SMS yo'q: ro'yxat xabarga sig'maydi, tafsilot AI yordamchida.
    channels: [
      NotificationChannel.IN_APP,
      NotificationChannel.PUSH,
      NotificationChannel.TELEGRAM,
    ],
    examples: [
      {
        id: 'business_health_daily',
        text: 'Ertalabki biznes tahlili: topilgan muammolar ro‘yxati',
        who: 'Korxona rahbari va menejer',
        when: 'Har kuni ertalab, eslatmalar soatida — faqat muammo topilgan kuni',
      },
      {
        id: 'business_health_weekly',
        text: 'Haftalik biznes xulosasi: o‘tgan hafta raqamlari, ochiq muammolar va tavsiya',
        who: 'Korxona rahbari va menejer',
        when: 'Har dushanba, eslatmalar soatida — o‘tgan hafta ish bo‘lgan bo‘lsa',
      },
    ],
  },
  {
    key: 'assistant_watch',
    audience: 'staff',
    // SMS yo'q: bu xodimning o'z ilovadagi iltimosi.
    channels: [
      NotificationChannel.IN_APP,
      NotificationChannel.PUSH,
      NotificationChannel.TELEGRAM,
    ],
    examples: [
      {
        id: 'assistant_watch_stays',
        text: 'Kuzatilayotgan buyurtma hali ham o‘sha holatda',
        who: 'Kuzatuvni so‘ragan xodimning o‘zi',
        when: 'AI yordamchiga «#151 30 daqiqa shu holatda tursa xabar ber» deyilgan va vaqt o‘tib holat o‘zgarmagan bo‘lsa',
      },
      {
        id: 'assistant_watch_changed',
        text: 'Kuzatilayotgan buyurtmaning holati o‘zgardi',
        who: 'Kuzatuvni so‘ragan xodimning o‘zi',
        when: 'AI yordamchiga «#151 holati o‘zgarsa xabar ber» deyilgan bo‘lsa (7 kungacha)',
      },
      {
        id: 'assistant_watch_paid',
        text: 'Kuzatilayotgan buyurtma to‘liq to‘landi',
        who: 'Kuzatuvni so‘ragan xodimning o‘zi',
        when: 'AI yordamchiga «№ 151 to‘lansa ayt» deyilgan bo‘lsa (60 kungacha)',
      },
      {
        id: 'assistant_reminder',
        text: 'Shaxsiy eslatma',
        who: 'Eslatmani qo‘ygan xodimning o‘zi',
        when: 'AI yordamchiga «menga soat 15:00 da eslat: …» deyilgan va vaqti kelganda',
      },
      {
        id: 'assistant_staff_message',
        text: 'Hamkasbdan ichki xabar',
        who: 'Xabar yo‘llangan xodim',
        when: 'Ofis xodimi AI yordamchi orqali «Umidga xabar yubor: …» deb tasdiqlaganda',
      },
      {
        id: 'assistant_metric_watch',
        text: 'Ko‘rsatkich chegaradan o‘tdi',
        who: 'Kuzatuvni qo‘ygan rahbar yoki menejer',
        when: 'AI yordamchiga «bugungi tushum 1 mln dan kam bo‘lsa ayt» deyilgan va shart bajarilganda',
      },
    ],
  },
  {
    key: 'subscription',
    audience: 'staff',
    // SMS yo'q: obuna xabari korxona rahbariga, u tizim/Telegramda bo'ladi.
    channels: [NotificationChannel.IN_APP, NotificationChannel.TELEGRAM],
    examples: [
      {
        id: 'sms_balance_low',
        text: 'SMS balansi kam qoldi',
        who: 'Korxona rahbari',
        when: 'SMS’lar balansdan ketayotgan korxonada (tarifdagi tekin SMS tugagan yoki hammasi balansdan) balans 20 000 so‘mdan kam bo‘lganda, kuniga bir marta',
      },
      {
        id: 'sms_quota_near',
        text: 'Tarifdagi tekin SMS’ning 80% ishlatildi',
        who: 'Korxona rahbari',
        when: 'Shu oy tekin SMS qismlarining 80 foizi ketganda, oyiga bir marta',
      },
      {
        id: 'sms_quota_used',
        text: 'Tarifdagi tekin SMS’lar tugadi — endi SMS balansidan',
        who: 'Korxona rahbari',
        when: 'Shu oy tekin SMS qismlari tugaganda, oyiga bir marta',
      },
      {
        id: 'sms_balance_empty',
        text: 'SMS balansi tugadi — SMS’lar ketmayapti',
        who: 'Korxona rahbari',
        when: 'Balans yetmagani uchun SMS ketmaganda, kuniga bir marta',
      },
      {
        id: 'promo_sms_stopped',
        text: 'SMS xabarnoma yuborilmadi',
        who: 'Xabarnoma yuborish huquqi borlar',
        when: 'Rejalashtirilgan xabarnoma vaqti kelganda boshlanmasa (balans yetmadi, rozi mijoz qolmadi va h.k.)',
      },
      {
        id: 'subscription_expiring',
        text: 'Obuna muddati tugayapti (7, 3 va 1 kun qolganda)',
        who: 'Korxona rahbari',
        when: 'Obuna tugashiga 7, 3 va 1 kun qolganda',
      },
      {
        id: 'subscription_expired',
        text: "Obuna muddati tugadi — tizim faqat ko'rish rejimida",
        who: 'Korxona rahbari',
        when: 'Muddat va imtiyozli muhlat tugaganda',
      },
      {
        id: 'subscription_renewed',
        text: 'Obuna uzaytirildi (yangi muddat bilan)',
        who: 'Korxona rahbari',
        when: "Platforma to'lovni qayd etib muddatni uzaytirganda",
      },
      {
        id: 'subscription_suspended',
        text: "Obuna to'xtatildi",
        who: 'Korxona rahbari',
        when: "Platforma obunani qo'lda to'xtatganda",
      },
      {
        id: 'subscription_resumed',
        text: "Obuna tiklandi — tizim to'liq ishlaydi",
        who: 'Korxona rahbari',
        when: "Platforma to'xtatilgan obunani tiklaganda",
      },
      {
        id: 'subscription_cancelled',
        text: 'Obuna bekor qilindi — kirish yopildi',
        who: 'Korxona rahbari',
        when: 'Platforma shartnomani bekor qilganda',
      },
      {
        id: 'subscription_payment_cancelled',
        text: 'Obuna to‘lovi bekor qilindi — muddat qaytariladi',
        who: 'Korxona rahbari',
        when: 'Platforma qabul qilingan to‘lov yozuvini bekor qilganda',
      },
      {
        id: 'ai_budget_warning',
        text: 'AI hisobining 80% ishlatildi',
        who: 'Korxona rahbari',
        when: 'Shu oydagi AI hisobi 80% ga yetganda (oyiga bir marta)',
      },
      {
        id: 'ai_budget_exhausted',
        text: 'Shu oydagi AI hisobi tugadi — xodimlar AI’dan foydalana olmaydi',
        who: 'Korxona rahbari',
        when: 'Shu oydagi AI hisobi to‘liq ishlatilganda (oyiga bir marta)',
      },
      {
        id: 'ai_own_key_failed',
        text: 'O‘z AI kalitingiz ishlamayapti — kalit, limit yoki model',
        who: 'Korxona rahbari',
        when: 'Korxonaning o‘z AI kaliti provayderda rad etilganda (sabab bo‘yicha kuniga bir marta)',
      },
    ],
  },
  {
    key: 'customer_ready',
    audience: 'customer',
    channels: CUSTOMER_CHANNELS,
    examples: [
      {
        id: 'customer_order_ready',
        text: 'Buyurtmangiz tayyor — buyumlar soni va to‘lanadigan summa',
        who: 'Mijoz (SMS/Telegram)',
        when: 'Barcha buyumlar qadoqlanganda',
      },
      {
        id: 'customer_order_closed',
        text: 'Buyurtmangiz yakunlandi — jami, to‘langan, qarz va to‘lash muddati',
        who: 'Mijoz (SMS/Telegram)',
        when: "Buyurtma to'liq yopilganda",
      },
      {
        id: 'customer_storage_prior',
        text: 'Buyurtmangizni ertaga olib ketishingiz mumkin',
        who: 'Mijoz (SMS/Telegram)',
        when: 'O‘zi olib ketadigan mijozga: kelishilgan sanadan bir kun oldin',
      },
      {
        id: 'customer_storage_today',
        text: 'Buyurtmangizni bugun olib ketishingiz mumkin',
        who: 'Mijoz (SMS/Telegram)',
        when: 'O‘zi olib ketadigan mijozga: kelishilgan kuni',
      },
    ],
  },
  {
    key: 'customer_debt',
    audience: 'customer',
    channels: CUSTOMER_CHANNELS,
    examples: [
      {
        id: 'customer_debt_prior',
        text: "Qarz to'lash muddatingiz ertaga tugaydi",
        who: 'Mijoz (SMS/Telegram)',
        when: 'Qarz muddatidan bir kun oldin',
      },
      {
        id: 'customer_debt_today',
        text: "Bugun qarzni to'lash muddati",
        who: 'Mijoz (SMS/Telegram)',
        when: 'Qarz muddati kelgan kuni',
      },
    ],
  },
  {
    key: 'customer_status',
    audience: 'customer',
    channels: CUSTOMER_CHANNELS,
    examples: [
      {
        id: 'customer_order_cancelled',
        text: 'Buyurtmangiz bekor qilindi',
        who: 'Mijoz (SMS/Telegram)',
        when: 'Buyurtma bekor qilinganda (xato kiritilgan buyurtmada — yo‘q)',
      },
      {
        id: 'customer_paid',
        text: 'To‘lov qabul qilindi — Click, avans yoki qarz to‘lovi summasi',
        who: 'Mijoz (SMS/Telegram)',
        when: 'Mijoz Click orqali to‘laganda, xodim mijozdan avans olganda (yoki avans summasi o‘zgarganda) va qarz to‘lovi qabul qilinganda',
      },
      {
        id: 'customer_refund',
        text: 'To‘lov qaytarildi — qaytarilgan summa',
        who: 'Mijoz (SMS/Telegram)',
        when: 'Kassir to‘lovni qaytarganda',
      },
    ],
  },
];

// In-app bildirishnoma `type` qiymatini mavzuga bog'laydi.
// Yangi tur qo'shilsa shu yerga qo'shiladi; topilmasa — 'new_order' emas, xavfsizlik uchun
// har doim ko'rsatiladigan fallback (pastdagi resolver default=true beradi).
export const TOPIC_BY_TYPE: Record<string, NotificationTopicKey> = {
  order_cancelled: 'new_order',
  logistics_mode_changed: 'pickup',
  // Kalit — HODISA turi (`event.activityType`), xabar kaliti emas.
  delivery_pool_open: 'delivery',
  // Taqsimlash (to'g'ridan-to'g'ri yetkaziladi, hodisa emas).
  driver_return_request: 'driver_transfer',
  order_transfer_request: 'driver_transfer',
  order_transfer_answered: 'driver_transfer',
  order_item_lost: 'item_removed',
  order_item_not_arrived: 'item_removed',
  order_item_extra_arrived: 'item_removed',
  order_item_found: 'item_removed',
  order_item_cancelled: 'item_removed',
  loss_case_resolved: 'losses',
  loss_case_reopened: 'losses',
  // Scheduler turi (hodisa emas) — kechikkan tergov eslatmasi.
  loss_case_overdue: 'losses',
  // Scheduler turi (hodisa emas) — oyni avtomatik muhrlash.
  payroll_closed_auto: 'payroll',
  // To'g'ridan-to'g'ri yetkaziladi (hodisa emas) — tarif o'zgarishi.
  pay_rate_changed: 'payroll',
  rewash_charged: 'payroll',
  rewash_rule_changed: 'payroll',
  rewash_rule_cancelled: 'payroll',
  pay_rate_cancelled: 'payroll',
  pay_base_changed: 'payroll',
  // Rag'bat qoidalari (to'g'ridan-to'g'ri yetkaziladi, hodisa emas).
  incentive_rule_created: 'payroll',
  incentive_rule_changed: 'payroll',
  incentive_rule_paused: 'payroll',
  incentive_rule_resumed: 'payroll',
  incentive_rule_cancelled: 'payroll',
  incentive_team_reached: 'payroll',
  incentive_goal_reached: 'payroll',
  incentive_awarded: 'payroll',
  incentive_missed: 'payroll',
  incentive_cancelled: 'payroll',
  order_created: 'new_order',
  order_claimed: 'new_order',
  express_waiting: 'new_order',
  urgent_waiting: 'new_order',
  order_marked_urgent: 'new_order',
  order_urgent_cleared: 'new_order',
  order_type_changed: 'new_order',
  promise_recalculated: 'new_order',
  express_stuck_wash: 'new_order',
  express_stuck_pack: 'new_order',
  express_stuck_ready: 'new_order',
  urgent_stuck_wash: 'new_order',
  urgent_stuck_pack: 'new_order',
  urgent_stuck_ready: 'new_order',
  logistics_unassigned_overdue: 'logistics',
  logistics_absent_holds: 'logistics',
  logistics_vehicle_broken: 'logistics',
  logistics_vehicle_rescue: 'logistics',
  logistics_vehicle_unsafe: 'logistics',
  logistics_driver_overdue: 'logistics',
  logistics_stuck_en_route: 'logistics',
  logistics_stuck_in_van: 'logistics',
  logistics_stuck_handover: 'logistics',
  logistics_signal_lost: 'logistics',
  logistics_missing_coords: 'logistics',
  logistics_pause_overrun: 'logistics',
  logistics_visit_mismatch: 'logistics',
  logistics_visit_failed: 'logistics',
  logistics_driver_shortage: 'logistics',
  logistics_drivers_called: 'logistics',
  off_hours_order_open: 'logistics',
  off_hours_order_unclaimed: 'logistics',

  pickup_driver_assigned: 'pickup',
  pickup_reminder: 'pickup',

  on_site_washer_assigned: 'on_site',
  on_site_reminder: 'on_site',
  on_site_rewash_requested: 'on_site',
  on_site_completed: 'on_site',

  intake_pending: 'intake',
  customer_dropoff_waiting: 'intake',

  pickup_items_recorded: 'wash_queue',
  order_items_added: 'wash_queue',
  item_rewash: 'wash_queue',
  washer_join_requested: 'wash_queue',
  washer_removed: 'wash_queue',
  packager_removed: 'packaging',
  washer_joined: 'wash_queue',

  item_washed: 'packaging',
  item_work_ready: 'packaging',
  item_works_done: 'packaging',
  item_work: 'packaging',
  packager_join_requested: 'packaging',
  packager_joined: 'packaging',

  order_packaged: 'order_ready',

  delivery_driver_assigned: 'delivery',
  delivery_rescheduled: 'delivery',
  pickup_rescheduled: 'delivery',
  on_site_rescheduled: 'delivery',
  delivery_reminder: 'delivery',
  delivery_completed: 'delivery',
  returned_from_delivery: 'delivery',
  returned_for_rewash: 'delivery',
  dispatch_staff_handed: 'delivery',
  dispatch_driver_received: 'delivery',
  dispatch_confirmed: 'delivery',
  dispatch_undone: 'delivery',

  payment_received: 'payments',
  order_closed: 'payments',
  payment_collected_by_driver: 'payments',
  payment_collected_by_on_site_washer: 'payments',
  payment_handover_confirmed: 'payments',
  payment_handover_rejected: 'payments',
  debt_repaid: 'payments',
  amount_waived: 'payments',
  waiver_requested: 'payments',
  waiver_approved: 'payments',
  waiver_rejected: 'payments',
  payroll_penalty_recorded: 'payments',
  payroll_bonus_recorded: 'payments',
  payroll_penalty_deleted: 'payments',
  payroll_bonus_deleted: 'payments',
  self_payout_requested: 'payments',
  self_payout_approved: 'payments',
  self_payout_rejected: 'payments',
  pay_given: 'payments',
  pay_not_received: 'payments',
  pay_receipt_decided: 'payments',
  cash_handed_over: 'payments',
  cash_handover_short: 'payments',
  cash_handover_disputed: 'payments',
  cash_handover_decided: 'payments',

  storage_requested: 'warehouse',
  storage_confirmed: 'warehouse',
  storage_retrieval_prior: 'warehouse',
  storage_retrieval_today: 'warehouse',

  promise_deadline_prior: 'promise',
  promise_deadline_today: 'promise',
  promise_deadline_overdue: 'promise',
  workshop_start_today: 'promise',
  workshop_start_late: 'promise',

  followup_reminder: 'followup',
  bot_order_request: 'followup',
  instagram_request: 'followup',
  instagram_message: 'followup',
  telegram_message: 'followup',
  order_request_assigned: 'followup',
  instagram_ai_handoff: 'followup',
  bot_ai_handoff: 'followup',
  order_request_callback: 'followup',
  missed_call_request: 'followup',
  order_request_slow: 'followup',
  order_request_soon: 'followup',
  order_request_owed: 'followup',
  order_request_late: 'followup',
  order_request_taken: 'followup',
  order_request_silent: 'followup',
  ai_lead_started: 'followup',
  operator_day_start: 'followup',

  quality_call_reminder: 'quality',
  quality_complaint: 'quality',
  quality_complaint_overdue: 'quality',
  customer_rating_low: 'quality',
  own_order_rating_low: 'quality',
  customer_gift_given: 'quality',

  debt_reminder: 'debt',

  expense_pending: 'expense',
  expense_cash_ack: 'expense',
  attendance_late: 'attendance',
  attendance_early_leave: 'attendance',
  attendance_absent: 'attendance',
  attendance_review_pending: 'attendance',
  attendance_face_rejected: 'attendance',
  attendance_reminder: 'attendance',
  attendance_checkout_reminder: 'attendance',
  attendance_changed: 'attendance',
  attendance_leave_set: 'attendance',
  attendance_leave_changed: 'attendance',
  attendance_leave_cancelled: 'attendance',
  attendance_leave_return: 'attendance',
  vehicle_power_cut: 'vehicles',
  vehicle_offline: 'vehicles',
  vehicle_overspeed: 'vehicles',
  vehicle_after_hours: 'vehicles',
  vehicle_not_returned: 'vehicles',
  vehicle_handover_request: 'vehicles',
  vehicle_handover_decided: 'vehicles',
  vehicle_assigned: 'vehicles',
  vehicle_taken: 'vehicles',
  vehicle_rescue_coming: 'vehicles',
  vehicle_rescue_done: 'vehicles',
  vehicle_rescue_cancelled: 'vehicles',
  vehicle_unsafe_stop: 'vehicles',
  vehicle_unsafe_return: 'vehicles',
  vehicle_driver_conflict: 'vehicles',
  vehicle_released_away: 'vehicles',
  vehicle_engine_stopped: 'vehicles',
  vehicle_engine_resumed: 'vehicles',
  money_transfer_pending: 'cashbox',
  money_transfer_confirmed: 'cashbox',
  money_transfer_rejected: 'cashbox',
  money_transfer_cancelled: 'cashbox',
  cash_close_shortage: 'cashbox',
  cash_close_surplus: 'cashbox',
  expense_approved: 'expense',
  expense_rejected: 'expense',

  security_first_login: 'security',
  security_new_device: 'security',
  security_login_bruteforce: 'security',
  security_face_rejected: 'security',

  rules_updated: 'rules',

  business_health_daily: 'business_health',
  business_health_weekly: 'business_health',
  assistant_watch: 'assistant_watch',
  assistant_reminder: 'assistant_watch',
  assistant_staff_message: 'assistant_watch',
  assistant_metric_watch: 'assistant_watch',

  subscription_expiring: 'subscription',
  sms_balance_low: 'subscription',
  sms_balance_empty: 'subscription',
  sms_quota_near: 'subscription',
  sms_quota_used: 'subscription',
  promo_sms_stopped: 'subscription',
  // Faqat super adminga (Eskiz hisobi) — korxona sahifasida namuna yo'q.
  eskiz_balance_low: 'subscription',
  subscription_expired: 'subscription',
  subscription_renewed: 'subscription',
  subscription_suspended: 'subscription',
  subscription_resumed: 'subscription',
  subscription_cancelled: 'subscription',
  subscription_payment_cancelled: 'subscription',
  ai_budget_warning: 'subscription',
  ai_budget_exhausted: 'subscription',
  ai_own_key_failed: 'subscription',
  ai_platform_key_failed: 'subscription',
};

export function topicForType(type: string): NotificationTopicKey | null {
  return TOPIC_BY_TYPE[type] ?? null;
}
