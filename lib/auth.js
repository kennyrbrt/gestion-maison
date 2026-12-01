/* Vérification du jeton Cloudflare Access (en-tête Cf-Access-Jwt-Assertion).
   Variables d'environnement :
   - ACCESS_TEAM       nom d'équipe Zero Trust (le xxx de xxx.cloudflareaccess.com)
   - ACCESS_AUD        « Application Audience (AUD) Tag » de l'application Access
   - ALLOWED_EMAILS    adresses autorisées, séparées par des virgules
   - SERVICE_TOKEN_IDS (facultatif) Client ID de jetons de service autorisés (accès de Claude pour la maintenance)
   - DEV=1             (tests locaux uniquement) désactive la vérification
   Sans ACCESS_TEAM/ACCESS_AUD, tout est refusé : l'adresse *.pages.dev n'est pas protégée par Access. */
let certs = null, certsAt = 0;
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), c => c.charCodeAt(0));
const json = (o, s) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });

async function getCerts(team) {
  if (certs && Date.now() - certsAt < 3600e3) return certs;
  const r = await fetch(`https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error("certs " + r.status);
  certs = (await r.json()).keys || []; certsAt = Date.now(); return certs;
}

export async function verifyAccess(request, env) {
  if (env.DEV === "1") return { email: "dev@local" };
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) return null;
  const tok = request.headers.get("cf-access-jwt-assertion");
  if (!tok) return null;
  const [h, p, s] = tok.split(".");
  if (!s) return null;
  let head, pay;
  try { head = JSON.parse(new TextDecoder().decode(b64u(h))); pay = JSON.parse(new TextDecoder().decode(b64u(p))); } catch { return null; }
  if (head.alg !== "RS256") return null;
  let keys; try { keys = await getCerts(env.ACCESS_TEAM); } catch { return null; }
  const jwk = keys.find(k => k.kid === head.kid); if (!jwk) { certs = null; return null; }
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(s), new TextEncoder().encode(h + "." + p));
  if (!ok) return null;
  const now = Date.now() / 1000;
  const aud = Array.isArray(pay.aud) ? pay.aud : [pay.aud];
  if (!aud.includes(env.ACCESS_AUD) || (pay.exp && pay.exp < now) || (pay.nbf && pay.nbf > now + 60)) return null;
  if (pay.iss && pay.iss !== `https://${env.ACCESS_TEAM}.cloudflareaccess.com`) return null;
  const list = v => String(v || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  if (pay.email && list(env.ALLOWED_EMAILS).includes(String(pay.email).toLowerCase())) return { email: pay.email };
  if (pay.common_name && list(env.SERVICE_TOKEN_IDS).includes(String(pay.common_name).toLowerCase())) return { service: pay.common_name };
  return null;
}

export const requireAccess = async ({ request, env, next }) => {
  const who = await verifyAccess(request, env);
  if (!who) return json({ code: "not_granted", message: "Accès refusé." }, 403);
  return next();
};
