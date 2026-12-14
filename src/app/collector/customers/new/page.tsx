import { redirect } from "next/navigation";
import { requirePageActor } from "@/lib/auth";

// New customers are added from a modal on the Customers page; keep old links working.
export default async function Page() {
  await requirePageActor(["COLLECTOR"]);
  redirect("/collector/customers?new=1");
}
