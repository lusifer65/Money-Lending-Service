"use client";
import { useRouter } from "next/navigation";
import { T } from "./T";

/** Goes back in history; if the page was opened directly (no history), goes to `fallbackHref`. */
export function BackButton({ fallbackHref = "/" }: { fallbackHref?: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn-secondary"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallbackHref))}
    >
      <T en="Go back" hi="वापस जाएं" />
    </button>
  );
}
