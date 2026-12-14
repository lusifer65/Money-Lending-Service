import { authed } from "@/lib/api";
import { getLoanDetail } from "@/lib/services/loans";

export const GET = authed(["ADMIN", "COLLECTOR", "CUSTOMER"], async ({ params, actor }) => ({
  loan: await getLoanDetail(actor.user, params.id),
}));
