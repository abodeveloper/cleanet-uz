import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Put,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { extractRequestMeta } from '../../common/utils/request-meta.util';
import { FaceAuthService } from './face-auth.service';
import { faceImageUpload } from './face-upload';

/**
 * Xodimlarning yuz izlari — faqat korxona rahbari. Rasm DISKKA YOZILMAYDI
 * (`memoryStorage`): yuz iziga aylantiriladi, kichraytirilgan nusxasi esa
 * bazada qoladi (rahbar ko'rib tekshirishi uchun).
 */
@ApiTags('Yuz orqali kirish')
@ApiBearerAuth()
@Controller('face-auth')
@UseGuards(RolesGuard)
@Roles(UserRole.COMPANY_ADMIN)
export class FaceAuthController {
  constructor(private readonly faceAuth: FaceAuthService) {}

  @Get('status')
  @ApiOperation({ summary: 'Yuz orqali kirish holati va kiritilgan xodimlar' })
  status(@CurrentUser() user: AuthUser) {
    if (!user.companyId) throw new BadRequestException('Korxona topilmadi');
    return this.faceAuth.status(user.companyId);
  }

  @Put('users/:userId')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Xodimning yuzini kiritish yoki almashtirish' })
  @UseInterceptors(FileInterceptor('photo', faceImageUpload(memoryStorage())))
  enroll(
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @UploadedFile() photo: Express.Multer.File | undefined,
    @Body('consent') consent: string | undefined,
    @Req() req: Request,
  ) {
    return this.faceAuth.enroll(
      user,
      userId,
      photo?.buffer,
      consent === 'true',
      extractRequestMeta(req),
    );
  }

  /**
   * Kiritilgan rasm. Fayl manzili EMAS — token bilan olinadi va brauzer
   * keshiga yozilmaydi (`no-store`): havola bilan ulashib bo'lmasin.
   */
  @Get('users/:userId/photo')
  @Header('Content-Type', 'image/jpeg')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Xodimning kiritilgan yuz rasmi' })
  async photo(
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    if (!user.companyId) throw new BadRequestException('Korxona topilmadi');
    const photo = await this.faceAuth.photo(user.companyId, userId);
    if (!photo) throw new NotFoundException('Rasm saqlanmagan');
    return new StreamableFile(photo);
  }

  @Delete('users/:userId')
  @ApiOperation({ summary: 'Xodimning yuz izini o‘chirish' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Req() req: Request,
  ) {
    return this.faceAuth.remove(user, userId, extractRequestMeta(req));
  }
}
