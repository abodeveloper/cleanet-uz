import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  CustomerAddress,
  type CustomerAddressLabel,
} from '../../entities/customer-address.entity';

/** Bir mijozda ko'pi bilan shuncha saqlangan manzil. */
export const CUSTOMER_ADDRESS_LIMIT = 10;

export type CustomerAddressInput = {
  label: CustomerAddressLabel;
  name?: string | null;
  address: string;
  lat: number;
  lng: number;
  entrance?: string | null;
  floor?: string | null;
  apartment?: string | null;
  landmark?: string | null;
  hasLift?: boolean | null;
};

export type CustomerAddressView = {
  id: string;
  label: CustomerAddressLabel;
  name: string | null;
  address: string;
  location: { lat: number; lng: number };
  entrance: string | null;
  floor: string | null;
  apartment: string | null;
  landmark: string | null;
  hasLift: boolean | null;
  /** Haydovchi o'qiydigan to'liq matn — so'rovga shu ketadi. */
  full: string;
};

const clean = (v: string | null | undefined, max: number) => {
  const t = (v ?? '').trim().slice(0, max);
  return t || null;
};

/**
 * Haydovchi uchun to'liq manzil: «Uzar ko‘chasi, 62 · 2-podyezd, 5-qavat,
 * 34-xonadon · Mo‘ljal: Makro yonida». So'rov matni o'zbekcha —
 * operator o'qiydi (Kabinetda kirillga o'giriladi).
 */
export function fullAddressText(
  a: Pick<
    CustomerAddressView,
    'address' | 'entrance' | 'floor' | 'apartment' | 'landmark' | 'hasLift'
  >,
): string {
  const parts = [
    a.entrance ? `${a.entrance}-podyezd` : null,
    a.floor ? `${a.floor}-qavat` : null,
    a.apartment ? `${a.apartment}-xonadon` : null,
  ].filter(Boolean);
  return [
    a.address,
    parts.length ? parts.join(', ') : null,
    a.landmark ? `Mo‘ljal: ${a.landmark}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 300);
}

/** «Manzillarim» — faqat O'Z manzillari (korxona + mijoz bilan chegaralangan). */
@Injectable()
export class CustomerAddressesService {
  constructor(
    @InjectRepository(CustomerAddress)
    private readonly repo: Repository<CustomerAddress>,
  ) {}

  private view(a: CustomerAddress): CustomerAddressView {
    const v = {
      id: a.id,
      label: a.label,
      name: a.name,
      address: a.address,
      location: { lat: Number(a.lat), lng: Number(a.lng) },
      entrance: a.entrance,
      floor: a.floor,
      apartment: a.apartment,
      landmark: a.landmark,
      hasLift: a.hasLift,
    };
    return { ...v, full: fullAddressText(v) };
  }

  async list(
    companyId: string,
    customerId: string,
  ): Promise<CustomerAddressView[]> {
    const rows = await this.repo.find({
      where: { companyId, customerId },
      order: { createdAt: 'ASC' },
    });
    // Uy birinchi, keyin ishxona, keyin boshqalar.
    const rank: Record<string, number> = { home: 0, work: 1, other: 2 };
    return rows
      .sort((a, b) => (rank[a.label] ?? 3) - (rank[b.label] ?? 3))
      .map((a) => this.view(a));
  }

  private values(input: CustomerAddressInput) {
    if (!Number.isFinite(input.lat) || !Number.isFinite(input.lng)) {
      throw new BadRequestException('Xaritadagi nuqta kerak');
    }
    const address = clean(input.address, 300);
    if (!address) throw new BadRequestException('Manzil kerak');
    return {
      label: input.label,
      name: input.label === 'other' ? clean(input.name, 40) : null,
      address,
      lat: input.lat.toFixed(7),
      lng: input.lng.toFixed(7),
      entrance: clean(input.entrance, 10),
      floor: clean(input.floor, 10),
      apartment: clean(input.apartment, 10),
      landmark: clean(input.landmark, 150),
      hasLift: input.hasLift ?? null,
    };
  }

  async create(
    companyId: string,
    customerId: string,
    input: CustomerAddressInput,
  ): Promise<CustomerAddressView> {
    const count = await this.repo.count({ where: { companyId, customerId } });
    if (count >= CUSTOMER_ADDRESS_LIMIT) {
      throw new BadRequestException(
        `Ko‘pi bilan ${CUSTOMER_ADDRESS_LIMIT} ta manzil saqlash mumkin`,
      );
    }
    const saved = await this.repo.save(
      this.repo.create({ companyId, customerId, ...this.values(input) }),
    );
    return this.view(saved);
  }

  async update(
    companyId: string,
    customerId: string,
    id: string,
    input: CustomerAddressInput,
  ): Promise<CustomerAddressView> {
    const row = await this.repo.findOne({
      where: { id, companyId, customerId },
    });
    if (!row) throw new NotFoundException('Manzil topilmadi');
    Object.assign(row, this.values(input));
    return this.view(await this.repo.save(row));
  }

  /**
   * Botdagi «📍» — joy + nom. «Uy» va «Ishxona» bittadan: shu nomli manzil
   * bo'lsa NUQTASI yangilanadi (podyezd va mo'ljal qoladi), aks holda yangisi.
   */
  async saveFromBot(
    companyId: string,
    customerId: string,
    input: {
      label: CustomerAddressLabel;
      name: string | null;
      address: string;
      lat: number;
      lng: number;
    },
  ): Promise<CustomerAddressView> {
    if (input.label !== 'other') {
      const row = await this.repo.findOne({
        where: { companyId, customerId, label: input.label },
        order: { createdAt: 'ASC' },
      });
      if (row) {
        const v = this.values({ ...input, name: null });
        Object.assign(row, { address: v.address, lat: v.lat, lng: v.lng });
        return this.view(await this.repo.save(row));
      }
    }
    return this.create(companyId, customerId, input);
  }

  async remove(
    companyId: string,
    customerId: string,
    id: string,
  ): Promise<{ ok: true }> {
    const res = await this.repo.delete({ id, companyId, customerId });
    if (!res.affected) throw new NotFoundException('Manzil topilmadi');
    return { ok: true };
  }
}
