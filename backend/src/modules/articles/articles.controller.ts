import {
  Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateNested,
} from 'class-validator';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  ARTICLE_SECTION_TEXT_MAX, ARTICLE_SECTION_TITLE_MAX, ARTICLE_SECTIONS_MAX, ARTICLE_SUMMARY_MAX, ARTICLE_TITLE_MAX,
} from './article-rules';
import { ArticlesService } from './articles.service';

class ArticleSectionDto {
  @IsOptional() @IsString() @MaxLength(ARTICLE_SECTION_TITLE_MAX) title?: string;
  @IsOptional() @IsString() @MaxLength(ARTICLE_SECTION_TEXT_MAX) text?: string;
  @IsOptional() @IsString() @MaxLength(512) photo?: string | null;
}

class ArticleDto {
  @IsOptional() @IsString() @MaxLength(ARTICLE_TITLE_MAX) title?: string;
  @IsOptional() @IsString() @MaxLength(ARTICLE_SUMMARY_MAX) summary?: string;
  @IsOptional() @IsString() @MaxLength(512) photo?: string | null;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ARTICLE_SECTIONS_MAX)
  @ValidateNested({ each: true })
  @Type(() => ArticleSectionDto)
  sections?: ArticleSectionDto[];
  @IsOptional() @IsUUID() serviceId?: string | null;
  @IsOptional() @IsIn(['draft', 'published']) status?: string;
  @IsOptional() @IsBoolean() sendToBot?: boolean;
}

class ArticleTopicDto {
  @IsString() @MaxLength(300) topic: string;
  /** Ekran tili — kirillcha mavzu ruschami yoki o'zbekchami. */
  @IsOptional() @IsString() @MaxLength(12) locale?: string;
}

/** Mijozlarga maqolalar — e'lonlar kabi faqat rahbar (korxona nomidan gapirish). */
@ApiTags('Articles')
@ApiBearerAuth()
@Controller('articles')
@UseGuards(RolesGuard)
@Roles(UserRole.COMPANY_ADMIN)
export class ArticlesController {
  constructor(private readonly articles: ArticlesService) {}

  @Get()
  @ApiOperation({ summary: 'Maqolalar va natijalari' })
  list() {
    return this.articles.list();
  }

  @Post('photos')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Rasm yuklash (kichraytiriladi, EXIF/GPS o‘chiriladi)' })
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } }))
  upload(@UploadedFile() file?: Express.Multer.File) {
    return this.articles.uploadPhoto(file?.buffer);
  }

  @Post('ai-draft')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'AI mavzu bo‘yicha qoralama yozadi (saqlanmaydi)' })
  aiDraft(@Body() dto: ArticleTopicDto) {
    return this.articles.aiDraft(dto.topic, dto.locale);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Maqola' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.articles.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Maqola yaratish' })
  create(@Body() dto: ArticleDto, @CurrentUser() user: AuthUser) {
    return this.articles.create(dto, user.userId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Maqolani tahrirlash' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArticleDto) {
    return this.articles.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Maqolani o‘chirish' })
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.articles.remove(id);
  }
}
