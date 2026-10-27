import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/**
 * Korxona mashinasi va unga o'rnatilgan GPS tracker.
 *
 * Tracker (`VehicleTracker`, ixtiyoriy) joyni Traccar serveriga yuboradi,
 * Traccar esa bizga (`vehicle-tracking`); mashina trackerning ochiq
 * o'rnatish yozuvi orqali topiladi. Telefon kuzatuvidan farqi: tracker
 * MASHINADA turadi va 24 soat ishlaydi — u odamni emas, korxona mulkini
 * kuzatadi, shuning uchun «faqat yo'lda» qoidasi bu yerga taalluqli emas.
 *
 * Haydovchi bu yerda YO'Q — u vaqtga bog'lanadi (`VehicleAssignment`).
 *
 * Oxirgi joy shu qatorning o'zida (`last_*`) — jonli xarita har 30 soniyada
 * nuqtalar jadvalini saralamasin.
 */
@Entity('vehicles')
@Index('IDX_vehicles_company', ['companyId'])
export class Vehicle extends BaseTenantEntity {
  /** Ichki nom: «Damas», «Oq Labo». */
  @Column({ length: 80 })
  name: string;

  /** Davlat raqami: «01A123BC». */
  @Column({ name: 'plate_number', type: 'varchar', length: 20, nullable: true })
  plateNumber: string | null;

  /**
   * Arxivga o'tkazilgan payt (sotildi, ishdan chiqdi). Mashina O'CHIRILMAYDI:
   * yo'l va haydovchilar tarixi qoladi. Arxivdagi mashina ro'yxat va
   * xaritada ko'rinmaydi, haydovchiga berilmaydi, trackeri yechiladi.
   */
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true })
  archivedAt: Date | null;

  @Column({ name: 'last_lat', type: 'double precision', nullable: true })
  lastLat: number | null;

  @Column({ name: 'last_lng', type: 'double precision', nullable: true })
  lastLng: number | null;

  /** Tezlik, m/s. */
  @Column({ name: 'last_speed', type: 'real', nullable: true })
  lastSpeed: number | null;

  /** Yo'nalish, gradus (0 — shimol). */
  @Column({ name: 'last_course', type: 'real', nullable: true })
  lastCourse: number | null;

  /** O't oldirilganmi (ACC simi ulangan bo'lsa). */
  @Column({ name: 'last_ignition', type: 'boolean', nullable: true })
  lastIgnition: boolean | null;

  /** Oxirgi joy GPS bo'yicha qachon olingan. */
  @Column({ name: 'last_fix_at', type: 'timestamptz', nullable: true })
  lastFixAt: Date | null;

  /**
   * Hozirgi harakat holati (yurish ↔ to'xtash) QACHON boshlangani.
   * Oxirgi nuqta vaqtidan FARQ qiladi: to'xtab turgan mashina har daqiqa
   * signal yuborsa ham bu maydon o'zgarmaydi — ro'yxatda «2 soatdan beri
   * to'xtab turibdi» chiqsin, «hozir» emas.
   */
  @Column({ name: 'motion_since', type: 'timestamptz', nullable: true })
  motionSince: Date | null;

  /**
   * Doimiy haydovchi — mashinaning odatiy egasi (rahbar belgilaydi). U o'z
   * mashinasini so'rovsiz oladi; boshqa haydovchi uchun mashina «begona» —
   * so'rov orqali. Kim HOZIR haydayotgani bu emas — u `vehicle_assignments`.
   */
  @Column({ name: 'default_driver_id', type: 'uuid', nullable: true })
  defaultDriverId: string | null;

  /**
   * Kechasi haydovchida qoladi (uyiga olib ketadi). Navbat kun oxirida va
   * «Ishdan ketdim» da yopilmaydi, «bazaga qaytmadi» xabari kelmaydi.
   */
  @Column({ name: 'keeps_overnight', type: 'boolean', default: false })
  keepsOvernight: boolean;
}
