// Tests des règles RGIE parties 1 à 5 (app/elec/rules-p1-5.js) : un cas conforme et un cas non conforme par règle auto,
// cohérence de la matrice de couverture, performance de Elec.analyze.
const assert = require("assert");

module.exports = t => {
  const run = (E, i) => { E.invalidate(); return E.analyze(i); };
  const hits = (E, i, id, obj) => run(E, i).filter(r => r.ruleId === id && (!obj || r.objId === obj || (r.objs || []).includes(obj)));
  const dev = (i, id) => i.devices.find(d => d.id === id);
  const circ = (i, id) => i.circuits.find(c => c.id === id);
  const addCirc = (i, id, lettre, device, usage, pts, cable) => {
    i.circuits.push({ id, lettre, nom: "Test " + lettre, device, usage, cable: Object.assign({ type: "XVB", cond: "3G", section: 2.5, pose: "sous conduit encastré" }, cable || {}) });
    (pts || []).forEach((p, k) => i.points.push(Object.assign({ id: id + "p" + k, circuit: id, ordre: k + 1, local: "l1" }, p)));
  };
  const addDisj = (i, id, parent, In, extra) => i.devices.push(Object.assign({ id, tableau: "t1", parent, kind: "disj", repere: "-Q" + id, poles: 2, In, courbe: "C", pdc: 6 }, extra || {}));

  // Pour chaque règle auto : ok(i) rend l'exemple conforme pour cette règle, ko(i) le rend non conforme. obj = objet attendu.
  const CASES = {
    "p3-schema-adresse": { ok: i => { i.adresse = "Rue Exemple 1, 1000 Bruxelles"; }, ko: i => { i.adresse = ""; } },
    "p3-schema-responsable": { obj: "t1", ok: i => { i.cartouche.auteur = "K. Test"; i.cartouche.qualite = "Propriétaire"; }, ko: i => { i.cartouche.auteur = ""; } },
    "p3-schema-version": { ok: i => { i.cartouche.version = "1"; }, ko: i => { i.cartouche.version = ""; } },
    "p3-alim-caract": { ok: i => { i.raccord.icc = 3; }, ko: i => { i.raccord.reseau = ""; } },
    "p3-circuit-lettre": { obj: "cB", ok: () => {}, ko: i => { circ(i, "cB").lettre = "A"; } },
    "p3-point-ordre": { obj: "cB", ok: () => {}, ko: i => { i.points.find(p => p.id === "p4").ordre = 1; } },
    "p3-unif-cable": { obj: "cA", ok: () => {}, ko: i => { circ(i, "cA").cable.section = null; } },
    "p3-unif-pose": { obj: "cA", ok: i => { circ(i, "cA").cable.pose = "sous conduit encastré"; }, ko: () => {} },
    "p3-unif-prot": { obj: "d3", ok: () => {}, ko: i => { dev(i, "d3").In = null; } },
    "p3-unif-prot-type": { obj: "d2", ok: () => {}, ko: i => { dev(i, "d2").typeDiff = ""; } },
    "p3-unif-sources": { ok: i => { i.raccord.production.pv.kwc = 4; i.devices.push({ id: "dO", tableau: "t1", parent: "d1", kind: "onduleur", repere: "-T1" }); }, ko: i => { i.raccord.production.pv.kwc = 4; } },
    "p3-plan-position": {
      ok: i => { i.plans = [{ id: "pl1", niveau: "Rez" }]; for (const o of [...i.points, ...i.tableaux]) i.vues.position.pos[o.id] = { plan: "pl1", x: 1, y: 1 }; },
      ko: i => { i.plans = [{ id: "pl1", niveau: "Rez" }]; for (const o of i.tableaux) i.vues.position.pos[o.id] = { plan: "pl1", x: 1, y: 1 }; } },
    "p3-rep-device": { obj: "d4", ok: () => {}, ko: i => { dev(i, "d4").repere = "-QF1"; } },
    "p3-rep-tableau": { obj: "t2", ok: i => { i.tableaux.push({ id: "t2", nom: "Garage", repere: "+TD1", rangees: 1, modules: 13 }); }, ko: i => { i.tableaux.push({ id: "t2", nom: "Garage", repere: "", rangees: 1, modules: 13 }); } },
    "p4-tnc-interdit": { ok: i => { i.raccord.terre.schema = "TT"; }, ko: i => { i.raccord.terre.schema = "TN-C"; } },
    "p4-terre-r": { ok: i => { i.raccord.terre.R = 99; }, ko: i => { i.raccord.terre.R = 120; } },
    "p4-ddr-origine": { obj: "cC", ok: () => {}, ko: i => { dev(i, "d5").parent = "d0"; } },
    "p4-ddr30-prises-eclairage": { obj: "cB", ok: () => {}, ko: i => { dev(i, "d4").parent = "d1"; } },
    "p4-ddr30-sdb-lavage": { obj: "cL", ok: i => { addDisj(i, "dL", "d2", 16); addCirc(i, "cL", "D", "dL", "dedie", [{ kind: "lave-linge" }]); i.circuits.at(-1).dedie = "lave-linge"; },
      ko: i => { addDisj(i, "dL", "d1", 16); addCirc(i, "cL", "D", "dL", "dedie", [{ kind: "lave-linge" }]); i.circuits.at(-1).dedie = "lave-linge"; } },
    "p4-ddr30-max8": { obj: "d2", ok: () => {}, ko: i => { for (let k = 0; k < 7; k++) { addDisj(i, "dx" + k, "d2", 16); addCirc(i, "cx" + k, "X" + String.fromCharCode(65 + k), "dx" + k, "eclairage", [{ kind: "lampe" }], { section: 1.5 }); } } },
    "p4-r30-deux-ddr": { obj: "t1", ok: i => { i.raccord.terre.R = 40; i.devices.push({ id: "d2b", tableau: "t1", parent: "d1", kind: "diff", repere: "-FB3", poles: 2, In: 40, idn: 30, typeDiff: "A" }); }, ko: i => { i.raccord.terre.R = 40; } },
    "p4-r30-16socles": { obj: "d2", ok: i => { i.raccord.terre.R = 40; }, ko: i => { i.raccord.terre.R = 40; i.points.find(p => p.id === "p3").qty = 17; } },
    "p4-r30-100ma": { obj: "cC", ok: i => { i.raccord.terre.R = 40; i.devices.push({ id: "d6", tableau: "t1", parent: "d1", kind: "diff", repere: "-FB4", poles: 2, In: 40, idn: 100, typeDiff: "A" }); dev(i, "d5").parent = "d6"; }, ko: i => { i.raccord.terre.R = 40; } },
    "p4-chauffage-noye": { obj: "cH", ok: i => { i.devices.push({ id: "dH0", tableau: "t1", parent: "d1", kind: "diff", repere: "-FB5", poles: 2, In: 40, idn: 100, typeDiff: "A" }); addDisj(i, "dH", "dH0", 16); addCirc(i, "cH", "H", "dH", "dedie", [{ kind: "chauffage" }]); i.circuits.at(-1).dedie = "chauffage-sol"; },
      ko: i => { addDisj(i, "dH", "d1", 16); addCirc(i, "cH", "H", "dH", "dedie", [{ kind: "chauffage" }]); i.circuits.at(-1).dedie = "chauffage-sol"; } },
    "p4-circuit-protege": { obj: "cA", ok: () => {}, ko: i => { circ(i, "cA").device = "d2"; } },
    "p4-calibre-section": { obj: "cB", ok: () => {}, ko: i => { dev(i, "d4").In = 25; } },
    "p4-ib-in": { obj: "cC", ok: i => { i.points.find(p => p.id === "p5").puissanceW = 7000; }, ko: () => {} },
    "p4-pdc": { obj: "d3", ok: () => {}, ko: i => { dev(i, "d3").pdc = 1.5; } },
    "p4-detect-2-conducteurs": { obj: "d3", ok: () => {}, ko: i => { dev(i, "d3").poles = 1; } },
    "p4-surtension": { ok: i => { i.devices.push({ id: "dP", tableau: "t1", parent: "d0", kind: "parafoudre", repere: "-FA1" }); }, ko: () => {} },
    "p5-section-min": { obj: "cB", ok: () => {}, ko: i => { circ(i, "cB").cable.section = 1.5; } },
    "p5-circuit-dedie": { obj: "cB", ok: () => {}, ko: i => { i.points.push({ id: "pLV", circuit: "cB", ordre: 3, kind: "lave-vaisselle", local: "l1" }); } },
    "p5-dedie-manquant": { obj: "t1", ok: i => { i.raccord.consommateurs = ["cuisson"]; }, ko: () => {} },
    "p5-socles-max8": { obj: "cB", ok: () => {}, ko: i => { i.points.find(p => p.id === "p3").qty = 8; } },
    "p5-eclairage-2circuits": { obj: "t1", ok: i => { addDisj(i, "dE", "d2", 16); addCirc(i, "cE", "E", "dE", "eclairage", [{ kind: "lampe" }], { section: 1.5 }); }, ko: () => {} },
    "p5-socle-terre": { obj: "cB", ok: () => {}, ko: i => { circ(i, "cB").cable.cond = "2x"; } },
    "p5-pe-canalisation": { obj: "cA", ok: () => {}, ko: i => { circ(i, "cA").cable.cond = "2x"; } },
    "p5-ddr-typeA": { obj: "d2", ok: () => {}, ko: i => { dev(i, "d2").typeDiff = "AC"; } },
    "p5-ddr-tete-40a": { obj: "d1", ok: () => {}, ko: i => { dev(i, "d1").In = 25; } },
    "p5-ddr-poles": { obj: "d1", ok: () => {}, ko: i => { i.raccord.reseau = "3N400"; } },
    "p5-sect-omnipolaire": { obj: "d5", ok: () => {}, ko: i => { circ(i, "cC").cable.cond = "5G"; } },
    "p5-is-general": { obj: "t1", ok: i => { i.devices.push({ id: "dS", tableau: "t1", parent: "d0", kind: "sectionneur", repere: "-QS1", poles: 2, In: 63 }); dev(i, "d1").parent = "dS"; },
      ko: i => { i.devices.push({ id: "dS", tableau: "t1", parent: "d0", kind: "sectionneur", repere: "-QS1", poles: 2, In: 32 }); dev(i, "d1").parent = "dS"; } },
    "p5-ip-ad": { obj: "p3", ok: i => { i.locaux[0].type = "cave"; i.points.find(p => p.id === "p3").ip = "IP44"; }, ko: i => { i.locaux[0].type = "cave"; i.points.find(p => p.id === "p3").ip = "IP20"; } },
    "p5-pose-conducteurs": { obj: "cA", ok: i => { Object.assign(circ(i, "cA").cable, { type: "VOB", pose: "sous conduit apparent" }); }, ko: i => { Object.assign(circ(i, "cA").cable, { type: "VOB", pose: "apparent" }); } },
    "p5-souterrain": { obj: "cA", ok: i => { Object.assign(circ(i, "cA").cable, { type: "EXVB", pose: "enterré" }); }, ko: i => { Object.assign(circ(i, "cA").cable, { type: "VOB", pose: "enterré" }); } },
    "p5-icc-3000": { ok: i => { i.raccord.icc = 3; }, ko: i => { i.raccord.icc = 6; } },
    "p5-terre-type": { ok: i => { i.raccord.terre.type = "boucle"; i.raccord.travaux = "neuve"; }, ko: i => { i.raccord.terre.type = "piquet"; i.raccord.travaux = "neuve"; } },
    "p5-ddr-essai": { obj: "d2", ok: i => { i.mesures.diffs.d2 = { test: true }; }, ko: i => { i.mesures.diffs.d2 = { test: false }; } },
    "p5-isolement": { obj: "cA", ok: i => { i.mesures.isolement.cA = 200; }, ko: i => { i.mesures.isolement.cA = 0.3; } },
    "p5-continuite-pe": { ok: i => { i.mesures.continuite.ok = true; }, ko: i => { i.mesures.continuite.ok = false; } }
  };

  t("chaque règle auto des parties 1-5 a un cas de test", ctx => {
    const E = ctx.Elec;
    const mine = E.rules.filter(r => r.kind === "auto" && /^p[345]-/.test(r.id) && !/-derog/.test(r.id));
    assert.ok(mine.length >= 45, "règles auto : " + mine.length);
    const missing = mine.filter(r => !CASES[r.id]).map(r => r.id);
    assert.deepEqual(missing, []);
  });

  for (const [id, c] of Object.entries(CASES)) {
    t("règle " + id + " : conforme / non conforme", ctx => {
      const E = ctx.Elec;
      assert.ok(E.rules.some(r => r.id === id), "règle absente : " + id);
      const a = E.sample(); c.ok(a);
      assert.equal(hits(E, a, id, c.obj).length, 0, "cas conforme signalé : " + JSON.stringify(hits(E, a, id, c.obj).map(r => r.msg)));
      const b = E.sample(); c.ko(b);
      const h = hits(E, b, id, c.obj);
      assert.ok(h.length > 0, "cas non conforme non détecté");
      h.forEach(r => { assert.ok(r.msg && r.ref, "message et référence"); assert.ok(!/Erreur interne/.test(r.msg), r.msg); });
    });
  }

  t("règles dérogeables : régime concerné à null, ref et derogeable renseignés", ctx => {
    const E = ctx.Elec;
    const der = E.rules.filter(r => r.derogeable && /^p[345]-/.test(r.id) && !/-derog/.test(r.id));
    assert.ok(der.length >= 15);
    for (const r of der) {
      assert.ok(/8\.2\.[12]/.test(r.derogeable), r.id);
      assert.ok(r.regimes.nouveau, r.id);
      if (/8\.2\.1/.test(r.derogeable)) assert.equal(r.regimes.ancien, null, r.id);
      if (/8\.2\.2/.test(r.derogeable)) assert.equal(r.regimes.ancienRGIE, null, r.id);
      assert.ok(r.scope !== "installation" && r.scope !== "local", r.id + " : une règle dérogeable doit porter sur un objet à régime");
    }
    // Une partie « ancienne » n'est plus signalée par la règle de base (la variante appartient à rules-p6-9.js).
    const i = E.sample(); i.tableaux[0].regime = "ancien"; circ(i, "cB").cable.section = 1.5;
    assert.equal(hits(E, i, "p5-section-min").length, 0);
  });

  t("aucune erreur interne sur une installation vide ou incomplète", ctx => {
    const E = ctx.Elec;
    for (const i of [E.blank(), Object.assign(E.sample(), { devices: [] }), Object.assign(E.sample(), { points: [], locaux: [] })]) {
      const r = run(E, i);
      assert.ok(!r.some(x => /Erreur interne/.test(x.msg)), JSON.stringify(r.filter(x => /Erreur interne/.test(x.msg))));
    }
  });

  t("matrice de couverture parties 1-5", ctx => {
    const E = ctx.Elec;
    const cov = E.coverage.filter(c => c.partie >= 1 && c.partie <= 5);
    assert.ok(cov.length > 200, "articles : " + cov.length);
    const ids = new Set(E.rules.map(r => r.id));
    const keys = new Set();
    for (const c of cov) {
      assert.ok(["auto", "mesure", "visuel", "info", "na"].includes(c.statut), c.article);
      assert.ok(!keys.has(c.article), "article en double : " + c.article); keys.add(c.article);
      assert.equal(String(c.article).split(".")[0], String(c.partie), c.article);
      for (const r of c.rules) assert.ok(ids.has(r), c.article + " → règle inconnue " + r);
      if (["auto", "mesure", "visuel"].includes(c.statut)) assert.ok(c.rules.length > 0, c.article + " sans règle");
      if (c.statut === "auto") assert.ok(c.rules.some(r => (E.rules.find(x => x.id === r) || {}).kind === "auto"), c.article + " : statut auto sans règle auto");
    }
    // Chaque règle des parties 1-5 est rattachée à au moins un article.
    const linked = new Set(cov.flatMap(c => c.rules));
    const orphan = E.rules.filter(r => (/^p[345]-/.test(r.id) || /^(m|v)-/.test(r.id)) && !/-derog/.test(r.id) && !linked.has(r.id)).map(r => r.id);
    assert.deepEqual(orphan, []);
  });

  t("checklist : mesures et contrôles visuels applicables", ctx => {
    const E = ctx.Elec, cl = E.checklist(E.sample());
    for (const id of ["m-terre", "m-isolement", "m-continuite", "m-ddr-essai", "v-equipot-principale", "v-obturateurs"]) assert.ok(cl.some(x => x.id === id), id);
    assert.ok(!cl.some(x => x.id === "v-decouplage"), "découplage sans production");
    assert.ok(cl.every(x => x.consigne));
  });

  t("performance : analyse < 200 ms pour 40 circuits / 300 points", ctx => {
    const E = ctx.Elec, i = E.sample();
    i.circuits = []; i.points = [];
    i.devices = i.devices.filter(d => ["d0", "d1", "d2"].includes(d.id));
    for (let k = 0; k < 5; k++) i.devices.push({ id: "dd" + k, tableau: "t1", parent: "d1", kind: "diff", repere: "-FB" + (k + 3), poles: 2, In: 40, idn: 30, typeDiff: "A" });
    for (let k = 0; k < 40; k++) {
      const L = k < 26 ? String.fromCharCode(65 + k) : "A" + String.fromCharCode(65 + k - 26);
      addDisj(i, "q" + k, "dd" + (k % 5), k % 2 ? 20 : 16);
      addCirc(i, "c" + k, L, "q" + k, k % 2 ? "prises" : "eclairage", [], { section: k % 2 ? 2.5 : 1.5 });
      for (let n = 0; n < 7 + (k < 20 ? 1 : 0); n++) i.points.push({ id: "pt" + k + "_" + n, circuit: "c" + k, ordre: n + 1, kind: k % 2 ? "prise" : (n % 2 ? "interrupteur" : "lampe"), local: "l" + (1 + n % 3) });
    }
    assert.equal(i.points.length, 300);
    run(E, i); // échauffement
    const t0 = Date.now(); E.invalidate(); const r = E.analyze(i); const ms = Date.now() - t0;
    assert.ok(Array.isArray(r));
    assert.ok(ms < 200, "analyse en " + ms + " ms"); if (process.env.ELEC_PERF) console.log("   analyse 40 circuits / 300 points : " + ms + " ms");
  });

  t("responsable : qualité exigée en plus du nom (3.1.2.1)", ctx => {
    const E = ctx.Elec, i = E.sample(); i.cartouche.auteur = "K. Test"; i.cartouche.qualite = "";
    assert.equal(hits(E, i, "p3-schema-responsable", "t1").length, 1);
    i.cartouche.qualite = "Propriétaire"; i.maj = "x";
    assert.equal(hits(E, i, "p3-schema-responsable", "t1").length, 0);
  });
  t("5.3.5.2 b : points lumineux d'une même commande = un socle ; comptage incertain → à vérifier", ctx => {
    const E = ctx.Elec, i = E.sample();
    // 7 socles + 4 points lumineux commandés par un seul interrupteur = 8 → conforme
    addCirc(i, "cM", "M", "d4", "mixte", [...Array.from({ length: 7 }, () => ({ kind: "prise" })), { kind: "interrupteur" }, ...Array.from({ length: 4 }, () => ({ kind: "lampe" }))]);
    assert.equal(hits(E, i, "p5-socles-max8", "cM").length, 0, "un interrupteur commun : 1 socle");
    const s = E.soclesCircuit(i, circ(i, "cM")); assert.equal(s.min, 8); assert.equal(s.est, 8); assert.equal(s.max, 11);
    // deux interrupteurs : estimation 9 > 8 mais minimum 8 → à vérifier
    i.points.push({ id: "cMx", circuit: "cM", ordre: 20, kind: "interrupteur", local: "l1" }); i.maj = "y";
    const h = hits(E, i, "p5-socles-max8", "cM"); assert.equal(h.length, 1); assert.equal(h[0].gravite, "av");
    // 9 socles : non conforme quelle que soit la commande
    i.points.push({ id: "cMy", circuit: "cM", ordre: 21, kind: "prise", local: "l1" }); i.points.push({ id: "cMz", circuit: "cM", ordre: 22, kind: "prise", local: "l1" }); i.maj = "z";
    assert.equal(hits(E, i, "p5-socles-max8", "cM")[0].gravite, "nc");
  });
  t("4.2.4.3 : 16 socles par différentiel, points lumineux groupés", ctx => {
    const E = ctx.Elec, i = E.sample(); i.raccord.terre.R = 50;
    for (let k = 0; k < 3; k++) addCirc(i, "cL" + k, "L" + k, "d3", "eclairage", Array.from({ length: 6 }, () => ({ kind: "lampe" })), { section: 1.5 });
    addCirc(i, "cP", "P", "d4", "mixte", [...Array.from({ length: 6 }, () => ({ kind: "prise" })), { kind: "interrupteur" }, ...Array.from({ length: 6 }, () => ({ kind: "lampe" }))]);
    // sous d2 : cA 1 + cB 2 + 3 circuits d'éclairage (1 groupe chacun) + cP 6 socles + 1 groupe = 13 (l'ancien comptage donnait 18)
    assert.equal(hits(E, i, "p4-r30-16socles", "d2").length, 0);
    for (let k = 0; k < 5; k++) i.points.push({ id: "cPs" + k, circuit: "cP", ordre: 30 + k, kind: "interrupteur", local: "l1" }); i.maj = "q";
    const h = hits(E, i, "p4-r30-16socles", "d2"); assert.equal(h.length, 1); assert.equal(h[0].gravite, "av", "6 commandes : estimation 18 > 16, minimum 13 → à vérifier");
  });
  t("4.4.4.2 : 1P+N admis seulement en disjoncteur différentiel", ctx => {
    const E = ctx.Elec, i = E.sample();
    dev(i, "d3").poles = "1N";
    assert.equal(hits(E, i, "p4-detect-2-conducteurs", "d3").length, 1, "disjoncteur 1P+N signalé");
    dev(i, "d3").kind = "disjdiff"; dev(i, "d3").idn = 30; dev(i, "d3").typeDiff = "A"; i.maj = "a";
    assert.equal(hits(E, i, "p4-detect-2-conducteurs", "d3").length, 0, "disjoncteur différentiel 1P+N admis");
    dev(i, "d3").poles = 1; i.maj = "b";
    assert.equal(hits(E, i, "p4-detect-2-conducteurs", "d3").length, 1);
    assert.equal(E.polesText("1N"), "1P+N"); assert.equal(E.normPoles("1P+N"), "1N"); assert.equal(E.normPoles("2"), 2);
  });
  t("IP sans préfixe accepté en lecture (« 44 », « ip44 »)", ctx => {
    const E = ctx.Elec;
    assert.equal(E.normIp("44"), "IP44"); assert.equal(E.normIp("ip x4"), "IPX4"); assert.equal(E.normIp("IP4X"), "IP4X"); assert.equal(E.normIp(""), "");
    const mk = ip => { const i = E.sample(); i.locaux.push({ id: "lx", nom: "Terrasse", type: "exterieur" }); addCirc(i, "cX", "X", "d4", "prises", [{ kind: "prise", local: "lx", ip }]); return i; };
    const a = E.analyze(mk("44")).filter(r => r.objId === "cXp0" && /IP/.test(r.msg) && r.gravite === "nc");
    const b = E.analyze(mk("IP44")).filter(r => r.objId === "cXp0" && /IP/.test(r.msg) && r.gravite === "nc");
    const c = E.analyze(mk("IP20")).filter(r => r.objId === "cXp0" && /IP/.test(r.msg) && r.gravite === "nc");
    assert.deepEqual(a.map(r => r.ruleId), b.map(r => r.ruleId)); assert.ok(c.length > a.length, "IP20 plus sévère que 44");
    const n = E.normalize({ points: [{ id: "p", ip: "55" }], tableaux: [{ id: "t", ip: "ip4x" }] });
    assert.equal(n.points[0].ip, "IP55"); assert.equal(n.tableaux[0].ip, "IP4X");
  });
};
