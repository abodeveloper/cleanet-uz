import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  SerialId,
  SerialWritesInterceptor,
} from '../../common/concurrency/serial-writes.interceptor';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  CancelIncentiveDto,
  CreateIncentiveRuleDto,
  IncentiveEffectiveDto,
  UpdateIncentiveRuleDto,
} from './dto/incentive.dto';
import { IncentivesService } from './incentives.service';

@ApiTags("Rag'bat qoidalari")
@ApiBearerAuth()
@Controller('incentives')
// «Bir o'rinda bitta qoida» va «bir kunda bitta o'zgarish» — tekshirib keyin
// yoziladi: navbatsiz tez-tez bosilsa bir xil qoida to'rttagacha yaratilardi.
@UseGuards(RolesGuard)
@UseInterceptors(SerialWritesInterceptor)
@SerialId('company')
export class IncentivesController {
  constructor(private readonly incentives: IncentivesService) {}

  @Get('rules')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Rag'bat qoidalari (joriy va kelgusi versiyalar)" })
  list() {
    return this.incentives.listRules();
  }

  @Post('rules')
  @Roles(UserRole.COMPANY_ADMIN)
  create(@Body() dto: CreateIncentiveRuleDto, @CurrentUser() user: AuthUser) {
    return this.incentives.createRule(dto, user);
  }

  @Patch('rules/:id')
  @Roles(UserRole.COMPANY_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateIncentiveRuleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.incentives.updateRule(id, dto, user);
  }

  @Post('rules/:id/pause')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Vaqtincha to'xtatish (qachondan)" })
  pause(
    @Param('id') id: string,
    @Body() dto: IncentiveEffectiveDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.incentives.pauseRule(id, dto.effectiveFrom, user);
  }

  @Post('rules/:id/resume')
  @Roles(UserRole.COMPANY_ADMIN)
  resume(
    @Param('id') id: string,
    @Body() dto: IncentiveEffectiveDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.incentives.resumeRule(id, dto.effectiveFrom, user);
  }

  @Post('rules/:id/archive')
  @Roles(UserRole.COMPANY_ADMIN)
  archive(@Param('id') id: string) {
    return this.incentives.archiveRule(id, true);
  }

  @Post('rules/:id/restore')
  @Roles(UserRole.COMPANY_ADMIN)
  restore(
    @Param('id') id: string,
    @Body() dto: IncentiveEffectiveDto,
    @CurrentUser() user: AuthUser,
  ) {
    // Davr tugamagan bo'lsa — arxivlashni bekor qilish; tugagan bo'lsa —
    // `effectiveFrom` dan qayta ishga tushirish (faqat oldinga).
    return this.incentives.archiveRule(id, false, dto.effectiveFrom, user);
  }

  @Delete('rules/:id')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "O'chirish — faqat hech hisoblanmagan qoida" })
  remove(@Param('id') id: string) {
    return this.incentives.deleteRule(id);
  }

  @Delete('versions/:id')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Kuchga kirmagan o'zgarishni bekor qilish" })
  cancelVersion(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.incentives.cancelVersion(id, user);
  }

  @Get('rules/:id/days')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Kunlik natijalar — kim oldi, kim olmadi' })
  days(@Param('id') id: string, @Query('limit') limit?: string) {
    return this.incentives.ruleDays(id, Number(limit) || 30);
  }

  @Post('awards/:id/cancel')
  @Roles(UserRole.COMPANY_ADMIN)
  cancelAward(
    @Param('id') id: string,
    @Body() dto: CancelIncentiveDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.incentives.cancelAward(id, dto.reason, user);
  }

  @Post('days/:id/cancel')
  @Roles(UserRole.COMPANY_ADMIN)
  cancelDay(
    @Param('id') id: string,
    @Body() dto: CancelIncentiveDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.incentives.cancelDay(id, dto.reason, user);
  }

  @Get('progress')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.DRIVER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.CASHIER,
    UserRole.COMPANY_ADMIN,
  )
  @ApiOperation({ summary: "Bugungi rag'bat progressi (jamoa va o'zi)" })
  progress(@CurrentUser() user: AuthUser) {
    return this.incentives.progress(user);
  }
}
