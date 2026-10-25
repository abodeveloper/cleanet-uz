import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * Joy nomi keshi (OpenStreetMap Nominatim) — ~55 m katak bo'yicha, BARCHA
 * korxonalar uchun umumiy (ochiq xarita ma'lumoti, shaxsiy narsa yo'q).
 * `name = null` — Nominatim topmadi yoki xato; bir kundan keyin qayta so'raladi.
 */
@Entity('geo_places')
export class GeoPlace {
  @PrimaryColumn({ name: 'lat_key', type: 'numeric', precision: 9, scale: 4 })
  latKey: string;

  @PrimaryColumn({ name: 'lng_key', type: 'numeric', precision: 9, scale: 4 })
  lngKey: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  name: string | null;

  @Column({ name: 'fetched_at', type: 'timestamptz' })
  fetchedAt: Date;
}
