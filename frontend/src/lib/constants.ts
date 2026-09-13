export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'Olib kelish kutilmoqda',
  in_transit: "Yo'lda",
  queued: 'Yuvilishi kerak',
  washing: 'Yuvilmoqda',
  packaged: 'Qadoqlandi',
  pending_intake: 'Qabul qilinishi kutilmoqda',
  pending_storage: 'Omborga qo\'yilmoqda',
  in_storage: 'Omborda',
  ready_for_delivery: 'Yetkazishga tayyor',
  out_for_delivery: 'Yetkazilmoqda',
  completed: 'Yetkazildi',
  cancelled: 'Bekor qilindi',
};

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Platforma boshqaruvchisi',
  company_admin: 'Korxona rahbari',
  manager: 'Menejer',
  operator: 'Operator',
  driver: 'Haydovchi',
  washer: 'Yuvuvchi',
  packager: 'Qadoqlovchi',
};

export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Naqd' },
  { value: 'click', label: "Click to‘lovi" },
  { value: 'terminal', label: 'Bank terminali' },
] as const;
