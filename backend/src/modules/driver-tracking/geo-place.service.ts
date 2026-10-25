import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GeoPlace } from '../../entities/geo-place.entity';
import {
  mergeAddresses,
  placeKey,
  shortPlaceName,
  type NominatimAddress,
} from './geo-place-rules';

/** Nominatim siyosati — sekundiga ko'pi bilan bitta so'rov. */
const MIN_GAP_MS = 1100;
/** Topilmagan joy shuncha vaqtdan keyin qayta so'raladi. */
const RETRY_NULL_MS = 24 * 3600_000;
const MAX_POINTS = 40;

/**
 * Joy nomi (qishloq, mahalla, tuman) — mashina «hozir qayerda» va
 * to'xtashlar uchun. Bazadagi keshdan darrov qaytadi; yo'g'i FONDA navbat
 * bilan (sekundiga bittadan) so'raladi — so'rov kutib qolmaydi, mijoz
 * `pending` bo'lsa biroz keyin qayta so'raydi.
 */
@Injectable()
export class GeoPlaceService {
  private readonly logger = new Logger(GeoPlaceService.name);
  private chain: Promise<void> = Promise.resolve();
  private lastAt = 0;
  private readonly inFlight = new Set<string>();

  constructor(
    @InjectRepository(GeoPlace)
    private readonly repo: Repository<GeoPlace>,
  ) {}

  async names(points: { lat: number; lng: number }[]) {
    const list = points
      .slice(0, MAX_POINTS)
      .map((p) => ({ ...p, ...placeKey(p.lat, p.lng) }));
    const keys = [
      ...new Map(list.map((p) => [`${p.latKey}:${p.lngKey}`, p])).values(),
    ];
    const rows = keys.length
      ? await this.repo
          .createQueryBuilder('g')
          .where(
            keys
              .map((_, i) => `(g.lat_key = :la${i} AND g.lng_key = :lo${i})`)
              .join(' OR '),
            Object.fromEntries(
              keys.flatMap((k, i) => [
                [`la${i}`, k.latKey],
                [`lo${i}`, k.lngKey],
              ]),
            ),
          )
          .getMany()
      : [];
    const cached = new Map(
      rows.map((r) => [`${Number(r.latKey)}:${Number(r.lngKey)}`, r]),
    );
    let pending = false;
    for (const k of keys) {
      const id = `${k.latKey}:${k.lngKey}`;
      const row = cached.get(id);
      const stale =
        !row ||
        (row.name === null &&
          Date.now() - row.fetchedAt.getTime() > RETRY_NULL_MS);
      if (stale) {
        pending = true;
        this.enqueue(k.latKey, k.lngKey);
      }
    }
    return {
      places: list.map((p) => ({
        lat: p.lat,
        lng: p.lng,
        name: cached.get(`${p.latKey}:${p.lngKey}`)?.name ?? null,
      })),
      pending,
    };
  }

  private enqueue(latKey: number, lngKey: number) {
    const id = `${latKey}:${lngKey}`;
    if (this.inFlight.has(id) || process.env.NODE_ENV === 'test') return;
    this.inFlight.add(id);
    this.chain = this.chain
      .then(async () => {
        // Avval bino aniqligi (18), ko'cha chiqmasa — ko'cha aniqligi (17).
        const fine = await this.fetchAddress(latKey, lngKey, 18);
        const coarse = fine?.road
          ? null
          : await this.fetchAddress(latKey, lngKey, 17);
        const name =
          shortPlaceName(mergeAddresses(fine, coarse))?.slice(0, 160) ?? null;
        await this.repo.upsert(
          {
            latKey: String(latKey),
            lngKey: String(lngKey),
            name,
            fetchedAt: new Date(),
          },
          ['latKey', 'lngKey'],
        );
      })
      .catch((err) => this.logger.warn(`Joy nomi olinmadi: ${String(err)}`))
      .finally(() => this.inFlight.delete(id));
  }

  /** Bitta Nominatim so'rovi — siyosat: soniyasiga ko'pi bilan bitta. */
  private async fetchAddress(
    lat: number,
    lng: number,
    zoom: number,
  ): Promise<NominatimAddress | null> {
    const wait = this.lastAt + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastAt = Date.now();
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      format: 'jsonv2',
      zoom: String(zoom),
      addressdetails: '1',
      'accept-language': 'uz',
    });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?${params}`,
        {
          headers: { 'User-Agent': 'Cleanet/1.0 (https://cleanet.uz)' },
          signal: ctrl.signal,
        },
      );
      if (!res.ok) return null;
      const body = (await res.json()) as { address?: NominatimAddress };
      return body.address ?? null;
    } finally {
      clearTimeout(timer);
    }
  }
}
