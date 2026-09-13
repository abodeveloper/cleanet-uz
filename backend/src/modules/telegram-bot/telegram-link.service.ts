import { randomBytes, createHash } from 'crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, MoreThan, Repository } from 'typeorm';
import { TelegramLinkToken } from '../../entities/telegram-link-token.entity';
import { User } from '../../entities/user.entity';
import { TelegramApiService } from './telegram-api.service';
import { COPY } from './telegram-copy';
import { UserRole } from '../../common/enums';

const STAFF_TOKEN_TTL_MS = 15 * 60_000;

@Injectable()
export class TelegramLinkService {
  constructor(
    @InjectRepository(TelegramLinkToken)
    private readonly tokenRepo: Repository<TelegramLinkToken>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly api: TelegramApiService,
  ) {}

  /** ERP dan xodim bog‘lash deep-link yaratadi. */
  async createStaffLink(userId: string, companyId: string | null) {
    await this.assertBotConfigured();
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    const token = randomBytes(16).toString('hex');
    const entity = this.tokenRepo.create({
      token,
      kind: 'staff',
      userId,
      companyId: companyId ?? user.companyId,
      expiresAt: new Date(Date.now() + STAFF_TOKEN_TTL_MS),
      usedAt: null,
    });
    await this.tokenRepo.save(entity);

    const username = await this.api.getBotUsername();
    const deepLink = username
      ? `https://t.me/${username.replace('@', '')}?start=staff_${token}`
      : null;

    return {
      token,
      deepLink,
      expiresAt: entity.expiresAt.toISOString(),
      telegramLinked: Boolean(user.telegramChatId),
      telegramChatId: user.telegramChatId,
      telegramUsername: user.telegramUsername,
      botUsername: username,
    };
  }

  async getStaffLinkStatus(userId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Foydalanuvchi topilmadi');
    const username = await this.api.getBotUsername();
    return {
      telegramLinked: Boolean(user.telegramChatId),
      telegramChatId: user.telegramChatId,
      telegramUsername: user.telegramUsername,
      botUsername: username,
      deepLink: username
        ? `https://t.me/${username.replace('@', '')}`
        : null,
    };
  }

  async unlinkStaff(userId: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Foydalanuvchi topilmadi');
    user.telegramChatId = null;
    user.telegramUsername = null;
    await this.userRepo.save(user);
    return { success: true };
  }

  async consumeStaffToken(
    rawToken: string,
    chatId: string,
    telegramUsername?: string | null,
  ): Promise<
    | { ok: true; fullName: string; role: UserRole; companyName: string | null }
    | { ok: false; message: string }
  > {
    const row = await this.tokenRepo.findOne({
      where: {
        token: rawToken,
        kind: 'staff',
        usedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
      relations: ['user'],
    });
    if (!row || !row.userId) {
      return { ok: false, message: COPY.staffLinkInvalid() };
    }

    const other = await this.userRepo.findOne({
      where: { telegramChatId: chatId },
    });
    if (other && other.id !== row.userId) {
      return { ok: false, message: COPY.staffChatTaken() };
    }

    const user = await this.userRepo.findOne({
      where: { id: row.userId },
      relations: ['company'],
    });
    if (!user || !user.isActive) {
      return { ok: false, message: COPY.staffUserMissing() };
    }

    user.telegramChatId = chatId;
    const clean = telegramUsername?.replace(/^@/, '').trim();
    user.telegramUsername = clean || user.telegramUsername || null;
    await this.userRepo.save(user);
    row.usedAt = new Date();
    await this.tokenRepo.save(row);

    return {
      ok: true,
      fullName: user.fullName,
      role: user.role,
      companyName: user.company?.name?.trim() || null,
    };
  }

  /** OTP kod hash (auth modul bilan bir xil). */
  static hashCode(code: string): string {
    const pepper =
      process.env.JWT_SECRET ?? process.env.TELEGRAM_WEBHOOK_SECRET ?? 'otp';
    return createHash('sha256').update(`${pepper}:${code}`).digest('hex');
  }

  async assertBotConfigured() {
    const token = await this.api.getToken();
    if (!token) {
      throw new BadRequestException(
        'Telegram bot sozlanmagan. Super admin Sozlamalar → Platforma bo‘limida token kiriting.',
      );
    }
  }
}
