"use client";
import { useLang } from "@/lib/lang-client";

/** Text input whose placeholder follows the active language. */
export function TrInput({ placeholderEn, placeholderHi, ...rest }: { placeholderEn: string; placeholderHi: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const lang = useLang();
  return <input {...rest} placeholder={lang === "hi" ? placeholderHi : placeholderEn} />;
}
