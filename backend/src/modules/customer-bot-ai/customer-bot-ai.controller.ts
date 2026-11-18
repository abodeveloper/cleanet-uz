import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TenantContext } from '../../common/context/tenant.context';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CustomerBotAiService } from './customer-bot-ai.service';

/**
 * Rahbar: mijoz botidagi oxirgi AI savollari va har birining natijasi.
 * Javob bo'lmagan savolda SABAB ko'rinadi (model xatosi, rad etilgan
 * javob, AI o'chiq) — sabab topish uchun serverga kirish shart emas.
 */
@ApiTags('Mijoz boti AI')
@ApiBearerAuth()
@Controller('customer-bot-ai')
@UseGuards(RolesGuard)
export class CustomerBotAiController {
  constructor(private readonly service: CustomerBotAiService) {}

  @Get('recent')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijoz boti AI — oxirgi savollar va natija' })
  recent() {
    const companyId = TenantContext.getCompanyId();
    if (!companyId) throw new ForbiddenException('Korxona aniqlanmadi');
    return this.service.recent(companyId);
  }

  /**
   * «AI suhbatlar» sahifasi — «Botdan so'rovlar» bilan bir rollar (rahbar,
   * menejer, operator): operator suhbatni ko'rib mijozga qo'ng'iroq qiladi.
   */
  @Get('conversations')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({ summary: "Mijoz boti AI — suhbatlar ro'yxati" })
  conversations(
    @Query('unanswered') unanswered?: string,
    @Query('search') search?: string,
  ) {
    return this.service.conversations(this.companyId(), {
      unanswered: unanswered === 'true',
      search,
    });
  }

  @Get('conversations/:chatId')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({ summary: 'Mijoz boti AI — bitta suhbat' })
  conversation(@Param('chatId') chatId: string) {
    return this.service.conversation(
      this.companyId(),
      chatId.slice(0, 64),
      TenantContext.getRole() === UserRole.COMPANY_ADMIN,
    );
  }

  private companyId(): string {
    const companyId = TenantContext.getCompanyId();
    if (!companyId) throw new ForbiddenException('Korxona aniqlanmadi');
    return companyId;
  }
}
