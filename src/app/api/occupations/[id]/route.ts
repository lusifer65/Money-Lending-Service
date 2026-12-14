import { authed } from "@/lib/api";
import { deleteOccupation } from "@/lib/services/occupations";

export const DELETE = authed(["ADMIN"], async ({ params, actor }) => deleteOccupation(actor, params.id));
