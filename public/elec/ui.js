/* Module Électricité — interface (hors éditeur graphique, rapports PDF et IA). Voir CONTRACT.md.
   Elec.mount(root) : vue d'ensemble, questionnaire de raccordement, installation, contrôles, couverture, validation, révisions.
   Événements par délégation sur root : data-e="action" (clics), data-k="chemin.dans.inst" (champs liés), data-t (conversion). */
(function () {
  const Elec = window.Elec;

  /* ====================== Constantes ====================== */
  const GRAV = { nc: 0, av: 1, rec: 2 };
  const GRAV_CLS = { nc: "bad", av: "warn", rec: "neutral" };
  const GRAV_PL = { nc: "Non conformes", av: "À vérifier", rec: "Recommandations" };
  const PARTIES = { 1: "Généralités", 2: "Définitions, documents et symboles", 3: "Caractéristiques générales, schémas et repérage", 4: "Protection pour assurer la sécurité", 5: "Choix et mise en œuvre des matériels", 6: "Contrôles", 7: "Emplacements spéciaux", 8: "Installations existantes", 9: "Devoirs des personnes" };
  const REG_SHORT = { nouveau: "Livre 1", ancienRGIE: "Ancien RGIE", ancien: "Avant 1981" };
  const REG_HELP = {
    nouveau: "Installation nouvelle, ou partie modifiée ou étendue : le Livre 1 s'applique entièrement (partie 8, principe général).",
    ancienRGIE: "Partie réalisée sous l'ancien RGIE (à partir du 1/10/1981) : contrôlée selon les prescriptions de l'époque, avec les dérogations de l'article 8.2.2.",
    ancien: "Partie antérieure au 1/10/1981 : admise moyennant les dérogations de l'article 8.2.1 (repérée « partie ancienne » sur l'unifilaire)."
  };
  const KINDS = { branchement: "Disjoncteur de branchement", compteur: "Compteur", sectionneur: "Interrupteur-sectionneur", disj: "Disjoncteur", diff: "Interrupteur différentiel", disjdiff: "Disjoncteur différentiel", fusible: "Fusible", parafoudre: "Parafoudre", contacteur: "Contacteur", telerupteur: "Télérupteur", relais: "Relais", minuterie: "Minuterie", interrupteur: "Interrupteur", onduleur: "Onduleur", batterie: "Batterie", borne: "Borne de recharge", autre: "Autre" };
  const PREFIX = { branchement: "-QA", compteur: "-P", sectionneur: "-QB", disj: "-QF", diff: "-FB", disjdiff: "-FB", fusible: "-FA", parafoudre: "-FC", contacteur: "-QA", telerupteur: "-KF", relais: "-KF", minuterie: "-KF", interrupteur: "-SF", onduleur: "-TB", batterie: "-GB", borne: "-EV", autre: "-X" };
  const USAGES = { eclairage: "Éclairage", prises: "Prises", mixte: "Mixte (prises + éclairage)", dedie: "Dédié à un appareil", tableau: "Alimentation d'un tableau", production: "Production / stockage", autre: "Autre" };
  const CONSO = { cuisson: "Cuisinière / taque", four: "Four", "lave-linge": "Lave-linge", "seche-linge": "Sèche-linge", "lave-vaisselle": "Lave-vaisselle", "chauffe-eau": "Chauffe-eau", pac: "Pompe à chaleur", chauffage: "Chauffage électrique", borne: "Borne de recharge" };
  const LOCAL_T = { sec: "Sec", humide: "Humide", sdb: "Salle de bain", douche: "Douche", exterieur: "Extérieur", garage: "Garage", cave: "Cave", technique: "Local technique" };
  const SPECIAUX = { sdb: "Salle de bain (baignoire)", douche: "Douche", exterieur: "Extérieur", garage: "Garage", jardin: "Jardin / abri", piscine: "Piscine", sauna: "Sauna" };
  const CABLES = ["XVB", "EXVB", "XGB", "VVB", "XFVB", "VOB (sous tube)", "H07V-K", "H07RN-F", "Autre"];
  const CONDS = ["2G", "3G", "4G", "5G", "7G", "2×", "3×", "4×"];
  const SECTIONS = [1.5, 2.5, 4, 6, 10, 16, 25, 35];
  const POSES = ["Encastré sous tube", "Encastré direct", "Apparent", "Goulotte", "Vide technique / faux plafond", "Dans isolant thermique", "Enterré"];
  const ORGANISMES = ["Vinçotte", "BTV", "ACA", "Certinergie", "OCB", "Electro-Test", "ACEG"];
  const PT_FALLBACK = { prise: "Prise de courant", prise2: "Prise double", prise3: "Prise triple", lampe: "Point lumineux", interrupteur: "Interrupteur", "bouton-poussoir": "Bouton-poussoir", cuisson: "Cuisinière / taque", four: "Four", "lave-linge": "Lave-linge", "seche-linge": "Sèche-linge", "lave-vaisselle": "Lave-vaisselle", "chauffe-eau": "Chauffe-eau", chauffage: "Appareil de chauffage", vmc: "Ventilateur, VMC", sonnette: "Sonnerie", detecteur: "Détecteur", boite: "Boîte de dérivation", autre: "Autre" };
  const REG_FROM_ANC = { recent: "nouveau", ancienRGIE: "ancienRGIE", ancien: "ancien" };

  // Questionnaire de raccordement (spec §3). type : choice | multi | num | text | fields
  const Q = [
    { id: "adresse", titre: "Adresse de l'installation", aide: "Elle figure sur la garde du dossier et du rapport d'autocontrôle.", type: "text", path: "adresse", ph: "Rue, n°, code postal, commune" },
    { id: "grd", titre: "Gestionnaire du réseau de distribution (GRD)", aide: "Repris sur la facture d'énergie ou sur l'étiquette du compteur.", type: "choice", path: "raccord.grd", opts: [["ORES", "ORES", "Wallonie (majorité des communes)"], ["RESA", "RESA", "Province de Liège"], ["AIEG", "AIEG", "Wallonie, régie intercommunale"], ["AIESH", "AIESH", "Hainaut sud, Namur sud"], ["REW", "REW", "Régie de Wavre"], ["Fluvius", "Fluvius", "Flandre"], ["Sibelga", "Sibelga", "Bruxelles-Capitale"]] },
    { id: "reseau", titre: "Type de raccordement", aide: "Nombre de fils arrivant au disjoncteur de branchement (hors terre) et tension entre eux.", type: "choice", path: "raccord.reseau", opts: [["1N230", "Monophasé 1N × 230 V", "Une phase et le neutre (réseau 3N × 400 V)"], ["2x230", "Monophasé 2 × 230 V", "Deux phases d'un réseau 3 × 230 V sans neutre"], ["3x230", "Triphasé 3 × 230 V", "Trois phases, sans neutre"], ["3N400", "Triphasé 3N × 400 V", "Trois phases et le neutre"]] },
    { id: "calibre", titre: "Calibre du disjoncteur de branchement", aide: "Indiqué sur la manette du disjoncteur scellé par le GRD ou sur la facture (ex. 2 × 40 A).", type: "num", path: "raccord.calibre", u: "A", chips: [25, 32, 40, 50, 63] },
    { id: "sectionEntree", titre: "Section du câble d'alimentation du tableau principal", aide: "Câble entre le disjoncteur de branchement (compteur) et le tableau principal ; à mentionner sur le schéma (6.4.6.4 b.2). Lisible sur la gaine du câble.", type: "num", path: "raccord.sectionEntree", u: "mm²", chips: [6, 10, 16, 25, 35] },
    { id: "compteur", titre: "Type de compteur", type: "choice", path: "raccord.compteur.type", opts: [["electromeca", "Électromécanique", "Disque tournant, index à rouleaux"], ["electronique", "Électronique", "Affichage numérique, non communicant"], ["communicant", "Communicant", "Compteur intelligent (relevé à distance)"]] },
    { id: "tarif", titre: "Tarif du compteur", type: "choice", path: "raccord.compteur.tarif", opts: [["simple", "Simple", "Un seul index"], ["bihoraire", "Bihoraire", "Index jour et nuit"], ["exclusif-nuit", "Exclusif nuit", "Compteur séparé pour accumulation / chauffe-eau"]] },
    { id: "emplacement", titre: "Emplacement du compteur", type: "text", path: "raccord.compteur.emplacement", chips: ["Cave", "Garage", "Hall d'entrée", "Coffret en façade", "Local technique"], ph: "ex. cave, mur avant" },
    { id: "schema", titre: "Schéma de liaison à la terre", aide: "Le schéma TT (prise de terre propre à l'habitation) est la règle pour les installations domestiques belges.", type: "choice", path: "raccord.terre.schema", opts: [["TT", "TT", "Terre locale — cas général"], ["TN", "TN", "Neutre relié à la terre du réseau"], ["IT", "IT", "Neutre isolé ou impédant"]] },
    { id: "terreType", titre: "Type de prise de terre", type: "choice", path: "raccord.terre.type", opts: [["boucle", "Boucle à fond de fouille", "Conducteur posé sous les fondations"], ["piquets", "Piquet(s) de terre", "Électrodes verticales"], ["conducteur", "Conducteur enterré", "Ruban ou câble en tranchée"], ["autre", "Autre", ""]] },
    { id: "terreR", titre: "Résistance de dispersion de la prise de terre", aide: "Dernière valeur mesurée (PV de contrôle précédent ou mesure propre). La mesure de validation se saisit plus tard.", type: "fields", fields: [{ path: "raccord.terre.R", label: "Résistance", t: "num", u: "Ω" }, { path: "raccord.terre.dateMesure", label: "Date de la mesure", t: "date" }] },
    { id: "icc", titre: "Courant de court-circuit présumé à l'origine", aide: "Valeur communiquée par le GRD sur demande. À défaut, répondez « inconnu » : les pouvoirs de coupure seront signalés à vérifier.", type: "num", path: "raccord.icc", u: "kA", chips: [3, 4.5, 6, 10] },
    { id: "travaux", titre: "Nature des travaux", type: "choice", path: "raccord.travaux", opts: [["neuve", "Installation neuve", "Première mise en service"], ["extension", "Extension", "Ajout de circuits ou d'un tableau"], ["modification", "Modification", "Transformation d'une partie existante"], ["existante", "Installation existante", "Contrôle sans travaux (vente, visite périodique)"]] },
    { id: "anciennete", titre: "Âge des parties de l'installation", aide: "Détermine le régime appliqué au tableau principal (partie 8). Une installation mixte se règle ensuite tableau par tableau.", type: "choice", path: "raccord.anciennete", opts: [["recent", "Livre 1", "Réalisée ou modifiée depuis le 1/6/2020"], ["ancienRGIE", "Ancien RGIE", "Réalisée entre le 1/10/1981 et le 31/5/2020"], ["ancien", "Avant le 1/10/1981", "Partie ancienne, dérogations 8.2.1"], ["mixte", "Parties d'âges différents", "Régime à préciser par tableau"]] },
    { id: "production", titre: "Production et stockage", aide: "Installations photovoltaïques, batteries et groupes électrogènes raccordés à l'installation.", type: "fields", none: "Aucune production", fields: [{ path: "raccord.production.pv.kwc", label: "Panneaux PV", t: "num", u: "kWc" }, { path: "raccord.production.pv.onduleurKva", label: "Onduleur PV", t: "num", u: "kVA" }, { path: "raccord.production.pv.phases", label: "Onduleur", t: "sel", opts: [[1, "Monophasé"], [3, "Triphasé"]] }, { path: "raccord.production.batterie.kwh", label: "Batterie", t: "num", u: "kWh" }, { path: "raccord.production.batterie.kva", label: "Puissance batterie", t: "num", u: "kVA" }, { path: "raccord.production.groupe", label: "Groupe électrogène", t: "bool" }] },
    { id: "borne", titre: "Borne de recharge pour véhicule électrique", type: "fields", none: "Pas de borne", fields: [{ path: "raccord.borne.kw", label: "Puissance", t: "num", u: "kW", chips: [3.7, 7.4, 11, 22] }, { path: "raccord.borne.phases", label: "Raccordement", t: "sel", opts: [[1, "Monophasé"], [3, "Triphasé"]] }] },
    { id: "locaux", titre: "Locaux et emplacements spéciaux", aide: "Partie 7 : chaque emplacement coché active les règles correspondantes.", type: "multi", path: "raccord.locauxSpeciaux", opts: Object.entries(SPECIAUX), none: "Aucun" },
    { id: "conso", titre: "Gros consommateurs", aide: "Appareils qui demandent en principe un circuit dédié.", type: "multi", path: "raccord.consommateurs", opts: Object.entries(CONSO), none: "Aucun" }
  ];

  /* ====================== État de l'interface ====================== */
  const U = { root: null, tab: "apercu", wiz: 0, vstep: 0, open: new Set(), f: { reg: "", grav: "", statut: "ouvert", q: "", covP: "", covS: "", covQ: "", upg: false }, sel: new Set(), loaded: false, alerts: null, alertsMaj: null, off: null };
  const I = () => Elec.inst;
  const has = n => typeof Elec[n] === "function";

  /* ====================== Utilitaires ====================== */
  const E = s => esc(s);
  const num = v => { if (v === "" || v == null) return null; const n = parseFloat(String(v).replace(",", ".").replace(/\s/g, "")); return isNaN(n) ? null : n; };
  const fmtN = v => (v == null || v === "" ? "" : String(v).replace(".", ","));
  const getK = (o, p) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
  function setK(o, p, v) { const ks = p.split("."); let a = o; ks.slice(0, -1).forEach((k, i) => { if (a[k] == null) a[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[k]; }); a[ks.at(-1)] = v; }
  const conv = (t, v, el) => {
    if (t === "bool") return !!el.checked;
    if (t === "num") return num(v);
    if (t === "int") { const n = num(v); return n == null ? null : Math.round(n); }
    if (t === "nul") return v === "" ? null : v;
    if (t === "vol") return v === "" ? null : v === "hors" ? "hors" : +v;
    if (t === "poles") return Elec.normPoles ? Elec.normPoles(v) : num(v);
    return v;
  };
  const optList = (opts, val, empty = true) => (empty ? `<option value="">—</option>` : "") + opts.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${E(v)}" ${String(v) === String(val ?? "") ? "selected" : ""}>${E(l)}</option>`; }).join("");
  // Champ lié à inst : F(label, chemin, {t:text|num|int|date|sel|area|bool, opts, u, full, ph, empty, list, cls})
  function F(label, path, o = {}) {
    const v = getK(I(), path), t = o.t || "text", id = "ek_" + path.replace(/\W/g, "_") + (o.sfx || "");
    const dt = t === "num" || t === "int" ? t : t === "bool" ? "bool" : o.dt || (t === "sel" ? "nul" : "str");
    const cls = ["f", o.full || t === "area" ? "full" : "", t === "bool" ? "check" : "", o.cls || ""].join(" ");
    const attrs = `id="${id}" data-k="${E(path)}" data-t="${dt}"`;
    if (t === "bool") return `<label class="${cls}" for="${id}"><input type="checkbox" ${attrs} ${v ? "checked" : ""}> ${E(label)}</label>`;
    let inp;
    if (t === "area") inp = `<textarea ${attrs} rows="${o.rows || 3}" placeholder="${E(o.ph || "")}">${E(v)}</textarea>`;
    else if (t === "sel") inp = `<select ${attrs}>${optList(o.opts || [], v, o.empty !== false)}</select>`;
    else inp = `<input ${attrs} type="${t === "date" ? "date" : "text"}" ${t === "num" || t === "int" ? 'inputmode="decimal" autocomplete="off"' : ""} value="${E(t === "num" ? fmtN(v) : v)}" placeholder="${E(o.ph || "")}" ${o.list ? `list="${o.list}"` : ""}>`;
    if (o.u) inp = `<span class="unit">${inp}<em>${E(o.u)}</em></span>`;
    return `<label class="${cls}" for="${id}"><span>${E(label)}</span>${inp}</label>`;
  }
  const btn = (label, e, o = {}) => `<button type="button" class="btn ${o.cls || ""}" data-e="${e}" ${o.id != null ? `data-id="${E(o.id)}"` : ""} ${o.v != null ? `data-v="${E(o.v)}"` : ""} ${o.type ? `data-type="${E(o.type)}"` : ""} ${o.dis ? "disabled" : ""} ${o.title ? `title="${E(o.title)}"` : ""} ${o.aria ? `aria-label="${E(o.aria)}"` : ""}>${o.html || E(label)}</button>`;
  const soon = (label, title) => `<button type="button" class="btn" disabled title="${E(title || "Fonction en cours d'intégration")}">${E(label)} <span class="elec-soon">bientôt</span></button>`;
  const pill = (cls, txt) => `<span class="pill ${cls}">${E(txt)}</span>`;
  const isoNow = () => new Date().toISOString();
  const fd = d => (typeof fmtD === "function" ? fmtD(String(d || "").slice(0, 10)) : String(d || "").slice(0, 10));
  const addMonthsIso = (d, m) => { if (!d) return ""; const x = new Date(d + "T12:00:00"); x.setMonth(x.getMonth() + m); return x.toISOString().slice(0, 10); };
  const monthsBetween = (a, b) => { if (!a || !b) return null; const x = new Date(a + "T12:00:00"), y = new Date(b + "T12:00:00"); return Math.max(1, Math.round((y.getFullYear() - x.getFullYear()) * 12 + (y.getMonth() - x.getMonth()) + (y.getDate() - x.getDate()) / 30)); };

  /* ====================== Logique (testable sans DOM) ====================== */
  const wizOf = inst => { const r = inst.raccord; if (!r.wiz || typeof r.wiz !== "object") r.wiz = { repondu: [], inconnu: [], fini: "" }; r.wiz.repondu = r.wiz.repondu || []; r.wiz.inconnu = r.wiz.inconnu || []; return r.wiz; };
  const qAnswered = (inst, q) => { const w = wizOf(inst); if (w.inconnu.includes(q.id) || w.repondu.includes(q.id)) return true; if (q.path && q.id !== "schema") { const v = getK(inst, q.path); return Array.isArray(v) ? v.length > 0 : v != null && v !== ""; } return false; };
  const qUnknown = (inst, q) => wizOf(inst).inconnu.includes(q.id);
  const markQ = (inst, id, unknown) => { const w = wizOf(inst); w.inconnu = w.inconnu.filter(x => x !== id); w.repondu = w.repondu.filter(x => x !== id); (unknown ? w.inconnu : w.repondu).push(id); };
  const polesOf = reseau => ({ "1N230": 2, "2x230": 2, "3x230": 3, "3N400": 4 })[reseau] || 2;

  function nextRepere(inst, kind) {
    const p = PREFIX[kind] || "-X"; let max = 0;
    for (const d of inst.devices) { const m = new RegExp("^" + p.replace(/[-]/g, "\\-") + "(\\d+)$").exec(d.repere || ""); if (m) max = Math.max(max, +m[1]); }
    return p + (max + 1);
  }
  function newDevice(inst, o) {
    const d = Object.assign({ id: Elec.newId("d"), tableau: "", parent: null, kind: "disj", repere: "", label: "", poles: 2, In: null, courbe: "", pdc: null, idn: null, typeDiff: "", selectif: false, marque: "", ref: "", modules: null, regime: null }, o);
    if (!d.repere) d.repere = nextRepere(inst, d.kind);
    inst.devices.push(d); Elec.invalidate(); return d;
  }
  function newCircuit(inst, o) {
    const c = Object.assign({ id: Elec.newId("c"), lettre: Elec.nextLetter(inst), nom: "", device: "", usage: "prises", dedie: "", cable: { type: "XVB", cond: "3G", section: 2.5, longueur: null, pose: "" }, alimenteTableau: null, regime: null }, o);
    inst.circuits.push(c); Elec.invalidate(); return c;
  }
  function newPoint(inst, circuitId, o) {
    const n = inst.points.filter(p => p.circuit === circuitId).reduce((a, p) => Math.max(a, p.ordre || 0), 0);
    const p = Object.assign({ id: Elec.newId("p"), circuit: circuitId, ordre: n + 1, kind: "prise", nom: "", local: "", qty: 1, puissanceW: null, ip: "", hauteurCm: null, volumeSdb: null, regime: null }, o);
    inst.points.push(p); Elec.invalidate(); return p;
  }
  // Crée le tableau principal et l'origine (compteur → disjoncteur de branchement) s'ils manquent.
  function ensureOrigin(inst) {
    const R = inst.raccord, reg = REG_FROM_ANC[R.anciennete] || "nouveau";
    let t = inst.tableaux[0];
    if (!t) { t = { id: Elec.newId("t"), nom: "Tableau principal", repere: "+TP", local: "", rangees: 4, modules: 13, ip: "", regime: reg, alimentePar: null }; inst.tableaux.push(t); }
    let cpt = inst.devices.find(d => d.kind === "compteur");
    let br = inst.devices.find(d => d.kind === "branchement");
    if (!cpt) cpt = newDevice(inst, { tableau: t.id, parent: null, kind: "compteur", repere: "-P1", label: "Compteur " + ({ electromeca: "électromécanique", electronique: "électronique", communicant: "communicant" }[R.compteur.type] || ""), poles: polesOf(R.reseau) });
    if (!br) br = newDevice(inst, { tableau: t.id, parent: cpt.id, kind: "branchement", repere: "-QA0", label: "Disjoncteur de branchement" + (R.grd ? " (" + R.grd + ")" : ""), poles: polesOf(R.reseau), In: R.calibre ?? null });
    else { if (br.In == null && R.calibre != null) br.In = R.calibre; if (!br.parent && cpt && cpt.id !== br.id) br.parent = cpt.id; }
    // les appareils racines du tableau principal passent sous le branchement
    inst.devices.forEach(d => { if (d.tableau === t.id && !d.parent && d.id !== cpt.id && d.id !== br.id) d.parent = br.id; });
    // locaux spéciaux déclarés → locaux
    const map = { sdb: ["Salle de bain", "sdb"], douche: ["Douche", "douche"], exterieur: ["Extérieur", "exterieur"], garage: ["Garage", "garage"] };
    (R.locauxSpeciaux || []).forEach(k => { const m = map[k]; if (m && !inst.locaux.some(l => l.type === m[1])) inst.locaux.push({ id: Elec.newId("l"), nom: m[0], niveau: "", type: m[1] }); });
    Elec.invalidate();
    return { tableau: t, compteur: cpt, branchement: br };
  }
  // Formulaires rapides : valeurs usuelles (à vérifier par les règles).
  const PRESETS = {
    prises: { nom: "Prises", usage: "prises", In: 20, section: 2.5, cond: "3G", ptKind: "prise", ptMax: 8, label: "Circuit de prises" },
    eclairage: { nom: "Éclairage", usage: "eclairage", In: 16, section: 1.5, cond: "3G", ptKind: "lampe", ptMax: 8, label: "Circuit d'éclairage" },
    dedie: { nom: "", usage: "dedie", In: 20, section: 2.5, cond: "3G", ptKind: "", ptMax: 1, label: "Circuit dédié" }
  };
  const DEDIE_DEF = { cuisson: [32, 6, "cuisson"], four: [20, 2.5, "four"], "lave-linge": [20, 2.5, "lave-linge"], "seche-linge": [20, 2.5, "seche-linge"], "lave-vaisselle": [20, 2.5, "lave-vaisselle"], "chauffe-eau": [20, 2.5, "chauffe-eau"], pac: [20, 2.5, "pac"], chauffage: [20, 2.5, "chauffage"], borne: [32, 6, "borne"] };
  function quickCircuit(inst, parentId, o) {
    const par = Elec.idx(inst).dev(parentId); if (!par) return null;
    const pr = PRESETS[o.preset || "prises"];
    const tri = o.poles === 4 || o.poles === 3;
    const dev = newDevice(inst, { tableau: par.tableau, parent: par.id, kind: "disj", poles: o.poles || 2, In: o.In ?? pr.In, courbe: o.courbe || "C", pdc: o.pdc ?? (inst.raccord.icc && inst.raccord.icc > 6 ? 10 : 6) });
    const c = newCircuit(inst, { nom: o.nom || pr.nom || CONSO[o.dedie] || "Circuit", device: dev.id, usage: pr.usage, dedie: o.dedie || "", cable: { type: o.type || "XVB", cond: o.cond || (tri ? "5G" : pr.cond), section: o.section ?? pr.section, longueur: null, pose: "" } });
    const n = Math.max(0, Math.min(40, o.nb || 0));
    for (let i = 0; i < n; i++) newPoint(inst, c.id, { kind: o.ptKind || pr.ptKind || (DEDIE_DEF[o.dedie] || [])[2] || "autre", local: o.local || "" });
    return { device: dev, circuit: c };
  }
  // Statut global : brouillon / à contrôler / validée
  function statusOf(inst, alerts) {
    const last = inst.validations.at(-1);
    // « Validée » tant que les données d'installation n'ont pas changé depuis la validation (PV, discussion, justifications, mesures exclus)
    if (last && (last.fp ? has("fingerprint") && last.fp === Elec.fingerprint(inst) : last.maj && last.maj === inst.maj)) return { k: "validee", txt: "Validée", cls: "ok" };
    const openNc = alerts.filter(a => a.statut === "ouvert" && a.gravite === "nc").length;
    const wiz = wizOf(inst);
    if (!wiz.fini || !inst.circuits.length || openNc) return { k: "brouillon", txt: "Brouillon", cls: "neutral" };
    return { k: "controle", txt: "À contrôler", cls: "warn" };
  }
  // Écarts tolérés des parties anciennes : alertes qui apparaissent (ou s'aggravent) si tout passait au régime « nouveau ».
  function upgradeGaps(inst, current) {
    const anyOld = inst.tableaux.some(t => t.regime && t.regime !== "nouveau") || [...inst.devices, ...inst.circuits, ...inst.points].some(o => o.regime && o.regime !== "nouveau");
    if (!anyOld) return [];
    const c = JSON.parse(JSON.stringify(inst));
    c.tableaux.forEach(t => { t.regime = "nouveau"; }); [c.devices, c.circuits, c.points].forEach(a => a.forEach(o => { o.regime = null; })); c.justifs = {};
    const strict = Elec.analyze(c);
    Elec.invalidate();
    const cur = new Map(current.map(a => [a.key, a]));
    return strict.filter(a => { const k = cur.get(a.key); return !k || GRAV[k.gravite] > GRAV[a.gravite]; }).map(a => ({ ...a, toleree: cur.get(a.key) ? cur.get(a.key).gravite : null }));
  }
  // Concordance entre modèle et plans.
  function concordance(inst) {
    const pos = (inst.vues.position || {}).pos || {}, tab = (inst.vues.tableau || {}).pos || {};
    const pointsSansPos = inst.points.filter(p => !pos[p.id]);
    // appareils réellement hors du plan de tableau : débordement du placement (manuel ou automatique) ou tableau inexistant
    const tabIds = new Set(inst.tableaux.map(t => t.id)), over = new Set();
    if (has("layoutTableau")) inst.tableaux.forEach(t => { try { (Elec.layoutTableau(inst, t.id).overflow || []).forEach(id => over.add(id)); } catch (e) { console.error(e); } });
    else inst.devices.forEach(d => { if (!tab[d.id]) over.add(d.id); });
    const devSansPlace = inst.devices.filter(d => d.kind !== "compteur" && d.kind !== "branchement" && (over.has(d.id) || !tabIds.has(d.tableau)));
    const circSansPoint = inst.circuits.filter(c => c.usage !== "tableau" && !inst.points.some(p => p.circuit === c.id));
    const pointsSansLocal = inst.points.filter(p => !p.local);
    return { pointsSansPos, devSansPlace, circSansPoint, pointsSansLocal, plans: (inst.plans || []).length, n: pointsSansPos.length + devSansPlace.length + circSansPoint.length };
  }
  function mesuresState(inst) {
    const M = inst.mesures, ix = Elec.idx(inst);
    const diffs = inst.devices.filter(d => ix.isDiff(d));
    const circs = inst.circuits;
    const isoDone = circs.filter(c => M.isolement && M.isolement[c.id] != null).length;
    const diffDone = diffs.filter(d => M.diffs && M.diffs[d.id] && M.diffs[d.id].test === true).length;
    const ok = M.terreR != null && M.continuite && M.continuite.ok === true && isoDone === circs.length && diffDone === diffs.length;
    return { ok, terre: M.terreR != null, cont: M.continuite && M.continuite.ok, isoDone, isoN: circs.length, diffDone, diffN: diffs.length, diffs };
  }
  function bilanOf(inst, alerts) {
    const cnt = g => alerts.filter(a => a.statut === "ouvert" && a.gravite === g).length;
    const cl = has("checklist") ? Elec.checklist(inst) : [], V = inst.mesures.visuels || {};
    const ms = mesuresState(inst), co = concordance(inst), cs = has("coverageStats") ? Elec.coverageStats() : { taux: 0, total: 0, traites: 0 };
    return { date: isoNow(), nc: cnt("nc"), av: cnt("av"), rec: cnt("rec"), justifiees: alerts.filter(a => a.statut === "justifie").length, couverture: cs.taux, mesures: ms.ok, terreR: inst.mesures.terreR, visuelsOk: cl.filter(c => V[c.id] === true).length, visuelsEcarts: cl.filter(c => V[c.id] === false).length, visuelsN: cl.length, concordance: co.n, circuits: inst.circuits.length, points: inst.points.length, rgie: inst.rgie };
  }
  function canValidate(inst, alerts) {
    const why = [];
    const nc = alerts.filter(a => a.statut === "ouvert" && a.gravite === "nc").length;
    if (nc) why.push(nc + " non-conformité(s) ouverte(s)");
    if (!inst.circuits.length) why.push("aucun circuit décrit");
    return { ok: !why.length, why };
  }
  function proposeNextVisit(inst) {
    if (has("prochaineVisite")) { try { const v = Elec.prochaineVisite(inst); if (v) return typeof v === "string" ? v : v.date || ""; } catch (e) { console.error(e); } }
    const d = inst.pv.date; if (!d) return "";
    return inst.pv.resultat === "non-conforme" ? addMonthsIso(d, 12) : addMonthsIso(d, 300);
  }
  Elec.ui = { Q, ensureOrigin, quickCircuit, newDevice, newCircuit, newPoint, nextRepere, statusOf, upgradeGaps, concordance, mesuresState, bilanOf, canValidate, qAnswered, markQ, proposeNextVisit, PRESETS, DEDIE_DEF };

  /* ====================== Analyse ====================== */
  function alerts() {
    const inst = I();
    if (U.alerts && U.alertsMaj === inst.maj && U.alertsN === inst.devices.length + inst.circuits.length + inst.points.length) return U.alerts;
    let a = [];
    try { a = has("analyze") ? Elec.analyze(inst) : []; } catch (e) { console.error("Elec.analyze", e); }
    U.alerts = a; U.alertsMaj = inst.maj; U.alertsN = inst.devices.length + inst.circuits.length + inst.points.length;
    return a;
  }
  function objLabel(a) {
    const inst = I(), ix = Elec.idx(inst), id = a.objId;
    if (a.scope === "installation" || id === "inst") return "Installation";
    let o;
    if ((o = ix.circ(id))) return `Circuit ${o.lettre}${o.nom ? " — " + o.nom : ""}`;
    if ((o = ix.dev(id))) return `${o.repere || ""} ${KINDS[o.kind] || o.kind}${o.label ? " — " + o.label : ""}`.trim();
    if ((o = ix.point(id))) return `Point ${Elec.ref(o, inst)} — ${ptName(o.kind)}`;
    if ((o = ix.tab(id))) return `${o.repere || ""} ${o.nom || "Tableau"}`.trim();
    if ((o = ix.local(id))) return `Local ${o.nom}`;
    if (/^inst([:\-]|$)/.test(String(id))) return "Installation";
    return id;
  }
  function objType(a) {
    const ix = Elec.idx(I()), id = a.objId;
    if (ix.circ(id)) return "circuit"; if (ix.dev(id)) return "device"; if (ix.point(id)) return "point"; if (ix.tab(id)) return "tableau"; if (ix.local(id)) return "local";
    return a.scope;
  }
  function objRegime(a) {
    const inst = I(), ix = Elec.idx(inst), id = a.objId;
    const o = ix.circ(id) || ix.dev(id) || ix.point(id) || ix.tab(id);
    return o ? Elec.regimeOf(inst, o) : "nouveau";
  }

  /* ====================== Symboles de points ====================== */
  function ptKinds() {
    const syms = Array.isArray(Elec.symbols) ? Elec.symbols.filter(s => (s.vues || []).includes("pos")) : [];
    if (!syms.length) return { groups: { "": Object.entries(PT_FALLBACK) } };
    const groups = {};
    syms.forEach(s => { (groups[s.famille || "Autres"] = groups[s.famille || "Autres"] || []).push([s.id, s.nom || s.id]); });
    return { groups };
  }
  const ptName = k => { if (has("sym")) { try { const s = Elec.sym(k); if (s && s.nom) return s.nom; } catch (e) { /* symbole inconnu */ } } return PT_FALLBACK[k] || k || "Point"; };
  function ptKindSelect(path, val) {
    const { groups } = ptKinds(); const known = Object.values(groups).flat().some(([v]) => v === val);
    const og = Object.entries(groups).map(([g, items]) => { const o = items.map(([v, l]) => `<option value="${E(v)}" ${v === val ? "selected" : ""}>${E(l)}</option>`).join(""); return g ? `<optgroup label="${E(g)}">${o}</optgroup>` : o; }).join("");
    return `<select data-k="${E(path)}" data-t="str" aria-label="Type de point">${!known && val ? `<option selected value="${E(val)}">${E(val)}</option>` : ""}${og}</select>`;
  }

  /* ====================== Rendu ====================== */
  const TABS = [["apercu", "Vue d'ensemble"], ["raccord", "Raccordement"], ["install", "Installation"], ["controles", "Contrôles"], ["couverture", "Couverture"], ["validation", "Validation"], ["revisions", "Révisions"]];

  function render() {
    const root = U.root; if (!root || !root.isConnected || !I()) return;
    const ae = document.activeElement, keep = ae && root.contains(ae) ? { k: ae.dataset.k, e: ae.dataset.e, id: ae.dataset.id, v: ae.dataset.v, elId: ae.id, s: ae.selectionStart, n: ae.selectionEnd } : null;
    const al = alerts(), st = statusOf(I(), al);
    const openNc = al.filter(a => a.statut === "ouvert" && a.gravite === "nc").length, openAv = al.filter(a => a.statut === "ouvert" && a.gravite === "av").length;
    const view = { apercu: vApercu, raccord: vRaccord, install: vInstall, controles: vControles, couverture: vCouverture, validation: vValidation, revisions: vRevisions }[U.tab] || vApercu;
    root.innerHTML = `<div class="elec">
      <div class="elec-head"><div><div class="elec-kick">RGIE Livre 1 · v${E(I().rgie || "07")} · ${E(I().adresse || "adresse à compléter")}</div><h2>Installation électrique</h2></div>
        <div class="row"><span data-slot="status">${pill(st.cls, st.txt)}</span></div></div>
      <div class="elec-tabs" role="tablist" aria-label="Sections du module Électricité">${TABS.map(([k, l]) => `<button type="button" role="tab" id="etab-${k}" aria-controls="epanel" aria-selected="${U.tab === k}" tabindex="${U.tab === k ? 0 : -1}" data-e="tab" data-v="${k}">${E(l)}${k === "controles" ? `<span data-slot="badge">${openNc ? `<span class="elec-badge bad">${openNc}</span>` : openAv ? `<span class="elec-badge warn">${openAv}</span>` : ""}</span>` : ""}</button>`).join("")}</div>
      <div id="epanel" role="tabpanel" aria-labelledby="etab-${U.tab}" class="elec-panel">${view(al)}</div></div>`;
    if (keep) {
      let el = null;
      if (keep.k) el = root.querySelector(`[data-k="${CSS.escape(keep.k)}"]`);
      else if (keep.elId) el = root.querySelector("#" + CSS.escape(keep.elId));
      else if (keep.e) el = root.querySelector(`[data-e="${CSS.escape(keep.e)}"]${keep.id ? `[data-id="${CSS.escape(keep.id)}"]` : ""}${keep.v ? `[data-v="${CSS.escape(keep.v)}"]` : ""}`);
      if (el) { el.focus({ preventScroll: true }); try { if (keep.s != null && el.setSelectionRange && /text|search|textarea/.test(el.type)) el.setSelectionRange(keep.s, keep.n); } catch (e) { /* type sans sélection */ } }
    }
  }
  let rT = 0;
  const rerender = () => { cancelAnimationFrame(rT); rT = requestAnimationFrame(render); };
  // Mise à jour légère pendant la saisie (pas de re-rendu complet : la saisie garde le focus).
  let aT = null;
  function softRefresh() {
    clearTimeout(aT);
    aT = setTimeout(() => {
      if (!U.root || !U.root.isConnected) return;
      const al = alerts(), st = statusOf(I(), al);
      const openNc = al.filter(a => a.statut === "ouvert" && a.gravite === "nc").length, openAv = al.filter(a => a.statut === "ouvert" && a.gravite === "av").length;
      const s = U.root.querySelector('[data-slot="status"]'); if (s) s.innerHTML = pill(st.cls, st.txt);
      const b = U.root.querySelector('[data-slot="badge"]'); if (b) b.innerHTML = openNc ? `<span class="elec-badge bad">${openNc}</span>` : openAv ? `<span class="elec-badge warn">${openAv}</span>` : "";
      U.root.querySelectorAll("[data-slot='cnt']").forEach(x => { const g = x.dataset.g; x.textContent = al.filter(a => a.statut === "ouvert" && a.gravite === g).length; });
    }, 350);
  }

  /* ---------- 1. Vue d'ensemble ---------- */
  function vApercu(al) {
    const inst = I(), cs = has("coverageStats") ? Elec.coverageStats() : null;
    const cnt = g => al.filter(a => a.statut === "ouvert" && a.gravite === g).length, just = al.filter(a => a.statut === "justifie").length;
    const nQ = Q.filter(q => qAnswered(inst, q)).length, w = wizOf(inst), last = inst.validations.at(-1);
    const act = (label, fn, e, v) => has(fn) ? btn(label, e, { v }) : soon(label);
    const top = al.filter(a => a.statut === "ouvert").slice(0, 5);
    return `<div class="elec-plan card section">
      <div class="tiles elec-tiles">
        <button type="button" class="tile ${cnt("nc") ? "bad" : ""}" data-e="goCtl" data-v="nc"><b data-slot="cnt" data-g="nc">${cnt("nc")}</b><span>non conformes</span></button>
        <button type="button" class="tile ${cnt("av") ? "warn" : ""}" data-e="goCtl" data-v="av"><b data-slot="cnt" data-g="av">${cnt("av")}</b><span>à vérifier</span></button>
        <button type="button" class="tile" data-e="goCtl" data-v="rec"><b data-slot="cnt" data-g="rec">${cnt("rec")}</b><span>recommandations</span></button>
        <button type="button" class="tile" data-e="goCtl" data-v="justifie"><b>${just}</b><span>justifiées</span></button>
        <button type="button" class="tile" data-e="tab" data-v="couverture"><b class="mono">${cs ? cs.taux + " %" : "—"}</b><span>couverture du Livre 1${cs ? ` (${cs.traites}/${cs.total})` : ""}</span></button>
      </div>
      <dl class="kv"><dt>Tableaux</dt><dd>${inst.tableaux.length} · ${inst.devices.length} appareil(s) · ${inst.circuits.length} circuit(s) · ${inst.points.length} point(s)</dd>
       <dt>Questionnaire</dt><dd>${nQ}/${Q.length} réponse(s)${w.fini ? " · terminé le " + fd(w.fini) : ""}</dd>
       <dt>Dernière validation</dt><dd>${last ? fd(last.date) + " · révision <span class='tag'>" + E(last.rev) + "</span>" : "aucune"}</dd>
       <dt>Contrôle officiel</dt><dd>${inst.pv.date ? `${fd(inst.pv.date)} · ${E(inst.pv.organisme)} · ${E(inst.pv.resultat === "conforme" ? "conforme" : inst.pv.resultat === "non-conforme" ? "non conforme" : inst.pv.resultat)}${inst.pv.prochaineVisite ? " · prochaine visite " + fd(inst.pv.prochaineVisite) : ""}` : "pas encore de PV enregistré"}</dd></dl>
    </div>
    <div class="card section"><div class="hd"><h3>Accès rapide</h3></div>
      <div class="elec-actions">
        ${act("Schéma unifilaire", "openEditor", "editor", "uni")}${act("Plan de position", "openEditor", "editor", "position")}${act("Plan de tableau", "openEditor", "editor", "tableau")}
      </div><div class="elec-actions">
        ${has("digitize") ? `<label class="btn"><input type="file" multiple accept="image/*,application/pdf" data-e="digitize" hidden>Numériser un schéma</label>` : soon("Numériser un schéma")}
        ${act("Assistant", "openAssistant", "assistant")}${act("Dossier PDF", "pdfDossier", "pdfDossier")}${act("Rapport d'autocontrôle", "pdfAutocontrole", "pdfAuto")}
      </div>
      <p class="note">Le rapport d'autocontrôle prépare le contrôle par un organisme agréé ; il ne le remplace pas.</p></div>
    ${!w.fini ? `<div class="banner elec-ban"><span>Le questionnaire de raccordement n'est pas terminé (${nQ}/${Q.length}). Il fixe l'origine de l'installation et les règles applicables.</span>${btn("Reprendre le questionnaire", "tab", { v: "raccord", cls: "primary" })}</div>` : ""}
    <div class="section"><div class="hd"><h3>Alertes ouvertes</h3>${al.length ? btn("Tous les contrôles", "tab", { v: "controles", cls: "small" }) : ""}</div>
      ${top.length ? `<div class="elec-alerts">${top.map(a => alertCard(a, true)).join("")}</div>` : `<div class="card empty">${has("analyze") && (Elec.rules || []).length ? (inst.circuits.length ? "Aucune alerte ouverte." : "Décrivez les tableaux et circuits pour lancer les contrôles.") : "Moteur de règles en cours de chargement : aucune règle disponible."}</div>`}</div>`;
  }

  /* ---------- 2. Questionnaire ---------- */
  function qValueText(inst, q) {
    if (qUnknown(inst, q)) return "inconnu";
    if (q.type === "fields") { const parts = q.fields.map(f => { const v = getK(inst, f.path); if (v == null || v === "" || v === false) return ""; if (f.t === "bool") return f.label; if (f.t === "sel") return (f.opts.find(o => String(o[0]) === String(v)) || [])[1] || v; return f.label + " " + fmtN(v) + (f.u ? " " + f.u : ""); }).filter(Boolean); return parts.join(" · ") || (wizOf(inst).repondu.includes(q.id) ? q.none || "—" : ""); }
    const v = getK(inst, q.path);
    if (q.type === "multi") return (v || []).map(x => (q.opts.find(o => o[0] === x) || [x, x])[1]).join(", ") || (wizOf(inst).repondu.includes(q.id) ? q.none : "");
    if (q.type === "choice") return ((q.opts.find(o => o[0] === v) || [])[1]) || "";
    if (q.type === "num") return v == null ? "" : fmtN(v) + " " + q.u;
    return v || "";
  }
  function vRaccord() {
    const inst = I(), w = wizOf(inst), i = Math.max(0, Math.min(Q.length - 1, U.wiz)), q = Q[i];
    const nQ = Q.filter(x => qAnswered(inst, x)).length, unk = qUnknown(inst, q);
    let body = "";
    if (q.type === "choice") {
      const v = getK(inst, q.path);
      body = `<div class="elec-opts" role="group" aria-label="${E(q.titre)}">${q.opts.map(([val, l, s]) => `<button type="button" class="elec-opt" aria-pressed="${!unk && v === val}" data-e="qSet" data-v="${E(val)}"><b>${E(l)}</b>${s ? `<small>${E(s)}</small>` : ""}</button>`).join("")}</div>`;
    } else if (q.type === "multi") {
      const v = getK(inst, q.path) || [];
      body = `<div class="elec-opts" role="group" aria-label="${E(q.titre)}">${q.opts.map(([val, l]) => `<button type="button" class="elec-opt" aria-pressed="${v.includes(val)}" data-e="qToggle" data-v="${E(val)}"><b>${E(l)}</b></button>`).join("")}</div>`;
    } else if (q.type === "num" || q.type === "text") {
      body = `<div class="form">${F(q.titre, q.path, { t: q.type === "num" ? "num" : "text", u: q.u, ph: q.ph, full: q.type === "text" })}</div>
        ${q.chips ? `<div class="row elec-chips">${q.chips.map(c => btn(q.type === "num" ? fmtN(c) + " " + q.u : c, "qChip", { v: c, cls: "small" })).join("")}</div>` : ""}`;
    } else if (q.type === "fields") {
      body = `<div class="form">${q.fields.map(f => F(f.label, f.path, { t: f.t === "sel" ? "sel" : f.t, u: f.u, opts: f.opts, dt: f.t === "sel" ? "int" : undefined, empty: f.t !== "sel" })).join("")}</div>`;
    }
    const prev = i > 0, last = i === Q.length - 1;
    return `<div class="card section elec-wiz">
      <div class="spread"><span class="elec-kick">Question ${i + 1} / ${Q.length}</span><span class="note">${nQ} réponse(s)</span></div>
      <div class="elec-prog" aria-hidden="true"><span style="width:${Math.round((i + 1) / Q.length * 100)}%"></span></div>
      <h3 id="eq-title" tabindex="-1">${E(q.titre)}</h3>${q.aide ? `<p class="note">${E(q.aide)}</p>` : ""}
      ${body}
      <div class="row">${btn("Inconnu", "qUnknown", { cls: "small" + (unk ? " on" : ""), title: "Les règles dépendantes passeront en « à vérifier »" })}${q.none ? btn(q.none, "qNone", { cls: "small" }) : ""}${unk ? `<span class="note">Réponse « inconnu » enregistrée.</span>` : ""}</div>
      <div class="spread elec-wiznav">${btn("← Précédent", "qPrev", { dis: !prev })}${last ? btn("Terminer", "qFinish", { cls: "primary" }) : btn("Suivant →", "qNext", { cls: "primary" })}</div>
    </div>
    <div class="card section"><div class="hd"><h3>Réponses</h3>${w.fini ? pill("ok", "Terminé le " + fd(w.fini)) : btn("Terminer maintenant", "qFinish", { cls: "small" })}</div>
      <div class="elec-qsum">${Q.map((x, k) => { const t = qValueText(inst, x); return `<button type="button" class="elec-qrow ${k === i ? "on" : ""}" data-e="qGo" data-v="${k}"><span class="mono">${String(k + 1).padStart(2, "0")}</span><span>${E(x.titre)}</span><span class="${t ? (t === "inconnu" ? "elec-unk" : "") : "muted"}">${E(t || "—")}</span></button>`; }).join("")}</div>
      <p class="note">« Terminer » crée l'origine de l'installation (compteur et disjoncteur de branchement dans le tableau principal) si elle n'existe pas encore.</p></div>`;
  }

  /* ---------- 3. Installation ---------- */
  function devSummary(d) {
    const b = [];
    if (d.poles) b.push(Elec.polesText ? Elec.polesText(d.poles) : d.poles + "P");
    if (d.In != null) b.push((d.courbe || "") + fmtN(d.In) + " A");
    if (d.idn != null) b.push(fmtN(d.idn) + " mA" + (d.typeDiff ? " type " + d.typeDiff : ""));
    if (d.pdc != null) b.push(fmtN(d.pdc) + " kA");
    return b.join(" · ");
  }
  const devIdx = id => I().devices.findIndex(d => d.id === id);
  const circIdx = id => I().circuits.findIndex(c => c.id === id);
  function regBadge(obj, inherited) { const r = Elec.regimeOf(I(), obj); if (r === "nouveau" && inherited) return ""; return `<span class="elec-reg r-${r}" title="${E(Elec.REGIMES[r] || r)}">${E(REG_SHORT[r] || r)}</span>`; }
  function vInstall() {
    const inst = I();
    const locOpts = inst.locaux.map(l => [l.id, l.nom + (l.niveau ? " (" + l.niveau + ")" : "")]);
    return `<datalist id="elec-poses">${POSES.map(p => `<option value="${E(p)}">`).join("")}</datalist>
    ${!inst.tableaux.length ? `<div class="card empty"><p>Aucun tableau. Le questionnaire de raccordement crée le tableau principal et l'origine.</p><div class="row" style="justify-content:center">${btn("Ouvrir le questionnaire", "tab", { v: "raccord", cls: "primary" })}${btn("Créer l'origine maintenant", "mkOrigin")}</div></div>` : ""}
    ${inst.tableaux.map((t, ti) => vTableau(t, ti, locOpts)).join("")}
    <div class="row">${btn("+ Tableau divisionnaire", "addTab")}</div>
    ${vLocaux()}`;
  }
  function vTableau(t, ti, locOpts) {
    const inst = I(), ix = Elec.idx(inst), key = "t:" + t.id;
    const roots = inst.devices.filter(d => d.tableau === t.id && (!d.parent || !ix.dev(d.parent) || ix.dev(d.parent).tableau !== t.id));
    const feeders = inst.devices.filter(d => d.tableau !== t.id).map(d => [d.id, `${d.repere || ""} ${KINDS[d.kind] || d.kind}${d.label ? " — " + d.label : ""}`]);
    const reg = t.regime || "nouveau";
    return `<section class="card section elec-tab" aria-label="${E(t.nom)}">
      <div class="hd"><div class="row"><span class="tag">${E(t.repere || "+?")}</span><h3>${E(t.nom || "Tableau")}</h3>${regBadge(t)}</div>
        <div class="row">${btn("Plan", "editor", { v: "tableau", id: t.id, cls: "small", dis: !has("openEditor"), title: has("openEditor") ? "Plan de tableau" : "bientôt" })}</div></div>
      <details class="elec-node" ${U.open.has(key) ? "open" : ""} data-o="${key}"><summary><span>Caractéristiques et régime</span><span class="note">${t.rangees || "?"} rangée(s) × ${t.modules || "?"} modules${t.ip ? " · " + E(t.ip) : ""}</span></summary>
        <div class="elec-body"><div class="form">
          ${F("Nom", `tableaux.${ti}.nom`)}${F("Repère", `tableaux.${ti}.repere`, { ph: "+TP" })}
          ${F("Local", `tableaux.${ti}.local`, { t: "sel", opts: locOpts })}${F("Degré de protection", `tableaux.${ti}.ip`, { ph: "IP4X…" })}
          ${F("Rangées", `tableaux.${ti}.rangees`, { t: "int" })}${F("Modules par rangée", `tableaux.${ti}.modules`, { t: "int" })}
          ${ti > 0 || t.alimentePar ? F("Alimenté par", `tableaux.${ti}.alimentePar`, { t: "sel", opts: feeders }) : ""}
        </div>
        <fieldset class="elec-regs"><legend>Régime (partie 8)</legend>
          ${Object.keys(Elec.REGIMES).map(r => `<label class="elec-regopt ${reg === r ? "on" : ""}"><input type="radio" name="reg-${E(t.id)}" value="${r}" data-k="tableaux.${ti}.regime" data-t="str" ${reg === r ? "checked" : ""}><span><b>${E(Elec.REGIMES[r])}</b><small>${E(REG_HELP[r])}</small></span></label>`).join("")}
        </fieldset>
        <div class="row">${btn("Supprimer le tableau", "del", { type: "tableau", id: t.id, cls: "small danger" })}</div></div></details>
      <div class="elec-tree" role="tree" aria-label="Appareils de ${E(t.nom)}">${roots.length ? roots.map(d => vDevice(d, t, 0)).join("") : `<p class="note">Aucun appareil dans ce tableau.</p>`}</div>
      <div class="row">${btn("+ Appareil", "addDev", { id: t.id, v: "disj" })}${btn("+ Différentiel", "addDev", { id: t.id, v: "diff" })}</div>
    </section>`;
  }
  function vDevice(d, t, depth) {
    const inst = I(), ix = Elec.idx(inst), i = devIdx(d.id), key = "d:" + d.id;
    const kids = ix.childrenDev(d.id).filter(k => k.tableau === t.id), circs = ix.circuitsOfDev(d.id);
    const elsewhere = ix.childrenDev(d.id).filter(k => k.tableau !== t.id);
    const isDiff = ix.isDiff(d), prot = ["disj", "disjdiff", "fusible", "branchement"].includes(d.kind);
    const desc = new Set([d.id]); const walk = x => ix.childrenDev(x).forEach(k => { desc.add(k.id); walk(k.id); }); walk(d.id);
    const parents = inst.devices.filter(x => !desc.has(x.id)).map(x => [x.id, `${x.repere || ""} ${KINDS[x.kind] || x.kind}`]);
    const fed = inst.tableaux.filter(x => x.alimentePar === d.id);
    const P = `devices.${i}.`;
    return `<div class="elec-nd" role="treeitem" aria-expanded="true">
      <details class="elec-node elec-dev k-${E(d.kind)}" ${U.open.has(key) ? "open" : ""} data-o="${key}">
        <summary><span class="tag">${E(d.repere || "—")}</span><b>${E(KINDS[d.kind] || d.kind)}</b>${d.label ? `<span>${E(d.label)}</span>` : ""}<span class="note mono">${E(devSummary(d))}</span>${d.regime ? regBadge(d) : ""}</summary>
        <div class="elec-body"><div class="form">
          ${F("Type", P + "kind", { t: "sel", opts: Object.entries(KINDS), empty: false })}${F("Repère", P + "repere")}${F("Libellé", P + "label")}
          ${F("Pôles", P + "poles", { t: "sel", opts: [[1, "1P"], ["1N", "1P+N"], [2, "2P"], [3, "3P"], [4, "4P"]], dt: "poles", empty: false })}
          ${F("Courant assigné In", P + "In", { t: "num", u: "A" })}
          ${prot ? F("Courbe", P + "courbe", { t: "sel", opts: ["B", "C", "D"] }) + F("Pouvoir de coupure", P + "pdc", { t: "num", u: "kA" }) : ""}
          ${isDiff ? F("Sensibilité IΔn", P + "idn", { t: "num", u: "mA" }) + F("Type", P + "typeDiff", { t: "sel", opts: [["AC", "AC"], ["A", "A"], ["F", "F"], ["B", "B"]] }) + F("Sélectif (S)", P + "selectif", { t: "bool" }) : ""}
          ${F("Amont", P + "parent", { t: "sel", opts: parents })}${F("Tableau", P + "tableau", { t: "sel", opts: inst.tableaux.map(x => [x.id, x.nom]), empty: false })}
          ${F("Marque", P + "marque")}${F("Référence", P + "ref")}${F("Largeur", P + "modules", { t: "int", u: "modules" })}
          ${F("Régime", P + "regime", { t: "sel", opts: [["", "Hérité du tableau"], ...Object.entries(Elec.REGIMES)], empty: false })}
        </div>
        <div class="row">${btn("Voir sur le schéma", "see", { type: "device", id: d.id, cls: "small", dis: !has("openEditor") })}${btn("Supprimer", "del", { type: "device", id: d.id, cls: "small danger" })}</div></div>
      </details>
      <div class="elec-kids">
        ${circs.map(c => vCircuit(c)).join("")}
        ${kids.map(k => vDevice(k, t, depth + 1)).join("")}
        ${elsewhere.length || fed.length ? `<p class="note">→ alimente ${[...new Set([...elsewhere.map(k => (ix.tab(k.tableau) || {}).nom), ...fed.map(x => x.nom)])].map(E).join(", ")}</p>` : ""}
        <div class="row elec-addrow">
          ${isDiff || d.kind === "branchement" || d.kind === "sectionneur" ? btn("+ Prises", "quick", { id: d.id, v: "prises", cls: "small", title: "Ajouter un circuit de prises sous cet appareil" }) + btn("+ Éclairage", "quick", { id: d.id, v: "eclairage", cls: "small" }) + btn("+ Dédié", "quick", { id: d.id, v: "dedie", cls: "small" }) : ""}
          ${prot || d.kind === "autre" ? btn("+ Circuit", "addCirc", { id: d.id, cls: "small" }) : ""}
          ${btn("+ Appareil en aval", "addDev", { id: t.id, v: "disj", type: d.id, cls: "small" })}
        </div>
      </div></div>`;
  }
  function vCircuit(c) {
    const inst = I(), ix = Elec.idx(inst), i = circIdx(c.id), key = "c:" + c.id, pts = ix.pointsOf(c.id), P = `circuits.${i}.`;
    const protOpts = inst.devices.filter(d => !["compteur"].includes(d.kind)).map(d => [d.id, `${d.repere || ""} ${KINDS[d.kind] || d.kind}${d.In != null ? " " + fmtN(d.In) + " A" : ""}`]);
    const cab = c.cable || {};
    return `<details class="elec-node elec-circ" ${U.open.has(key) ? "open" : ""} data-o="${key}">
      <summary><span class="elec-letter">${E(c.lettre)}</span><b>${E(c.nom || USAGES[c.usage] || "Circuit")}</b><span class="note mono">${E([cab.type, (cab.cond || "") + fmtN(cab.section)].filter(Boolean).join(" "))}${cab.section ? " mm²" : ""} · ${pts.length} pt${pts.length > 1 ? "s" : ""}</span>${c.regime ? regBadge(c) : ""}</summary>
      <div class="elec-body"><div class="form">
        ${F("Lettre", P + "lettre")}${F("Nom", P + "nom", { ph: "ex. Prises cuisine" })}
        ${F("Usage", P + "usage", { t: "sel", opts: Object.entries(USAGES), empty: false })}
        ${c.usage === "dedie" ? F("Consommateur", P + "dedie", { t: "sel", opts: Object.entries(CONSO) }) : ""}
        ${c.usage === "tableau" ? F("Tableau alimenté", P + "alimenteTableau", { t: "sel", opts: inst.tableaux.map(x => [x.id, x.nom]) }) : ""}
        ${F("Protection", P + "device", { t: "sel", opts: protOpts, empty: false })}
        ${F("Câble", P + "cable.type", { t: "sel", opts: CABLES })}${F("Conducteurs", P + "cable.cond", { t: "sel", opts: CONDS })}
        ${F("Section", P + "cable.section", { t: "sel", opts: SECTIONS.map(s => [s, fmtN(s) + " mm²"]), dt: "num" })}
        ${F("Longueur", P + "cable.longueur", { t: "num", u: "m" })}${F("Mode de pose", P + "cable.pose", { list: "elec-poses" })}
        ${F("Régime", P + "regime", { t: "sel", opts: [["", "Hérité"], ...Object.entries(Elec.REGIMES)], empty: false })}
      </div>
      <div class="hd"><h4 class="elec-h4">Points du circuit ${E(c.lettre)}</h4><span class="note">ordre = numéro du repère</span></div>
      <div class="elec-pts">${pts.length ? pts.map((p, k) => vPoint(p, k, pts.length, c)).join("") : `<p class="note">Aucun point.</p>`}</div>
      <div class="row">${btn("+ Point", "addPt", { id: c.id, cls: "small" })}${btn("Renuméroter", "renum", { id: c.id, cls: "small" })}${btn("Voir sur le schéma", "see", { type: "circuit", id: c.id, cls: "small", dis: !has("openEditor") })}${btn("Supprimer le circuit", "del", { type: "circuit", id: c.id, cls: "small danger" })}</div>
      </div></details>`;
  }
  function vPoint(p, k, n, c) {
    const inst = I(), i = inst.points.findIndex(x => x.id === p.id), P = `points.${i}.`;
    const loc = inst.locaux.find(l => l.id === p.local), wet = loc && (loc.type === "sdb" || loc.type === "douche");
    return `<div class="elec-pt">
      <span class="elec-ref mono" title="Repère">${E(Elec.ref(p, inst))}</span>
      <label class="elec-pf w2"><span>Type</span>${ptKindSelect(P + "kind", p.kind)}</label>
      <label class="elec-pf w2"><span>Nom</span><input data-k="${P}nom" data-t="str" value="${E(p.nom)}" placeholder="—"></label>
      <label class="elec-pf w2"><span>Local</span><select data-k="${P}local" data-t="str">${optList(inst.locaux.map(l => [l.id, l.nom]), p.local)}</select></label>
      <label class="elec-pf"><span>Qté</span><input data-k="${P}qty" data-t="int" inputmode="numeric" value="${E(p.qty ?? 1)}"></label>
      <label class="elec-pf"><span>W</span><input data-k="${P}puissanceW" data-t="num" inputmode="decimal" value="${E(fmtN(p.puissanceW))}"></label>
      <label class="elec-pf"><span>IP</span><input data-k="${P}ip" data-t="str" value="${E(p.ip)}" placeholder="IP"></label>
      <label class="elec-pf"><span>Haut. cm</span><input data-k="${P}hauteurCm" data-t="num" inputmode="decimal" value="${E(fmtN(p.hauteurCm))}"></label>
      ${wet || p.volumeSdb != null ? `<label class="elec-pf"><span>Volume</span><select data-k="${P}volumeSdb" data-t="vol">${optList([[0, "0"], [1, "1"], [2, "2"], ["hors", "hors"]], p.volumeSdb)}</select></label>` : ""}
      <span class="elec-pact">${btn("", "ptUp", { id: p.id, cls: "small", dis: k === 0, aria: "Monter " + Elec.ref(p, inst), html: "↑" })}${btn("", "ptDown", { id: p.id, cls: "small", dis: k === n - 1, aria: "Descendre " + Elec.ref(p, inst), html: "↓" })}${btn("", "del", { type: "point", id: p.id, cls: "small danger", aria: "Supprimer " + Elec.ref(p, inst), html: "✕" })}</span>
    </div>`;
  }
  function vLocaux() {
    const inst = I();
    return `<section class="card section"><div class="hd"><h3>Locaux</h3>${btn("+ Local", "addLocal", { cls: "small" })}</div>
      ${inst.locaux.length ? `<div class="elec-locs">${inst.locaux.map((l, i) => `<div class="elec-loc">
        <label class="elec-pf w2"><span>Nom</span><input data-k="locaux.${i}.nom" data-t="str" value="${E(l.nom)}"></label>
        <label class="elec-pf"><span>Niveau</span><input data-k="locaux.${i}.niveau" data-t="str" value="${E(l.niveau)}" placeholder="Rez, Étage…"></label>
        <label class="elec-pf w2"><span>Type</span><select data-k="locaux.${i}.type" data-t="str">${optList(Object.entries(LOCAL_T), l.type)}</select></label>
        <span class="note">${inst.points.filter(p => p.local === l.id).length} pt(s)</span>
        ${btn("", "del", { type: "local", id: l.id, cls: "small danger", aria: "Supprimer " + l.nom, html: "✕" })}</div>`).join("")}</div>` : `<p class="note">Aucun local. Les locaux humides et spéciaux déclenchent les règles de la partie 7.</p>`}</section>`;
  }

  /* ---------- 4. Contrôles ---------- */
  function alertCard(a, compact) {
    const editing = U.justif === a.key, j = (I().justifs || {})[a.key];
    return `<article class="elec-acard ${a.gravite} ${a.statut === "justifie" ? "just" : ""}" aria-label="${E(Elec.GRAVITES[a.gravite] || a.gravite)} ${E(a.ref)}">
      <i aria-hidden="true"></i><div class="b">
      <div class="spread"><div class="row"><span class="tag">${E(a.ref || "—")}</span><b>${E(a.titre || "")}</b></div>${a.statut === "justifie" ? pill("ok", "Justifiée") : pill(GRAV_CLS[a.gravite], Elec.GRAVITES[a.gravite] || a.gravite)}</div>
      <div class="note">${E(objLabel(a))}${a.derogation ? " · dérogation " + E(a.derogation) : ""}</div>
      <p>${E(a.msg)}</p>
      ${a.fix && !compact ? `<p class="elec-fix"><b>Correction proposée :</b> ${E(a.fix)}</p>` : ""}
      ${j && !editing ? `<p class="elec-just"><b>Justification</b> (${fd(j.date)}) : ${E(j.texte)}</p>` : ""}
      ${editing ? `<label class="f full"><span>Justification (reprise dans le rapport)</span><textarea id="ej-txt" rows="3" placeholder="Pourquoi cet écart est acceptable ou déjà traité">${E(j ? j.texte : "")}</textarea></label>
        <div class="row">${btn("Enregistrer la justification", "justSave", { id: a.key, cls: "small primary" })}${btn("Annuler", "justCancel", { cls: "small" })}</div>` : ""}
      ${!compact && !editing ? `<div class="row">${has("openEditor") && a.scope !== "installation" ? btn("Voir sur le schéma", "seeAlert", { id: a.key, cls: "small" }) : ""}${j ? btn("Modifier la justification", "justEdit", { id: a.key, cls: "small" }) + btn("Rouvrir", "justDel", { id: a.key, cls: "small" }) : btn("Justifier", "justEdit", { id: a.key, cls: "small" })}</div>` : ""}
      </div></article>`;
  }
  function vQuestions() {
    const qs = has("questions") ? Elec.questions(I()) : [];
    if (!qs.length) return "";
    const R = I().reponses || {};
    const open = qs.filter(q => R[q.id] == null || R[q.id] === "").length;
    return `<details class="card elec-node elec-qs" ${U.open.has("qs") || open ? "open" : ""} data-o="qs"><summary><h3>Conditions de dérogation</h3><span class="note">${open ? open + " question(s) sans réponse" : "toutes répondues"}</span></summary>
      <div class="elec-body">${qs.map(q => { const opts = (q.options || ["oui", "non"]).map(o => Array.isArray(o) ? o : typeof o === "object" ? [o.v ?? o.value, o.l ?? o.label] : [o, o]); return `<label class="f full"><span>${E(q.texte)}</span><select data-k="reponses.${E(q.id)}" data-t="nul">${optList([...opts, ["inconnu", "Je ne sais pas"]], R[q.id])}</select></label>`; }).join("")}</div></details>`;
  }
  function vControles(al) {
    if (U.f.upg) return vUpgrade(al);
    const f = U.f, q = f.q.trim().toLowerCase();
    const list = al.filter(a => (!f.grav || a.gravite === f.grav) && (f.statut === "tous" || a.statut === f.statut) && (!f.reg || objRegime(a) === f.reg) && (!q || (a.ref + " " + a.titre + " " + a.msg + " " + objLabel(a)).toLowerCase().includes(q)));
    const ms = Elec.lastAnalysisMs;
    const groups = ["nc", "av", "rec"].map(g => [g, list.filter(a => a.gravite === g)]).filter(x => x[1].length);
    const anyOld = I().tableaux.some(t => t.regime && t.regime !== "nouveau") || [...I().devices, ...I().circuits].some(o => o.regime && o.regime !== "nouveau");
    return `${vQuestions()}
    <div class="toolbar elec-filters" role="search">
      <input type="search" aria-label="Rechercher une alerte" placeholder="Rechercher (article, message…)" data-f="q" value="${E(f.q)}">
      <select aria-label="Gravité" data-f="grav">${optList([["nc", "Non conformes"], ["av", "À vérifier"], ["rec", "Recommandations"]], f.grav).replace("—", "Toutes gravités")}</select>
      <select aria-label="Statut" data-f="statut">${optList([["ouvert", "Ouvertes"], ["justifie", "Justifiées"], ["tous", "Toutes"]], f.statut, false)}</select>
      <select aria-label="Régime" data-f="reg">${optList(Object.entries(REG_SHORT), f.reg).replace("—", "Tous régimes")}</select>
    </div>
    <div class="spread"><span class="note">${list.length} alerte(s) affichée(s) sur ${al.length}${ms != null ? ` · analyse en ${ms} ms` : ""} · ${(Elec.rules || []).length} règle(s)</span>${anyOld ? btn("Mise à niveau des parties anciennes", "upg", { cls: "small" }) : ""}</div>
    ${groups.length ? groups.map(([g, arr]) => {
      const parts = [...new Set(arr.map(a => a.partie || +(String(a.ref || "").split(".")[0]) || 0))].sort((a, b) => a - b);
      return `<section class="section"><h3 class="elec-gh ${g}">${E(GRAV_PL[g])} <span class="mono">${arr.length}</span></h3>
        ${parts.map(p => `<h4 class="elec-h4">Partie ${p || "?"}${PARTIES[p] ? " — " + E(PARTIES[p]) : ""}</h4><div class="elec-alerts">${arr.filter(a => (a.partie || +(String(a.ref || "").split(".")[0]) || 0) === p).map(a => alertCard(a)).join("")}</div>`).join("")}</section>`;
    }).join("") : `<div class="card empty">${al.length ? "Aucune alerte ne correspond aux filtres." : (Elec.rules || []).length ? "Aucune alerte : l'analyse ne relève aucun écart sur les données saisies." : "Aucune règle chargée pour l'instant."}</div>`}`;
  }
  function vUpgrade(al) {
    const gaps = upgradeGaps(I(), al), up = I().upgrades || {};
    U.gaps = gaps;
    const sel = gaps.filter(g => U.sel.has(g.key));
    return `<div class="spread"><div><h3>Mise à niveau</h3><p class="note">Écarts tolérés grâce aux dérogations de la partie 8 : ils deviendraient des alertes si les parties anciennes étaient remises au niveau du Livre 1.</p></div>${btn("← Retour aux contrôles", "upg", { cls: "small" })}</div>
    ${gaps.length ? `<div class="elec-alerts">${gaps.map(g => `<label class="elec-acard ${g.gravite} elec-gap"><i aria-hidden="true"></i><div class="b">
        <div class="spread"><div class="row"><input type="checkbox" data-e="gapSel" data-id="${E(g.key)}" ${U.sel.has(g.key) ? "checked" : ""} aria-label="Sélectionner"><span class="tag">${E(g.ref)}</span><b>${E(g.titre)}</b></div>
        <span class="row">${pill(GRAV_CLS[g.gravite], (Elec.GRAVITES[g.gravite] || g.gravite) + " (Livre 1)")}${g.toleree ? pill("neutral", "toléré : " + (Elec.GRAVITES[g.toleree] || g.toleree)) : pill("neutral", "toléré")}</span></div>
        <div class="note">${E(objLabel(g))}</div><p>${E(g.msg)}</p>${g.fix ? `<p class="elec-fix"><b>Pour la mise à niveau :</b> ${E(g.fix)}</p>` : ""}
        ${up[g.key] ? `<p class="note">Projet créé le ${fd(up[g.key].date)}.</p>` : ""}</div></label>`).join("")}</div>
      <div class="row">${btn(`Créer un projet (${sel.length})`, "mkProj", { cls: "primary", dis: !sel.length })}${btn("Tout sélectionner", "gapAll", { cls: "small" })}</div>` : `<div class="card empty">Aucun écart toléré : les parties anciennes respectent déjà les exigences du Livre 1 sur les points contrôlés automatiquement.</div>`}`;
  }

  /* ---------- 5. Couverture ---------- */
  function vCouverture() {
    const cov = Elec.coverage || [], f = U.f, cs = has("coverageStats") ? Elec.coverageStats() : { total: 0, traites: 0, taux: 0 };
    const q = f.covQ.trim().toLowerCase();
    const rows = cov.filter(c => (!f.covP || String(c.partie) === f.covP) && (!f.covS || c.statut === f.covS) && (!q || (c.article + " " + c.titre).toLowerCase().includes(q)));
    const by = s => cov.filter(c => c.statut === s).length;
    const SC = { auto: "ok", mesure: "warn", visuel: "warn", info: "neutral", na: "neutral" }, SL = { auto: "automatique", mesure: "mesure", visuel: "visuel", info: "information", na: "non applicable" };
    return `<div class="tiles"><div class="tile"><b class="mono">${cs.taux} %</b><span>articles applicables traités (${cs.traites}/${cs.total})</span></div>
      ${Object.keys(SL).map(s => `<div class="tile"><b>${by(s)}</b><span>${SL[s]}</span></div>`).join("")}</div>
    <div class="toolbar elec-filters"><input type="search" aria-label="Rechercher un article" placeholder="Article ou titre" data-f="covQ" value="${E(f.covQ)}">
      <select aria-label="Partie" data-f="covP">${optList(Object.entries(PARTIES).map(([k, v]) => [k, k + " — " + v]), f.covP).replace("—", "Toutes les parties")}</select>
      <select aria-label="Statut" data-f="covS">${optList(Object.entries(SL), f.covS).replace("—", "Tous statuts")}</select></div>
    ${cov.length ? `<div class="tbl-wrap"><table class="t elec-cov"><thead><tr><th>Article</th><th>Titre</th><th>Statut</th><th class="elec-hide-s">Règles</th></tr></thead><tbody>
      ${rows.slice(0, 400).map(c => `<tr><td class="mono">${E(c.article)}</td><td>${E(c.titre)}<div class="note elec-show-s">${(c.rules || []).length} règle(s)</div></td><td>${pill(SC[c.statut] || "neutral", SL[c.statut] || c.statut)}${c.statut !== "na" && c.statut !== "info" && !(c.rules || []).length ? ` <span class="pill bad" title="Article applicable sans règle">à couvrir</span>` : ""}</td><td class="elec-hide-s">${(c.rules || []).slice(0, 6).map(r => `<span class="tag">${E(r)}</span>`).join(" ")}${(c.rules || []).length > 6 ? ` <span class="note">+${c.rules.length - 6}</span>` : ""}</td></tr>`).join("")}
      </tbody></table></div><p class="note">${rows.length} article(s)${rows.length > 400 ? " (400 premiers affichés)" : ""}.</p>` : `<div class="card empty">Matrice de couverture pas encore chargée.</div>`}`;
  }

  /* ---------- 6. Validation ---------- */
  const VSTEPS = ["Alertes", "Mesures", "Contrôles visuels", "Concordance", "Validation"];
  function vValidation(al) {
    const inst = I(), s = U.vstep, ms = mesuresState(inst), co = concordance(inst), cv = canValidate(inst, al);
    const cl = has("checklist") ? Elec.checklist(inst) : [], V = inst.mesures.visuels || {};
    const vDone = cl.filter(c => V[c.id] === true || V[c.id] === false).length;
    const openNc = al.filter(a => a.statut === "ouvert" && a.gravite === "nc").length;
    const done = [!openNc, ms.ok, cl.length ? vDone === cl.length : true, co.n === 0, false];
    const stepper = `<ol class="elec-steps">${VSTEPS.map((l, k) => `<li><button type="button" data-e="vstep" data-v="${k}" aria-current="${k === s ? "step" : "false"}" class="${done[k] ? "done" : ""}"><span class="mono">${done[k] ? "✓" : k + 1}</span>${E(l)}</button></li>`).join("")}</ol>`;
    let body = "";
    if (s === 0) {
      const openAv = al.filter(a => a.statut === "ouvert" && a.gravite === "av");
      body = `<h3>1. Revue des alertes</h3>
        ${openNc ? `<div class="banner elec-ban bad"><span><b>${openNc} non-conformité(s) ouverte(s).</b> La validation reste bloquée tant qu'elles ne sont pas corrigées ou justifiées.</span>${btn("Voir les non-conformités", "goCtl", { v: "nc", cls: "small" })}</div>` : `<p>${pill("ok", "Aucune non-conformité ouverte")}</p>`}
        ${openAv.length ? `<p class="note">${openAv.length} point(s) « à vérifier » restent ouverts : complétez les données ou justifiez-les avant la visite.</p>` : ""}
        <div class="elec-alerts">${al.filter(a => a.statut === "ouvert" && a.gravite === "nc").slice(0, 10).map(a => alertCard(a, true)).join("")}</div>`;
    } else if (s === 1) {
      const seuil = ch => { const it = cl.find(c => c.mesure && c.mesure.champ === ch); return it && it.mesure.seuil != null ? ` (seuil : ${fmtN(it.mesure.seuil)} ${E(it.mesure.unite || "")} · ${E(it.ref)})` : ""; };
      body = `<h3>2. Mesures</h3><p class="note">Mesures réalisées hors tension (continuité, isolement) ou avec l'appareil adapté (terre, différentiels). En cas de doute, laissez faire l'organisme agréé.</p>
        <div class="form">${F("Résistance de dispersion de la terre" + seuil("terreR"), "mesures.terreR", { t: "num", u: "Ω" })}
          ${F("Continuité des conducteurs de protection et liaisons", "mesures.continuite.ok", { t: "sel", opts: [["true", "Vérifiée, conforme"], ["false", "Défaut constaté"]], dt: "boolsel" })}
          ${F("Remarque", "mesures.continuite.note", { ph: "ex. liaison équipotentielle SdB à refaire" })}</div>
        <h4 class="elec-h4">Isolement par circuit${seuil("isolement")} <span class="note">${ms.isoDone}/${ms.isoN}</span></h4>
        <div class="elec-meas">${inst.circuits.map(c => `<label class="elec-pf"><span><b class="mono">${E(c.lettre)}</b> ${E(clip(c.nom || USAGES[c.usage] || "", 24))}</span><span class="unit"><input data-k="mesures.isolement.${E(c.id)}" data-t="num" inputmode="decimal" value="${E(fmtN(getK(inst, "mesures.isolement." + c.id)))}"><em>MΩ</em></span></label>`).join("") || `<p class="note">Aucun circuit.</p>`}</div>
        <h4 class="elec-h4">Test des différentiels <span class="note">${ms.diffDone}/${ms.diffN}</span></h4>
        <div class="elec-diffs">${ms.diffs.map(d => { const P = "mesures.diffs." + d.id; const x = getK(inst, P) || {}; return `<div class="elec-diff"><div><span class="tag">${E(d.repere)}</span> ${E(fmtN(d.idn) || "?")} mA ${E(d.typeDiff || "")}</div>
          <label class="f check"><input type="checkbox" data-k="${E(P)}.test" data-t="bool" ${x.test ? "checked" : ""}> Bouton test et déclenchement OK</label>
          <label class="elec-pf"><span>Temps</span><span class="unit"><input data-k="${E(P)}.tms" data-t="num" inputmode="decimal" value="${E(fmtN(x.tms))}"><em>ms</em></span></label>
          <label class="elec-pf"><span>Courant</span><span class="unit"><input data-k="${E(P)}.ima" data-t="num" inputmode="decimal" value="${E(fmtN(x.ima))}"><em>mA</em></span></label></div>`; }).join("") || `<p class="note">Aucun différentiel décrit.</p>`}</div>`;
    } else if (s === 2) {
      body = `<h3>3. Contrôles visuels</h3><p class="note">${vDone}/${cl.length} point(s) renseigné(s). Les points en écart sont repris dans le rapport.</p>
        ${cl.length ? `<div class="elec-check">${cl.map(c => { const v = V[c.id]; return `<div class="elec-ci"><div><span class="tag">${E(c.ref)}</span> <b>${E(c.titre)}</b>${c.kind === "mesure" ? ` <span class="pill neutral">mesure</span>` : ""}<div class="note">${E(c.consigne)}</div></div>
          <div class="row elec-seg" role="group" aria-label="${E(c.titre)}">${btn("Conforme", "vis", { id: c.id, v: "1", cls: "small" + (v === true ? " on ok" : "") })}${btn("Écart", "vis", { id: c.id, v: "0", cls: "small" + (v === false ? " on bad" : "") })}${v != null ? btn("Effacer", "vis", { id: c.id, v: "", cls: "small" }) : ""}</div></div>`; }).join("")}</div>` : `<div class="empty">Aucun point de contrôle manuel n'est encore défini par les règles.</div>`}`;
    } else if (s === 3) {
      const ref = p => Elec.ref(p, inst);
      body = `<h3>4. Concordance des documents</h3><p class="note">Le schéma unifilaire, le plan de position et le plan de tableau doivent décrire la même installation.</p>
        ${!co.plans ? `<p class="banner">Aucun plan de position importé : les points ne peuvent pas être localisés.</p>` : ""}
        <dl class="kv elec-conc">
          <dt>Points sans position sur le plan</dt><dd>${co.pointsSansPos.length ? co.pointsSansPos.slice(0, 60).map(p => `<span class="tag">${E(ref(p))}</span>`).join(" ") + (co.pointsSansPos.length > 60 ? " …" : "") : pill("ok", "aucun")}</dd>
          <dt>Appareils hors du plan de tableau (débordement)</dt><dd>${co.devSansPlace.length ? co.devSansPlace.map(d => `<span class="tag">${E(d.repere || d.kind)}</span>`).join(" ") : pill("ok", "aucun")}</dd>
          <dt>Circuits sans point</dt><dd>${co.circSansPoint.length ? co.circSansPoint.map(c => `<span class="tag">${E(c.lettre)}</span>`).join(" ") : pill("ok", "aucun")}</dd>
          <dt>Points sans local</dt><dd>${co.pointsSansLocal.length ? co.pointsSansLocal.length + " point(s)" : pill("ok", "aucun")}</dd></dl>
        <div class="row">${has("openEditor") ? btn("Placer les points (plan de position)", "editor", { v: "position" }) + btn("Plan de tableau", "editor", { v: "tableau" }) : soon("Éditeur graphique")}</div>`;
    } else {
      const b = bilanOf(inst, al);
      body = `<h3>5. Validation</h3>
        <dl class="kv"><dt>Non conformes ouvertes</dt><dd>${b.nc}</dd><dt>À vérifier ouvertes</dt><dd>${b.av}</dd><dt>Recommandations</dt><dd>${b.rec}</dd><dt>Justifiées</dt><dd>${b.justifiees}</dd>
          <dt>Mesures</dt><dd>${ms.ok ? pill("ok", "complètes") : pill("warn", "incomplètes")}</dd><dt>Contrôles visuels</dt><dd>${b.visuelsOk} conforme(s), ${b.visuelsEcarts} écart(s) sur ${b.visuelsN}</dd>
          <dt>Concordance</dt><dd>${b.concordance ? b.concordance + " élément(s) à reprendre" : "complète"}</dd><dt>Couverture</dt><dd>${b.couverture} %</dd></dl>
        ${cv.ok ? `<p class="note">La validation fige une révision (instantané en lecture seule) qui sert de base au rapport d'autocontrôle.</p>` : `<div class="banner elec-ban bad"><span>Validation impossible : ${E(cv.why.join(", "))}.</span></div>`}
        <div class="row">${btn("Valider et figer la révision", "validate", { cls: "primary", dis: !cv.ok })}${has("pdfAutocontrole") ? btn("Rapport d'autocontrôle", "pdfAuto") : soon("Rapport d'autocontrôle")}</div>`;
    }
    return `${stepper}<div class="card section elec-vbody">${body}
      <div class="spread elec-wiznav">${btn("← Étape précédente", "vstep", { v: s - 1, dis: s === 0 })}${s < 4 ? btn("Étape suivante →", "vstep", { v: s + 1, cls: "primary" }) : ""}</div></div>
      ${vCartouche()}
      ${vPv()}`;
  }
  // Cartouche des schémas et plans (3.1.2.1 : nom, qualité, n° TVA du responsable de l'exécution des travaux ; 3.1.2 : numéro, version)
  const QUALITES = ["Propriétaire", "Installateur électricien", "Entrepreneur", "Bureau d'études"];
  function vCartouche() {
    const ca = I().cartouche || {}, miss = [!String(ca.auteur || "").trim() && "responsable", !String(ca.qualite || "").trim() && "qualité", !String(ca.version || "").trim() && "version"].filter(Boolean);
    return `<section class="card section" id="elec-cartouche" aria-labelledby="elec-cart-h"><div class="hd"><h3 id="elec-cart-h">Cartouche et responsable</h3>${miss.length ? pill("warn", "À compléter : " + miss.join(", ")) : pill("ok", "Complet")}</div>
      <p class="note">Repris dans le cartouche du dossier PDF (schéma unifilaire, plans de position et de tableau) et dans le rapport d'autocontrôle (RGIE 3.1.2.1).</p>
      <datalist id="elec-qualites">${QUALITES.map(q => `<option value="${E(q)}">`).join("")}</datalist>
      <div class="form">${F("Responsable de l'exécution des travaux (nom)", "cartouche.auteur", { ph: "Nom et prénom ou société" })}${F("Qualité", "cartouche.qualite", { list: "elec-qualites", ph: "ex. Propriétaire" })}
        ${F("N° TVA (si d'application)", "cartouche.tva", { ph: "BE0123.456.789" })}${F("Propriétaire", "cartouche.proprietaire")}
        ${F("Numéro du dossier", "cartouche.numero", { ph: "ex. EL-2026-01" })}${F("Version des schémas", "cartouche.version", { ph: "ex. 1" })}
        ${F("Remarques du cartouche", "cartouche.remarques", { t: "area", rows: 2 })}</div></section>`;
  }
  function vPv() {
    const inst = I(), pv = inst.pv, ready = pv.date && pv.organisme && pv.resultat;
    const prop = proposeNextVisit(inst);
    return `<section class="card section"><div class="hd"><h3>Après la visite de l'organisme agréé</h3>${pv.resultat ? pill(pv.resultat === "conforme" ? "ok" : "bad", pv.resultat === "conforme" ? "Conforme" : "Non conforme") : ""}</div>
      <datalist id="elec-orgs">${ORGANISMES.map(o => `<option value="${E(o)}">`).join("")}</datalist>
      <div class="form">${F("Date de la visite", "pv.date", { t: "date" })}${F("Organisme agréé", "pv.organisme", { list: "elec-orgs" })}
        ${F("Résultat", "pv.resultat", { t: "sel", opts: [["conforme", "Conforme"], ["non-conforme", "Non conforme"]] })}
        <label class="f" for="ek_pv_prochaineVisite"><span>Prochaine visite</span><span class="unit"><input type="date" id="ek_pv_prochaineVisite" data-k="pv.prochaineVisite" data-t="str" value="${E(pv.prochaineVisite)}">${prop && prop !== pv.prochaineVisite ? btn("", "pvProp", { v: prop, cls: "small", html: "Proposer " + E(fd(prop)), title: has("prochaineVisite") ? "Échéance calculée par les règles" : "Proposition usuelle (25 ans si conforme, 12 mois si non conforme) : vérifiez sur le PV" }) : ""}</span></label></div>
      <div class="row">${pv.blob ? `<a class="btn" href="${E(blobUrl(pv.blob))}" target="_blank" rel="noopener">Ouvrir le PV${pv.nom ? " (" + E(clip(pv.nom, 28)) + ")" : ""}</a>${btn("Retirer", "pvRm", { cls: "small danger" })}` : ""}
        ${S.assets ? `<label class="btn"><input type="file" accept="application/pdf,image/*" data-e="pvFile" hidden>${pv.blob ? "Remplacer le PV" : "Joindre le PV (PDF ou photo)"}</label>` : `<span class="note">Ajout de fichiers indisponible ici.</span>`}</div>
      <div class="row">${btn(pv.interventionId ? "Intervention créée ✓ (recréer)" : "Créer l'intervention dans le DIU", "pvInt", { dis: !ready })}${btn(pv.entretienId ? "Visite ajoutée aux entretiens ✓" : "Ajouter la visite aux entretiens", "pvEnt", { dis: !ready || !pv.prochaineVisite })}</div>
      ${!ready ? `<p class="note">Renseignez la date, l'organisme et le résultat pour reporter la visite dans le carnet.</p>` : ""}</section>`;
  }

  /* ---------- 7. Révisions ---------- */
  function vRevisions() {
    const vs = I().validations.slice().reverse();
    return `<p class="note">Chaque validation fige une copie complète de l'installation (lecture seule). Elle sert de référence au rapport d'autocontrôle et au contrôle de l'organisme.</p>
    ${vs.length ? `<div class="list">${vs.map(v => { const b = v.bilan || {}; return `<button type="button" class="item" data-e="rev" data-id="${E(v.rev)}"><span class="stripe" style="background:var(--${b.nc ? "bad" : "ok"})"></span>
      <span><span class="t">Révision du ${E(fd(v.date))}</span><span class="s"><span class="tag">${E(v.rev)}</span><span>${b.circuits ?? "?"} circuit(s) · ${b.points ?? "?"} point(s)</span><span>${b.nc ?? 0} NC · ${b.av ?? 0} à vérifier · ${b.justifiees ?? 0} justifiée(s)</span></span></span>
      <span class="r">${pill(b.mesures ? "ok" : "warn", b.mesures ? "mesures complètes" : "mesures partielles")}</span></button>`; }).join("")}</div>` : `<div class="card empty">Aucune révision validée. Le parcours « Validation » en crée une.</div>`}`;
  }
  async function showRevision(id) {
    let r;
    try { r = await S.db.doc("elecrev/" + id).get(); } catch (e) { toast("Révision illisible : " + (e.message || e), 4000); return; }
    if (!r.exists) { toast("Révision introuvable."); return; }
    const d = r.data(), ins = Elec.normalize(d.inst), b = d.bilan || {}, ix = Elec.idx(ins);
    const rows = ins.circuits.slice().sort((x, y) => String(x.lettre).localeCompare(String(y.lettre), "fr", { numeric: true })).map(c => { const p = ix.protOfCircuit(c.id); return `<tr><td class="mono">${E(c.lettre)}</td><td>${E(c.nom || USAGES[c.usage] || "")}</td><td class="mono">${E(p ? (p.repere || "") + " " + devSummary(p) : "—")}</td><td class="mono">${E([c.cable && c.cable.type, c.cable && (c.cable.cond || "") + fmtN(c.cable.section)].filter(Boolean).join(" "))}</td><td>${ix.pointsOf(c.id).length}</td></tr>`; }).join("");
    Elec.invalidate();
    modal(`<div class="spread"><h3>Révision ${E(id)} — ${E(fd(d.date))}</h3><button class="btn small" data-x>Fermer</button></div>
      <dl class="kv"><dt>Adresse</dt><dd>${E(ins.adresse || "—")}</dd><dt>Bilan</dt><dd>${b.nc ?? 0} NC · ${b.av ?? 0} à vérifier · ${b.rec ?? 0} recommandation(s) · ${b.justifiees ?? 0} justifiée(s)</dd>
        <dt>Mesures</dt><dd>${b.mesures ? "complètes" : "partielles"}${b.terreR != null ? " · terre " + fmtN(b.terreR) + " Ω" : ""}</dd><dt>Tableaux</dt><dd>${ins.tableaux.map(t => E(t.nom)).join(", ") || "—"}</dd></dl>
      <div class="tbl-wrap"><table class="t" style="min-width:520px"><thead><tr><th>Circuit</th><th>Nom</th><th>Protection</th><th>Câble</th><th>Points</th></tr></thead><tbody>${rows || `<tr><td colspan="5">Aucun circuit.</td></tr>`}</tbody></table></div>
      <div class="row">${S.downloads ? `<button class="btn small" data-json>Exporter en JSON</button>` : ""}</div>`, m => {
      m.querySelector("[data-x]").onclick = closeModal;
      const j = m.querySelector("[data-json]"); if (j) j.onclick = async () => { try { await S.downloads.save({ filename: `installation_electrique_${id}.json`, data: JSON.stringify(d, null, 1) }); } catch (e) { if (e.code !== "declined") toast("Téléchargement impossible."); } };
    });
  }

  /* ====================== Actions ====================== */
  function commit(full = true) { Elec.save(I()); if (full) rerender(); }
  let quiet = false;
  const saveQuiet = () => { quiet = true; try { Elec.save(I()); } finally { quiet = false; } softRefresh(); };

  function quickModal(devId, preset) {
    const inst = I(), pr = PRESETS[preset], par = Elec.idx(inst).dev(devId);
    const tri = inst.raccord.reseau === "3N400" || inst.raccord.reseau === "3x230";
    modal(`<h3>${E(pr.label)} sous ${E(par.repere || "")} ${E(KINDS[par.kind] || "")}</h3>
      <p class="note">Valeurs usuelles pré-remplies : l'analyse signale ensuite tout écart au RGIE.</p>
      <form class="form" id="eqf">
        <label class="f"><span>Nom du circuit</span><input name="nom" value="${E(pr.nom)}" placeholder="${preset === "dedie" ? "ex. Lave-linge" : ""}"></label>
        ${preset === "dedie" ? `<label class="f"><span>Appareil</span><select name="dedie">${optList(Object.entries(CONSO), "lave-linge", false)}</select></label>` : ""}
        <label class="f"><span>Disjoncteur</span><span class="unit"><input name="In" inputmode="decimal" value="${pr.In}"><em>A</em></span></label>
        <label class="f"><span>Pôles</span><select name="poles">${optList([[2, "2P"], ...(tri ? [[3, "3P"], [4, "4P"]] : [])], 2, false)}</select></label>
        <label class="f"><span>Section</span><select name="section">${optList(SECTIONS.map(s => [s, fmtN(s) + " mm²"]), pr.section, false)}</select></label>
        <label class="f"><span>Câble</span><select name="type">${optList(CABLES, "XVB", false)}</select></label>
        <label class="f"><span>${preset === "eclairage" ? "Points lumineux à créer" : preset === "dedie" ? "Point à créer" : "Prises à créer"}</span><input name="nb" inputmode="numeric" value="${preset === "dedie" ? 1 : 0}"></label>
        <label class="f"><span>Local</span><select name="local">${optList(inst.locaux.map(l => [l.id, l.nom]), "")}</select></label>
      </form>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Annuler</button><button class="btn primary" data-ok>Ajouter le circuit</button></div>`, m => {
      const fm = m.querySelector("#eqf");
      const dd = fm.elements.dedie;
      if (dd) dd.onchange = () => { const d = DEDIE_DEF[dd.value]; if (d) { fm.elements.In.value = d[0]; fm.elements.section.value = d[1]; } if (!fm.elements.nom.value || Object.values(CONSO).includes(fm.elements.nom.value)) fm.elements.nom.value = CONSO[dd.value] || ""; };
      if (dd) dd.onchange();
      m.querySelector("[data-x]").onclick = closeModal;
      const ok = () => {
        const g = n => fm.elements[n] && fm.elements[n].value;
        const r = quickCircuit(I(), devId, { preset, nom: g("nom"), dedie: g("dedie") || "", In: num(g("In")), poles: +g("poles"), section: num(g("section")), type: g("type"), nb: Math.round(num(g("nb")) || 0), local: g("local") });
        closeModal();
        if (r) { U.open.add("c:" + r.circuit.id); commit(); toast(`Circuit ${r.circuit.lettre} ajouté`); }
      };
      m.querySelector("[data-ok]").onclick = ok;
      fm.onsubmit = e => { e.preventDefault(); ok(); };
      fm.elements.nom.focus();
    });
  }
  function projModal() {
    const gaps = (U.gaps || []).filter(g => U.sel.has(g.key)); if (!gaps.length) return;
    const nc = gaps.some(g => g.gravite === "nc");
    const tabs = [...new Set(gaps.map(g => { const ix = Elec.idx(I()); const o = ix.dev(g.objId) || ix.circ(g.objId) || ix.point(g.objId); const t = o && (o.tableau ? ix.tab(o.tableau) : o.device ? ix.tab((ix.dev(o.device) || {}).tableau) : o.circuit ? ix.tab((ix.dev((ix.circ(o.circuit) || {}).device) || {}).tableau) : null); return t ? t.nom : ""; }).filter(Boolean))];
    const titre = "Mise à niveau électrique" + (tabs.length === 1 ? " — " + tabs[0] : "");
    const resume = "Écarts tolérés (partie 8 du RGIE) à remettre au niveau du Livre 1 :\n" + gaps.map(g => `• ${g.ref} ${g.titre} — ${objLabel(g)} : ${g.msg}${g.fix ? " (correction : " + g.fix + ")" : ""}`).join("\n");
    modal(`<h3>Créer un projet de mise à niveau</h3>
      <div class="form"><label class="f full"><span>Titre</span><input id="ep-t" value="${E(titre)}"></label>
        <label class="f"><span>Priorité</span><select id="ep-p">${optList(["Haute", "Moyenne", "Basse"], nc ? "Haute" : "Moyenne", false)}</select></label>
        <label class="f full"><span>Résumé</span><textarea id="ep-r" rows="7">${E(resume)}</textarea></label></div>
      <div class="row" style="justify-content:flex-end"><button class="btn" data-x>Annuler</button><button class="btn primary" data-ok>Créer le projet</button></div>`, m => {
      m.querySelector("[data-x]").onclick = closeModal;
      m.querySelector("[data-ok]").onclick = async () => {
        const t = m.querySelector("#ep-t").value.trim() || titre, p = m.querySelector("#ep-p").value, r = m.querySelector("#ep-r").value;
        try {
          const ref = S.db.collection("projets").doc();
          await ref.set({ titre: t, statut: "Idée", priorite: p, lot: "Électricité", resume: r, journal: [], devis: [], calculs: [], taches: [], liens: [], fichiers: [], createdAt: isoNow() });
          const inst = I(); inst.upgrades = inst.upgrades || {};
          gaps.forEach(g => { inst.upgrades[g.key] = { projet: ref.id, date: today() }; });
          U.sel.clear(); closeModal(); commit(); toast("Projet créé dans « Projets ».");
        } catch (e) { toast("Création du projet impossible : " + (e.message || e), 4500); }
      };
    });
  }
  async function pvUpload(file) {
    if (!S.assets) { toast("Ajout de fichiers indisponible ici."); return; }
    toast("Envoi du PV…", 1500);
    try {
      const b = typeof shrinkImage === "function" ? await shrinkImage(file, 2200) : file;
      const r = await S.assets.upload(b);
      Object.assign(I().pv, { blob: r.id, nom: file.name, type: r.contentType || b.type || file.type });
      commit(); toast("PV joint.");
    } catch (e) { toast("Échec de l'envoi du PV.", 4000); }
  }
  async function pvIntervention() {
    const inst = I(), pv = inst.pv, last = inst.validations.at(-1);
    const res = pv.resultat === "conforme" ? "Conforme" : "Non conforme";
    const d = {
      numero: typeof nextNumero === "function" ? nextNumero(pv.date) : "", typeId: "std-elec", lot: "Électricité", statut: "Terminée",
      titre: `Contrôle RGIE de l'installation électrique (${pv.organisme})`, dateDebut: pv.date, dateFin: pv.date, localisation: inst.tableaux.map(t => t.nom).join(", "),
      executant: pv.organisme, bce: "", cout: "", garantie: "", coordinateur: "",
      champs: { tableau: inst.tableaux.map(t => (t.repere ? t.repere + " " : "") + t.nom).join(", "), circuits: inst.circuits.map(c => c.lettre + (c.nom ? " " + c.nom : "")).join(", "), schemaMaj: inst.validations.length > 0, rgieDate: pv.date, rgieOrganisme: pv.organisme, rgieResultat: res },
      libres: [{ label: "Prochaine visite", valeur: fd(pv.prochaineVisite) }, ...(last ? [{ label: "Révision du carnet électrique", valeur: last.rev }] : [])],
      description: `Visite de contrôle de l'installation électrique par ${pv.organisme} le ${fd(pv.date)}. Résultat : ${res.toLowerCase()}.${pv.prochaineVisite ? " Prochaine visite : " + fd(pv.prochaineVisite) + "." : ""}${last ? " Schémas et plans : révision " + last.rev + " du " + fd(last.date) + "." : ""}`,
      caches: "", risques: "", entretien: pv.prochaineVisite ? `Prochaine visite de contrôle avant le ${fd(pv.prochaineVisite)}.` : "",
      pieces: { attestations: !!pv.blob, plans: inst.validations.length > 0 }, photos: pv.blob ? [{ id: pv.blob, name: pv.nom || "PV de contrôle", type: pv.type || "application/pdf", legende: "Procès-verbal de contrôle RGIE" }] : [],
      createdAt: isoNow(), updatedAt: isoNow()
    };
    try { const ref = S.db.collection("interventions").doc(); await ref.set(d); pv.interventionId = ref.id; commit(); toast("Intervention créée" + (d.numero ? " (fiche " + d.numero + ")" : "") + "."); }
    catch (e) { toast("Création de l'intervention impossible : " + (e.message || e), 4500); }
  }
  async function pvEntretien() {
    const inst = I(), pv = inst.pv, months = monthsBetween(pv.date, pv.prochaineVisite) || 300;
    const res = pv.resultat === "conforme" ? "Conforme" : "Non conforme";
    const hist = { date: pv.date, par: pv.organisme, cout: "", remarques: "Contrôle RGIE : " + res.toLowerCase() };
    const all = Object.values((S.data && S.data.entretiens) || {});
    const ex = (pv.entretienId && all.find(e => e.id === pv.entretienId)) || all.find(e => e.lot === "Électricité" && /RGIE|électrique/i.test(e.element || ""));
    try {
      if (ex) {
        const d = clone(ex); delete d.id; d.historique = d.historique || [];
        if (!d.historique.some(h => h.date === pv.date)) d.historique.unshift(hist);
        d.frequence = String(months); d.prestataire = pv.organisme; d.updatedAt = isoNow();
        if (pv.blob) { d.fichiers = d.fichiers || []; if (!d.fichiers.some(f => f.id === pv.blob)) d.fichiers.push({ id: pv.blob, name: pv.nom || "PV de contrôle", type: pv.type || "application/pdf", legende: "PV du " + fd(pv.date) }); }
        await S.db.collection("entretiens").doc(ex.id).set(d); pv.entretienId = ex.id;
      } else {
        const ref = S.db.collection("entretiens").doc();
        await ref.set({ element: "Contrôle de l'installation électrique (RGIE)", lot: "Électricité", frequence: String(months), prestataire: pv.organisme, dateRef: "", premiere: "", obligatoire: true, notes: "Visite de contrôle par un organisme agréé (RGIE Livre 1, partie 6). Préparer le dossier : schémas, plans et rapport d'autocontrôle du module Électricité.", historique: [hist], fichiers: pv.blob ? [{ id: pv.blob, name: pv.nom || "PV de contrôle", type: pv.type || "application/pdf", legende: "PV du " + fd(pv.date) }] : [], createdAt: isoNow(), updatedAt: isoNow() });
        pv.entretienId = ref.id;
      }
      commit(); toast(`Visite ajoutée aux entretiens (prochaine échéance ${fd(addMonthsIso(pv.date, months))}).`, 3500);
    } catch (e) { toast("Ajout aux entretiens impossible : " + (e.message || e), 4500); }
  }
  async function doValidate() {
    const inst = I(), al = alerts(), cv = canValidate(inst, al);
    if (!cv.ok) { toast("Validation impossible : " + cv.why.join(", ")); return; }
    if (!(await confirmBox("Valider l'installation et figer une révision ?", "Valider"))) return;
    try {
      if (Elec.flush) await Elec.flush();
      const bilan = bilanOf(inst, al);
      const rev = await Elec.snapshot(inst, bilan);
      const v = { date: isoNow(), rev, bilan };
      inst.validations.push(v);
      if (has("fingerprint")) v.fp = Elec.fingerprint(inst);
      Elec.save(inst); v.maj = inst.maj;
      U.tab = "revisions"; rerender(); toast("Révision " + rev + " validée.");
    } catch (e) { toast("Validation impossible : " + (e.message || e), 4500); }
  }
  function openEd(view, sel) {
    if (!has("openEditor")) return;
    try { Elec.openEditor(view, sel ? { select: sel } : {}); if (sel) setTimeout(() => Elec.emit("select", sel), 60); } catch (e) { console.error(e); toast("Ouverture de l'éditeur impossible."); }
  }

  async function onClick(ev) {
    const el = ev.target.closest("[data-e]"); if (!el || !U.root.contains(el) || el.disabled) return;
    const a = el.dataset.e, id = el.dataset.id, v = el.dataset.v, inst = I();
    if (el.tagName === "INPUT") return; // fichiers et cases gérés par change
    if (el.tagName === "A") ev.preventDefault();
    const q = Q[U.wiz];
    switch (a) {
      case "tab": U.tab = v; U.f.upg = false; rerender(); break;
      case "goCtl": U.tab = "controles"; U.f.upg = false; if (v === "justifie") { U.f.statut = "justifie"; U.f.grav = ""; } else { U.f.statut = "ouvert"; U.f.grav = v || ""; } rerender(); break;
      // questionnaire
      case "qSet": { setK(inst, q.path, v); markQ(inst, q.id, false); if (q.id === "anciennete" && REG_FROM_ANC[v] && inst.tableaux[0]) inst.tableaux[0].regime = REG_FROM_ANC[v]; if (q.id === "calibre") { const br = inst.devices.find(d => d.kind === "branchement"); if (br) br.In = num(v); } commit(false); if (U.wiz < Q.length - 1) U.wiz++; rerender(); focusQ(); break; }
      case "qToggle": { const arr = new Set(getK(inst, q.path) || []); arr.has(v) ? arr.delete(v) : arr.add(v); setK(inst, q.path, [...arr]); markQ(inst, q.id, false); commit(); break; }
      case "qChip": { setK(inst, q.path, q.type === "num" ? num(v) : v); markQ(inst, q.id, false); if (q.id === "calibre") { const br = inst.devices.find(d => d.kind === "branchement"); if (br) br.In = num(v); } commit(); break; }
      case "qUnknown": { if (q.type === "multi") setK(inst, q.path, []); else if (q.type === "fields") q.fields.forEach(f => setK(inst, f.path, f.t === "bool" ? false : f.t === "sel" ? getK(inst, f.path) : null)); else setK(inst, q.path, q.type === "num" ? null : ""); markQ(inst, q.id, true); commit(false); if (U.wiz < Q.length - 1) U.wiz++; rerender(); focusQ(); break; }
      case "qNone": { if (q.type === "multi") setK(inst, q.path, []); else q.fields.forEach(f => setK(inst, f.path, f.t === "bool" ? false : f.t === "sel" ? getK(inst, f.path) : null)); markQ(inst, q.id, false); commit(false); if (U.wiz < Q.length - 1) U.wiz++; rerender(); focusQ(); break; }
      case "qPrev": U.wiz = Math.max(0, U.wiz - 1); rerender(); focusQ(); break;
      case "qNext": if (qAnswered(inst, q) && !wizOf(inst).repondu.includes(q.id) && !qUnknown(inst, q)) markQ(inst, q.id, false); U.wiz = Math.min(Q.length - 1, U.wiz + 1); commit(false); rerender(); focusQ(); break;
      case "qGo": U.wiz = +v; rerender(); focusQ(); break;
      case "qFinish": { if (qAnswered(inst, q)) markQ(inst, q.id, false); const o = ensureOrigin(inst); wizOf(inst).fini = today(); U.open.add("d:" + o.branchement.id); U.tab = "install"; commit(); toast("Origine de l'installation en place : ajoutez différentiels et circuits."); break; }
      case "mkOrigin": ensureOrigin(inst); commit(); break;
      // installation
      case "addTab": { const t = { id: Elec.newId("t"), nom: "Tableau divisionnaire " + inst.tableaux.length, repere: "+TD" + inst.tableaux.length, local: "", rangees: 2, modules: 13, ip: "", regime: (inst.tableaux[0] && inst.tableaux[0].regime) || "nouveau", alimentePar: null }; inst.tableaux.push(t); U.open.add("t:" + t.id); commit(); break; }
      case "addDev": {
        const tb = inst.tableaux.find(t => t.id === id) || {};
        const parent = el.dataset.type || tb.alimentePar || (inst.devices.find(d => d.tableau === id && d.kind === "branchement") || {}).id || null;
        const d = newDevice(inst, v === "diff" ? { tableau: id, parent, kind: "diff", poles: 2, In: 40, idn: 30, typeDiff: "A" } : { tableau: id, parent, kind: v || "disj", poles: 2, In: 16, courbe: "C", pdc: 6 });
        U.open.add("d:" + d.id); commit(); break; }
      case "quick": quickModal(id, v); break;
      case "addCirc": { const c = newCircuit(inst, { device: id, nom: "" }); U.open.add("c:" + c.id); commit(); break; }
      case "addPt": { const c = Elec.idx(inst).circ(id); newPoint(inst, id, { kind: c && c.usage === "eclairage" ? "lampe" : c && c.usage === "dedie" ? ((DEDIE_DEF[c.dedie] || [])[2] || "autre") : "prise" }); commit(); break; }
      case "renum": Elec.renumber(inst, id); commit(); toast("Points renumérotés."); break;
      case "ptUp": case "ptDown": { const p = inst.points.find(x => x.id === id); if (!p) break; Elec.renumber(inst, p.circuit); const sib = Elec.idx(inst).pointsOf(p.circuit); const k = sib.indexOf(p), j = a === "ptUp" ? k - 1 : k + 1; if (j < 0 || j >= sib.length) break; const o = sib[j].ordre; sib[j].ordre = p.ordre; p.ordre = o; Elec.invalidate(); commit(); break; }
      case "addLocal": inst.locaux.push({ id: Elec.newId("l"), nom: "Local " + (inst.locaux.length + 1), niveau: "", type: "sec" }); commit(); break;
      case "del": {
        const T = el.dataset.type, ix = Elec.idx(inst);
        const what = { tableau: () => `le tableau « ${(ix.tab(id) || {}).nom} » et ses appareils, circuits et points`, device: () => { const n = ix.circuitsUnder(id).length; return `l'appareil ${(ix.dev(id) || {}).repere || ""}${n ? ` et ${n} circuit(s) en aval avec leurs points` : ""}`; }, circuit: () => `le circuit ${(ix.circ(id) || {}).lettre} et ses ${ix.pointsOf(id).length} point(s)`, point: () => `le point ${ix.point(id) ? Elec.ref(ix.point(id), inst) : ""}`, local: () => `le local « ${(ix.local(id) || {}).nom} »` }[T];
        if (!(await confirmBox(`Supprimer ${what ? what() : "cet élément"} ?`))) break;
        const circ = T === "point" ? (ix.point(id) || {}).circuit : null;
        Elec.remove(inst, T, id); if (circ) Elec.renumber(inst, circ); commit(); break;
      }
      case "editor": openEd(v || "uni", id ? { type: v === "tableau" ? "tableau" : "device", id } : null); break;
      case "see": openEd(el.dataset.type === "tableau" ? "tableau" : "uni", { type: el.dataset.type, id }); break;
      case "seeAlert": { const al = alerts().find(x => x.key === id); if (al) { const ty = objType(al); openEd(ty === "tableau" ? "tableau" : "uni", { type: ty, id: al.objId }); } break; }
      case "assistant": try { Elec.openAssistant(); } catch (e) { console.error(e); } break;
      case "pdfDossier": try { await Elec.pdfDossier(inst); } catch (e) { console.error(e); toast("Dossier PDF impossible : " + (e.message || e), 4000); } break;
      case "pdfAuto": try { await Elec.pdfAutocontrole(inst); } catch (e) { console.error(e); toast("Rapport impossible : " + (e.message || e), 4000); } break;
      // contrôles
      case "justEdit": U.justif = id; render(); { const t = U.root.querySelector("#ej-txt"); if (t) t.focus(); } break;
      case "justCancel": U.justif = null; rerender(); break;
      case "justSave": { const t = U.root.querySelector("#ej-txt"), txt = t ? t.value.trim() : ""; if (!txt) { toast("Écrivez la justification."); break; } inst.justifs[id] = { texte: txt, date: today() }; U.justif = null; commit(); toast("Alerte justifiée."); break; }
      case "justDel": delete inst.justifs[id]; commit(); break;
      case "upg": U.f.upg = !U.f.upg; U.sel.clear(); rerender(); break;
      case "gapAll": (U.gaps || []).forEach(g => U.sel.add(g.key)); rerender(); break;
      case "mkProj": projModal(); break;
      // validation
      case "vstep": U.vstep = Math.max(0, Math.min(4, +v)); rerender(); break;
      case "vis": { const V = inst.mesures.visuels = inst.mesures.visuels || {}; if (v === "") delete V[id]; else V[id] = v === "1"; commit(); break; }
      case "validate": await doValidate(); break;
      case "pvProp": inst.pv.prochaineVisite = v; commit(); break;
      case "pvRm": if (await confirmBox("Retirer le PV joint ?", "Retirer")) { inst.pv.blob = null; inst.pv.nom = ""; commit(); } break;
      case "pvInt": if (!inst.pv.interventionId || (await confirmBox("Une intervention a déjà été créée pour ce PV. En créer une nouvelle ?", "Créer"))) await pvIntervention(); break;
      case "pvEnt": await pvEntretien(); break;
      case "rev": await showRevision(id); break;
    }
  }
  function focusQ() { requestAnimationFrame(() => requestAnimationFrame(() => { const h = U.root && U.root.querySelector("#eq-title"); if (h) h.focus({ preventScroll: false }); })); }

  function onInput(ev) {
    const el = ev.target;
    if (el.dataset.f) { U.f[el.dataset.f] = el.value; if (ev.type === "change" || el.type === "search") { clearTimeout(U.fT); U.fT = setTimeout(rerender, ev.type === "change" ? 0 : 200); } return; }
    if (!el.dataset.k) return;
    const t = el.dataset.t || "str";
    let v;
    if (t === "boolsel") v = el.value === "" ? null : el.value === "true";
    else if (el.type === "radio") { if (!el.checked) return; v = el.value; }
    else v = conv(t, el.value, el);
    if (/\.ip$/.test(el.dataset.k) && ev.type === "change" && has("normIp")) { v = Elec.normIp(v); if (el.value !== v) el.value = v; }
    setK(I(), el.dataset.k, v);
    // effets de bord du questionnaire
    const q = Q.find(x => x.path === el.dataset.k || (x.fields || []).some(f => f.path === el.dataset.k));
    if (q && U.tab === "raccord") markQ(I(), q.id, false);
    if (el.dataset.k === "raccord.calibre") { const br = I().devices.find(d => d.kind === "branchement"); if (br) br.In = v; }
    if (/^(devices|circuits|points|tableaux|locaux)\./.test(el.dataset.k)) Elec.invalidate();
    const text = el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && !["checkbox", "radio", "date"].includes(el.type));
    if (ev.type === "input" && text) { saveQuiet(); return; }
    if (ev.type === "change" && text) { saveQuiet(); if (/\.(lettre|nom|repere|label|In|idn|section|courbe|pdc)$/.test(el.dataset.k) || /^cartouche\./.test(el.dataset.k)) rerender(); return; }
    commit();
  }
  async function onChange(ev) {
    const el = ev.target;
    if (el.dataset.e === "digitize" && el.files && el.files.length) { const files = [...el.files]; el.value = ""; try { await Elec.digitize(files); } catch (e) { console.error(e); toast("Numérisation impossible : " + (e.message || e), 4000); } return; }
    if (el.dataset.e === "pvFile" && el.files && el.files[0]) { const f = el.files[0]; el.value = ""; await pvUpload(f); return; }
    if (el.dataset.e === "gapSel") { el.checked ? U.sel.add(el.dataset.id) : U.sel.delete(el.dataset.id); const b = U.root.querySelector('[data-e="mkProj"]'); if (b) { b.disabled = !U.sel.size; b.textContent = `Créer un projet (${U.sel.size})`; } return; }
    onInput(ev);
  }
  function onKey(ev) {
    const el = ev.target;
    if (el.getAttribute && el.getAttribute("role") === "tab" && (ev.key === "ArrowRight" || ev.key === "ArrowLeft" || ev.key === "Home" || ev.key === "End")) {
      ev.preventDefault();
      const k = TABS.findIndex(t => t[0] === el.dataset.v), n = TABS.length;
      const j = ev.key === "Home" ? 0 : ev.key === "End" ? n - 1 : (k + (ev.key === "ArrowRight" ? 1 : -1) + n) % n;
      U.tab = TABS[j][0]; U.f.upg = false; render(); const b = U.root.querySelector(`#etab-${TABS[j][0]}`); if (b) b.focus();
    }
    if (ev.key === "Enter" && el.tagName === "INPUT" && el.dataset.k && U.tab === "raccord" && !ev.isComposing) { ev.preventDefault(); el.dispatchEvent(new Event("change", { bubbles: true })); const nx = U.root.querySelector('[data-e="qNext"],[data-e="qFinish"]'); if (nx) nx.click(); }
  }
  function onToggle(ev) { const d = ev.target; if (!d.dataset || !d.dataset.o) return; d.open ? U.open.add(d.dataset.o) : U.open.delete(d.dataset.o); }

  /* ====================== Styles ====================== */
  const CSS_TXT = `
.elec{display:flex;flex-direction:column;gap:16px}
.elec .btn{min-height:40px}
.elec .btn.small{min-height:40px;padding:6px 12px}
.elec .btn.on{background:var(--plan);border-color:var(--plan);color:#fff}
.elec .btn.on.ok{background:var(--ok);border-color:var(--ok)} .elec .btn.on.bad{background:var(--bad);border-color:var(--bad)}
.elec input,.elec select{min-height:40px}
.elec h4,.elec-h4{margin:6px 0 2px;font-size:.8rem;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--plan)}
.elec-head{display:flex;justify-content:space-between;gap:10px;align-items:flex-end;flex-wrap:wrap}
.elec-kick{font-family:var(--font-mono);font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:var(--plan);overflow-wrap:anywhere}
.elec-tabs{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--line);margin:0 -16px;padding:0 16px}
.elec-tabs::-webkit-scrollbar{display:none}
.elec-tabs button{flex:none;background:none;border:0;border-bottom:2px solid transparent;padding:8px 12px;min-height:44px;font:inherit;font-weight:500;font-size:.93rem;color:var(--muted);cursor:pointer;display:inline-flex;gap:6px;align-items:center}
.elec-tabs button[aria-selected="true"]{color:var(--ink);border-bottom-color:var(--plan)}
.elec-badge{font-family:var(--font-mono);font-size:.72rem;font-weight:600;border-radius:999px;padding:0 6px;min-width:20px;text-align:center;color:#fff;line-height:18px}
.elec-badge.bad{background:var(--bad)} .elec-badge.warn{background:var(--warn)}
.elec-panel{display:flex;flex-direction:column;gap:16px;min-width:0}
.elec-soon{font-size:.7rem;font-family:var(--font-mono);text-transform:uppercase;letter-spacing:.05em;border:1px solid currentColor;border-radius:4px;padding:0 4px}
.elec-plan{background-color:var(--surface);background-image:linear-gradient(color-mix(in srgb,var(--plan) 7%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,var(--plan) 7%,transparent) 1px,transparent 1px);background-size:18px 18px;background-position:-1px -1px}
.elec-tiles .tile{font:inherit;text-align:left;cursor:pointer}
.elec-tiles .tile:hover{border-color:var(--muted)}
.elec-actions{display:flex;flex-wrap:wrap;gap:8px}
.elec-actions > *{flex:1 1 180px;justify-content:center}
.elec-ban{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.elec-ban.bad{border-color:var(--bad);background:color-mix(in srgb,var(--bad) 8%,var(--surface))}
/* questionnaire */
.elec-wiz h3{font-size:1.15rem}
.elec-wiz h3:focus{outline:none}
.elec-prog{height:4px;background:var(--line);border-radius:2px;overflow:hidden}
.elec-prog>span{display:block;height:100%;background:var(--plan)}
.elec-opts{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(230px,1fr))}
.elec-opt{text-align:left;border:1px solid var(--line);background:var(--surface);border-radius:8px;padding:10px 12px;min-height:52px;font:inherit;color:var(--ink);cursor:pointer;display:flex;flex-direction:column;gap:2px;justify-content:center}
.elec-opt:hover{border-color:var(--muted)}
.elec-opt small{color:var(--muted);font-size:.82rem}
.elec-opt[aria-pressed="true"]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);background:color-mix(in srgb,var(--accent) 8%,var(--surface))}
.elec-wiznav{border-top:1px solid var(--line);padding-top:12px}
.elec-qsum{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:8px;overflow:hidden}
.elec-qrow{display:grid;grid-template-columns:28px minmax(0,1.2fr) minmax(0,1fr);gap:10px;align-items:center;padding:8px 12px;min-height:44px;border:0;border-top:1px solid var(--line);background:var(--surface);color:var(--ink);font:inherit;font-size:.9rem;text-align:left;cursor:pointer}
.elec-qrow:first-child{border-top:0}
.elec-qrow:hover,.elec-qrow.on{background:var(--surface-2)}
.elec-qrow .mono{color:var(--muted);font-size:.8rem}
.elec-unk{color:var(--warn);font-style:italic}
/* installation */
.elec-node{border:1px solid var(--line);border-radius:8px;background:var(--surface)}
.elec-node>summary{list-style:none;display:flex;gap:6px 10px;align-items:center;flex-wrap:wrap;padding:8px 12px;min-height:44px;cursor:pointer}
.elec-node>summary::-webkit-details-marker{display:none}
.elec-node>summary::before{content:"";width:7px;height:7px;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(-45deg);margin-right:2px;flex:none}
.elec-node[open]>summary::before{transform:rotate(45deg)}
.elec-node>summary h3{font-size:1rem}
.elec-body .form{grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px 12px}
.elec-body{padding:4px 12px 12px;display:flex;flex-direction:column;gap:10px;border-top:1px dashed var(--line)}
.elec-tree{display:flex;flex-direction:column;gap:6px}
.elec-nd{display:flex;flex-direction:column;gap:6px}
.elec-kids{margin-left:12px;padding-left:10px;border-left:1.5px dashed color-mix(in srgb,var(--plan) 45%,var(--line));display:flex;flex-direction:column;gap:6px}
.elec-kids:empty{display:none}
.elec-dev>summary{background:color-mix(in srgb,var(--plan) 5%,var(--surface));border-radius:8px}
.elec-dev.k-diff>summary,.elec-dev.k-disjdiff>summary{box-shadow:inset 3px 0 0 var(--plan)}
.elec-letter{font-family:var(--font-mono);font-weight:600;background:var(--plan);color:var(--surface);border-radius:5px;min-width:26px;height:26px;display:inline-grid;place-items:center;padding:0 5px}
.elec-addrow{gap:6px}
.elec-reg{font-family:var(--font-mono);font-size:.72rem;border-radius:4px;padding:1px 6px;border:1px solid var(--line);color:var(--muted)}
.elec-reg.r-ancien{color:var(--bad);border-color:currentColor}.elec-reg.r-ancienRGIE{color:var(--warn);border-color:currentColor}
.elec-regs{border:1px solid var(--line);border-radius:8px;padding:8px 10px 10px;margin:0;display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}
.elec-regs legend{font-size:.86rem;color:var(--muted);font-weight:500;padding:0 4px}
.elec-regopt{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-radius:8px;padding:10px;cursor:pointer}
.elec-regopt.on{border-color:var(--plan);box-shadow:inset 0 0 0 1px var(--plan)}
.elec-regopt input{width:18px;height:18px;min-height:0;margin-top:2px;accent-color:var(--plan);flex:none}
.elec-regopt span{display:flex;flex-direction:column;gap:2px;font-size:.88rem}
.elec-regopt small{color:var(--muted);font-size:.8rem}
.elec-pts,.elec-locs{display:flex;flex-direction:column;gap:6px}
.elec-pt,.elec-loc{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:flex-end;padding:8px;border:1px solid var(--line);border-radius:8px;background:var(--surface-2)}
.elec-pf{display:flex;flex-direction:column;gap:2px;font-size:.74rem;color:var(--muted);flex:1 1 60px;min-width:56px}
.elec-pf.w2{flex:2 1 140px}
.elec-pf .unit{display:flex;align-items:center;gap:6px}
.elec-pf .unit em{font-style:normal;color:var(--muted);font-family:var(--font-mono);font-size:.82rem}
.elec-pf input,.elec-pf select{padding:6px 8px}
.elec-ref{align-self:center;font-weight:600;min-width:38px;height:40px;display:grid;place-items:center;border:1.5px solid var(--plan);color:var(--plan);border-radius:6px;padding:0 6px}
.elec-pact{display:flex;gap:4px;margin-left:auto}
.elec-pact .btn{min-width:40px;justify-content:center;padding:6px}
/* contrôles */
.elec-filters input[type=search]{flex:2 1 200px}
.elec-filters select{flex:1 1 140px;min-width:0}
.elec-gh{display:flex;gap:8px;align-items:center}
.elec-gh.nc{color:var(--bad)}.elec-gh.av{color:var(--warn)}.elec-gh.rec{color:var(--plan)}
.elec-alerts{display:flex;flex-direction:column;gap:8px}
.elec-acard{display:grid;grid-template-columns:4px minmax(0,1fr);gap:0 12px;border:1px solid var(--line);border-radius:8px;background:var(--surface);overflow:hidden}
.elec-acard>i{background:var(--bad)} .elec-acard.av>i{background:var(--warn)} .elec-acard.rec>i{background:var(--plan)} .elec-acard.just>i{background:var(--ok)}
.elec-acard .b{padding:10px 12px 10px 0;display:flex;flex-direction:column;gap:6px;min-width:0}
.elec-acard p{margin:0;overflow-wrap:anywhere}
.elec-fix{font-size:.9rem;border-left:2px solid var(--plan);padding-left:8px}
.elec-just{font-size:.9rem;border-left:2px solid var(--ok);padding-left:8px}
.elec-gap{cursor:pointer}
.elec-qs>summary h3{margin-right:auto}
/* validation */
.elec-steps{list-style:none;margin:0;padding:0;display:flex;gap:4px;overflow-x:auto;scrollbar-width:none}
.elec-steps li{flex:1 0 auto}
.elec-steps button{width:100%;display:flex;gap:8px;align-items:center;justify-content:center;min-height:44px;padding:6px 10px;border:1px solid var(--line);background:var(--surface);color:var(--muted);border-radius:8px;font:inherit;font-size:.88rem;cursor:pointer;white-space:nowrap}
.elec-steps button .mono{width:22px;height:22px;border-radius:50%;display:inline-grid;place-items:center;border:1.5px solid currentColor;font-size:.75rem}
.elec-steps button[aria-current="step"]{color:var(--ink);border-color:var(--plan);box-shadow:inset 0 -2px 0 var(--plan)}
.elec-steps button.done .mono{background:var(--ok);border-color:var(--ok);color:#fff}
.elec-meas{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
.elec-meas .elec-pf span b{color:var(--ink)}
.elec-diffs,.elec-check{display:flex;flex-direction:column;gap:8px}
.elec-diff{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:flex-end;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--surface-2)}
.elec-diff>div:first-child{flex:1 1 100%}
.elec-diff .f.check{flex:1 1 100%;min-height:40px}
.elec-diff .elec-pf{flex:1 1 120px}
.elec-ci{display:flex;gap:10px;justify-content:space-between;align-items:center;flex-wrap:wrap;padding:10px;border:1px solid var(--line);border-radius:8px}
.elec-ci>div:first-child{flex:1 1 260px;min-width:0}
.elec-seg{flex:none;gap:6px}
.elec-conc dd{display:flex;flex-wrap:wrap;gap:4px}
.elec-cov td{padding:8px}
.elec-show-s{display:none}
@media (max-width:640px){
  .elec-hide-s{display:none}.elec-show-s{display:block}
  table.t.elec-cov{min-width:0}
  .elec-qrow{grid-template-columns:26px 1fr}
  .elec-qrow>span:last-child{grid-column:2;font-size:.85rem}
  .elec-kids{margin-left:3px;padding-left:6px}
  .elec-body{padding:4px 8px 10px}
  .elec-node>summary{padding:8px}
  .elec-pt,.elec-loc{padding:6px;gap:6px}
  .elec-pf.w2{flex:2 1 120px}
  .elec-steps li{flex:0 0 auto}
  .elec-steps button{font-size:.82rem}
  .elec-actions>*{flex:1 1 140px}
  .elec-opts{grid-template-columns:1fr}
}
@media (pointer:coarse){.elec .btn,.elec .btn.small,.elec input,.elec select{min-height:44px}}
`;

  /* ====================== Montage ====================== */
  // Quitter la vue #elec ferme proprement l'éditeur (enregistrement compris), l'assistant et la numérisation.
  function leaveElec() {
    const X = window.Elec; if (!X) return;
    try { if (X.editorState && X.editorState() && X.closeEditor) X.closeEditor(); } catch (e) { console.error(e); }
    try { if (X.closeAssistant) X.closeAssistant(); } catch (e) { console.error(e); }
    try { if (X.closeDigitize) X.closeDigitize(true); } catch (e) { console.error(e); }
    try { if (X.flush) X.flush(); } catch (e) { console.error(e); }
  }
  Elec.ui.leaveElec = leaveElec;
  const isElecHash = () => /^#elec(\/|$)/.test(location.hash || "");
  Elec.mount = async root => {
    if (!root) return;
    U.root = root;
    if (!U.hashBound) { U.hashBound = true; window.addEventListener("hashchange", () => { if (!isElecHash()) leaveElec(); }); }
    Elec.css("ui", CSS_TXT);
    if (!root.dataset.elecBound) {
      root.dataset.elecBound = "1";
      root.addEventListener("click", e => { onClick(e).catch(err => { console.error(err); toast("Action impossible : " + (err.message || err), 4000); }); });
      root.addEventListener("input", onInput);
      root.addEventListener("change", e => { onChange(e).catch(err => console.error(err)); });
      root.addEventListener("keydown", onKey);
      root.addEventListener("toggle", onToggle, true);
    }
    if (U.off) U.off();
    U.off = Elec.on("change", () => { if (quiet) return; if (!U.root || !U.root.isConnected) { if (U.off) { U.off(); U.off = null; } return; } rerender(); });
    try {
      if (!U.loaded || !Elec.inst) { await Elec.load(); U.loaded = true; }
      else if (Elec.flush) await Elec.flush();
    } catch (e) { console.error(e); root.innerHTML = `<div class="empty">Lecture de l'installation impossible (${esc(e.message || e)}).</div>`; return; }
    if (U.root !== root) return; // remonté entre-temps
    const inst = I(), w = wizOf(inst);
    if (!U.started) {
      U.started = true;
      if (!w.fini && !inst.tableaux.length && !inst.devices.length) { U.tab = "raccord"; U.wiz = Math.max(0, Q.findIndex(q => !qAnswered(inst, q))); }
    }
    render();
  };
})();
