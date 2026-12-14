import { redirect } from "next/navigation";
import { getSessionUser, homeFor } from "@/lib/session";
import { safeNext } from "@/lib/redirects";
import { LoginForm } from "./LoginForm";
import { googleEnabled } from "@/lib/google";
import { T } from "@/components/T";
import { Notice } from "@/components/ui";

type Search = { next?: string; reason?: string };

const REASONS: Record<string, { en: string; hi: string }> = {
  expired: { en: "Your session expired. Please log in again.", hi: "आपका सत्र समाप्त हो गया। कृपया फिर से लॉगिन करें।" },
  logged_out: { en: "You have been logged out.", hi: "आप लॉगआउट हो गए हैं।" },
  google_not_linked: { en: "This Google account isn't connected yet. Log in with mobile and password, then connect Google from your profile.", hi: "यह Google खाता अभी जुड़ा नहीं है। मोबाइल और पासवर्ड से लॉगिन करके प्रोफ़ाइल से Google जोड़ें।" },
  google_failed: { en: "Google sign-in didn't complete. Please try again.", hi: "Google लॉगिन पूरा नहीं हुआ। फिर से प्रयास करें।" },
  google_unavailable: { en: "Google sign-in isn't available right now. Use mobile and password.", hi: "Google लॉगिन अभी उपलब्ध नहीं है। मोबाइल और पासवर्ड से लॉगिन करें।" },
};

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { next, reason } = await searchParams;
  const user = await getSessionUser();
  // Already signed in (e.g. opened /login again or pressed Back after login): go where they meant to go.
  if (user) redirect(safeNext(next, homeFor(user.role)) ?? homeFor(user.role));
  const note = reason ? REASONS[reason] : undefined;
  // Deliberately plain: no name, logo or wording that says what this site is.
  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="card !p-6 sm:!p-7">
          <h1 className="mb-6 text-xl font-semibold tracking-tight"><T en="Sign in" hi="साइन इन" /></h1>
          {note && <Notice tone={reason === "logged_out" ? "success" : "warn"}><T {...note} /></Notice>}
          <LoginForm next={typeof next === "string" ? next : undefined} googleEnabled={googleEnabled()} />
        </div>
      </div>
    </main>
  );
}
