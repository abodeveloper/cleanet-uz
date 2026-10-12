import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { Public } from '../../common/decorators/roles.decorator';
import { faceImageUpload } from '../face-auth/face-upload';
import { AttendanceKioskService } from './attendance-kiosk.service';
import { KioskConfirmDto, KioskPairDto } from './dto/attendance.dto';

const KIOSK_HEADER = 'x-kiosk-token';

/**
 * Korxonadagi davomat qurilmasi chaqiradigan endpointlar.
 *
 * `@Public` — bu yerda xodim sessiyasi yo'q; kim so'rayotgani QURILMA
 * KALITI bilan aniqlanadi (`x-kiosk-token`) va har endpoint uni birinchi
 * qatorda tekshiradi. Kalitsiz hech bir yo'l ishlamaydi.
 */
@ApiTags('Davomat qurilmasi')
@Public()
@Throttle({ default: { ttl: 60_000, limit: 60 } })
@Controller('attendance/kiosk')
export class AttendanceKioskController {
  constructor(private readonly kiosks: AttendanceKioskService) {}

  /**
   * Planshet ulash kodini kiritadi. Kalit tekshirilmaydi — u aynan shu yerda
   * beriladi. Taxminlab topishga qarshi: kod 8 belgili, 10 daqiqa amal
   * qiladi va bu yo'l alohida qattiq cheklangan.
   */
  @Post('pair')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Qurilmani ulash kodi bilan ulash' })
  pair(@Body() dto: KioskPairDto) {
    return this.kiosks.pair(dto.code);
  }

  @Get('info')
  @ApiOperation({ summary: 'Qurilma va korxona nomi' })
  async info(@Headers(KIOSK_HEADER) token?: string) {
    return this.kiosks.info(await this.kiosks.resolve(token));
  }

  @Get('staff')
  @ApiOperation({ summary: 'Tanimaganda — ism tanlash ro‘yxati' })
  async staff(@Headers(KIOSK_HEADER) token?: string) {
    return this.kiosks.staff(await this.kiosks.resolve(token));
  }

  @Post('identify')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Kadrdagi xodimni tanish' })
  @UseInterceptors(FileInterceptor('frame', faceImageUpload(memoryStorage())))
  async identify(
    @UploadedFile() frame: Express.Multer.File | undefined,
    @Headers(KIOSK_HEADER) token?: string,
  ) {
    return this.kiosks.identify(
      await this.kiosks.resolve(token),
      frame?.buffer,
    );
  }

  @Post('verify')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Tanlangan xodimni yuzi bilan tasdiqlash' })
  @UseInterceptors(FileInterceptor('frame', faceImageUpload(memoryStorage())))
  async verify(
    @UploadedFile() frame: Express.Multer.File | undefined,
    @Body('userId', ParseUUIDPipe) userId: string,
    @Headers(KIOSK_HEADER) token?: string,
  ) {
    return this.kiosks.verify(
      await this.kiosks.resolve(token),
      userId,
      frame?.buffer,
    );
  }

  @Get('ticket/:ticket/photo')
  @Header('Content-Type', 'image/jpeg')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Tanilgan xodimning kiritilgan rasmi (chipta bilan)',
  })
  async ticketPhoto(
    @Param('ticket', ParseUUIDPipe) ticket: string,
    @Headers(KIOSK_HEADER) token?: string,
  ) {
    const photo = await this.kiosks.ticketPhoto(
      await this.kiosks.resolve(token),
      ticket,
    );
    if (!photo) throw new NotFoundException('Rasm yo‘q');
    return new StreamableFile(photo);
  }

  @Post('confirm')
  @ApiOperation({ summary: 'Davomatni yozish (chipta bilan)' })
  async confirm(
    @Body() dto: KioskConfirmDto,
    @Headers(KIOSK_HEADER) token?: string,
  ) {
    return this.kiosks.confirm(
      await this.kiosks.resolve(token),
      dto.ticket,
      dto.direction,
    );
  }
}
