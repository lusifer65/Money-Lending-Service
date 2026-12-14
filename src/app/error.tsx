"use client";
import { ErrorFallback } from "@/components/ErrorFallback";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="px-6"><ErrorFallback error={error} reset={reset} /></main>;
}
