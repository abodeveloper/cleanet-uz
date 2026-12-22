import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { SerialWritesInterceptor } from '../../common/concurrency/serial-writes.interceptor';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { ItemWorksService } from './item-works.service';
import { WorkshopLinesService } from './workshop-lines.service';
import { WorkshopTodayService } from './workshop-today.service';

@ApiTags('Tsexdagi qo‘shimcha ishlar')
@ApiBearerAuth()
@Controller('item-works')
@UseGuards(RolesGuard)
@UseInterceptors(SerialWritesInterceptor)
@Roles(
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
)
export class ItemWorksController {
  constructor(
    private readonly works: ItemWorksService,
    private readonly lines: WorkshopLinesService,
    private readonly today: WorkshopTodayService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Kutayotgan, bajarilayotgan va bugun tugagan ishlar',
  })
  overview(@CurrentUser() user: AuthUser) {
    return this.works.overview(user);
  }

  @Get('summary')
  summary(@CurrentUser() user: AuthUser) {
    return this.works.summary(user);
  }

  @Get('lines')
  @ApiOperation({
    summary: 'Yuvish bo‘limlari, bosqichlari va sonlari (xodimga — o‘ziniki)',
  })
  myLines(@CurrentUser() user: AuthUser) {
    return this.lines.mine(user);
  }

  @Get('today')
  @Roles(UserRole.WASHER, UserRole.PACKAGER)
  @ApiOperation({ summary: 'Xodim bugun nimani boshlashi kerak' })
  myToday(@CurrentUser() user: AuthUser) {
    return this.today.mine(user);
  }

  @Post(':itemId/:workId/start')
  @Roles(UserRole.WASHER, UserRole.PACKAGER)
  start(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('workId', ParseUUIDPipe) workId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.works.start(itemId, workId, user);
  }

  @Get(':itemId/:workId/people')
  @Roles(UserRole.COMPANY_ADMIN)
  people(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('workId', ParseUUIDPipe) workId: string,
  ) {
    return this.works.people(itemId, workId);
  }

  @Post(':itemId/:workId/assign')
  @Roles(UserRole.COMPANY_ADMIN)
  assign(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('workId', ParseUUIDPipe) workId: string,
    @Body('workerId', ParseUUIDPipe) workerId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.works.assign(itemId, workId, workerId, user);
  }

  @Post(':itemId/:workId/complete')
  @Roles(UserRole.WASHER, UserRole.PACKAGER)
  complete(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('workId', ParseUUIDPipe) workId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.works.complete(itemId, workId, user);
  }

  @Post(':itemId/:workId/undo')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.COMPANY_ADMIN)
  undo(
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('workId', ParseUUIDPipe) workId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.works.undo(itemId, workId, user);
  }
}
