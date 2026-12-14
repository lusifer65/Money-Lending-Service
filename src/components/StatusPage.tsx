import Link from "next/link";
import { T } from "./T";
import { Icon } from "./Icon";
import { BackButton } from "./BackButton";

/** Shared layout for not-found / error / access fallbacks: short, calm, one clear next step. */
export function StatusPage({
  code, title, message, homeHref = "/", showBack = true, children,
}: {
  code?: string;
  title: { en: string; hi: string };
  message: { en: string; hi: string };
  homeHref?: string;
  showBack?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section className="mx-auto flex max-w-md flex-col items-center py-12 text-center sm:py-20" aria-labelledby="status-title">
      <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-zinc-400 shadow-card ring-1 ring-zinc-900/[0.06]">
        <Icon name={code === "404" ? "search" : "alert"} className="h-8 w-8" />
      </span>
      {code && <p className="mb-2 font-mono text-xs font-semibold tracking-widest text-brand-700">{code}</p>}
      <h1 id="status-title" className="text-2xl font-bold tracking-tight text-zinc-900"><T {...title} /></h1>
      <p className="mt-2 text-zinc-500"><T {...message} /></p>
      <div className="mt-8 flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
        {children}
        <Link href={homeHref} className="btn-primary"><T en="Go to home" hi="होम पर जाएं" /></Link>
        {showBack && <BackButton fallbackHref={homeHref} />}
      </div>
    </section>
  );
}
