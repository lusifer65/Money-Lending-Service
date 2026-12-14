import { requirePageActor } from "@/lib/auth";
import { fmtDateTime } from "@/lib/money";
import { listCollectors } from "@/lib/services/admin";
import { CollectorActions, CollectorForm } from "@/components/forms/AdminForms";
import { Badge, Empty, PageTitle, Section } from "@/components/ui";
import { T } from "@/components/T";

export default async function Page() {
  await requirePageActor(["ADMIN"]);
  const collectors = await listCollectors();
  return (
    <>
      <PageTitle en="Collectors" hi="कलेक्टर" />
      <Section en="Add collector" hi="कलेक्टर जोड़ें"><CollectorForm /></Section>
      <Section en="All collectors" hi="सभी कलेक्टर">
        {collectors.length === 0 ? <Empty en="No collectors" hi="कोई कलेक्टर नहीं" /> : (
          <ul className="divide-y divide-zinc-100">
            {collectors.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div>
                  <div className="font-medium">{c.name} {c.status === "ACTIVE" ? <Badge tone="green"><T en="Active" hi="सक्रिय" /></Badge> : <Badge tone="red"><T en="Blocked" hi="ब्लॉक" /></Badge>}</div>
                  <div className="text-sm text-zinc-500">{c.mobile}{c.email ? ` · ${c.email}` : ""}</div>
                  <div className="text-xs text-zinc-500">{c._count.assignedCustomers} <T en="customers" hi="ग्राहक" /> · <T en="last login" hi="अंतिम लॉगिन" /> {fmtDateTime(c.lastLoginAt)}</div>
                  {c.status !== "ACTIVE" && c._count.assignedCustomers > 0 && <div className="text-xs text-amber-700"><T en="Reassign this collector's customers from their profile pages." hi="इस कलेक्टर के ग्राहकों को उनकी प्रोफ़ाइल से दूसरे कलेक्टर को सौंपें।" /></div>}
                </div>
                <CollectorActions id={c.id} status={c.status} name={c.name} mobile={c.mobile} email={c.email} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
