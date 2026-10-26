import { useEffect, useRef, useState } from 'react';
import { searchAddresses, type GeocodeResult } from '@/lib/geocode';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

const MIN_QUERY = 3;
/** Nominatim navbati (~1 so‘rov/s) — yozishda ortiqcha so‘rov bermaslik. */
const DEBOUNCE_MS = 450;

/**
 * Manzil matni bo‘yicha jonli takliflar.
 * Tanlangan matn qayta qidirilmaydi; yozuv o‘zgaguncha jim.
 */
export function useAddressSuggestions(
  query: string,
  options?: { enabled?: boolean; skipQuery?: string | null },
) {
  const enabled = options?.enabled !== false;
  const skipQuery = options?.skipQuery?.trim() ?? null;
  const debounced = useDebouncedValue(query.trim(), DEBOUNCE_MS);
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const seqRef = useRef(0);

  useEffect(() => {
    if (!enabled) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    if (
      debounced.length < MIN_QUERY ||
      (skipQuery != null && debounced === skipQuery)
    ) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    const seq = ++seqRef.current;
    setSearching(true);

    void searchAddresses(debounced)
      .then((results) => {
        if (seq !== seqRef.current) return;
        setSuggestions(results);
      })
      .catch(() => {
        if (seq !== seqRef.current) return;
        setSuggestions([]);
      })
      .finally(() => {
        if (seq === seqRef.current) setSearching(false);
      });
  }, [debounced, enabled, skipQuery]);

  return { suggestions, searching, clear: () => setSuggestions([]) };
}
