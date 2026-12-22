import { authed, readJson } from "@/lib/api";
import { setCommission } from "@/lib/services/loans";
import { commissionSchema } from "@/lib/validation";

export const POST = authed(["ADMIN"], async ({ req, params, actor }) => {
  const { amount } = await readJson(req, commissionSchema);
  return setCommission(actor, params.id, amount);
});
