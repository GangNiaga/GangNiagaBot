import { useSyncExternalStore } from "react";

export type UiLanguage = "bm" | "en";

export const UI_LANGUAGE_STORAGE_KEY = "language";
const DEFAULT_LANGUAGE: UiLanguage = "en";
const listeners = new Set<() => void>();
let memoryLanguage: UiLanguage | undefined;

export function parseUiLanguage(value: string | null): UiLanguage {
  return value === "bm" ? "bm" : DEFAULT_LANGUAGE;
}

export function getUiLanguage(): UiLanguage {
  if (memoryLanguage !== undefined) return memoryLanguage;
  try {
    return parseUiLanguage(
      window.localStorage.getItem(UI_LANGUAGE_STORAGE_KEY),
    );
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function uiLanguageTag(language: UiLanguage): "ms-MY" | "en" {
  return language === "bm" ? "ms-MY" : "en";
}

export function syncUiLanguageToDocument(): void {
  if (typeof document !== "undefined") {
    document.documentElement.lang = uiLanguageTag(getUiLanguage());
  }
}

function publishChange(): void {
  syncUiLanguageToDocument();
  for (const listener of listeners) listener();
}

export function setUiLanguage(language: UiLanguage): void {
  try {
    window.localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, language);
    memoryLanguage = undefined;
  } catch {
    memoryLanguage = language;
  }
  publishChange();
}

function onStorage(event: StorageEvent): void {
  if (event.key !== UI_LANGUAGE_STORAGE_KEY && event.key !== null) return;
  if (event.storageArea !== null && event.storageArea !== window.localStorage)
    return;
  memoryLanguage = undefined;
  publishChange();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function useUiLanguage(): UiLanguage {
  return useSyncExternalStore(subscribe, getUiLanguage, () => DEFAULT_LANGUAGE);
}
