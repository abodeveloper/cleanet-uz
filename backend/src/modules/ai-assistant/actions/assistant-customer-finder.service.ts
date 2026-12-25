import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Customer } from '../../../entities/customer.entity';
import { findCustomersByPhone } from '../../telegram-bot/telegram-customer-lookup';
import { uzPhoneLocalDigits } from '../../telegram-bot/telegram.types';
import { foldText } from './action-text.util';
import { fixSpelling, isNamePart } from './name-spelling';
import type { NameToken } from './order-action-rules';

export type FoundCustomer = Pick<
  Customer,
  | 'id'
  | 'fullName'
  | 'phoneNumber'
  | 'isActive'
  | 'isBlacklisted'
  | 'nameUnknown'
  | 'debtBalance'
  | 'address'
>;

export const phoneTail = (phone: string | null | undefined): string =>
  (phone ?? '').replace(/\D/g, '').slice(-4);

/** «Sardor To‘rayev (…5666)» — bir ismli odamlarni ajratish uchun. */
export const customerLabel = (c: FoundCustomer): string =>
  `${c.fullName} (…${phoneTail(c.phoneNumber)})`;

/**
 * Xodim aytgan mijozni BAZADAN topadi — telefon yoki ism bo'yicha. Ilgari
 * model oxirgi 20 mijozdan tanlardi: qolgan hamma mijoz «topilmasdi», ism
 * o'xshasa esa boshqa odam tanlanishi mumkin edi.
 */
@Injectable()
export class AssistantCustomerFinderService {
  constructor(
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
  ) {}

  /** Asosiy raqam egasi ustun; bo'lmasa qo'shimcha raqami mos kelganlar. */
  async byPhone(phone: string, companyId: string): Promise<FoundCustomer[]> {
    const rows = await findCustomersByPhone(this.customers, phone, companyId);
    const local = uzPhoneLocalDigits(phone);
    const primary = rows.filter(
      (c) => uzPhoneLocalDigits(c.phoneNumber ?? '') === local,
    );
    return primary.length ? primary : rows;
  }

  /** Matnda TO'LIQ ismi bilan aytilgan mijozlar («**Gulnora Hasanova**ning …»). */
  async namedIn(text: string, companyId: string): Promise<FoundCustomer[]> {
    const said = foldText(text);
    if (!said) return [];
    const at = (c: FoundCustomer) => said.indexOf(foldText(c.fullName.trim()));
    return (await this.all(companyId))
      .filter((c) => /\s/.test(c.fullName.trim()) && at(c) >= 0)
      .sort((a, b) => at(a) - at(b));
  }

  async byTail(tail: string, companyId: string): Promise<FoundCustomer[]> {
    return (await this.all(companyId)).filter(
      (c) => phoneTail(c.phoneNumber) === tail,
    );
  }

  /**
   * Ism bo'yicha — so'zma-so'z TENG (qisman moslik yo'q: «Ali» — «Alisher»
   * emas). Aytilgan familiya mijozda bo'lmasa — bu boshqa odam.
   */
  async byName(
    tokens: NameToken[],
    companyId: string,
  ): Promise<FoundCustomer[]> {
    if (tokens.length === 0) return [];
    const all = await this.all(companyId);
    const exact = this.match(all, tokens, (t, words) =>
      t.variants.some((v) => words.has(v)),
    );
    // Boshqa yozuvdagi ism («Кодиров» — «Qodirov») — faqat aniq topilmasa.
    return exact.length
      ? exact
      : this.match(all, tokens, (t, _w, c) => isNamePart(t.text, c.fullName));
  }

  private match(
    all: FoundCustomer[],
    tokens: NameToken[],
    same: (t: NameToken, words: Set<string>, c: FoundCustomer) => boolean,
  ): FoundCustomer[] {
    let best = 0;
    let hits: FoundCustomer[] = [];
    for (const c of all) {
      const words = new Set(foldText(c.fullName).split(/[\s-]+/));
      let score = 0;
      let wrong = false;
      for (const t of tokens) {
        if (same(t, words, c)) score++;
        else if (t.surname) wrong = true;
      }
      if (score === 0 || wrong || score < best) continue;
      if (score > best) hits = [];
      best = score;
      hits.push(c);
    }
    return hits;
  }

  /** Tool qidiruvi uchun: ism bazadagi yozuvda (SQL `ILIKE` kirillni bilmaydi). */
  async spelling(search: string, companyId: string): Promise<string> {
    if (!/\p{L}{3}/u.test(search)) return search;
    const names = await this.customers.find({
      where: { companyId },
      select: ['id', 'fullName'],
    });
    return fixSpelling(
      search,
      names.map((c) => c.fullName),
    );
  }

  /** Yozuv farqi (kirill, apostrof) SQL'da emas, `foldText` da — bitta qoida. */
  private all(companyId: string): Promise<FoundCustomer[]> {
    return this.customers.find({
      where: { companyId, isActive: true },
      select: [
        'id',
        'fullName',
        'phoneNumber',
        'isActive',
        'isBlacklisted',
        'nameUnknown',
        'debtBalance',
        'address',
      ],
      order: { createdAt: 'DESC' },
    });
  }
}
