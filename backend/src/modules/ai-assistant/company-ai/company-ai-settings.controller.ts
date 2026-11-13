import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/roles.decorator';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { UserRole } from '../../../common/enums';
import { CompanyAiSettingsService } from './company-ai-settings.service';
import { UpdateCompanyAiSettingsDto } from './dto/update-company-ai-settings.dto';
import { UpdateAiRoleLimitsDto } from './dto/update-ai-role-limits.dto';
import { TestCompanyAiKeyDto } from './dto/test-company-ai-key.dto';
import { LlmClient } from '../llm/llm.client';
import { llmFailureReason } from '../llm/llm-errors';
import { ownKeyFailure } from './company-ai-rules';

@ApiTags('Korxona AI')
@ApiBearerAuth()
@Controller('company-ai')
@UseGuards(RolesGuard)
export class CompanyAiSettingsController {
  constructor(
    private readonly companyAi: CompanyAiSettingsService,
    private readonly llm: LlmClient,
  ) {}

  @Get('settings')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Korxona AI kaliti sozlamalari' })
  getSettings() {
    return this.companyAi.getSettings();
  }

  @Patch('settings')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Korxona AI kaliti sozlamalarini saqlash' })
  updateSettings(@Body() dto: UpdateCompanyAiSettingsDto) {
    return this.companyAi.updateSettings(dto);
  }

  @Post('settings/test')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'O‘z AI kalitini saqlashdan oldin sinash' })
  async testKey(@Body() dto: TestCompanyAiKeyDto) {
    const llm = await this.companyAi.testConfig(dto);
    try {
      // Hisoblagichsiz chaqiruv: sinov sarfi hech qaysi hisobga yozilmaydi.
      const result = await this.llm.generateText({
        llm,
        systemInstruction:
          'Siz test yordamchisisiz. Faqat bitta qisqa jumla bilan javob bering.',
        userText: 'Salom, ishlayapsanmi? Bir jumla bilan tasdiqla.',
        maxOutputTokens: 200,
      });
      return {
        provider: llm.provider,
        model: result.model,
        answer: result.text,
      };
    } catch (err) {
      const reason = llmFailureReason(err) ?? 'other';
      // Noma'lum sabab — provayderning o'z xabari (rahbar o'zi tuzatadi).
      throw new BadRequestException({
        message:
          reason === 'other' && err instanceof Error
            ? err.message
            : ownKeyFailure(reason, true).message,
        code: 'AI_OWN_KEY_FAILED',
        reason,
      });
    }
  }

  @Get('limits')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Rol bo‘yicha kunlik AI savol chegaralari' })
  getRoleLimits() {
    return this.companyAi.getRoleLimits();
  }

  @Put('limits')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Rol bo‘yicha kunlik AI chegaralarini saqlash' })
  updateRoleLimits(@Body() dto: UpdateAiRoleLimitsDto) {
    return this.companyAi.updateRoleLimits(dto.limits);
  }
}
