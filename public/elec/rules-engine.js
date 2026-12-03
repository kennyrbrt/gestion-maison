/* Module Électricité — moteur de règles RGIE. Les règles sont déclarées par rules-p1-5.js et rules-p6-9.js via Elec.rule(). Voir CONTRACT.md. */
(function () {
  const Elec = window.Elec;
  const RULES = [];
  const COVERAGE = [];
  const GRAV = { nc: 0, av: 1, rec: 2 };
  Elec.GRAVITES = { nc: "Non conforme", av: "À vérifier", rec: "Recommandation" };

  Elec.rules = RULES;
  Elec.coverage = COVERAGE;

  Elec.rule = def => {
    if (!def || !def.id || !def.scope || (typeof def.check !== "function" && (def.kind || "auto") === "auto")) throw new Error("Règle invalide : " + (def && def.id));
    if (RULES.some(r => r.id === def.id)) throw new Error("Règle en double : " + def.id);
    RULES.push(Object.assign({ kind: "auto", gravite: "nc", regimes: { nouveau: def.gravite || "nc", ancienRGIE: def.gravite || "nc", ancien: def.gravite || "nc" } }, def));
    return def;
  };
  // Inventaire des articles du Livre 1 (matrice de couverture). statut : auto|mesure|visuel|info|na
  Elec.article = (article, titre, partie, statut, rules = []) => { COVERAGE.push({ article, titre, partie, statut, rules }); };

  const scopeObjs = (inst, scope) => ({
    installation: [inst], tableau: inst.tableaux, device: inst.devices, circuit: inst.circuits, point: inst.points, local: inst.locaux
  }[scope] || []);

  Elec.analyze = inst => {
    const t0 = Date.now();
    const ix = Elec.idx(inst);
    const ctx = {
      inst, ix,
      regime: o => Elec.regimeOf(inst, o),
      answer: q => (inst.reponses || {})[q],
      R: inst.raccord || {}
    };
    const out = [];
    for (const r of RULES) {
      if (r.kind !== "auto" || typeof r.check !== "function") continue;
      for (const o of scopeObjs(inst, r.scope)) {
        const reg = r.scope === "installation" || r.scope === "local" ? "nouveau" : ctx.regime(o);
        const g = r.regimes && Object.prototype.hasOwnProperty.call(r.regimes, reg) ? r.regimes[reg] : r.gravite;
        if (!g) continue; // la règle ne s'applique pas à ce régime
        let res;
        try { res = r.check(o, ctx, reg); } catch (e) { res = { msg: "Erreur interne de la règle " + r.id + " : " + e.message, gravite: "av" }; }
        if (!res) continue;
        const list = Array.isArray(res) ? res : [res];
        for (const x of list) {
          const objId = x.objId || (r.scope === "installation" ? "inst" : o.id);
          // `sub` distingue plusieurs résultats d'une même règle sur un même objet (clé « règle|objet#détail »).
          const key = r.id + "|" + objId + (x.sub ? "#" + x.sub : "");
          const J = inst.justifs || {};
          const j = J[key] || (x.sub ? J[r.id + "|" + objId + "-" + x.sub] : null); // ancienne clé « objet-détail »
          out.push({ key, ruleId: r.id, ref: r.ref, partie: r.partie, titre: r.titre, gravite: x.gravite || g, statut: j ? "justifie" : "ouvert", justif: j ? j.texte : "", scope: x.scope || r.scope, objId, objs: x.objs || [objId], msg: x.msg, fix: x.fix || "", derogation: r.derogation || "" });
        }
      }
    }
    out.sort((a, b) => (a.statut === b.statut ? 0 : a.statut === "ouvert" ? -1 : 1) || GRAV[a.gravite] - GRAV[b.gravite] || String(a.ref).localeCompare(String(b.ref), "fr", { numeric: true }));
    Elec.lastAnalysisMs = Date.now() - t0;
    return out;
  };

  // Points de contrôle manuels (mesures et contrôles visuels) applicables à l'installation.
  Elec.checklist = inst => {
    const ctx = { inst, ix: Elec.idx(inst), regime: o => Elec.regimeOf(inst, o), answer: q => (inst.reponses || {})[q], R: inst.raccord || {} };
    const items = [];
    for (const r of RULES) {
      if (r.kind !== "mesure" && r.kind !== "visuel") continue;
      if (typeof r.applies === "function" && !r.applies(ctx)) continue;
      items.push({ id: r.id, ref: r.ref, partie: r.partie, titre: r.titre, kind: r.kind, consigne: r.consigne || r.titre, mesure: r.mesure || null });
    }
    return items.sort((a, b) => String(a.ref).localeCompare(String(b.ref), "fr", { numeric: true }));
  };

  // Questions d'une règle : `question` (une) et/ou `questions` (liste).
  const questionsOf = r => [].concat(r.question ? [r.question] : [], Array.isArray(r.questions) ? r.questions : []).filter(q => q && q.id);
  // La règle peut-elle produire un résultat sur cette installation ? (objets du scope présents, régime visé présent, applies(ctx))
  const applicable = (r, ctx) => {
    if (typeof r.applies === "function") { try { if (!r.applies(ctx)) return false; } catch (e) { return false; } }
    const objs = scopeObjs(ctx.inst, r.scope);
    if (!objs.length) return false;
    if (!r.regimes) return true;
    return objs.some(o => {
      const reg = r.scope === "installation" || r.scope === "local" ? "nouveau" : ctx.regime(o);
      return !!(Object.prototype.hasOwnProperty.call(r.regimes, reg) ? r.regimes[reg] : r.gravite);
    });
  };
  Elec.ruleApplies = (r, inst) => applicable(r, { inst, ix: Elec.idx(inst), regime: o => Elec.regimeOf(inst, o), answer: q => (inst.reponses || {})[q], R: inst.raccord || {} });
  // Questions posées par les seules règles applicables à l'installation (sans doublon).
  Elec.questions = inst => {
    if (!inst) return [];
    const ctx = { inst, ix: Elec.idx(inst), regime: o => Elec.regimeOf(inst, o), answer: q => (inst.reponses || {})[q], R: inst.raccord || {} };
    const out = [], seen = new Set();
    for (const r of RULES) {
      const qs = questionsOf(r); if (!qs.length || !applicable(r, ctx)) continue;
      for (const q of qs) if (!seen.has(q.id)) { seen.add(q.id); out.push(q); }
    }
    return out;
  };
  Elec.allQuestions = () => { const out = [], seen = new Set(); for (const r of RULES) for (const q of questionsOf(r)) if (!seen.has(q.id)) { seen.add(q.id); out.push(q); } return out; };

  Elec.coverageStats = () => {
    const app = COVERAGE.filter(c => c.statut !== "na");
    const done = app.filter(c => (c.rules || []).length > 0 || c.statut === "info");
    return { total: app.length, traites: done.length, taux: app.length ? Math.round(done.length / app.length * 100) : 0 };
  };
})();
