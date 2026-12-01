import { requireAccess } from "../../lib/auth.js";
export const onRequest = [requireAccess];
