import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { deleteLocalUpload } from '../../common/utils/upload-files.util';
import {
  SecurityAuditEvent,
  SubscriptionAccessMode,
  UserRole,
} from '../../common/enums';
import { User } from '../../entities/user.entity';
import { CompanyAccessService } from '../../common/services/company-access.service';
import type { SubscriptionSnapshot } from '../../common/subscription/subscription-access';
import { SecurityAuditService } from '../../common/services/security-audit.service';
import { SecurityAlertService } from '../../common/services/security-alert.service';
import { UserPresenceService } from '../../common/services/user-presence.service';
import type { ClientRequestMeta } from '../../common/utils/request-meta.util';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly companyAccess: CompanyAccessService,
    private readonly securityAudit: SecurityAuditService,
    private readonly securityAlert: SecurityAlertService,
    private readonly presence: UserPresenceService,
  ) {}

  private formatUser(user: User) {
    return {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
      companyId: user.companyId,
      companyName: user.company?.name ?? null,
      companyLogoUrl: user.company?.logoUrl ?? null,
      avatarUrl: user.avatarUrl ?? null,
      preferredLocale: user.preferredLocale ?? null,
      themeMode: user.themeMode ?? null,
      telegramLinked: Boolean(user.telegramChatId),
      telegramUsername: user.telegramUsername ?? null,
    };
  }

  private async signToken(user: User) {
    return this.jwtService.signAsync({
      sub: user.id,
      companyId: user.companyId,
      role: user.role,
      fullName: user.fullName,
    });
  }

  async login(dto: LoginDto, meta: ClientRequestMeta) {
    const user = await this.userRepo.findOne({
      where: { phone: dto.phone },
      relations: ['company'],
    });

    if (!user) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.LOGIN_FAILURE,
        success: false,
        companyId: null,
        phoneAttempt: dto.phone,
        meta,
        metadata: { reason: 'user_not_found' },
      });
      throw new UnauthorizedException("Telefon yoki parol noto'g'ri");
    }

    if (!user.isActive) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.LOGIN_FAILURE,
        success: false,
        companyId: user.companyId,
        actorId: user.id,
        actorRole: user.role,
        phoneAttempt: dto.phone,
        meta,
        metadata: { reason: 'inactive' },
      });
      await this.securityAlert.maybeNotifyBruteforce({
        companyId: user.companyId,
        phoneAttempt: dto.phone,
        meta,
      });
      throw new UnauthorizedException("Telefon yoki parol noto'g'ri");
    }

    const isValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isValid) {
      await this.securityAudit.record({
        event: SecurityAuditEvent.LOGIN_FAILURE,
        success: false,
        companyId: user.companyId,
        actorId: user.id,
        actorRole: user.role,
        phoneAttempt: dto.phone,
        meta,
        metadata: { reason: 'wrong_password' },
      });
      await this.securityAlert.maybeNotifyBruteforce({
        companyId: user.companyId,
        phoneAttempt: dto.phone,
        meta,
      });
      throw new UnauthorizedException("Telefon yoki parol noto'g'ri");
    }

    // Obuna muddati tugagan bo'lsa ham kirishga ruxsat beriladi: rahbar
    // tizimga kirib nima bo'lganini va kimga to'lashini ko'rishi kerak.
    // Cheklov keyin, har bir so'rovda `CompanySubscriptionGuard` da qo'llanadi.
    // Faqat butunlay yopiq holat (bekor qilingan / o'chirilgan) kiritmaydi.
    let subscription: SubscriptionSnapshot | null = null;
    if (user.role !== UserRole.SUPER_ADMIN && user.companyId) {
      subscription = await this.companyAccess.getSnapshot(user.companyId);

      if (subscription.mode === SubscriptionAccessMode.BLOCKED) {
        await this.securityAudit.record({
          event: SecurityAuditEvent.LOGIN_FAILURE,
          success: false,
          companyId: user.companyId,
          actorId: user.id,
          actorRole: user.role,
          phoneAttempt: dto.phone,
          meta,
          metadata: { reason: 'company_blocked', state: subscription.state },
        });
        throw new ForbiddenException(
          subscription.message ?? "Korxonaga kirish taqiqlangan.",
        );
      }
    }

    const token = await this.signToken(user);

    const newDevice = await this.securityAudit.isNewDeviceLogin(
      user.id,
      meta.userAgent,
    );

    await this.securityAudit.record({
      event: SecurityAuditEvent.LOGIN_SUCCESS,
      success: true,
      companyId: user.companyId,
      actorId: user.id,
      actorRole: user.role,
      phoneAttempt: dto.phone,
      meta,
      metadata: { newDevice },
    });

    await this.presence.touchNow(user.id);

    if (newDevice && user.companyId) {
      await this.securityAlert.notifyNewDeviceLogin({
        companyId: user.companyId,
        userId: user.id,
        userName: user.fullName,
        phone: user.phone,
        meta,
      });
    }

    return {
      accessToken: token,
      user: this.formatUser(user),
      // Frontend banner/blokni birinchi so'rovni kutmasdan ko'rsatsin.
      subscription,
    };
  }

  async getMe(userId: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['company'],
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    return this.formatUser(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['company'],
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    if (!dto.fullName && !dto.phone) {
      throw new BadRequestException('Kamida bitta maydonni yangilang');
    }

    if (dto.phone && dto.phone !== user.phone) {
      // Telefon butun tizimda noyob (kirish telefon bilan). `exists` — yozuvni
      // YUKLAMAYDI: `findOne` boshqa korxonadagi egasini yuklab olar va
      // `TenantSubscriber` uni «boshqa korxona ma'lumoti» deb 403 berardi.
      const phoneTaken = await this.userRepo.exists({
        where: { phone: dto.phone },
      });
      if (phoneTaken) {
        throw new ConflictException(
          "Bu telefon raqam boshqa foydalanuvchida ro'yxatdan o'tgan",
        );
      }
      user.phone = dto.phone;
    }

    if (dto.fullName) {
      user.fullName = dto.fullName;
    }

    const saved = await this.userRepo.save(user);
    const accessToken = await this.signToken(saved);

    return {
      accessToken,
      user: this.formatUser(saved),
    };
  }

  /** Interfeys sozlamalari (til/mavzu) — har bir foydalanuvchi o'ziniki. */
  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['company'],
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    if (dto.preferredLocale !== undefined) {
      user.preferredLocale = dto.preferredLocale;
    }
    if (dto.themeMode !== undefined) {
      user.themeMode = dto.themeMode;
    }

    const saved = await this.userRepo.save(user);
    return this.formatUser(saved);
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    meta: ClientRequestMeta,
  ) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('Yangi parollar mos kelmadi');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'Yangi parol joriy paroldan farq qilishi kerak',
      );
    }

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    const isValid = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!isValid) {
      throw new BadRequestException("Joriy parol noto'g'ri");
    }

    user.passwordHash = await this.hashPassword(dto.newPassword);
    await this.userRepo.save(user);

    await this.securityAudit.record({
      event: SecurityAuditEvent.PASSWORD_CHANGE,
      success: true,
      companyId: user.companyId,
      actorId: user.id,
      actorRole: user.role,
      phoneAttempt: user.phone,
      meta,
    });

    return { message: 'Parol muvaffaqiyatli yangilandi' };
  }

  async updateAvatar(userId: string, avatarUrl: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['company'],
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    if (user.avatarUrl && user.avatarUrl !== avatarUrl) {
      deleteLocalUpload(user.avatarUrl);
    }

    user.avatarUrl = avatarUrl;
    const saved = await this.userRepo.save(user);
    const accessToken = await this.signToken(saved);

    return {
      accessToken,
      user: this.formatUser(saved),
    };
  }

  async removeAvatar(userId: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['company'],
    });

    if (!user || !user.isActive) {
      throw new NotFoundException('Foydalanuvchi topilmadi');
    }

    deleteLocalUpload(user.avatarUrl);
    user.avatarUrl = null;
    const saved = await this.userRepo.save(user);
    const accessToken = await this.signToken(saved);

    return {
      accessToken,
      user: this.formatUser(saved),
    };
  }

  async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, 10);
  }
}
