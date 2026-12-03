/* Module Électricité — règles RGIE Livre 1 v07, parties 1 à 5 (installation domestique).
   Source : docs/rgie-livre1-v07.txt. Chaque règle cite sa (sous-)section dans `ref`.
   Les règles susceptibles d'être assouplies par la partie 8 portent `derogeable` et ont le régime concerné à null :
   la variante dérogatoire est déclarée dans rules-p6-9.js (id `<id>-derog-ancien` / `<id>-derog-ancienrgie`). Voir CONTRACT.md. */
(function () {
  const Elec = window.Elec;
  if (!Elec || typeof Elec.rule !== "function") return;

  /* ---------- Tables du texte ---------- */
  // Tableau 4.11 (4.4.1.4) : section (mm²) → [fusible max (A), disjoncteur max (A)]
  const T411 = { 0.5: [2, 4], 0.75: [4, 6], 1: [6, 10], 1.5: [10, 16], 2.5: [16, 20], 4: [20, 25], 6: [32, 40], 10: [50, 63], 16: [63, 80], 25: [80, 100], 35: [100, 125] };
  // Tableau 5.4 (5.3.2.2) : présence d'eau → 2e chiffre IP minimal. Exemples du tableau 2.8 (2.10.3).
  const AD_IP = { AD1: 0, AD2: 1, AD3: 3, AD4: 4, AD5: 5, AD6: 6, AD7: 7, AD8: 8 };
  // Appareils à circuit dédié obligatoire (5.2.1.2, dernier alinéa) ; seuil 2600 W.
  const DEDIES = ["lave-linge", "lave-vaisselle", "seche-linge", "cuisson", "four", "chauffage"];
  const LAVAGE = ["lave-linge", "seche-linge", "lave-vaisselle"]; // 4.2.4.3 b, 5e alinéa, point 4
  const P_DEDIE = 2600;
  const ISOL_MIN_MOHM = 0.5; // tableau 6.1 (6.4.5.1) : 1000 × 500 V = 0,5 MΩ pour U ≤ 500 V

  /* ---------- Utilitaires ---------- */
  const fmt = n => (n === null || n === undefined || n === "") ? "?" : String(Math.round(n * 100) / 100).replace(".", ",");
  const num = v => (v === null || v === undefined || v === "" || isNaN(+v)) ? null : +v;
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const PROT = ["disj", "fusible", "disjdiff"];
  const isDiff = d => !!d && (d.kind === "diff" || d.kind === "disjdiff");
  const devName = d => d ? (d.repere || d.label || d.kind) : "?";
  const kA = v => { v = num(v); return v === null ? null : (v > 100 ? v / 1000 : v); }; // tolère une saisie en A

  // Classification d'un point d'après son symbole (id libre) et son nom.
  const APPL = [
    ["lave-linge", /lave-?linge|machine-?a-?laver/], ["seche-linge", /seche-?linge/], ["lave-vaisselle", /lave-?vaisselle/],
    ["four", /(^|[^a-z])four/], ["cuisson", /cuisson|taque|plaque|cuisiniere|induction/], ["chauffe-eau", /chauffe-?eau|boiler/],
    ["chauffage", /chauffage|radiateur|convecteur|accumulateur|chauffant/], ["pac", /(^|-)pac($|-)|pompe-?a-?chaleur/], ["borne", /borne|wallbox/]
  ];
  function cls(p) {
    const k = norm(p.kind), n = norm(p.nom);
    const o = { socket: false, light: false, sw: false, box: false, appl: null };
    const s = typeof Elec.sym === "function" ? Elec.sym(p.kind) : null, f = s && s.famille;
    if (/^prise-?(data|rj|tv|tel|coax|usb-?data)/.test(k) || f === "tableau" || f === "origine" || f === "protection" || f === "production") o.box = true; // hors comptage
    else if (f === "point" && /^prise/.test(k)) o.socket = true;
    else if (f === "point") o.light = true;
    else if (f === "commande") o.sw = true;
    else if (f === "liaison") o.box = true;
    else if (/^(prise|socle|pc($|[^a-z]))/.test(k)) o.socket = true;
    else if (/^(lampe|lumin|eclairage|point-?lum|fluo|bloc-?secu|spot|applique|reglette|tube|hublot|plafonnier|led|projecteur|lustre)/.test(k)) o.light = true;
    else if (/^(inter|commut|bouton|poussoir|bp($|[^a-z])|telerupt|variat|detect|va-?et-?vient|minuterie|thermostat)/.test(k)) o.sw = true;
    else if (/^(boite|bornier|derivation|connexion|jonction)/.test(k)) o.box = true;
    // usage d'après l'id du symbole ; le nom seulement en dernier recours (symbole inconnu ou appareil générique)
    const byName = (!s || s.id === "autre" || s.id === "moteur") && !o.socket && !o.light && !o.sw && !o.box;
    for (const [id, re] of APPL) if (re.test(k) || (byName && re.test(n))) { o.appl = id; break; }
    return o;
  }
  // Conducteurs : "3G" → {n:3, pe:true, actifs:2} ; "2x" → {n:2, pe:false, actifs:2}
  function cond(c) {
    const m = /^\s*(\d+)\s*([gx×*])/i.exec(String((c.cable || {}).cond || ""));
    if (!m) return null;
    const n = +m[1], pe = /g/i.test(m[2]);
    return { n, pe, actifs: pe ? n - 1 : n };
  }
  const cableType = c => String((c.cable || {}).type || "").trim();
  const isConducteur = t => /^(vob|h0[57]v2?-)/i.test(t);            // conducteurs à isolation principale seule
  const isEnterrable = t => /^(e?a?xv[bf]|xfvb|xgb|e?xavb|evavb|vfvb|xvb)/i.test(t);
  function poseKind(s) {
    s = norm(s);
    if (!s) return "";
    if (/conduit|tube|icta|gaine/.test(s)) return "conduit";
    if (/enterr|souterr|sol exter|tranchee/.test(s)) return "enterre";
    if (/plinthe|moulure|chambranle/.test(s)) return "plinthe";
    if (/goulotte/.test(s)) return "goulotte";
    if (/gouttiere|chemin|echelle|tablette|corbeau/.test(s)) return "chemin";
    if (/vide|faux.?plafond|cloison|plancher/.test(s)) return "vide";
    if (/apparent|air.?libre|colliers?|attaches?/.test(s)) return "apparent";
    if (/encastr|noy|saignee|beton|enduit/.test(s)) return "encastre";
    return "autre";
  }
  function ipWater(ip) { const m = /^ip([0-9x])([0-9x])/i.exec(typeof Elec.normIp === "function" ? Elec.normIp(ip) : String(ip || "")); if (!m) return null; return /x/i.test(m[2]) ? 0 : +m[2]; } // « IP44 », « 44 », « ip44 »
  const terreR = ctx => { const m = num(((ctx.inst.mesures) || {}).terreR); return m !== null ? m : num(((ctx.inst.raccord || {}).terre || {}).R); };

  /* ---------- Topologie effective (mise en cache par index) ---------- */
  const MEMO = new WeakMap();
  function T(ctx) {
    let m = MEMO.get(ctx.ix);
    if (m) return m;
    const inst = ctx.inst, ix = ctx.ix;
    const tabFeed = new Map();
    for (const t of inst.tableaux || []) if (t.alimentePar && ix.dev(t.alimentePar)) tabFeed.set(t.id, t.alimentePar);
    for (const c of inst.circuits || []) if (c.alimenteTableau && c.device && ix.dev(c.device) && !tabFeed.has(c.alimenteTableau)) tabFeed.set(c.alimenteTableau, c.device);
    const parentEff = new Map(), kids = new Map();
    for (const d of inst.devices || []) {
      let p = d.parent && ix.dev(d.parent) ? d.parent : null;
      if (!p) { const f = tabFeed.get(d.tableau); if (f && f !== d.id && ix.dev(f).tableau !== d.tableau) p = f; }
      if (p) { parentEff.set(d.id, p); (kids.get(p) || kids.set(p, []).get(p)).push(d); }
    }
    const upC = new Map();
    const up = id => {
      if (upC.has(id)) return upC.get(id);
      const out = [], seen = new Set([id]); let p = parentEff.get(id);
      while (p && !seen.has(p)) { seen.add(p); const d = ix.dev(p); if (!d) break; out.push(d); p = parentEff.get(p); }
      upC.set(id, out); return out;
    };
    const isTerminal = c => !c.alimenteTableau && c.usage !== "tableau";
    const underC = new Map();
    const under = id => { // circuits terminaux en aval (tous tableaux)
      if (underC.has(id)) return underC.get(id);
      const out = [], seen = new Set();
      const walk = x => { if (seen.has(x)) return; seen.add(x); for (const c of ix.circuitsOfDev(x)) if (isTerminal(c)) out.push(c); for (const k of kids.get(x) || []) walk(k.id); };
      walk(id); underC.set(id, out); return out;
    };
    const diffsC = new Map();
    const diffsOf = c => { // différentiels en amont d'un circuit (le plus proche d'abord)
      if (diffsC.has(c.id)) return diffsC.get(c.id);
      const d = ix.dev(c.device); const r = d ? [d, ...up(d.id)].filter(isDiff) : [];
      diffsC.set(c.id, r); return r;
    };
    const infoC = new Map();
    const info = c => {
      if (infoC.has(c.id)) return infoC.get(c.id);
      const pts = ix.pointsOf(c.id);
      const o = { pts, sockets: 0, lights: 0, sws: 0, loads: [], appl: [], cats: new Set(), sdb: false };
      for (const p of pts) {
        const k = cls(p), q = Math.max(1, num(p.qty) || 1);
        if (k.socket) o.sockets += q;
        if (k.light) o.lights += 1;
        if (k.sw) o.sws += 1;
        if (!k.sw && !k.box) o.loads.push({ p, k });
        if (k.appl) o.appl.push({ p, id: k.appl });
        const l = ix.local(p.local);
        if ((l && (l.type === "sdb" || l.type === "douche")) || (p.volumeSdb !== null && p.volumeSdb !== undefined && p.volumeSdb !== "")) o.sdb = true;
      }
      const ded = norm(c.dedie);
      if (isTerminal(c)) {
        if (c.usage === "prises" || c.usage === "mixte" || (o.sockets > 0 && c.usage !== "dedie")) o.cats.add("prises");
        if (c.usage === "eclairage" || o.lights > 0) o.cats.add("eclairage");
        if (o.sdb) o.cats.add("sdb");
        if (LAVAGE.includes(ded) || o.appl.some(a => LAVAGE.includes(a.id))) o.cats.add("lavage");
      }
      o.chauffageNoye = /chauffage-?(sol|noye|paroi|plafond|plancher)|plancher-?chauffant/.test(ded) || pts.some(p => /chauffage-?(sol|noye|paroi|plafond|plancher)|plancher-?chauffant|film-?chauffant/.test(norm(p.kind)));
      infoC.set(c.id, o); return o;
    };
    const fed = new Set(tabFeed.keys());
    const main = (inst.tableaux || []).find(t => !fed.has(t.id)) || (inst.tableaux || [])[0] || null;
    const originDiffs = (inst.devices || []).filter(d => isDiff(d) && !up(d.id).some(isDiff));
    m = { up, under, diffsOf, info, isTerminal, main, originDiffs, parentEff, kids };
    MEMO.set(ctx.ix, m);
    return m;
  }
  const isMain = (t, ctx) => { const m = T(ctx).main; return !!m && m.id === t.id; };
  const minIdn = ds => { let v = null; for (const d of ds) { const i = num(d.idn); if (i !== null && (v === null || i < v)) v = i; } return v; };
  const hasNullIdn = ds => ds.some(d => num(d.idn) === null);
  const cName = c => "circuit " + (c.lettre || "?") + (c.nom ? " (" + c.nom + ")" : "");
  const pRef = (p, ix) => { const c = ix.circ(p.circuit); return (c ? c.lettre || "?" : "?") + (p.ordre || "?"); };

  /* ---------- Déclaration ---------- */
  const all = g => ({ nouveau: g, ancienRGIE: g, ancien: g });
  // Règle dérogeable : régime(s) visé(s) par la partie 8 mis à null (variante écrite par rules-p6-9.js).
  const derog = (g, ancien, ancienRGIE) => ({ nouveau: g, ancienRGIE: ancienRGIE ? null : g, ancien: ancien ? null : g });
  const auto = d => { d.kind = "auto"; d.gravite = d.gravite || "nc"; d.regimes = d.regimes || all(d.gravite); Elec.rule(d); };
  const visuel = (id, ref, partie, titre, consigne, applies) => Elec.rule({ id, ref, partie, titre, scope: "installation", kind: "visuel", gravite: "nc", consigne, applies: applies || (() => true) });
  const mesure = (id, ref, partie, titre, consigne, m, applies) => Elec.rule({ id, ref, partie, titre, scope: "installation", kind: "mesure", gravite: "nc", consigne, mesure: m, applies: applies || (() => true) });

  /* ======================= PARTIE 3 ======================= */
  auto({ id: "p3-schema-adresse", ref: "3.1.2.1", partie: 3, scope: "installation", titre: "Adresse de l'installation sur les schémas et plans",
    check(i) { return String(i.adresse || "").trim() ? null : { msg: "Adresse du lieu de l'installation non renseignée (obligatoire sur l'unifilaire et les plans de position).", fix: "Compléter l'adresse dans le questionnaire de raccordement." }; } });

  auto({ id: "p3-schema-responsable", ref: "3.1.2.1", partie: 3, scope: "tableau", titre: "Responsable de l'exécution des travaux sur les schémas",
    derogeable: "8.2.1 §7", regimes: derog("nc", true, false),
    check(t, ctx) {
      if (!isMain(t, ctx)) return null;
      const ca = ctx.inst.cartouche || {};
      if (!String(ca.auteur || "").trim()) return { msg: "Nom, qualité (et n° TVA) du responsable de l'exécution des travaux absents du cartouche.", fix: "Compléter « Cartouche et responsable » (onglet Validation) : responsable des travaux, qualité, n° TVA." };
      if (!String(ca.qualite || "").trim()) return { msg: "Qualité du responsable de l'exécution des travaux absente du cartouche (nom, qualité et n° TVA si d'application).", fix: "Indiquer la qualité (ex. propriétaire, installateur) dans « Cartouche et responsable » (onglet Validation)." };
      return null;
    } });

  auto({ id: "p3-schema-version", ref: "3.1.2", partie: 3, scope: "installation", titre: "Numéro, version et date des schémas et plans",
    check(i) { return String(((i.cartouche) || {}).version || "").trim() ? null : { msg: "Numéro/version des schémas non renseigné (exigé avec la date de la version).", fix: "Indiquer une version dans « Cartouche et responsable » (onglet Validation), ex. « 1 »." }; } });

  auto({ id: "p3-alim-caract", ref: "3.2.3", partie: 3, scope: "installation", titre: "Caractéristiques de l'alimentation déterminées", gravite: "av",
    check(i) {
      const R = i.raccord || {}, out = [];
      if (!R.reseau) out.push({ objId: "inst:reseau", msg: "Tension nominale / type de réseau inconnu (à mentionner sur l'unifilaire, 3.1.2.1).", fix: "Choisir 1N×230, 2×230, 3×230 ou 3N×400 dans le questionnaire." });
      if (!((R.terre || {}).schema)) out.push({ objId: "inst:schema", msg: "Schéma de liaison à la terre non renseigné (3.2.2.1).", fix: "Indiquer TT (cas général en domestique)." });
      if (num(R.icc) === null) out.push({ objId: "inst:icc", msg: "Courant de court-circuit présumé à l'origine non déterminé.", fix: "Demander la valeur au GRD ou relever l'Icc sur le coffret de comptage." });
      return out.length ? out : null;
    } });

  auto({ id: "p3-circuit-lettre", ref: "3.1.2.1", partie: 3, scope: "circuit", titre: "Identification des circuits par une lettre majuscule",
    derogeable: "8.2.1 §7", regimes: derog("nc", true, false),
    check(c, ctx) {
      const l = String(c.lettre || "");
      if (!/^[A-Z]{1,2}$/.test(l)) return { msg: `Lettre de circuit « ${l || "—"} » invalide : une lettre majuscule est exigée.`, fix: "Attribuer une lettre majuscule libre (A, B, C…)." };
      const dup = ctx.inst.circuits.filter(x => x.lettre === l).length;
      return dup > 1 ? { msg: `La lettre ${l} est attribuée à ${dup} circuits.`, fix: "Renommer les circuits en double avec une lettre libre." } : null;
    } });

  auto({ id: "p3-point-ordre", ref: "3.1.2.1", partie: 3, scope: "circuit", titre: "Numéros d'ordre des points dans le circuit",
    derogeable: "8.2.1 §7", regimes: derog("nc", true, false),
    check(c, ctx) {
      const pts = ctx.ix.pointsOf(c.id); if (!pts.length) return null;
      const ords = pts.map(p => num(p.ordre));
      if (ords.some(o => o === null || o < 1)) return { msg: `${cName(c)} : point(s) sans numéro d'ordre.`, fix: "Renuméroter le circuit depuis la protection (1, 2, 3…)." };
      if (new Set(ords).size !== ords.length) return { msg: `${cName(c)} : numéros d'ordre en double.`, fix: "Renuméroter le circuit." };
      return null;
    } });

  auto({ id: "p3-unif-cable", ref: "3.1.2.2", partie: 3, scope: "circuit", titre: "Unifilaire : type et section des canalisations",
    check(c) {
      const k = c.cable || {}, miss = [];
      if (!String(k.type || "").trim()) miss.push("type de câble");
      if (num(k.section) === null) miss.push("section");
      return miss.length ? { msg: `${cName(c)} : ${miss.join(" et ")} : non renseigné.`, fix: "Compléter le câble du circuit (ex. XVB 3G2,5)." } : null;
    } });

  auto({ id: "p3-unif-pose", ref: "3.1.2.2", partie: 3, scope: "circuit", titre: "Unifilaire : nombre de conducteurs et mode de pose",
    derogeable: "8.2.1 §7", regimes: derog("nc", true, false),
    check(c) {
      const k = c.cable || {}, miss = [];
      if (!cond(c)) miss.push("nombre de conducteurs");
      if (!String(k.pose || "").trim()) miss.push("mode de pose");
      return miss.length ? { msg: `${cName(c)} : ${miss.join(" et ")} : non renseigné.`, fix: "Indiquer p. ex. « 3G » et « sous conduit encastré »." } : null;
    } });

  auto({ id: "p3-unif-prot", ref: "3.1.2.2", partie: 3, scope: "device", titre: "Unifilaire : caractéristiques des protections",
    check(d) {
      if (![...PROT, "diff"].includes(d.kind)) return null;
      const miss = [];
      if (num(d.In) === null) miss.push("courant assigné In");
      if (isDiff(d) && num(d.idn) === null) miss.push("sensibilité IΔn");
      return miss.length ? { msg: `${devName(d)} : ${miss.join(" et ")} : non renseigné.`, fix: "Relever les caractéristiques sur la face avant de l'appareil." } : null;
    } });

  auto({ id: "p3-unif-prot-type", ref: "3.1.2.2", partie: 3, scope: "device", titre: "Unifilaire : type des protections (courbe, type de différentiel)",
    derogeable: "8.2.2 §7", regimes: derog("nc", false, true),
    check(d) {
      const miss = [];
      if ((d.kind === "disj" || d.kind === "disjdiff") && !d.courbe) miss.push("courbe (B, C, D)");
      if (isDiff(d) && !d.typeDiff) miss.push("type de différentiel (A, B, F…)");
      return miss.length ? { msg: `${devName(d)} : ${miss.join(" et ")} : non renseigné.`, fix: "Relever le type sur l'appareil." } : null;
    } });

  auto({ id: "p3-unif-sources", ref: "3.1.2.2", partie: 3, scope: "installation", titre: "Unifilaire : sources (onduleur, batterie…)",
    check(i) {
      const P = (i.raccord || {}).production || {}, out = [];
      const has = k => i.devices.some(d => d.kind === k);
      if ((num((P.pv || {}).kwc) || num((P.pv || {}).onduleurKva)) && !has("onduleur")) out.push({ objId: "inst:onduleur", msg: "Installation photovoltaïque déclarée mais aucun onduleur sur l'unifilaire.", fix: "Ajouter l'onduleur et sa protection sur l'unifilaire." });
      if ((num((P.batterie || {}).kwh) || num((P.batterie || {}).kva)) && !has("batterie")) out.push({ objId: "inst:batterie", msg: "Batterie déclarée mais absente de l'unifilaire.", fix: "Ajouter la batterie (et son convertisseur) sur l'unifilaire." });
      return out.length ? out : null;
    } });

  auto({ id: "p3-plan-position", ref: "3.1.2.3", partie: 3, scope: "installation", titre: "Plan de position : tableaux et points placés",
    check(i, ctx) {
      if (!i.points.length && !i.tableaux.length) return null;
      if (!(i.plans || []).length) return { gravite: "av", msg: "Aucun plan de position : chaque tableau, prise, point lumineux, interrupteur et appareil fixe doit y figurer.", fix: "Importer le scan du plan de chaque niveau et y placer les éléments." };
      const pos = ((i.vues || {}).position || {}).pos || {};
      const miss = i.points.filter(p => !pos[p.id]), tabs = i.tableaux.filter(t => !pos[t.id]);
      if (!miss.length && !tabs.length) return null;
      const lst = [...tabs.map(t => t.repere || t.nom), ...miss.slice(0, 12).map(p => pRef(p, ctx.ix))].join(", ") + (miss.length > 12 ? "…" : "");
      return { msg: `${miss.length + tabs.length} élément(s) non placé(s) sur le plan de position : ${lst}.`, fix: "Placer ces éléments depuis la colonne « à placer » du plan de position.", objs: [...tabs.map(t => t.id), ...miss.map(p => p.id)] };
    } });

  auto({ id: "p3-rep-device", ref: "3.1.3.1", partie: 3, scope: "device", titre: "Repérage individuel des dispositifs de protection et de commande",
    check(d, ctx) {
      if (![...PROT, "diff", "sectionneur", "interrupteur", "contacteur", "telerupteur", "minuterie", "relais", "parafoudre"].includes(d.kind)) return null;
      const r = String(d.repere || "").trim();
      if (!r) return { gravite: "av", msg: `${d.label || d.kind} sans repère (sauf si toute confusion est exclue).`, fix: "Attribuer un repère (ex. -QF4) et l'étiqueter dans le tableau." };
      const dup = ctx.ix.devicesOfTab(d.tableau).filter(x => String(x.repere || "").trim() === r).length;
      return dup > 1 ? { msg: `Repère ${r} utilisé ${dup} fois dans le même tableau.`, fix: "Rendre les repères uniques." } : null;
    } });

  auto({ id: "p3-rep-tableau", ref: "3.1.3.3", partie: 3, scope: "tableau", titre: "Repérage individuel des tableaux",
    check(t, ctx) {
      const r = String(t.repere || "").trim(), n = ctx.inst.tableaux.length;
      if (!r) return n > 1 ? { msg: `Tableau « ${t.nom || t.id} » sans repère alors que l'installation compte ${n} tableaux.`, fix: "Attribuer un repère (ex. +TD1) et l'apposer sur le tableau." } : { gravite: "rec", msg: "Tableau sans repère.", fix: "Attribuer un repère (ex. +TP)." };
      const dup = ctx.inst.tableaux.filter(x => String(x.repere || "").trim() === r).length;
      return dup > 1 ? { msg: `Repère ${r} attribué à ${dup} tableaux.`, fix: "Rendre les repères de tableau uniques." } : null;
    } });

  /* ======================= PARTIE 4 ======================= */
  auto({ id: "p4-tnc-interdit", ref: "4.2.3.4", partie: 4, scope: "installation", titre: "Schéma TN-C interdit en domestique",
    check(i) { return /^tn-?c$/i.test(String(((i.raccord || {}).terre || {}).schema || "").trim()) ? { msg: "Schéma TN-C déclaré : interdit dans les installations domestiques (4.2.3.4 b.3, 4.3.3.5 c).", fix: "Vérifier le schéma de liaison à la terre (TT en général)." } : null; } });

  auto({ id: "p4-terre-r", ref: "4.2.3.2", partie: 4, scope: "installation", titre: "Résistance de dispersion de la prise de terre < 100 Ω",
    check(i, ctx) {
      const R = terreR(ctx);
      if (R === null) return { gravite: "av", msg: "Résistance de dispersion de la prise de terre inconnue (exigé : < 100 Ω).", fix: "Mesurer la terre (sectionneur de terre ouvert) et saisir la valeur." };
      return R >= 100 ? { msg: `Résistance de terre ${fmt(R)} Ω : exigé < 100 Ω.`, fix: "Améliorer la prise de terre (piquets complémentaires, 5.4.2.1 b.2)." } : null;
    } });

  auto({ id: "p4-ddr-origine", ref: "4.2.4.3", partie: 4, scope: "circuit", titre: "Différentiel ≤ 300 mA à l'origine de l'installation",
    check(c, ctx) {
      const ds = T(ctx).diffsOf(c);
      if (!ds.length) return { msg: `${cName(c)} n'est protégé par aucun différentiel (exigé : DDR ≤ 300 mA à l'origine).`, fix: "Raccorder le circuit en aval du différentiel général." };
      const m = minIdn(ds);
      if (m !== null && m <= 300) return null;
      if (hasNullIdn(ds)) return { gravite: "av", msg: `${cName(c)} : sensibilité du différentiel amont non renseignée.`, fix: "Saisir IΔn du différentiel." };
      return { msg: `${cName(c)} : différentiel amont de ${fmt(m)} mA, exigé ≤ 300 mA.`, fix: "Remplacer par un différentiel général 300 mA (ou plus sensible)." };
    } });

  const needHS = (c, ctx, cats, label) => {
    const inf = T(ctx).info(c); const hit = cats.filter(k => inf.cats.has(k));
    if (!hit.length) return null;
    const ds = T(ctx).diffsOf(c), m = minIdn(ds);
    if (m !== null && m <= 30) return null;
    if (hasNullIdn(ds)) return { gravite: "av", msg: `${cName(c)} (${hit.map(k => label[k]).join(", ")}) : sensibilité des différentiels amont non renseignée.`, fix: "Saisir IΔn des différentiels." };
    return { msg: `${cName(c)} (${hit.map(k => label[k]).join(", ")}) : différentiel ${m === null ? "absent" : fmt(m) + " mA"}, exigé ≤ 30 mA (haute sensibilité).`, fix: "Raccorder le circuit sous un différentiel 30 mA placé en aval du différentiel général." };
  };
  const CATLBL = { prises: "socles de prise", eclairage: "éclairage", sdb: "salle de bain/douche", lavage: "lave-linge/sèche-linge/lave-vaisselle" };

  auto({ id: "p4-ddr30-prises-eclairage", ref: "4.2.4.3", partie: 4, scope: "circuit", titre: "Prises et éclairage sous différentiel 30 mA",
    derogeable: "8.2.1 §16 al.1 / 8.2.2 §10 al.1", regimes: derog("nc", true, true),
    check(c, ctx) { return needHS(c, ctx, ["prises", "eclairage"], CATLBL); } });

  auto({ id: "p4-ddr30-sdb-lavage", ref: "4.2.4.3", partie: 4, scope: "circuit", titre: "Salle de bain et appareils de lavage sous différentiel 30 mA",
    check(c, ctx) { return needHS(c, ctx, ["sdb", "lavage"], CATLBL); } });

  auto({ id: "p4-ddr30-max8", ref: "4.2.4.3", partie: 4, scope: "device", titre: "Au plus 8 circuits terminaux par différentiel 30 mA",
    derogeable: "8.2.1 §16 al.2 / 8.2.2 §10 al.2", regimes: derog("nc", true, true),
    check(d, ctx) {
      if (!isDiff(d) || num(d.idn) === null || num(d.idn) > 30) return null;
      const n = T(ctx).under(d.id).length;
      return n > 8 ? { msg: `${devName(d)} (${fmt(d.idn)} mA) protège ${n} circuits terminaux : maximum 8.`, fix: "Répartir les circuits sur un différentiel 30 mA supplémentaire." } : null;
    } });

  const hs = (inst) => inst.devices.filter(d => isDiff(d) && num(d.idn) !== null && num(d.idn) <= 30);
  auto({ id: "p4-r30-deux-ddr", ref: "4.2.4.3", partie: 4, scope: "tableau", titre: "Terre > 30 Ω : au moins deux différentiels 30 mA",
    derogeable: "8.2.1 §16 al.3 / 8.2.2 §10 al.3", regimes: derog("nc", true, true),
    check(t, ctx) {
      if (!isMain(t, ctx)) return null; const R = terreR(ctx); if (R === null || R <= 30) return null;
      const n = hs(ctx.inst).length;
      return n < 2 ? { msg: `Résistance de terre ${fmt(R)} Ω > 30 Ω : ${n} différentiel(s) 30 mA, au moins 2 exigés.`, fix: "Ajouter un second différentiel 30 mA et répartir les circuits." } : null;
    } });

  // Socles et équivalents d'un circuit (5.3.5.2 b, 4.2.4.3 b) : « un appareil fixe ou un ensemble d'appareils fixes commandé par
  // un appareil de manœuvre commun » est assimilé à un socle. Les points lumineux d'un circuit forment donc un socle par
  // groupe commandé : au moins 1, au plus un par point ; estimation = nombre de commandes du circuit (1 si aucune n'est décrite).
  function socles(c, ctx) {
    const i = T(ctx).info(c);
    const appl = i.loads.filter(l => !l.k.socket && !l.k.light).length, L = i.lights;
    const gMin = L ? 1 : 0, gMax = L, gEst = !L ? 0 : i.sws ? Math.min(L, i.sws) : 1;
    const base = i.sockets + appl;
    return { sockets: i.sockets, appl, lights: L, sws: i.sws, groups: gEst, min: base + gMin, est: base + gEst, max: base + gMax, sure: gMin === gMax || i.sws === 1 };
  }
  Elec.soclesCircuit = (inst, c) => socles(c, { inst, ix: Elec.idx(inst) });
  const soclesTxt = s => `${s.sockets} socle(s)${s.appl ? " + " + s.appl + " appareil(s) fixe(s)" : ""}${s.lights ? ` + ${s.lights} point(s) lumineux ≈ ${s.groups} groupe(s) commandé(s)` : ""}`;
  auto({ id: "p4-r30-16socles", ref: "4.2.4.3", partie: 4, scope: "device", titre: "Terre > 30 Ω : au plus 16 socles par différentiel 30 mA",
    derogeable: "8.2.1 §16 al.3 / 8.2.2 §10 al.3", regimes: derog("nc", true, true),
    check(d, ctx) {
      if (!isDiff(d) || num(d.idn) === null || num(d.idn) > 30) return null;
      const R = terreR(ctx); if (R === null || R <= 30) return null;
      const cs = T(ctx).under(d.id).map(c => socles(c, ctx));
      const min = cs.reduce((a, x) => a + x.min, 0), est = cs.reduce((a, x) => a + x.est, 0);
      if (min > 16) return { msg: `Terre ${fmt(R)} Ω > 30 Ω : ${devName(d)} reprend au moins ${min} socles (ou équivalents), maximum 16.`, fix: "Répartir les socles sur un autre différentiel 30 mA." };
      if (est > 16) return { gravite: "av", msg: `Terre ${fmt(R)} Ω > 30 Ω : ${devName(d)} reprend environ ${est} socles ou équivalents (entre ${min} et ${cs.reduce((a, x) => a + x.max, 0)} selon le regroupement des points lumineux par commande), maximum 16.`, fix: "Préciser les commandes des points lumineux (un ensemble commandé par un même interrupteur compte pour un socle) ou répartir les circuits." };
      return null;
    } });

  auto({ id: "p4-r30-100ma", ref: "4.2.4.3", partie: 4, scope: "circuit", titre: "Terre > 30 Ω : autres circuits sous différentiel ≤ 100 mA",
    derogeable: "8.2.1 §16 al.3 / 8.2.2 §10 al.3", regimes: derog("nc", true, true),
    check(c, ctx) {
      const t = T(ctx); if (!t.isTerminal(c)) return null; const R = terreR(ctx); if (R === null || R <= 30) return null;
      if (t.info(c).cats.size) return null; // circuits du 5e alinéa : règle 30 mA
      const m = minIdn(t.diffsOf(c));
      return m !== null && m <= 100 ? null : { msg: `Terre ${fmt(R)} Ω > 30 Ω : ${cName(c)} doit être protégé par un différentiel ≤ 100 mA (trouvé : ${m === null ? "aucun" : fmt(m) + " mA"}).`, fix: "Ajouter un différentiel 100 mA (ou 30 mA) pour ce circuit ou groupe de circuits." };
    } });

  auto({ id: "p4-chauffage-noye", ref: "4.2.4.3", partie: 4, scope: "circuit", titre: "Chauffage noyé dans les parois : différentiel ≤ 100 mA séparé",
    check(c, ctx) {
      const t = T(ctx); if (!t.info(c).chauffageNoye) return null;
      const ok = t.diffsOf(c).some(d => num(d.idn) !== null && num(d.idn) <= 100 && t.under(d.id).every(x => t.info(x).chauffageNoye));
      return ok ? null : { msg: `${cName(c)} : chauffage par résistances noyées non protégé séparément par un différentiel ≤ 100 mA.`, fix: "Placer un différentiel ≤ 100 mA dédié au(x) circuit(s) de chauffage noyé." };
    } });

  auto({ id: "p4-circuit-protege", ref: "4.4.2.2", partie: 4, scope: "circuit", titre: "Protection contre les surintensités à l'origine du circuit",
    check(c, ctx) {
      const d = ctx.ix.dev(c.device);
      if (!d) return { msg: `${cName(c)} : aucun dispositif de protection associé.`, fix: "Rattacher le circuit à son disjoncteur ou fusible." };
      if (!PROT.includes(d.kind)) return { msg: `${cName(c)} : protégé par ${devName(d)} (${d.kind}) qui n'assure pas la protection contre les surintensités.`, fix: "Placer un disjoncteur (ou fusible) en tête du circuit (seuls fusibles et petits disjoncteurs admis en domestique, 5.3.5.5 a)." };
      return null;
    } });

  auto({ id: "p4-calibre-section", ref: "4.4.1.4", partie: 4, scope: "circuit", titre: "Calibre maximal selon la section (tableau 4.11)",
    check(c, ctx) {
      const d = ctx.ix.dev(c.device); if (!d || !PROT.includes(d.kind)) return null;
      const S = num((c.cable || {}).section), In = num(d.In);
      if (S === null || In === null) return { gravite: "av", msg: `${cName(c)} : ${S === null ? "section" : "calibre"} non renseigné, contrôle du tableau 4.11 impossible.`, fix: "Compléter la section du câble et le calibre de la protection." };
      const row = T411[S];
      if (!row) return { gravite: "av", msg: `${cName(c)} : section ${fmt(S)} mm² hors tableau 4.11 (calcul selon les règles de l'art).`, fix: "Vérifier Iz par calcul." };
      const max = d.kind === "fusible" ? row[0] : row[1];
      return In > max ? { msg: `${cName(c)} : ${d.kind === "fusible" ? "fusible" : "disjoncteur"} ${fmt(In)} A sur ${fmt(S)} mm², maximum ${max} A (tableau 4.11).`, fix: `Réduire le calibre à ${max} A ou augmenter la section.` } : null;
    } });

  auto({ id: "p4-ib-in", ref: "4.4.3.2", partie: 4, scope: "circuit", titre: "Calibre au moins égal au courant d'emploi (circuits dédiés)", gravite: "av",
    check(c, ctx) {
      if (c.usage !== "dedie") return null; const d = ctx.ix.dev(c.device); if (!d || !PROT.includes(d.kind) || num(d.In) === null) return null;
      const P = T(ctx).info(c).pts.reduce((s, p) => s + (num(p.puissanceW) || 0) * Math.max(1, num(p.qty) || 1), 0); if (!P) return null;
      const k = cond(c), res = (ctx.inst.raccord || {}).reseau;
      const U = k && k.actifs >= 3 && /3n400|3x230/i.test(String(res).replace(/[×\s]/g, "x")) ? Math.sqrt(3) * (/400/.test(res) ? 400 : 230) : 230;
      const IB = P / U;
      return IB > num(d.In) ? { msg: `${cName(c)} : courant d'emploi ≈ ${fmt(IB)} A (${fmt(P)} W) > In ${fmt(d.In)} A.`, fix: "Vérifier la puissance (simultanéité) ; si confirmée, augmenter calibre et section (tableau 4.11)." } : null;
    } });

  auto({ id: "p4-pdc", ref: "5.3.5.5", partie: 4, scope: "device", titre: "Pouvoir de coupure des protections (≥ 3000 A ; GRD ≥ 6000 A)",
    check(d) {
      if (d.kind === "branchement") { const p = kA(d.pdc); return p !== null && p < 6 ? { msg: `${devName(d)} : pouvoir de coupure ${fmt(p)} kA, minimum 6 kA pour la protection du GRD.`, fix: "Signaler au GRD." } : null; }
      if (!PROT.includes(d.kind)) return null;
      const p = kA(d.pdc);
      if (p === null) return { gravite: "av", msg: `${devName(d)} : pouvoir de coupure non renseigné (minimum 3000 A).`, fix: "Relever le marquage (ex. « 3000 » encadré, 6000, 10000)." };
      return p < 3 ? { msg: `${devName(d)} : pouvoir de coupure ${fmt(p)} kA, minimum 3 kA.`, fix: "Remplacer par un appareil d'au moins 3000 A." } : null;
    } });

  // 4.4.4.2 : en domestique, détection de surintensité sur les deux conducteurs actifs, sauf si, à ce niveau, un différentiel
  // contenant la détection de surintensité d'un conducteur de ligne coupe les deux conducteurs actifs (disjoncteur différentiel 1P+N).
  auto({ id: "p4-detect-2-conducteurs", ref: "4.4.4.2", partie: 4, scope: "device", titre: "Détection de surintensité sur les deux conducteurs actifs",
    check(d, ctx) {
      if (!PROT.includes(d.kind) || !ctx.ix.circuitsOfDev(d.id).length) return null;
      const p = typeof Elec.normPoles === "function" ? Elec.normPoles(d.poles) : num(d.poles);
      if (p === "1N") return d.kind === "disjdiff" ? null : { msg: `${devName(d)} 1P+N : la surintensité n'est détectée que sur la phase. En domestique, la détection porte sur les deux conducteurs actifs ; le 1P+N n'est admis que pour un disjoncteur différentiel (détection sur un conducteur de ligne et coupure des deux conducteurs actifs).`, fix: "Remplacer par un disjoncteur bipolaire (2 pôles protégés) ou par un disjoncteur différentiel 1P+N." };
      if (p !== 1) return null;
      return { msg: `${devName(d)} unipolaire : en domestique, la détection de surintensité et la coupure portent sur les deux conducteurs actifs.`, fix: d.kind === "disjdiff" ? "Remplacer par un disjoncteur différentiel 1P+N ou bipolaire (coupure des deux conducteurs actifs)." : "Remplacer par un disjoncteur bipolaire (2 pôles protégés)." };
    } });

  auto({ id: "p4-surtension", ref: "4.5.1", partie: 4, scope: "installation", titre: "Protection contre les surtensions (règles de l'art)", gravite: "rec",
    check(i) { return i.devices.some(d => d.kind === "parafoudre") ? null : { msg: "Aucun parafoudre : la protection contre les surtensions atmosphériques et de manœuvre se fait selon les règles de l'art.", fix: "Évaluer l'opportunité d'un parafoudre de type 2 au tableau principal (surtout avec PV ou ligne aérienne)." }; } });

  /* ======================= PARTIE 5 ======================= */
  auto({ id: "p5-section-min", ref: "5.2.1.2", partie: 5, scope: "circuit", titre: "Section minimale des conducteurs (tableau 5.1)",
    derogeable: "8.2.1 §5 / 8.2.2 §5", regimes: derog("nc", true, true),
    check(c, ctx) {
      const S = num((c.cable || {}).section); if (S === null) return null;
      const inf = T(ctx).info(c), prises = inf.sockets > 0 || c.usage === "prises" || c.usage === "mixte";
      const commande = c.usage === "autre" && /commande|signal|mesure|sonnette|tbts/.test(norm(c.nom));
      const min = commande ? 0.5 : prises ? 2.5 : 1.5;
      return S < min ? { msg: `${cName(c)} : ${fmt(S)} mm² < ${fmt(min)} mm² minimum ${prises ? "(circuit avec socles de prise)" : commande ? "(circuit de commande)" : "(circuit sans socle)"}.`, fix: `Poser une canalisation d'au moins ${fmt(min)} mm².` } : null;
    } });

  auto({ id: "p5-circuit-dedie", ref: "5.2.1.2", partie: 5, scope: "circuit", titre: "Circuit dédié pour les gros appareils (≥ 2600 W, lavage, cuisson, chauffage)",
    derogeable: "8.2.1 §5 / 8.2.2 §5", regimes: derog("nc", true, true),
    check(c, ctx) {
      const inf = T(ctx).info(c); if (inf.loads.length < 2) return null;
      for (const L of inf.loads) {
        const id = L.k.appl, P = num(L.p.puissanceW);
        if (!(DEDIES.includes(id) || (P !== null && P >= P_DEDIE))) continue;
        const others = inf.loads.filter(o => o !== L && !(id === "chauffage" && o.k.appl === "chauffage"));
        if (others.length) return { msg: `${cName(c)} : ${id || (fmt(P) + " W")} (${pRef(L.p, ctx.ix)}) partage le circuit avec ${others.length} autre(s) point(s).`, fix: "Alimenter cet appareil par un circuit dédié." };
      }
      return null;
    } });

  auto({ id: "p5-dedie-manquant", ref: "5.2.1.2", partie: 5, scope: "tableau", titre: "Circuits dédiés des appareils déclarés", gravite: "av",
    derogeable: "8.2.1 §5 / 8.2.2 §5", regimes: derog("av", true, true),
    check(t, ctx) {
      if (!isMain(t, ctx)) return null;
      const want = ((ctx.inst.raccord || {}).consommateurs || []).filter(x => DEDIES.includes(x)); if (!want.length) return null;
      const tt = T(ctx), have = new Set();
      for (const c of ctx.inst.circuits) { if (c.usage === "dedie" && c.dedie) have.add(norm(c.dedie)); for (const a of tt.info(c).appl) if (tt.info(c).loads.length === 1 || a.id === "chauffage") have.add(a.id); }
      const miss = want.filter(x => !have.has(x));
      return miss.length ? { msg: `Aucun circuit dédié trouvé pour : ${miss.join(", ")}.`, fix: "Créer un circuit dédié (usage « dédié ») par appareil déclaré." } : null;
    } });

  auto({ id: "p5-socles-max8", ref: "5.3.5.2", partie: 5, scope: "circuit", titre: "Au plus 8 socles de prise par circuit",
    derogeable: "8.2.1 §6 b / 8.2.2 §6", regimes: derog("nc", true, true),
    check(c, ctx) {
      const S = socles(c, ctx); if (!S.sockets) return null;
      if (S.min > 8) return { msg: `${cName(c)} : ${soclesTxt(S)} = au moins ${S.min} socles ou équivalents, maximum 8.`, fix: "Scinder le circuit en deux circuits." };
      if (S.est > 8) return { gravite: "av", msg: `${cName(c)} : ${soclesTxt(S)} ≈ ${S.est} socles ou équivalents (comptage incertain : entre ${S.min} et ${S.max} selon le regroupement des points lumineux par commande), maximum 8.`, fix: "Indiquer les interrupteurs du circuit (un ensemble de points lumineux commandé par un même interrupteur compte pour un socle) ou scinder le circuit." };
      return null;
    } });

  auto({ id: "p5-eclairage-2circuits", ref: "5.3.5.2", partie: 5, scope: "tableau", titre: "Au moins deux circuits d'éclairage",
    derogeable: "8.2.1 §14", regimes: derog("nc", true, false),
    check(t, ctx) {
      if (!isMain(t, ctx)) return null;
      const locs = Math.max((ctx.inst.locaux || []).length, new Set(ctx.inst.points.map(p => p.local).filter(Boolean)).size);
      if (locs <= 2) return null;
      const n = ctx.inst.circuits.filter(c => T(ctx).info(c).cats.has("eclairage")).length;
      return n < 2 ? { msg: `${locs} locaux et ${n} circuit(s) d'éclairage : au moins 2 circuits distincts exigés.`, fix: "Répartir l'éclairage sur deux circuits (ex. rez / étage)." } : null;
    } });

  auto({ id: "p5-socle-terre", ref: "5.3.5.2", partie: 5, scope: "circuit", titre: "Socles de prise avec contact de terre relié au PE",
    derogeable: "8.2.1 §6 b", regimes: derog("nc", true, false),
    check(c, ctx) {
      if (!T(ctx).info(c).sockets) return null; const k = cond(c);
      return k && !k.pe ? { msg: `${cName(c)} : câble ${c.cable.cond} sans conducteur de protection alors qu'il alimente des socles.`, fix: "Remplacer par un câble avec conducteur de protection (G)." } : null;
    } });

  auto({ id: "p5-pe-canalisation", ref: "5.4.3.6", partie: 5, scope: "circuit", titre: "Canalisations avec conducteur de protection",
    derogeable: "8.2.1 §12", regimes: derog("nc", true, false),
    check(c, ctx) {
      const t = T(ctx), k = cond(c); if (!k || k.pe || t.info(c).sockets) return null;
      if (!t.diffsOf(c).length) return null;                        // en amont des différentiels généraux : exception
      if (c.usage === "autre" && /tbts/.test(norm(c.nom))) return null; // TBTS : exception
      return { msg: `${cName(c)} : câble ${c.cable.cond} sans conducteur de protection.`, fix: "Utiliser un câble avec conducteur de protection vert-jaune (ex. 3G)." };
    } });

  auto({ id: "p5-ddr-typeA", ref: "5.3.5.3", partie: 5, scope: "device", titre: "Différentiels au moins de type A",
    check(d) {
      if (!isDiff(d)) return null; const t = String(d.typeDiff || "").toUpperCase().trim();
      if (!t) return { gravite: "av", msg: `${devName(d)} : type de différentiel non renseigné (au moins type A exigé).`, fix: "Relever le symbole du type sur l'appareil." };
      return t === "AC" ? { msg: `${devName(d)} : type AC, au moins type A exigé en domestique.`, fix: "Remplacer par un différentiel de type A (ou B/F selon les appareils)." } : null;
    } });

  auto({ id: "p5-ddr-tete-40a", ref: "5.3.5.3", partie: 5, scope: "device", titre: "Différentiel de tête : In ≥ 40 A",
    derogeable: "8.2.1 §2 / 8.2.2 §2", regimes: derog("nc", true, true),
    check(d, ctx) {
      if (!isDiff(d) || !T(ctx).originDiffs.includes(d)) return null; const In = num(d.In);
      if (In === null) return { gravite: "av", msg: `${devName(d)} (tête d'installation) : intensité nominale non renseignée (minimum 40 A).`, fix: "Relever In sur l'appareil." };
      return In < 40 ? { msg: `${devName(d)} en tête d'installation : In ${fmt(In)} A, minimum 40 A.`, fix: "Remplacer par un différentiel de tête 40 A au moins." } : null;
    } });

  const cut = v => (typeof Elec.polesCut === "function" ? (Elec.polesCut(v) || null) : num(v)); // "1N" → 2 conducteurs coupés
  const netPoles = res => { res = String(res || "").replace(/[×\s]/g, "x").toLowerCase(); return /3n400/.test(res) ? 4 : /3x230/.test(res) ? 3 : 2; };
  auto({ id: "p5-ddr-poles", ref: "5.3.5.3", partie: 5, scope: "device", titre: "Le différentiel coupe tous les conducteurs actifs",
    check(d, ctx) {
      if (!isDiff(d) || cut(d.poles) === null) return null; const t = T(ctx);
      let need = 0; for (const c of t.under(d.id)) { const k = cond(c); if (k && k.actifs > need) need = k.actifs; }
      if (t.originDiffs.includes(d) && (ctx.inst.raccord || {}).reseau) need = Math.max(need, netPoles(ctx.inst.raccord.reseau));
      return cut(d.poles) < need ? { msg: `${devName(d)} : ${Elec.polesText ? Elec.polesText(d.poles) : d.poles} (${cut(d.poles)} conducteur(s) coupé(s)) pour ${need} conducteurs actifs à couper.`, fix: `Utiliser un différentiel ${need === 4 ? "tétrapolaire" : need === 3 ? "tripolaire ou tétrapolaire" : "bipolaire"}.` } : null;
    } });

  auto({ id: "p5-sect-omnipolaire", ref: "5.3.3.1", partie: 5, scope: "device", titre: "Sectionnement de tous les conducteurs actifs",
    check(d, ctx) {
      if (!PROT.includes(d.kind) || cut(d.poles) === null || cut(d.poles) < 2) return null; // unipolaire : règle 4.4.4.2
      let need = 0; for (const c of ctx.ix.circuitsOfDev(d.id)) { const k = cond(c); if (k && k.actifs > need) need = k.actifs; }
      return cut(d.poles) < need ? { msg: `${devName(d)} : ${d.poles} pôles pour un circuit à ${need} conducteurs actifs.`, fix: "Utiliser une protection coupant tous les conducteurs actifs (y compris le neutre en TT)." } : null;
    } });

  auto({ id: "p5-is-general", ref: "5.3.5.1", partie: 5, scope: "tableau", titre: "Interrupteur-sectionneur général ≥ 40 A au tableau principal",
    derogeable: "8.2.1 §4 / 8.2.2 §4", regimes: derog("nc", true, true),
    check(t, ctx) {
      if (!isMain(t, ctx)) return null;
      const devs = ctx.ix.devicesOfTab(t.id); if (!devs.length) return null;
      const gen = ctx.inst.devices.find(d => (d.kind === "sectionneur" || d.kind === "interrupteur") && !T(ctx).up(d.id).some(u => PROT.includes(u.kind) || isDiff(u)) && (d.tableau === t.id || !d.parent));
      if (!gen) return ctx.inst.devices.some(d => d.kind === "branchement") ? null : { msg: "Aucun interrupteur-sectionneur général en tête du tableau principal.", fix: "Ajouter un interrupteur-sectionneur général (≥ 40 A) ou confirmer que la protection du GRD assure le sectionnement." };
      const In = num(gen.In);
      if (In === null) return { gravite: "av", msg: `${devName(gen)} : intensité assignée non renseignée (minimum 40 A).`, fix: "Relever In sur l'appareil." };
      return In < 40 ? { msg: `${devName(gen)} : interrupteur-sectionneur général de ${fmt(In)} A, minimum 40 A.`, fix: "Remplacer par un interrupteur-sectionneur général d'au moins 40 A." } : null;
    } });

  auto({ id: "p5-ip-ad", ref: "5.3.2.2", partie: 5, scope: "installation", titre: "Degré IP selon la présence d'eau (tableau 5.4)",
    check(i, ctx) {
      const AD = { cave: "AD2", garage: "AD2", humide: "AD3" }, out = [];
      const test = (obj, ip, loc, lbl) => {
        const l = ctx.ix.local(loc); if (!l || !AD[l.type]) return; const w = ipWater(ip); if (w === null) return;
        const need = AD_IP[AD[l.type]];
        if (w >= need) return;
        const soft = l.type === "humide" && w >= AD_IP.AD2; // AD2 (certaines cuisines) ou AD3 (locaux humides) selon le local
        out.push({ objId: obj.id, gravite: soft ? "av" : undefined, msg: `${lbl} dans « ${l.nom || l.type} » : ${ip} insuffisant, minimum IPX${need} (${AD[l.type]}).`, fix: soft ? "Vérifier le classement du local (AD2/AD3) ou choisir un matériel IPX3." : `Choisir un matériel IPX${need} au moins.` });
      };
      for (const p of i.points) if (p.ip) test(p, p.ip, p.local, "Point " + pRef(p, ctx.ix));
      for (const t of i.tableaux) if (t.ip) test(t, t.ip, t.local, "Tableau " + (t.repere || t.nom));
      return out.length ? out : null;
    } });

  auto({ id: "p5-pose-conducteurs", ref: "5.2.9.5", partie: 5, scope: "circuit", titre: "Conducteurs à isolation principale : sous conduit uniquement",
    check(c) {
      const t = cableType(c), pk = poseKind((c.cable || {}).pose); if (!t || !pk || !isConducteur(t)) return null;
      const ref = { apparent: "5.2.9.5", chemin: "5.2.9.6", vide: "5.2.9.9", encastre: "5.2.9.10" }[pk];
      return ref ? { msg: `${cName(c)} : conducteurs ${t} posés « ${c.cable.pose} » : seuls des câbles sont admis (${ref}).`, fix: "Placer les conducteurs sous conduit ou utiliser un câble (ex. XVB)." } : null;
    } });

  auto({ id: "p5-souterrain", ref: "5.2.9.2", partie: 5, scope: "circuit", titre: "Canalisations enterrées : câbles prévus pour cet usage",
    check(c) {
      if (poseKind((c.cable || {}).pose) !== "enterre") return null; const t = cableType(c);
      if (!t) return { gravite: "av", msg: `${cName(c)} enterré : type de câble non renseigné.`, fix: "Indiquer le type de câble (ex. EXVB)." };
      if (isConducteur(t)) return { msg: `${cName(c)} : conducteurs ${t} enterrés, seuls des câbles conformes à cet usage sont admis.`, fix: "Remplacer par un câble pour pose enterrée (ex. EXVB) en fourreau à 0,60 m." };
      return isEnterrable(t) ? null : { gravite: "av", msg: `${cName(c)} : vérifier que le câble ${t} est conforme à la pose enterrée.`, fix: "Utiliser un câble armé ou à gaine renforcée, ou en fourreau." };
    } });

  auto({ id: "p5-icc-3000", ref: "5.3.5.5", partie: 5, scope: "installation", titre: "Courant de court-circuit présumé ≤ 3000 A en aval des premières protections", gravite: "av",
    check(i) { const v = kA((i.raccord || {}).icc); return v !== null && v > 3 ? { msg: `Icc présumé ${fmt(v)} kA à l'origine : en domestique l'Icc en aval des premières protections après les différentiels généraux ne peut excéder 3 kA.`, fix: "Vérifier la limitation par la protection du GRD ou choisir des protections au pouvoir de coupure adapté." } : null; } });

  auto({ id: "p5-terre-type", ref: "5.4.2.1", partie: 5, scope: "installation", titre: "Prise de terre domestique : boucle ou prise complémentaire", gravite: "av",
    check(i) {
      const t = norm(((i.raccord || {}).terre || {}).type), trav = (i.raccord || {}).travaux;
      if (!t) return { msg: "Type de prise de terre non renseigné (boucle à fond de fouille, piquets, conducteur horizontal…).", fix: "Préciser le type de prise de terre dans le questionnaire." };
      return trav === "neuve" && !/boucle/.test(t) ? { msg: `Bâtiment neuf avec prise de terre « ${t} » : boucle à fond de fouille exigée si le fond de fouille atteint 60 cm.`, fix: "Justifier l'impossibilité (fouille < 60 cm) ou prévoir une boucle de terre." } : null;
    } });

  auto({ id: "p5-ddr-essai", ref: "5.3.5.3", partie: 5, scope: "device", titre: "Essai du différentiel : coupure effective",
    check(d, ctx) { if (!isDiff(d)) return null; const m = (((ctx.inst.mesures) || {}).diffs || {})[d.id]; return m && m.test === false ? { msg: `${devName(d)} : l'essai n'a pas provoqué la coupure.`, fix: "Remplacer le différentiel et refaire l'essai." } : null; } });

  auto({ id: "p5-isolement", ref: "5.1.5.2", partie: 5, scope: "circuit", titre: "Résistance d'isolement du circuit ≥ 0,5 MΩ (tableau 6.1)",
    check(c, ctx) { const v = num((((ctx.inst.mesures) || {}).isolement || {})[c.id]); return v !== null && v < ISOL_MIN_MOHM ? { msg: `${cName(c)} : isolement ${fmt(v)} MΩ, minimum 0,5 MΩ sous 500 V CC.`, fix: "Rechercher le défaut d'isolement (appareils déconnectés)." } : null; } });

  auto({ id: "p5-continuite-pe", ref: "5.4.3.5", partie: 5, scope: "installation", titre: "Continuité des conducteurs de protection",
    check(i) { const c = ((i.mesures) || {}).continuite || {}; return c.ok === false ? { msg: "Continuité du conducteur de protection non satisfaisante" + (c.note ? " : " + c.note : "."), fix: "Rétablir la continuité du PE avant mise sous tension." } : null; } });

  /* ======================= Mesures et contrôles visuels ======================= */
  const anyPose = (ctx, kinds) => ctx.inst.circuits.some(c => kinds.includes(poseKind((c.cable || {}).pose)));
  const hasProd = ctx => { const P = (ctx.inst.raccord || {}).production || {}; return !!(num((P.pv || {}).kwc) || num((P.batterie || {}).kwh) || P.groupe) || ctx.inst.devices.some(d => d.kind === "onduleur" || d.kind === "batterie"); };
  const hasLoc = (ctx, types) => (ctx.inst.locaux || []).some(l => types.includes(l.type)) || ((ctx.inst.raccord || {}).locauxSpeciaux || []).some(x => types.includes(x));

  mesure("m-terre", "4.2.3.2", 4, "Mesure de la résistance de dispersion de la prise de terre", "Ouvrir le sectionneur de terre et mesurer la résistance de dispersion (méthode des piquets ou boucle). Exigé : < 100 Ω ; au-delà de 30 Ω, la configuration des différentiels du 4.2.4.3 b (10e alinéa) s'applique.", { champ: "terreR", unite: "Ω", seuil: "< 100" });
  mesure("m-isolement", "5.1.5.2", 5, "Mesure d'isolement de chaque circuit", "Appareils d'utilisation déconnectés, mesurer sous 500 V CC l'isolement entre conducteurs actifs et entre actifs et terre, circuit par circuit (seuil du tableau 6.1).", { champ: "isolement", unite: "MΩ", seuil: "≥ 0,5" });
  mesure("m-continuite", "5.4.3.5", 5, "Continuité des conducteurs de protection et des liaisons équipotentielles", "Vérifier à l'ohmmètre la continuité du PE entre la borne principale de terre et chaque socle, point lumineux de classe I et appareil fixe, ainsi que des liaisons équipotentielles.", { champ: "continuite", unite: "", seuil: "continuité assurée" });
  mesure("m-ddr-essai", "5.3.5.3", 5, "Essai de chaque différentiel", "Appuyer sur le bouton d'essai de chaque différentiel (accessible sans moyens spéciaux) et vérifier la coupure effective ; idéalement, mesurer le courant et le temps de déclenchement au testeur.", { champ: "diffs", unite: "", seuil: "coupure effective" }, ctx => ctx.inst.devices.some(isDiff));

  visuel("v-materiel-sur", "1.4.2.1", 1, "Matériel sûr et conforme", "Le matériel est conforme (marquage CE, normes NBN) et adapté à sa destination ; réparations et adjonctions réalisées avec du matériel sûr (1.4.1.3, 1.4.1.4, 1.4.2.2, 5.1.3.1, 5.3.4.1). Partie ancienne : voir 8.2.1 §1 / 8.2.2 §1.");
  visuel("v-documents", "3.1.2.1", 3, "Schémas et plans disponibles sur place", "Unifilaire et plans de position actualisés, signés après contrôle et tenus sur place à disposition (3.1.2.1 d) ; toute modification reportée sur le plan de position.");
  visuel("v-partie-ancienne", "3.1.2.1", 3, "Mention « partie ancienne » sur l'unifilaire", "Les parties réalisées avant le 1/10/1981 portent la mention « partie ancienne » sur l'unifilaire.", ctx => ctx.inst.tableaux.some(t => t.regime === "ancien") || ctx.inst.circuits.some(c => c.regime === "ancien") || ctx.inst.devices.some(d => d.regime === "ancien"));
  visuel("v-rep-circuits", "3.1.3.1", 3, "Étiquetage des circuits au tableau", "Chaque dispositif de protection, commande et sectionnement porte un repère clair, visible et indélébile correspondant à l'unifilaire ; les circuits raccordés en amont de l'interrupteur général sont repérés comme tels.");
  visuel("v-rep-materiel", "3.1.3.2", 3, "Repérage des machines et appareils fixes", "Les machines et appareils fixes sont repérés de façon individuelle et indélébile, sauf confusion impossible (3.1.3.2, 5.1.6.1).");
  visuel("v-tension-tableau", "3.1.3.3", 3, "Tension d'alimentation indiquée sur chaque tableau", "Chaque tableau porte son repère et l'indication apparente de sa tension d'alimentation (ex. « 2×230 V »).");
  visuel("v-division", "3.2.4.1", 3, "Division en circuits indépendants", "Aucun circuit ne peut être alimenté involontairement par un autre circuit (pas de neutre commun entre circuits, pas de retour par un autre départ).");
  visuel("v-independance", "3.3.1", 3, "Indépendance vis-à-vis des autres installations", "Pas d'influence dangereuse entre l'installation électrique et les autres (gaz, eau, chauffage, télécom).");
  visuel("v-separation-tensions", "3.3.2", 3, "Séparation des circuits de tensions différentes", "Les matériels de tensions ou de natures de courant différentes (TBT, sonnette, PV en continu…) groupés en un même lieu sont séparés et repérés.");
  visuel("v-telecom", "4.5.4", 4, "Conducteurs d'énergie et de télécommunication", "Pas de conducteurs d'énergie et de télécommunication côte à côte sans écran, sauf s'il s'agit de câbles (4.5.4, 3.3.3).");
  visuel("v-enveloppes", "4.2.2.1", 4, "Protection contre les contacts directs", "Aucune partie active accessible : tableaux fermés avec caches, boîtes fermées, enveloppes au moins IPXX-B (4.2.2.3 a.2), ouverture uniquement avec outil.");
  visuel("v-obturateurs", "5.3.5.2", 5, "Socles de prise à obturateurs (IPXX-D)", "Socles ≤ 16 A / 250 V au moins IPXX-D (obturateurs), conformes à la NBN C 61-112-1, logés dans des boîtes ; lieux destinés aux enfants : contacts protégés par écran (4.2.2.3 b). Socles anciens : 8.2.1 §6 / 8.2.2 §6.");
  visuel("v-bruleur", "4.2.2.5", 4, "Allumage haute tension de brûleur", "Allumeur de brûleur (mazout ≤ 100 VA, gaz < 50 VA) protégé par obstacle démontable seulement à l'outil, degré IPXX-B.", ctx => ctx.inst.points.some(p => /chaudi|brul/.test(norm(p.kind) + " " + norm(p.nom))) || ctx.inst.circuits.some(c => /chaudi|brul/.test(norm(c.nom))));
  visuel("v-tbts", "4.2.5.3", 4, "Circuits en très basse tension (TBTS/TBTP)", "Source de sécurité (transformateur de sécurité), séparation des autres circuits (10 mm ou isolation supplémentaire), socles TBTS sans contact de terre et non compatibles avec les fiches BT (4.2.2.2, 4.2.3.3 a, 4.2.5).");
  visuel("v-classe0", "4.2.4.3", 4, "Pas de matériel de classe 0/0I ; masses de classe I reliées au PE", "Aucun appareil de classe 0 ou 0I ; toutes les masses de classe I (luminaires métalliques, appareils fixes) raccordées au conducteur de protection.");
  visuel("v-ddr-emplacement", "4.2.4.3", 4, "Emplacement du différentiel général", "Le différentiel ≤ 300 mA est à l'origine de l'installation et assure le sectionnement ; s'il est placé dans le tableau principal, la canalisation d'alimentation de ce tableau est de classe II ou équivalente.");
  visuel("v-equipot-principale", "4.2.3.4", 4, "Liaison équipotentielle principale", "Conduites principales métalliques d'eau, de gaz, de chauffage central et éléments métalliques de la structure reliés à la borne principale de terre ; conducteur vert-jaune ≥ 6 mm² Cu (5.4.4.1). Partie ancienne : 8.2.1 §13.");
  visuel("v-equipot-supp", "5.4.4.2", 5, "Liaisons équipotentielles supplémentaires", "Là où elles sont imposées (salle de bain, 7.1) : conducteurs vert-jaune ≥ 2,5 mm² protégés mécaniquement ou 4 mm² sinon.", ctx => hasLoc(ctx, ["sdb", "douche"]));
  visuel("v-neutre-terre", "4.2.3.4", 4, "Neutre non relié à la terre en aval des différentiels", "Aucune liaison neutre–terre en aval d'un différentiel ; masses protégées par un même différentiel reliées à la même prise de terre (4.2.3.4 c.3, 5.3.5.3 g).");
  visuel("v-temperatures", "4.3.2.1", 4, "Températures des surfaces accessibles", "Surfaces accessibles sous les limites du tableau 4.5 (organes de commande 55/65 °C…) ; parties chaudes protégées par éloignement ou écran (4.3.2.3) ; 60 °C max pour le chauffage dans les lieux pour petits enfants (4.3.2.2).");
  visuel("v-combustibles", "4.3.3.5", 4, "Matériel sur matériaux combustibles", "Matériel sur support combustible pourvu d'une enveloppe non combustible ou séparé ; dissipation de la chaleur non gênée ; raccordements soignés (5.1.1.2).");
  visuel("v-feu-cables", "5.2.7", 5, "Comportement au feu des canalisations", "Câbles posés séparément au moins F1/Eca ; en faisceau au moins F2/Cca, notamment dans les vides de construction et plinthes combustibles (4.3.3.4, 4.3.3.5 b, 5.2.7.2-5.2.7.3) ; conduits et goulottes non propagateurs de la flamme ou encastrés sous 3 cm (5.2.7.4). Partie ancienne : 8.2.1 §5 / 8.2.2 §5.");
  visuel("v-accessibilite", "5.1.5.1", 5, "Accessibilité du matériel et des tableaux", "Tableaux et appareils faciles d'accès sans moyens spéciaux, manœuvre, surveillance et entretien aisés (5.1.5.1, 5.3.5.1 c).");
  visuel("v-couleurs", "5.1.6.2", 5, "Code de couleurs des conducteurs", "Vert-jaune uniquement pour PE, équipotentialité ou PEN, sur toute la longueur ; bleu réservé au neutre ; pas de vert ou de jaune pour un conducteur actif (sauf commande < 1,5 mm²) (5.1.6.2, 5.4.3.3). Partie ancienne : 8.2.1 §10.");
  visuel("v-influences", "5.1.4", 5, "Choix du matériel selon les influences externes", "Matériel et canalisations adaptés aux influences externes du lieu (température AA, eau AD, poussières AE, chocs AG, faune AL, UV AN…) ou pourvus d'une protection complémentaire (5.1.4, 5.2.3, 5.3.2).");
  visuel("v-pose-groupee", "5.2.1.3", 5, "Conducteurs d'un même circuit groupés", "Les conducteurs d'un même circuit, y compris le PE, sont posés à proximité immédiate les uns des autres ; câbles multipolaires à tensions différentes isolés pour la tension la plus élevée.");
  visuel("v-isolation", "5.2.1.4", 5, "Conducteurs actifs isolés", "Tous les conducteurs actifs des lieux ordinaires sont isolés de façon sûre et durable ; aucune connexion nue accessible.");
  visuel("v-traversees", "5.2.1.5", 5, "Résistance mécanique et traversées", "Canalisations exposées protégées ; traversées de planchers protégées (conduit dépassant de 10 cm au moins) ; traversées entre locaux d'hygrométrie différente inclinées vers le local humide.");
  visuel("v-chute-tension", "5.2.5", 5, "Chute de tension", "Chutes de tension limitées selon les règles de l'art, en particulier pour les circuits longs (annexes, extérieur, borne).");
  visuel("v-connexions", "5.2.6.1", 5, "Connexions dans des boîtes adaptées", "Jonctions et dérivations uniquement dans tableaux, boîtes ou bornes d'appareils ; boîtes non propagatrices de la flamme ; aucune connexion dans les conduits (5.2.9.3 f) ; raccords en T et L interdits dans les boîtes encastrées.");
  visuel("v-connexions-appareils", "5.2.6.2", 5, "Raccordement des appareils", "Connexions des appareils sans effort de traction ni torsion ; canalisations protégées à l'entrée ; canalisations souples avec le nombre de conducteurs requis, PE compris.");
  visuel("v-voisinage", "5.2.8", 5, "Voisinage d'autres canalisations", "Distance suffisante avec les canalisations non électriques ; pas de câble dans les cheminées ni gaines de ventilation ; pas sous des conduites sujettes à condensation sans protection.");
  visuel("v-conduits", "5.2.9.3", 5, "Pose sous conduits", "Conduits immobilisés, rayons de courbure respectés, pas de conduits thermoplastiques au-delà de 60 °C, pas de conduits combustibles sauf encastrés sous 3 cm ; conducteurs retirables.", ctx => !ctx.inst.circuits.length || anyPose(ctx, ["conduit", ""]));
  visuel("v-plinthes", "5.2.9.4", 5, "Pose sous moulures et plinthes", "Moulures/plinthes de résistance suffisante, avec couvercle ; un seul conducteur par rainure en bois (sauf même circuit) ; conducteurs conformes au 5.2.7.3 si matériau combustible.", ctx => anyPose(ctx, ["plinthe"]));
  visuel("v-encastrement", "5.2.9.10", 5, "Pose encastrée sans conduit", "Uniquement des câbles ; tracés horizontaux à 25–35 cm du plafond, du sol ou du linteau, verticaux près des angles ou à 10–20 cm des huisseries ; enduit ≥ 0,4 cm ; noyés dans le béton sous 3 cm.", ctx => !ctx.inst.circuits.length || anyPose(ctx, ["encastre", ""]));
  visuel("v-souterrain", "5.2.9.2", 5, "Canalisations souterraines", "Câbles enfouis à 0,60 m au moins (sinon fourreau continu), armés, à gaine renforcée avec couverture, ou en fourreau ; traversées de murs obturées ; 0,50 m des câbles de télécommunication.", ctx => anyPose(ctx, ["enterre"]) || hasLoc(ctx, ["exterieur", "jardin"]));
  visuel("v-chauffage-sol", "5.2.9.13", 5, "Canalisations et panneaux chauffants", "Recouvrement garantissant la protection mécanique ; pas de panneaux dans les faux plafonds des lieux humides ni dans les revêtements de surface.", ctx => ctx.inst.circuits.some(c => T(ctx).info(c).chauffageNoye));
  visuel("v-sectionnement", "5.3.3.1", 5, "Dispositifs de sectionnement", "Dispositifs de sectionnement coupant tous les conducteurs actifs, ne pouvant se refermer intempestivement ; le différentiel de tête assure le sectionnement (4.2.4.3 b, 5.3.3.1 a.3). Partie ancienne : 8.2.1 §2 / 8.2.2 §2.");
  visuel("v-decouplage", "5.3.3.1", 5, "Découplage des sources autonomes", "Source autonome en parallèle avec le réseau (PV, batterie, groupe) : coupure de sécurité verrouillable accessible au GRD ou, ≤ 30 kVA, sectionnement automatique à deux éléments en série, coupure galvanique < 5 s (5.3.3.1 a.4).", hasProd);
  visuel("v-commande", "5.3.3.2", 5, "Dispositifs de commande", "Chaque appareil d'utilisation possède un dispositif de commande ; aucun dispositif de commande unipolaire sur le conducteur neutre ; interrupteurs sous enveloppe ou en tableau (5.3.5.4).");
  visuel("v-refermeture", "5.3.3.5", 5, "Dispositif à refermeture automatique", "Uniquement couplé à un différentiel, neutralisable, signalisation d'état, 3 tentatives maximum, pas sur les différentiels des salles de bain et appareils de lavage ; étiquette d'avertissement au tableau.", ctx => ctx.inst.devices.some(d => /refermeture|rearm|autoreclose|auto-?reclos/.test(norm(d.label) + " " + norm(d.ref))));
  visuel("v-eclairage", "5.3.4.2", 5, "Appareils d'éclairage", "Luminaires fixés solidement, douilles et pavillons adaptés, appareils extérieurs adaptés aux influences externes.");
  visuel("v-chauffage", "5.3.4.3", 5, "Appareils de chauffage fixes", "Flux de chaleur dégagé comme prévu ; pas d'éléments incandescents nus près de matières inflammables.", ctx => ((ctx.inst.raccord || {}).consommateurs || []).includes("chauffage") || ctx.inst.points.some(p => cls(p).appl === "chauffage"));
  visuel("v-tableau", "5.3.5.1", 5, "Construction et montage des tableaux", "Tableaux de classe I ou II, avec paroi arrière inamovible et porte, en matière incombustible et non hygroscopique, non montés directement sur support combustible.");
  visuel("v-tarifs", "5.3.5.1", 5, "Séparation des circuits à tarifs différents", "Circuits à tarif différent (exclusif nuit) sur panneaux distincts écartés de 10 cm au moins ou dans un tableau distinct, sauf autorisation du GRD.", ctx => /exclusif/.test(norm((((ctx.inst.raccord || {}).compteur) || {}).tarif)));
  visuel("v-ddr-mise-en-oeuvre", "5.3.5.3", 5, "Mise en œuvre des différentiels", "Bouton d'essai accessible sans danger, différentiels en lieu sec, à sécurité positive (5.3.5.3 h), aucun pontage entre bornes d'entrée et de sortie (5.3.5.3 j), PE hors du tore.", ctx => ctx.inst.devices.some(isDiff));
  visuel("v-marquages-3000", "5.3.5.5", 5, "Marquages 3000 A, classe 3 et 22,5 kA²s", "Disjoncteurs marqués « 3000 » encadré ; disjoncteurs de première ligne classe de limitation d'énergie 3 ; différentiels sans protection de surintensité marqués « 3000 A, 22,5 kA²s » ; liaison différentiel–disjoncteurs aval rigide ou souple avec embouts sertis ; fusibles ininterchangeables. Partie ancienne : 8.2.1 §2-3 / 8.2.2 §2-3.");
  visuel("v-branchement", "5.3.6.3", 5, "Séparation au niveau du branchement", "Séparation (≥ 6 mm d'air ou manchons isolants) entre conduits non isolants du branchement et ceux de l'installation ou les éléments conducteurs de la construction ; parties actives à ≥ 30 mm des parois métalliques.");
  visuel("v-prise-terre", "5.4.2.1", 5, "Constitution de la prise de terre", "Boucle de terre Cu ≥ 35 mm² à fond de fouille, extrémités visitables ; prises complémentaires : conducteur horizontal ≥ 15 m à 0,80 m, piquets ≥ 1,50 m sous −0,60 m ; matériaux résistant à la corrosion (5.4.2.3).");
  visuel("v-conducteur-terre", "5.4.2.2", 5, "Section du conducteur de terre", "Conducteur de terre ≥ 16 mm² Cu protégé contre la corrosion ou ≥ 25 mm² Cu sinon ; pas d'aluminium enterré. Partie ancienne : 8.2.1 §11 (6 mm²).");
  visuel("v-sectionneur-terre", "5.4.3.5", 5, "Sectionneur de terre", "Sectionneur de terre présent, démontable uniquement à l'outil ; aucun appareil de coupure dans le circuit de protection.");
  visuel("v-pe", "5.4.3.1", 5, "Conducteurs de protection", "PE en cuivre, autant que possible isolé, de section conforme au tableau 5.10 (≥ 2,5 mm² protégé / 4 mm² non protégé s'il est hors canalisation), protégé contre les détériorations, connexions sûres (5.4.3.2, 5.4.3.4).");

  /* ======================= Matrice de couverture (parties 1 à 5) ======================= */
  const A = (a, t, p, s, r) => Elec.article(a, t, p, s, r || []);
  // Partie 1
  A("1.1", "Introduction", 1, "info"); A("1.2.1", "Domaine d'application — régime général", 1, "info"); A("1.2.2", "Domaine d'application — exceptions", 1, "info");
  A("1.3", "Objectif", 1, "info"); A("1.4.1.1", "Tension nominale", 1, "info"); A("1.4.1.2", "Règles de l'art — conformité aux normes", 1, "info");
  A("1.4.1.3", "Réalisation et entretien", 1, "visuel", ["v-materiel-sur"]); A("1.4.1.4", "Réparations, adjonctions et modifications (installations)", 1, "visuel", ["v-materiel-sur"]);
  A("1.4.2.1", "Le matériel électrique sûr", 1, "visuel", ["v-materiel-sur"]); A("1.4.2.2", "Réparations, adjonctions et modifications (matériel)", 1, "visuel", ["v-materiel-sur"]);
  A("1.4.2.3", "Respect des normes", 1, "visuel", ["v-materiel-sur"]); A("1.5", "Limites des installations", 1, "info");
  // Partie 2 : définitions
  [["2.1", "Introduction"], ["2.2.1.1", "Termes généraux"], ["2.2.1.2", "Schémas des installations électriques (TN, TT, IT)"], ["2.2.2", "Grandeurs et unités"], ["2.2.3", "Installations diverses"],
   ["2.3.1", "Tensions — termes généraux"], ["2.3.2", "Domaines de tensions en courant alternatif"], ["2.3.3", "Domaines de tensions en courant continu"],
   ["2.4.1", "Protection contre les chocs — termes généraux"], ["2.4.2", "Isolations"], ["2.4.3", "Classification des matériels (classes 0, I, II, III)"], ["2.5", "Mises à la terre"],
   ["2.6.1", "Circuits — termes généraux"], ["2.6.2", "Courants"], ["2.6.3", "Transformateurs et convertisseurs"], ["2.6.4", "Caractéristiques des dispositifs de protection (sensibilités)"],
   ["2.7.1", "Canalisations — termes généraux"], ["2.7.2", "Modes de pose"], ["2.8.1", "Matériel — termes généraux"], ["2.8.2", "Possibilités de déplacement"], ["2.9", "Sectionnement et commande"],
   ["2.10.1", "Influences externes — généralités"], ["2.10.2", "Température ambiante (AA)"], ["2.10.3", "Présence d'eau (AD)"], ["2.10.4", "Corps solides étrangers (AE)"], ["2.10.5", "Substances corrosives ou polluantes (AF)"],
   ["2.10.6", "Chocs (AG)"], ["2.10.7", "Vibrations (AH)"], ["2.10.8", "Flore, moisissures (AK) et faune (AL)"], ["2.10.9", "Influences électromagnétiques (AM)"], ["2.10.10", "Rayonnements solaires (AN)"],
   ["2.10.11", "Compétence des personnes (BA)"], ["2.10.12", "État du corps humain (BB)"], ["2.10.13", "Contact avec le potentiel de terre (BC)"], ["2.10.14", "Évacuation en cas d'urgence (BD)"],
   ["2.10.15", "Matières traitées ou entreposées (BE)"], ["2.10.16", "Matériaux de construction (CA)"], ["2.10.17", "Structure des bâtiments (CB)"],
   ["2.11.1", "Travaux aux installations électriques"], ["2.11.2", "Vérification des installations électriques"], ["2.12", "Schémas, plans et documents (définitions)"], ["2.13", "Symboles graphiques (tableau 2.23, repris par symbols.js)"]
  ].forEach(([a, t]) => A(a, t, 2, "info"));
  // Partie 3
  A("3.1.1", "Détermination des caractéristiques de l'installation", 3, "info");
  A("3.1.2", "Schémas, plans et documents : numéro, version et date", 3, "auto", ["p3-schema-version"]);
  A("3.1.2.1", "Schémas et plans — prescriptions générales (domestique)", 3, "auto", ["p3-schema-adresse", "p3-schema-responsable", "p3-circuit-lettre", "p3-point-ordre", "p3-alim-caract", "v-documents", "v-partie-ancienne"]);
  A("3.1.2.2", "Contenu des schémas unifilaires", 3, "auto", ["p3-unif-cable", "p3-unif-pose", "p3-unif-prot", "p3-unif-prot-type", "p3-unif-sources"]);
  A("3.1.2.3", "Contenu des plans de position", 3, "auto", ["p3-plan-position"]);
  A("3.1.2.4", "Plans et rapports de zonage", 3, "na");
  A("3.1.3.1", "Repérage des circuits", 3, "auto", ["p3-rep-device", "v-rep-circuits"]);
  A("3.1.3.2", "Repérage du matériel électrique", 3, "visuel", ["v-rep-materiel"]);
  A("3.1.3.3", "Repérage des tableaux", 3, "auto", ["p3-rep-tableau", "v-tension-tableau"]);
  A("3.2.1", "Puissance d'alimentation", 3, "info");
  A("3.2.2.1", "Schémas mis à la terre en courant alternatif", 3, "auto", ["p3-alim-caract", "p4-tnc-interdit"]);
  A("3.2.2.2", "Schémas mis à la terre en courant continu", 3, "na");
  A("3.2.3", "Alimentation (nature, tension, Icc présumé)", 3, "auto", ["p3-alim-caract"]);
  A("3.2.4.1", "Division des installations — objet", 3, "visuel", ["v-division"]);
  A("3.2.4.2", "Absence de séparation électrique", 3, "info");
  A("3.3.1", "Indépendance vis-à-vis des autres installations", 3, "visuel", ["v-independance"]);
  A("3.3.2", "Indépendance des parties de l'installation", 3, "visuel", ["v-separation-tensions"]);
  A("3.3.3", "Télécommunication, commande, signalisation", 3, "visuel", ["v-telecom"]);
  A("3.4", "Installations de sécurité", 3, "na"); A("3.5", "Installations critiques", 3, "na");
  // Partie 4
  A("4.1", "Introduction", 4, "info"); A("4.2.1.1", "Courant de choc", 4, "info"); A("4.2.1.2", "Domaines de tension autorisés", 4, "info");
  A("4.2.2.1", "Contact direct — basse tension (enveloppes, isolation, obstacles)", 4, "visuel", ["v-enveloppes"]);
  A("4.2.2.2", "Contact direct — TBT et TBTS", 4, "visuel", ["v-tbts"]);
  A("4.2.2.3", "Contact direct — lieux ordinaires", 4, "visuel", ["v-enveloppes", "v-obturateurs"]);
  A("4.2.2.4", "Contact direct — lieux du service électrique", 4, "na");
  A("4.2.2.5", "Contact direct — cas spéciaux (chauffage noyé TBTS, allumage brûleur…)", 4, "visuel", ["v-bruleur", "v-tbts"]);
  A("4.2.3.1", "Contact indirect — principes", 4, "info");
  A("4.2.3.2", "Installation de mise à la terre (R < 100 Ω)", 4, "auto", ["p4-terre-r", "m-terre", "v-equipot-principale"]);
  A("4.2.3.3", "Protection passive sans coupure automatique", 4, "visuel", ["v-tbts"]);
  A("4.2.3.4", "Protection active avec coupure automatique (TN, TT, IT)", 4, "auto", ["p4-tnc-interdit", "p4-ddr-origine", "p5-pe-canalisation", "v-equipot-principale", "v-neutre-terre"]);
  A("4.2.4.1", "Utilisation des mesures — domaine d'application", 4, "info"); A("4.2.4.2", "Utilisation des mesures — influences externes", 4, "info");
  A("4.2.4.3", "Contact indirect dans les installations domestiques", 4, "auto", ["p4-ddr-origine", "p4-ddr30-prises-eclairage", "p4-ddr30-sdb-lavage", "p4-ddr30-max8", "p4-r30-deux-ddr", "p4-r30-16socles", "p4-r30-100ma", "p4-chauffage-noye", "v-classe0", "v-ddr-emplacement"]);
  A("4.2.4.4", "Contact indirect dans les installations non domestiques", 4, "na"); A("4.2.4.5", "Propagation de potentiel depuis la haute tension", 4, "na");
  A("4.2.5.1", "Alimentation en TBT", 4, "visuel", ["v-tbts"]); A("4.2.5.2", "TBT fonctionnelle (TBTF)", 4, "visuel", ["v-tbts"]);
  A("4.2.5.3", "TBTS et TBTP", 4, "visuel", ["v-tbts"]); A("4.2.5.4", "Compléments TBTP", 4, "visuel", ["v-tbts"]); A("4.2.5.5", "Compléments TBTS", 4, "visuel", ["v-tbts"]);
  A("4.3.1.1", "Effets thermiques — principes", 4, "info"); A("4.3.1.2", "Effets thermiques — définitions", 4, "info"); A("4.3.1.3", "Effets thermiques — influences externes", 4, "info");
  A("4.3.2.1", "Températures du matériel accessible (tableau 4.5)", 4, "visuel", ["v-temperatures"]);
  A("4.3.2.2", "Influence externe BA2", 4, "visuel", ["v-temperatures"]); A("4.3.2.3", "Installation du matériel chaud", 4, "visuel", ["v-temperatures"]);
  A("4.3.3.1", "Incendie — généralités", 4, "info"); A("4.3.3.2", "Incendie — définitions", 4, "info"); A("4.3.3.3", "Classification du danger d'incendie", 4, "info");
  A("4.3.3.4", "Classification des conducteurs et câbles (F1, F2, Euroclasses)", 4, "visuel", ["v-feu-cables"]);
  A("4.3.3.5", "Mesures générales contre l'incendie", 4, "auto", ["p4-tnc-interdit", "v-combustibles", "v-feu-cables"]);
  A("4.3.3.6", "Lieux à danger d'incendie accru (BE2, BE3)", 4, "na"); A("4.3.3.7", "Mesures particulières (fumées, lieux du tableau 4.10)", 4, "na");
  A("4.3.4", "Atmosphères explosives (renvoi 7.102)", 4, "na");
  A("4.4.1.1", "Surintensités — principe", 4, "info"); A("4.4.1.2", "Dispositif de protection commun", 4, "info");
  A("4.4.1.3", "Dispositifs en série (filiation)", 4, "auto", ["p4-pdc"]);
  A("4.4.1.4", "Courant admissible — tableau 4.11", 4, "auto", ["p4-calibre-section"]);
  A("4.4.1.5", "Branchements des utilisateurs de réseau", 4, "info");
  A("4.4.2.1", "Protection contre les courts-circuits (pouvoir de coupure)", 4, "auto", ["p4-pdc", "p5-icc-3000"]);
  A("4.4.2.2", "Emplacement des dispositifs de protection", 4, "auto", ["p4-circuit-protege"]);
  A("4.4.3.1", "Surcharges — principe", 4, "auto", ["p4-circuit-protege", "p4-calibre-section"]);
  A("4.4.3.2", "Dispositif de protection contre les surcharges (IB ≤ In ≤ Iz)", 4, "auto", ["p4-ib-in", "p4-calibre-section"]);
  A("4.4.3.3", "Surcharges — dispenses", 4, "info"); A("4.4.3.4", "Canalisations en parallèle", 4, "info");
  A("4.4.4.1", "Coupure du conducteur affecté", 4, "auto", ["p4-detect-2-conducteurs"]);
  A("4.4.4.2", "Circuits monophasés ou biphasés (domestique)", 4, "auto", ["p4-detect-2-conducteurs"]);
  A("4.4.4.3", "Triphasé sans neutre distribué", 4, "auto", ["p5-sect-omnipolaire"]);
  A("4.4.4.4", "Triphasé avec neutre distribué — protection du N", 4, "info");
  A("4.4.4.5", "Schéma IT à neutre distribué", 4, "na"); A("4.4.4.6", "Conducteur PEN", 4, "auto", ["p4-tnc-interdit"]);
  A("4.4.4.7", "Ordre de coupure du neutre", 4, "info"); A("4.4.4.8", "Harmoniques sur le neutre", 4, "info"); A("4.4.4.9", "Conducteur M", 4, "na");
  A("4.5.1", "Surtensions — principe", 4, "auto", ["p4-surtension"]); A("4.5.2", "Précautions d'installation", 4, "info");
  A("4.5.3", "Limiteurs de surtension en IT", 4, "na"); A("4.5.4", "Conduits communs énergie / télécommunication", 4, "visuel", ["v-telecom"]);
  A("4.6.1", "Baisse de tension", 4, "info"); A("4.6.2", "Effets biologiques des champs", 4, "info"); A("4.6.3", "Risques de contamination", 4, "na"); A("4.6.4", "Risques dus aux mouvements", 4, "info");
  // Partie 5
  A("5.1.1.1", "Objectifs de sécurité", 5, "info"); A("5.1.1.2", "Mesures préventives contre l'incendie", 5, "visuel", ["v-combustibles"]);
  A("5.1.2", "Domaine d'application", 5, "info"); A("5.1.3.1", "Conformité aux normes", 5, "visuel", ["v-materiel-sur"]); A("5.1.3.2", "Exception (appareils HT alimentés en BT)", 5, "na");
  A("5.1.3.3", "Conformité des différentiels", 5, "visuel", ["v-marquages-3000"]);
  A("5.1.4", "Choix selon les influences externes", 5, "auto", ["p5-ip-ad", "v-influences"]);
  A("5.1.5.1", "Accessibilité des machines et appareils", 5, "visuel", ["v-accessibilite"]);
  A("5.1.5.2", "Canalisations mesurables (isolement)", 5, "mesure", ["m-isolement", "p5-isolement"]);
  A("5.1.6.1", "Repérage du matériel", 5, "auto", ["p3-rep-device", "v-rep-materiel"]); A("5.1.6.2", "Code de couleurs des conducteurs", 5, "visuel", ["v-couleurs"]);
  A("5.2.1.1", "Code d'identification des canalisations", 5, "info");
  A("5.2.1.2", "Choix des canalisations (section minimale, circuits dédiés)", 5, "auto", ["p5-section-min", "p5-circuit-dedie", "p5-dedie-manquant"]);
  A("5.2.1.3", "Pose des conducteurs", 5, "visuel", ["v-pose-groupee"]); A("5.2.1.4", "Isolation des conducteurs", 5, "visuel", ["v-isolation"]);
  A("5.2.1.5", "Résistance mécanique — traversées", 5, "visuel", ["v-traversees"]);
  A("5.2.2.1", "Modes de pose — basse tension", 5, "auto", ["p3-unif-pose"]); A("5.2.2.2", "Modes de pose — TBT", 5, "info"); A("5.2.2.3", "Modes de pose — TBTS", 5, "info"); A("5.2.2.4", "Modes de pose complémentaires", 5, "info");
  A("5.2.3.1", "Canalisations — température ambiante (AA)", 5, "visuel", ["v-influences"]); A("5.2.3.2", "Canalisations — présence d'eau (AD)", 5, "visuel", ["v-influences"]);
  A("5.2.3.3", "Canalisations — corrosion (AF)", 5, "visuel", ["v-influences"]); A("5.2.3.4", "Canalisations — chocs (AG)", 5, "visuel", ["v-influences", "v-traversees"]);
  A("5.2.3.5", "Canalisations — vibrations (AH)", 5, "na"); A("5.2.3.6", "Canalisations — flore et faune (AK, AL)", 5, "visuel", ["v-influences"]);
  A("5.2.3.7", "Canalisations — AM et AN", 5, "visuel", ["v-influences"]); A("5.2.3.8", "Canalisations — BB et BC", 5, "info"); A("5.2.3.9", "Canalisations — BE, CA, CB", 5, "visuel", ["v-feu-cables"]);
  A("5.2.4.1", "Courants admissibles — généralités", 5, "auto", ["p4-calibre-section"]); A("5.2.4.2", "Courants admissibles — domaine d'application", 5, "info");
  A("5.2.4.3", "Conducteurs nus (jeux de barres)", 5, "na");
  A("5.2.5", "Chute de tension", 5, "visuel", ["v-chute-tension"]);
  A("5.2.6.1", "Connexions — généralités", 5, "visuel", ["v-connexions"]); A("5.2.6.2", "Connexion des appareils", 5, "visuel", ["v-connexions-appareils"]);
  A("5.2.7.1", "Propagation du feu — généralités", 5, "info"); A("5.2.7.2", "Câbles installés séparément (F1)", 5, "visuel", ["v-feu-cables"]);
  A("5.2.7.3", "Câbles en faisceaux ou en nappe (F2)", 5, "visuel", ["v-feu-cables"]); A("5.2.7.4", "Conduits, goulottes, chemins de câbles", 5, "visuel", ["v-feu-cables"]);
  A("5.2.8", "Voisinage avec d'autres canalisations", 5, "visuel", ["v-voisinage"]);
  A("5.2.9.1", "Lignes aériennes (Livre 3)", 5, "na");
  A("5.2.9.2", "Canalisations souterraines", 5, "auto", ["p5-souterrain", "v-souterrain"]);
  A("5.2.9.3", "Pose sous conduits", 5, "visuel", ["v-conduits"]); A("5.2.9.4", "Moulures, plinthes et chambranles", 5, "visuel", ["v-plinthes"]);
  A("5.2.9.5", "Pose à l'air libre et en apparent (câbles seulement)", 5, "auto", ["p5-pose-conducteurs"]);
  A("5.2.9.6", "Goulottes et gouttières", 5, "auto", ["p5-pose-conducteurs"]); A("5.2.9.7", "Gaines", 5, "info"); A("5.2.9.8", "Caniveaux et gaines de sol", 5, "info");
  A("5.2.9.9", "Vides de construction", 5, "auto", ["p5-pose-conducteurs", "v-feu-cables"]);
  A("5.2.9.10", "Pose encastrée sans conduit", 5, "auto", ["p5-pose-conducteurs", "v-encastrement"]);
  A("5.2.9.11", "Canalisations préfabriquées", 5, "na"); A("5.2.9.12", "Fils parallèles sur isolateurs", 5, "na");
  A("5.2.9.13", "Canalisations et panneaux chauffants", 5, "auto", ["p4-chauffage-noye", "v-chauffage-sol"]);
  A("5.2.9.14", "Installations extérieures (règles de l'art)", 5, "visuel", ["v-souterrain", "v-influences"]); A("5.2.9.15", "Installations en TBT", 5, "visuel", ["v-tbts"]);
  A("5.3.1", "Appareillage — généralités", 5, "info");
  A("5.3.2.1", "Appareils — température ambiante (AA)", 5, "visuel", ["v-influences"]); A("5.3.2.2", "Appareils — présence d'eau (tableau 5.4)", 5, "auto", ["p5-ip-ad"]);
  A("5.3.2.3", "Appareils — corps solides (AE)", 5, "visuel", ["v-influences"]); A("5.3.2.4", "Appareils — corrosion (AF)", 5, "visuel", ["v-influences"]);
  A("5.3.2.5", "Appareils — chocs (AG)", 5, "visuel", ["v-influences"]); A("5.3.2.6", "Appareils — vibrations (AH)", 5, "na");
  A("5.3.2.7", "Appareils — flore et faune", 5, "visuel", ["v-influences"]); A("5.3.2.8", "Appareils — AM et AN", 5, "visuel", ["v-influences"]);
  A("5.3.2.9", "Appareils — compétence des personnes (BA)", 5, "info"); A("5.3.2.10", "Appareils — état du corps (BB, renvoi 7.1)", 5, "info");
  A("5.3.2.11", "Appareils — contact avec la terre (BC)", 5, "info"); A("5.3.2.12", "Appareils — matières entreposées (BE)", 5, "na");
  A("5.3.2.13", "Appareils — matériaux de construction (CA)", 5, "info"); A("5.3.2.14", "Appareils — structure des bâtiments (CB)", 5, "info");
  A("5.3.3.1", "Coupure de sécurité : sectionnement, entretien, urgence", 5, "auto", ["p5-sect-omnipolaire", "v-sectionnement", "v-decouplage"]);
  A("5.3.3.2", "Commande fonctionnelle", 5, "visuel", ["v-commande"]); A("5.3.3.3", "Fonctions simultanées", 5, "info");
  A("5.3.3.4", "Socles de prise ≥ 32 A / IPXX-B", 5, "visuel", ["v-obturateurs"]); A("5.3.3.5", "Dispositifs à refermeture automatique", 5, "visuel", ["v-refermeture"]);
  A("5.3.4.1", "Appareils électrodomestiques", 5, "visuel", ["v-materiel-sur"]); A("5.3.4.2", "Appareils d'éclairage", 5, "visuel", ["v-eclairage"]);
  A("5.3.4.3", "Appareils de chauffage", 5, "visuel", ["v-chauffage"]); A("5.3.4.4", "Appareils de cuisson et fours (BE3)", 5, "na");
  A("5.3.4.5", "Jouets électriques", 5, "na"); A("5.3.4.6", "Dispositifs enrouleurs", 5, "na"); A("5.3.4.7", "Prolongateurs", 5, "na"); A("5.3.4.8", "Outils portatifs à moteur", 5, "na");
  A("5.3.5.1", "Tableaux de répartition et de manœuvre", 5, "auto", ["p5-is-general", "v-tableau", "v-tarifs", "v-accessibilite"]);
  A("5.3.5.2", "Socles de prise de courant et éclairage", 5, "auto", ["p5-socles-max8", "p5-eclairage-2circuits", "p5-socle-terre", "v-obturateurs"]);
  A("5.3.5.3", "Dispositifs différentiels", 5, "auto", ["p5-ddr-typeA", "p5-ddr-tete-40a", "p5-ddr-poles", "p5-ddr-essai", "m-ddr-essai", "v-ddr-mise-en-oeuvre"]);
  A("5.3.5.4", "Interrupteurs et appareils de manœuvre", 5, "visuel", ["v-commande"]);
  A("5.3.5.5", "Fusibles et disjoncteurs (ininterchangeabilité, pouvoir de coupure)", 5, "auto", ["p4-pdc", "p5-icc-3000", "v-marquages-3000"]);
  A("5.3.6.1", "Ensembles d'appareillage — domaine", 5, "info"); A("5.3.6.2", "Ensembles d'appareillage — prescriptions (non domestique)", 5, "na");
  A("5.3.6.3", "Dispositifs de commande et de répartition, branchement", 5, "visuel", ["v-branchement"]);
  A("5.3.7.1", "Circuits de mesure — généralités", 5, "na"); A("5.3.7.2", "Circuits de mesure de courant", 5, "na");
  A("5.4.1", "Mises à la terre — généralités", 5, "info");
  A("5.4.2.1", "Prise de terre (boucle, prises complémentaires)", 5, "auto", ["p5-terre-type", "v-prise-terre"]);
  A("5.4.2.2", "Conducteur de terre", 5, "visuel", ["v-conducteur-terre"]); A("5.4.2.3", "Résistance aux influences mécaniques et chimiques", 5, "visuel", ["v-prise-terre"]);
  A("5.4.3.1", "Nature des conducteurs de protection", 5, "visuel", ["v-pe"]); A("5.4.3.2", "Section minimale des conducteurs de protection", 5, "visuel", ["v-pe"]);
  A("5.4.3.3", "Repérage des conducteurs de protection", 5, "visuel", ["v-couleurs"]); A("5.4.3.4", "Installation des conducteurs de protection", 5, "visuel", ["v-pe"]);
  A("5.4.3.5", "Continuité électrique, sectionneur de terre", 5, "auto", ["p5-continuite-pe", "m-continuite", "v-sectionneur-terre"]);
  A("5.4.3.6", "Connexion des PE ; canalisations avec PE", 5, "auto", ["p5-pe-canalisation"]);
  A("5.4.4.1", "Liaisons équipotentielles principales", 5, "visuel", ["v-equipot-principale"]); A("5.4.4.2", "Liaisons équipotentielles supplémentaires", 5, "visuel", ["v-equipot-supp"]);
  // 5.5 et 5.6 : installations de sécurité et critiques (non domestiques)
  ["5.5.1", "5.5.2", "5.5.3", "5.5.4", "5.5.5.1", "5.5.5.2", "5.5.6.1", "5.5.6.2", "5.5.6.3", "5.5.6.4", "5.5.7.1", "5.5.7.2", "5.5.7.3", "5.5.7.4", "5.5.7.5", "5.5.8"].forEach(a => A(a, "Installations de sécurité", 5, "na"));
  ["5.6.1", "5.6.2.1", "5.6.2.2", "5.6.2.3", "5.6.2.4", "5.6.2.5"].forEach(a => A(a, "Installations critiques", 5, "na"));

  // Expose quelques données pour l'UI, le rapport et rules-p6-9.js (lecture seule).
  Elec.p15 = Object.freeze({ T411, AD_IP, DEDIES, LAVAGE, P_DEDIE, ISOL_MIN_MOHM, cls, cond, poseKind, topo: T, terreR });
})();
