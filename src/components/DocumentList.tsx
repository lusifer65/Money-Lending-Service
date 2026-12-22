import { DOC_LABELS, type DocType } from "@/lib/constants";
import { fmtDateTime } from "@/lib/money";
import { DeleteDocButton } from "./forms/AdminLoanForms";
import { Badge, Empty } from "./ui";
import { L, T } from "./T";

export function DocumentList({ docs, canDelete = false }: {
  docs: { id: string; type: string; mimeType: string; createdAt: Date; viewable: boolean; url: string | null }[];
  canDelete?: boolean;
}) {
  if (!docs.length) return <Empty en="No documents" hi="कोई दस्तावेज़ नहीं" />;
  return (
    <ul className="divide-y divide-zinc-200">
      {docs.map((d) => {
        const media = d.mimeType.startsWith("video/") ? "video" : d.mimeType.startsWith("audio/") ? "audio" : null;
        return (
          <li key={d.id} className="py-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {d.url && d.mimeType.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.url} alt="" className="h-11 w-11 rounded-xl object-cover ring-1 ring-zinc-900/10" />
                ) : (
                  <span aria-hidden className="grid h-11 w-11 place-items-center rounded-xl bg-zinc-100 text-[10px] font-semibold uppercase text-zinc-500">
                    {d.viewable ? (d.mimeType === "application/pdf" ? "PDF" : media === "video" ? "VID" : media === "audio" ? "AUD" : "IMG") : "—"}
                  </span>
                )}
                <div>
                  <div className="font-medium"><L text={DOC_LABELS[d.type as DocType] ?? d.type} /></div>
                  <div className="text-xs text-zinc-500">{fmtDateTime(d.createdAt)}</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {d.url ? (
                  <a href={d.url} target="_blank" rel="noopener noreferrer" className="link text-xs"><T en="View" hi="देखें" /></a>
                ) : (
                  <Badge tone="gray"><T en="Restricted" hi="प्रतिबंधित" /></Badge>
                )}
                {canDelete && <DeleteDocButton docId={d.id} />}
              </div>
            </div>
            {/* Video / audio play right here (private, signed link; nothing is downloaded to a public place). */}
            {d.url && media === "video" && <video src={d.url} controls preload="metadata" playsInline className="mt-2 max-h-72 w-full rounded-xl bg-black" />}
            {d.url && media === "audio" && <audio src={d.url} controls preload="metadata" className="mt-2 w-full" />}
          </li>
        );
      })}
    </ul>
  );
}
