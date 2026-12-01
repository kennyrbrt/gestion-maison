/* GET /_blob/<id> : fichier stocké dans R2 (photos, PDF joints). */
export async function onRequestGet({ params, env }) {
  if (!env.FILES) return new Response("Stockage de fichiers non configuré", { status: 500 });
  const obj = await env.FILES.get(String(params.id));
  if (!obj) return new Response("Introuvable", { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set("etag", obj.httpEtag);
  h.set("cache-control", "private, max-age=31536000, immutable");
  return new Response(obj.body, { headers: h });
}
