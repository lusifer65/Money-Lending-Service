import { authed } from "@/lib/api";
import { investmentSummary } from "@/lib/services/investment";

export const GET = authed(["ADMIN"], async ({ actor }) => investmentSummary(actor.user));
