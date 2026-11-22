import { useEffect, useState } from 'react';

/** Load one static data file for a page. The loader must be a stable function, such as those in data/loader. */
export function useLoaded<T>(load: () => Promise<T>, failure: string): { data: T | null; error: string | null } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    load()
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : failure);
      });
    return () => {
      cancelled = true;
    };
  }, [load, failure]);
  return { data, error };
}
