"use client";
import { useSyncExternalStore } from "react";
import { DEFAULT_LANG, LANG_STORAGE_KEY, pickLang, type Lang } from "./i18n";

const EVENT = "langchange";

export function currentLang(): Lang {
  if (typeof document === "undefined") return DEFAULT_LANG;
  return document.documentElement.dataset.lang === "hi" ? "hi" : "en";
}

export function setLang(lang: Lang) {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    /* storage disabled: still switch for this page view */
  }
  document.documentElement.dataset.lang = lang;
  document.documentElement.lang = lang === "hi" ? "hi-IN" : "en-IN";
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== LANG_STORAGE_KEY) return;
    const lang: Lang = e.newValue === "hi" ? "hi" : "en";
    document.documentElement.dataset.lang = lang; // keep other tabs in sync
    cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Active language for text-only places (option labels, placeholders, dialogs). */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, currentLang, () => DEFAULT_LANG);
}

/** Returns a translator: tr("English", "हिंदी") or tr("English / हिंदी"). */
export function useTr() {
  const lang = useLang();
  return (en: string, hi?: string) => (hi === undefined ? pickLang(en, lang) : lang === "hi" ? hi : en);
}

/** For non-React code paths (confirm/prompt inside handlers). */
export const tr = (en: string, hi?: string) => (hi === undefined ? pickLang(en, currentLang()) : currentLang() === "hi" ? hi : en);
