import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { MoneyPlaceKind } from '../common/enums';
import { User } from './user.entity';

/**
 * Pul joyi — kassir kassasi, umumiy «Asosiy kassa», rahbar kassasi, bank.
 *
 * Qo'lda yaratilmaydi: kerak bo'lganda `MoneyPlacesService` o'zi ochadi
 * (kassir birinchi marta naqd qabul qilganda — uning kassasi). Shu sababli
 * korxona sozlashi shart emas va eski korxonalar ham darhol ishlaydi.
 *
 * Balans bu jadvalda SAQLANMAYDI — u daftardan (`ledger_entries.place_id`)
 * hisoblanadi, aks holda ikki manba ajralib ketardi.
 */
@Entity('money_places')
@Index('IDX_money_places_company_kind', ['companyId', 'kind'])
// Bir xodim faqat BITTA ochiq kassaga mas'ul (arxivlangani hisobga
// kirmaydi); karta esa bir odamda bir nechta bo'lishi mumkin.
@Index('UQ_money_places_user', ['companyId', 'userId'], {
  unique: true,
  where: `"user_id" IS NOT NULL AND "kind" = 'cash_drawer' AND "archived_at" IS NULL`,
})
// Rahbar kassasi ODAM bo'yicha: har rahbarda bittadan (ikkita rahbar bitta
// cho'ntakni ulashmaydi).
@Index('UQ_money_places_owner', ['companyId', 'userId'], {
  unique: true,
  where: `"user_id" IS NOT NULL AND "kind" = 'owner_cash' AND "archived_at" IS NULL`,
})
export class MoneyPlace extends BaseTenantEntity {
  @Column({
    type: 'enum',
    enum: MoneyPlaceKind,
    enumName: 'money_place_kind_enum',
  })
  kind: MoneyPlaceKind;

  /**
   * Nomi — faqat KARTADA («Humo •1234»). Kassalar nomi turi va egasidan
   * chiqadi va tarjima qilinadi, shuning uchun ularda saqlanmaydi.
   */
  @Column({ type: 'varchar', length: 80, nullable: true })
  name: string | null;

  /**
   * Kassir kassasining egasi yoki kartaning egasi (kimning qo'lida).
   * Umumiy kassa, rahbar kassasi va bankda null.
   */
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  /**
   * Boshlang'ich qoldiq — korxona tizimni ishlata boshlaganda shu joyda
   * ALLAQACHON bo'lgan pul. Kiritilmasa birinchi kun yopishda mavjud pul
   * «ortiqcha» bo'lib yozilar, oylik esa kassani manfiyga tushirardi.
   * Daftarga `opening` yozuvi bilan tushadi (`ref_type = money_place`).
   */
  @Column({ name: 'opening_balance', type: 'decimal', precision: 14, scale: 2, default: 0 })
  openingBalance: string;

  @Column({ name: 'opening_at', type: 'timestamptz', nullable: true })
  openingAt: Date | null;

  /**
   * Rahbar boshlang'ich pulni KIRITGAN payt — 0 so'm bo'lsa ham.
   * `opening_at` 0 da bo'sh qoladi (daftarga yozuv tushmaydi), shuning
   * uchun «kassa bo'sh edi» ni «hali kiritilmagan» dan faqat shu ustun
   * ajratadi (ishga tayyorlik ro'yxati — `company-readiness.ts`).
   */
  @Column({ name: 'opening_confirmed_at', type: 'timestamptz', nullable: true })
  openingConfirmedAt: Date | null;

  @Column({ name: 'opening_by_id', type: 'uuid', nullable: true })
  openingById: string | null;

  /**
   * Kassa allaqachon sanab yopilgandan KEYIN kiritilgan boshlang'ich pul
   * izohlaydigan yopish — kassaning BIRINCHI sanog'i (34-holat). Sanoq bu
   * pulni ko'rgan, shuning uchun `opening_close_amount` qismi naqdga emas,
   * o'sha kunning farqiga yoziladi. Kun qayta ochilsa tozalanadi.
   */
  @Column({ name: 'opening_close_id', type: 'uuid', nullable: true })
  openingCloseId: string | null;

  /** `opening_balance` ning naqdga TUSHMAGAN qismi (kamaytirilgan bo'lsa manfiy). */
  @Column({ name: 'opening_close_amount', type: 'decimal', precision: 14, scale: 2, default: 0 })
  openingCloseAmount: string;

  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  /**
   * Faqat RAHBAR KASSASIDA: «bu pul sexdagi qutidami?» degan bir martalik
   * savolga javob berilgan payt (`MoneyPlacesService.ownerMoveHint`).
   * Bo'sh — hali so'ralmagan yoki javob berilmagan.
   */
  @Column({ name: 'move_hint_resolved_at', type: 'timestamptz', nullable: true })
  moveHintResolvedAt: Date | null;
}
