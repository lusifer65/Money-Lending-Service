// Language helpers shared by server and client code.
export type Lang = "en" | "hi";
export const LANGS: Lang[] = ["en", "hi"];
export const DEFAULT_LANG: Lang = "en";
export const LANG_STORAGE_KEY = "lang";

const DEVANAGARI = /[ऀ-ॿ]/;

/** Splits "English / हिंदी" into its parts. Returns null when the text isn't bilingual. */
export function splitBi(text: string): { en: string; hi: string } | null {
  const i = text.lastIndexOf(" / ");
  if (i < 0) return null;
  const en = text.slice(0, i).trim();
  const hi = text.slice(i + 3).trim();
  if (!DEVANAGARI.test(hi) || DEVANAGARI.test(en)) return null;
  return { en, hi };
}

/** Picks one language from an "English / हिंदी" string (e.g. server error messages). */
export function pickLang(text: string, lang: Lang): string {
  // Development builds append "\n[dev] <cause>" to server errors; keep it in both languages.
  const at = text.indexOf("\n[dev] ");
  const main = at < 0 ? text : text.slice(0, at);
  const parts = splitBi(main);
  return (parts ? parts[lang] : main) + (at < 0 ? "" : text.slice(at));
}
