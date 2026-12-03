// Tests de la logique de ui.js (sans DOM) : origine, formulaires rapides, statut, mise à niveau, concordance, validation.
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const load = ctx => { vm.runInContext(fs.readFileSync(path.resolve(__dirname, "../../app/elec/ui.js"), "utf8"), ctx, { filename: "ui.js" }); return ctx.Elec; };

module.exports = (t) => {
  t("ui : origine créée par le questionnaire", ctx => {
    const E = load(ctx), i = E.blank();
    Object.assign(i.raccord, { grd: "RESA", reseau: "3N400", calibre: 40, anciennete: "ancien", locauxSpeciaux: ["sdb", "piscine"] });
    const o = E.ui.ensureOrigin(i);
    assert.equal(i.tableaux.length, 1); assert.equal(i.tableaux[0].regime, "ancien");
    assert.equal(o.compteur.kind, "compteur"); assert.equal(o.branchement.parent, o.compteur.id);
    assert.equal(o.branchement.In, 40); assert.equal(o.branchement.poles, 4);
    assert.equal(i.locaux.filter(l => l.type === "sdb").length, 1);
    E.ui.ensureOrigin(i); // idempotent
    assert.equal(i.devices.length, 2); assert.equal(i.tableaux.length, 1); assert.equal(i.locaux.length, 1);
  });
  t("ui : appareils racines rattachés au branchement", ctx => {
    const E = load(ctx), i = E.sample();
    const o = E.ui.ensureOrigin(i);
    assert.equal(i.devices.find(d => d.id === "d0").parent, o.compteur.id);
    assert.equal(i.devices.filter(d => !d.parent).length, 1);
  });
  t("ui : circuit de prises rapide sous un différentiel", ctx => {
    const E = load(ctx), i = E.sample();
    const r = E.ui.quickCircuit(i, "d2", { preset: "prises", nb: 3, local: "l1" });
    assert.equal(r.device.parent, "d2"); assert.equal(r.device.In, 20); assert.equal(r.device.kind, "disj");
    assert.equal(r.device.repere, "-QF4");
    assert.equal(r.circuit.lettre, "D"); assert.equal(r.circuit.cable.section, 2.5); assert.equal(r.circuit.usage, "prises");
    const pts = E.idx(i).pointsOf(r.circuit.id);
    assert.deepEqual(pts.map(p => p.ordre), [1, 2, 3]); assert.equal(pts[0].local, "l1");
    assert.deepEqual(E.idx(i).diffAbove(r.circuit.id).map(d => d.id), ["d2", "d1"]);
  });
  t("ui : circuit dédié cuisson", ctx => {
    const E = load(ctx), i = E.sample();
    const [In, s] = E.ui.DEDIE_DEF.cuisson;
    const r = E.ui.quickCircuit(i, "d1", { preset: "dedie", dedie: "cuisson", In, section: s, nb: 1 });
    assert.equal(r.circuit.dedie, "cuisson"); assert.equal(r.circuit.cable.section, 6); assert.equal(E.idx(i).pointsOf(r.circuit.id)[0].kind, "cuisson");
  });
  t("ui : statut brouillon / à contrôler / validée", ctx => {
    const E = load(ctx), i = E.sample();
    assert.equal(E.ui.statusOf(i, []).k, "brouillon"); // questionnaire non terminé
    i.raccord.wiz = { repondu: [], inconnu: [], fini: "2026-12-01" };
    assert.equal(E.ui.statusOf(i, []).k, "controle");
    assert.equal(E.ui.statusOf(i, [{ statut: "ouvert", gravite: "nc" }]).k, "brouillon");
    i.validations.push({ date: "x", rev: "r1", bilan: {}, maj: i.maj, fp: E.fingerprint(i) });
    assert.equal(E.ui.statusOf(i, []).k, "validee");
    // PV, discussion, justification, mesures, réponses de progression : le statut reste « Validée »
    i.maj = "autre"; i.pv.date = "2026-12-02"; i.chat.push({ role: "user", text: "x" }); i.justifs["r|cA"] = { texte: "ok" }; i.mesures.terreR = 12; i.raccord.wiz.repondu.push("icc");
    assert.equal(E.ui.statusOf(i, []).k, "validee");
    i.points[0].nom = "Plafonnier"; assert.equal(E.ui.statusOf(i, []).k, "controle", "donnée d'installation modifiée");
    i.points[0].nom = undefined; delete i.points[0].nom; assert.equal(E.ui.statusOf(i, []).k, "validee");
    i.cartouche.version = "2"; assert.equal(E.ui.statusOf(i, []).k, "controle", "cartouche modifié");
  });
  t("ui : validation bloquée par une non-conformité ouverte", ctx => {
    const E = load(ctx), i = E.sample();
    assert.equal(E.ui.canValidate(i, [{ statut: "ouvert", gravite: "nc" }]).ok, false);
    assert.equal(E.ui.canValidate(i, [{ statut: "justifie", gravite: "nc" }, { statut: "ouvert", gravite: "av" }]).ok, true);
    assert.equal(E.ui.canValidate(E.blank(), []).ok, false);
  });
  t("ui : mesures et concordance", ctx => {
    const E = load(ctx), i = E.sample();
    let m = E.ui.mesuresState(i); assert.equal(m.ok, false); assert.equal(m.diffN, 2); assert.equal(m.isoN, 3);
    i.mesures.terreR = 22; i.mesures.continuite.ok = true;
    i.circuits.forEach(c => { i.mesures.isolement[c.id] = 200; });
    i.mesures.diffs = { d1: { test: true }, d2: { test: true } };
    assert.equal(E.ui.mesuresState(i).ok, true);
    const c = E.ui.concordance(i);
    assert.equal(c.pointsSansPos.length, 5); assert.equal(c.devSansPlace.length, 0); // placement automatique (Elec.layoutTableau), branchement exclu
    // débordement réel : tableau d'une rangée de 4 modules
    i.tableaux[0].rangees = 1; i.tableaux[0].modules = 4; E.invalidate();
    const over = E.ui.concordance(i).devSansPlace.map(d => d.id);
    assert.ok(over.length > 0 && !over.includes("d0"), "débordement signalé : " + over);
    assert.deepEqual(over.slice().sort(), (E.layoutTableau(i, "t1").overflow.filter(id => id !== "d0")).sort());
    i.tableaux[0].rangees = 4; i.tableaux[0].modules = 13;
    i.vues.position.pos.p1 = { plan: "x", x: 1, y: 1 };
    assert.equal(E.ui.concordance(i).pointsSansPos.length, 4);
  });
  t("ui : écarts tolérés (mise à niveau)", ctx => {
    const E = load(ctx);
    if (!E.rules.some(r => r.id === "test.ui.diff30")) E.rule({ id: "test.ui.diff30", ref: "4.2.4.3", partie: 4, titre: "Prises sous 30 mA", scope: "circuit", gravite: "nc", regimes: { nouveau: "nc", ancienRGIE: "rec", ancien: null },
      check: (c, ctx) => c.usage === "prises" && !ctx.ix.diffAbove(c.id).some(d => d.idn <= 30) ? { msg: "pas de 30 mA" } : null });
    const i = E.sample(); i.circuits[1].device = "d5"; i.circuits[2].device = "d4"; E.invalidate();
    i.tableaux[0].regime = "ancien";
    const cur = E.analyze(i).filter(a => a.ruleId === "test.ui.diff30");
    assert.equal(cur.length, 0);
    const gaps = E.ui.upgradeGaps(i, E.analyze(i)).filter(a => a.ruleId === "test.ui.diff30");
    assert.equal(gaps.length, 1); assert.equal(gaps[0].objId, "cB"); assert.equal(i.tableaux[0].regime, "ancien");
    i.tableaux[0].regime = "nouveau";
    assert.equal(E.ui.upgradeGaps(i, E.analyze(i)).length, 0);
  });
  t("ui : bilan et proposition de prochaine visite", ctx => {
    const E = load(ctx), i = E.sample();
    const b = E.ui.bilanOf(i, [{ statut: "ouvert", gravite: "av" }, { statut: "justifie", gravite: "nc" }]);
    assert.equal(b.av, 1); assert.equal(b.nc, 0); assert.equal(b.justifiees, 1); assert.equal(b.circuits, 3);
    i.pv.date = "2026-12-01"; i.pv.resultat = "conforme";
    if (typeof E.prochaineVisite !== "function") assert.equal(E.ui.proposeNextVisit(i), "2051-12-01");
    i.pv.resultat = "non-conforme";
    if (typeof E.prochaineVisite !== "function") assert.equal(E.ui.proposeNextVisit(i), "2027-12-01");
  });
  t("ui : questionnaire — réponses et inconnus", ctx => {
    const E = load(ctx), i = E.blank(), Q = E.ui.Q;
    assert.ok(Q.length >= 15);
    const icc = Q.find(q => q.id === "icc");
    assert.equal(E.ui.qAnswered(i, icc), false);
    E.ui.markQ(i, "icc", true); assert.equal(E.ui.qAnswered(i, icc), true); assert.equal(i.raccord.icc, null);
    E.ui.markQ(i, "icc", false); assert.deepEqual(i.raccord.wiz.inconnu, []);
    const json = JSON.parse(JSON.stringify(i)); assert.deepEqual(E.normalize(json).raccord.wiz.repondu, ["icc"]);
  });
  t("ui : question « section du câble d'alimentation du tableau principal » et cartouche", ctx => {
    const E = load(ctx), i = E.blank(), q = E.ui.Q.find(x => x.id === "sectionEntree");
    assert.ok(q && q.path === "raccord.sectionEntree" && q.type === "num");
    assert.equal(i.raccord.sectionEntree, null); assert.equal(E.ui.qAnswered(i, q), false);
    i.raccord.sectionEntree = 16; assert.equal(E.ui.qAnswered(i, q), true);
    assert.deepEqual(Object.keys(i.cartouche).sort(), ["auteur", "numero", "proprietaire", "qualite", "remarques", "tva", "version"]);
    const n = E.normalize({ cartouche: { auteur: "X" } }); assert.equal(n.cartouche.auteur, "X"); assert.equal(n.cartouche.qualite, ""); assert.equal(n.raccord.sectionEntree, null);
  });
  t("ui : symboles utilisés par l'interface, l'IA et les règles existent", ctx => {
    const E = load(ctx), ids = new Set(E.symbols.map(s => s.id));
    for (const [k, v] of Object.entries(E.ui.DEDIE_DEF)) assert.ok(ids.has(v[2]), "DEDIE_DEF." + k + " → " + v[2]);
    for (const p of Object.values(E.ui.PRESETS)) if (p.ptKind) assert.ok(ids.has(p.ptKind), p.ptKind);
    const r = E.ui.quickCircuit(i0(E), "d1", { preset: "dedie", dedie: "chauffage", nb: 1 });
    assert.equal(E.idx(E._t).pointsOf(r.circuit.id)[0].kind, "chauffage");
    function i0(E) { E._t = E.sample(); return E._t; }
  });
  t("ui : Elec.remove nettoie vues, justifications, mesures et références", ctx => {
    const E = load(ctx), i = E.sample();
    i.tableaux.push({ id: "t2", nom: "Divisionnaire", rangees: 2, modules: 13, local: "l2", alimentePar: "d4" });
    i.circuits.find(c => c.id === "cB").alimenteTableau = "t2";
    Object.assign(i.vues.uni.pos, { d4: { x: 1, y: 1 }, cB: { x: 1, y: 2 }, p3: { x: 2, y: 2 }, d5: { x: 0, y: 0 } });
    Object.assign(i.vues.position.pos, { p3: { plan: "x", x: 1, y: 1 }, p4: { plan: "x", x: 1, y: 1 }, p5: { plan: "x", x: 1, y: 1 } });
    i.vues.tableau.pos.d4 = { rangee: 0, slot: 0 };
    Object.assign(i.justifs, { "r1|d4": { texte: "a" }, "r2|cB": { texte: "b" }, "r3|p4": { texte: "c" }, "r4|cC": { texte: "d" }, "r5|inst": { texte: "e" }, "r6|inst:icc": { texte: "f" } });
    Object.assign(i.mesures.isolement, { cB: 300, cC: 300 }); i.mesures.diffs = { d4: { test: true }, d2: { test: true } };
    E.remove(i, "device", "d4");
    assert.ok(!i.devices.some(d => d.id === "d4") && !i.circuits.some(c => c.id === "cB") && !i.points.some(p => p.circuit === "cB"));
    assert.deepEqual(Object.keys(i.vues.uni.pos).sort(), ["d5"]); assert.deepEqual(Object.keys(i.vues.position.pos), ["p5"]); assert.deepEqual(i.vues.tableau.pos, {});
    assert.deepEqual(Object.keys(i.justifs).sort(), ["r4|cC", "r5|inst", "r6|inst:icc"]);
    assert.deepEqual(i.mesures.isolement, { cC: 300 }); assert.deepEqual(Object.keys(i.mesures.diffs), ["d2"]);
    assert.equal(i.tableaux.find(t => t.id === "t2").alimentePar, null);
    i.circuits.find(c => c.id === "cC").alimenteTableau = "t2"; E.remove(i, "tableau", "t2");
    assert.equal(i.circuits.find(c => c.id === "cC").alimenteTableau, null);
    E.remove(i, "local", "l1"); assert.equal(i.tableaux[0].local, ""); assert.ok(i.points.every(p => p.local !== "l1"));
  });
};
