"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  getCachedData,
  setCachedData,
  subscribeCache,
  subscribeInvalidation,
} from "@/webapp/api/cache";
import { ApiClientError, isAbortError } from "@/webapp/types/api";

export interface UseSwrResourceOptions {
  enabled?: boolean;
}

export interface UseSwrResourceResult<T> {
  data: T | undefined;
  error: ApiClientError | null;
  isLoading: boolean;
  isValidating: boolean;
  revalidate: () => Promise<void>;
}

export function useSwrResource<T>(
  key: string,
  fetcher: (signal: AbortSignal) => Promise<T>,
  options: UseSwrResourceOptions = {}
): UseSwrResourceResult<T> {
  const { enabled = true } = options;
  const fetcherRef = useRef(fetcher);
  const activeAbortRef = useRef<AbortController | null>(null);

  const subscribe = useCallback(
    (onStoreChange: () => void) => subscribeCache(key, onStoreChange),
    [key]
  );
  const getSnapshot = useCallback(() => getCachedData<T>(key), [key]);
  const getServerSnapshot = useCallback((): T | undefined => undefined, []);

  const data = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const [error, setError] = useState<ApiClientError | null>(null);
  const [isValidating, setIsValidating] = useState<boolean>(enabled);

  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const revalidate = useCallback(async () => {
    if (!enabled) {
      return;
    }
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;
    setIsValidating(true);

    try {
      const fresh = await fetcherRef.current(controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      setCachedData(key, fresh);
      setError(null);
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (err instanceof ApiClientError) {
        setError(err);
      } else {
        setError(
          new ApiClientError({
            status: 0,
            code: "UNKNOWN_ERROR",
            message: "No se pudo actualizar la información.",
          })
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setIsValidating(false);
      }
    }
  }, [enabled, key]);

  useEffect(() => {
    if (!enabled) {
      activeAbortRef.current?.abort();
      return;
    }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    const execute = async () => {
      setIsValidating(true);
      try {
        const fresh = await fetcherRef.current(controller.signal);
        if (controller.signal.aborted) {
          return;
        }
        setCachedData(key, fresh);
        setError(null);
      } catch (err: unknown) {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        if (err instanceof ApiClientError) {
          setError(err);
        } else {
          setError(
            new ApiClientError({
              status: 0,
              code: "UNKNOWN_ERROR",
              message: "No se pudo actualizar la información.",
            })
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsValidating(false);
        }
      }
    };

    void execute();

    const unsubscribeInvalidation = subscribeInvalidation(key, () => {
      void revalidate();
    });

    return () => {
      unsubscribeInvalidation();
      activeAbortRef.current?.abort();
    };
  }, [key, enabled, revalidate]);

  const effectiveValidating = enabled && isValidating;
  const isLoading =
    enabled && data === undefined && (effectiveValidating || error === null);

  return {
    data,
    error,
    isLoading,
    isValidating: effectiveValidating,
    revalidate,
  };
}
