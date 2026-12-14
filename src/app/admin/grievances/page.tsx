import { requirePageActor } from "@/lib/auth";
import { fmtDateTime } from "@/lib/money";
import { listGrievances } from "@/lib/services/admin";
import { ResolveGrievanceForm } from "@/components/forms/AdminForms";
import { Badge, Empty, PageTitle, Section } from "@/components/ui";
import { T } from "@/components/T";

export default async function Page() {
  const actor = await requirePageActor(["ADMIN"]);
  const rows = await listGrievances(actor);
  return (
    <>
      <PageTitle en="Grievances" hi="शिकायतें" />
      <Section en="Customer complaints" hi="ग्राहक शिकायतें">
        {rows.length === 0 ? <Empty en="No grievances" hi="कोई शिकायत नहीं" /> : (
          <ul className="divide-y divide-zinc-100">
            {rows.map((g) => (
              <li key={g.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-medium">{g.subject}</div>
                  <Badge tone={g.status === "OPEN" ? "amber" : "green"}>{g.status === "OPEN" ? <T en="Open" hi="खुली" /> : <T en="Resolved" hi="हल" />}</Badge>
                </div>
                <div className="text-xs text-zinc-500">{g.customer.name} ({g.customer.customerNo}) · {fmtDateTime(g.createdAt)}</div>
                <p className="mt-1 whitespace-pre-wrap">{g.message}</p>
                {g.response ? <p className="mt-2 rounded-xl bg-brand-50 px-3 py-2 text-brand-900"><T en="Response" hi="जवाब" />: {g.response}</p> : <ResolveGrievanceForm id={g.id} />}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
