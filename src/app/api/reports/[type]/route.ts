import { z } from "zod";
import { authed } from "@/lib/api";
import { audit } from "@/lib/audit";
import { badRequest } from "@/lib/errors";
import { istDateKey } from "@/lib/money";
import { collectorPerformance, dailyCollection, overdueReport } from "@/lib/services/reports";

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const rs = (p: number) => (p / 100).toFixed(2);

// Neutralise spreadsheet formula injection and quote values.
function csvCell(v: unknown) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n");

// Reports contain no Aadhaar/bank data. CSV export is admin-only and audited.
export const GET = authed(["ADMIN", "COLLECTOR"], async ({ req, params, actor }) => {
  const sp = req.nextUrl.searchParams;
  const format = sp.get("format") === "csv" ? "csv" : "json";
  if (format === "csv" && actor.user.role !== "ADMIN") throw badRequest("Export is admin-only");
  let rows: unknown[][];
  let data: unknown;
  switch (params.type) {
    case "daily": {
      const date = dateKey.parse(sp.get("date") ?? istDateKey());
      const r = await dailyCollection(actor.user, date, actor.user.role === "ADMIN" ? sp.get("collectorId") ?? undefined : actor.user.id);
      data = r;
      rows = [["Receipt", "Date", "Loan", "Customer", "Amount", "Method", "Reference", "Collected by"],
        ...r.rows.map((p) => [p.receiptNo, istDateKey(p.paidOn), p.loan.loanNo, p.loan.customer.name, rs(p.amountPaise), p.method, p.referenceNo ?? "", p.collectedBy?.name ?? ""])];
      break;
    }
    case "overdue": {
      const r = await overdueReport(actor.user);
      data = r;
      rows = [["Loan", "Customer", "Collector", "Overdue", "Days overdue", "Outstanding"],
        ...r.map((o) => [o.loanNo, o.customer.name, o.collector.name, rs(o.overduePaise), o.daysOverdue, rs(o.outstandingPaise)])];
      break;
    }
    case "collectors": {
      if (actor.user.role !== "ADMIN") throw badRequest("Admin only");
      const from = dateKey.parse(sp.get("from") ?? istDateKey());
      const to = dateKey.parse(sp.get("to") ?? istDateKey());
      const r = await collectorPerformance(from, to);
      data = r;
      rows = [["Collector", "Status", "Customers", "Active loans", "Due", "Collected", "Efficiency %", "Overdue loans", "Overdue amount"],
        ...r.map((c) => [c.name, c.status, c.customers, c.activeLoans, rs(c.duePaise), rs(c.collectedPaise), c.efficiencyPct ?? "", c.overdueLoans, rs(c.overduePaise)])];
      break;
    }
    default:
      throw badRequest("Unknown report");
  }
  if (format === "json") return { report: data };
  await audit(actor, { action: "REPORT_EXPORT", entityType: "Report", entityId: params.type, newValues: Object.fromEntries(sp.entries()) });
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${params.type}-report-${istDateKey()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
