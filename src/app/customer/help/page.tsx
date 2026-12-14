import { requirePageActor } from "@/lib/auth";
import { env } from "@/lib/env";
import { fmtDateTime } from "@/lib/money";
import { listGrievances } from "@/lib/services/admin";
import { GrievanceForm } from "@/components/forms/AdminForms";
import { Badge, Empty, PageTitle, Row, Section } from "@/components/ui";
import { T } from "@/components/T";

export default async function Page() {
  const actor = await requirePageActor(["CUSTOMER"]);
  const s = env().support;
  const rows = await listGrievances(actor);
  return (
    <>
      <PageTitle en="Help & grievances" hi="सहायता और शिकायत" />
      <Section en="Contact us" hi="संपर्क करें">
        <dl>
          <Row k={<T en="Grievance officer" hi="शिकायत अधिकारी" />} v={s.officer} />
          {s.phone && <Row k={<T en="Phone" hi="फोन" />} v={<a className="link" href={`tel:${s.phone}`}>{s.phone}</a>} />}
          {s.email && <Row k={<T en="Email" hi="ईमेल" />} v={<a className="link" href={`mailto:${s.email}`}>{s.email}</a>} />}
        </dl>
        <p className="mt-2 text-xs text-zinc-500"><T en="If any staff member threatens you, asks for payment to a personal account, or shares your details, report it here." hi="यदि कोई कर्मचारी धमकाए या व्यक्तिगत खाते में पैसे मांगे, तो यहाँ शिकायत करें।" /></p>
      </Section>
      <Section en="Raise a complaint" hi="शिकायत दर्ज करें"><GrievanceForm /></Section>
      <Section en="My complaints" hi="मेरी शिकायतें">
        {rows.length === 0 ? <Empty en="No complaints" hi="कोई शिकायत नहीं" /> : (
          <ul className="divide-y divide-zinc-100">
            {rows.map((g) => (
              <li key={g.id} className="py-2 text-sm">
                <div className="flex justify-between gap-2"><b>{g.subject}</b><Badge tone={g.status === "OPEN" ? "amber" : "green"}>{g.status === "OPEN" ? <T en="Open" hi="खुली" /> : <T en="Resolved" hi="हल" />}</Badge></div>
                <div className="text-xs text-zinc-500">{fmtDateTime(g.createdAt)}</div>
                {g.response && <p className="mt-2 rounded-xl bg-brand-50 px-3 py-2 text-brand-900">{g.response}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
