import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  SMS_TOPUP_BACKS,
  SMS_TOPUP_MAX,
  type SmsTopupBack,
} from './sms-balance-rules';
import { SmsBalanceService } from './sms-balance.service';

class SmsTopupDto {
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(SMS_TOPUP_MAX)
  amount: number;

  /** To'ldirish qaysi sahifadan boshlandi — Click o'sha yerga qaytaradi. */
  @IsOptional()
  @IsIn(SMS_TOPUP_BACKS)
  back?: SmsTopupBack;
}

class SmsBalanceAdjustDto {
  /** Musbat — to'ldirish, manfiy — tuzatish. */
  @Type(() => Number)
  @IsInt()
  @Min(-SMS_TOPUP_MAX)
  @Max(SMS_TOPUP_MAX)
  amount: number;

  @IsString()
  @MaxLength(300)
  note: string;
}

/** Korxona: SMS balansi va Click orqali to'ldirish (faqat rahbar). */
@ApiTags('SMS balansi')
@ApiBearerAuth()
@Controller('sms-balance')
@UseGuards(RolesGuard)
export class SmsBalanceController {
  constructor(private readonly balance: SmsBalanceService) {}

  @Get()
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'SMS balansi va tarixi' })
  get(@CurrentUser() user: AuthUser) {
    return this.balance.overview(user.companyId!);
  }

  @Post('topup')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'SMS balansini Click orqali to‘ldirish' })
  topup(@Body() dto: SmsTopupDto, @CurrentUser() user: AuthUser) {
    return this.balance.createClickTopup(
      user.companyId!,
      dto.amount,
      user,
      dto.back,
    );
  }
}

/** Super admin: korxona SMS balansi, qo'lda to'ldirish/tuzatish. */
@ApiTags('Platforma — SMS balansi')
@ApiBearerAuth()
@Controller('platform/sms-balance')
@UseGuards(RolesGuard)
export class PlatformSmsBalanceController {
  constructor(private readonly balance: SmsBalanceService) {}

  @Get(':companyId')
  @Roles(UserRole.SUPER_ADMIN)
  get(@Param('companyId', ParseUUIDPipe) companyId: string) {
    return this.balance.overview(companyId, true);
  }

  @Post(':companyId/adjust')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Qo‘lda to‘ldirish (+) yoki tuzatish (−), sabab bilan',
  })
  adjust(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: SmsBalanceAdjustDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.balance.manualAdjust(companyId, dto.amount, dto.note, user);
  }
}
