import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ServicesListQueryDto } from './dto/services-list-query.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { UserRole } from '../../common/enums';
import {
  CreateFromTemplatesDto,
  CreateServiceDto,
  UpdateServiceCategoryDto,
  UpdateServiceDto,
  UpdateServicePricesDto,
} from './dto/service.dto';
import { ServicesService } from './services.service';

@ApiTags('Xizmatlar')
@ApiBearerAuth()
@Controller('services')
@UseGuards(RolesGuard)
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Get()
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  findAll(@Query() query: ServicesListQueryDto) {
    return this.servicesService.findAll(query);
  }

  @Get('catalog')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Hamma xizmat, kategoriya kaliti bilan' })
  catalog() {
    return this.servicesService.catalog();
  }

  @Patch('category')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Kategoriya: nomi, rasmi va qo‘shimchalari — hamma turiga' })
  updateCategory(
    @Body() dto: UpdateServiceCategoryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.servicesService.updateCategory(dto, user);
  }

  @Put('category/prices')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Kategoriya narxlari va ishchi haqi: o‘lcham × tur' })
  updatePrices(
    @Body() dto: UpdateServicePricesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.servicesService.updatePrices(dto, user);
  }

  @Delete('category')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Kategoriyani hamma turi bilan o‘chirish' })
  removeCategory(@Query('key') key: string) {
    return this.servicesService.removeCategory(key);
  }

  @Get('archive')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Arxivdagi turlar' })
  archive() {
    return this.servicesService.archive();
  }

  @Get('templates')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Tayyor xizmat shablonlari (korxonada yo‘qlari)' })
  templates() {
    return this.servicesService.templates();
  }

  @Post('from-templates')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Shablondan xizmatlar qo‘shish (narx bilan)' })
  createFromTemplates(@Body() dto: CreateFromTemplatesDto) {
    return this.servicesService.createFromTemplates(dto);
  }

  @Get(':id')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN, UserRole.DRIVER)
  findOne(@Param('id') id: string) {
    return this.servicesService.findOne(id);
  }

  @Post()
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Yangi xizmat turi qo'shish" })
  create(@Body() dto: CreateServiceDto) {
    return this.servicesService.create(dto);
  }

  @Patch(':id')
  @Roles(UserRole.COMPANY_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateServiceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.servicesService.update(id, dto, user);
  }

  @Post(':id/restore')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Arxivdan qaytarish (o‘chirilgan holatda)' })
  restore(@Param('id') id: string) {
    return this.servicesService.restore(id);
  }

  @Delete(':id')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Xizmatni o'chirish; buyurtmada ishlatilgani arxivga" })
  remove(@Param('id') id: string) {
    return this.servicesService.remove(id);
  }
}
