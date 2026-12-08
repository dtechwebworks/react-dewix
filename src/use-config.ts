import type { ConfigManager, DewixConfig } from "dewixjs";
import { useCallback, useRef, useSyncExternalStore } from "react";
import { useDewix } from "./context.js";
import { areValuesEqual, reconcileSnapshot } from "./snapshot-utils.js";

interface UseConfigCache<TSelected> {
  configManager: ConfigManager<DewixConfig>;
  selector: (config: DewixConfig) => TSelected;
  configSnapshot: DewixConfig;
  selected: TSelected;
}

function identitySelector<T>(value: T): T {
  return value;
}

/**
 * Subscribes a React component to the `ConfigManager` from `DewixProvider` via
 * `useSyncExternalStore`, supporting optional selectors and equality functions
 * with cached structural snapshots to avoid infinite loops and needless re-renders.
 */
export function useConfig(): DewixConfig;
export function useConfig<TSelected>(
  selector: (config: DewixConfig) => TSelected,
  equalityFn?: (a: TSelected, b: TSelected) => boolean
): TSelected;
export function useConfig<TSelected = DewixConfig>(
  selector?: (config: DewixConfig) => TSelected,
  equalityFn: (a: TSelected, b: TSelected) => boolean = Object.is
): DewixConfig | TSelected {
  if (selector !== undefined && typeof selector !== "function") {
    throw new TypeError("useConfig selector must be a function");
  }
  if (typeof equalityFn !== "function") {
    throw new TypeError("useConfig equalityFn must be a function");
  }

  const { config } = useDewix();
  const activeSelector =
    selector ?? (identitySelector as unknown as (cfg: DewixConfig) => TSelected);

  const cacheRef = useRef<UseConfigCache<TSelected> | null>(null);

  const subscribe = useCallback(
    (onStoreChange: () => void) => config.subscribe(onStoreChange),
    [config]
  );

  const getSnapshot = useCallback((): TSelected => {
    const fresh = config.getAll();
    const cached = cacheRef.current;

    if (
      cached !== null &&
      cached.configManager === config &&
      cached.selector === activeSelector &&
      areValuesEqual(cached.configSnapshot, fresh)
    ) {
      return cached.selected;
    }

    const stableConfig =
      cached !== null && cached.configManager === config
        ? reconcileSnapshot(cached.configSnapshot, fresh)
        : fresh;

    const nextSelected = activeSelector(stableConfig);

    if (
      cached !== null &&
      cached.configManager === config &&
      equalityFn(nextSelected, cached.selected)
    ) {
      cacheRef.current = {
        configManager: config,
        selector: activeSelector,
        configSnapshot: stableConfig,
        selected: cached.selected
      };
      return cached.selected;
    }

    cacheRef.current = {
      configManager: config,
      selector: activeSelector,
      configSnapshot: stableConfig,
      selected: nextSelected
    };
    return nextSelected;
  }, [config, activeSelector, equalityFn]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
