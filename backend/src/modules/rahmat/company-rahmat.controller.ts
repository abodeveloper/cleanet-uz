import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CompanyRahmatService } from './company-rahmat.service';
import { UpdateCompanyRahmatSettingsDto } from './dto/company-rahmat.dto';

@ApiTags('Korxona Rahmat')
@ApiBearerAuth()
@Controller('company-rahmat')
@UseGuards(RolesGuard)
@Roles(UserRole.COMPANY_ADMIN)
export class CompanyRahmatController {
  constructor(private readonly rahmat: CompanyRahmatService) {}

  @Get('settings')
  @ApiOperation({ summary: 'Mijoz to‘lovi uchun Rahmat sozlamalari' })
  getSettings() {
    return this.rahmat.getSettings();
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Rahmat sozlamalarini saqlash' })
  updateSettings(@Body() dto: UpdateCompanyRahmatSettingsDto) {
    return this.rahmat.updateSettings(dto);
  }

  @Post('check')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Saqlangan kalitlar bilan ulanishni tekshirish' })
  check() {
    return this.rahmat.check();
  }
}
