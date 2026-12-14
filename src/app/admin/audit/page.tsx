import Link from "next/link";
import { requirePageActor } from "@/lib/auth";
import { verifyAuditChain } from "@/lib/audit";
import { fmtDateTime } from "@/lib/money";
import { listAudit } from "@/lib/services/admin";
import { Badge, Notice, PageTitle, TableWrap } from "@/components/ui";
import { T } from "@/components/T";
import { Opt } from "@/components/Opt";
import { TrInput } from "@/components/TrInput";

export default async function Page({ searchParams }: { searchParams: Promise<{ entityType?: string; action?: string; entityId?: string; page?: string }> }) {
  await requirePageActor(["ADMIN"]);
  const sp = await searchParams;
  const [data, brokenAt] = await Promise.all([
    listAudit({ entityType: sp.entityType, action: sp.action, entityId: sp.entityId, page: Number(sp.page ?? 1) || 1 }),
    verifyAuditChain(),
  ]);
  const qs = (page: number) => `?${new URLSearchParams({ ...(sp.entityType ? { entityType: sp.entityType } : {}), ...(sp.action ? { action: sp.action } : {}), ...(sp.entityId ? { entityId: sp.entityId } : {}), page: String(page) })}`;
  return (
    <>
      <PageTitle en="Audit log" hi="ऑडिट लॉग" sub={<span>{data.total} <T en="entries · append-only, hash-chained" hi="प्रविष्टियाँ · केवल जोड़ी जा सकती हैं, हैश-श्रृंखला सुरक्षित" /></span>} />
      {brokenAt === null ? <Notice tone="success"><T en="Integrity check passed — no entries altered." hi="अखंडता जांच सफल।" /></Notice> : <Notice tone="error"><T en={`Integrity check FAILED at entry #${brokenAt}. Investigate immediately.`} hi={`अखंडता जांच विफल — प्रविष्टि #${brokenAt}। तुरंत जांच करें।`} /></Notice>}
      <form className="mb-4 grid gap-2 sm:grid-cols-4" method="get">
        <select name="entityType" defaultValue={sp.entityType ?? ""} className="input">
          <Opt value="" en="All entities" hi="सभी प्रकार" />
          {["Customer", "Loan", "Payment", "Document", "User", "CompanyAccount", "Grievance", "Report"].map((e) => <option key={e}>{e}</option>)}
        </select>
        <TrInput name="action" defaultValue={sp.action ?? ""} className="input" placeholderEn="Action e.g. LOAN_APPROVE" placeholderHi="कार्य, जैसे LOAN_APPROVE" />
        <TrInput name="entityId" defaultValue={sp.entityId ?? ""} className="input" placeholderEn="Entity ID" placeholderHi="आईडी" />
        <button className="btn-secondary"><T en="Filter" hi="फ़िल्टर" /></button>
      </form>
      <div>
        <TableWrap>
          <thead><tr><th>#</th><th><T en="Time" hi="समय" /></th><th><T en="Actor" hi="कर्ता" /></th><th><T en="Action" hi="कार्य" /></th><th><T en="Entity" hi="प्रकार" /></th><th><T en="Changes" hi="बदलाव" /></th><th><T en="IP / device" hi="IP / डिवाइस" /></th></tr></thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.id}>
                <td className="text-xs">{r.seq}</td>
                <td className="whitespace-nowrap text-xs">{fmtDateTime(r.createdAt)}</td>
                <td className="text-xs">{r.actorName}<div className="text-zinc-500">{r.actorRole}</div></td>
                <td><Badge tone={/REJECT|DISABLE|DELETE|FAILED|WRITE_OFF|REVEAL/.test(r.action) ? "red" : "blue"}>{r.action}</Badge></td>
                <td className="text-xs">{r.entityType}<div className="font-mono text-zinc-500">{r.entityId?.slice(-10)}</div></td>
                <td className="max-w-xs text-xs">
                  {(r.oldValues || r.newValues) && (
                    <details><summary className="cursor-pointer text-zinc-500 underline underline-offset-4"><T en="view" hi="देखें" /></summary>
                      {r.oldValues && <pre className="mt-1 whitespace-pre-wrap break-all rounded-lg bg-red-50/70 px-2 py-1 text-red-900"><T en="old" hi="पुराना" />: {r.oldValues}</pre>}
                      {r.newValues && <pre className="mt-1 whitespace-pre-wrap break-all rounded-lg bg-brand-50/70 px-2 py-1 text-brand-900"><T en="new" hi="नया" />: {r.newValues}</pre>}
                    </details>
                  )}
                </td>
                <td className="max-w-[10rem] truncate text-xs" title={r.userAgent ?? ""}>{r.ip ?? "—"}<div className="truncate text-zinc-500">{r.userAgent}</div></td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        <div className="mt-3 flex justify-between text-sm">
          {data.page > 1 ? <Link className="link" href={qs(data.page - 1)}><T en="← Newer" hi="← नए" /></Link> : <span />}
          <span><T en="Page" hi="पेज" /> {data.page} / {Math.max(1, data.pages)}</span>
          {data.page < data.pages ? <Link className="link" href={qs(data.page + 1)}><T en="Older →" hi="पुराने →" /></Link> : <span />}
        </div>
      </div>
    </>
  );
}
