import Link from "next/link";
import type { SessionUser } from "@/lib/auth-types";
import { listCustomers } from "@/lib/services/customers";
import { Empty, PageTitle, StatusBadge } from "./ui";
import { T } from "./T";
import { TrInput } from "./TrInput";
import { Avatar, Icon } from "./Icon";

/** `newAction` replaces the default "New customer" link (collectors use a modal instead). */
export async function CustomerList({ user, base, q, newAction }: { user: SessionUser; base: "/admin" | "/collector"; q?: string; newAction?: React.ReactNode }) {
  const customers = await listCustomers(user, q);
  return (
    <>
      <PageTitle en="Customers" hi="ग्राहक" action={newAction ?? <Link href={`${base}/customers/new`} className="btn-primary"><Icon name="plus" className="h-4 w-4" /><T en="New customer" hi="नया ग्राहक" /></Link>} />
      <form className="mb-5 flex gap-2" method="get" role="search">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-zinc-400"><Icon name="search" className="h-4.5 w-4.5" /></span>
          <TrInput name="q" defaultValue={q} className="input !pl-10" placeholderEn="Search name, mobile, ID" placeholderHi="नाम, मोबाइल या आईडी से खोजें" />
        </div>
        <button className="btn-secondary"><T en="Search" hi="खोजें" /></button>
      </form>
      {customers.length === 0 ? <div className="card"><Empty icon="users" en={q ? "No customers match your search" : "No customers yet"} hi={q ? "खोज से कोई ग्राहक नहीं मिला" : "अभी कोई ग्राहक नहीं"} /></div> : (
        <>
          <p className="mb-2 px-1 text-xs font-medium text-zinc-500">{customers.length} <T en="customers" hi="ग्राहक" /></p>
          <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-zinc-900/[0.06]">
            {customers.map((c) => (
              <li key={c.id}>
                <Link href={`${base}/customers/${c.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-zinc-50 sm:px-5">
                  <Avatar name={c.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold">{c.name}</span>
                      {c.loans[0] && <StatusBadge status={c.loans[0].status} />}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-zinc-500">{c.customerNo}{c.mobile ? ` · ${c.mobile}` : ""}{c.occupation ? ` · ${c.occupation}` : ""}</div>
                    {user.role === "ADMIN" && <div className="mt-0.5 truncate text-xs text-zinc-400"><T en="Collector" hi="कलेक्टर" />: {c.collector.name}</div>}
                  </div>
                  <Icon name="chevronRight" className="h-4 w-4 text-zinc-300" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
