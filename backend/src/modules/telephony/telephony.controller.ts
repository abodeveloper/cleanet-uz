import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  ImportCallsDto,
  StartCallDto,
  TelephonyCallsQueryDto,
  UpdateTelephonySettingsDto,
} from './dto/telephony.dto';
import { TelephonyService } from './telephony.service';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';

@ApiTags('IP telefoniya')
@ApiBearerAuth()
@Controller('telephony')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class TelephonyController {
  constructor(private readonly telephony: TelephonyService) {}

  @Get('settings')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Telefoniya sozlamalari va webhook manzili' })
  getSettings() {
    return this.telephony.getSettings();
  }

  @Patch('settings')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Telefoniya sozlamalarini saqlash' })
  updateSettings(@Body() dto: UpdateTelephonySettingsDto) {
    return this.telephony.updateSettings(dto);
  }

  /**
   * Provayder tarixidan yo'qolgan qo'ng'iroqlarni tortib oladi.
   * Har soatda avtomatik ham bajariladi — bu tugma uzoqroq tarix uchun.
   */
  @Post('import')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Provayder tarixidan qo'ng'iroqlarni tortib olish" })
  importCalls(@Body() dto: ImportCallsDto) {
    return this.telephony.importForCurrentCompany(dto);
  }

  @Get('calls')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({ summary: "Qo'ng'iroqlar tarixi" })
  findAll(@Query() query: TelephonyCallsQueryDto) {
    return this.telephony.findAll(query);
  }

  @Post('calls')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({ summary: "Raqamga qo'ng'iroq qilish (click-to-call)" })
  startCall(@Body() dto: StartCallDto, @CurrentUser() user: AuthUser) {
    return this.telephony.startCall(dto, user.userId);
  }

  /**
   * Yozuvni o'z saqlagichimizdan beradi. Provayder havolasi brauzerga
   * chiqmaydi, fayl esa `uploads/` dan tashqarida — ya'ni rol tekshiruvisiz
   * ochib bo'lmaydi.
   */
  @Get('calls/:id/recording')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Qo'ng'iroq yozuvini tinglash" })
  async getRecording(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const { key, size, fileName } =
      await this.telephony.resolveRecordingFile(id);

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    // Yozuv shaxsiy ma'lumot — oraliq keshlarda qolmasin.
    res.setHeader('Cache-Control', 'private, no-store');

    const range = parseRange(req.headers.range, size);
    if (!range) {
      res.setHeader('Content-Length', String(size));
      this.telephony.createRecordingStream(key).pipe(res);
      return;
    }

    res.status(206);
    res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
    res.setHeader('Content-Length', String(range.end - range.start + 1));
    this.telephony.createRecordingStream(key, range).pipe(res);
  }
}

/**
 * `Range: bytes=start-end` sarlavhasini o'qiydi. Faqat bitta oraliq
 * qo'llab-quvvatlanadi — audio pleyerlar boshqasini so'ramaydi.
 */
function parseRange(
  header: string | undefined,
  size: number,
): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '');
  if (!match) return null;

  const [, rawStart, rawEnd] = match;
  let start = rawStart ? Number(rawStart) : 0;
  let end = rawEnd ? Number(rawEnd) : size - 1;

  if (!rawStart && rawEnd) {
    // `bytes=-500` — oxirgi 500 bayt.
    start = Math.max(0, size - Number(rawEnd));
    end = size - 1;
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start > end ||
    start >= size
  ) {
    return null;
  }
  return { start, end: Math.min(end, size - 1) };
}
