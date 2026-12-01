// Serveur de développement local : émule Cloudflare Pages (fichiers statiques + Functions, D1 via node:sqlite, R2 en mémoire).
// Usage : node tools/dev-server.mjs [port]   (variables : DEV=1 pour couper la vérification Access, MOCK_AI=1 pour une IA simulée)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = +process.argv[2] || 8788;

class Stmt {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...a) { return new Stmt(this.db, this.sql, a); }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args) }; }
  async first() { return this.db.prepare(this.sql).get(...this.args) ?? null; }
  async run() { this.db.prepare(this.sql).run(...this.args); return { success: true }; }
}
const sqlite = new DatabaseSync(process.env.DB_FILE || ":memory:");
const DB = { prepare: sql => new Stmt(sqlite, sql), batch: async st => { for (const s of st) await s.run(); return []; } };
const blobs = new Map();
const FILES = {
  async put(k, buf, o) { blobs.set(k, { buf: Buffer.from(buf), type: o?.httpMetadata?.contentType }); },
  async get(k) { const b = blobs.get(k); if (!b) return null; return { body: new Blob([b.buf]).stream(), httpEtag: '"' + k + '"', writeHttpMetadata: h => b.type && h.set("content-type", b.type) }; },
};
const env = { DB, FILES, DEV: process.env.DEV, ACCESS_TEAM: process.env.ACCESS_TEAM, ACCESS_AUD: process.env.ACCESS_AUD, ALLOWED_EMAILS: process.env.ALLOWED_EMAILS, SERVICE_TOKEN_IDS: process.env.SERVICE_TOKEN_IDS, ANTHROPIC_API_KEY: process.env.MOCK_AI ? "mock" : process.env.ANTHROPIC_API_KEY };

if (process.env.MOCK_AI) {
  const real = globalThis.fetch;
  globalThis.__aiCalls = [];
  globalThis.fetch = async (url, o) => {
    if (String(url).startsWith("https://api.anthropic.com/")) {
      const body = JSON.parse(o.body); globalThis.__aiCalls.push(body);
      const prompt = JSON.stringify(body.messages);
      const text = body.system ? JSON.stringify({ journal: [{ type: "Note", texte: "Extrait simulé" }], devis: [], taches: ["Tâche simulée"], prochaine: "" }) : "Réponse simulée de l'IA (" + body.model + ").";
      const parts = text.match(/.{1,12}/gs);
      const sse = [`event: message_start\ndata: {"type":"message_start"}\n\n`, ...parts.map(t => `event: content_block_delta\ndata: ${JSON.stringify({ type: "content_block_delta", delta: { type: "text_delta", text: t } })}\n\n`), `event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\n`];
      return new Response(new ReadableStream({ async start(c) { for (const s of sse) { c.enqueue(new TextEncoder().encode(s)); await new Promise(r => setTimeout(r, 5)); } c.close(); } }), { headers: { "content-type": "text/event-stream" } });
    }
    return real(url, o);
  };
}

const api = await import(pathToFileURL(path.join(root, "functions/api/[[path]].js")));
const apiMw = (await import(pathToFileURL(path.join(root, "functions/api/_middleware.js")))).onRequest;
const files = await import(pathToFileURL(path.join(root, "functions/files/[id].js")));
const filesMw = (await import(pathToFileURL(path.join(root, "functions/files/_middleware.js")))).onRequest;
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };

async function chain(mws, ctx, handler) {
  let i = 0;
  const next = async () => (i < mws.length ? mws[i++]({ ...ctx, next }) : handler(ctx));
  return next();
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const chunks = []; for await (const c of req) chunks.push(c);
  const headers = new Headers(Object.entries(req.headers).filter(([, v]) => typeof v === "string"));
  const request = new Request(url, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks), duplex: "half" });
  const ctx = { request, env, waitUntil: () => {}, params: {} };
  let r;
  try {
    if (url.pathname.startsWith("/api/")) { ctx.params.path = url.pathname.slice(5).split("/"); r = await chain(apiMw, ctx, api.onRequest); }
    else if (url.pathname.startsWith("/files/")) { ctx.params.id = url.pathname.slice(7); r = await chain(filesMw, ctx, files.onRequestGet); }
    else {
      const f = path.join(root, "public", url.pathname === "/" ? "index.html" : url.pathname);
      r = f.startsWith(path.join(root, "public")) && fs.existsSync(f) && fs.statSync(f).isFile() ? new Response(fs.readFileSync(f), { headers: { "content-type": MIME[path.extname(f)] || "application/octet-stream" } }) : new Response("404", { status: 404 });
    }
  } catch (e) { r = new Response(String(e.stack), { status: 500 }); }
  res.writeHead(r.status, Object.fromEntries(r.headers));
  if (r.body) { const rd = r.body.getReader(); for (;;) { const { value, done } = await rd.read(); if (done) break; res.write(value); } }
  res.end();
}).listen(port, () => console.log(`http://localhost:${port}`));
