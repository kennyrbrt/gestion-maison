/* Module Électricité — éditeur graphique plein écran (unifilaire, plan de position, plan de tableau) et calage des scans.
   Rendu : chaînes SVG de layout.js ; panoramique/zoom par viewBox ; interactions Pointer Events (souris, stylet, tactile).
   Toute modification passe par commit() : instantané JSON pour annuler/rétablir, Elec.invalidate(), Elec.save(). Voir CONTRACT.md. */
(function () {
  const Elec = window.Elec;
  const VIEWS = [["uni", "Unifilaire"], ["position", "Plan de position"], ["tableau", "Plan de tableau"]];
  const SYMVUE = { uni: "uni", position: "pos", tableau: "tab" };
  const ZMIN = 0.25, ZMAX = 4;
  const PROT = ["disj", "disjdiff", "fusible"];
  const PREFIX = { branchement: "-QA", compteur: "-PE", sectionneur: "-QB", interrupteur: "-QB", disj: "-QF", disjdiff: "-QF", fusible: "-FU", diff: "-FB", parafoudre: "-FC", contacteur: "-QA", telerupteur: "-KF", relais: "-KF", minuterie: "-KF", onduleur: "-TB", batterie: "-GB", borne: "-EV", autre: "-X" };
  const USAGES = { eclairage: "Éclairage", prises: "Prises", mixte: "Mixte", dedie: "Dédié", tableau: "Alimentation de tableau", production: "Production", autre: "Autre" };
  const CONSO = ["cuisson", "four", "lave-linge", "seche-linge", "lave-vaisselle", "chauffe-eau", "pac", "chauffage", "borne"];
  const E_ = s => (typeof esc === "function" ? esc(s) : String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const toastE = (m, ms) => (typeof toast === "function" ? toast(m, ms) : console.log(m));
  const natural = (a, b) => String(a).length - String(b).length || String(a).localeCompare(String(b), "fr");

  Elec.css("editor", `
#elecOverlay{position:fixed;inset:0;z-index:45;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;font:14px/1.4 var(--font-body,system-ui)}
.eled-bar{display:flex;align-items:center;gap:6px;padding:6px 8px;border-bottom:1px solid var(--line);background:var(--surface);flex-wrap:wrap}
.eled-bar .btn{min-height:34px;padding:4px 10px}
.eled-bar .btn[aria-pressed="true"]{background:var(--surface-2);border-color:var(--accent);color:var(--ink)}
.eled-bar select{width:auto;min-height:34px;padding:4px 8px;max-width:220px}
.eled-seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}
.eled-seg button{appearance:none;border:0;background:var(--surface);color:var(--muted);font:inherit;font-weight:500;padding:6px 12px;cursor:pointer;min-height:34px}
.eled-seg button[aria-selected="true"]{background:var(--plan);color:#fff}
.eled-sep{flex:1}
.eled-zoom{font-family:var(--font-mono);font-size:.82rem;min-width:46px;text-align:center;color:var(--muted)}
.eled-body{flex:1;display:grid;grid-template-columns:230px 1fr 290px;min-height:0;position:relative}
.eled-lib,.eled-props{background:var(--surface);overflow:auto;min-height:0}
.eled-lib{border-right:1px solid var(--line);display:flex;flex-direction:column}
.eled-props{border-left:1px solid var(--line);padding:12px;display:flex;flex-direction:column;gap:10px}
.eled-lib input[type=search]{margin:8px;width:calc(100% - 16px);min-height:34px}
.eled-lib h4,.eled-props h4{margin:6px 10px 4px;font-size:.74rem;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);font-weight:600}
.eled-props h4{margin:4px 0}
.eled-libl{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:0 8px 8px}
.eled-li{appearance:none;border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:7px;padding:4px 2px;display:flex;flex-direction:column;align-items:center;gap:2px;cursor:grab;font:inherit;font-size:.72rem;line-height:1.15;text-align:center;touch-action:pan-y;user-select:none;-webkit-user-select:none;min-height:64px}
.eled-li:hover{border-color:var(--accent)}
.eled-li svg{width:44px;height:34px;flex:none;color:var(--ink)}
.eled-li span{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.eled-todo{display:flex;flex-direction:column;gap:3px;padding:0 8px 10px}
.eled-todo button{appearance:none;border:1px dashed var(--line);background:var(--surface-2);color:var(--ink);border-radius:6px;padding:5px 8px;font:inherit;font-size:.82rem;text-align:left;cursor:grab;touch-action:pan-y;user-select:none;-webkit-user-select:none}
.eled-todo button b{font-family:var(--font-mono);margin-right:6px}
.eled-todo button.here{border-style:solid;border-color:var(--accent)}
.eled-stage{position:relative;overflow:hidden;background:var(--surface-2);touch-action:none;outline:none;min-width:0}
.eled-stage:focus-visible{box-shadow:inset 0 0 0 2px var(--accent)}
.eled-stage > svg{position:absolute;inset:0;width:100%;height:100%;display:block;user-select:none;-webkit-user-select:none}
.eled-stage [data-id]{cursor:pointer}
.eled-stage.panning{cursor:grabbing}
.eled-hint{position:absolute;left:10px;bottom:8px;font-size:.78rem;color:var(--muted);background:color-mix(in srgb,var(--surface) 85%,transparent);padding:3px 8px;border-radius:6px;pointer-events:none;max-width:calc(100% - 20px)}
.eled-ghost{position:fixed;z-index:70;pointer-events:none;width:56px;height:46px;margin:-23px 0 0 -28px;background:var(--surface);border:1.5px solid var(--accent);border-radius:8px;display:grid;place-items:center;color:var(--ink);box-shadow:0 6px 18px rgba(0,0,0,.2)}
.eled-ghost svg{width:44px;height:34px}
.eled-props .form{grid-template-columns:1fr 1fr;gap:8px}
.eled-props .f{font-size:.78rem}
.eled-props input,.eled-props select{min-height:32px;padding:4px 8px;font-size:.9rem}
.eled-props .row{gap:6px}
.eled-props .row .btn{flex:1 1 auto;justify-content:center;white-space:nowrap}
.eled-al{border-left:3px solid var(--bad);padding:4px 8px;font-size:.82rem;background:var(--surface-2);border-radius:0 6px 6px 0}
.eled-al.av{border-left-color:var(--warn)} .eled-al.rec{border-left-color:var(--muted)}
.eled-al b{font-family:var(--font-mono);font-size:.76rem;margin-right:4px}
.eled-kv{font-size:.84rem;color:var(--muted)}
.eled-cal{position:fixed;inset:0;z-index:46;background:var(--bg);display:flex;flex-direction:column}
.eled-cal-body{flex:1;display:grid;grid-template-columns:1fr 300px;min-height:0}
.eled-cal-stage{position:relative;background:#30363d;touch-action:none;min-height:0}
.eled-cal-stage svg{position:absolute;inset:0;width:100%;height:100%}
.eled-cal-side{background:var(--surface);border-left:1px solid var(--line);padding:12px;overflow:auto;display:flex;flex-direction:column;gap:12px}
.eled-panel-btn{display:none}
@media (max-width:900px){
  .eled-bar{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
  .eled-bar::-webkit-scrollbar{display:none}
  .eled-bar > *{flex:none}
  .eled-sep{display:none}
  .eled-body{grid-template-columns:1fr}
  .eled-lib,.eled-props{position:absolute;top:0;bottom:0;z-index:3;width:min(300px,86vw);display:none;box-shadow:0 0 24px rgba(0,0,0,.25)}
  .eled-lib{left:0} .eled-props{right:0}
  .eled-lib.open{display:flex} .eled-props.open{display:flex}
  .eled-panel-btn{display:inline-flex}
  .eled-cal-body{grid-template-columns:1fr;grid-template-rows:1fr auto}
  .eled-cal-side{max-height:45vh;border-left:0;border-top:1px solid var(--line)}
}`);

  let st = null; // état de l'éditeur ouvert

  /* ---------------- utilitaires modèle ---------------- */
  const inst = () => (st && st.instRef) || Elec.inst;
  const ix = () => Elec.idx(inst());
  function typeOf(id) { const x = ix(); return x.dev(id) ? "device" : x.circ(id) ? "circuit" : x.point(id) ? "point" : x.tab(id) ? "tableau" : null; }
  function objOf(id) { const x = ix(); return x.dev(id) || x.circ(id) || x.point(id) || x.tab(id) || null; }
  const symOf = id => (Elec.sym ? Elec.sym(id) : null);
  const symList = () => (Elec.symbols && Elec.symbols.length ? Elec.symbols : FALLBACK_SYMS);
  const FALLBACK_SYMS = [
    ...["branchement", "sectionneur", "disj", "diff", "disjdiff", "fusible", "parafoudre", "contacteur", "telerupteur", "minuterie"].map(k => ({ id: k, nom: Elec.KIND_NAMES[k], famille: "protection", vues: ["uni", "tab"], modules: 1, w: 26, h: 40 })),
    ...[["lampe", "Point lumineux"], ["interrupteur", "Interrupteur"], ["prise", "Prise de courant"], ["prise2", "Prise double"], ["cuisson", "Cuisinière"], ["boite", "Boîte de connexion"], ["autre", "Appareil fixe"]].map(([id, nom]) => ({ id, nom, famille: "point", vues: ["uni", "pos"], w: 24, h: 24 })),
    { id: "tableau", nom: "Tableau", famille: "tableau", vues: ["uni", "pos"], w: 32, h: 24 }
  ];
  const DEVKIND = () => { const m = {}; const k = Elec.DEVKIND_SYM || {}; for (const kind in k) m[k[kind]] = kind; for (const kind in Elec.KIND_NAMES) if (!(kind in m) && !Elec.DEVKIND_SYM) m[kind] = kind; return m; };
  const devKindOf = sym => { const m = DEVKIND(); if (m[sym.id]) return m[sym.id]; if ((sym.vues || []).includes("tab")) return "autre"; return null; };
  const isPointSym = sym => (sym.vues || []).includes("pos") && sym.id !== "tableau" && sym.id !== "renvoi-tableau" && !["branchement", "compteur"].includes(sym.id);
  function nextRepere(kind) {
    const p = PREFIX[kind] || "-X"; let max = 0;
    for (const d of inst().devices) { const m = (d.repere || "").startsWith(p) && /(\d+)$/.exec(d.repere); if (m) max = Math.max(max, +m[1]); }
    return p + (max + 1);
  }
  function newTableau() {
    const i = inst(); const n = i.tableaux.length;
    const t = { id: Elec.newId("t"), nom: n ? "Tableau divisionnaire " + n : "Tableau principal", repere: n ? "+TD" + n : "+TP", local: "", rangees: n ? 2 : 4, modules: 13, ip: "", regime: "nouveau", alimentePar: null };
    i.tableaux.push(t); return t;
  }
  function newDevice(kind, parent, tableau) {
    const i = inst();
    const d = { id: Elec.newId("d"), tableau, parent: parent ? parent.id : null, kind, repere: nextRepere(kind), label: "", poles: parent ? (+parent.poles || 2) : 2, In: null, courbe: PROT.includes(kind) && kind !== "fusible" ? "C" : "", pdc: null, idn: kind === "diff" || kind === "disjdiff" ? 30 : null, typeDiff: kind === "diff" || kind === "disjdiff" ? "A" : "", selectif: false, marque: "", ref: "", modules: null, regime: null };
    if (d.poles > 2 && kind !== "diff") d.poles = Math.min(d.poles, 4);
    i.devices.push(d);
    if (PROT.includes(kind)) newCircuit(d);
    return d;
  }
  function newCircuit(dev, extra) {
    const i = inst();
    const c = Object.assign({ id: Elec.newId("c"), lettre: Elec.nextLetter(i), nom: "", device: dev.id, usage: "autre", dedie: "", cable: { type: "XVB", cond: "3G", section: 2.5, longueur: null, pose: "" }, alimenteTableau: null, regime: null }, extra || {});
    i.circuits.push(c); return c;
  }
  function newPoint(circuitId, kind, index, extra) {
    const i = inst(); const pts = Elec.idx(i).pointsOf(circuitId).slice();
    const p = Object.assign({ id: Elec.newId("p"), circuit: circuitId, ordre: 0, kind, nom: "", local: "", qty: 1, puissanceW: null, ip: "", hauteurCm: null, volumeSdb: null, regime: null }, extra || {});
    const at = index == null ? pts.length : clamp(index, 0, pts.length);
    pts.splice(at, 0, p);
    i.points.push(p);
    pts.forEach((q, k) => { q.ordre = k + 1; });
    Elec.invalidate();
    return p;
  }
  function movePoint(p, circuitId, index) {
    const i = inst(); const old = p.circuit;
    const pts = Elec.idx(i).pointsOf(circuitId).filter(q => q !== p);
    pts.splice(clamp(index, 0, pts.length), 0, p);
    p.circuit = circuitId;
    pts.forEach((q, k) => { q.ordre = k + 1; });
    if (old !== circuitId) Elec.renumber(i, old);
    Elec.invalidate();
  }
  const descendants = devId => { const x = ix(), out = []; const w = id => x.childrenDev(id).forEach(k => { out.push(k.id); w(k.id); }); w(devId); return out; };

  /* ---------------- annuler / rétablir / enregistrer ---------------- */
  // Pile d'annulation : uniquement les données de dessin (pas la discussion, le PV ni les mesures), 100 états au plus.
  const DRAW_KEYS = ["tableaux", "devices", "circuits", "points", "locaux", "plans", "vues"];
  const UNDO_MAX = 100;
  const undoSnap = () => { const i = inst(), o = {}; for (const k of DRAW_KEYS) o[k] = i[k]; return JSON.stringify(o); };
  const pushLim = (a, v) => { a.push(v); if (a.length > UNDO_MAX) a.splice(0, a.length - UNDO_MAX); };
  function commit(fn) {
    const before = undoSnap();
    let r; try { r = fn(); } catch (e) { console.error(e); toastE("Modification impossible : " + e.message, 4000); restore(before); return false; }
    if (r === false) return false;
    pushLim(st.undo, before); st.redo.length = 0;
    changed();
    return true;
  }
  function restore(json) { const i = inst(), d = JSON.parse(json); for (const k of DRAW_KEYS) if (k in d) i[k] = d[k]; Elec.invalidate(); }
  Elec._editorUndo = { DRAW_KEYS, UNDO_MAX, snap: () => st && undoSnap(), sizes: () => st && { undo: st.undo.length, redo: st.redo.length } };
  function changed() {
    Elec.invalidate();
    st.sel = st.sel.filter(id => typeOf(id));
    st.self = true; try { Elec.save(inst()); } finally { st.self = false; }
    render(); renderProps(); renderTodo(); updBar(); scheduleAnalyze();
  }
  function undo() { if (!st.undo.length) return; pushLim(st.redo, undoSnap()); restore(st.undo.pop()); changed(); toastE("Annulé", 1000); }
  function redo() { if (!st.redo.length) return; pushLim(st.undo, undoSnap()); restore(st.redo.pop()); changed(); toastE("Rétabli", 1000); }

  /* ---------------- alertes ---------------- */
  function scheduleAnalyze() {
    if (typeof Elec.analyze !== "function") return;
    clearTimeout(st.anT);
    st.anT = setTimeout(() => {
      if (!st) return;
      let list = []; try { list = Elec.analyze(inst()) || []; } catch (e) { console.error(e); return; }
      const rank = { nc: 3, av: 2, rec: 1 }, m = {};
      for (const a of list) { if (a.statut !== "ouvert" || a.gravite === "rec") continue; for (const id of a.objs || [a.objId]) if (!m[id] || rank[a.gravite] > rank[m[id]]) m[id] = a.gravite; }
      st.alertList = list;
      const sig = JSON.stringify(m);
      if (sig !== st.alertSig) { st.alertSig = sig; st.alerts = m; render(); }
      renderProps();
    }, 300);
  }

  /* ---------------- ouverture ---------------- */
  Elec.openEditor = (view, opts = {}) => {
    if (st) Elec.closeEditor();
    const i = opts.inst || Elec.inst;
    if (!i) { toastE("Installation non chargée."); return null; }
    st = { instRef: opts.inst || null, view: VIEWS.some(v => v[0] === view) ? view : "uni", planId: opts.planId || (i.plans[0] && i.plans[0].id) || null, tabId: opts.tabId || (i.tableaux[0] && i.tableaux[0].id) || null,
      zoom: 1, vx: 0, vy: 0, W: 1000, H: 800, grid: true, marquee: false, sel: [], undo: [], redo: [], alerts: {}, alertList: [], alertSig: "", clip: null, ptrs: new Map(), drag: null, opts, offs: [] };
    const ov = document.createElement("div");
    ov.id = "elecOverlay"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Éditeur de schémas électriques");
    ov.innerHTML = `<div class="eled-bar">
      <button class="btn eled-panel-btn" data-ea="lib" aria-label="Bibliothèque de symboles">Symboles</button>
      <div class="eled-seg" role="tablist">${VIEWS.map(([k, l]) => `<button role="tab" data-ea="view" data-v="${k}">${l}</button>`).join("")}</div>
      <select class="eled-ctx" aria-label="Plan ou tableau affiché"></select>
      <button class="btn" data-ea="undo" title="Annuler (Ctrl+Z)" aria-label="Annuler">↶</button>
      <button class="btn" data-ea="redo" title="Rétablir (Ctrl+Y)" aria-label="Rétablir">↷</button>
      <button class="btn" data-ea="zout" title="Zoom arrière" aria-label="Zoom arrière">−</button><span class="eled-zoom" aria-live="polite">100 %</span>
      <button class="btn" data-ea="zin" title="Zoom avant" aria-label="Zoom avant">+</button>
      <button class="btn" data-ea="fit" title="Ajuster à l'écran (0)">Ajuster</button>
      <button class="btn" data-ea="grid" title="Grille magnétique">Grille</button>
      <button class="btn" data-ea="marquee" title="Sélection par cadre (sinon Maj + glisser)">Cadre</button>
      <span class="eled-vbtns row" style="gap:6px;flex-wrap:nowrap"></span>
      <span class="eled-sep"></span>
      <button class="btn eled-panel-btn" data-ea="props" aria-label="Propriétés">Propriétés</button>
      <button class="btn" data-ea="close" title="Fermer (Échap)">Fermer</button></div>
      <div class="eled-body"><aside class="eled-lib" aria-label="Bibliothèque"><input type="search" placeholder="Rechercher un symbole…" aria-label="Rechercher un symbole"><div class="eled-todo-wrap"></div><h4>Symboles</h4><div class="eled-libl"></div></aside>
      <div class="eled-stage" tabindex="0" aria-label="Canevas"></div>
      <aside class="eled-props" aria-label="Propriétés"></aside></div>`;
    document.body.appendChild(ov);
    st.ov = ov; st.stage = ov.querySelector(".eled-stage"); st.lib = ov.querySelector(".eled-lib"); st.props = ov.querySelector(".eled-props");
    st.prevOverflow = document.body.style.overflow; document.body.style.overflow = "hidden";
    bindBar(); bindStage(); bindLib();
    const onKey = e => keydown(e);
    document.addEventListener("keydown", onKey);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => applyView()) : null; if (ro) ro.observe(st.stage);
    st.offs.push(() => document.removeEventListener("keydown", onKey), () => ro && ro.disconnect());
    st.offs.push(Elec.on("change", () => { if (!st || st.self) return; Elec.invalidate(); st.sel = st.sel.filter(id => typeOf(id)); render(); renderProps(); renderTodo(); scheduleAnalyze(); }));
    st.offs.push(Elec.on("select", d => { if (!st || st.selfSel || !d || !d.id || !typeOf(d.id)) return; focusObj(d.id); }));
    switchView(st.view, true);
    if (opts.select && opts.select.id) focusObj(opts.select.id);
    scheduleAnalyze();
    st.stage.focus();
    return { close: Elec.closeEditor, render, get state() { return st; } };
  };
  Elec.closeEditor = () => {
    if (!st) return;
    clearTimeout(st.anT);
    st.offs.forEach(f => { try { f(); } catch (e) { } });
    st.ov.remove(); document.body.style.overflow = st.prevOverflow || "";
    const cb = st.opts.onClose; st = null;
    if (Elec.flush) Elec.flush();
    if (typeof cb === "function") cb();
  };
  Elec.editorState = () => st;

  /* ---------------- barre d'outils ---------------- */
  function bindBar() {
    st.ov.querySelector(".eled-bar").addEventListener("click", e => {
      const b = e.target.closest("[data-ea]"); if (!b) return;
      const a = b.dataset.ea;
      if (a === "view") switchView(b.dataset.v);
      else if (a === "undo") undo(); else if (a === "redo") redo();
      else if (a === "zin") zoomAt(st.zoom * 1.25); else if (a === "zout") zoomAt(st.zoom / 1.25); else if (a === "fit") fit();
      else if (a === "grid") { st.grid = !st.grid; render(); updBar(); }
      else if (a === "marquee") { st.marquee = !st.marquee; updBar(); }
      else if (a === "close") Elec.closeEditor();
      else if (a === "lib") { st.lib.classList.toggle("open"); st.props.classList.remove("open"); }
      else if (a === "props") { st.props.classList.toggle("open"); st.lib.classList.remove("open"); }
      else if (a === "autolayout") commit(() => { inst().vues.uni = { pos: {}, manuel: false }; });
      else if (a === "calib") Elec.calibratePlan(st.planId);
      else if (a === "newplan") Elec.calibratePlan(null);
      else if (a === "rot") rotateSel();
    });
    st.ov.querySelector(".eled-ctx").addEventListener("change", e => {
      const v = e.target.value;
      if (v === "_new") { e.target.value = (st.view === "position" ? st.planId : st.tabId) || ""; if (st.view === "position") Elec.calibratePlan(null); else commit(() => { st.tabId = newTableau().id; }); return; }
      if (st.view === "position") st.planId = v; else st.tabId = v;
      st.sel = []; render(); fit(); renderProps(); renderTodo();
    });
  }
  function updBar() {
    if (!st) return;
    const i = inst(), ov = st.ov;
    ov.querySelectorAll('[data-ea="view"]').forEach(b => b.setAttribute("aria-selected", String(b.dataset.v === st.view)));
    ov.querySelector('[data-ea="undo"]').disabled = !st.undo.length;
    ov.querySelector('[data-ea="redo"]').disabled = !st.redo.length;
    ov.querySelector('[data-ea="grid"]').setAttribute("aria-pressed", String(st.grid));
    ov.querySelector('[data-ea="marquee"]').setAttribute("aria-pressed", String(st.marquee));
    const ctx = ov.querySelector(".eled-ctx");
    if (st.view === "uni") ctx.style.display = "none";
    else {
      ctx.style.display = "";
      const list = st.view === "position" ? i.plans.map(p => [p.id, (p.niveau || "Niveau ?") + (p.nom ? " — " + p.nom : "")]) : i.tableaux.map(t => [t.id, (t.repere ? t.repere + " " : "") + (t.nom || "Tableau")]);
      ctx.innerHTML = list.map(([k, l]) => `<option value="${E_(k)}">${E_(l)}</option>`).join("") + `<option value="_new">${st.view === "position" ? "+ Nouveau plan (niveau)…" : "+ Nouveau tableau"}</option>`;
      ctx.value = (st.view === "position" ? st.planId : st.tabId) || "_new";
    }
    const vb = ov.querySelector(".eled-vbtns");
    vb.innerHTML = st.view === "uni" ? `<button class="btn" data-ea="autolayout" title="Revenir à la mise en page automatique"${i.vues.uni.manuel ? "" : " disabled"}>Mise en page auto</button>`
      : st.view === "position" ? `<button class="btn" data-ea="rot" title="Pivoter de 90° (R)">⟳ 90°</button><button class="btn" data-ea="calib">${st.planId ? "Caler le scan" : "Importer un scan"}</button>` : "";
  }
  function switchView(v, first) {
    st.view = v; st.sel = []; st.lib.querySelector("input").value = "";
    const i = inst();
    if (v === "position" && !i.plans.some(p => p.id === st.planId)) st.planId = i.plans[0] ? i.plans[0].id : null;
    if (v === "tableau" && !i.tableaux.some(t => t.id === st.tabId)) st.tabId = i.tableaux[0] ? i.tableaux[0].id : null;
    updBar(); renderLib(); renderTodo(); render(); renderProps(); fit();
    if (!first) st.stage.focus();
  }

  /* ---------------- rendu du canevas ---------------- */
  function planOf() { return inst().plans.find(p => p.id === st.planId) || null; }
  function gridStep() {
    if (st.view === "uni") return 10;
    if (st.view === "position") { const p = planOf(); if (!p) return 20; const mpp = Elec.mmPerPx(p); const F = Elec.planFrame(p); return mpp ? 100 / mpp : Math.max(F.W, F.H) / 160; }
    return 0;
  }
  function render() {
    if (!st) return;
    const i = inst(), t0 = performance.now();
    const o = { interactive: true, highlight: st.alerts, selected: st.sel };
    let svg;
    if (st.view === "uni") { st.L = Elec.layoutUni(i); svg = Elec.svgUni(i, o); st.items = st.L.items.filter(x => ["device", "circuit", "point"].includes(x.type)).concat(st.L.frames.map(f => ({ id: f.tab, type: "tableau", x0: f.x1 - 120, y0: f.y0 - 8, x1: f.x1, y1: f.y0 + 8 }))); }
    else if (st.view === "position") {
      const p = planOf();
      if (!p) svg = emptySvg("Aucun plan de position. Importez le scan d'un niveau (photo ou PDF).");
      else svg = Elec.svgPosition(i, p.id, Object.assign(o, { planHref: planHref(p) }));
      st.items = p ? Elec.posItems(i, p.id) : [];
    } else {
      if (!st.tabId) { svg = emptySvg("Aucun tableau. Créez-en un avec la liste ci-dessus."); st.items = []; }
      else {
        svg = Elec.svgTableau(i, st.tabId, o);
        st.TL = Elec.layoutTableau(i, st.tabId); st.TG = Elec.tabGeom(st.TL.rows, st.TL.modules);
        const T = Elec.TAB;
        st.items = st.TL.cells.map(c => ({ id: c.id, type: "device", x0: st.TG.x(c.slot), y0: st.TG.rowY(c.rangee), x1: st.TG.x(c.slot) + c.n * T.MOD, y1: st.TG.rowY(c.rangee) + 22 + T.BODY + 4 + T.LAB, cell: c }));
      }
    }
    st.stage.innerHTML = svg + `<div class="eled-hint">${E_(hint())}</div>`;
    const el = st.stage.querySelector("svg");
    const vb = (el.getAttribute("viewBox") || "0 0 1000 800").split(/\s+/).map(Number);
    st.W = vb[2]; st.H = vb[3]; st.svg = el;
    el.setAttribute("width", "100%"); el.setAttribute("height", "100%"); el.setAttribute("preserveAspectRatio", "none");
    const step = gridStep();
    if (st.grid && step) {
      const big = step * 5, ns = "http://www.w3.org/2000/svg";
      const defs = document.createElementNS(ns, "defs");
      defs.innerHTML = `<pattern id="elecGridP" width="${big}" height="${big}" patternUnits="userSpaceOnUse"><path d="M ${big} 0 L 0 0 0 ${big}" fill="none" stroke="#7a8da3" stroke-opacity=".35" stroke-width="${Math.max(0.5, big / 400)}"/>${[1, 2, 3, 4].map(k => `<path d="M ${k * step} 0 V ${big} M 0 ${k * step} H ${big}" stroke="#7a8da3" stroke-opacity=".12" stroke-width="${Math.max(0.4, big / 600)}"/>`).join("")}</pattern>`;
      el.insertBefore(defs, el.firstChild);
      const r = document.createElementNS(ns, "rect");
      Object.entries({ x: 0, y: 0, width: st.W, height: st.H, fill: "url(#elecGridP)", "pointer-events": "none" }).forEach(([k, v]) => r.setAttribute(k, v));
      el.appendChild(r);
    }
    applyView();
    st.renderMs = performance.now() - t0;
  }
  const emptySvg = m => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 300"><rect x="0" y="0" width="800" height="300" fill="#fff"/><text x="400" y="155" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="15" fill="#5a6775">${E_(m)}</text></svg>`;
  const planUrls = new Map();
  function planHref(p) { if (!p.blob) return ""; return planUrls.get(p.blob) || (typeof blobUrl === "function" ? blobUrl(p.blob) : ""); }
  function hint() {
    if (st.view === "uni") return "Glissez un symbole sur la colonne d'un circuit (point) ou sous un appareil (aval). Glissez le fond pour vous déplacer, Ctrl + molette ou deux doigts pour zoomer.";
    if (st.view === "position") return planOf() ? "Glissez les points « à placer » sur le plan. R : pivoter de 90°. Flèches : déplacer." : "Importez le scan du niveau pour commencer.";
    return "Glissez un appareil vers un emplacement libre (pointillés). Un appareil déposé sur un autre de même largeur l'échange.";
  }
  function applyView() {
    if (!st || !st.svg) return;
    const r = st.stage.getBoundingClientRect();
    const cw = Math.max(50, r.width), ch = Math.max(50, r.height);
    st.svg.setAttribute("viewBox", `${st.vx} ${st.vy} ${cw / st.zoom} ${ch / st.zoom}`);
    st.ov.querySelector(".eled-zoom").textContent = Math.round(st.zoom * 100) + " %";
  }
  function fit() {
    const r = st.stage.getBoundingClientRect();
    const cw = Math.max(50, r.width), ch = Math.max(50, r.height);
    st.zoom = clamp(Math.min(cw / st.W, ch / st.H) * 0.96, ZMIN, ZMAX);
    st.vx = (st.W - cw / st.zoom) / 2; st.vy = (st.H - ch / st.zoom) / 2;
    if (st.W * st.zoom > cw) st.vx = -10; if (st.H * st.zoom > ch) st.vy = -10;
    applyView();
  }
  function zoomAt(z, cx, cy) {
    const r = st.stage.getBoundingClientRect();
    if (cx === undefined) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const m = toModel(cx, cy);
    st.zoom = clamp(z, ZMIN, ZMAX);
    st.vx = m.x - (cx - r.left) / st.zoom; st.vy = m.y - (cy - r.top) / st.zoom;
    applyView();
  }
  function toModel(cx, cy) { const r = st.stage.getBoundingClientRect(); return { x: st.vx + (cx - r.left) / st.zoom, y: st.vy + (cy - r.top) / st.zoom }; }
  function centerOn(id) {
    const it = st.items.find(x => x.id === id); if (!it) return;
    const r = st.stage.getBoundingClientRect(), cw = r.width / st.zoom, ch = r.height / st.zoom;
    const cx = (it.x0 + it.x1) / 2, cy = (it.y0 + it.y1) / 2;
    if (cx < st.vx || cx > st.vx + cw || cy < st.vy || cy > st.vy + ch) { st.vx = cx - cw / 2; st.vy = cy - ch / 2; applyView(); }
  }
  function focusObj(id) {
    const t = typeOf(id), i = inst();
    if (st.view === "position") { const p = i.vues.position.pos[id]; if (p && p.plan !== st.planId) { st.planId = p.plan; updBar(); renderTodo(); } }
    if (st.view === "tableau" && t === "device") { const d = ix().dev(id); if (d.tableau !== st.tabId) { st.tabId = d.tableau; updBar(); renderTodo(); } }
    if (st.view === "tableau" && t === "tableau" && id !== st.tabId) { st.tabId = id; updBar(); }
    st.sel = [id]; render(); renderProps(); centerOn(id);
  }

  /* ---------------- sélection ---------------- */
  function setSel(ids, emit = true) {
    st.sel = Array.from(new Set(ids)).filter(id => typeOf(id));
    render(); renderProps();
    if (emit && st.sel.length === 1) { st.selfSel = true; try { Elec.emit("select", { type: typeOf(st.sel[0]), id: st.sel[0] }); } finally { st.selfSel = false; } }
    if (st.sel.length && window.matchMedia && window.matchMedia("(max-width:900px)").matches) { /* panneau propriétés à la demande sur mobile */ }
  }
  const movable = t => (st.view === "uni" ? ["device", "circuit", "point"] : st.view === "position" ? ["point", "tableau"] : ["device"]).includes(t);

  /* ---------------- canevas : pointeurs ---------------- */
  function bindStage() {
    const s = st.stage;
    s.addEventListener("pointerdown", e => {
      if (e.button > 0 && e.pointerType === "mouse" && e.button !== 1) return;
      s.setPointerCapture(e.pointerId);
      st.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (st.ptrs.size === 2) { cancelDrag(); const [a, b] = Array.from(st.ptrs.values()); st.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: st.zoom, m: toModel((a.x + b.x) / 2, (a.y + b.y) / 2) }; return; }
      if (st.ptrs.size > 2) return;
      const m = toModel(e.clientX, e.clientY);
      const g = e.target.closest && e.target.closest("[data-id]");
      const id = g && g.getAttribute("data-id");
      if (e.button === 1) { st.drag = { kind: "pan", sx: e.clientX, sy: e.clientY, vx: st.vx, vy: st.vy, moved: false }; return; }
      if (id && typeOf(id)) {
        const add = e.shiftKey || e.ctrlKey || e.metaKey;
        if (add) { setSel(st.sel.includes(id) ? st.sel.filter(x => x !== id) : st.sel.concat(id)); return; }
        if (!st.sel.includes(id)) setSel([id]);
        const ids = st.sel.filter(x => movable(typeOf(x)));
        st.drag = { kind: "move", id, start: m, sx: e.clientX, sy: e.clientY, ids, moved: false, els: null };
      } else if (st.marquee || (e.shiftKey && e.pointerType === "mouse")) {
        st.drag = { kind: "marquee", start: m, moved: false, add: e.shiftKey };
      } else {
        st.drag = { kind: "pan", sx: e.clientX, sy: e.clientY, vx: st.vx, vy: st.vy, moved: false };
      }
    });
    s.addEventListener("pointermove", e => {
      if (!st.ptrs.has(e.pointerId)) return;
      st.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (st.pinch && st.ptrs.size >= 2) {
        const [a, b] = Array.from(st.ptrs.values()), r = s.getBoundingClientRect();
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        st.zoom = clamp(st.pinch.z * d / st.pinch.d, ZMIN, ZMAX);
        st.vx = st.pinch.m.x - (cx - r.left) / st.zoom; st.vy = st.pinch.m.y - (cy - r.top) / st.zoom;
        applyView(); return;
      }
      const dg = st.drag; if (!dg) return;
      const far = Math.hypot(e.clientX - (dg.sx ?? e.clientX), e.clientY - (dg.sy ?? e.clientY)) > 4;
      if (dg.kind === "pan") { if (far) dg.moved = true; st.vx = dg.vx - (e.clientX - dg.sx) / st.zoom; st.vy = dg.vy - (e.clientY - dg.sy) / st.zoom; s.classList.add("panning"); applyView(); }
      else if (dg.kind === "move") {
        if (!dg.moved && !far) return;
        if (!dg.moved) { dg.moved = true; dg.els = dragEls(dg.ids); }
        const m = toModel(e.clientX, e.clientY); dg.dx = m.x - dg.start.x; dg.dy = m.y - dg.start.y;
        for (const [el, tr] of dg.els) el.setAttribute("transform", `translate(${dg.dx},${dg.dy}) ${tr}`);
      } else if (dg.kind === "marquee") {
        const m = toModel(e.clientX, e.clientY); dg.moved = true; dg.end = m;
        let r = st.svg.querySelector("#elecMarq");
        if (!r) { r = document.createElementNS("http://www.w3.org/2000/svg", "rect"); r.id = "elecMarq"; r.setAttribute("fill", "#d9531a"); r.setAttribute("fill-opacity", ".08"); r.setAttribute("stroke", "#d9531a"); r.setAttribute("stroke-dasharray", "4 3"); r.setAttribute("vector-effect", "non-scaling-stroke"); st.svg.appendChild(r); }
        r.setAttribute("x", Math.min(dg.start.x, m.x)); r.setAttribute("y", Math.min(dg.start.y, m.y)); r.setAttribute("width", Math.abs(m.x - dg.start.x)); r.setAttribute("height", Math.abs(m.y - dg.start.y));
      }
    });
    const up = e => {
      st.ptrs.delete(e.pointerId);
      if (st.pinch) { if (st.ptrs.size < 2) st.pinch = null; st.drag = null; return; }
      const dg = st.drag; st.drag = null; s.classList.remove("panning");
      if (!dg || e.type === "pointercancel") { if (dg && dg.kind === "move" && dg.moved) render(); return; }
      if (dg.kind === "pan" && !dg.moved && st.sel.length) setSel([]);
      if (dg.kind === "move" && dg.moved) dropMove(dg, toModel(e.clientX, e.clientY));
      if (dg.kind === "marquee" && dg.end) {
        const a = dg.start, b = dg.end, x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
        const hit = st.items.filter(it => it.x0 < x1 && it.x1 > x0 && it.y0 < y1 && it.y1 > y0 && it.type !== "tableau" || (it.type === "tableau" && st.view === "position" && it.x0 < x1 && it.x1 > x0 && it.y0 < y1 && it.y1 > y0)).map(it => it.id);
        setSel(dg.add ? st.sel.concat(hit) : hit);
      }
    };
    s.addEventListener("pointerup", up); s.addEventListener("pointercancel", up);
    s.addEventListener("wheel", e => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) zoomAt(st.zoom * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0025)), e.clientX, e.clientY);
      else { const k = e.deltaMode ? 30 : 1; st.vx += (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * k / st.zoom; st.vy += (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * k / st.zoom; applyView(); }
    }, { passive: false });
    s.addEventListener("dblclick", e => { const g = e.target.closest && e.target.closest("[data-id]"); if (g) { st.props.classList.add("open"); const f = st.props.querySelector("input,select"); if (f) f.focus(); } });
  }
  function dragEls(ids) {
    const all = new Set(ids);
    if (st.view === "uni") for (const id of ids) { if (typeOf(id) === "device") descendants(id).concat(id).forEach(d => { all.add(d); ix().circuitsOfDev(d).forEach(c => { all.add(c.id); ix().pointsOf(c.id).forEach(p => all.add(p.id)); }); }); if (typeOf(id) === "circuit") ix().pointsOf(id).forEach(p => all.add(p.id)); }
    const out = [];
    for (const id of all) st.svg.querySelectorAll(`[data-id="${cssq(id)}"]`).forEach(el => { if (el.getAttribute("data-type") !== "tableau" || st.view !== "uni") out.push([el, el.getAttribute("transform") || ""]); });
    return out;
  }
  const cssq = s => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/"/g, '\\"'));
  function cancelDrag() { if (st.drag && st.drag.kind === "move" && st.drag.els) for (const [el, tr] of st.drag.els) el.setAttribute("transform", tr); st.drag = null; }
  const snap = v => { const g = gridStep(); return Math.round((st.grid && g ? Math.round(v / g) * g : v) * 10) / 10; };

  /* ---------------- unifilaire : cibles de dépôt ---------------- */
  function uniColAt(m) {
    const U = Elec.UNI;
    let best = null;
    for (const c of st.L.cols) {
      if (m.x < c.x - 30 || m.x > c.x + U.COL - 20) continue;
      if (m.y < c.y0 - 10 || m.y > c.y1 + U.PITCH) continue;
      if (!best || Math.abs(m.x - c.x) < Math.abs(m.x - best.x)) best = c;
    }
    if (!best) return null;
    const pts = st.L.items.filter(it => it.type === "point" && it.circuit === best.circuit);
    return { circuit: best.circuit, index: pts.filter(p => p.y < m.y).length };
  }
  function uniDevAbove(m, exclude) {
    const U = Elec.UNI; let best = null;
    for (const it of st.L.items) {
      if (it.type !== "device" || (exclude && exclude.has(it.id))) continue;
      if (m.x < it.x - 40 || m.x > it.x + U.COL - 30) continue;
      if (m.y <= it.y || m.y > it.y + U.ROWH * 1.6) continue;
      if (!best || it.y > best.y) best = it;
    }
    return best ? ix().dev(best.id) : null;
  }

  /* ---------------- déplacement (dépôt d'objets existants) ---------------- */
  function dropMove(dg, m) {
    const i = inst(), ids = dg.ids; const dx = dg.dx || 0, dy = dg.dy || 0;
    if (!ids.length) { render(); return; }
    if (st.view === "uni") {
      const one = ids.length === 1 ? ids[0] : null, t = one && typeOf(one);
      if (t === "point") { const tgt = uniColAt(m); if (tgt) { const p = ix().point(one); return commit(() => movePoint(p, tgt.circuit, tgt.index)); } }
      if (t === "device") {
        const ex = new Set([one, ...descendants(one)]); const tgt = uniDevAbove(m, ex); const d = ix().dev(one);
        if (tgt && tgt.id !== d.parent) return commit(() => { const old = d.tableau; d.parent = tgt.id; if (tgt.tableau !== old) [one, ...descendants(one)].forEach(x => { const o = ix().dev(x); if (o.tableau === old) o.tableau = tgt.tableau; }); toastE(`${d.repere || "Appareil"} placé en aval de ${tgt.repere || "l'appareil"}`); });
      }
      if (t === "circuit") { const c = ix().circ(one); const tgt = uniDevAbove(m, null); if (tgt && tgt.id !== c.device && !ix().childrenDev(tgt.id).length) return commit(() => { c.device = tgt.id; toastE(`Circuit ${c.lettre} protégé par ${tgt.repere || "l'appareil"}`); }); }
      // déplacement libre : positions manuelles
      return commit(() => {
        const vu = i.vues.uni; vu.manuel = true; vu.pos = vu.pos || {};
        const all = new Set(ids);
        for (const id of ids) if (typeOf(id) === "device") descendants(id).concat(id).forEach(d => { all.add(d); ix().circuitsOfDev(d).forEach(c => all.add(c.id)); });
        for (const id of all) { const it = st.L.items.find(x => x.id === id); if (!it || it.type === "point" && all.has(it.circuit)) continue; vu.pos[id] = { x: snap(it.x + dx), y: snap(it.y + dy) }; }
      });
    }
    if (st.view === "position") {
      const p = planOf(); const F = Elec.planFrame(p);
      return commit(() => { for (const id of ids) { const q = i.vues.position.pos[id]; if (!q) continue; q.x = clamp(snap(q.x + dx), 0, F.W); q.y = clamp(snap(q.y + dy), 0, F.H); } });
    }
    if (st.view === "tableau") {
      const id = dg.id, cell = st.TL.cells.find(c => c.id === id); if (!cell) { render(); return; }
      const grab = slotAt(dg.start); const tgt = slotAt(m);
      if (!tgt) { render(); return; }
      const ns = tgt.slot - (grab ? grab.slot - cell.slot : 0), nr = tgt.rangee;
      return placeInTableau(id, nr, ns) || render();
    }
  }
  function slotAt(m) {
    const T = Elec.TAB; if (!st.TL) return null;
    const si = Math.floor((m.x - T.PADX) / T.MOD), ri = Math.floor((m.y - (T.HEAD + 24)) / T.ROW);
    if (ri < 0 || ri >= st.TL.rows || si < -4 || si >= st.TL.modules + 4) return null;
    return { rangee: ri, slot: si };
  }
  function freezeTableau() {
    const pos = inst().vues.tableau.pos;
    for (const c of Elec.layoutTableau(inst(), st.tabId).cells) if (!pos[c.id]) pos[c.id] = { rangee: c.rangee, slot: c.slot };
  }
  function placeInTableau(id, r, s) {
    const i = inst(), d = ix().dev(id), n = Elec.devModules(d), L = st.TL;
    s = clamp(s, 0, L.modules - n);
    const occ = new Set(); for (let k = 0; k < n; k++) { const v = L.grid[r][s + k]; if (v && v !== id) occ.add(v); }
    const cur = L.cells.find(c => c.id === id);
    if (occ.size === 1 && cur) {
      const other = Array.from(occ)[0], oc = L.cells.find(c => c.id === other);
      if (oc && oc.n === n && oc.slot === s) return commit(() => { freezeTableau(); const P = i.vues.tableau.pos; P[other] = { rangee: cur.rangee, slot: cur.slot }; P[id] = { rangee: r, slot: s }; });
    }
    if (occ.size) { toastE("Emplacement occupé : " + n + " module(s) libre(s) nécessaire(s)."); return false; }
    return commit(() => { freezeTableau(); i.vues.tableau.pos[id] = { rangee: r, slot: s }; if (d.tableau !== st.tabId) d.tableau = st.tabId; });
  }

  /* ---------------- bibliothèque ---------------- */
  function bindLib() {
    const lib = st.lib;
    lib.querySelector("input").addEventListener("input", () => renderLib());
    lib.addEventListener("pointerdown", e => {
      const b = e.target.closest("[data-sym],[data-place]"); if (!b || e.button > 0) return;
      const ld = { el: b, sym: b.dataset.sym || null, place: b.dataset.place || null, sx: e.clientX, sy: e.clientY, id: e.pointerId, ghost: null };
      st.libDrag = ld;
      const mv = ev => {
        if (ev.pointerId !== ld.id) return;
        if (!ld.ghost && Math.hypot(ev.clientX - ld.sx, ev.clientY - ld.sy) > 6) {
          try { b.setPointerCapture(ev.pointerId); } catch (x) { }
          ld.ghost = document.createElement("div"); ld.ghost.className = "eled-ghost";
          ld.ghost.innerHTML = ld.sym ? symIcon(ld.sym) : `<b class="mono" style="font-size:.8rem">${E_(b.querySelector("b") ? b.querySelector("b").textContent : "?")}</b>`;
          document.body.appendChild(ld.ghost);
          if (window.matchMedia && window.matchMedia("(max-width:900px)").matches) lib.classList.remove("open");
        }
        if (ld.ghost) { ev.preventDefault(); ld.ghost.style.left = ev.clientX + "px"; ld.ghost.style.top = ev.clientY + "px"; }
      };
      const end = ev => {
        if (ev.pointerId !== ld.id) return;
        window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end);
        st.libDrag = null;
        if (!ld.ghost) return; // simple clic : géré par "click"
        ld.ghost.remove();
        b.dataset.dragged = "1"; setTimeout(() => { delete b.dataset.dragged; }, 50);
        if (ev.type === "pointercancel") return;
        const r = st.stage.getBoundingClientRect();
        if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
        const m = toModel(ev.clientX, ev.clientY);
        if (ld.sym) dropNew(ld.sym, m); else dropPlace(ld.place, m);
      };
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
    });
    lib.addEventListener("click", e => {
      const b = e.target.closest("[data-sym],[data-place]"); if (!b || b.dataset.dragged) return;
      if (b.dataset.sym) addDefault(b.dataset.sym);
      else { const id = b.dataset.place; if (st.view === "position") { const p = planOf(); if (p) { const F = Elec.planFrame(p); const r = st.stage.getBoundingClientRect(); const m = toModel(r.left + r.width / 2, r.top + r.height / 2); dropPlace(id, { x: clamp(m.x, 0, F.W), y: clamp(m.y, 0, F.H) }); } } else if (st.view === "tableau") dropPlace(id, null); }
    });
  }
  function symIcon(id) {
    const s = symOf(id), vue = SYMVUE[st ? st.view : "uni"];
    const v = s && s.vues && s.vues.includes(vue) ? vue : (s && s.vues && s.vues[0]) || "uni";
    const w = (s && +s.w) || 30, h = (s && +s.h) || 30, m = Math.max(w, h * 1.3) / 2 + 3;
    return `<svg viewBox="${-m} ${-m / 1.3} ${2 * m} ${2 * m / 1.3}" aria-hidden="true">${Elec.symMarkup(id, w, h, { stroke: "currentColor", fill: "none", vue: v, poles: 2 })}</svg>`;
  }
  function renderLib() {
    const q = st.lib.querySelector("input").value.trim().toLowerCase(), vue = SYMVUE[st.view];
    const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    let list = symList().filter(s => (s.vues || []).includes(vue));
    if (st.view === "tableau") list = list.filter(s => devKindOf(s));
    if (st.view === "position") list = list.filter(s => isPointSym(s) || s.id === "tableau");
    if (q) list = list.filter(s => fold(s.nom + " " + s.id + " " + (s.famille || "")).includes(fold(q)));
    const fam = {}; for (const s of list) (fam[s.famille || "autres"] = fam[s.famille || "autres"] || []).push(s);
    const box = st.lib.querySelector(".eled-libl");
    box.innerHTML = list.length ? Object.keys(fam).map(f => `<h4 style="grid-column:1/-1;margin:6px 2px 0">${E_(f)}</h4>` + fam[f].map(s => `<button class="eled-li" data-sym="${E_(s.id)}" title="${E_(s.nom)}">${symIcon(s.id)}<span>${E_(Elec.symShortName ? Elec.symShortName(s.id) : s.nom)}</span></button>`).join("")).join("") : `<div class="note" style="grid-column:1/-1;padding:8px">Aucun symbole.</div>`;
  }
  function renderTodo() {
    if (!st) return;
    const box = st.lib.querySelector(".eled-todo-wrap"), i = inst(), x = ix();
    if (st.view === "position") {
      const p = planOf(); if (!p) { box.innerHTML = ""; return; }
      const pos = i.vues.position.pos;
      const pts = i.points.filter(q => !pos[q.id]);
      const lv = l => (x.local(l) || {}).niveau || "";
      pts.sort((a, b) => (lv(b.local) === p.niveau) - (lv(a.local) === p.niveau) || natural((x.circ(a.circuit) || {}).lettre || "", (x.circ(b.circuit) || {}).lettre || "") || a.ordre - b.ordre);
      const tabs = i.tableaux.filter(t => !pos[t.id]);
      box.innerHTML = `<h4>À placer (${pts.length + tabs.length})</h4><div class="eled-todo">` +
        tabs.map(t => `<button data-place="${E_(t.id)}"><b>${E_(t.repere || "+T")}</b>${E_(t.nom || "Tableau")}</button>`).join("") +
        pts.slice(0, 400).map(q => `<button data-place="${E_(q.id)}" class="${lv(q.local) === p.niveau ? "here" : ""}"><b>${E_(Elec.ref(q, i))}</b>${E_(q.nom || (x.local(q.local) || {}).nom || (Elec.symShortName ? Elec.symShortName(Elec.symIdOf(q)) : q.kind))}</button>`).join("") +
        (pts.length + tabs.length ? "" : `<div class="note">Tous les points sont placés.</div>`) + `</div>`;
    } else if (st.view === "tableau" && st.tabId) {
      const L = Elec.layoutTableau(i, st.tabId);
      box.innerHTML = L.overflow.length ? `<h4>À placer (${L.overflow.length})</h4><div class="eled-todo">` + L.overflow.map(id => { const d = x.dev(id); return `<button data-place="${E_(id)}"><b>${E_(d.repere || "—")}</b>${E_(Elec.KIND_NAMES[d.kind] || d.kind)}</button>`; }).join("") + `</div>` : "";
    } else box.innerHTML = "";
  }

  /* ---------------- création depuis la bibliothèque ---------------- */
  function dropNew(symId, m) {
    const s = symOf(symId) || symList().find(x => x.id === symId); if (!s) return;
    const i = inst();
    if (st.view === "uni") {
      const col = isPointSym(s) ? uniColAt(m) : null;
      if (col) return commit(() => { const p = newPoint(col.circuit, s.id, col.index); st.sel = [p.id]; });
      if (s.id === "tableau") {
        const up = uniDevAbove(m, null);
        if (!up) { toastE("Déposez le tableau sous l'appareil qui l'alimente."); return; }
        return commit(() => { const prot = PROT.includes(up.kind) ? up : newDevice("disj", up, up.tableau); const t = newTableau(); t.alimentePar = null; let c = ix().circuitsOfDev(prot.id).find(c => !ix().pointsOf(c.id).length && !c.alimenteTableau); if (!c) c = newCircuit(prot); Object.assign(c, { usage: "tableau", alimenteTableau: t.id, nom: "Alim. " + t.nom, cable: Object.assign(c.cable || {}, { section: 6 }) }); const d = newDevice("interrupteur", null, t.id); st.sel = [t.id]; Elec.invalidate(); void d; });
      }
      const kind = devKindOf(s);
      if (!kind) { toastE(isPointSym(s) ? "Déposez le point sur la colonne d'un circuit." : "Symbole non utilisable dans l'unifilaire."); return; }
      const up = uniDevAbove(m, null);
      return commit(() => {
        const tab = up ? up.tableau : (i.tableaux[0] || newTableau()).id;
        const d = newDevice(kind, up, tab);
        if (!up && kind !== "branchement" && kind !== "compteur") { i.vues.uni.pos[d.id] = { x: snap(m.x), y: snap(m.y) }; }
        st.sel = [d.id];
      });
    }
    if (st.view === "position") {
      const p = planOf(); if (!p) { toastE("Importez d'abord le scan du niveau."); return; }
      const F = Elec.planFrame(p); if (m.x < 0 || m.y < 0 || m.x > F.W || m.y > F.H) { toastE("Déposez le symbole sur le plan."); return; }
      const at = { plan: p.id, x: snap(m.x), y: snap(m.y), rot: 0 };
      if (s.id === "tableau") {
        const free = i.tableaux.filter(t => !i.vues.position.pos[t.id]);
        if (!free.length) { toastE("Tous les tableaux sont déjà placés."); return; }
        if (free.length === 1) return commit(() => { i.vues.position.pos[free[0].id] = at; st.sel = [free[0].id]; });
        return askForm("Placer quel tableau ?", `<label class="f full">Tableau<select name="t">${free.map(t => `<option value="${E_(t.id)}">${E_((t.repere || "") + " " + (t.nom || ""))}</option>`).join("")}</select></label>`).then(r => { if (r && st) commit(() => { i.vues.position.pos[r.t] = at; st.sel = [r.t]; }); });
      }
      if (!i.circuits.length) { toastE("Créez d'abord un circuit dans l'unifilaire."); return; }
      const locs = i.locaux.filter(l => !p.niveau || l.niveau === p.niveau);
      const lastC = st.lastCircuit && ix().circ(st.lastCircuit) ? st.lastCircuit : "";
      return askForm(`Nouveau point : ${Elec.symShortName ? Elec.symShortName(s.id) : s.nom}`,
        `<label class="f full">Circuit<select name="c">${i.circuits.slice().sort((a, b) => natural(a.lettre, b.lettre)).map(c => `<option value="${E_(c.id)}"${c.id === lastC ? " selected" : ""}>${E_(c.lettre + " — " + (c.nom || "sans nom"))}</option>`).join("")}</select></label>
         <label class="f full">Local<select name="l"><option value="">—</option>${locs.map(l => `<option value="${E_(l.id)}">${E_(l.nom)}</option>`).join("")}</select></label>
         <label class="f full">Désignation (facultatif)<input name="n" maxlength="60"></label>`).then(r => {
        if (!r || !st) return;
        st.lastCircuit = r.c;
        commit(() => { const pt = newPoint(r.c, s.id, null, { local: r.l || "", nom: r.n || "" }); i.vues.position.pos[pt.id] = at; st.sel = [pt.id]; });
      });
    }
    if (st.view === "tableau") {
      if (!st.tabId) { toastE("Créez d'abord un tableau."); return; }
      const kind = devKindOf(s); if (!kind) return;
      const tgt = m ? slotAt(m) : null;
      const n = Elec.devModules({ kind, poles: 2 });
      const L = st.TL; let r = tgt ? tgt.rangee : -1, sl = tgt ? clamp(tgt.slot, 0, L.modules - n) : -1;
      const fits = (rr, ss) => rr >= 0 && ss >= 0 && ss + n <= L.modules && L.grid[rr].slice(ss, ss + n).every(v => v === null);
      if (!fits(r, sl)) { if (tgt) { toastE("Emplacement occupé."); return; } const f = L.free.find(f => fits(f.rangee, f.slot)); if (!f) { toastE("Plus de place libre dans ce tableau."); return; } r = f.rangee; sl = f.slot; }
      const devs = ix().devicesOfTab(st.tabId).concat(i.devices.filter(d => d.tableau !== st.tabId));
      const def = devs.filter(d => d.kind === "diff" && d.tableau === st.tabId).pop();
      return askForm(`Nouvel appareil : ${Elec.KIND_NAMES[kind] || s.nom}`, `<label class="f full">Alimenté par (amont)<select name="p"><option value="">— aucun (tête de tableau)</option>${devs.map(d => `<option value="${E_(d.id)}"${def && d.id === def.id ? " selected" : ""}>${E_((d.repere || "—") + " " + (Elec.KIND_NAMES[d.kind] || d.kind) + (d.tableau !== st.tabId ? " (autre tableau)" : ""))}</option>`).join("")}</select></label>`).then(res => {
        if (!res || !st) return;
        commit(() => { freezeTableau(); const d = newDevice(kind, res.p ? ix().dev(res.p) : null, st.tabId); i.vues.tableau.pos[d.id] = { rangee: r, slot: sl }; st.sel = [d.id]; });
      });
    }
  }
  function dropPlace(id, m) {
    const i = inst(), t = typeOf(id); if (!t) return;
    if (st.view === "position") {
      const p = planOf(); if (!p) return; const F = Elec.planFrame(p);
      if (m.x < 0 || m.y < 0 || m.x > F.W || m.y > F.H) { toastE("Déposez le point sur le plan."); return; }
      return commit(() => { i.vues.position.pos[id] = { plan: p.id, x: snap(m.x), y: snap(m.y), rot: 0 }; st.sel = [id]; });
    }
    if (st.view === "tableau" && t === "device") {
      const tgt = m ? slotAt(m) : null; const n = Elec.devModules(ix().dev(id));
      if (tgt) return placeInTableau(id, tgt.rangee, tgt.slot);
      const f = st.TL.free.find(f => f.slot + n <= st.TL.modules && st.TL.grid[f.rangee].slice(f.slot, f.slot + n).every(v => v === null));
      if (!f) { toastE("Plus de place libre dans ce tableau."); return; }
      return placeInTableau(id, f.rangee, f.slot);
    }
  }
  function addDefault(symId) {
    const s = symOf(symId) || symList().find(x => x.id === symId); if (!s) return;
    const i = inst(), one = st.sel.length === 1 ? st.sel[0] : null, t = one && typeOf(one);
    if (st.view === "uni") {
      if (isPointSym(s) && (t === "point" || t === "circuit")) {
        const cid = t === "circuit" ? one : ix().point(one).circuit;
        const idx = t === "point" ? ix().point(one).ordre : null;
        return commit(() => { const p = newPoint(cid, s.id, idx); st.sel = [p.id]; });
      }
      const kind = devKindOf(s);
      if (kind && (t === "device" || !i.devices.length)) return commit(() => { const up = t === "device" ? ix().dev(one) : null; const d = newDevice(kind, up, up ? up.tableau : (i.tableaux[0] || newTableau()).id); st.sel = [d.id]; });
      toastE(isPointSym(s) ? "Sélectionnez un circuit ou un point, ou glissez le symbole sur une colonne." : "Sélectionnez l'appareil amont, ou glissez le symbole sous lui.");
      return;
    }
    if (st.view === "position") { const p = planOf(); if (!p) return; const r = st.stage.getBoundingClientRect(); const F = Elec.planFrame(p); const m = toModel(r.left + r.width / 2, r.top + r.height / 2); return dropNew(symId, { x: clamp(m.x, 0, F.W), y: clamp(m.y, 0, F.H) }); }
    if (st.view === "tableau") return dropNew(symId, null);
  }

  function askForm(title, html) {
    return new Promise(res => {
      let done = false;
      modal(`<h3>${E_(title)}</h3><form class="form eled-ask" style="grid-template-columns:1fr">${html}</form><div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-no>Annuler</button><button class="btn primary" type="button" data-ok>Valider</button></div>`, m => {
        const f = m.querySelector("form");
        const ok = () => { if (done) return; done = true; const o = {}; f.querySelectorAll("[name]").forEach(el => { o[el.name] = el.type === "checkbox" ? el.checked : el.value; }); closeModal(); res(o); };
        m.querySelector("[data-ok]").onclick = ok; f.onsubmit = e => { e.preventDefault(); ok(); };
        m.querySelector("[data-no]").onclick = () => { done = true; closeModal(); res(null); };
        const first = f.querySelector("select,input"); if (first) first.focus();
        const mo = new MutationObserver(() => { if (!document.body.contains(f)) { mo.disconnect(); if (!done) { done = true; res(null); } } });
        mo.observe(document.body, { childList: true, subtree: true });
      });
    });
  }

  /* ---------------- clavier ---------------- */
  function keydown(e) {
    if (!st) return;
    const tag = (e.target && e.target.tagName) || "";
    const mr = document.getElementById("modalRoot");
    if (mr && mr.children.length) return;
    if (document.querySelector(".eled-cal")) return;
    if (/INPUT|SELECT|TEXTAREA/.test(tag) || (e.target && e.target.isContentEditable)) { if (e.key === "Escape") e.target.blur(); return; }
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (mod && (k === "y" || (k === "z" && e.shiftKey))) { e.preventDefault(); redo(); }
    else if (mod && k === "c") { if (st.sel.length) { e.preventDefault(); copySel(); } }
    else if (mod && k === "v") { if (st.clip) { e.preventDefault(); paste(); } }
    else if (mod && k === "d") { e.preventDefault(); const c = selCircuit(); if (c) dupCircuit(c); }
    else if (mod && k === "a") { e.preventDefault(); setSel(st.items.filter(x => x.type !== "tableau").map(x => x.id)); }
    else if (e.key === "Delete" || e.key === "Backspace") { if (st.sel.length) { e.preventDefault(); deleteSel(); } }
    else if (e.key === "Escape") { e.preventDefault(); if (st.drag) { cancelDrag(); } else if (st.sel.length) setSel([]); else Elec.closeEditor(); }
    else if (e.key.startsWith("Arrow")) { if (st.sel.length) { e.preventDefault(); arrow(e.key, e.shiftKey); } }
    else if (k === "r" && st.view === "position") rotateSel();
    else if (k === "+" || k === "=") zoomAt(st.zoom * 1.25);
    else if (k === "-") zoomAt(st.zoom / 1.25);
    else if (k === "0") fit();
  }
  function arrow(key, big) {
    const i = inst(), d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[key];
    if (st.view === "uni") {
      if (st.sel.length === 1 && typeOf(st.sel[0]) === "point" && d[1]) { const p = ix().point(st.sel[0]); return commit(() => movePoint(p, p.circuit, p.ordre - 1 + d[1])); }
      if (st.sel.length === 1 && typeOf(st.sel[0]) === "point" && d[0]) {
        const p = ix().point(st.sel[0]); const cols = st.L.cols.slice().sort((a, b) => a.x - b.x); const k = cols.findIndex(c => c.circuit === p.circuit); const c = cols[k + d[0]];
        if (c) return commit(() => movePoint(p, c.circuit, p.ordre - 1));
        return;
      }
      const step = (big ? 5 : 1) * 10;
      return commit(() => { const vu = i.vues.uni; vu.manuel = true; for (const id of st.sel) { const it = st.L.items.find(x => x.id === id); if (it && it.type !== "point") vu.pos[id] = { x: it.x + d[0] * step, y: it.y + d[1] * step }; } });
    }
    if (st.view === "position") { const g = (gridStep() || 5) * (big ? 5 : 1); return commit(() => { for (const id of st.sel) { const q = i.vues.position.pos[id]; if (q) { q.x += d[0] * g; q.y += d[1] * g; } } }); }
    if (st.view === "tableau" && st.sel.length === 1) { const c = st.TL.cells.find(c => c.id === st.sel[0]); if (c) placeInTableau(c.id, clamp(c.rangee + d[1], 0, st.TL.rows - 1), c.slot + d[0] * (d[0] > 0 ? c.n : 1)); }
  }
  function rotateSel() {
    const pos = inst().vues.position.pos; const ids = st.sel.filter(id => pos[id]);
    if (!ids.length) { toastE("Sélectionnez un point placé sur le plan."); return; }
    commit(() => ids.forEach(id => { pos[id].rot = ((+pos[id].rot || 0) + 90) % 360; }));
  }

  /* ---------------- copier / coller / dupliquer / supprimer ---------------- */
  function copySel() {
    const i = inst(), x = ix();
    const pts = st.sel.filter(id => typeOf(id) === "point").map(id => JSON.parse(JSON.stringify(x.point(id))));
    const devs = st.sel.filter(id => typeOf(id) === "device").map(id => id);
    const circs = st.sel.filter(id => typeOf(id) === "circuit");
    const pos = {}; for (const p of pts) if (i.vues.position.pos[p.id]) pos[p.id] = Object.assign({}, i.vues.position.pos[p.id]);
    st.clip = { pts, devs, circs, pos };
    toastE(`${pts.length + devs.length + circs.length} objet(s) copié(s)`, 1200);
  }
  function paste() {
    const c = st.clip, i = inst();
    commit(() => {
      const sel = [];
      const tgtC = selCircuit();
      const one = st.sel.length === 1 && typeOf(st.sel[0]) === "point" ? ix().point(st.sel[0]) : null;
      let at = one ? one.ordre : null;
      for (const p of c.pts) {
        const cid = tgtC || p.circuit; if (!ix().circ(cid)) continue;
        const np = newPoint(cid, p.kind, at, Object.assign({}, p, { id: undefined, circuit: cid, ordre: 0 }));
        np.id = Elec.newId("p"); Elec.invalidate(); if (at != null) at++;
        const op = c.pos[p.id];
        if (st.view === "position" && op && op.plan === st.planId) { const off = Elec.posSymSize(planOf()); i.vues.position.pos[np.id] = Object.assign({}, op, { x: op.x + off, y: op.y + off }); }
        sel.push(np.id);
      }
      for (const cid of c.circs) if (ix().circ(cid)) sel.push(dupCircuitRaw(cid).id);
      for (const did of c.devs) { const d = ix().dev(did); if (!d) continue; const nd = Object.assign(JSON.parse(JSON.stringify(d)), { id: Elec.newId("d"), repere: nextRepere(d.kind) }); i.devices.push(nd); Elec.invalidate(); for (const cc of ix().circuitsOfDev(did)) dupCircuitRaw(cc.id, nd); sel.push(nd.id); }
      st.sel = sel;
    });
  }
  function selCircuit() {
    if (st.sel.length !== 1) return null; const id = st.sel[0], t = typeOf(id);
    if (t === "circuit") return id; if (t === "point") return ix().point(id).circuit;
    if (t === "device") { const cs = ix().circuitsOfDev(id); return cs.length === 1 ? cs[0].id : null; }
    return null;
  }
  function dupCircuitRaw(cid, forceDev) {
    const i = inst(), x = ix(), c = x.circ(cid), d = x.dev(c.device);
    let dev = forceDev || d;
    if (!forceDev && d && PROT.includes(d.kind) && x.circuitsOfDev(d.id).length === 1) {
      dev = Object.assign(JSON.parse(JSON.stringify(d)), { id: Elec.newId("d"), repere: nextRepere(d.kind) });
      i.devices.splice(i.devices.indexOf(d) + 1, 0, dev);
      delete i.vues.tableau.pos[dev.id];
    }
    const nc = Object.assign(JSON.parse(JSON.stringify(c)), { id: Elec.newId("c"), lettre: Elec.nextLetter(i), nom: c.nom ? c.nom + " (copie)" : "", device: dev ? dev.id : c.device, alimenteTableau: null });
    i.circuits.push(nc);
    for (const p of x.pointsOf(cid)) i.points.push(Object.assign(JSON.parse(JSON.stringify(p)), { id: Elec.newId("p"), circuit: nc.id }));
    Elec.invalidate();
    return nc;
  }
  function dupCircuit(cid) { commit(() => { const nc = dupCircuitRaw(cid); st.sel = [nc.id]; toastE(`Circuit ${nc.lettre} créé`); }); }
  async function deleteSel() {
    const ids = st.sel.slice(); if (!ids.length) return;
    const x = ix();
    const name = id => { const t = typeOf(id), o = objOf(id); return t === "point" ? "le point " + Elec.ref(o, inst()) : t === "circuit" ? "le circuit " + o.lettre : t === "device" ? "l'appareil " + (o.repere || "") : "le tableau " + (o.repere || o.nom || ""); };
    let extra = 0; for (const id of ids) { if (typeOf(id) === "device") extra += x.circuitsUnder(id).length; if (typeOf(id) === "tableau") extra += x.devicesOfTab(id).length; }
    const msg = ids.length === 1 ? `Supprimer ${name(ids[0])}${extra ? ` et tout ce qui est en aval (${extra} élément(s))` : ""} ?` : `Supprimer ${ids.length} objets${extra ? " et ce qui est en aval" : ""} ?`;
    const ok = await confirmBox(msg, "Supprimer");
    if (!ok || !st) return;
    commit(() => {
      const touched = new Set();
      for (const id of ids) { const t = typeOf(id); if (!t) continue; if (t === "point") touched.add(ix().point(id).circuit); Elec.remove(inst(), t, id); }
      touched.forEach(c => Elec.renumber(inst(), c));
      st.sel = [];
    });
  }

  /* ---------------- panneau de propriétés ---------------- */
  const opt = (v, l, cur) => `<option value="${E_(v)}"${String(cur ?? "") === String(v) ? " selected" : ""}>${E_(l)}</option>`;
  function fld(label, k, val, o = {}) {
    const id = "elp_" + k.replace(/\W/g, "_");
    const full = o.full ? " full" : "";
    if (o.opts) return `<label class="f${full}" for="${id}">${E_(label)}<select id="${id}" data-k="${k}" data-t="${o.t || "str"}">${o.opts.map(([v, l]) => opt(v, l, val)).join("")}</select></label>`;
    if (o.t === "bool") return `<label class="f check${full}"><input type="checkbox" data-k="${k}" data-t="bool"${val ? " checked" : ""}> ${E_(label)}</label>`;
    const dl = o.list ? ` list="${id}_l"` : "";
    return `<label class="f${full}" for="${id}">${E_(label)}<input id="${id}" data-k="${k}" data-t="${o.t || "str"}"${o.t === "num" ? ` type="number" inputmode="decimal" step="${o.step || "any"}"${o.min != null ? ` min="${o.min}"` : ""}${o.max != null ? ` max="${o.max}"` : ""}` : ""}${o.ph ? ` placeholder="${E_(o.ph)}"` : ""}${o.maxlength ? ` maxlength="${o.maxlength}"` : ' maxlength="80"'} value="${E_(val ?? "")}"${dl}>${o.list ? `<datalist id="${id}_l">${o.list.map(v => `<option value="${E_(v)}">`).join("")}</datalist>` : ""}</label>`;
  }
  function regimeFld(o) {
    const inh = Elec.regimeOf(inst(), Object.assign({}, o, { regime: null }));
    return fld("Régime (partie 8)", "regime", o.regime || "", { full: true, opts: [["", "Hérité : " + (Elec.REGIMES[inh] || inh)], ...Object.entries(Elec.REGIMES)] });
  }
  function alertsHtml(id) {
    const list = (st.alertList || []).filter(a => a.statut === "ouvert" && (a.objs || [a.objId]).includes(id));
    if (!list.length) return "";
    return `<h4>Alertes (${list.length})</h4>` + list.slice(0, 8).map(a => `<div class="eled-al ${E_(a.gravite)}"><b>${E_(a.ref || "")}</b>${E_(a.msg || a.titre || "")}</div>`).join("");
  }
  function renderProps() {
    if (!st) return;
    const i = inst(), x = ix(), P = st.props;
    const act = document.activeElement && P.contains(document.activeElement) ? document.activeElement.getAttribute("data-k") : null;
    let h = "";
    if (st.sel.length > 1) {
      h = `<h3>${st.sel.length} objets sélectionnés</h3><div class="row">${st.view === "position" ? `<button class="btn small" data-pa="rot">Pivoter 90°</button><button class="btn small" data-pa="unplace">Retirer du plan</button>` : ""}<button class="btn small" data-pa="copy">Copier</button><button class="btn small danger" data-pa="del">Supprimer</button></div>`;
    } else if (st.sel.length === 1) {
      const id = st.sel[0], t = typeOf(id), o = objOf(id);
      if (t === "device") {
        const isD = o.kind === "diff" || o.kind === "disjdiff", isQ = ["disj", "disjdiff", "branchement"].includes(o.kind);
        const ex = new Set([o.id, ...descendants(o.id)]);
        h = `<h3>${E_(o.repere || "Appareil")} <span class="muted" style="font-weight:400">· ${E_(Elec.KIND_NAMES[o.kind] || o.kind)}</span></h3><div class="form">
          ${fld("Repère", "repere", o.repere, { ph: "-QF1" })}${fld("Type", "kind", o.kind, { opts: Object.entries(Elec.KIND_NAMES) })}
          ${fld("Désignation", "label", o.label, { full: true })}
          ${fld("Pôles", "poles", o.poles, { t: "poles", opts: [["1", "1P"], ["1N", "1P+N"], ["2", "2P"], ["3", "3P"], ["4", "4P"]] })}${fld("In (A)", "In", o.In, { t: "num", min: 1, max: 630, list: ["6", "10", "16", "20", "25", "32", "40", "50", "63"] })}
          ${isQ || o.kind === "fusible" ? fld("Courbe", "courbe", o.courbe, { opts: o.kind === "fusible" ? [["", "—"], ["gG", "gG"], ["aM", "aM"]] : [["", "—"], ["B", "B"], ["C", "C"], ["D", "D"]] }) + fld("Pdc (kA)", "pdc", o.pdc, { t: "num", min: 1, max: 100, list: ["3", "4.5", "6", "10"] }) : ""}
          ${isD ? fld("IΔn (mA)", "idn", o.idn, { t: "num", opts: [["", "—"], ["10", "10"], ["30", "30"], ["100", "100"], ["300", "300"], ["500", "500"]] }) + fld("Type diff.", "typeDiff", o.typeDiff, { opts: [["", "—"], ["AC", "AC"], ["A", "A"], ["F", "F"], ["B", "B"]] }) + fld("Sélectif (S)", "selectif", o.selectif, { t: "bool", full: true }) : ""}
          ${fld("Marque", "marque", o.marque)}${fld("Référence", "ref", o.ref)}
          ${fld("Modules DIN", "modules", o.modules, { t: "num", min: 1, max: 12, step: 1, ph: String(Elec.devModules(Object.assign({}, o, { modules: null }))) })}
          ${fld("Tableau", "tableau", o.tableau, { opts: i.tableaux.map(t => [t.id, (t.repere || "") + " " + (t.nom || "")]) })}
          ${fld("Amont", "parent", o.parent || "", { full: true, opts: [["", "— aucun (tête)"], ...i.devices.filter(d => !ex.has(d.id)).map(d => [d.id, (d.repere || "—") + " " + (Elec.KIND_NAMES[d.kind] || d.kind)])] })}
          ${regimeFld(o)}</div>
          <div class="row">${PROT.includes(o.kind) ? `<button class="btn small" data-pa="addcirc">+ Circuit</button>` : ""}<button class="btn small" data-pa="copy">Copier</button><button class="btn small danger" data-pa="del">Supprimer</button></div>`;
      } else if (t === "circuit") {
        const cb = o.cable || {};
        h = `<h3>Circuit ${E_(o.lettre)} <span class="muted" style="font-weight:400">· ${x.pointsOf(o.id).length} point(s)</span></h3><div class="form">
          ${fld("Lettre", "lettre", o.lettre, { maxlength: 3 })}${fld("Usage", "usage", o.usage, { opts: Object.entries(USAGES) })}
          ${fld("Nom", "nom", o.nom, { full: true })}
          ${o.usage === "dedie" ? fld("Consommateur", "dedie", o.dedie, { full: true, opts: [["", "—"], ...CONSO.map(c => [c, c])] }) : ""}
          ${fld("Protection", "device", o.device, { full: true, opts: i.devices.map(d => [d.id, (d.repere || "—") + " " + Elec.devText(d)]) })}
          ${fld("Câble", "cable.type", cb.type, { list: ["XVB", "XGB", "EXVB", "XFVB", "VVB", "VOB", "H07V-U", "H07V-R", "H07V-K", "H07RN-F", "XVB-F2"] })}${fld("Conducteurs", "cable.cond", cb.cond, { list: ["3G", "4G", "5G", "2×", "3×", "4×", "5×"] })}
          ${fld("Section (mm²)", "cable.section", cb.section, { t: "num", opts: [["", "—"], ...[0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35].map(v => [String(v), String(v).replace(".", ",")])] })}${fld("Longueur (m)", "cable.longueur", cb.longueur, { t: "num", min: 0, max: 1000 })}
          ${fld("Mode de pose", "cable.pose", cb.pose, { full: true, list: ["encastré sous tube", "apparent", "goulotte", "enterré", "vide de construction", "A1", "B1", "C", "D1", "E"] })}
          ${o.usage === "tableau" ? fld("Alimente le tableau", "alimenteTableau", o.alimenteTableau || "", { full: true, opts: [["", "—"], ...i.tableaux.map(t => [t.id, (t.repere || "") + " " + (t.nom || "")])] }) : ""}
          ${regimeFld(o)}</div>
          <div class="row"><button class="btn small" data-pa="dup" title="Ctrl+D">Dupliquer le circuit</button><button class="btn small" data-pa="addpt">+ Point</button><button class="btn small danger" data-pa="del">Supprimer</button></div>`;
      } else if (t === "point") {
        const c = x.circ(o.circuit), lt = (x.local(o.local) || {}).type;
        const pos = i.vues.position.pos[o.id];
        const kinds = symList().filter(s => isPointSym(s)).map(s => [s.id, Elec.symShortName ? Elec.symShortName(s.id) : s.nom]);
        h = `<h3>Point ${E_(Elec.ref(o, i))} <span class="muted" style="font-weight:400">· ${E_(Elec.symShortName ? Elec.symShortName(Elec.symIdOf(o)) : o.kind)}</span></h3><div class="form">
          ${fld("Symbole", "kind", o.kind, { full: true, opts: kinds.some(k => k[0] === o.kind) ? kinds : [[o.kind, o.kind], ...kinds] })}
          ${fld("Désignation", "nom", o.nom, { full: true })}
          ${fld("Circuit", "circuit", o.circuit, { opts: i.circuits.slice().sort((a, b) => natural(a.lettre, b.lettre)).map(cc => [cc.id, cc.lettre + " — " + (cc.nom || "")]) })}${fld("Local", "local", o.local || "", { opts: [["", "—"], ...i.locaux.map(l => [l.id, l.nom + (l.niveau ? " (" + l.niveau + ")" : "")])] })}
          ${fld("Quantité", "qty", o.qty || 1, { t: "num", min: 1, max: 99, step: 1 })}${fld("Puissance (W)", "puissanceW", o.puissanceW, { t: "num", min: 0, max: 50000 })}
          ${fld("IP", "ip", o.ip, { list: ["IP20", "IP44", "IP45", "IP55", "IP65", "IP67"], maxlength: 6, ph: "IP44" })}${fld("Hauteur (cm)", "hauteurCm", o.hauteurCm, { t: "num", min: 0, max: 500 })}
          ${lt === "sdb" || lt === "douche" ? fld("Volume SDB", "volumeSdb", o.volumeSdb ?? "", { full: true, opts: [["", "—"], ["0", "Volume 0"], ["1", "Volume 1"], ["2", "Volume 2"], ["hors", "Hors volumes"]] }) : ""}
          ${st.view === "position" && pos ? fld("Rotation", "_rot", pos.rot || 0, { t: "num", opts: [["0", "0°"], ["90", "90°"], ["180", "180°"], ["270", "270°"]] }) : ""}
          ${regimeFld(o)}</div>
          <div class="row"><button class="btn small" data-pa="up" title="Monter (↑)"${o.ordre <= 1 ? " disabled" : ""}>↑</button><button class="btn small" data-pa="down" title="Descendre (↓)"${o.ordre >= x.pointsOf(o.circuit).length ? " disabled" : ""}>↓</button>${st.view === "position" && pos ? `<button class="btn small" data-pa="unplace">Retirer du plan</button>` : ""}<button class="btn small danger" data-pa="del">Supprimer</button></div>
          <div class="eled-kv">Circuit ${E_(c ? c.lettre : "?")} · ${E_(c && c.nom || "")} · ${pos ? "placé sur " + E_((i.plans.find(p => p.id === pos.plan) || {}).niveau || "un plan") : "non placé"}</div>`;
      } else if (t === "tableau") {
        h = tabForm(o);
      }
      h += alertsHtml(id);
    } else {
      if (st.view === "uni") h = `<h3>Schéma unifilaire</h3><div class="eled-kv">${i.devices.length} appareils · ${i.circuits.length} circuits · ${i.points.length} points</div><div class="eled-kv">Mise en page : ${i.vues.uni.manuel ? "ajustée à la main" : "automatique"}</div><p class="note">RGIE 3.1.2.2 : protections (In, courbe, IΔn, type), canalisations (type, section, conducteurs, pose), points repérés.</p>${i.vues.uni.manuel ? `<button class="btn small" data-pa="auto">Revenir à la mise en page automatique</button>` : ""}`;
      else if (st.view === "position") { const p = planOf(); h = p ? `<h3>Plan ${E_(p.niveau || "")}</h3>${planForm(p)}` : `<h3>Plan de position</h3><p class="note">Un plan par niveau : importez le scan papier (photo ou PDF), redressez-le, recadrez-le et fixez l'échelle.</p><button class="btn primary" data-pa="calib">Importer un scan</button>`; }
      else { const t = x.tab(st.tabId); h = t ? tabForm(t) : `<p class="note">Aucun tableau.</p>`; }
      if (st.alertList && st.alertList.length) { const o = st.alertList.filter(a => a.statut === "ouvert"); h += `<div class="eled-kv">${o.filter(a => a.gravite === "nc").length} non-conformité(s), ${o.filter(a => a.gravite === "av").length} point(s) à vérifier</div>`; }
    }
    P.innerHTML = h;
    if (act) { const el = P.querySelector(`[data-k="${act}"]`); if (el) el.focus(); }
  }
  function tabForm(o) {
    return `<h3>${E_((o.repere || "") + " " + (o.nom || "Tableau"))}</h3><div class="form">
      ${fld("Nom", "nom", o.nom, { full: true })}${fld("Repère", "repere", o.repere, { ph: "+TP" })}${fld("Local", "local", o.local || "", { opts: [["", "—"], ...inst().locaux.map(l => [l.id, l.nom])] })}
      ${fld("Rangées", "rangees", o.rangees, { t: "num", min: 1, max: 12, step: 1 })}${fld("Modules / rangée", "modules", o.modules, { t: "num", min: 4, max: 48, step: 1 })}
      ${fld("IP", "ip", o.ip, { maxlength: 6, ph: "IP4X", list: ["IP2X", "IP4X", "IP44", "IP55", "IP65"] })}${fld("Régime (partie 8)", "regime", o.regime || "nouveau", { opts: Object.entries(Elec.REGIMES) })}</div>
      <div class="row"><button class="btn small danger" data-pa="del">Supprimer le tableau</button></div>`;
  }
  function planForm(p) {
    const mpp = Elec.mmPerPx(p);
    return `<div class="form">${fld("Niveau", "_plan.niveau", p.niveau, { list: Array.from(new Set(inst().locaux.map(l => l.niveau).filter(Boolean))) })}${fld("Nom", "_plan.nom", p.nom)}</div>
      <div class="eled-kv">Rotation ${E_(String(p.rot || 0).replace(".", ","))}° · ${p.crop ? "recadré" : "non recadré"} · ${mpp ? "échelle : 1 px = " + E_(mpp.toFixed(1).replace(".", ",")) + " mm" : "échelle non calée"}</div>
      <div class="row"><button class="btn small" data-pa="calib">Caler le scan</button><button class="btn small danger" data-pa="delplan">Supprimer ce plan</button></div>`;
  }
  function bindProps() {
    const P = st.props;
    P.addEventListener("change", e => {
      const el = e.target.closest("[data-k]"); if (!el) return;
      const k = el.dataset.k, t = el.dataset.t;
      let v = t === "bool" ? el.checked : el.value;
      if (t === "num") {
        if (v === "") v = null;
        else { v = +String(v).replace(",", "."); const mn = el.getAttribute("min"), mx = el.getAttribute("max"); if (!Number.isFinite(v) || (mn != null && v < +mn) || (mx != null && v > +mx)) { toastE(`Valeur hors limites${mn != null ? ` (${mn} à ${mx})` : ""}.`); renderProps(); return; } }
      } else if (t === "poles") v = Elec.normPoles ? Elec.normPoles(v) : +v;
      else if (typeof v === "string") v = v.trim();
      if (k === "ip" && Elec.normIp) v = Elec.normIp(v); // stocké « IP44 »
      if (k.startsWith("_plan.")) { const p = planOf(); const f = k.slice(6); if (f === "niveau" && inst().plans.some(q => q !== p && q.niveau === v)) { toastE("Un plan existe déjà pour ce niveau."); renderProps(); return; } return commit(() => { p[f] = v; }); }
      const id = st.sel.length === 1 ? st.sel[0] : (st.view === "tableau" ? st.tabId : null); if (!id) return;
      const o = objOf(id), ty = typeOf(id);
      if (k === "_rot") return commit(() => { inst().vues.position.pos[id].rot = v || 0; });
      if (k === "lettre") { if (!v) { renderProps(); return; } if (inst().circuits.some(c => c !== o && c.lettre === v)) { toastE("Lettre déjà utilisée."); renderProps(); return; } }
      if (k === "repere" && ty === "device" && v && inst().devices.some(d => d !== o && d.repere === v)) toastE("Attention : repère déjà utilisé.", 3000);
      commit(() => {
        if (k === "circuit" && ty === "point") { movePoint(o, v, 999); return; }
        if (k === "parent" && ty === "device") { o.parent = v || null; const pd = v && ix().dev(v); if (pd && pd.tableau !== o.tableau) o.tableau = pd.tableau; return; }
        if (k === "usage" && v !== "tableau") o.alimenteTableau = null;
        if (k === "kind" && ty === "device" && PROT.includes(v) && !ix().circuitsOfDev(o.id).length && !ix().childrenDev(o.id).length) { o.kind = v; newCircuit(o); return; }
        if (k === "volumeSdb" && v !== "" && v !== "hors") v = +v;
        const ks = k.split("."); let a = o; ks.slice(0, -1).forEach(kk => { if (a[kk] == null || typeof a[kk] !== "object") a[kk] = {}; a = a[kk]; }); a[ks[ks.length - 1]] = v === "" && ["regime", "local", "volumeSdb"].includes(k) ? null : v;
        if (k === "regime" && v === "" ) o.regime = null;
      });
    });
    P.addEventListener("click", e => {
      const b = e.target.closest("[data-pa]"); if (!b) return;
      const a = b.dataset.pa, id = st.sel[0], i = inst();
      if (a === "del") { if (!st.sel.length && st.view === "tableau" && st.tabId) st.sel = [st.tabId]; deleteSel(); }
      else if (a === "copy") copySel();
      else if (a === "dup") dupCircuit(id);
      else if (a === "addpt") { const c = ix().circ(id); const k = c.usage === "eclairage" ? "lampe" : c.usage === "prises" ? "prise" : "autre"; commit(() => { const p = newPoint(c.id, symOf(k) || !Elec.sym ? k : "autre"); st.sel = [p.id]; }); }
      else if (a === "addcirc") commit(() => { const c = newCircuit(ix().dev(id)); st.sel = [c.id]; });
      else if (a === "up" || a === "down") { const p = ix().point(id); commit(() => movePoint(p, p.circuit, p.ordre - 1 + (a === "up" ? -1 : 1))); }
      else if (a === "unplace") commit(() => { st.sel.forEach(x => { delete i.vues.position.pos[x]; }); st.sel = []; });
      else if (a === "rot") rotateSel();
      else if (a === "auto") commit(() => { i.vues.uni = { pos: {}, manuel: false }; });
      else if (a === "calib") Elec.calibratePlan(st.planId);
      else if (a === "delplan") { const p = planOf(); confirmBox(`Supprimer le plan ${p.niveau || ""} ? Les points placés redeviendront « à placer ».`, "Supprimer").then(ok => { if (ok && st) commit(() => { i.plans = i.plans.filter(q => q !== p); for (const k in i.vues.position.pos) if (i.vues.position.pos[k].plan === p.id) delete i.vues.position.pos[k]; st.planId = i.plans[0] ? i.plans[0].id : null; updBar(); }); }); }
    });
  }
  const _open = Elec.openEditor;
  Elec.openEditor = (view, opts) => { const r = _open(view, opts); if (st) bindProps(); return r; };

  /* ======================================================================
     Calage d'un scan : import, rotation (90° + fine ±10°), recadrage, échelle
     ====================================================================== */
  function loadScript(src) { return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => ko(new Error("chargement impossible : " + src)); document.head.appendChild(s); }); }
  async function pdfToImage(file) {
    if (!window.pdfjsLib) {
      await loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }
    const doc = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const page = await doc.getPage(1);
    const v1 = page.getViewport({ scale: 1 }); const sc = 2400 / Math.max(v1.width, v1.height);
    const vp = page.getViewport({ scale: sc });
    const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp }).promise;
    if (doc.numPages > 1) toastE(`Page 1 importée (le PDF en compte ${doc.numPages}). Un plan par niveau.`, 4000);
    return new Promise(r => c.toBlob(b => r(b), "image/jpeg", 0.88));
  }
  async function imgSize(blob) {
    if (typeof createImageBitmap === "function") { try { const b = await createImageBitmap(blob); const r = { w: b.width, h: b.height }; b.close && b.close(); return r; } catch (e) { } }
    return new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = ko; im.src = URL.createObjectURL(blob); });
  }

  Elec.calibratePlan = planId => new Promise(resolve => {
    const i = inst(); if (!i) { resolve(null); return; }
    const orig = i.plans.find(p => p.id === planId) || null;
    const niveaux = Array.from(new Set(i.locaux.map(l => l.niveau).filter(Boolean)));
    const used = new Set(i.plans.filter(p => p !== orig).map(p => p.niveau));
    const w = { blob: orig ? orig.blob : null, url: orig ? planHref(orig) : "", w: orig ? +orig.w : 0, h: orig ? +orig.h : 0,
      rot90: orig ? Math.round((+orig.rot || 0) / 90) * 90 : 0, fine: orig ? Math.round(((+orig.rot || 0) - Math.round((+orig.rot || 0) / 90) * 90) * 10) / 10 : 0,
      crop: null, p1: null, p2: null, mm: orig && orig.echelle ? orig.echelle.mm : "", mode: "", niveau: orig ? orig.niveau : (niveaux.find(n => !used.has(n)) || ""), nom: orig ? orig.nom : "" };
    const geo = () => Elec.planFrame({ w: w.w, h: w.h, rot: w.rot90 + w.fine, crop: null });
    if (orig) {
      const F = Elec.planFrame(orig);
      w.crop = orig.crop ? Object.assign({}, orig.crop) : null;
      if (orig.echelle && orig.echelle.p1) { w.p1 = { x: orig.echelle.p1.x + F.crop.x, y: orig.echelle.p1.y + F.crop.y }; w.p2 = { x: orig.echelle.p2.x + F.crop.x, y: orig.echelle.p2.y + F.crop.y }; }
    }
    const el = document.createElement("div"); el.className = "eled-cal"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Calage du plan");
    el.innerHTML = `<div class="eled-bar"><b style="padding:0 6px">${orig ? "Caler le plan " + E_(orig.niveau || "") : "Nouveau plan de position"}</b><span class="eled-sep"></span><button class="btn" data-c="cancel">Annuler</button><button class="btn primary" data-c="save">Enregistrer</button></div>
      <div class="eled-cal-body"><div class="eled-cal-stage"></div><div class="eled-cal-side">
        <div class="form" style="grid-template-columns:1fr 1fr"><label class="f">Niveau<input data-w="niveau" list="elecNiv" value="${E_(w.niveau)}" maxlength="40" placeholder="Rez, Étage…"><datalist id="elecNiv">${niveaux.map(n => `<option value="${E_(n)}">`).join("")}</datalist></label><label class="f">Nom<input data-w="nom" value="${E_(w.nom)}" maxlength="60"></label></div>
        <div><h4>1. Scan du plan</h4><label class="btn" style="width:100%;justify-content:center">${orig && orig.blob ? "Remplacer l'image…" : "Choisir une photo ou un PDF…"}<input type="file" accept="image/*,application/pdf" hidden></label><div class="note eled-cal-file"></div></div>
        <div><h4>2. Redresser</h4><div class="row"><button class="btn small" data-c="r-">⟲ 90°</button><button class="btn small" data-c="r+">⟳ 90°</button></div>
          <label class="f" style="margin-top:6px">Rotation fine : <span class="eled-fine mono"></span><input type="range" min="-10" max="10" step="0.1" data-w="fine" value="${w.fine}" style="padding:0"></label></div>
        <div><h4>3. Recadrer</h4><p class="note">Faites glisser les poignées orange aux coins.</p><button class="btn small" data-c="nocrop">Réinitialiser le recadrage</button></div>
        <div><h4>4. Échelle</h4><p class="note">Cliquez deux points d'une cote connue, puis indiquez la distance réelle.</p><button class="btn small" data-c="pick">Choisir les deux points</button>
          <label class="f" style="margin-top:6px">Distance réelle (mm)<input type="number" min="10" max="200000" step="1" data-w="mm" value="${E_(w.mm)}"></label><div class="note eled-cal-sc"></div></div>
      </div></div>`;
    document.body.appendChild(el);
    const stage = el.querySelector(".eled-cal-stage");
    let svg = null, dragH = null;
    const finish = r => { el.remove(); document.removeEventListener("keydown", onKey, true); resolve(r); };
    const onKey = e => { if (e.key === "Escape" && !(document.getElementById("modalRoot") || {}).children?.length) { e.stopPropagation(); finish(null); } };
    document.addEventListener("keydown", onKey, true);
    function draw() {
      el.querySelector(".eled-fine").textContent = (w.rot90 + w.fine).toFixed(1).replace(".", ",") + "°";
      if (!w.w) { stage.innerHTML = `<div style="position:absolute;inset:0;display:grid;place-items:center;color:#cfd6dd;padding:20px;text-align:center">Importez la photo ou le PDF du plan papier de ce niveau.</div>`; return; }
      const G = geo(), cr = w.crop || { x: 0, y: 0, w: G.Wr, h: G.Hr };
      const k = Math.max(G.Wr, G.Hr) / 100, hs = k * 2.2;
      const pad = k * 3;
      let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${G.Wr + 2 * pad} ${G.Hr + 2 * pad}" preserveAspectRatio="xMidYMid meet">`;
      s += `<g transform="translate(${G.Wr / 2},${G.Hr / 2}) rotate(${w.rot90 + w.fine}) translate(${-w.w / 2},${-w.h / 2})"><image href="${E_(w.url)}" width="${w.w}" height="${w.h}" preserveAspectRatio="none"/></g>`;
      s += `<path d="M${-pad} ${-pad}H${G.Wr + pad}V${G.Hr + pad}H${-pad}Z M${cr.x} ${cr.y}V${cr.y + cr.h}H${cr.x + cr.w}V${cr.y}Z" fill="#000" fill-opacity=".45" fill-rule="evenodd"/>`;
      if (w.fine) for (let g = 1; g < 10; g++) s += `<path d="M${cr.x + cr.w * g / 10} ${cr.y}V${cr.y + cr.h}M${cr.x} ${cr.y + cr.h * g / 10}H${cr.x + cr.w}" stroke="#00b3ff" stroke-opacity=".5" stroke-width="${k * 0.12}"/>`;
      s += `<rect x="${cr.x}" y="${cr.y}" width="${cr.w}" height="${cr.h}" fill="none" stroke="#ff7a3d" stroke-width="${k * 0.3}"/>`;
      [["nw", cr.x, cr.y], ["ne", cr.x + cr.w, cr.y], ["sw", cr.x, cr.y + cr.h], ["se", cr.x + cr.w, cr.y + cr.h]].forEach(([n, x, y]) => { s += `<rect data-h="${n}" x="${x - hs / 2}" y="${y - hs / 2}" width="${hs}" height="${hs}" fill="#ff7a3d" stroke="#fff" stroke-width="${k * 0.2}" style="cursor:move"/>`; });
      if (w.p1) { s += `<circle cx="${w.p1.x}" cy="${w.p1.y}" r="${k * 0.8}" fill="#00b3ff" stroke="#fff" stroke-width="${k * 0.2}"/>`; }
      if (w.p2) { s += `<line x1="${w.p1.x}" y1="${w.p1.y}" x2="${w.p2.x}" y2="${w.p2.y}" stroke="#00b3ff" stroke-width="${k * 0.3}" stroke-dasharray="${k} ${k * 0.6}"/><circle cx="${w.p2.x}" cy="${w.p2.y}" r="${k * 0.8}" fill="#00b3ff" stroke="#fff" stroke-width="${k * 0.2}"/>`; }
      s += `</svg>`;
      stage.innerHTML = s; svg = stage.querySelector("svg");
      stage.style.cursor = w.mode === "pick" ? "crosshair" : "";
      const d = w.p1 && w.p2 ? Math.hypot(w.p2.x - w.p1.x, w.p2.y - w.p1.y) : 0;
      el.querySelector(".eled-cal-sc").textContent = w.mode === "pick" ? (w.p1 ? "Cliquez le second point." : "Cliquez le premier point.") : d && +w.mm > 0 ? `1 px = ${(w.mm / d).toFixed(2).replace(".", ",")} mm` : d ? "Indiquez la distance réelle." : "";
    }
    const svgPt = e => { const m = svg.getScreenCTM().inverse(); const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return { x: p.x, y: p.y }; };
    stage.addEventListener("pointerdown", e => {
      if (!svg) return;
      const p = svgPt(e), G = geo();
      if (w.mode === "pick") { if (!w.p1 || w.p2) { w.p1 = p; w.p2 = null; } else { w.p2 = p; w.mode = ""; const mi = el.querySelector('[data-w="mm"]'); setTimeout(() => mi.focus(), 0); } draw(); return; }
      const h = e.target.getAttribute && e.target.getAttribute("data-h");
      if (h) { stage.setPointerCapture(e.pointerId); dragH = { h, c: Object.assign({}, w.crop || { x: 0, y: 0, w: G.Wr, h: G.Hr }) }; }
    });
    stage.addEventListener("pointermove", e => {
      if (!dragH) return;
      const p = svgPt(e), G = geo(), c = dragH.c, min = Math.max(G.Wr, G.Hr) / 20;
      let x0 = c.x, y0 = c.y, x1 = c.x + c.w, y1 = c.y + c.h;
      if (dragH.h.includes("w")) x0 = clamp(p.x, 0, x1 - min); if (dragH.h.includes("e")) x1 = clamp(p.x, x0 + min, G.Wr);
      if (dragH.h.includes("n")) y0 = clamp(p.y, 0, y1 - min); if (dragH.h.includes("s")) y1 = clamp(p.y, y0 + min, G.Hr);
      w.crop = { x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) }; draw();
    });
    const upH = () => { dragH = null; }; stage.addEventListener("pointerup", upH); stage.addEventListener("pointercancel", upH);
    const resetGeo = () => { w.crop = null; if (w.p1 || w.p2) { w.p1 = w.p2 = null; toastE("Rotation modifiée : reprenez les deux points d'échelle.", 3000); } };
    el.addEventListener("click", e => {
      const b = e.target.closest("[data-c]"); if (!b) return;
      const c = b.dataset.c;
      if (c === "cancel") finish(null);
      else if (c === "r+" || c === "r-") { w.rot90 = ((w.rot90 + (c === "r+" ? 90 : -90)) % 360 + 360) % 360; resetGeo(); draw(); }
      else if (c === "nocrop") { w.crop = null; draw(); }
      else if (c === "pick") { if (!w.w) return; w.mode = "pick"; w.p1 = w.p2 = null; draw(); }
      else if (c === "save") save();
    });
    el.addEventListener("input", e => {
      const k = e.target.dataset && e.target.dataset.w; if (!k) return;
      if (k === "fine") { w.fine = +e.target.value; resetGeo(); draw(); } else if (k === "mm") { w.mm = e.target.value; draw(); } else w[k] = e.target.value;
    });
    el.querySelector('input[type="file"]').addEventListener("change", async e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const info = el.querySelector(".eled-cal-file");
      try {
        info.textContent = "Préparation de l'image…";
        let b = /pdf/i.test(f.type) || /\.pdf$/i.test(f.name) ? await pdfToImage(f) : f;
        if (typeof shrinkImage === "function") b = await shrinkImage(b, 2400);
        const sz = await imgSize(b);
        if (!S || !S.assets) throw new Error("envoi de fichiers indisponible ici");
        info.textContent = "Envoi…";
        const r = await S.assets.upload(b);
        if (w.url && w.url.startsWith("blob:")) { /* garde l'URL précédente : elle peut encore servir à l'éditeur */ }
        w.blob = r.id; w.url = URL.createObjectURL(b); planUrls.set(r.id, w.url);
        w.w = sz.w; w.h = sz.h; w.rot90 = 0; w.fine = 0; w.crop = null; w.p1 = w.p2 = null;
        el.querySelector('[data-w="fine"]').value = 0;
        info.textContent = `${f.name} — ${sz.w} × ${sz.h} px`;
        draw();
      } catch (err) { console.error(err); info.textContent = ""; toastE("Import impossible : " + (err.message || err) + (/pdf/i.test(f.type) ? " — exportez la page en image (JPEG/PNG)." : ""), 5000); }
    });
    function save() {
      const niv = String(w.niveau || "").trim();
      if (!w.blob || !w.w) { toastE("Importez d'abord le scan du plan."); return; }
      if (!niv) { toastE("Indiquez le niveau (un plan par niveau)."); return; }
      if (used.has(niv)) { toastE("Un plan existe déjà pour le niveau « " + niv + " »."); return; }
      const G = geo();
      const crop = w.crop && (w.crop.x > 0 || w.crop.y > 0 || w.crop.w < G.Wr - 1 || w.crop.h < G.Hr - 1) ? w.crop : null;
      const cr = crop || { x: 0, y: 0 };
      const d = w.p1 && w.p2 ? Math.hypot(w.p2.x - w.p1.x, w.p2.y - w.p1.y) : 0;
      const ech = d > 0 && +w.mm > 0 ? { p1: { x: w.p1.x - cr.x, y: w.p1.y - cr.y }, p2: { x: w.p2.x - cr.x, y: w.p2.y - cr.y }, mm: +w.mm } : (orig && orig.echelle && !w.p1 ? null : null);
      if (w.p1 && w.p2 && !(+w.mm > 0)) { toastE("Indiquez la distance réelle entre les deux points (mm)."); return; }
      const apply = () => {
        const ii = inst();
        let p = orig && ii.plans.find(q => q.id === orig.id);
        const next = { niveau: niv, nom: String(w.nom || "").trim(), blob: w.blob, w: w.w, h: w.h, rot: Math.round((w.rot90 + w.fine) * 10) / 10, crop, echelle: ech };
        if (p) {
          const oldF = Elec.planFrame(p), sameImg = p.blob === w.blob;
          const newF = Elec.planFrame(next);
          for (const k in ii.vues.position.pos) { const q = ii.vues.position.pos[k]; if (q.plan !== p.id) continue; if (sameImg) { const im = oldF.toImg(q.x, q.y); const n = newF.fromImg(im.x, im.y); q.x = Math.round(n.x * 10) / 10; q.y = Math.round(n.y * 10) / 10; } q.x = clamp(q.x, 0, newF.W); q.y = clamp(q.y, 0, newF.H); }
          Object.assign(p, next);
        } else { p = Object.assign({ id: Elec.newId("pl") }, next); ii.plans.push(p); }
        return p;
      };
      let plan;
      if (st && (!st.instRef || st.instRef === i)) { commit(() => { plan = apply(); st.planId = plan.id; if (st.view !== "position") st.view = "position"; }); switchView("position"); }
      else { plan = apply(); Elec.invalidate(); Elec.save(i); }
      toastE(ech ? "Plan enregistré et mis à l'échelle." : "Plan enregistré (échelle non calée).");
      finish(plan);
    }
    draw();
  });
})();
