"use client";
import "./globals.css";

// Last-resort boundary when the root layout itself fails. It replaces <html>, so the
// language script and <T> are not available: show both languages plainly.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body>
        <main className="mx-auto flex max-w-md flex-col px-6 py-20" role="alert">
          <h1 className="text-2xl font-semibold tracking-tight">Something went wrong</h1>
          <p className="text-lg text-zinc-700" lang="hi">कुछ गलत हो गया</p>
          <p className="mt-3 text-zinc-500">Please try again. / कृपया फिर से कोशिश करें।</p>
          {error.digest && <p className="mt-4 font-mono text-xs text-zinc-400">Ref: {error.digest}</p>}
          <div className="mt-8 flex flex-col gap-2 sm:flex-row">
            <button type="button" className="btn-primary" onClick={reset}>Try again / फिर कोशिश करें</button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full reload is intended here */}
            <a href="/" className="btn-secondary">Home / होम</a>
          </div>
        </main>
      </body>
    </html>
  );
}
