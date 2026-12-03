// Test d'interface (Playwright) des corrections de relecture du module Électricité, sur l'application synchronisée (public/).
// Prérequis : python3 tools/sync.py app/index.html ; DEV=1 MOCK_AI=1 node tools/dev-server.mjs <port>
// Usage : node tools/elec-tests/fixes.ui.js [port=8796]
// Vérifie : chargement sans erreur console, cartouche et section d'entrée saisissables, validation de l'exemple après
// justification/remplissage, statut « Validée » conservé (PV) puis perdu (cartouche), « Voir sur le schéma » d'une alerte de
// tableau, pile d'annulation (100 états, données de dessin), fermeture de l'éditeur/assistant en quittant #elec,
// rechargement après un script défaillant, dossier PDF généré (version saisie reprise). Captures et PDF dans /tmp/elec-fixes/.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), assert = require("assert"), { execFileSync } = require("child_process");
const port = +process.argv[2] || 8796;
const URL0 = `http://localhost:${port}/`;
const OUT = "/tmp/elec-fixes"; fs.mkdirSync(OUT, { recursive: true });
const LIB = { "jspdf.umd.min.js": "/tmp/jsl/jspdf/dist/jspdf.umd.min.js", "jspdf.plugin.autotable.min.js": "/tmp/jsl/at/dist/jspdf.plugin.autotable.min.js", "svg2pdf.umd.min.js": "/tmp/jsl/s2p/dist/svg2pdf.umd.min.js" };

(async () => {
  const br = await chromium.launch();
  let ok = true;
  const step = s => console.log("· " + s);
  try {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", e => errs.push("pageerror: " + e.message));
    page.on("console", m => { if (m.type() === "error") errs.push("console: " + m.text()); });
    page.on("dialog", d => { errs.push("dialogue natif : " + d.message()); d.dismiss(); });
    await page.route("https://cdnjs.cloudflare.com/**", r => { const f = LIB[path.basename(new URL(r.request().url()).pathname)]; return f && fs.existsSync(f) ? r.fulfill({ path: f, contentType: "text/javascript" }) : r.abort(); });

    // (a) premier chargement : report.js échoue à l'exécution → message, puis « Réessayer » recharge tout
    let broken = true;
    await page.route(/\/elec\/report\.js/, async r => { if (!broken) return r.continue(); const res = await r.fetch(); return r.fulfill({ response: res, body: "throw new Error('panne simulée');\n" + (await res.text()) }); });
    await page.goto(URL0 + "#elec");
    await page.waitForSelector("#elecRetry", { timeout: 15000 });
    assert.match(await page.textContent("#elecRoot"), /report\.js chargé mais non initialisé/);
    errs.length = 0; broken = false;
    await page.click("#elecRetry");
    await page.waitForSelector(".elec-tabs", { timeout: 15000 });
    assert.ok(await page.evaluate(() => typeof Elec.pdfDossier === "function" && typeof Elec.digitize === "function"));
    step("loadElec : script défaillant détecté, nouvel essai réussi");

    // installation d'exemple, questionnaire terminé
    await page.evaluate(async () => {
      const s = Elec.sample(); for (const k of Object.keys(Elec.inst)) delete Elec.inst[k]; Object.assign(Elec.inst, s);
      Elec.inst.adresse = "Rue de l'Essai 1, 4020 Liège"; Elec.ui.ensureOrigin(Elec.inst);
      Elec.inst.raccord.wiz = { repondu: [], inconnu: [], fini: "2026-12-03" };
      await Elec.save(Elec.inst, { now: true });
    });
    await page.waitForTimeout(300);

    // section d'entrée dans le questionnaire
    await page.click('[data-e="tab"][data-v="raccord"]');
    const qi = await page.evaluate(() => Elec.ui.Q.findIndex(q => q.id === "sectionEntree"));
    await page.click(`[data-e="qGo"][data-v="${qi}"]`);
    await page.click('[data-e="qChip"][data-v="16"]');
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => Elec.inst.raccord.sectionEntree), 16);
    step("questionnaire : section du câble d'alimentation du tableau principal saisie (16 mm²)");

    // cartouche : saisie dans l'onglet Validation
    await page.click('[data-e="tab"][data-v="validation"]');
    await page.waitForSelector("#elec-cartouche");
    const fill = async (k, v) => { const sel = `[data-k="${k}"]`; await page.fill(sel, v); await page.dispatchEvent(sel, "change"); };
    await fill("cartouche.auteur", "K. Test"); await fill("cartouche.qualite", "Propriétaire"); await fill("cartouche.tva", "");
    await fill("cartouche.proprietaire", "K. et J. Test"); await fill("cartouche.numero", "EL-2026-01"); await fill("cartouche.version", "4");
    await page.waitForTimeout(400);
    const ca = await page.evaluate(() => Elec.inst.cartouche);
    assert.equal(ca.auteur, "K. Test"); assert.equal(ca.version, "4"); assert.equal(ca.numero, "EL-2026-01");
    const left = await page.evaluate(() => Elec.analyze(Elec.inst).filter(a => /^p3-schema-(responsable|version)$/.test(a.ruleId)).length);
    assert.equal(left, 0, "règles du cartouche satisfaites");
    await page.screenshot({ path: OUT + "/cartouche.png", fullPage: true });
    step("cartouche saisi (responsable, qualité, propriétaire, n°, version) : p3-schema-responsable / -version levées");

    // justification des non-conformités ouvertes, par l'interface
    await page.click('[data-e="tab"][data-v="controles"]');
    await page.selectOption('[data-f="grav"]', "nc"); await page.waitForTimeout(150);
    for (let k = 0; k < 40; k++) {
      const b = page.locator('.elec-acard [data-e="justEdit"]').first(); if (!(await b.count())) break;
      await b.click(); await page.fill("#ej-txt", "Justifié pour le test de validation.");
      await page.click('[data-e="justSave"]'); await page.waitForTimeout(120);
    }
    const nc = await page.evaluate(() => Elec.analyze(Elec.inst).filter(a => a.statut === "ouvert" && a.gravite === "nc").length);
    assert.equal(nc, 0, "non-conformités restantes : " + JSON.stringify(await page.evaluate(() => Elec.analyze(Elec.inst).filter(a => a.statut === "ouvert" && a.gravite === "nc").map(a => a.key))) + " onglet " + await page.evaluate(() => document.querySelector("[aria-selected=true]").textContent));
    step("non-conformités justifiées");

    // validation
    await page.click('[data-e="tab"][data-v="validation"]');
    await page.click('[data-e="vstep"][data-v="4"]');
    await page.click('[data-e="validate"]:not([disabled])');
    await page.click("#modalRoot .btn.primary");
    await page.waitForFunction(() => Elec.inst.validations.length === 1, null, { timeout: 8000 });
    await page.waitForTimeout(400);
    const st = () => page.textContent('[data-slot="status"]');
    assert.match(await st(), /Validée/);
    // PV et justification : le statut reste « Validée »
    await page.click('[data-e="tab"][data-v="validation"]');
    await fill("pv.organisme", "Vinçotte"); await page.waitForTimeout(500);
    assert.match(await st(), /Validée/, "saisie du PV : statut conservé");
    await page.evaluate(() => { Elec.inst.chat.push({ role: "user", text: "test", date: "2026-12-03" }); Elec.save(Elec.inst); }); await page.waitForTimeout(300);
    assert.match(await st(), /Validée/, "discussion : statut conservé");
    await fill("cartouche.remarques", "Relevé de l'existant"); await page.waitForTimeout(500);
    assert.doesNotMatch(await st(), /Validée/, "modification du cartouche : statut perdu");
    step("validation possible ; statut « Validée » conservé après PV/discussion, perdu après modification du cartouche");

    // concordance : pas de faux « sans place » (placement automatique)
    const conc = await page.evaluate(() => Elec.ui.concordance(Elec.inst).devSansPlace.length);
    assert.equal(conc, 0);
    step("concordance : appareils placés automatiquement non signalés");

    // alerte de tableau (objId réel) → « Voir sur le schéma » ouvre le plan de tableau et sélectionne le tableau
    await page.evaluate(async () => { Elec.inst.tableaux[0].regime = "ancien"; Elec.inst.raccord.sectionEntree = null; await Elec.save(Elec.inst); });
    await page.click('[data-e="tab"][data-v="controles"]');
    await page.selectOption('[data-f="grav"]', "av"); await page.waitForTimeout(150);
    const card = page.locator(".elec-acard", { hasText: "section du câble d'entrée" }).first();
    await card.waitFor();
    const lbl = await card.locator(".note").first().textContent();
    assert.match(lbl, /\+TP Tableau principal/); assert.doesNotMatch(lbl, /-entree|t1-/);
    await card.locator('[data-e="seeAlert"]').click();
    await page.waitForSelector("#elecOverlay");
    const es = await page.evaluate(() => { const s = Elec.editorState(); return { view: s.view, sel: s.sel.slice(), tab: Elec.inst.tableaux[0].id }; });
    assert.equal(es.view, "tableau"); assert.deepEqual(es.sel, [es.tab]);
    step("alerte de tableau : libellé « +TP Tableau principal », « Voir sur le schéma » sélectionne le tableau");

    // pile d'annulation : 100 états max, données de dessin uniquement
    await page.evaluate(() => Elec.closeEditor());
    await page.click('[data-e="tab"][data-v="apercu"]');
    await page.click('[data-e="editor"][data-v="uni"]');
    await page.waitForSelector("#elecOverlay");
    await page.evaluate(() => Elec.emit("select", { type: "device", id: "d3" }));
    await page.waitForSelector('.eled-props [data-k="In"]');
    for (let k = 0; k < 105; k++) await page.evaluate(v => { const el = document.querySelector('.eled-props [data-k="In"]'); el.value = String(v); el.dispatchEvent(new Event("change", { bubbles: true })); }, 10 + (k % 2));
    const sz = await page.evaluate(() => Elec._editorUndo.sizes());
    assert.equal(sz.undo, 100, "pile limitée à 100");
    const snapKeys = await page.evaluate(() => Object.keys(JSON.parse(Elec._editorUndo.snap())).sort());
    assert.deepEqual(snapKeys, ["circuits", "devices", "locaux", "plans", "points", "tableaux", "vues"]);
    await page.evaluate(() => { Elec.inst.mesures.terreR = 17; Elec.inst.chat.push({ role: "user", text: "après" }); });
    await page.keyboard.press("Control+z"); await page.waitForTimeout(100);
    const after = await page.evaluate(() => ({ terre: Elec.inst.mesures.terreR, chat: Elec.inst.chat.length, In: Elec.inst.devices.find(d => d.id === "d3").In }));
    assert.equal(after.terre, 17); assert.equal(after.chat, 2); assert.equal(after.In, 11);
    // IP saisie « 44 » → stockée « IP44 » ; pôles 1P+N proposés
    await page.evaluate(() => Elec.emit("select", { type: "point", id: "p3" }));
    await page.waitForSelector('.eled-props [data-k="ip"]');
    await page.fill('.eled-props [data-k="ip"]', "44"); await page.dispatchEvent('.eled-props [data-k="ip"]', "change");
    assert.equal(await page.evaluate(() => Elec.inst.points.find(p => p.id === "p3").ip), "IP44");
    await page.evaluate(() => Elec.emit("select", { type: "device", id: "d4" }));
    await page.waitForSelector('.eled-props [data-k="poles"]');
    await page.selectOption('.eled-props [data-k="poles"]', "1N");
    assert.equal(await page.evaluate(() => Elec.inst.devices.find(d => d.id === "d4").poles), "1N");
    await page.screenshot({ path: OUT + "/editeur.png" });
    step("éditeur : pile 100 états (dessin seul, mesures/discussion intactes après Ctrl+Z), IP « 44 » → « IP44 », 1P+N");

    // quitter #elec ferme l'éditeur (enregistré) et l'assistant
    await page.evaluate(() => Elec.openAssistant());
    await page.waitForTimeout(200);
    const savedBefore = await page.evaluate(() => Elec.inst.maj);
    await page.evaluate(() => { location.hash = "#accueil"; });
    await page.waitForTimeout(500);
    const gone = await page.evaluate(() => ({ ov: !!document.getElementById("elecOverlay"), ed: !!Elec.editorState(), dlg: document.querySelectorAll(".elec-ai-ov, #elecAssistant, .elec-assist").length }));
    assert.deepEqual(gone, { ov: false, ed: false, dlg: 0 });
    const stored = await page.evaluate(async () => { const r = await S.db.doc("elec/installation").get(); return r.exists ? r.data() : null; });
    assert.ok(stored && stored.maj >= savedBefore && stored.devices.find(d => d.id === "d4").poles === "1N", "enregistrement fait à la fermeture");
    step("hashchange : éditeur et assistant fermés, installation enregistrée");

    // dossier PDF par le bouton de l'interface
    await page.evaluate(() => { location.hash = "#elec"; });
    await page.waitForSelector('[data-e="pdfDossier"]');
    await page.evaluate(() => { window.__pdf = null; S.downloads = { save: async ({ filename, data }) => { const u = new Uint8Array(await data.arrayBuffer()); let s = ""; for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode.apply(null, u.subarray(k, k + 0x8000)); window.__pdf = { filename, b64: btoa(s) }; } }; }); // S.downloads de la prod est gelé
    await page.click('[data-e="pdfDossier"]');
    await page.waitForFunction(() => window.__pdf, null, { timeout: 30000 }).catch(async e => { throw new Error("PDF non produit ; toasts : " + await page.evaluate(() => [...document.querySelectorAll(".toast,#toast,[class*=toast]")].map(x => x.textContent).join(" / ")) + " ; erreurs : " + errs.join(" / ")); });
    const pdf = await page.evaluate(() => window.__pdf);
    const f = path.join(OUT, "dossier.pdf"); fs.writeFileSync(f, Buffer.from(pdf.b64, "base64"));
    let txt = ""; try { txt = execFileSync("pdftotext", ["-layout", f, "-"]).toString(); } catch { }
    if (txt) { assert.match(txt, /K\. Test/); assert.match(txt, /EL-2026-01/); assert.match(txt, /Version\s+4/); }
    step(`dossier PDF généré (${(fs.statSync(f).size / 1024).toFixed(0)} Ko${txt ? ", cartouche : responsable, n° et version saisis" : ""})`);

    if (errs.length) { ok = false; console.log("Erreurs console :\n" + errs.join("\n")); }
  } catch (e) { ok = false; console.log("ÉCHEC", e.stack || e); }
  finally { await br.close(); }
  console.log(ok ? "fixes.ui : OK" : "fixes.ui : ÉCHEC");
  process.exit(ok ? 0 : 1);
})();
