import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { TenantService } from '../../common/services/tenant.service';
import { CompanyEntitlementsService } from './company-entitlements.service';

/**
 * Korxona imkoniyatlari — faqat O'QISH. Alohida yo'l (`/entitlements/...`),
 * `/companies/:id` ostida emas: `me` va `:id` marshrut tartibiga bog'liq
 * bo'lib qolmasin. Javobda faqat holat va sabab — sir yo'q.
 */
@ApiTags('Entitlements')
@Controller('entitlements')
export class CompanyEntitlementsController {
  constructor(
    private readonly entitlements: CompanyEntitlementsService,
    private readonly tenant: TenantService,
  ) {}

  @Get('me')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'O‘z korxonamning imkoniyatlari' })
  mine() {
    return this.entitlements.forCompany(this.tenant.requireCompanyId());
  }

  @Get('companies/:id')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxona imkoniyatlari (Super Admin)' })
  forCompany(@Param('id', ParseUUIDPipe) id: string) {
    return this.entitlements.forCompany(id);
  }
}
