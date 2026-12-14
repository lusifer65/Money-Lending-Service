import { requirePageActor } from "@/lib/auth";
import { ReceiptView } from "@/components/ReceiptView";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requirePageActor(["CUSTOMER"]);
  return <ReceiptView user={user} paymentId={(await params).id} />;
}
