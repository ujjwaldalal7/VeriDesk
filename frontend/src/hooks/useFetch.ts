import { useCallback, useEffect, useState } from "react";

import { getApiErrorMessage } from "../utils/apiError";

interface FetchState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

/**
 * Small data-loading hook: fetches on mount and whenever `key` changes,
 * keeps the previous data on screen while refreshing, and exposes
 * `reload()` for use after mutations.
 *
 * State is only written from promise callbacks (never synchronously in
 * the effect body), which keeps renders predictable.
 */
export function useFetch<T>(
  fetcher: () => Promise<T>,
  key: string,
  fallbackError = "Unable to load data."
) {
  const [state, setState] = useState<FetchState<T>>({
    data: null,
    error: null,
    loading: true
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;

    fetcher()
      .then((data) => {
        if (!cancelled) setState({ data, error: null, loading: false });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState((previous) => ({
            data: previous.data,
            error: getApiErrorMessage(error, fallbackError),
            loading: false
          }));
        }
      });

    return () => {
      cancelled = true;
    };
    // `key` stands in for the fetcher's inputs; `tick` triggers reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);

  const reload = useCallback(() => setTick((value) => value + 1), []);

  return { ...state, reload };
}
