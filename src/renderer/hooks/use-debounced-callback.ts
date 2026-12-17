import { useCallback, useRef, useEffect } from "react";

export type UseDebouncedCallbackReturn<T extends (...args: unknown[]) => unknown> = {
  debounced: T;
  cancel: () => void;
  flush: () => void;
};

export function useDebouncedCallback<T extends (...args: unknown[]) => unknown>(
  callback: T,
  delayMs: number,
): UseDebouncedCallbackReturn<T> {
  const timeoutRef = useRef<number | undefined>(undefined);
  const pendingArgsRef = useRef<unknown[] | undefined>(undefined);
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  const cancel = useCallback((): void => {
    if (timeoutRef.current !== undefined) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = undefined;
    }
    pendingArgsRef.current = undefined;
  }, []);

  const flush = useCallback((): void => {
    if (timeoutRef.current !== undefined) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = undefined;
    }
    const pendingArgs = pendingArgsRef.current;
    pendingArgsRef.current = undefined;
    if (pendingArgs !== undefined) {
      callbackRef.current(...pendingArgs);
    }
  }, []);

  const debounced = useCallback((...args: unknown[]): void => {
    pendingArgsRef.current = args;

    if (timeoutRef.current !== undefined) {
      window.clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = window.setTimeout(() => {
      timeoutRef.current = undefined;
      const pendingArgs = pendingArgsRef.current;
      pendingArgsRef.current = undefined;
      if (pendingArgs !== undefined) {
        callbackRef.current(...pendingArgs);
      }
    }, delayMs);
  }, [delayMs]);

  useEffect(() => {
    return () => {
      cancel();
    };
  }, [cancel]);

  return { debounced: debounced as T, cancel, flush };
}
