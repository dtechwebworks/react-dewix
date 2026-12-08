import { StrictMode, createElement } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { createDewix } from "dewixjs";
import type { DewixApp } from "dewixjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DewixProvider, useDewix } from "../src/index.js";
import type { DewixProviderProps } from "../src/index.js";

afterEach(() => {
  cleanup();
});

describe("DewixProvider and useDewix", () => {
  it("provides the DewixApp instance to child components", () => {
    const app = createDewix({ appName: "DEWIX React App" });

    function Child() {
      const ctxApp = useDewix();
      return <span data-testid="app-name">{ctxApp.config.get("appName")}</span>;
    }

    render(
      <DewixProvider app={app}>
        <Child />
      </DewixProvider>
    );

    expect(screen.getByTestId("app-name").textContent).toBe("DEWIX React App");
    app.destroy();
  });

  it("returns the exact same DewixApp instance reference including typed events", () => {
    interface AppEvents {
      ping: { ok: boolean };
    }

    const app = createDewix<AppEvents>();
    let captured: DewixApp<AppEvents> | undefined;

    function Reader() {
      captured = useDewix<AppEvents>();
      return null;
    }

    render(
      <DewixProvider app={app}>
        <Reader />
      </DewixProvider>
    );

    expect(captured).toBe(app);

    // React.createElement works without explicit generics for typed DewixApp
    const propsCheck: DewixProviderProps<AppEvents> = { app };
    expect(propsCheck.app).toBe(app);

    const defaultApp = createDewix({ appName: "CreateElementDefault" });
    let capturedFromCreateElement: DewixApp<AppEvents> | undefined;
    function CreateElementReader() {
      capturedFromCreateElement = useDewix<AppEvents>();
      return <span data-testid="ce-name">{useDewix().config.get("appName")}</span>;
    }

    render(createElement(DewixProvider, { app }, createElement(CreateElementReader)));
    expect(capturedFromCreateElement).toBe(app);

    cleanup();
    render(
      createElement(
        DewixProvider,
        { app: defaultApp },
        createElement(CreateElementReader)
      )
    );
    expect(screen.getByTestId("ce-name").textContent).toBe("CreateElementDefault");

    defaultApp.destroy();
    app.destroy();
  });

  it("allows deeply nested components to access the same app instance", () => {
    const app = createDewix({
      locale: "es",
      messages: {
        es: { greeting: "Hola" }
      }
    });
    let nestedCaptured: DewixApp | undefined;

    function DeepChild() {
      nestedCaptured = useDewix();
      return <span data-testid="greeting">{nestedCaptured.i18n.t("greeting")}</span>;
    }

    function Middle() {
      return (
        <div>
          <DeepChild />
        </div>
      );
    }

    render(
      <DewixProvider app={app}>
        <Middle />
      </DewixProvider>
    );

    expect(nestedCaptured).toBe(app);
    expect(screen.getByTestId("greeting").textContent).toBe("Hola");
    app.destroy();
  });

  it("throws a clear error when useDewix is called outside DewixProvider", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    function Orphan() {
      useDewix();
      return null;
    }

    try {
      expect(() => render(<Orphan />)).toThrow(
        "useDewix must be used within a DewixProvider"
      );
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it("throws a TypeError when DewixProvider receives an invalid app prop", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      expect(() =>
        render(
          <DewixProvider app={null as unknown as DewixApp}>
            <span />
          </DewixProvider>
        )
      ).toThrow(TypeError);
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it("preserves and does not destroy the app instance under React StrictMode and unmount", () => {
    const app = createDewix({ theme: "light", locale: "en" });
    const destroySpy = vi.spyOn(app, "destroy");
    const onThemeChange = vi.fn();
    app.events.on("themeChange", onThemeChange);

    let capturedInStrict: DewixApp | undefined;

    function StrictChild() {
      capturedInStrict = useDewix();
      return <span data-testid="theme">{capturedInStrict.theme.getName()}</span>;
    }

    const { unmount } = render(
      <StrictMode>
        <DewixProvider app={app}>
          <StrictChild />
        </DewixProvider>
      </StrictMode>
    );

    expect(capturedInStrict).toBe(app);
    expect(screen.getByTestId("theme").textContent).toBe("light");
    expect(destroySpy).not.toHaveBeenCalled();

    unmount();
    expect(destroySpy).not.toHaveBeenCalled();

    // App subscriptions and theme synchronization remain intact after unmount
    app.theme.set("dark");
    expect(app.config.get("theme")).toBe("dark");
    expect(onThemeChange).toHaveBeenCalledTimes(1);

    app.destroy();
  });
});
