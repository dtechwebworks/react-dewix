import type { DewixEvents, EventListener, EventMap } from "dewixjs";
import { useEffect, useRef } from "react";
import { useDewix } from "./context.js";

/**
 * Subscribes a React component to an event on the `DewixProvider` `EventEmitter`
 * (`events.on()`), automatically unsubscribing on unmount and keeping the latest
 * handler ref without resubscribing on every render.
 */
export function useDewixEvent<
  TEvents extends EventMap = Record<string, unknown>,
  K extends keyof DewixEvents<TEvents> = keyof DewixEvents<TEvents>
>(event: K, handler: EventListener<DewixEvents<TEvents>[K]>): void {
  const { events } = useDewix<TEvents>();

  if (typeof handler !== "function") {
    throw new TypeError("useDewixEvent handler must be a function");
  }

  const handlerRef = useRef<EventListener<DewixEvents<TEvents>[K]>>(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const listener: EventListener<DewixEvents<TEvents>[K]> = (payload) => {
      handlerRef.current(payload);
    };

    return events.on(event, listener);
  }, [events, event]);
}
