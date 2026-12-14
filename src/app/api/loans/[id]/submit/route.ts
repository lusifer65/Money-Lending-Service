import { authed } from "@/lib/api";
import { submitApplication } from "@/lib/services/loans";

export const POST = authed(["ADMIN", "COLLECTOR"], async ({ params, actor }) => submitApplication(actor, params.id));
