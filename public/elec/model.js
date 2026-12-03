/* Module Électricité — modèle de données, stockage, index et évènements. Voir CONTRACT.md. */
(function () {
  const Elec = (window.Elec = window.Elec || {});
  const DOC = "elec/installation";
  const listeners = {};

  Elec.on = (evt, fn) => { (listeners[evt] = listeners[evt] || []).push(fn); return () => { listeners[evt] = listeners[evt].filter(f => f !== fn); }; };
  Elec.emit = (evt, data) => (listeners[evt] || []).slice().forEach(f => { try { f(data); } catch (e) { console.error("Elec." + evt, e); } });

  Elec.css = (id, text) => {
    if (typeof document === "undefined") return;
    let el = document.getElementById("elec-css-" + id);
    if (!el) { el = document.createElement("style"); el.id = "elec-css-" + id; document.head.appendChild(el); }
    el.textContent = text;
  };

  Elec.REGIMES = { nouveau: "Nouvelle ou modifiée (Livre 1)", ancienRGIE: "Ancien RGIE (8.2.2)", ancien: "Avant le 1/10/1981 (8.2.1)" };

  Elec.blank = () => ({
    v: 1, rgie: "07", maj: new Date().toISOString(), adresse: "",
    raccord: {
      grd: "", reseau: "", calibre: null,
      compteur: { type: "", tarif: "", emplacement: "" },
      terre: { schema: "TT", type: "", R: null, dateMesure: "" },
      icc: null, travaux: "",
      production: { pv: { kwc: null, onduleurKva: null, phases: 1 }, batterie: { kwh: null, kva: null }, groupe: false },
      borne: { kw: null, phases: 1 },
      sectionEntree: null,             // mm², câble d'alimentation du tableau principal (6.4.6.4 b.2)
      locauxSpeciaux: [], consommateurs: []
    },
    tableaux: [], devices: [], circuits: [], points: [], locaux: [], plans: [],
    vues: { uni: { pos: {}, manuel: false }, position: { pos: {} }, tableau: { pos: {} } },
    // auteur = nom du responsable de l'exécution des travaux (3.1.2.1) ; version vide = non renseignée (jamais inventée)
    cartouche: { auteur: "", qualite: "", tva: "", proprietaire: "", numero: "", version: "", remarques: "" },
    justifs: {}, reponses: {},
    mesures: { terreR: null, continuite: { ok: null, note: "" }, isolement: {}, diffs: {}, visuels: {} },
    validations: [], pv: { blob: null, date: "", organisme: "", resultat: "", prochaineVisite: "" }, chat: []
  });

  // Complète un document partiel avec les valeurs par défaut (migration douce).
  Elec.normalize = d => {
    const b = Elec.blank();
    const deep = (t, s) => { for (const k in s) { if (t[k] === undefined || t[k] === null && typeof s[k] === "object" && s[k] !== null && !Array.isArray(s[k])) t[k] = JSON.parse(JSON.stringify(s[k])); else if (t[k] && typeof t[k] === "object" && !Array.isArray(t[k]) && s[k] && typeof s[k] === "object" && !Array.isArray(s[k])) deep(t[k], s[k]); } return t; };
    const out = deep(d && typeof d === "object" ? d : {}, b);
    for (const k of ["points", "tableaux"]) (out[k] || []).forEach(o => { if (o && o.ip) o.ip = Elec.normIp(o.ip); });
    return out;
  };

  // Degré de protection : stocké « IP44 », « IPX4 », « IP4X » ; accepte en lecture « 44 », « ip 44 », « x4 »…
  Elec.normIp = v => {
    const s = String(v == null ? "" : v).trim();
    if (!s) return "";
    const m = /^(?:ip)?\s*([0-9x])\s*([0-9x])\s*([a-d]?)\s*$/i.exec(s);
    return m ? ("IP" + m[1] + m[2] + m[3]).toUpperCase() : s;
  };
  // Pôles : 1, 2, 3, 4 ou "1N" (1 pôle protégé + neutre sectionné, « 1P+N »).
  Elec.normPoles = v => {
    if (v === null || v === undefined || v === "") return null;
    const s = String(v).replace(/\s/g, "").toUpperCase();
    if (/^1(P)?\+?N$/.test(s)) return "1N";
    const n = parseInt(s, 10);
    return n >= 1 && n <= 4 ? n : null;
  };
  Elec.polesText = v => { const p = Elec.normPoles(v); return p === "1N" ? "1P+N" : p ? p + "P" : ""; };
  // Nombre de conducteurs coupés (traits du symbole, largeur) : "1N" → 2.
  Elec.polesCut = v => { const p = Elec.normPoles(v); return p === "1N" ? 2 : p || 0; };

  // Empreinte des seules données d'installation (statut « Validée » : PV, discussion, justifications ou mesures n'y entrent pas).
  const INST_KEYS = ["adresse", "raccord", "tableaux", "devices", "circuits", "points", "locaux", "plans", "vues", "cartouche"];
  const stable = o => {
    if (Array.isArray(o)) return "[" + o.map(stable).join(",") + "]";
    if (o && typeof o === "object") return "{" + Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + stable(o[k])).join(",") + "}";
    return JSON.stringify(o === undefined ? null : o);
  };
  Elec.fingerprint = inst => {
    const d = {};
    for (const k of INST_KEYS) d[k] = inst ? inst[k] : null;
    if (d.raccord && d.raccord.wiz) { d.raccord = Object.assign({}, d.raccord); delete d.raccord.wiz; } // progression du questionnaire
    const str = stable(d);
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 + c, 2246822519) ^ (h2 >>> 13); }
    return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + "-" + str.length.toString(36);
  };

  Elec.load = async () => {
    const r = await S.db.doc(DOC).get();
    Elec.inst = Elec.normalize(r.exists ? r.data() : null);
    return Elec.inst;
  };

  let saveT = null, saving = Promise.resolve();
  Elec.save = (inst = Elec.inst, { now = false } = {}) => {
    inst.maj = new Date().toISOString();
    Elec.emit("change", inst);
    clearTimeout(saveT);
    const run = () => (saving = saving.then(() => S.db.doc(DOC).set(JSON.parse(JSON.stringify(inst)))).catch(e => { console.error(e); toast("Enregistrement impossible : " + (e.message || e), 5000); }));
    if (now) return run();
    saveT = setTimeout(run, 800);
    return saving;
  };
  Elec.flush = () => { if (saveT) { clearTimeout(saveT); saveT = null; return Elec.save(Elec.inst, { now: true }); } return saving; };
  // Enregistrement immédiat quand la page est quittée ou masquée (écouteurs posés une seule fois).
  if (typeof window !== "undefined" && typeof window.addEventListener === "function" && !Elec._flushBound) {
    Elec._flushBound = true;
    const now = () => { try { if (window.Elec && window.Elec.flush) window.Elec.flush(); } catch (e) { console.error(e); } };
    window.addEventListener("pagehide", now);
    if (typeof document !== "undefined" && document && document.addEventListener) document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") now(); });
  }

  Elec.snapshot = async (inst, bilan) => {
    const id = "r" + Date.now().toString(36);
    await S.db.doc("elecrev/" + id).set({ date: new Date().toISOString(), bilan: bilan || null, inst: JSON.parse(JSON.stringify(inst)) });
    return id;
  };

  Elec.newId = p => (p || "o") + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

  Elec.regimeOf = (inst, obj) => {
    if (!obj) return "nouveau";
    if (obj.regime) return obj.regime;
    const ix = Elec.idx(inst);
    if (obj.tableau !== undefined && obj.kind !== undefined && !obj.circuit) { const t = ix.tab(obj.tableau); return (t && t.regime) || "nouveau"; } // appareil
    if (obj.device !== undefined && obj.lettre !== undefined) { const d = ix.dev(obj.device); return d ? Elec.regimeOf(inst, d) : "nouveau"; } // circuit
    if (obj.circuit) { const c = ix.circ(obj.circuit); return c ? Elec.regimeOf(inst, c) : "nouveau"; } // point
    if (obj.rangees !== undefined) return obj.regime || "nouveau"; // tableau
    return "nouveau";
  };

  // Index mis en cache par identité d'objet et date de modification.
  let cache = { inst: null, maj: null, ix: null };
  Elec.idx = inst => {
    if (cache.inst === inst && cache.maj === inst.maj && cache.n === inst.devices.length + inst.circuits.length + inst.points.length) return cache.ix;
    const m = a => new Map((a || []).map(o => [o.id, o]));
    const D = m(inst.devices), C = m(inst.circuits), P = m(inst.points), Tb = m(inst.tableaux), L = m(inst.locaux);
    const kids = new Map(), circsOf = new Map(), ptsOf = new Map(), devsOfTab = new Map();
    for (const d of inst.devices) { if (d.parent) (kids.get(d.parent) || kids.set(d.parent, []).get(d.parent)).push(d); (devsOfTab.get(d.tableau) || devsOfTab.set(d.tableau, []).get(d.tableau)).push(d); }
    for (const c of inst.circuits) (circsOf.get(c.device) || circsOf.set(c.device, []).get(c.device)).push(c);
    for (const p of inst.points) (ptsOf.get(p.circuit) || ptsOf.set(p.circuit, []).get(p.circuit)).push(p);
    for (const a of ptsOf.values()) a.sort((x, y) => (x.ordre || 0) - (y.ordre || 0));
    const isDiff = d => d && (d.kind === "diff" || d.kind === "disjdiff");
    const ix = {
      dev: id => D.get(id), circ: id => C.get(id), point: id => P.get(id), tab: id => Tb.get(id), local: id => L.get(id),
      childrenDev: id => kids.get(id) || [],
      circuitsOfDev: id => circsOf.get(id) || [],
      circuitsUnder: id => { const out = [], seen = new Set(); const walk = x => { if (seen.has(x)) return; seen.add(x); out.push(...(circsOf.get(x) || [])); (kids.get(x) || []).forEach(k => walk(k.id)); }; walk(id); return out; },
      pointsOf: id => ptsOf.get(id) || [],
      devicesOfTab: id => devsOfTab.get(id) || [],
      upstream: devId => { const out = [], seen = new Set(); let d = D.get(devId); while (d && d.parent && !seen.has(d.parent)) { seen.add(d.parent); d = D.get(d.parent); if (d) out.push(d); } return out; },
      diffAbove: id => { const c = C.get(id); const start = c ? D.get(c.device) : D.get(id); if (!start) return []; return [start, ...ix.upstream(start.id)].filter(isDiff); },
      protOfCircuit: id => { const c = C.get(id); return c ? D.get(c.device) : undefined; },
      root: inst.devices.filter(d => !d.parent || !D.has(d.parent)),
      isDiff
    };
    cache = { inst, maj: inst.maj, n: inst.devices.length + inst.circuits.length + inst.points.length, ix };
    return ix;
  };
  Elec.invalidate = () => { cache = { inst: null }; };

  Elec.nextLetter = inst => {
    const used = new Set(inst.circuits.map(c => c.lettre));
    const gen = n => { let s = ""; n++; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
    for (let i = 0; i < 702; i++) { const l = gen(i); if (!used.has(l)) return l; }
    return "Z" + used.size;
  };
  Elec.renumber = (inst, circuitId) => {
    inst.points.filter(p => p.circuit === circuitId).sort((a, b) => (a.ordre || 0) - (b.ordre || 0)).forEach((p, i) => { p.ordre = i + 1; });
    Elec.invalidate();
  };
  Elec.ref = (p, inst) => { const c = Elec.idx(inst || Elec.inst).circ(p.circuit); return (c ? c.lettre : "?") + (p.ordre || ""); };

  // Suppression en cascade cohérente (appareil → appareils aval → circuits → points ; tableau → appareils ; local)
  // puis nettoyage des références : positions des vues, justifications, mesures, alimentations de tableaux.
  Elec.remove = (inst, type, id) => {
    const ix = Elec.idx(inst);
    const G = { point: new Set(), circuit: new Set(), device: new Set(), tableau: new Set(), local: new Set() };
    const killDev = d0 => { const walk = x => { if (G.device.has(x)) return; G.device.add(x); ix.childrenDev(x).forEach(k => walk(k.id)); }; walk(d0); };
    if (type === "point") G.point.add(id);
    if (type === "circuit") G.circuit.add(id);
    if (type === "device") killDev(id);
    if (type === "tableau") { G.tableau.add(id); inst.devices.filter(d => d.tableau === id).forEach(d => killDev(d.id)); }
    if (type === "local") G.local.add(id);
    inst.circuits.forEach(c => { if (G.device.has(c.device)) G.circuit.add(c.id); });
    inst.points.forEach(p => { if (G.circuit.has(p.circuit)) G.point.add(p.id); });
    inst.points = inst.points.filter(p => !G.point.has(p.id));
    inst.circuits = inst.circuits.filter(c => !G.circuit.has(c.id));
    inst.devices = inst.devices.filter(d => !G.device.has(d.id));
    inst.tableaux = inst.tableaux.filter(t => !G.tableau.has(t.id));
    inst.locaux = inst.locaux.filter(l => !G.local.has(l.id));
    const all = new Set([...G.point, ...G.circuit, ...G.device, ...G.tableau, ...G.local]);
    // références restantes
    inst.points.forEach(p => { if (G.local.has(p.local)) p.local = ""; });
    inst.tableaux.forEach(t => { if (G.device.has(t.alimentePar)) t.alimentePar = null; if (G.local.has(t.local)) t.local = ""; });
    inst.circuits.forEach(c => { if (G.tableau.has(c.alimenteTableau)) c.alimenteTableau = null; });
    inst.devices.forEach(d => { if (G.device.has(d.parent)) d.parent = null; });
    for (const v of Object.values(inst.vues || {})) if (v && v.pos) for (const k of Object.keys(v.pos)) if (all.has(k)) delete v.pos[k];
    // justifications « règle|objet[#détail] » (et anciennes clés « règle|objet-détail »)
    const J = inst.justifs || {};
    for (const k of Object.keys(J)) { const o = String(k.split("|")[1] || "").split("#")[0]; if (all.has(o) || [...all].some(x => o.startsWith(x + "-"))) delete J[k]; }
    const M = inst.mesures || {};
    if (M.isolement) G.circuit.forEach(c => { delete M.isolement[c]; });
    if (M.diffs) G.device.forEach(d => { delete M.diffs[d]; });
    Elec.invalidate();
    return all;
  };

  // Jeu de données d'exemple (tests et démonstration).
  Elec.sample = () => {
    const i = Elec.blank();
    Object.assign(i.raccord, { grd: "RESA", reseau: "2x230", calibre: 40, travaux: "existante", locauxSpeciaux: ["sdb", "exterieur"], consommateurs: ["cuisson", "lave-linge"] });
    i.raccord.terre.R = 25;
    i.locaux = [{ id: "l1", nom: "Cuisine", niveau: "Rez", type: "sec" }, { id: "l2", nom: "Salle de bain", niveau: "Étage", type: "sdb" }, { id: "l3", nom: "Séjour", niveau: "Rez", type: "sec" }];
    i.tableaux = [{ id: "t1", nom: "Tableau principal", repere: "+TP", local: "l1", rangees: 4, modules: 13, ip: "", regime: "nouveau", alimentePar: null }];
    i.devices = [
      { id: "d0", tableau: "t1", parent: null, kind: "branchement", repere: "-QA0", label: "Disjoncteur de branchement", poles: 2, In: 40 },
      { id: "d1", tableau: "t1", parent: "d0", kind: "diff", repere: "-FB1", label: "Différentiel général", poles: 2, In: 40, idn: 300, typeDiff: "A" },
      { id: "d2", tableau: "t1", parent: "d1", kind: "diff", repere: "-FB2", label: "Différentiel 30 mA", poles: 2, In: 40, idn: 30, typeDiff: "A" },
      { id: "d3", tableau: "t1", parent: "d2", kind: "disj", repere: "-QF1", poles: 2, In: 16, courbe: "C", pdc: 6 },
      { id: "d4", tableau: "t1", parent: "d2", kind: "disj", repere: "-QF2", poles: 2, In: 20, courbe: "C", pdc: 6 },
      { id: "d5", tableau: "t1", parent: "d1", kind: "disj", repere: "-QF3", poles: 2, In: 32, courbe: "C", pdc: 6 }
    ];
    i.circuits = [
      { id: "cA", lettre: "A", nom: "Éclairage rez", device: "d3", usage: "eclairage", cable: { type: "XVB", cond: "3G", section: 1.5 } },
      { id: "cB", lettre: "B", nom: "Prises cuisine", device: "d4", usage: "prises", cable: { type: "XVB", cond: "3G", section: 2.5 } },
      { id: "cC", lettre: "C", nom: "Taque de cuisson", device: "d5", usage: "dedie", dedie: "cuisson", cable: { type: "XVB", cond: "3G", section: 6 } }
    ];
    i.points = [
      { id: "p1", circuit: "cA", ordre: 1, kind: "lampe", local: "l3" }, { id: "p2", circuit: "cA", ordre: 2, kind: "interrupteur", local: "l3" },
      { id: "p3", circuit: "cB", ordre: 1, kind: "prise", local: "l1" }, { id: "p4", circuit: "cB", ordre: 2, kind: "prise2", local: "l1" },
      { id: "p5", circuit: "cC", ordre: 1, kind: "cuisson", local: "l1", puissanceW: 7400 }
    ];
    return i;
  };
})();
