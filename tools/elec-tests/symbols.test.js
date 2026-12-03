const assert = require("assert");
const FAMILLES = ["origine", "protection", "commande", "point", "appareil", "production", "liaison", "tableau"];
const KINDS = ["branchement", "compteur", "sectionneur", "disj", "diff", "disjdiff", "fusible", "parafoudre", "contacteur", "telerupteur", "relais", "minuterie", "interrupteur", "onduleur", "batterie", "borne", "autre"];

// Contrôle minimal de bonne formation XML : balises équilibrées, pas de valeurs invalides.
function wellFormed(s, where) {
  assert.ok(/^<g[\s>]/.test(s), where + " : doit commencer par <g");
  assert.ok(s.endsWith("</g>"), where + " : doit finir par </g>");
  assert.ok(!/undefined|NaN|Infinity|null/.test(s), where + " : valeur invalide dans " + s.slice(0, 200));
  assert.ok(!/<style|<use[\s>]/.test(s), where + " : <style>/<use> interdits");
  const stack = [];
  const re = /<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g; let m;
  const txt = s.replace(/<text[^>]*>[^<]*<\/text>/g, "<text/>");
  while ((m = re.exec(txt))) {
    if (m[1]) { assert.equal(stack.pop(), m[2], where + " : balise </" + m[2] + "> mal fermée"); }
    else if (!m[4]) stack.push(m[2]);
    const attrs = m[3].match(/\s[\w-]+="[^"]*"/g) || [];
    assert.equal(attrs.join("").length, m[3].replace(/\s+$/, "").length, where + " : attributs mal formés dans <" + m[2] + m[3] + ">");
  }
  assert.equal(stack.length, 0, where + " : balises non fermées " + stack.join(","));
}

module.exports = t => {
  t("ids requis (exemple + kinds du contrat)", ctx => {
    const E = ctx.Elec;
    for (const id of ["lampe", "interrupteur", "prise", "prise2", "cuisson", "inter-tableau", "autre"]) assert.ok(E.sym(id), "symbole manquant : " + id);
    for (const k of KINDS) { const id = E.symFor({ kind: k, tableau: "t1" }); assert.ok(E.sym(id), "kind sans symbole : " + k); }
    assert.equal(E.symFor({ kind: "interrupteur", tableau: "t1" }), "inter-tableau");
    assert.equal(E.symFor({ kind: "interrupteur", circuit: "cA" }), "interrupteur");
    assert.equal(E.symFor({ kind: "inconnu", circuit: "cA" }), "autre");
    assert.equal(E.symFor({ kind: "zzz", tableau: "t1" }), "autre");
    const i = E.sample();
    for (const p of i.points) assert.equal(E.symFor(p), p.kind);
    for (const d of i.devices) assert.ok(E.sym(E.symFor(d)));
    for (const id of ["applique", "fluo", "va-et-vient", "bouton-poussoir", "variateur", "interrupteur-bipolaire", "prise-etanche", "prise3", "boite-derivation", "terre", "liaison-equi", "tableau", "renvoi-tableau", "four", "lave-linge", "seche-linge", "lave-vaisselle", "chauffe-eau", "chaudiere", "pac", "vmc", "volet", "sonnette", "detecteur", "pv", "actionneur-knx"])
      assert.ok(E.sym(id), "symbole manquant : " + id);
  });

  t("définitions complètes et ports valides", ctx => {
    const E = ctx.Elec, ids = new Set();
    assert.ok(E.symbols.length >= 80, "bibliothèque trop courte : " + E.symbols.length);
    for (const d of E.symbols) {
      assert.ok(d.id && !ids.has(d.id), "id en double ou vide : " + d.id); ids.add(d.id);
      assert.ok(d.nom && typeof d.nom === "string", d.id + " : nom");
      assert.ok(FAMILLES.includes(d.famille), d.id + " : famille " + d.famille);
      assert.ok(Array.isArray(d.vues) && d.vues.length && d.vues.every(v => ["uni", "pos", "tab"].includes(v)), d.id + " : vues");
      assert.ok(d.w > 0 && d.h > 0, d.id + " : dimensions");
      assert.ok(d.ref === "2.13 tab. 2.23" || /^2\.13 tab\. 2\.23|IEC/.test(d.ref), d.id + " : ref " + d.ref);
      assert.ok(d.modules === null || (Number.isInteger(d.modules) && d.modules > 0), d.id + " : modules");
      if (d.vues.includes("tab")) assert.ok(d.modules, d.id + " : vue tab sans largeur DIN");
      assert.ok(Array.isArray(d.ports));
      for (const p of d.ports) {
        assert.ok(["in", "out", "pe"].includes(p.role), d.id + " : rôle " + p.role);
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), d.id + " : coordonnées du port");
        assert.ok(Math.abs(p.x) <= d.w / 2 + 0.01 && Math.abs(p.y) <= d.h / 2 + 0.01, d.id + " : port hors du cadre " + JSON.stringify(p));
      }
      if (["protection", "origine"].includes(d.famille) || ["inter-tableau", "contacteur", "telerupteur", "minuterie", "relais", "onduleur", "batterie"].includes(d.id)) {
        const pin = d.ports.find(p => p.role === "in"), pout = d.ports.find(p => p.role === "out" || p.role === "pe");
        assert.ok(pin && pin.y === -d.h / 2 && pin.x === 0, d.id + " : port in en haut");
        if (pout) assert.ok(pout.y === d.h / 2, d.id + " : port aval en bas");
      }
    }
  });

  t("svg() bien formé dans toutes les vues et options", ctx => {
    const E = ctx.Elec;
    for (const d of E.symbols) {
      for (const vue of d.vues) for (const poles of [1, 2, 3, 4]) {
        for (const o of [{ vue, poles }, { vue, poles, stroke: "#c00", fill: "#fff", sw: 2, label: "A<1>&\"" }]) {
          const s = d.svg(o);
          wellFormed(s, d.id + " " + JSON.stringify(o));
          if (o.label) assert.ok(s.includes("A&lt;1&gt;&amp;&quot;"), d.id + " : libellé échappé et affiché");
          if (!o.stroke) assert.ok(s.includes("currentColor"), d.id + " : couleur par défaut");
        }
      }
      wellFormed(d.svg(), d.id + " sans option");
    }
  });

  t("pôles visibles sur les protections", ctx => {
    const E = ctx.Elec, s1 = E.sym("disj").svg({ poles: 1 }), s3 = E.sym("disj").svg({ poles: 3 });
    const lines = s => (s.match(/<line/g) || []).length;
    assert.equal(lines(s3) - lines(s1), 3);
    assert.ok(E.sym("diff").svg({}).includes("Δ"));
  });

  t("vue tableau : 20 par module × 40", ctx => {
    const E = ctx.Elec;
    const s = E.sym("diff").svg({ vue: "tab", label: "-FB1" });
    assert.ok(s.includes('width="40" height="40"'), s.slice(0, 200));
    assert.ok(E.sym("disj").svg({ vue: "tab", modules: 2 }).includes('width="40" height="40"'));
  });

  t("planche de symboles", ctx => {
    const E = ctx.Elec, s = E.symbolSheet();
    assert.ok(s.startsWith("<svg") && s.endsWith("</svg>"));
    assert.ok(!/undefined|NaN/.test(s));
    for (const d of E.symbols) assert.ok(s.includes(d.nom.split(" ")[0]), "nom absent : " + d.nom);
    const sub = E.symbolSheet({ ids: ["lampe", "prise"], tab: false });
    assert.ok(sub.length < s.length / 10);
  });
  t("1P+N : deux traits comme un bipolaire", ctx => {
    const E = ctx.Elec, d = E.sym("disj"), cnt = s => (s.match(/<line|<path|<polyline/g) || []).length;
    const one = d.svg({ stroke: "#000", poles: 1 }), two = d.svg({ stroke: "#000", poles: 2 }), n = d.svg({ stroke: "#000", poles: "1N" });
    assert.equal(cnt(n), cnt(two)); assert.ok(cnt(n) > cnt(one));
  });
};
