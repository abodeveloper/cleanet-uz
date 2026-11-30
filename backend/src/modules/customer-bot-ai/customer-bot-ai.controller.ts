import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TenantContext } from '../../common/context/tenant.context';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CustomerBotAiLearningService } from './customer-bot-ai-learning.service';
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
  constructor(
    private readonly service: CustomerBotAiService,
    private readonly learning: CustomerBotAiLearningService,
  ) {}

  /**
   * AI o'rganish takliflari — faqat rahbar: tasdiqlangani BARCHA mijozlarga
   * korxona javobi bo'lib aytiladi (`CustomerBotAiLearningService`).
   */
  @Get('suggestions')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Mijoz boti AI — o'rganish takliflari" })
  suggestions() {
    return this.learning.list(this.companyId());
  }

  @Post('suggestions/refresh')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Mijoz boti AI — hozir tahlil qilish (soatiga bir marta)',
  })
  refreshSuggestions() {
    return this.learning.runNow(this.companyId());
  }

  @Post('suggestions/:id/approve')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Mijoz boti AI — taklifni savol-javobga qo'shish" })
  approveSuggestion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { question?: unknown; answer?: unknown },
  ) {
    return this.learning.approve(
      this.companyId(),
      TenantContext.getUserId(),
      id,
      body ?? {},
    );
  }

  @Post('suggestions/:id/reject')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijoz boti AI — taklifni rad etish' })
  rejectSuggestion(@Param('id', ParseUUIDPipe) id: string) {
    return this.learning.reject(
      this.companyId(),
      TenantContext.getUserId(),
      id,
    );
  }

  @Get('recent')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijoz boti AI — oxirgi savollar va natija' })
  recent() {
    const companyId = TenantContext.getCompanyId();
    if (!companyId) throw new ForbiddenException('Korxona aniqlanmadi');
    return this.service.recent(companyId);
  }

  /**
   * «AI suhbatlar» sahifasi — «Murojaatlar» bilan bir rollar (rahbar,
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
