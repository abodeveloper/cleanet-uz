import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import { UpdateCompanyClickSettingsDto } from './dto/company-click.dto';
import { CompanyClickService } from './company-click.service';

@ApiTags('Korxona Click')
@ApiBearerAuth()
@Controller('company-click')
@UseGuards(RolesGuard)
export class CompanyClickController {
  constructor(private readonly companyClick: CompanyClickService) {}

  @Get('settings')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijoz Click onlayn sozlamalari' })
  getSettings() {
    return this.companyClick.getSettings();
  }

  @Patch('settings')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijoz Click onlayn sozlamalarini saqlash' })
  updateSettings(@Body() dto: UpdateCompanyClickSettingsDto) {
    return this.companyClick.updateSettings(dto);
  }
}
