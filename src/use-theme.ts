import type {
  DeepPartial,
  ThemeDefinition,
  ThemeManager,
  ThemeMode,
  ThemeTokens
} from "dewixjs";
import { useCallback, useMemo, useRef, useSyncExternalStore } from "react";
import { useOptionalDewix } from "./context.js";
import { areValuesEqual } from "./snapshot-utils.js";

export interface UseThemeResult {
  theme: ThemeDefinition;
  name: string;
  mode: ThemeMode;
  tokens: ThemeTokens;
  setTheme: ThemeManager["set"];
  toggle: ThemeManager["toggle"];
  setToken: ThemeManager["setToken"];
  updateTokens: ThemeManager["updateTokens"];
  getToken: ThemeManager["getToken"];
}

interface ThemeSnapshotCache {
  manager: ThemeManager;
  theme: ThemeDefinition;
}

function areThemeDefinitionsEqual(
  a: ThemeDefinition,
  b: ThemeDefinition
): boolean {
  if (a === b) {
    return true;
  }
  return (
    a.name === b.name &&
    a.mode === b.mode &&
    areValuesEqual(a.tokens, b.tokens)
  );
}

function assertValidThemeManager(manager: unknown): asserts manager is ThemeManager {
  if (
    !manager ||
    typeof manager !== "object" ||
    typeof (manager as ThemeManager).get !== "function" ||
    typeof (manager as ThemeManager).set !== "function" ||
    typeof (manager as ThemeManager).toggle !== "function" ||
    typeof (manager as ThemeManager).setToken !== "function" ||
    typeof (manager as ThemeManager).updateTokens !== "function" ||
    typeof (manager as ThemeManager).getToken !== "function" ||
    typeof (manager as ThemeManager).subscribe !== "function"
  ) {
    throw new TypeError(
      "useTheme requires a valid ThemeManager instance created with createThemeManager()"
    );
  }
}

/**
 * Subscribes a React component to the `ThemeManager` from `DewixProvider` (or an
 * explicitly passed `ThemeManager`) using `useSyncExternalStore` with cached snapshots.
 */
export function useTheme(manager?: ThemeManager): UseThemeResult {
  const contextApp = useOptionalDewix();

  let resolvedManager: ThemeManager;
  if (manager !== undefined) {
    assertValidThemeManager(manager);
    resolvedManager = manager;
  } else if (contextApp !== null) {
    resolvedManager = contextApp.theme;
  } else {
    throw new Error(
      "useTheme must be used within a DewixProvider or receive a ThemeManager instance"
    );
  }

  const cacheRef = useRef<ThemeSnapshotCache | null>(null);

  const subscribe = useCallback(
    (onStoreChange: () => void) => resolvedManager.subscribe(onStoreChange),
    [resolvedManager]
  );

  const getSnapshot = useCallback((): ThemeDefinition => {
    const fresh = resolvedManager.get();
    const cached = cacheRef.current;

    if (
      cached !== null &&
      cached.manager === resolvedManager &&
      areThemeDefinitionsEqual(cached.theme, fresh)
    ) {
      return cached.theme;
    }

    cacheRef.current = {
      manager: resolvedManager,
      theme: fresh
    };
    return fresh;
  }, [resolvedManager]);

  const theme = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const setTheme = useCallback(
    (nameOrTheme: string | ThemeDefinition) => resolvedManager.set(nameOrTheme),
    [resolvedManager]
  );

  const toggle = useCallback(
    () => resolvedManager.toggle(),
    [resolvedManager]
  );

  const setToken = useCallback(
    (path: string, value: unknown) => resolvedManager.setToken(path, value),
    [resolvedManager]
  );

  const updateTokens = useCallback(
    (patch: DeepPartial<ThemeTokens>) => resolvedManager.updateTokens(patch),
    [resolvedManager]
  );

  const getToken = useCallback(
    <T = unknown>(path: string): T | undefined =>
      resolvedManager.getToken<T>(path),
    [resolvedManager]
  );

  return useMemo(
    () => ({
      theme,
      name: theme.name,
      mode: theme.mode,
      tokens: theme.tokens,
      setTheme,
      toggle,
      setToken,
      updateTokens,
      getToken
    }),
    [theme, setTheme, toggle, setToken, updateTokens, getToken]
  );
}
