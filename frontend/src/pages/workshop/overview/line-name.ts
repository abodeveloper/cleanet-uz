/** Bo'limsiz buyumlar va bo'limi yo'q korxonada ham nom bor. */
export const lineName = (line: { id: string; name: string | null }, t: (key: string) => string) =>
  line.name ?? t(line.id === 'none' ? 'operations.workshop.lineNone' : 'nav.operations');
