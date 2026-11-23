import { Repository } from 'typeorm';
import { Customer } from '../../entities/customer.entity';
import {
  CustomerLocationSource,
  CustomerLocationUpdate,
} from '../../entities/customer-location-update.entity';
import { uzPhoneLocalDigits } from './telegram.types';

/**
 * Mijozni telefon bo'yicha topadi — format farqlaridan qat'i nazar
 * (+998901234567, +998 90 123 45 67, 901234567 — bir xil). Har doim BITTA
 * korxona ichida: bitta odam bir necha korxonaning mijozi bo'lishi tabiiy.
 */
export function findCustomersByPhone(
  repo: Repository<Customer>,
  phoneOrRaw: string,
  companyId: string,
): Promise<Customer[]> {
  const local = uzPhoneLocalDigits(phoneOrRaw);
  if (!local) return Promise.resolve([]);
  // Ustun nomlari DB sifatida quote qilinadi — TypeORM property deb parse
  // qilmasin («reading 'databaseName'» xatosi).
  return repo
    .createQueryBuilder('c')
    .leftJoinAndSelect('c.company', 'company')
    .where('c.companyId = :companyId', { companyId })
    .andWhere(
      `(RIGHT(regexp_replace(COALESCE("c"."phone_number", ''), '\\D', '', 'g'), 9) = :local
        OR (
          "c"."phone_number2" IS NOT NULL
          AND RIGHT(regexp_replace("c"."phone_number2", '\\D', '', 'g'), 9) = :local
        ))`,
      { local },
    )
    .orderBy('c.createdAt', 'DESC')
    .take(20)
    .getMany();
}

/**
 * Telegram tasdiqlagan raqam qaysi KARTAGA ulanadi. `findCustomersByPhone`
 * qo'shimcha raqamni ham topadi — mijoz esa qo'shimcha raqamni o'zi yozadi
 * (Kabinet «Profil»): A kartasiga B ning raqami yozilsa, B «Kirish» ni bosib
 * A ning buyurtma, manzil va qarzini ko'rardi, A esa jimgina uzilardi. Qoida:
 * - ASOSIY raqam mos kelsa — doim o'sha karta (raqam egasi);
 * - faqat QO'SHIMCHA raqam mos kelsa — faqat Telegram hali ULANMAGAN (yoki shu
 *   chatning o'zi ulangan) kartaga. Ulangan Telegram hech qachon o'chirilmaydi.
 * Mos karta bo'lmasa — `null` (yangi odam yo'li).
 */
export function pickCustomerToLink(
  candidates: Customer[],
  phone: string,
  chatId: string,
): Customer | null {
  const local = uzPhoneLocalDigits(phone);
  if (!local) return null;
  const primary = candidates.find((c) => uzPhoneLocalDigits(c.phoneNumber ?? '') === local);
  if (primary) return primary;
  return candidates.find((c) => !c.telegramChatId || c.telegramChatId === chatId) ?? null;
}

/** Mijoz joylashuvini yozadi va kim/qayerdan yozganini jurnalga qo'shadi. */
export async function recordCustomerLocation(
  customers: Repository<Customer>,
  audit: Repository<CustomerLocationUpdate>,
  customer: Customer,
  lat: number,
  lng: number,
  source: CustomerLocationSource,
  actorUserId: string | null,
  /** Xodim boti: maydon xodimi (haydovchi, joyida yuvuvchi) yubordi. */
  opts: { fieldActor?: boolean } = {},
): Promise<void> {
  customer.locationLat = lat.toFixed(7);
  customer.locationLng = lng.toFixed(7);
  /*
   * Manba — KIM yuborganiga qarab (`pin-source.util.ts`). Faqat mijozning
   * o'zi yuborgani `customer`. Xodim botidan kelgani web bilan BIR qoida:
   * maydon xodimi — `field` va tasdiqlanmagan (o'zi turgan joyni yuborib,
   * tashrifni o'zi isbotlamasin), ofis xodimi — `map`.
   */
  if (source === CustomerLocationSource.TELEGRAM_CUSTOMER) {
    customer.locationUnverifiedById = null;
    customer.locationSource = 'customer';
  } else if (opts.fieldActor) {
    customer.locationUnverifiedById = actorUserId;
    customer.locationSource = 'field';
  } else {
    customer.locationUnverifiedById = null;
    customer.locationSource = 'map';
  }
  await customers.save(customer);
  await audit.save(
    audit.create({
      companyId: customer.companyId,
      customerId: customer.id,
      locationLat: lat.toFixed(7),
      locationLng: lng.toFixed(7),
      source,
      actorUserId,
    }),
  );
}
