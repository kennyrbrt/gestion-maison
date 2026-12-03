// Test d'interface de app/elec/report.js (Playwright) : node tools/elec-tests/report.ui.js [port=8793] [--raster]
// Démarre le serveur de dev (helpers PDF réels de l'hôte), injecte les scripts du module, génère le dossier de schémas,
// le rapport d'autocontrôle et les étiquettes sur Elec.sample(), sur une installation vierge et sur 40 circuits / 300 points
// avec deux fonds de plan scannés (simulés). PDF et pages rastérisées (pdftoppm -r 60) dans /tmp/elec-report/.
// --raster : svg2pdf indisponible → vérifie le repli JPEG.
const { chromium } = require("playwright");
const { spawn, execFileSync } = require("child_process");
const fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, "../..");
const port = +process.argv.find(a => /^\d+$/.test(a)) || 8793;
const RASTER = process.argv.includes("--raster");
const OUT = "/tmp/elec-report";
fs.mkdirSync(OUT, { recursive: true });
const LIB = { "jspdf.umd.min.js": "/tmp/jsl/jspdf/dist/jspdf.umd.min.js", "jspdf.plugin.autotable.min.js": "/tmp/jsl/at/dist/jspdf.plugin.autotable.min.js", "svg2pdf.umd.min.js": "/tmp/jsl/s2p/dist/svg2pdf.umd.min.js" };
const SCRIPTS = ["model.js", "symbols.js", "rules-engine.js", "rules-p1-5.js", "rules-p6-9.js", "layout.js", "report.js"];

// Installation de 40 circuits / 300 points, 3 tableaux (dont 2 divisionnaires alimentés), 2 plans scannés.
function bigInst(scan1, scan2) {
  const i = Elec.sample();
  i.adresse = "Rue de la Meuse 147, 4020 Liège";
  Object.assign(i.raccord, { reseau: "3N400", calibre: 40, travaux: "modification" }); i.raccord.terre.type = "boucle";
  i.cartouche = { auteur: "Propriétaire, ingénieur industriel", version: "2", remarques: "Relevé de l'existant" };
  const L = ["Séjour", "Cuisine", "Hall", "Bureau", "Chambre 1", "Chambre 2", "Salle de bain", "Garage", "Grenier", "Cave", "Extérieur", "Buanderie"];
  i.locaux = L.map((n, k) => ({ id: "l" + k, nom: n, niveau: k < 4 ? "Rez" : k < 8 ? "Étage" : "Annexes", type: n === "Salle de bain" ? "sdb" : n === "Extérieur" ? "exterieur" : "sec" }));
  i.tableaux = [{ id: "t1", nom: "Tableau principal", repere: "+TP", local: "l7", rangees: 4, modules: 13, regime: "nouveau" }, { id: "t2", nom: "Tableau étage", repere: "+TD1", local: "l4", rangees: 3, modules: 13, regime: "ancienRGIE", alimentePar: "f2" }, { id: "t3", nom: "Tableau garage", repere: "+TD2", local: "l7", rangees: 2, modules: 13, regime: "ancien", alimentePar: "f3" }];
  i.devices = [{ id: "d0", tableau: "t1", parent: null, kind: "branchement", repere: "-QA0", label: "Disjoncteur de branchement", poles: 4, In: 40 },
    { id: "d1", tableau: "t1", parent: "d0", kind: "diff", repere: "-FB1", label: "Différentiel général", poles: 4, In: 63, idn: 300, typeDiff: "A" },
    { id: "f2", tableau: "t1", parent: "d1", kind: "disj", repere: "-QF90", poles: 2, In: 32, courbe: "C", pdc: 6 }, { id: "f3", tableau: "t1", parent: "d1", kind: "disj", repere: "-QF91", poles: 2, In: 25, courbe: "C", pdc: 6 },
    { id: "h2", tableau: "t2", parent: "f2", kind: "sectionneur", repere: "-QS2", label: "Interrupteur général étage", poles: 2, In: 40 }, { id: "h3", tableau: "t3", parent: "f3", kind: "sectionneur", repere: "-QS3", label: "Interrupteur général garage", poles: 2, In: 40 }];
  i.circuits = [{ id: "cT2", lettre: "TA", nom: "Alimentation tableau étage", device: "f2", usage: "tableau", alimenteTableau: "t2", cable: { type: "XVB", cond: "3G", section: 6, longueur: 18 } }, { id: "cT3", lettre: "TB", nom: "Alimentation tableau garage", device: "f3", usage: "tableau", alimenteTableau: "t3", cable: { type: "XVB", cond: "3G", section: 6, longueur: 25 } }];
  i.points = [];
  const heads = { t1: "d1", t2: "h2", t3: "h3" }, tabs = ["t1", "t1", "t1", "t2", "t3"], diffs = {};
  const kinds = ["lampe", "interrupteur", "prise", "prise2", "applique", "va-et-vient", "prise-etanche", "detecteur"];
  let pid = 0, dn = 2;
  for (let c = 0; c < 40; c++) {
    const tab = tabs[c % 5], key = tab + (c % 3);
    if (!diffs[key]) { diffs[key] = "d" + dn++; i.devices.push({ id: diffs[key], tableau: tab, parent: heads[tab], kind: "diff", repere: "-FB" + dn, label: "Différentiel 30 mA", poles: 2, In: 40, idn: 30, typeDiff: "A" }); }
    const did = "d" + dn++, light = c % 2 === 0;
    i.devices.push({ id: did, tableau: tab, parent: diffs[key], kind: "disj", repere: "-QF" + (c + 1), poles: 2, In: light ? 16 : 20, courbe: "C", pdc: 6 });
    i.circuits.push({ id: "c" + c, lettre: Elec.nextLetter(i), nom: (light ? "Éclairage " : "Prises ") + L[c % 12].toLowerCase(), device: did, usage: light ? "eclairage" : "prises", cable: { type: "XVB", cond: "3G", section: light ? 1.5 : 2.5, longueur: 10 + c, pose: "encastré" } });
    for (let k = 0; k < (c < 20 ? 8 : 7) && pid < 300; k++) i.points.push({ id: "p" + pid++, circuit: "c" + c, ordre: k + 1, kind: kinds[(c + k) % kinds.length], local: "l" + ((c + k) % 12) });
  }
  while (pid < 300) i.points.push({ id: "p" + pid, circuit: "c" + (pid % 40), ordre: 100 + pid++, kind: "prise", local: "l1" });
  i.circuits.forEach(c => Elec.renumber(i, c.id));
  i.plans = [{ id: "pl1", niveau: "Rez", nom: "Plan rez-de-chaussée", blob: scan1, w: 2400, h: 1700, rot: 0, echelle: { p1: { x: 100, y: 100 }, p2: { x: 1100, y: 100 }, mm: 10000 } }, { id: "pl2", niveau: "Étage", nom: "Plan étage", blob: scan2, w: 2400, h: 1700, rot: 0 }];
  i.points.forEach((p, k) => { if (k % 13 !== 5) i.vues.position.pos[p.id] = { plan: k % 2 ? "pl2" : "pl1", x: 150 + (k * 97) % 2100, y: 150 + (k * 53) % 1400, rot: 0 }; });
  i.mesures.terreR = 22; i.mesures.continuite = { ok: true, note: "Mesurée" };
  i.circuits.slice(0, 25).forEach((c, k) => { i.mesures.isolement[c.id] = k === 3 ? 0.3 : 50; });
  i.devices.filter(d => d.kind === "diff").forEach((d, k) => { i.mesures.diffs[d.id] = { test: true, ima: k === 2 ? 34 : 21, tms: 25 }; });
  i.pv = { blob: null, date: "2010-05-04", organisme: "Organisme agréé", resultat: "conforme", prochaineVisite: "" };
  i.validations = [{ date: "2026-11-30T10:00:00Z", rev: "r1", bilan: { nc: 3, av: 2 } }];
  Elec.invalidate();
  return i;
}

(async () => {
  const srv = spawn("node", [path.join(root, "tools/dev-server.mjs"), String(port)], { env: { ...process.env, DEV: "1", MOCK_AI: "1" }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise(r => { srv.stdout.on("data", r); setTimeout(r, 2500); });
  const br = await chromium.launch(); let ok = true;
  try {
    const page = await br.newPage();
    const errs = []; page.on("pageerror", e => errs.push(e.message));
    await page.route("https://cdnjs.cloudflare.com/**", r => { const f = LIB[path.basename(new URL(r.request().url()).pathname)]; if (!f || !fs.existsSync(f) || (RASTER && /svg2pdf/.test(f))) return r.abort(); return r.fulfill({ path: f, contentType: "text/javascript" }); });
    await page.goto(`http://localhost:${port}/#accueil`);
    await page.waitForFunction(() => typeof S !== "undefined" && S.db && window.jspdf);
    for (const f of SCRIPTS) { const p = path.join(root, "app/elec", f); if (fs.existsSync(p)) await page.addScriptTag({ content: fs.readFileSync(p, "utf8") + "\n//# sourceURL=" + f }); }
    await page.addScriptTag({ content: "window.bigInst = " + bigInst.toString() });
    const scans = await page.evaluate(async () => {
      const mk = async seed => {
        const c = document.createElement("canvas"); c.width = 2400; c.height = 1700; const g = c.getContext("2d");
        g.fillStyle = "#f3efe4"; g.fillRect(0, 0, 2400, 1700); let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
        const im = g.getImageData(0, 0, 2400, 1700); for (let i = 0; i < im.data.length; i += 4) { const n = (rnd() - 0.5) * 18; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n; } g.putImageData(im, 0, 0);
        g.strokeStyle = "#333"; g.lineWidth = 16; g.strokeRect(120, 100, 2160, 1500); g.lineWidth = 8; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(120 + 540 * k, 100); g.lineTo(120 + 540 * k, 1600); g.stroke(); }
        g.beginPath(); g.moveTo(120, 850); g.lineTo(2280, 850); g.stroke();
        const b = await new Promise(res => c.toBlob(res, "image/jpeg", 0.9)); return (await S.assets.upload(b)).id;
      };
      return [await mk(7), await mk(11)];
    });
    const jobs = [["dossier_sample", "Elec.pdfDossier", "Elec.sample()"], ["auto_sample", "Elec.pdfAutocontrole", "Elec.sample()"], ["dossier_vide", "Elec.pdfDossier", "Elec.blank()"], ["auto_vide", "Elec.pdfAutocontrole", "Elec.blank()"],
      ["dossier_big", "Elec.pdfDossier", "BIG"], ["auto_big", "Elec.pdfAutocontrole", "BIG"], ["etiquettes_big", "(i,o)=>Elec.labelsTableau(i,'t1',o)", "BIG"]];
    for (const [name, fn, inst] of jobs) {
      const r = await page.evaluate(async ([fn, inst, scans]) => {
        const I = inst === "BIG" ? bigInst(scans[0], scans[1]) : eval(inst);
        const t0 = performance.now(); const doc = await eval(fn)(I, { save: false });
        const u = new Uint8Array(doc.output("arraybuffer")); let s = ""; for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode.apply(null, u.subarray(k, k + 0x8000));
        return { b64: btoa(s), ms: Math.round(performance.now() - t0), pages: doc.getNumberOfPages() };
      }, [fn, inst, scans]);
      const f = path.join(OUT, name + (RASTER ? "_raster" : "") + ".pdf"); fs.writeFileSync(f, Buffer.from(r.b64, "base64"));
      const ko = fs.statSync(f).size / 1024;
      console.log(`${name}: ${r.pages} page(s), ${ko.toFixed(0)} Ko, ${r.ms} ms`);
      try { execFileSync("pdftoppm", ["-r", "60", "-png", f, f.replace(/\.pdf$/, "")]); } catch { console.log("  (pdftoppm indisponible)"); }
      let txt = ""; try { txt = execFileSync("pdftotext", ["-layout", f, "-"]).toString(); } catch { }
      if (txt) {
        if (name.startsWith("auto")) assert(txt.split("\f").filter(p => p.trim()).every(p => /ne vaut pas procès-verbal/.test(p)), name + " : mention absente d'une page");
        if (name.startsWith("dossier")) assert(/RGIE Livre 1 - version 07/.test(txt), name + " : cartouche sans version du RGIE");
      }
      if (name === "dossier_big") assert(ko / r.pages < 1024, "poids moyen par feuille > 1 Mo");
    }
    const svg = await page.evaluate(async scans => { Elec.inst = bigInst(scans[0], scans[1]); const a = await Elec.exportSvg("uni"); const b = await Elec.exportSvg("position", "pl1"); return [a.startsWith("<?xml"), /data:image\/jpeg/.test(b)]; }, scans);
    assert.deepStrictEqual(svg, [true, true], "export SVG");
    console.log("exportSvg : ok");
    if (errs.length) { ok = false; console.log("Erreurs page :\n" + errs.join("\n")); }
  } catch (e) { ok = false; console.log("ÉCHEC", e.stack || e); }
  finally { await br.close(); srv.kill(); }
  console.log(ok ? "report.ui : OK — sorties dans " + OUT : "report.ui : ÉCHEC");
  process.exit(ok ? 0 : 1);
})();
