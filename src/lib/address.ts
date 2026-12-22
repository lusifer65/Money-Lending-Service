/** "House / street, District, State - Pincode" from the parts that are filled in. */
export function fullAddress(c: { address?: string | null; district?: string | null; state?: string | null; pincode?: string | null }) {
  const place = [c.district, c.state].filter(Boolean).join(", ");
  return ([c.address, place].filter(Boolean).join(", ") + (c.pincode ? ` - ${c.pincode}` : "")) || "—";
}
