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
import { CustomersListQueryDto } from './dto/customers-list-query.dto';
import { DebtorsQueryDto, UpdateDebtDueDto } from './dto/debtors-query.dto';
import { CheckCustomerPhoneQueryDto } from './dto/check-customer-phone-query.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import { CustomersService } from './customers.service';
import {
  CreateCustomerDto,
  UpdateCustomerDto,
  UpdateCustomerLocationDto,
} from './dto/customer.dto';

@ApiTags('Mijozlar')
@ApiBearerAuth()
@Controller('customers')
@UseGuards(RolesGuard)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get()
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  findAll(@Query() query: CustomersListQueryDto) {
    return this.customersService.findAll(query);
  }

  @Get('check-phone')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Telefon raqam bandligini tekshirish' })
  checkPhone(@Query() query: CheckCustomerPhoneQueryDto) {
    return this.customersService.checkPhoneAvailability(
      query.phoneNumber,
      query.excludeId,
    );
  }

  @Get('debtors')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Qarzdorlar ro'yxati" })
  findDebtors(@Query() query: DebtorsQueryDto) {
    return this.customersService.findDebtors(query);
  }

  @Get('debtors/summary')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Qarzdorlar bo'yicha umumiy ko'rsatkichlar" })
  getDebtorsSummary() {
    return this.customersService.getDebtorsSummary();
  }

  @Patch(':id/debt-due')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Qarz qaytarish va'da sanasini belgilash" })
  updateDebtDue(@Param('id') id: string, @Body() dto: UpdateDebtDueDto) {
    return this.customersService.updateDebtDue(id, dto.debtDueAt);
  }

  @Get(':id')
  @Roles(
    UserRole.OPERATOR,
    UserRole.COMPANY_ADMIN,
    UserRole.DRIVER,
    UserRole.CASHIER,
  )
  findOne(@Param('id') id: string) {
    return this.customersService.findOne(id);
  }

  @Post()
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yangi mijoz yaratish' })
  create(@Body() dto: CreateCustomerDto) {
    return this.customersService.create(dto);
  }

  @Patch(':id/location')
  @Roles(UserRole.DRIVER, UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Mijoz lokatsiyasini yangilash' })
  updateLocation(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerLocationDto,
  ) {
    return this.customersService.updateLocation(id, dto);
  }

  @Patch(':id')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  update(@Param('id') id: string, @Body() dto: UpdateCustomerDto) {
    return this.customersService.update(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.OPERATOR, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Mijozni o'chirish" })
  remove(@Param('id') id: string) {
    return this.customersService.remove(id);
  }
}
