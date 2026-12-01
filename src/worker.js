/* Point d'entrée Cloudflare Workers (projet « Worker + fichiers statiques »).
   Les fichiers de public/ sont servis directement par Cloudflare ; ce script ne reçoit que
   les adresses qui ne correspondent à aucun fichier : /api/* et /files/*. */
import { verifyAccess } from "../lib/auth.js";
import { onRequest as api } from "../functions/api/[[path]].js";
import { onRequestGet as file } from "../functions/files/[id].js";

const deny = () => new Response(JSON.stringify({ code: "not_granted", message: "Accès refusé." }), { status: 403, headers: { "content-type": "application/json" } });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const isApi = url.pathname.startsWith("/api/"), isFile = url.pathname.startsWith("/files/");
    if (isApi || isFile) {
      if (!(await verifyAccess(request, env))) return deny();
      const c = { request, env, params: {}, waitUntil: p => ctx.waitUntil(p) };
      if (isApi) { c.params.path = url.pathname.slice(5).split("/").filter(Boolean); return api(c); }
      if (request.method !== "GET") return new Response("Méthode non permise", { status: 405 });
      c.params.id = decodeURIComponent(url.pathname.slice(7)); return file(c);
    }
    return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Introuvable", { status: 404 });
  },
};
