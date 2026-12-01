/**
 * Kirish paytidagi rozilik tanlovi (`consent.tsx`) — kirish tugagach
 * `ConsentGate` serverga yozadi.
 */
const pendingKey = (companyId: string) => `ca-consent:${companyId}`;

/**
 * Kirish paytidagi tanlov — kirish tugagach yoziladi. `sessionStorage`:
 * «boshqa raqam bilan kirish» sahifani qayta yuklaydi.
 */
export function savePendingConsent(companyId: string, promoSms: boolean) {
  try {
    sessionStorage.setItem(pendingKey(companyId), JSON.stringify({ promoSms, at: Date.now() }));
  } catch {
    /* saqlanmasa — darvoza oynasi yana so'raydi */
  }
}

/** Yarim soatdan eski tanlov ishlatilmaydi (boshqa odam kirgan bo'lishi mumkin). */
export function takePendingConsent(companyId: string): { promoSms: boolean } | null {
  try {
    const raw = sessionStorage.getItem(pendingKey(companyId));
    sessionStorage.removeItem(pendingKey(companyId));
    if (!raw) return null;
    const v = JSON.parse(raw) as { promoSms?: unknown; at?: unknown };
    if (typeof v.at !== 'number' || Date.now() - v.at > 30 * 60_000) return null;
    return { promoSms: v.promoSms === true };
  } catch {
    return null;
  }
}
