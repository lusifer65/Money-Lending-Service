"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { loginUrl } from "./redirects";

const OFFLINE = "No network connection. Check Wi-Fi or mobile data and try again. / नेटवर्क नहीं है। Wi-Fi या मोबाइल डेटा जांचें और फिर कोशिश करें।";
const UNREACHABLE = "Cannot reach the server. Check that you are on the same Wi-Fi and the server computer is on, then try again. / सर्वर से संपर्क नहीं हो रहा। एक ही Wi-Fi पर हैं और सर्वर कंप्यूटर चालू है, जांचें और फिर कोशिश करें।";
const TIMEOUT = "The server took too long to answer. Check the list before trying again, so nothing is saved twice. / सर्वर ने जवाब देने में बहुत देर की। दोबारा कोशिश से पहले सूची जांचें ताकि कुछ दो बार न सेव हो।";
const REQUEST_TIMEOUT_MS = 45_000;

/** Message for a failed response that carried no readable error (e.g. server down or a proxy page). */
function statusMessage(status: number): string {
  if (status === 502 || status === 503 || status === 504) return "The server is not responding right now. Wait a minute and try again. / सर्वर अभी जवाब नहीं दे रहा। एक मिनट रुककर फिर कोशिश करें।";
  if (status === 413) return "The file or form is too large. / फ़ाइल या फ़ॉर्म बहुत बड़ा है।";
  if (status === 429) return "Too many attempts. Wait a few minutes and try again. / बहुत अधिक प्रयास। कुछ मिनट बाद फिर कोशिश करें।";
  if (status === 403) return "You are not allowed to do this. / आपको यह करने की अनुमति नहीं है।";
  if (status === 404) return "Not found. It may have been removed. Refresh the page. / नहीं मिला। हटाया गया हो सकता है। पेज रीफ्रेश करें।";
  if (status >= 500) return `Something went wrong on the server (error ${status}). Please try again. / सर्वर पर कुछ गलत हो गया (त्रुटि ${status})। फिर से कोशिश करें।`;
  return `Request failed (error ${status}). / अनुरोध विफल (त्रुटि ${status})।`;
}

export async function api<T = Record<string, unknown>>(url: string, opts: { method?: string; json?: unknown; form?: FormData } = {}): Promise<T> {
  let res: Response;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    res = await fetch(url, {
      method: opts.method ?? (opts.json || opts.form ? "POST" : "GET"),
      headers: opts.json ? { "content-type": "application/json" } : undefined,
      body: opts.form ?? (opts.json ? JSON.stringify(opts.json) : undefined),
      credentials: "same-origin",
      signal: ctrl.signal,
    });
  } catch (e) {
    if (ctrl.signal.aborted) throw new Error(TIMEOUT);
    if (process.env.NODE_ENV !== "production") console.error("[api] request failed", url, e);
    throw new Error(typeof navigator !== "undefined" && navigator.onLine === false ? OFFLINE : UNREACHABLE);
  } finally {
    clearTimeout(timer);
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; ref?: string };
  if (res.status === 401 && typeof window !== "undefined" && !url.startsWith("/api/auth")) {
    // Session expired mid-task: log in again and come back to this page.
    window.location.href = loginUrl(window.location.pathname + window.location.search, "expired");
    throw new Error("Session expired / सत्र समाप्त");
  }
  if (!res.ok) {
    if (process.env.NODE_ENV !== "production") console.error(`[api] ${res.status} ${url}`, data);
    throw new Error(data.error || statusMessage(res.status));
  }
  return data as T;
}

/** Submit helper: busy state, error message, and refresh/redirect on success. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  async function run<T>(fn: () => Promise<T>, after?: { redirect?: string | ((r: T) => string); refresh?: boolean; message?: string }) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const r = await fn();
      if (after?.message) setSuccess(after.message);
      if (after?.redirect) router.push(typeof after.redirect === "function" ? after.redirect(r) : after.redirect);
      if (after?.refresh !== false) router.refresh();
      return r;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, success, run, setError };
}
