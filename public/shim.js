/* Carnet technique maison — couche de compatibilité hors de Claude.
   L'application a été écrite pour l'environnement des artefacts Claude (window.claude.use("db"|"assets"|"downloads"|"sample")).
   Ce fichier fournit la même interface en s'appuyant sur l'API Cloudflare (/api/*) : D1 pour les données, R2 pour les fichiers,
   l'API Anthropic pour l'IA. Si window.claude existe déjà (dans Claude), il ne fait rien. */
(function () {
  if (window.claude && window.claude.use) return;

  const enc = encodeURIComponent;
  const fail = (code, message, extra) => Object.assign(new Error(message || code), { code }, extra || {});
  async function api(path, opts = {}) {
    let r;
    try { r = await fetch("/api" + path, { credentials: "same-origin", ...opts }); }
    catch (e) { throw fail(e && e.name === "AbortError" ? "cancelled" : "network_error", "Connexion au serveur impossible."); }
    if (r.status === 401 || r.status === 403) throw fail("not_granted", "Accès refusé : reconnectez-vous.");
    if (!r.ok) { let j = {}; try { j = await r.json(); } catch {} throw fail(j.code || "http_" + r.status, j.message || r.statusText); }
    return r;
  }

  /* ---------- Base de données (D1) ---------- */
  const cache = {}, loading = {}, subsCol = {}, subsDoc = {};
  const clone = v => JSON.parse(JSON.stringify(v));
  const newId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);
  async function loadCol(c) {
    const j = await (await api("/col/" + enc(c))).json();
    cache[c] = new Map(j.docs.map(d => [d.id, d.data]));
  }
  const ensure = c => loading[c] || (loading[c] = loadCol(c).catch(e => { delete loading[c]; throw e; }));
  const emitCol = c => (subsCol[c] || []).forEach(f => f());
  const emitDoc = p => (subsDoc[p] || []).forEach(f => f());
  const snapCol = c => ({ docs: [...(cache[c] || new Map())].map(([id, data]) => ({ id, data: () => clone(data) })) });
  const snapDoc = (c, id) => { const d = cache[c] && cache[c].get(id); return { id, exists: d !== undefined, data: () => (d === undefined ? undefined : clone(d)) }; };
  const sub = (map, key, f) => { (map[key] = map[key] || []).push(f); return () => { map[key] = (map[key] || []).filter(x => x !== f); }; };

  function docRef(c, id) {
    id = id || newId();
    const path = c + "/" + id;
    return {
      id, path,
      async get() { await ensure(c); return snapDoc(c, id); },
      async set(data) {
        await api("/doc/" + enc(c) + "/" + enc(id), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
        (cache[c] = cache[c] || new Map()).set(id, clone(data)); emitCol(c); emitDoc(path);
      },
      async delete() {
        await api("/doc/" + enc(c) + "/" + enc(id), { method: "DELETE" });
        cache[c] && cache[c].delete(id); emitCol(c); emitDoc(path);
      },
      onSnapshot(next, err) {
        const f = () => next(snapDoc(c, id)), off = sub(subsDoc, path, f);
        ensure(c).then(f, err || (() => {})); return off;
      }
    };
  }
  const collection = c => ({
    path: c,
    doc: id => docRef(c, id),
    onSnapshot(next, err) {
      const f = () => next(snapCol(c)), off = sub(subsCol, c, f);
      ensure(c).then(f, err || (() => {})); return off;
    }
  });
  const db = Object.freeze({ collection, doc: p => { const i = p.indexOf("/"); return docRef(p.slice(0, i), p.slice(i + 1)); } });

  // Rafraîchit les données au retour sur l'onglet (modifications faites depuis un autre appareil).
  let last = Date.now();
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || Date.now() - last < 30000) return;
    last = Date.now();
    for (const c of Object.keys(cache)) {
      try { await loadCol(c); emitCol(c); Object.keys(subsDoc).filter(p => p.startsWith(c + "/")).forEach(emitDoc); } catch {}
    }
  });

  /* ---------- Fichiers (R2) ---------- */
  const assets = Object.freeze({
    async upload(blob) {
      const type = blob.type || "application/octet-stream";
      const j = await (await api("/blob", { method: "POST", headers: { "content-type": type }, body: blob })).json();
      return { id: j.id, contentType: j.contentType || type };
    }
  });

  /* ---------- Téléchargements ---------- */
  const downloads = Object.freeze({
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: /\.json$/i.test(filename) ? "application/json" : "text/plain" });
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = filename || "fichier"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return { status: "saved" };
    }
  });

  /* ---------- IA (API Anthropic via le serveur) ---------- */
  const b64 = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1]); fr.onerror = rej; fr.readAsDataURL(blob); });
  async function run(input, opts = {}, json = false) {
    const images = opts.images ? await Promise.all(opts.images.map(async b => ({ media_type: b.type || "image/jpeg", data: await b64(b) }))) : [];
    const r = await api("/sample", {
      method: "POST", signal: opts.signal, headers: { "content-type": "application/json" },
      body: JSON.stringify({ input, images, modelTier: opts.modelTier || "default", json })
    });
    const rd = r.body.getReader(), dec = new TextDecoder();
    let buf = "", text = "", stop = null, err = null;
    try {
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 1);
          if (!line.trim()) continue;
          let m; try { m = JSON.parse(line); } catch { continue; }
          if (m.d) { text += m.d; opts.onText && opts.onText({ text, delta: m.d }); }
          else if (m.done) stop = m.stop || "end_turn";
          else if (m.error) err = m.error;
        }
      }
    } catch (e) {
      throw fail(e && e.name === "AbortError" ? "cancelled" : "upstream_error", "La connexion a été interrompue.", { text });
    }
    if (err) throw fail(err.code || "upstream_error", err.message, { text });
    if (!stop) throw fail("upstream_error", "La connexion a été interrompue.", { text });
    if (!text.trim()) throw fail("empty_completion", "Réponse vide.");
    return { text, truncated: stop === "max_tokens" };
  }
  function parseJson(t) {
    let s = String(t).trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    try { return JSON.parse(s); } catch {}
    const a = s.search(/[\[{]/), b = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
    if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch {} }
    return undefined;
  }
  const sample = (input, opts) => run(input, opts, false);
  sample.json = async (input, opts) => {
    const r = await run(input, opts, true), v = parseJson(r.text);
    if (v === undefined) throw fail(r.truncated ? "truncated" : "invalid_json", r.truncated ? "Réponse tronquée." : "La réponse n'est pas du JSON valide.", { text: r.text });
    return v;
  };
  sample.limits = async () => ({ images: { maxCount: 8 } });
  let aiOn = null;
  const aiAvailable = () => aiOn || (aiOn = fetch("/api/health", { credentials: "same-origin" }).then(r => r.ok ? r.json() : {}).then(j => !!j.ai).catch(() => false));

  // Service worker minimal : rend l'appli installable sur Android (aucun cache, tout passe par le réseau).
  if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));

  const caps = { db, assets, downloads };
  window.claude = Object.freeze({
    use: async name => {
      if (name === "sample") return (await aiAvailable()) ? Object.freeze(sample) : null;
      return caps[name] || null;
    }
  });
})();
