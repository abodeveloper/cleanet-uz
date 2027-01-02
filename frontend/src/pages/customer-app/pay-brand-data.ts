/** To'lov tizimlari logotipi va nomi — `PayBrandLogo`, «Qanday to'laysiz?». */
export const PAY_BRANDS: Record<string, { src: string; name: string }> = {
  click: { src: '/payment-brands/click-light.svg', name: 'Click' },
  payme: { src: '/payment-brands/payme.svg', name: 'Payme' },
  rahmat: { src: '/payment-brands/rahmat.svg', name: 'Rahmat' },
};

export function payBrandName(id: string): string {
  return PAY_BRANDS[id]?.name ?? id;
}

