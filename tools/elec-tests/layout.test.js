// Tests de app/elec/layout.js : déterminisme, colonnes sans chevauchement, points repérés, SVG bien formés.
const assert = require("assert");

function big(E) {
  const i = E.blank(); i.maj = "2026-12-03T10:00:00Z";
  i.tableaux = [{ id: "t1", nom: "Tableau principal", repere: "+TP", rangees: 6, modules: 18, regime: "nouveau" }, { id: "t2", nom: "Tableau étage", repere: "+TD1", rangees: 3, modules: 13, regime: "ancien" }];
  i.devices = [{ id: "d0", tableau: "t1", parent: null, kind: "branchement", repere: "-QA0", poles: 2, In: 40 }, { id: "dg", tableau: "t1", parent: "d0", kind: "diff", repere: "-FB0", poles: 2, In: 63, idn: 300, typeDiff: "A" }];
  const kinds = ["lampe", "interrupteur", "prise", "prise2"];
  let pn = 0, dn = 1;
  for (let g = 0; g < 5; g++) {
    const tab = g < 4 ? "t1" : "t2";
    const dd = { id: "df" + g, tableau: tab, parent: g < 4 ? "dg" : null, kind: "diff", repere: "-FB" + (g + 1), poles: 2, In: 40, idn: 30, typeDiff: "A" };
    i.devices.push(dd);
    for (let k = 0; k < 8; k++) {
      const d = { id: "q" + dn, tableau: tab, parent: dd.id, kind: "disj", repere: "-QF" + dn, poles: 2, In: 16, courbe: "C", pdc: 6 }; i.devices.push(d);
      const c = { id: "c" + dn, lettre: E.nextLetter(i), nom: "Circuit <" + dn + ">", device: d.id, usage: "prises", cable: { type: "XVB", cond: "3G", section: 2.5 } };
      i.circuits.push(c);
      if (g === 3 && k === 7) { c.usage = "tableau"; c.alimenteTableau = "t2"; dn++; continue; }
      for (let j = 0; j < 8 && pn < 300; j++) i.points.push({ id: "p" + (++pn), circuit: c.id, ordre: j + 1, kind: kinds[(j + k) % 4] });
      dn++;
    }
  }
  return i;
}
const wellFormed = s => {
  assert.ok(s.startsWith("<svg") && s.endsWith("</svg>"), "balise svg");
  assert.ok(/viewBox="0 0 \d+ \d+"/.test(s), "viewBox");
  assert.ok(!/NaN|undefined|Infinity/.test(s), "NaN/undefined/Infinity dans le SVG");
  assert.ok(!/<style|<use|<script/.test(s), "balise interdite");
  // équilibre des balises <g>
  const open = (s.match(/<g[\s>]/g) || []).length, close = (s.match(/<\/g>/g) || []).length;
  assert.equal(open, close, "balises <g> équilibrées");
  assert.ok(!/<text[^>]*>[^<]*[<>][^<]*<\/text>/.test(s), "texte non échappé");
};

module.exports = t => {
  t("layoutUni déterministe", ctx => {
    const E = ctx.Elec;
    const a = JSON.stringify(E.layoutUni(big(E))); E.invalidate();
    const b = JSON.stringify(E.layoutUni(big(E)));
    assert.equal(a, b);
    assert.equal(E.svgUni(big(E)), E.svgUni(big(E)));
  });
  t("layoutUni : une colonne par circuit, sans chevauchement", ctx => {
    const E = ctx.Elec, i = big(E), L = E.layoutUni(i);
    assert.equal(L.cols.length, i.circuits.length);
    // deux colonnes sont soit espacées d'au moins COL, soit (alimentation d'un divisionnaire) disjointes verticalement
    for (const a of L.cols) for (const b of L.cols) if (a !== b) {
      const dx = Math.abs(a.x - b.x);
      assert.ok(dx >= E.UNI.COL || a.y1 < b.y0 || b.y1 < a.y0, "colonnes en conflit " + a.circuit + "/" + b.circuit);
    }
    // appareils : jamais deux sur la même position
    const dpos = new Set(L.items.filter(x => x.type === "device").map(x => x.x + ":" + x.y));
    assert.equal(dpos.size, i.devices.length);
    // aucune boîte d'objet ne chevauche une autre
    const its = L.items.filter(x => x.type !== "orphans");
    for (let a = 0; a < its.length; a++) for (let b = a + 1; b < its.length; b++) {
      const p = its[a], q = its[b];
      const ov = p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1;
      assert.ok(!ov, "chevauchement " + p.id + " / " + q.id);
    }
  });
  t("layoutUni : origine en haut à gauche, protections au-dessus de leurs circuits", ctx => {
    const E = ctx.Elec, i = big(E), L = E.layoutUni(i), by = new Map(L.items.map(x => [x.id, x]));
    for (const c of i.circuits) { const d = by.get(c.device), ci = by.get(c.id); assert.ok(d.y < ci.y, "protection sous son circuit " + c.id); }
    for (const d of i.devices) if (d.parent) assert.ok(by.get(d.parent).y < by.get(d.id).y, "appareil au-dessus de son aval");
    const root = by.get("d0"); assert.ok(L.items.every(x => x.x >= root.x - 1 && x.y >= root.y - 1));
    assert.ok(by.get("df4").y > by.get("q1").y, "tableau divisionnaire sous son circuit d'alimentation");
  });
  t("tous les points présents avec repère, dans l'ordre", ctx => {
    const E = ctx.Elec, i = big(E), L = E.layoutUni(i), s = E.svgUni(i);
    const pts = L.items.filter(x => x.type === "point");
    assert.equal(pts.length, i.points.length);
    for (const p of i.points) {
      const ref = E.ref(p, i);
      assert.ok(new RegExp(`data-id="${p.id}"[^>]*>(?:(?!</g></g>).)*?>${ref}</text>`).test(s), "repère " + ref);
    }
    const byC = {}; for (const it of pts) (byC[it.circuit] = byC[it.circuit] || []).push(it);
    for (const c in byC) { const ys = byC[c].map(x => x.y); assert.deepEqual(ys, ys.slice().sort((a, b) => a - b)); }
  });
  t("annotations RGIE 3.1.2.2 : protections, câbles, cadres, partie ancienne, cartouche", ctx => {
    const E = ctx.Elec, i = E.sample(); i.adresse = "Rue <test>"; i.cartouche.auteur = "KC"; i.cartouche.version = "v3"; i.tableaux[0].regime = "ancien"; i.circuits[1].cable.pose = "B1";
    const s = E.svgUni(i);
    wellFormed(s);
    for (const x of ["-QF1", "C16 A 2P", "6 kA", "300 mA type A", "30 mA type A", "XVB 3G1,5 mm²", "XVB 3G6 mm²", "pose B1", "Tableau principal  +TP", "partie ancienne", "Rue &lt;test&gt;", "KC", "v3", "SCHÉMA UNIFILAIRE", "R = 25 Ω"]) assert.ok(s.includes(x), "manque " + x);
    assert.ok(/stroke-dasharray="7 4"/.test(s), "cadre pointillé du tableau");
  });
  t("positions manuelles prioritaires", ctx => {
    const E = ctx.Elec, i = E.sample();
    i.vues.uni.pos = { cA: { x: 900, y: 700 }, d5: { x: 1000, y: 200 } };
    let L = E.layoutUni(i); const a = L.items.find(x => x.id === "cA");
    assert.notEqual(a.x, 900);
    i.vues.uni.manuel = true; E.invalidate(); L = E.layoutUni(i);
    const c = L.items.find(x => x.id === "cA"), p = L.items.find(x => x.id === "p1");
    assert.equal(c.x, 900); assert.equal(c.y, 700); assert.ok(p.x === 900 && p.y > 700, "les points suivent leur circuit");
    assert.equal(L.items.find(x => x.id === "d5").x, 1000);
    wellFormed(E.svgUni(i, { highlight: { d5: "nc" }, selected: ["p1"], interactive: true }));
  });
  t("SVG bien formés : grande installation, surbrillance, sélection", ctx => {
    const E = ctx.Elec, i = big(E);
    const s = E.svgUni(i, { highlight: ["q1", "p5"], selected: new Set(["c3"]), interactive: true });
    wellFormed(s);
    assert.ok(s.includes('stroke="#bf3328"'));
  });
  t("plan de tableau : remplissage automatique, positions manuelles, débordement", ctx => {
    const E = ctx.Elec, i = E.sample();
    let L = E.layoutTableau(i, "t1");
    assert.deepEqual(L.cells.map(c => c.id), ["d1", "d2", "d3", "d4", "d5"]);
    assert.ok(L.overflow.includes("d0"));
    assert.equal(L.cells[0].rangee, 0); assert.equal(L.cells[0].slot, 0);
    i.vues.tableau.pos.d5 = { rangee: 2, slot: 4 };
    L = E.layoutTableau(i, "t1");
    const c5 = L.cells.find(c => c.id === "d5"); assert.equal(c5.rangee, 2); assert.equal(c5.slot, 4);
    assert.equal(L.free.length, L.rows * L.modules - L.cells.reduce((a, c) => a + c.n, 0));
    i.tableaux[0].rangees = 1; i.tableaux[0].modules = 4; delete i.vues.tableau.pos.d5;
    L = E.layoutTableau(i, "t1"); assert.ok(L.overflow.length >= 2);
    const s = E.svgTableau(i, "t1", { highlight: { d1: "av" }, selected: "d2" });
    wellFormed(s); assert.ok(s.includes("Non placés"));
    const s2 = E.svgTableau(big(E), "t1"); wellFormed(s2); assert.ok(s2.includes("PLAN DE TABLEAU"));
  });
  t("plan de position : fond, points repérés, légende, échelle, recadrage", ctx => {
    const E = ctx.Elec, i = E.sample();
    i.plans = [{ id: "pl1", niveau: "Rez", nom: "Rez", blob: "b1", w: 1000, h: 800, rot: 90, crop: { x: 50, y: 40, w: 700, h: 900 }, echelle: { p1: { x: 0, y: 0 }, p2: { x: 500, y: 0 }, mm: 5000 } }];
    i.vues.position.pos = { p1: { plan: "pl1", x: 100, y: 100, rot: 0 }, p3: { plan: "pl1", x: 300, y: 200, rot: 90 }, t1: { plan: "pl1", x: 50, y: 500 } };
    const s = E.svgPosition(i, "pl1", { planHref: "data:image/png;base64,AAAA", highlight: ["p3"] });
    wellFormed(s);
    for (const x of ["A1", "B1", "+TP", "LÉGENDE", "Rez", "rotate(90)", "clip-path", "data:image/png;base64,AAAA"]) assert.ok(s.includes(x), "manque " + x);
    assert.ok(!s.includes(">A2<"), "point non placé absent");
    const F = E.planFrame(i.plans[0]);
    assert.equal(F.W, 700); assert.equal(F.H, 900);
    const q = F.fromImg(123, 456), r = F.toImg(q.x, q.y);
    assert.ok(Math.abs(r.x - 123) < 1e-6 && Math.abs(r.y - 456) < 1e-6, "aller-retour image ↔ plan");
    assert.equal(E.mmPerPx(i.plans[0]), 10);
    wellFormed(E.svgPosition(i, "inexistant"));
  });
  t("repli sans symbols.js (rectangle libellé)", ctx => {
    const E = ctx.Elec; const sym = E.sym, symFor = E.symFor; E.sym = null; E.symFor = null;
    try { const s = E.svgUni(E.sample()); wellFormed(s); assert.ok(s.includes(">ΔI<") || s.includes(">Q<")); }
    finally { E.sym = sym; E.symFor = symFor; }
  });
  t("1P+N affiché « 1P+N » (unifilaire et plan de tableau)", ctx => {
    const E = ctx.Elec, i = E.sample(); i.devices.find(d => d.id === "d3").poles = "1N"; E.invalidate();
    assert.ok(E.svgUni(i).includes("1P+N")); assert.ok(E.svgTableau(i, "t1").includes("1P+N"));
    assert.ok(!E.svgUni(i).includes("1NP"));
  });
};
