import { authed, readJson } from "@/lib/api";
import { collectorCreateSchema } from "@/lib/validation";
import { createCollector, listCollectors } from "@/lib/services/admin";

export const GET = authed(["ADMIN"], async () => ({ collectors: await listCollectors() }));
export const POST = authed(["ADMIN"], async ({ req, actor }) => createCollector(actor, await readJson(req, collectorCreateSchema)));
