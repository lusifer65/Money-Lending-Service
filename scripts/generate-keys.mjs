// Prints fresh random secrets for .env. Never commit real keys.
import { randomBytes } from "node:crypto";
console.log(`ENCRYPTION_KEY="${randomBytes(32).toString("base64")}"`);
console.log(`HMAC_KEY="${randomBytes(32).toString("base64")}"`);
console.log(`URL_SIGNING_KEY="${randomBytes(32).toString("base64")}"`);
