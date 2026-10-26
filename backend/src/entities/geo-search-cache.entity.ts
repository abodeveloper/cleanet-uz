import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * Manzil qidiruv keshi (Yandex / Nominatim) — korxonalararo umumiy.
 * Kalit: `y:` yoki `n:` + normalizatsiya qilingan so‘rov.
 */
@Entity('geo_search_cache')
export class GeoSearchCache {
  @PrimaryColumn({ name: 'query_key', type: 'varchar', length: 200 })
  queryKey: string;

  @Column({ type: 'jsonb' })
  results: Array<{
    lat: number;
    lng: number;
    displayName: string;
  }>;

  @Column({ name: 'fetched_at', type: 'timestamptz' })
  fetchedAt: Date;
}
