import { open } from "@/lib/api";
import { audit } from "@/lib/audit";
import { destroySession, getActor } from "@/lib/session";

export const POST = open(async () => {
  const actor = await getActor();
  if (actor) await audit(actor, { action: "LOGOUT", entityType: "User", entityId: actor.user.id });
  await destroySession();
  return { ok: true };
});
