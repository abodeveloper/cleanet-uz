/** Kategoriya rasmi turlari — serverdagi `SERVICE_ITEM_KINDS` bilan bir ro'yxat. */
export const SERVICE_KINDS = [
  'carpet',
  'quilt',
  'curtain',
  'sofa',
  'pillow',
  'blanket',
  'mattress',
  'car_seat',
  'toy',
  'other',
] as const;
export type ServiceKind = (typeof SERVICE_KINDS)[number];

/** Nomdan taxmin — o'z turi kelmagan (eski server) holat uchun. */
const KINDS: [RegExp, ServiceKind][] = [
  [/gilam|ковер|ковр|palas|palos|палас|kovr/i, 'carpet'],
  [/o.?yinchoq|игруш/i, 'toy'],
  [/che[xh]ol|чехол/i, 'car_seat'],
  [/parda|штор|tul|tyul/i, 'curtain'],
  [/divan|mebel|диван|мебел|kreslo|кресл/i, 'sofa'],
  [/matras|матрас|to.?shak/i, 'mattress'],
  [/yostiq|подуш/i, 'pillow'],
  [/adyol|плед/i, 'blanket'],
  [/ko.?rpa|odeyal|одеял/i, 'quilt'],
];

export function serviceKind(name: string): ServiceKind {
  return KINDS.find(([re]) => re.test(name))?.[1] ?? 'other';
}

/** Xizmatning O'Z turi ustun; noma'lum yoki bo'sh — nomdan. */
export function serviceKindOf(own: string | null | undefined, name: string): ServiceKind {
  return (SERVICE_KINDS as readonly string[]).includes(own ?? '') ? (own as ServiceKind) : serviceKind(name);
}
