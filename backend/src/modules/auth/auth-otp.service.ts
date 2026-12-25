import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { IsNull, LessThan, MoreThan, Repository } from 'typeorm';
import {
  AuthOtpCode,
  AuthOtpPurpose,
} from '../../entities/auth-otp-code.entity';
import { User } from '../../entities/user.entity';
import { SecurityAuditEvent, SessionRevokeReason } from '../../common/enums';
import { SecurityAuditService } from '../../common/services/security-audit.service';
import type { ClientRequestMeta } from '../../common/utils/request-meta.util';
import { EskizSmsService } from '../sms/eskiz-sms.service';
import { passwordResetSmsText } from '../sms/eskiz-sms.util';
import { TelegramApiService } from '../telegram-bot/telegram-api.service';
import { TelegramLinkService } from '../telegram-bot/telegram-link.service';
import { COPY } from '../telegram-bot/telegram-copy';
import { normalizeUzPhone } from '../telegram-bot/telegram.types';
import { SessionsService } from './sessions.service';

const OTP_TTL_MS = 5 * 60_000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_REQUEST_COOLDOWN_MS = 60_000;
const OTP_DIGITS = 4;
/**
 * Bitta raqamga sutkada ko'pi bilan shuncha kod — QAYSI KANALDAN bo'lmasin.
 * Ilgari chegara faqat SMS'da (pullik) edi: Telegram ulangan hisobga 60 s da
 * bitta yangi kod so'rab, 4 xonali kodni kunlab taxmin qilish mumkin edi.
 */
const OTP_DAILY_MAX = 5;

@Injectable()
export class AuthOtpService {
  private readonly logger = new Logger(AuthOtpService.name);

  constructor(
    @InjectRepository(AuthOtpCode)
    private readonly otpRepo: Repository<AuthOtpCode>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly telegramApi: TelegramApiService,
    private readonly securityAudit: SecurityAuditService,
    private readonly sessions: SessionsService,
    private readonly sms: EskizSmsService,
  ) {}

  async requestPasswordReset(rawPhone: string, meta: ClientRequestMeta) {
    const phone = normalizeUzPhone(rawPhone);
    if (!phone) {
      throw new BadRequestException('Telefon raqami noto‘g‘ri');
    }

    const recent = await this.otpRepo.findOne({
      where: {
        phone,
        purpose: AuthOtpPurpose.LOGIN_RESET,
        createdAt: MoreThan(new Date(Date.now() - OTP_REQUEST_COOLDOWN_MS)),
      },
      order: { createdAt: 'DESC' },
    });
    if (recent) {
      const waitMs =
        OTP_REQUEST_COOLDOWN_MS -
        (Date.now() - new Date(recent.createdAt).getTime());
      const waitSec = Math.max(1, Math.ceil(waitMs / 1000));
      throw new HttpException(
        `Kod allaqachon yuborilgan. ${waitSec} soniyadan keyin qayta urinib ko‘ring.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.userRepo.findOne({
      where: { phone, isActive: true },
    });
    // Xavfsizlik: mavjud/yo‘qligini ochib bermaymiz.
    if (!user) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.PASSWORD_RESET_REQUEST,
        success: true,
        companyId: null,
        phoneAttempt: phone,
        meta,
        metadata: { reason: 'unknown_or_inactive', channel: null },
      });
      return {
        sent: true,
        channel: null as string | null,
        expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
        resendInSeconds: Math.floor(OTP_REQUEST_COOLDOWN_MS / 1000),
        message:
          'Agar raqam tizimda bo‘lsa, tasdiqlash kodi yuboriladi.',
      };
    }

    // Kanal: Telegram ulangan bo'lsa — Telegram (bepul), aks holda SMS
    // (platforma Eskiz hisobi). Ikkalasi ham yo'q — aniq sabab bilan rad.
    const channel = await this.pickResetChannel(user);
    const today = await this.otpRepo.count({
      where: {
        phone,
        purpose: AuthOtpPurpose.LOGIN_RESET,
        createdAt: MoreThan(new Date(Date.now() - 24 * 3_600_000)),
      },
    });
    if (today >= OTP_DAILY_MAX) {
      throw new HttpException(
        'Bugun kod so‘rash chegarasi tugadi. Ertaga urinib ko‘ring yoki rahbaringizdan yangi parol so‘rang.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Yangi kod chiqishi bilan eski ochiq kodlar o‘chadi — ekrandagi ikki
    // taymer chalkashmasin: amal qilish muddati faqat JORIY kodga tegishli.
    await this.otpRepo.update(
      {
        phone,
        purpose: AuthOtpPurpose.LOGIN_RESET,
        consumedAt: IsNull(),
      },
      { consumedAt: new Date() },
    );

    // `Math.random` emas: uning keyingi qiymatini oldindan hisoblash mumkin.
    const code = String(randomInt(10 ** (OTP_DIGITS - 1), 10 ** OTP_DIGITS));
    const entity = this.otpRepo.create({
      phone,
      companyId: user.companyId,
      purpose: AuthOtpPurpose.LOGIN_RESET,
      codeHash: TelegramLinkService.hashCode(code),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
      attempts: 0,
      consumedAt: null,
    });
    await this.otpRepo.save(entity);

    try {
      if (channel === 'telegram') {
        const ttlMin = Math.floor(OTP_TTL_MS / 60_000);
        await this.telegramApi.sendMessage(
          user.telegramChatId as string,
          COPY.otpPasswordReset(code, ttlMin, user.fullName),
        );
      } else {
        // Matn Eskiz'da tasdiqlangan shablon bilan belgi-belgi mos bo'lishi shart.
        await this.sms.send(phone, passwordResetSmsText(code));
      }
    } catch (err) {
      this.logger.error(`OTP ${channel} orqali yuborilmadi: ${String(err)}`);
      // Yuborilmagan kod ochiq qolmasin — 60 s kutishsiz qayta so'rash mumkin.
      await this.otpRepo.delete({ id: entity.id });
      throw new ServiceUnavailableException(
        'Tasdiqlash kodi yuborilmadi. Birozdan keyin qayta urinib ko‘ring.',
      );
    }

    await this.securityAudit.record({
      event: SecurityAuditEvent.PASSWORD_RESET_REQUEST,
      success: true,
      companyId: user.companyId,
      actorId: user.id,
      actorRole: user.role,
      phoneAttempt: phone,
      meta,
      metadata: { channel },
    });

    return {
      sent: true,
      channel,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      resendInSeconds: Math.floor(OTP_REQUEST_COOLDOWN_MS / 1000),
      message:
        channel === 'telegram'
          ? 'Tasdiqlash kodi Telegramga yuborildi.'
          : 'Tasdiqlash kodi SMS orqali yuborildi.',
    };
  }

  private async pickResetChannel(user: User): Promise<'telegram' | 'sms'> {
    if (user.telegramChatId && (await this.telegramApi.getToken())) {
      return 'telegram';
    }
    // `isActive` — kalitlar VA platformaning SMS o'chirgichi.
    if (await this.sms.isActive()) return 'sms';
    if (user.telegramChatId) {
      throw new ServiceUnavailableException(
        'Telegram bot sozlanmagan. Super admin platforma sozlamalarini tekshirsin.',
      );
    }
    throw new BadRequestException(
      'Kodni yuborib bo‘lmadi: Telegram bog‘lanmagan va SMS sozlanmagan. Rahbaringizdan yangi parol so‘rang.',
    );
  }

  /** Kodni tekshiradi, lekin hali iste'mol qilmaydi (parol bosqichi uchun). */
  async verifyPasswordResetCode(
    rawPhone: string,
    code: string,
    meta: ClientRequestMeta,
  ) {
    const phone = this.requirePhone(rawPhone);
    try {
      const otp = await this.assertValidCode(phone, code);
      const remainingMs = Math.max(0, otp.expiresAt.getTime() - Date.now());
      return {
        verified: true,
        expiresInSeconds: Math.ceil(remainingMs / 1000),
        message: 'Kod tasdiqlandi. Endi yangi parol o‘rnating.',
      };
    } catch (err) {
      await this.recordResetFailure(phone, meta, err);
      throw err;
    }
  }

  async resetPassword(
    rawPhone: string,
    code: string,
    newPassword: string,
    meta: ClientRequestMeta,
  ) {
    const phone = this.requirePhone(rawPhone);
    if (!newPassword || newPassword.length < 6) {
      throw new BadRequestException(
        'Yangi parol kamida 6 belgidan iborat bo‘lsin',
      );
    }

    let otp: AuthOtpCode;
    try {
      otp = await this.assertValidCode(phone, code);
    } catch (err) {
      await this.recordResetFailure(phone, meta, err);
      throw err;
    }

    const user = await this.userRepo.findOne({
      where: { phone, isActive: true },
    });
    if (!user) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.PASSWORD_RESET_FAILURE,
        success: false,
        companyId: otp.companyId,
        phoneAttempt: phone,
        meta,
        metadata: { reason: 'user_not_found' },
      });
      throw new UnauthorizedException('Foydalanuvchi topilmadi');
    }

    // Kod paroldan OLDIN, atomar yopiladi: bitta kod ikki marta ishlamasin.
    const taken = await this.otpRepo.update(
      { id: otp.id, consumedAt: IsNull() },
      { consumedAt: new Date() },
    );
    if (!taken.affected) {
      throw new UnauthorizedException('Kod topilmadi yoki muddati o‘tgan');
    }
    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await this.userRepo.save(user);
    // Parol tiklanadi — demak eski parolga ishonch yo'q: hamma qurilma
    // chiqadi (tiklayotgan odam hali tizimga kirmagan, joriy qurilma yo'q).
    const revokedSessions = await this.sessions.revokeAll(
      user.id,
      SessionRevokeReason.PASSWORD_RESET,
      { actorId: user.id },
    );

    await this.securityAudit.record({
      event: SecurityAuditEvent.PASSWORD_RESET_SUCCESS,
      success: true,
      companyId: user.companyId,
      actorId: user.id,
      actorRole: user.role,
      phoneAttempt: phone,
      meta,
      metadata: { revokedSessions },
    });

    return { success: true, message: 'Parol muvaffaqiyatli yangilandi.' };
  }

  private async recordResetFailure(
    phone: string,
    meta: ClientRequestMeta,
    err: unknown,
  ) {
    const user = await this.userRepo.findOne({ where: { phone } });
    const reason =
      err instanceof HttpException
        ? err.message
        : err instanceof Error
          ? err.message
          : 'unknown';
    await this.securityAudit.record({
      event: SecurityAuditEvent.PASSWORD_RESET_FAILURE,
      success: false,
      companyId: user?.companyId ?? null,
      actorId: user?.id ?? null,
      actorRole: user?.role ?? null,
      phoneAttempt: phone,
      meta,
      metadata: { reason },
    });
  }

  private requirePhone(rawPhone: string): string {
    const phone = normalizeUzPhone(rawPhone);
    if (!phone) {
      throw new BadRequestException('Telefon raqami noto‘g‘ri');
    }
    return phone;
  }

  private async assertValidCode(
    phone: string,
    code: string,
  ): Promise<AuthOtpCode> {
    if (!code?.trim() || code.trim().length !== OTP_DIGITS) {
      throw new BadRequestException(
        `Kod ${OTP_DIGITS} raqamdan iborat bo‘lsin`,
      );
    }

    const otp = await this.otpRepo.findOne({
      where: {
        phone,
        purpose: AuthOtpPurpose.LOGIN_RESET,
        consumedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
      order: { createdAt: 'DESC' },
    });

    if (!otp) {
      throw new UnauthorizedException('Kod topilmadi yoki muddati o‘tgan');
    }
    // Urinish solishtirishdan OLDIN, bazada atomar sanaladi: «o'qi, tekshir,
    // saqla» bo'lganda bir vaqtdagi so'rovlar 5 ta chegarani aylanib o'tardi.
    const bumped = await this.otpRepo.update(
      {
        id: otp.id,
        consumedAt: IsNull(),
        attempts: LessThan(OTP_MAX_ATTEMPTS),
      },
      { attempts: () => 'attempts + 1' },
    );
    if (!bumped.affected) {
      throw new HttpException(
        'Urinishlar soni tugadi. Yangi kod so‘rang.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const hash = TelegramLinkService.hashCode(code.trim());
    if (hash !== otp.codeHash) {
      throw new UnauthorizedException('Kod noto‘g‘ri');
    }
    // To'g'ri kod urinish emas: u ikki marta yuboriladi (tekshirish, keyin
    // yangi parol) — aks holda 5-urinishda topgan odam parol qo'ya olmasdi.
    await this.otpRepo.update(
      { id: otp.id },
      { attempts: () => 'attempts - 1' },
    );

    return otp;
  }
}
