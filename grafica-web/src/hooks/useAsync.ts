import { useCallback, useEffect, useState, type DependencyList } from 'react';
import { getErrorMessage } from '../lib/errors';

interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/** Executa uma função assíncrona e expõe carregamento, erro e recarregar. */
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<AsyncState<T>>({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn()
      .then((data) => active && setState({ data, loading: false, error: null }))
      .catch((e) => active && setState({ data: null, loading: false, error: getErrorMessage(e) }));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
