import { AppShell, type NavItem } from "@/components/AppShell";
import { requirePageActor } from "@/lib/auth";

const NAV: NavItem[] = [
  { href: "/collector", en: "Today", hi: "आज", icon: "home" },
  { href: "/collector/customers", en: "Customers", hi: "ग्राहक", icon: "users" },
  { href: "/collector/loans", en: "Applications", hi: "आवेदन", icon: "file" },
  { href: "/collector/reports", en: "My collection", hi: "मेरी वसूली", icon: "wallet" },
];

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { user } = await requirePageActor(["COLLECTOR"]);
  return <AppShell user={user} nav={NAV}>{children}</AppShell>;
}
