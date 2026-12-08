import { StrictMode, useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createDewix } from "dewixjs";
import type { ThemeDefinition } from "dewixjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DewixProvider, useDewixEvent } from "../src/index.js";

afterEach(() => {
  cleanup();
});

describe("useDewixEvent", () => {
  it("receives emitted built-in and custom events with strict payload typing", () => {
    interface AppEvents {
      "user:login": { userId: string; role: "admin" | "member" };
    }

    const app = createDewix<AppEvents>();
    const receivedLogins: Array<{ userId: string; role: "admin" | "member" }> = [];
    const receivedThemes: ThemeDefinition[] = [];

    function EventListeners() {
      useDewixEvent<AppEvents, "user:login">("user:login", (payload) => {
        // Compile-time check: payload fields are strictly typed
        const id: string = payload.userId;
        const role: "admin" | "member" = payload.role;
        receivedLogins.push({ userId: id, role });
      });

      useDewixEvent("themeChange", (theme) => {
        receivedThemes.push(theme);
      });

      return null;
    }

    render(
      <DewixProvider app={app}>
        <EventListeners />
      </DewixProvider>
    );

    act(() => {
      app.events.emit("user:login", { userId: "u_123", role: "admin" });
      app.theme.set("dark");
    });

    expect(receivedLogins).toEqual([{ userId: "u_123", role: "admin" }]);
    expect(receivedThemes).toHaveLength(1);
    expect(receivedThemes[0]?.name).toBe("dark");

    app.destroy();
  });

  it("supports multiple components listening to the same event and cleans up on unmount", () => {
    interface AppEvents {
      ping: { seq: number };
    }

    const app = createDewix<AppEvents>();
    const listenerA = vi.fn();
    const listenerB = vi.fn();

    function ListenerA() {
      useDewixEvent<AppEvents, "ping">("ping", (payload) => listenerA(payload.seq));
      return <span data-testid="a">A</span>;
    }

    function ListenerB() {
      useDewixEvent<AppEvents, "ping">("ping", (payload) => listenerB(payload.seq));
      return <span data-testid="b">B</span>;
    }

    function Host({ showA }: { showA: boolean }) {
      return (
        <div>
          {showA && <ListenerA />}
          <ListenerB />
        </div>
      );
    }

    const { rerender, unmount } = render(
      <DewixProvider app={app}>
        <Host showA={true} />
      </DewixProvider>
    );

    expect(app.events.listenerCount("ping")).toBe(2);

    act(() => {
      app.events.emit("ping", { seq: 1 });
    });
    expect(listenerA).toHaveBeenCalledWith(1);
    expect(listenerB).toHaveBeenCalledWith(1);

    // Unmount ListenerA: ListenerB stays subscribed
    rerender(
      <DewixProvider app={app}>
        <Host showA={false} />
      </DewixProvider>
    );
    expect(app.events.listenerCount("ping")).toBe(1);

    act(() => {
      app.events.emit("ping", { seq: 2 });
    });
    expect(listenerA).toHaveBeenCalledTimes(1);
    expect(listenerB).toHaveBeenCalledTimes(2);
    expect(listenerB).toHaveBeenLastCalledWith(2);

    // Unmount all: zero listeners remain
    unmount();
    expect(app.events.listenerCount("ping")).toBe(0);

    app.destroy();
  });

  it("uses the latest handler ref without resubscribing on handler changes", () => {
    interface AppEvents {
      notify: { text: string };
    }

    const app = createDewix<AppEvents>();
    const onSpy = vi.spyOn(app.events, "on");
    const logSpy = vi.fn();

    function DynamicHandler() {
      const [prefix, setPrefix] = useState("v1");

      // New inline handler on every render, capturing latest prefix
      useDewixEvent<AppEvents, "notify">("notify", (payload) => {
        logSpy(`${prefix}:${payload.text}`);
      });

      return (
        <button type="button" onClick={() => setPrefix("v2")}>
          Upgrade
        </button>
      );
    }

    render(
      <DewixProvider app={app}>
        <DynamicHandler />
      </DewixProvider>
    );

    expect(onSpy).toHaveBeenCalledTimes(1);

    act(() => {
      app.events.emit("notify", { text: "first" });
    });
    expect(logSpy).toHaveBeenLastCalledWith("v1:first");

    // Re-render creates a new handler closure; events.on must NOT be called again
    fireEvent.click(screen.getByText("Upgrade"));
    expect(onSpy).toHaveBeenCalledTimes(1);
    expect(app.events.listenerCount("notify")).toBe(1);

    act(() => {
      app.events.emit("notify", { text: "second" });
    });
    expect(logSpy).toHaveBeenLastCalledWith("v2:second");

    app.destroy();
  });

  it("handles React StrictMode mount/unmount/remount cleanly without duplicate listeners", () => {
    interface AppEvents {
      "user:login": { userId: string };
    }

    const app = createDewix<AppEvents>();
    const received: string[] = [];

    function StrictSubscriber() {
      useDewixEvent<AppEvents, "user:login">("user:login", (payload) => {
        received.push(payload.userId);
      });
      return null;
    }

    const { unmount } = render(
      <StrictMode>
        <DewixProvider app={app}>
          <StrictSubscriber />
        </DewixProvider>
      </StrictMode>
    );

    // Even after StrictMode double-effect, only one active subscription should exist
    expect(app.events.listenerCount("user:login")).toBe(1);

    act(() => {
      app.events.emit("user:login", { userId: "alice" });
    });
    expect(received).toEqual(["alice"]);

    unmount();
    expect(app.events.listenerCount("user:login")).toBe(0);

    app.destroy();
  });

  it("throws clear errors when used outside DewixProvider or passed a non-function handler", () => {
    const app = createDewix();
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    function OutsideProvider() {
      useDewixEvent("themeChange", () => {});
      return null;
    }

    function InvalidHandler() {
      useDewixEvent(
        "themeChange",
        "not-a-fn" as unknown as (t: ThemeDefinition) => void
      );
      return null;
    }

    try {
      expect(() => render(<OutsideProvider />)).toThrow(
        "useDewix must be used within a DewixProvider"
      );
      expect(() =>
        render(
          <DewixProvider app={app}>
            <InvalidHandler />
          </DewixProvider>
        )
      ).toThrow(TypeError);
    } finally {
      consoleSpy.mockRestore();
      app.destroy();
    }
  });
});
