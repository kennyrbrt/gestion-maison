/* Module Électricité — mise en page et rendu SVG des trois vues (unifilaire, plan de position, plan de tableau).
   Pur : aucun accès au DOM. Les chaînes SVG produites sont autonomes (viewBox, couleurs explicites, police Helvetica,
   sans <style> ni <use>) et servent telles quelles à l'éditeur et au PDF (svg2pdf). Voir CONTRACT.md. */
(function () {
  const Elec = window.Elec;
  const X = s => (typeof esc === "function" ? esc(s) : String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const n1 = v => { v = +v; return Number.isFinite(v) ? Math.round(v * 10) / 10 : 0; };
  const n3 = v => { v = +v; return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0; };
  const has = v => v !== null && v !== undefined && v !== "" && !(typeof v === "number" && !Number.isFinite(v));
  const dec = v => String(v).replace(".", ",");
  const clipT = (s, n) => { s = String(s ?? ""); return s.length > n ? s.slice(0, Math.max(1, n - 1)) + "…" : s; };
  const natural = (a, b) => String(a).length - String(b).length || String(a).localeCompare(String(b), "fr");

  const FONT = "Helvetica, Arial, sans-serif";
  const C = { ink: "#1d2733", muted: "#5a6775", line: "#9aa6b2", light: "#d3dae1", paper: "#ffffff", frame: "#1e4a72", bad: "#bf3328", warn: "#a86f00", sel: "#d9531a", old: "#8a5a00", fill: "#f4f6f8" };
  const GCOL = { nc: C.bad, av: C.warn, rec: "#2c6e9e" };

  Elec.KIND_NAMES = Elec.KIND_NAMES || {
    branchement: "Disjoncteur de branchement", compteur: "Compteur", sectionneur: "Sectionneur", disj: "Disjoncteur", diff: "Différentiel",
    disjdiff: "Disjoncteur différentiel", fusible: "Fusible", parafoudre: "Parafoudre", contacteur: "Contacteur", telerupteur: "Télérupteur",
    relais: "Relais", minuterie: "Minuterie", interrupteur: "Interrupteur-sectionneur", onduleur: "Onduleur", batterie: "Batterie", borne: "Borne de recharge", autre: "Autre appareil"
  };
  const SHORT = { branchement: "QB", compteur: "kWh", sectionneur: "S", disj: "Q", diff: "ΔI", disjdiff: "QΔ", fusible: "F", parafoudre: "SPD", contacteur: "KM", telerupteur: "TL", relais: "K", minuterie: "MIN", interrupteur: "I", onduleur: "~/=", batterie: "BAT", borne: "VE", autre: "?" };
  const USAGE = { eclairage: "éclairage", prises: "prises", mixte: "mixte", dedie: "dédié", tableau: "tableau", production: "production", autre: "" };

  /* ---------- Symboles (avec repli si symbols.js absent) ---------- */
  const symDef = id => { try { return (Elec.sym && id && Elec.sym(id)) || null; } catch (e) { return null; } };
  const symIdOf = o => { let s = null; try { s = Elec.symFor ? Elec.symFor(o) : null; } catch (e) { s = null; } return s || o.kind || "autre"; };
  Elec.symIdOf = symIdOf;
  const symName = id => { const s = symDef(id); return (s && s.nom) || Elec.KIND_NAMES[id] || id; };
  // Nom court (sans précisions entre parenthèses) pour les libellés et légendes.
  const shortName = id => symName(id).split(/\s[(«]|,\s/)[0].replace(/^Socle de prise de courant$/, "Prise de courant").replace(/^Socle pour plusieurs prises de courant$/, "Prise multiple").trim();
  Elec.symShortName = shortName;
  // Symbole centré en 0,0 et inscrit dans une boîte bw×bh.
  function symMarkup(id, bw, bh, o) {
    const s = symDef(id);
    if (s && typeof s.svg === "function") {
      let inner = null; try { inner = s.svg(o); } catch (e) { inner = null; }
      if (inner && typeof inner === "string" && !/NaN|undefined/.test(inner)) {
        const sc = Math.min(2, bw / (+s.w || bw), bh / (+s.h || bh));
        return `<g transform="scale(${n3(sc)})">${inner}</g>`;
      }
    }
    const lab = clipT(o.short || SHORT[id] || String(id || "?").slice(0, 4).toUpperCase(), 5);
    const fs = Math.max(6, Math.min(bh * 0.42, bw / Math.max(2, lab.length) * 1.5));
    return `<rect x="${n1(-bw / 2)}" y="${n1(-bh / 2)}" width="${n1(bw)}" height="${n1(bh)}" rx="2" fill="${o.fill || C.paper}" stroke="${o.stroke || C.ink}" stroke-width="1.3"/>` +
      `<text x="0" y="${n1(fs * 0.36)}" text-anchor="middle" font-family="${FONT}" font-size="${n1(fs)}" fill="${o.stroke || C.ink}">${X(lab)}</text>`;
  }
  Elec.symMarkup = symMarkup;
  function portIn(id) { const s = symDef(id); const p = s && (s.ports || []).find(q => q.role === "in"); return p ? { x: +p.x || 0, y: +p.y || 0 } : { x: -12, y: 0 }; }
  Elec.portIn = portIn;

  const txt = (x, y, s, o = {}) => `<text x="${n1(x)}" y="${n1(y)}" font-family="${FONT}" font-size="${o.fs || 10}"${o.bold ? ' font-weight="bold"' : ""}${o.italic ? ' font-style="italic"' : ""}${o.anchor ? ` text-anchor="${o.anchor}"` : ""} fill="${o.fill || C.ink}">${X(s)}</text>`;
  const line = (pts, o = {}) => `<polyline points="${pts.map(p => n1(p[0]) + "," + n1(p[1])).join(" ")}" fill="none" stroke="${o.stroke || C.ink}" stroke-width="${o.w || 1.2}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ""}/>`;
  const rect = (x, y, w, h, o = {}) => `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(Math.max(0, w))}" height="${n1(Math.max(0, h))}"${o.rx ? ` rx="${o.rx}"` : ""} fill="${o.fill || "none"}"${o.fo !== undefined ? ` fill-opacity="${o.fo}"` : ""} stroke="${o.stroke || "none"}" stroke-width="${o.w || 1}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ""}/>`;

  // Surbrillance (alertes) : opts.highlight = tableau/Set d'ids (→ non conforme) ou objet {id: "nc"|"av"|"rec"}.
  function hlMap(h) {
    const m = new Map(); if (!h) return m;
    if (h instanceof Map) return h;
    if (Array.isArray(h) || h instanceof Set) { for (const id of h) m.set(id, "nc"); return m; }
    for (const k in h) m.set(k, h[k] || "nc");
    return m;
  }
  const selSet = s => new Set(!s ? [] : typeof s === "string" ? [s] : Array.from(s));
  function decor(id, b, hl, sel) {
    let out = "";
    const g = hl.get(id);
    if (g) out += rect(b.x0 - 3, b.y0 - 3, b.x1 - b.x0 + 6, b.y1 - b.y0 + 6, { rx: 5, fill: GCOL[g] || C.bad, fo: 0.08, stroke: GCOL[g] || C.bad, w: 1.8 });
    if (sel.has(id)) out += rect(b.x0 - 6, b.y0 - 6, b.x1 - b.x0 + 12, b.y1 - b.y0 + 12, { rx: 6, stroke: C.sel, w: 1.6, dash: "5 3" });
    return out;
  }

  function devLines(d) {
    const L = [];
    const In = has(d.In) ? d.In + " A" : "— A";
    const P = has(d.poles) ? " " + (Elec.polesText ? Elec.polesText(d.poles) : d.poles + "P") : "";
    switch (d.kind) {
      case "disj": L.push((d.courbe || "") + In + P); if (has(d.pdc)) L.push(dec(d.pdc) + " kA"); break;
      case "diff": L.push(In + P); L.push((has(d.idn) ? d.idn + " mA" : "— mA") + (d.typeDiff ? " type " + d.typeDiff : "") + (d.selectif ? " S" : "")); break;
      case "disjdiff": L.push((d.courbe || "") + In + P + (has(d.pdc) ? " " + dec(d.pdc) + " kA" : "")); L.push((has(d.idn) ? d.idn + " mA" : "— mA") + (d.typeDiff ? " type " + d.typeDiff : "") + (d.selectif ? " S" : "")); break;
      case "fusible": L.push(In + (d.courbe ? " " + d.courbe : " gG")); break;
      case "branchement": L.push(In + P); break;
      default: if (has(d.In)) L.push(In + P);
    }
    return L;
  }
  Elec.devText = d => devLines(d).join(" · ");
  const cableText = cb => { if (!cb) return ""; const s = [cb.type || "", (cb.cond || "") + (has(cb.section) ? dec(cb.section) : "")].filter(Boolean).join(" "); return s + (has(cb.section) ? " mm²" : ""); };
  Elec.cableText = cableText;

  /* ======================================================================
     Unifilaire — mise en page déterministe (RGIE Livre 1, 3.1.2.2 a)
     ====================================================================== */
  const U = Elec.UNI = { M: 30, ORIGW: 200, COL: 160, ROWH: 118, DEVW: 30, DEVH: 40, CIRC: 122, P0: 50, PITCH: 44, PTW: 26, CARTW: 400, CARTH: 104 };

  Elec.layoutUni = inst => {
    const ix = Elec.idx(inst);
    const tabs = inst.tableaux || [];
    const tabOrder = new Map(tabs.map((t, i) => [t.id, i]));
    const devOrder = new Map((inst.devices || []).map((d, i) => [d.id, i]));
    const byDev = (a, b) => (tabOrder.get(a.tableau) ?? 999) - (tabOrder.get(b.tableau) ?? 999) || devOrder.get(a.id) - devOrder.get(b.id);
    const fedByCirc = new Map(); // tableauId -> circuit
    for (const c of inst.circuits || []) if (c.alimenteTableau && ix.tab(c.alimenteTableau) && !fedByCirc.has(c.alimenteTableau)) fedByCirc.set(c.alimenteTableau, c);
    const tabRoots = tid => (inst.devices || []).filter(d => d.tableau === tid && (!d.parent || !ix.dev(d.parent))).sort(byDev);
    const seen = new Set();

    // Arbre : appareil → [appareils aval (+ tableaux alimentés), circuits] ; circuit → [appareils de tête du tableau alimenté].
    function devNode(d) {
      if (seen.has(d.id)) return null; seen.add(d.id);
      const node = { type: "device", id: d.id, obj: d, tab: d.tableau, kids: [] };
      const kd = ix.childrenDev(d.id).slice().sort(byDev);
      for (const t of tabs) if (t.alimentePar === d.id && !fedByCirc.has(t.id)) kd.push(...tabRoots(t.id).filter(x => !kd.includes(x)));
      for (const k of kd) { const n = devNode(k); if (n) node.kids.push(n); }
      const cs = ix.circuitsOfDev(d.id).slice().sort((a, b) => natural(a.lettre, b.lettre));
      for (const c of cs) { const n = circNode(c); if (n) node.kids.push(n); }
      return node;
    }
    function circNode(c) {
      if (seen.has(c.id)) return null; seen.add(c.id);
      const node = { type: "circuit", id: c.id, obj: c, kids: [] };
      if (c.alimenteTableau && fedByCirc.get(c.alimenteTableau) === c) for (const r of tabRoots(c.alimenteTableau)) { const n = devNode(r); if (n) node.kids.push(n); }
      return node;
    }
    const fedTab = t => fedByCirc.has(t.id) || (t.alimentePar && ix.dev(t.alimentePar));
    const roots = [];
    for (const d of (inst.devices || []).slice().sort(byDev)) {
      if (d.parent && ix.dev(d.parent)) continue;
      const t = ix.tab(d.tableau); if (t && fedTab(t)) continue;
      const n = devNode(d); if (n) roots.push(n);
    }
    // Appareils restants (cycles) et circuits orphelins.
    for (const d of inst.devices || []) if (!seen.has(d.id)) { const n = devNode(d); if (n) roots.push(n); }
    const orphanCirc = (inst.circuits || []).filter(c => !seen.has(c.id)).sort((a, b) => natural(a.lettre, b.lettre)).map(circNode).filter(Boolean);
    const knownC = new Set((inst.circuits || []).map(c => c.id));
    const orphanPts = (inst.points || []).filter(p => !knownC.has(p.circuit));

    // Colonnes : une par feuille, dans l'ordre de parcours.
    let col = 0;
    const assign = n => { if (!n.kids.length) { n.c0 = n.c1 = col++; return; } n.kids.forEach(assign); n.c0 = n.kids[0].c0; n.c1 = n.kids[n.kids.length - 1].c1; if (n.type === "circuit" && n.kids.length) n.c0 = Math.min(n.c0, n.kids[0].c0); };
    roots.forEach(assign);
    const orphanStart = col; orphanCirc.forEach(assign);
    const orphanPtCol = orphanPts.length ? col++ : -1;
    const ncol = Math.max(1, col);
    const X0 = U.M + U.ORIGW + 24;
    const colX = c => X0 + c * U.COL;

    const items = [], wires = [], frames = [], cols = [];
    const auto = new Map();
    const put = (it) => { items.push(it); auto.set(it.id, it); return it; };
    const Y0 = U.M + 150;

    // Place un segment (appareils d'un même tableau reliés entre eux) à partir de la cote base.
    function placeSeg(segRoots, base) {
      const tab = segRoots[0].tab;
      const segDevs = [];
      const rel = new Map();
      const later = []; // [noeud, parentNode] à placer dans un autre segment
      const walk = (n, r) => { rel.set(n, r); segDevs.push(n); for (const k of n.kids) if (k.type === "device") { if (k.tab === tab) walk(k, r + 1); else later.push([k, n]); } };
      segRoots.forEach(n => walk(n, 0));
      const segMax = Math.max(0, ...rel.values());
      for (const n of segDevs) {
        const leaf = !n.kids.some(k => k.type === "device" && k.tab === tab);
        const row = leaf ? segMax : rel.get(n);
        put({ id: n.id, type: "device", x: colX(n.c0), y: base + row * U.ROWH, tab, c0: n.c0, c1: n.c1, seg: frames.length });
      }
      const segBottom = base + segMax * U.ROWH;
      const fr = { tab, segRoot: segRoots[0].id, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
      for (const n of segDevs) { const it = auto.get(n.id); fr.x0 = Math.min(fr.x0, it.x - 24); fr.x1 = Math.max(fr.x1, it.x + U.COL - 22); fr.y0 = Math.min(fr.y0, it.y - 58); fr.y1 = Math.max(fr.y1, it.y + U.DEVH / 2 + 22); }
      frames.push(fr);
      let bottom = fr.y1;
      const hy = segBottom + U.CIRC;
      for (const n of segDevs) for (const k of n.kids) if (k.type === "circuit") bottom = Math.max(bottom, placeCirc(k, hy));
      for (const [k] of later) bottom = Math.max(bottom, placeSeg([k], Math.max(bottom, segBottom) + U.ROWH + 40));
      return bottom;
    }
    function placeCirc(n, hy) {
      const x = colX(n.c0);
      put({ id: n.id, type: "circuit", x, y: hy, c0: n.c0 });
      const pts = ix.pointsOf(n.id);
      let y = hy, bottom = hy + 40;
      pts.forEach((p, i) => { y = hy + U.P0 + i * U.PITCH; put({ id: p.id, type: "point", x, y, circuit: n.id }); bottom = y + 26; });
      cols.push({ circuit: n.id, x, y0: hy - 20, y1: Math.max(hy + U.P0 + pts.length * U.PITCH, hy + 60) });
      if (n.kids.length) {
        const groups = new Map(); for (const k of n.kids) { const g = groups.get(k.tab) || []; g.push(k); groups.set(k.tab, g); }
        for (const g of groups.values()) bottom = Math.max(bottom, placeSeg(g, bottom + 110));
      }
      return bottom;
    }

    let bottom = Y0;
    const rootGroups = [];
    for (const r of roots) { const g = rootGroups.find(x => x[0].tab === r.tab && x[x.length - 1].c1 === r.c0 - 1); if (g) g.push(r); else rootGroups.push([r]); }
    for (const g of rootGroups) bottom = Math.max(bottom, placeSeg(g, Y0));
    const orphanHy = Y0 + U.CIRC + (frames.length ? Math.max(...frames.filter(f => f.y0 < Y0).map(f => f.y1 - 22 - U.DEVH / 2 - Y0), 0) : 0);
    for (const n of orphanCirc) bottom = Math.max(bottom, placeCirc(n, orphanHy));
    if (orphanPtCol >= 0) {
      const x = colX(orphanPtCol);
      put({ id: "_orphans", type: "orphans", x, y: orphanHy });
      orphanPts.forEach((p, i) => { const y = orphanHy + U.P0 + i * U.PITCH; put({ id: p.id, type: "point", x, y, circuit: null }); bottom = Math.max(bottom, y + 26); });
    }

    // Positions manuelles (priment si vues.uni.manuel) ; les points suivent leur circuit déplacé.
    const vu = (inst.vues && inst.vues.uni) || {};
    if (vu.manuel && vu.pos) {
      const delta = new Map();
      for (const it of items) { const p = vu.pos[it.id]; if (p && Number.isFinite(+p.x) && Number.isFinite(+p.y)) { delta.set(it.id, [p.x - it.x, p.y - it.y]); it.x = +p.x; it.y = +p.y; it.manual = true; } }
      for (const it of items) if (it.type === "point" && !it.manual && delta.has(it.circuit)) { const [dx, dy] = delta.get(it.circuit); it.x += dx; it.y += dy; }
      for (const c of cols) { const ci = auto.get(c.circuit); const ps = items.filter(i => i.type === "point" && i.circuit === c.circuit); c.x = ci.x; c.y0 = ci.y - 20; c.y1 = Math.max(ci.y + 60, ...ps.map(p => p.y + U.PITCH / 2)); }
      for (const f of frames) {
        const fi = frames.indexOf(f), ds = items.filter(i => i.type === "device" && i.seg === fi);
        if (!ds.length) continue;
        f.x0 = Math.min(...ds.map(i => i.x - 24)); f.x1 = Math.max(...ds.map(i => i.x + U.COL - 22)); f.y0 = Math.min(...ds.map(i => i.y - 58)); f.y1 = Math.max(...ds.map(i => i.y + U.DEVH / 2 + 22));
      }
    }

    // Boîtes englobantes (sélection, alertes, éditeur).
    for (const it of items) {
      if (it.type === "device") Object.assign(it, { x0: it.x - 18, y0: it.y - U.DEVH / 2 - 26, x1: it.x + U.COL - 30, y1: it.y + U.DEVH / 2 + 4 });
      else if (it.type === "circuit") Object.assign(it, { x0: it.x - 16, y0: it.y - 16, x1: it.x + U.COL - 30, y1: it.y + 22 });
      else if (it.type === "point") Object.assign(it, { x0: it.x + 2, y0: it.y - 17, x1: it.x + U.COL - 30, y1: it.y + 17 });
      else Object.assign(it, { x0: it.x - 16, y0: it.y - 16, x1: it.x + U.COL - 30, y1: it.y + 22 });
    }

    // Fils.
    const get = id => auto.get(id);
    const devBot = it => it.y + U.DEVH / 2, devTop = it => it.y - U.DEVH / 2;
    const addTree = n => {
      const a = get(n.id); if (!a) return;
      for (const k of n.kids) {
        const b = get(k.id); if (!b) continue;
        if (n.type === "device") {
          const top = b.type === "device" ? devTop(b) : b.y - 13;
          const bus = devBot(a) + 16;
          wires.push({ from: n.id, to: k.id, pts: b.x === a.x ? [[a.x, devBot(a)], [b.x, top]] : [[a.x, devBot(a)], [a.x, bus], [b.x, bus], [b.x, top]] });
        } else {
          const ps = items.filter(i => i.type === "point" && i.circuit === n.id);
          const from = ps.length ? Math.max(...ps.map(p => p.y)) : a.y + 13;
          const top = devTop(b), mid = top - 30;
          wires.push({ from: n.id, to: k.id, pts: b.x === a.x ? [[a.x, from], [b.x, top]] : [[a.x, from], [a.x, mid], [b.x, mid], [b.x, top]] });
        }
        addTree(k);
      }
    };
    roots.forEach(addTree); orphanCirc.forEach(addTree);
    for (const c of cols) {
      const a = get(c.circuit); const ps = items.filter(i => i.type === "point" && i.circuit === c.circuit);
      if (!ps.length) continue;
      const yEnd = Math.max(...ps.map(p => p.y));
      wires.push({ from: c.circuit, to: null, kind: "colonne", pts: [[a.x, a.y + 13], [a.x, yEnd]] });
      for (const p of ps) wires.push({ from: c.circuit, to: p.id, kind: "derivation", pts: [[a.x, p.y], [p.x + 22, p.y]] });
    }

    // Origine : alimentation réseau → (compteur) → appareils de tête.
    const rootItems = roots.map(r => get(r.id)).filter(Boolean);
    const firstX = rootItems.length ? Math.min(...rootItems.map(i => i.x)) : X0;
    const hasMeter = (inst.devices || []).some(d => d.kind === "compteur");
    const origin = { x: firstX, yNet: U.M + 14, yMeter: hasMeter ? null : U.M + 64, yBus: Y0 - U.DEVH / 2 - 34, meter: !hasMeter };
    for (const r of rootItems) {
      const pts = [[r.x, origin.yBus], [r.x, r.y - U.DEVH / 2]];
      wires.push({ from: "_origin", to: r.id, pts });
    }
    if (rootItems.length > 1) wires.push({ from: "_origin", to: null, pts: [[firstX, origin.yBus], [Math.max(...rootItems.map(i => i.x)), origin.yBus]] });

    const contentW = colX(ncol) + U.M - 30;
    const W = Math.max(contentW, U.M * 2 + U.ORIGW + U.CARTW + 260);
    let maxY = bottom;
    for (const it of items) maxY = Math.max(maxY, it.y1 || it.y);
    for (const f of frames) maxY = Math.max(maxY, f.y1);
    maxY = Math.max(maxY, U.M + 300);
    const legendY = maxY + 36;
    const legend = legendIds(inst);
    const legendCols = Math.max(1, Math.floor((W - U.CARTW - U.M * 3) / 230));
    const legendH = legend.length ? 26 + Math.ceil(legend.length / legendCols) * 24 : 0;
    const H = legendY + Math.max(U.CARTH, legendH) + U.M;
    return { w: Math.round(W), h: Math.round(H), items, wires, frames, cols, origin, ncol, X0, legend: { y: legendY, ids: legend, cols: legendCols }, cart: { x: W - U.M - U.CARTW, y: legendY } };
  };

  function legendIds(inst) {
    const s = new Set();
    for (const d of inst.devices || []) s.add(symIdOf(d));
    for (const p of inst.points || []) s.add(symIdOf(p));
    return Array.from(s).sort((a, b) => shortName(a).localeCompare(shortName(b), "fr"));
  }

  function cartouche(inst, x, y, w, h, title, opts) {
    const ct = inst.cartouche || {};
    const date = opts.date || String(inst.maj || "").slice(0, 10);
    const fd = date && /^\d{4}-\d\d-\d\d$/.test(date) ? date.split("-").reverse().join("/") : date;
    let s = rect(x, y, w, h, { fill: C.paper, stroke: C.ink, w: 1.2 });
    s += rect(x, y, w, 26, { fill: C.frame, stroke: C.ink, w: 1.2 });
    s += txt(x + 10, y + 17, title, { fs: 12, bold: true, fill: "#ffffff" });
    s += txt(x + w - 10, y + 17, "RGIE Livre 1 — v" + (inst.rgie || "07"), { fs: 9, anchor: "end", fill: "#ffffff" });
    const rows = [["Adresse", inst.adresse || "—"], ["Date", fd || "—"], ["Auteur", ct.auteur || "—"], ["Version", ct.version || "—"]];
    const cw = w / 2;
    rows.forEach((r, i) => {
      const cx = i === 0 ? x : x + (i % 2 ? 0 : cw), cy = i === 0 ? y + 26 : y + 26 + 26 * Math.ceil(i / 2);
      const ww = i === 0 ? w : cw;
      s += rect(cx, cy, ww, 26, { stroke: C.light, w: 0.8 });
      s += txt(cx + 8, cy + 10, r[0].toUpperCase(), { fs: 6.5, fill: C.muted });
      s += txt(cx + 8, cy + 21, clipT(r[1], i === 0 ? 64 : 30), { fs: 9.5 });
    });
    if (opts.sheet) s += txt(x + w - 8, y + h - 4, opts.sheet, { fs: 7, anchor: "end", fill: C.muted });
    return s;
  }

  function legendBlock(ids, x, y, colsN, fs) {
    if (!ids.length) return "";
    let s = txt(x, y + 12, "LÉGENDE", { fs: 9, bold: true, fill: C.muted });
    ids.forEach((id, i) => {
      const cx = x + (i % colsN) * 230, cy = y + 26 + Math.floor(i / colsN) * 24 + 10;
      s += `<g transform="translate(${n1(cx + 11)},${n1(cy)})">${symMarkup(id, 20, 18, { stroke: C.ink, fill: C.paper, vue: (symDef(id) && symDef(id).vues && !symDef(id).vues.includes("uni")) ? "pos" : "uni", poles: 2 })}</g>`;
      s += txt(cx + 28, cy + 3.5, clipT(shortName(id), 34), { fs: fs || 9 });
    });
    return s;
  }

  const svgOpen = (w, h, extra) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.round(w)} ${Math.round(h)}" width="${Math.round(w)}" height="${Math.round(h)}" font-family="${FONT}"${extra || ""}>`;

  Elec.svgUni = (inst, opts = {}) => {
    const L = Elec.layoutUni(inst);
    const ix = Elec.idx(inst);
    const hl = hlMap(opts.highlight), sel = selSet(opts.selected);
    const R = inst.raccord || {};
    const reg = o => Elec.regimeOf(inst, o);
    let s = svgOpen(L.w, L.h);
    s += rect(0, 0, L.w, L.h, { fill: C.paper });
    // Cadres des tableaux (pointillés) — dessous.
    for (const f of L.frames) {
      const t = ix.tab(f.tab);
      s += `<g data-id="${X(f.tab)}" data-type="tableau">`;
      s += rect(f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0, { stroke: C.frame, w: 1.1, dash: "7 4", rx: 3 });
      const name = t ? (t.nom || "Tableau") + (t.repere ? "  " + t.repere : "") : "Tableau non défini";
      const lw = Math.min(f.x1 - f.x0 - 8, name.length * 6.2 + 16);
      s += rect(f.x1 - lw - 4, f.y0 - 8, lw, 16, { fill: C.paper });
      s += txt(f.x1 - 10, f.y0 + 4, clipT(name, Math.floor((lw - 12) / 6.2)), { fs: 10, bold: true, anchor: "end", fill: C.frame });
      if (t && t.regime === "ancien") s += txt(f.x1 - 10, f.y1 - 6, "partie ancienne (avant le 1/10/1981)", { fs: 8.5, italic: true, anchor: "end", fill: C.old });
      else if (t && t.regime === "ancienRGIE") s += txt(f.x1 - 10, f.y1 - 6, "partie ancien RGIE", { fs: 8.5, italic: true, anchor: "end", fill: C.old });
      if (opts.interactive) s += rect(f.x1 - lw - 4, f.y0 - 8, lw, 16, { fill: "#ffffff", fo: 0 });
      s += decor(f.tab, { x0: f.x1 - lw - 4, y0: f.y0 - 8, x1: f.x1 - 4, y1: f.y0 + 8 }, hl, sel);
      s += `</g>`;
    }
    // Fils.
    for (const w of L.wires) s += line(w.pts, { w: w.kind === "derivation" ? 1 : 1.3 });
    // Origine.
    const o = L.origin;
    let og = "";
    og += txt(U.M, U.M + 10, "ORIGINE DE L'INSTALLATION", { fs: 9, bold: true, fill: C.frame });
    const res = { "1N230": "1N × 230 V", "2x230": "2 × 230 V", "3x230": "3 × 230 V", "3N400": "3N × 400 V" }[R.reseau] || (R.reseau || "—");
    const T = R.terre || {}, cpt = R.compteur || {};
    const pv = (R.production || {}).pv || {}, bat = (R.production || {}).batterie || {};
    const info = [
      ["Réseau", res + (R.grd ? " — " + R.grd : "")],
      ["Branchement", has(R.calibre) ? R.calibre + " A" : "—"],
      ["Compteur", [cpt.type, cpt.tarif].filter(Boolean).join(", ") || "—"],
      ["Schéma de terre", T.schema || "—"],
      ["Prise de terre", [T.type, has(T.R) ? "R = " + dec(T.R) + " Ω" : ""].filter(Boolean).join(", ") || "—"]
    ];
    if (has(R.icc)) info.push(["Icc présumé", dec(R.icc) + " kA"]);
    if (has(pv.kwc)) info.push(["Production PV", dec(pv.kwc) + " kWc" + (has(pv.onduleurKva) ? " / " + dec(pv.onduleurKva) + " kVA" : "")]);
    if (has(bat.kwh)) info.push(["Batterie", dec(bat.kwh) + " kWh"]);
    info.forEach((r, i) => { og += txt(U.M, U.M + 30 + i * 22, r[0].toUpperCase(), { fs: 6.5, fill: C.muted }); og += txt(U.M, U.M + 40 + i * 22, clipT(r[1], 30), { fs: 9.5 }); });
    const ey = U.M + 40 + info.length * 22 + 14;
    og += line([[U.M + 16, ey], [U.M + 16, ey + 14]]) + line([[U.M + 4, ey + 14], [U.M + 28, ey + 14]], { w: 1.6 }) + line([[U.M + 8, ey + 18], [U.M + 24, ey + 18]], { w: 1.4 }) + line([[U.M + 12, ey + 22], [U.M + 20, ey + 22]], { w: 1.2 });
    og += txt(U.M + 36, ey + 16, "Prise de terre" + (has(T.R) ? "  R = " + dec(T.R) + " Ω" : ""), { fs: 9 });
    // Alimentation : flèche réseau + compteur.
    og += line([[o.x, o.yNet + 6], [o.x, o.meter ? o.yMeter - 12 : o.yBus]]);
    og += `<polygon points="${n1(o.x - 4)},${n1(o.yNet + 8)} ${n1(o.x + 4)},${n1(o.yNet + 8)} ${n1(o.x)},${n1(o.yNet + 15)}" fill="${C.ink}"/>`;
    og += txt(o.x + 10, o.yNet + 4, "Réseau " + (R.grd || "GRD") + " " + res, { fs: 9, fill: C.muted });
    if (o.meter) {
      og += `<g transform="translate(${n1(o.x)},${n1(o.yMeter)})">${symMarkup("compteur", 32, 24, { stroke: C.ink, fill: C.paper, short: "kWh" })}</g>`;
      og += txt(o.x + 24, o.yMeter + 4, "Compteur" + (cpt.tarif ? " " + cpt.tarif : ""), { fs: 9 });
      og += line([[o.x, o.yMeter + 12], [o.x, o.yBus]]);
    }
    s += `<g data-id="_origin" data-type="origin">${og}</g>`;
    // Appareils.
    for (const it of L.items) {
      if (it.type === "device") {
        const d = ix.dev(it.id); if (!d) continue;
        const g = hl.get(d.id), stroke = g ? GCOL[g] : C.ink;
        let gs = decor(d.id, { x0: -18, y0: -U.DEVH / 2 - 26, x1: U.COL - 30, y1: U.DEVH / 2 + 4 }, hl, sel);
        if (opts.interactive) gs += rect(-18, -U.DEVH / 2 - 26, U.COL - 12, U.DEVH + 30, { fill: "#ffffff", fo: 0 });
        gs += symMarkup(symIdOf(d), U.DEVW, U.DEVH, { stroke, fill: C.paper, poles: d.poles, vue: "uni", short: SHORT[d.kind] });
        let ly = -U.DEVH / 2 + 4;
        gs += txt(21, ly, d.repere || "—", { fs: 10.5, bold: true, fill: stroke }); ly += 13;
        const lab = d.label || (d.kind === "branchement" || d.kind === "compteur" ? Elec.KIND_NAMES[d.kind] : "");
        if (lab) { gs += txt(21, ly, clipT(lab, 22), { fs: 8.5, italic: true, fill: C.muted }); ly += 12; }
        for (const l of devLines(d)) { gs += txt(21, ly, clipT(l, 22), { fs: 9.5 }); ly += 12; }
        const r = d.regime || null;
        if (r === "ancien") gs += txt(-14, -U.DEVH / 2 - 14, "partie ancienne", { fs: 8, italic: true, fill: C.old });
        s += `<g data-id="${X(d.id)}" data-type="device" transform="translate(${n1(it.x)},${n1(it.y)})">${gs}</g>`;
      } else if (it.type === "circuit") {
        const c = ix.circ(it.id); if (!c) continue;
        const g = hl.get(c.id), stroke = g ? GCOL[g] : C.ink;
        let gs = decor(c.id, { x0: -16, y0: -16, x1: U.COL - 30, y1: 22 }, hl, sel);
        if (opts.interactive) gs += rect(-16, -70, U.COL - 14, 92, { fill: "#ffffff", fo: 0 });
        // Câble (type, conducteurs, section, pose, longueur) le long du fil, au-dessus du repère.
        const cb = c.cable || {};
        const ct = cableText(cb);
        const sub = [cb.pose ? "pose " + cb.pose : "", has(cb.longueur) ? dec(cb.longueur) + " m" : ""].filter(Boolean).join(" · ");
        if (ct) gs += txt(6, -50, clipT(ct, 22), { fs: 9, fill: C.ink });
        if (sub) gs += txt(6, -38, clipT(sub, 24), { fs: 8, fill: C.muted });
        gs += rect(-13, -13, 26, 26, { fill: C.paper, stroke, w: 1.5, rx: 2 });
        const lf = String(c.lettre || "?").length > 1 ? 11 : 14;
        gs += txt(0, lf * 0.36, c.lettre || "?", { fs: lf, bold: true, anchor: "middle", fill: stroke });
        gs += txt(18, -2, clipT(c.nom || (c.alimenteTableau && ix.tab(c.alimenteTableau) ? "Alim. " + (ix.tab(c.alimenteTableau).nom || "") : "Circuit " + (c.lettre || "")), 20), { fs: 9.5, bold: true });
        const rg = reg(c);
        const u = [USAGE[c.usage] || "", c.dedie || ""].filter(Boolean).join(" · ");
        if (rg === "ancien") gs += txt(18, 10, "partie ancienne", { fs: 8, italic: true, fill: C.old });
        else if (u) gs += txt(18, 10, clipT(u, 24), { fs: 8, fill: C.muted });
        s += `<g data-id="${X(c.id)}" data-type="circuit" transform="translate(${n1(it.x)},${n1(it.y)})">${gs}</g>`;
      } else if (it.type === "point") {
        const p = ix.point(it.id); if (!p) continue;
        const c = ix.circ(p.circuit);
        const g = hl.get(p.id), stroke = g ? GCOL[g] : C.ink;
        let gs = decor(p.id, { x0: 2, y0: -17, x1: U.COL - 30, y1: 17 }, hl, sel);
        if (opts.interactive) gs += rect(2, -U.PITCH / 2, U.COL - 16, U.PITCH, { fill: "#ffffff", fo: 0 });
        const ref = (c ? c.lettre : "?") + (p.ordre || "");
        gs += txt(5, -5, ref, { fs: 9, bold: true, fill: stroke });
        const sid = symIdOf(p), pin = portIn(sid);
        gs += `<g transform="translate(${n1(22 - pin.x)},${n1(-pin.y)})">${symMarkup(sid, 24, 24, { stroke, fill: C.paper, vue: "uni" })}</g>`;
        const loc = p.local && ix.local(p.local) ? ix.local(p.local).nom : "";
        const l1 = p.nom || loc || shortName(sid);
        const l2 = [p.nom && loc ? loc : "", (+p.qty || 1) > 1 ? "×" + p.qty : "", has(p.puissanceW) ? (p.puissanceW >= 1000 ? dec(n1(p.puissanceW / 1000)) + " kW" : p.puissanceW + " W") : "", p.ip ? "IP" + String(p.ip).replace(/^IP/i, "") : ""].filter(Boolean).join(" · ");
        gs += txt(52, l2 ? -2 : 3.5, clipT(l1, 15), { fs: 9 });
        if (l2) gs += txt(52, 10, clipT(l2, 17), { fs: 8, fill: C.muted });
        if (p.regime === "ancien") gs += txt(52, 20, "partie ancienne", { fs: 7, italic: true, fill: C.old });
        s += `<g data-id="${X(p.id)}" data-type="point" transform="translate(${n1(it.x)},${n1(it.y)})">${gs}</g>`;
      } else if (it.type === "orphans") {
        s += `<g transform="translate(${n1(it.x)},${n1(it.y)})">${rect(-13, -13, 26, 26, { stroke: C.bad, w: 1.3, dash: "3 2" })}${txt(0, 4, "?", { fs: 13, bold: true, anchor: "middle", fill: C.bad })}${txt(18, 3, "Points sans circuit", { fs: 9, fill: C.bad })}</g>`;
      }
    }
    if (opts.legend !== false) s += legendBlock(L.legend.ids, U.M, L.legend.y, L.legend.cols);
    s += cartouche(inst, L.cart.x, L.cart.y, U.CARTW, U.CARTH, "SCHÉMA UNIFILAIRE", opts);
    s += `</svg>`;
    return s;
  };

  /* ======================================================================
     Plan de position — fond de plan calé (rotation, recadrage, échelle)
     ====================================================================== */
  // Géométrie d'un plan : image w×h tournée de rot° autour de son centre (boîte Wr×Hr), puis recadrée (crop dans l'espace tourné).
  // Les coordonnées des points (vues.position.pos) sont exprimées dans l'espace recadré : 0..W × 0..H.
  Elec.planFrame = plan => {
    const w = +plan.w || 1600, h = +plan.h || 1100, rot = +plan.rot || 0;
    const a = rot * Math.PI / 180, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
    const Wr = w * ca + h * sa, Hr = w * sa + h * ca;
    const cr = plan.crop && plan.crop.w > 0 && plan.crop.h > 0 ? plan.crop : { x: 0, y: 0, w: Wr, h: Hr };
    return { w, h, rot, Wr, Hr, crop: cr, W: cr.w, H: cr.h,
      imgTransform: `translate(${n3(Wr / 2 - cr.x)},${n3(Hr / 2 - cr.y)}) rotate(${n3(rot)}) translate(${n3(-w / 2)},${n3(-h / 2)})`,
      // espace image → espace plan, et inverse
      fromImg: (x, y) => { const dx = x - w / 2, dy = y - h / 2, c = Math.cos(a), s = Math.sin(a); return { x: dx * c - dy * s + Wr / 2 - cr.x, y: dx * s + dy * c + Hr / 2 - cr.y }; },
      toImg: (x, y) => { const dx = x + cr.x - Wr / 2, dy = y + cr.y - Hr / 2, c = Math.cos(-a), s = Math.sin(-a); return { x: dx * c - dy * s + w / 2, y: dx * s + dy * c + h / 2 }; }
    };
  };
  Elec.mmPerPx = plan => { const e = plan && plan.echelle; if (!e || !e.p1 || !e.p2 || !(+e.mm > 0)) return null; const d = Math.hypot(e.p2.x - e.p1.x, e.p2.y - e.p1.y); return d > 0 ? +e.mm / d : null; };
  Elec.posSymSize = plan => { const F = Elec.planFrame(plan); const mpp = Elec.mmPerPx(plan); const big = Math.max(F.W, F.H); return mpp ? Math.max(big / 90, Math.min(big / 22, 320 / mpp)) : big / 48; };

  Elec.svgPosition = (inst, planId, opts = {}) => {
    const plan = (inst.plans || []).find(p => p.id === planId);
    const ix = Elec.idx(inst);
    if (!plan) return svgOpen(600, 200) + rect(0, 0, 600, 200, { fill: C.paper }) + txt(300, 105, "Aucun plan de position", { fs: 14, anchor: "middle", fill: C.muted }) + "</svg>";
    const hl = hlMap(opts.highlight), sel = selSet(opts.selected);
    const F = Elec.planFrame(plan);
    const S = Elec.posSymSize(plan);
    const fs = S * 0.46;
    const pos = (inst.vues && inst.vues.position && inst.vues.position.pos) || {};
    const here = Object.keys(pos).filter(id => pos[id] && pos[id].plan === planId).sort();
    const used = new Set();
    const LW = S * 10;
    const pad = S * 0.6;
    let s = "";
    const href = opts.planHref || (plan.blob && typeof blobUrl === "function" ? blobUrl(plan.blob) : "");
    const cid = "elecclip-" + String(planId).replace(/[^\w-]/g, "");
    s += `<defs><clipPath id="${cid}"><rect x="0" y="0" width="${n1(F.W)}" height="${n1(F.H)}"/></clipPath></defs>`;
    if (href) s += `<g clip-path="url(#${cid})"><g transform="${F.imgTransform}"><image href="${X(href)}" x="0" y="0" width="${n1(F.w)}" height="${n1(F.h)}" preserveAspectRatio="none"/></g></g>`;
    else {
      const st = Math.max(F.W, F.H) / 24;
      for (let x = st; x < F.W; x += st) s += line([[x, 0], [x, F.H]], { stroke: "#eef1f4", w: 1 });
      for (let y = st; y < F.H; y += st) s += line([[0, y], [F.W, y]], { stroke: "#eef1f4", w: 1 });
      s += txt(F.W / 2, F.H / 2, "Fond de plan non chargé", { fs: fs * 1.4, anchor: "middle", fill: C.muted });
    }
    s += rect(0, 0, F.W, F.H, { stroke: C.line, w: Math.max(1, S / 20) });
    // Tableaux puis points.
    const lab = (x, y, t, color) => {
      const w = t.length * fs * 0.62 + fs * 0.6;
      return rect(x - fs * 0.3, y - fs * 0.95, w, fs * 1.25, { fill: "#ffffff", fo: 0.85, rx: fs * 0.2 }) + txt(x, y, t, { fs: n1(fs), bold: true, fill: color || C.ink });
    };
    for (const id of here) {
      const t = ix.tab(id); if (!t) continue;
      const p = pos[id], g = hl.get(id), stroke = g ? GCOL[g] : C.ink;
      used.add("_tableau");
      let gs = decor(id, { x0: -S * 0.85, y0: -S * 0.5, x1: S * 0.85, y1: S * 0.5 }, hl, sel);
      gs += `<g transform="rotate(${n1(+p.rot || 0)})">${tabSym(S, stroke)}</g>`;
      gs += lab(S * 0.95, -S * 0.15, t.repere || t.nom || "Tableau", stroke);
      s += `<g data-id="${X(id)}" data-type="tableau" transform="translate(${n1(p.x)},${n1(p.y)})">${gs}</g>`;
    }
    for (const id of here) {
      const pt = ix.point(id); if (!pt) continue;
      const p = pos[id], c = ix.circ(pt.circuit), g = hl.get(id), stroke = g ? GCOL[g] : C.ink;
      const sid = symIdOf(pt); used.add(sid);
      let gs = decor(id, { x0: -S * 0.55, y0: -S * 0.55, x1: S * 0.55, y1: S * 0.55 }, hl, sel);
      if (opts.interactive) gs += `<circle cx="0" cy="0" r="${n1(S * 0.7)}" fill="#ffffff" fill-opacity="0"/>`;
      gs += `<g transform="rotate(${n1(+p.rot || 0)})">${symMarkup(sid, S, S, { stroke, fill: "#ffffff", vue: "pos" })}</g>`;
      const ref = (c ? c.lettre : "?") + (pt.ordre || "") + ((+pt.qty || 1) > 1 ? " ×" + pt.qty : "");
      gs += lab(S * 0.62, -S * 0.38, ref, stroke);
      s += `<g data-id="${X(id)}" data-type="point" transform="translate(${n1(p.x)},${n1(p.y)})">${gs}</g>`;
    }
    // Légende (à droite du plan).
    const lx = F.W + pad;
    let lg = "";
    let y = fs * 2;
    lg += txt(lx + fs, y, "PLAN DE POSITION", { fs: n1(fs * 1.15), bold: true, fill: C.frame }); y += fs * 1.6;
    lg += txt(lx + fs, y, clipT((plan.niveau || "Niveau") + (plan.nom ? " — " + plan.nom : ""), 30), { fs: n1(fs) }); y += fs * 1.4;
    lg += txt(lx + fs, y, clipT(inst.adresse || "", 34), { fs: n1(fs * 0.85), fill: C.muted }); y += fs * 1.8;
    const mpp = Elec.mmPerPx(plan);
    if (mpp) {
      let m = 1000; const maxPx = LW - fs * 2; while (m / mpp > maxPx && m > 100) m /= 2; if (m / mpp < maxPx / 4) m = (m / mpp * 5 < maxPx) ? m * 5 : m * 2;
      const bw = m / mpp;
      lg += rect(lx + fs, y, bw / 2, fs * 0.4, { fill: C.ink, stroke: C.ink, w: 0.5 }) + rect(lx + fs + bw / 2, y, bw / 2, fs * 0.4, { fill: "#ffffff", stroke: C.ink, w: 0.5 });
      lg += txt(lx + fs, y + fs * 1.4, "0", { fs: n1(fs * 0.8) }) + txt(lx + fs + bw, y + fs * 1.4, (m >= 1000 ? dec(m / 1000) + " m" : Math.round(m) + " mm"), { fs: n1(fs * 0.8), anchor: "end" });
      y += fs * 3.4;
    } else { lg += txt(lx + fs, y, "Échelle non calée", { fs: n1(fs * 0.85), italic: true, fill: C.warn }); y += fs * 1.6; }
    lg += txt(lx + fs, y, "LÉGENDE", { fs: n1(fs * 0.85), bold: true, fill: C.muted }); y += fs * 1.2;
    const ids = Array.from(used).sort((a, b) => (a === "_tableau" ? "Tableau" : shortName(a)).localeCompare(b === "_tableau" ? "Tableau" : shortName(b), "fr"));
    for (const id of ids) {
      y += fs * 0.6;
      const cy = y + S * 0.35;
      lg += `<g transform="translate(${n1(lx + fs + S * 0.45)},${n1(cy)})">${id === "_tableau" ? `<g transform="scale(0.55)">${tabSym(S, C.ink)}</g>` : symMarkup(id, S * 0.7, S * 0.7, { stroke: C.ink, fill: "#ffffff", vue: "pos" })}</g>`;
      lg += txt(lx + fs + S * 1.2, cy + fs * 0.35, clipT(id === "_tableau" ? "Tableau de répartition" : shortName(id), 30), { fs: n1(fs * 0.9) });
      y += S * 0.7 + fs * 0.2;
    }
    y += fs * 1.2;
    lg += txt(lx + fs, y, "Repère = lettre du circuit + n° du point", { fs: n1(fs * 0.72), fill: C.muted }); y += fs * 1.1;
    lg += txt(lx + fs, y, "RGIE Livre 1, 3.1.2.3", { fs: n1(fs * 0.72), fill: C.muted }); y += fs * 1.2;
    const H = Math.max(F.H, y + fs);
    s += rect(lx, 0, LW, H, { fill: "#ffffff", stroke: C.ink, w: Math.max(1, S / 24) }) + lg;
    const Wt = F.W + pad + LW;
    return svgOpen(Wt, H) + rect(0, 0, Wt, H, { fill: C.paper }) + s + "</svg>";
  };
  function tabSym(S, stroke) {
    if (symDef("tableau")) return symMarkup("tableau", S * 1.6, S * 1.2, { stroke, fill: "#ffffff", vue: "pos" });
    const w = S * 1.6, h = S * 0.85;
    return rect(-w / 2, -h / 2, w, h, { fill: "#ffffff", stroke, w: Math.max(1, S / 14) }) + `<polygon points="${n1(-w / 2)},${n1(h / 2)} ${n1(w / 2)},${n1(-h / 2)} ${n1(w / 2)},${n1(h / 2)}" fill="${stroke}"/>`;
  }
  Elec.posItems = (inst, planId) => {
    const plan = (inst.plans || []).find(p => p.id === planId); if (!plan) return [];
    const S = Elec.posSymSize(plan), pos = (inst.vues && inst.vues.position && inst.vues.position.pos) || {};
    return Object.keys(pos).filter(id => pos[id] && pos[id].plan === planId).map(id => { const p = pos[id], t = (inst.tableaux || []).some(x => x.id === id); return { id, type: t ? "tableau" : "point", x: p.x, y: p.y, x0: p.x - S * (t ? 0.8 : 0.55), y0: p.y - S * 0.55, x1: p.x + S * (t ? 0.8 : 0.55), y1: p.y + S * 0.55 }; });
  };

  /* ======================================================================
     Plan de tableau — rangées × modules DIN
     ====================================================================== */
  const DEF_MOD = { disj: null, diff: null, disjdiff: null, fusible: 1, parafoudre: 2, contacteur: 2, telerupteur: 1, relais: 1, minuterie: 1, interrupteur: null, sectionneur: null, onduleur: 4, batterie: 4, borne: 2, branchement: null, compteur: 4, autre: 1 };
  Elec.devModules = d => {
    if (+d.modules > 0) return Math.round(+d.modules);
    const p = Math.max(1, Math.min(4, +d.poles || 2));
    const s = symDef(symIdOf(d)); if (s && +s.modules > 0) return Math.round(p > 2 && /disj|diff|sectionneur|inter|fusible|contacteur/.test(s.id) ? Math.max(+s.modules, p) : +s.modules);
    if (DEF_MOD[d.kind] === null || DEF_MOD[d.kind] === undefined) return d.kind === "diff" || d.kind === "disjdiff" ? Math.max(2, p) : p;
    return DEF_MOD[d.kind];
  };
  // Ordre de l'unifilaire (parcours en profondeur), restreint à un tableau.
  function uniOrder(inst, tabId) {
    const L = Elec.layoutUni(inst);
    const ix = Elec.idx(inst);
    return L.items.filter(i => i.type === "device" && ix.dev(i.id) && ix.dev(i.id).tableau === tabId).sort((a, b) => a.c0 - b.c0 || a.y - b.y).map(i => i.id);
  }
  Elec.layoutTableau = (inst, tabId) => {
    const ix = Elec.idx(inst), t = ix.tab(tabId);
    const rows = Math.max(1, Math.min(12, +(t && t.rangees) || 4)), mods = Math.max(4, Math.min(48, +(t && t.modules) || 13));
    const grid = Array.from({ length: rows }, () => new Array(mods).fill(null));
    const pos = (inst.vues && inst.vues.tableau && inst.vues.tableau.pos) || {};
    const cells = [], overflow = [];
    const order = t ? uniOrder(inst, tabId) : [];
    const devs = order.map(id => ix.dev(id)).filter(Boolean);
    for (const d of ix.devicesOfTab(tabId)) if (!devs.includes(d)) devs.push(d);
    const fits = (r, s, n) => r >= 0 && r < rows && s >= 0 && s + n <= mods && grid[r].slice(s, s + n).every(v => v === null);
    const occupy = (d, r, s, n, manual) => { for (let k = 0; k < n; k++) grid[r][s + k] = d.id; cells.push({ id: d.id, rangee: r, slot: s, n, manual }); };
    // 1. positions manuelles
    for (const d of devs) { const p = pos[d.id]; if (!p) continue; const n = Elec.devModules(d); if (fits(+p.rangee, +p.slot, n)) occupy(d, +p.rangee, +p.slot, n, true); else overflow.push(d.id); }
    // 2. remplissage automatique dans l'ordre de l'unifilaire (hors branchement/compteur, généralement hors tableau)
    let r = 0, sl = 0;
    for (const d of devs) {
      if (pos[d.id] || d.kind === "branchement" || d.kind === "compteur") { if (!pos[d.id]) overflow.push(d.id); continue; }
      const n = Elec.devModules(d);
      let placed = false;
      for (; r < rows && !placed; r++, sl = 0) { for (; sl + n <= mods; sl++) if (fits(r, sl, n)) { occupy(d, r, sl, n, false); sl += n; placed = true; break; } if (placed) break; }
      if (!placed) { overflow.push(d.id); r = rows; }
    }
    const free = [];
    grid.forEach((row, ri) => row.forEach((v, si) => { if (v === null) free.push({ rangee: ri, slot: si }); }));
    return { tab: tabId, rows, modules: mods, cells, free, overflow, grid };
  };
  const T = Elec.TAB = { MOD: 40, ROW: 190, PADX: 46, HEAD: 64, BODY: 92, LAB: 40 };
  Elec.tabGeom = (rows, mods) => ({ x: r => T.PADX + r * T.MOD, rowY: ri => T.HEAD + 24 + ri * T.ROW, w: T.PADX * 2 + mods * T.MOD, h: T.HEAD + 24 + rows * T.ROW + 20 });

  Elec.svgTableau = (inst, tabId, opts = {}) => {
    const ix = Elec.idx(inst), t = ix.tab(tabId);
    if (!t) return svgOpen(600, 200) + rect(0, 0, 600, 200, { fill: C.paper }) + txt(300, 105, "Aucun tableau", { fs: 14, anchor: "middle", fill: C.muted }) + "</svg>";
    const L = Elec.layoutTableau(inst, tabId);
    const G = Elec.tabGeom(L.rows, L.modules);
    const hl = hlMap(opts.highlight), sel = selSet(opts.selected);
    const ovH = L.overflow.length ? 30 + Math.ceil(L.overflow.length / 4) * 16 : 0;
    const W = Math.max(G.w, 560), H = G.h + ovH + U.CARTH + 30;
    let s = svgOpen(W, H) + rect(0, 0, W, H, { fill: C.paper });
    // Coffret.
    s += rect(14, 14, G.w - 28, G.h - 14, { fill: "#fbfcfd", stroke: C.ink, w: 1.6, rx: 8 });
    s += `<g data-id="${X(t.id)}" data-type="tableau">${txt(30, 40, (t.nom || "Tableau") + (t.repere ? "  " + t.repere : ""), { fs: 15, bold: true, fill: C.frame })}`;
    const sub = [t.local && ix.local(t.local) ? ix.local(t.local).nom : "", L.rows + " rangée" + (L.rows > 1 ? "s" : "") + " × " + L.modules + " modules", t.ip ? "IP" + String(t.ip).replace(/^IP/i, "") : "", t.regime === "ancien" ? "partie ancienne" : t.regime === "ancienRGIE" ? "ancien RGIE" : ""].filter(Boolean).join(" · ");
    s += txt(30, 56, sub, { fs: 10, fill: C.muted }) + `</g>`;
    const used = L.cells.reduce((a, c) => a + c.n, 0), tot = L.rows * L.modules;
    s += txt(G.w - 30, 40, `${used}/${tot} modules occupés`, { fs: 10, anchor: "end", fill: C.muted });
    s += txt(G.w - 30, 56, `réserve ${tot ? Math.round((tot - used) / tot * 100) : 0} %`, { fs: 10, anchor: "end", fill: C.muted });
    for (let ri = 0; ri < L.rows; ri++) {
      const y = G.rowY(ri);
      const by = y + 22;
      s += txt(22, by + T.BODY / 2 + 4, String(ri + 1), { fs: 10, bold: true, anchor: "middle", fill: C.muted });
      s += rect(G.x(0) - 8, by + T.BODY / 2 - 9, L.modules * T.MOD + 16, 18, { fill: "#d9dee4", stroke: "#aab4be", w: 0.8 });
      for (let si = 0; si < L.modules; si++) if (L.grid[ri][si] === null) s += `<g data-slot="${ri}:${si}">${rect(G.x(si) + 2, by + 4, T.MOD - 4, T.BODY - 8, { fill: "#ffffff", fo: 0.6, stroke: "#aab4be", w: 0.9, dash: "3 3", rx: 3 })}</g>`;
    }
    for (const c of L.cells) {
      const d = ix.dev(c.id); if (!d) continue;
      const x = G.x(c.slot), y = G.rowY(c.rangee), w = c.n * T.MOD, by = y + 22;
      const g = hl.get(d.id), stroke = g ? GCOL[g] : C.ink;
      let gs = decor(d.id, { x0: 0, y0: 0, x1: w, y1: T.BODY + 22 + T.LAB + 4 }, hl, sel);
      gs += txt(w / 2, 14, clipT(d.repere || "—", Math.max(3, c.n * 6)), { fs: 10, bold: true, anchor: "middle", fill: stroke });
      gs += rect(2, 22, w - 4, T.BODY, { fill: "#f4f6f8", stroke, w: 1.2, rx: 4 });
      const isD = d.kind === "diff" || d.kind === "disjdiff";
      const top = d.kind === "diff" ? (has(d.In) ? d.In + " A" : "") : (d.courbe || "") + (has(d.In) ? d.In : "");
      if (top) gs += txt(w / 2, 40, clipT(top, c.n * 6), { fs: 11, bold: true, anchor: "middle" });
      gs += rect(w / 2 - 7, 46, 14, 26, { fill: "#2a3441", stroke: "#2a3441", w: 1, rx: 2 }) + rect(w / 2 - 5, 48, 10, 10, { fill: "#e9edf1", rx: 1 });
      if (isD) gs += txt(w / 2, 86, (has(d.idn) ? d.idn + " mA" : "") + (d.typeDiff && c.n > 1 ? " " + d.typeDiff : ""), { fs: 9, anchor: "middle", fill: C.ink });
      else gs += `<g transform="translate(${n1(w / 2)},${n1(90)})">${symMarkup(symIdOf(d), 12, 14, { stroke: C.muted, fill: "#f4f6f8", short: SHORT[d.kind] })}</g>`;
      gs += txt(w - 6, 108, d.poles ? (Elec.polesText ? Elec.polesText(d.poles) : d.poles + "P") : "", { fs: 7, anchor: "end", fill: C.muted });
      // Étiquette : repère + circuit(s) + désignation.
      const cs = ix.circuitsOfDev(d.id);
      const under = isD ? ix.circuitsUnder(d.id) : cs;
      const letters = under.map(x => x.lettre).filter(Boolean).sort(natural);
      const l1 = letters.length ? (isD ? "Circ. " + rangeTxt(letters) : letters.join(", ")) : (d.kind === "parafoudre" ? "SPD" : "");
      const l2 = d.label || (cs[0] && cs[0].nom) || (isD ? "Différentiel" : Elec.KIND_NAMES[d.kind] || "");
      const ly = 22 + T.BODY + 4;
      gs += rect(1, ly, w - 2, T.LAB, { fill: "#ffffff", stroke: "#7d8894", w: 0.8 });
      const cpl = Math.max(3, Math.floor((w - 6) / 5.2));
      gs += txt(w / 2, ly + 13, clipT(l1, cpl), { fs: 9, bold: true, anchor: "middle" });
      const wrap = wrapTxt(l2, cpl, 2);
      wrap.forEach((l, i) => { gs += txt(w / 2, ly + 24 + i * 10, l, { fs: 8, anchor: "middle", fill: C.muted }); });
      if (opts.interactive) gs += rect(0, 0, w, ly + T.LAB, { fill: "#ffffff", fo: 0 });
      s += `<g data-id="${X(d.id)}" data-type="device" transform="translate(${n1(x)},${n1(y)})">${gs}</g>`;
    }
    let y = G.h + 10;
    if (L.overflow.length) {
      s += txt(30, y + 12, "Non placés dans le coffret :", { fs: 10, bold: true, fill: C.warn });
      L.overflow.forEach((id, i) => { const d = ix.dev(id); s += txt(30 + (i % 4) * 150, y + 28 + Math.floor(i / 4) * 16, clipT((d.repere || "—") + " " + (Elec.KIND_NAMES[d.kind] || d.kind), 26), { fs: 9 }); });
      y += ovH;
    }
    s += cartouche(inst, W - U.CARTW - 14, y + 10, U.CARTW, U.CARTH, "PLAN DE TABLEAU", opts);
    return s + "</svg>";
  };
  const rangeTxt = ls => ls.length > 3 ? ls[0] + " à " + ls[ls.length - 1] : ls.join(", ");
  function wrapTxt(s, n, maxL) {
    const words = String(s || "").split(/\s+/).filter(Boolean), out = []; let cur = "";
    for (const w of words) { if ((cur + " " + w).trim().length <= n) cur = (cur + " " + w).trim(); else { if (cur) out.push(cur); cur = w; } if (out.length >= maxL) break; }
    if (cur && out.length < maxL) out.push(cur);
    if (out.length === maxL && words.join(" ").length > out.join(" ").length) out[maxL - 1] = clipT(out[maxL - 1] + "…", n);
    return out.map(l => clipT(l, n));
  }
})();
