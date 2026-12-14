import { authed } from "@/lib/api";
import { unlinkGoogle } from "@/lib/services/auth";

export const POST = authed(["CUSTOMER"], async ({ actor }) => unlinkGoogle(actor));
