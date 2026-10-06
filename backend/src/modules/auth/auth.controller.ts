import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Req,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/roles.decorator';
import { AllowWhenLocked } from '../../common/decorators/subscription.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { extractRequestMeta } from '../../common/utils/request-meta.util';
import { AuthOtpService } from './auth-otp.service';
import { AuthService } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { FaceLoginDto, LoginDto } from './dto/login.dto';
import { faceImageUpload } from '../face-auth/face-upload';
import {
  RequestPasswordResetDto,
  ResetPasswordDto,
  VerifyPasswordResetDto,
} from './dto/password-reset.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';

@ApiTags('Autentifikatsiya')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly otpService: AuthOtpService,
  ) {}

  @Public()
  @Post('login')
  @Throttle({ default: { ttl: 900000, limit: 20 } })
  @ApiOperation({ summary: 'Tizimga kirish' })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, extractRequestMeta(req));
  }

  /**
   * Yuz orqali kirishning ikkinchi qadami: to'g'ri qaragan kadr (`front`) va
   * buyruq bajarilgan kadr (`action`). Kadrlar diskka yozilmaydi.
   */
  @Public()
  @Post('login/face')
  @Throttle({ default: { ttl: 900000, limit: 20 } })
  @ApiOperation({ summary: 'Yuz orqali tasdiqlash (kirishning 2-qadami)' })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'front', maxCount: 1 },
        { name: 'action', maxCount: 1 },
      ],
      faceImageUpload(memoryStorage()),
    ),
  )
  loginWithFace(
    @Body() dto: FaceLoginDto,
    @UploadedFiles()
    files: { front?: Express.Multer.File[]; action?: Express.Multer.File[] },
    @Req() req: Request,
  ) {
    return this.authService.loginWithFace(
      dto.challengeId,
      { front: files?.front?.[0]?.buffer, action: files?.action?.[0]?.buffer },
      extractRequestMeta(req),
    );
  }

  @Public()
  @Post('password-reset/request')
  @Throttle({ default: { ttl: 900000, limit: 10 } })
  @ApiOperation({ summary: 'Parol tiklash OTP so‘rovi' })
  requestPasswordReset(
    @Body() dto: RequestPasswordResetDto,
    @Req() req: Request,
  ) {
    return this.otpService.requestPasswordReset(
      dto.phone,
      extractRequestMeta(req),
    );
  }

  @Public()
  @Post('password-reset/verify')
  @Throttle({ default: { ttl: 900000, limit: 30 } })
  @ApiOperation({ summary: 'Parol tiklash OTP ni tekshirish' })
  verifyPasswordReset(
    @Body() dto: VerifyPasswordResetDto,
    @Req() req: Request,
  ) {
    return this.otpService.verifyPasswordResetCode(
      dto.phone,
      dto.code,
      extractRequestMeta(req),
    );
  }

  @Public()
  @Post('password-reset/confirm')
  @Throttle({ default: { ttl: 900000, limit: 20 } })
  @ApiOperation({ summary: 'OTP bilan yangi parol o‘rnatish' })
  confirmPasswordReset(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    return this.otpService.resetPassword(
      dto.phone,
      dto.code,
      dto.newPassword,
      extractRequestMeta(req),
    );
  }

  @ApiBearerAuth()
  @Get('me')
  @AllowWhenLocked()
  @ApiOperation({ summary: 'Joriy foydalanuvchi profili' })
  getMe(@CurrentUser() user: AuthUser) {
    return this.authService.getMe(user.userId);
  }

  @ApiBearerAuth()
  @Patch('profile')
  @ApiOperation({ summary: "Profil ma'lumotlarini yangilash" })
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(user.userId, dto, Boolean(user.face));
  }

  @ApiBearerAuth()
  @Patch('preferences')
  @ApiOperation({ summary: 'Interfeys sozlamalari (til/mavzu)' })
  updatePreferences(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdatePreferencesDto,
  ) {
    return this.authService.updatePreferences(user.userId, dto);
  }

  @ApiBearerAuth()
  @Patch('password')
  @ApiOperation({ summary: "Parolni o'zgartirish" })
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
  ) {
    return this.authService.changePassword(
      user.userId,
      dto,
      extractRequestMeta(req),
    );
  }

  @ApiBearerAuth()
  @Delete('me/avatar')
  @ApiOperation({ summary: "Profil rasmini o'chirish" })
  removeAvatar(@CurrentUser() user: AuthUser) {
    return this.authService.removeAvatar(user.userId, Boolean(user.face));
  }
}
