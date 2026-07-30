import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { IsNull, MoreThan, Repository } from 'typeorm';
import {
  AuthOtpCode,
  AuthOtpPurpose,
} from '../../entities/auth-otp-code.entity';
import { User } from '../../entities/user.entity';
import { SecurityAuditEvent } from '../../common/enums';
import { SecurityAuditService } from '../../common/services/security-audit.service';
import type { ClientRequestMeta } from '../../common/utils/request-meta.util';
import { TelegramApiService } from '../telegram-bot/telegram-api.service';
import { TelegramLinkService } from '../telegram-bot/telegram-link.service';
import { normalizeUzPhone } from '../telegram-bot/telegram.types';

const OTP_TTL_MS = 3 * 60_000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_REQUEST_COOLDOWN_MS = 60_000;
const OTP_DIGITS = 4;

@Injectable()
export class AuthOtpService {
  constructor(
    @InjectRepository(AuthOtpCode)
    private readonly otpRepo: Repository<AuthOtpCode>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly telegramApi: TelegramApiService,
    private readonly securityAudit: SecurityAuditService,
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

    const min = 10 ** (OTP_DIGITS - 1);
    const max = 10 ** OTP_DIGITS;
    const code = String(Math.floor(min + Math.random() * (max - min)));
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

    let channel: 'telegram' | 'sms' = 'sms';
    const ttlMin = Math.floor(OTP_TTL_MS / 60_000);
    const text = [
      '🔐 <b>Parolni tiklash</b>',
      '',
      `Kod: <code>${code}</code>`,
      `<i>${ttlMin} daqiqa amal qiladi.</i>`,
    ].join('\n');

    if (user.telegramChatId && (await this.telegramApi.getToken())) {
      await this.telegramApi.sendMessage(user.telegramChatId, text);
      channel = 'telegram';
    } else {
      // SMS stub — productionda SMS kanaliga ulanadi.
      // eslint-disable-next-line no-console
      console.log(`[OTP SMS stub] ${phone}: ${code}`);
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
          : 'Tasdiqlash kodi SMS orqali yuboriladi (yoki admin orqali).',
    };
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

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await this.userRepo.save(user);
    otp.consumedAt = new Date();
    await this.otpRepo.save(otp);

    await this.securityAudit.record({
      event: SecurityAuditEvent.PASSWORD_RESET_SUCCESS,
      success: true,
      companyId: user.companyId,
      actorId: user.id,
      actorRole: user.role,
      phoneAttempt: phone,
      meta,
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
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw new HttpException(
        'Urinishlar soni tugadi. Yangi kod so‘rang.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const hash = TelegramLinkService.hashCode(code.trim());
    if (hash !== otp.codeHash) {
      otp.attempts += 1;
      await this.otpRepo.save(otp);
      throw new UnauthorizedException('Kod noto‘g‘ri');
    }

    return otp;
  }
}
