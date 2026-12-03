/* Module Électricité — IA : numérisation de schémas papier (Elec.digitize) et assistant RGIE (Elec.openAssistant). Voir CONTRACT.md.
   L'IA RELÈVE (JSON structuré, page par page) ; l'application met en page. Rien n'est écrit dans le modèle sans validation explicite.
   Fonctions pures exposées pour les tests sous Elec.ai (normPage, checkCounts, mergePages, toModel, applyImport, parseActions,
   validateAction, describeAction, applyAction, undoAction, buildContext, pickRules, extractPrompt, assistantPrompt). */
(function () {
  const Elec = window.Elec;
  if (!Elec) return;
  const AI = (Elec.ai = Elec.ai || {});
  const hasDoc = typeof document !== "undefined";
  const FENCE = "```";

  /* ====================== Référentiels ====================== */
  const KINDS = ["branchement", "compteur", "sectionneur", "disj", "diff", "disjdiff", "fusible", "parafoudre", "contacteur", "telerupteur", "relais", "minuterie", "interrupteur", "onduleur", "batterie", "borne", "autre"];
  const KIND_FR = { branchement: "Disjoncteur de branchement", compteur: "Compteur", sectionneur: "Sectionneur", disj: "Disjoncteur", diff: "Interrupteur différentiel", disjdiff: "Disjoncteur différentiel", fusible: "Fusible", parafoudre: "Parafoudre", contacteur: "Contacteur", telerupteur: "Télérupteur", relais: "Relais", minuterie: "Minuterie", interrupteur: "Interrupteur", onduleur: "Onduleur", batterie: "Batterie", borne: "Borne de recharge", autre: "Autre" };
  const USAGES = ["eclairage", "prises", "mixte", "dedie", "tableau", "production", "autre"];
  const USAGE_FR = { eclairage: "Éclairage", prises: "Prises", mixte: "Mixte", dedie: "Dédié", tableau: "Alimentation tableau", production: "Production", autre: "Autre" };
  const PROT = ["disj", "disjdiff", "fusible"];
  const PAGE_TYPES = { unifilaire: "Schéma unifilaire", position: "Plan de position", tableau: "Tableau", liste: "Liste de circuits", autre: "Autre" };
  const LOW = 0.6; // seuil de confiance faible

  // Liste de repli si symbols.js n'est pas chargé (ids alignés sur Elec.sample()).
  const FALLBACK_SYMBOLS = [
    ["lampe", "Point lumineux (plafonnier, spot)"], ["applique", "Applique murale"], ["fluo", "Réglette / tube fluorescent"],
    ["interrupteur", "Interrupteur unipolaire"], ["interrupteur-bipolaire", "Interrupteur bipolaire"], ["va-et-vient", "Interrupteur va-et-vient"],
    ["bouton-poussoir", "Bouton-poussoir"], ["detecteur", "Détecteur de mouvement"], ["prise", "Prise de courant simple"], ["prise2", "Prise double"],
    ["prise3", "Prise triple"], ["prise-etanche", "Prise étanche"], ["cuisson", "Cuisinière / taque de cuisson"], ["four", "Four"],
    ["lave-linge", "Lave-linge"], ["seche-linge", "Séchoir"], ["lave-vaisselle", "Lave-vaisselle"], ["chauffe-eau", "Chauffe-eau"],
    ["chauffage", "Appareil de chauffage (radiateur, convecteur)"], ["vmc", "Ventilation / VMC"], ["sonnette", "Sonnerie"], ["boite", "Boîte de dérivation"],
    ["volet", "Volet motorisé"], ["moteur", "Moteur"], ["borne", "Borne de recharge"], ["pac", "Pompe à chaleur"], ["autre", "Autre"]
  ].map(([id, nom]) => ({ id, nom }));

  AI.symbolList = () => {
    const S0 = Array.isArray(Elec.symbols) ? Elec.symbols : null;
    if (!S0 || !S0.length) return FALLBACK_SYMBOLS;
    let l = S0.filter(s => !s.vues || s.vues.includes("pos"));
    if (!l.length) l = S0;
    return l.map(s => ({ id: s.id, nom: s.nom || s.id }));
  };

  /* ====================== Outils ====================== */
  const fold = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const key = s => fold(s).replace(/[^a-z0-9]+/g, "");
  const str = v => (v === null || v === undefined ? "" : String(v)).trim();
  const num = v => {
    if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
    if (typeof v === "number") return isFinite(v) ? v : null;
    const m = String(v).replace(",", ".").match(/-?\d+(\.\d+)?/);
    return m ? +m[0] : null;
  };
  const conf = v => { const n = num(v); return n === null ? 0.5 : Math.max(0, Math.min(1, n > 1 ? n / 100 : n)); };
  const rel = v => { const n = num(v); return n === null ? null : Math.max(0, Math.min(1, n > 1 ? n / 100 : n)); };
  const qtyOf = v => {
    if (typeof v === "number") return Math.max(1, Math.round(v));
    const s = str(v);
    if (!s) return 1;
    const m = s.match(/(?:[×x*]\s*(\d+))|(\d+)\s*[×x*]?/i);
    const n = m ? +(m[1] || m[2]) : NaN;
    return n > 0 ? n : 1;
  };
  const arr = v => (Array.isArray(v) ? v : []);
  const cl = o => JSON.parse(JSON.stringify(o));
  const newId = p => (Elec.newId ? Elec.newId(p) : p + Math.random().toString(36).slice(2, 10));
  const E = s => (typeof esc === "function" ? esc(s) : String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const fmtN = n => (n === null || n === undefined ? "" : String(n).replace(".", ","));

  const KIND_ALIAS = [
    [/branchement|general.*gr[ad]|disjoncteur.*gestionnaire/, "branchement"], [/compteur|kwh/, "compteur"],
    [/disj.*diff|differentiel.*disj|rcbo/, "disjdiff"], [/diff|ddr|\bid\b|rcd|interrupteur.*diff/, "diff"],
    [/sectionn/, "sectionneur"], [/parafoudre|surtension|spd/, "parafoudre"], [/fusible|coupe.?circuit/, "fusible"],
    [/contacteur|jour.?nuit/, "contacteur"], [/telerupt/, "telerupteur"], [/minuter/, "minuterie"], [/relais/, "relais"],
    [/onduleur/, "onduleur"], [/batter/, "batterie"], [/borne|wallbox|recharge/, "borne"], [/disj|automat|mcb/, "disj"], [/interrupt/, "interrupteur"]
  ];
  const normKind = k => {
    const f = fold(k);
    if (KINDS.includes(f)) return f;
    for (const [re, v] of KIND_ALIAS) if (re.test(f)) return v;
    return "autre";
  };
  const normUsage = u => {
    const f = fold(u);
    if (USAGES.includes(f)) return f;
    if (/eclair|lumi|lamp/.test(f)) return "eclairage";
    if (/prise/.test(f)) return "prises";
    if (/mixt/.test(f)) return "mixte";
    if (/tableau|divisionn|sous.?tab/.test(f)) return "tableau";
    if (/pv|photovolt|production|onduleur/.test(f)) return "production";
    if (/dedi|specialis|cuisson|four|lave|seche|chauffe|pac|borne/.test(f)) return "dedie";
    return f ? "autre" : "";
  };
  const SYM_ALIAS = [
    [/prise.*(triple|3)/, "prise3"], [/prise.*(double|2)/, "prise2"], [/prise.*(etanche|ip4|ip5|exterieur)/, "prise-etanche"], [/prise/, "prise"],
    [/va.?et.?vient/, "va-et-vient"], [/bipolaire/, "interrupteur-bipolaire"], [/poussoir|bouton/, "bouton-poussoir"], [/interrupteur|inter\b|commande/, "interrupteur"],
    [/applique/, "applique"], [/tube|neon|reglette|fluo/, "fluo"], [/spot|lampe|lumineux|luminaire|plafonnier|eclairage/, "lampe"],
    [/detect/, "detecteur"], [/taque|cuisin|cuisson/, "cuisson"], [/four/, "four"], [/lave.?linge|machine a laver/, "lave-linge"],
    [/seche|sechoir/, "seche-linge"], [/lave.?vaisselle/, "lave-vaisselle"], [/chauffe.?eau|boiler/, "chauffe-eau"], [/radiat|convect|chauffage/, "chauffage"],
    [/vmc|ventil|extract/, "vmc"], [/sonne/, "sonnette"], [/boite|derivation/, "boite"], [/volet/, "volet"], [/moteur/, "moteur"], [/borne|recharge/, "borne"], [/pompe a chaleur|\bpac\b/, "pac"]
  ];
  // → { id, ok } ; ok=false si le symbole a été deviné ou remplacé par « autre ».
  AI.normSymbol = (s, ids) => {
    const set = new Set(ids);
    const raw = str(s);
    if (set.has(raw)) return { id: raw, ok: true };
    const f = fold(raw);
    for (const id of set) if (fold(id) === f) return { id, ok: true };
    for (const [re, v] of SYM_ALIAS) if (re.test(f) && set.has(v)) return { id: v, ok: false };
    return { id: set.has("autre") ? "autre" : raw || "autre", ok: false };
  };

  /* ====================== Relevé d'une page ====================== */
  // Normalise la réponse brute de l'IA pour une page (types, bornes, symboles connus).
  AI.normPage = (raw, symIds) => {
    raw = raw && typeof raw === "object" ? raw : {};
    const ids = symIds || AI.symbolList().map(s => s.id);
    const pg = raw.page && typeof raw.page === "object" ? raw.page : {};
    let type = fold(pg.type || raw.type);
    if (/plan|position/.test(type)) type = "position"; else if (/unif|schema/.test(type)) type = "unifilaire"; else if (/liste/.test(type)) type = "liste"; else if (/tableau|coffret/.test(type)) type = "tableau"; else type = "autre";
    const out = { type, titre: str(pg.titre), niveau: str(pg.niveau), remarques: str(pg.remarques), tableaux: [], appareils: [], circuits: [], points: [] };
    arr(raw.tableaux).forEach((t, i) => { if (!t || typeof t !== "object") return; out.tableaux.push({ ref: str(t.ref) || "T" + (i + 1), nom: str(t.nom), repere: str(t.repere), local: str(t.local), conf: conf(t.conf) }); });
    arr(raw.appareils).forEach((a, i) => {
      if (!a || typeof a !== "object") return;
      const kind = normKind(a.kind || a.type);
      const typeDiff = (str(a.typeDiff).toUpperCase().match(/^(AC|A|F|B)\b/) || [""])[0];
      out.appareils.push({
        ref: str(a.ref) || "A" + (i + 1), tableau: str(a.tableau), parent: str(a.parent) || null, kind, repere: str(a.repere), label: str(a.label),
        poles: Elec.normPoles ? Elec.normPoles(a.poles) : num(a.poles), In: num(a.In), courbe: (str(a.courbe).toUpperCase().match(/^[BCDKZ]/) || [""])[0], pdc: num(a.pdc), idn: num(a.idn),
        typeDiff, conf: Math.min(conf(a.conf), kind === "autre" && fold(a.kind) !== "autre" ? 0.4 : 1)
      });
    });
    arr(raw.circuits).forEach(c => {
      if (!c || typeof c !== "object") return;
      const lettre = str(c.lettre).toUpperCase();
      if (!lettre) return;
      const cab = c.cable && typeof c.cable === "object" ? c.cable : {};
      const ctrl = {};
      if (c.controle && typeof c.controle === "object") for (const [k, v] of Object.entries(c.controle)) { const n = num(v); if (n !== null) { const s = AI.normSymbol(k, ids).id; ctrl[s] = (ctrl[s] || 0) + n; } }
      out.circuits.push({
        lettre, nom: str(c.nom), appareil: str(c.appareil) || null, tableau: str(c.tableau), usage: normUsage(c.usage), dedie: str(c.dedie),
        cable: { type: str(cab.type), cond: str(cab.cond), section: num(cab.section ?? c.section) }, suite: !!c.suite, controle: ctrl, conf: conf(c.conf)
      });
    });
    arr(raw.points).forEach(p => {
      if (!p || typeof p !== "object") return;
      let circuit = str(p.circuit).toUpperCase(), ordre = num(p.ordre);
      const m = circuit.match(/^([A-Z]{1,2})\s*(\d+)$/); // « B7 » donné comme circuit
      if (m) { circuit = m[1]; if (ordre === null) ordre = +m[2]; }
      const sy = AI.normSymbol(p.symbole || p.kind, ids);
      const x = rel(p.x), y = rel(p.y);
      out.points.push({
        circuit, ordre, symbole: sy.id, symboleBrut: sy.ok ? "" : str(p.symboleBrut) || str(p.symbole), libelle: str(p.libelle ?? p.nom), qty: qtyOf(p.qty ?? p.quantite),
        local: str(p.local), x: x !== null && y !== null ? x : null, y: x !== null && y !== null ? y : null, conf: Math.min(conf(p.conf), sy.ok ? 1 : 0.4)
      });
    });
    return out;
  };

  // Compare, pour une page, le décompte de contrôle par circuit avec les points relevés (quantités comprises).
  AI.checkCounts = (page, pageIndex) => {
    const out = [];
    for (const c of page.circuits) {
      for (const [sym, attendu] of Object.entries(c.controle || {})) {
        const releve = page.points.filter(p => p.circuit === c.lettre && p.symbole === sym).reduce((s, p) => s + (p.qty || 1), 0);
        if (releve !== attendu) out.push({ page: pageIndex, lettre: c.lettre, symbole: sym, attendu, releve });
      }
    }
    return out;
  };

  /* ====================== Fusion des pages ====================== */
  // pages : [{ index, result (normPage) }] dans l'ordre de lecture. Renvoie le relevé fusionné éditable.
  AI.mergePages = pages => {
    const R = { tableaux: [], appareils: [], circuits: [], points: [], ecarts: [], pages: [] };
    let k = 0;
    const K = () => "k" + (++k);
    const fill = (dst, src, fields) => { for (const f of fields) if ((dst[f] === "" || dst[f] === null || dst[f] === undefined) && src[f] !== "" && src[f] !== null && src[f] !== undefined) dst[f] = src[f]; };
    for (const { index, result: P } of pages) {
      if (!P) continue;
      R.pages.push({ index, type: P.type, titre: P.titre, niveau: P.niveau, remarques: P.remarques });
      const tabMap = {}, devMap = {};
      for (const t of P.tableaux) {
        let ex = R.tableaux.find(x => x.ref === t.ref) || (t.repere && R.tableaux.find(x => key(x.repere) === key(t.repere))) || (t.nom && R.tableaux.find(x => key(x.nom) === key(t.nom)));
        if (ex) fill(ex, t, ["nom", "repere", "local"]);
        else { ex = { ...t, _k: K(), page: index }; if (R.tableaux.some(x => x.ref === ex.ref)) ex.ref = ex.ref + "_" + index; R.tableaux.push(ex); }
        tabMap[t.ref] = ex.ref;
      }
      const tabRef = r => { if (r && tabMap[r]) return tabMap[r]; if (r && R.tableaux.some(t => t.ref === r)) return r; if (r) { const t = { ref: r, nom: "", repere: "", local: "", conf: 0.5, _k: K(), page: index }; R.tableaux.push(t); tabMap[r] = r; return r; } return null; };
      const defTab = () => { if (P.tableaux.length) return tabMap[P.tableaux[0].ref]; if (R.tableaux.length) return R.tableaux[0].ref; const t = { ref: "T1", nom: "Tableau", repere: "", local: "", conf: 0.5, _k: K(), page: index }; R.tableaux.push(t); return "T1"; };
      for (const a of P.appareils) {
        const tab = tabRef(a.tableau) || defTab();
        let ex = R.appareils.find(x => x.ref === a.ref && (!a.tableau || x.tableau === tab)) || (a.repere && R.appareils.find(x => x.tableau === tab && key(x.repere) === key(a.repere)));
        if (ex) { fill(ex, a, ["repere", "label", "poles", "In", "courbe", "pdc", "idn", "typeDiff"]); if (ex.kind === "autre" && a.kind !== "autre") ex.kind = a.kind; }
        else { ex = { ...a, tableau: tab, _k: K(), page: index }; if (R.appareils.some(x => x.ref === ex.ref)) ex.ref = ex.ref + "_" + index; R.appareils.push(ex); }
        devMap[a.ref] = ex.ref;
      }
      for (const a of R.appareils) if (a.page === index && a.parent && devMap[a.parent]) a.parent = devMap[a.parent];
      const devRef = r => (r ? devMap[r] || (R.appareils.some(x => x.ref === r) ? r : r) : null);
      for (const c of P.circuits) {
        const app = devRef(c.appareil);
        const appObj = R.appareils.find(x => x.ref === app);
        const tab = appObj ? appObj.tableau : tabRef(c.tableau);
        let ex = R.circuits.find(x => x.lettre === c.lettre && (!tab || !x.tableau || x.tableau === tab));
        if (ex) {
          fill(ex, c, ["nom", "usage", "dedie"]); fill(ex.cable, c.cable, ["type", "cond", "section"]);
          if (!ex.appareil && app) ex.appareil = app;
          if (!ex.tableau && tab) ex.tableau = tab;
          ex.conf = Math.min(ex.conf, c.conf);
        } else R.circuits.push({ lettre: c.lettre, nom: c.nom, appareil: app, tableau: tab, usage: c.usage, dedie: c.dedie, cable: { ...c.cable }, conf: c.conf, _k: K(), page: index });
      }
      for (const p of P.points) {
        const ex = p.ordre !== null && R.points.find(x => x.circuit === p.circuit && x.ordre === p.ordre && (x.symbole === p.symbole || x.page !== index));
        if (ex && ex.page !== index) {
          fill(ex, p, ["libelle", "local"]);
          if (p.x !== null && ex.x === null) { ex.x = p.x; ex.y = p.y; ex.posPage = index; }
          ex.conf = Math.min(ex.conf, p.conf);
        } else R.points.push({ ...p, posPage: p.x !== null ? index : null, _k: K(), page: index });
      }
      R.ecarts.push(...AI.checkCounts(P, index));
    }
    // Points d'un circuit inconnu → circuit créé (à vérifier), pour ne rien perdre.
    for (const p of R.points) if (p.circuit && !R.circuits.some(c => c.lettre === p.circuit)) R.circuits.push({ lettre: p.circuit, nom: "", appareil: null, tableau: null, usage: "", dedie: "", cable: { type: "", cond: "", section: null }, conf: 0.3, _k: K(), page: p.page });
    AI.reorder(R);
    return R;
  };

  // Ordres définitifs : ordre relevé puis ordre de lecture, renumérotés 1..n par circuit.
  AI.reorder = R => {
    const by = {};
    R.points.forEach((p, i) => { (by[p.circuit] = by[p.circuit] || []).push([p, i]); });
    for (const l of Object.values(by)) l.sort((a, b) => ((a[0].ordre ?? 1e9) - (b[0].ordre ?? 1e9)) || a[1] - b[1]).forEach(([p], i) => { p.ordre = i + 1; });
    return R;
  };

  /* ====================== Relevé → modèle ====================== */
  const LOCAL_TYPE = n => { const f = fold(n); return /douche/.test(f) ? "douche" : /bain|sdb/.test(f) ? "sdb" : /exter|jardin|terrass|facade|cour\b/.test(f) ? "exterieur" : /garage|carport/.test(f) ? "garage" : /cave/.test(f) ? "cave" : /techn|chaufferie|buanderie/.test(f) ? "technique" : "sec"; };
  const PREFIX = { branchement: "-QA", sectionneur: "-QB", interrupteur: "-QB", disj: "-QF", disjdiff: "-QF", diff: "-FB", fusible: "-FU", parafoudre: "-FC", contacteur: "-QA", telerupteur: "-KF", relais: "-KF", minuterie: "-KF", compteur: "-PG", onduleur: "-TB", batterie: "-GB", borne: "-EV", autre: "-X" };
  const nextRepere = (inst, kind, extra) => {
    const p = PREFIX[kind] || "-X";
    let max = 0;
    for (const d of [...inst.devices, ...(extra || [])]) if (d.repere && d.repere.startsWith(p)) { const n = parseInt(d.repere.slice(p.length), 10); if (n > max) max = n; }
    return p + (max + 1);
  };
  const blankDevice = o => Object.assign({ id: newId("d"), tableau: null, parent: null, kind: "disj", repere: "", label: "", poles: 2, In: null, courbe: "", pdc: null, idn: null, typeDiff: "", selectif: false, marque: "", ref: "", modules: null, regime: null }, o);

  // opts : { regime, tabCible: { ref: idTableauExistant|"" }, plans: [{ pageIndex, planId }] (positions à reporter, plans créés par l'appelant) }
  AI.toModel = (R, inst, opts = {}) => {
    const regime = opts.regime || "nouveau";
    const out = { tableaux: [], devices: [], circuits: [], points: [], locaux: [], positions: {}, warnings: [] };
    const tabId = {}, devId = {}, circId = {};
    const locByKey = {};
    (inst.locaux || []).forEach(l => { locByKey[key(l.nom)] = l.id; });
    const localId = nom => {
      if (!str(nom)) return "";
      const k0 = key(nom);
      if (!locByKey[k0]) { const l = { id: newId("l"), nom: str(nom), niveau: "", type: LOCAL_TYPE(nom) }; out.locaux.push(l); locByKey[k0] = l.id; }
      return locByKey[k0];
    };
    const tabRegime = {};
    for (const t of R.tableaux) {
      const cible = opts.tabCible && opts.tabCible[t.ref];
      const exist = cible && inst.tableaux.find(x => x.id === cible);
      if (exist) { tabId[t.ref] = exist.id; tabRegime[exist.id] = exist.regime || "nouveau"; continue; }
      const nt = { id: newId("t"), nom: t.nom || "Tableau " + t.ref, repere: t.repere || "", local: localId(t.local), rangees: 4, modules: 13, ip: "", regime, alimentePar: null };
      out.tableaux.push(nt); tabId[t.ref] = nt.id; tabRegime[nt.id] = regime;
    }
    const firstTab = () => {
      if (out.tableaux[0]) return out.tableaux[0].id;
      const v = Object.values(tabId)[0]; if (v) return v;
      const nt = { id: newId("t"), nom: "Tableau importé", repere: "", local: "", rangees: 4, modules: 13, ip: "", regime, alimentePar: null };
      out.tableaux.push(nt); tabRegime[nt.id] = regime; return nt.id;
    };
    for (const a of R.appareils) {
      const tb = tabId[a.tableau] || firstTab();
      const d = blankDevice({ tableau: tb, kind: KINDS.includes(a.kind) ? a.kind : "autre", repere: a.repere, label: a.label, poles: a.poles ?? 2, In: a.In, courbe: a.courbe || "", pdc: a.pdc, idn: a.idn, typeDiff: a.typeDiff || "", regime: tabRegime[tb] !== regime ? regime : null });
      devId[a.ref] = d.id; out.devices.push(d);
    }
    R.appareils.forEach((a, i) => { const d = out.devices[i]; d.parent = a.parent && devId[a.parent] && devId[a.parent] !== d.id ? devId[a.parent] : null; });
    // Parents cycliques éventuels : coupés.
    for (const d of out.devices) { const seen = new Set([d.id]); let p = d.parent; while (p) { if (seen.has(p)) { d.parent = null; out.warnings.push("Boucle d'appareils coupée : " + (d.repere || d.label || d.kind)); break; } seen.add(p); p = (out.devices.find(x => x.id === p) || {}).parent; } }
    // Tableau alimenté par un appareil d'un autre tableau : un circuit « tableau » relevé ne peut pas être lié automatiquement de façon sûre → laissé à l'utilisateur.
    const used = new Set(inst.circuits.map(c => c.lettre));
    for (const c of R.circuits) {
      let dev = c.appareil && devId[c.appareil];
      if (!dev) {
        const tb = tabId[c.tableau] || firstTab();
        const d = blankDevice({ tableau: tb, kind: "disj", label: "Protection non relevée", regime: tabRegime[tb] !== regime ? regime : null });
        out.devices.push(d); dev = d.id;
        out.warnings.push("Circuit " + c.lettre + " : protection non relevée, disjoncteur à compléter.");
      }
      if (used.has(c.lettre)) out.warnings.push("La lettre " + c.lettre + " existe déjà dans le modèle : à renommer.");
      used.add(c.lettre);
      const nc = { id: newId("c"), lettre: c.lettre, nom: c.nom, device: dev, usage: USAGES.includes(c.usage) ? c.usage : "autre", dedie: c.dedie || "", cable: { type: c.cable.type || "", cond: c.cable.cond || "", section: c.cable.section ?? null, longueur: null, pose: "" }, alimenteTableau: null, regime: null };
      circId[c.lettre] = nc.id; out.circuits.push(nc);
    }
    const planOf = {};
    for (const p of arr(opts.plans)) planOf[p.pageIndex] = p;
    for (const p of R.points) {
      const c = circId[p.circuit];
      if (!c) { out.warnings.push("Point « " + (p.libelle || p.symbole) + " » sans circuit : ignoré."); continue; }
      const np = { id: newId("p"), circuit: c, ordre: p.ordre, kind: p.symbole, nom: p.libelle || "", local: localId(p.local), qty: p.qty || 1, puissanceW: null, ip: "", hauteurCm: null, volumeSdb: null, regime: null };
      out.points.push(np);
      const pl = p.posPage !== null && p.posPage !== undefined && planOf[p.posPage];
      if (pl && p.x !== null && p.y !== null) out.positions[np.id] = { plan: pl.planId, x: Math.round(p.x * (pl.w || 1000)), y: Math.round(p.y * (pl.h || 1000)), rot: 0 };
    }
    return out;
  };

  // Ajoute le résultat de toModel au modèle (pas d'enregistrement ici).
  AI.applyImport = (inst, out, plans) => {
    inst.locaux.push(...out.locaux); inst.tableaux.push(...out.tableaux); inst.devices.push(...out.devices);
    inst.circuits.push(...out.circuits); inst.points.push(...out.points);
    if (plans && plans.length) inst.plans.push(...plans);
    inst.vues = inst.vues || {}; inst.vues.position = inst.vues.position || { pos: {} }; inst.vues.position.pos = inst.vues.position.pos || {};
    Object.assign(inst.vues.position.pos, out.positions);
    Elec.invalidate && Elec.invalidate();
    return inst;
  };

  /* ====================== Invite de relevé ====================== */
  AI.prevContext = R => {
    if (!R || (!R.tableaux.length && !R.appareils.length && !R.circuits.length)) return "(rien : c'est la première page lue)";
    const L = [];
    if (R.tableaux.length) L.push("Tableaux : " + R.tableaux.map(t => `${t.ref}${t.nom ? " « " + t.nom + " »" : ""}${t.repere ? " " + t.repere : ""}`).join(" ; "));
    if (R.appareils.length) L.push("Appareils : " + R.appareils.map(a => `${a.ref} (${a.tableau}, ${a.kind}${a.In ? " " + a.In + " A" : ""}${a.idn ? " " + a.idn + " mA" : ""}${a.repere ? " " + a.repere : ""}${a.parent ? ", parent " + a.parent : ""})`).join(" ; "));
    if (R.circuits.length) L.push("Circuits : " + R.circuits.map(c => { const n = R.points.filter(p => p.circuit === c.lettre).length; return `${c.lettre}${c.nom ? " « " + c.nom + " »" : ""}${c.appareil ? " sur " + c.appareil : ""}, ${n} point(s) relevé(s)${n ? ", dernier " + c.lettre + n : ""}`; }).join(" ; "));
    return L.join("\n").slice(0, 6000);
  };

  AI.extractPrompt = ({ n, total, name, prev, symbols }) => `Tu RELÈVES le contenu d'une page d'un dossier d'installation électrique domestique belge (RGIE) : schéma unifilaire, plan de position, vue ou photo de tableau, ou liste de circuits, dessiné à la main ou imprimé. Tu ne dessines rien et tu n'inventes rien : tu recopies ce qui est écrit et tu comptes ce qui est dessiné.

PAGE ${n} sur ${total}${name ? " (fichier « " + name + " »)" : ""}.

1. Classe la page dans "type" : "unifilaire" | "position" (plan d'un niveau ou d'une pièce avec des symboles placés) | "tableau" (vue ou photo du tableau) | "liste" (liste ou tableau de circuits) | "autre".
2. Relève tout ce qui est électrique, au format JSON ci-dessous. Règles :
- Libellés recopiés MOT POUR MOT (orthographe, abréviations et majuscules d'origine) ; partie illisible → « ? » ; absent → "".
- Une valeur non écrite reste null : ne déduis jamais un calibre, une section, une sensibilité ou un type d'après l'usage.
- Des symboles identiques groupés avec une quantité (« ×17 », « 17x », « 17 prises ») = UN seul point avec "qty": 17.
- "symbole" : l'id le plus proche dans la LISTE DES SYMBOLES ; si aucun ne convient, "autre" et décris ce que tu vois dans "symboleBrut".
- Un repère de point « B7 » donne "circuit": "B" et "ordre": 7. Sans numéro écrit, "ordre": null (l'ordre de lecture le long du circuit sera conservé).
- "controle" : pour chaque circuit de la page, compte une SECONDE fois, indépendamment, le nombre total de symboles de chaque type dessinés pour ce circuit sur CETTE page (quantités comprises). Ce décompte sert à vérifier ton relevé.
- "conf" : ta confiance de 0 à 1 pour chaque élément (lisibilité, certitude du rattachement au circuit).
- "x", "y" : position relative du symbole sur la page (0 = bord gauche/haut, 1 = bord droit/bas), uniquement sur un plan de position ; sinon null.
- "local" : nom de la pièce tel qu'écrit sur le plan ou le schéma, sinon "".
- Réutilise les "ref" des tableaux et appareils DÉJÀ RELEVÉS ci-dessous quand c'est le même élément ; un circuit déjà commencé garde sa lettre et sa numérotation continue (mets "suite": true).
- "kind" des appareils : branchement, compteur, sectionneur, disj, diff, disjdiff, fusible, parafoudre, contacteur, telerupteur, relais, minuterie, interrupteur, onduleur, batterie, borne, autre.
- Unités : In en A, idn en mA, pdc en kA, section en mm² (nombres) ; typeDiff A | AC | F | B ; courbe B | C | D.
- "parent" : ref de l'appareil directement en amont (null s'il n'y en a pas) ; "appareil" d'un circuit : ref de sa protection.
- Page sans contenu électrique : listes vides et explication dans "remarques".

LISTE DES SYMBOLES (id : description)
${symbols.map(s => s.id + " : " + s.nom).join("\n")}

DÉJÀ RELEVÉ SUR LES PAGES PRÉCÉDENTES
${prev}

FORMAT (JSON uniquement)
{"page":{"type":"unifilaire","titre":"","niveau":"","remarques":"ce qui est illisible ou douteux"},
 "tableaux":[{"ref":"T1","nom":"","repere":"","local":"","conf":0.9}],
 "appareils":[{"ref":"Q1","tableau":"T1","parent":null,"kind":"disj","repere":"","label":"","poles":2,"In":16,"courbe":"C","pdc":null,"idn":null,"typeDiff":"","conf":0.9}],
 "circuits":[{"lettre":"A","nom":"","appareil":"Q1","tableau":"T1","usage":"eclairage|prises|mixte|dedie|tableau|production|autre","dedie":"","cable":{"type":"","cond":"","section":null},"suite":false,"controle":{"prise":0},"conf":0.9}],
 "points":[{"circuit":"A","ordre":1,"symbole":"prise","symboleBrut":"","libelle":"","qty":1,"local":"","x":null,"y":null,"conf":0.9}]}`;

  /* ====================== Assistant : contexte ====================== */
  const devTxt = d => [d.poles ? (Elec.polesText ? Elec.polesText(d.poles) : d.poles + "P") : "", d.In ? d.In + " A" : "", d.courbe ? "courbe " + d.courbe : "", d.idn ? d.idn + " mA" : "", d.typeDiff ? "type " + d.typeDiff : "", d.pdc ? d.pdc + " kA" : "", d.selectif ? "sélectif" : ""].filter(Boolean).join(" ");
  const devName = d => (d ? (d.repere || d.label || KIND_FR[d.kind] || d.kind) : "?");
  const compact = o => JSON.stringify(o, (k, v) => (v === null || v === "" || (Array.isArray(v) && !v.length) ? undefined : v));

  AI.summary = inst => {
    const ix = Elec.idx(inst), L = [];
    L.push("Tableaux :");
    inst.tableaux.forEach(t => L.push(`- ${t.id} « ${t.nom} » ${t.repere || ""} régime ${t.regime || "nouveau"}${t.alimentePar ? ", alimenté par " + t.alimentePar : ""}`));
    L.push("Appareils (id | tableau | parent | type | repère | caractéristiques) :");
    inst.devices.forEach(d => L.push(`- ${d.id} | ${d.tableau} | ${d.parent || "-"} | ${d.kind} | ${d.repere || ""} ${d.label ? "« " + d.label + " »" : ""} | ${devTxt(d)}${d.regime ? " | régime " + d.regime : ""}`));
    L.push("Circuits (id | lettre | nom | protection | usage | câble | points) :");
    inst.circuits.forEach(c => {
      const cnt = {};
      ix.pointsOf(c.id).forEach(p => { cnt[p.kind] = (cnt[p.kind] || 0) + (p.qty || 1); });
      const cab = c.cable || {};
      L.push(`- ${c.id} | ${c.lettre} | « ${c.nom || ""} » | ${c.device} | ${c.usage || ""}${c.dedie ? " (" + c.dedie + ")" : ""} | ${[cab.type, cab.cond, cab.section ? cab.section + " mm²" : ""].filter(Boolean).join(" ")} | ${Object.entries(cnt).map(([k, n]) => k + "×" + n).join(", ") || "aucun point"}`);
    });
    if (inst.locaux.length) L.push("Locaux : " + inst.locaux.map(l => `${l.id} ${l.nom} (${l.type || "?"})`).join(" ; "));
    return L.join("\n");
  };

  AI.selectionText = (inst, sel) => {
    if (!sel || !sel.id) return "aucune";
    const ix = Elec.idx(inst);
    if (sel.type === "device") { const d = ix.dev(sel.id); return d ? `appareil ${d.id} ${devName(d)} (${d.kind} ${devTxt(d)})` : "aucune"; }
    if (sel.type === "circuit") { const c = ix.circ(sel.id); return c ? `circuit ${c.id} ${c.lettre} « ${c.nom || ""} » protégé par ${devName(ix.dev(c.device))}` : "aucune"; }
    if (sel.type === "point") { const p = ix.point(sel.id); return p ? `point ${p.id} ${Elec.ref ? Elec.ref(p, inst) : ""} ${p.kind}${p.local ? " dans " + ((ix.local(p.local) || {}).nom || p.local) : ""}` : "aucune"; }
    if (sel.type === "tableau") { const t = ix.tab(sel.id); return t ? `tableau ${t.id} « ${t.nom} »` : "aucune"; }
    return sel.type + " " + sel.id;
  };

  const STOP = new Set("avec dans pour quel quelle quels quelles comment est-ce faut faire peut peux sont mais plus moins cette celui entre tout tous toute toutes elle elles nous vous leur leurs etre avoir quoi dois doit sans sous chez donc alors aussi bien encore".split(" "));
  const SYN = { sdb: "salle bain", diff: "differentiel", ddr: "differentiel", disj: "disjoncteur", pv: "photovoltaique", borne: "vehicule recharge", terre: "terre", section: "section conducteur", calibre: "courant assigne", prise: "prise courant", douche: "salle bain douche", cuisiniere: "cuisson", taque: "cuisson" };
  AI.keywords = q => {
    const w = fold(q).replace(/[^a-z0-9.\s]/g, " ").split(/\s+/).filter(x => x.length >= 3 && !STOP.has(x));
    const out = new Set();
    w.forEach(x => { out.add(x.replace(/s$/, "")); if (SYN[x]) SYN[x].split(" ").forEach(y => out.add(y)); });
    return [...out];
  };
  // Règles pertinentes pour la question (titre, référence) : référence citée, mots-clés, sélection.
  AI.pickRules = (rules, question, max = 15) => {
    rules = arr(rules);
    const refs = (String(question).match(/\b\d+(\.\d+){1,5}\b/g) || []);
    const kw = AI.keywords(question);
    return rules.map(r => {
      const hay = fold([r.titre, r.ref, r.id, r.consigne, r.scope].join(" "));
      let s = 0;
      refs.forEach(x => { if (String(r.ref || "").startsWith(x)) s += 10; });
      kw.forEach(k => { if (hay.includes(k)) s += k.length > 5 ? 2 : 1; });
      return [s, r];
    }).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, max).map(x => x[1]);
  };

  const rappels = () => {
    const r = Elec.rappelsSecurite;
    if (!r) return "";
    try { const v = typeof r === "function" ? r() : r; return Array.isArray(v) ? v.map(x => "- " + (typeof x === "string" ? x : x.texte || x.titre || JSON.stringify(x))).join("\n") : String(v); } catch { return ""; }
  };

  AI.buildContext = (inst, { question = "", selection = null } = {}) => {
    const raccord = compact(inst.raccord || {});
    let alerts = [];
    if (typeof Elec.analyze === "function") { try { alerts = Elec.analyze(inst).filter(a => a.statut !== "justifie").slice(0, 30); } catch (e) { alerts = []; } }
    const rules = AI.pickRules(Elec.rules, question + " " + AI.selectionText(inst, selection));
    const parts = [
      "VERSION RGIE : Livre 1 version " + (inst.rgie || "07"),
      "QUESTIONNAIRE DE RACCORDEMENT : " + raccord,
      "MODÈLE DE L'INSTALLATION\n" + AI.summary(inst).slice(0, 14000),
      "OBJET SÉLECTIONNÉ : " + AI.selectionText(inst, selection),
      "ALERTES OUVERTES DU MOTEUR (" + alerts.length + ") :\n" + (alerts.map(a => `- [${a.gravite}] ${a.ref} ${a.titre} — ${a.objId} : ${a.msg}${a.fix ? " (piste : " + a.fix + ")" : ""}`).join("\n") || "aucune"),
      "ARTICLES DU RGIE PERTINENTS (règles du moteur) :\n" + (rules.map(r => `- ${r.ref} ${r.titre}`).join("\n") || "aucun trouvé par mots-clés")
    ];
    const rs = rappels();
    if (rs) parts.push("RAPPELS DE SÉCURITÉ DE L'APPLICATION :\n" + rs);
    return parts.join("\n\n");
  };

  AI.assistantPrompt = (inst, { question, selection, history }) => `Tu es l'assistant du module Électricité d'un carnet technique de maison en Belgique. L'utilisateur est le propriétaire, ingénieur électromécanicien, mais pas installateur agréé. Référentiel : RGIE Livre 1 version ${inst.rgie || "07"} (d'application au 1/11/2026).

RÈGLES ABSOLUES
- Appuie chaque exigence sur un article du RGIE en citant sa référence, uniquement parmi celles fournies dans le contexte (alertes, articles pertinents). Si l'article utile n'y figure pas, dis-le et renvoie au texte officiel du Livre 1.
- Ne déclare JAMAIS l'installation, un tableau ou un circuit « conforme » : seuls le moteur de contrôle de l'application (pour ses propres vérifications) et l'organisme agréé lors du contrôle peuvent se prononcer. Tu peux dire qu'une alerte précise est levée par une modification.
- Pour toute intervention physique : mise hors tension, consignation, vérification d'absence de tension avec un appareil adapté avant de toucher ; travaux sous tension exclus.
- Si la question sort du RGIE domestique ou des données fournies (raccordement au réseau, normes produit, prix…), dis-le clairement et renvoie au texte officiel, au gestionnaire de réseau (GRD) ou à un installateur électricien.
- N'invente aucune valeur absente du modèle ; signale les données manquantes.
- Réponds en français (Belgique), concis et technique (250 mots au plus sauf demande), texte simple ; listes « - » et **gras** autorisés.

ACTIONS PROPOSÉES
Si une modification concrète du modèle est utile, termine ta réponse par UN bloc (et rien après) :
${FENCE}actions
[{"type":"addCircuit","deviceId":"…","nom":"…","usage":"prises","section":2.5,"In":20}]
${FENCE}
Types disponibles :
- addCircuit {deviceId, nom, usage (eclairage|prises|mixte|dedie|autre), section (mm²), In (A), courbe?} — deviceId = protection ou différentiel amont ; un disjoncteur est créé si nécessaire.
- addPoint {circuitId, kind (id de symbole), local (nom ou id), qty?, nom?}
- moveCircuit {circuitId, toDeviceId} — place le circuit (et son disjoncteur dédié) sous un autre appareil.
- setDevice {deviceId, champs:{In?, idn?, typeDiff?, courbe?, poles?, pdc?, label?, repere?, selectif?}}
- setCircuit {circuitId, champs:{nom?, usage?, section?, cable?}}
- addDevice {parentId, kind, In?, idn?, typeDiff?, poles?, courbe?, label?}
N'utilise que des id présents dans le modèle ci-dessous. Pas de bloc s'il n'y a rien à modifier. L'utilisateur verra un aperçu et décidera.

${AI.buildContext(inst, { question, selection })}

HISTORIQUE RÉCENT
${(history || []).map(m => (m.role === "user" ? "Utilisateur : " : "Assistant : ") + clip2(m.text, 900)).join("\n") || "(début de la discussion)"}

QUESTION
${question}`;
  const clip2 = (s, n) => { s = String(s || ""); return s.length > n ? s.slice(0, n) + "…" : s; };

  /* ====================== Actions typées ====================== */
  const ACTIONS = { addCircuit: "Ajouter un circuit", addPoint: "Ajouter un point", moveCircuit: "Déplacer un circuit", setDevice: "Modifier un appareil", setCircuit: "Modifier un circuit", addDevice: "Ajouter un appareil" };
  const DEV_FIELDS = { kind: "k", repere: "s", label: "s", poles: "p", In: "n", courbe: "s", pdc: "n", idn: "n", typeDiff: "td", selectif: "b", marque: "s", ref: "s", modules: "n", regime: "r" };
  const CIRC_FIELDS = { nom: "s", usage: "u", dedie: "s", lettre: "s", regime: "r", "cable.type": "s", "cable.cond": "s", "cable.section": "n", "cable.longueur": "n", "cable.pose": "s" };
  const castField = (t, v) => {
    if (t === "n") return num(v);
    if (t === "p") return Elec.normPoles ? Elec.normPoles(v) : num(v); // 1, 2, 3, 4 ou "1N" (1P+N)
    if (t === "b") return v === true || v === "true" || v === 1 || v === "oui";
    if (t === "k") { const k = normKind(v); return k; }
    if (t === "u") return normUsage(v) || "autre";
    if (t === "td") return (str(v).toUpperCase().match(/^(AC|A|F|B)$/) || [""])[0];
    if (t === "r") return v === null || v === "" ? null : (Elec.REGIMES && Elec.REGIMES[v] ? v : undefined);
    return str(v);
  };
  // Aplati et filtre les champs d'une action set* (liste blanche).
  const flatChamps = (champs, allowed) => {
    const o = {};
    if (!champs || typeof champs !== "object") return o;
    const put = (k, v) => {
      if (k === "section") k = "cable.section";
      if (!allowed[k]) return;
      const c = castField(allowed[k], v);
      if (c !== undefined) o[k] = c;
    };
    for (const [k, v] of Object.entries(champs)) {
      if (k === "cable" && v && typeof v === "object") for (const [k2, v2] of Object.entries(v)) put("cable." + k2, v2);
      else put(k, v);
    }
    return o;
  };
  const getF = (obj, p) => p.split(".").reduce((a, k) => (a == null ? undefined : a[k]), obj);
  const setF = (obj, p, v) => { const ks = p.split("."); let a = obj; ks.slice(0, -1).forEach(k => { if (!a[k] || typeof a[k] !== "object") a[k] = {}; a = a[k]; }); a[ks.at(-1)] = v; };

  AI.parseActions = text => {
    const s = String(text || "");
    const re = new RegExp(FENCE + "\\s*actions\\s*\\n?([\\s\\S]*?)(?:" + FENCE + "|$)", "i");
    const m = s.match(re);
    if (!m) return { text: s.trim(), actions: [], errors: [] };
    const clean = (s.slice(0, m.index) + s.slice(m.index + m[0].length)).trim();
    let list;
    try { list = JSON.parse(m[1].trim()); } catch { return { text: clean, actions: [], errors: ["Bloc d'actions illisible."] }; }
    if (list && !Array.isArray(list) && Array.isArray(list.actions)) list = list.actions;
    if (!Array.isArray(list)) list = [list];
    const actions = [], errors = [];
    for (const a of list) {
      if (!a || typeof a !== "object" || !ACTIONS[a.type]) { errors.push("Action inconnue : " + (a && a.type)); continue; }
      actions.push(a);
    }
    return { text: clean, actions, errors };
  };

  AI.validateAction = (inst, a) => {
    const ix = Elec.idx(inst);
    if (!a || !ACTIONS[a.type]) return "Action inconnue.";
    switch (a.type) {
      case "addCircuit": return ix.dev(a.deviceId) ? null : "Appareil introuvable : " + a.deviceId;
      case "addPoint": return ix.circ(a.circuitId) ? (str(a.kind) ? null : "Type de point manquant.") : "Circuit introuvable : " + a.circuitId;
      case "moveCircuit": { const c = ix.circ(a.circuitId), d = ix.dev(a.toDeviceId); if (!c) return "Circuit introuvable : " + a.circuitId; if (!d) return "Appareil introuvable : " + a.toDeviceId; const p = ix.dev(c.device); if (p && p.id === d.id) return "Le circuit est déjà sur cet appareil."; if (p && PROT.includes(p.kind) && ix.circuitsOfDev(p.id).length === 1 && (d.id === p.id || ix.upstream(d.id).some(x => x.id === p.id))) return "Déplacement impossible : boucle."; return null; }
      case "setDevice": return ix.dev(a.deviceId) ? (Object.keys(flatChamps(a.champs, DEV_FIELDS)).length ? null : "Aucun champ modifiable.") : "Appareil introuvable : " + a.deviceId;
      case "setCircuit": return ix.circ(a.circuitId) ? (Object.keys(flatChamps(a.champs, CIRC_FIELDS)).length ? null : "Aucun champ modifiable.") : "Circuit introuvable : " + a.circuitId;
      case "addDevice": return a.parentId && !ix.dev(a.parentId) ? "Appareil amont introuvable : " + a.parentId : (a.parentId || inst.tableaux.length ? null : "Aucun tableau.");
    }
    return null;
  };

  const showV = (k, v) => (v === null || v === undefined || v === "" ? "—" : typeof v === "boolean" ? (v ? "oui" : "non") : k === "In" ? fmtN(v) + " A" : k === "idn" ? fmtN(v) + " mA" : k === "pdc" ? fmtN(v) + " kA" : k === "cable.section" ? fmtN(v) + " mm²" : String(v));
  const needsNewProt = (ix, dev) => !PROT.includes(dev.kind) || ix.circuitsOfDev(dev.id).length > 0;

  // Aperçu lisible avant application : { titre, lignes[], erreur }
  AI.describeAction = (inst, a) => {
    const err = AI.validateAction(inst, a);
    const titre = ACTIONS[a && a.type] || "Action";
    if (err) return { titre, lignes: [], erreur: err };
    const ix = Elec.idx(inst), L = [];
    if (a.type === "addCircuit") {
      const d = ix.dev(a.deviceId);
      L.push(`Nouveau circuit ${Elec.nextLetter(inst)} « ${str(a.nom) || "sans nom"} » (${USAGE_FR[normUsage(a.usage)] || "autre"}${num(a.section) ? ", " + fmtN(num(a.section)) + " mm²" : ""})`);
      if (needsNewProt(ix, d)) L.push(`Nouveau disjoncteur ${num(a.In) ? fmtN(num(a.In)) + " A" : "(calibre à préciser)"}${a.courbe ? " courbe " + str(a.courbe).toUpperCase() : ""} sous ${devName(PROT.includes(d.kind) ? ix.dev(d.parent) : d)}`);
      else L.push(`Protégé par ${devName(d)} ${devTxt(d)}`);
    } else if (a.type === "addPoint") {
      const c = ix.circ(a.circuitId);
      L.push(`Point ${c.lettre}${ix.pointsOf(c.id).length + 1} : ${str(a.kind)}${qtyOf(a.qty) > 1 ? " ×" + qtyOf(a.qty) : ""}${a.local ? " — " + ((ix.local(a.local) || {}).nom || str(a.local)) : ""}${a.nom ? " « " + str(a.nom) + " »" : ""}`);
    } else if (a.type === "moveCircuit") {
      const c = ix.circ(a.circuitId), p = ix.dev(c.device), to = ix.dev(a.toDeviceId);
      const dedicated = p && PROT.includes(p.kind) && ix.circuitsOfDev(p.id).length === 1 && !PROT.includes(to.kind);
      L.push(dedicated ? `Disjoncteur ${devName(p)} (circuit ${c.lettre}) : amont ${devName(ix.dev(p.parent))} → ${devName(to)}` : `Circuit ${c.lettre} : protection ${devName(p)} → ${devName(to)}`);
    } else if (a.type === "setDevice") {
      const d = ix.dev(a.deviceId);
      for (const [k, v] of Object.entries(flatChamps(a.champs, DEV_FIELDS))) L.push(`${devName(d)} · ${k} : ${showV(k, getF(d, k))} → ${showV(k, v)}`);
    } else if (a.type === "setCircuit") {
      const c = ix.circ(a.circuitId);
      for (const [k, v] of Object.entries(flatChamps(a.champs, CIRC_FIELDS))) L.push(`Circuit ${c.lettre} · ${k.replace("cable.", "câble ")} : ${showV(k, getF(c, k))} → ${showV(k, v)}`);
    } else if (a.type === "addDevice") {
      const p = a.parentId ? ix.dev(a.parentId) : null, k = normKind(a.kind);
      L.push(`Nouvel appareil ${nextRepere(inst, k)} : ${KIND_FR[k]} ${devTxt(flatChamps(a, DEV_FIELDS))}${p ? " sous " + devName(p) : ""}`);
    }
    return { titre, lignes: L, erreur: null };
  };

  // Applique une action au modèle. Renvoie { undo: [opérations inverses JSON] } ou lève une erreur.
  AI.applyAction = (inst, a) => {
    const err = AI.validateAction(inst, a);
    if (err) throw new Error(err);
    const ix = Elec.idx(inst), undo = [];
    if (a.type === "addCircuit") {
      const d = ix.dev(a.deviceId);
      let prot = d;
      if (needsNewProt(ix, d)) {
        prot = blankDevice({ tableau: d.tableau, parent: PROT.includes(d.kind) ? d.parent : d.id, kind: "disj", repere: nextRepere(inst, "disj"), poles: d.poles || 2, In: num(a.In), courbe: (str(a.courbe).toUpperCase().match(/^[BCD]$/) || [""])[0] });
        inst.devices.push(prot);
      }
      const c = { id: newId("c"), lettre: Elec.nextLetter(inst), nom: str(a.nom), device: prot.id, usage: normUsage(a.usage) || "autre", dedie: str(a.dedie), cable: { type: str(a.cableType), cond: str(a.cond), section: num(a.section), longueur: null, pose: "" }, alimenteTableau: null, regime: null };
      inst.circuits.push(c);
      undo.push({ op: "remove", type: "circuit", id: c.id });
      if (prot !== d) undo.push({ op: "remove", type: "device", id: prot.id });
    } else if (a.type === "addPoint") {
      let local = str(a.local);
      if (local && !ix.local(local)) {
        const ex = inst.locaux.find(l => key(l.nom) === key(local));
        if (ex) local = ex.id;
        else { const l = { id: newId("l"), nom: local, niveau: "", type: LOCAL_TYPE(local) }; inst.locaux.push(l); local = l.id; undo.push({ op: "remove", type: "local", id: l.id }); }
      }
      const max = ix.pointsOf(a.circuitId).reduce((m, p) => Math.max(m, p.ordre || 0), 0);
      const syms = AI.symbolList().map(x => x.id);
      const p = { id: newId("p"), circuit: a.circuitId, ordre: max + 1, kind: AI.normSymbol(str(a.kind), syms).id, nom: str(a.nom), local, qty: qtyOf(a.qty), puissanceW: num(a.puissanceW), ip: "", hauteurCm: null, volumeSdb: null, regime: null };
      inst.points.push(p);
      undo.unshift({ op: "remove", type: "point", id: p.id });
    } else if (a.type === "moveCircuit") {
      const c = ix.circ(a.circuitId), p = ix.dev(c.device), to = ix.dev(a.toDeviceId);
      if (p && PROT.includes(p.kind) && ix.circuitsOfDev(p.id).length === 1 && !PROT.includes(to.kind)) {
        undo.push({ op: "set", coll: "devices", id: p.id, prev: { parent: p.parent, tableau: p.tableau } });
        p.parent = to.id; p.tableau = to.tableau;
      } else {
        undo.push({ op: "set", coll: "circuits", id: c.id, prev: { device: c.device } });
        c.device = to.id;
      }
    } else if (a.type === "setDevice" || a.type === "setCircuit") {
      const isDev = a.type === "setDevice";
      const o = isDev ? ix.dev(a.deviceId) : ix.circ(a.circuitId);
      const ch = flatChamps(a.champs, isDev ? DEV_FIELDS : CIRC_FIELDS), prev = {};
      for (const [k, v] of Object.entries(ch)) { const old = getF(o, k); prev[k] = old === undefined ? null : cl({ v: old }).v; setF(o, k, v); }
      undo.push({ op: "set", coll: isDev ? "devices" : "circuits", id: o.id, prev });
    } else if (a.type === "addDevice") {
      const p = a.parentId ? ix.dev(a.parentId) : null, k = normKind(a.kind);
      const f = flatChamps(a, DEV_FIELDS); delete f.kind;
      const d = blankDevice(Object.assign({ tableau: p ? p.tableau : (a.tableauId && ix.tab(a.tableauId) ? a.tableauId : inst.tableaux[0].id), parent: p ? p.id : null, kind: k, repere: nextRepere(inst, k) }, f));
      inst.devices.push(d);
      undo.push({ op: "remove", type: "device", id: d.id });
    }
    Elec.invalidate && Elec.invalidate();
    return { undo };
  };

  AI.undoAction = (inst, undo) => {
    for (const u of arr(undo)) {
      if (u.op === "remove") {
        if (Elec.remove) Elec.remove(inst, u.type, u.id);
        else { const coll = { point: "points", circuit: "circuits", device: "devices", local: "locaux" }[u.type]; inst[coll] = inst[coll].filter(x => x.id !== u.id); }
      } else if (u.op === "set") {
        const o = (inst[u.coll] || []).find(x => x.id === u.id);
        if (o) for (const [k, v] of Object.entries(u.prev || {})) setF(o, k, v);
      }
    }
    Elec.invalidate && Elec.invalidate();
  };

  /* ====================== Accès IA ====================== */
  const sampleFn = () => (typeof S !== "undefined" && S && S.sample) || null;
  const errMsg = e => {
    const c = e && e.code;
    return c === "not_granted" ? "IA non autorisée sur cette page." : c === "rate_limited" ? "Service IA saturé : réessayez dans un instant." : c === "truncated" ? "Réponse tronquée (page trop dense : recadrez-la en deux parties)." : c === "invalid_json" ? "Réponse illisible de l'IA." : c === "cancelled" ? "Interrompu." : c === "network_error" ? "Connexion impossible." : (e && e.message) || "Erreur de l'IA.";
  };
  // Un appel JSON pour une page : modèle avancé, repli automatique sur le modèle par défaut en cas d'erreur amont, un nouvel essai si JSON invalide.
  AI.readPage = async (prompt, blob, { signal, onTier, onText } = {}) => {
    const sm = sampleFn();
    const call = tier => { onTier && onTier(tier); return sm.json(prompt, { modelTier: tier, images: [blob], signal, onText }); };
    try { return await call("complex"); }
    catch (e) {
      if (signal && signal.aborted) throw e;
      if (e && (e.code === "upstream_error" || e.code === "rate_limited" || e.code === "empty_completion")) return await call("default");
      if (e && e.code === "invalid_json") return await call("complex");
      throw e;
    }
  };

  if (!hasDoc) return; // node (tests) : uniquement les fonctions pures.

  /* ====================== Interface : styles ====================== */
  Elec.css("ai", `
.elec-ai-ov{position:fixed;inset:0;z-index:48;background:var(--bg);display:flex;flex-direction:column;color:var(--ink)}
.elec-ai-ov header{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line);background:var(--surface);flex-wrap:wrap}
.elec-ai-ov header h2{font-size:1.05rem;margin:0;flex:1;min-width:160px}
.elec-ai-steps{display:flex;gap:6px;font-size:.82rem;color:var(--muted)}
.elec-ai-steps b{color:var(--ink)}
.elec-ai-body{flex:1;overflow:auto;padding:14px}
.elec-ai-foot{display:flex;gap:8px;align-items:center;justify-content:flex-end;flex-wrap:wrap;padding:10px 14px;border-top:1px solid var(--line);background:var(--surface)}
.elec-ai-foot .opts{margin-right:auto;display:flex;gap:6px 14px;align-items:center;flex-wrap:wrap;font-size:.88rem}
.elec-ai-foot .opts label{display:flex;gap:6px;align-items:center}
.elec-ai-foot .opts select{width:auto;min-height:34px;padding:4px 8px}
.elec-ai-foot .opts input[type=checkbox]{width:auto;min-height:0}
.elec-ai-drop{display:block;border:2px dashed var(--line);border-radius:10px;padding:18px;text-align:center;color:var(--muted);cursor:pointer;background:var(--surface)}
.elec-ai-drop.on{border-color:var(--accent);color:var(--ink)}
.elec-ai-pages{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px;margin-top:14px}
.elec-ai-pg{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px}
.elec-ai-pg .th{height:190px;display:grid;place-items:center;background:var(--surface-2);border-radius:6px;overflow:hidden}
.elec-ai-pg .th img{max-width:100%;max-height:190px;display:block}
.elec-ai-pg .nm{font-size:.8rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.elec-ai-pg .tb{display:flex;gap:4px;flex-wrap:wrap}
.elec-ai-pg .tb .btn{min-height:32px;padding:4px 8px;font-size:.82rem}
.elec-ai-st{font-size:.78rem;padding:1px 7px;border-radius:99px;border:1px solid var(--line)}
.elec-ai-st.ok{color:var(--ok);border-color:var(--ok)} .elec-ai-st.err{color:var(--bad);border-color:var(--bad)} .elec-ai-st.run{color:var(--warn);border-color:var(--warn)}
.elec-ai-prog{height:8px;background:var(--surface-2);border-radius:99px;overflow:hidden;border:1px solid var(--line)}
.elec-ai-prog i{display:block;height:100%;background:var(--accent);transition:width .3s}
.elec-ai-crop{position:relative;display:inline-block;touch-action:none;user-select:none;max-width:100%}
.elec-ai-crop img{display:block;max-width:100%;max-height:70vh}
.elec-ai-crop .r{position:absolute;border:2px solid var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent);box-shadow:0 0 0 9999px rgba(0,0,0,.35)}
.elec-ai-rev{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:0;flex:1;min-height:0}
.elec-ai-src{display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--line);background:var(--surface-2)}
.elec-ai-src .bar{display:flex;gap:6px;align-items:center;padding:8px;border-bottom:1px solid var(--line);flex-wrap:wrap;background:var(--surface)}
.elec-ai-src .bar .btn{min-height:32px;padding:4px 9px}
.elec-ai-view{flex:1;overflow:auto;min-height:0}
.elec-ai-view .wrap{position:relative;display:inline-block;transform-origin:0 0}
.elec-ai-view img{display:block;width:100%}
.elec-ai-mk{position:absolute;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:3px solid var(--accent);background:color-mix(in srgb,var(--accent) 25%,transparent);pointer-events:none}
.elec-ai-tree{overflow:auto;min-height:0;padding:12px;display:flex;flex-direction:column;gap:10px}
.elec-ai-node{border:1px solid var(--line);border-radius:8px;background:var(--surface);padding:8px 10px}
.elec-ai-node .elec-ai-node{margin-top:8px;border-width:0 0 0 2px;border-radius:0;padding:4px 0 4px 8px;background:none}
.elec-ai-node .elec-ai-node.low{border-left-color:var(--warn);box-shadow:none;background:color-mix(in srgb,var(--warn) 7%,transparent)}
.elec-ai-node .elec-ai-node.ecart{border-left-color:var(--bad);box-shadow:none;background:color-mix(in srgb,var(--bad) 6%,transparent)}
.elec-ai-node.low{border-color:var(--warn);box-shadow:inset 3px 0 0 var(--warn)}
.elec-ai-node.ecart{border-color:var(--bad);box-shadow:inset 3px 0 0 var(--bad)}
.elec-ai-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.elec-ai-row input,.elec-ai-row select{width:auto;min-height:32px;padding:4px 7px;font-size:.88rem}
.elec-ai-row .w1{width:4.2em}.elec-ai-row .w2{width:6.5em}.elec-ai-row .w3{flex:1;min-width:9em}
.elec-ai-row .lbl{font-size:.75rem;color:var(--muted)}
.elec-ai-row .x{min-height:30px;padding:2px 9px;margin-left:auto}
.elec-ai-pts{display:flex;flex-direction:column;gap:4px;margin-top:6px}
.elec-ai-pt{display:flex;flex-wrap:wrap;gap:5px;align-items:center;padding:3px 4px;border-radius:6px}
.elec-ai-pt.low{background:color-mix(in srgb,var(--warn) 14%,transparent)}
.elec-ai-pt input,.elec-ai-pt select{width:auto;min-height:30px;padding:3px 6px;font-size:.85rem}
.elec-ai-pt select{max-width:11em}.elec-ai-pt .w3{flex:1;min-width:7em}.elec-ai-pt .w2{width:7em}.elec-ai-pt .w1{width:3.4em}
.elec-ai-row select{max-width:13em}
.elec-ai-pt .ref{font-family:var(--font-mono);font-size:.82rem;min-width:2.6em}
.elec-ai-conf{font-size:.72rem;font-family:var(--font-mono);color:var(--muted)}
.elec-ai-conf.low{color:var(--warn);font-weight:600}
.elec-ai-warn{font-size:.82rem;color:var(--bad)}
.elec-ai-legend{display:flex;gap:12px;flex-wrap:wrap;font-size:.8rem;color:var(--muted)}
.elec-ai-legend span::before{content:"";display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:5px;vertical-align:-1px}
.elec-ai-legend .l1::before{background:var(--warn)} .elec-ai-legend .l2::before{background:var(--bad)}
.elec-ai-mobtabs{display:none}
@media (max-width:820px){
 .elec-ai-rev{grid-template-columns:1fr}
 .elec-ai-mobtabs{display:flex;gap:6px;padding:8px 14px;background:var(--surface);border-bottom:1px solid var(--line)}
 .elec-ai-rev[data-tab="src"] .elec-ai-tree{display:none}
 .elec-ai-rev[data-tab="tree"] .elec-ai-src{display:none}
 .elec-ai-src{border-right:0}
 .elec-ai-foot{padding:8px 10px;gap:6px}
 .elec-ai-foot .opts{flex-basis:100%;font-size:.82rem}
 .elec-ai-foot .opts select{max-width:62vw}
 .elec-ai-foot .btn{min-height:36px;padding:6px 10px}
 .elec-ai-ov header{padding:8px 10px}
 .elec-ai-tree{padding:8px}
 .elec-ai-node{padding:6px 7px}
}
.elec-chat{position:fixed;top:0;right:0;bottom:0;width:min(430px,100vw);z-index:49;background:var(--surface);border-left:1px solid var(--line);display:flex;flex-direction:column;box-shadow:-8px 0 24px rgba(0,0,0,.18);color:var(--ink)}
.elec-chat header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line)}
.elec-chat header h2{font-size:1rem;margin:0;flex:1}
.elec-chat header .btn{min-height:32px;padding:4px 10px}
.elec-chat .disc{font-size:.76rem;color:var(--muted);padding:6px 12px;border-bottom:1px solid var(--line);background:var(--surface-2)}
.elec-chat .msgs{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
.elec-chat .m{max-width:92%;padding:8px 11px;border-radius:10px;font-size:.92rem;line-height:1.45;overflow-wrap:anywhere}
.elec-chat .m.user{align-self:flex-end;background:var(--plan);color:#fff;white-space:pre-wrap}
.elec-chat .m.assistant{align-self:flex-start;background:var(--surface-2);border:1px solid var(--line)}
.elec-chat .m.assistant p{margin:0 0 6px}.elec-chat .m.assistant p:last-child{margin:0}
.elec-chat .m.assistant ul{margin:0 0 6px;padding-left:18px}
.elec-chat .m.err{align-self:stretch;color:var(--bad);background:none;border:1px solid var(--bad)}
.elec-chat .act{border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:8px;padding:8px 10px;margin-top:8px;background:var(--surface)}
.elec-chat .act h4{margin:0 0 4px;font-size:.86rem}
.elec-chat .act ul{margin:0 0 6px;padding-left:16px;font-size:.84rem;font-family:var(--font-mono)}
.elec-chat .act .row{gap:6px}
.elec-chat .act .btn{min-height:30px;padding:3px 10px;font-size:.84rem}
.elec-chat .act.done{border-left-color:var(--ok)} .elec-chat .act.off{opacity:.65;border-left-color:var(--line)}
.elec-chat .sel{font-size:.78rem;color:var(--muted);padding:4px 12px}
.elec-chat form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--line);align-items:flex-end}
.elec-chat textarea{flex:1;resize:none;min-height:42px;max-height:140px}
.elec-chat .sugg{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 8px}
.elec-chat .sugg button{font-size:.8rem;min-height:30px;padding:3px 9px}
`);

  const inst = () => Elec.inst;
  const ensureInst = async () => { if (!Elec.inst && Elec.load) await Elec.load(); return Elec.inst; };
  const commit = () => { Elec.invalidate && Elec.invalidate(); Elec.save(Elec.inst); }; // Elec.save émet "change"
  let wake = null;
  const wakeOn = async () => { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; }); } } catch { wake = null; } };
  const wakeOff = () => { try { wake && wake.release(); } catch {} wake = null; };

  /* ====================== Prétraitement des pages ====================== */
  const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
  let pdfLoading = null;
  const loadScript = src => new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => ko(new Error("Chargement impossible : " + src)); document.head.appendChild(s); });
  const loadPdfJs = () => {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    // Le worker est chargé comme script : pdf.js le trouve dans window.pdfjsWorker et travaille dans le fil principal (pas de Worker séparé, compatible CSP de l'artefact).
    return pdfLoading || (pdfLoading = loadScript(PDFJS + "pdf.min.js").then(() => loadScript(PDFJS + "pdf.worker.min.js")).then(() => {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js";
      return window.pdfjsLib;
    }).catch(e => { pdfLoading = null; throw e; }));
  };
  const canvasBlob = (c, type = "image/jpeg", q = 0.85) => new Promise((ok, ko) => c.toBlob(b => (b ? ok(b) : ko(new Error("Conversion d'image impossible."))), type, q));
  async function pdfPages(file, onProgress) {
    const lib = await loadPdfJs();
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const out = [];
    for (let i = 1; i <= doc.numPages; i++) {
      onProgress && onProgress(i, doc.numPages);
      const page = await doc.getPage(i);
      const v1 = page.getViewport({ scale: 1 });
      const scale = Math.min(4, 2200 / Math.max(v1.width, v1.height));
      const vp = page.getViewport({ scale });
      const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: vp }).promise;
      out.push({ blob: await canvasBlob(c, "image/jpeg", 0.92), name: file.name + " — p. " + i });
      page.cleanup && page.cleanup();
    }
    doc.destroy && doc.destroy();
    return out;
  }
  const loadBmp = async blob => {
    if (window.createImageBitmap) { try { return await createImageBitmap(blob); } catch {} }
    const url = URL.createObjectURL(blob);
    try { const im = new Image(); im.src = url; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  };
  // Rotation (multiple de 90°) → canvas, éventuellement réduit.
  async function rotated(pg, maxW) {
    const bmp = pg._bmp || (pg._bmp = await loadBmp(pg.src));
    const W = bmp.width, H = bmp.height, r = ((pg.rot % 360) + 360) % 360, sw = r % 180 ? H : W, sh = r % 180 ? W : H;
    const sc = maxW ? Math.min(1, maxW / sw) : 1;
    const c = document.createElement("canvas"); c.width = Math.round(sw * sc); c.height = Math.round(sh * sc);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.translate(c.width / 2, c.height / 2); g.rotate(r * Math.PI / 180); g.scale(sc, sc); g.drawImage(bmp, -W / 2, -H / 2);
    return c;
  }
  // Pipeline complet : rotation → recadrage → mise à l'échelle (~1600 px de large) → contraste → JPEG.
  async function processPage(pg) {
    const rc = await rotated(pg);
    const cr = pg.crop || { x: 0, y: 0, w: 1, h: 1 };
    const sx = Math.round(cr.x * rc.width), sy = Math.round(cr.y * rc.height), cw = Math.max(16, Math.round(cr.w * rc.width)), ch = Math.max(16, Math.round(cr.h * rc.height));
    const sc = Math.min(1600 / cw, 2400 / ch, 3); // largeur ~1600 px (hauteur plafonnée), agrandissement limité
    const c = document.createElement("canvas"); c.width = Math.round(cw * sc); c.height = Math.round(ch * sc);
    const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(rc, sx, sy, cw, ch, 0, 0, c.width, c.height);
    if (pg.contrast) {
      const im = g.getImageData(0, 0, c.width, c.height), d = im.data, hist = new Uint32Array(256), n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) { const l = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; d[i] = l; hist[l]++; }
      let lo = 0, hi = 255, acc = 0; while (lo < 255 && (acc += hist[lo]) < n * 0.01) lo++; acc = 0; while (hi > 0 && (acc += hist[hi]) < n * 0.04) hi--;
      if (hi - lo < 30) { lo = 0; hi = 255; }
      const lut = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) { const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo))); lut[v] = 255 * Math.pow(t, 1.25); }
      for (let i = 0; i < d.length; i += 4) { const v = lut[d[i]]; d[i] = d[i + 1] = d[i + 2] = v; }
      g.putImageData(im, 0, 0);
    }
    const blob = await canvasBlob(c, "image/jpeg", 0.85);
    if (pg.url) URL.revokeObjectURL(pg.url);
    Object.assign(pg, { blob, url: URL.createObjectURL(blob), w: c.width, h: c.height });
    return pg;
  }

  /* ====================== Numérisation : fenêtre ====================== */
  let D = null; // état de la numérisation en cours
  const pgStatus = p => p.status === "ok" ? `<span class="elec-ai-st ok">Lue · ${E(PAGE_TYPES[p.result.type] || p.result.type)}</span>` : p.status === "run" ? `<span class="elec-ai-st run">Lecture…</span>` : p.status === "err" ? `<span class="elec-ai-st err" title="${E(p.err)}">Erreur</span>` : `<span class="elec-ai-st">À lire</span>`;

  Elec.digitize = async (files) => {
    if (D && D.el && D.el.isConnected) { if (files && files.length) addFiles(files); return; }
    await ensureInst();
    const el = document.createElement("div");
    el.className = "elec-ai-ov"; el.id = "elecDigitize"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Numériser des schémas papier");
    document.body.appendChild(el);
    D = { el, pages: [], step: "pages", R: null, regime: "nouveau", running: false, ctrl: null, cur: 0, zoom: 1, tab: "tree", plans: {}, sel: null, log: "" };
    el.addEventListener("click", onClick); el.addEventListener("input", onInput); el.addEventListener("change", onInput);
    el.addEventListener("keydown", e => { if (e.key === "Escape" && !document.querySelector(".modal-bg")) closeDigit(); });
    render();
    if (files && files.length) addFiles(files);
  };

  Elec.closeDigitize = force => closeDigit(force);
  Elec.digitizeOpen = () => !!(D && D.el && D.el.isConnected);
  async function closeDigit(force) {
    if (!D) return;
    if (!force && (D.running || D.R) && !(await confirmBox("Fermer la numérisation ? Le relevé non importé sera perdu.", "Fermer"))) return;
    if (D.ctrl) D.ctrl.abort();
    wakeOff();
    D.pages.forEach(p => p.url && URL.revokeObjectURL(p.url));
    D.el.remove(); D = null;
  }

  async function addFiles(list) {
    const files = [...list];
    for (const f of files) {
      try {
        if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
          setLog(`Conversion du PDF « ${f.name} »…`);
          const pgs = await pdfPages(f, (i, n) => setLog(`Conversion du PDF « ${f.name} » : page ${i}/${n}…`));
          for (const p of pgs) await pushPage(p.blob, p.name);
        } else if ((f.type || "").startsWith("image/") || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name)) await pushPage(f, f.name);
        else toast("Format non pris en charge : " + f.name, 4000);
      } catch (e) { toast("Lecture impossible de « " + f.name + " » : " + (e.message || e), 5000); }
    }
    setLog("");
    render();
  }
  async function pushPage(blob, name) {
    if (!D) return;
    const pg = { id: newId("pg"), name, src: blob, rot: 0, crop: null, contrast: true, status: "todo", result: null, err: "" };
    D.pages.push(pg);
    await processPage(pg);
    render();
  }
  const setLog = t => { if (!D) return; D.log = t; const l = D.el.querySelector("#eaLog"); if (l) l.textContent = t; };
  const readable = () => D.pages;
  const pageNo = pg => D.pages.indexOf(pg) + 1;

  function render() {
    if (!D) return;
    const st = D.step;
    const steps = [["pages", "1. Pages"], ["run", "2. Lecture"], ["review", "3. Relecture"]].map(([k, l]) => k === st ? `<b>${l}</b>` : `<span>${l}</span>`).join(" · ");
    let body = "", foot = "";
    const n = D.pages.length, done = D.pages.filter(p => p.status === "ok").length;
    if (st === "pages" || st === "run") {
      body = `${st === "pages" ? `<label class="elec-ai-drop" id="eaDrop" tabindex="0">
          <input type="file" id="eaFile" accept="image/*,application/pdf,.pdf" multiple hidden>
          <b>Ajouter des pages</b> — photos ou scans (JPEG, PNG) et PDF (chaque page devient une image).<br><span class="muted">Glissez-déposez ici ou touchez pour choisir. Schéma unifilaire, plan de position, photo du tableau, liste des circuits.</span></label>
        <p class="note">L'IA <b>relève</b> ce qui est écrit et dessiné (libellés mot pour mot, quantités « ×17 ») : elle ne complète rien. Une page est lue à la fois ; vous relisez tout avant import.</p>` : ""}
        ${st === "run" ? `<div class="card section" style="margin-bottom:12px"><div class="spread"><b>Lecture ${done}/${n}</b><span class="muted" id="eaRunInfo">${E(D.runInfo || "")}</span></div><div class="elec-ai-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}"><i style="width:${n ? done / n * 100 : 0}%"></i></div>
          <p class="note" style="margin:8px 0 0">Gardez cette fenêtre ouverte${navigator.wakeLock ? " (l'écran reste allumé)" : ""}. Une page en erreur peut être relancée sans relire les autres.</p></div>` : ""}
        <p class="muted" id="eaLog" role="status">${E(D.log || "")}</p>
        <div class="elec-ai-pages">${D.pages.map((p, i) => `<div class="elec-ai-pg" data-pg="${i}">
          <div class="th">${p.url ? `<img src="${p.url}" alt="Page ${i + 1}">` : "…"}</div>
          <div class="spread"><b>Page ${i + 1}</b>${pgStatus(p)}</div>
          <div class="nm" title="${E(p.name)}">${E(p.name)}</div>
          ${p.status === "err" ? `<div class="elec-ai-warn">${E(p.err)}</div>` : ""}
          ${st === "pages" ? `<div class="tb"><button class="btn" data-ea="rotL" data-i="${i}" title="Pivoter à gauche" aria-label="Pivoter la page ${i + 1} à gauche">↺</button><button class="btn" data-ea="rotR" data-i="${i}" title="Pivoter à droite" aria-label="Pivoter la page ${i + 1} à droite">↻</button><button class="btn" data-ea="crop" data-i="${i}">Recadrer</button><button class="btn${p.contrast ? " primary" : ""}" data-ea="contrast" data-i="${i}" aria-pressed="${p.contrast}" title="Niveaux de gris + contraste renforcé">Contraste</button><button class="btn danger" data-ea="del" data-i="${i}" aria-label="Retirer la page ${i + 1}">Retirer</button></div>` : ""}
        </div>`).join("")}</div>
        ${!n && st === "pages" ? `<div class="empty" style="margin-top:14px">Aucune page pour l'instant.</div>` : ""}`;
      foot = st === "pages"
        ? `<span class="muted" style="margin-right:auto">${n} page(s)${done ? ` · ${done} déjà lue(s)` : ""}</span>${done ? `<button class="btn" data-ea="toReview">Relire sans relancer</button>` : ""}<button class="btn primary" data-ea="run" ${n && n > done ? "" : "disabled"}>${done ? "Reprendre la lecture" : `Lancer la lecture (${n})`}</button>`
        : `<button class="btn" data-ea="stop" ${D.running ? "" : "disabled"}>Interrompre</button>${!D.running ? `<button class="btn" data-ea="toPages">Retour aux pages</button>${D.pages.some(p => p.status !== "ok") ? `<button class="btn" data-ea="run">Relancer les pages non lues</button>` : ""}<button class="btn primary" data-ea="toReview" ${done ? "" : "disabled"}>Relire le résultat</button>` : ""}`;
    } else if (st === "review") {
      body = reviewHtml();
      foot = reviewFoot();
    }
    D.el.innerHTML = `<header><h2>Numériser des schémas papier</h2><div class="elec-ai-steps">${steps}</div><button class="btn" data-ea="close">Fermer</button></header>
      ${st === "review" ? `<div class="elec-ai-mobtabs"><button class="btn ${D.tab === "src" ? "primary" : ""}" data-ea="tab" data-v="src">Source</button><button class="btn ${D.tab === "tree" ? "primary" : ""}" data-ea="tab" data-v="tree">Relevé</button></div>` : ""}
      ${st === "review" ? body : `<div class="elec-ai-body">${body}</div>`}
      <div class="elec-ai-foot">${foot}</div>`;
    if (st === "pages") {
      const drop = D.el.querySelector("#eaDrop"), inp = D.el.querySelector("#eaFile");
      inp.onchange = () => { addFiles(inp.files); inp.value = ""; };
      drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("on"); });
      drop.addEventListener("dragleave", () => drop.classList.remove("on"));
      drop.addEventListener("drop", e => { e.preventDefault(); drop.classList.remove("on"); addFiles(e.dataTransfer.files); });
      drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inp.click(); } });
    }
    if (st === "review") applyZoom();
  }

  async function onClick(e) {
    const b = e.target.closest("[data-ea]");
    if (!b || !D) return;
    const a = b.dataset.ea, i = +b.dataset.i, pg = D.pages[i];
    switch (a) {
      case "close": closeDigit(); break;
      case "rotL": case "rotR": pg.rot = (pg.rot + (a === "rotR" ? 90 : 270)) % 360; pg.crop = null; invalidate(pg); await processPage(pg); render(); break;
      case "contrast": pg.contrast = !pg.contrast; invalidate(pg); await processPage(pg); render(); break;
      case "del": D.pages.splice(i, 1); pg.url && URL.revokeObjectURL(pg.url); D.R = null; render(); break;
      case "crop": openCrop(pg); break;
      case "run": runAll(); break;
      case "stop": if (D.ctrl) D.ctrl.abort(); break;
      case "toPages": D.step = "pages"; render(); break;
      case "toReview": buildReview(); D.step = "review"; render(); break;
      case "tab": D.tab = b.dataset.v; render(); break;
      case "zoom": D.zoom = Math.max(0.5, Math.min(4, D.zoom * (b.dataset.v === "in" ? 1.25 : 0.8))); applyZoom(); break;
      case "zfit": D.zoom = 1; applyZoom(); break;
      case "srcpg": D.cur = +b.dataset.v; D.mark = null; render(); break;
      case "rdel": rDelete(b.dataset.c, +b.dataset.v); break;
      case "show": showItem(b.dataset.c, +b.dataset.v); break;
      case "back": D.step = "pages"; render(); break;
      case "import": doImport(); break;
    }
  }
  const invalidate = pg => { if (pg.status === "ok" || pg.status === "err") { pg.status = "todo"; pg.result = null; pg.err = ""; D.R = null; } };

  function openCrop(pg) {
    rotated(pg, 1400).then(c => {
      const url = c.toDataURL("image/jpeg", 0.85);
      let r = pg.crop ? { ...pg.crop } : { x: 0, y: 0, w: 1, h: 1 };
      modal(`<div class="spread"><h3>Recadrer la page ${pageNo(pg)}</h3><button class="btn small" id="crX">Fermer</button></div>
        <p class="note">Tracez le rectangle à conserver (souris, stylet ou doigt).</p>
        <div style="text-align:center"><div class="elec-ai-crop" id="crBox"><img src="${url}" alt="Page à recadrer" draggable="false"><div class="r" id="crR"></div></div></div>
        <div class="row" style="justify-content:flex-end"><button class="btn" id="crReset">Toute la page</button><button class="btn primary" id="crOk">Appliquer</button></div>`, m => {
        const box = m.querySelector("#crBox"), R0 = m.querySelector("#crR");
        const draw = () => Object.assign(R0.style, { left: r.x * 100 + "%", top: r.y * 100 + "%", width: r.w * 100 + "%", height: r.h * 100 + "%" });
        draw();
        let st = null;
        const pos = ev => { const b = box.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (ev.clientX - b.left) / b.width)), y: Math.max(0, Math.min(1, (ev.clientY - b.top) / b.height)) }; };
        box.addEventListener("pointerdown", ev => { ev.preventDefault(); box.setPointerCapture(ev.pointerId); st = pos(ev); r = { x: st.x, y: st.y, w: 0, h: 0 }; draw(); });
        box.addEventListener("pointermove", ev => { if (!st) return; const p = pos(ev); r = { x: Math.min(st.x, p.x), y: Math.min(st.y, p.y), w: Math.abs(p.x - st.x), h: Math.abs(p.y - st.y) }; draw(); });
        box.addEventListener("pointerup", () => { st = null; if (r.w < 0.03 || r.h < 0.03) { r = { x: 0, y: 0, w: 1, h: 1 }; draw(); } });
        m.querySelector("#crX").onclick = closeModal;
        m.querySelector("#crReset").onclick = () => { r = { x: 0, y: 0, w: 1, h: 1 }; draw(); };
        m.querySelector("#crOk").onclick = async () => { pg.crop = r.w > 0.98 && r.h > 0.98 ? null : r; closeModal(); invalidate(pg); await processPage(pg); render(); };
      });
    }).catch(e => toast("Image illisible : " + e.message, 4000));
  }

  /* ---------- Lecture page par page ---------- */
  async function runAll() {
    if (!D || D.running) return;
    if (!sampleFn()) { toast("IA indisponible ici : la lecture automatique ne peut pas être lancée.", 5000); return; }
    // La fenêtre peut être fermée (D = null) ou rouverte pendant une lecture : on ne travaille que sur la session de départ.
    const my = D, ctrl = new AbortController(), alive = () => D === my && !ctrl.signal.aborted;
    D.running = true; D.step = "run"; D.ctrl = ctrl; D.R = null;
    render(); wakeOn();
    const onVis = () => { if (document.visibilityState === "visible" && D === my && my.running) wakeOn(); };
    document.addEventListener("visibilitychange", onVis);
    const symbols = AI.symbolList(), ids = symbols.map(s => s.id), total = D.pages.length;
    try {
      for (let i = 0; i < my.pages.length; i++) {
        const pg = my.pages[i];
        if (pg.status === "ok") continue; // reprise : pages déjà lues conservées
        if (!alive()) break;
        pg.status = "run"; pg.err = ""; my.runInfo = `Page ${i + 1}/${total} : lecture (modèle avancé)…`; render();
        const prev = AI.prevContext(AI.mergePages(my.pages.slice(0, i).filter(p => p.status === "ok").map(p => ({ index: my.pages.indexOf(p), result: p.result }))));
        const prompt = AI.extractPrompt({ n: i + 1, total, name: pg.name, prev, symbols });
        try {
          let lastLen = 0;
          const raw = await AI.readPage(prompt, pg.blob, {
            signal: ctrl.signal,
            onTier: t => { if (!alive()) return; my.runInfo = `Page ${i + 1}/${total} : lecture (${t === "complex" ? "modèle avancé" : "modèle standard, repli"})…`; const x = my.el.querySelector("#eaRunInfo"); if (x) x.textContent = my.runInfo; },
            onText: o => { if (!alive()) return; const len = typeof o === "string" ? (lastLen += o.length) : (o && o.text ? o.text.length : lastLen); lastLen = len; const x = my.el.querySelector("#eaRunInfo"); if (x) x.textContent = my.runInfo + " " + len.toLocaleString("fr-BE") + " caractères reçus"; }
          });
          pg.result = AI.normPage(raw, ids); pg.status = "ok";
        } catch (e) {
          pg.status = ctrl.signal.aborted ? "todo" : "err"; pg.err = errMsg(e);
          if (e && e.code === "not_granted") { if (D === my) toast(pg.err, 5000); break; }
        }
        if (D !== my) break; // fenêtre fermée pendant la lecture
        render();
      }
    } finally {
      document.removeEventListener("visibilitychange", onVis);
      if (D === my || !D) wakeOff();
      my.running = false; my.ctrl = null;
      if (D === my) {
        D.running = false; D.ctrl = null;
        const ok = D.pages.filter(p => p.status === "ok").length, ko = D.pages.filter(p => p.status === "err").length;
        D.runInfo = ko ? `${ok} page(s) lue(s), ${ko} en erreur : relancez-les ou passez à la relecture.` : `${ok} page(s) lue(s).`;
        if (!ko && ok === D.pages.length && ok) { buildReview(); D.step = "review"; }
        render();
      }
    }
  }

  /* ---------- Relecture ---------- */
  function buildReview() {
    if (D.R) return;
    const read = D.pages.map((p, index) => ({ index, result: p.result })).filter(x => x.result);
    D.R = AI.mergePages(read);
    const I = inst();
    D.R.tableaux.forEach(t => { const ex = I.tableaux.find(x => (t.repere && key(x.repere) === key(t.repere)) || (t.nom && key(x.nom) === key(t.nom))); t._cible = ex ? ex.id : ""; });
    D.plans = {};
    D.R.pages.filter(p => p.type === "position").forEach(p => { if (D.R.points.some(x => x.posPage === p.index)) D.plans[p.index] = true; });
    D.cur = read.length ? read[0].index : 0;
  }
  const ecartOf = lettre => D.R.ecarts.filter(x => x.lettre === lettre);
  const confTag = c => `<span class="elec-ai-conf${c < LOW ? " low" : ""}" title="Confiance de l'IA">${Math.round(c * 100)} %</span>`;
  const sel = (path, val, opts, label) => `<select data-r="${path}" aria-label="${E(label)}">${opts.map(([v, l]) => `<option value="${E(v)}"${String(v) === String(val ?? "") ? " selected" : ""}>${E(l)}</option>`).join("")}</select>`;
  const inp = (path, val, cls, label, t) => `<input class="${cls}" data-r="${path}"${t ? ` data-t="${t}" inputmode="decimal"` : ""} value="${E(val ?? "")}" aria-label="${E(label)}" placeholder="${E(label)}">`;

  function reviewHtml() {
    const R = D.R, I = inst();
    const read = D.pages.map((p, i) => [p, i]).filter(([p]) => p.result);
    const pg = D.pages[D.cur];
    const syms = AI.symbolList();
    const symOpts = syms.map(s => [s.id, s.nom]);
    const marks = pg ? R.points.filter(p => p.posPage === D.cur && p.x !== null).map(p => `<span class="elec-ai-mk" style="left:${p.x * 100}%;top:${p.y * 100}%${D.mark === p._k ? ";border-color:var(--bad);width:26px;height:26px;margin:-13px 0 0 -13px" : ""}" title="${E(p.circuit + p.ordre)}"></span>`).join("") : "";
    const kids = {};
    R.appareils.forEach((a, i) => { const p = a.parent && R.appareils.some(x => x.ref === a.parent) ? a.parent : "_root_" + a.tableau; (kids[p] = kids[p] || []).push([a, i]); });
    const circsOf = {};
    R.circuits.forEach((c, i) => { const k = c.appareil && R.appareils.some(a => a.ref === c.appareil) ? c.appareil : "_none"; (circsOf[k] = circsOf[k] || []).push([c, i]); });
    const devOpts = [["", "— non relevée —"], ...R.appareils.map(a => [a.ref, `${a.repere || a.ref} ${KIND_FR[a.kind] || a.kind}${a.In ? " " + a.In + " A" : ""}`])];
    const pointRow = (p, i) => `<div class="elec-ai-pt${p.conf < LOW ? " low" : ""}"><span class="ref">${E(p.circuit)}${E(p.ordre)}</span>
      ${sel(`points.${i}.symbole`, p.symbole, symOpts.some(s => s[0] === p.symbole) ? symOpts : [[p.symbole, p.symbole], ...symOpts], "Symbole")}
      ${inp(`points.${i}.qty`, p.qty, "w1", "Qté", "n")}${inp(`points.${i}.libelle`, p.libelle, "w3", "Libellé")}${inp(`points.${i}.local`, p.local, "w2", "Local")}
      ${p.symboleBrut ? `<span class="elec-ai-conf low" title="Symbole vu par l'IA">« ${E(p.symboleBrut)} »</span>` : ""}${confTag(p.conf)}
      <button class="btn small" data-ea="show" data-c="points" data-v="${i}" title="Voir la page source">p.${E(pageNo(D.pages[p.posPage ?? p.page]) || "?")}</button>
      <button class="btn small x" data-ea="rdel" data-c="points" data-v="${i}" aria-label="Supprimer le point">×</button></div>`;
    const circuitNode = (c, i) => {
      const ec = ecartOf(c.lettre), pts = R.points.map((p, j) => [p, j]).filter(([p]) => p.circuit === c.lettre);
      const used = I.circuits.some(x => x.lettre === c.lettre);
      return `<div class="elec-ai-node${ec.length ? " ecart" : c.conf < LOW ? " low" : ""}"><div class="elec-ai-row">
        <b class="mono" title="Lettre conservée">${E(c.lettre)}</b>${inp(`circuits.${i}.nom`, c.nom, "w3", "Libellé du circuit")}
        ${sel(`circuits.${i}.usage`, c.usage, [["", "usage ?"], ...USAGES.map(u => [u, USAGE_FR[u]])], "Usage")}
        ${inp(`circuits.${i}.cable.type`, c.cable.type, "w2", "Câble")}${inp(`circuits.${i}.cable.cond`, c.cable.cond, "w1", "Cond.")}${inp(`circuits.${i}.cable.section`, c.cable.section, "w1", "mm²", "n")}
        ${sel(`circuits.${i}.appareil`, c.appareil || "", devOpts, "Protection")}
        ${confTag(c.conf)}<button class="btn small" data-ea="show" data-c="circuits" data-v="${i}">p.${E(pageNo(D.pages[c.page]) || "?")}</button>
        <button class="btn small x" data-ea="rdel" data-c="circuits" data-v="${i}" aria-label="Supprimer le circuit ${E(c.lettre)}">×</button></div>
        ${used ? `<div class="elec-ai-warn">La lettre ${E(c.lettre)} existe déjà dans le modèle : renommez l'un des deux après import.</div>` : ""}
        ${ec.map(x => `<div class="elec-ai-warn">Décompte page ${E(pageNo(D.pages[x.page]))} : ${E(x.attendu)} « ${E(x.symbole)} » comptés, ${E(x.releve)} relevés.</div>`).join("")}
        <div class="elec-ai-pts">${pts.map(([p, j]) => pointRow(p, j)).join("") || `<span class="muted">Aucun point relevé.</span>`}</div></div>`;
    };
    const devNode = (a, i) => `<div class="elec-ai-node${a.conf < LOW ? " low" : ""}"><div class="elec-ai-row">
        ${sel(`appareils.${i}.kind`, a.kind, KINDS.map(k => [k, KIND_FR[k]]), "Type d'appareil")}
        ${inp(`appareils.${i}.repere`, a.repere, "w2", "Repère")}${inp(`appareils.${i}.label`, a.label, "w3", "Libellé")}
        ${inp(`appareils.${i}.poles`, a.poles, "w1", "Pôles", "n")}<span class="lbl">P</span>${inp(`appareils.${i}.In`, a.In, "w1", "In", "n")}<span class="lbl">A</span>
        ${["disj", "disjdiff", "branchement"].includes(a.kind) ? inp(`appareils.${i}.courbe`, a.courbe, "w1", "Courbe") : ""}
        ${["diff", "disjdiff"].includes(a.kind) ? `${inp(`appareils.${i}.idn`, a.idn, "w1", "IΔn", "n")}<span class="lbl">mA</span>${sel(`appareils.${i}.typeDiff`, a.typeDiff, [["", "type ?"], ["A", "A"], ["AC", "AC"], ["F", "F"], ["B", "B"]], "Type de différentiel")}` : ""}
        ${confTag(a.conf)}<button class="btn small" data-ea="show" data-c="appareils" data-v="${i}">p.${E(pageNo(D.pages[a.page]) || "?")}</button>
        <button class="btn small x" data-ea="rdel" data-c="appareils" data-v="${i}" aria-label="Supprimer l'appareil">×</button></div>
        ${(circsOf[a.ref] || []).map(([c, j]) => circuitNode(c, j)).join("")}
        ${(kids[a.ref] || []).map(([x, j]) => devNode(x, j)).join("")}</div>`;
    const tabs = R.tableaux.map((t, i) => `<div class="elec-ai-node${t.conf < LOW ? " low" : ""}"><div class="elec-ai-row"><b>Tableau</b>
        ${inp(`tableaux.${i}.nom`, t.nom, "w3", "Nom du tableau")}${inp(`tableaux.${i}.repere`, t.repere, "w2", "Repère")}${inp(`tableaux.${i}.local`, t.local, "w2", "Local")}
        <label class="lbl">Importer dans ${sel(`tableaux.${i}._cible`, t._cible, [["", "un nouveau tableau"], ...I.tableaux.map(x => [x.id, "« " + (x.nom || x.id) + " » (existant)"])], "Destination")}</label>${confTag(t.conf)}</div>
        ${(kids["_root_" + t.ref] || []).map(([a, j]) => devNode(a, j)).join("") || `<p class="muted">Aucun appareil relevé.</p>`}</div>`).join("");
    const orphans = (circsOf._none || []);
    const lostPts = R.points.map((p, j) => [p, j]).filter(([p]) => !R.circuits.some(c => c.lettre === p.circuit));
    const nb = { t: R.tableaux.length, a: R.appareils.length, c: R.circuits.length, p: R.points.reduce((s, p) => s + (p.qty || 1), 0), low: [...R.appareils, ...R.circuits, ...R.points].filter(x => x.conf < LOW).length, e: R.ecarts.length };
    return `<div class="elec-ai-rev" data-tab="${D.tab}">
      <section class="elec-ai-src" aria-label="Image source">
        <div class="bar">${read.map(([p, i]) => `<button class="btn ${i === D.cur ? "primary" : ""}" data-ea="srcpg" data-v="${i}" title="${E(PAGE_TYPES[p.result.type])}">p.${i + 1}</button>`).join("")}
          <span style="flex:1"></span><button class="btn" data-ea="zoom" data-v="out" aria-label="Zoom arrière">−</button><span class="mono" id="eaZ">${Math.round(D.zoom * 100)} %</span><button class="btn" data-ea="zoom" data-v="in" aria-label="Zoom avant">+</button><button class="btn" data-ea="zfit">Ajuster</button></div>
        ${pg && pg.result ? `<div class="sel" style="padding:6px 10px;font-size:.82rem"><b>${E(PAGE_TYPES[pg.result.type])}</b>${pg.result.titre ? " · " + E(pg.result.titre) : ""}${pg.result.niveau ? " · " + E(pg.result.niveau) : ""}${pg.result.remarques ? `<br><span class="muted">Remarques de l'IA : ${E(pg.result.remarques)}</span>` : ""}</div>` : ""}
        <div class="elec-ai-view" id="eaView">${pg ? `<div class="wrap" id="eaWrap"><img src="${pg.url}" alt="Page ${D.cur + 1}">${marks}</div>` : ""}</div>
      </section>
      <section class="elec-ai-tree" aria-label="Modèle relevé">
        <div class="spread"><b>${nb.t} tableau(x), ${nb.a} appareil(s), ${nb.c} circuit(s), ${nb.p} point(s)</b>
          <div class="elec-ai-legend"><span class="l1">confiance faible (${nb.low})</span><span class="l2">écart de décompte (${nb.e})</span></div></div>
        <p class="note" style="margin:0">Corrigez si besoin : rien n'est enregistré avant « Importer ». Les libellés sont ceux lus sur le papier.</p>
        ${tabs}
        ${orphans.length ? `<div class="elec-ai-node low"><b>Circuits sans protection relevée</b> <span class="muted">(un disjoncteur à compléter sera créé)</span>${orphans.map(([c, j]) => circuitNode(c, j)).join("")}</div>` : ""}
        ${lostPts.length ? `<div class="elec-ai-node low"><b>Points sans circuit</b><div class="elec-ai-pts">${lostPts.map(([p, j]) => pointRow(p, j)).join("")}</div></div>` : ""}
        ${!R.tableaux.length && !R.circuits.length ? `<div class="empty">Rien d'électrique n'a été relevé.</div>` : ""}
      </section></div>`;
  }
  function reviewFoot() {
    const posPages = D.R.pages.filter(p => p.type === "position");
    return `<div class="opts"><label>Régime de la partie importée
        <select id="eaRegime">${Object.entries(Elec.REGIMES || { nouveau: "Nouvelle" }).map(([k, v]) => `<option value="${k}"${k === D.regime ? " selected" : ""}>${E(v)}</option>`).join("")}</select></label>
      ${posPages.map(p => `<label><input type="checkbox" data-plan="${p.index}" ${D.plans[p.index] ? "checked" : ""} ${S.assets ? "" : "disabled"}> Page ${p.index + 1} comme fond de plan${p.niveau ? " (" + E(p.niveau) + ")" : ""}</label>`).join("")}</div>
      <button class="btn" data-ea="back">Retour aux pages</button><button class="btn primary" data-ea="import">Importer dans le modèle</button>`;
  }
  function applyZoom() {
    const w = D.el.querySelector("#eaWrap"), v = D.el.querySelector("#eaView"), z = D.el.querySelector("#eaZ");
    if (!w || !v) return;
    w.style.width = (v.clientWidth - 2) * D.zoom + "px";
    if (z) z.textContent = Math.round(D.zoom * 100) + " %";
  }
  function showItem(coll, i) {
    const o = D.R[coll][i];
    if (!o) return;
    const pgi = o.posPage ?? o.page;
    D.cur = pgi; D.mark = o._k; D.tab = "src";
    render();
    if (o.x !== null && o.x !== undefined) { const v = D.el.querySelector("#eaView"), w = D.el.querySelector("#eaWrap"); if (v && w) { v.scrollLeft = o.x * w.clientWidth - v.clientWidth / 2; v.scrollTop = o.y * w.clientHeight - v.clientHeight / 2; } }
  }
  function rDelete(coll, i) {
    const R = D.R, o = R[coll][i];
    if (!o) return;
    R[coll].splice(i, 1);
    if (coll === "circuits" && !R.circuits.some(c => c.lettre === o.lettre)) R.points = R.points.filter(p => p.circuit !== o.lettre);
    if (coll === "appareils") R.appareils.forEach(a => { if (a.parent === o.ref) a.parent = o.parent; });
    if (coll === "points") AI.reorder(R);
    R.ecarts = R.ecarts.filter(x => R.circuits.some(c => c.lettre === x.lettre));
    render();
  }
  function onInput(e) {
    if (!D) return;
    const t = e.target;
    if (t.id === "eaRegime") { D.regime = t.value; return; }
    if (t.dataset.plan !== undefined) { D.plans[t.dataset.plan] = t.checked; return; }
    const path = t.dataset.r;
    if (!path || !D.R) return;
    let v = t.value;
    if (t.dataset.t === "n") v = num(v);
    const ks = path.split(".");
    let o = D.R;
    ks.slice(0, -1).forEach(k => { o = o[k]; });
    const last = ks.at(-1);
    if (path.endsWith(".lettre")) v = str(v).toUpperCase();
    o[last] = v;
    if (last === "qty") o.qty = Math.max(1, Math.round(v || 1));
    if (e.type === "change" && (last === "kind" || last === "appareil" || last === "symbole")) {
      if (last === "symbole") { o.symboleBrut = ""; o.conf = Math.max(o.conf, 0.95); }
      if (last === "appareil" && v) { const a = D.R.appareils.find(x => x.ref === v); if (a) o.tableau = a.tableau; }
      render();
    }
  }

  async function doImport() {
    const R = D.R, I = await ensureInst();
    if (!R || (!R.circuits.length && !R.appareils.length && !R.tableaux.length)) { toast("Rien à importer."); return; }
    const btn = D.el.querySelector('[data-ea="import"]'); if (btn) { btn.disabled = true; btn.textContent = "Import…"; }
    try {
      const plans = [], planRefs = [];
      for (const [k, on] of Object.entries(D.plans)) {
        if (!on || !S.assets) continue;
        const pg = D.pages[+k], info = R.pages.find(p => p.index === +k) || {};
        if (!pg || !pg.blob) continue;
        const up = await S.assets.upload(pg.blob);
        const pl = { id: newId("pl"), niveau: info.niveau || "", nom: info.titre || "Plan (page " + (+k + 1) + ")", blob: up.id, w: pg.w, h: pg.h, rot: 0, crop: null, echelle: null };
        plans.push(pl); planRefs.push({ pageIndex: +k, planId: pl.id, w: pg.w, h: pg.h });
      }
      const tabCible = {}; R.tableaux.forEach(t => { tabCible[t.ref] = t._cible || ""; });
      const out = AI.toModel(R, I, { regime: D.regime, tabCible, plans: planRefs });
      AI.applyImport(I, out, plans);
      commit();
      const msg = `Importé : ${out.circuits.length} circuit(s), ${out.devices.length} appareil(s), ${out.points.length} point(s)${plans.length ? ", " + plans.length + " plan(s)" : ""}.`;
      D.R = null; // évite la confirmation de fermeture
      closeDigit(true);
      if (out.warnings.length) modal(`<h3>${E(msg)}</h3><p>Points à compléter :</p><ul>${out.warnings.slice(0, 40).map(w => `<li>${E(w)}</li>`).join("")}</ul><div class="row" style="justify-content:flex-end"><button class="btn primary" id="eaOk">Compris</button></div>`, m => { m.querySelector("#eaOk").onclick = closeModal; });
      else toast(msg, 4000);
    } catch (e) {
      console.error(e);
      toast("Import impossible : " + (e.message || e), 5000);
      if (btn) { btn.disabled = false; btn.textContent = "Importer dans le modèle"; }
    }
  }

  /* ====================== Assistant ====================== */
  let selection = null, A = null;
  Elec.on("select", s => { selection = s && s.id ? s : null; if (A) renderSel(); });

  const md = t => {
    // Mise en forme minimale et sûre : échappement puis **gras**, listes « - », paragraphes.
    const lines = E(t).split(/\n/);
    let html = "", inList = false;
    for (const l of lines) {
      const li = l.match(/^\s*[-•*]\s+(.*)/);
      if (li) { if (!inList) { html += "<ul>"; inList = true; } html += "<li>" + li[1] + "</li>"; continue; }
      if (inList) { html += "</ul>"; inList = false; }
      if (l.trim()) html += "<p>" + l + "</p>";
    }
    if (inList) html += "</ul>";
    return html.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  };

  Elec.openAssistant = async (opts = {}) => {
    await ensureInst();
    if (opts.selection) selection = opts.selection;
    if (A && A.el.isConnected) { if (opts.question) { A.el.querySelector("textarea").value = opts.question; if (opts.send) send(); } A.el.querySelector("textarea").focus(); return; }
    const el = document.createElement("aside");
    el.className = "elec-chat"; el.id = "elecAssistant"; el.setAttribute("aria-label", "Assistant RGIE");
    document.body.appendChild(el);
    A = { el, busy: false, ctrl: null };
    const I = inst(); I.chat = Array.isArray(I.chat) ? I.chat : [];
    const avail = !!sampleFn();
    el.innerHTML = `<header><h2>Assistant RGIE</h2><button class="btn" data-ca="clear" title="Effacer l'historique">Effacer</button><button class="btn" data-ca="close" aria-label="Fermer l'assistant">Fermer</button></header>
      <div class="disc">Aide à la conception, sur la base du RGIE Livre 1 v${E(I.rgie || "07")}. Ne remplace ni le texte officiel, ni un installateur, ni le contrôle par un organisme agréé. Toute intervention : hors tension, vérification d'absence de tension.</div>
      <div class="msgs" id="caMsgs" aria-live="polite"></div>
      <div class="sel" id="caSel"></div>
      ${avail ? `<div class="sugg" id="caSugg"></div>` : ""}
      <form id="caForm"><textarea rows="2" placeholder="${avail ? "Votre question (Entrée pour envoyer)" : "IA indisponible"}" aria-label="Question à l'assistant" ${avail ? "" : "disabled"}></textarea><button class="btn primary" type="submit" ${avail ? "" : "disabled"}>Envoyer</button></form>`;
    el.addEventListener("click", onChatClick);
    const ta = el.querySelector("textarea");
    el.querySelector("#caForm").addEventListener("submit", e => { e.preventDefault(); send(); });
    ta.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } if (e.key === "Escape") closeAssistant(); });
    ta.addEventListener("input", () => { ta.style.height = "auto"; ta.style.height = Math.min(140, ta.scrollHeight) + "px"; });
    A.off = Elec.on("change", () => { if (A && !A.busy) renderMsgs(); });
    renderMsgs(); renderSel();
    if (opts.question) { ta.value = opts.question; if (opts.send && avail) send(); }
    ta.focus();
  };
  const closeAssistant = () => { if (!A) return; if (A.ctrl) A.ctrl.abort(); A.off && A.off(); A.el.remove(); A = null; };
  Elec.closeAssistant = closeAssistant;

  function renderSel() {
    if (!A) return;
    const s = A.el.querySelector("#caSel"), I = inst();
    if (s) s.textContent = selection ? "Sélection : " + AI.selectionText(I, selection) : "";
    const g = A.el.querySelector("#caSugg");
    if (g) {
      const sug = selection && selection.type === "circuit" ? ["Ce circuit est-il bien dimensionné ?", "Quelles protections pour ce circuit ?"] : selection && selection.type === "device" ? ["Que protège cet appareil ?", "Ce différentiel est-il adapté ?"] : ["Explique les alertes ouvertes", "Faut-il un différentiel 30 mA pour la salle de bain ?", "Ajouter un circuit pour le garage"];
      g.innerHTML = (inst().chat.length ? [] : sug).map(q => `<button class="btn" data-ca="sugg">${E(q)}</button>`).join("");
    }
  }

  function renderMsgs(streamText) {
    if (!A) return;
    const I = inst(), box = A.el.querySelector("#caMsgs");
    const items = I.chat.map((m, mi) => {
      if (m.role === "user") return `<div class="m user">${E(m.text)}</div>`;
      if (m.role === "error") return `<div class="m err">${E(m.text)}</div>`;
      const acts = arr(m.actions).map((a, ai) => {
        const st = (m.etat || [])[ai] || "";
        const pv = st ? null : AI.describeAction(I, a);
        const lines = st ? arr((m.apercu || [])[ai]) : pv.lignes;
        return `<div class="act ${st === "applique" ? "done" : st ? "off" : ""}"><h4>${E(ACTIONS[a.type] || a.type)}${st === "applique" ? " — appliquée" : st === "ignore" ? " — ignorée" : st === "annule" ? " — annulée" : ""}</h4>
          ${lines.length ? `<ul>${lines.map(l => `<li>${E(l)}</li>`).join("")}</ul>` : ""}
          ${pv && pv.erreur ? `<div class="elec-ai-warn">${E(pv.erreur)}</div>` : ""}
          <div class="row">${!st ? `<button class="btn primary" data-ca="apply" data-m="${mi}" data-a="${ai}" ${pv && pv.erreur ? "disabled" : ""}>Appliquer</button><button class="btn" data-ca="ignore" data-m="${mi}" data-a="${ai}">Ignorer</button>` : st === "applique" && (m.undo || [])[ai] ? `<button class="btn" data-ca="undo" data-m="${mi}" data-a="${ai}">Annuler</button>` : ""}</div></div>`;
      }).join("");
      return `<div class="m assistant">${md(m.text)}${acts}</div>`;
    });
    if (streamText !== undefined) items.push(`<div class="m assistant">${md(streamText.split(FENCE + "actions")[0]) || "<p class='muted'>…</p>"}</div>`);
    if (!sampleFn()) items.push(`<div class="m err">L'IA n'est pas disponible ici (service non configuré ou non autorisé). L'historique reste consultable ; le moteur de règles fonctionne sans IA.</div>`);
    if (!items.length) items.push(`<p class="muted">Posez une question sur votre installation : l'assistant voit le questionnaire, le modèle, l'objet sélectionné et les alertes du moteur.</p>`);
    box.innerHTML = items.join("");
    box.scrollTop = box.scrollHeight;
    const btn = A.el.querySelector('#caForm button[type="submit"]');
    if (btn && sampleFn()) { btn.textContent = A.busy ? "Stop" : "Envoyer"; btn.dataset.stop = A.busy ? "1" : ""; }
  }

  async function send() {
    if (!A) return;
    if (A.busy) { A.ctrl && A.ctrl.abort(); return; }
    const sm = sampleFn();
    const ta = A.el.querySelector("textarea"), q = ta.value.trim();
    if (!q) return;
    if (!sm) { renderMsgs(); return; }
    const I = inst();
    const history = I.chat.filter(m => m.role === "user" || m.role === "assistant").slice(-10);
    I.chat.push({ role: "user", text: q, date: new Date().toISOString() });
    ta.value = ""; ta.style.height = "";
    A.busy = true; A.ctrl = new AbortController();
    renderMsgs(""); renderSel();
    let acc = "";
    try {
      const prompt = AI.assistantPrompt(I, { question: q, selection, history });
      const r = await sm(prompt, {
        modelTier: "default", signal: A.ctrl.signal,
        onText: o => { acc = typeof o === "string" ? acc + o : (o && typeof o.text === "string" ? o.text : acc); if (A) renderMsgs(acc); }
      });
      const full = (r && r.text) || acc;
      const p = AI.parseActions(full);
      const m = { role: "assistant", text: p.text || "(réponse vide)", date: new Date().toISOString() };
      if (p.actions.length) { m.actions = p.actions; m.etat = p.actions.map(() => ""); m.undo = p.actions.map(() => null); m.apercu = p.actions.map(() => null); }
      if (p.errors.length) m.text += "\n\n(" + p.errors.join(" ") + ")";
      I.chat.push(m);
    } catch (e) {
      if (e && e.code === "cancelled" || (A && A.ctrl && A.ctrl.signal.aborted)) { if (acc.trim()) I.chat.push({ role: "assistant", text: AI.parseActions(acc).text + "\n\n(réponse interrompue)", date: new Date().toISOString() }); }
      else I.chat.push({ role: "error", text: "L'assistant n'a pas pu répondre : " + errMsg(e), date: new Date().toISOString() });
    } finally {
      I.chat = I.chat.slice(-100);
      if (A) { A.busy = false; A.ctrl = null; }
      Elec.save(I); // historique conservé (emet "change")
      if (A) { renderMsgs(); renderSel(); }
    }
  }

  async function onChatClick(e) {
    const b = e.target.closest("[data-ca]");
    if (!b || !A) return;
    const I = inst(), c = b.dataset.ca;
    if (c === "close") return closeAssistant();
    if (c === "sugg") { A.el.querySelector("textarea").value = b.textContent; return send(); }
    if (c === "clear") { if (await confirmBox("Effacer l'historique de la discussion ?", "Effacer")) { I.chat = []; Elec.save(I); renderMsgs(); renderSel(); } return; }
    const m = I.chat[+b.dataset.m], ai = +b.dataset.a;
    if (!m || !m.actions || !m.actions[ai]) return;
    m.etat = m.etat || []; m.undo = m.undo || []; m.apercu = m.apercu || [];
    if (c === "apply") {
      try {
        const pv = AI.describeAction(I, m.actions[ai]);
        const r = AI.applyAction(I, m.actions[ai]);
        m.etat[ai] = "applique"; m.undo[ai] = r.undo; m.apercu[ai] = pv.lignes;
        A.busy = true; commit(); A.busy = false; // Elec.save → "change" : les vues se mettent à jour
        toast("Modification appliquée — « Annuler » pour revenir en arrière.", 3000);
      } catch (err) { toast("Action impossible : " + err.message, 4000); }
    } else if (c === "ignore") { m.etat[ai] = "ignore"; m.apercu[ai] = AI.describeAction(I, m.actions[ai]).lignes; A.busy = true; Elec.save(I); A.busy = false; }
    else if (c === "undo") {
      AI.undoAction(I, m.undo[ai]);
      m.etat[ai] = "annule"; m.undo[ai] = null;
      A.busy = true; commit(); A.busy = false;
      toast("Modification annulée.", 2500);
    }
    renderMsgs();
  }
})();
