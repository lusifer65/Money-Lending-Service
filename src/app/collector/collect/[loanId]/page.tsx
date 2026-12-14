import { requirePageActor } from "@/lib/auth";
import { CollectView } from "@/components/CollectView";

export default async function Page({ params }: { params: Promise<{ loanId: string }> }) {
  const { user } = await requirePageActor(["COLLECTOR"]);
  return <CollectView user={user} loanId={(await params).loanId} base="/collector" />;
}
