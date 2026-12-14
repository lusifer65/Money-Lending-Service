import { requirePageActor } from "@/lib/auth";
import { listCollectors } from "@/lib/services/admin";
import { CustomerForm } from "@/components/forms/CustomerForm";
import { PageTitle } from "@/components/ui";

export default async function Page() {
  await requirePageActor(["ADMIN"]);
  const collectors = (await listCollectors()).filter((c) => c.status === "ACTIVE").map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle en="New customer" hi="नया ग्राहक" />
      <CustomerForm collectors={collectors} basePath="/admin/customers" isAdmin />
    </div>
  );
}
