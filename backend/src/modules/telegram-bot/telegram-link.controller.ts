import { Controller, Delete, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TelegramLinkService } from './telegram-link.service';

@ApiTags('Telegram')
@ApiBearerAuth()
@Controller('telegram')
export class TelegramLinkController {
  constructor(private readonly links: TelegramLinkService) {}

  @Get('link-status')
  @ApiOperation({ summary: 'Joriy foydalanuvchi Telegram bog‘lanish holati' })
  status(@CurrentUser() user: AuthUser) {
    return this.links.getStaffLinkStatus(user.userId);
  }

  @Post('link')
  @ApiOperation({ summary: 'Xodim uchun Telegram deep-link yaratish' })
  createLink(@CurrentUser() user: AuthUser) {
    return this.links.createStaffLink(user.userId, user.companyId);
  }

  @Delete('link')
  @ApiOperation({ summary: 'Telegram bog‘lanishni uzish' })
  unlink(@CurrentUser() user: AuthUser) {
    return this.links.unlinkStaff(user.userId);
  }
}
