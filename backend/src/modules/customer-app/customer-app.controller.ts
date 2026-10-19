import {
  Body,
  Controller,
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
import { IsString, MaxLength } from 'class-validator';
import { Public } from '../../common/decorators/roles.decorator';
import { CustomerAppService, requestLocale } from './customer-app.service';

class CustomerAppSessionDto {
  @IsString()
  @MaxLength(4096)
  initData: string;
}

/**
 * Mijoz Telegram Mini App'i. `@Public` — xodim sessiyasi yo'q: kim
 * so'rayotgani Telegram imzosi va undan berilgan MIJOZ tokeni bilan
 * aniqlanadi (`CustomerAppService.resolve`), har endpoint uni birinchi
 * qatorda tekshiradi.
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
  @ApiOperation({ summary: 'Hisob va buyurtmalar ro‘yxati' })
  async me(
    @Headers('authorization') auth?: string,
    @Query('lang') lang?: string,
  ) {
    return this.app.overview(await this.app.resolve(auth), requestLocale(lang));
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
}
