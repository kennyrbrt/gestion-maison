// Tests des fonctions pures de app/elec/ai.js (numérisation et assistant).
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const AIJS = fs.readFileSync(path.resolve(__dirname, "../../app/elec/ai.js"), "utf8");
const load = ctx => { vm.runInContext(AIJS, ctx, { filename: "ai.js" }); return ctx.Elec; };

// Relevés simulés : page 1 = unifilaire (circuit B commencé), page 2 = suite de B + circuit C + plan de position.
const PAGE1 = {
  page: { type: "unifilaire", titre: "Schéma unifilaire", remarques: "" },
  tableaux: [{ ref: "T1", nom: "Tableau général", repere: "+TG", local: "Cave", conf: 0.9 }],
  appareils: [
    { ref: "Q0", tableau: "T1", parent: null, kind: "disjoncteur de branchement", In: "40 A", poles: 2, conf: 0.95 },
    { ref: "D1", tableau: "T1", parent: "Q0", kind: "diff", In: 40, idn: "300mA", typeDiff: "A", conf: 0.9 },
    { ref: "D2", tableau: "T1", parent: "D1", kind: "différentiel", In: 40, idn: 30, typeDiff: "a", conf: 0.5 },
    { ref: "Q1", tableau: "T1", parent: "D2", kind: "disj", In: 16, courbe: "c", conf: 0.9 },
    { ref: "Q2", tableau: "T1", parent: "D2", kind: "disj", In: "20", courbe: "C", conf: 0.9 }
  ],
  circuits: [
    { lettre: "a", nom: "Eclairage rez + hall", appareil: "Q1", usage: "éclairage", cable: { type: "XVB", cond: "3G", section: "1,5" }, controle: { lampe: 2, interrupteur: 1 }, conf: 0.9 },
    { lettre: "B", nom: "Prises cuisine", appareil: "Q2", usage: "prises", cable: { type: "XVB", cond: "3G", section: 2.5 }, controle: { prise: 4 }, conf: 0.85 }
  ],
  points: [
    { circuit: "A", ordre: 1, symbole: "lampe", libelle: "Hall", qty: 1, local: "Hall", conf: 0.9 },
    { circuit: "A", ordre: 2, symbole: "lampe", libelle: "Séjour", qty: 1, local: "Séjour", conf: 0.9 },
    { circuit: "A3", symbole: "Interrupteur", qty: 1, local: "Hall", conf: 0.8 },
    { circuit: "B", ordre: 1, symbole: "prise double", qty: "×2", local: "Cuisine", conf: 0.7 },
    { circuit: "B", ordre: 2, symbole: "prise", qty: 1, local: "cuisine", conf: 0.9 }
  ]
};
const PAGE2 = {
  page: { type: "plan de position", niveau: "Rez" },
  tableaux: [],
  appareils: [{ ref: "Q3", tableau: "T1", parent: "D1", kind: "disj", In: 32, courbe: "C", conf: 0.9 }],
  circuits: [
    { lettre: "B", nom: "", appareil: "Q2", suite: true, controle: { prise: 1 }, conf: 0.9 },
    { lettre: "C", nom: "Taque", appareil: "Q3", usage: "dédié cuisson", cable: { section: 6 }, controle: { cuisson: 1 }, conf: 0.9 }
  ],
  points: [
    { circuit: "A", ordre: 1, symbole: "lampe", x: 0.2, y: 0.3, local: "Hall", conf: 0.9 },     // même point que p.1 → position seulement
    { circuit: "B", ordre: 3, symbole: "prise", qty: 1, local: "Cuisine", x: 0.6, y: 0.4, conf: 0.9 },
    { circuit: "C", ordre: 1, symbole: "taque vitrocéramique", qty: 1, local: "Cuisine", x: 0.65, y: 0.42, conf: 0.9 },
    { circuit: "E", ordre: null, symbole: "prise", qty: "17x", local: "Garage", conf: 0.3 }
  ]
};

module.exports = t => {
  t("normPage : types, unités, quantités ×17, symboles", ctx => {
    const E = load(ctx), ids = E.ai.symbolList().map(s => s.id);
    const p = E.ai.normPage(PAGE1, ids);
    assert.equal(p.type, "unifilaire");
    assert.equal(p.appareils[0].kind, "branchement");
    assert.equal(p.appareils[0].In, 40);
    assert.equal(p.appareils[1].idn, 300);
    assert.equal(p.appareils[2].kind, "diff");
    assert.equal(p.appareils[2].typeDiff, "A");
    assert.equal(p.appareils[3].courbe, "C");
    assert.equal(p.circuits[0].lettre, "A");
    assert.equal(p.circuits[0].usage, "eclairage");
    assert.equal(p.circuits[0].cable.section, 1.5);
    assert.equal(p.points[2].circuit, "A"); assert.equal(p.points[2].ordre, 3); assert.equal(p.points[2].symbole, "interrupteur");
    assert.equal(p.points[3].symbole, "prise2"); assert.equal(p.points[3].qty, 2);
    assert.ok(p.points[3].conf <= 0.4, "symbole deviné → confiance abaissée");
    const p2 = E.ai.normPage(PAGE2, ids);
    assert.equal(p2.type, "position");
    assert.equal(p2.points[3].qty, 17);
    assert.equal(p2.points[2].symbole, "cuisson");
    assert.equal(p2.circuits[1].usage, "dedie");
    assert.equal(E.ai.normPage({ points: [{ circuit: "A", symbole: "truc bizarre" }] }, ids).points[0].symbole, "autre");
    assert.equal(E.ai.normPage(null, ids).type, "autre");
  });

  t("décompte de contrôle : écarts détectés", ctx => {
    const E = load(ctx), ids = E.ai.symbolList().map(s => s.id);
    const ec = E.ai.checkCounts(E.ai.normPage(PAGE1, ids), 0);
    // B : 4 prises comptées, relevé = 1 prise (+ 1 prise2 ×2 qui est un autre symbole) → écart ; A cohérent.
    assert.equal(ec.length, 1);
    assert.deepEqual([ec[0].lettre, ec[0].symbole, ec[0].attendu, ec[0].releve], ["B", "prise", 4, 1]);
  });

  t("fusion de pages : suite de circuit, pas de doublon, positions reportées", ctx => {
    const E = load(ctx), ids = E.ai.symbolList().map(s => s.id);
    const R = E.ai.mergePages([{ index: 0, result: E.ai.normPage(PAGE1, ids) }, { index: 1, result: E.ai.normPage(PAGE2, ids) }]);
    assert.equal(R.tableaux.length, 1);
    assert.equal(R.appareils.length, 6);
    assert.equal(R.appareils.find(a => a.ref === "Q3").parent, "D1");
    assert.deepEqual(R.circuits.map(c => c.lettre), ["A", "B", "C", "E"]);
    const B = R.circuits.find(c => c.lettre === "B");
    assert.equal(B.nom, "Prises cuisine", "nom vide de la page 2 n'écrase pas");
    const A = R.points.filter(p => p.circuit === "A");
    assert.equal(A.length, 3, "A1 de la page 2 fusionné, pas dupliqué");
    assert.equal(A[0].x, 0.2); assert.equal(A[0].posPage, 1);
    assert.deepEqual(R.points.filter(p => p.circuit === "B").map(p => p.ordre), [1, 2, 3]);
    assert.equal(R.points.find(p => p.circuit === "E").qty, 17);
    assert.equal(R.circuits.find(c => c.lettre === "E").conf, 0.3, "circuit créé pour un point orphelin");
    assert.ok(R.ecarts.some(e => e.lettre === "B" && e.page === 0));
    assert.ok(!R.ecarts.some(e => e.page === 1), "page 2 cohérente");
    const prev = E.ai.prevContext(R);
    assert.ok(/B « Prises cuisine » sur Q2, 3 point/.test(prev), prev);
  });

  t("fusion : appareil identifié par repère quand la ref change", ctx => {
    const E = load(ctx), ids = E.ai.symbolList().map(s => s.id);
    const p1 = { tableaux: [{ ref: "T1", nom: "TG" }], appareils: [{ ref: "X1", tableau: "T1", kind: "diff", repere: "-FB1", idn: 300 }], circuits: [], points: [] };
    const p2 = { tableaux: [{ ref: "TA", nom: "tg" }], appareils: [{ ref: "Z9", tableau: "TA", kind: "diff", repere: "-FB1", typeDiff: "A" }, { ref: "Z10", tableau: "TA", parent: "Z9", kind: "disj", In: 16 }], circuits: [{ lettre: "A", appareil: "Z10" }], points: [] };
    const R = E.ai.mergePages([{ index: 0, result: E.ai.normPage(p1, ids) }, { index: 1, result: E.ai.normPage(p2, ids) }]);
    assert.equal(R.tableaux.length, 1);
    assert.equal(R.appareils.length, 2);
    assert.equal(R.appareils[0].typeDiff, "A", "champ complété");
    assert.equal(R.appareils[1].parent, "X1");
    assert.equal(R.circuits[0].tableau, "T1");
  });

  t("relevé → modèle : nouveaux ids, lettres conservées, régime, locaux, plan", ctx => {
    const E = load(ctx), ids = E.ai.symbolList().map(s => s.id);
    const R = E.ai.mergePages([{ index: 0, result: E.ai.normPage(PAGE1, ids) }, { index: 1, result: E.ai.normPage(PAGE2, ids) }]);
    const inst = E.sample(); // contient déjà A, B, C et le local « Cuisine »
    const n0 = { d: inst.devices.length, c: inst.circuits.length, p: inst.points.length, l: inst.locaux.length };
    const out = E.ai.toModel(R, inst, { regime: "ancien", tabCible: {}, plans: [{ pageIndex: 1, planId: "PL", w: 1600, h: 1131 }] });
    assert.equal(out.tableaux.length, 1); assert.equal(out.tableaux[0].regime, "ancien"); assert.equal(out.tableaux[0].nom, "Tableau général");
    assert.equal(out.devices.length, 7, "6 relevés + 1 protection à compléter pour E");
    assert.ok(out.devices.every(d => !["d0", "d1", "d2", "Q0"].includes(d.id)));
    const q0 = out.devices[0], d1 = out.devices[1];
    assert.equal(d1.parent, q0.id); assert.equal(q0.parent, null);
    assert.deepEqual(out.circuits.map(c => c.lettre), ["A", "B", "C", "E"]);
    assert.ok(out.warnings.some(w => /lettre A existe/.test(w)));
    assert.ok(out.warnings.some(w => /Circuit E : protection non relevée/.test(w)));
    const cuisine = inst.locaux.find(l => l.nom === "Cuisine").id;
    assert.equal(out.points.find(p => p.kind === "cuisson").local, cuisine, "local existant réutilisé (insensible à la casse)");
    assert.ok(out.locaux.some(l => l.nom === "Garage" && l.type === "garage"));
    const a1 = out.points.find(p => p.circuit === out.circuits[0].id && p.ordre === 1);
    assert.deepEqual(out.positions[a1.id], { plan: "PL", x: 320, y: 339, rot: 0 });
    assert.equal(out.points.find(p => p.qty === 17).kind, "prise");
    E.ai.applyImport(inst, out, [{ id: "PL", niveau: "Rez", nom: "Plan", blob: "b", w: 1600, h: 1131 }]);
    assert.equal(inst.devices.length, n0.d + 7); assert.equal(inst.circuits.length, n0.c + 4); assert.equal(inst.points.length, n0.p + out.points.length);
    assert.equal(inst.plans.length, 1); assert.ok(inst.vues.position.pos[a1.id]);
    assert.equal(E.regimeOf(inst, a1), "ancien");
    const ix = E.idx(inst);
    assert.equal(ix.diffAbove(out.circuits[1].id).length, 2);
  });

  t("relevé → modèle : import dans un tableau existant avec un autre régime", ctx => {
    const E = load(ctx), ids = E.ai.symbolList().map(s => s.id);
    const R = E.ai.mergePages([{ index: 0, result: E.ai.normPage({ tableaux: [{ ref: "T1", nom: "Tableau principal" }], appareils: [{ ref: "Q", tableau: "T1", kind: "disj", In: 16 }], circuits: [{ lettre: "K", appareil: "Q", nom: "Garage" }], points: [] }, ids) }]);
    const inst = E.sample();
    const out = E.ai.toModel(R, inst, { regime: "ancienRGIE", tabCible: { T1: "t1" } });
    assert.equal(out.tableaux.length, 0);
    assert.equal(out.devices[0].tableau, "t1"); assert.equal(out.devices[0].regime, "ancienRGIE");
    assert.equal(out.circuits[0].lettre, "K");
  });

  t("analyse du bloc d'actions", ctx => {
    const E = load(ctx);
    const txt = "Il faut un circuit dédié.\n\n```actions\n[{\"type\":\"addCircuit\",\"deviceId\":\"d2\",\"nom\":\"Prises garage\",\"usage\":\"prises\",\"section\":2.5,\"In\":20},{\"type\":\"hack\"}]\n```";
    const p = E.ai.parseActions(txt);
    assert.equal(p.text, "Il faut un circuit dédié.");
    assert.equal(p.actions.length, 1); assert.equal(p.errors.length, 1);
    assert.equal(E.ai.parseActions("Rien à faire.").actions.length, 0);
    assert.equal(E.ai.parseActions("x\n```actions\n{\"actions\":[{\"type\":\"setDevice\",\"deviceId\":\"d3\",\"champs\":{\"In\":10}}]}").actions.length, 1, "bloc non fermé et objet {actions}");
    assert.equal(E.ai.parseActions("x ```actions [oops```").errors.length, 1);
  });

  t("actions : aperçu, application et annulation", ctx => {
    const E = load(ctx), inst = E.sample(), before = JSON.stringify({ d: inst.devices, c: inst.circuits, p: inst.points, l: inst.locaux });
    // addCircuit sous un diff : crée un disjoncteur + circuit D
    const a1 = { type: "addCircuit", deviceId: "d2", nom: "Prises garage", usage: "prises", section: 2.5, In: 20 };
    const pv = E.ai.describeAction(inst, a1);
    assert.equal(pv.erreur, null); assert.ok(/Nouveau circuit D « Prises garage »/.test(pv.lignes[0])); assert.ok(/20 A/.test(pv.lignes[1]));
    const r1 = E.ai.applyAction(inst, a1);
    const cD = inst.circuits.find(c => c.lettre === "D"), pD = inst.devices.find(d => d.id === cD.device);
    assert.equal(pD.parent, "d2"); assert.equal(pD.In, 20); assert.equal(pD.repere, "-QF4"); assert.equal(cD.cable.section, 2.5);
    // addCircuit sur un disjoncteur libre : rattaché directement
    inst.devices.push({ id: "dx", tableau: "t1", parent: "d1", kind: "disj", In: 16, poles: 2 }); E.invalidate();
    const r1b = E.ai.applyAction(inst, { type: "addCircuit", deviceId: "dx", nom: "Libre", usage: "eclairage", section: 1.5 });
    assert.equal(inst.circuits.at(-1).device, "dx");
    // addPoint avec nouveau local
    const r2 = E.ai.applyAction(inst, { type: "addPoint", circuitId: cD.id, kind: "prise2", local: "Garage", qty: 2 });
    assert.equal(inst.points.at(-1).ordre, 1); assert.equal(inst.points.at(-1).qty, 2); assert.equal(E.idx(inst).local(inst.points.at(-1).local).nom, "Garage");
    // moveCircuit : le disjoncteur dédié de B passe sous d1
    const r3 = E.ai.applyAction(inst, { type: "moveCircuit", circuitId: "cB", toDeviceId: "d1" });
    assert.equal(inst.devices.find(d => d.id === "d4").parent, "d1");
    assert.equal(E.idx(inst).diffAbove("cB").length, 1);
    // setDevice / setCircuit avec liste blanche
    const a4 = { type: "setDevice", deviceId: "d3", champs: { In: "10", courbe: "B", id: "pirate", tableau: "x" } };
    assert.ok(/-QF1 · In : 16 A → 10 A/.test(E.ai.describeAction(inst, a4).lignes[0]));
    const r4 = E.ai.applyAction(inst, a4);
    assert.equal(inst.devices.find(d => d.id === "d3").In, 10); assert.equal(inst.devices.find(d => d.id === "d3").id, "d3");
    const r5 = E.ai.applyAction(inst, { type: "setCircuit", circuitId: "cA", champs: { section: 2.5, nom: "Éclairage" } });
    assert.equal(inst.circuits.find(c => c.id === "cA").cable.section, 2.5);
    const r6 = E.ai.applyAction(inst, { type: "addDevice", parentId: "d0", kind: "parafoudre", poles: 2 });
    assert.equal(inst.devices.at(-1).kind, "parafoudre"); assert.equal(inst.devices.at(-1).parent, "d0");
    // validations
    assert.ok(E.ai.validateAction(inst, { type: "addCircuit", deviceId: "nope" }));
    assert.ok(E.ai.validateAction(inst, { type: "setDevice", deviceId: "d3", champs: { id: "x" } }));
    assert.throws(() => E.ai.applyAction(inst, { type: "moveCircuit", circuitId: "cA", toDeviceId: "zz" }));
    // annulation dans l'ordre inverse → modèle identique
    [r6, r5, r4, r3, r2, r1b].forEach(r => E.ai.undoAction(inst, r.undo));
    inst.devices = inst.devices.filter(d => d.id !== "dx"); E.invalidate();
    E.ai.undoAction(inst, r1.undo);
    assert.equal(JSON.stringify({ d: inst.devices, c: inst.circuits, p: inst.points, l: inst.locaux }), before);
  });

  t("assistant : contexte compact et règles par mots-clés", ctx => {
    const E = load(ctx), inst = E.sample();
    const rules = [{ id: "r1", ref: "7.1.5", titre: "Salle de bain : protection différentielle 30 mA" }, { id: "r2", ref: "5.3.5", titre: "Section des conducteurs et courant assigné" }, { id: "r3", ref: "4.2.4.3", titre: "Différentiel général 300 mA" }];
    assert.deepEqual(E.ai.pickRules(rules, "Faut-il un différentiel 30 mA dans la sdb ?").map(r => r.id).slice(0, 1), ["r1"]);
    assert.deepEqual(E.ai.pickRules(rules, "Que dit l'article 5.3.5 ?").map(r => r.id)[0], "r2");
    E.rules = rules; E.rappelsSecurite = ["Couper le courant", "Vérifier l'absence de tension"];
    const c = E.ai.buildContext(inst, { question: "section du circuit des prises", selection: { type: "circuit", id: "cB" } });
    assert.ok(/cB \| B \| « Prises cuisine » \| d4 \| prises \| XVB 3G 2.5 mm² \| prise×1, prise2×1/.test(c), c);
    assert.ok(/OBJET SÉLECTIONNÉ : circuit cB B « Prises cuisine » protégé par -QF2/.test(c));
    assert.ok(/5.3.5 Section des conducteurs/.test(c));
    assert.ok(/- Vérifier l'absence de tension/.test(c));
    assert.ok(/"grd":"RESA"/.test(c));
    const p = E.ai.assistantPrompt(inst, { question: "Q ?", selection: null, history: [{ role: "user", text: "avant" }] });
    assert.ok(/Ne déclare JAMAIS/.test(p) && /absence de tension/.test(p) && /Utilisateur : avant/.test(p) && /```actions/.test(p));
  });
  t("IA : alias de symboles et pôles 1P+N alignés sur Elec.symbols", ctx => {
    const E = load(ctx), AI = E.ai, ids = E.symbols.map(s => s.id), set = new Set(ids);
    for (const [w, id] of [["radiateur", "chauffage"], ["convecteur", "chauffage"], ["bouton poussoir", "bouton-poussoir"], ["spot encastré", "lampe"], ["réglette néon", "fluo"], ["volet roulant", "volet"]])
      assert.equal(AI.normSymbol(w, ids).id, id, w);
    for (const s of AI.symbolList()) assert.ok(set.has(s.id), s.id);
    const pg = AI.normPage({ page: { type: "unifilaire" }, appareils: [{ ref: "Q1", kind: "disj", poles: "1P+N", In: 16 }] }, ids);
    assert.equal(pg.appareils[0].poles, "1N");
  });
};

module.exports.PAGES = [PAGE1, PAGE2];
