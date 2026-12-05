import { useEffect, useState } from 'react';

/** Returns `value` only after it stopped changing for `delay` ms (search-as-you-type without a request per key). */
export function useDebounced(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}
