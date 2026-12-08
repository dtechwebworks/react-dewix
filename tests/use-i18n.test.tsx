import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createDewix } from "dewixjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DewixProvider, useI18n } from "../src/index.js";
import type { UseI18nResult } from "../src/index.js";

afterEach(() => {
  cleanup();
});

describe("useI18n", () => {
  it("reads initial locale, translates keys, resolves fallback locale, and re-renders on setLocale", () => {
    const app = createDewix({
      locale: "en",
      fallbackLocale: "en",
      messages: {
        en: {
          greeting: "Hello, {{name}}!",
          onlyEn: "English fallback"
        },
        es: {
          greeting: "¡Hola, {{name}}!"
        },
        fr: {
          onlyFr: "Uniquement français"
        }
      }
    });

    function Translator() {
      const {
        locale,
        fallbackLocale,
        locales,
        t,
        setLocale,
        setFallbackLocale,
        hasKey
      } = useI18n();

      return (
        <div>
          <span data-testid="locale">{locale}</span>
          <span data-testid="fallback">{fallbackLocale}</span>
          <span data-testid="locales">{locales.join(",")}</span>
          <span data-testid="greeting">{t("greeting", { name: "DEWIX" })}</span>
          <span data-testid="fallback-text">{t("onlyEn")}</span>
          <span data-testid="missing">{t("missing.key", undefined, { defaultValue: "Default" })}</span>
          <span data-testid="has-key">{String(hasKey("greeting"))}</span>
          <button type="button" onClick={() => setLocale("es")}>
            Switch ES
          </button>
          <button
            type="button"
            onClick={() => {
              setFallbackLocale("fr");
              setLocale("de");
            }}
          >
            Switch DE with FR fallback
          </button>
        </div>
      );
    }

    render(
      <DewixProvider app={app}>
        <Translator />
      </DewixProvider>
    );

    expect(screen.getByTestId("locale").textContent).toBe("en");
    expect(screen.getByTestId("fallback").textContent).toBe("en");
    expect(screen.getByTestId("locales").textContent).toBe("en,es,fr");
    expect(screen.getByTestId("greeting").textContent).toBe("Hello, DEWIX!");
    expect(screen.getByTestId("fallback-text").textContent).toBe("English fallback");
    expect(screen.getByTestId("missing").textContent).toBe("Default");
    expect(screen.getByTestId("has-key").textContent).toBe("true");

    fireEvent.click(screen.getByText("Switch ES"));
    expect(screen.getByTestId("locale").textContent).toBe("es");
    expect(screen.getByTestId("greeting").textContent).toBe("¡Hola, DEWIX!");
    expect(screen.getByTestId("fallback-text").textContent).toBe("English fallback");
    expect(app.config.get("locale")).toBe("es");

    fireEvent.click(screen.getByText("Switch DE with FR fallback"));
    expect(screen.getByTestId("locale").textContent).toBe("de");
    expect(screen.getByTestId("fallback").textContent).toBe("fr");
    expect(app.i18n.t("onlyFr")).toBe("Uniquement français");

    app.destroy();
  });

  it("maintains stable snapshots and avoids duplicate re-renders when locale is unchanged", () => {
    const app = createDewix({
      locale: "en",
      messages: {
        en: { title: "Home" },
        fr: { title: "Accueil" }
      }
    });
    const renderCount = vi.fn();
    const capturedResults: UseI18nResult[] = [];

    function Reader({ tick }: { tick: number }) {
      renderCount(tick);
      const i18nState = useI18n();
      capturedResults.push(i18nState);
      return (
        <span data-testid="reader">
          {i18nState.locale}:{i18nState.t("title")}:{tick}
        </span>
      );
    }

    const { rerender } = render(
      <DewixProvider app={app}>
        <Reader tick={1} />
      </DewixProvider>
    );
    expect(renderCount).toHaveBeenCalledTimes(1);

    // Repeating setLocale("en") must not trigger a re-render
    act(() => {
      app.i18n.setLocale("en");
    });
    expect(renderCount).toHaveBeenCalledTimes(1);

    // Re-rendering with same locale preserves object, locales array, and callback identities
    rerender(
      <DewixProvider app={app}>
        <Reader tick={2} />
      </DewixProvider>
    );
    expect(renderCount).toHaveBeenCalledTimes(2);
    expect(capturedResults[1]).toBe(capturedResults[0]);
    expect(capturedResults[1]?.locales).toBe(capturedResults[0]?.locales);
    expect(capturedResults[1]?.t).toBe(capturedResults[0]?.t);
    expect(capturedResults[1]?.setLocale).toBe(capturedResults[0]?.setLocale);

    // Switching locale updates snapshot & t while preserving setLocale/setFallbackLocale/locales
    act(() => {
      app.i18n.setLocale("fr");
    });
    expect(renderCount).toHaveBeenCalledTimes(3);
    expect(screen.getByTestId("reader").textContent).toBe("fr:Accueil:2");
    expect(capturedResults[2]?.locales).toBe(capturedResults[1]?.locales);
    expect(capturedResults[2]?.setLocale).toBe(capturedResults[1]?.setLocale);

    app.destroy();
  });

  it("synchronizes multiple components sharing the same DewixProvider", () => {
    const app = createDewix({
      locale: "en",
      messages: {
        en: { label: "English" },
        es: { label: "Español" }
      }
    });

    function Switcher() {
      const { locale, setLocale } = useI18n();
      return (
        <button
          type="button"
          data-testid="toggle-locale"
          onClick={() => setLocale(locale === "en" ? "es" : "en")}
        >
          {locale}
        </button>
      );
    }

    function Mirror() {
      const { locale, t } = useI18n();
      return (
        <span data-testid="mirror">
          {locale}:{t("label")}
        </span>
      );
    }

    render(
      <DewixProvider app={app}>
        <Switcher />
        <Mirror />
      </DewixProvider>
    );

    expect(screen.getByTestId("toggle-locale").textContent).toBe("en");
    expect(screen.getByTestId("mirror").textContent).toBe("en:English");

    fireEvent.click(screen.getByTestId("toggle-locale"));
    expect(screen.getByTestId("toggle-locale").textContent).toBe("es");
    expect(screen.getByTestId("mirror").textContent).toBe("es:Español");

    app.destroy();
  });

  it("works in React StrictMode and SSR renderToString", () => {
    const app = createDewix({
      locale: "en",
      messages: {
        en: { welcome: "Welcome" },
        es: { welcome: "Bienvenido" }
      }
    });

    function StrictI18n() {
      const { locale, t, setLocale } = useI18n();
      return (
        <button
          type="button"
          data-testid="strict-i18n"
          onClick={() => setLocale("es")}
        >
          {`${locale}:${t("welcome")}`}
        </button>
      );
    }

    const ssrHtml = renderToString(
      <DewixProvider app={app}>
        <StrictI18n />
      </DewixProvider>
    );
    expect(ssrHtml).toContain("en:Welcome");

    const { unmount } = render(
      <StrictMode>
        <DewixProvider app={app}>
          <StrictI18n />
        </DewixProvider>
      </StrictMode>
    );
    expect(screen.getByTestId("strict-i18n").textContent).toBe("en:Welcome");

    fireEvent.click(screen.getByTestId("strict-i18n"));
    expect(screen.getByTestId("strict-i18n").textContent).toBe("es:Bienvenido");

    unmount();
    app.i18n.setLocale("en");
    expect(app.i18n.getLocale()).toBe("en");

    app.destroy();
  });

  it("throws a clear error when useI18n is called outside DewixProvider", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    function Orphan() {
      useI18n();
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
});
