import { AppShell, type NavItem } from "@/components/AppShell";
import { requirePageActor } from "@/lib/auth";

// Four everyday sections stay in view; occasional tools sit under "More".
const NAV: NavItem[] = [
  { href: "/admin", en: "Dashboard", hi: "डैशबोर्ड", icon: "home" },
  { href: "/admin/loans", en: "Loans", hi: "लोन", icon: "banknote" },
  { href: "/admin/customers", en: "Customers", hi: "ग्राहक", icon: "users" },
  { href: "/admin/reports", en: "Reports", hi: "रिपोर्ट", icon: "chart" },
  { href: "/admin/payments", en: "Verify payments", hi: "भुगतान जांच", icon: "inbox", more: true },
  { href: "/admin/investment", en: "Investment & earnings", hi: "निवेश और कमाई", icon: "rupee", more: true },
  { href: "/admin/cash", en: "Collector cash", hi: "कलेक्टर नकद", icon: "wallet", more: true },
  { href: "/admin/collectors", en: "Collectors", hi: "कलेक्टर", icon: "userCheck", more: true },
  { href: "/admin/grievances", en: "Grievances", hi: "शिकायतें", icon: "message", more: true },
  { href: "/admin/accounts", en: "Company accounts", hi: "कंपनी खाते", icon: "building", more: true },
  { href: "/admin/audit", en: "Audit log", hi: "ऑडिट लॉग", icon: "list", more: true },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requirePageActor(["ADMIN"]);
  return <AppShell user={user} nav={NAV}>{children}</AppShell>;
}
