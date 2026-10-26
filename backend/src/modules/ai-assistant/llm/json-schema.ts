/**
 * Gemini `responseSchema` (OpenAPI to'plami: `OBJECT`, `STRING` …) →
 * standart JSON Schema (Claude structured outputs).
 *
 * Sxemalar bitta shaklda yoziladi (reja, amal) va provayderga qarab
 * o'giriladi — ikki nusxa yozilsa ular ajralib ketardi. Claude obyektda
 * `additionalProperties: false` ni talab qiladi; bo'sh `enum` (masalan,
 * nomzod mijoz yo'q) yaroqsiz sxema bo'lgani uchun tashlab yuboriladi.
 */
export function toJsonSchema(node: unknown): Record<string, unknown> {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return {};
  const src = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  if (typeof src.type === 'string') out.type = src.type.toLowerCase();
  if (typeof src.description === 'string') out.description = src.description;
  if (Array.isArray(src.enum) && src.enum.length > 0) out.enum = src.enum;

  if (src.properties && typeof src.properties === 'object') {
    out.properties = Object.fromEntries(
      Object.entries(src.properties as Record<string, unknown>).map(
        ([key, value]) => [key, toJsonSchema(value)],
      ),
    );
  }
  if (out.type === 'object') {
    out.additionalProperties = false;
    if (!out.properties) out.properties = {};
  }
  if (Array.isArray(src.required)) out.required = src.required;
  if (src.items) out.items = toJsonSchema(src.items);

  return out;
}
