import { Suspense } from "react";
import Link from "next/link";
import type { SessionUser } from "@/lib/auth-types";
import { AccountMenu } from "./AccountMenu";
import { DesktopNav, MobileNav } from "./NavLinks";
import type { IconName } from "./Icon";
import { T } from "./T";

/** `more`: shown under the "More" menu instead of as a top-level tab. */
export interface NavItem { href: string; en: string; hi: string; icon?: IconName; more?: boolean }

const ROLE_LABEL = {
  ADMIN: { en: "Admin", hi: "एडमिन" },
  COLLECTOR: { en: "Collector", hi: "कलेक्टर" },
  CUSTOMER: { en: "Customer", hi: "ग्राहक" },
};

export function BrandMark({ className = "h-8 w-8 text-base" }: { className?: string }) {
  return (
    <span aria-hidden className={`flex items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 font-bold text-white shadow-sm shadow-brand-900/30 ${className}`}>₹</span>
  );
}

export function AppShell({ user, nav, children }: { user: SessionUser; nav: NavItem[]; children: React.ReactNode }) {
  return (
    <div className="min-h-screen pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
      <header className="no-print sticky top-0 z-20 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex h-14 items-center justify-between gap-3 md:h-15">
            <Link href="/" className="flex items-center gap-2.5 rounded-lg">
              <BrandMark />
              <span className="text-[15px] font-bold tracking-tight text-zinc-900"><T en="Loan Manager" hi="लोन मैनेजर" /></span>
            </Link>
            <AccountMenu name={user.name} role={ROLE_LABEL[user.role]} />
          </div>
          <Suspense fallback={null}><DesktopNav items={nav} /></Suspense>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">{children}</main>
      <Suspense fallback={null}><MobileNav items={nav} /></Suspense>
    </div>
  );
}
