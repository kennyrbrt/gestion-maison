// Configuration Cloudflare automatique (exécutée par GitHub Actions avant chaque déploiement).
// Idempotent : retrouve ou crée la base D1, le stockage R2, la connexion par code e-mail et l'application Access,
// puis écrit wrangler.jsonc (non versionné). N'affiche aucun secret.
// Variables : CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, ALLOWED_EMAILS ; facultatives : APP_DOMAIN, ZT_TEAM.
import fs from "node:fs";

const TOKEN = process.env.CLOUDFLARE_API_TOKEN, ACC = process.env.CLOUDFLARE_ACCOUNT_ID;
const EMAILS = String(process.env.ALLOWED_EMAILS || "").split(",").map(s => s.trim()).filter(Boolean);
const DOMAIN = process.env.APP_DOMAIN || "gestion.coy49.com";
const WORKER = "carnet-maison", D1_NAME = "gestion-maison", R2_NAME = "gestion-maison-fichiers";
const API = process.env.CF_API_BASE || "https://api.cloudflare.com/client/v4";

function stop(msg) { console.error("::error::" + msg); process.exit(1); }
if (!TOKEN) stop("Secret CLOUDFLARE_API_TOKEN manquant dans le dépôt GitHub.");
if (!ACC) stop("Secret CLOUDFLARE_ACCOUNT_ID manquant dans le dépôt GitHub.");
if (!EMAILS.length) stop("Secret ALLOWED_EMAILS manquant (votre adresse e-mail).");
EMAILS.forEach(e => console.log("::add-mask::" + e));

async function cf(method, path, body) {
  const r = await fetch(API + path, { method, headers: { authorization: "Bearer " + TOKEN, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  let j; try { j = await r.json(); } catch { j = { success: false, errors: [{ message: "HTTP " + r.status }] }; }
  if (!j.success) { const e = new Error((j.errors || []).map(x => `${x.code || ""} ${x.message}`).join(" ; ") || "HTTP " + r.status); e.status = r.status; e.errors = j.errors; throw e; }
  return j.result;
}
const need = (what, perm) => e => stop(`${what} : ${e.message}. Vérifiez que le jeton a la permission « ${perm} ».`);
const A = `/accounts/${ACC}`;

// 1. Base D1
let db = (await cf("GET", `${A}/d1/database?name=${D1_NAME}`).catch(need("Base D1", "Account › D1 › Edit")) || []).find(d => d.name === D1_NAME);
if (!db) { db = await cf("POST", `${A}/d1/database`, { name: D1_NAME }).catch(need("Création D1", "Account › D1 › Edit")); console.log("Base D1 créée."); }
else console.log("Base D1 trouvée.");

// 2. Stockage R2
const buckets = await cf("GET", `${A}/r2/buckets`).catch(need("Stockage R2", "Account › Workers R2 Storage › Edit"));
if (!(buckets?.buckets || []).some(b => b.name === R2_NAME)) {
  await cf("POST", `${A}/r2/buckets`, { name: R2_NAME }).catch(need("Création R2", "Account › Workers R2 Storage › Edit"));
  console.log("Stockage R2 créé.");
} else console.log("Stockage R2 trouvé.");

// 3. Zero Trust : équipe
let org = await cf("GET", `${A}/access/organizations`).catch(() => null);
if (!org?.auth_domain) {
  const tries = [process.env.ZT_TEAM, DOMAIN.split(".").slice(-2)[0], DOMAIN.split(".").slice(-2)[0] + "-maison"].filter(Boolean);
  for (const t of tries) {
    org = await cf("POST", `${A}/access/organizations`, { name: t, auth_domain: `${t}.cloudflareaccess.com` }).catch(e => { console.log(`Équipe « ${t} » refusée : ${e.message}`); return null; });
    if (org?.auth_domain) { console.log("Équipe Zero Trust créée."); break; }
  }
  if (!org?.auth_domain) stop("Impossible de créer l'équipe Zero Trust. Ouvrez une fois one.dash.cloudflare.com, choisissez un nom d'équipe et le plan Free, puis relancez le déploiement.");
}
const TEAM = org.auth_domain.replace(/\.cloudflareaccess\.com$/, "");
console.log("Équipe Zero Trust : " + TEAM);

// 4. Connexion par code e-mail (One-time PIN)
const idps = await cf("GET", `${A}/access/identity_providers`).catch(need("Fournisseurs d'identité", "Account › Access: Organizations, Identity Providers, and Groups › Edit"));
if (!(idps || []).some(i => i.type === "onetimepin")) {
  await cf("POST", `${A}/access/identity_providers`, { name: "Code par e-mail", type: "onetimepin", config: {} }).catch(need("Connexion par code e-mail", "Account › Access: Organizations, Identity Providers, and Groups › Edit"));
  console.log("Connexion par code e-mail activée.");
}

// 5. Application Access + politique
const include = EMAILS.map(email => ({ email: { email } }));
let apps = await cf("GET", `${A}/access/apps`).catch(need("Applications Access", "Account › Access: Apps and Policies › Edit"));
let app = (apps || []).find(a => a.domain === DOMAIN || (a.self_hosted_domains || []).includes(DOMAIN));
const appBody = { name: "Carnet technique maison", domain: DOMAIN, type: "self_hosted", session_duration: "720h", app_launcher_visible: false };
if (!app) { app = await cf("POST", `${A}/access/apps`, appBody).catch(need("Création de l'application Access", "Account › Access: Apps and Policies › Edit")); console.log("Application Access créée."); }
else console.log("Application Access trouvée.");

async function ensurePolicy() {
  // Politiques réutilisables (API actuelle)
  const name = "Propriétaire - Carnet technique maison";
  let pol = ((await cf("GET", `${A}/access/policies`).catch(() => [])) || []).find(p => p.name === name);
  if (pol) pol = await cf("PUT", `${A}/access/policies/${pol.id}`, { name, decision: "allow", include });
  else pol = await cf("POST", `${A}/access/policies`, { name, decision: "allow", include });
  const cur = await cf("GET", `${A}/access/apps/${app.id}`);
  if (!(cur.policies || []).some(p => p.id === pol.id)) {
    await cf("PUT", `${A}/access/apps/${app.id}`, { ...appBody, policies: [{ id: pol.id, precedence: 1 }] });
  }
}
await ensurePolicy().catch(async e => {
  // Repli : politique liée à l'application (ancienne API)
  console.log("Politique réutilisable indisponible, repli : " + e.message);
  const list = await cf("GET", `${A}/access/apps/${app.id}/policies`).catch(() => []);
  const p = (list || []).find(x => x.decision === "allow");
  if (p) await cf("PUT", `${A}/access/apps/${app.id}/policies/${p.id}`, { name: "Propriétaire", decision: "allow", include, precedence: 1 });
  else await cf("POST", `${A}/access/apps/${app.id}/policies`, { name: "Propriétaire", decision: "allow", include, precedence: 1 });
}).catch(need("Politique d'accès", "Account › Access: Apps and Policies › Edit"));
console.log("Politique d'accès à jour.");
const AUD = app.aud || (await cf("GET", `${A}/access/apps/${app.id}`)).aud;
if (!AUD) stop("Tag AUD de l'application Access introuvable.");

// 6. Configuration du Worker (non versionnée)
const conf = {
  name: WORKER, main: "src/worker.js", compatibility_date: "2026-11-01",
  assets: { directory: "./public", binding: "ASSETS" },
  d1_databases: [{ binding: "DB", database_name: D1_NAME, database_id: db.uuid }],
  r2_buckets: [{ binding: "FILES", bucket_name: R2_NAME }],
  routes: [{ pattern: DOMAIN, custom_domain: true }],
  workers_dev: false, observability: { enabled: true },
  vars: { ACCESS_TEAM: TEAM, ACCESS_AUD: AUD, ALLOWED_EMAILS: EMAILS.join(","), SERVICE_TOKEN_IDS: process.env.SERVICE_TOKEN_IDS || "" },
};
fs.writeFileSync("wrangler.jsonc", JSON.stringify(conf, null, 2));
console.log(`Configuration prête : Worker « ${WORKER} » sur https://${DOMAIN}`);
