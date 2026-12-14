import type { SessionUser } from "@/lib/auth-types";
import { pageData } from "@/lib/auth";
import { getCustomer } from "@/lib/services/customers";
import { LoanApplicationForm } from "./forms/LoanApplicationForm";
import { PageTitle } from "./ui";
import { notFound } from "next/navigation";

export async function NewLoanView({ user, customerId, base }: { user: SessionUser; customerId?: string; base: "/admin" | "/collector" }) {
  if (!customerId) notFound();
  const c = await pageData(getCustomer(user, customerId));
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle en="Loan application" hi="लोन आवेदन" sub={`${c.name} (${c.customerNo})`} />
      <LoanApplicationForm customerId={c.id} basePath={`${base}/loans`} />
    </div>
  );
}
