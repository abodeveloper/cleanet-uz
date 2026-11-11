import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsString, MaxLength, MinLength } from 'class-validator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import { TenantService } from '../../common/services/tenant.service';
import { GeocodeService } from './geocode.service';

class GeoSearchQueryDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  q: string;
}

class GeoReverseQueryDto {
  @Type(() => Number)
  @IsNumber()
  lat: number;

  @Type(() => Number)
  @IsNumber()
  lng: number;
}

/** Manzilni kim aniqlaydi — ofis + haydovchi + joyida yuvuvchi. */
const GEO_ROLES = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.CASHIER,
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
];

@ApiTags('Manzil (geokod)')
@ApiBearerAuth()
@Controller('geo')
@UseGuards(RolesGuard)
export class GeoController {
  constructor(
    private readonly geocode: GeocodeService,
    private readonly tenant: TenantService,
  ) {}

  @Get('search')
  @Roles(...GEO_ROLES)
  @ApiOperation({
    summary: 'Manzil matnini xaritada qidirish (Yandex → Nominatim)',
  })
  async search(@Query() query: GeoSearchQueryDto) {
    // Avval korxonaning xizmat hududi ichidan (belgilangan bo'lsa).
    const area = await this.geocode.areaFor(this.tenant.requireCompanyId());
    const results = await this.geocode.search(query.q, area);
    return { results };
  }

  @Get('reverse')
  @Roles(...GEO_ROLES)
  @ApiOperation({ summary: 'Koordinatadan qisqa manzil' })
  async reverse(@Query() query: GeoReverseQueryDto) {
    const result = await this.geocode.reverse(query.lat, query.lng);
    return { result };
  }
}
