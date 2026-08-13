import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CompaniesListQueryDto } from './dto/companies-list-query.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import { CompaniesService } from './companies.service';
import { UpdateCompanyProfileDto } from './dto/company-profile.dto';
import { CreateCompanyDto, UpdateCompanyDto } from './dto/company.dto';

@ApiTags('Korxonalar')
@ApiBearerAuth()
@Controller('companies')
@UseGuards(RolesGuard)
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Get('stats')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxonalar statistikasi' })
  getStats() {
    return this.companiesService.getStats();
  }

  @Get()
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Barcha korxonalarni olish (Super Admin)' })
  findAll(@Query() query: CompaniesListQueryDto) {
    return this.companiesService.findAll(query);
  }

  @Get('branding')
  @Roles(
    UserRole.COMPANY_ADMIN,
    UserRole.OPERATOR,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.ON_SITE_WASHER,
    UserRole.PACKAGER,
  )
  @ApiOperation({ summary: 'Korxona brendi (logo va nom)' })
  getBranding() {
    return this.companiesService.getBranding();
  }

  @Get('me')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Joriy korxona ma'lumotlari" })
  findMyCompany() {
    return this.companiesService.findMyCompany();
  }

  @Patch('me')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Korxona profilini yangilash' })
  updateMyCompany(@Body() dto: UpdateCompanyProfileDto) {
    return this.companiesService.updateMyCompany(dto);
  }

  @Delete('me/logo')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Korxona logosini o'chirish" })
  removeMyLogo() {
    return this.companiesService.removeMyLogo();
  }

  @Get(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Korxona ma'lumotlari" })
  findOne(@Param('id') id: string) {
    return this.companiesService.findOne(id);
  }

  @Post()
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Yangi korxona yaratish' })
  create(@Body() dto: CreateCompanyDto) {
    return this.companiesService.create(dto);
  }

  @Patch(':id')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxonani yangilash' })
  update(@Param('id') id: string, @Body() dto: UpdateCompanyDto) {
    return this.companiesService.update(id, dto);
  }
}
