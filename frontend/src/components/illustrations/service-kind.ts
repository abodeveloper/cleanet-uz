/** Xizmat turi — rasm tanlash uchun (nomdan taxmin — eski server uchun). */
export type ServiceKind = 'carpet' | 'quilt' | 'curtain' | 'sofa' | 'other';

const KINDS: [RegExp, ServiceKind][] = [
  [/gilam|ковер|ковр|palas|palos|палас|kovr/i, 'carpet'],
  [/parda|штор|tul|tyul/i, 'curtain'],
  [/divan|mebel|диван|мебел|kreslo|кресл/i, 'sofa'],
  [/ko.?rpa|odeyal|одеял|yostiq|подуш|matras|матрас/i, 'quilt'],
];

export function serviceKind(name: string): ServiceKind {
  return KINDS.find(([re]) => re.test(name))?.[1] ?? 'other';
}

