import { notFound } from "next/navigation";

// Unknown URLs inside this area render the area's not-found page (with the app menu)
// instead of the bare root 404. The area layout still enforces sign-in and role.
export default function Missing() {
  notFound();
}
