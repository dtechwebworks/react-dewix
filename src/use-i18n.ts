import type {
  I18nManager,
  TranslateOptions,
  TranslationParams
} from "dewixjs";
import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";
import { useDewix } from "./context.js";

export interface UseI18nResult {
  locale: string;
  fallbackLocale: string;
  locales: string[];
  t: I18nManager["t"];
  setLocale: I18nManager["setLocale"];
  setFallbackLocale: I18nManager["setFallbackLocale"];
  hasKey: I18nManager["hasKey"];
}

function areStringArraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a === b) {
    return true;
  }
  if (a.length !== b.length) {
    return false;
  }
  return a.every((value, index) => value === b[index]);
}

/**
 * Subscribes a React component to locale changes on the `DewixProvider` `I18nManager`
 * via `useSyncExternalStore`.
 *
 * Note: In `dewixjs@0.1.2`, `i18n.subscribe()` notifies listeners only when `setLocale()`
 * changes the active locale; `setFallbackLocale()`, `addMessages()`, and `setMessages()`
 * do not emit subscriber notifications.
 */
export function useI18n(): UseI18nResult {
  const { i18n } = useDewix();

  const subscribe = useCallback(
    (onStoreChange: () => void) => i18n.subscribe(onStoreChange),
    [i18n]
  );

  const getSnapshot = useCallback(() => i18n.getLocale(), [i18n]);

  const locale = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const localesCacheRef = useRef<{
    i18n: I18nManager;
    locales: string[];
  } | null>(null);

  const locales = useMemo(() => {
    const fresh = i18n.getLocales();
    const cached = localesCacheRef.current;
    if (
      cached !== null &&
      cached.i18n === i18n &&
      areStringArraysEqual(cached.locales, fresh)
    ) {
      return cached.locales;
    }
    localesCacheRef.current = { i18n, locales: fresh };
    return fresh;
  }, [i18n, locale]);

  const fallbackLocale = useMemo(
    () => i18n.getFallbackLocale(),
    [i18n, locale]
  );

  const t = useCallback(
    (
      key: string,
      params?: TranslationParams,
      options?: TranslateOptions
    ): string => i18n.t(key, params, options),
    [i18n, locale]
  );

  const setLocale = useCallback(
    (nextLocale: string) => i18n.setLocale(nextLocale),
    [i18n]
  );

  const setFallbackLocale = useCallback(
    (nextFallbackLocale: string) => i18n.setFallbackLocale(nextFallbackLocale),
    [i18n]
  );

  const hasKey = useCallback(
    (key: string, targetLocale?: string) => i18n.hasKey(key, targetLocale),
    [i18n, locale]
  );

  return useMemo(
    () => ({
      locale,
      fallbackLocale,
      locales,
      t,
      setLocale,
      setFallbackLocale,
      hasKey
    }),
    [locale, fallbackLocale, locales, t, setLocale, setFallbackLocale, hasKey]
  );
}
