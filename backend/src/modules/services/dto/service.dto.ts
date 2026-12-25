import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  ValidateIf,
  ValidateNested,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { RATE_EFFECTIVE_PATTERN } from '../../payroll/rate-change/rate-change-rules';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { SERVICE_ADDONS_MAX } from '../../../common/utils/service-addons.util';
import { SERVICE_ITEM_KINDS } from '../../../common/settings/service-catalog';
import {
  ServiceFulfillmentScope,
  ServiceUnitType,
} from '../../../common/enums';
import type { MultiJobPolicy } from '../../../common/settings/place-areas';

/** Xizmat tavsifining eng ko'p uzunligi — bot javobi tor. */
export const SERVICE_DESCRIPTION_MAX = 500;

export class CreateServiceDto {
  /** Hisobotdagi nomi. Bo'sh — kategoriya va turidan tuziladi (`autoServiceName`). */
  @ApiPropertyOptional()
  @ValidateIf((dto: CreateServiceDto) => !dto.itemName?.trim())
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiProperty()
  @IsNumber()
  pricePerUnit: number;

  @ApiPropertyOptional({
    description:
      'Joyida yuvish narxi (faqat «ikkalasi» doirasida). null — olib ketib yuvish narxi bilan bir xil',
    nullable: true,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSitePricePerUnit?: number | null;

  @ApiPropertyOptional({
    description:
      'Tezkor yuvish narxi (faqat olib ketib yuvishda). null — standart narx bilan bir xil',
    nullable: true,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  expressPricePerUnit?: number | null;

  @ApiProperty({ enum: ServiceUnitType })
  @IsEnum(ServiceUnitType)
  unitType: ServiceUnitType;

  @ApiPropertyOptional({
    enum: ServiceFulfillmentScope,
    description: 'Olib ketib / joyida / ikkalasi',
  })
  @IsOptional()
  @IsEnum(ServiceFulfillmentScope)
  fulfillmentScope?: ServiceFulfillmentScope;

  @ApiPropertyOptional({ description: 'Yuvuvchiga shu xizmat uchun haq' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  washerRate?: number;

  @ApiPropertyOptional({ description: 'Qadoqlovchiga shu xizmat uchun haq' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  packagerRate?: number;

  @ApiPropertyOptional({
    description: 'Joyida yuvuvchiga shu xizmat uchun haq',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSiteWasherRate?: number;

  @ApiPropertyOptional({
    description:
      "Mijozga qisqa tavsif (bot AI shundan aytadi). Bo'sh — tavsif yo'q",
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(SERVICE_DESCRIPTION_MAX)
  description?: string | null;

  @ApiPropertyOptional({
    description: "Buyum nomi («Gilam») — mijoz ko'radi",
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  itemName?: string | null;

  @ApiPropertyOptional({
    description: 'Buyumning turi («2 kishilik»); bo‘sh — turi yo‘q',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  variantName?: string | null;

  @ApiPropertyOptional({
    description: 'O‘lchami («2 kishilik»); berilsa `variantName` shundan tuziladi',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  sizeName?: string | null;

  @ApiPropertyOptional({ description: 'Turi («Qalin»)', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  typeName?: string | null;

  @ApiPropertyOptional({
    description: 'Qo‘shimcha xizmatlar: [{id?, name, price, leg}]',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SERVICE_ADDONS_MAX)
  addons?: unknown[];

  @ApiPropertyOptional({ enum: SERVICE_ITEM_KINDS, nullable: true })
  @IsOptional()
  @IsIn([...SERVICE_ITEM_KINDS])
  itemKind?: string | null;

  @ApiPropertyOptional({
    description:
      'Boshqa tillardagi matn: {ru:{name,itemName,variantName,description}, en:{…}}',
  })
  @IsOptional()
  @IsObject()
  translations?: Record<string, unknown>;
}

export class UpdateServiceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  pricePerUnit?: number;

  @ApiPropertyOptional({
    description:
      'Joyida yuvish narxi (faqat «ikkalasi» doirasida). null — olib ketib yuvish narxi bilan bir xil',
    nullable: true,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSitePricePerUnit?: number | null;

  @ApiPropertyOptional({
    description:
      'Tezkor yuvish narxi (faqat olib ketib yuvishda). null — standart narx bilan bir xil',
    nullable: true,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  expressPricePerUnit?: number | null;

  @ApiPropertyOptional({ enum: ServiceUnitType })
  @IsOptional()
  @IsEnum(ServiceUnitType)
  unitType?: ServiceUnitType;

  @ApiPropertyOptional({ enum: ServiceFulfillmentScope })
  @IsOptional()
  @IsEnum(ServiceFulfillmentScope)
  fulfillmentScope?: ServiceFulfillmentScope;

  @ApiPropertyOptional({ description: 'Yuvuvchiga shu xizmat uchun haq' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  washerRate?: number;

  @ApiPropertyOptional({ description: 'Qadoqlovchiga shu xizmat uchun haq' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  packagerRate?: number;

  @ApiPropertyOptional({
    description: 'Joyida yuvuvchiga shu xizmat uchun haq',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSiteWasherRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    description:
      "Mijozga qisqa tavsif (bot AI shundan aytadi). Bo'sh — tavsif yo'q",
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(SERVICE_DESCRIPTION_MAX)
  description?: string | null;

  @ApiPropertyOptional({
    description: "Buyum nomi («Gilam») — mijoz ko'radi",
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  itemName?: string | null;

  @ApiPropertyOptional({
    description: 'Buyumning turi («2 kishilik»); bo‘sh — turi yo‘q',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  variantName?: string | null;

  @ApiPropertyOptional({
    description: 'O‘lchami («2 kishilik»); berilsa `variantName` shundan tuziladi',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  sizeName?: string | null;

  @ApiPropertyOptional({ description: 'Turi («Qalin»)', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  typeName?: string | null;

  @ApiPropertyOptional({
    description: 'Qo‘shimcha xizmatlar: [{id?, name, price, leg}]',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SERVICE_ADDONS_MAX)
  addons?: unknown[];

  @ApiPropertyOptional({ enum: SERVICE_ITEM_KINDS, nullable: true })
  @IsOptional()
  @IsIn([...SERVICE_ITEM_KINDS])
  itemKind?: string | null;

  @ApiPropertyOptional({
    description:
      'Boshqa tillardagi matn: {ru:{name,itemName,variantName,description}, en:{…}}',
  })
  @IsOptional()
  @IsObject()
  translations?: Record<string, unknown>;

  /**
   * Ish tarifi QACHONDAN amal qiladi: `now` | `tomorrow` | `YYYY-MM-DD`.
   * Berilmasa — ertadan (`resolveRateEffective`).
   */
  @ApiPropertyOptional({
    description: 'Ish tarifi qachondan: now | tomorrow | YYYY-MM-DD',
  })
  @IsOptional()
  @IsString()
  @Matches(RATE_EFFECTIVE_PATTERN)
  rateEffectiveFrom?: string;
}

/** Kategoriya — buyum nomi bir xil xizmatlar; umumiy qismi birdan yangilanadi. */
export class UpdateServiceCategoryDto {
  @ApiProperty({ description: 'Hozirgi kaliti (`GET /services/catalog` → groupKey)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  key: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  itemName: string;

  @ApiPropertyOptional({ enum: SERVICE_ITEM_KINDS })
  @IsOptional()
  @IsIn([...SERVICE_ITEM_KINDS])
  itemKind?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  itemNameRu?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  itemNameEn?: string | null;

  @ApiPropertyOptional({ description: '[{id?, name, price, leg}]' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(SERVICE_ADDONS_MAX)
  addons?: unknown[];

  @ApiPropertyOptional({ nullable: true, description: 'Yuvish bo‘limi' })
  @IsOptional()
  @IsUUID()
  washLineId?: string | null;

  // Eslatma vaqti, cheklov emas: 0 yoki bo'sh — eslatma yo'q; ko'pi 72 soat.
  @ApiPropertyOptional({
    nullable: true,
    description: 'Odatda qancha vaqtda quriydi (daqiqa)',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(72 * 60)
  dryingMinutes?: number | null;
}

export class SaveWashLineDto {
  @ApiProperty({ example: 'Rotor' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  name: string;

  @ApiProperty({ description: 'Shu bo‘limga boradigan kategoriyalar (groupKey)' })
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  categoryKeys: string[];

  /**
   * Bo'lim bo'yicha ko'p vazifali siyosat. `null`/berilmagan — korxona
   * defaulti (`Company.defaultWorkPolicy`) qo'llaniladi.
   */
  @ApiPropertyOptional({ enum: ['separate', 'anyone'] })
  @IsOptional()
  @IsIn(['separate', 'anyone'])
  multiJobPolicy?: MultiJobPolicy | null;
}

export class WashLineWorkerDto {
  @ApiProperty({
    description: 'Yuvadigan bo‘limlari; bo‘lim ochilmagan korxonada — `all`',
  })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  wash: string[];

  @ApiProperty({ description: 'Qadoqlaydigan bo‘limlari' })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  pack: string[];

  @ApiProperty({ description: 'Qo‘shimcha ishlari (`<buyum turi>|<ish>`)' })
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  works: string[];
}

export class TemplateServiceItemDto {
  @ApiProperty()
  @IsString()
  @MaxLength(40)
  key: string;

  /**
   * Rahbar turini o'zgartirgan yoki o'zinikini qo'shgan (`key` — shu kategoriyaning
   * istalgan turi). Berilmasa — shablondagisi, `null` — turi yo'q.
   */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  variantName?: string | null;

  @ApiPropertyOptional({
    description: 'O‘lchami («2 kishilik»); berilsa `variantName` shundan tuziladi',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  sizeName?: string | null;

  @ApiPropertyOptional({ description: 'Turi («Qalin»)', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  typeName?: string | null;

  /** Qayerda yuviladi — rahbar javobi; berilmasa shablondagi odatiysi. */
  @ApiPropertyOptional({ enum: ServiceFulfillmentScope })
  @IsOptional()
  @IsEnum(ServiceFulfillmentScope)
  scope?: ServiceFulfillmentScope;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  pricePerUnit: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSitePricePerUnit?: number | null;

  @ApiPropertyOptional({
    description: 'Tezkor narxi (tsexda); null — asosiy narx',
    nullable: true,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  expressPricePerUnit?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  washerRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  packagerRate?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSiteWasherRate?: number;
}

/** Shablondan bir nechta xizmat — narx va xodim haqi bilan. */
export class CreateFromTemplatesDto {
  @ApiProperty({ type: [TemplateServiceItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(150)
  @ValidateNested({ each: true })
  @Type(() => TemplateServiceItemDto)
  items: TemplateServiceItemDto[];
}

export class ServicePriceCellDto {
  @ApiPropertyOptional({ description: 'Bor xizmat; yo‘q — yangi juftlik' })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiPropertyOptional({
    description: 'O‘lchami («2 kishilik»); berilsa `variantName` shundan tuziladi',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  sizeName?: string | null;

  @ApiPropertyOptional({ description: 'Turi («Qalin»)', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  typeName?: string | null;

  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  pricePerUnit: number;

  @ApiPropertyOptional({
    description: 'Tezkor narxi; null — asosiy narx, yo‘q — tegilmaydi',
    nullable: true,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  expressPricePerUnit?: number | null;

  @ApiPropertyOptional({
    description: 'Joyida narxi («ikkalasi» doirasida); null — asosiy narx',
    nullable: true,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSitePricePerUnit?: number | null;

  @ApiPropertyOptional({
    description: 'Yuvuvchi haqi; yo‘q — bor turda tegilmaydi',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  washerRate?: number;

  @ApiPropertyOptional({ description: 'Qadoqlovchi haqi' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  packagerRate?: number;

  @ApiPropertyOptional({ description: 'Joyida yuvuvchi haqi' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  onSiteWasherRate?: number;
}

/** Kategoriyaning «Narxlar» oynasi: o'lcham × tur. */
export class UpdateServicePricesDto {
  @ApiProperty({ description: 'Kategoriya kaliti (`groupKey`)' })
  @IsString()
  key: string;

  @ApiProperty({ type: [ServicePriceCellDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ServicePriceCellDto)
  cells: ServicePriceCellDto[];

  /**
   * Narxi olib tashlanganlar. Ro'yxatda yo'q xizmat tegilmaydi: oyna ochiq
   * turganda qo'shilgan tur jimgina o'chib ketmasin.
   */
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  removeIds: string[];

  /** Bor turlarning haqi qachondan; berilmasa — ertadan. Yangi tur darhol o'z haqida. */
  @ApiPropertyOptional({
    description: 'Ish tarifi qachondan: now | tomorrow | YYYY-MM-DD',
  })
  @IsOptional()
  @IsString()
  @Matches(RATE_EFFECTIVE_PATTERN)
  rateEffectiveFrom?: string;
}
