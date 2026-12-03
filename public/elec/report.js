/* Module Électricité — rapports PDF : dossier de schémas (RGIE Livre 1, 3.1.2), rapport d'autocontrôle,
   export SVG et étiquettes de tableau. Voir CONTRACT.md.
   Les schémas (Elec.svgUni / svgPosition / svgTableau) sont insérés en vectoriel via svg2pdf ; repli JPEG ~200 dpi. */
(function () {
  const Elec = window.Elec;
  const S2P_URL = "https://cdnjs.cloudflare.com/ajax/libs/svg2pdf.js/2.2.4/svg2pdf.umd.min.js";
  const C = { ink: [21, 32, 43], plan: [30, 74, 114], acc: [217, 83, 26], muted: [90, 103, 117], line: [211, 218, 225], soft: [236, 241, 245], soft2: [246, 248, 250], ok: [44, 125, 73], warn: [168, 111, 0], bad: [191, 51, 40] };
  const GRAV_COL = { nc: C.bad, av: C.warn, rec: C.plan };
  const GRAV_BG = { nc: [251, 234, 232], av: [252, 243, 224], rec: [234, 240, 247] };
  // Palette claire imposée aux schémas pendant le rendu PDF (le thème sombre de l'écran ne doit pas déteindre).
  const LIGHT = "--bg:#ffffff;--surface:#ffffff;--surface-2:#f6f8fa;--ink:#15202b;--muted:#5a6775;--line:#d3dae1;--accent:#d9531a;--accent-ink:#ffffff;--plan:#1e4a72;--ok:#2c7d49;--warn:#a86f00;--bad:#bf3328;color-scheme:light;color:#15202b;";
  const MENTION = "Document d'autocontrôle préparatoire — ne vaut pas procès-verbal de contrôle de conformité par un organisme agréé";
  const MIN_FONT = 1.8, MAX_FONT = 3.4; // hauteur de police visée sur papier (mm) pour les textes des schémas
  const IMG_DPI = 150, RASTER_DPI = 200;

  /* ---------- utilitaires texte ---------- */
  const host = n => (typeof window[n] === "function" ? window[n] : null);
  const P = s => {
    const v = String(s ?? "").replace(/Ω/g, "ohm").replace(/Δ/g, "d").replace(/≤/g, "<=").replace(/→/g, "->").replace(/←/g, "<-").replace(/[✓✔]/g, "OK").replace(/[   ]/g, " ").replace(/\r/g, "");
    return host("T") ? host("T")(v) : v.replace(/[^\x00-\xFF]/g, "");
  };
  const todayIso = () => (host("today") ? host("today")() : new Date().toISOString().slice(0, 10));
  const fd = iso => { if (!iso) return ""; if (host("fmtD")) return host("fmtD")(iso); const m = String(iso).match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso); };
  const nf = (v, d = 2) => (v === null || v === undefined || v === "" || isNaN(+v) ? "" : (+v).toLocaleString("fr-BE", { maximumFractionDigits: d }));
  const say = (m, ms) => { if (host("toast")) host("toast")(m, ms); };
  const hostS = () => { try { return typeof S !== "undefined" ? S : window.S || null; } catch { return window.S || null; } };
  const PT = 0.3528; // mm par point

  const KIND = { branchement: "Disjoncteur de branchement", compteur: "Compteur", sectionneur: "Interrupteur-sectionneur", disj: "Disjoncteur", diff: "Interrupteur différentiel", disjdiff: "Disjoncteur différentiel", fusible: "Fusible", parafoudre: "Parafoudre", contacteur: "Contacteur", telerupteur: "Télérupteur", relais: "Relais", minuterie: "Minuterie", interrupteur: "Interrupteur", onduleur: "Onduleur", batterie: "Batterie", borne: "Borne de recharge", autre: "Autre" };
  const RESEAU = { "1N230": "1N~ 230 V - 50 Hz (alternatif monophasé)", "2x230": "2~ 230 V - 50 Hz (alternatif, réseau 3x230 V)", "3x230": "3~ 230 V - 50 Hz (alternatif triphasé sans neutre)", "3N400": "3N~ 400/230 V - 50 Hz (alternatif triphasé avec neutre)" };
  const TRAVAUX = { neuve: "Installation neuve", extension: "Extension", modification: "Modification", existante: "Installation existante" };
  const REG_SHORT = { nouveau: "", ancienRGIE: "ancien RGIE (8.2.2)", ancien: "partie ancienne (av. 1/10/1981)" };

  const letterCmp = (a, b) => (String(a).length - String(b).length) || String(a).localeCompare(String(b), "fr");
  const sum = a => a.reduce((s, x) => s + x, 0);

  function fitText(doc, s, maxW, size, minSize = 5) {
    s = P(s); let fs = size; doc.setFontSize(fs);
    while (fs > minSize && doc.getTextWidth(s) > maxW) { fs -= 0.5; doc.setFontSize(fs); }
    if (doc.getTextWidth(s) > maxW) { while (s.length > 1 && doc.getTextWidth(s + "...") > maxW) s = s.slice(0, -1); s += "..."; }
    return s;
  }
  function lines(doc, s, w, max) {
    let ls = doc.splitTextToSize(P(s), w);
    if (ls.length > max) { ls = ls.slice(0, max); let l = ls[max - 1]; while (l.length > 1 && doc.getTextWidth(l + "...") > w) l = l.slice(0, -1); ls[max - 1] = l + "..."; }
    return ls;
  }

  /* ---------- données d'affichage ---------- */
  function devCar(d) {
    if (!d) return "";
    const a = [];
    if (d.poles) a.push(Elec.polesText ? Elec.polesText(d.poles) : d.poles + "P");
    if (d.In) a.push(nf(d.In) + " A");
    if (d.courbe) a.push("courbe " + d.courbe);
    if (d.idn) a.push(nf(d.idn) + " mA");
    if (d.typeDiff) a.push("type " + d.typeDiff);
    if (d.selectif) a.push("sélectif");
    if (d.pdc) a.push("Pdc " + nf(d.pdc) + " kA");
    return a.join(" · ");
  }
  const devName = d => d ? [d.repere, KIND[d.kind] || d.kind].filter(Boolean).join(" ") : "";
  function cableTxt(c) {
    const k = c.cable || {};
    const s = [k.type, (k.cond || "") + (k.section ? nf(k.section) + " mm²" : "")].filter(x => x && String(x).trim()).join(" ");
    const extra = [k.longueur ? nf(k.longueur, 1) + " m" : "", k.pose ? "pose " + k.pose : ""].filter(Boolean).join(", ");
    return [s, extra].filter(Boolean).join("\n");
  }
  const symName = id => { try { const s = Elec.sym && Elec.sym(id); return (s && s.nom) || id || ""; } catch { return id || ""; } };
  const nbPoints = (ix, cid) => sum(ix.pointsOf(cid).map(p => +p.qty > 0 ? +p.qty : 1));
  const tabName = t => t ? [t.repere, t.nom].filter(Boolean).join(" ") : "";

  function objLabel(inst, ix, scope, id) {
    if (!id || id === "inst" || scope === "installation") return "Installation";
    const t = ix.tab(id); if (t) return "Tableau " + tabName(t);
    const d = ix.dev(id); if (d) { const tb = ix.tab(d.tableau); return [tb && tb.repere, d.repere, d.label || KIND[d.kind] || d.kind].filter(Boolean).join(" "); }
    const c = ix.circ(id); if (c) return `Circuit ${c.lettre}${c.nom ? " — " + c.nom : ""}`;
    const p = ix.point(id); if (p) { const l = ix.local(p.local); return `${Elec.ref(p, inst)} ${p.nom || symName(p.kind)}${l ? " (" + l.nom + ")" : ""}`; }
    const l = ix.local(id); if (l) return "Local " + l.nom;
    const pl = (inst.plans || []).find(x => x.id === id); if (pl) return "Plan " + [pl.niveau, pl.nom].filter(Boolean).join(" ");
    return String(id);
  }

  function ctxR(inst, opts = {}) {
    const Sx = hostS(); const bien = (Sx && Sx.bien) || {};
    const ca = inst.cartouche || {};
    const lastRev = (inst.validations || []).slice(-1)[0];
    const date = opts.date || todayIso();
    return {
      inst, ix: Elec.idx(inst), opts,
      adresse: inst.adresse || bien.adresse || "Adresse non renseignée",
      proprio: ca.proprietaire || bien.proprietaires || "",
      auteur: [ca.auteur, ca.qualite, ca.tva ? "TVA " + ca.tva : ""].filter(Boolean).join("\n"),
      numero: opts.numero || ca.numero || ("EL-" + date.replace(/-/g, "")),
      version: String(opts.version || ca.version || "").trim(), // jamais inventée : vide si non saisie
      date,
      tension: RESEAU[(inst.raccord || {}).reseau] || "Tension et nature du courant : à préciser (questionnaire)",
      pages: {}, sections: [], mention: !!opts.mention, raster: !!opts.raster, s2p: null
    };
  }

  /* ---------- géométrie des feuilles (paysage, cadre, cartouche) ---------- */
  function geo(doc) {
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), big = W > 330;
    const ox = 10, oy = 10, ob = H - 12, ix = 14, iy = 14, ib = H - 16, ch = big ? 25 : 22;
    const cy = ib - ch;
    return { W, H, big, ox, oy, ob, ix, iy, ib, iw: W - 28, ch, cy, ax: 18, ay: 25, aw: W - 36, ah: cy - 3 - 25 };
  }
  function addSheet(doc, R, fmt, meta) {
    if (R.fresh) { R.fresh = false; } else doc.addPage(fmt || "a4", "landscape");
    const pn = doc.internal.getCurrentPageInfo().pageNumber;
    R.pages[pn] = Object.assign({ frame: true, fmt: (fmt || "a4").toUpperCase() }, meta);
    return pn;
  }
  // autoTable ajoute ses pages avec le format par défaut du document : on force le paysage et on note la page.
  async function withLandscape(doc, fmt, fn) {
    const orig = doc.addPage;
    doc.addPage = function (f, o) { return orig.call(this, f || fmt || "a4", o || "landscape"); };
    try { return await fn(); } finally { doc.addPage = orig; }
  }
  function sheetTable(doc, R, meta, y, head, body, o = {}) {
    const g = geo(doc);
    doc.autoTable(Object.assign({
      startY: y, head: head ? [head.map(P)] : undefined, body: body.map(r => r.map(c => (c && typeof c === "object" && !Array.isArray(c)) ? Object.assign({}, c, { content: P(c.content) }) : P(c))),
      theme: "grid", margin: { left: g.ax, right: g.W - g.ax - g.aw, top: g.ay, bottom: g.H - g.cy + 3 }, rowPageBreak: "avoid",
      styles: { font: "helvetica", fontSize: 7.6, cellPadding: 1.3, textColor: C.ink, lineColor: C.line, lineWidth: 0.2, overflow: "linebreak", valign: "top" },
      headStyles: { fillColor: C.soft, textColor: C.ink, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [251, 252, 253] },
      didDrawPage: () => { const pn = doc.internal.getCurrentPageInfo().pageNumber; if (!R.pages[pn]) R.pages[pn] = Object.assign({}, meta, { frame: true, suite: true, fmt: g.big ? "A3" : "A4" }); }
    }, o));
    return doc.lastAutoTable.finalY + 5;
  }

  /* ---------- svg2pdf ---------- */
  let s2pLoading = null;
  const s2pFn = () => { const g = window.svg2pdf; if (!g) return null; if (typeof g.svg2pdf === "function") return g.svg2pdf; if (typeof g === "function") return g; return null; };
  function loadS2P() {
    if (s2pFn()) return Promise.resolve(s2pFn());
    if (!s2pLoading) s2pLoading = new Promise(res => {
      const s = document.createElement("script"); s.src = S2P_URL; s.async = true; s.crossOrigin = "anonymous";
      const t = setTimeout(() => { s2pLoading = null; res(null); }, 12000);
      s.onload = () => { clearTimeout(t); res(s2pFn()); };
      s.onerror = () => { clearTimeout(t); s2pLoading = null; res(null); };
      document.head.appendChild(s);
    });
    return s2pLoading;
  }

  /* ---------- préparation d'un SVG pour le PDF ---------- */
  const STYLE_PROPS = ["fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap", "stroke-linejoin", "stroke-opacity", "opacity", "font-size", "font-weight", "font-style", "text-anchor", "dominant-baseline", "visibility"];
  const DEFAULTS = { "fill-opacity": "1", "stroke-opacity": "1", opacity: "1", "stroke-dashoffset": "0", "stroke-dashoffset_px": "0px", visibility: "visible", "dominant-baseline": "auto", "font-style": "normal" };
  const NON_RENDERED = "defs,symbol,marker,clipPath,mask,pattern,linearGradient,radialGradient";
  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };

  function mountSvg(str) {
    const box = document.createElement("div");
    box.setAttribute("aria-hidden", "true");
    box.style.cssText = "position:fixed;left:-40000px;top:0;width:10px;height:10px;overflow:visible;pointer-events:none;font-family:Helvetica,Arial,sans-serif;" + LIGHT;
    document.body.appendChild(box);
    let svg = null;
    try {
      const d = new DOMParser().parseFromString(String(str || ""), "image/svg+xml");
      if (!d.getElementsByTagName("parsererror").length && d.documentElement && d.documentElement.nodeName.toLowerCase() === "svg") { svg = document.importNode(d.documentElement, true); box.appendChild(svg); }
    } catch { svg = null; }
    if (!svg) { box.innerHTML = String(str || ""); svg = box.querySelector("svg"); }
    if (!svg) { box.remove(); return null; }
    let vb = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
    if (vb.length !== 4 || vb.some(v => !isFinite(v)) || vb[2] <= 0 || vb[3] <= 0) {
      const w = parseFloat(svg.getAttribute("width")), h = parseFloat(svg.getAttribute("height"));
      if (w > 0 && h > 0 && !/%/.test(svg.getAttribute("width"))) vb = [0, 0, w, h];
      else { svg.setAttribute("width", "2000"); svg.setAttribute("height", "2000"); try { const b = svg.getBBox(); vb = [b.x - 10, b.y - 10, b.width + 20, b.height + 20]; } catch { vb = [0, 0, 100, 100]; } }
    }
    svg.setAttribute("viewBox", vb.join(" "));
    svg.setAttribute("width", vb[2]); svg.setAttribute("height", vb[3]);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.style.cssText = "display:block;overflow:visible;background:none";
    return { box, svg, vb: { x: vb[0], y: vb[1], w: vb[2], h: vb[3] }, remove: () => box.remove() };
  }

  // Remplace chaque <use> par un groupe contenant une copie de la cible (styles hérités correctement calculés ensuite).
  function expandUses(svg) {
    for (let pass = 0; pass < 4; pass++) {
      const uses = Array.from(svg.querySelectorAll("use"));
      if (!uses.length) return;
      for (const u of uses) {
        const href = u.getAttribute("href") || u.getAttributeNS("http://www.w3.org/1999/xlink", "href") || u.getAttribute("xlink:href") || "";
        const id = href.startsWith("#") ? href.slice(1) : null;
        let ref = null;
        if (id) { try { ref = svg.querySelector("#" + CSS.escape(id)); } catch { ref = null; } }
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        for (const a of Array.from(u.attributes)) if (!/^(x|y|width|height|href|xlink:href|transform)$/.test(a.name)) g.setAttribute(a.name, a.value);
        g.removeAttribute("id");
        const x = num(u.getAttribute("x")), y = num(u.getAttribute("y"));
        let tr = (u.getAttribute("transform") || "") + (x || y ? ` translate(${x},${y})` : "");
        if (ref) {
          if (ref.nodeName.toLowerCase() === "symbol") {
            const vbs = (ref.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
            const w = parseFloat(u.getAttribute("width") || ref.getAttribute("width")), h = parseFloat(u.getAttribute("height") || ref.getAttribute("height"));
            if (vbs.length === 4 && vbs[2] > 0 && vbs[3] > 0 && w > 0 && h > 0) {
              const sc = Math.min(w / vbs[2], h / vbs[3]);
              tr += ` translate(${(w - vbs[2] * sc) / 2},${(h - vbs[3] * sc) / 2}) scale(${sc}) translate(${-vbs[0]},${-vbs[1]})`;
            }
            for (const ch of Array.from(ref.childNodes)) g.appendChild(ch.cloneNode(true));
          } else { const cl = ref.cloneNode(true); cl.removeAttribute("id"); g.appendChild(cl); }
        }
        if (tr.trim()) g.setAttribute("transform", tr.trim());
        g.querySelectorAll("[id]").forEach(e => e.removeAttribute("id"));
        u.parentNode.replaceChild(g, u);
      }
    }
  }

  // Fige les styles calculés (classes, variables CSS) en attributs de présentation : svg2pdf ne lit ni var() ni le thème.
  function inlineStyles(svg, vector) {
    const els = Array.from(svg.querySelectorAll("*"));
    const plan = [];
    for (const el of els) {
      const tag = el.nodeName.toLowerCase();
      if (tag === "style" || tag === "script" || tag === "title" || tag === "desc" || tag === "metadata") { plan.push({ el, kill: true }); continue; }
      if (tag === "foreignobject") { plan.push({ el, kill: true }); continue; }
      const cs = getComputedStyle(el);
      const inDefs = !!el.closest(NON_RENDERED);
      if (!inDefs && cs.display === "none") { plan.push({ el, kill: true }); continue; }
      const st = {};
      for (const p of STYLE_PROPS) {
        let v = cs.getPropertyValue(p);
        if (!v) continue;
        v = v.trim();
        if (DEFAULTS[p] === v || (p === "stroke-dashoffset" && /^0(px)?$/.test(v))) continue;
        if (p === "stroke-width" || p === "font-size" || p === "stroke-dasharray" || p === "stroke-dashoffset") v = v.replace(/px/g, "").replace(/,\s*/g, " ");
        if (p === "font-weight") v = (+v >= 600 || v === "bold") ? "bold" : "normal";
        if (p === "fill" || p === "stroke") v = v.replace(/url\(\s*"?[^#"]*(#[^")]+)"?\s*\)(.*)$/, "url($1)");
        st[p] = v;
      }
      const mk = {}; for (const m of ["marker-start", "marker-mid", "marker-end"]) { const v = cs.getPropertyValue(m); if (v && v !== "none") mk[m] = v; }
      plan.push({ el, tag, st, mk, inDefs });
    }
    for (const it of plan) {
      const el = it.el;
      if (it.kill) { el.remove(); continue; }
      el.removeAttribute("style"); el.removeAttribute("class");
      el.removeAttribute("filter"); el.removeAttribute("mask"); el.removeAttribute("paint-order");
      for (const [k, v] of Object.entries(it.st)) {
        if (k === "dominant-baseline") { el.setAttribute("alignment-baseline", v === "central" ? "middle" : v); el.removeAttribute("dominant-baseline"); }
        else el.setAttribute(k, v);
      }
      if (it.tag === "text" || it.tag === "tspan" || it.tag === "textpath") {
        el.setAttribute("font-family", "helvetica");
        el.setAttribute("stroke", "none"); // pas de halo blanc : svg2pdf ignore paint-order
        el.removeAttribute("stroke-width");
      }
      if (Object.keys(it.mk).length) el.__mk = it.mk;
    }
    // Le glyphe Δ n'existe pas dans la police PDF standard : on le dessine (triangle) à sa place exacte.
    if (vector) {
      for (const t of Array.from(svg.querySelectorAll("text"))) {
        const txt = t.textContent || "";
        if (!txt.includes("Δ") || t.querySelector("tspan")) continue;
        try {
          const boxes = [];
          for (let i = 0; i < txt.length; i++) if (txt[i] === "Δ") { const e = t.getExtentOfChar(i); boxes.push(e); }
          t.textContent = txt.replace(/Δ/g, "  ");
          const fill = t.getAttribute("fill") || "#15202b", fs = num(t.getAttribute("font-size")) || 10;
          for (const e of boxes) {
            const pg = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
            const x0 = e.x + e.width * 0.12, x1 = e.x + e.width * 0.88, yb = e.y + e.height * 0.74, yt = e.y + e.height * 0.24;
            pg.setAttribute("points", `${x0},${yb} ${(x0 + x1) / 2},${yt} ${x1},${yb}`);
            pg.setAttribute("fill", "none"); pg.setAttribute("stroke", fill); pg.setAttribute("stroke-width", String(Math.max(0.3, fs * 0.08))); pg.setAttribute("stroke-linejoin", "miter");
            if (t.getAttribute("transform")) pg.setAttribute("transform", t.getAttribute("transform"));
            t.parentNode.insertBefore(pg, t.nextSibling);
          }
        } catch (e) { /* repli : P() remplacera Δ par « d » */ }
      }
    }
    // Textes : police PDF standard (latin-1) en mode vectoriel.
    if (vector) {
      const tw = document.createTreeWalker(svg, NodeFilter.SHOW_TEXT);
      const nodes = []; while (tw.nextNode()) nodes.push(tw.currentNode);
      for (const n of nodes) n.nodeValue = P(n.nodeValue);
    }
  }

  // Remplace les marqueurs (flèches, points) par des formes explicites, que svg2pdf rend de façon fiable.
  function explodeMarkers(svg) {
    const NS = "http://www.w3.org/2000/svg";
    const els = Array.from(svg.querySelectorAll("*")).filter(e => e.__mk);
    for (const el of els) {
      const tag = el.nodeName.toLowerCase();
      let pts = [];
      try {
        if (tag === "line") pts = [[num(el.getAttribute("x1")), num(el.getAttribute("y1"))], [num(el.getAttribute("x2")), num(el.getAttribute("y2"))]];
        else if (tag === "polyline" || tag === "polygon") pts = Array.from(el.points || []).map(p => [p.x, p.y]);
        else if (tag === "path" && el.getTotalLength) {
          const L = el.getTotalLength(); const at = t => { const p = el.getPointAtLength(Math.max(0, Math.min(L, t))); return [p.x, p.y]; };
          pts = [at(0), at(Math.min(L, 0.6)), at(Math.max(0, L - 0.6)), at(L)];
        }
      } catch { pts = []; }
      const sw = num(el.getAttribute("stroke-width")) || 1;
      const stroke = el.getAttribute("stroke") || "#15202b";
      const place = (ref, x, y, ang) => {
        let mEl = null; try { mEl = svg.querySelector(ref.replace(/^url\(\s*"?[^#"]*(#[^")]+)"?\s*\)$/, "$1")); } catch { mEl = null; }
        const g = document.createElementNS(NS, "g");
        if (mEl) {
          const units = mEl.getAttribute("markerUnits") === "userSpaceOnUse" ? 1 : sw;
          const mw = num(mEl.getAttribute("markerWidth") || 3), mh = num(mEl.getAttribute("markerHeight") || 3);
          const vbs = (mEl.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
          let sx = 1, sy = 1, vx = 0, vy = 0;
          if (vbs.length === 4 && vbs[2] > 0 && vbs[3] > 0) { const s = Math.min(mw / vbs[2], mh / vbs[3]); sx = sy = s; vx = vbs[0]; vy = vbs[1]; }
          const orient = mEl.getAttribute("orient") || "0";
          const a = /auto/.test(orient) ? ang : num(orient);
          const rx = num(mEl.getAttribute("refX")), ry = num(mEl.getAttribute("refY"));
          g.setAttribute("transform", `translate(${x},${y}) rotate(${a}) scale(${units * sx},${units * sy}) translate(${-rx},${-ry})`);
          for (const ch of Array.from(mEl.childNodes)) {
            const cl = ch.cloneNode(true);
            if (cl.nodeType === 1) {
              [cl, ...cl.querySelectorAll("*")].forEach(e => { for (const k of ["fill", "stroke"]) { const v = e.getAttribute(k); if (v && /context-stroke/.test(v)) e.setAttribute(k, stroke); if (v && /context-fill/.test(v)) e.setAttribute(k, el.getAttribute("fill") || stroke); } });
              if (vx || vy) cl.setAttribute("transform", `translate(${-vx},${-vy}) ` + (cl.getAttribute("transform") || ""));
            }
            g.appendChild(cl);
          }
        } else {
          const L = 3 * sw + 2, Wd = 2 * sw + 1.5;
          const t = document.createElementNS(NS, "polygon");
          t.setAttribute("points", `0,0 ${-L},${-Wd / 2} ${-L},${Wd / 2}`); t.setAttribute("fill", stroke); t.setAttribute("stroke", "none");
          g.setAttribute("transform", `translate(${x},${y}) rotate(${ang})`); g.appendChild(t);
        }
        if (el.getAttribute("transform")) g.setAttribute("transform", el.getAttribute("transform") + " " + g.getAttribute("transform"));
        el.parentNode.insertBefore(g, el.nextSibling);
      };
      const deg = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      if (pts.length >= 2) {
        const n = pts.length;
        if (el.__mk["marker-end"]) place(el.__mk["marker-end"], pts[n - 1][0], pts[n - 1][1], deg(pts[n - 2], pts[n - 1]));
        if (el.__mk["marker-start"]) {
          let mEl = null; try { mEl = svg.querySelector(el.__mk["marker-start"].replace(/^url\(\s*"?[^#"]*(#[^")]+)"?\s*\)$/, "$1")); } catch { }
          const rev = mEl && mEl.getAttribute("orient") === "auto-start-reverse";
          place(el.__mk["marker-start"], pts[0][0], pts[0][1], rev ? deg(pts[1], pts[0]) : deg(pts[0], pts[1]));
        }
        if (el.__mk["marker-mid"] && tag !== "path") for (let i = 1; i < n - 1; i++) place(el.__mk["marker-mid"], pts[i][0], pts[i][1], deg(pts[i - 1], pts[i + 1]));
      }
      el.removeAttribute("marker-start"); el.removeAttribute("marker-mid"); el.removeAttribute("marker-end");
      delete el.__mk;
    }
    svg.querySelectorAll("marker").forEach(m => m.remove());
  }

  // Mesure : taille de police de référence et boîtes des petits objets (pour couper les grandes feuilles entre deux objets).
  function measure(M) {
    const { svg, vb } = M;
    const R0 = svg.getBoundingClientRect();
    const kx = R0.width ? vb.w / R0.width : 1, ky = R0.height ? vb.h / R0.height : 1;
    const boxes = [], fonts = [];
    for (const el of svg.querySelectorAll("text,circle,ellipse,rect,polygon,image,g[data-id],g[data-ref]")) {
      if (el.closest(NON_RENDERED)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      const b = { x0: vb.x + (r.left - R0.left) * kx, x1: vb.x + (r.right - R0.left) * kx, y0: vb.y + (r.top - R0.top) * ky, y1: vb.y + (r.bottom - R0.top) * ky, text: el.nodeName === "text" };
      if (b.x1 - b.x0 < vb.w * 0.25 && b.y1 - b.y0 < vb.h * 0.25) boxes.push(b);
      if (el.nodeName.toLowerCase() === "text" && (el.textContent || "").trim()) {
        const ctm = el.getScreenCTM(), root = svg.getScreenCTM();
        const scl = ctm && root ? Math.hypot(ctm.a, ctm.b) / (Math.hypot(root.a, root.b) || 1) : 1;
        const fs = num(el.getAttribute("font-size")) || 16;
        fonts.push(fs * scl);
      }
    }
    fonts.sort((a, b) => a - b);
    M.boxes = boxes;
    M.fontRef = fonts.length ? fonts[Math.floor(fonts.length * 0.3)] : null;
    M.empty = !svg.querySelector("text,line,path,rect,circle,ellipse,polyline,polygon,image");
  }

  // Le cartouche intégré par layout.js fait double emploi avec celui de la feuille PDF : on le retire et on resserre le cadrage.
  function stripCartouche(M) {
    const svg = M.svg;
    const t = Array.from(svg.querySelectorAll("text")).find(e => /^(SCH[ÉE]MA UNIFILAIRE|PLAN DE TABLEAU)$/i.test((e.textContent || "").trim()));
    if (!t) return false;
    const tb = t.getBoundingClientRect();
    const rects = Array.from(svg.querySelectorAll("rect")).filter(r => { const b = r.getBoundingClientRect(); const S0 = svg.getBoundingClientRect(); return b.left <= tb.left + 0.5 && b.top <= tb.top + 0.5 && b.right >= tb.right - 0.5 && b.bottom >= tb.bottom - 0.5 && !(b.width >= S0.width * 0.98 && b.height >= S0.height * 0.98) && b.height < S0.height * 0.5; });
    if (!rects.length) return false;
    // Cadre le plus grand contenant le titre = cadre du cartouche.
    const outer = rects.map(r => ({ r, b: r.getBoundingClientRect() })).sort((a, b) => b.b.width * b.b.height - a.b.width * a.b.height)[0].b;
    const inside = e => { const b = e.getBoundingClientRect(); return (b.width || b.height) && b.left >= outer.left - 0.5 && b.right <= outer.right + 0.5 && b.top >= outer.top - 0.5 && b.bottom <= outer.bottom + 0.5; };
    Array.from(svg.querySelectorAll("rect,text,line,path")).filter(inside).forEach(e => e.remove());
    // Nouveau cadrage = contenu restant (hors fond plein cadre).
    const R0 = svg.getBoundingClientRect(), k = R0.width ? M.vb.w / R0.width : 1;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const e of svg.querySelectorAll("text,line,path,rect,circle,ellipse,polyline,polygon,image")) {
      if (e.closest(NON_RENDERED)) continue;
      const b = e.getBoundingClientRect(); if (!b.width && !b.height) continue;
      if (b.width >= R0.width * 0.98 && b.height >= R0.height * 0.98) continue;
      x0 = Math.min(x0, b.left); y0 = Math.min(y0, b.top); x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom);
    }
    if (isFinite(x0)) {
      const m = 12, nx = M.vb.x + (x0 - R0.left) * k - m, ny = M.vb.y + (y0 - R0.top) * k - m;
      M.vb = { x: nx, y: ny, w: (x1 - x0) * k + 2 * m, h: (y1 - y0) * k + 2 * m };
      svg.setAttribute("viewBox", `${M.vb.x} ${M.vb.y} ${M.vb.w} ${M.vb.h}`); svg.setAttribute("width", M.vb.w); svg.setAttribute("height", M.vb.h);
    }
    return true;
  }

  async function prepareSvg(str, vector, o = {}) {
    const M = mountSvg(str);
    if (!M) return null;
    if (o.strip) { try { stripCartouche(M); } catch (e) { console.warn("Elec.report : cartouche intégré non retiré", e); } }
    expandUses(M.svg);
    inlineStyles(M.svg, vector);
    explodeMarkers(M.svg);
    measure(M);
    return M;
  }

  // Fonds de plan : JPEG ~150 dpi à la taille imprimée (poids maîtrisé, < 1 Mo par plan).
  async function inlineImages(M, mmPerUnit, dpi = IMG_DPI) {
    const imgs = Array.from(M.svg.querySelectorAll("image"));
    const R0 = M.svg.getBoundingClientRect(); const k = R0.width ? M.vb.w / R0.width : 1;
    for (const im of imgs) {
      const href = im.getAttribute("href") || im.getAttributeNS("http://www.w3.org/1999/xlink", "href") || im.getAttribute("xlink:href");
      if (!href) { im.remove(); continue; }
      try {
        const img = new Image(); img.crossOrigin = "anonymous"; img.src = href; await img.decode();
        const r = im.getBoundingClientRect();
        const wmm = Math.max(num(im.getAttribute("width")), r.width * k) * mmPerUnit, hmm = Math.max(num(im.getAttribute("height")), r.height * k) * mmPerUnit;
        const tw = Math.max(1, Math.round(wmm / 25.4 * dpi)), th = Math.max(1, Math.round(hmm / 25.4 * dpi));
        const sc = Math.min(1, tw / img.naturalWidth, th / img.naturalHeight) || 1;
        const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * sc)); c.height = Math.max(1, Math.round(img.naturalHeight * sc));
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        let data = c.toDataURL("image/jpeg", 0.72);
        if (data.length * 0.75 > 850000) data = c.toDataURL("image/jpeg", 0.55);
        im.setAttribute("href", data); im.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", data);
      } catch (e) { console.warn("Elec.report : image de fond illisible", e); im.remove(); }
    }
  }

  async function rasterRegion(M, reg, wmm, hmm) {
    const cl = M.svg.cloneNode(true);
    let pw = Math.round(wmm / 25.4 * RASTER_DPI), ph = Math.round(hmm / 25.4 * RASTER_DPI);
    const cap = Math.min(1, 6000 / Math.max(pw, ph), Math.sqrt(24e6 / (pw * ph)));
    pw = Math.max(1, Math.round(pw * cap)); ph = Math.max(1, Math.round(ph * cap));
    cl.setAttribute("viewBox", `${reg.x} ${reg.y} ${reg.w} ${reg.h}`); cl.setAttribute("width", pw); cl.setAttribute("height", ph);
    cl.setAttribute("xmlns", "http://www.w3.org/2000/svg"); cl.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
    cl.querySelectorAll("text,tspan").forEach(t => t.setAttribute("font-family", "Helvetica, Arial, sans-serif"));
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(cl)], { type: "image/svg+xml" }));
    try {
      const img = new Image(); img.src = url; await img.decode();
      const c = document.createElement("canvas"); c.width = pw; c.height = ph;
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, pw, ph); g.drawImage(img, 0, 0, pw, ph);
      return c.toDataURL("image/jpeg", 0.85);
    } finally { URL.revokeObjectURL(url); }
  }

  let rasterSeq = 0;
  async function drawRegion(doc, R, M, reg, x, y, wmm, hmm) {
    M.svg.setAttribute("viewBox", `${reg.x} ${reg.y} ${reg.w} ${reg.h}`);
    M.svg.setAttribute("width", wmm); M.svg.setAttribute("height", hmm);
    let done = false;
    if (R.s2p && !R.raster) {
      doc.saveGraphicsState();
      try {
        doc.rect(x, y, wmm, hmm, null); doc.clip(); doc.discardPath();
        await R.s2p(M.svg, doc, { x, y, width: wmm, height: hmm });
        done = true;
      } catch (e) { console.warn("Elec.report : svg2pdf a échoué, repli image", e); }
      doc.restoreGraphicsState();
    }
    if (!done) {
      try { const data = await rasterRegion(M, reg, wmm, hmm); doc.addImage(data, "JPEG", x, y, wmm, hmm, "elecr" + (++rasterSeq), "FAST"); R.rastered = true; }
      catch (e) { console.warn(e); note(doc, x, y + 10, "Rendu du schéma impossible : " + (e.message || e)); }
    }
    M.svg.setAttribute("viewBox", `${M.vb.x} ${M.vb.y} ${M.vb.w} ${M.vb.h}`); M.svg.setAttribute("width", M.vb.w); M.svg.setAttribute("height", M.vb.h);
    resetPen(doc);
  }
  function resetPen(doc) { doc.setLineDashPattern([], 0); doc.setLineWidth(0.2); doc.setDrawColor(...C.ink); doc.setTextColor(...C.ink); doc.setFont("helvetica", "normal"); }
  function note(doc, x, y, txt, w = 240) { doc.setFont("helvetica", "italic"); doc.setFontSize(9); doc.setTextColor(...C.muted); doc.text(doc.splitTextToSize(P(txt), w), x, y); resetPen(doc); }

  // Coupe optimale : entre deux objets, au plus près de la limite.
  function cuts(start, end, L, boxes, axis) {
    const out = [start]; let s = start, guard = 0;
    while (end - s > L * 1.0001 && guard++ < 50) {
      let best = s + L, bestScore = Infinity;
      for (let i = 0; i <= 160; i++) {
        const c = s + L * (0.55 + 0.45 * i / 160);
        let sc = 0; for (const b of boxes) { const a0 = axis ? b.y0 : b.x0, a1 = axis ? b.y1 : b.x1; if (a0 < c && a1 > c) sc += b.text ? 3 : 1; }
        if (sc < bestScore || (sc === bestScore && c > best)) { bestScore = sc; best = c; }
      }
      out.push(best); s = best;
    }
    out.push(end);
    return out;
  }

  // Place un schéma sur une ou plusieurs feuilles paysage (A4, A3, A3 découpé avec repères de raccord).
  async function svgSheets(doc, R, svgStr, meta, o = {}) {
    let M = null;
    try { M = await prepareSvg(svgStr, !!(R.s2p && !R.raster), { strip: o.strip !== false }); } catch (e) { console.warn(e); M = null; }
    if (!M || M.empty) {
      if (M) M.remove();
      addSheet(doc, R, "a4", meta); const g = geo(doc);
      note(doc, g.ax, g.ay + 10, o.emptyMsg || "Aucun élément à représenter pour cette feuille.");
      return;
    }
    try {
      const vb = M.vb, fr = M.fontRef || Math.max(vb.w, vb.h) / 120;
      const minS = MIN_FONT / fr, maxS = Math.max(MAX_FONT / fr, 0.0001);
      const A4 = { W: 297, H: 210 }, A3 = { W: 420, H: 297 };
      const area = f => { const ch = f.W > 330 ? 25 : 22; return { w: f.W - 36, h: f.H - 16 - ch - 3 - 25 }; };
      const fit = f => { const a = area(f); return Math.min(a.w / vb.w, a.h / vb.h); };
      let fmt = "a4", s = fit(A4), tiles = null;
      const want = o.format || R.opts.format || "auto";
      if (want === "a3" || (want === "auto" && s < minS)) {
        fmt = "a3"; s = fit(A3);
        if (s < minS && o.allowTile !== false && want === "auto") {
          const a = area(A3);
          const cols = Math.ceil(vb.w * minS / a.w), rows = Math.ceil(vb.h * minS / a.h);
          s = Math.max(minS, Math.min(a.w * cols / vb.w, a.h * rows / vb.h) * 0.9);
          tiles = { xs: cuts(vb.x, vb.x + vb.w, a.w / s, M.boxes, 0), ys: cuts(vb.y, vb.y + vb.h, a.h / s, M.boxes, 1) };
        }
      }
      if (!tiles) s = Math.min(s, maxS);
      if (M.svg.querySelector("image")) await inlineImages(M, s);
      if (!tiles) tiles = { xs: [vb.x, vb.x + vb.w], ys: [vb.y, vb.y + vb.h] };
      const cols = tiles.xs.length - 1, rows = tiles.ys.length - 1;
      const zc = Math.max(1, Math.round(vb.w * s / 48)), zr = Math.max(1, Math.round(vb.h * s / 40));
      // Parties sans aucun objet (seulement du vide ou des traits de liaison) : non imprimées.
      const grid = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const reg = { x: tiles.xs[c], y: tiles.ys[r], w: tiles.xs[c + 1] - tiles.xs[c], h: tiles.ys[r + 1] - tiles.ys[r] };
        const full = cols * rows === 1 || M.boxes.some(b => b.x1 > reg.x && b.x0 < reg.x + reg.w && b.y1 > reg.y && b.y0 < reg.y + reg.h);
        grid.push({ r, c, reg, full });
      }
      const kept = grid.filter(t => t.full), n = kept.length;
      const first = doc.getNumberOfPages() + (R.fresh ? 0 : 1);
      kept.forEach((t, k) => { t.page = first + k; });
      const at = (r, c) => grid[r * cols + c];
      const seek = (t, dr, dc) => { let r = t.r + dr, c = t.c + dc; while (r >= 0 && r < rows && c >= 0 && c < cols) { const x = at(r, c); if (x.full) return x; r += dr; c += dc; } return null; };
      const mapFull = grid.map(t => t.full);
      for (const t of kept) {
        const { r, c, reg } = t, k = t.page - first;
        addSheet(doc, R, fmt, Object.assign({}, meta, { sub: [meta.sub, n > 1 ? `partie ${k + 1}/${n}` : ""].filter(Boolean).join(" · "), tile: cols * rows > 1 ? { r, c, rows, cols, full: mapFull } : null, visa: meta.visa }));
        const g = geo(doc);
        const wmm = reg.w * s, hmm = reg.h * s;
        const x = cols * rows > 1 ? g.ax + 2 : g.ax + (g.aw - wmm) / 2, y = cols * rows > 1 ? g.ay + 1 : g.ay + Math.max(0, (g.ah - hmm) / 2);
        await drawRegion(doc, R, M, reg, x, y, wmm, hmm);
        const pn = doc.internal.getCurrentPageInfo().pageNumber;
        R.pages[pn].zones = { x, y, wmm, hmm, s, ux: reg.x, uy: reg.y, vbx: vb.x, vby: vb.y, zu: vb.w / zc, zv: vb.h / zr, zc, zr };
        // Lignes de raccord et renvois entre feuilles.
        doc.setLineDashPattern([4, 1.2, 0.8, 1.2], 0); doc.setDrawColor(...C.acc); doc.setLineWidth(0.3); doc.setTextColor(...C.acc); doc.setFont("helvetica", "bold"); doc.setFontSize(6.5);
        const ref = (nb, dir) => nb ? `${dir === "<" || dir === "^" ? "Suite de la feuille" : "Suite feuille"} ${nb.page}` + (Math.abs(nb.r - r) + Math.abs(nb.c - c) > 1 ? " (parties vides intermédiaires non imprimées)" : "") : "";
        const E = seek(t, 0, 1), Wt = seek(t, 0, -1), Sd = seek(t, 1, 0), N = seek(t, -1, 0);
        if (c < cols - 1) { doc.line(x + wmm, y, x + wmm, y + hmm); if (E) doc.text(P(ref(E, ">") + " ->"), x + wmm + 3, y + hmm / 2, { angle: 90, align: "center" }); }
        if (c > 0) { doc.line(x, y, x, y + hmm); if (Wt) doc.text(P("<- " + ref(Wt, "<")), x - 1.2, y + hmm / 2, { angle: 90, align: "center" }); }
        if (r < rows - 1) { doc.line(x, y + hmm, x + wmm, y + hmm); if (Sd) doc.text(P(ref(Sd, "v") + " (vers le bas)"), x + wmm / 2, y + hmm + 3, { align: "center" }); }
        if (r > 0) { doc.line(x, y, x + wmm, y); if (N) doc.text(P(ref(N, "^") + " (vers le haut)"), x + wmm / 2, y - 1.2, { align: "center" }); }
        resetPen(doc);
      }
      R.sections.push({ titre: meta.title, sub: meta.sub0 || "", from: first, to: first + n - 1, fmt: fmt.toUpperCase() });
    } finally { M.remove(); }
  }

  /* ---------- habillage : cadre, zones, cartouche, mention ---------- */
  function drawFrame(doc, R, m, p, n) {
    const g = geo(doc);
    doc.setDrawColor(...C.ink); doc.setLineWidth(0.5); doc.rect(g.ox, g.oy, g.W - 2 * g.ox, g.ob - g.oy);
    doc.setLineWidth(0.25); doc.rect(g.ix, g.iy, g.W - 2 * g.ix, g.ib - g.iy);
    // Repères de zones (coordonnées globales du schéma : identiques d'une feuille à l'autre).
    const z = m.zones;
    if (z) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(6); doc.setTextColor(...C.muted); doc.setLineWidth(0.2);
      const toX = u => z.x + (u - z.ux) * z.s, toY = v => z.y + (v - z.uy) * z.s;
      for (let k = 0; k <= z.zc; k++) {
        const X = toX(z.vbx + k * z.zu);
        if (X >= z.x - 0.01 && X <= z.x + z.wmm + 0.01) { doc.line(X, g.oy, X, g.iy); doc.line(X, g.ib, X, g.ob); }
        if (k < z.zc) { const a = Math.max(z.x, X), b = Math.min(z.x + z.wmm, toX(z.vbx + (k + 1) * z.zu)); if (b - a > 3) { doc.text(String(k + 1), (a + b) / 2, g.oy + 2.9, { align: "center" }); doc.text(String(k + 1), (a + b) / 2, g.ob - 1.1, { align: "center" }); } }
      }
      for (let k = 0; k <= z.zr; k++) {
        const Y = toY(z.vby + k * z.zv);
        if (Y >= z.y - 0.01 && Y <= z.y + z.hmm + 0.01) { doc.line(g.ox, Y, g.ix, Y); doc.line(g.W - g.ix, Y, g.W - g.ox, Y); }
        if (k < z.zr) { const a = Math.max(z.y, Y), b = Math.min(z.y + z.hmm, toY(z.vby + (k + 1) * z.zv)); const L = String.fromCharCode(65 + (k % 26)); if (b - a > 3) { doc.text(L, g.ox + 2, (a + b) / 2 + 1, { align: "center" }); doc.text(L, g.W - g.ox - 2, (a + b) / 2 + 1, { align: "center" }); } }
      }
    }
    // Titre de feuille.
    doc.setFillColor(...C.acc); doc.rect(g.ix + 3, g.iy + 2.6, 1.2, 5, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...C.plan);
    const t = P(m.title + (m.suite ? " (suite)" : "")); doc.text(t, g.ix + 6, g.iy + 6.4);
    const tw = doc.getTextWidth(t);
    if (m.sub) { doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...C.muted); doc.text(fitText(doc, "-  " + m.sub, g.iw - tw - 42, 8, 6), g.ix + 8 + tw, g.iy + 6.4); }
    if (m.tile) { // plan d'assemblage
      const cw = 5, chh = 3.2, x0 = g.W - g.ix - 4 - m.tile.cols * cw, y0 = g.iy + 2.2;
      doc.setFont("helvetica", "normal"); doc.setFontSize(5.5); doc.setTextColor(...C.muted); doc.text("Assemblage", x0 - 1.5, y0 + 2.4, { align: "right" }); if (m.tile.full && m.tile.full.some(f => !f)) doc.text(P("gris : vide, non imprimé"), x0 - 1.5, y0 + 5, { align: "right" });
      for (let r = 0; r < m.tile.rows; r++) for (let c = 0; c < m.tile.cols; c++) {
        const on = r === m.tile.r && c === m.tile.c, full = !m.tile.full || m.tile.full[r * m.tile.cols + c]; doc.setDrawColor(...C.muted); doc.setLineWidth(0.15);
        if (on) { doc.setFillColor(...C.acc); doc.rect(x0 + c * cw, y0 + r * chh, cw, chh, "FD"); }
        else if (!full) { doc.setFillColor(...C.soft); doc.rect(x0 + c * cw, y0 + r * chh, cw, chh, "F"); }
        else doc.rect(x0 + c * cw, y0 + r * chh, cw, chh);
      }
    }
    drawCartouche(doc, R, m, p, n, g);
    resetPen(doc);
  }

  function drawCartouche(doc, R, m, p, n, g) {
    const y = g.cy, h = g.ch, x = g.ix, w = g.W - 2 * g.ix;
    const cw = g.big ? [84, 62, 0, 42, 70, 20] : [55, 42, 0, 34, 50, 17];
    cw[2] = w - sum(cw);
    doc.setFillColor(255, 255, 255); doc.setDrawColor(...C.ink); doc.setLineWidth(0.35); doc.rect(x, y, w, h, "FD");
    let cx = x; const cells = cw.map(v => { const c = { x: cx, w: v }; cx += v; return c; });
    doc.setLineWidth(0.2); cells.slice(1).forEach(c => doc.line(c.x, y, c.x, y + h));
    const lab = (c, t, yy = y + 2.9) => { doc.setFont("helvetica", "bold"); doc.setFontSize(5.2); doc.setTextColor(...C.muted); doc.text(P(t).toUpperCase(), c.x + 1.8, yy); };
    const val = (c, t, yy, size = 7.6, bold = false, maxL = 2, color = C.ink) => { doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(size); doc.setTextColor(...color); const ls = lines(doc, t, c.w - 3.6, maxL); doc.text(ls, c.x + 1.8, yy); return yy + ls.length * size * PT * 1.15; };
    // 1. Installation
    lab(cells[0], "Adresse de l'installation");
    let yy = val(cells[0], R.adresse, y + 6.4, 7.8, true, 2);
    if (R.proprio) { lab(cells[0], "Propriétaire", yy + 0.6); val(cells[0], R.proprio, yy + 3.6, 7.2, false, 1); }
    // 2. Responsable
    lab(cells[1], "Responsable de l'exécution");
    val(cells[1], R.auteur || "Nom, qualité, n° TVA : à compléter", y + 6.4, 7.2, false, 3, R.auteur ? C.ink : C.muted);
    // 3. Titre
    const c3 = cells[2];
    doc.setFillColor(...C.plan); doc.rect(c3.x, y, 1.4, h, "F");
    lab({ x: c3.x + 0.8, w: c3.w }, R.docTitle || "Dossier des schémas");
    doc.setFont("helvetica", "bold"); doc.setTextColor(...C.ink); doc.text(fitText(doc, m.title, c3.w - 5, g.big ? 11 : 9.5, 6.5), c3.x + 2.6, y + 7.6);
    doc.setFont("helvetica", "normal"); doc.setTextColor(...C.muted);
    if (m.sub) doc.text(fitText(doc, m.sub, c3.w - 5, 7, 5.5), c3.x + 2.6, y + 11.2);
    doc.setTextColor(...C.ink); doc.text(fitText(doc, R.tension, c3.w - 5, 6.6, 5.2), c3.x + 2.6, y + h - 6.2);
    doc.setFont("helvetica", "bold"); doc.setTextColor(...C.plan); doc.text(fitText(doc, "RGIE Livre 1 - version 07 (AR 13/08/2026, d'application au 1/11/2026)", c3.w - 5, 6.2, 5), c3.x + 2.6, y + h - 2.4);
    // 4. Document
    const c4 = cells[3]; lab(c4, "Document");
    const kv = [["N°", R.numero], ["Version", R.version], ["Date", fd(R.date)]];
    kv.forEach(([k, v], i) => { const yy2 = y + 7 + i * (g.big ? 5.6 : 4.7); doc.setFont("helvetica", "normal"); doc.setFontSize(6.2); doc.setTextColor(...C.muted); doc.text(P(k), c4.x + 1.8, yy2); doc.setFont("helvetica", "bold"); doc.setFontSize(7.4); doc.setTextColor(...C.ink); doc.text(fitText(doc, v, c4.w - 13, 7.4, 5), c4.x + 11, yy2); });
    // 5. Visas (schémas et plans) ou remarques
    const c5 = cells[4];
    if (m.visa) {
      lab(c5, "Visas - réception et approbation");
      const hw = c5.w / 2; doc.setDrawColor(...C.line); doc.line(c5.x + hw, y + 4.2, c5.x + hw, y + h - 1);
      [["Responsable exécution", 0], ["Organisme agréé", 1]].forEach(([t, i]) => {
        const xx = c5.x + i * hw + 1.8; doc.setFont("helvetica", "normal"); doc.setFontSize(5.6); doc.setTextColor(...C.muted);
        doc.text(P(t), xx, y + 6.6); doc.text("Date :", xx, y + h - 2.2);
      });
    } else {
      lab(c5, "Remarques");
      val(c5, (R.inst.cartouche || {}).remarques || "-", y + 6.4, 6.8, false, 3, C.muted);
    }
    // 6. Feuille
    const c6 = cells[5]; lab(c6, "Feuille");
    doc.setFont("helvetica", "bold"); doc.setFontSize(g.big ? 12 : 10.5); doc.setTextColor(...C.ink); doc.text(`${p}/${n}`, c6.x + c6.w / 2, y + h / 2 + 2, { align: "center" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(5.8); doc.setTextColor(...C.muted); doc.text(m.fmt || (g.big ? "A3" : "A4"), c6.x + c6.w / 2, y + h - 2.2, { align: "center" });
  }

  function drawMention(doc) {
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    doc.setFont("helvetica", "italic"); doc.setFontSize(6.8); doc.setTextColor(...C.acc);
    doc.text(P(MENTION), W / 2, H - 8.6, { align: "center" });
  }

  function decorate(doc, R) {
    const n = doc.getNumberOfPages();
    for (let p = 1; p <= n; p++) {
      doc.setPage(p);
      const m = R.pages[p];
      if (m && m.frame) drawFrame(doc, R, m, p, n);
      if (R.mention) drawMention(doc);
    }
    resetPen(doc);
  }

  /* ---------- feuilles du dossier ---------- */
  function circuitsSorted(inst, ix) {
    const tOrd = new Map((inst.tableaux || []).map((t, i) => [t.id, i]));
    const tOf = c => { const d = ix.protOfCircuit(c.id); return d ? (tOrd.has(d.tableau) ? tOrd.get(d.tableau) : 999) : 999; };
    return inst.circuits.slice().sort((a, b) => tOf(a) - tOf(b) || letterCmp(a.lettre, b.lettre));
  }

  async function sheetUni(doc, R) {
    const { inst } = R;
    if (!(inst.devices.length || inst.circuits.length)) return;
    let svg = "";
    try { svg = typeof Elec.svgUni === "function" ? Elec.svgUni(inst, { print: true, theme: "light", pdf: true, legend: false, cartouche: false, date: R.date }) : ""; } catch (e) { console.warn("Elec.svgUni", e); svg = ""; }
    const anc = inst.tableaux.some(t => t.regime === "ancien") || inst.circuits.some(c => Elec.regimeOf(inst, c) === "ancien");
    const meta = { kind: "uni", title: "Schéma unifilaire", sub0: "", sub: [R.tension.split(" (")[0], anc ? "comprend des parties anciennes (av. 1/10/1981)" : ""].filter(Boolean).join(" · "), visa: true };
    if (!svg) { addSheet(doc, R, "a4", meta); note(doc, geo(doc).ax, geo(doc).ay + 10, "Le schéma unifilaire n'a pas pu être généré (module de mise en page indisponible)."); R.sections.push({ titre: meta.title, from: doc.getNumberOfPages(), to: doc.getNumberOfPages(), fmt: "A4" }); return; }
    await svgSheets(doc, R, svg, meta, { allowTile: true });
  }

  async function sheetsPosition(doc, R) {
    const { inst } = R;
    const plans = (inst.plans || []).slice();
    for (const pl of plans) {
      let svg = "";
      try { svg = typeof Elec.svgPosition === "function" ? Elec.svgPosition(inst, pl.id, { print: true, theme: "light", pdf: true, cartouche: false, date: R.date }) : ""; } catch (e) { console.warn("Elec.svgPosition", e); }
      const title = "Plan de position" + (pl.niveau ? " - " + pl.niveau : "");
      const meta = { kind: "pos", title, sub0: pl.nom || "", sub: [pl.nom, pl.echelle ? "fond de plan à l'échelle" : "fond de plan sans échelle (indicatif)"].filter(Boolean).join(" · "), visa: true };
      if (!svg) { addSheet(doc, R, "a4", meta); note(doc, geo(doc).ax, geo(doc).ay + 10, "Le plan de position n'a pas pu être généré."); R.sections.push({ titre: title, sub: pl.nom, from: doc.getNumberOfPages(), to: doc.getNumberOfPages(), fmt: "A4" }); continue; }
      await svgSheets(doc, R, svg, meta, { allowTile: false });
    }
    // Points sans position (concordance schéma unifilaire / plans de position).
    const pos = ((inst.vues || {}).position || {}).pos || {};
    const planIds = new Set(plans.map(p => p.id));
    const miss = inst.points.filter(p => !pos[p.id] || !planIds.has(pos[p.id].plan));
    if (inst.points.length && (miss.length || !plans.length)) {
      const meta = { kind: "pos", title: "Plans de position - points non positionnés", sub: plans.length ? `${miss.length} point(s) sans position sur un plan` : "aucun fond de plan importé", visa: false };
      addSheet(doc, R, "a4", meta); const g = geo(doc); const from = doc.getNumberOfPages();
      let y = g.ay + 2;
      if (!plans.length) { note(doc, g.ax, y + 3, "Aucun fond de plan n'a été importé : les plans de position exigés par le RGIE (3.1.2.3) restent à établir. Liste des points à positionner :", g.aw); y += 10; }
      const ix = R.ix;
      await withLandscape(doc, "a4", async () => {
        sheetTable(doc, R, meta, y, ["Repère", "Élément", "Local", "Niveau", "Circuit"], miss.slice().sort((a, b) => letterCmp((ix.circ(a.circuit) || {}).lettre || "", (ix.circ(b.circuit) || {}).lettre || "") || (a.ordre || 0) - (b.ordre || 0)).map(p => { const l = ix.local(p.local), c = ix.circ(p.circuit); return [Elec.ref(p, inst), (p.nom || symName(p.kind)) + (p.qty > 1 ? ` (x${p.qty})` : ""), l ? l.nom : "", l ? l.niveau || "" : "", c ? `${c.lettre} - ${c.nom || ""}` : ""]; }),
          { columnStyles: { 0: { cellWidth: 20, fontStyle: "bold" } } });
      });
      R.sections.push({ titre: meta.title, from, to: doc.getNumberOfPages(), fmt: "A4" });
    }
  }

  async function sheetsTableaux(doc, R) {
    const { inst } = R;
    for (const t of inst.tableaux) {
      let svg = "";
      try { svg = typeof Elec.svgTableau === "function" ? Elec.svgTableau(inst, t.id, { print: true, theme: "light", pdf: true, cartouche: false, date: R.date }) : ""; } catch (e) { console.warn("Elec.svgTableau", e); }
      const lc = R.ix.local(t.local);
      const meta = { kind: "tab", title: "Plan de tableau " + tabName(t), sub0: "", sub: [lc ? "local : " + lc.nom : "", `${t.rangees || "?"} rangée(s) x ${t.modules || "?"} modules`, t.ip ? "IP " + t.ip : "", REG_SHORT[t.regime] || ""].filter(Boolean).join(" · "), visa: true };
      if (!svg) { addSheet(doc, R, "a4", meta); note(doc, geo(doc).ax, geo(doc).ay + 10, "Le plan de ce tableau n'a pas pu être généré."); R.sections.push({ titre: meta.title, from: doc.getNumberOfPages(), to: doc.getNumberOfPages(), fmt: "A4" }); continue; }
      await svgSheets(doc, R, svg, meta, { allowTile: false, format: "auto" });
    }
  }

  async function sheetCircuits(doc, R) {
    const { inst, ix } = R;
    const meta = { kind: "list", title: "Liste des circuits", sub: `${inst.circuits.length} circuit(s) · ${sum(inst.circuits.map(c => nbPoints(ix, c.id)))} point(s)`, visa: false };
    addSheet(doc, R, "a4", meta); const g = geo(doc); const from = doc.getNumberOfPages();
    if (!inst.circuits.length) { note(doc, g.ax, g.ay + 8, "Aucun circuit encodé."); R.sections.push({ titre: meta.title, from, to: from, fmt: "A4" }); return; }
    const body = circuitsSorted(inst, ix).map(c => {
      const d = ix.protOfCircuit(c.id), t = d && ix.tab(d.tableau);
      const diffs = ix.diffAbove(c.id).map(x => [x.repere, x.idn ? nf(x.idn) + " mA" : "", x.typeDiff ? "type " + x.typeDiff : ""].filter(Boolean).join(" ")).join("\n");
      const reg = Elec.regimeOf(inst, c);
      const rem = [c.usage === "dedie" && c.dedie ? "dédié : " + c.dedie : "", c.alimenteTableau ? "alimente " + tabName(ix.tab(c.alimenteTableau)) : "", REG_SHORT[reg] || ""].filter(Boolean).join("\n");
      return [{ content: c.lettre, styles: { fontStyle: "bold", halign: "center" } }, c.nom || "", t ? t.repere || t.nom : "", d ? [d.repere, KIND[d.kind] || d.kind].filter(Boolean).join(" ") + "\n" + devCar(d) : "- (aucune protection)", diffs || "-", cableTxt(c) || "-", { content: String(nbPoints(ix, c.id)), styles: { halign: "center" } }, rem];
    });
    await withLandscape(doc, "a4", async () => {
      sheetTable(doc, R, meta, g.ay + 1, ["Lettre", "Désignation", "Tableau", "Protection contre les surintensités", "Différentiel(s) amont", "Canalisation", "Points", "Remarques"], body,
        { columnStyles: { 0: { cellWidth: 12 }, 1: { cellWidth: 52 }, 2: { cellWidth: 16 }, 3: { cellWidth: 52 }, 4: { cellWidth: 30 }, 5: { cellWidth: 38 }, 6: { cellWidth: 13 } } });
    });
    // Nomenclature des appareils de tableau.
    const devs = [];
    for (const t of [...inst.tableaux, null]) {
      const list = t ? ix.devicesOfTab(t.id) : inst.devices.filter(d => !ix.tab(d.tableau));
      for (const d of list) devs.push([t ? t.repere || t.nom : "-", d.repere || "", KIND[d.kind] || d.kind || "", d.label || "", devCar(d), (ix.dev(d.parent) || {}).repere || "-", [d.marque, d.ref].filter(Boolean).join(" ")]);
    }
    if (devs.length) {
      const m2 = Object.assign({}, meta, { title: "Nomenclature des appareils", sub: `${devs.length} appareil(s)` });
      addSheet(doc, R, "a4", m2);
      await withLandscape(doc, "a4", async () => {
        sheetTable(doc, R, m2, geo(doc).ay + 1, ["Tableau", "Repère", "Type", "Désignation", "Caractéristiques", "Amont", "Marque / référence"], devs,
          { columnStyles: { 0: { cellWidth: 18 }, 1: { cellWidth: 18, fontStyle: "bold" }, 2: { cellWidth: 42 }, 3: { cellWidth: 52 }, 4: { cellWidth: 62 }, 5: { cellWidth: 16 } } });
      });
    }
    R.sections.push({ titre: "Liste des circuits et nomenclature des appareils", from, to: doc.getNumberOfPages(), fmt: "A4" });
  }

  function usedSymbols(inst) {
    const ids = new Map();
    const add = (id, src) => { if (id && !ids.has(id)) ids.set(id, src); };
    for (const d of inst.devices) { let id = null; try { id = Elec.symFor ? Elec.symFor(d) : null; } catch { } add(id || d.kind, d); }
    for (const p of inst.points) { let id = null; try { id = Elec.symFor ? Elec.symFor(p) : null; } catch { } add(id || p.kind, p); }
    if (inst.tableaux.length) add(Elec.sym && Elec.sym("tableau") ? "tableau" : null);
    const out = [];
    for (const [id, src] of ids) {
      let s = null; try { s = Elec.sym ? Elec.sym(id) : null; } catch { }
      out.push({ id, s, nom: (s && s.nom) || KIND[id] || id, ref: (s && s.ref) || "", famille: (s && s.famille) || "", poles: src && src.poles });
    }
    return out.sort((a, b) => String(a.famille).localeCompare(String(b.famille), "fr") || String(a.nom).localeCompare(String(b.nom), "fr"));
  }

  async function sheetLegende(doc, R) {
    const items = usedSymbols(R.inst);
    const meta = { kind: "leg", title: "Légende des symboles et abréviations", sub: "symboles du tableau 2.23 du RGIE (2.13) ; autres symboles IEC 60617", visa: false };
    const ABBR = "In : courant assigné · IdN : courant différentiel-résiduel assigné · Pdc : pouvoir de coupure (kA) · courbe B/C/D : caractéristique de déclenchement · type A/AC/F/B : type de différentiel · 3G2,5 : 3 conducteurs dont un de protection (vert/jaune), section 2,5 mm² · XVB, XGB, VOB, EXVB : types de câbles et conducteurs · Lettre + numéro (A3) : circuit et ordre du point en partant de la protection (3.1.2.1)";
    const cols = 3, rowH = 11.5, symW = 16, symH = 9.5;
    let i = 0, page = 0; const from = doc.getNumberOfPages() + 1;
    do {
      addSheet(doc, R, "a4", Object.assign({}, meta, { suite: page > 0 })); const g = geo(doc);
      let y0 = g.ay + 1;
      if (page === 0) { doc.setFont("helvetica", "normal"); doc.setFontSize(7.2); doc.setTextColor(...C.muted); const ls = doc.splitTextToSize(P(ABBR), g.aw); doc.text(ls, g.ax, y0 + 2.5); y0 += ls.length * 3 + 4; }
      if (!items.length) { note(doc, g.ax, y0 + 6, "Aucun symbole utilisé (installation vide)."); break; }
      const colW = g.aw / cols, perCol = Math.max(1, Math.floor((g.ah - (y0 - g.ay)) / rowH)), cap = perCol * cols;
      const chunk = items.slice(i, i + cap);
      let parts = [];
      chunk.forEach((it, k) => {
        const c = Math.floor(k / perCol), r = k % perCol, x = g.ax + c * colW, y = y0 + r * rowH;
        doc.setDrawColor(...C.line); doc.setLineWidth(0.15); doc.rect(x, y, symW + 2, rowH - 1.5);
        doc.setFont("helvetica", "bold"); doc.setFontSize(7.8); doc.setTextColor(...C.ink); doc.text(fitText(doc, it.nom, colW - symW - 7, 7.8, 5.5), x + symW + 4, y + 4.2);
        doc.setFont("helvetica", "normal"); doc.setFontSize(6.4); doc.setTextColor(...C.muted); doc.text(fitText(doc, [it.ref ? "RGIE " + it.ref : "", it.famille].filter(Boolean).join(" · ") || it.id, colW - symW - 7, 6.4, 5), x + symW + 4, y + 7.8);
        if (it.s && typeof it.s.svg === "function") {
          let inner = ""; try { inner = it.s.svg({ stroke: "#15202b", fill: "none", label: "", poles: it.poles || 2 }); } catch { inner = ""; }
          const w = it.s.w || 20, h = it.s.h || 20, k2 = Math.min(symW / w, symH / h) * 0.9;
          parts.push(`<g transform="translate(${x + 1 + symW / 2},${y + (rowH - 1.5) / 2}) scale(${k2})" stroke="#15202b" fill="none" stroke-width="${0.25 / k2}">${inner}</g>`);
        } else { doc.setFontSize(6); doc.text("(sans symbole)", x + 1.5, y + 5.5); }
      });
      if (parts.length) {
        const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.W} ${g.H}" width="${g.W}" height="${g.H}">${parts.join("")}</svg>`;
        const M = await prepareSvg(svgStr, !!(R.s2p && !R.raster));
        if (M) { try { await drawRegion(doc, R, M, { x: 0, y: 0, w: g.W, h: g.H }, 0, 0, g.W, g.H); } finally { M.remove(); } }
      }
      i += chunk.length; page++;
    } while (i < items.length && page < 20);
    R.sections.push({ titre: meta.title, from, to: doc.getNumberOfPages(), fmt: "A4" });
  }

  function concordance(inst, ix) {
    const w = [];
    const noProt = inst.circuits.filter(c => !ix.protOfCircuit(c.id)); if (noProt.length) w.push(`${noProt.length} circuit(s) sans protection : ${noProt.map(c => c.lettre).join(", ")}`);
    const noPts = inst.circuits.filter(c => !ix.pointsOf(c.id).length && c.usage !== "tableau"); if (noPts.length) w.push(`${noPts.length} circuit(s) sans point : ${noPts.map(c => c.lettre).join(", ")}`);
    const noTab = inst.devices.filter(d => !ix.tab(d.tableau)); if (noTab.length) w.push(`${noTab.length} appareil(s) sans tableau`);
    const pos = ((inst.vues || {}).position || {}).pos || {}; const unplaced = inst.points.filter(p => !pos[p.id]); if (unplaced.length && inst.points.length) w.push(`${unplaced.length} point(s) non positionné(s) sur un plan`);
    const dup = inst.circuits.map(c => c.lettre).filter((l, i, a) => l && a.indexOf(l) !== i); if (dup.length) w.push("Lettres de circuit en double : " + [...new Set(dup)].join(", "));
    if (!(inst.raccord || {}).reseau) w.push("Tension et nature du courant non renseignées (questionnaire de raccordement)");
    if (!(inst.cartouche || {}).auteur) w.push("Responsable de l'exécution des travaux non renseigné (nom, qualité, TVA)");
    return w;
  }

  function identRows(R) {
    const { inst, ix } = R; const r = inst.raccord || {}, t = r.terre || {}, cp = r.compteur || {}, pr = r.production || {};
    const prod = [pr.pv && pr.pv.kwc ? `PV ${nf(pr.pv.kwc)} kWc` + (pr.pv.onduleurKva ? `, onduleur ${nf(pr.pv.onduleurKva)} kVA` : "") : "", pr.batterie && pr.batterie.kwh ? `batterie ${nf(pr.batterie.kwh)} kWh` : "", pr.groupe ? "groupe électrogène" : ""].filter(Boolean).join(" ; ");
    return [
      ["Adresse", R.adresse], ["Propriétaire", R.proprio], ["Responsable de l'exécution", R.auteur.replace(/\n/g, " - ")],
      ["Gestionnaire de réseau (GRD)", r.grd], ["Tension et nature du courant", RESEAU[r.reseau] || ""], ["Branchement", r.calibre ? `disjoncteur ${nf(r.calibre)} A` : ""],
      ["Compteur", [cp.type, cp.tarif, cp.emplacement].filter(Boolean).join(" · ")], ["Schéma de liaison à la terre", t.schema || ""],
      ["Prise de terre", [t.type, (inst.mesures && inst.mesures.terreR != null ? inst.mesures.terreR : t.R) != null ? `${nf(inst.mesures && inst.mesures.terreR != null ? inst.mesures.terreR : t.R)} ohm` : "", t.dateMesure ? "mesurée le " + fd(t.dateMesure) : ""].filter(Boolean).join(" · ")],
      ["Icc présumé à l'origine", r.icc ? nf(r.icc) + " kA" : ""], ["Nature des travaux", TRAVAUX[r.travaux] || r.travaux || ""], ["Production / stockage", prod],
      ["Borne de recharge", r.borne && r.borne.kw ? `${nf(r.borne.kw)} kW, ${r.borne.phases || 1} phase(s)` : ""],
      ["Contenu", `${inst.tableaux.length} tableau(x) · ${inst.devices.length} appareil(s) · ${inst.circuits.length} circuit(s) · ${sum(inst.circuits.map(c => nbPoints(ix, c.id)))} point(s) · ${inst.locaux.length} local(aux)`]
    ].filter(x => x[1]);
  }

  async function coverDossier(doc, R) {
    doc.setPage(1); const g = geo(doc);
    R.pages[1] = { frame: true, title: "Dossier des schémas de l'installation électrique", sub: "page de garde et bordereau", fmt: "A4", visa: true };
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...C.muted);
    doc.text(P("Installation électrique domestique - RGIE Livre 1, section 3.1.2 (schémas, plans et documents)"), g.ax, g.ay + 3);
    doc.setFont("helvetica", "bold"); doc.setFontSize(16); doc.setTextColor(...C.ink);
    doc.text(fitText(doc, R.adresse, g.aw, 16, 10), g.ax, g.ay + 11);
    doc.setDrawColor(...C.line); doc.setLineWidth(0.3); doc.line(g.ax, g.ay + 14, g.ax + g.aw, g.ay + 14);
    const y = g.ay + 18, leftW = 128;
    doc.autoTable({ startY: y, body: identRows(R).map(r => r.map(P)), theme: "grid", margin: { left: g.ax }, tableWidth: leftW, pageBreak: "avoid",
      styles: { fontSize: 7.4, cellPadding: 1.1, textColor: C.ink, lineColor: C.line, lineWidth: 0.2, overflow: "linebreak" }, columnStyles: { 0: { cellWidth: 44, textColor: C.muted } } });
    const rx = g.ax + leftW + 8, rw = g.aw - leftW - 8;
    doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...C.plan); doc.text(P("Bordereau des feuilles"), rx, y - 1.5);
    const bord = R.sections.map(s => [s.from === s.to ? String(s.from) : `${s.from} à ${s.to}`, s.titre + (s.sub ? " - " + s.sub : ""), s.fmt]);
    doc.autoTable({ startY: y + 0.5, head: [["Feuille(s)", "Document", "Format"].map(P)], body: [["1", "Page de garde, identification, bordereau", "A4"], ...bord].map(r => r.map(P)), theme: "grid", margin: { left: rx }, tableWidth: rw, pageBreak: "avoid",
      styles: { fontSize: 7.2, cellPadding: 1, textColor: C.ink, lineColor: C.line, lineWidth: 0.2 }, headStyles: { fillColor: C.soft, textColor: C.ink, fontStyle: "bold" }, columnStyles: { 0: { cellWidth: 17 }, 2: { cellWidth: 13 } } });
    let yb = doc.lastAutoTable.finalY + 5;
    const warn = concordance(R.inst, R.ix);
    if (warn.length && yb < g.cy - 30) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...C.warn); doc.text(P("Contrôle de concordance avant remise"), rx, yb); yb += 3.8;
      doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(...C.ink);
      for (const w of warn.slice(0, 7)) { const ls = lines(doc, "- " + w, rw, 2); doc.text(ls, rx, yb); yb += ls.length * 3; }
      yb += 2;
    }
    // Signatures (3.1.2.1 a : signés et datés pour réception et approbation).
    const sh = 24, sy = g.cy - 4 - sh;
    if (sy > yb) {
      const sw2 = (rw - 4) / 2;
      [["Responsable de l'exécution des travaux", "nom, qualité, n° TVA"], ["Organisme agréé", "pour réception et approbation"]].forEach(([t, s], i) => {
        const x = rx + i * (sw2 + 4); doc.setDrawColor(...C.muted); doc.setLineWidth(0.2); doc.rect(x, sy, sw2, sh);
        doc.setFont("helvetica", "bold"); doc.setFontSize(7.2); doc.setTextColor(...C.ink); doc.text(P(t), x + 2, sy + 4);
        doc.setFont("helvetica", "normal"); doc.setFontSize(6.4); doc.setTextColor(...C.muted); doc.text(P(s), x + 2, sy + 7.3);
        doc.text("Date :", x + 2, sy + sh - 8); doc.text("Signature :", x + 2, sy + sh - 3);
      });
    }
    resetPen(doc);
  }

  async function buildSheets(doc, R) {
    R.s2p = R.raster ? null : await loadS2P();
    await sheetUni(doc, R);
    await sheetsPosition(doc, R);
    await sheetsTableaux(doc, R);
    await sheetCircuits(doc, R);
    await sheetLegende(doc, R);
  }

  function makeDoc(orientation) {
    if (host("newDoc")) return host("newDoc")(orientation);
    if (!window.jspdf) return null;
    return new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation, compress: true });
  }
  async function finish(doc, name, opts) {
    if (opts && opts.save === false) return doc;
    if (host("saveDoc")) await host("saveDoc")(doc, name);
    else { const Sx = hostS(); if (Sx && Sx.downloads) await Sx.downloads.save({ filename: name, data: doc.output("blob") }); }
    return doc;
  }
  const fileDate = () => todayIso();

  /* ================= API : dossier de schémas ================= */
  Elec.pdfDossier = async (inst = Elec.inst, opts = {}) => {
    inst = inst || Elec.blank();
    const doc = makeDoc("landscape"); if (!doc) return null;
    say("Préparation du dossier de schémas…", 2500);
    const R = ctxR(inst, opts); R.docTitle = "Dossier des schémas"; R.fresh = false;
    R.pages[1] = { frame: true };
    await buildSheets(doc, R);
    await coverDossier(doc, R);
    decorate(doc, R);
    R.stats = { pages: doc.getNumberOfPages(), raster: !!R.rastered || !R.s2p };
    Elec.lastReport = R.stats;
    return finish(doc, `schemas_electriques_${fileDate()}.pdf`, opts);
  };

  /* ================= API : rapport d'autocontrôle ================= */
  function headA(doc, R, kicker, title, sub) {
    const W = doc.internal.pageSize.getWidth();
    doc.setFillColor(...C.plan); doc.rect(0, 0, W, 4, "F"); doc.setFillColor(...C.acc); doc.rect(0, 4, 60, 1.2, "F");
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...C.muted); doc.text(P(kicker), 15, 14);
    doc.text(fitText(doc, R.adresse, 100, 8.5, 6.5), W - 15, 14, { align: "right" });
    doc.setFont("helvetica", "bold"); doc.setFontSize(17); doc.setTextColor(...C.ink); const tl = doc.splitTextToSize(P(title), 180); doc.text(tl, 15, 23);
    let y = 23 + tl.length * 7; if (sub) { doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...C.muted); doc.text(P(sub), 15, y); y += 6; }
    doc.setDrawColor(...C.line); doc.line(15, y, W - 15, y); return y + 6;
  }
  const ens = (doc, y, need) => { const H = doc.internal.pageSize.getHeight(); if (y + need > H - 16) { doc.addPage("a4", "portrait"); return 18; } return y; };
  function hA(doc, y, txt) { y = ens(doc, y, 16); doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.setTextColor(...C.plan); doc.text(P(txt), 15, y); return y + 5; }
  function pA(doc, y, txt, size = 9, color = C.ink) { doc.setFont("helvetica", "normal"); doc.setFontSize(size); doc.setTextColor(...color); for (const l of doc.splitTextToSize(P(txt), 180)) { y = ens(doc, y, 5); doc.text(l, 15, y); y += size * PT * 1.35; } return y + 2; }
  function tA(doc, y, head, body, o = {}) {
    if (!body.length) return y;
    y = ens(doc, y, 18);
    doc.autoTable(Object.assign({
      startY: y, head: head ? [head.map(P)] : undefined, body: body.map(r => r.map(c => (c && typeof c === "object") ? Object.assign({}, c, { content: P(c.content) }) : P(c))),
      theme: "grid", margin: { left: 15, right: 15, top: 16, bottom: 16 }, rowPageBreak: "avoid",
      styles: { font: "helvetica", fontSize: 8.4, cellPadding: 1.6, textColor: C.ink, lineColor: C.line, lineWidth: 0.2, overflow: "linebreak", valign: "top" },
      headStyles: { fillColor: C.soft, textColor: C.ink, fontStyle: "bold" }
    }, o));
    return doc.lastAutoTable.finalY + 6;
  }

  function synthese(inst, res) {
    const auto = (Elec.rules || []).filter(r => (r.kind || "auto") === "auto");
    const hit = new Set(res.map(r => r.ruleId));
    const open = res.filter(r => r.statut === "ouvert");
    return {
      verifiees: auto.length, conformes: auto.filter(r => !hit.has(r.id)).length,
      nc: open.filter(r => r.gravite === "nc").length, av: open.filter(r => r.gravite === "av").length,
      rec: open.filter(r => r.gravite === "rec").length, justifiees: res.filter(r => r.statut === "justifie").length
    };
  }

  function measureRows(inst, ix, chk) {
    const m = inst.mesures || {}, rows = [];
    const seuilOf = (champ, def) => { const it = chk.find(c => c.mesure && c.mesure.champ === champ && c.mesure.seuil != null && !isNaN(+c.mesure.seuil)); return it ? +it.mesure.seuil : def; };
    const st = (ok, txt) => ({ content: txt || (ok === true ? "Conforme" : ok === false ? "Non conforme" : "Non mesuré"), styles: { textColor: ok === true ? C.ok : ok === false ? C.bad : C.muted, fontStyle: ok === null ? "italic" : "bold" } });
    const tR = m.terreR != null && m.terreR !== "" ? +m.terreR : null, sT = seuilOf("terreR", 30);
    rows.push(["Résistance de dispersion de la prise de terre", tR != null ? nf(tR, 1) + " ohm" : "-", `<= ${sT} ohm (au-delà : exigences 4.2.4.3)`, tR == null ? st(null) : tR <= sT ? st(true) : st(null, "Au-delà de 30 ohm : 2 diff. haute sensibilité min. (à vérifier)")]);
    const ct = m.continuite || {};
    rows.push(["Continuité des conducteurs de protection et liaisons équipotentielles", ct.note || (ct.ok == null ? "-" : ct.ok ? "continuité vérifiée" : "défaut constaté"), "continuité assurée", st(ct.ok == null ? null : !!ct.ok)]);
    const sI = seuilOf("isolement", 0.5);
    for (const c of circuitsSorted(inst, ix)) {
      const v = (m.isolement || {})[c.id]; const val = v != null && v !== "" && !isNaN(+v) ? +v : null;
      rows.push([`Isolement circuit ${c.lettre}${c.nom ? " - " + c.nom : ""}`, val != null ? nf(val, 2) + " Mohm" : "-", `>= ${nf(sI)} Mohm sous 500 V CC (6.4.5.1)`, val == null ? st(null) : st(val >= sI)]);
    }
    for (const d of inst.devices.filter(x => ix.isDiff(x))) {
      const t = (m.diffs || {})[d.id] || {}; const idn = +d.idn || null;
      const parts = [t.test == null ? "" : t.test ? "bouton test : OK" : "bouton test : ne déclenche pas", t.ima != null && t.ima !== "" ? `déclenche à ${nf(t.ima)} mA` : "", t.tms != null && t.tms !== "" ? `en ${nf(t.tms)} ms` : ""].filter(Boolean);
      let ok = null;
      if (t.test === false) ok = false;
      else if (t.ima != null && t.ima !== "" && idn) ok = +t.ima >= idn * 0.5 && +t.ima <= idn && (t.tms == null || t.tms === "" || +t.tms <= 300);
      else if (t.test === true) ok = true;
      rows.push([`Différentiel ${d.repere || ""} ${idn ? idn + " mA" : ""} ${d.typeDiff ? "type " + d.typeDiff : ""}`.replace(/\s+/g, " ").trim(), parts.join(", ") || "-", idn ? `déclenchement entre ${nf(idn / 2)} et ${nf(idn)} mA ; <= 300 ms à IdN` : "test de déclenchement", st(ok)]);
    }
    return rows;
  }

  function checkState(inst, it) {
    const m = inst.mesures || {}, v = (m.visuels || {})[it.id];
    if (v === true || v === false) return v;
    if (it.kind === "mesure" && it.mesure && it.mesure.champ) {
      const x = m[it.mesure.champ];
      if (x === null || x === undefined || x === "") return null;
      if (typeof x === "object") { const vals = Object.values(x).filter(z => z !== null && z !== undefined && z !== ""); if (!vals.length) return null; if (x.ok === false) return false; return x.ok === true || vals.length ? true : null; }
      if (it.mesure.seuil != null && !isNaN(+x) && !isNaN(+it.mesure.seuil)) return it.mesure.champ === "isolement" ? +x >= +it.mesure.seuil : +x <= +it.mesure.seuil;
      return true;
    }
    return null;
  }

  function visiteTxt(inst) {
    let v = null;
    try { v = typeof Elec.prochaineVisite === "function" ? Elec.prochaineVisite(inst) : null; } catch (e) { v = { texte: "Calcul impossible : " + e.message }; }
    const rows = [];
    if (v) {
      if (typeof v === "string") rows.push(["Prochaine visite", /^\d{4}-\d\d-\d\d/.test(v) ? fd(v) : v]);
      else if (v instanceof Date) rows.push(["Prochaine visite", fd(v.toISOString().slice(0, 10))]);
      else if (typeof v === "object") {
        const d = v.date || v.echeance || v.prochaine || "";
        if (d) rows.push(["Prochaine visite", /^\d{4}-\d\d-\d\d/.test(d) ? fd(d) : String(d)]);
        const why = v.motif || v.raison || v.texte || v.msg || v.regle || v.ref || "";
        if (why) rows.push(["Motif", String(why) + (v.ref && why !== v.ref ? ` (${v.ref})` : "")]);
        if (v.type) rows.push(["Type de visite", String(v.type)]);
        if (!rows.length) rows.push(["Prochaine visite", JSON.stringify(v).slice(0, 200)]);
      }
    }
    const pv = inst.pv || {};
    if (!rows.length && pv.prochaineVisite) rows.push(["Prochaine visite (selon le dernier PV)", fd(pv.prochaineVisite)]);
    if (pv.date || pv.organisme || pv.resultat) rows.push(["Dernier procès-verbal", [pv.date && fd(pv.date), pv.organisme, pv.resultat].filter(Boolean).join(" · ")]);
    if (!rows.length) rows.push(["Prochaine visite", "Non déterminée (aucun procès-verbal de contrôle encodé)"]);
    return rows;
  }

  Elec.pdfAutocontrole = async (inst = Elec.inst, opts = {}) => {
    inst = inst || Elec.blank();
    const doc = makeDoc("portrait"); if (!doc) return null;
    say("Préparation du rapport d'autocontrôle…", 2500);
    const R = ctxR(inst, Object.assign({ mention: true }, opts)); R.mention = true; R.docTitle = "Annexe au rapport d'autocontrôle";
    const ix = R.ix;
    let res = [], chk = [];
    try { res = typeof Elec.analyze === "function" ? Elec.analyze(inst) : []; } catch (e) { console.warn("Elec.analyze", e); res = []; }
    try { chk = typeof Elec.checklist === "function" ? Elec.checklist(inst) : []; } catch (e) { console.warn("Elec.checklist", e); chk = []; }
    const syn = synthese(inst, res);
    const r = inst.raccord || {};

    // 1. Page de garde
    let y = headA(doc, R, "Installation électrique - autocontrôle préparatoire", "Rapport d'autocontrôle de l'installation électrique", `RGIE Livre 1 - version 07 · établi le ${fd(R.date)}`);
    const regs = {}; for (const t of inst.tableaux) { const k = t.regime || "nouveau"; regs[k] = (regs[k] || 0) + 1; }
    const regTxt = Object.entries(regs).map(([k, n]) => `${Elec.REGIMES[k] || k} : ${n} tableau(x)`).join("\n") || "-";
    const lastRev = (inst.validations || []).slice(-1)[0];
    y = tA(doc, y, null, [
      ...identRows(R).filter(x => x[0] !== "Contenu"),
      ["Régimes (partie 8)", regTxt],
      ["Version du RGIE", "Livre 1, version 07 (AR du 13/08/2026, MB du 15/09/2026, d'application au 1/11/2026)"],
      ["Date du rapport", fd(R.date)], ["Révision", lastRev ? `${lastRev.rev || ""} du ${fd(String(lastRev.date || "").slice(0, 10))}` : (R.version ? "version " + R.version : "-")],
      ["Contenu de l'installation", identRows(R).find(x => x[0] === "Contenu")[1]]
    ], { columnStyles: { 0: { cellWidth: 58, textColor: C.muted } } });
    y = ens(doc, y, 34);
    doc.setDrawColor(...C.acc); doc.setFillColor(253, 240, 233); doc.setLineWidth(0.4); doc.roundedRect(15, y, 180, 26, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...C.acc); doc.text(P("Portée de ce document"), 20, y + 6);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.4); doc.setTextColor(...C.ink);
    doc.text(doc.splitTextToSize(P("Ce rapport est établi par le propriétaire à partir des données encodées et de vérifications personnelles, pour préparer le contrôle de conformité (RGIE Livre 1, partie 6). Il ne vaut pas procès-verbal de contrôle de conformité : seul un organisme agréé peut constater la conformité de l'installation. Les résultats automatiques dépendent de l'exactitude du modèle encodé."), 170), 20, y + 11);
    y += 32;

    // 2. Synthèse
    doc.addPage("a4", "portrait"); y = 18;
    y = hA(doc, y, "1. Synthèse");
    const tiles = [["Règles vérifiées", syn.verifiees, C.plan], ["Règles sans constat", syn.conformes, C.ok], ["Non conformités ouvertes", syn.nc, C.bad], ["Points à vérifier", syn.av, C.warn], ["Justifiées", syn.justifiees, C.muted], ["Recommandations", syn.rec, C.plan]];
    const tw = 180 / 3 - 2.67;
    tiles.forEach(([l, v, col], i) => {
      const x = 15 + (i % 3) * (tw + 4), yy = y + Math.floor(i / 3) * 21;
      doc.setFillColor(...C.soft2); doc.setDrawColor(...C.line); doc.setLineWidth(0.2); doc.roundedRect(x, yy, tw, 18, 1.5, 1.5, "FD");
      doc.setFillColor(...col); doc.rect(x, yy + 2, 1.2, 14, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(17); doc.setTextColor(...col); doc.text(String(v), x + 5, yy + 9.6);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...C.muted); doc.text(P(l), x + 5, yy + 14.6);
    });
    y += 46;
    const avis = syn.nc ? `${syn.nc} non-conformité(s) reste(nt) ouverte(s) : à corriger ou à justifier avant de demander le contrôle.` : syn.av ? `Aucune non-conformité ouverte, mais ${syn.av} point(s) restent à vérifier (données manquantes ou conditions à confirmer).` : "Aucune non-conformité ni point à vérifier détecté par les règles automatiques. Les mesures et la checklist ci-dessous complètent l'autocontrôle ; seul l'organisme agréé constate la conformité.";
    y = pA(doc, y, avis, 9.2, syn.nc ? C.bad : syn.av ? C.warn : C.ok);
    const parts = {}; for (const x of res) { const k = x.partie || String(x.ref || "").split(".")[0] || "?"; const o = (parts[k] = parts[k] || { nc: 0, av: 0, rec: 0, j: 0 }); if (x.statut === "justifie") o.j++; else o[x.gravite] = (o[x.gravite] || 0) + 1; }
    const PNOM = { 1: "Généralités", 2: "Définitions", 3: "Caractéristiques générales", 4: "Protection pour assurer la sécurité", 5: "Choix et mise en oeuvre du matériel", 6: "Contrôles", 7: "Emplacements spéciaux", 8: "Installations existantes", 9: "Devoirs des personnes" };
    const pk = Object.keys(parts).sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
    if (pk.length) y = tA(doc, y + 2, ["Partie du Livre 1", "Non conformes", "À vérifier", "Recommandations", "Justifiés"], pk.map(k => [`${k}. ${PNOM[k] || ""}`, String(parts[k].nc || 0), String(parts[k].av || 0), String(parts[k].rec || 0), String(parts[k].j || 0)]), { columnStyles: { 1: { halign: "center", cellWidth: 26 }, 2: { halign: "center", cellWidth: 24 }, 3: { halign: "center", cellWidth: 30 }, 4: { halign: "center", cellWidth: 22 } } });
    const mrows = measureRows(inst, ix, chk);
    const mDone = mrows.filter(r => r[3].content !== "Non mesuré").length;
    const cDone = chk.filter(c => checkState(inst, c) !== null).length;
    y = tA(doc, y, null, [["Mesures saisies", `${mDone} / ${mrows.length}`], ["Points de contrôle manuels traités", `${cDone} / ${chk.length}`], ["Couverture du Livre 1 par le moteur", (() => { try { const s = Elec.coverageStats(); return `${s.traites} / ${s.total} articles applicables (${s.taux} %)`; } catch { return "-"; } })()]], { columnStyles: { 0: { cellWidth: 80, textColor: C.muted } } });

    // 3. Résultats détaillés
    y = hA(doc, y + 2, "2. Résultats détaillés des règles automatiques");
    if (!res.length) y = pA(doc, y, (Elec.rules || []).length ? "Aucun constat : toutes les règles automatiques applicables sont satisfaites par le modèle encodé." : "Moteur de règles non disponible ou aucune règle chargée.", 9, C.muted);
    else y = tA(doc, y, ["Gravité", "Réf.", "Objet", "Constat", "Statut"], res.map(x => [
      { content: Elec.GRAVITES ? Elec.GRAVITES[x.gravite] || x.gravite : x.gravite, styles: { textColor: GRAV_COL[x.gravite] || C.ink, fillColor: GRAV_BG[x.gravite] || [255, 255, 255], fontStyle: "bold" } },
      x.ref || "", objLabel(inst, ix, x.scope, x.objId),
      [x.titre && x.titre !== x.msg ? x.titre + " : " : "", x.msg || "", x.fix ? "\n-> " + x.fix : "", x.derogation ? `\n(dérogation ${x.derogation})` : ""].join(""),
      x.statut === "justifie" ? { content: "Justifié" + (x.justif ? " : " + x.justif : ""), styles: { textColor: C.muted } } : { content: "Ouvert", styles: { fontStyle: "bold" } }
    ]), { styles: { font: "helvetica", fontSize: 7.8, cellPadding: 1.4, textColor: C.ink, lineColor: C.line, lineWidth: 0.2, overflow: "linebreak", valign: "top" }, columnStyles: { 0: { cellWidth: 25 }, 1: { cellWidth: 16 }, 2: { cellWidth: 34 }, 4: { cellWidth: 28 } } });

    // 4. Mesures
    y = hA(doc, y + 2, "3. Mesures et essais (6.4.5)");
    y = tA(doc, y, ["Mesure", "Valeur relevée", "Seuil", "Résultat"], mrows, { columnStyles: { 0: { cellWidth: 62 }, 1: { cellWidth: 40 }, 2: { cellWidth: 46 } } });

    // 5. Checklist
    y = hA(doc, y + 2, "4. Points de contrôle manuels (checklist)");
    if (!chk.length) y = pA(doc, y, "Aucun point de contrôle manuel disponible.", 9, C.muted);
    else {
      const st = chk.map(c => checkState(inst, c));
      y = tA(doc, y, ["", "Réf.", "Point de contrôle", "Type", "Constat"], chk.map((c, i) => ["", c.ref || "", (c.titre || "") + (c.consigne && c.consigne !== c.titre ? "\n" + c.consigne : ""), c.kind === "mesure" ? "Mesure" : "Visuel", st[i] === true ? "Conforme" : st[i] === false ? "Non conforme" : "À faire"]), {
        columnStyles: { 0: { cellWidth: 8 }, 1: { cellWidth: 16 }, 3: { cellWidth: 16 }, 4: { cellWidth: 24 } },
        didParseCell: h => { if (h.section === "body" && h.column.index === 4) { const s = st[h.row.index]; h.cell.styles.textColor = s === true ? C.ok : s === false ? C.bad : C.muted; h.cell.styles.fontStyle = s === null ? "italic" : "bold"; } },
        didDrawCell: h => {
          if (h.section !== "body" || h.column.index !== 0) return;
          const s = st[h.row.index], x = h.cell.x + 2.2, yy = h.cell.y + 1.8, b = 3.4;
          doc.setDrawColor(...C.ink); doc.setLineWidth(0.25); doc.rect(x, yy, b, b);
          if (s === true) { doc.setDrawColor(...C.ok); doc.setLineWidth(0.5); doc.line(x + 0.7, yy + 1.8, x + 1.4, yy + 2.7); doc.line(x + 1.4, yy + 2.7, x + 2.9, yy + 0.6); }
          if (s === false) { doc.setDrawColor(...C.bad); doc.setLineWidth(0.5); doc.line(x + 0.7, yy + 0.7, x + 2.7, yy + 2.7); doc.line(x + 2.7, yy + 0.7, x + 0.7, yy + 2.7); }
        }
      });
    }

    // 6. Couverture
    y = hA(doc, y + 2, "5. Couverture du Livre 1 par l'autocontrôle");
    let cs = null; try { cs = Elec.coverageStats(); } catch { cs = null; }
    const cov = Array.isArray(Elec.coverage) ? Elec.coverage : [];
    if (cs && cs.total) {
      y = ens(doc, y, 14);
      doc.setFillColor(...C.soft); doc.rect(15, y, 180, 4, "F"); doc.setFillColor(...C.plan); doc.rect(15, y, 180 * Math.min(1, cs.taux / 100), 4, "F");
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.6); doc.setTextColor(...C.ink); doc.text(P(`${cs.traites} article(s) traité(s) sur ${cs.total} applicables (${cs.taux} %). Les articles non automatisables relèvent de la checklist ou de l'organisme agréé.`), 15, y + 9);
      y += 14;
      const by = {}; cov.forEach(c => { by[c.statut] = (by[c.statut] || 0) + 1; });
      const SL = { auto: "Contrôle automatique", mesure: "Mesure", visuel: "Contrôle visuel", info: "Information", na: "Non applicable (domestique)" };
      y = tA(doc, y, ["Type de traitement", "Articles"], Object.keys(SL).filter(k => by[k]).map(k => [SL[k], String(by[k])]), { columnStyles: { 1: { halign: "center", cellWidth: 30 } } });
      const todo = cov.filter(c => c.statut !== "na" && c.statut !== "info" && !(c.rules || []).length).sort((a, b) => String(a.article).localeCompare(String(b.article), "fr", { numeric: true }));
      if (todo.length) { y = pA(doc, y, `Articles applicables non encore traités par une règle (${todo.length}) :`, 9); y = tA(doc, y, ["Article", "Titre", "Partie", "Type prévu"], todo.map(c => [c.article, c.titre || "", String(c.partie || ""), SL[c.statut] || c.statut || ""]), { styles: { font: "helvetica", fontSize: 7.4, cellPadding: 1.1, textColor: C.ink, lineColor: C.line, lineWidth: 0.2, overflow: "linebreak" }, columnStyles: { 0: { cellWidth: 22 }, 2: { cellWidth: 14, halign: "center" }, 3: { cellWidth: 30 } } }); }
    } else y = pA(doc, y, "Matrice de couverture non disponible.", 9, C.muted);

    // 7. Prochaine visite et historique
    y = hA(doc, y + 2, "6. Visites de contrôle");
    y = tA(doc, y, null, visiteTxt(inst), { columnStyles: { 0: { cellWidth: 58, textColor: C.muted } } });
    try { if (typeof Elec.donneesRapport === "function") { const dr = Elec.donneesRapport(inst) || []; if (dr.length) { y = pA(doc, y, "Données reprises dans le rapport de l'organisme agréé (6.4.6.4) :", 9); y = tA(doc, y, ["Donnée", "Valeur", "Réf."], dr.map(r => [r[0], r[1] || "à compléter", r[2] || ""]), { columnStyles: { 0: { cellWidth: 70 }, 2: { cellWidth: 24 } } }); } } } catch (e) { console.warn("Elec.donneesRapport", e); }
    try { if (typeof Elec.documentsControle === "function") { const dc = Elec.documentsControle(inst) || []; if (dc.length) { y = pA(doc, y, "Documents à présenter lors du contrôle (9.1.2) :", 9); y = tA(doc, y, ["Réf.", "Document", "Disponible"], dc.map(d => [d.ref || "", d.texte + (d.note ? "\n" + d.note : ""), d.present === true ? "Oui" : d.present === false ? "Non" : "À vérifier"]), { columnStyles: { 0: { cellWidth: 18 }, 2: { cellWidth: 22 } } }); } } } catch (e) { console.warn("Elec.documentsControle", e); }
    if ((inst.validations || []).length) y = tA(doc, y, ["Date", "Révision", "Bilan"], inst.validations.slice(-12).map(v => [fd(String(v.date || "").slice(0, 10)), v.rev || "", typeof v.bilan === "string" ? v.bilan : v.bilan ? Object.entries(v.bilan).map(([k, n]) => `${k} : ${typeof n === "object" ? JSON.stringify(n) : n}`).join(", ") : ""]), { columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 28 } } });

    // Annexes : schémas (mêmes feuilles que le dossier).
    if (opts.annexes !== false && (inst.devices.length || inst.circuits.length || inst.points.length || inst.plans.length)) {
      y = hA(doc, y + 2, "Annexes");
      y = pA(doc, y, "Les feuilles suivantes (format paysage) reprennent le schéma unifilaire, les plans de position, les plans de tableau, la liste des circuits et la légende, telles que remises à l'organisme agréé.", 9, C.muted);
      await buildSheets(doc, R);
    }
    decorate(doc, R);
    R.stats = { pages: doc.getNumberOfPages(), resultats: res.length, checklist: chk.length, raster: !!R.rastered };
    Elec.lastReport = R.stats;
    return finish(doc, `autocontrole_electrique_${fileDate()}.pdf`, opts);
  };

  /* ================= Export SVG ================= */
  Elec.exportSvg = async (view, id, inst = Elec.inst) => {
    inst = inst || Elec.blank();
    let str = "", name = "";
    const o = { print: true, theme: "light", export: true };
    if (view === "uni") { str = Elec.svgUni(inst, o); name = "unifilaire"; }
    else if (view === "position" || view === "pos") { str = Elec.svgPosition(inst, id, o); const pl = (inst.plans || []).find(p => p.id === id); name = "plan_position_" + (pl ? (pl.niveau || pl.nom || "") : ""); }
    else if (view === "tableau" || view === "tab") { str = Elec.svgTableau(inst, id, o); const t = inst.tableaux.find(x => x.id === id); name = "tableau_" + (t ? (t.repere || t.nom || "") : ""); }
    else throw new Error("Vue inconnue : " + view);
    let svg = null;
    try { const d = new DOMParser().parseFromString(String(str || ""), "image/svg+xml"); if (!d.getElementsByTagName("parsererror").length) svg = d.documentElement; } catch { svg = null; }
    if (svg) {
      // Fichier autonome : palette claire déclarée, fonds de plan intégrés.
      const st = svg.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "style");
      st.textContent = "svg{" + LIGHT + "font-family:Helvetica,Arial,sans-serif}";
      svg.insertBefore(st, svg.firstChild);
      for (const im of Array.from(svg.querySelectorAll("image"))) {
        const href = im.getAttribute("href") || im.getAttributeNS("http://www.w3.org/1999/xlink", "href");
        if (!href || href.startsWith("data:")) continue;
        try { const b = await (await fetch(href)).blob(); const data = await new Promise((ok, ko) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = ko; fr.readAsDataURL(b); }); im.setAttribute("href", data); }
        catch (e) { console.warn("Elec.exportSvg : image non intégrée", e); }
      }
      if (!svg.getAttribute("xmlns")) svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      str = new XMLSerializer().serializeToString(svg);
    }
    str = '<?xml version="1.0" encoding="UTF-8"?>\n' + str;
    const file = (name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").replace(/_+$/, "") || "schema") + "_" + todayIso() + ".svg";
    const Sx = hostS();
    if (Sx && Sx.downloads) { try { await Sx.downloads.save({ filename: file, data: str }); say("SVG prêt"); } catch (e) { if (e && e.code !== "declined") say("Export SVG impossible.", 4000); } }
    else say("Téléchargement indisponible dans cet environnement.", 4000);
    return str;
  };

  /* ================= Étiquettes de tableau ================= */
  function modulesOf(d) {
    if (+d.modules > 0) return +d.modules;
    try { if (typeof Elec.devModules === "function") { const n = +Elec.devModules(d); if (n > 0) return n; } } catch { }
    try { const s = Elec.sym && Elec.sym(Elec.symFor ? Elec.symFor(d) : d.kind); if (s && +s.modules > 0) return +s.modules; } catch { }
    const p = +d.poles || 2;
    if (d.kind === "diff" || d.kind === "disjdiff") return p >= 4 ? 4 : 2;
    if (d.kind === "disj" || d.kind === "fusible") return p >= 3 ? p : 1;
    if (d.kind === "branchement") return p >= 4 ? 4 : 2;
    return Math.max(1, Math.min(p, 4));
  }
  const rangeLetters = ls => {
    if (ls.length <= 4) return ls.join(", ");
    return ls.slice(0, 3).join(", ") + " +" + (ls.length - 3);
  };

  Elec.labelsTableau = async (inst = Elec.inst, tabId, opts = {}) => {
    inst = inst || Elec.blank();
    const ix = Elec.idx(inst);
    const t = ix.tab(tabId) || inst.tableaux[0];
    const mm = +opts.moduleMm > 0 ? +opts.moduleMm : 18, LH = +opts.hauteur > 0 ? +opts.hauteur : 15;
    // Rangées : positions du plan de tableau (layout.js) ; à défaut, ordre de l'arbre des appareils.
    let lay = null;
    try { lay = t && typeof Elec.layoutTableau === "function" ? Elec.layoutTableau(inst, t.id) : null; } catch (e) { console.warn("Elec.layoutTableau", e); lay = null; }
    const mods = lay ? lay.modules : (+(t && t.modules) || 13);
    const land = mods * mm > 180 && mods * mm <= 267;
    const doc = makeDoc(land ? "landscape" : "portrait"); if (!doc) return null;
    const R = ctxR(inst, opts);
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    let y = headA(doc, R, "Installation électrique - étiquettes de tableau", "Étiquettes " + (t ? tabName(t) : "de tableau"), `Une étiquette par appareil · ${mm} mm par module · à découper selon les pointillés`);
    if (!t) { pA(doc, y, "Aucun tableau encodé.", 9, C.muted); return finish(doc, `etiquettes_tableau_${fileDate()}.pdf`, opts); }
    const rows = []; // [{titre, items:[{d|null, n}]}]
    if (lay) {
      for (let r = 0; r < lay.rows; r++) {
        const items = []; let sl = 0;
        const cells = lay.cells.filter(c => c.rangee === r).sort((a, b) => a.slot - b.slot);
        for (const c of cells) { while (sl < c.slot) { items.push({ d: null, n: 1 }); sl++; } items.push({ d: ix.dev(c.id), n: c.n }); sl = c.slot + c.n; }
        while (sl < lay.modules) { items.push({ d: null, n: 1 }); sl++; }
        if (cells.length) rows.push({ titre: `Rangée ${r + 1}`, items });
      }
      const over = (lay.overflow || []).map(id => ix.dev(id)).filter(d => d && d.kind !== "compteur");
      if (over.length) rows.push({ titre: "Hors rangées (origine, appareils non placés)", items: over.map(d => ({ d, n: modulesOf(d) })) });
    } else {
      const devs = ix.devicesOfTab(t.id).filter(d => d.kind !== "compteur");
      const tree = []; const seen = new Set(); const walk = d => { if (seen.has(d.id)) return; seen.add(d.id); tree.push(d); ix.childrenDev(d.id).filter(k => k.tableau === t.id).forEach(walk); };
      devs.filter(d => !d.parent || !devs.some(x => x.id === d.parent)).forEach(walk); devs.forEach(walk);
      rows.push({ titre: "Appareils du tableau", items: tree.map(d => ({ d, n: modulesOf(d) })) });
    }
    for (const row of rows) {
      y = ens(doc, y, LH + 10);
      doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...C.plan); doc.text(P(row.titre), 15, y); y += 2;
      let x = 15;
      for (const it of row.items) {
        const w = it.n * mm, d = it.d;
        if (x + w > W - 15 + 0.01) { x = 15; y += LH + 3; }
        if (y + LH > H - 16) { doc.addPage("a4", land ? "landscape" : "portrait"); y = 18; x = 15; }
        doc.setLineWidth(0.2); doc.setLineDashPattern([1, 0.8], 0);
        if (!d) { doc.setDrawColor(215, 220, 226); doc.rect(x, y, w, LH); doc.setLineDashPattern([], 0); x += w; continue; }
        doc.setDrawColor(150, 160, 170); doc.rect(x, y, w, LH); doc.setLineDashPattern([], 0);
        const direct = ix.circuitsOfDev(d.id), under = ix.circuitsUnder(d.id);
        const letters = (direct.length ? direct : under).map(c => c.lettre).sort(letterCmp);
        const circ = direct.length ? rangeLetters(letters) : under.length ? "circ. " + rangeLetters(letters) : "";
        const des = d.label || (direct.length ? direct.map(c => c.nom).filter(Boolean).join(" / ") : "") || KIND[d.kind] || "";
        const car = [d.In ? (d.courbe || "") + nf(d.In) + " A" : "", d.idn ? nf(d.idn) + " mA" : ""].filter(Boolean).join(" ");
        const pad = 1.1, iw = w - 2 * pad;
        let cw = 0;
        if (circ) { doc.setFont("helvetica", "bold"); const cs2 = fitText(doc, circ, iw * 0.6, w < 20 ? 9 : 11, 5.5); cw = doc.getTextWidth(cs2); doc.setTextColor(...C.acc); doc.text(cs2, x + w - pad, y + 4.4, { align: "right" }); }
        doc.setFont("helvetica", "bold"); doc.setTextColor(...C.ink); doc.text(fitText(doc, d.repere || "", Math.max(4, iw - cw - 1), 7, 4.5), x + pad, y + 4.2);
        doc.setFont("helvetica", "normal"); let fs = w < 20 ? 5.4 : 6.4; doc.setFontSize(fs);
        while (doc.splitTextToSize(P(des), iw).length > 3 && fs > 4.4) { fs -= 0.3; doc.setFontSize(fs); }
        doc.setTextColor(...C.ink); doc.text(lines(doc, des, iw, 3), x + pad, y + 7.4);
        if (car) { doc.setFontSize(4.8); doc.setTextColor(...C.muted); doc.text(fitText(doc, car, iw, 4.8, 4), x + w - pad, y + LH - 1, { align: "right" }); }
        x += w;
      }
      y += LH + 8;
    }
    resetPen(doc);
    return finish(doc, `etiquettes_${(t.repere || t.nom || "tableau").replace(/[^\w-]+/g, "_")}_${fileDate()}.pdf`, opts);
  };

  // Accès interne (tests) : préparation des SVG.
  Elec._report = { prepareSvg, loadS2P, objLabel, synthese, measureRows, ctxR };
})();
