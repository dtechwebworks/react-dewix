import type { DewixApp, EventMap } from "dewixjs";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";

const DewixContext = createContext<DewixApp<Record<string, never>> | null>(
  null
);
DewixContext.displayName = "DewixContext";

export interface DewixProviderProps<
  TEvents extends EventMap = Record<string, never>
> {
  app: DewixApp<TEvents>;
  children?: ReactNode;
}

type AnyDewixEventEmitter = {
  on: (event: never, listener: never) => () => void;
  once: (event: never, listener: never) => () => void;
  off: (event: never, listener?: never) => void;
  emit: (event: never, ...args: never[]) => boolean;
  listenerCount: (event: never) => number;
  eventNames: () => PropertyKey[];
  clear: () => void;
};

type DewixAppInput = Omit<DewixApp<Record<string, never>>, "events"> & {
  readonly events: AnyDewixEventEmitter;
};

function assertValidDewixApp(app: unknown): void {
  if (
    !app ||
    typeof app !== "object" ||
    !(
      "config" in app &&
      "events" in app &&
      "theme" in app &&
      "i18n" in app &&
      "api" in app
    )
  ) {
    throw new TypeError(
      "DewixProvider requires a valid DewixApp instance created with createDewix()"
    );
  }
}

/**
 * Provides an existing DEWIX Core `DewixApp` instance to descendant React components.
 */
export function DewixProvider({
  app,
  children
}: {
  app: DewixAppInput;
  children?: ReactNode;
}) {
  assertValidDewixApp(app);

  return (
    <DewixContext.Provider
      value={app as unknown as DewixApp<Record<string, never>>}
    >
      {children}
    </DewixContext.Provider>
  );
}

/**
 * Internal helper returning the nearest `DewixApp`, or `null` when outside `DewixProvider`.
 */
export function useOptionalDewix<
  TEvents extends EventMap = Record<string, never>
>(): DewixApp<TEvents> | null {
  return useContext(DewixContext) as unknown as DewixApp<TEvents> | null;
}

/**
 * Returns the nearest `DewixApp` instance provided by `DewixProvider`.
 */
export function useDewix<
  TEvents extends EventMap = Record<string, never>
>(): DewixApp<TEvents> {
  const app = useOptionalDewix<TEvents>();
  if (app === null) {
    throw new Error("useDewix must be used within a DewixProvider");
  }
  return app;
}
