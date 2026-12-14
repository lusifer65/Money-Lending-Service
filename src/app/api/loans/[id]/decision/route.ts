import { authed, readJson } from "@/lib/api";
import { decisionSchema } from "@/lib/validation";
import { decideApplication } from "@/lib/services/loans";

export const POST = authed(["ADMIN"], async ({ req, params, actor }) =>
  decideApplication(actor, params.id, await readJson(req, decisionSchema)),
);
