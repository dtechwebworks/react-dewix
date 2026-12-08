/**
 * react-dewix — Official React bindings and hooks for DEWIX Core (dewixjs).
 * Developed by Dtech Webworks.
 */

export { DewixProvider, useDewix } from "./context.js";
export type { DewixProviderProps } from "./context.js";
export { useStore } from "./use-store.js";
export { useTheme } from "./use-theme.js";
export type { ThemeSnapshot, UseThemeResult } from "./use-theme.js";
export { useI18n } from "./use-i18n.js";
export type { UseI18nResult } from "./use-i18n.js";
export { useConfig } from "./use-config.js";
export { useDewixEvent } from "./use-dewix-event.js";
