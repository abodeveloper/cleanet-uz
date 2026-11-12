import { Injectable, Logger } from '@nestjs/common';
import {
  type LatLng,
  type RouteLeg,
  approxLeg,
  osrmCoords,
  pairKey,
  parseOsrmTable,
} from './routing-rules';

/** OpenStreetMap'ning ochiq OSRM serveri; o'z serveri bo'lsa `ROUTING_URL`. */
const DEFAULT_URL = 'https://routing.openstreetmap.de/routed-car';
const CACHE_MS = 3 * 60_000;
const TIMEOUT_MS = 6_000;
/** Ochiq server siyosati — bir so'rovda ko'p bo'lmasin. */
const MAX_POINTS = 60;
/** Xizmat yiqilgach shuncha vaqt taxmin bilan ishlanadi. */
const DOWN_MS = 60_000;

/**
 * Yo'l bo'ylab masofa/vaqt — bitta `table` so'rovi bilan butun matritsa,
 * natija xotirada 3 daqiqa keshlanadi (mashina 55 m katakdan chiqmasa
 * qayta so'ralmaydi). Xizmat javob bermasa yoki o'chirilgan bo'lsa
 * (`ROUTING_URL=off`) — to'g'ri chiziq taxmini, `approx: true`.
 */
@Injectable()
export class RoutingService {
  private readonly logger = new Logger(RoutingService.name);
  private readonly cache = new Map<
    string,
    { leg: RouteLeg | null; at: number }
  >();
  /**
   * Xizmat yiqilgan bo'lsa shu paytgacha qayta urinilmaydi — har so'rov
   * kutib (taymaut) taxminga tushardi va reys/taqsimlash oynasi o'nlab
   * soniya osilib qolardi.
   */
  private downUntil = 0;

  private get url(): string | null {
    const v = process.env.ROUTING_URL?.trim();
    if (v === 'off' || process.env.NODE_ENV === 'test') return null;
    return (v || DEFAULT_URL).replace(/\/$/, '');
  }

  /**
   * Yo'l xizmati YOQILGAN (sozlamada o'chirilmagan). Yoqilgan xizmat javob
   * bermay taxminga tushsa — bu nosozlik, avtomatik qaror unga tayanmaydi;
   * ataylab o'chirilgan bo'lsa taxmin — kutilgan ish tartibi.
   */
  get enabled(): boolean {
    return this.url != null;
  }

  /** [manba][manzil]; yo'l topilmasa ham taxmin qaytadi (hech qachon bo'sh emas). */
  async matrix(sources: LatLng[], dests: LatLng[]): Promise<RouteLeg[][]> {
    const now = Date.now();
    const out: (RouteLeg | null | undefined)[][] = sources.map((s) =>
      dests.map((d) => {
        const hit = this.cache.get(pairKey(s, d));
        return hit && now - hit.at < CACHE_MS ? hit.leg : undefined;
      }),
    );
    const missing = out.some((row) => row.some((c) => c === undefined));
    if (
      missing &&
      this.url &&
      now >= this.downUntil &&
      sources.length + dests.length <= MAX_POINTS
    ) {
      const fetched = await this.fetchTable(sources, dests);
      if (fetched) {
        fetched.forEach((row, i) =>
          row.forEach((leg, j) => {
            this.cache.set(pairKey(sources[i], dests[j]), { leg, at: now });
            out[i][j] = leg;
          }),
        );
      }
    }
    if (this.cache.size > 5_000) this.cache.clear();
    return out.map((row, i) =>
      row.map((c, j) => c ?? approxLeg(sources[i], dests[j])),
    );
  }

  private async fetchTable(sources: LatLng[], dests: LatLng[]) {
    const all = [...sources, ...dests];
    const params = new URLSearchParams({
      sources: sources.map((_, i) => i).join(';'),
      destinations: dests.map((_, j) => sources.length + j).join(';'),
      annotations: 'distance,duration',
    });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(
        `${this.url}/table/v1/driving/${osrmCoords(all)}?${params}`,
        {
          headers: { 'User-Agent': 'Cleanet/1.0 (https://cleanet.uz)' },
          signal: ctrl.signal,
        },
      );
      if (!res.ok) {
        if (res.status >= 500 || res.status === 429) this.downUntil = Date.now() + DOWN_MS;
        return null;
      }
      return parseOsrmTable(await res.json(), sources.length, dests.length);
    } catch (err) {
      this.downUntil = Date.now() + DOWN_MS;
      this.logger.warn(`Yo'l xizmati javob bermadi: ${String(err)}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
