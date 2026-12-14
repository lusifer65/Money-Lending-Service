import { authed } from "@/lib/api";
import { listOccupations } from "@/lib/services/occupations";

export const GET = authed(["ADMIN", "COLLECTOR"], async () => ({ occupations: await listOccupations() }));
