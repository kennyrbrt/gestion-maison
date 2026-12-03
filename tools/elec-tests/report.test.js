// Tests sans navigateur de app/elec/report.js : données du cartouche (aucune version inventée).
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const load = ctx => { vm.runInContext(fs.readFileSync(path.resolve(__dirname, "../../app/elec/report.js"), "utf8"), ctx, { filename: "report.js" }); return ctx.Elec; };

module.exports = t => {
  t("rapport : cartouche repris tel que saisi, version vide non inventée", ctx => {
    const E = load(ctx), i = E.sample();
    i.validations.push({ date: "2026-12-01T10:00:00Z", rev: "rabc", bilan: {} });
    let R = E._report.ctxR(i, { date: "2026-12-03" });
    assert.equal(R.version, "", "version vide : rien d'inventé (ni « 1 », ni la révision)");
    Object.assign(i.cartouche, { auteur: "K. Test", qualite: "Propriétaire", tva: "BE0123456789", proprietaire: "K. et J. Test", numero: "EL-7", version: "3" });
    R = E._report.ctxR(i, { date: "2026-12-03" });
    assert.equal(R.version, "3"); assert.equal(R.numero, "EL-7"); assert.equal(R.proprio, "K. et J. Test");
    assert.equal(R.auteur, "K. Test\nPropriétaire\nTVA BE0123456789");
  });
};
