import { authed, readForm, readJson } from "@/lib/api";
import { customerCreateSchema } from "@/lib/validation";
import { createCustomer, listCustomers } from "@/lib/services/customers";

export const GET = authed(["ADMIN", "COLLECTOR"], async ({ req, actor }) => ({
  customers: await listCustomers(actor.user, req.nextUrl.searchParams.get("q") ?? undefined),
}));

// JSON, or multipart with optional photos: photo, aadhaarPhoto, aadhaarBackPhoto, panPhoto, chequePhoto.
export const POST = authed(["ADMIN", "COLLECTOR"], async ({ req, actor }) => {
  if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
    const { fields, files } = await readForm(req);
    return createCustomer(actor, customerCreateSchema.parse(fields), {
      photo: files.photo, aadhaarPhoto: files.aadhaarPhoto, aadhaarBackPhoto: files.aadhaarBackPhoto, panPhoto: files.panPhoto, chequePhoto: files.chequePhoto,
    });
  }
  return createCustomer(actor, await readJson(req, customerCreateSchema));
});
