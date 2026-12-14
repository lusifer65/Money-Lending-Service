"use client";
import { useEffect } from "react";
import Link from "next/link";
import { T } from "./T";

/**
 * Error-boundary UI. In production never shows the raw error text (it may contain internal details);
 * shows the digest so staff can match it with the server log. In development it also shows the error.
 */
export function ErrorFallback({ error, reset, homeHref = "/" }: { error: Error & { digest?: string }; reset: () => void; homeHref?: string }) {
  useEffect(() => { console.error(error); }, [error]);
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return (
    <section className="mx-auto flex max-w-md flex-col py-12 sm:py-20" role="alert" aria-labelledby="error-title">
      <h1 id="error-title" className="text-2xl font-semibold tracking-tight text-zinc-900">
        {offline ? <T en="You are offline" hi="इंटरनेट नहीं है" /> : <T en="Something went wrong" hi="कुछ गलत हो गया" />}
      </h1>
      <p className="mt-2 text-zinc-500">
        {offline
          ? <T en="Check your internet connection and try again. Nothing was saved twice." hi="इंटरनेट कनेक्शन जांचें और फिर कोशिश करें। कुछ भी दो बार सेव नहीं हुआ।" />
          : <T en="This page could not be loaded. Please try again. If it keeps happening, contact your admin." hi="यह पेज लोड नहीं हो सका। फिर से कोशिश करें। बार-बार हो तो एडमिन से संपर्क करें।" />}
      </p>
      {error.digest && <p className="mt-4 font-mono text-xs text-zinc-400">Ref: {error.digest}</p>}
      {/* Development only: the real cause, so it can be fixed quickly. Production never shows it. */}
      {process.env.NODE_ENV !== "production" && error.message && (
        <pre className="mt-4 max-h-60 overflow-auto whitespace-pre-wrap rounded-xl bg-red-50 p-3 text-xs text-red-800 ring-1 ring-red-600/15 ring-inset">[dev] {error.message}</pre>
      )}
      <div className="mt-8 flex flex-col gap-2 sm:flex-row">
        <button type="button" className="btn-primary" onClick={reset}><T en="Try again" hi="फिर कोशिश करें" /></button>
        <Link href={homeHref} className="btn-secondary"><T en="Go to home" hi="होम पर जाएं" /></Link>
      </div>
    </section>
  );
}
