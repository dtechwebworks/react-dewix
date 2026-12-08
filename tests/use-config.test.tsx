import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, render, screen } from "@testing-library/react";
import { createDewix } from "dewixjs";
import type { DewixConfig } from "dewixjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DewixProvider, useConfig } from "../src/index.js";

afterEach(() => {
  cleanup();
});

describe("useConfig", () => {
  it("reads initial configuration, full config, individual values, and nested configuration", () => {
    const app = createDewix({
      appName: "Portal",
      debug: true,
      api: {
        baseUrl: "https://api.example.com",
        timeoutMs: 5000
      }
    });

    function ConfigViewer() {
      const full = useConfig();
      const appName = useConfig((c) => c.appName);
      const baseUrl = useConfig((c) => c.api.baseUrl);
      const timeoutMs = useConfig((c) => c.api.timeoutMs);

      return (
        <div>
          <span data-testid="full">{`${full.appName}:${String(full.debug)}:${full.api.baseUrl}`}</span>
          <span data-testid="name">{appName}</span>
          <span data-testid="url">{baseUrl}</span>
          <span data-testid="timeout">{timeoutMs}</span>
        </div>
      );
    }

    render(
      <DewixProvider app={app}>
        <ConfigViewer />
      </DewixProvider>
    );

    expect(screen.getByTestId("full").textContent).toBe(
      "Portal:true:https://api.example.com"
    );
    expect(screen.getByTestId("name").textContent).toBe("Portal");
    expect(screen.getByTestId("url").textContent).toBe("https://api.example.com");
    expect(screen.getByTestId("timeout").textContent).toBe("5000");

    app.destroy();
  });

  it("re-renders automatically on config.set, config.update, and config.reset", () => {
    const app = createDewix({
      appName: "Initial",
      debug: false,
      api: { baseUrl: "https://v1.example.com", timeoutMs: 4000 }
    });

    function ReactiveConfig() {
      const appName = useConfig((c) => c.appName);
      const baseUrl = useConfig((c) => c.api.baseUrl);
      const debug = useConfig((c) => c.debug);
      return (
        <span data-testid="cfg">{`${appName}:${String(debug)}:${baseUrl}`}</span>
      );
    }

    render(
      <DewixProvider app={app}>
        <ReactiveConfig />
      </DewixProvider>
    );
    expect(screen.getByTestId("cfg").textContent).toBe(
      "Initial:false:https://v1.example.com"
    );

    act(() => {
      app.config.set("appName", "Updated");
    });
    expect(screen.getByTestId("cfg").textContent).toBe(
      "Updated:false:https://v1.example.com"
    );

    act(() => {
      app.config.update({
        debug: true,
        api: { baseUrl: "https://v2.example.com" }
      });
    });
    expect(screen.getByTestId("cfg").textContent).toBe(
      "Updated:true:https://v2.example.com"
    );

    act(() => {
      app.config.reset();
    });
    expect(screen.getByTestId("cfg").textContent).toBe("DEWIX App:false:");

    app.destroy();
  });

  it("maintains snapshot stability across re-renders and skips unrelated updates", () => {
    const app = createDewix({
      appName: "StableApp",
      debug: false,
      api: { baseUrl: "https://api.example.com", timeoutMs: 5000 }
    });
    const fullRenderSpy = vi.fn();
    const apiRenderSpy = vi.fn();
    const fullRefs: DewixConfig[] = [];

    function FullReader({ tick }: { tick: number }) {
      fullRenderSpy(tick);
      const full = useConfig();
      fullRefs.push(full);
      return <span data-testid="full-reader">{`${full.appName}:${tick}`}</span>;
    }

    function ApiOnlyReader() {
      apiRenderSpy();
      const api = useConfig((c) => c.api);
      return <span data-testid="api-reader">{api.baseUrl}</span>;
    }

    const { rerender } = render(
      <DewixProvider app={app}>
        <FullReader tick={1} />
        <ApiOnlyReader />
      </DewixProvider>
    );

    expect(fullRenderSpy).toHaveBeenCalledTimes(1);
    expect(apiRenderSpy).toHaveBeenCalledTimes(1);

    // Parent re-render returns exact cached DewixConfig snapshot (no clone loop)
    rerender(
      <DewixProvider app={app}>
        <FullReader tick={2} />
        <ApiOnlyReader />
      </DewixProvider>
    );
    expect(fullRefs[1]).toBe(fullRefs[0]);
    const apiRendersBeforeUnrelated = apiRenderSpy.mock.calls.length;

    // Changing unrelated top-level debug must NOT re-render ApiOnlyReader
    act(() => {
      app.config.set("debug", true);
    });
    expect(fullRenderSpy).toHaveBeenCalledTimes(3);
    expect(apiRenderSpy).toHaveBeenCalledTimes(apiRendersBeforeUnrelated);

    // Changing api.baseUrl DOES re-render ApiOnlyReader
    act(() => {
      app.config.update({ api: { baseUrl: "https://next.example.com" } });
    });
    expect(apiRenderSpy).toHaveBeenCalledTimes(apiRendersBeforeUnrelated + 1);
    expect(screen.getByTestId("api-reader").textContent).toBe(
      "https://next.example.com"
    );

    app.destroy();
  });

  it("supports custom equality functions and multiple synchronized components", () => {
    const app = createDewix({
      appName: "Multi",
      debug: false,
      api: { baseUrl: "https://a.example.com", timeoutMs: 3000 }
    });
    const summaryRenderSpy = vi.fn();
    const summaryRefs: Array<{ appName: string; baseUrl: string }> = [];

    function SummaryReader() {
      summaryRenderSpy();
      const summary = useConfig(
        (c) => ({ appName: c.appName, baseUrl: c.api.baseUrl }),
        (a, b) => a.appName === b.appName && a.baseUrl === b.baseUrl
      );
      summaryRefs.push(summary);
      return (
        <span data-testid="summary">{`${summary.appName}:${summary.baseUrl}`}</span>
      );
    }

    function DebugReader() {
      const debug = useConfig((c) => c.debug);
      return <span data-testid="debug">{String(debug)}</span>;
    }

    render(
      <DewixProvider app={app}>
        <SummaryReader />
        <DebugReader />
      </DewixProvider>
    );
    expect(summaryRenderSpy).toHaveBeenCalledTimes(1);

    // Unrelated update skipped by custom equalityFn
    act(() => {
      app.config.set("debug", true);
    });
    expect(summaryRenderSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("debug").textContent).toBe("true");

    // Selected field change triggers re-render with new object
    act(() => {
      app.config.set("appName", "MultiV2");
    });
    expect(summaryRenderSpy).toHaveBeenCalledTimes(2);
    expect(summaryRefs[1]).not.toBe(summaryRefs[0]);
    expect(screen.getByTestId("summary").textContent).toBe(
      "MultiV2:https://a.example.com"
    );

    app.destroy();
  });

  it("works in React StrictMode and SSR renderToString", () => {
    const app = createDewix({ appName: "SSRApp", debug: true });

    function StrictConfigView() {
      const appName = useConfig((c) => c.appName);
      const debug = useConfig((c) => c.debug);
      return <span data-testid="strict-cfg">{`${appName}:${String(debug)}`}</span>;
    }

    const ssrHtml = renderToString(
      <DewixProvider app={app}>
        <StrictConfigView />
      </DewixProvider>
    );
    expect(ssrHtml).toContain("SSRApp:true");

    const { unmount } = render(
      <StrictMode>
        <DewixProvider app={app}>
          <StrictConfigView />
        </DewixProvider>
      </StrictMode>
    );
    expect(screen.getByTestId("strict-cfg").textContent).toBe("SSRApp:true");

    act(() => {
      app.config.set("appName", "SSRUpdated");
    });
    expect(screen.getByTestId("strict-cfg").textContent).toBe("SSRUpdated:true");

    unmount();
    app.destroy();
  });

  it("throws clear errors outside DewixProvider or on invalid selector/equalityFn", () => {
    const app = createDewix();
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    function OutsideProvider() {
      useConfig();
      return null;
    }

    function InvalidSelector() {
      useConfig("bad" as unknown as (c: DewixConfig) => string);
      return null;
    }

    function InvalidEquality() {
      useConfig(
        (c) => c.appName,
        "bad" as unknown as (a: string, b: string) => boolean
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
            <InvalidSelector />
          </DewixProvider>
        )
      ).toThrow(TypeError);
      expect(() =>
        render(
          <DewixProvider app={app}>
            <InvalidEquality />
          </DewixProvider>
        )
      ).toThrow(TypeError);
    } finally {
      consoleSpy.mockRestore();
      app.destroy();
    }
  });
});
