import { createHash, randomBytes } from 'crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { CustomerAppTgLogin } from '../../entities/customer-app-tg-login.entity';

/** Chipta umri — odam botni ochib «Start» va raqamni ulashishga ulgursin. */
export const TG_LOGIN_TTL_MS = 10 * 60_000;
/** `/start wl_<nonce>` — reklama havolasi (`c_`) bilan aralashmaydi. */
export const TG_LOGIN_START_PREFIX = 'wl_';

const hash = (nonce: string) =>
  createHash('sha256').update(nonce).digest('hex');

/** `/start wl_<nonce>` dan nonce (aks holda `null`). */
export function tgLoginNonceFromStart(text: string): string | null {
  const payload = text.trim().split(/\s+/)[1] ?? '';
  if (!payload.startsWith(TG_LOGIN_START_PREFIX)) return null;
  const nonce = payload.slice(TG_LOGIN_START_PREFIX.length);
  return /^[A-Za-z0-9_-]{16,48}$/.test(nonce) ? nonce : null;
}

/**
 * Brauzerdagi Kabinetga Telegram orqali kirish chiptalari
 * (`customer_app_tg_logins`). Bot moduli shu yerda tanitadi, Kabinet moduli
 * chipta beradi va `ready` dan sessiya ochadi — ikkala tomon BITTA servis.
 */
@Injectable()
export class KabinetWebLoginService {
  constructor(
    @InjectRepository(CustomerAppTgLogin)
    private readonly repo: Repository<CustomerAppTgLogin>,
  ) {}

  /** Yangi chipta — nonce faqat shu javobda, bazada xeshi. */
  async start(companyId: string): Promise<{ nonce: string; expiresAt: Date }> {
    const nonce = randomBytes(18).toString('base64url');
    const expiresAt = new Date(Date.now() + TG_LOGIN_TTL_MS);
    await this.repo.save(
      this.repo.create({
        companyId,
        nonceHash: hash(nonce),
        status: 'pending',
        expiresAt,
      }),
    );
    return { nonce, expiresAt };
  }

  /** Bot: chipta shu chatga yoziladi (kim ochganini bilish uchun). */
  async attachChat(
    companyId: string,
    nonce: string,
    chatId: string,
  ): Promise<boolean> {
    const res = await this.repo.update(
      {
        companyId,
        nonceHash: hash(nonce),
        status: 'pending',
        expiresAt: MoreThan(new Date()),
      },
      { chatId },
    );
    return (res.affected ?? 0) > 0;
  }

  /** Bot: chat mijozga ulangach — shu chatning ochiq chiptalari tayyor. */
  async complete(
    companyId: string,
    chatId: string,
    customerId: string,
  ): Promise<number> {
    const res = await this.repo.update(
      { companyId, chatId, status: 'pending', expiresAt: MoreThan(new Date()) },
      { status: 'ready', customerId },
    );
    return res.affected ?? 0;
  }

  /** Shu chatda ochiq chipta bormi (raqam ulashilganda tekshiriladi). */
  async hasPending(companyId: string, chatId: string): Promise<boolean> {
    return this.repo.exists({
      where: {
        companyId,
        chatId,
        status: 'pending',
        expiresAt: MoreThan(new Date()),
      },
    });
  }

  /**
   * Brauzer: tayyor chiptani ATOMAR oladi (bir marta). `pending` —
   * hali kutilmoqda, `expired` — muddati o'tgan yoki ishlatilgan.
   */
  async take(
    companyId: string,
    nonce: string,
  ): Promise<
    | { status: 'pending' }
    | { status: 'expired' }
    | { status: 'ready'; customerId: string }
  > {
    // Postgres'da TypeORM `query` UPDATE … RETURNING natijasini
    // `[qatorlar, soni]` qaytaradi.
    const result: unknown = await this.repo.query(
      `UPDATE customer_app_tg_logins SET status = 'used'
        WHERE company_id = $1 AND nonce_hash = $2 AND status = 'ready'
          AND expires_at > now() AND customer_id IS NOT NULL
        RETURNING customer_id`,
      [companyId, hash(nonce)],
    );
    const [rows] = result as [{ customer_id: string }[], number];
    const customerId = rows?.[0]?.customer_id;
    if (customerId) return { status: 'ready', customerId };
    const open = await this.repo.exists({
      where: {
        companyId,
        nonceHash: hash(nonce),
        status: 'pending',
        expiresAt: MoreThan(new Date()),
      },
    });
    return open ? { status: 'pending' } : { status: 'expired' };
  }
}
