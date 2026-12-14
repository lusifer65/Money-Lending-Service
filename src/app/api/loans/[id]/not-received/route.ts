import { authed, readJson } from "@/lib/api";
import { ApiError } from "@/lib/errors";
import { missedCollectionSchema } from "@/lib/validation";
import { clearNotReceived, markNotReceived } from "@/lib/services/collections";

// "Not received" note for a running loan. Collectors: own loans, today only; admin: earlier days too.
export const POST = authed(["ADMIN", "COLLECTOR"], async ({ req, params, actor }) =>
  markNotReceived(actor, params.id, await readJson(req, missedCollectionSchema)));

export const DELETE = authed(["ADMIN", "COLLECTOR"], async ({ req, params, actor }) => {
  const day = req.nextUrl.searchParams.get("day") ?? undefined;
  if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new ApiError(400, "Use date format YYYY-MM-DD");
  return clearNotReceived(actor, params.id, day);
});
