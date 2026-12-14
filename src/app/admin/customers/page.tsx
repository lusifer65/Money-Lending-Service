import { requirePageActor } from "@/lib/auth";
import { CustomerList } from "@/components/CustomerList";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user } = await requirePageActor(["ADMIN"]);
  return <CustomerList user={user} base="/admin" q={(await searchParams).q} />;
}
