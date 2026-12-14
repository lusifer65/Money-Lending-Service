import { requirePageActor } from "@/lib/auth";
import { LoanDetailView } from "@/components/LoanDetailView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requirePageActor(["CUSTOMER"]);
  return <LoanDetailView user={user} loanId={(await params).id} base="/customer" />;
}
