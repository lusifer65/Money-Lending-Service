import { splitBi } from "@/lib/i18n";

/**
 * Renders both languages; CSS shows only the active one (html[data-lang]).
 * Works in server and client components with no hydration mismatch.
 */
export function T({ en, hi }: { en: React.ReactNode; hi?: React.ReactNode }) {
  if (hi == null || hi === "") return <>{en}</>;
  return (
    <>
      <span data-l="en">{en}</span>
      <span data-l="hi" lang="hi">{hi}</span>
    </>
  );
}

/** Same as <T>, from a combined "English / हिंदी" string (e.g. shared label constants). */
export function L({ text }: { text: string }) {
  const p = splitBi(text);
  return p ? <T en={p.en} hi={p.hi} /> : <>{text}</>;
}
