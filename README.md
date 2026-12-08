# `react-dewix`

Official React bindings and hooks for **DEWIX Core** (`dewixjs`), developed by **Dtech Webworks**.

Supports **React 18** and **React 19** across ESM, CommonJS, and TypeScript, and includes `"use client"` directives for Next.js App Router compatibility.

## Installation

```bash
npm install react-dewix dewixjs react
```

## Peer Dependencies

- `react`: `^18.0.0 || ^19.0.0`
- `dewixjs`: `^0.1.2`

## Quick Start

```tsx
import { createDewix } from "dewixjs";
import { DewixProvider, useDewix } from "react-dewix";

const app = createDewix({
  appName: "My React App",
  theme: "light",
  locale: "en"
});

function AppHeader() {
  const dewix = useDewix();
  return <h1>{dewix.config.get("appName")}</h1>;
}

export function App() {
  return (
    <DewixProvider app={app}>
      <AppHeader />
    </DewixProvider>
  );
}
```

### `useStore`

```tsx
import { createStore } from "dewixjs";
import { useStore } from "react-dewix";

const counterStore = createStore({ count: 0, name: "DEWIX" });

function Counter() {
  const count = useStore(counterStore, (state) => state.count);

  return (
    <button onClick={() => counterStore.setState({ count: count + 1 })}>
      {count}
    </button>
  );
}
```

### `useTheme`

```tsx
import { useTheme } from "react-dewix";

function ThemeSwitcher() {
  const {
    name,
    theme,
    toggle,
    setTheme,
    updateTheme,
    getThemeValue,
    setThemeValue
  } = useTheme();

  return (
    <div style={{ color: theme.colors.text }}>
      <span>Active: {name}</span>
      <button onClick={toggle}>Toggle theme</button>
      <button onClick={() => setTheme("dark")}>Dark</button>
      <button onClick={() => setThemeValue("colors.primary", "#4f46e5")}>
        Accent ({String(getThemeValue("colors.primary"))})
      </button>
      <button onClick={() => updateTheme({ spacing: { md: 20 } })}>
        Update spacing
      </button>
    </div>
  );
}
```

> **Note:** `tokens`, `getToken()`, `setToken()`, and `updateTokens()` remain supported as `@deprecated` aliases for backward compatibility.

### `useI18n`

```tsx
import { useI18n } from "react-dewix";

function Greeting() {
  const { locale, fallbackLocale, locales, t, setLocale, setFallbackLocale } =
    useI18n();

  return (
    <div>
      <p>
        {t("greeting", { name: "DEWIX" })} ({locale}, fallback: {fallbackLocale})
      </p>
      {locales.map((code) => (
        <button key={code} onClick={() => setLocale(code)}>
          {code}
        </button>
      ))}
      <button onClick={() => setFallbackLocale("en")}>Reset fallback</button>
    </div>
  );
}
```

> **Note (`dewixjs@0.1.2` limitation):** Core `i18n.subscribe()` notifies React subscribers when `setLocale()` changes the active locale. Calls to `addMessages()`, `setMessages()`, and `setFallbackLocale()` update Core state immediately but do not emit subscriber notifications.

### `useConfig`

```tsx
import { useConfig } from "react-dewix";

function ConfigBadge() {
  const appName = useConfig((config) => config.appName);
  const fullConfig = useConfig();

  return (
    <span>
      {appName} ({fullConfig.api.baseUrl || "relative"})
    </span>
  );
}
```

### `useDewixEvent`

Built-in DEWIX Core events (`"themeChange"`, `"localeChange"`, `"configChange"`, `"storeCreate"`, `"destroy"`) infer their payload types automatically without generic arguments. For custom application events, pass both the event map type and the event name:

```tsx
import { useDewixEvent } from "react-dewix";

interface AppEvents {
  "user:login": { userId: string };
}

function LoginListener() {
  // Built-in event: payload inferred automatically as ThemeDefinition
  useDewixEvent("themeChange", (theme) => {
    console.log("Theme changed:", theme.name);
  });

  // Custom event: provide both <AppEvents, "user:login"> for strict payload typing
  useDewixEvent<AppEvents, "user:login">("user:login", (payload) => {
    console.log(payload);
  });

  return null;
}
```

## Scripts

- `npm run build` — Build ESM, CommonJS, and TypeScript declaration files into `dist/`.
- `npm test` — Run the Vitest test suite.
- `npm run typecheck` — Run strict TypeScript typechecking (`tsc --noEmit`).
- `npm run clean` — Remove `dist/`.

## License

MIT © [Dtech Webworks](./LICENSE)
