const assert = require("assert");
module.exports = t => {
  t("index et diff amont", ctx => {
    const E = ctx.Elec, i = E.sample(), ix = E.idx(i);
    assert.equal(ix.pointsOf("cA").length, 2);
    assert.deepEqual(ix.diffAbove("cA").map(d => d.id), ["d2", "d1"]);
    assert.equal(ix.circuitsUnder("d1").length, 3);
    assert.equal(E.ref(i.points[0], i), "A1");
  });
  t("régime hérité du tableau", ctx => {
    const E = ctx.Elec, i = E.sample(); i.tableaux[0].regime = "ancien"; E.invalidate();
    assert.equal(E.regimeOf(i, i.points[0]), "ancien");
    i.circuits[0].regime = "nouveau";
    assert.equal(E.regimeOf(i, i.points[0]), "nouveau");
  });
  t("suppression en cascade", ctx => {
    const E = ctx.Elec, i = E.sample(); E.remove(i, "device", "d2");
    assert.equal(i.circuits.length, 1); assert.equal(i.points.length, 1);
  });
  t("lettre suivante", ctx => { const E = ctx.Elec, i = E.sample(); assert.equal(E.nextLetter(i), "D"); });
  t("Elec.flush sur pagehide et visibilitychange → hidden (écouteurs posés une fois)", async () => {
    const fs = require("fs"), path = require("path"), vm = require("vm");
    const L = {}, D = {}, add = o => (e, f) => { (o[e] = o[e] || []).push(f); };
    const store = {}, sets = [];
    const ctx = { console, setTimeout, clearTimeout, JSON, Math, Date, Promise, Map, Set, toast: () => {},
      S: { db: { doc: p => ({ get: async () => ({ exists: false }), set: async d => { sets.push(p); store[p] = d; } }) } },
      document: { visibilityState: "visible", addEventListener: add(D), getElementById: () => null } };
    ctx.window = ctx; ctx.addEventListener = add(L);
    vm.createContext(ctx);
    const src = fs.readFileSync(path.resolve(__dirname, "../../app/elec/model.js"), "utf8");
    vm.runInContext(src, ctx); vm.runInContext(src, ctx); // second chargement : pas de doublon
    assert.equal((L.pagehide || []).length, 1); assert.equal((D.visibilitychange || []).length, 1);
    const E = ctx.Elec; E.inst = E.blank(); E.save(E.inst); assert.equal(sets.length, 0);
    ctx.document.visibilityState = "hidden"; D.visibilitychange[0](); await new Promise(r => setTimeout(r, 10));
    assert.equal(sets.length, 1, "enregistré au masquage");
    E.save(E.inst); L.pagehide[0](); await new Promise(r => setTimeout(r, 10)); assert.equal(sets.length, 2, "enregistré sur pagehide");
  });
};
