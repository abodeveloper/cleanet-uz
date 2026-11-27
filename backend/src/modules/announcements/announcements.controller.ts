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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_BUTTONS,
  ANNOUNCEMENT_KINDS,
  ANNOUNCEMENT_TITLE_MAX,
} from './announcement-rules';
import { AnnouncementsService } from './announcements.service';

class AnnouncementDto {
  @IsOptional() @IsIn(ANNOUNCEMENT_KINDS) kind?: string;
  @IsOptional() @IsString() @MaxLength(ANNOUNCEMENT_TITLE_MAX) title?: string;
  @IsOptional() @IsString() @MaxLength(ANNOUNCEMENT_BODY_MAX) body?: string;
  @IsOptional() @IsString() @MaxLength(512) photo?: string | null;
  @IsOptional() @IsIn(ANNOUNCEMENT_BUTTONS) button?: string;
  @IsOptional() @IsUUID() serviceId?: string | null;
  @IsOptional() @IsIn(ANNOUNCEMENT_AUDIENCES) audience?: string;
  @IsOptional() @IsIn(['draft', 'published']) status?: string;
  @IsOptional() @IsISO8601() startsAt?: string | null;
  @IsOptional() @IsISO8601() endsAt?: string | null;
  @IsOptional() @IsBoolean() pinned?: boolean;
  @IsOptional() @IsBoolean() sendToBot?: boolean;
  @IsOptional() @IsISO8601() botSendAt?: string | null;
}

/**
 * Mijozlar uchun e'lonlar — portfolio va bot sozlamalari kabi faqat rahbar
 * boshqaradi (mijozga ommaviy xabar — korxona nomidan gapirish).
 */
@ApiTags('Announcements')
@ApiBearerAuth()
@Controller('announcements')
@UseGuards(RolesGuard)
@Roles(UserRole.COMPANY_ADMIN)
export class AnnouncementsController {
  constructor(private readonly announcements: AnnouncementsService) {}

  @Get()
  @ApiOperation({ summary: 'E’lonlar va natijalari' })
  list() {
    return this.announcements.list();
  }

  @Get('audience')
  @ApiOperation({ summary: 'Kimga boradi — sonlar' })
  audience(@Query('audience') audience?: string) {
    return this.announcements.audience(audience ?? 'all');
  }

  @Post('photos')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Rasm yuklash (kichraytiriladi, EXIF/GPS o‘chiriladi)' })
  @UseInterceptors(
    FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } }),
  )
  upload(@UploadedFile() file?: Express.Multer.File) {
    return this.announcements.uploadPhoto(file?.buffer);
  }

  @Get(':id')
  @ApiOperation({ summary: 'E’lon' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.announcements.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'E’lon yaratish' })
  create(@Body() dto: AnnouncementDto, @CurrentUser() user: AuthUser) {
    return this.announcements.create(dto, user.userId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'E’lonni tahrirlash' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AnnouncementDto) {
    return this.announcements.update(id, dto);
  }

  @Post(':id/end')
  @ApiOperation({ summary: 'E’lonni tugatish' })
  end(@Param('id', ParseUUIDPipe) id: string) {
    return this.announcements.end(id);
  }

  @Post(':id/bot/cancel')
  @ApiOperation({ summary: 'Botga yuborishni to‘xtatish' })
  cancelBot(@Param('id', ParseUUIDPipe) id: string) {
    return this.announcements.cancelBot(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'E’lonni o‘chirish' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.announcements.remove(id);
  }
}
