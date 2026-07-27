export interface Service {
  id: string;
  name: string;
  pricePerUnit: string;
  unitType: 'sq_meter' | 'piece' | 'kg';
  /** Yuvuvchiga shu xizmat uchun haq. '0' — umumiy tarif ishlatiladi. */
  washerRate: string;
  /** Qadoqlovchiga shu xizmat uchun haq. '0' — umumiy tarif ishlatiladi. */
  packagerRate: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
