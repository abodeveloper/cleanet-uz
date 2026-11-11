import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { extractRequestMeta } from '../../common/utils/request-meta.util';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';
import { UsersListQueryDto } from './dto/users-list-query.dto';
import { UsersService } from './users.service';
import { EmploymentService } from './employment.service';
import {
  RehireDto,
  TerminateEmploymentDto,
  UpdateEmploymentPeriodDto,
} from './dto/employment.dto';

@ApiTags('Xodimlar')
@ApiBearerAuth()
@Controller('users')
@UseGuards(RolesGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly employmentService: EmploymentService,
  ) {}

  @Get()
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({ summary: "Korxona xodimlari ro'yxati" })
  findAll(@Query() query: UsersListQueryDto) {
    return this.usersService.findAll(query);
  }

  // Rol chiplari sonlari — ro'yxat bilan bir doira (`:id` dan OLDIN).
  @Get('role-counts')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({ summary: 'Xodimlar soni rol bo\'yicha' })
  roleCounts(@Query() query: UsersListQueryDto) {
    return this.usersService.roleCounts(query);
  }

  // Xodim kartasi: kassir (hisob + natija) va menejer (natija) ham ochadi.
  // Menejer pulni ko'rmaydi — maosh maydoni javobdan olib tashlanadi.
  @Get(':id')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER, UserRole.MANAGER)
  async findOne(@Param('id') id: string, @CurrentUser() actor: AuthUser) {
    const user = await this.usersService.findOne(id);
    if (actor.role === UserRole.MANAGER) {
      const { monthlySalary: _salary, ...rest } = user as typeof user & {
        monthlySalary?: unknown;
      };
      return rest;
    }
    return user;
  }

  @Get(':id/employment')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Ish davrlari (asosiy maosh shu kunlarda)' })
  employment(@Param('id') id: string) {
    return this.employmentService.list(id);
  }

  @Post(':id/employment/terminate')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Ishdan bo'shatish — oxirgi ish kuni bilan" })
  terminate(
    @Param('id') id: string,
    @Body() dto: TerminateEmploymentDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.employmentService.terminate(id, dto, user, extractRequestMeta(req));
  }

  @Post(':id/employment/rehire')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Qayta ishga olish — yangi ish davri' })
  rehire(
    @Param('id') id: string,
    @Body() dto: RehireDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.employmentService.rehire(id, dto, user, extractRequestMeta(req));
  }

  @Patch(':id/employment/:periodId')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Ish davri sanasini tuzatish' })
  updateEmployment(
    @Param('id') id: string,
    @Param('periodId') periodId: string,
    @Body() dto: UpdateEmploymentPeriodDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.employmentService.updatePeriod(
      id,
      periodId,
      dto,
      user,
      extractRequestMeta(req),
    );
  }

  @Post()
  @Roles(UserRole.COMPANY_ADMIN)
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.usersService.create(dto, user, extractRequestMeta(req));
  }

  @Patch(':id')
  @Roles(UserRole.COMPANY_ADMIN)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.usersService.update(id, dto, user, extractRequestMeta(req));
  }

  @Delete(':id')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Xodimni o'chirish" })
  remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.usersService.remove(
      id,
      user.userId,
      user,
      extractRequestMeta(req),
    );
  }

  // Xodimning qurilmalari — telefon yo'qolsa yoki xodim ishdan ketsa rahbar
  // uni chiqara olsin.
  @Get(':id/sessions')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Xodimning faol qurilmalari' })
  sessions(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.usersService.listSessions(id, user);
  }

  @Delete(':id/sessions/:sessionId')
  @Roles(UserRole.COMPANY_ADMIN)
  @HttpCode(204)
  @ApiOperation({ summary: 'Xodimni bitta qurilmadan chiqarish' })
  async revokeSession(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ): Promise<void> {
    await this.usersService.revokeSession(id, sessionId, user, extractRequestMeta(req));
  }

  @Post(':id/sessions/revoke-all')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Xodimni barcha qurilmalardan chiqarish' })
  revokeAllSessions(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.usersService.revokeAllSessions(id, user, extractRequestMeta(req));
  }
}
