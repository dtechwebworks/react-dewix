import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createDewix, createTheme, createThemeManager } from "dewixjs";
import type { ShadowToken, ThemeDefinition, ThemeManager } from "dewixjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DewixProvider, useTheme } from "../src/index.js";

afterEach(() => {
  cleanup();
});

describe("useTheme", () => {
  it("reads initial theme from DewixProvider and updates on toggle, setTheme, setToken, and updateTokens", () => {
    const ocean = createTheme("ocean", {
      mode: "dark",
      tokens: {
        colors: { primary: "#0ea5e9" }
      }
    });
    const app = createDewix({
      theme: "light",
      themes: [ocean]
    });

    function ThemeControls() {
      const {
        theme,
        name,
        mode,
        tokens,
        toggle,
        setTheme,
        setToken,
        updateTokens,
        getToken
      } = useTheme();
      const smShadow = getToken<ShadowToken>("shadows.sm");

      return (
        <div>
          <span data-testid="name">{name}</span>
          <span data-testid="mode">{mode}</span>
          <span data-testid="primary">{tokens.colors.primary}</span>
          <span data-testid="theme-primary">{theme.tokens.colors.primary}</span>
          <span data-testid="shadow-blur">{smShadow?.blurRadius}</span>
          <button type="button" onClick={() => toggle()}>
            Toggle
          </button>
          <button type="button" onClick={() => setTheme("ocean")}>
            Set Ocean
          </button>
          <button
            type="button"
            onClick={() => setToken("colors.primary", "#ef4444")}
          >
            Set Primary
          </button>
          <button
            type="button"
            onClick={() => updateTokens({ spacing: { md: 24 } })}
          >
            Update Spacing
          </button>
          <span data-testid="spacing-md">{tokens.spacing.md}</span>
        </div>
      );
    }

    render(
      <DewixProvider app={app}>
        <ThemeControls />
      </DewixProvider>
    );

    expect(screen.getByTestId("name").textContent).toBe("light");
    expect(screen.getByTestId("mode").textContent).toBe("light");
    expect(screen.getByTestId("shadow-blur").textContent).toBeTruthy();

    fireEvent.click(screen.getByText("Toggle"));
    expect(screen.getByTestId("name").textContent).toBe("dark");
    expect(screen.getByTestId("mode").textContent).toBe("dark");
    expect(app.config.get("theme")).toBe("dark");

    fireEvent.click(screen.getByText("Set Ocean"));
    expect(screen.getByTestId("name").textContent).toBe("ocean");
    expect(screen.getByTestId("primary").textContent).toBe("#0ea5e9");
    expect(screen.getByTestId("theme-primary").textContent).toBe("#0ea5e9");

    fireEvent.click(screen.getByText("Set Primary"));
    expect(screen.getByTestId("primary").textContent).toBe("#ef4444");

    fireEvent.click(screen.getByText("Update Spacing"));
    expect(screen.getByTestId("spacing-md").textContent).toBe("24");

    app.destroy();
  });

  it("caches theme snapshots across re-renders when theme has not changed (no infinite loops)", () => {
    const app = createDewix({ theme: "light" });
    const renderCount = vi.fn();
    const capturedThemes: ThemeDefinition[] = [];

    function SnapshotReader({ tick }: { tick: number }) {
      renderCount(tick);
      const { theme } = useTheme();
      capturedThemes.push(theme);
      return <span data-testid="tick-theme">{theme.name}:{tick}</span>;
    }

    const { rerender } = render(
      <DewixProvider app={app}>
        <SnapshotReader tick={1} />
      </DewixProvider>
    );
    expect(renderCount).toHaveBeenCalledTimes(1);

    // Calling set("light") with identical active theme must not trigger re-render
    act(() => {
      app.theme.set("light");
    });
    expect(renderCount).toHaveBeenCalledTimes(1);

    // Parent re-render returns exact cached ThemeDefinition reference
    rerender(
      <DewixProvider app={app}>
        <SnapshotReader tick={2} />
      </DewixProvider>
    );
    expect(renderCount).toHaveBeenCalledTimes(2);
    expect(capturedThemes[1]).toBe(capturedThemes[0]);
    expect(capturedThemes[1]?.tokens).toBe(capturedThemes[0]?.tokens);

    // Switching to dark yields a new ThemeDefinition snapshot
    act(() => {
      app.theme.set("dark");
    });
    expect(renderCount).toHaveBeenCalledTimes(3);
    expect(capturedThemes[2]).not.toBe(capturedThemes[1]);
    expect(capturedThemes[2]?.name).toBe("dark");

    app.destroy();
  });

  it("supports an explicit ThemeManager outside DewixProvider and synchronizes multiple components", () => {
    const standalone = createThemeManager({ initialTheme: "light" });

    function PanelA() {
      const { name, toggle } = useTheme(standalone);
      return (
        <button type="button" data-testid="panel-a" onClick={() => toggle()}>
          {name}
        </button>
      );
    }

    function PanelB() {
      const { name, mode } = useTheme(standalone);
      return (
        <span data-testid="panel-b">
          {name}:{mode}
        </span>
      );
    }

    render(
      <div>
        <PanelA />
        <PanelB />
      </div>
    );

    expect(screen.getByTestId("panel-a").textContent).toBe("light");
    expect(screen.getByTestId("panel-b").textContent).toBe("light:light");

    fireEvent.click(screen.getByTestId("panel-a"));
    expect(screen.getByTestId("panel-a").textContent).toBe("dark");
    expect(screen.getByTestId("panel-b").textContent).toBe("dark:dark");
  });

  it("throws clear errors when used outside DewixProvider without a manager or with an invalid manager", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    function MissingProvider() {
      useTheme();
      return null;
    }

    function InvalidManager() {
      useTheme({} as unknown as ThemeManager);
      return null;
    }

    try {
      expect(() => render(<MissingProvider />)).toThrow(
        "useTheme must be used within a DewixProvider or receive a ThemeManager instance"
      );
      expect(() => render(<InvalidManager />)).toThrow(TypeError);
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it("works cleanly in React StrictMode and SSR renderToString", () => {
    const app = createDewix({ theme: "dark" });

    function StrictThemeView() {
      const { name, mode, toggle } = useTheme();
      return (
        <button type="button" data-testid="strict-theme" onClick={() => toggle()}>
          {name}:{mode}
        </button>
      );
    }

    const ssrHtml = renderToString(
      <DewixProvider app={app}>
        <StrictThemeView />
      </DewixProvider>
    );
    expect(ssrHtml).toContain("dark");

    render(
      <StrictMode>
        <DewixProvider app={app}>
          <StrictThemeView />
        </DewixProvider>
      </StrictMode>
    );
    expect(screen.getByTestId("strict-theme").textContent).toBe("dark:dark");

    fireEvent.click(screen.getByTestId("strict-theme"));
    expect(screen.getByTestId("strict-theme").textContent).toBe("light:light");

    app.destroy();
  });

  it("supports canonical theme.colors access, updateTheme, getThemeValue, and setThemeValue with synchronized snapshots", () => {
    const app = createDewix({ theme: "light" });

    function CanonicalThemeView() {
      const {
        theme,
        tokens,
        name,
        mode,
        updateTheme,
        getThemeValue,
        setThemeValue
      } = useTheme();
      const primaryValue = getThemeValue<string>("colors.primary");
      const smShadow = getThemeValue<ShadowToken>("shadows.sm");

      return (
        <div>
          <span data-testid="c-name">{name}</span>
          <span data-testid="c-mode">{mode}</span>
          <span data-testid="c-primary">{theme.colors.primary}</span>
          <span data-testid="c-tokens-primary">{tokens.colors.primary}</span>
          <span data-testid="c-value">{primaryValue}</span>
          <span data-testid="c-shadow">{smShadow?.blurRadius}</span>
          <span data-testid="c-spacing">{theme.spacing.md}</span>
          <span data-testid="c-same-tokens">{String(theme.tokens === tokens)}</span>
          <button
            type="button"
            onClick={() => setThemeValue("colors.primary", "#16a34a")}
          >
            Set Theme Value
          </button>
          <button
            type="button"
            onClick={() => updateTheme({ spacing: { md: 28 }, colors: { accent: "#ec4899" } })}
          >
            Update Theme
          </button>
        </div>
      );
    }

    render(
      <DewixProvider app={app}>
        <CanonicalThemeView />
      </DewixProvider>
    );

    expect(screen.getByTestId("c-name").textContent).toBe("light");
    expect(screen.getByTestId("c-mode").textContent).toBe("light");
    expect(screen.getByTestId("c-same-tokens").textContent).toBe("true");
    expect(screen.getByTestId("c-primary").textContent).toBe(
      screen.getByTestId("c-tokens-primary").textContent
    );
    expect(screen.getByTestId("c-value").textContent).toBe(
      screen.getByTestId("c-primary").textContent
    );
    expect(screen.getByTestId("c-shadow").textContent).toBeTruthy();

    fireEvent.click(screen.getByText("Set Theme Value"));
    expect(screen.getByTestId("c-primary").textContent).toBe("#16a34a");
    expect(screen.getByTestId("c-tokens-primary").textContent).toBe("#16a34a");
    expect(screen.getByTestId("c-value").textContent).toBe("#16a34a");
    expect(screen.getByTestId("c-same-tokens").textContent).toBe("true");

    fireEvent.click(screen.getByText("Update Theme"));
    expect(screen.getByTestId("c-spacing").textContent).toBe("28");
    expect(app.theme.getThemeValue<string>("colors.accent")).toBe("#ec4899");

    app.destroy();
  });
});
