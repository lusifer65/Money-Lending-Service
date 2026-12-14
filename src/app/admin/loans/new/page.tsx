import { requirePageActor } from "@/lib/auth";
import { NewLoanView } from "@/components/NewLoanView";

export default async function Page({ searchParams }: { searchParams: Promise<{ customerId?: string }> }) {
  const { user } = await requirePageActor(["ADMIN"]);
  return <NewLoanView user={user} customerId={(await searchParams).customerId} base="/admin" />;
}
