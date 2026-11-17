export interface Service {
  id: string;
  name: string;
  pricePerUnit: string;
  /**
   * Joyida yuvish narxi — faqat «ikkalasi» doirasida. `null` = sex narxi
   * bilan bir xil. Tanlov: `catalogUnitPrice`.
   */
  onSitePricePerUnit: string | null;
  unitType: 'sq_meter' | 'piece' | 'kg';
  /** Sex / joyida / ikkalasi. */
  fulfillmentScope: 'workshop' | 'on_site' | 'both';
  /** Yuvuvchiga shu xizmat uchun haq. '0' — umumiy tarif ishlatiladi. */
  washerRate: string;
  /** Qadoqlovchiga shu xizmat uchun haq. '0' — umumiy tarif ishlatiladi. */
  packagerRate: string;
  /** Joyida yuvuvchiga haq. '0' — washerRate fallback. */
  onSiteWasherRate: string;
  isActive: boolean;
  /** Mijozga tavsif (bot AI shundan aytadi). */
  description: string | null;
  createdAt: string;
  updatedAt: string;
}
