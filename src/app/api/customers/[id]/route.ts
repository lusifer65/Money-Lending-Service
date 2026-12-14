import { authed, readJson } from "@/lib/api";
import { customerUpdateSchema } from "@/lib/validation";
import { getCustomer, updateCustomer } from "@/lib/services/customers";

export const GET = authed(["ADMIN", "COLLECTOR", "CUSTOMER"], async ({ params, actor }) => ({
  customer: await getCustomer(actor.user, params.id),
}));

export const PATCH = authed(["ADMIN", "COLLECTOR"], async ({ req, params, actor }) =>
  updateCustomer(actor, params.id, await readJson(req, customerUpdateSchema)),
);
