import { Injectable } from '@nestjs/common';
import { PROMO_SMS_CONSENT_CLEARED } from '../sms/promo-sms-rules';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../../common/enums';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { Customer } from '../../entities/customer.entity';
import { findCustomersByPhone } from './telegram-customer-lookup';
import { normalizeUzPhone, uzPhoneLocalDigits } from './telegram.types';

/** Mijoz o'zi yozadigan ism chegarasi. */
export const CUSTOMER_NAME_MIN = 2;
export const CUSTOMER_NAME_MAX = 60;

export type ProfileUpdateResult =
  | { ok: true }
  | { ok: false; error: 'name' | 'phone2' | 'phone2_same' };

export type PhoneChangeResult = 'ok' | 'same' | 'taken' | 'not_found';

/**
 * Mijoz o'z profilini o'zgartiradi (Kabinet, bot). Ism va QO'SHIMCHA raqam —
 * o'zi yozadi; ASOSIY raqam — faqat Telegram tasdiqlagan kontakt bilan
 * (`changePhone`): u mijozning kimligi (bot ulanishi, takror kartalar,
 * qo'ng'iroqlar), qo'lda yozilgani karta begona odamga bog'lanib qolishi
 * mumkin edi. Har o'zgarish mijoz kartasining nazorat jurnaliga yoziladi —
 * operator «kim o'zgartirdi?» ni ko'rsin.
 */
@Injectable()
export class CustomerProfileService {
  constructor(
    @InjectRepository(Customer)
    private readonly repo: Repository<Customer>,
    private readonly audit: DomainAuditService,
  ) {}

  async update(
    companyId: string,
    customerId: string,
    input: { fullName?: string; phone2?: string | null },
  ): Promise<ProfileUpdateResult> {
    const customer = await this.repo.findOne({
      where: { id: customerId, companyId },
    });
    if (!customer) return { ok: false, error: 'name' };
    const before = snapshot(customer);

    if (input.fullName !== undefined) {
      const name = input.fullName.replace(/\s+/g, ' ').trim();
      if (name.length < CUSTOMER_NAME_MIN || name.length > CUSTOMER_NAME_MAX) {
        return { ok: false, error: 'name' };
      }
      customer.fullName = name;
      customer.nameUnknown = false;
    }
    if (input.phone2 !== undefined) {
      const raw = input.phone2?.trim() ?? '';
      if (!raw) {
        customer.phoneNumber2 = null;
      } else {
        const phone = normalizeUzPhone(raw);
        if (!phone) return { ok: false, error: 'phone2' };
        if (uzPhoneLocalDigits(phone) === uzPhoneLocalDigits(customer.phoneNumber)) {
          return { ok: false, error: 'phone2_same' };
        }
        customer.phoneNumber2 = phone;
      }
    }

    const after = snapshot(customer);
    if (JSON.stringify(before) === JSON.stringify(after)) return { ok: true };
    await this.repo.update(
      { id: customer.id, companyId },
      {
        fullName: customer.fullName,
        nameUnknown: customer.nameUnknown,
        phoneNumber2: customer.phoneNumber2,
      },
    );
    await this.record(companyId, customer.id, before, after);
    return { ok: true };
  }

  /**
   * Asosiy raqam — faqat TASDIQLANGAN raqam bilan: Telegram o'z kontakti
   * yoki Kabinetda yangi raqamga kelgan SMS kod (`via: 'sms'`). SMS yo'lida
   * eski raqam qo'shimcha raqam bo'lib qoladi (bo'sh bo'lsa) — iz.
   */
  async changePhone(
    companyId: string,
    customerId: string,
    rawPhone: string,
    opts: { via?: 'telegram' | 'sms' } = {},
  ): Promise<PhoneChangeResult> {
    const phone = normalizeUzPhone(rawPhone);
    const customer = await this.repo.findOne({
      where: { id: customerId, companyId },
    });
    if (!customer || !phone) return 'not_found';
    if (uzPhoneLocalDigits(phone) === uzPhoneLocalDigits(customer.phoneNumber)) {
      return 'same';
    }
    // Raqam boshqa mijoz kartasida — birlashtirish rahbar qarori.
    const others = (await findCustomersByPhone(this.repo, phone, companyId)).filter(
      (c) => c.id !== customer.id,
    );
    if (others.length > 0) return 'taken';

    const before = snapshot(customer);
    // Yangi raqam qo'shimcha bo'lib turgan bo'lsa — ikki marta turmasin.
    const phone2 =
      uzPhoneLocalDigits(customer.phoneNumber2 ?? '') === uzPhoneLocalDigits(phone)
        ? null
        : opts.via === 'sms' && !customer.phoneNumber2
          ? customer.phoneNumber
          : customer.phoneNumber2;
    await this.repo.update(
      { id: customer.id, companyId },
      // Reklama roziligi eski raqamniki edi — yangi raqamga o'tmaydi.
      { phoneNumber: phone, phoneNumber2: phone2, ...PROMO_SMS_CONSENT_CLEARED },
    );
    await this.record(
      companyId,
      customer.id,
      before,
      { ...before, phoneNumber: phone, phoneNumber2: phone2 },
      opts.via === 'sms'
        ? 'Mijozning o‘zi o‘zgartirdi (Kabinet, yangi raqamga SMS kod bilan tasdiqlandi)'
        : undefined,
    );
    return 'ok';
  }

  /**
   * Aksiya SMS'iga rozilik — mijozning O'ZI (Kabinet). Voz kechgan mijozga
   * qo'yilmaydi (`opted_out`): SMS'ni qaytarish operator orqali.
   */
  async setPromoSmsConsent(
    companyId: string,
    customerId: string,
    consent: boolean,
    source: 'kabinet' | 'bot' = 'kabinet',
  ): Promise<'ok' | 'same' | 'opted_out' | 'not_found'> {
    const customer = await this.repo.findOne({
      where: { id: customerId, companyId },
    });
    if (!customer) return 'not_found';
    if (consent && customer.smsOptOut) return 'opted_out';
    if (Boolean(customer.promoSmsConsentAt) === consent) return 'same';
    const patch = consent
      ? { promoSmsConsentAt: new Date(), promoSmsConsentSource: source, promoSmsConsentById: null }
      : PROMO_SMS_CONSENT_CLEARED;
    await this.repo.update({ id: customer.id, companyId }, patch);
    // Snapshot kalitlari xodim yo'li (`customerSnapshot`) bilan bir xil.
    await this.record(
      companyId,
      customer.id,
      {
        promoSmsConsentAt: customer.promoSmsConsentAt?.toISOString?.() ?? null,
        promoSmsConsentSource: customer.promoSmsConsentSource ?? null,
      },
      {
        promoSmsConsentAt: patch.promoSmsConsentAt?.toISOString?.() ?? null,
        promoSmsConsentSource: patch.promoSmsConsentSource,
      },
      consent
        ? `Mijozning o‘zi aksiya SMS’iga rozi bo‘ldi (${source === 'bot' ? 'bot' : 'Kabinet'})`
        : `Mijozning o‘zi aksiya SMS’idan voz kechdi (${source === 'bot' ? 'bot' : 'Kabinet'})`,
    );
    return 'ok';
  }

  /**
   * Shaxsiy ma'lumotlarga rozilik — faqat mijozning O'ZI (Kabinet). Qaytarib
   * olish ma'lumotni o'chirmaydi: Kabinet yana rozilik so'raydi, buyurtma
   * tarixi korxonada qoladi (hisob-kitob uchun shart).
   */
  async setPrivacyConsent(
    companyId: string,
    customerId: string,
    consent: { version: number; channel: string } | null,
  ): Promise<'ok' | 'not_found'> {
    const customer = await this.repo.findOne({ where: { id: customerId, companyId } });
    if (!customer) return 'not_found';
    const patch = consent
      ? { pdConsentAt: new Date(), pdConsentVersion: consent.version, pdConsentChannel: consent.channel }
      : { pdConsentAt: null, pdConsentVersion: null, pdConsentChannel: null };
    await this.repo.update({ id: customer.id, companyId }, patch);
    await this.record(
      companyId,
      customer.id,
      {
        pdConsentAt: customer.pdConsentAt?.toISOString?.() ?? null,
        pdConsentVersion: customer.pdConsentVersion ?? null,
      },
      { pdConsentAt: patch.pdConsentAt?.toISOString() ?? null, pdConsentVersion: patch.pdConsentVersion },
      consent
        ? `Mijozning o‘zi shaxsiy ma’lumotlarga rozilik berdi (Kabinet, ${consent.channel === 'web' ? 'brauzer' : 'Telegram'})`
        : 'Mijozning o‘zi shaxsiy ma’lumotlarga roziligini qaytarib oldi (Kabinet)',
    );
    return 'ok';
  }

  /**
   * Botda rozilik savolini BIR MARTA berish uchun egallash: korxonada mijoz
   * SMS'i yoqilgan, mijoz rozi emas, voz kechmagan, O'zbek mobil raqami va
   * hali so'ralmagan. Atomar — ikki tik bir savolni ikki marta bermaydi.
   */
  async claimPromoSmsQuestion(companyId: string, customerId: string): Promise<boolean> {
    const rows = (await this.repo.query(
      `UPDATE customers c SET promo_sms_asked_at = now()
        WHERE c.id = $1 AND c.company_id = $2 AND c.promo_sms_asked_at IS NULL
          AND c.promo_sms_consent_at IS NULL AND NOT c.sms_opt_out
          -- Qora ro'yxatdagiga aksiya baribir bormaydi — so'rash ma'nosiz.
          AND NOT c.is_blacklisted
          AND regexp_replace(c.phone_number, '\\D', '', 'g') ~ '^998[0-9]{9}$'
          AND EXISTS (SELECT 1 FROM companies co WHERE co.id = c.company_id AND co.customer_sms_enabled)
        RETURNING c.id`,
      [customerId, companyId],
    )) as unknown[];
    const list = Array.isArray(rows) && Array.isArray(rows[0]) ? (rows[0] as unknown[]) : rows;
    return list.length > 0;
  }

  /**
   * Mijozning o'zi shu Telegram'ni hisobidan uzadi (Kabinet «Chiqish»): chat
   * kartadan olinadi — bot bu hisob xabarlarini Telegram'ga yubormaydi,
   * Kabinet qayta ochilsa mehmon bo'ladi. Faqat O'SHA chat bo'lsa.
   */
  async unlinkTelegram(companyId: string, customerId: string, chatId: string) {
    const res = await this.repo.update(
      { id: customerId, companyId, telegramChatId: chatId },
      { telegramChatId: null },
    );
    if (!res.affected) return false;
    await this.audit.record({
      companyId,
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: customerId,
      action: DomainAuditAction.UPDATE,
      actor: null,
      note: 'Mijozning o‘zi Telegram’ni hisobdan uzdi (Kabinet «Chiqish»)',
      snapshot: { before: { telegramChatId: chatId }, after: { telegramChatId: null }, source: 'customer' },
    });
    return true;
  }

  /** Mijoz botda boshqa joy yubordi: kartadagi manzil almashdi — eskisi izda. */
  recordAddressMove(
    companyId: string,
    customerId: string,
    before: Record<string, unknown>,
    after: Record<string, unknown>,
  ) {
    return this.record(
      companyId,
      customerId,
      before,
      after,
      'Mijoz botda boshqa joy yubordi — manzil almashdi',
    );
  }

  private record(
    companyId: string,
    customerId: string,
    before: Record<string, unknown>,
    after: Record<string, unknown>,
    note = 'Mijozning o‘zi o‘zgartirdi (Kabinet / bot)',
  ) {
    return this.audit.record({
      companyId,
      entityType: DomainAuditEntityType.CUSTOMER,
      entityId: customerId,
      action: DomainAuditAction.UPDATE,
      actor: null,
      note,
      snapshot: { before, after, source: 'customer' },
    });
  }
}

function snapshot(c: Customer): Record<string, unknown> {
  return {
    fullName: c.fullName,
    phoneNumber: c.phoneNumber,
    phoneNumber2: c.phoneNumber2,
  };
}
