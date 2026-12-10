import { useCallback, useEffect, useState } from 'react';
import { db } from '../db/client';

export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    const onVis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [everyMs]);
  return now;
}

/** Run a query now, whenever any window changes the database, and when the app becomes visible. */
export function useLive<T>(fn: () => Promise<T>, deps: unknown[] = []): { data: T | undefined; error: string | null; reload: () => void } {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    fn().then(
      (d) => {
        setData(d);
        setError(null);
      },
      (e: Error) => setError(e.message)
    );
  }, deps);
  useEffect(() => {
    load();
    const off = db.onChange(load);
    const onVis = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      off();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [load]);
  return { data, error, reload: load };
}
