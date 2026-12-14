"use client";
import { useLang } from "@/lib/lang-client";

/** <option> whose text follows the active language (options can only contain plain text). */
export function Opt({ en, hi, ...rest }: { en: string; hi?: string } & React.OptionHTMLAttributes<HTMLOptionElement>) {
  const lang = useLang();
  return <option {...rest}>{lang === "hi" && hi ? hi : en}</option>;
}
