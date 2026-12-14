import { requirePageActor } from "@/lib/auth";
import { CustomerList } from "@/components/CustomerList";
import { NewCustomerModal } from "@/components/NewCustomerModal";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; new?: string }> }) {
  const { user } = await requirePageActor(["COLLECTOR"]);
  const sp = await searchParams;
  return (
    <div className="pb-20 sm:pb-0">
      <CustomerList user={user} base="/collector" q={sp.q} newAction={<NewCustomerModal basePath="/collector/customers" defaultOpen={sp.new === "1"} />} />
    </div>
  );
}
