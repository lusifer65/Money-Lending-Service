import { authed, readJson } from "@/lib/api";
import { handoverSchema } from "@/lib/validation";
import { listHandovers, recordHandover } from "@/lib/services/handovers";

export const GET = authed(["ADMIN", "COLLECTOR"], async ({ actor }) => ({ handovers: await listHandovers(actor.user) }));

// Admin marks cash received from a collector.
export const POST = authed(["ADMIN"], async ({ req, actor }) => recordHandover(actor, await readJson(req, handoverSchema)));
