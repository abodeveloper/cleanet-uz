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
// Kassirning kassasi bitta; karta esa bir odamda bir nechta bo'lishi mumkin.
@Index('UQ_money_places_user', ['companyId', 'userId'], {
  unique: true,
  where: `"user_id" IS NOT NULL AND "kind" = 'cash_drawer'`,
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

  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt: Date | null;
}
