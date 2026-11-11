import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GeoSearchCache } from '../../entities/geo-search-cache.entity';
import { Company } from '../../entities/company.entity';
import { resolveAttendanceRules } from '../../common/settings/attendance-rules';
import {
  sanitizeServiceArea,
  serviceAreaSearchBox,
  type GeoPoint,
} from '../../common/settings/service-area';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import {
  cacheQueryKey,
  latinizeHit,
  mapNominatimHit,
  normalizeSearchQuery,
  type GeocodeHit,
  type GeocodeProvider,
} from './geocode-rules';
import {
  mergeAddresses,
  shortPlaceName,
  type NominatimAddress,
} from './geo-place-rules';
import {
  mapYandexPlacesResponse,
  mapYandexResponse,
  mapYandexSuggestResponse,
  mergeYandexHits,
  SUGGEST_RESOLVE_LIMIT,
  UZ_BBOX,
  type YandexSuggestHint,
} from './yandex-geocode-rules';

type SearchBox = ReturnType<typeof serviceAreaSearchBox>;
/** Qidiruv ustuvor hududi — korxonaning xizmat hududi. */
export type SearchArea = { center: GeoPoint; radiusKm: number };

const insideBox = (h: GeocodeHit, box: SearchBox) =>
  h.lat >= box.minLat &&
  h.lat <= box.maxLat &&
  h.lng >= box.minLng &&
  h.lng <= box.maxLng;

/** Nominatim siyosati — sekundiga ko‘pi bilan bitta so‘rov (joy nomi bilan ulashiladi). */
const MIN_GAP_MS = 1100;
const SEARCH_LIMIT = 5;
/** Kesh muddati — 30 kun (manzillar kam o‘zgaradi). */
const CACHE_TTL_MS = 30 * 24 * 3600_000;

const UA = 'Cleanet/1.0 (https://cleanet.uz)';
const YANDEX_GEOCODE_URL = 'https://geocode-maps.yandex.ru/1.x/';
/** Joy/tashkilot qidiruvi (stadion, market…) — Geocoderdan ALOHIDA. */
const YANDEX_PLACES_URL = 'https://search-maps.yandex.ru/v1/';
/** Yozishda taklif (UZ sifat) — to‘liq manzil kutmaydi. */
const YANDEX_SUGGEST_URL = 'https://suggest-maps.yandex.ru/v1/suggest';

/**
 * Manzil ↔ koordinata.
 * Kalit bo‘lsa Yandex Suggest + Places + Geocoder; yo‘q / xato / bo‘sh → Nominatim.
 * Klientdan to‘g‘ridan-to‘g‘ri emas: rate-limit + kesh serverda.
 * Nominatim navbati `GeoPlaceService` bilan BIR XIL — ikkalasi birga bosmasin.
 */
@Injectable()
export class GeocodeService {
  private readonly logger = new Logger(GeocodeService.name);
  private chain: Promise<void> = Promise.resolve();
  private readonly areas = new Map<
    string,
    { at: number; area: SearchArea | null }
  >();
  private lastAt = 0;

  constructor(
    @InjectRepository(GeoSearchCache)
    private readonly cache: Repository<GeoSearchCache>,
    private readonly platform: PlatformSettingsService,
  ) {}

  /**
   * Matn → eng yaxshi nuqtalar (bo‘sh massiv = topilmadi).
   *
   * `near` — korxonaning xizmat hududi: avval SHU hudud ichidan izlanadi
   * (boshqa shahardagi shu nomli ko‘cha chiqmasin). Hududda topilmasa —
   * oddiy qidiruv: hududdan tashqaridagi manzil ham topilsin, forma uni
   * «sexdan … km» deb ogohlantiradi.
   */
  async search(query: string, near?: SearchArea | null): Promise<GeocodeHit[]> {
    const key = normalizeSearchQuery(query);
    if (!key) return [];
    if (near) {
      const local = await this.searchOnce(key, near);
      if (local.length > 0) return local;
    }
    return this.searchOnce(key, null);
  }

  /** Korxona hududi (radius + sex nuqtasi) — bir daqiqa xotirada. */
  async areaFor(companyId: string): Promise<SearchArea | null> {
    const hit = this.areas.get(companyId);
    if (hit && Date.now() - hit.at < 60_000) return hit.area;
    const company = await this.cache.manager.getRepository(Company).findOne({
      where: { id: companyId },
      select: ['id', 'serviceArea', 'attendanceRules'],
    });
    const radiusKm = sanitizeServiceArea(company?.serviceArea).radiusKm;
    const loc = company
      ? resolveAttendanceRules(company.attendanceRules).location
      : null;
    const area =
      radiusKm != null && loc
        ? { center: { lat: loc.lat, lng: loc.lng }, radiusKm }
        : null;
    this.areas.set(companyId, { at: Date.now(), area });
    return area;
  }

  private async searchOnce(
    key: string,
    near: SearchArea | null,
  ): Promise<GeocodeHit[]> {
    const box = near ? serviceAreaSearchBox(near.center, near.radiusKm) : null;
    // Kesh kaliti hududni ham o‘z ichiga oladi — bir korxonaning natijasi
    // boshqa shahardagi korxonaga chiqmasin.
    const cacheKey = box
      ? `${key} @${box.minLat},${box.minLng},${box.maxLat},${box.maxLng}`
      : key;
    const yandexBbox = box
      ? `${box.minLng},${box.minLat}~${box.maxLng},${box.maxLat}`
      : UZ_BBOX;

    const yandexKey = await this.yandexApiKey();
    if (yandexKey) {
      // Yandex (joy/manzil) + Nominatim (ko‘cha/uy) — birga.
      // Faqat Yandex qaytsa: mahalla topilib, uy raqami yo‘qolib qolardi
      // (ilgari sof Nominatim topgan edi).
      return this.searchWithProvider('yandex', cacheKey, async () => {
        const [fromYandex, fromNominatim] = await Promise.all([
          this.fetchYandexSearch(key, yandexKey, yandexBbox),
          this.enqueue(() => this.fetchNominatimSearch(key, box)),
        ]);
        const merged = mergeYandexHits(
          fromYandex,
          fromNominatim,
          SEARCH_LIMIT,
        );
        if (merged.length === 0 && !box) {
          this.logger.warn(
            `Yandex+Nominatim bo‘sh («${key.slice(0, 40)}»)`,
          );
        }
        // Yandex bbox — faqat USTUVORLIK (rspn=0), shuning uchun hudud
        // qidiruvida natijani o‘zimiz kesamiz.
        return box ? merged.filter((h) => insideBox(h, box)) : merged;
      });
    }

    return this.searchWithProvider('nominatim', cacheKey, () =>
      this.enqueue(() => this.fetchNominatimSearch(key, box)),
    );
  }

  /** Nuqta → qisqa manzil (operator/haydovchi forma uchun). */
  async reverse(lat: number, lng: number): Promise<GeocodeHit | null> {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (process.env.NODE_ENV === 'test') return null;

    const yandexKey = await this.yandexApiKey();
    if (yandexKey) {
      const yandexHit = await this.fetchYandexReverse(lat, lng, yandexKey);
      if (yandexHit) return latinizeHit(yandexHit);
      this.logger.warn('Yandex reverse bo‘sh/xato — Nominatim zaxira');
    }

    return this.enqueue(async () => {
      const fine = await this.fetchNominatimReverse(lat, lng, 18);
      const coarse = fine?.road
        ? null
        : await this.fetchNominatimReverse(lat, lng, 17);
      const name = shortPlaceName(mergeAddresses(fine, coarse));
      if (!name) return null;
      return { lat, lng, displayName: name };
    });
  }

  private async yandexApiKey(): Promise<string | null> {
    const { apiKey } = await this.platform.getYandexGeocoderConfig();
    return apiKey;
  }

  private async searchWithProvider(
    provider: GeocodeProvider,
    key: string,
    fetch: () => Promise<GeocodeHit[]>,
  ): Promise<GeocodeHit[]> {
    const cacheKey = cacheQueryKey(provider, key);
    const cached = await this.readCache(cacheKey, key, provider);
    if (cached) return cached;

    if (process.env.NODE_ENV === 'test') {
      return [];
    }

    const results = await fetch();
    if (results.length > 0) {
      await this.cache.upsert(
        {
          queryKey: cacheKey,
          results,
          fetchedAt: new Date(),
        },
        ['queryKey'],
      );
    }
    return results.map(latinizeHit);
  }

  /**
   * Yangi kalit `y:`/`n:`; eski Nominatim yozuvlari prefikssiz —
   * faqat nominatim o‘qishda zaxira sifatida.
   */
  private async readCache(
    cacheKey: string,
    rawKey: string,
    provider: GeocodeProvider,
  ): Promise<GeocodeHit[] | null> {
    const keys =
      provider === 'nominatim' && cacheKey !== rawKey
        ? [cacheKey, rawKey]
        : [cacheKey];
    for (const k of keys) {
      const cached = await this.cache.findOne({ where: { queryKey: k } });
      if (
        cached &&
        Date.now() - cached.fetchedAt.getTime() < CACHE_TTL_MS
      ) {
        return cached.results.map(latinizeHit);
      }
    }
    return null;
  }

  /** Navbat: bir vaqtda bitta Nominatim so‘rovi (butun jarayon). */
  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.chain.then(async () => {
      const wait = this.lastAt + MIN_GAP_MS - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.lastAt = Date.now();
      return job();
    });
    this.chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /**
   * Suggest (yozish) → uri orqali nuqta; Places + Geocoder parallel.
   * Suggest birinchi (qisman matn), keyin Places/Geocoder bilan birga
   * uri’lar yechiladi — bitta qatlam 403 bo‘lsa qolganlari ishlayveradi.
   */
  private async fetchYandexSearch(
    q: string,
    apiKey: string,
    bbox: string = UZ_BBOX,
  ): Promise<GeocodeHit[]> {
    const hints = await this.fetchYandexSuggestHints(q, apiKey, bbox);
    const [suggest, places, geocoder] = await Promise.all([
      this.resolveSuggestHints(hints, q, apiKey),
      this.fetchYandexPlaces(q, apiKey, bbox),
      this.fetchYandexGeocoder(q, apiKey, bbox),
    ]);
    return mergeYandexHits(places, geocoder, SEARCH_LIMIT, suggest);
  }

  private async fetchYandexSuggestHints(
    q: string,
    apiKey: string,
    bbox: string = UZ_BBOX,
  ): Promise<YandexSuggestHint[]> {
    // attrs=uri — Geocoder uchun; countries=uz — tashqi mamlakat chiqmasin.
    const params = new URLSearchParams({
      apikey: apiKey,
      text: q,
      lang: 'uz',
      results: String(SEARCH_LIMIT),
      print_address: '1',
      attrs: 'uri',
      countries: 'uz',
      bbox,
      types: 'geo,street,house,locality,district,metro,biz',
    });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`${YANDEX_SUGGEST_URL}?${params}`, {
        headers: { Accept: 'application/json', 'User-Agent': UA },
        signal: ctrl.signal,
      });
      if (!res.ok) {
        this.logger.warn(`Yandex Suggest ${res.status}`);
        return [];
      }
      return mapYandexSuggestResponse(await res.json());
    } catch (err) {
      this.logger.warn(`Yandex Suggest xato: ${String(err)}`);
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Suggest uri → Geocoder; uri yo‘q bo‘lsa — matn (faqat asl so‘rovdan FARQ).
   * Ko‘pi bilan SUGGEST_RESOLVE_LIMIT ta — har tugmada kvota yeyilmasin.
   */
  private async resolveSuggestHints(
    hints: YandexSuggestHint[],
    q: string,
    apiKey: string,
  ): Promise<GeocodeHit[]> {
    const picked = hints.slice(0, SUGGEST_RESOLVE_LIMIT);
    const settled = await Promise.all(
      picked.map(async (hint) => {
        if (hint.uri) {
          const byUri = await this.fetchYandexGeocodeByUri(hint.uri, apiKey);
          if (byUri[0]) return byUri[0];
        }
        const alt = normalizeSearchQuery(hint.label);
        if (!alt || alt === q) return null;
        const byText = await this.fetchYandexGeocoder(hint.label, apiKey);
        return byText[0] ?? null;
      }),
    );
    return settled.filter((h): h is GeocodeHit => h != null);
  }

  private fetchYandexGeocodeByUri(
    uri: string,
    apiKey: string,
  ): Promise<GeocodeHit[]> {
    const params = new URLSearchParams({
      apikey: apiKey,
      uri,
      format: 'json',
      results: '1',
      lang: 'ru_RU',
    });
    return this.fetchYandexGeocodeHttp(params);
  }

  private async fetchYandexPlaces(
    q: string,
    apiKey: string,
    bbox: string = UZ_BBOX,
  ): Promise<GeocodeHit[]> {
    // type yo‘q — avto: biz ham, toponim ham. lang: uz_UZ Places’da
    // qo‘llab-quvvatlanmasa eng yaqinini oladi.
    const params = new URLSearchParams({
      apikey: apiKey,
      text: q,
      lang: 'uz_UZ',
      results: String(SEARCH_LIMIT),
      bbox,
      rspn: '0',
    });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`${YANDEX_PLACES_URL}?${params}`, {
        headers: { Accept: 'application/json', 'User-Agent': UA },
        signal: ctrl.signal,
      });
      if (!res.ok) {
        this.logger.warn(`Yandex Places ${res.status}`);
        return [];
      }
      return mapYandexPlacesResponse(await res.json());
    } catch (err) {
      this.logger.warn(`Yandex Places xato: ${String(err)}`);
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchYandexGeocoder(
    q: string,
    apiKey: string,
    bbox: string = UZ_BBOX,
  ): Promise<GeocodeHit[]> {
    // ru_RU — O‘zbekistonda ko‘cha indeksi ko‘pincha ruscha;
    // rspn=0 — bbox tashqarisini ham qidiradi (uy/ko‘cha yo‘qolib qolmasin).
    const params = new URLSearchParams({
      apikey: apiKey,
      geocode: q,
      format: 'json',
      results: String(SEARCH_LIMIT),
      lang: 'ru_RU',
      bbox,
      rspn: '0',
    });
    return this.fetchYandexGeocodeHttp(params);
  }

  private async fetchYandexReverse(
    lat: number,
    lng: number,
    apiKey: string,
  ): Promise<GeocodeHit | null> {
    const params = new URLSearchParams({
      apikey: apiKey,
      geocode: `${lng},${lat}`,
      format: 'json',
      results: '1',
      lang: 'uz_UZ',
    });
    const hits = await this.fetchYandexGeocodeHttp(params);
    return hits[0] ?? null;
  }

  private async fetchYandexGeocodeHttp(
    params: URLSearchParams,
  ): Promise<GeocodeHit[]> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`${YANDEX_GEOCODE_URL}?${params}`, {
        headers: { Accept: 'application/json', 'User-Agent': UA },
        signal: ctrl.signal,
      });
      if (!res.ok) {
        this.logger.warn(`Yandex geocode ${res.status}`);
        return [];
      }
      return mapYandexResponse(await res.json());
    } catch (err) {
      this.logger.warn(`Yandex geocode xato: ${String(err)}`);
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchNominatimSearch(
    q: string,
    box: SearchBox | null = null,
  ): Promise<GeocodeHit[]> {
    const params = new URLSearchParams({
      // Hudud qidiruvi: faqat shu to‘rtburchak ichidan (`bounded`).
      ...(box
        ? {
            viewbox: `${box.minLng},${box.maxLat},${box.maxLng},${box.minLat}`,
            bounded: '1',
          }
        : {}),
      q,
      format: 'json',
      limit: String(SEARCH_LIMIT),
      countrycodes: 'uz',
      // `ru` yo‘q — ruscha nom ustun kelmasin; baribir OSM ko‘pincha
      // kirill/ruscha beradi, uni `toUzbekPlaceName` tuzatadi.
      'accept-language': 'uz,en',
    });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?${params}`,
        {
          headers: {
            'User-Agent': UA,
            Accept: 'application/json',
            'Accept-Language': 'uz,en',
          },
          signal: ctrl.signal,
        },
      );
      if (!res.ok) {
        this.logger.warn(`Nominatim search ${res.status}`);
        return [];
      }
      const body = (await res.json()) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
      }>;
      return body
        .map(mapNominatimHit)
        .filter((h): h is GeocodeHit => h != null);
    } catch (err) {
      this.logger.warn(`Nominatim search xato: ${String(err)}`);
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  private async fetchNominatimReverse(
    lat: number,
    lng: number,
    zoom: number,
  ): Promise<NominatimAddress | null> {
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
          headers: { 'User-Agent': UA },
          signal: ctrl.signal,
        },
      );
      if (!res.ok) return null;
      const body = (await res.json()) as { address?: NominatimAddress };
      return body.address ?? null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
