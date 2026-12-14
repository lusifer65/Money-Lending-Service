import { authed } from "@/lib/api";

export const GET = authed(["ADMIN", "COLLECTOR", "CUSTOMER"], async ({ actor }) => ({ user: actor.user }));
