/* API du Carnet technique maison (Cloudflare Pages Functions).
   Liaisons : DB (D1), FILES (R2). Secret : ANTHROPIC_API_KEY (facultatif, active l'IA).
   Routes :
     GET    /api/health                 état (IA disponible ?)
     GET    /api/col/:col               documents d'une collection
     GET    /api/doc/:col/:id           un document
     PUT    /api/doc/:col/:id           écrit un document (JSON)
     DELETE /api/doc/:col/:id           supprime un document
     GET    /api/export                 tous les documents {docs:[{path,data}]}
     POST   /api/import                 {docs:[{path,data}]} écrit en lot
     POST   /api/blob                   enregistre un fichier dans R2 -> {id,contentType}
     POST   /api/sample                 IA : flux NDJSON {d:"texte"} … {done:true,stop} ou {error:{code,message}} */

const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const E = (code, message, s = 400) => J({ code, message }, s);
const NAME = /^[A-Za-z0-9_-]{1,80}$/;
const MAX_DOC = 1_800_000; // limite d'une ligne D1 : 2 Mo

let tableReady = false;
async function ensureTable(db) {
  if (tableReady) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS docs (col TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (col, id))").run();
  tableReady = true;
}

const MODELS = env => ({
  quick: env.MODEL_QUICK || "claude-haiku-5-5",
  default: env.MODEL_DEFAULT || "claude-sonnet-5-5",
  complex: env.MODEL_COMPLEX || "claude-opus-5-5",
});
const MAX_TOKENS = { quick: 4096, default: 8192, complex: 16000 };

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  const seg = [].concat(params.path || []).map(decodeURIComponent);
  const m = request.method;
  try {
    if (seg[0] === "health") return J({ ok: true, ai: !!env.ANTHROPIC_API_KEY, db: !!env.DB, files: !!env.FILES });
    if (seg[0] === "sample" && m === "POST") return sample(request, env, ctx);
    if (seg[0] === "blob" && m === "POST") return putBlob(request, env);
    if (!env.DB) return E("misconfigured", "Base D1 non liée (liaison DB).", 500);
    await ensureTable(env.DB);

    if (seg[0] === "col" && m === "GET" && NAME.test(seg[1] || "")) {
      const { results } = await env.DB.prepare("SELECT id, data FROM docs WHERE col = ?").bind(seg[1]).all();
      return J({ docs: results.map(r => ({ id: r.id, data: JSON.parse(r.data) })) });
    }
    if (seg[0] === "doc" && NAME.test(seg[1] || "") && NAME.test(seg[2] || "")) {
      const [, col, id] = seg;
      if (m === "GET") {
        const r = await env.DB.prepare("SELECT data FROM docs WHERE col = ? AND id = ?").bind(col, id).first();
        return r ? J({ id, data: JSON.parse(r.data) }) : E("not_found", "Introuvable", 404);
      }
      if (m === "PUT") {
        const txt = await request.text();
        if (txt.length > MAX_DOC) return E("invalid_argument", "Fiche trop volumineuse.", 413);
        let data; try { data = JSON.parse(txt); } catch { return E("invalid_argument", "JSON invalide."); }
        if (!data || typeof data !== "object" || Array.isArray(data)) return E("invalid_argument", "Un document doit être un objet.");
        await env.DB.prepare("INSERT INTO docs (col, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(col, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at")
          .bind(col, id, txt, new Date().toISOString()).run();
        return J({ ok: true });
      }
      if (m === "DELETE") {
        await env.DB.prepare("DELETE FROM docs WHERE col = ? AND id = ?").bind(col, id).run();
        return J({ ok: true });
      }
    }
    if (seg[0] === "export" && m === "GET") {
      const { results } = await env.DB.prepare("SELECT col, id, data, updated_at FROM docs ORDER BY col, id").all();
      return J({ format: "carnet-technique-maison", version: 2, exporte: new Date().toISOString(), docs: results.map(r => ({ path: r.col + "/" + r.id, data: JSON.parse(r.data), updatedAt: r.updated_at })) });
    }
    if (seg[0] === "import" && m === "POST") {
      const body = await request.json().catch(() => null);
      const docs = Array.isArray(body?.docs) ? body.docs : null;
      if (!docs) return E("invalid_argument", "Attendu : {docs:[{path,data}]}");
      const now = new Date().toISOString(), stmts = [];
      for (const d of docs) {
        const [col, id, extra] = String(d.path || "").split("/");
        if (extra !== undefined || !NAME.test(col || "") || !NAME.test(id || "") || !d.data || typeof d.data !== "object") continue;
        const txt = JSON.stringify(d.data); if (txt.length > MAX_DOC) continue;
        stmts.push(env.DB.prepare("INSERT INTO docs (col, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(col, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at").bind(col, id, txt, now));
      }
      for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
      return J({ ok: true, written: stmts.length, skipped: docs.length - stmts.length });
    }
    return E("not_found", "Route inconnue", 404);
  } catch (e) {
    return E("server_error", String(e && e.message || e), 500);
  }
}

async function putBlob(request, env) {
  if (!env.FILES) return E("misconfigured", "Stockage R2 non lié (liaison FILES).", 500);
  const type = (request.headers.get("content-type") || "application/octet-stream").split(";")[0];
  const body = await request.arrayBuffer();
  if (body.byteLength > 25 * 1024 * 1024) return E("invalid_argument", "Fichier trop volumineux (25 Mo max).", 413);
  const id = crypto.randomUUID();
  await env.FILES.put(id, body, { httpMetadata: { contentType: type } });
  return J({ id, contentType: type });
}

async function sample(request, env, ctx) {
  if (!env.ANTHROPIC_API_KEY) return E("not_granted", "IA non configurée (secret ANTHROPIC_API_KEY).", 403);
  const b = await request.json().catch(() => null);
  if (!b || !b.input) return E("invalid_argument", "Requête IA invalide.");
  const tier = ["quick", "default", "complex"].includes(b.modelTier) ? b.modelTier : "default";
  const imgs = (Array.isArray(b.images) ? b.images : []).slice(0, 20).map(i => ({ type: "image", source: { type: "base64", media_type: /^image\/(jpeg|png|gif|webp)$/.test(i.media_type) ? i.media_type : "image/jpeg", data: String(i.data || "") } }));
  let messages;
  if (Array.isArray(b.input)) messages = b.input.filter(x => x && (x.role === "user" || x.role === "assistant")).map(x => ({ role: x.role, content: String(x.content || "") }));
  else messages = [{ role: "user", content: String(b.input) }];
  if (!messages.length || messages.at(-1).role !== "user") return E("invalid_argument", "Le dernier message doit venir de l'utilisateur.");
  if (imgs.length) { const last = messages.at(-1); last.content = [...imgs, { type: "text", text: last.content }]; }
  const payload = { model: MODELS(env)[tier], max_tokens: MAX_TOKENS[tier], stream: true, messages };
  if (b.json) payload.system = "Réponds uniquement avec du JSON valide et complet, sans texte avant ou après, sans bloc de code markdown.";

  const up = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", signal: request.signal,
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify(payload),
  }).catch(() => null);
  if (!up) return E("upstream_error", "Service IA injoignable.", 502);
  if (!up.ok) {
    let msg = up.statusText; try { msg = (await up.json()).error?.message || msg; } catch {}
    return E(up.status === 429 ? "rate_limited" : up.status === 401 ? "not_granted" : "upstream_error", "IA : " + msg, up.status === 429 ? 429 : 502);
  }

  const { readable, writable } = new TransformStream();
  const w = writable.getWriter(), te = new TextEncoder();
  const send = o => w.write(te.encode(JSON.stringify(o) + "\n"));
  ctx.waitUntil((async () => {
    const rd = up.body.getReader(), dec = new TextDecoder();
    let buf = "", stop = null, sent = false;
    try {
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line.startsWith("data:")) continue;
          let ev; try { ev = JSON.parse(line.slice(5)); } catch { continue; }
          if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") { await send({ d: ev.delta.text }); sent = true; }
          else if (ev.type === "message_delta" && ev.delta?.stop_reason) stop = ev.delta.stop_reason;
          else if (ev.type === "error") await send({ error: { code: ev.error?.type === "overloaded_error" ? "rate_limited" : "upstream_error", message: ev.error?.message || "Erreur IA" } });
        }
      }
      await send(stop || sent ? { done: true, stop: stop || "end_turn" } : { error: { code: "empty_completion", message: "Réponse vide." } });
    } catch (e) {
      try { await send({ error: { code: "upstream_error", message: "Flux IA interrompu." } }); } catch {}
    } finally { try { await w.close(); } catch {} }
  })());
  return new Response(readable, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}
