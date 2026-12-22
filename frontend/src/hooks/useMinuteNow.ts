import { useEffect, useState } from 'react';

/** Daqiqada bir yangilanadigan «hozir» — ochiq turgan karta va oynada vaqt yursin. */
export function useMinuteNow(enabled = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [enabled]);
  return now;
}
