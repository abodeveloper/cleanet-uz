import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Public } from '../../common/decorators/roles.decorator';
import { OrderFulfillmentMode } from '../../common/enums';
import { CustomerAppService, requestLocale } from './customer-app.service';

class CustomerAppSessionDto {
  @IsString()
  @MaxLength(4096)
  initData: string;
}

class PointDto {
  @IsLatitude()
  lat: number;

  @IsLongitude()
  lng: number;
}

class CustomerAppRequestDto {
  @IsOptional()
  @IsIn(Object.values(OrderFulfillmentMode))
  fulfillmentMode?: OrderFulfillmentMode | null;

  @IsArray()
  @ArrayMaxSize(30)
  @IsUUID('4', { each: true })
  serviceIds: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => PointDto)
  location?: PointDto | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  addressText?: string | null;

  @IsIn(['today', 'tomorrow', 'agree'])
  when: 'today' | 'tomorrow' | 'agree';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string | null;
}

class CustomerAppPayDto {
  @IsOptional()
  @IsBoolean()
  full?: boolean;
}

class CustomerAppRateDto {
  @IsInt()
  @Min(1)
  @Max(5)
  stars: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string | null;
}

/**
 * Mijoz Telegram Mini App'i. `@Public` — xodim sessiyasi yo'q: kim
 * so'rayotgani Telegram imzosi va undan berilgan MIJOZ tokeni bilan
 * aniqlanadi (`CustomerAppService.resolve`), `session` dan boshqa HAR
 * endpoint uni birinchi qatorda tekshiradi.
 */
@ApiTags('Mijoz ilovasi')
@Public()
@Throttle({ default: { ttl: 60_000, limit: 60 } })
@Controller('customer-app')
export class CustomerAppController {
  constructor(private readonly app: CustomerAppService) {}

  @Post(':companyId/session')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({ summary: 'Telegram initData → mijoz tokeni' })
  session(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CustomerAppSessionDto,
  ) {
    return this.app.session(companyId, dto.initData);
  }

  @Get('me')
  @ApiOperation({ summary: 'Hisob, faol buyurtmalar va ro‘yxat' })
  async me(
    @Headers('authorization') auth?: string,
    @Query('lang') lang?: string,
  ) {
    return this.app.overview(await this.app.resolve(auth), requestLocale(lang));
  }

  @Get('catalog')
  @ApiOperation({ summary: 'Narxlar va aloqa' })
  async catalog(
    @Headers('authorization') auth?: string,
    @Query('lang') lang?: string,
  ) {
    return this.app.catalog(await this.app.resolve(auth), requestLocale(lang));
  }

  @Get('orders/:number')
  @ApiOperation({ summary: 'Buyurtma tafsiloti' })
  async order(
    @Param('number', ParseIntPipe) orderNumber: number,
    @Headers('authorization') auth?: string,
    @Query('lang') lang?: string,
  ) {
    return this.app.order(
      await this.app.resolve(auth),
      orderNumber,
      requestLocale(lang),
    );
  }

  @Post('requests')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Buyurtma so‘rovi (botdagi bilan bir yo‘l)' })
  async submitRequest(
    @Body() dto: CustomerAppRequestDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.submitRequest(await this.app.resolve(auth), {
      fulfillmentMode: dto.fulfillmentMode ?? null,
      serviceIds: dto.serviceIds,
      location: dto.location ?? null,
      addressText: dto.addressText ?? null,
      when: dto.when,
      comment: dto.comment ?? null,
    });
  }

  @Delete('requests/:id')
  @ApiOperation({ summary: 'O‘z so‘rovini bekor qilish' })
  async cancelRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.cancelRequest(await this.app.resolve(auth), id);
  }

  @Post('orders/:number/pay')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Click havolasi (botdagi tugmalar bilan bir qaror)' })
  async pay(
    @Param('number', ParseIntPipe) orderNumber: number,
    @Body() dto: CustomerAppPayDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.pay(
      await this.app.resolve(auth),
      orderNumber,
      dto.full === true,
    );
  }

  @Post('orders/:number/rating')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Buyurtmaga baho' })
  async rate(
    @Param('number', ParseIntPipe) orderNumber: number,
    @Body() dto: CustomerAppRateDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.rate(
      await this.app.resolve(auth),
      orderNumber,
      dto.stars,
      dto.comment ?? null,
    );
  }
}
