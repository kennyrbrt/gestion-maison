// Lance les tests unitaires du module Électricité sans dépendance : node tools/elec-tests/run.js [filtre]
// Charge les scripts de app/elec/ dans un contexte vm avec un faux window/document minimal, puis exécute *.test.js.
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.resolve(__dirname, "../..");
const ORDER = ["model.js", "symbols.js", "rules-engine.js", "rules-p1-5.js", "rules-p6-9.js", "layout.js"];

function makeContext() {
  const store = {};
  const S = {
    db: {
      doc: p => ({ get: async () => ({ exists: p in store, data: () => JSON.parse(JSON.stringify(store[p])) }), set: async d => { store[p] = JSON.parse(JSON.stringify(d)); } }),
    },
  };
  const ctx = { console, setTimeout, clearTimeout, Map, Set, JSON, Math, Date, Promise, S, store, toast: () => {}, esc: s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])), uid: () => Math.random().toString(36).slice(2) };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ORDER) { const p = path.join(root, "app/elec", f); if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, "utf8"), ctx, { filename: f }); }
  return ctx;
}

(async () => {
  const filter = process.argv[2] || "";
  const files = fs.readdirSync(__dirname).filter(f => f.endsWith(".test.js") && f.includes(filter)).sort();
  let pass = 0, fail = 0;
  for (const f of files) {
    const tests = [];
    const t = (name, fn) => tests.push({ name, fn });
    require(path.join(__dirname, f))(t, makeContext);
    for (const { name, fn } of tests) {
      try { await fn(makeContext()); pass++; }
      catch (e) { fail++; console.log(`ÉCHEC ${f} › ${name}\n   ${e && e.stack ? e.stack.split("\n").slice(0, 3).join("\n   ") : e}`); }
    }
  }
  console.log(`${pass} réussi(s), ${fail} échec(s)`);
  process.exit(fail ? 1 : 0);
})();
