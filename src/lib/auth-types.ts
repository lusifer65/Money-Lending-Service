import type { Role } from "./constants";

export interface SessionUser {
  id: string;
  role: Role;
  name: string;
  mobile: string;
  customerId: string | null;
}

/** Who is doing something, plus request metadata for the audit log. */
export interface Actor {
  user: SessionUser;
  ip?: string | null;
  ua?: string | null;
}
