import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { CustomerSegment, CustomerSource } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Company } from './company.entity';
import { Order } from './order.entity';

@Entity('customers')
@Index(['companyId', 'phoneNumber'], { unique: true })
@Index('UQ_customers_company_referral_code', ['companyId', 'referralCode'], {
  unique: true,
  where: '"referral_code" IS NOT NULL',
})
export class Customer extends BaseTenantEntity {
  @Column({ name: 'full_name', length: 255 })
  fullName: string;

  @Column({ name: 'phone_number', length: 20 })
  phoneNumber: string;

  /**
   * Ismi hali ma'lum emas — javobsiz qo'ng'iroqdan saqlangan odam, ism o'rnida
   * raqam turadi. Buyurtma ochishdan oldin haqiqiy ism kiritiladi; ism
   * tahrirlansa belgi o'zi tushadi.
   */
  /**
   * Tug'ilgan kun — mijoz Kabinetda O'ZI, bir marta kiritadi (bonus sovg'asi).
   * O'zgartirib bo'lmaydi: aks holda har oy «tug'ilgan kun» bo'lardi.
   */
  @Column({ name: 'birth_date', type: 'date', nullable: true })
  birthDate: string | null;

  @Column({ name: 'birth_date_set_at', type: 'timestamptz', nullable: true })
  birthDateSetAt: Date | null;

  @Column({ name: 'name_unknown', type: 'boolean', default: false })
  nameUnknown: boolean;

  @Column({
    name: 'phone_number2',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  phoneNumber2: string | null;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  /**
   * Mo‘ljal — qavat, eshik, yorug‘lik, do‘kon yonida…
   * Navigatsiya emas, haydovchi topishi uchun qo‘shimcha.
   */
  @Column({
    name: 'address_details',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  addressDetails: string | null;

  /** Mijoz profili — faqat xodim tanlaydi; bo'sh = tanlanmagan (2026-12-24). */
  @Column({
    type: 'enum',
    enum: CustomerSegment,
    nullable: true,
  })
  segment: CustomerSegment | null;

  @Column({
    type: 'enum',
    enum: CustomerSource,
    default: CustomerSource.MANUAL,
  })
  source: CustomerSource;

  @Column({ name: 'source_note', type: 'varchar', length: 255, nullable: true })
  sourceNote: string | null;

  /**
   * «Qayerdan bildi» haqiqatan SO'RALGAN payt (operator formasi). Bo'sh —
   * manba eski standart («Instagram») bilan yozilgan bo'lishi mumkin va
   * hisobotda «ishonchsiz» sanaladi (reklamaga bog'langani bundan mustasno).
   */
  @Column({ name: 'source_asked_at', type: 'timestamptz', nullable: true })
  sourceAskedAt: Date | null;

  /** Odamni BIRINCHI olib kelgan reklama (keyin o'zgarmaydi). */
  @Column({ name: 'campaign_id', type: 'uuid', nullable: true })
  campaignId: string | null;

  @Column({
    name: 'location_lat',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  locationLat: string | null;

  @Column({
    name: 'location_lng',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  locationLng: string | null;

  /** Kartadagi nuqtani haydovchi qo'ygan — tasdiqlanmagan (`Order.servicePinUnverifiedById` kabi). */
  @Column({ name: 'location_unverified_by_id', type: 'uuid', nullable: true })
  locationUnverifiedById: string | null;

  /** Nuqta manbasi (`pin-source.util.ts`); `search` — taxminiy, `null` — eski nuqta. */
  @Column({ name: 'location_source', type: 'varchar', length: 16, nullable: true })
  locationSource: string | null;

  @Column({
    name: 'debt_balance',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  debtBalance: string;

  /** Mijoz qarzni qaytarishga va'da qilgan sana (ixtiyoriy). */
  @Column({ name: 'debt_due_at', type: 'timestamptz', nullable: true })
  debtDueAt: Date | null;

  /** Telegram bot chat_id (platforma botiga bog'langanda). */
  @Column({
    name: 'telegram_chat_id',
    type: 'varchar',
    length: 64,
    nullable: true,
    unique: true,
  })
  telegramChatId: string | null;

  /**
   * «Do'st tavsiyasi» havolasidagi kod (`/start r_<kod>`). Birinchi so'ralganda
   * yaratiladi (`ReferralsService.codeFor`). Telefon havolaga qo'yilmaydi —
   * havola begonaga uzatilsa ham raqam chiqib ketmasin.
   */
  @Column({ name: 'referral_code', type: 'varchar', length: 12, nullable: true })
  referralCode: string | null;

  /** Telegram @username (ixtiyoriy; foydalanuvchi o‘zgartirishi mumkin). */
  @Column({
    name: 'telegram_username',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  telegramUsername: string | null;

  /** Bog‘lashda ulashilgan telefon (kontakt / yozilgan raqam). */
  @Column({
    name: 'telegram_linked_phone',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  telegramLinkedPhone: string | null;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  /** Muammoli mijoz — ehtiyotkorlik bilan ishlash belgisi (buyurtmani bloklamaydi). */
  @Column({ name: 'is_blacklisted', default: false })
  isBlacklisted: boolean;

  /**
   * Mijoz SMS olishdan voz kechgan — unga hech qanday SMS ketmaydi
   * (Eskiz shartnomasi 2.6, 4.1.3; `docs/agents/eskiz-sms-rules.md`).
   */
  @Column({ name: 'sms_opt_out', type: 'boolean', default: false })
  smsOptOut: boolean;

  /**
   * Mijoz botda «Bunday xabarlar kerak emas» dedi — e'lonlar (aksiya,
   * yangilik) botga yuborilmaydi. Buyurtma xabarlari kelaveradi.
   */
  @Column({ name: 'promo_opt_out_at', type: 'timestamptz', nullable: true })
  promoOptOutAt: Date | null;

  /**
   * Aksiya/yangilik SMS'iga ALOHIDA rozilik (buyurtma berish rozilik emas —
   * Eskiz shartnomasi 2.2, 4.1.8). Raqamga tegishli: asosiy raqam almashsa
   * yoki mijoz SMS'dan voz kechsa tozalanadi. Qoida — `promo-sms-rules.ts`.
   */
  @Column({ name: 'promo_sms_consent_at', type: 'timestamptz', nullable: true })
  promoSmsConsentAt: Date | null;

  /** `kabinet` / `bot` — mijozning o'zi; `staff` — xodim mijoz aytganini yozdi. */
  @Column({ name: 'promo_sms_consent_source', type: 'varchar', length: 16, nullable: true })
  promoSmsConsentSource: string | null;

  /** Xodim yozgan bo'lsa — kim (Kabinetda bo'sh). */
  @Column({ name: 'promo_sms_consent_by_id', type: 'uuid', nullable: true })
  promoSmsConsentById: string | null;

  /** Botda rozilik so'ralgan payt — BIR MARTA so'raladi («Yo'q» ham javob). */
  @Column({ name: 'promo_sms_asked_at', type: 'timestamptz', nullable: true })
  promoSmsAskedAt: Date | null;

  /**
   * Shaxsiy ma'lumotlarni yig'ish va qayta ishlashga rozilik — Kabinetda
   * mijozning O'ZI beradi (xodim yozolmaydi). Raqamga emas, ODAMGA tegishli:
   * raqam almashsa saqlanadi. Qoida — `customer-app/privacy-consent.ts`.
   */
  @Column({ name: 'pd_consent_at', type: 'timestamptz', nullable: true })
  pdConsentAt: Date | null;

  /** Qaysi siyosat versiyasiga rozi — matn o'zgarsa qayta so'raladi. */
  @Column({ name: 'pd_consent_version', type: 'smallint', nullable: true })
  pdConsentVersion: number | null;

  /** `telegram` | `web` — rozilik qayerda berilgani. */
  @Column({ name: 'pd_consent_channel', type: 'varchar', length: 16, nullable: true })
  pdConsentChannel: string | null;

  @ManyToOne(() => Company, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'company_id' })
  company: Company;

  @OneToMany(() => Order, (order) => order.customer)
  orders: Order[];
}
