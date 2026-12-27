import {
  CustomerAppBirthDateDto,
  CustomerAppBonusUseDto,
} from '../bonus/dto/bonus.dto';
import { BonusService } from '../bonus/bonus.service';
import { CustomerGiftsService } from '../bonus/customer-gifts.service';
import { customerQrCode } from '../bonus/customer-qr';
import { availableGifts } from '../bonus/order-gift';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ForbiddenException,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CUSTOMER_VOICE_MAX_BYTES } from '../customer-bot-ai/customer-voice-rules';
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
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Public } from '../../common/decorators/roles.decorator';
import {
  CUSTOMER_CANCEL_REASONS,
  type CustomerCancelReason,
} from '../../entities/customer-order-request.entity';
import { OrderFulfillmentMode, OrderType } from '../../common/enums';
import {
  RATING_REASONS,
  type RatingReason,
} from '../../common/settings/customer-bot';
import { CustomerAppAnnouncementsService } from './customer-app-announcements.service';
import { CustomerAppArticlesService } from './customer-app-articles.service';
import { CustomerAppService, requestLocale, type CustomerAppViewer } from './customer-app.service';
import { CustomerAddressesService } from './customer-addresses.service';
import { customerLinks } from '../customers/customer-links';
import { GeocodeService } from '../driver-tracking/geocode.service';
import { CustomerAppLoginService } from './customer-app-login.service';

class CustomerAppSessionDto {
  @IsString()
  @MaxLength(4096)
  initData: string;

  /** Kabinet hozir raqam so'raydi (`requestContact`) — bot kontaktni Kabinet uchun ulaydi. */
  @IsOptional()
  @IsBoolean()
  expectContact?: boolean;
}

class CustomerAppPhoneDto {
  @IsString()
  @MaxLength(32)
  phone: string;
}

class CustomerAppCodeDto extends CustomerAppPhoneDto {
  @IsString()
  @MaxLength(8)
  code: string;
}

class CustomerAppTgNonceDto {
  @IsString()
  @MaxLength(64)
  nonce: string;
}

class PointDto {
  @IsLatitude()
  lat: number;

  @IsLongitude()
  lng: number;
}

class CustomerAppRequestDto {
  /** Standart yoki tezkor — server faqat tezkor narxi bor sex xizmatida oladi. */
  @IsOptional()
  @IsIn(Object.values(OrderType))
  orderType?: OrderType | null;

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

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => CustomerAppRequestItemDto)
  items?: CustomerAppRequestItemDto[];

  /** Forma e'londan ochilgan (`?ann=`) — murojaat manbasi. */
  @IsOptional()
  @IsUUID('4')
  announcementId?: string | null;

  /** Forma maqola ostidan ochilgan (`?art=`). */
  @IsOptional()
  @IsUUID('4')
  articleId?: string | null;

  /** Formadagi «Aksiya va chegirmalar haqida SMS olaman» (mijoz o'zi belgilaydi). */
  @IsOptional()
  @IsBoolean()
  promoSms?: boolean;

  /** «Promokodingiz bormi?» — ixtiyoriy; yuborishda server tekshiradi. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  promoCode?: string | null;
}

class CustomerAppPromoCheckDto {
  @IsString()
  @MaxLength(40)
  code: string;
}

/** Har xizmat bo'yicha mijoz yozgan miqdor: o'lchamlar (m²) yoki soni. */
class CustomerAppRequestItemDto {
  @IsUUID('4')
  serviceId: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(99)
  count?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => CustomerAppSizeDto)
  sizes?: CustomerAppSizeDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID(undefined, { each: true })
  addonIds?: string[];
}

class CustomerAppSizeDto {
  @IsNumber()
  @Min(0.1)
  @Max(99)
  w: number;

  @IsNumber()
  @Min(0.1)
  @Max(99)
  l: number;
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

  @IsOptional()
  @IsIn(RATING_REASONS)
  reason?: RatingReason | null;

  /** Past bahoda — muammoli buyum(lar); bo'sh — hammasida. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  itemIds?: string[];
}

/** «Shikoyat qilish» — baho qo'yilgandan keyin ham (botdagi bilan bir yo'l). */
class CustomerAppComplaintDto {
  @IsOptional()
  @IsIn(RATING_REASONS)
  reason?: RatingReason | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  itemIds?: string[];
}

class CustomerAppAnnouncementSeenDto {
  @IsOptional()
  @IsBoolean()
  click?: boolean;
}

class CustomerAppReadDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  ids?: string[];
}

class CustomerAppAddressDto {
  @IsIn(['home', 'work', 'other'])
  label: 'home' | 'work' | 'other';

  @IsOptional()
  @IsString()
  @MaxLength(40)
  name?: string | null;

  @IsString()
  @MaxLength(300)
  address: string;

  @IsLatitude()
  lat: number;

  @IsLongitude()
  lng: number;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  entrance?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  floor?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  apartment?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  landmark?: string | null;

  @IsOptional()
  @IsBoolean()
  hasLift?: boolean | null;
}

class CustomerAppProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  fullName?: string;

  /** Qo'shimcha raqam; bo'sh satr — olib tashlash. */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone2?: string;
}

class CustomerAppCancelReasonDto {
  @IsIn([...CUSTOMER_CANCEL_REASONS])
  reason: CustomerCancelReason;
}

class CustomerAppSwitchDto {
  @IsUUID()
  customerId: string;
}

class CustomerAppPromoSmsDto {
  @IsBoolean()
  consent: boolean;
}

class CustomerAppPrivacyDto {
  /** Aksiya SMS belgisi (ixtiyoriy, boshida bo'sh). */
  @IsOptional()
  @IsBoolean()
  promoSms?: boolean;
}

class CustomerAppAiAskDto {
  @IsString()
  @MaxLength(1000)
  text: string;

  @IsOptional()
  @IsString()
  lang?: string;
}

class CustomerAppMuteDto {
  @IsBoolean()
  muted: boolean;
}

class CustomerAppLocaleDto {
  @IsIn(['uz', 'ru', 'uz-cyrl', 'uz-new', 'en'])
  locale: 'uz' | 'ru' | 'uz-cyrl' | 'uz-new' | 'en';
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
  constructor(
    private readonly app: CustomerAppService,
    private readonly addresses: CustomerAddressesService,
    private readonly geocode: GeocodeService,
    private readonly login: CustomerAppLoginService,
    private readonly announcements: CustomerAppAnnouncementsService,
    private readonly articles: CustomerAppArticlesService,
    private readonly bonusService: BonusService,
    private readonly customerGifts: CustomerGiftsService,
  ) {}

  // ─── Brauzerda (Telegramsiz) kirish ───────────────────────────────────

  @Post(':companyId/web')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: 'Brauzerdagi Kabinet — mehmon tokeni va kirish yoqilganmi' })
  web(@Param('companyId', ParseUUIDPipe) companyId: string) {
    return this.app.webBoot(companyId);
  }

  /** Javob raqam bazada bor-yo'qligidan qat'i nazar BIR XIL. */
  @Post(':companyId/login/code')
  // IP bo'yicha keng: mobil operator NAT ortida ko'p mijoz bitta IP'da.
  // Asosiy himoya — raqam va korxona chegaralari (`web-login-rules.ts`).
  @Throttle({ default: { ttl: 3_600_000, limit: 30 } })
  @ApiOperation({ summary: 'Kabinetga kirish kodi (SMS yoki bot)' })
  loginCode(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CustomerAppPhoneDto,
  ) {
    return this.login.requestLoginCode(companyId, dto.phone);
  }

  @Post(':companyId/login/verify')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Kod → brauzer sessiyasi tokeni' })
  loginVerify(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CustomerAppCodeDto,
    @Headers('user-agent') ua?: string,
  ) {
    return this.login.verifyLogin(companyId, dto.phone, dto.code, ua ?? null);
  }

  /** Telegram orqali kirish — chipta va korxona botiga havola (bepul). */
  @Post(':companyId/login/telegram')
  @Throttle({ default: { ttl: 3_600_000, limit: 30 } })
  @ApiOperation({ summary: 'Kabinetga Telegram orqali kirish — bot havolasi' })
  loginTelegram(@Param('companyId', ParseUUIDPipe) companyId: string) {
    return this.login.telegramStart(companyId);
  }

  /** Brauzer so'rab turadi: bot odamni tanigach — sessiya tokeni. */
  @Post(':companyId/login/telegram/poll')
  @Throttle({ default: { ttl: 60_000, limit: 40 } })
  @ApiOperation({ summary: 'Telegram orqali kirish holati' })
  loginTelegramPoll(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CustomerAppTgNonceDto,
    @Headers('user-agent') ua?: string,
  ) {
    return this.login.telegramPoll(companyId, dto.nonce, ua ?? null);
  }

  /**
   * Telegram ichida BOSHQA raqam bilan kirish — mehmon tokeni (Telegram
   * imzosidan) bilan: kod faqat SMS, tasdiqlansa shu Telegram kartaga ulanadi.
   */
  @Post('telegram/link/code')
  @Throttle({ default: { ttl: 3_600_000, limit: 30 } })
  @ApiOperation({ summary: 'Telegram’da boshqa raqam bilan kirish — SMS kod' })
  async telegramLinkCode(@Body() dto: CustomerAppPhoneDto, @Headers('authorization') auth?: string) {
    const v = telegramGuestOf(await this.app.resolveViewer(auth));
    return this.login.requestLoginCode(v.companyId, dto.phone, { smsOnly: true });
  }

  @Post('telegram/link/verify')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Kod to‘g‘ri — shu Telegram kartaga ulanadi' })
  async telegramLinkVerify(@Body() dto: CustomerAppCodeDto, @Headers('authorization') auth?: string) {
    const v = telegramGuestOf(await this.app.resolveViewer(auth));
    return this.login.linkTelegramByCode(v.companyId, v.chatId, dto.phone, dto.code);
  }

  @Post('logout')
  @ApiOperation({ summary: 'Brauzer sessiyasini yopish' })
  async logout(@Headers('authorization') auth?: string) {
    return this.login.logout(await this.app.resolve(auth, { consentFree: true }));
  }

  /** Yaqinining kartasini kuzatish — kod karta EGASIGA boradi (rozilik). */
  @Post('family/code')
  @Throttle({ default: { ttl: 3_600_000, limit: 10 } })
  @ApiOperation({ summary: 'Oila a‘zosining kartasini kuzatish — kod egasiga' })
  async familyCode(@Body() dto: CustomerAppPhoneDto, @Headers('authorization') auth?: string) {
    return this.login.requestFamilyCode(await this.app.resolve(auth), dto.phone);
  }

  @Post('family/verify')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Egasi aytgan kod → kuzatish ochiladi' })
  async familyVerify(@Body() dto: CustomerAppCodeDto, @Headers('authorization') auth?: string) {
    return this.login.verifyFamily(await this.app.resolve(auth), dto.phone, dto.code);
  }

  @Post(':companyId/session')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({ summary: 'Telegram initData → mijoz tokeni' })
  session(
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: CustomerAppSessionDto,
  ) {
    return this.app.session(companyId, dto.initData, {
      expectContact: dto.expectContact === true,
    });
  }

  @Get('me')
  @ApiOperation({ summary: 'Hisob, faol buyurtmalar va ro‘yxat' })
  async me(
    @Headers('authorization') auth?: string,
    @Query('lang') lang?: string,
  ) {
    // Mehmon (raqamsiz) — shaxsiy ma'lumotsiz bosh ekran.
    const v = await this.app.resolveViewer(auth);
    return v.kind === 'guest'
      ? this.app.guestOverview(v.companyId, v.chatId, requestLocale(lang))
      : this.app.overview(v.ctx, requestLocale(lang));
  }

  @Get('catalog')
  @ApiOperation({ summary: 'Narxlar va aloqa' })
  async catalog(
    @Headers('authorization') auth?: string,
    @Query('lang') lang?: string,
  ) {
    return this.app.catalog(
      CustomerAppService.scopeOf(await this.app.resolveViewer(auth)),
      requestLocale(lang),
    );
  }

  @Get('announcements')
  @ApiOperation({ summary: 'Amaldagi e’lonlar (aksiya, yangilik)' })
  async announcementList(
    @Headers('authorization') auth?: string,
    @Query('lang') lang?: string,
  ) {
    return this.announcements.list(await this.app.resolveViewer(auth), requestLocale(lang));
  }

  @Get('announcements/:id')
  @ApiOperation({ summary: 'E’lon sahifasi' })
  async announcement(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') auth?: string,
    @Query('lang') lang?: string,
  ) {
    return this.announcements.one(await this.app.resolveViewer(auth), id, requestLocale(lang));
  }

  @Post('announcements/:id/seen')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: 'E’lonni ko‘rdi / tugmasini bosdi (mehmon sanalmaydi)' })
  async announcementSeen(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CustomerAppAnnouncementSeenDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.announcements.seen(await this.app.resolveViewer(auth), id, dto.click === true);
  }

  @Get('articles')
  @ApiOperation({ summary: 'Maqolalar (foydali maslahatlar)' })
  async articleList(
    @Headers('authorization') auth?: string,
    @Query('lang') lang?: string,
  ) {
    return this.articles.list(await this.app.resolveViewer(auth), requestLocale(lang));
  }

  @Get('articles/:id')
  @ApiOperation({ summary: 'Maqola sahifasi' })
  async article(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') auth?: string,
    @Query('lang') lang?: string,
  ) {
    return this.articles.one(await this.app.resolveViewer(auth), id, requestLocale(lang));
  }

  @Post('articles/:id/seen')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: 'Maqolani o‘qidi (mehmon sanalmaydi)' })
  async articleSeen(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') auth?: string,
  ) {
    return this.articles.seen(await this.app.resolveViewer(auth), id);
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

  @Get('ai/chat')
  @ApiOperation({ summary: 'Kabinet AI suhbati — yoqilganmi va tarix (faqat brauzer)' })
  async aiChat(@Headers('authorization') auth?: string) {
    return this.app.aiChatStatus(await this.app.resolve(auth));
  }

  @Post('ai/chat')
  // Model qimmat: bir daqiqada 6 ta savol (kunlik chegara AI servisida).
  @Throttle({ default: { ttl: 60_000, limit: 6 } })
  @ApiOperation({ summary: 'Kabinet AI suhbatiga savol (faqat brauzer)' })
  async aiAsk(
    @Body() dto: CustomerAppAiAskDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.aiChatAsk(
      await this.app.resolve(auth),
      dto.text,
      requestLocale(dto.lang),
    );
  }

  @Post('ai/voice')
  @Throttle({ default: { ttl: 60_000, limit: 6 } })
  @ApiOperation({ summary: 'Kabinet mikrofoni: ovoz → matn (fayl saqlanmaydi)' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('audio', {
      storage: memoryStorage(),
      limits: { fileSize: CUSTOMER_VOICE_MAX_BYTES, files: 1 },
    }),
  )
  async aiVoice(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Headers('authorization') auth?: string,
    @Query('lang') lang?: string,
  ) {
    return this.app.aiChatVoice(
      await this.app.resolve(auth),
      file,
      requestLocale(lang),
    );
  }

  @Get('payments')
  @ApiOperation({ summary: 'To‘lovlarim — o‘z buyurtmalari bo‘yicha' })
  async payments(@Headers('authorization') auth?: string) {
    return this.app.payments(await this.app.resolve(auth));
  }

  @Get('messages')
  @ApiOperation({ summary: 'Xabarlar — botda yuborilgan xabarlar nusxasi' })
  async messages(@Headers('authorization') auth?: string, @Query('lang') lang?: string) {
    return this.app.messages(await this.app.resolve(auth), requestLocale(lang));
  }

  @Post('messages/read')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: 'Xabarlarni o‘qildi deb belgilash (ids bo‘lmasa — hammasi)' })
  async readMessages(@Body() dto: CustomerAppReadDto, @Headers('authorization') auth?: string) {
    return this.app.readMessages(await this.app.resolve(auth), dto.ids);
  }

  @Post('locale')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Til — botdagi tanlov bilan bir joy' })
  async locale(
    @Body() dto: CustomerAppLocaleDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.setLocale(
      CustomerAppService.scopeOf(await this.app.resolveViewer(auth)),
      dto.locale,
    );
  }

  @Post('requests')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Buyurtma so‘rovi (botdagi bilan bir yo‘l)' })
  async submitRequest(
    @Body() dto: CustomerAppRequestDto,
    @Headers('authorization') auth?: string,
  ) {
    const ctx = await this.app.resolve(auth);
    const result = await this.app.submitRequest(ctx, {
      fulfillmentMode: dto.fulfillmentMode ?? null,
      orderType: dto.orderType ?? null,
      serviceIds: dto.serviceIds,
      location: dto.location ?? null,
      addressText: dto.addressText ?? null,
      when: dto.when,
      comment: dto.comment ?? null,
      items: dto.items,
      promoCode: dto.promoCode ?? null,
    });
    // E'londan ochilgan forma — murojaatga qaysi e'lon ekani yoziladi.
    if (dto.announcementId) {
      await this.announcements.attachRequest(ctx, dto.announcementId, result.requestId);
    }
    if (dto.articleId) {
      await this.articles.attachRequest(ctx, dto.articleId, result.requestId);
    }
    // Rozilik faqat O'Z kartasiga (oila a'zosining kartasidan buyurtma
    // berilsa, rozilikni o'sha odam o'zi beradi).
    if (dto.promoSms === true && !ctx.family) {
      await this.app.setPromoSmsConsent(ctx, true).catch(() => undefined);
    }
    return result;
  }

  @Get('promo/bonus')
  @ApiOperation({ summary: 'Kabinetdan birinchi buyurtma bonusi (ko‘rsatish uchun)' })
  async promoBonus(@Headers('authorization') auth?: string) {
    return this.app.promoBonus(await this.app.resolve(auth));
  }

  /**
   * «Bonus va promokodlar». Faqat O'Z kartasida: yaqinining kartasini
   * kuzatayotgan odam uning bonusini ishlatmaydi va sovg'asini olmaydi.
   * Ro'yxatdan o'tgani uchun sovg'a shu yerda tushadi (bir marta, xabari bilan).
   */
  @Get('bonus')
  @ApiOperation({ summary: 'Bonus balansi va tarixi' })
  async bonus(@Headers('authorization') auth?: string) {
    const ctx = await this.app.resolve(auth);
    if (ctx.family) return { program: null, gifts: [] };
    // Xodim bergan chegirma (keyingi buyurtmaga) — bonus dasturi o'chiq
    // bo'lsa ham ko'rinadi: u dasturga bog'liq emas.
    const gifts = (
      await availableGifts(
        this.bonusService.manager,
        ctx.companyId,
        ctx.customerId,
        'all',
      )
    ).map((g) => ({
      id: g.id,
      rewardType: g.rewardType,
      rewardValue: Number(g.rewardValue),
      code: g.code,
      expiresAt: g.expiresAt?.toISOString() ?? null,
    }));
    const program = await this.bonusService.program(ctx.companyId);
    if (!program.enabled) return { program: null, gifts };
    await this.customerGifts.giveKabinetGift(ctx.companyId, ctx.customerId);
    const [view, birthDate] = await Promise.all([
      this.bonusService.viewFor(ctx.companyId, ctx.customerId),
      this.bonusService.birthDateOf(ctx.companyId, ctx.customerId),
    ]);
    return {
      program: {
        maxPayPercent: program.maxPayPercent,
        cashbackPercent: program.cashbackPercent,
        birthdayGift: program.birthdayGift,
      },
      birthDate,
      gifts,
      ...view,
    };
  }

  /**
   * «Bonus» sahifasidagi QR — mijoz kelganda ko'rsatadi, xodim skanerlab
   * mijozni topadi (`CustomerGiftsService.scan`). Faqat O'Z kartasi: yaqinini
   * kuzatayotgan odam uning nomidan kelolmaydi. Kod har daqiqada almashadi.
   */
  @Get('bonus/qr')
  @ApiOperation({ summary: 'Mijozning aylanuvchi QR kodi' })
  async bonusQr(@Headers('authorization') auth?: string) {
    const ctx = await this.app.resolve(auth);
    if (ctx.family) {
      throw new ForbiddenException('QR faqat o‘z kartangizda');
    }
    const { code, expiresAt } = customerQrCode(
      process.env.JWT_SECRET ?? '',
      ctx.companyId,
      ctx.customerId,
    );
    return { code, expiresAt: expiresAt.toISOString() };
  }

  @Post('orders/:number/bonus')
  @ApiOperation({ summary: 'Buyurtmada bonusni ishlatish yoki ishlatmaslik' })
  async orderBonus(
    @Param('number', ParseIntPipe) number: number,
    @Body() dto: CustomerAppBonusUseDto,
    @Headers('authorization') auth?: string,
  ) {
    const ctx = await this.app.resolve(auth);
    if (ctx.family) throw new ForbiddenException('Faqat o‘z kartangizda');
    return this.bonusService.setOrderBonusUse(
      ctx.companyId,
      ctx.customerId,
      number,
      dto.use,
    );
  }

  @Post('profile/birthday')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Tug‘ilgan kun (bir marta)' })
  async birthday(
    @Body() dto: CustomerAppBirthDateDto,
    @Headers('authorization') auth?: string,
  ) {
    const ctx = await this.app.resolve(auth);
    if (ctx.family) throw new ForbiddenException('Faqat o‘z kartangizda');
    return this.bonusService.setBirthDate(
      ctx.companyId,
      ctx.customerId,
      dto.date,
    );
  }

  @Get('referral')
  @ApiOperation({ summary: '«Do‘stingizni taklif qiling» — havola, mukofot, do‘stlar' })
  async referral(@Headers('authorization') auth?: string) {
    return this.app.referral(await this.app.resolve(auth));
  }

  // Kodlarni terib ko'rishga to'siq: bir daqiqada 10 urinish.
  @Post('promo/check')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Promokod shu mijozga yaraydimi' })
  async checkPromo(
    @Body() dto: CustomerAppPromoCheckDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.checkPromo(await this.app.resolve(auth), dto.code);
  }

  @Get('addresses')
  @ApiOperation({ summary: 'Manzillarim — nomlangan manzillar' })
  async listAddresses(@Headers('authorization') auth?: string) {
    const ctx = await this.app.resolve(auth);
    return this.addresses.list(ctx.companyId, ctx.customerId);
  }

  @Post('addresses')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({ summary: 'Yangi manzil saqlash' })
  async createAddress(@Body() dto: CustomerAppAddressDto, @Headers('authorization') auth?: string) {
    const ctx = await this.app.resolve(auth);
    this.app.assertOwnCard(ctx);
    return this.addresses.create(ctx.companyId, ctx.customerId, dto);
  }

  @Put('addresses/:id')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: 'Manzilni o‘zgartirish' })
  async updateAddress(
    // `card` — kartadagi, hali nomi yozilmagan manzil (`CARD_ADDRESS_ID`).
    @Param('id') id: string,
    @Body() dto: CustomerAppAddressDto,
    @Headers('authorization') auth?: string,
  ) {
    const ctx = await this.app.resolve(auth);
    this.app.assertOwnCard(ctx);
    return this.addresses.update(ctx.companyId, ctx.customerId, id, dto);
  }

  @Put('addresses/:id/main')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({ summary: 'Asosiy manzil qilish' })
  async makeMainAddress(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') auth?: string,
  ) {
    const ctx = await this.app.resolve(auth);
    this.app.assertOwnCard(ctx);
    return this.addresses.makeMain(ctx.companyId, ctx.customerId, id);
  }

  @Get('links')
  @ApiOperation({ summary: 'Ulangan hisoblarim — Telegram va Instagram' })
  async links(@Headers('authorization') auth?: string) {
    const ctx = await this.app.resolve(auth);
    this.app.assertOwnCard(ctx);
    const links = await customerLinks(this.addresses.manager, ctx.companyId, ctx.customerId);
    return { telegram: links.telegram, instagram: links.instagram };
  }

  @Delete('addresses/:id')
  @ApiOperation({ summary: 'Manzilni o‘chirish' })
  async removeAddress(@Param('id') id: string, @Headers('authorization') auth?: string) {
    const ctx = await this.app.resolve(auth);
    this.app.assertOwnCard(ctx);
    return this.addresses.remove(ctx.companyId, ctx.customerId, id);
  }

  /**
   * Xarita: matndan joy va nuqtadan manzil nomi — xodim formasi bilan BITTA
   * servis (Yandex/Nominatim navbati va kesh serverda). Qidiruv korxonaning
   * xizmat hududidan boshlanadi.
   */
  @Get('geo/search')
  @Throttle({ default: { ttl: 60_000, limit: 40 } })
  @ApiOperation({ summary: 'Manzil qidirish (xarita)' })
  async geoSearch(@Query('q') q: string | undefined, @Headers('authorization') auth?: string) {
    const ctx = CustomerAppService.scopeOf(await this.app.resolveViewer(auth));
    const query = (q ?? '').trim().slice(0, 120);
    if (query.length < 3) return [];
    const area = await this.geocode.areaFor(ctx.companyId);
    return this.geocode.search(query, area);
  }

  @Get('geo/reverse')
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @ApiOperation({ summary: 'Xaritadagi nuqtaning manzili' })
  async geoReverse(
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Headers('authorization') auth?: string,
  ) {
    await this.app.resolveViewer(auth);
    const la = Number(lat);
    const ln = Number(lng);
    if (!Number.isFinite(la) || !Number.isFinite(ln) || Math.abs(la) > 90 || Math.abs(ln) > 180) {
      return null;
    }
    return this.geocode.reverse(la, ln);
  }

  @Put('requests/:id')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'O‘z so‘rovini o‘zgartirish (operator bog‘languncha)' })
  async updateRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CustomerAppRequestDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.updateRequest(await this.app.resolve(auth), id, {
      fulfillmentMode: dto.fulfillmentMode ?? null,
      orderType: dto.orderType ?? null,
      serviceIds: dto.serviceIds,
      location: dto.location ?? null,
      addressText: dto.addressText ?? null,
      when: dto.when,
      comment: dto.comment ?? null,
      items: dto.items,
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

  @Put('profile')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Ism va qo‘shimcha raqam (mijozning o‘zi)' })
  async updateProfile(
    @Body() dto: CustomerAppProfileDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.updateProfile(await this.app.resolve(auth), dto);
  }

  /** Oila a'zosi: boshqa kartaga o'tish (o'ziniki yoki kuzatayotgani). */
  @Post('cards/switch')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: 'Kartalar orasida almashish' })
  async switchCard(@Body() dto: CustomerAppSwitchDto, @Headers('authorization') auth?: string) {
    return this.app.switchCard(await this.app.resolve(auth), dto.customerId);
  }

  @Post('cards/:customerId/mute')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({ summary: 'Oila a‘zosi kartasi xabarlarini botda o‘chirish / yoqish' })
  async muteCard(
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() dto: CustomerAppMuteDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.setFamilyMuted(await this.app.resolve(auth), customerId, dto.muted);
  }

  @Post('cards/:customerId/leave')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Oila a‘zosi kartasini kuzatishni to‘xtatish' })
  async leaveCard(
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.leaveFamily(await this.app.resolve(auth), customerId);
  }

  /** Karta egasi kuzatuvchini olib tashlaydi. */
  @Delete('followers/:linkId')
  @ApiOperation({ summary: 'Kartani kuzatadigan oila a‘zosini olib tashlash' })
  async removeFollower(
    @Param('linkId', ParseUUIDPipe) linkId: string,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.removeFollower(await this.app.resolve(auth), linkId);
  }

  /** Asosiy raqamni almashtirish — keyingi kontakt shu maqsadda (Telegram tasdig'i). */
  @Post('profile/phone')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Asosiy raqamni Telegram orqali almashtirishni boshlash' })
  async phoneChange(@Headers('authorization') auth?: string) {
    return this.app.startPhoneChange(await this.app.resolve(auth));
  }

  /** «Maxfiylik siyosati» — mehmonga ham ochiq (kirishdan oldin o'qiladi). */
  @Get('privacy')
  @ApiOperation({ summary: 'Maxfiylik siyosati (korxona nomi bilan)' })
  async privacy(@Headers('authorization') auth?: string, @Query('lang') lang?: string) {
    return this.app.privacyPolicy(
      CustomerAppService.scopeOf(await this.app.resolveViewer(auth)),
      requestLocale(lang),
    );
  }

  /** Shaxsiy ma'lumotlarga rozilik — kirgach yoki bir martalik oynada. */
  @Post('profile/privacy')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Shaxsiy ma’lumotlarga rozilik berish' })
  async acceptPrivacy(@Body() dto: CustomerAppPrivacyDto, @Headers('authorization') auth?: string) {
    return this.app.acceptPrivacy(
      await this.app.resolve(auth, { consentFree: true }),
      dto.promoSms === true,
    );
  }

  /** Aksiya va yangilik SMS'iga rozilik (mijozning o'zi). */
  @Post('profile/promo-sms')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Aksiya SMS’iga rozilik / voz kechish' })
  async promoSms(@Body() dto: CustomerAppPromoSmsDto, @Headers('authorization') auth?: string) {
    return this.app.setPromoSmsConsent(await this.app.resolve(auth), dto.consent);
  }

  /** Telegram'dagi Kabinetdan chiqish — shu Telegram hisobdan uziladi. */
  @Post('telegram/unlink')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Shu Telegram’ni hisobdan uzish (Kabinet «Chiqish»)' })
  async unlinkTelegram(@Headers('authorization') auth?: string) {
    return this.app.unlinkTelegram(await this.app.resolve(auth, { consentFree: true }));
  }

  /** Asosiy raqamni SMS kod bilan almashtirish — kod YANGI raqamga. */
  @Post('profile/phone/code')
  @Throttle({ default: { ttl: 3_600_000, limit: 10 } })
  @ApiOperation({ summary: 'Yangi raqamga tasdiqlash kodi' })
  async phoneChangeCode(@Body() dto: CustomerAppPhoneDto, @Headers('authorization') auth?: string) {
    return this.login.requestPhoneChange(await this.app.resolve(auth), dto.phone);
  }

  @Post('profile/phone/verify')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Kod to‘g‘ri — asosiy raqam almashadi' })
  async phoneChangeVerify(@Body() dto: CustomerAppCodeDto, @Headers('authorization') auth?: string) {
    return this.login.verifyPhoneChange(await this.app.resolve(auth), dto.phone, dto.code);
  }

  @Post('requests/:id/cancel-reason')
  @ApiOperation({ summary: 'Bekor qilingan so‘rov sababi (ixtiyoriy)' })
  async cancelReason(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CustomerAppCancelReasonDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.cancelReason(await this.app.resolve(auth), id, dto.reason);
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
      dto.reason ?? null,
      dto.itemIds ?? [],
    );
  }

  @Post('orders/:number/complaint')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Yakunlangan buyurtmaga shikoyat' })
  async complain(
    @Param('number', ParseIntPipe) orderNumber: number,
    @Body() dto: CustomerAppComplaintDto,
    @Headers('authorization') auth?: string,
  ) {
    return this.app.complain(
      await this.app.resolve(auth),
      orderNumber,
      dto.reason ?? null,
      dto.comment ?? null,
      dto.itemIds ?? [],
    );
  }
}

/** Telegram'dagi MEHMON (imzolangan chat bilan) — boshqa holat rad. */
function telegramGuestOf(v: CustomerAppViewer): { companyId: string; chatId: string } {
  if (v.kind !== 'guest' || !v.chatId) {
    throw new BadRequestException({ message: 'Faqat Telegram’dagi Kabinetda', code: 'NOT_TELEGRAM' });
  }
  return { companyId: v.companyId, chatId: v.chatId };
}
