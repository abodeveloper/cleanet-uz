/** Shuncha murojaatdan kam bo'lsa odam haqida gap yo'q. */
const MIN_LEADS = 5;

/**
 * Jamoadan sezilarli sekin javob beradigan operator (kamida 5 daqiqa va 20%) —
 * eng sekini; yo'q yoki solishtiradigan ikkinchi odam yo'q bo'lsa `null`.
 */
export function slowestOperator(
  operators: {
    name: string;
    contacted: number;
    medianFirstContactMin: number | null;
  }[],
  team: number | null,
): { name: string; minutes: number; team: number } | null {
  const known = operators.filter(
    (o) => o.contacted >= MIN_LEADS && o.medianFirstContactMin != null,
  );
  if (team == null || known.length < 2) return null;
  const [slow] = [...known].sort(
    (a, b) => b.medianFirstContactMin! - a.medianFirstContactMin!,
  );
  const minutes = slow.medianFirstContactMin!;
  return minutes - team >= 5 && minutes >= team * 1.2
    ? { name: slow.name, minutes, team }
    : null;
}
