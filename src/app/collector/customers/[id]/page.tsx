import { requirePageActor } from "@/lib/auth";
import { CustomerDetailView } from "@/components/CustomerDetailView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requirePageActor(["COLLECTOR"]);
  return <CustomerDetailView user={user} customerId={(await params).id} base="/collector" />;
}
