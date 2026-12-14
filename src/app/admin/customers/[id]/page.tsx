import { requirePageActor } from "@/lib/auth";
import { CustomerDetailView } from "@/components/CustomerDetailView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requirePageActor(["ADMIN"]);
  return <CustomerDetailView user={user} customerId={(await params).id} base="/admin" />;
}
