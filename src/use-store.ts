import type { Store } from "dewixjs";
import { useCallback, useRef, useSyncExternalStore } from "react";

interface UseStoreCache<TState, TSelected> {
  store: Store<TState>;
  selector: (state: TState) => TSelected;
  state: TState;
  selected: TSelected;
}

function identitySelector<T>(value: T): T {
  return value;
}

/**
 * Subscribes a React component to a DEWIX Core `Store` via `useSyncExternalStore`.
 * Supports an optional selector and equality function to avoid unnecessary re-renders.
 */
export function useStore<TState>(store: Store<TState>): TState;
export function useStore<TState, TSelected>(
  store: Store<TState>,
  selector: (state: TState) => TSelected,
  equalityFn?: (a: TSelected, b: TSelected) => boolean
): TSelected;
export function useStore<TState, TSelected = TState>(
  store: Store<TState>,
  selector?: (state: TState) => TSelected,
  equalityFn: (a: TSelected, b: TSelected) => boolean = Object.is
): TState | TSelected {
  if (
    !store ||
    typeof store !== "object" ||
    typeof store.getState !== "function" ||
    typeof store.subscribe !== "function"
  ) {
    throw new TypeError(
      "useStore requires a valid Store instance created with createStore()"
    );
  }
  if (selector !== undefined && typeof selector !== "function") {
    throw new TypeError("useStore selector must be a function");
  }
  if (typeof equalityFn !== "function") {
    throw new TypeError("useStore equalityFn must be a function");
  }

  const activeSelector =
    selector ?? (identitySelector as unknown as (state: TState) => TSelected);

  const cacheRef = useRef<UseStoreCache<TState, TSelected> | null>(null);

  const subscribe = useCallback(
    (onStoreChange: () => void) => store.subscribe(onStoreChange),
    [store]
  );

  const getSnapshot = useCallback((): TSelected => {
    const nextState = store.getState();
    const cached = cacheRef.current;

    if (
      cached !== null &&
      cached.store === store &&
      cached.selector === activeSelector &&
      Object.is(cached.state, nextState)
    ) {
      return cached.selected;
    }

    const nextSelected = activeSelector(nextState);

    if (
      cached !== null &&
      cached.store === store &&
      equalityFn(nextSelected, cached.selected)
    ) {
      cacheRef.current = {
        store,
        selector: activeSelector,
        state: nextState,
        selected: cached.selected
      };
      return cached.selected;
    }

    cacheRef.current = {
      store,
      selector: activeSelector,
      state: nextState,
      selected: nextSelected
    };
    return nextSelected;
  }, [store, activeSelector, equalityFn]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
