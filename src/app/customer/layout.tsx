import { AppShell, type NavItem } from "@/components/AppShell";
import { requirePageActor } from "@/lib/auth";

const NAV: NavItem[] = [
  { href: "/customer", en: "My loan", hi: "मेरा लोन", icon: "wallet" },
  { href: "/customer/help", en: "Help & complaints", hi: "सहायता / शिकायत", icon: "help" },
];

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { user } = await requirePageActor(["CUSTOMER"]);
  return <AppShell user={user} nav={NAV}>{children}</AppShell>;
}
