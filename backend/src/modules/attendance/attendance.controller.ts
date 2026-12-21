import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  sanitizeGeoFix,
  type AttendanceDirection,
} from '../../common/settings/attendance-rules';
import { faceImageUpload } from '../face-auth/face-upload';
import { AttendanceKioskService } from './attendance-kiosk.service';
import { AttendanceService } from './attendance.service';
import {
  AttendanceDateQueryDto,
  AttendanceHistoryQueryDto,
  AttendanceRangeQueryDto,
  CreateAttendanceKioskDto,
  ReviewAttendanceDto,
  UpdateAttendanceScheduleDto,
  UpdateAttendanceSettingsDto,
  UpsertAttendanceRecordDto,
} from './dto/attendance.dto';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';

/**
 * Davomat. Uch doira:
 * - `me/*` — har xodim o'zinikini belgilaydi va ko'radi;
 * - taxta, tabel, tuzatish — rahbar va menejer;
 * - sozlama va qurilmalar — faqat rahbar.
 *
 * Kadrlar DISKKA YOZILMAYDI (`memoryStorage`). Muvaffaqiyatli belgilashning
 * BITTA kadri kichraytirilib bazada 90 kun turadi (`attendance_photos`) —
 * rahbar va menejer ko'rishi uchun; yuz o'tmagan urinish kadrlari saqlanmaydi.
 */
@ApiTags('Davomat')
@ApiBearerAuth()
@Controller('attendance')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class AttendanceController {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly kiosks: AttendanceKioskService,
  ) {}

  private companyId(user: AuthUser): string {
    if (!user.companyId) throw new BadRequestException('Korxona topilmadi');
    return user.companyId;
  }

  // ── Xodimning o'zi ──────────────────────────────────────────────────────

  @Get('me')
  @ApiOperation({ summary: 'Bugungi davomatim va keyingi qadam' })
  me(@CurrentUser() user: AuthUser) {
    return this.attendance.me(user);
  }

  @Get('me/history')
  @ApiOperation({ summary: 'O‘z davomatim (davr)' })
  myHistory(@CurrentUser() user: AuthUser, @Query() q: AttendanceRangeQueryDto) {
    return this.attendance.myHistory(user, q.from, q.to);
  }

  @Get('me/day-history')
  @ApiOperation({ summary: 'O‘z kunim tarixi — kim, qachon, nimani o‘zgartirgan' })
  myDayHistory(@CurrentUser() user: AuthUser, @Query() q: AttendanceDateQueryDto) {
    if (!q.date) throw new BadRequestException('Sana kerak');
    return this.attendance.myDayHistory(user, q.date);
  }

  @Post('me/challenge')
  @ApiOperation({ summary: 'Telefonda belgilash — yuz sinovini ochish' })
  challenge(
    @CurrentUser() user: AuthUser,
    @Body('lat') lat?: string | number,
    @Body('lng') lng?: string | number,
    @Body('accuracy') accuracy?: string | number,
  ) {
    // Joy shu yerda ham yuboriladi: mos kelmasa (qat'iy rejim) xodim yuz
    // qadamlarini bekorga o'tmaydi — darrov sababi aytiladi.
    return this.attendance.openChallenge(
      user,
      sanitizeGeoFix({ lat, lng, accuracy }),
    );
  }

  @Post('me/check')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Telefonda belgilash — ikki kadr va joy' })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'front', maxCount: 1 },
        { name: 'action', maxCount: 1 },
      ],
      faceImageUpload(memoryStorage()),
    ),
  )
  check(
    @CurrentUser() user: AuthUser,
    @UploadedFiles()
    files: { front?: Express.Multer.File[]; action?: Express.Multer.File[] },
    @Body('challengeId', ParseUUIDPipe) challengeId: string,
    @Body('direction', new ParseEnumPipe(['in', 'out']))
    direction: AttendanceDirection,
    @Body('lat') lat?: string,
    @Body('lng') lng?: string,
    @Body('accuracy') accuracy?: string,
  ) {
    return this.attendance.checkByPhone(user, {
      challengeId,
      direction,
      front: files?.front?.[0]?.buffer,
      action: files?.action?.[0]?.buffer,
      geo: sanitizeGeoFix({ lat, lng, accuracy }),
    });
  }

  // ── Rahbar va menejer ───────────────────────────────────────────────────

  @Get('workshop')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Tsex nuqtasi va doirasi — belgilash joyini xaritada ko‘rish uchun' })
  async workshop(@CurrentUser() user: AuthUser) {
    return this.attendance.workshop(this.companyId(user));
  }

  @Get('today')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Kun taxtasi: kim keldi, kim kechikdi, kim yo‘q' })
  today(@CurrentUser() user: AuthUser, @Query() q: AttendanceDateQueryDto) {
    return this.attendance.today(this.companyId(user), q.date);
  }

  @Get('timesheet')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Tabel: xodim × kun' })
  timesheet(@CurrentUser() user: AuthUser, @Query() q: AttendanceRangeQueryDto) {
    return this.attendance.timesheet(this.companyId(user), q.from, q.to);
  }

  @Get('history')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Bir xodimning bir kuni — hamma o‘zgarish tarixi' })
  history(@CurrentUser() user: AuthUser, @Query() q: AttendanceHistoryQueryDto) {
    return this.attendance.history(this.companyId(user), q.userId, q.date);
  }

  @Put('records')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ATTENDANCE)
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Yozuvni qo‘lda kiritish yoki tuzatish' })
  upsert(@CurrentUser() user: AuthUser, @Body() dto: UpsertAttendanceRecordDto) {
    return this.attendance.upsertManual(user, dto);
  }

  @Post('records/:id/review')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ATTENDANCE)
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Joyi shubhali belgilash bo‘yicha qaror' })
  review(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewAttendanceDto,
  ) {
    return this.attendance.review(user, id, dto);
  }

  /**
   * Belgilash surati. Fayl manzili EMAS — token bilan olinadi va brauzer
   * keshiga yozilmaydi (`no-store`): havola bilan ulashib bo'lmasin.
   */
  @Get('photos/:id')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @Header('Content-Type', 'image/jpeg')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Belgilash paytidagi surat' })
  async recordPhoto(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const photo = await this.attendance.photo(this.companyId(user), id);
    if (!photo) throw new NotFoundException('Surat saqlanmagan yoki muddati o‘tgan');
    return new StreamableFile(photo);
  }

  @Get('staff/:userId')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Bitta xodimning davomat qoidalari (xodim sahifasi)' })
  staffOne(
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.attendance.staffOne(this.companyId(user), userId);
  }

  @Put('staff/:userId/schedule')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ATTENDANCE)
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Xodimning shaxsiy jadvali' })
  schedule(
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateAttendanceScheduleDto,
  ) {
    return this.attendance.setUserSchedule(user, userId, dto.schedule ?? null);
  }

  // ── Faqat rahbar ────────────────────────────────────────────────────────

  @Get('settings')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Davomat sozlamasi' })
  settings(@CurrentUser() user: AuthUser) {
    return this.attendance.settings(this.companyId(user));
  }

  @Put('settings')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Davomat sozlamasini saqlash' })
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAttendanceSettingsDto,
  ) {
    return this.attendance.updateSettings(user, dto);
  }

  @Get('kiosks')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Korxonadagi davomat qurilmalari' })
  listKiosks(@CurrentUser() user: AuthUser) {
    return this.kiosks.list(this.companyId(user));
  }

  @Post('kiosks')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qurilma qo‘shish — ulash kodi (faqat shu javobda)' })
  createKiosk(@CurrentUser() user: AuthUser, @Body() dto: CreateAttendanceKioskDto) {
    return this.kiosks.createPairing(user, dto.name);
  }

  @Post('kiosks/:id/pairing')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Ulanmagan qurilmaga yangi ulash kodi' })
  renewKioskPairing(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.kiosks.renewPairing(this.companyId(user), id);
  }

  @Delete('kiosks/:id')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qurilmani o‘chirish' })
  revokeKiosk(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.kiosks.revoke(this.companyId(user), id);
  }
}
