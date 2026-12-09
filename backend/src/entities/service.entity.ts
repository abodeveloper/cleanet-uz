import { Column, Entity, Index, OneToMany } from 'typeorm';
import { ServiceFulfillmentScope, ServiceUnitType } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { OrderItem } from './order-item.entity';
import type { ServiceAddon } from '../common/utils/service-addons.util';
import type { ServiceTranslations } from '../common/settings/service-catalog';

@Entity('services')
@Index('UQ_services_company_name_live', ['companyId', 'name'], {
  unique: true,
  where: 'archived_at IS NULL',
})
export class Service extends BaseTenantEntity {
  @Column({ length: 255 })
  name: string;

  @Column({ name: 'price_per_unit', type: 'decimal', precision: 12, scale: 2 })
  pricePerUnit: string;

  /**
   * Joyida yuvish narxi — faqat `both` doirasida ma'noli (sex va joyida
   * narx farq qiladi). `NULL` = sex narxi bilan bir xil. Faqat joyida
   * bajariladigan xizmatda narx `pricePerUnit` da turadi.
   * Tanlov BITTA joyda: `catalogUnitPrice` (`order-pricing.util.ts`).
   */
  @Column({
    name: 'on_site_price_per_unit',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  onSitePricePerUnit: string | null;

  /**
   * Tezkor yuvish narxi — faqat SEXDA (joyida yuvishda tur yo'q, o'z narxi
   * bor). `NULL` = standart narx bilan bir xil. Tezkor buyurtmada katalog
   * narxi shu (`catalogUnitPrice`); kelishuv narxi baribir ustun.
   */
  @Column({
    name: 'express_price_per_unit',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  expressPricePerUnit: string | null;

  @Column({ name: 'unit_type', type: 'enum', enum: ServiceUnitType })
  unitType: ServiceUnitType;

  /**
   * Qaysi bajarish turida tanlanadi: faqat sex, faqat joyida yoki ikkalasi.
   * Default `both` — eski katalog ochiq qoladi.
   */
  @Column({
    name: 'fulfillment_scope',
    type: 'enum',
    enum: ServiceFulfillmentScope,
    default: ServiceFulfillmentScope.BOTH,
  })
  fulfillmentScope: ServiceFulfillmentScope;

  /**
   * Shu xizmat uchun yuvuvchiga to'lanadi (birligi xizmatning unitType'i:
   * so'm/m², so'm/dona yoki so'm/kg). 0 — kompaniya/xodim umumiy tarifi ishlatiladi.
   */
  @Column({
    name: 'washer_rate',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  washerRate: string;

  /** Shu xizmat uchun qadoqlovchiga to'lanadi. 0 — umumiy tarif ishlatiladi. */
  @Column({
    name: 'packager_rate',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  packagerRate: string;

  /**
   * Joyida yuvuvchiga to'lanadi. 0 — washer_rate ga fallback.
   */
  @Column({
    name: 'on_site_washer_rate',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  onSiteWasherRate: string;

  /**
   * Mijozga qisqa tavsif: nima kiradi, qanday yuviladi, qancha quriydi.
   * Mijoz botidagi AI faqat shu matndan aytadi (o'ylab topmasin). Bo'sh —
   * tavsif yo'q.
   */
  @Column({ type: 'text', nullable: true })
  description: string | null;

  /**
   * BUYUM nomi («Gilam») — mijoz ko'radi (Kabinet, chek, yorliq). Xizmat
   * nomi («Gilam yuvish») — narx, hisobot, ish haqi. Bo'sh — taxmin
   * (`serviceItemName`, `common/settings/service-catalog.ts`).
   */
  @Column({ name: 'item_name', type: 'varchar', length: 60, nullable: true })
  itemName: string | null;

  /**
   * Buyumning TURI («2 kishilik», «qalin»). Buyum nomi bir xil xizmatlar
   * mijozga bitta kartada, turi bo'yicha chiqadi. Bo'sh — turi yo'q.
   * O'lchami yoki turi alohida yozilgan bo'lsa shulardan TUZILADI («2 kishilik,
   * qalin») — uchalasini faqat `setVariantParts` yozadi.
   */
  @Column({ name: 'variant_name', type: 'varchar', length: 125, nullable: true })
  variantName: string | null;

  /** O'lchami («2 kishilik»). Ikkala qismi bo'sh — eski yozuv, faqat `variantName`. */
  @Column({ name: 'size_name', type: 'varchar', length: 60, nullable: true })
  sizeName: string | null;

  /** Turi («Qalin»). */
  @Column({ name: 'type_name', type: 'varchar', length: 60, nullable: true })
  typeName: string | null;

  /** Buyum turi — rasm shundan (`SERVICE_ITEM_KINDS`). Bo'sh — nomdan taxmin. */
  @Column({ name: 'item_kind', type: 'varchar', length: 20, nullable: true })
  itemKind: string | null;

  /**
   * Boshqa tillardagi matn (`{ru:{name,itemName,variantName,sizeName,typeName,description}, en:{…}}`).
   * O'zbek kirill va yangi alifbo avtomatik o'giriladi — bu yerda yo'q.
   */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  translations: ServiceTranslations;

  /** Qo'shimcha xizmatlar («Solib berish» +2 000) — faqat sexda. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  addons: ServiceAddon[];

  /**
   * Yuvish bo'limi (`companies.wash_lines`). Kategoriya bo'yicha qo'yiladi;
   * `NULL` — bo'limsiz, hamma xodim ko'radi.
   */
  @Column({ name: 'wash_line_id', type: 'uuid', nullable: true })
  washLineId: string | null;

  /**
   * Odatda qancha vaqtda quriydi (daqiqa). Kategoriya bo'yicha qo'yiladi.
   * Bu CHEKLOV emas — vaqt to'lganda «qurigan bo'lishi mumkin» eslatmasi;
   * qadoqlash to'xtatilmaydi (havo, mavsum farq qiladi — qarorni odam qiladi).
   * `NULL` — eslatma yo'q.
   */
  @Column({ name: 'drying_minutes', type: 'int', nullable: true })
  dryingMinutes: number | null;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  /**
   * Arxiv: buyurtmada ishlatilgan tur «o'chirilsa» shu yoziladi — tarix va
   * hisobot uchun qator qoladi. Arxivdagi DOIM `isActive = false`, shuning
   * uchun faol xizmatni o'qiydigan joylar uni alohida tekshirmaydi.
   */
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  @OneToMany(() => OrderItem, (item) => item.service)
  orderItems: OrderItem[];
}
