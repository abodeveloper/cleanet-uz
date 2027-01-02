import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CompanyFeaturesService } from '../../common/services/company-features.service';
import { TenantService } from '../../common/services/tenant.service';
import { Company } from '../../entities/company.entity';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { UpdateCompanyRahmatSettingsDto } from './dto/company-rahmat.dto';
import {
  RahmatApiError,
  RahmatClient,
  type RahmatCredentials,
} from './rahmat.client';

export type CompanyRahmatConfig = RahmatCredentials & {
  mxik: string;
  packageCode: string;
  vatPercent: number;
};

type RahmatColumns = Pick<
  Company,
  | 'rahmatApplicationId'
  | 'rahmatSecretKey'
  | 'rahmatStoreId'
  | 'rahmatMxik'
  | 'rahmatPackageCode'
  | 'rahmatVatPercent'
>;

/** Kalitlar va soliq kodlari to'liqmi; biri yo'q bo'lsa — `null`. */
export function readRahmatConfig(c: RahmatColumns): CompanyRahmatConfig | null {
  const applicationId = c.rahmatApplicationId?.trim();
  const secretKey = c.rahmatSecretKey?.trim();
  const storeId = c.rahmatStoreId?.trim();
  const mxik = c.rahmatMxik?.trim();
  const packageCode = c.rahmatPackageCode?.trim();
  if (!applicationId || !secretKey || !storeId || !mxik || !packageCode)
    return null;
  return {
    applicationId,
    secretKey,
    storeId,
    mxik,
    packageCode,
    vatPercent: c.rahmatVatPercent ?? 0,
  };
}

/** Korxonaning Rahmat sozlamasi. Pul korxonaning O'Z Rahmat hisobiga tushadi. */
@Injectable()
export class CompanyRahmatService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly tenantService: TenantService,
    private readonly platformSettings: PlatformSettingsService,
    private readonly features: CompanyFeaturesService,
    private readonly client: RahmatClient,
  ) {}

  async getSettings() {
    const c = await this.requireCompany();
    const configured = readRahmatConfig(c) !== null;
    const reachable = Boolean(
      await this.platformSettings.getPublicApiBaseUrl(),
    );
    return {
      enabled: c.rahmatOnlineEnabled,
      applicationId: c.rahmatApplicationId,
      storeId: c.rahmatStoreId,
      hasSecretKey: Boolean(c.rahmatSecretKey?.trim()),
      mxik: c.rahmatMxik,
      packageCode: c.rahmatPackageCode,
      vatPercent: c.rahmatVatPercent,
      configured,
      ready: c.rahmatOnlineEnabled && configured && reachable,
      /** Yoqilsa Click tugmasi o'rnini oladi — rahbar buni oldindan bilsin. */
      replacesClick: c.clickOnlineEnabled,
    };
  }

  async updateSettings(dto: UpdateCompanyRahmatSettingsDto) {
    const c = await this.requireCompany();
    const text = (v: string) => v.trim() || null;
    if (dto.applicationId !== undefined)
      c.rahmatApplicationId = text(dto.applicationId);
    if (dto.storeId !== undefined) c.rahmatStoreId = text(dto.storeId);
    if (dto.mxik !== undefined) c.rahmatMxik = text(dto.mxik);
    if (dto.packageCode !== undefined)
      c.rahmatPackageCode = text(dto.packageCode);
    if (dto.vatPercent !== undefined) c.rahmatVatPercent = dto.vatPercent;
    if (dto.secretKey?.trim()) c.rahmatSecretKey = dto.secretKey.trim();

    const turningOn = dto.enabled === true && !c.rahmatOnlineEnabled;
    if (dto.enabled !== undefined) c.rahmatOnlineEnabled = dto.enabled;

    if (c.rahmatOnlineEnabled && !readRahmatConfig(c)) {
      throw new BadRequestException(
        'Rahmat’ni yoqish uchun ilova raqami, maxfiy kalit, kassa raqami, MXIK va qadoq kodini kiriting',
      );
    }
    if (turningOn) {
      // Tarifda bitta «onlayn to'lov» huquqi — qaysi tizim ekani muhim emas.
      await this.features.assert(c.id, 'click_online');
      if (!(await this.platformSettings.getPublicApiBaseUrl())) {
        throw new BadRequestException(
          'Serverning tashqi manzili sozlanmagan — Cleanet’ga murojaat qiling',
        );
      }
      // Noto'g'ri kalit bilan yoqilsa Click tugmasi yo'qolib, o'rniga ishlamaydigani chiqardi.
      await this.assertCredentials(c);
    }
    await this.companyRepo.save(c);
    return this.getSettings();
  }

  /** Saqlangan kalitlar bilan Rahmat'ga kirib ko'radi. */
  async check(): Promise<{ ok: true }> {
    await this.assertCredentials(await this.requireCompany());
    return { ok: true };
  }

  private async assertCredentials(c: Company): Promise<void> {
    const cfg = readRahmatConfig(c);
    if (!cfg)
      throw new BadRequestException('Avval hamma maydonni to‘ldirib saqlang');
    try {
      await this.client.checkCredentials(cfg);
    } catch (err) {
      const rejected =
        err instanceof RahmatApiError &&
        /^(HTTP_40[013]|ERROR_)/.test(err.code);
      throw new BadRequestException(
        rejected
          ? 'Rahmat kalitlarni qabul qilmadi — ilova raqami va maxfiy kalitni tekshiring'
          : 'Rahmat javob bermadi — birozdan keyin qayta urinib ko‘ring',
      );
    }
  }

  /**
   * Yoqilgan-yoqilmaganidan qat'i nazar kalitlar: Rahmat o'chirilgach ham oldin
   * ochilgan hisobning xabari kelishi mumkin, imzosini tekshirish shart.
   */
  async configFor(companyId: string): Promise<CompanyRahmatConfig | null> {
    const c = await this.companyRepo.findOne({ where: { id: companyId } });
    return c ? readRahmatConfig(c) : null;
  }

  private async requireCompany(): Promise<Company> {
    const c = await this.companyRepo.findOne({
      where: { id: this.tenantService.requireCompanyId() },
    });
    if (!c) throw new NotFoundException('Korxona topilmadi');
    return c;
  }
}
