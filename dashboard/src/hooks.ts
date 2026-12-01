import { useCallback, useEffect, useState } from 'react';
import { errorCode } from './api';

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    setError('');
    fn().then(
      d => {
        if (live) setData(d);
      },
      e => {
        if (live) setError(errorCode(e));
      }
    );
    return () => {
      live = false;
    };
  }, [...deps, tick]);

  const reload = useCallback(() => setTick(x => x + 1), []);
  return { data, error, reload };
}

export function useHashPage<P extends string>(pages: readonly P[], fallback: P): [P, (p: P) => void] {
  const read = (): P => {
    const h = location.hash.replace(/^#\/?/, '') as P;
    return pages.includes(h) ? h : fallback;
  };
  const [page, setPage] = useState<P>(read);
  useEffect(() => {
    const on = () => setPage(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return [page, (p: P) => { location.hash = '/' + p; }];
}
