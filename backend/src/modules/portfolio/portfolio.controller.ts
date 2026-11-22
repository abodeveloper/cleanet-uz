import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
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
import { PORTFOLIO_MAX_ITEMS, PortfolioService } from './portfolio.service';

class PortfolioItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(512)
  beforePhoto?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  afterPhoto?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string | null;

  @IsOptional()
  @IsUUID()
  serviceId?: string | null;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}

class PortfolioReorderDto {
  @IsArray()
  @ArrayMaxSize(PORTFOLIO_MAX_ITEMS)
  @IsUUID('4', { each: true })
  @Type(() => String)
  ids: string[];
}

/**
 * Portfolio — mijoz botiga ko'rinadigan reklama, bot sozlamalari kabi faqat
 * rahbar boshqaradi.
 */
@ApiTags('Portfolio')
@ApiBearerAuth()
@Controller('portfolio')
@UseGuards(RolesGuard)
@Roles(UserRole.COMPANY_ADMIN)
export class PortfolioController {
  constructor(private readonly portfolio: PortfolioService) {}

  @Get()
  @ApiOperation({ summary: 'Portfolio ishlari' })
  list() {
    return this.portfolio.list();
  }

  @Post('photos')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Rasm yuklash (kichraytiriladi, EXIF/GPS o‘chiriladi)' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 12 * 1024 * 1024 },
    }),
  )
  upload(@UploadedFile() file?: Express.Multer.File) {
    return this.portfolio.uploadPhoto(file?.buffer);
  }

  @Post()
  @ApiOperation({ summary: 'Ish qo‘shish' })
  create(@Body() dto: PortfolioItemDto, @CurrentUser() user: AuthUser) {
    return this.portfolio.create(dto, user.userId);
  }

  @Put('order')
  @ApiOperation({ summary: 'Tartibni saqlash' })
  reorder(@Body() dto: PortfolioReorderDto) {
    return this.portfolio.reorder(dto.ids);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Ishni tahrirlash' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PortfolioItemDto) {
    return this.portfolio.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Ishni o‘chirish' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.portfolio.remove(id);
  }
}
