import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CompaniesListQueryDto } from './dto/companies-list-query.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AllowWhenLocked } from '../../common/decorators/subscription.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { CompaniesService } from './companies.service';
import { UpdateCompanyProfileDto } from './dto/company-profile.dto';
import { CreateCompanyDto, UpdateCompanyDto } from './dto/company.dto';
import {
  CreateCompanyAdminDto,
  ResetCompanyAdminPasswordDto,
} from './dto/company-admin.dto';
import { extractRequestMeta } from '../../common/utils/request-meta.util';

@ApiTags('Korxonalar')
@ApiBearerAuth()
@Controller('companies')
@UseGuards(RolesGuard)
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Get()
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Barcha korxonalarni olish (Super Admin)' })
  findAll(@Query() query: CompaniesListQueryDto) {
    return this.companiesService.findAll(query);
  }

  // Blok ekranida ham korxona nomi/logosi ko'rinsin.
  @Get('branding')
  @AllowWhenLocked()
  // Kassir ham shu ro'yxatda bo'lishi SHART: javobda kechish limiti,
  // amal huquqlari va maydon qoidalari bor — ularsiz kassa oynasi
  // noto'g'ri ishlaydi (403 tufayli kechish bo'limi umuman chiqmasdi).
  @Roles(
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.ON_SITE_WASHER,
    UserRole.PACKAGER,
  )
  @ApiOperation({ summary: 'Korxona brendi (logo va nom)' })
  getBranding(@CurrentUser() user: AuthUser) {
    return this.companiesService.getBranding(user);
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

  @Post('me/telegram-bot/reconnect')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijoz botini qayta ulash' })
  reconnectMyBot() {
    return this.companiesService.reconnectMyBot();
  }

  @Delete('me/logo')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Korxona logosini o'chirish" })
  removeMyLogo() {
    return this.companiesService.removeMyLogo();
  }

  // FAQAT super admin: bu yerda korxona yozuvi xom holda qaytadi (bot tokeni,
  // telefoniya kalitlari). Korxona rahbari o'z ma'lumotini `GET /companies/me`
  // dan oladi — u tenant konteksti bilan chegaralangan va sirlarni yashiradi.
  @Get(':id')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: "Korxona ma'lumotlari (Super Admin)" })
  findOne(@Param('id') id: string) {
    return this.companiesService.findOne(id);
  }

  @Post()
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Yangi korxona yaratish' })
  create(@Body() dto: CreateCompanyDto, @CurrentUser() user: AuthUser) {
    return this.companiesService.create(dto, user);
  }

  @Patch(':id')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxonani yangilash' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCompanyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.companiesService.update(id, dto, user);
  }

  // Rahbari yo'q korxona — o'lik korxona: unga kirish imkoni qolmaydi.
  // Tuzatish faqat platformada mumkin (korxona ichida qiladigan odam yo'q).
  @Post(':id/admins')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxonaga rahbar tayinlash' })
  createAdmin(
    @Param('id') id: string,
    @Body() dto: CreateCompanyAdminDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.companiesService.createCompanyAdmin(
      id,
      dto,
      user,
      extractRequestMeta(req),
    );
  }

  @Post(':id/admins/reset-password')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxona rahbari parolini tiklash' })
  resetAdminPassword(
    @Param('id') id: string,
    @Body() dto: ResetCompanyAdminPasswordDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.companiesService.resetCompanyAdminPassword(
      id,
      dto,
      user,
      extractRequestMeta(req),
    );
  }

  @Get(':id/usage')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: "Korxonadagi ish ma'lumoti hajmi" })
  getUsage(@Param('id') id: string) {
    return this.companiesService.getUsage(id);
  }

  @Get(':id/overview')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary: "Korxona kartochkasi (statistika va sozlamalar — faqat ko'rish)",
  })
  getOverview(@Param('id') id: string) {
    return this.companiesService.getOverview(id);
  }

  @Post(':id/archive')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: "Korxonani arxivlash (ma'lumot saqlanadi)" })
  archive(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.companiesService.archive(id, user, true);
  }

  @Post(':id/restore')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxonani arxivdan qaytarish' })
  restore(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.companiesService.archive(id, user, false);
  }

  @Get(':id/export')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary: "Korxona ma'lumotlarini JSON sifatida yuklab olish",
  })
  async exportData(@Param('id') id: string, @Res() res: Response) {
    const data = await this.companiesService.exportData(id);
    const slug =
      data.company.name.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60) ||
      'korxona';
    const date = new Date().toISOString().slice(0, 10);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${slug}-${date}.json"`,
    );
    res.send(JSON.stringify(data, null, 2));
  }

  @Delete(':id')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary: "Korxonani o'chirish (faqat ish ma'lumoti bo'lmasa)",
  })
  remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Query('confirmName') confirmName?: string,
  ) {
    return this.companiesService.remove(id, user, confirmName);
  }
}
