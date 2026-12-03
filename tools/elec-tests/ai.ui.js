// Test d'interface de app/elec/ai.js (Playwright) : node tools/elec-tests/ai.ui.js [port=8794]
// Démarre le serveur de dev (DEV=1 MOCK_AI=1), charge les scripts du module directement depuis app/elec/ et remplace S.sample
// par une IA simulée qui renvoie des relevés réalistes (fixtures de ai.test.js). Captures dans /tmp/elec-ai-shots/.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, "../..");
const port = +process.argv[2] || 8794;
const OUT = "/tmp/elec-ai-shots";
fs.mkdirSync(OUT, { recursive: true });
const PAGES = require("./ai.test.js").PAGES;

const SCRIPTS = ["model.js", "symbols.js", "rules-engine.js", "ai.js"];

async function setup(page) {
  await page.goto(`http://localhost:${port}/#accueil`);
  await page.waitForFunction(() => typeof S !== "undefined" && S.db);
  for (const f of SCRIPTS) {
    const p = path.join(root, "app/elec", f);
    if (!fs.existsSync(p)) continue;
    try { await page.addScriptTag({ content: fs.readFileSync(p, "utf8") + "\n//# sourceURL=" + f }); } catch (e) { console.log("script ignoré :", f, e.message); }
  }
  await page.evaluate(async (pages) => {
    await Elec.load();
    Elec.inst = Elec.sample();
    await Elec.save(Elec.inst, { now: true });
    window.__calls = [];
    // IA simulée : relevé par page (repli testé : la 1re lecture « complex » de la page 2 échoue), assistant en flux.
    const sm = async (prompt, o = {}) => {
      window.__calls.push({ kind: "text", tier: o.modelTier, prompt });
      const ans = "Pour le garage, prévoyez un **circuit de prises dédié** sous le différentiel 30 mA -FB2 (art. 5.3.5 pour la section).\n- Section 2,5 mm² avec disjoncteur 20 A\n- Mise hors tension et vérification d'absence de tension avant toute intervention.\n\n```actions\n[{\"type\":\"addCircuit\",\"deviceId\":\"d2\",\"nom\":\"Prises garage\",\"usage\":\"prises\",\"section\":2.5,\"In\":20}]\n```";
      let t = "";
      for (const ch of ans.match(/[\s\S]{1,25}/g)) { t += ch; o.onText && o.onText({ text: t, delta: ch }); await new Promise(r => setTimeout(r, 15)); }
      return { text: ans };
    };
    let failed = false;
    sm.json = async (prompt, o = {}) => {
      const n = +(prompt.match(/PAGE (\d+) sur/) || [])[1];
      window.__calls.push({ kind: "json", tier: o.modelTier, n, images: (o.images || []).length, prompt });
      await new Promise(r => setTimeout(r, 300));
      if (n === 2 && o.modelTier === "complex" && !failed) { failed = true; throw Object.assign(new Error("coupure"), { code: "upstream_error" }); }
      const txt = JSON.stringify(pages[n - 1]);
      o.onText && o.onText({ text: txt, delta: txt });
      return JSON.parse(txt);
    };
    S.sample = sm;
    // Faux éditeur plein écran pour vérifier l'empilement.
    const ov = document.createElement("div"); ov.id = "elecOverlay";
    ov.style.cssText = "position:fixed;inset:0;z-index:40;background:var(--surface-2);display:grid;place-items:center;font-size:2rem;color:var(--muted)";
    ov.textContent = "Éditeur (simulé)"; document.body.appendChild(ov);
  }, PAGES);
}

// Deux « scans » dessinés au canvas (unifilaire manuscrit, plan de position).
async function makeScans(page) {
  return page.evaluate(async () => {
    const mk = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.fillStyle = "#f4efe2"; g.fillRect(0, 0, w, h); g.strokeStyle = "#223"; g.fillStyle = "#223"; g.lineWidth = 3; g.font = "28px cursive"; draw(g); return c.toDataURL("image/png").split(",")[1]; };
    const p1 = mk(1240, 1754, g => {
      g.fillText("Schéma unifilaire — Tableau général +TG", 80, 90);
      g.beginPath(); g.moveTo(150, 160); g.lineTo(150, 1500); g.stroke();
      [["Q0 40A", 200], ["D1 300mA A", 400], ["D2 30mA", 600], ["Q1 16A C", 800], ["Q2 20A C", 1000], ["Q3 32A", 1200]].forEach(([t, y]) => { g.strokeRect(120, y - 30, 60, 60); g.fillText(t, 200, y + 10); g.beginPath(); g.moveTo(180, y); g.lineTo(1100, y); g.stroke(); });
      g.fillText("A Eclairage rez + hall  XVB 3G1,5", 420, 790); g.fillText("B Prises cuisine  XVB 3G2,5", 420, 990);
    });
    const p2 = mk(1754, 1240, g => {
      g.fillText("Plan rez — position", 60, 70); g.strokeRect(80, 120, 1580, 1040); g.beginPath(); g.moveTo(800, 120); g.lineTo(800, 1160); g.stroke();
      g.fillText("Hall", 300, 400); g.fillText("Cuisine", 1100, 400);
      [[0.2, 0.3, "A1"], [0.6, 0.4, "B3"], [0.65, 0.42, "C1"]].forEach(([x, y, t]) => { g.beginPath(); g.arc(x * 1754, y * 1240, 18, 0, 7); g.stroke(); g.fillText(t, x * 1754 + 24, y * 1240 - 10); });
    });
    return [p1, p2];
  });
}

(async () => {
  const srv = spawn("node", [path.join(root, "tools/dev-server.mjs"), String(port)], { env: { ...process.env, DEV: "1", MOCK_AI: "1" }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise(r => srv.stdout.once("data", r));
  const browser = await chromium.launch();
  const errors = [];
  const shot = async (page, name) => { const f = path.join(OUT, name + ".png"); await page.screenshot({ path: f }); console.log("capture :", f); };
  try {
    for (const [w, h, tag] of [[1300, 900, "1300"], [390, 844, "390"]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      page.on("pageerror", e => errors.push(tag + " " + e.message));
      page.on("console", m => { if (m.type() === "error" && !/favicon|sw\.js|Failed to load resource/.test(m.text())) errors.push(tag + " console: " + m.text()); });
      await setup(page);
      const [b1, b2] = await makeScans(page);

      /* ---- Numérisation ---- */
      await page.evaluate(() => Elec.digitize());
      await page.setInputFiles("#eaFile", [{ name: "unifilaire.png", mimeType: "image/png", buffer: Buffer.from(b1, "base64") }, { name: "plan-rez.png", mimeType: "image/png", buffer: Buffer.from(b2, "base64") }]);
      await page.waitForSelector('.elec-ai-pg[data-pg="1"] img');
      // Retrait d'une page puis rajout, rotation aller-retour
      await page.click('[data-ea="rotR"][data-i="1"]'); await page.click('[data-ea="rotL"][data-i="1"]');
      const dims = await page.evaluate(() => [...document.querySelectorAll(".elec-ai-pg img")].map(i => [i.naturalWidth, i.naturalHeight]));
      assert.deepEqual(dims[0], [1600, 2263], "page 1 mise à 1600 px de large : " + dims[0]);
      await shot(page, `digit-pages-${tag}`);
      await page.click('[data-ea="run"]');
      await page.waitForSelector(".elec-ai-rev", { timeout: 15000 });
      const calls = await page.evaluate(() => window.__calls.filter(c => c.kind === "json").map(c => [c.n, c.tier, c.images]));
      assert.deepEqual(calls, [[1, "complex", 1], [2, "complex", 1], [2, "default", 1]], "un appel par page + repli : " + JSON.stringify(calls));
      const p2prompt = await page.evaluate(() => window.__calls.filter(c => c.kind === "json").at(-1).prompt);
      assert.ok(/B « Prises cuisine » sur Q2/.test(p2prompt), "contexte des pages précédentes transmis");
      const hl = await page.evaluate(() => ({ low: document.querySelectorAll(".elec-ai-node.low, .elec-ai-pt.low").length, ecart: document.querySelectorAll(".elec-ai-node.ecart").length, warn: document.querySelector(".elec-ai-node.ecart .elec-ai-warn")?.textContent }));
      assert.ok(hl.low >= 2 && hl.ecart === 1, JSON.stringify(hl));
      if (tag === "390") { await shot(page, `digit-review-tree-${tag}`); await page.click('[data-ea="tab"][data-v="src"]'); await shot(page, `digit-review-src-${tag}`); await page.click('[data-ea="tab"][data-v="tree"]'); }
      // Édition dans la relecture : libellé du circuit A, voir la source d'un point
      const nomA = page.locator('input[data-r$=".nom"][aria-label="Libellé du circuit"]').first();
      await nomA.fill("Eclairage rez + hall (corrigé)");
      if (tag === "1300") {
        await page.locator('[data-ea="show"][data-c="points"]').first().click();
        await page.locator('[data-ea="srcpg"][data-v="1"]').click();
        await shot(page, `digit-review-${tag}`);
      }
      await page.selectOption("#eaRegime", "ancien");
      assert.ok(await page.isChecked('[data-plan="1"]'), "plan de position proposé comme fond de plan");
      const n0 = await page.evaluate(() => ({ c: Elec.inst.circuits.length, p: Elec.inst.points.length, d: Elec.inst.devices.length }));
      await page.click('[data-ea="import"]');
      await page.waitForSelector("#elecDigitize", { state: "detached" });
      const res = await page.evaluate(() => {
        const I = Elec.inst, nt = I.tableaux.at(-1), ca = I.circuits.find(c => c.nom === "Eclairage rez + hall (corrigé)");
        return { c: I.circuits.length, p: I.points.length, d: I.devices.length, regime: nt.regime, plans: I.plans.length, pos: Object.keys(I.vues.position.pos).length, ca: !!ca, lettre: ca && ca.lettre, modal: !!document.querySelector(".modal-bg") };
      });
      assert.equal(res.c - n0.c, 4); assert.equal(res.d - n0.d, 7); assert.equal(res.regime, "ancien"); assert.equal(res.plans, 1); assert.equal(res.pos, 3); assert.ok(res.ca); assert.equal(res.lettre, "A");
      assert.ok(res.modal, "avertissements affichés (lettres en double, protection à compléter)");
      await shot(page, `digit-imported-${tag}`);
      await page.click("#eaOk");
      const saved = await page.evaluate(async () => { await Elec.flush(); const r = await S.db.doc("elec/installation").get(); return r.data().circuits.length; });
      assert.equal(saved, res.c, "modèle enregistré en base");

      /* ---- Assistant ---- */
      await page.evaluate(() => { Elec.emit("select", { type: "device", id: "d2" }); Elec.openAssistant(); });
      await page.waitForSelector("#elecAssistant textarea");
      assert.ok(/Sélection : appareil d2 -FB2/.test(await page.textContent("#caSel")));
      await page.fill("#elecAssistant textarea", "Je veux ajouter des prises dans le garage, que proposes-tu ?");
      await page.keyboard.press("Enter");
      await page.waitForSelector('#elecAssistant [data-ca="apply"]', { timeout: 10000 });
      const prompt = await page.evaluate(() => window.__calls.filter(c => c.kind === "text").at(-1));
      assert.equal(prompt.tier, "default");
      assert.ok(/QUESTION\nJe veux ajouter des prises/.test(prompt.prompt) && /OBJET SÉLECTIONNÉ : appareil d2/.test(prompt.prompt) && /ALERTES OUVERTES/.test(prompt.prompt));
      assert.ok(!/```actions/.test(await page.textContent("#caMsgs")), "bloc d'actions masqué");
      await shot(page, `assist-proposal-${tag}`);
      const before = await page.evaluate(() => Elec.inst.circuits.length);
      await page.click('#elecAssistant [data-ca="apply"]');
      const after = await page.evaluate(() => ({ n: Elec.inst.circuits.length, c: Elec.inst.circuits.at(-1), chat: Elec.inst.chat.length }));
      assert.equal(after.n, before + 1); assert.equal(after.c.nom, "Prises garage");
      await page.waitForSelector('#elecAssistant [data-ca="undo"]');
      await shot(page, `assist-applied-${tag}`);
      await page.click('#elecAssistant [data-ca="undo"]');
      assert.equal(await page.evaluate(() => Elec.inst.circuits.length), before);
      assert.ok(/annulée/.test(await page.textContent("#caMsgs")));
      assert.equal(after.chat, 2);
      // IA indisponible : message clair, pas d'erreur
      await page.evaluate(() => { Elec.closeAssistant(); S.sample = null; Elec.openAssistant(); });
      assert.ok(/IA n'est pas disponible/.test(await page.textContent("#caMsgs")));
      assert.ok(await page.isDisabled("#elecAssistant textarea"));
      await page.evaluate(() => Elec.closeAssistant());
      await ctx.close();
    }
    assert.deepEqual(errors, [], "erreurs JS dans la page : " + errors.join("\n"));
    console.log("Interface IA : OK");
  } catch (e) { console.error("ÉCHEC :", e.message); process.exitCode = 1; }
  finally { await browser.close(); srv.kill(); }
})();
