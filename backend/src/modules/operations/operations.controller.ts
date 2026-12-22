import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { OperationsService } from './operations.service';

@ApiTags('Operatsiya')
@ApiBearerAuth()
@Controller('operations')
@UseGuards(RolesGuard)
export class OperationsController {
  constructor(private readonly operationsService: OperationsService) {}

  @Get('logistics')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({
    summary: 'Logistika: haydovchilarning jonli holati (kimda nima bor)',
  })
  getLogistics() {
    return this.operationsService.getLogistics();
  }

  @Get('workshop')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({
    summary: 'Tsex: yuvuvchi va qadoqlovchilarning jonli holati',
  })
  getWorkshop(@Query('washLine') washLine?: string) {
    return this.operationsService.getWorkshop(washLine);
  }

  @Get('workshop/overview')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR)
  @ApiOperation({
    summary: 'Tsex, umumiy: bo‘limlar va tsexdagi buyurtmalar, e’tibor kerak',
  })
  getWorkshopOverview() {
    return this.operationsService.getWorkshopOverview();
  }

  @Get('workshop/mine')
  @Roles(UserRole.WASHER, UserRole.PACKAGER)
  @ApiOperation({
    summary: 'Tsex xodimi: o‘z bo‘limlari, ulardagi buyurtmalar va jamoa',
  })
  getMyWorkshop(@CurrentUser() user: AuthUser) {
    return this.operationsService.getMyWorkshop(user);
  }
}
