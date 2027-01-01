import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../common/enums';
import { DateRangeQueryDto } from '../../common/dto/date-range-query.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  CreateCampaignDto,
  CreateSpendDto,
  LinkAdDto,
  UpdateCampaignDto,
} from './dto/marketing.dto';
import { MarketingService } from './marketing.service';
import { companyMoneyHidden } from '../reports/company-money-visibility';

/** Ko'rish — rahbar va menejer; reklama va pul yozish — faqat rahbar. */
@ApiTags('Reklama')
@ApiBearerAuth()
@Controller('marketing')
@UseGuards(RolesGuard)
export class MarketingController {
  constructor(private readonly service: MarketingService) {}

  @Get('campaigns')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Reklamalar va natijasi (davr bo‘yicha)' })
  list(@Query() query: DateRangeQueryDto, @CurrentUser() user: AuthUser) {
    return this.service.list(query, !companyMoneyHidden(user.role));
  }

  @Post('campaigns')
  @Roles(UserRole.COMPANY_ADMIN)
  create(@Body() dto: CreateCampaignDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user.userId);
  }

  @Patch('campaigns/:id')
  @Roles(UserRole.COMPANY_ADMIN)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCampaignDto,
  ) {
    return this.service.update(id, dto);
  }

  @Get('unlinked-ads')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({
    summary: 'Reklamaga bog‘lanmagan Instagram reklamalari (Meta ID)',
  })
  unlinkedAds() {
    return this.service.unlinkedAds();
  }

  @Post('campaigns/:id/ads')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Meta reklama ID sini reklamaga bog‘lash' })
  linkAd(@Param('id', ParseUUIDPipe) id: string, @Body() dto: LinkAdDto) {
    return this.service.linkAd(id, dto.adId);
  }

  @Delete('campaigns/:id/ads/:adId')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Xato bog‘langan Meta reklama ID sini ajratish' })
  unlinkAd(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('adId') adId: string,
  ) {
    return this.service.unlinkAd(id, adId);
  }

  @Get('campaigns/:id/spends')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  spends(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.listSpends(id);
  }

  @Post('campaigns/:id/spends')
  @Roles(UserRole.COMPANY_ADMIN)
  addSpend(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateSpendDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.addSpend(id, dto, user.userId);
  }

  @Delete('campaigns/:id/spends/:spendId')
  @Roles(UserRole.COMPANY_ADMIN)
  removeSpend(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('spendId', ParseUUIDPipe) spendId: string,
  ) {
    return this.service.removeSpend(id, spendId);
  }
}
