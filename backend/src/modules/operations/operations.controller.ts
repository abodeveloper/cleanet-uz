import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { LogisticsBoardService } from './logistics-board.service';
import { OperationsService } from './operations.service';

/** «Buyumlar» va «Joylar»: ofis va tsex xodimi bitta ro'yxatni ko'radi. */
const ITEM_READERS = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.WASHER,
  UserRole.PACKAGER,
] as const;

/** Buzilgan havola xato emas: oxirgi hafta ochiladi. */
const isDateKey = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));

@ApiTags('Operatsiya')
@ApiBearerAuth()
@Controller('operations')
@UseGuards(RolesGuard)
export class OperationsController {
  constructor(
    private readonly operationsService: OperationsService,
    private readonly board: LogisticsBoardService,
  ) {}

  @Get('logistics')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({
    summary: 'Logistika: haydovchilarning jonli holati (kimda nima bor)',
  })
  getLogistics(@CurrentUser() user: AuthUser) {
    return this.board.forViewer(user);
  }

  @Get('workshop')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({
    summary: 'Tsex: yuvuvchi va qadoqlovchilarning jonli holati',
  })
  getWorkshop(@Query('washLine') washLine?: string) {
    return this.operationsService.getWorkshop(washLine);
  }

  @Get('workshop/overview')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({
    summary: 'Tsex, umumiy: bo‘limlar va tsexdagi buyurtmalar, e’tibor kerak',
  })
  getWorkshopOverview() {
    return this.operationsService.getWorkshopOverview();
  }

  /**
   * Xodimning davomati va ruxsat tavsiyasi ham shu javobda, shuning uchun
   * operatorga berilmaydi.
   */
  @Get('workshop/week')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({
    summary: 'Tsex tahlili: hafta yakuni, kechikish sabablari, bo‘limlar',
  })
  getWorkshopWeek(@Query('week') week?: string) {
    return this.operationsService.getWorkshopWeek(
      week && isDateKey(week) ? week : undefined,
    );
  }

  @Get('workshop/items')
  @Roles(...ITEM_READERS)
  @ApiOperation({
    summary: 'Tsexdagi har buyum: qayerda, kimda, ulguradimi (narxsiz)',
  })
  getWorkshopItems(@CurrentUser() user: AuthUser) {
    return this.operationsService.getWorkshopItems(user);
  }

  @Get('workshop/items/:itemId')
  @Roles(...ITEM_READERS)
  @ApiOperation({
    summary: 'Bitta buyum: joyi, yo‘li, kim ishlagani (narx va telefonsiz)',
  })
  getWorkshopItem(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.operationsService.getWorkshopItem(itemId, user);
  }

  @Get('workshop/places')
  @Roles(...ITEM_READERS)
  @ApiOperation({
    summary: 'Tsex joylari sxemasi: qabul, quritish, javon va ombor',
  })
  getWorkshopPlaces() {
    return this.operationsService.getWorkshopPlaces();
  }

  @Get('workshop/mine')
  @Roles(UserRole.WASHER, UserRole.PACKAGER)
  @ApiOperation({
    summary: 'Tsex xodimi: o‘z bo‘limlari, ulardagi buyurtmalar va jamoa',
  })
  getMyWorkshop(@CurrentUser() user: AuthUser) {
    return this.operationsService.getMyWorkshop(user);
  }

  @Get('workshop/mine/:lineId/about')
  @Roles(UserRole.WASHER, UserRole.PACKAGER)
  @ApiOperation({
    summary: '«Bo‘lim haqida»: buyumlar yo‘li, joylar va kim nima qiladi',
  })
  getWorkshopAbout(
    @Param('lineId') lineId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.operationsService.getWorkshopAbout(user, lineId);
  }
}
