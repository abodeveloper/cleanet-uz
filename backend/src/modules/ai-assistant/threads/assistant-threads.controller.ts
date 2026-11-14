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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantThreadsService } from './assistant-threads.service';

class SaveThreadDto {
  /** Ekrandagi xabarlar — servis tozalaydi (`cleanMessages`). */
  @IsArray()
  messages: unknown[];

  /**
   * Suhbat oxirgi marta o'zgargan payt (brauzerda). Brauzerdagi eski suhbat
   * serverga birinchi yuklanganda sanasi «bugun» bo'lib qolmasin.
   */
  @IsOptional()
  @IsDateString()
  updatedAt?: string;
}

class RenameThreadDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string | null;
}

class ThreadListQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

const THREAD_ROLES = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.CASHIER,
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
] as const;

/** Xodimning O'Z AI suhbatlari — hamma qurilmada bir xil. */
@ApiTags('AI yordamchi')
@ApiBearerAuth()
@Controller('ai/assistant/threads')
export class AssistantThreadsController {
  constructor(private readonly threads: AssistantThreadsService) {}

  @Get()
  @Roles(...THREAD_ROLES)
  @ApiOperation({ summary: 'Suhbatlar ro‘yxati (30 kun, qidiruv bilan)' })
  list(@Query() query: ThreadListQueryDto, @CurrentUser() user: AuthUser) {
    return this.threads.list(user, query.q);
  }

  @Get(':id')
  @Roles(...THREAD_ROLES)
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.threads.get(user, id);
  }

  @Put(':id')
  @Roles(...THREAD_ROLES)
  save(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveThreadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.threads.save(user, id, dto);
  }

  @Patch(':id')
  @Roles(...THREAD_ROLES)
  rename(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenameThreadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.threads.rename(user, id, dto.title ?? null);
  }

  @Delete(':id')
  @Roles(...THREAD_ROLES)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.threads.remove(user, id);
  }

  @Post(':id/restore')
  @Roles(...THREAD_ROLES)
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.threads.restore(user, id);
  }
}
