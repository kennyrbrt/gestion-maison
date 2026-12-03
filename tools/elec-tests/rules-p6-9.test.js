// Tests des règles des parties 6 à 9 (app/elec/rules-p6-9.js) : un cas conforme et un non conforme par règle auto.
const assert = require("assert");
const fs = require("fs"), path = require("path");

// Installation de base « nouveau », conforme pour l'essentiel.
function base(E) {
  const i = E.blank();
  i.adresse = "Rue de l'Essai 1, 4020 Liège";
  Object.assign(i.raccord, { grd: "RESA", reseau: "2x230", calibre: 40, travaux: "existante", sectionEntree: 16 });
  i.raccord.terre.R = 20;
  i.pv.date = "2024-05-01"; i.pv.resultat = "conforme";
  i.locaux = [{ id: "l1", nom: "Cuisine", type: "sec" }, { id: "l2", nom: "Salle de bain", type: "sdb" }, { id: "l3", nom: "Jardin", type: "exterieur" }, { id: "l4", nom: "Séjour", type: "sec" }];
  i.tableaux = [{ id: "t1", nom: "Tableau principal", repere: "+TP", local: "l1", rangees: 4, modules: 13, regime: "nouveau", alimentePar: null }];
  i.devices = [
    { id: "d0", tableau: "t1", parent: null, kind: "branchement", repere: "-QA0", poles: 2, In: 40 },
    { id: "ds", tableau: "t1", parent: "d0", kind: "sectionneur", repere: "-QS1", poles: 2, In: 40 },
    { id: "d1", tableau: "t1", parent: "ds", kind: "diff", repere: "-FB1", poles: 2, In: 40, idn: 300, typeDiff: "A" },
    { id: "d2", tableau: "t1", parent: "d1", kind: "diff", repere: "-FB2", poles: 2, In: 40, idn: 30, typeDiff: "A" }
  ];
  i.circuits = []; i.points = [];
  i.vues.position.pos = { x: { plan: "p", x: 0, y: 0 } };
  return i;
}
let n = 0;
// Ajoute un circuit protégé par un disjoncteur sous `parent`, avec ses points.
function circ(i, parent, o = {}) {
  n++;
  const did = "q" + n, cid = "c" + n;
  i.devices.push({ id: did, tableau: o.tableau || "t1", parent, kind: o.protKind || "disj", repere: "-QF" + n, poles: 2, In: o.In === undefined ? 16 : o.In, courbe: "C", pdc: 6 });
  i.circuits.push({ id: cid, lettre: o.lettre || String.fromCharCode(64 + (n % 26 || 26)), nom: o.nom || "Circuit " + n, device: did, usage: o.usage || "prises", dedie: o.dedie || "", cable: Object.assign({ type: "XVB", cond: "3G", section: 2.5 }, o.cable || {}), regime: o.regime || null });
  (o.pts || []).forEach((p, k) => i.points.push(Object.assign({ id: cid + "p" + k, circuit: cid, ordre: k + 1, qty: 1, local: "l1" }, p)));
  return { cid, did };
}
const run = (E, i) => { i.maj = String(Math.random()); E.invalidate(); return E.analyze(i); };
const of = (E, i, id) => run(E, i).filter(r => r.ruleId === id);
const bad = (E, i, id, g = "nc") => { const r = of(E, i, id); assert.ok(r.some(x => x.gravite === g), id + " : attendu " + g + ", obtenu " + JSON.stringify(r.map(x => x.gravite + " " + x.msg))); return r; };
const ok = (E, i, id) => { const r = of(E, i, id).filter(x => x.gravite !== "rec"); assert.equal(r.length, 0, id + " : alerte inattendue " + JSON.stringify(r.map(x => x.msg))); };
const has = (E, id) => E.rules.some(r => r.id === id);

module.exports = t => {
  // ───── Partie 6 ─────
  t("6.4.1 contrôle de conformité requis (neuve)", ({ Elec: E }) => {
    const i = base(E); i.raccord.travaux = "neuve"; i.pv.date = ""; bad(E, i, "p6-controle-conformite", "av");
    i.pv.date = "2026-11-02"; ok(E, i, "p6-controle-conformite");
  });
  t("6.4.7.3 modification importante → contrôle", ({ Elec: E }) => {
    const i = base(E); i.raccord.travaux = "extension"; i.reponses["modif-importante"] = "oui"; bad(E, i, "p6-controle-conformite", "av");
    i.reponses["modif-importante"] = "non"; ok(E, i, "p6-controle-conformite");
  });
  t("6.5.2 échéance de visite (25 ans)", ({ Elec: E }) => {
    const i = base(E); i.pv.date = "1990-01-01"; bad(E, i, "p6-visite-echeance");
    i.pv.date = "2020-01-01"; ok(E, i, "p6-visite-echeance");
    const v = E.prochaineVisite(i); assert.equal(v.annees, 25); assert.equal(v.date, "2045-01-01"); assert.equal(v.ref, "6.5.2");
  });
  t("prochaineVisite : infractions, ancien, sans rapport", ({ Elec: E }) => {
    const i = base(E); i.pv.resultat = "Non conforme"; let v = E.prochaineVisite(i); assert.equal(v.annees, 1); assert.equal(v.date, "2025-05-01");
    i.pv = { date: "", resultat: "", prochaineVisite: "" }; i.tableaux[0].regime = "ancien"; v = E.prochaineVisite(i); assert.equal(v.ref, "8.4");
    i.tableaux[0].regime = "nouveau"; v = E.prochaineVisite(i); assert.equal(v.ref, "6.4.1");
  });
  t("9.1.3.2 suites d'un rapport avec infractions", ({ Elec: E }) => {
    const i = base(E); i.pv.resultat = "non conforme"; bad(E, i, "p6-infractions-suivi");
    i.pv.resultat = "conforme"; ok(E, i, "p6-infractions-suivi");
  });
  t("6.4.5.1 isolement (règle propre ou p5-isolement)", ({ Elec: E }) => {
    const id = "p5-isolement";
    const i = base(E); const { cid } = circ(i, "d2", { pts: [{ kind: "prise" }] });
    i.mesures.isolement[cid] = 0.2; bad(E, i, id);
    i.mesures.isolement[cid] = 50; ok(E, i, id);
  });
  t("6.5.7.2 essai des différentiels", ({ Elec: E }) => {
    const i = base(E); i.mesures.diffs.d2 = { test: false }; bad(E, i, "p5-ddr-essai");
    i.mesures.diffs.d2 = { test: true, ima: 20 }; ok(E, i, "p5-ddr-essai");
  });
  t("6.4.6.4 continuité PE", ({ Elec: E }) => {
    const i = base(E); i.mesures.continuite = { ok: false, note: "" }; bad(E, i, "p5-continuite-pe");
    i.mesures.continuite.ok = true; ok(E, i, "p5-continuite-pe");
  });
  t("9.1.2 dossier : schéma unifilaire", ({ Elec: E }) => {
    const i = base(E); bad(E, i, "p6-dossier", "av");
    circ(i, "d2", { pts: [{ kind: "prise" }] }); ok(E, i, "p6-dossier");
  });

  // ───── Partie 7 — salle de bain ─────
  t("7.1.3.2 volume à préciser", ({ Elec: E }) => {
    const i = base(E); circ(i, "d2", { pts: [{ kind: "lampe", local: "l2", ip: "IPX4" }] }); bad(E, i, "p7-sdb-volume-manquant", "av");
    i.points[0].volumeSdb = "hors"; ok(E, i, "p7-sdb-volume-manquant");
  });
  t("7.1.5.2 prise en volume interdit (0 et 1) / volume 2 sans 10 mA", ({ Elec: E }) => {
    const i = base(E); circ(i, "d2", { pts: [{ kind: "prise", local: "l2", volumeSdb: 1 }] });
    bad(E, i, "p7-sdb-materiel-volume");
    i.points[0].volumeSdb = 0; bad(E, i, "p7-sdb-materiel-volume");
    i.points[0].volumeSdb = 2; bad(E, i, "p7-sdb-materiel-volume");              // 30 mA ne suffit pas en volume 2
    i.points[0].volumeSdb = "hors"; ok(E, i, "p7-sdb-materiel-volume");
  });
  t("7.1.5.2 volume 2 : prise sous 10 mA admise ; interrupteur BT en volume 1 interdit", ({ Elec: E }) => {
    const i = base(E);
    i.devices.push({ id: "d10", tableau: "t1", parent: "d1", kind: "diff", repere: "-FB3", poles: 2, In: 40, idn: 10, typeDiff: "A" });
    circ(i, "d10", { pts: [{ kind: "prise", local: "l2", volumeSdb: 2 }] }); ok(E, i, "p7-sdb-materiel-volume");
    const j = base(E); circ(j, "d2", { usage: "eclairage", pts: [{ kind: "interrupteur", local: "l2", volumeSdb: 1 }] }); bad(E, j, "p7-sdb-materiel-volume");
  });
  t("7.1.5.1 IP selon le volume", ({ Elec: E }) => {
    const i = base(E); circ(i, "d2", { usage: "eclairage", pts: [{ kind: "lampe", local: "l2", volumeSdb: 1, ip: "IPX2" }] }); bad(E, i, "p7-sdb-ip");
    i.points[0].ip = "IP44"; ok(E, i, "p7-sdb-ip");
  });
  t("7.1.4.3 différentiel 30 mA hors du lieu et en aval de l'origine", ({ Elec: E }) => {
    const i = base(E); circ(i, "d2", { pts: [{ kind: "lampe", local: "l2", volumeSdb: "hors" }] }); ok(E, i, "p7-sdb-ddr");
    i.tableaux[0].local = "l2"; bad(E, i, "p7-sdb-ddr");
  });
  t("7.1.5.2 tableau en volume 0/1/2", ({ Elec: E }) => {
    const i = base(E); i.tableaux[0].volumeSdb = 1; bad(E, i, "p7-sdb-tableau");
    delete i.tableaux[0].volumeSdb; ok(E, i, "p7-sdb-tableau");
  });
  t("7.1.4.5 chauffage encastré en volume 0", ({ Elec: E }) => {
    const i = base(E); circ(i, "d2", { usage: "dedie", pts: [{ kind: "chauffage", nom: "Chauffage sol", local: "l2", volumeSdb: 0 }] }); bad(E, i, "p7-sdb-chauffage-v0");
    i.points[0].volumeSdb = 2; ok(E, i, "p7-sdb-chauffage-v0");
  });
  t("7.1.5.2 e canalisation armée : nouveau nc, ancien et ancien RGIE selon conditions", ({ Elec: E }) => {
    const i = base(E); circ(i, "d2", { cable: { type: "VFVB" }, pts: [{ kind: "lampe", local: "l2", volumeSdb: "hors" }] });
    bad(E, i, "p7-sdb-canalisation-metal");
    i.circuits[0].cable.type = "XVB"; ok(E, i, "p7-sdb-canalisation-metal");
    i.circuits[0].cable.type = "VFVB"; i.tableaux[0].regime = "ancien";
    ok(E, i, "p7-sdb-canalisation-metal");
    bad(E, i, "p7-sdb-canalisation-metal-derog-ancien", "av");
    i.reponses["d821-sdb-1m"] = "non"; bad(E, i, "p7-sdb-canalisation-metal-derog-ancien");
    i.reponses["d821-sdb-1m"] = "oui"; ok(E, i, "p7-sdb-canalisation-metal-derog-ancien");
    i.tableaux[0].regime = "ancienRGIE";
    i.reponses["d822-date"] = "à partir du 04/09/2013"; bad(E, i, "p7-sdb-canalisation-metal-derog-ancienrgie");
    i.reponses["d822-date"] = "avant le 17/05/1986"; ok(E, i, "p7-sdb-canalisation-metal-derog-ancienrgie");
  });

  // ───── 7.4 extérieur ─────
  t("7.4.2.1 extérieur : R × IΔn ≤ 25 V", ({ Elec: E }) => {
    const i = base(E); i.raccord.terre.R = 100; circ(i, "d1", { usage: "eclairage", pts: [{ kind: "projecteur", local: "l3", ip: "IP65" }] }); bad(E, i, "p7-ext-ul25");
    const j = base(E); j.raccord.terre.R = 100; circ(j, "d2", { usage: "eclairage", pts: [{ kind: "projecteur", local: "l3", ip: "IP65" }] }); ok(E, j, "p7-ext-ul25");
  });
  t("7.4.3.1 extérieur : IP", ({ Elec: E }) => {
    const i = base(E); circ(i, "d2", { pts: [{ kind: "prise-etanche", local: "l3", ip: "IPX0" }] }); bad(E, i, "p7-ext-ip");
    i.points[0].ip = "IP44"; ok(E, i, "p7-ext-ip");
  });

  // ───── 7.22 borne ─────
  function borne(E, o = {}) {
    const i = base(E);
    i.devices.push({ id: "dB", tableau: "t1", parent: "d1", kind: "diff", repere: "-FB9", poles: 2, In: 40, idn: 30, typeDiff: o.type || "B" });
    circ(i, o.shared ? "d2" : "dB", { nom: "Borne VE", usage: "dedie", dedie: "borne", In: o.In === undefined ? 32 : o.In, cable: { section: 6 }, pts: [Object.assign({ kind: "borne", local: "l3", ip: "IP54" }, o.pt || {})].concat(o.extra || []) });
    if (o.shared) circ(i, "d2", { pts: [{ kind: "prise" }] });
    i.raccord.borne.kw = 7.4;
    return i;
  }
  t("7.22.1 borne déclarée mais absente", ({ Elec: E }) => {
    const i = base(E); i.raccord.borne.kw = 7.4; bad(E, i, "p7-borne-declaree", "av");
    ok(E, borne(E), "p7-borne-declaree");
  });
  t("7.22.3 circuit dédié", ({ Elec: E }) => {
    bad(E, borne(E, { extra: [{ kind: "lampe", local: "l3", ip: "IP65" }] }), "p7-borne-circuit-dedie");
    bad(E, borne(E, { extra: [{ kind: "prise", local: "l3", ip: "IP44" }] }), "p7-borne-circuit-dedie");
    ok(E, borne(E), "p7-borne-circuit-dedie");
  });
  t("7.22.4.1 borne sans différentiel adapté", ({ Elec: E }) => {
    const i = borne(E, { shared: true, type: "A" });
    i.reponses["borne-ddr-integre"] = "non"; i.reponses["borne-rdc-dd"] = "non";
    const r = bad(E, i, "p7-borne-ddr"); assert.ok(r.length >= 2);
    const j = borne(E, { type: "A" }); bad(E, j, "p7-borne-ddr", "av");           // type A sans réponse sur la détection DC
    j.reponses["borne-rdc-dd"] = "oui"; ok(E, j, "p7-borne-ddr");
    ok(E, borne(E, { type: "B" }), "p7-borne-ddr");
    const k = borne(E); k.reponses["borne-avant-2022"] = "oui"; k.devices.find(d => d.id === "dB").typeDiff = "AC"; ok(E, k, "p7-borne-ddr");
  });
  t("7.22.4.2 surintensités", ({ Elec: E }) => {
    bad(E, borne(E, { In: null }), "p7-borne-surintensite", "av");
    ok(E, borne(E), "p7-borne-surintensite");
  });
  t("7.22.5.1 IP44 à ciel ouvert", ({ Elec: E }) => {
    bad(E, borne(E, { pt: { ip: "IP21" } }), "p7-borne-ip");
    ok(E, borne(E), "p7-borne-ip");
  });

  // ───── 7.112 PV ─────
  t("7.112.1 champ ≤ 10 kVA", ({ Elec: E }) => {
    const i = base(E); i.raccord.production.pv.onduleurKva = 12; bad(E, i, "p7-pv-perimetre", "av");
    i.raccord.production.pv.onduleurKva = 5; ok(E, i, "p7-pv-perimetre");
  });
  t("7.112.4 données PV au rapport", ({ Elec: E }) => {
    const i = base(E); i.raccord.production.pv.kwc = 4; bad(E, i, "p7-pv-donnees", "av");
    i.devices.push({ id: "o1", tableau: "t1", parent: "d1", kind: "onduleur", repere: "-TB1", marque: "SMA", ref: "SB4.0" }); ok(E, i, "p7-pv-donnees");
    assert.ok(E.donneesRapport(i).some(r => /onduleur/.test(r[0]) && /SMA/.test(r[1])));
  });

  // ───── Partie 8 ─────
  t("8.1.1 cohérence régime / travaux", ({ Elec: E }) => {
    const i = base(E); i.tableaux[0].regime = "ancien"; i.raccord.travaux = "neuve"; bad(E, i, "p8-coherence-travaux", "av");
    i.raccord.travaux = "existante"; ok(E, i, "p8-coherence-travaux");
  });
  t("4.2.4.3 modification importante d'une ancienne installation : tout sous ≤ 300 mA", ({ Elec: E }) => {
    const i = base(E); i.raccord.travaux = "extension"; i.reponses["modif-importante"] = "oui";
    i.tableaux.push({ id: "t2", nom: "Ancien", local: "l1", regime: "ancien", alimentePar: "d0" });
    circ(i, "d0", { tableau: "t2", pts: [{ kind: "prise" }] }); bad(E, i, "p8-modif-importante-ddr300");
    const j = base(E); j.raccord.travaux = "extension"; j.reponses["modif-importante"] = "oui";
    j.tableaux.push({ id: "t2", nom: "Ancien", local: "l1", regime: "ancien", alimentePar: "d1" });
    circ(j, "d1", { tableau: "t2", pts: [{ kind: "prise" }] }); ok(E, j, "p8-modif-importante-ddr300");
  });
  t("8.2.1 §1 / 8.2.2 §1 matériel selon les règles de l'art", ({ Elec: E }) => {
    const i = base(E); i.tableaux[0].regime = "ancien"; bad(E, i, "materiel-regles-art-derog-ancien", "av");
    i.reponses["d821-materiel"] = "non"; bad(E, i, "materiel-regles-art-derog-ancien");
    i.reponses["d821-materiel"] = "oui"; ok(E, i, "materiel-regles-art-derog-ancien");
    const j = base(E); j.tableaux[0].regime = "ancienRGIE"; j.reponses["d822-materiel"] = "non"; bad(E, j, "materiel-regles-art-derog-ancienrgie");
    j.reponses["d822-materiel"] = "oui"; ok(E, j, "materiel-regles-art-derog-ancienrgie");
  });
  t("Dérogation : partie ancienne sans 30 mA → pas de nc, même chose en nouveau → nc (règle de base factice)", ({ Elec: E }) => {
    E.rule({ id: "test-base-30ma", ref: "4.2.4.3", partie: 4, titre: "Base factice", scope: "circuit", kind: "auto", gravite: "nc",
      regimes: { nouveau: "nc", ancienRGIE: null, ancien: null },
      check(c, ctx) { return ctx.ix.diffAbove(c.id).some(d => d.idn <= 30) ? null : { msg: "Prises sans 30 mA" }; } });
    const i = base(E); circ(i, "d1", { pts: [{ kind: "prise" }] });
    let r = run(E, i);
    assert.ok(r.some(x => x.ruleId === "test-base-30ma" && x.gravite === "nc"));
    assert.ok(!r.some(x => x.ruleId === "p4-ddr30-prises-eclairage-derog-ancien"));
    i.tableaux[0].regime = "ancien"; r = run(E, i);
    assert.ok(!r.some(x => (x.ruleId === "test-base-30ma" || x.ruleId === "p4-ddr30-prises-eclairage-derog-ancien") && x.gravite === "nc"));
    const d = r.find(x => x.ruleId === "p4-ddr30-prises-eclairage-derog-ancien");
    assert.ok(d && d.gravite === "rec" && d.derogation === "8.2.1 §16");
    if (has(E, "p4-ddr30-prises-eclairage")) assert.ok(!r.some(x => x.ruleId === "p4-ddr30-prises-eclairage"));
  });
  t("8.2.1 §2 différentiel de tête < 40 A toléré (base réelle p5-ddr-tete-40a nc en nouveau)", ({ Elec: E }) => {
    const i = base(E); i.devices.find(d => d.id === "d1").In = 25;
    if (has(E, "p5-ddr-tete-40a")) bad(E, i, "p5-ddr-tete-40a");
    i.tableaux[0].regime = "ancien";
    const r = run(E, i);
    assert.ok(!r.some(x => /tete-40a/.test(x.ruleId) && x.gravite === "nc"));
    assert.ok(r.some(x => x.ruleId === "p5-ddr-tete-40a-derog-ancien" && x.gravite === "rec"));
    i.devices.find(d => d.id === "d1").In = 40; assert.equal(of(E, i, "p5-ddr-tete-40a-derog-ancien").filter(x => /40 A/.test(x.msg) && /< 40/.test(x.msg)).length, 0);
  });
  t("8.2.2 §2 différentiel de tête < 40 A selon la date", ({ Elec: E }) => {
    const i = base(E); i.devices.find(d => d.id === "d1").In = 25; i.devices.find(d => d.id === "ds").kind = "autre"; i.tableaux[0].regime = "ancienRGIE";
    bad(E, i, "p5-ddr-tete-40a-derog-ancienrgie", "av");
    i.reponses["d822-date"] = "à partir du 04/09/2013"; bad(E, i, "p5-ddr-tete-40a-derog-ancienrgie");
    i.reponses["d822-date"] = "du 22/07/1986 au 15/09/1991"; ok(E, i, "p5-ddr-tete-40a-derog-ancienrgie");
    i.reponses["d822-date"] = "1990-03-01"; ok(E, i, "p5-ddr-tete-40a-derog-ancienrgie");
  });
  t("8.2.1 §4 / 8.2.2 §4 interrupteur-sectionneur général ≥ 25 A", ({ Elec: E }) => {
    const i = base(E); i.tableaux[0].regime = "ancien"; const ds = i.devices.find(d => d.id === "ds");
    ds.In = 20; bad(E, i, "p5-is-general-derog-ancien");
    ds.In = 32; ok(E, i, "p5-is-general-derog-ancien");
    i.tableaux[0].regime = "ancienRGIE"; i.reponses["d822-date"] = "à partir du 04/09/2013"; bad(E, i, "p5-is-general-derog-ancienrgie");
    i.reponses["d822-date"] = "avant le 17/05/1986"; ok(E, i, "p5-is-general-derog-ancienrgie");
  });
  t("8.2.1 §5 sections réduites", ({ Elec: E }) => {
    const i = base(E); i.tableaux[0].regime = "ancien";
    circ(i, "d2", { usage: "eclairage", In: 16, cable: { section: 1 }, pts: [{ kind: "lampe" }] }); bad(E, i, "p5-section-min-derog-ancien");
    i.devices.find(d => d.id === i.circuits[0].device).In = 10; ok(E, i, "p5-section-min-derog-ancien");
    assert.ok(of(E, i, "p5-section-min-derog-ancien").some(x => x.gravite === "rec" && /affichette/.test(x.msg)));
    i.circuits[0].cable.section = 0.75; bad(E, i, "p5-section-min-derog-ancien");
    const j = base(E); j.tableaux[0].regime = "ancien"; circ(j, "d2", { cable: { section: 1.5 }, pts: [{ kind: "prise" }] }); ok(E, j, "p5-section-min-derog-ancien");
  });
  t("8.2.2 §5 sections réduites ancien RGIE", ({ Elec: E }) => {
    const i = base(E); i.tableaux[0].regime = "ancienRGIE"; circ(i, "d2", { cable: { section: 1.5 }, pts: [{ kind: "prise" }] }); bad(E, i, "p5-section-min-derog-ancienrgie");
    const j = base(E); j.tableaux[0].regime = "ancienRGIE"; j.reponses["d822-date"] = "avant le 17/05/1986";
    circ(j, "d2", { usage: "eclairage", In: 10, cable: { type: "EMCB", section: 1 }, pts: [{ kind: "lampe" }] }); ok(E, j, "p5-section-min-derog-ancienrgie");
    j.reponses["d822-date"] = "à partir du 04/09/2013"; bad(E, j, "p5-section-min-derog-ancienrgie");
  });
  t("8.2.1 §5 / 8.2.2 §5 circuit dédié toléré", ({ Elec: E }) => {
    for (const [reg, id] of [["ancien", "p5-circuit-dedie-derog-ancien"], ["ancienRGIE", "p5-circuit-dedie-derog-ancienrgie"]]) {
      const i = base(E); i.tableaux[0].regime = reg; circ(i, "d2", { pts: [{ kind: "lave-linge" }, { kind: "prise" }] });
      const r = of(E, i, id); assert.ok(r.length && r.every(x => x.gravite === "rec"), id);
      const j = base(E); j.tableaux[0].regime = reg; circ(j, "d2", { usage: "dedie", pts: [{ kind: "lave-linge" }] }); assert.equal(of(E, j, id).length, 0);
    }
  });
  t("8.2.1 §6 b socles sans terre seulement sous 30 mA", ({ Elec: E }) => {
    const i = base(E); i.tableaux[0].regime = "ancien"; circ(i, "d1", { cable: { cond: "2x" }, pts: [{ kind: "prise" }] }); bad(E, i, "p5-socle-terre-derog-ancien");
    const j = base(E); j.tableaux[0].regime = "ancien"; circ(j, "d2", { cable: { cond: "2x" }, pts: [{ kind: "prise" }] }); ok(E, j, "p5-socle-terre-derog-ancien");
  });
  t("8.2.1 §6 / 8.2.2 §6 plus de 8 socles si la puissance le permet", ({ Elec: E }) => {
    for (const [reg, id] of [["ancien", "p5-socles-max8-derog-ancien"], ["ancienRGIE", "p5-socles-max8-derog-ancienrgie"]]) {
      const i = base(E); i.tableaux[0].regime = reg; circ(i, "d2", { pts: [{ kind: "prise", qty: 10 }] }); ok(E, i, id);
      i.points.push({ id: "pf", circuit: i.circuits[0].id, ordre: 2, kind: "four", puissanceW: 5000, local: "l1" }); bad(E, i, id);
    }
  });
  t("8.2.1 §7 schéma simplifié : contenu minimal", ({ Elec: E }) => {
    const i = base(E); i.tableaux[0].regime = "ancien"; circ(i, "d2", { pts: [{ kind: "prise" }] }); ok(E, i, "p3-unif-pose-derog-ancien");
    i.adresse = ""; const r = bad(E, i, "p3-unif-pose-derog-ancien");
    assert.ok(r.every(x => x.objId === "t1"), "objId = id réel du tableau : " + r.map(x => x.objId));
    assert.ok(r.some(x => x.key === "p3-unif-pose-derog-ancien|t1#adresse"), "clé distincte par détail");
    i.raccord.sectionEntree = null; const r2 = of(E, i, "p3-unif-pose-derog-ancien"); assert.equal(new Set(r2.map(x => x.key)).size, r2.length, "clés uniques");
    i.justifs["p3-unif-pose-derog-ancien|t1-adresse"] = { texte: "ancienne clé", date: "2026-01-01" };
    assert.equal(of(E, i, "p3-unif-pose-derog-ancien").find(x => /adresse/.test(x.msg)).statut, "justifie", "ancienne clé de justification reprise");
  });
  t("Classification des points : symbole d'abord, nom en dernier recours", ({ Elec: E }) => {
    // un interrupteur nommé « prise lave-linge » reste une commande ; une lampe nommée « borne » reste une lampe
    const i = base(E); const { cid } = circ(i, "d1", { usage: "eclairage", pts: [{ kind: "interrupteur", nom: "commande prise lave-linge" }, { kind: "lampe", nom: "lampe borne jardin" }] });
    ok(E, i, "p7-borne-circuit-dedie");
    assert.ok(!of(E, i, "p4-ddr30-sdb-lavage").length && !E.questions(i).some(q => /^borne/.test(q.id)));
    // appareil générique « autre » : le nom sert de dernier recours
    const j = base(E); circ(j, "d1", { usage: "dedie", pts: [{ kind: "autre", nom: "Lave-linge" }] });
    assert.ok(run(E, j).some(r => /lave-linge|lavage/i.test(r.msg + r.titre)), "appareil générique nommé lave-linge reconnu");
    void cid;
  });
  t("8.2.1 §12 canalisation sans PE", ({ Elec: E }) => {
    const i = base(E); i.tableaux[0].regime = "ancien"; circ(i, "d2", { usage: "dedie", cable: { cond: "2x" }, pts: [{ kind: "four" }] }); bad(E, i, "p5-pe-canalisation-derog-ancien");
    const j = base(E); j.tableaux[0].regime = "ancien"; circ(j, "d2", { usage: "eclairage", cable: { cond: "2x" }, pts: [{ kind: "lampe", local: "l4" }] }); ok(E, j, "p5-pe-canalisation-derog-ancien");
    j.points[0].local = "l2"; bad(E, j, "p5-pe-canalisation-derog-ancien");
  });
  t("8.2.1 §14 un seul circuit d'éclairage toléré", ({ Elec: E }) => {
    const i = base(E); i.tableaux[0].regime = "ancien"; circ(i, "d2", { usage: "eclairage", pts: [{ kind: "lampe" }] });
    const r = of(E, i, "p5-eclairage-2circuits-derog-ancien"); assert.ok(r.length === 1 && r[0].gravite === "rec");
    circ(i, "d2", { usage: "eclairage", pts: [{ kind: "lampe" }] }); assert.equal(of(E, i, "p5-eclairage-2circuits-derog-ancien").length, 0);
  });
  t("8.2.x §16/§10 : 30 mA, 8 circuits, terre > 30 Ω", ({ Elec: E }) => {
    for (const sfx of ["ancien", "ancienrgie"]) {
      const reg = sfx === "ancien" ? "ancien" : "ancienRGIE";
      const i = base(E); i.tableaux[0].regime = reg; circ(i, "d1", { usage: "eclairage", pts: [{ kind: "lampe" }] });
      let r = of(E, i, "p4-ddr30-prises-eclairage-derog-" + sfx); assert.ok(r.length && r.every(x => x.gravite === "rec"));
      const j = base(E); j.tableaux[0].regime = reg; for (let k = 0; k < 9; k++) circ(j, "d2", { pts: [{ kind: "prise" }] });
      r = of(E, j, "p4-ddr30-max8-derog-" + sfx); assert.ok(r.length && r[0].gravite === "rec");
      const m = base(E); m.tableaux[0].regime = reg; m.raccord.terre.R = 50; circ(m, "d2", { pts: [{ kind: "prise", qty: 8 }] }); circ(m, "d2", { pts: [{ kind: "prise", qty: 9 }] });
      bad(E, m, "p4-r30-16socles-derog-" + sfx, "av");
      m.points[1].qty = 4; ok(E, m, "p4-r30-16socles-derog-" + sfx);
    }
  });
  t("Variantes inactives hors de leur régime", ({ Elec: E }) => {
    const i = base(E); i.devices.find(d => d.id === "d1").In = 25; i.devices.find(d => d.id === "ds").In = 20; circ(i, "d1", { cable: { cond: "2x", section: 1 }, pts: [{ kind: "prise", qty: 12 }] });
    const r = run(E, i).filter(x => /-derog-/.test(x.ruleId)); assert.equal(r.length, 0, JSON.stringify(r.map(x => x.ruleId)));
  });

  // ───── Matrice, checklist, données ─────
  t("Matrice : chaque section/sous-section des parties 6 à 9 est inventoriée", ({ Elec: E }) => {
    const L = fs.readFileSync(path.resolve(__dirname, "../../docs/rgie-livre1-v07.txt"), "utf8").split("\n");
    const want = new Set();
    L.forEach((s, k) => { const m = /^(Section|Sous-section) ([6-9]\.\d+(?:\.\d+)+)\. /.exec(s); if (m && k > 10500 && !/\.{4}/.test(s)) want.add(m[2]); });
    assert.ok(want.size > 200, "sections trouvées : " + want.size);
    const have = new Set(E.coverage.map(c => c.article));
    const missing = [...want].filter(a => !have.has(a)); assert.deepEqual(missing, []);
    const ids = new Set(E.rules.map(r => r.id));
    E.coverage.filter(c => /^[6-9]\./.test(c.article)).forEach(c => c.rules.forEach(id => assert.ok(ids.has(id), c.article + " → " + id)));
    const a = E.coverage.find(c => c.article === "7.1.5.2"); assert.equal(a.statut, "auto");
    assert.equal(E.coverage.find(c => c.article === "7.102.4").statut, "na");
    const pisc = E.coverage.find(c => c.article === "7.2.4.3"); assert.equal(pisc.statut, "na");
    const i = base(E); i.raccord.locauxSpeciaux = ["piscine"];
    assert.equal(E.coverageInst(i).find(c => c.article === "7.2.4.3").statut, "visuel");
    assert.ok(E.checklist(i).some(x => x.id === "p7-piscine-appareillage"));
  });
  t("Toute règle p6-9 a un article dans la matrice", ({ Elec: E }) => {
    const covered = new Set(E.coverage.flatMap(c => c.rules));
    const orphan = E.rulesP69.filter(id => !covered.has(id)); assert.deepEqual(orphan, []);
  });
  t("Checklist : salle de bain, ancien, borne", ({ Elec: E }) => {
    const i = base(E); i.tableaux[0].regime = "ancien"; const b = borne(E); i.circuits.push(...b.circuits.slice(0));
    const ids = E.checklist(i).map(x => x.id);
    ["p7-sdb-les", "p7-sdb-les-derog-ancien", "v-partie-ancienne", "m-terre", "p6-visuel-concordance"].forEach(id => assert.ok(ids.includes(id), id));
    assert.ok(!ids.includes("p7-pv-reperage"));
  });
  t("Questions, rappels de sécurité, documents, parties anciennes", ({ Elec: E }) => {
    assert.deepEqual(E.questions(E.blank()).map(x => x.id), [], "installation vierge : aucune question");
    const all = E.allQuestions().map(x => x.id);
    ["d821-materiel", "d822-date", "borne-rdc-dd", "borne-ddr-integre", "modif-importante"].forEach(id => assert.ok(all.includes(id), id));
    const qa = base(E); circ(qa, "d2", { pts: [{ kind: "prise" }] });
    let q = E.questions(qa).map(x => x.id);
    ["d821-materiel", "d822-date", "borne-rdc-dd", "borne-ddr-integre", "borne-avant-2022", "modif-importante"].forEach(id => assert.ok(!q.includes(id), "non applicable : " + id));
    qa.tableaux[0].regime = "ancien"; qa.raccord.travaux = "modification"; E.invalidate();
    q = E.questions(qa).map(x => x.id); ["d821-materiel", "modif-importante"].forEach(id => assert.ok(q.includes(id), id)); assert.ok(!q.includes("d822-date"));
    qa.tableaux[0].regime = "ancienRGIE"; E.invalidate(); q = E.questions(qa).map(x => x.id); assert.ok(q.includes("d822-date") && !q.includes("d821-materiel"));
    q = E.questions(borne(E)).map(x => x.id); ["borne-avant-2022", "borne-ddr-integre", "borne-rdc-dd"].forEach(id => assert.ok(q.includes(id), "borne : " + id));
    const bo = borne(E); bo.reponses["borne-avant-2022"] = "oui"; q = E.questions(bo).map(x => x.id);
    assert.ok(q.includes("borne-avant-2022") && !q.includes("borne-ddr-integre"), "borne d'avant 2022 : 7.22 non applicable");
    assert.ok(E.rappelsSecurite.length >= 10 && E.rappelsSecurite.every(r => r.ref && r.texte));
    const i = base(E); i.tableaux[0].regime = "ancien"; circ(i, "d2", { pts: [{ kind: "prise" }] });
    assert.deepEqual(E.partiesAnciennes(i).tableaux, ["t1"]);
    assert.ok(E.documentsControle(i).some(d => /8\.2\.1 §9/.test(d.note)));
    assert.ok(E.donneesRapport(i).some(r => r[0] === "Nombre de circuits terminaux" && r[1] === "1"));
  });
  t("Performance : 40 circuits / 300 points < 200 ms", ({ Elec: E }) => {
    const i = base(E); i.raccord.production.pv.kwc = 4; i.raccord.borne.kw = 7;
    for (let k = 0; k < 40; k++) circ(i, k % 2 ? "d2" : "d1", { pts: Array.from({ length: 8 }, (_, m) => ({ kind: m % 2 ? "prise" : "lampe", local: ["l1", "l2", "l3", "l4"][m % 4], volumeSdb: m % 4 === 1 ? 2 : null, ip: "IP44" })) });
    run(E, i); assert.ok(E.lastAnalysisMs < 200, E.lastAnalysisMs + " ms");
  });
};
