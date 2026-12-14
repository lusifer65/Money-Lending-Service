import { authed } from "@/lib/api";
import { getReceipt } from "@/lib/services/payments";

export const GET = authed(["ADMIN", "COLLECTOR", "CUSTOMER"], async ({ params, actor }) => ({ receipt: await getReceipt(actor.user, params.id) }));
