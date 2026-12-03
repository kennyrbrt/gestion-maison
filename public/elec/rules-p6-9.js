/* Module Électricité — règles RGIE Livre 1 v07, parties 6 à 9 (installation domestique).
   Source : docs/rgie-livre1-v07.txt. Chaque règle cite la (sous-)section exacte dans `ref`.
   Partie 6 : contrôles (6.4) et visites (6.5) — Partie 7 : emplacements spéciaux — Partie 8 : régimes et dérogations
   (variantes `<base>-derog-ancien` / `<base>-derog-ancienrgie`) — Partie 9 : devoirs du propriétaire, travaux.
   Expose aussi : Elec.prochaineVisite, Elec.rappelsSecurite, Elec.documentsControle, Elec.donneesRapport,
   Elec.partiesAnciennes, Elec.coverageInst. Voir CONTRACT.md. */
(function () {
  const Elec = window.Elec;
  const MINE = [];
  const rule = d => { MINE.push(d); return Elec.rule(d); };
  // Règle déjà déclarée par rules-p1-5.js (évite les alertes en double).
  const absent = id => !(Elec.rules || []).some(r => r.id === id);

  // ───────────── Régimes ─────────────
  const ALL = g => ({ nouveau: g, ancienRGIE: g, ancien: g });
  const NOUV = g => ({ nouveau: g, ancienRGIE: null, ancien: null });
  const ANC = g => ({ nouveau: null, ancienRGIE: null, ancien: g });
  const ARG = g => ({ nouveau: null, ancienRGIE: g, ancien: null });

  // ───────────── Outils ─────────────
  const N = s => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const num = v => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
  const txt = p => N((p.kind || "") + " " + (p.nom || "") + " " + (p.label || ""));
  const RX = {
    prise: /prise(?!-data|-tableau)|socle|\bpc\b/,
    commande: /interrupteur|\binter\b|bouton|poussoir|commande|variateur|telerupteur|detecteur|commutateur|va-et-vient|permutateur|tirette|thermostat/,
    lampe: /lampe|luminaire|eclairage|spot|applique|plafonnier|reglette|fluo|projecteur|bloc-secu/,
    boite: /boite|derivation|jonction/,
    chauffSol: /chauffage.{0,12}sol|plancher chauffant|sol chauffant|cable chauffant|film chauffant/,
    borne: /borne|recharge|wallbox|\bve\b|vehicule/,
    transfo: /transfo|separation|rasoir/,
    tbts: /tbts|selv/,
    menager: /lave-?linge|seche-?linge|lave-?vaisselle/,
    dedie: /lave-?linge|seche-?linge|lave-?vaisselle|cuisini|cuisson|taque|\bfour\b|chauffage|radiateur|convecteur|seche-?serviette|accumulateur/,
    classeI: /\bfour\b|cuisson|taque|cuisini|lave-?|seche-?linge|chauffe-?eau|boiler|\bpac\b|pompe a chaleur|chauffage|radiateur|frigo|refrigerateur|congel|hotte|micro-?onde/,
    arme: /vfvb|vavb|eavb|exavb|swa|arme|armure|acier/
  };
  // Classification d'un point : d'abord par le symbole (Elec.sym : id et famille), le nom seulement en dernier recours
  // (symbole inconnu, appareil générique « autre », ou qualificatifs que le symbole ne porte pas : sol chauffant, TBTS).
  const symOf = k => { try { return typeof Elec.sym === "function" && k ? Elec.sym(k) : null; } catch (e) { return null; } };
  const clsTxt = p => {
    const t = txt(p);
    const c = {};
    for (const k in RX) c[k] = RX[k].test(t);
    if (c.borne) c.prise = /prise|socle/.test(t) && !/borne|wallbox/.test(t);
    return c;
  };
  const cls = p => {
    const s = symOf(p.kind);
    let c;
    if (!s) c = clsTxt(p);
    else {
      const id = N(s.id), f = s.famille, nom = N((p.nom || "") + " " + (p.label || ""));
      const generic = id === "autre" || (f === "appareil" && /^(moteur|volet)$/.test(id));
      c = {};
      for (const k in RX) c[k] = false;
      c.prise = f === "point" && /^prise/.test(id) && id !== "prise-data";
      c.lampe = f === "point" && !/^prise/.test(id);
      c.commande = f === "commande";
      c.boite = f === "liaison" && /^boite/.test(id);
      c.borne = id === "borne" || (generic && RX.borne.test(nom));
      c.transfo = id === "prise-rasoir" || id === "transformateur" || (c.prise && RX.transfo.test(nom));
      // appareil : d'après l'id du symbole ; socle ou appareil générique : d'après le nom (usage du socle)
      const app = f === "appareil" || c.prise;
      for (const k of ["menager", "dedie", "classeI"]) c[k] = app && (RX[k].test(id) || ((generic || c.prise) && RX[k].test(nom)));
      c.chauffSol = !c.commande && !c.lampe && (RX.chauffSol.test(id) || RX.chauffSol.test(nom));
      c.tbts = !c.commande && RX.tbts.test(nom);
      c.arme = false;
    }
    c.tbts = c.tbts || p.tbts === true;
    return c;
  };
  const qty = p => Math.max(1, num(p.qty) || 1);
  const ipOf = ip => {
    const m = /^IP([0-9X])([0-9X])/i.exec(typeof Elec.normIp === "function" ? Elec.normIp(ip) : String(ip || "")); // « 44 », « ip44 », « IP44 »
    if (!m) return null;
    return { s: /x/i.test(m[1]) ? null : Number(m[1]), w: /x/i.test(m[2]) ? null : Number(m[2]) };
  };
  const localOf = (ctx, p) => (p && p.local ? ctx.ix.local(p.local) : null);
  const isSdbLocal = l => !!l && /^(sdb|douche)$/.test(l.type || "");
  const isExtLocal = l => !!l && (l.type === "exterieur" || /exterieur|jardin|terrasse|allee|car-?port/.test(N(l.nom)) && l.type !== "sec");
  const vol = p => {
    const v = p.volumeSdb;
    if (v === null || v === undefined || v === "") return null;
    const s = N(v).replace(/\s|volume/g, "");
    if (s === "hors" || s === "h" || s === "3") return "hors";
    if (s === "1bis") return "1bis";
    const n = Number(s);
    return [0, 1, 2].includes(n) ? n : null;
  };
  const inSdb = (ctx, p) => vol(p) !== null || isSdbLocal(localOf(ctx, p));
  const isExt = (ctx, p) => isExtLocal(localOf(ctx, p));
  const pts = (ctx, c) => ctx.ix.pointsOf(c.id);
  const diffInfo = (ctx, cid) => {
    const diffs = ctx.ix.diffAbove(cid) || [];
    const known = diffs.filter(d => num(d.idn) !== null);
    return { diffs, min: known.length ? Math.min(...known.map(d => num(d.idn))) : null, unknown: diffs.some(d => num(d.idn) === null), hs: diffs.filter(d => num(d.idn) !== null && num(d.idn) <= 30) };
  };
  const terreR = ctx => { const m = ctx.inst.mesures || {}; return num(m.terreR) !== null ? num(m.terreR) : num(((ctx.R || {}).terre || {}).R); };
  const yes = v => v === true || /^(oui|yes|true)$/i.test(String(v == null ? "" : v).trim());
  const no = v => v === false || /^(non|no|false)$/i.test(String(v == null ? "" : v).trim());
  const regimeIn = (inst, reg) => ["tableaux", "devices", "circuits", "points"].some(k => (inst[k] || []).some(o => o.regime === reg));
  const lettre = c => (c && c.lettre ? "circuit " + c.lettre : "circuit");
  const rep = d => (d && (d.repere || d.label) ? (d.repere || d.label) : "appareil");
  const isDiff = d => d && (d.kind === "diff" || d.kind === "disjdiff");
  const isTete = (ctx, d) => isDiff(d) && !ctx.ix.upstream(d.id).some(isDiff);
  const noPE = c => {
    if (!c || !c.cable) return null;
    if (c.cable.pe === false) return true;
    if (c.cable.pe === true) return false;
    const k = String(c.cable.cond || "").trim();
    if (!k) return null;
    return !/g/i.test(k);
  };
  const prisesCount = (ctx, c) => pts(ctx, c).filter(p => cls(p).prise).reduce((s, p) => s + qty(p), 0);
  const addYears = (iso, n) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); if (!m) return ""; const y = Number(m[1]) + n; let d = m[3]; if (m[2] === "02" && d === "29") d = "28"; return y + "-" + m[2] + "-" + d; };
  const todayIso = () => (typeof today === "function" ? today() : new Date().toISOString().slice(0, 10));
  const nonConforme = s => /non|infraction|negatif|refus/i.test(N(s));
  const hasPv = ctx => { const pv = (((ctx.R || {}).production) || {}).pv || {}; return num(pv.kwc) > 0 || num(pv.onduleurKva) > 0 || (ctx.inst.devices || []).some(d => d.kind === "onduleur"); };
  const speciaux = ctx => ((ctx.R || {}).locauxSpeciaux || []).map(N);
  const hasSpecial = (ctx, re) => speciaux(ctx).some(s => re.test(s));
  const hasSdb = ctx => hasSpecial(ctx, /^(sdb|douche|salle de bain)/) || (ctx.inst.locaux || []).some(isSdbLocal) || (ctx.inst.points || []).some(p => vol(p) !== null);
  const hasExt = ctx => hasSpecial(ctx, /exterieur|jardin/) || (ctx.inst.locaux || []).some(isExtLocal);

  // ───────────── Questions (conditions de dérogation et d'applicabilité) ─────────────
  const ON = ["oui", "non"];
  const Q = {
    modifImportante: { id: "modif-importante", texte: "Les travaux en cours constituent-ils une modification ou une extension importante (impact supplémentaire sur la sécurité non couvert par un contrôle : ajout d'un circuit, remplacement non identique d'un tableau, modification du schéma de terre…) ? (définition partie 2)", options: ON },
    d821mat: { id: "d821-materiel", texte: "Parties d'avant le 1/10/1981 : le matériel laissé en service (boîtes, canalisations, protections…) a-t-il été construit selon les règles de l'art au moment de son installation, est-il adapté aux influences externes et ne compromet-il pas la sécurité des personnes ? (8.2.1 §1)", options: ON },
    d822mat: { id: "d822-materiel", texte: "Parties ancien RGIE : le matériel laissé en service a-t-il été construit selon les règles de l'art au moment de son installation, est-il adapté aux influences externes et ne compromet-il pas la sécurité des personnes ? (8.2.2 §1)", options: ON },
    d822date: { id: "d822-date", texte: "Parties ancien RGIE (examen de conformité selon l'ancien RGIE) : date de début de l'exécution sur place (8.2.2).", options: ["avant le 17/05/1986", "du 17/05/1986 au 21/07/1986", "du 22/07/1986 au 15/09/1991", "du 16/09/1991 au 06/05/2000", "du 07/05/2000 au 01/07/2003", "du 02/07/2003 au 30/12/2007", "du 31/12/2007 au 03/09/2013", "à partir du 04/09/2013"] },
    d821sdb: { id: "d821-sdb-1m", texte: "Salle de bain d'avant le 1/10/1981 : la distance du volume 2 est-elle portée à 1 m pour bénéficier de la dérogation (canalisations, liaison équipotentielle supplémentaire, chauffage par le sol) ? (8.2.1 §15.2)", options: ON },
    borneAvant: { id: "borne-avant-2022", texte: "La borne de charge a-t-elle été réalisée (ou son projet entamé) avant le 1/11/2022 ? Dans ce cas le chapitre 7.22 ne s'applique pas (7.22.1).", options: ON },
    borneDdr: { id: "borne-ddr-integre", texte: "La borne de charge intègre-t-elle un différentiel de 30 mA au plus propre à chaque point de connexion ? (7.22.4.1)", options: ON },
    borneDc: { id: "borne-rdc-dd", texte: "La borne de charge intègre-t-elle une détection de courant de défaut continu (RDC-DD 6 mA) coordonnée avec le différentiel, ou le différentiel est-il de type B ? (7.22.4.1)", options: ON }
  };
  // Seuils de dates de 8.2.2 (index d'option → [début, fin[ ISO)
  const D822 = [["0000-01-01", "1986-05-17"], ["1986-05-17", "1986-07-22"], ["1986-07-22", "1991-09-16"], ["1991-09-16", "2000-05-07"], ["2000-05-07", "2003-07-02"], ["2003-07-02", "2007-12-31"], ["2007-12-31", "2013-09-04"], ["2013-09-04", "9999-12-31"]];
  // true = exécution entamée avant `iso` ; false = à partir de `iso` ; null = inconnu
  const avant822 = (ctx, iso) => {
    const a = ctx.answer(Q.d822date.id);
    if (a === undefined || a === null || a === "") return null;
    if (/^\d{4}-\d{2}-\d{2}/.test(String(a))) return String(a).slice(0, 10) < iso;
    const i = Q.d822date.options.indexOf(a);
    if (i < 0) return null;
    const [deb, fin] = D822[i];
    if (fin <= iso) return true;
    if (deb >= iso) return false;
    return null;
  };
  const dateFr = iso => iso.split("-").reverse().join("/");

  // ════════════════════════ PARTIE 6 — CONTRÔLES ════════════════════════
  rule({ id: "p6-controle-conformite", ref: "6.4.1", partie: 6, titre: "Contrôle de conformité avant mise en usage", scope: "installation", kind: "auto", gravite: "av", regimes: ALL("av"),
    check(inst, ctx) {
      const t = (ctx.R || {}).travaux, pv = inst.pv || {};
      if (t === "neuve" && !pv.date) return { msg: "Installation neuve : un contrôle de conformité par un organisme agréé est requis avant la mise en usage (hors tension : contrôles administratifs, visuels, par essais et par mesures).", fix: "Faire réaliser le contrôle de conformité, puis joindre le rapport (onglet PV)." };
      if ((t === "extension" || t === "modification") && yes(ctx.answer(Q.modifImportante.id)))
        return { msg: "Modification ou extension importante : contrôle de conformité de la partie ajoutée ou modifiée requis avant sa mise en usage ; l'impact sur la partie non modifiée doit être mentionné dans le rapport (6.4.7.3).", fix: "Faire contrôler la partie modifiée par un organisme agréé avant sa mise en usage." };
      return null;
    } });
  rule({ id: "p6-visite-echeance", ref: "6.5.2", partie: 6, titre: "Périodicité des visites de contrôle (domestique : 25 ans)", scope: "installation", kind: "auto", gravite: "nc", regimes: ALL("nc"),
    check(inst) {
      const v = Elec.prochaineVisite(inst);
      if (v.date && v.date < todayIso()) return { msg: "Visite de contrôle échue depuis le " + dateFr(v.date) + " (" + v.motif + ").", fix: "Faire réaliser la visite de contrôle par un organisme agréé." };
      if (!v.date && (inst.pv || {}).date === "" && (inst.raccord || {}).travaux === "existante") return { msg: v.motif, gravite: "av" };
      return null;
    } });
  rule({ id: "p6-infractions-suivi", ref: "9.1.3.2", partie: 9, titre: "Suites d'un rapport avec infractions", scope: "installation", kind: "auto", gravite: "nc", regimes: ALL("nc"),
    check(inst) {
      const pv = inst.pv || {};
      if (!pv.date || !nonConforme(pv.resultat)) return null;
      return { msg: "Le dernier rapport (" + dateFr(pv.date) + ") constate des infractions : les travaux doivent être exécutés sans retard et vérifiés par le même organisme agréé au terme du délai d'un an (6.5.7.2 b.7 d) ; une installation en infraction au contrôle de conformité ne peut être mise en usage (9.1.3.1).", fix: "Corriger les infractions et planifier la visite complémentaire avant le " + dateFr(addYears(pv.date, 1)) + "." };
    } });
  rule({ id: "p6-dossier", ref: "9.1.2", partie: 9, titre: "Dossier de l'installation électrique domestique", scope: "installation", kind: "auto", gravite: "av", regimes: ALL("av"),
    check(inst) {
      const out = [];
      if (!(inst.circuits || []).length) out.push({ msg: "Le dossier doit comporter le(s) schéma(s) unifilaire(s) : aucun circuit n'est encore dessiné (9.1.2, 1).", objId: "inst-uni" });
      const pos = ((inst.vues || {}).position || {}).pos || {};
      if (absent("p3-plan-position") && (inst.points || []).length && !Object.keys(pos).length) out.push({ msg: "Le dossier doit comporter le(s) plan(s) de position : aucun point n'est placé sur un plan (9.1.2, 2).", objId: "inst-pos" });
      return out.length ? out : null;
    } });
  // Mesures (alimentent la checklist ; valeurs saisies dans inst.mesures)
  // Contrôles visuels
  rule({ id: "p6-visuel-concordance", ref: "6.4.6.4", partie: 6, titre: "Exécution conforme aux schémas unifilaires et plans de position", scope: "installation", kind: "visuel", gravite: "nc", applies: () => true,
    consigne: "Vérifier sur place que l'installation correspond aux schémas unifilaires et aux plans de position (6.4.6.4 b.4 c ; 6.5.7.2 b.4 a)." });
  rule({ id: "p6-visuel-materiel-fixe", ref: "6.4.6.4", partie: 6, titre: "Matériel fixe : choix, assemblage et installation corrects", scope: "installation", kind: "visuel", gravite: "nc", applies: () => true,
    consigne: "Contrôler le matériel fixe ou installé à poste fixe : choix, assemblage et installation corrects sur place (6.4.6.4 b.4)." });
  rule({ id: "p6-visuel-adequation", ref: "6.4.6.4", partie: 6, titre: "Adéquation différentiels / prise de terre et protections / sections", scope: "installation", kind: "visuel", gravite: "nc", applies: () => true,
    consigne: "Le rapport certifie l'adéquation entre les différentiels et la résistance de terre, et entre les protections contre les surintensités et les sections des circuits (6.4.6.4 b.4 a et b) : vérifier les étiquettes et calibres réellement installés." });
  rule({ id: "p6-visuel-etat", ref: "6.5.7.2", partie: 6, titre: "État du matériel d'installation fixe", scope: "installation", kind: "visuel", gravite: "nc", applies: () => true,
    consigne: "Contrôler l'état (fixations, détériorations…) des interrupteurs, socles de prise de courant, raccordements dans les tableaux (6.5.7.2 b.4 b) et les mesures de protection contre les contacts directs et indirects (b.4 c)." });
  rule({ id: "p6-visuel-mobile", ref: "6.5.7.2", partie: 6, titre: "Matériel mobile présentant un danger", scope: "installation", kind: "visuel", gravite: "rec", applies: () => true,
    consigne: "Contrôle visuel du matériel mobile pouvant présenter des dangers (6.5.7.2 b.4 h) : mentionné en remarque, pas en infraction (b.5)." });
  rule({ id: "p6-visuel-hors-tension", ref: "6.5.1", partie: 6, titre: "Mise hors tension possible pendant le contrôle", scope: "installation", kind: "visuel", gravite: "nc", applies: () => true,
    consigne: "L'installation doit pouvoir être mise hors tension pendant la visite (6.5.1) ; le contrôle de conformité est réalisé hors tension (6.4.1)." });
  rule({ id: "p6-groupe-electrogene", ref: "6.4.7.2", partie: 6, titre: "Groupe électrogène : prise de terre locale contrôlée", scope: "installation", kind: "visuel", gravite: "nc", applies: ctx => !!((ctx.R.production || {}).groupe),
    consigne: "Groupe électrogène transportable ou mobile : la prise de terre locale éventuellement réalisée pour la protection contre les contacts indirects fait l'objet d'un contrôle de conformité (6.4.7.2)." });
  // Informations (rapport)
  rule({ id: "p6-rapport-contenu", ref: "6.4.6.4", partie: 6, titre: "Contenu du rapport de contrôle de conformité (domestique)", scope: "installation", kind: "info", gravite: "rec",
    texte: "Le rapport reprend : identification (organisme, agent-visiteur, propriétaire, code EAN, responsable des travaux, GRD, adresse et type de locaux), branchement (tension et nature du courant, section du câble d'entrée, calibre de la protection, type d'interrupteur-sectionneur général), type de prise de terre, nombre de tableaux et de circuits terminaux, résistance de terre et niveau d'isolement, infractions, date limite de la prochaine visite." });
  rule({ id: "p6-rapport-conservation", ref: "6.4.6.1", partie: 6, titre: "Conservation du rapport dans le dossier", scope: "installation", kind: "info", gravite: "rec",
    texte: "Le rapport est classé dans le dossier de l'installation et montré à toute réquisition ; l'organisme en garde copie 5 ans avec, en domestique, les schémas unifilaires et plans de position." });
  rule({ id: "p6-mise-a-disposition", ref: "6.4.6.2", partie: 6, titre: "Mise à disposition de la puissance d'une nouvelle installation", scope: "installation", kind: "info", gravite: "rec",
    texte: "Avant de mettre la puissance à disposition d'une nouvelle installation, le GRD s'assure de la présence du rapport confirmant la conformité." });
  rule({ id: "p6-l1-2020-ddr", ref: "6.5.8.1", partie: 6, titre: "Dérogation 6.5.8.1 §1 (parties Livre 1 entamées du 1/6/2020 au 31/5/2023)", scope: "installation", kind: "info", gravite: "rec",
    texte: "Pour les parties réalisées selon le Livre 1 et entamées avant le 01/06/2023 : pas de 30 mA obligatoire pour prises et éclairage, plus de 8 circuits par différentiel 30 mA admis, et si R > 30 Ω un 30 mA pour l'éclairage + un 30 mA par groupe de 16 socles au plus." });
  rule({ id: "p6-l1-2020-prises", ref: "6.5.8.1", partie: 6, titre: "Dérogation 6.5.8.1 §2 (socles installés avant le 1/3/2025)", scope: "installation", kind: "info", gravite: "rec",
    texte: "Les socles de prise de courant installés conformément au Livre 1 avant le 01/03/2025 peuvent rester en service (5.1.3.1 et 5.3.5.2 a)." });
  rule({ id: "p6-l1-2020-sdb", ref: "6.5.8.1", partie: 6, titre: "Dérogation 6.5.8.1 §3 (salles de bain entamées avant le 1/3/2025)", scope: "installation", kind: "info", gravite: "rec",
    texte: "Lieux avec baignoire/douche entamés avant le 01/03/2025 : volumes 0, 1, 1bis, 2 (0,60 m) et 3 (2,40 m) de l'ancienne définition ; liaison équipotentielle supplémentaire partielle tolérée ; nouveau circuit admis dans un tableau existant situé en volume 3." });

  // ════════════════════════ PARTIE 7 — EMPLACEMENTS SPÉCIAUX ════════════════════════
  // ── 7.1 Lieux contenant une baignoire et/ou une douche ──
  rule({ id: "p7-sdb-volume-manquant", ref: "7.1.3.2", partie: 7, titre: "Volume (0, 1, 2 ou hors volumes) de chaque point de la salle de bain", scope: "point", kind: "auto", gravite: "av", regimes: ALL("av"),
    check(p, ctx) {
      if (!isSdbLocal(localOf(ctx, p)) || vol(p) !== null) return null;
      return { msg: "Point situé dans un lieu avec baignoire/douche : préciser le volume (0, 1, 2 ou hors volumes) pour contrôler le matériel admis (7.1.3.2).", fix: "Renseigner le volume du point." };
    } });
  rule({ id: "p7-sdb-materiel-volume", ref: "7.1.5.2", partie: 7, titre: "Matériel admis selon le volume (baignoire/douche)", scope: "point", kind: "auto", gravite: "nc", regimes: ALL("nc"),
    check(p, ctx, reg) {
      const v = vol(p); if (v === null || v === "hors") return null;
      const c = cls(p), out = [];
      if (v === 0) {
        if (c.prise) out.push({ msg: "Socle de prise de courant interdit dans le volume 0 (7.1.5.2 b).", fix: "Supprimer le socle ou le déplacer hors des volumes 0 et 1." });
        else if (c.boite) out.push({ msg: "Boîte de dérivation, de jonction ou de connexion interdite dans le volume 0 (7.1.5.2 a)." });
        else if (!c.tbts) out.push({ msg: "Volume 0 : seuls des appareils fixes, raccordés à demeure, alimentés en TBTS (source hors volumes 0 et 1) et adaptés à ce volume sont admis (7.1.5.2 b).", fix: "Alimenter en TBTS (source hors volumes 0 et 1) ou déplacer le point." });
      } else if (v === 1 || v === "1bis") {
        if (c.prise && !c.tbts) {
          if (v === "1bis" && reg !== "nouveau") out.push({ msg: "Socle BT en volume 1bis toléré uniquement pour l'alimentation d'une baignoire d'hydromassage (6.5.8.1 §3.5).", gravite: "rec" });
          else out.push({ msg: "Socle de prise de courant BT interdit dans le volume 1 : seuls des socles TBTS (source hors volumes 0 et 1) y sont admis (7.1.5.2 c).", fix: "Déplacer le socle hors volume 1 (volume 2 : différentiel ≤ 10 mA)." });
        } else if (c.commande && !c.tbts) out.push({ msg: "Appareil de commande BT interdit dans le volume 1 : seuls les appareils de commande TBTS (source hors volumes 0 et 1) y sont admis (7.1.5.2 c).", fix: "Déplacer la commande hors volume 1 ou passer en TBTS." });
      } else if (v === 2) {
        if (c.prise && !c.tbts && !c.transfo) {
          const di = diffInfo(ctx, p.circuit);
          if (di.min !== null && di.min <= 10) { /* conforme */ }
          else if (di.unknown) out.push({ msg: "Socle BT en volume 2 : la sensibilité d'un différentiel amont n'est pas renseignée (≤ 10 mA requis, 7.1.5.2 d).", gravite: "av" });
          else out.push({ msg: "Socle BT en volume 2 : il doit être protégé par un différentiel à très haute sensibilité (≤ 10 mA) ou par un transformateur de séparation individuel de 100 W au plus (7.1.5.2 d).", fix: "Ajouter un différentiel 10 mA sur ce circuit ou un transformateur de séparation (prise rasoir)." });
        }
      }
      return out.length ? out : null;
    } });
  rule({ id: "p7-sdb-ip", ref: "7.1.5.1", partie: 7, titre: "Degré de protection IP selon le volume (AD7 / AD4 / AD2)", scope: "point", kind: "auto", gravite: "nc", regimes: ALL("nc"),
    check(p, ctx) {
      if (!inSdb(ctx, p)) return null;
      const v = vol(p) === null ? "hors" : vol(p), c = cls(p);
      if (c.tbts) return null; // TBTS : IP00 admis selon les tensions du tableau 7.1
      if (c.prise && (v === 2 || v === "hors")) return null; // socles BT : IPXX admis (tableau 7.3, ***)
      const req = { 0: 7, 1: 4, "1bis": 4, 2: 4, hors: 1 }[v];
      const ip = ipOf(p.ip);
      if (!ip || ip.w === null) return v === "hors" ? null : { msg: "Degré de protection à renseigner : IPX" + req + " minimum en volume " + v + " (tableau 7.3 et tableau 5.4).", gravite: "av" };
      if (ip.w < req) return { msg: "Degré de protection " + p.ip + " insuffisant en " + (v === "hors" ? "dehors des volumes" : "volume " + v) + " : IPX" + req + " minimum (tableau 7.3 : " + { 7: "AD7", 4: "AD4", 1: "AD2" }[req] + ").", fix: "Choisir un matériel IPX" + req + " ou plus." };
      return null;
    } });
  rule({ id: "p7-sdb-ddr", ref: "7.1.4.3", partie: 7, titre: "Circuits du lieu avec baignoire/douche sous différentiel ≤ 30 mA", scope: "circuit", kind: "auto", gravite: "nc", regimes: ALL("nc"),
    check(c, ctx) {
      const ps = pts(ctx, c).filter(p => inSdb(ctx, p));
      if (!ps.length || ps.every(p => { const k = cls(p); return k.tbts || k.transfo; })) return null;
      const di = diffInfo(ctx, c.id);
      if (!di.hs.length) return !absent("p4-ddr30-sdb-lavage") ? null : di.unknown ? { msg: "Le " + lettre(c) + " alimente un lieu avec baignoire/douche : sensibilité du différentiel amont non renseignée (≤ 30 mA requis, 7.1.4.3).", gravite: "av" }
        : { msg: "Le " + lettre(c) + " alimente un lieu avec baignoire/douche et n'est pas protégé par un différentiel à haute ou très haute sensibilité (≤ 30 mA) (7.1.4.3).", fix: "Raccorder ce circuit en aval d'un différentiel 30 mA." };
      const d = di.hs[0], out = [];
      if (!ctx.ix.upstream(d.id).some(isDiff)) out.push({ msg: "Le différentiel 30 mA " + rep(d) + " protégeant la salle de bain doit être installé en aval du différentiel placé à l'origine de l'installation (7.1.4.3, 4.2.4.3).", gravite: "av" });
      const t = ctx.ix.tab(d.tableau), lt = t ? ctx.ix.local(t.local) : null;
      if (isSdbLocal(lt)) out.push({ msg: "Le différentiel " + rep(d) + " est installé dans le lieu contenant la baignoire/douche : il doit être installé en dehors de ce lieu (7.1.4.3)." });
      return out.length ? out : null;
    } });
  rule({ id: "p7-sdb-tableau", ref: "7.1.5.2", partie: 7, titre: "Tableau de répartition interdit dans les volumes 0, 1 et 2", scope: "tableau", kind: "auto", gravite: "nc", regimes: ALL("nc"),
    check(t, ctx) {
      const v = vol(t);
      if (v === 0 || v === 1 || v === "1bis" || v === 2) return { msg: "Tableau " + (t.repere || t.nom || "") + " en volume " + v + " : les tableaux de répartition et de manœuvre sont interdits dans les volumes 0, 1 et 2 (7.1.5.2 a)." };
      if (v === null && isSdbLocal(ctx.ix.local(t.local))) return { msg: "Tableau " + (t.repere || t.nom || "") + " situé dans un lieu avec baignoire/douche : vérifier qu'il est hors des volumes 0, 1 et 2 (7.1.5.2 a ; en régime existant, tableau en volume 3 : 6.5.8.1 §3.6).", gravite: "av" };
      return null;
    } });
  rule({ id: "p7-sdb-chauffage-v0", ref: "7.1.4.5", partie: 7, titre: "Éléments chauffants encastrés interdits en volume 0", scope: "point", kind: "auto", gravite: "nc", regimes: ALL("nc"),
    check(p) {
      if (vol(p) === 0 && cls(p).chauffSol) return { msg: "Élément de chauffage encastré dans le volume 0 : interdit (7.1.4.5, 1)." };
      return null;
    } });
  rule({ id: "p7-sdb-canalisation-metal", ref: "7.1.5.2", partie: 7, titre: "Canalisations sans élément métallique (armure, conduit acier) dans le lieu", scope: "circuit", kind: "auto", gravite: "nc", regimes: NOUV("nc"), derogeable: true,
    check(c, ctx) {
      if (!c.cable || !RX.arme.test(N(c.cable.type)) || !pts(ctx, c).some(p => inSdb(ctx, p))) return null;
      return { msg: "Le " + lettre(c) + " (" + c.cable.type + ") comporte un élément métallique et alimente un lieu avec baignoire/douche : interdit (7.1.5.2 e).", fix: "Remplacer par une canalisation sans armure ni conduit métallique." };
    } });
  rule({ id: "p7-sdb-canalisation-metal-derog-ancien", ref: "8.2.1 §15", partie: 8, titre: "Canalisations métalliques en salle de bain d'avant 1981 (volume 2 porté à 1 m)", scope: "circuit", kind: "auto", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §15.2", question: Q.d821sdb, applies: hasSdb,
    check(c, ctx) {
      if (!c.cable || !RX.arme.test(N(c.cable.type)) || !pts(ctx, c).some(p => inSdb(ctx, p))) return null;
      const a = ctx.answer(Q.d821sdb.id);
      if (yes(a)) return { msg: "Canalisation " + c.cable.type + " tolérée dans la salle de bain ancienne, volume 2 porté à 1 m (8.2.1 §15.2).", gravite: "rec" };
      if (no(a)) return { msg: "Canalisation métallique dans la salle de bain : la dérogation 8.2.1 §15.2 exige de porter la distance du volume 2 à 1 m (7.1.5.2 e).", fix: "Remplacer la canalisation ou respecter la distance de 1 m." };
      return { msg: "Canalisation métallique dans la salle de bain ancienne : préciser si la distance du volume 2 est portée à 1 m (8.2.1 §15.2).", gravite: "av" };
    } });
  rule({ id: "p7-sdb-canalisation-metal-derog-ancienrgie", ref: "8.2.2 §5", partie: 8, titre: "Câbles armés (type VFVB) en salle de bain ancien RGIE (avant le 22/7/1986)", scope: "circuit", kind: "auto", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §5", question: Q.d822date, applies: hasSdb,
    check(c, ctx) {
      if (!c.cable || !RX.arme.test(N(c.cable.type)) || !pts(ctx, c).some(p => inSdb(ctx, p))) return null;
      const av = avant822(ctx, "1986-07-22");
      if (av === true) return { msg: "Câble armé " + c.cable.type + " dans la salle de bain toléré (exécution entamée avant le 22/07/1986, 8.2.2 §5).", gravite: "rec" };
      if (av === false) return { msg: "Câble armé dans la salle de bain : dérogation 8.2.2 §5 limitée aux exécutions entamées avant le 22/07/1986 (7.1.5.2 e).", fix: "Remplacer la canalisation." };
      return { msg: "Câble armé dans la salle de bain (ancien RGIE) : préciser la date d'exécution (toléré avant le 22/07/1986, 8.2.2 §5).", gravite: "av" };
    } });
  rule({ id: "p7-sdb-les", ref: "7.1.4.4", partie: 7, titre: "Liaison équipotentielle supplémentaire du lieu", scope: "installation", kind: "visuel", gravite: "nc", regimes: NOUV("nc"), derogeable: true, applies: hasSdb,
    consigne: "La liaison équipotentielle supplémentaire (5.4.4.2) relie localement toutes les masses et tous les éléments conducteurs étrangers simultanément accessibles du lieu (décharge, canalisations d'eau et de chauffage métalliques, baignoire métallique, huisseries…), sauf masses TBTS, canalisations synthétiques, radiateurs alimentés par celles-ci et enveloppes de classe II." });
  rule({ id: "p7-sdb-les-derog-ancien", ref: "8.2.1 §15", partie: 8, titre: "LES salle de bain d'avant 1981 : partielle ou absente sous conditions", scope: "installation", kind: "visuel", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §15", applies: ctx => hasSdb(ctx) && regimeIn(ctx.inst, "ancien"),
    consigne: "Parties d'avant le 1/10/1981 : LES partielle tolérée (6.5.8.1 §3.4 via 8.2.1 §15.1) ; absence de LES tolérée à condition de porter à 1 m la distance du volume 2 (8.2.1 §15.2)." });
  rule({ id: "p7-sdb-les-derog-ancienrgie", ref: "8.2.2 §11", partie: 8, titre: "LES salle de bain ancien RGIE : partielle tolérée", scope: "installation", kind: "visuel", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §11", applies: ctx => hasSdb(ctx) && regimeIn(ctx.inst, "ancienRGIE"),
    consigne: "Parties ancien RGIE : une LES ne reliant pas toutes les masses et éléments conducteurs des volumes 0, 1, 1bis, 2 et 3 peut rester en service (6.5.8.1 §3.4 via 8.2.2 §11)." });
  rule({ id: "p7-sdb-volumes", ref: "7.1.3.2", partie: 7, titre: "Délimitation du lieu et des volumes", scope: "installation", kind: "visuel", gravite: "nc", applies: hasSdb,
    consigne: "Délimiter le lieu (sol fini, 3 m de hauteur ou plafond, 4 m des arrivées d'eau fixes, parois fixes ≥ 2,25 m) et les volumes : volume 0 (intérieur de la baignoire / receveur ≥ 0,10 m, sinon 1,20 m autour de l'arrivée d'eau sur 0,10 m), volume 1 (jusqu'à 2,25 m, 1,20 m autour de l'arrivée d'eau pour une douche), volume 2 (0,60 m autour du volume 1 d'une baignoire ; pas de volume 2 pour une douche)." });
  rule({ id: "p7-sdb-contact-direct", ref: "7.1.4.1", partie: 7, titre: "Pas de protection par éloignement ou obstacles ; TBTS IP00 limitée", scope: "installation", kind: "visuel", gravite: "nc", applies: hasSdb,
    consigne: "Protection par éloignement ou obstacles interdite. Matériel TBTS IP00 seulement si U ≤ 6 V~ / 12 V= non lisse / 20 V= lisse en volumes 0-1, ≤ 12/18/30 V en volume 2 et hors volumes (tableau 7.1)." });
  rule({ id: "p7-sdb-separation", ref: "7.1.4.2", partie: 7, titre: "Séparation de sécurité : un seul appareil ou un seul socle par circuit", scope: "installation", kind: "visuel", gravite: "nc", applies: hasSdb,
    consigne: "La séparation de sécurité n'est admise que pour un circuit alimentant un seul appareil ou un seul socle, jamais pour des câbles chauffants encastrés. TBTS (contacts indirects) : ≤ 12 V~ en volumes 0-1, ≤ 25 V~ en volume 2 et hors volumes (tableau 7.2)." });
  rule({ id: "p7-sdb-canalisations-pose", ref: "7.1.5.2", partie: 7, titre: "Canalisations dans les volumes 0, 1 et 2", scope: "installation", kind: "visuel", gravite: "nc", applies: hasSdb,
    consigne: "Canalisations limitées à celles alimentant le matériel des volumes concernés ; volume 0 : pose encastrée seulement ; volumes 1 et 2 : sous conduits encastrés, apparente, en vides de construction ou encastrée sans conduit ; aucune armure ni conduit acier jusqu'à 5 cm de profondeur dans les parois (7.1.5.2 e)." });
  rule({ id: "p7-sdb-chauffage-grillage", ref: "7.1.4.5", partie: 7, titre: "Chauffage encastré recouvert d'un grillage relié à la LES", scope: "installation", kind: "visuel", gravite: "nc", applies: ctx => hasSdb(ctx) && (ctx.inst.points || []).some(p => inSdb(ctx, p) && cls(p).chauffSol),
    consigne: "Les éléments de chauffage encastrés dans les parois du lieu (hors volume 0) sont recouverts d'un grillage métallique relié à la liaison équipotentielle supplémentaire (7.1.4.5)." });
  rule({ id: "p7-sdb-transitoire", ref: "7.1.1.2", partie: 7, titre: "Dispositions transitoires (travaux entamés avant le 1/3/2025)", scope: "installation", kind: "info", gravite: "rec",
    texte: "Les dérogations 6.5.8.1 §3 peuvent être appliquées aux travaux entamés avant le 01/03/2025 contrôlés à partir de cette date ; l'organisme agréé en est informé et le mentionne au rapport." });

  // ── 7.4 Installations extérieures ──
  rule({ id: "p7-ext-ul25", ref: "7.4.2.1", partie: 7, titre: "Extérieur : tension limite UL = 25 V (R × IΔn ≤ 25 V)", scope: "circuit", kind: "auto", gravite: "nc", regimes: ALL("nc"),
    check(c, ctx) {
      if (!pts(ctx, c).some(p => isExt(ctx, p) && !cls(p).tbts)) return null;
      const sch = String((ctx.R.terre || {}).schema || "TT").toUpperCase();
      if (sch !== "TT") return null;
      const di = diffInfo(ctx, c.id), Rt = terreR(ctx);
      if (!di.diffs.length) return { msg: "Le " + lettre(c) + " alimente du matériel extérieur sans différentiel : coupure automatique avec UL = 25 V impossible (7.4.2.1)." };
      if (di.min === null || Rt === null) return { msg: "Le " + lettre(c) + " alimente du matériel extérieur : " + (Rt === null ? "résistance de terre inconnue" : "sensibilité du différentiel inconnue") + " — vérifier R × IΔn ≤ 25 V (7.4.2.1).", gravite: "av" };
      const u = Rt * di.min / 1000;
      if (u > 25) return { msg: "Extérieur, " + lettre(c) + " : R × IΔn = " + Rt + " Ω × " + di.min + " mA = " + u.toFixed(1) + " V > 25 V (UL extérieur, 7.4.2.1).", fix: "Protéger ce circuit par un différentiel plus sensible (30 mA) ou améliorer la prise de terre." };
      return null;
    } });
  rule({ id: "p7-ext-ip", ref: "7.4.3.1", partie: 7, titre: "Extérieur : degré de protection selon AD2 à AD4", scope: "point", kind: "auto", gravite: "nc", regimes: ALL("nc"),
    check(p, ctx) {
      if (!isExt(ctx, p)) return null;
      const ip = ipOf(p.ip);
      if (!ip || ip.w === null) return { msg: "Point extérieur : degré de protection à renseigner (AD2 à AD4 : IPX1 à IPX4, 7.4.3.1 et tableau 5.4).", gravite: "av" };
      if (ip.w < 1) return { msg: "Point extérieur " + p.ip + " : IPX1 au minimum (AD2, 7.4.3.1).", fix: "Choisir du matériel pour l'extérieur (IPX4 si exposé à la pluie)." };
      if (ip.w < 4) return { msg: "Point extérieur " + p.ip + " : suffisant seulement s'il est abrité ; IPX4 requis s'il est exposé aux projections (AD4, 7.4.3.1).", gravite: "av" };
      return null;
    } });
  rule({ id: "p7-ext-canalisations", ref: "7.4.3.2", partie: 7, titre: "Extérieur : canalisations souples renforcées de classe II", scope: "installation", kind: "visuel", gravite: "nc", applies: hasExt,
    consigne: "Les canalisations souples utilisées à l'extérieur ont une résistance mécanique accrue et une isolation complémentaire (classe II ou équivalente, 7.4.3.2)." });
  rule({ id: "p7-ext-tbts", ref: "7.4.2.2", partie: 7, titre: "Extérieur : TBTS limitée à 25 V~ / 36 V= non lisse / 60 V= lisse", scope: "installation", kind: "visuel", gravite: "nc", applies: hasExt,
    consigne: "Si la protection contre les contacts indirects est assurée par la TBTS à l'extérieur, la tension ne dépasse pas 25 V~, 36 V= non lisse ou 60 V= lisse (7.4.2.2)." });

  // ── 7.22 Alimentation des véhicules électriques ──
  const borneApplicable = ctx => !yes(ctx.answer(Q.borneAvant.id));
  const isBorneCircuit = (ctx, c) => c.dedie === "borne" || RX.borne.test(N(c.nom)) || pts(ctx, c).some(p => cls(p).borne) || (ctx.ix.dev(c.device) || {}).kind === "borne";
  const borneCircuits = ctx => (ctx.inst.circuits || []).filter(c => isBorneCircuit(ctx, c));
  const borneDeclaree = ctx => borneCircuits(ctx).length > 0 || (ctx.inst.devices || []).some(d => d.kind === "borne") || num(((ctx.R || {}).borne || {}).kw) > 0 || ((ctx.R || {}).consommateurs || []).includes("borne");
  rule({ id: "p7-borne-declaree", ref: "7.22.1", partie: 7, titre: "Borne déclarée au questionnaire présente au schéma", scope: "installation", kind: "auto", gravite: "av", regimes: ALL("av"),
    check(inst, ctx) {
      const b = ctx.R.borne || {}, decl = num(b.kw) > 0 || (ctx.R.consommateurs || []).includes("borne");
      if (!decl || borneCircuits(ctx).length || (inst.devices || []).some(d => d.kind === "borne")) return null;
      return { msg: "Une borne de charge est déclarée au questionnaire mais aucun circuit dédié n'est dessiné (7.22.3).", fix: "Ajouter le circuit dédié de la borne." };
    } });
  rule({ id: "p7-borne-circuit-dedie", ref: "7.22.3", partie: 7, titre: "Borne : circuit dédié par point de connexion, pas de raccordement par prise", scope: "circuit", kind: "auto", gravite: "nc", regimes: ALL("nc"), question: Q.borneAvant, applies: ctx => borneDeclaree(ctx),
    check(c, ctx) {
      if (!borneApplicable(ctx) || !isBorneCircuit(ctx, c)) return null;
      const ps = pts(ctx, c), out = [];
      if (ps.some(p => cls(p).prise)) out.push({ msg: "Le " + lettre(c) + " de la borne comporte un socle de prise de courant : il est interdit de connecter une borne à l'installation fixe au moyen d'une prise (7.22.3).", fix: "Raccorder la borne à demeure." });
      const autres = ps.filter(p => !cls(p).borne && !cls(p).prise);
      if (autres.length) out.push({ msg: "Le " + lettre(c) + " de la borne alimente aussi d'autres points : un circuit dédié est requis pour chaque point de connexion (7.22.3).", fix: "Séparer les autres points sur un autre circuit." });
      const n = ps.filter(p => cls(p).borne).reduce((s, p) => s + qty(p), 0);
      if (n > 1) out.push({ msg: "Le " + lettre(c) + " alimente " + n + " points de connexion : chaque point doit disposer de son circuit dédié (protections éventuellement intégrées à la borne, 7.22.3).", gravite: "av" });
      return out.length ? out : null;
    } });
  rule({ id: "p7-borne-ddr", ref: "7.22.4.1", partie: 7, titre: "Borne : différentiel individuel ≤ 30 mA et protection contre les défauts continus", scope: "circuit", kind: "auto", gravite: "nc", regimes: ALL("nc"), questions: [Q.borneDdr, Q.borneDc], applies: ctx => borneApplicable(ctx) && borneCircuits(ctx).length > 0,
    check(c, ctx) {
      if (!borneApplicable(ctx) || !isBorneCircuit(ctx, c)) return null;
      const out = [];
      if (/TN-?C$/i.test(String((ctx.R.terre || {}).schema || "").replace(/\s/g, ""))) out.push({ msg: "Schéma TN-C interdit pour le circuit dédié d'une borne (7.22.4.1 b)." });
      const di = diffInfo(ctx, c.id);
      const indiv = di.hs.find(d => ctx.ix.circuitsUnder(d.id).length === 1);
      const bdev = ctx.ix.dev(c.device) && ctx.ix.dev(c.device).kind === "borne" ? ctx.ix.dev(c.device) : null;
      const integ = bdev && num(bdev.idn) !== null && num(bdev.idn) <= 30 ? bdev : null;
      if (!indiv && !integ) {
        const a = ctx.answer(Q.borneDdr.id);
        if (no(a)) out.push({ msg: "Le " + lettre(c) + " de la borne n'est pas protégé individuellement par un différentiel ≤ 30 mA (7.22.4.1 b).", fix: "Prévoir un différentiel 30 mA dédié à ce circuit (dans le tableau ou dans la borne)." });
        else if (!yes(a)) out.push({ msg: "Borne : aucun différentiel ≤ 30 mA dédié à ce seul circuit n'est dessiné ; préciser s'il est intégré à la borne (7.22.4.1 b).", gravite: "av" });
      }
      const typeB = [indiv, integ].some(d => d && /^B/i.test(String(d.typeDiff || "").trim()));
      if (!typeB) {
        const a = ctx.answer(Q.borneDc.id);
        if (no(a)) out.push({ msg: "Borne sans protection contre les défauts à composante continue : différentiel de type B ou différentiel coordonné avec une détection de courant continu (RDC-DD) requis (7.22.4.1 b).", fix: "Installer un différentiel de type B ou une borne avec détection DC 6 mA intégrée." });
        else if (!yes(a)) out.push({ msg: "Borne : préciser si une détection de courant de défaut continu (RDC-DD) est intégrée ; sinon un différentiel de type B est requis (7.22.4.1 b).", gravite: "av" });
      }
      return out.length ? out : null;
    } });
  rule({ id: "p7-borne-surintensite", ref: "7.22.4.2", partie: 7, titre: "Borne : protection individuelle contre les surintensités", scope: "circuit", kind: "auto", gravite: "nc", regimes: ALL("nc"),
    check(c, ctx) {
      if (!borneApplicable(ctx) || !isBorneCircuit(ctx, c)) return null;
      const d = ctx.ix.protOfCircuit(c.id);
      if (!d || num(d.In) === null) return { msg: "Le " + lettre(c) + " de la borne : protection contre les surintensités (calibre) non renseignée (7.22.4.2).", gravite: "av" };
      if (ctx.ix.circuitsOfDev(d.id).length > 1) return { msg: "La protection " + rep(d) + " est commune à plusieurs circuits dont celui de la borne : chaque circuit dédié est protégé individuellement (7.22.4.2).", gravite: "av" };
      return null;
    } });
  rule({ id: "p7-borne-ip", ref: "7.22.5.1", partie: 7, titre: "Borne à ciel ouvert : IP44 au moins", scope: "point", kind: "auto", gravite: "nc", regimes: ALL("nc"),
    check(p, ctx) {
      if (!borneApplicable(ctx) || !cls(p).borne || !isExt(ctx, p)) return null;
      const ip = ipOf(p.ip);
      if (!ip) return { msg: "Borne extérieure : degré de protection à renseigner (IP44 minimum à ciel ouvert, 7.22.5.1).", gravite: "av" };
      if ((ip.s !== null && ip.s < 4) || (ip.w !== null && ip.w < 4) || ip.s === null || ip.w === null) return { msg: "Borne installée à ciel ouvert en " + p.ip + " : IP44 au moins (7.22.5.1).", fix: "Choisir une borne IP44 (ou mieux) ou l'abriter." };
      return null;
    } });
  rule({ id: "p7-borne-chocs", ref: "7.22.5.1", partie: 7, titre: "Borne protégée contre les collisions prévisibles", scope: "installation", kind: "visuel", gravite: "nc", applies: ctx => borneApplicable(ctx) && borneCircuits(ctx).length > 0,
    consigne: "La borne est protégée contre les influences externes du lieu et contre les contraintes mécaniques dues à toute collision raisonnablement prévisible (butée, potelet…) (7.22.5.1)." });
  rule({ id: "p7-borne-emplacement", ref: "7.22.5.3", partie: 7, titre: "Point de connexion proche de la place et un seul véhicule à la fois", scope: "installation", kind: "visuel", gravite: "nc", applies: ctx => borneApplicable(ctx) && borneCircuits(ctx).length > 0,
    consigne: "Le point de connexion est aussi près que possible de la place de stationnement et ne charge qu'un véhicule à la fois (7.22.5.3) ; la borne et sa place ne sont pas dans un lieu BE3 (7.22.5.5)." });
  rule({ id: "p7-borne-reinjection", ref: "7.22.5.4", partie: 7, titre: "Borne bidirectionnelle : règles de production et avertissement", scope: "installation", kind: "visuel", gravite: "nc", applies: ctx => borneApplicable(ctx) && borneCircuits(ctx).length > 0,
    consigne: "Si la borne peut réinjecter (V2H/V2G) : appliquer les prescriptions des unités de production décentralisées et apposer « Attention : réinjection possible de l'énergie électrique dans l'installation » sur la borne et les tableaux qui l'alimentent (7.22.5.4)." });
  rule({ id: "p7-borne-urgence", ref: "7.22.5.2", partie: 7, titre: "Coupure d'urgence des bornes (non applicable à une unité d'habitation)", scope: "installation", kind: "info", gravite: "rec",
    texte: "La coupure électrique d'urgence des bornes installées dans un bâtiment ne s'applique pas aux bornes faisant partie de l'installation d'une unité d'habitation (7.22.5.2, dernier alinéa)." });

  // ── 7.103 Batteries ──
  rule({ id: "p7-batterie-domestique", ref: "7.103.1", partie: 7, titre: "Batteries domestiques hors champ du chapitre 7.103", scope: "installation", kind: "info", gravite: "rec",
    texte: "Les batteries d'accumulateurs et dispositifs de charge utilisés dans les installations domestiques ne sont pas visés par le chapitre 7.103 : seules les prescriptions générales (parties 1 à 5) s'appliquent à une batterie domestique." });

  // ── 7.112 Photovoltaïque domestique ≤ 10 kVA ──
  rule({ id: "p7-pv-perimetre", ref: "7.112.1", partie: 7, titre: "Champ du chapitre 7.112 (PV domestique ≤ 10 kVA)", scope: "installation", kind: "auto", gravite: "av", regimes: ALL("av"),
    check(inst, ctx) {
      const kva = num((((ctx.R.production || {}).pv) || {}).onduleurKva);
      if (kva !== null && kva > 10) return { msg: "Onduleur(s) PV de " + kva + " kVA > 10 kVA : le chapitre 7.112 ne s'applique pas ; prescriptions générales et exigences du GRD (C10/11).", gravite: "av" };
      return null;
    } });
  rule({ id: "p7-pv-donnees", ref: "7.112.4", partie: 7, titre: "Données PV requises au rapport (modules, onduleurs)", scope: "installation", kind: "auto", gravite: "av", regimes: ALL("av"),
    check(inst, ctx) {
      if (!hasPv(ctx)) return null;
      const out = [], pv = ((ctx.R.production || {}).pv) || {};
      if (num(pv.kwc) === null) out.push({ msg: "Installation PV : nombre et puissance nominale des modules à renseigner pour le rapport (7.112.4).", objId: "inst-pv-modules" });
      const ond = (inst.devices || []).filter(d => d.kind === "onduleur");
      if (!ond.length) out.push({ msg: "Installation PV : aucun onduleur n'est dessiné (nombre, type, n° de série et puissance AC max. requis au rapport, 7.112.4).", objId: "inst-pv-onduleur" });
      ond.filter(d => !d.marque || !d.ref).forEach(d => out.push({ msg: "Onduleur " + rep(d) + " : marque, type, n° de série et puissance AC maximale à consigner (7.112.4).", objId: d.id, scope: "device" }));
      return out.length ? out : null;
    } });
  rule({ id: "p7-pv-reperage", ref: "7.112.2", partie: 7, titre: "PV : repérage des conducteurs DC et AC", scope: "installation", kind: "visuel", gravite: "nc", applies: hasPv,
    consigne: "Repérer les conducteurs en courant continu et les conducteurs actifs en courant alternatif de l'installation PV (7.112.2)." });
  rule({ id: "p7-pv-signalisation", ref: "7.112.2", partie: 7, titre: "PV : panneaux d'avertissement et mentions", scope: "installation", kind: "visuel", gravite: "nc", applies: hasPv,
    consigne: "Panneaux d'avertissement des dangers électriques complétés de « Ne pas déconnecter en charge » et « Installation électrique toujours sous tension » (ou équivalent) placés aux endroits judicieux (7.112.2)." });
  rule({ id: "p7-pv-terre-cadres", ref: "7.112.2", partie: 7, titre: "PV : mise à la terre des cadres et structures", scope: "installation", kind: "visuel", gravite: "nc", applies: hasPv,
    consigne: "Sauf interdiction du fabricant, cadres métalliques des modules et structures reliés à la terre par un conducteur de protection ≥ celui de l'alimentation AC, au minimum 2,5 mm² avec protection mécanique ou 4 mm² sans (7.112.2)." });
  rule({ id: "p7-pv-dossier", ref: "7.112.2", partie: 7, titre: "PV : documents à disposition (9.1.2)", scope: "installation", kind: "visuel", gravite: "nc", applies: hasPv,
    consigne: "Dossier PV à disposition : notices d'utilisation (fonctionnement et maintenance), consignes de sécurité pour l'intervention et l'utilisation, références et caractéristiques du matériel (marque, modèle, puissance) (7.112.2 et 9.1.2)." });
  rule({ id: "p7-pv-decouplage", ref: "7.112.3", partie: 7, titre: "PV : découplage automatique en l'absence de tension réseau (< 5 s)", scope: "installation", kind: "mesure", gravite: "nc", applies: hasPv,
    consigne: "Couper le réseau : le sectionnement automatique de l'onduleur doit intervenir en moins de 5 secondes et aucune production ne doit être injectée tant que la tension réseau n'est pas revenue (7.112.3).", mesure: { champ: "visuels", unite: "s", seuil: 5 } });
  rule({ id: "p7-pv-ddr", ref: "7.112.3", partie: 7, titre: "PV : essai des différentiels (bouton et courant ≥ 1 × IΔn)", scope: "installation", kind: "mesure", gravite: "nc", applies: hasPv,
    consigne: "Contrôler le fonctionnement des différentiels du circuit PV par leur bouton de test, puis la boucle de défaut et le raccordement par un courant de défaut d'au moins une fois la sensibilité nominale (7.112.3).", mesure: { champ: "diffs" } });

  // ── 7.2 Piscines, 7.3 Saunas, 7.100 Fontaines (seulement si déclarés) ──
  const hasPiscine = ctx => hasSpecial(ctx, /piscine|pediluve|bassin accessible/);
  const hasSauna = ctx => hasSpecial(ctx, /sauna/);
  const hasFontaine = ctx => hasSpecial(ctx, /fontaine|bassin|etang/) && !hasPiscine(ctx);
  rule({ id: "p7-piscine-volumes-ip", ref: "7.2.3.2", partie: 7, titre: "Piscine : volumes et degré de protection", scope: "installation", kind: "visuel", gravite: "nc", applies: hasPiscine,
    consigne: "Volumes : 0 (bassin), 1 (2 m du bord, 2,5 m de haut), 2 (1,5 m au-delà) (7.2.2). IP minimal : IPX7/IPX8 en volume 0, IPX5 en volume 1 jusqu'à 1,25 m, IPX4 au-delà et en volume 2 (tableau 7.5)." });
  rule({ id: "p7-piscine-les", ref: "7.2.3.4", partie: 7, titre: "Piscine : liaison équipotentielle supplémentaire", scope: "installation", kind: "visuel", gravite: "nc", applies: hasPiscine,
    consigne: "LES reliant tous les éléments conducteurs étrangers et masses simultanément accessibles des volumes 0, 1 et 2 (sauf masses TBTS) (7.2.3.4)." });
  rule({ id: "p7-piscine-appareillage", ref: "7.2.4.3", partie: 7, titre: "Piscine : appareillage, luminaires et appareils", scope: "installation", kind: "visuel", gravite: "nc", applies: hasPiscine,
    consigne: "Commandes et socles interdits en volumes 0 et 1 (sauf volume 1 au-delà de 1,25 m, ≥ 0,3 m du sol, sous enveloppe isolante) ; protégés par TBTS ≤ 25 V~, différentiel ≤ 30 mA ou séparation individuelle. Luminaires en volume 0 : TBTS uniquement. Boîtes de connexion interdites en volumes 0 et 1 (7.2.4.2, 7.2.4.3)." });
  rule({ id: "p7-sauna", ref: "7.3.4.3", partie: 7, titre: "Sauna : matériel admis, IPX4, canalisations classe II", scope: "installation", kind: "visuel", gravite: "nc", applies: hasSauna,
    consigne: "Seuls appareils de chauffage du sauna (et leurs commandes), luminaires, canalisations raccordées et boîtes ; séparation individuelle, classe I sous différentiel ≤ 30 mA, classe II ou classe III en TBTS ≤ 25 V~. IPX4 minimum (7.3.4.1), canalisations classe II sans revêtement métallique (7.3.4.2), tenue 125 °C en volume 3 (7.3.2.2)." });
  rule({ id: "p7-fontaine", ref: "7.100.4.2", partie: 7, titre: "Fontaine / bassin inaccessible : volumes, IP, protections", scope: "installation", kind: "visuel", gravite: "nc", applies: hasFontaine,
    consigne: "Volume 0 (bassin) IPX7/IPX8, volume 1 (2 m, 2,5 m de haut) IPX5 (7.100.3.2) ; pas de socle ni boîte en volumes 0 et 1 (TBTS admise en volume 1) ; luminaires et pompes protégés par TBTS ≤ 50 V~, différentiel ≤ 30 mA ou séparation individuelle, avec protection mécanique AG2 ; LES des volumes 0 et 1 (7.100.3.4)." });

  // ════════════════════════ PARTIE 8 — INSTALLATIONS EXISTANTES ════════════════════════
  Elec.partiesAnciennes = inst => {
    const reg = o => Elec.regimeOf(inst, o);
    return {
      tableaux: inst.tableaux.filter(t => reg(t) === "ancien").map(t => t.id),
      devices: inst.devices.filter(d => reg(d) === "ancien").map(d => d.id),
      circuits: inst.circuits.filter(c => reg(c) === "ancien").map(c => c.id),
      mention: "partie ancienne", ref: "3.1.2.2"
    };
  };
  rule({ id: "p8-coherence-travaux", ref: "8.1.1", partie: 8, titre: "Cohérence régime existant / nature des travaux", scope: "tableau", kind: "auto", gravite: "av", regimes: { nouveau: null, ancienRGIE: "av", ancien: "av" },
    check(t, ctx) {
      if ((ctx.R || {}).travaux !== "neuve") return null;
      return { msg: "Le tableau " + (t.repere || t.nom || "") + " est déclaré en régime existant alors que les travaux sont une installation neuve (8.1.1 : une partie existante n'a pas fait l'objet d'un contrôle de conformité selon le Livre 1).", fix: "Corriger le régime ou la nature des travaux." };
    } });
  rule({ id: "p8-modif-importante-ddr300", ref: "4.2.4.3", partie: 8, titre: "Modification importante d'une ancienne installation : tout sous différentiel ≤ 300 mA", scope: "circuit", kind: "auto", gravite: "nc", regimes: ALL("nc"), question: Q.modifImportante, applies: ctx => /^(extension|modification)$/.test((ctx.R || {}).travaux || "") && regimeIn(ctx.inst, "ancien"),
    check(c, ctx) {
      const t = (ctx.R || {}).travaux;
      if (!(t === "extension" || t === "modification") || !regimeIn(ctx.inst, "ancien")) return null;
      const di = diffInfo(ctx, c.id);
      if (di.min !== null && di.min <= 300) return null;
      const a = ctx.answer(Q.modifImportante.id);
      if (no(a)) return null;
      if (di.unknown && di.min === null) return { msg: "Le " + lettre(c) + " : sensibilité du différentiel amont inconnue ; en cas de modification importante d'une ancienne installation, toute l'installation est protégée par un différentiel ≤ 300 mA (4.2.4.3 b).", gravite: "av" };
      if (yes(a)) return { msg: "Modification ou extension importante d'une ancienne installation : l'ensemble de l'installation, y compris le " + lettre(c) + ", doit être protégé par un différentiel ≤ 300 mA à l'origine (4.2.4.3 b, 3e alinéa).", fix: "Placer un différentiel général ≤ 300 mA en tête de l'installation." };
      return { msg: "Le " + lettre(c) + " n'est pas sous un différentiel ≤ 300 mA : obligatoire si les travaux constituent une modification importante d'une ancienne installation (4.2.4.3 b) — préciser.", gravite: "av" };
    } });
  rule({ id: "p8-renforcement-vente", ref: "8.4.1", partie: 8, titre: "Visite obligatoire avant renforcement de puissance ou lors de la vente", scope: "installation", kind: "info", gravite: "rec",
    texte: "Ancienne installation domestique (avant le 1/10/1981) jamais examinée : visite de contrôle obligatoire avant tout renforcement de la puissance de raccordement (8.4.1) et lors de la vente de l'unité d'habitation (8.4.2) ; en cas de rapport négatif à la vente, l'acheteur fait vérifier la disparition des infractions dans les 18 mois (8.4.2.2)." });
  rule({ id: "p8-ancienrgie-infractions", ref: "8.1.2", partie: 8, titre: "Infractions à l'ancien RGIE à résoudre", scope: "installation", kind: "info", gravite: "rec",
    texte: "Les infractions relevées par un organisme agréé sur base de l'ancien RGIE doivent être résolues ; la première visite Livre 1 a lieu dans le délai prescrit par le dernier rapport ancien RGIE (8.1.2)." });

  // ── 8.2.1 Parties existantes des anciennes installations domestiques (avant le 1/10/1981) ──
  rule({ id: "materiel-regles-art-derog-ancien", ref: "8.2.1 §1", partie: 8, titre: "Matériel ancien construit selon les règles de l'art de son époque", scope: "tableau", kind: "auto", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §1", question: Q.d821mat,
    check(t, ctx) {
      const a = ctx.answer(Q.d821mat.id);
      if (yes(a)) return null;
      if (no(a)) return { msg: "Tableau " + (t.repere || t.nom || "") + " (partie ancienne) : matériel ne répondant pas aux conditions de la dérogation 8.2.1 §1 (5.1.3.1).", fix: "Remplacer le matériel concerné." };
      return { msg: "Partie ancienne : confirmer que le matériel laissé en service a été construit selon les règles de l'art de son époque et ne compromet pas la sécurité (8.2.1 §1).", gravite: "av" };
    } });
  rule({ id: "p5-ddr-tete-40a-derog-ancien", ref: "8.2.1 §2", partie: 8, titre: "Différentiel de tête < 40 A ou sectionneur en amont (toléré)", scope: "device", kind: "auto", gravite: "rec", regimes: ANC("rec"), derogation: "8.2.1 §2",
    check(d, ctx) {
      if (!isTete(ctx, d)) return null;
      const out = [];
      if (num(d.In) !== null && num(d.In) < 40) out.push({ msg: "Différentiel de tête " + rep(d) + " de " + d.In + " A (< 40 A, éventuellement sans marquage « 3000 A, 22,5 kA²s ») toléré dans une partie ancienne (8.2.1 §2).", gravite: "rec" });
      if (ctx.ix.upstream(d.id).some(u => u.kind === "sectionneur" || u.kind === "interrupteur")) out.push({ msg: "Sectionnement assuré par un sectionneur général en amont du différentiel " + rep(d) + " : toléré (8.2.1 §2).", gravite: "rec" });
      return out.length ? out : null;
    } });
  rule({ id: "disj-classe3-derog-ancien", ref: "8.2.1 §3", partie: 8, titre: "Protections sans classe de limitation 3 ; socles 6 A / 10 A pour 1 mm²", scope: "installation", kind: "visuel", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §3", applies: ctx => regimeIn(ctx.inst, "ancien"),
    consigne: "Parties anciennes : protections sans marquage de classe de limitation d'énergie 3 tolérées ; socles de fusibles 6 A / petits disjoncteurs à broches taille 12 ou 10 A conformes à la NBN C 61-144.1 complétée (élément de calibrage rouge, 1 mm², tableaux 8.1 à 8.3)." });
  rule({ id: "p5-section-min-derog-ancien", ref: "8.2.1 §5", partie: 8, titre: "Sections réduites (≥ 1 mm²) tolérées ; 1 mm² protégé par 6 A fusible / 10 A disjoncteur", scope: "circuit", kind: "auto", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §5",
    check(c, ctx) {
      const s = num((c.cable || {}).section);
      if (s === null || s >= 2.5) return null;
      const prise = prisesCount(ctx, c) > 0;
      if (s >= 1.5 && !prise) return null;
      if (s < 1) return { msg: "Le " + lettre(c) + " en " + s + " mm² : section inférieure à 1 mm², non couverte par la dérogation 8.2.1 §5.", fix: "Remplacer la canalisation." };
      if (s < 1.5) {
        const d = ctx.ix.protOfCircuit(c.id), In = d ? num(d.In) : null;
        if (!d || In === null) return { msg: "Le " + lettre(c) + " en " + s + " mm² : calibre de protection à renseigner (fusible ≤ 6 A ou disjoncteur ≤ 10 A, 8.2.1 §5).", gravite: "av" };
        const lim = d.kind === "fusible" ? 6 : 10;
        if (In > lim) return { msg: "Le " + lettre(c) + " en " + s + " mm² est protégé par " + In + " A : maximum " + lim + " A (" + (d.kind === "fusible" ? "fusible" : "disjoncteur") + ", 8.2.1 §5).", fix: "Réduire le calibre à " + lim + " A." };
        return { msg: "Le " + lettre(c) + " en " + s + " mm² est toléré (8.2.1 §5) ; une affichette « 1 mm² – 6 A / 10 A » (figure 8.1, ≥ 8 × 5 cm) est obligatoire sur la porte du tableau (8.2.1 §3).", gravite: "rec" };
      }
      return { msg: "Le " + lettre(c) + " (socles) en " + s + " mm² : section < 2,5 mm² tolérée dans une partie ancienne (8.2.1 §5).", gravite: "rec" };
    } });
  rule({ id: "affichette-1mm2-derog-ancien", ref: "8.2.1 §3", partie: 8, titre: "Affichette « 1 mm² » sur la porte du tableau", scope: "installation", kind: "visuel", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §3",
    applies: ctx => (ctx.inst.circuits || []).some(c => ctx.regime(c) === "ancien" && num((c.cable || {}).section) !== null && num(c.cable.section) < 1.5),
    consigne: "Circuit de section < 1,5 mm² : affichette rectangulaire d'au moins 8 × 5 cm, pictogramme rouge sur fond blanc (figure 8.1 : 1 mm², 6 A, 10 A), difficilement amovible, apposée sur la porte du tableau (8.2.1 §3)." });
  rule({ id: "p5-is-general-derog-ancien", ref: "8.2.1 §4", partie: 8, titre: "Interrupteur-sectionneur général ≥ 25 A (au lieu de 40 A)", scope: "device", kind: "auto", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §4",
    check(d, ctx) {
      if (!isIsg(ctx, d)) return null;
      const In = num(d.In);
      if (In === null) return { msg: "Interrupteur-sectionneur général " + rep(d) + " : intensité assignée à renseigner (≥ 25 A, 8.2.1 §4).", gravite: "av" };
      if (In < 25) return { msg: "Interrupteur-sectionneur général " + rep(d) + " de " + In + " A : minimum 25 A même dans une partie ancienne (8.2.1 §4).", fix: "Remplacer par un interrupteur-sectionneur d'au moins 40 A." };
      if (In < 40) return { msg: "Interrupteur-sectionneur général " + rep(d) + " de " + In + " A toléré (≥ 25 A, 8.2.1 §4) ; 40 A requis en cas de remplacement.", gravite: "rec" };
      return null;
    } });
  rule({ id: "canalisations-feu-derog-ancien", ref: "8.2.1 §5", partie: 8, titre: "Canalisations sans réaction au feu prédéterminée (tolérées)", scope: "installation", kind: "info", gravite: "rec", derogation: "8.2.1 §5",
    texte: "Les canalisations des parties anciennes sans réaction au feu prédéterminée peuvent rester en service (dérogation à 4.3.3.5 b et 4.3.3.7 a)." });
  rule({ id: "p5-circuit-dedie-derog-ancien", ref: "8.2.1 §5", partie: 8, titre: "Appareils normalement sur circuit dédié (tolérés sur circuit partagé)", scope: "circuit", kind: "auto", gravite: "rec", regimes: ANC("rec"), derogation: "8.2.1 §5",
    check(c, ctx) { return dedieCheck(c, ctx, "8.2.1 §5"); } });
  rule({ id: "p5-socle-terre-derog-ancien", ref: "8.2.1 §6", partie: 8, titre: "Socles sans contact de terre : seulement sous différentiel ≤ 30 mA", scope: "circuit", kind: "auto", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §6",
    check(c, ctx) {
      if (noPE(c) !== true || !prisesCount(ctx, c)) return null;
      const di = diffInfo(ctx, c.id);
      if (di.hs.length) return { msg: "Socles sans contact de terre sur le " + lettre(c) + " (canalisation sans PE) tolérés car protégés par un différentiel ≤ 30 mA (8.2.1 §6 b).", gravite: "rec" };
      if (di.unknown) return { msg: "Socles sans contact de terre sur le " + lettre(c) + " : sensibilité du différentiel amont à renseigner (≤ 30 mA requis, 8.2.1 §6 b).", gravite: "av" };
      return { msg: "Socles sans contact de terre sur le " + lettre(c) + " (canalisation sans PE) : admis seulement s'ils sont protégés par un différentiel à haute ou très haute sensibilité (8.2.1 §6 b).", fix: "Placer ce circuit en aval d'un différentiel 30 mA ou tirer un conducteur de protection." };
    } });
  rule({ id: "p5-socles-max8-derog-ancien", ref: "8.2.1 §6", partie: 8, titre: "Plus de 8 socles par circuit si la canalisation le permet", scope: "circuit", kind: "auto", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §6",
    check(c, ctx) { return prisesNombre(c, ctx, "8.2.1 §6 b"); } });
  rule({ id: "prises-anciennes-derog-ancien", ref: "8.2.1 §6", partie: 8, titre: "Socles d'avant 1981 ; broche de terre non reliée interdite", scope: "installation", kind: "visuel", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §6", applies: ctx => regimeIn(ctx.inst, "ancien"),
    consigne: "Socles installés avant le 1/10/1981 et conformes au Livre 1 applicable avant le 01/03/2025 tolérés (8.2.1 §6 a). Un socle muni d'une broche de terre qui n'est pas effectivement reliée à la prise de terre est interdit : tester chaque socle." });
  rule({ id: "p3-unif-pose-derog-ancien", ref: "8.2.1 §7", partie: 8, titre: "Schémas unifilaires et plans de position simplifiés : contenu minimal", scope: "tableau", kind: "auto", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §7",
    check(t, ctx) { return schemaMinimal(t, ctx, "8.2.1 §7"); } });
  rule({ id: "reperage-derog-ancien", ref: "8.2.1 §8", partie: 8, titre: "Repérage individuel du matériel des tableaux (sauf absence de confusion)", scope: "installation", kind: "info", gravite: "rec", derogation: "8.2.1 §8",
    texte: "Repérage réduit : matériel des tableaux et machines ou appareils fixes repérés de manière claire, visible et indélébile, sauf si toute confusion est écartée (ou, pour les appareils fixes, s'ils figurent sur les schémas et plans). La règle de base 3.1.3 (p3-rep-device) n'étant pas marquée dérogeable, elle reste active dans ce régime." });
  rule({ id: "rapport-conformite-derog-ancien", ref: "8.2.1 §9", partie: 8, titre: "Absence du rapport de contrôle de conformité tolérée", scope: "installation", kind: "info", gravite: "rec", derogation: "8.2.1 §9",
    texte: "Lors de la visite de contrôle, l'absence du rapport de contrôle de conformité dans le dossier est tolérée pour les parties anciennes (dérogation à 9.1.2)." });
  rule({ id: "couleurs-derog-ancien", ref: "8.2.1 §10", partie: 8, titre: "Code couleurs des conducteurs (parties anciennes)", scope: "installation", kind: "visuel", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §10", applies: ctx => regimeIn(ctx.inst, "ancien"),
    consigne: "Tolérés : PE / conducteur de terre / d'équipotentialité non vert-jaune ; conducteurs actifs ou PE de couleur verte ou jaune. Interdit : conducteur actif repéré vert-jaune (8.2.1 §10)." });
  rule({ id: "conducteur-terre-derog-ancien", ref: "8.2.1 §11", partie: 8, titre: "Conducteur de terre en cuivre ≥ 6 mm² toléré", scope: "installation", kind: "visuel", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §11", applies: ctx => regimeIn(ctx.inst, "ancien"),
    consigne: "Conducteur de terre en cuivre d'au moins 6 mm² toléré (au lieu de 16 mm² protégé ou 25 mm² nu, 5.4.2.2) (8.2.1 §11)." });
  rule({ id: "p5-pe-canalisation-derog-ancien", ref: "8.2.1 §12", partie: 8, titre: "Canalisations sans conducteur de protection : pas d'appareil de classe I", scope: "circuit", kind: "auto", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §12",
    check(c, ctx) {
      if (noPE(c) !== true) return null;
      const out = [];
      pts(ctx, c).forEach(p => {
        const k = cls(p), l = localOf(ctx, p);
        if (k.prise) return; // traité par prises-sans-terre-derog-ancien
        if (k.classeI) out.push({ msg: "Le " + lettre(c) + " sans conducteur de protection alimente un appareil fixe de classe I (" + (p.nom || p.kind) + ") : non couvert par 8.2.1 §12.", objId: p.id, scope: "point", fix: "Ajouter un conducteur de protection (éventuellement extérieur à la canalisation)." });
        else if (k.lampe) {
          if (!l || l.type === "sec") out.push({ msg: "Luminaire de classe I sans PE sur le " + lettre(c) + " toléré en local sec AD1/BB1/BC1 (8.2.1 §12).", objId: p.id, scope: "point", gravite: "rec" });
          else out.push({ msg: "Luminaire sans PE sur le " + lettre(c) + " dans un local « " + (l.nom || l.type) + " » : la dérogation 8.2.1 §12 est limitée aux locaux secs (AD1, BB1, BC1).", objId: p.id, scope: "point", fix: "Ajouter un conducteur de protection ou un luminaire de classe II." });
        }
      });
      return out.length ? out : null;
    } });
  rule({ id: "lep-derog-ancien", ref: "8.2.1 §13", partie: 8, titre: "Liaison équipotentielle principale absente tolérée", scope: "installation", kind: "info", gravite: "rec", derogation: "8.2.1 §13",
    texte: "Pour les parties anciennes, l'absence de liaison équipotentielle principale est admise (dérogation à 4.2.3.4 a.5)." });
  rule({ id: "p5-eclairage-2circuits-derog-ancien", ref: "8.2.1 §14", partie: 8, titre: "Un seul circuit d'éclairage par installation toléré", scope: "tableau", kind: "auto", gravite: "rec", regimes: ANC("rec"), derogation: "8.2.1 §14",
    check(t, ctx) {
      if (t.alimentePar || (ctx.inst.tableaux || []).find(x => !x.alimentePar) !== t) return null;
      const n = (ctx.inst.circuits || []).filter(c => c.usage === "eclairage" || pts(ctx, c).some(p => cls(p).lampe)).length;
      if (n === 1 && (ctx.inst.locaux || []).length > 2) return { msg: "Un seul circuit d'éclairage pour plus de deux locaux : toléré pour une installation ancienne (8.2.1 §14, dérogation à 5.3.5.2 b).", gravite: "rec" };
      return null;
    } });
  rule({ id: "p4-ddr30-prises-eclairage-derog-ancien", ref: "8.2.1 §16", partie: 8, titre: "Prises et éclairage sans 30 mA tolérés ; lave-linge, sèche-linge, lave-vaisselle restent sous 30 mA", scope: "circuit", kind: "auto", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §16",
    check(c, ctx) { return ddrHs(c, ctx, "8.2.1 §16"); } });
  rule({ id: "p4-ddr30-max8-derog-ancien", ref: "8.2.1 §16", partie: 8, titre: "Plus de 8 circuits par différentiel 30 mA (toléré)", scope: "device", kind: "auto", gravite: "rec", regimes: ANC("rec"), derogation: "8.2.1 §16",
    check(d, ctx) { return ddr8(d, ctx, "8.2.1 §16"); } });
  rule({ id: "p4-r30-16socles-derog-ancien", ref: "8.2.1 §16", partie: 8, titre: "Terre > 30 Ω : un 30 mA pour l'éclairage, un 30 mA par groupe de 16 socles au plus", scope: "device", kind: "auto", gravite: "av", regimes: ANC("av"), derogation: "8.2.1 §16",
    check(d, ctx) { return ddrR30(d, ctx, "8.2.1 §16"); } });

  // ── 8.2.2 Parties existantes des installations domestiques ancien RGIE ──
  rule({ id: "materiel-regles-art-derog-ancienrgie", ref: "8.2.2 §1", partie: 8, titre: "Matériel construit selon les règles de l'art de son époque", scope: "tableau", kind: "auto", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §1", question: Q.d822mat,
    check(t, ctx) {
      const a = ctx.answer(Q.d822mat.id);
      if (yes(a)) return null;
      if (no(a)) return { msg: "Tableau " + (t.repere || t.nom || "") + " (ancien RGIE) : matériel ne répondant pas aux conditions de la dérogation 8.2.2 §1 (5.1.3.1).", fix: "Remplacer le matériel concerné." };
      return { msg: "Partie ancien RGIE : confirmer que le matériel laissé en service a été construit selon les règles de l'art de son époque et ne compromet pas la sécurité (8.2.2 §1).", gravite: "av" };
    } });
  rule({ id: "p5-ddr-tete-40a-derog-ancienrgie", ref: "8.2.2 §2", partie: 8, titre: "Différentiel de tête < 40 A (avant 16/9/1991) ; sectionneur en amont (avant 2/7/2003)", scope: "device", kind: "auto", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §2", question: Q.d822date,
    check(d, ctx) {
      if (!isTete(ctx, d)) return null;
      const out = [];
      if (num(d.In) !== null && num(d.In) < 40) {
        const av = avant822(ctx, "1991-09-16");
        if (av === true) out.push({ msg: "Différentiel de tête " + rep(d) + " de " + d.In + " A toléré (exécution entamée avant le 16/09/1991, 8.2.2 §2) ; sans marquage « 3000 A, 22,5 kA²s » admis si entamée avant le 07/05/2000 ou conforme à la NBN 819.", gravite: "rec" });
        else if (av === false) out.push({ msg: "Différentiel de tête " + rep(d) + " de " + d.In + " A : au moins 40 A requis (5.3.5.3 a) — dérogation 8.2.2 §2 limitée aux exécutions entamées avant le 16/09/1991.", fix: "Remplacer par un différentiel de 40 A au moins." });
        else out.push({ msg: "Différentiel de tête " + rep(d) + " de " + d.In + " A : toléré seulement si l'exécution a été entamée avant le 16/09/1991 (8.2.2 §2) — préciser la date.", gravite: "av" });
      }
      if (ctx.ix.upstream(d.id).some(u => u.kind === "sectionneur" || u.kind === "interrupteur")) {
        const av = avant822(ctx, "2003-07-02");
        if (av === true) out.push({ msg: "Sectionneur général en amont du différentiel " + rep(d) + " toléré (exécution réalisée avant le 02/07/2003, 8.2.2 §2).", gravite: "rec" });
        else if (av === false) out.push({ msg: "Le différentiel de tête " + rep(d) + " doit assurer lui-même le sectionnement (5.3.3.1 a.3) : dérogation 8.2.2 §2 limitée aux exécutions réalisées avant le 02/07/2003.", fix: "Utiliser un différentiel de tête assurant la fonction de sectionnement." });
        else out.push({ msg: "Sectionneur en amont du différentiel de tête : toléré si l'exécution a été réalisée avant le 02/07/2003 (8.2.2 §2) — préciser la date.", gravite: "av" });
      }
      return out.length ? out : null;
    } });
  rule({ id: "disj-classe3-derog-ancienrgie", ref: "8.2.2 §3", partie: 8, titre: "Protections sans classe de limitation 3 (avant le 31/12/2007)", scope: "installation", kind: "visuel", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §3", applies: ctx => regimeIn(ctx.inst, "ancienRGIE"),
    consigne: "Protections contre les surintensités sans marquage de classe de limitation d'énergie 3 tolérées si l'exécution a été entamée avant le 31/12/2007 (8.2.2 §3) ; sinon classe 3 requise (5.3.5.5 e)." });
  rule({ id: "p5-is-general-derog-ancienrgie", ref: "8.2.2 §4", partie: 8, titre: "Interrupteur-sectionneur général ≥ 25 A (avant le 16/9/1991)", scope: "device", kind: "auto", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §4", question: Q.d822date,
    check(d, ctx) {
      if (!isIsg(ctx, d)) return null;
      const In = num(d.In);
      if (In === null) return { msg: "Interrupteur-sectionneur général " + rep(d) + " : intensité assignée à renseigner (40 A ; 25 A toléré avant le 16/09/1991).", gravite: "av" };
      if (In >= 40) return null;
      if (In < 25) return { msg: "Interrupteur-sectionneur général " + rep(d) + " de " + In + " A : minimum 25 A (8.2.2 §4) et 40 A en domestique (5.3.5.1 b).", fix: "Remplacer par un interrupteur-sectionneur d'au moins 40 A." };
      const av = avant822(ctx, "1991-09-16");
      if (av === true) return { msg: "Interrupteur-sectionneur général " + rep(d) + " de " + In + " A toléré (exécution entamée avant le 16/09/1991, 8.2.2 §4).", gravite: "rec" };
      if (av === false) return { msg: "Interrupteur-sectionneur général " + rep(d) + " de " + In + " A : 40 A requis (5.3.5.1 b) — dérogation 8.2.2 §4 limitée aux exécutions entamées avant le 16/09/1991.", fix: "Remplacer par un interrupteur-sectionneur d'au moins 40 A." };
      return { msg: "Interrupteur-sectionneur général " + rep(d) + " de " + In + " A : toléré seulement si l'exécution a été entamée avant le 16/09/1991 — préciser la date (8.2.2 §4).", gravite: "av" };
    } });
  rule({ id: "p5-section-min-derog-ancienrgie", ref: "8.2.2 §5", partie: 8, titre: "EMCB/EMCVB 1 mm², CTLB/VTLB 0,75 mm² sans socles (avant le 17/5/1986)", scope: "circuit", kind: "auto", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §5", question: Q.d822date,
    check(c, ctx) {
      const s = num((c.cable || {}).section);
      if (s === null || s >= 2.5) return null;
      const prise = prisesCount(ctx, c) > 0;
      if (prise) return { msg: "Le " + lettre(c) + " alimente des socles en " + s + " mm² : 2,5 mm² minimum (5.2.1.2) ; aucune dérogation 8.2.2 pour les circuits de socles.", fix: "Remplacer la canalisation (2,5 mm²) ou retirer les socles du circuit." };
      if (s >= 1.5) return null;
      const typ = N((c.cable || {}).type).toUpperCase();
      const okType = (/EMCV?B/.test(typ) && s >= 1) || (/[CV]TLB/.test(typ) && s >= 0.75);
      if (!okType) return { msg: "Le " + lettre(c) + " en " + s + " mm² (" + ((c.cable || {}).type || "type inconnu") + ") : la dérogation 8.2.2 §5 ne couvre que EMCB/EMCVB 1 mm² et CTLB/VTLB 0,75 mm² sans socles.", fix: "Remplacer la canalisation (1,5 mm² minimum)." };
      const av = avant822(ctx, "1986-05-17");
      if (av === true) return { msg: "Le " + lettre(c) + " " + c.cable.type + " " + s + " mm² toléré (exécution entamée avant le 17/05/1986, 8.2.2 §5) ; protection adaptée à la section.", gravite: "rec" };
      if (av === false) return { msg: "Le " + lettre(c) + " " + c.cable.type + " " + s + " mm² : dérogation 8.2.2 §5 limitée aux exécutions entamées avant le 17/05/1986.", fix: "Remplacer la canalisation (1,5 mm² minimum)." };
      return { msg: "Le " + lettre(c) + " " + c.cable.type + " " + s + " mm² : toléré seulement si l'exécution a été entamée avant le 17/05/1986 — préciser la date (8.2.2 §5).", gravite: "av" };
    } });
  rule({ id: "canalisations-feu-derog-ancienrgie", ref: "8.2.2 §5", partie: 8, titre: "Comportement au feu des canalisations (selon la date d'exécution)", scope: "installation", kind: "visuel", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §5", applies: ctx => regimeIn(ctx.inst, "ancienRGIE"),
    consigne: "Avant le 04/09/2013 : canalisations retardatrices de flamme (BE1/CA1/CB1), faisceaux non propagateurs de l'incendie (BE2/BE3/CA2/CB2) et câbles sans SA/SD tolérés ; à partir du 04/09/2013 : cas du tableau 4.7, F1/Eca en BE1, isolement renforcé sous moulures, non-propagateurs en vides de construction, sans SA/SD hors BD2-BD4 (8.2.2 §5)." });
  rule({ id: "p5-circuit-dedie-derog-ancienrgie", ref: "8.2.2 §5", partie: 8, titre: "Appareils normalement sur circuit dédié (tolérés sur circuit partagé)", scope: "circuit", kind: "auto", gravite: "rec", regimes: ARG("rec"), derogation: "8.2.2 §5",
    check(c, ctx) { return dedieCheck(c, ctx, "8.2.2 §5"); } });
  rule({ id: "p5-socles-max8-derog-ancienrgie", ref: "8.2.2 §6", partie: 8, titre: "Plus de 8 socles par circuit si la canalisation le permet", scope: "circuit", kind: "auto", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §6",
    check(c, ctx) { return prisesNombre(c, ctx, "8.2.2 §6"); } });
  rule({ id: "prises-anciennes-derog-ancienrgie", ref: "8.2.2 §6", partie: 8, titre: "Socles installés entre le 1/10/1981 et le 31/5/2020", scope: "installation", kind: "visuel", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §6", applies: ctx => regimeIn(ctx.inst, "ancienRGIE"),
    consigne: "Socles installés entre le 1/10/1981 et le 31/5/2020 et conformes au Livre 1 applicable avant le 01/03/2025 tolérés (8.2.2 §6)." });
  rule({ id: "p3-unif-prot-type-derog-ancienrgie", ref: "8.2.2 §7", partie: 8, titre: "Schémas : signature, date, TVA et type des protections non exigés ; PV ≤ 10 kVA décrit", scope: "installation", kind: "info", gravite: "rec", derogation: "8.2.2 §7",
    texte: "Tolérés sur les schémas ancien RGIE : absence de signature et date du responsable et du propriétaire, du n° de TVA et du type des dispositifs de protection ; PV domestique ≤ 10 kVA : descriptif écrit éventuellement complété de photos." });
  rule({ id: "reperage-derog-ancienrgie", ref: "8.2.2 §8", partie: 8, titre: "Repérage individuel du matériel des tableaux (sauf absence de confusion)", scope: "installation", kind: "info", gravite: "rec", derogation: "8.2.2 §8",
    texte: "Repérage réduit : matériel des tableaux et machines ou appareils fixes repérés de manière claire, visible et indélébile, sauf si toute confusion est écartée (ou, pour les appareils fixes, s'ils figurent sur les schémas et plans). La règle de base 3.1.3 (p3-rep-device) n'étant pas marquée dérogeable, elle reste active dans ce régime." });
  rule({ id: "rapport-conformite-derog-ancienrgie", ref: "8.2.2 §9", partie: 8, titre: "Absence du rapport de contrôle de conformité tolérée", scope: "installation", kind: "info", gravite: "rec", derogation: "8.2.2 §9",
    texte: "Lors de la visite de contrôle, l'absence du rapport de contrôle de conformité dans le dossier est tolérée pour les parties ancien RGIE (dérogation à 9.1.2)." });
  rule({ id: "p4-ddr30-prises-eclairage-derog-ancienrgie", ref: "8.2.2 §10", partie: 8, titre: "Prises et éclairage sans 30 mA tolérés ; lave-linge, sèche-linge, lave-vaisselle restent sous 30 mA", scope: "circuit", kind: "auto", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §10",
    check(c, ctx) { return ddrHs(c, ctx, "8.2.2 §10"); } });
  rule({ id: "p4-ddr30-max8-derog-ancienrgie", ref: "8.2.2 §10", partie: 8, titre: "Plus de 8 circuits par différentiel 30 mA (toléré)", scope: "device", kind: "auto", gravite: "rec", regimes: ARG("rec"), derogation: "8.2.2 §10",
    check(d, ctx) { return ddr8(d, ctx, "8.2.2 §10"); } });
  rule({ id: "p4-r30-16socles-derog-ancienrgie", ref: "8.2.2 §10", partie: 8, titre: "Terre > 30 Ω : un 30 mA pour l'éclairage, un 30 mA par groupe de 16 socles au plus", scope: "device", kind: "auto", gravite: "av", regimes: ARG("av"), derogation: "8.2.2 §10",
    check(d, ctx) { return ddrR30(d, ctx, "8.2.2 §10"); } });
  rule({ id: "sdb-derog-ancienrgie", ref: "8.2.2 §11", partie: 8, titre: "Salle de bain ancien RGIE : dérogations 6.5.8.1 §3", scope: "installation", kind: "visuel", gravite: "nc", regimes: ARG("nc"), derogation: "8.2.2 §11", applies: ctx => hasSdb(ctx) && regimeIn(ctx.inst, "ancienRGIE"),
    consigne: "Volumes de l'ancienne définition (0, 1, 1bis, 2 à 0,60 m, 3 à 2,40 m), circuits sous séparation alimentant plusieurs appareils, LES partielle, matériel des volumes selon 6.5.8.1 §3.5, nouveau circuit dans un tableau existant en volume 3 (8.2.2 §11)." });
  rule({ id: "sdb-derog-ancien", ref: "8.2.1 §15", partie: 8, titre: "Salle de bain d'avant 1981 : dérogations 6.5.8.1 §3 et 8.2.1 §15.2", scope: "installation", kind: "visuel", gravite: "nc", regimes: ANC("nc"), derogation: "8.2.1 §15", applies: ctx => hasSdb(ctx) && regimeIn(ctx.inst, "ancien"),
    consigne: "Dérogations 6.5.8.1 §3 applicables (8.2.1 §15.1) ; à condition de porter à 1 m la distance du volume 2 : canalisations non conformes, absence de LES et chauffage par le sol non relié à la LES tolérés (8.2.1 §15.2)." });

  // ── Variantes complémentaires alignées sur les règles `derogeable` de rules-p1-5.js ──
  for (const [sfx, lab, reg, ref] of [["ancien", "ancienne", "ancien", "8.2.1 §16"], ["ancienrgie", "ancien RGIE", "ancienRGIE", "8.2.2 §10"]]) {
    const R = { ancien: ANC, ancienRGIE: ARG }[reg];
    rule({ id: "p4-r30-deux-ddr-derog-" + sfx, ref, partie: 8, titre: "Terre > 30 Ω : un seul différentiel 30 mA toléré", scope: "tableau", kind: "auto", gravite: "rec", regimes: R("rec"), derogation: ref,
      check(t, ctx) {
        if (t.alimentePar || (ctx.inst.tableaux || []).find(x => !x.alimentePar) !== t) return null;
        const Rt = terreR(ctx); if (Rt === null || Rt <= 30) return null;
        const n = (ctx.inst.devices || []).filter(d => isDiff(d) && num(d.idn) !== null && num(d.idn) <= 30).length;
        return n < 2 ? { msg: "Terre de " + Rt + " Ω (> 30 Ω) avec " + n + " différentiel(s) 30 mA : le minimum de deux (4.2.4.3 b) ne s'impose pas à une partie " + lab + " (" + ref + ").", gravite: "rec" } : null;
      } });
    rule({ id: "p4-r30-100ma-derog-" + sfx, ref, partie: 8, titre: "Terre > 30 Ω : complément ≤ 100 mA non exigé", scope: "circuit", kind: "auto", gravite: "rec", regimes: R("rec"), derogation: ref,
      check(c, ctx) {
        if (c.usage === "tableau" || c.alimenteTableau) return null;
        const Rt = terreR(ctx); if (Rt === null || Rt <= 30) return null;
        const ps = pts(ctx, c);
        if (c.usage === "prises" || c.usage === "eclairage" || c.usage === "mixte" || ps.some(p => { const k = cls(p); return k.prise || k.lampe || k.menager || inSdb(ctx, p); })) return null;
        const di = diffInfo(ctx, c.id);
        if (di.min !== null && di.min <= 100) return null;
        return { msg: "Terre de " + Rt + " Ω : le " + lettre(c) + " n'est pas sous un différentiel ≤ 100 mA ; complément non exigé pour une partie " + lab + " (" + ref + ").", gravite: "rec" };
      } });
  }
  for (const [sfx, reg, ref] of [["ancien", "ancien", "8.2.1 §5"], ["ancienrgie", "ancienRGIE", "8.2.2 §5"]]) {
    rule({ id: "p5-dedie-manquant-derog-" + sfx, ref, partie: 8, titre: "Appareils déclarés sans circuit dédié (tolérés)", scope: "tableau", kind: "auto", gravite: "rec", regimes: { ancien: ANC, ancienRGIE: ARG }[reg]("rec"), derogation: ref,
      check(t, ctx) {
        if (t.alimentePar || (ctx.inst.tableaux || []).find(x => !x.alimentePar) !== t) return null;
        const DED = ["lave-linge", "lave-vaisselle", "seche-linge", "cuisson", "four", "chauffage"];
        const want = ((ctx.R || {}).consommateurs || []).filter(x => DED.includes(x)); if (!want.length) return null;
        const have = new Set();
        for (const c of ctx.inst.circuits || []) {
          if (c.dedie) have.add(N(c.dedie));
          const ps = pts(ctx, c); if (ps.length === 1) DED.forEach(k => { if (txt(ps[0]).includes(k)) have.add(k); });
        }
        const miss = want.filter(x => !have.has(x));
        return miss.length ? { msg: "Pas de circuit dédié pour : " + miss.join(", ") + " — circuit non dédié toléré pour une partie existante (" + ref + ").", gravite: "rec" } : null;
      } });
  }
  // Schéma simplifié (8.2.1 §7) : le contenu minimal est contrôlé par p3-unif-pose-derog-ancien ; responsable, lettres et numéros d'ordre ne sont plus exigés.
  rule({ id: "p3-schema-responsable-derog-ancien", ref: "8.2.1 §7", partie: 8, titre: "Schéma simplifié : responsable des travaux non exigé", scope: "tableau", kind: "auto", gravite: "rec", regimes: ANC("rec"), derogation: "8.2.1 §7",
    check(t, ctx) {
      if (t.alimentePar || (ctx.inst.tableaux || []).find(x => !x.alimentePar) !== t) return null;
      return String((ctx.inst.cartouche || {}).auteur || "").trim() ? null : { msg: "Responsable de l'exécution des travaux absent du cartouche : non exigé sur le schéma simplifié d'une partie ancienne (8.2.1 §7).", gravite: "rec" };
    } });
  rule({ id: "p3-circuit-lettre-derog-ancien", ref: "8.2.1 §7", partie: 8, titre: "Schéma simplifié : départs identifiables sans ambiguïté", scope: "circuit", kind: "auto", gravite: "av", regimes: ANC("av"), derogation: "8.2.1 §7",
    check(c, ctx) {
      const l = String(c.lettre || "");
      if (l && (ctx.inst.circuits || []).filter(x => x.lettre === l).length > 1) return { msg: "Lettre " + l + " attribuée à plusieurs départs : le schéma simplifié doit permettre d'identifier chaque départ (type et section, 8.2.1 §7).", gravite: "av", fix: "Attribuer une lettre distincte." };
      if (!/^[A-Z]{1,2}$/.test(l)) return { msg: "Départ sans lettre majuscule : repérage non exigé sur le schéma simplifié d'une partie ancienne (8.2.1 §7).", gravite: "rec" };
      return null;
    } });
  rule({ id: "p3-point-ordre-derog-ancien", ref: "8.2.1 §7", partie: 8, titre: "Schéma simplifié : numéros d'ordre des points non exigés", scope: "circuit", kind: "auto", gravite: "rec", regimes: ANC("rec"), derogation: "8.2.1 §7",
    check(c, ctx) {
      const ps = pts(ctx, c); if (!ps.length) return null;
      const o = ps.map(p => num(p.ordre));
      return o.some(x => x === null || x < 1) || new Set(o).size !== o.length ? { msg: "Le " + lettre(c) + " : numérotation des points incomplète, non exigée pour une partie ancienne (plan de position sans repérage, 8.2.1 §7).", gravite: "rec" } : null;
    } });

  // ── Fonctions partagées par les variantes dérogatoires ──
  function isIsg(ctx, d) {
    if (!(d.kind === "sectionneur" || d.kind === "interrupteur")) return false;
    const t = ctx.ix.tab(d.tableau);
    if (t && t.alimentePar) return false;
    return ctx.ix.upstream(d.id).every(u => u.kind === "branchement" || u.kind === "compteur" || u.kind === "fusible" && !u.tableau);
  }
  function dedieCheck(c, ctx, ref) {
    const ps = pts(ctx, c);
    if (ps.length < 2) return null;
    const dd = ps.filter(p => cls(p).dedie || num(p.puissanceW) >= 2600);
    if (!dd.length) return null;
    return { msg: "Le " + lettre(c) + " partage " + dd.map(p => p.nom || p.kind).join(", ") + " avec d'autres points : circuit dédié normalement requis (5.2.1.2), toléré pour une partie existante (" + ref + ").", gravite: "rec" };
  }
  function prisesNombre(c, ctx, ref) {
    const n = prisesCount(ctx, c);
    if (n <= 8) return null;
    const d = ctx.ix.protOfCircuit(c.id), In = d ? num(d.In) : null;
    const pFix = pts(ctx, c).filter(p => !cls(p).prise).reduce((s, p) => s + (num(p.puissanceW) || 0) * qty(p), 0);
    if (In === null) return { msg: "Le " + lettre(c) + " compte " + n + " socles (> 8) : toléré si la puissance des appareils fixes raccordés ne dépasse pas la puissance admissible de la canalisation — calibre à renseigner (" + ref + ").", gravite: "av" };
    const pAdm = (num(d.poles) >= 3 ? Math.sqrt(3) * 400 : 230) * In;
    if (pFix > pAdm) return { msg: "Le " + lettre(c) + " compte " + n + " socles et " + Math.round(pFix) + " W d'appareils fixes > " + Math.round(pAdm) + " W admissibles : dérogation " + ref + " non applicable (max. 8 socles, 5.3.5.2 b).", fix: "Scinder le circuit." };
    return { msg: "Le " + lettre(c) + " compte " + n + " socles (> 8) : toléré, appareils fixes " + Math.round(pFix) + " W ≤ " + Math.round(pAdm) + " W (" + ref + ").", gravite: "rec" };
  }
  function schemaMinimal(t, ctx, ref) {
    const out = [], inst = ctx.inst, ix = ctx.ix;
    const principal = !t.alimentePar && (inst.tableaux || []).find(x => !x.alimentePar) === t;
    if (principal) {
      if (!String(inst.adresse || "").trim()) out.push({ msg: "Schéma simplifié : l'adresse de l'installation doit figurer (" + ref + ").", sub: "adresse" });
      if (!(ctx.R || {}).reseau) out.push({ msg: "Schéma simplifié : la tension nominale de l'installation doit figurer (" + ref + ").", sub: "tension" });
      if (num((ctx.R || {}).sectionEntree) === null) out.push({ msg: "Schéma simplifié : section du câble d'entrée dans le tableau principal à indiquer — question « Section du câble d'alimentation du tableau principal » du raccordement (" + ref + ").", sub: "entree", gravite: "av" });
    }
    const devs = ix.devicesOfTab(t.id);
    const circs = (inst.circuits || []).filter(c => devs.some(d => d.id === c.device));
    const sansCable = circs.filter(c => !c.cable || !c.cable.type || num(c.cable.section) === null);
    if (sansCable.length) out.push({ msg: "Schéma simplifié : type et section de chaque départ requis — manquant pour " + sansCable.map(c => c.lettre).join(", ") + " (" + ref + ").", sub: "departs", gravite: "av" });
    const dd = devs.filter(d => isDiff(d) && (num(d.idn) === null || num(d.In) === null));
    if (dd.length) out.push({ msg: "Schéma simplifié : caractéristiques des différentiels (IΔn, In) à indiquer pour " + dd.map(rep).join(", ") + " (" + ref + ").", sub: "ddr", gravite: "av" });
    const pp = devs.filter(d => (d.kind === "disj" || d.kind === "fusible" || d.kind === "disjdiff") && num(d.In) === null);
    if (pp.length) out.push({ msg: "Schéma simplifié : calibre des protections à indiquer pour " + pp.map(rep).join(", ") + " (" + ref + ").", sub: "prot", gravite: "av" });
    return out.length ? out : null;
  }
  function ddrHs(c, ctx, ref) {
    if (c.usage === "tableau" || c.alimenteTableau) return null;
    const ps = pts(ctx, c);
    // Point 4 (lavage) non dérogé : déjà contrôlé par p4-ddr30-sdb-lavage s'il existe.
    const menager = absent("p4-ddr30-sdb-lavage") && (ps.some(p => cls(p).menager) || /lave-?linge|seche-?linge|lave-?vaisselle/.test(N(c.dedie)));
    const pe = c.usage === "prises" || c.usage === "eclairage" || c.usage === "mixte" || ps.some(p => cls(p).prise || cls(p).lampe);
    if (!menager && !pe) return null;
    const di = diffInfo(ctx, c.id);
    if (di.hs.length) return null;
    if (menager) return di.unknown ? { msg: "Le " + lettre(c) + " (lave-linge / sèche-linge / lave-vaisselle) : sensibilité du différentiel amont à renseigner (≤ 30 mA requis, non dérogé par " + ref + ").", gravite: "av" }
      : { msg: "Le " + lettre(c) + " alimente un lave-linge, sèche-linge ou lave-vaisselle sans différentiel ≤ 30 mA : la dérogation " + ref + " ne vise que les socles et l'éclairage (4.2.4.3 b, points 1 et 2).", fix: "Raccorder ce circuit en aval d'un différentiel 30 mA." };
    return { msg: "Le " + lettre(c) + " (socles / éclairage) n'est pas sous un différentiel 30 mA : toléré pour une partie existante (" + ref + ") ; il reste protégé par le différentiel général ≤ 300 mA.", gravite: "rec" };
  }
  function ddr8(d, ctx, ref) {
    if (!isDiff(d) || num(d.idn) === null || num(d.idn) > 30) return null;
    const n = ctx.ix.circuitsUnder(d.id).filter(c => c.usage !== "tableau" && !c.alimenteTableau).length;
    if (n <= 8) return null;
    return { msg: "Le différentiel " + rep(d) + " protège " + n + " circuits terminaux (> 8) : toléré pour une partie existante (" + ref + ").", gravite: "rec" };
  }
  function ddrR30(d, ctx, ref) {
    if (!isDiff(d) || num(d.idn) === null || num(d.idn) > 30) return null;
    const Rt = terreR(ctx);
    if (Rt === null || Rt <= 30) return null;
    const circs = ctx.ix.circuitsUnder(d.id);
    const n = circs.reduce((s, c) => s + prisesCount(ctx, c), 0);
    if (n <= 16) return null;
    return { msg: "Terre de " + Rt + " Ω (> 30 Ω) : le différentiel " + rep(d) + " reprend " + n + " socles ; la dérogation " + ref + " admet un 30 mA pour l'ensemble de l'éclairage et un 30 mA par circuit ou groupe de 16 socles au plus.", gravite: "av", fix: "Répartir les socles sur plusieurs différentiels 30 mA." };
  }

  // ════════════════════════ PARTIE 9 — PERSONNES ════════════════════════
  rule({ id: "p9-dossier-exemplaires", ref: "9.1.2", partie: 9, titre: "Dossier de l'installation en deux exemplaires", scope: "installation", kind: "info", gravite: "rec",
    texte: "Le propriétaire détient le dossier en deux exemplaires : schémas unifilaires, plans de position, rapports de contrôle de conformité et de visite, documents du matériel, mêmes documents pour toute modification importante et descriptions succinctes des modifications non importantes." });
  rule({ id: "p9-entretien", ref: "9.1.2", partie: 9, titre: "Entretien et respect permanent du Livre 1", scope: "installation", kind: "info", gravite: "rec",
    texte: "Le propriétaire assure ou fait assurer l'entretien de l'installation et prend toutes mesures pour que le Livre 1 soit observé en tout temps." });
  rule({ id: "p9-transmission", ref: "9.1.2", partie: 9, titre: "Transmission du dossier (acheteur, locataire)", scope: "installation", kind: "info", gravite: "rec",
    texte: "Transmettre le dossier au nouveau propriétaire ; mettre une copie à disposition du locataire éventuel." });
  rule({ id: "p9-accident", ref: "9.1.2", partie: 9, titre: "Déclaration d'accident", scope: "installation", kind: "info", gravite: "rec",
    texte: "Tout accident survenu aux personnes et dû, directement ou indirectement, à l'installation électrique est signalé immédiatement au fonctionnaire du SPF Économie (Énergie) chargé de la surveillance." });
  rule({ id: "p9-infractions-ancienne", ref: "9.1.4", partie: 9, titre: "Infractions à la visite d'une ancienne installation", scope: "installation", kind: "info", gravite: "rec",
    texte: "Les règles de 9.1.3.2 (travaux sans retard, vérification par le même organisme, information du SPF après un an) s'appliquent aux infractions constatées lors des visites 8.4.1, 8.4.3 et de la nouvelle visite après vente (8.4.2)." });
  rule({ id: "p9-souterrain", ref: "9.1.5", partie: 9, titre: "Localisation des canalisations souterraines", scope: "installation", kind: "visuel", gravite: "nc", applies: hasExt,
    consigne: "Le propriétaire d'une canalisation souterraine tient à disposition ses plans (ou les indications pour la localiser) et les fournit dans les 7 jours ouvrables à quiconque doit travailler à proximité (9.1.5)." });
  rule({ id: "p9-panneaux", ref: "9.4.1", partie: 9, titre: "Panneaux d'avertissement si matériel non protégé contre les contacts directs", scope: "installation", kind: "visuel", gravite: "nc", applies: () => true,
    consigne: "Tout matériel BT/TBT non complètement protégé contre les contacts directs est signalé par un panneau d'avertissement (triangle jaune, éclair noir) (9.4.1) ; panneau d'interdiction là où l'approche est dangereuse sans que cela soit apparent (9.4.2)." });
  rule({ id: "p9-interdictions", ref: "9.5", partie: 9, titre: "Interdictions", scope: "installation", kind: "info", gravite: "rec",
    texte: "Interdit de supprimer, altérer ou détruire la protection contre les contacts directs ou indirects ou tout système de protection, et de toucher sans nécessité des parties actives sous tension (sauf TBTS dans les limites de 4.2.2.2)." });
  rule({ id: "p9-travaux", ref: "9.3.4.2", partie: 9, titre: "Travaux hors tension : procédure", scope: "installation", kind: "info", gravite: "rec",
    texte: "Préparer, séparer, se prémunir contre la réalimentation, vérifier l'absence de tension, mettre à la terre et en court-circuit si nécessaire, baliser, mettre à disposition ; remise sous tension seulement après retrait des mesures (9.3.4.2)." });

  // Rappels de sécurité pour l'assistant (tirés de 9.3 et 9.5)
  Elec.rappelsSecurite = [
    { ref: "9.3.2.1", texte: "Tout travail est précédé d'une estimation des risques ; il est remédié sans délai aux défauts présentant un danger immédiat." },
    { ref: "9.3.4.1", texte: "Les travaux sont effectués en principe hors tension ; le travail sous tension n'est admis que si l'installation le permet, avec une méthode adéquate et si le service l'impose." },
    { ref: "9.3.4.3", texte: "Seules des personnes ayant suivi une formation spécifique, évaluées positivement, peuvent travailler sous tension." },
    { ref: "9.3.4.2", texte: "Hors tension : préparer, séparer, se prémunir contre la réalimentation, vérifier l'absence de tension, mettre à la terre et en court-circuit si nécessaire, baliser, puis seulement commencer." },
    { ref: "9.3.4.2", texte: "Séparer la partie concernée de toutes les sources d'énergie (réseau, mais aussi par exemple onduleur PV, batterie ou groupe)." },
    { ref: "9.3.4.2", texte: "Verrouiller de préférence l'organe de coupure contre tout réenclenchement et placer un panneau d'interdiction de manœuvre." },
    { ref: "9.3.4.2", texte: "Vérifier l'absence de tension sur tous les conducteurs actifs, aussi près que possible de la zone de travail." },
    { ref: "9.3.3.1", texte: "Contrôler le bon fonctionnement de l'appareil de mesure avant (et si nécessaire après) son utilisation." },
    { ref: "9.3.3.2", texte: "L'appareil portatif de vérification de présence ou d'absence de tension doit avoir un isolement approprié à la tension du réseau." },
    { ref: "9.3.3.1", texte: "Pour un essai avec une source extérieure (mesure d'isolement…), séparer l'installation de toute source normale et empêcher toute réalimentation." },
    { ref: "9.3.4.2", texte: "Des parties encore chargées (condensateurs) sont déchargées avant intervention." },
    { ref: "9.3.4.2", texte: "Remise sous tension seulement après départ des personnes non indispensables, retrait des outils et des mesures de sécurité, et confirmation que l'installation peut être réalimentée sans danger." },
    { ref: "9.3.2.3", texte: "L'autorisation de commencer ou de remettre sous tension ne se donne jamais par un signal automatique ni par entente sur un délai convenu." },
    { ref: "9.3.4.1", texte: "Travaux extérieurs : les arrêter en cas d'éclairs, de tonnerre ou d'orage ; ne pas travailler si la visibilité est mauvaise." },
    { ref: "9.3.5.4", texte: "Remplacer fusibles, lampes et starters normalement hors tension." },
    { ref: "9.3.5.5", texte: "En cas d'interruption du travail, empêcher l'accès aux pièces sous tension et toute manœuvre non autorisée." },
    { ref: "9.3.6.1", texte: "Aucun terrassement près d'un câble souterrain sans consultation préalable et localisation du câble ; pas d'engin mécanique à moins de 50 cm sans accord du gestionnaire." },
    { ref: "9.5", texte: "Interdit de supprimer ou d'altérer une protection contre les chocs électriques ou tout système de protection, et de toucher sans nécessité des parties actives sous tension." }
  ];

  // ════════════════════════ Données pour le rapport ════════════════════════
  Elec.prochaineVisite = inst => {
    const pv = (inst && inst.pv) || {}, base = pv.date || "";
    const anc = regimeIn(inst, "ancien"), arg = regimeIn(inst, "ancienRGIE");
    if (base && nonConforme(pv.resultat)) return { annees: 1, date: pv.prochaineVisite || addYears(base, 1), motif: "Infractions constatées : nouvelle visite par le même organisme agréé au terme du délai d'un an", ref: "6.5.7.2 b.7 d" };
    if (pv.prochaineVisite) return { annees: base ? Math.round((Date.parse(pv.prochaineVisite) - Date.parse(base)) / 31557600000) : null, date: pv.prochaineVisite, motif: "Date limite indiquée dans le dernier rapport de l'organisme agréé", ref: arg && !base ? "8.1.2" : "6.4.6.4 b.6" };
    if (base) return { annees: 25, date: addYears(base, 25), motif: "Installation domestique : visite de contrôle au moins tous les 25 ans", ref: "6.5.2" };
    if (anc) return { annees: null, date: "", motif: "Partie d'avant le 1/10/1981 sans rapport enregistré : visite de contrôle obligatoire lors de la vente (8.4.2) ou avant tout renforcement de la puissance de raccordement (8.4.1)", ref: "8.4" };
    if (arg) return { annees: null, date: "", motif: "Installation ancien RGIE : première visite Livre 1 dans le délai prescrit par le dernier rapport ancien RGIE (date à reprendre du rapport)", ref: "8.1.2" };
    return { annees: 0, date: "", motif: "Aucun rapport enregistré : contrôle de conformité avant mise en usage requis, puis visite tous les 25 ans", ref: "6.4.1" };
  };

  Elec.documentsControle = inst => {
    const pos = ((inst.vues || {}).position || {}).pos || {}, pv = inst.pv || {}, R = inst.raccord || {};
    const ctx = { inst, R }, out = [];
    const add = (ref, texte, present, note) => out.push({ ref, texte, present, note: note || "" });
    add("9.1.2", "Schéma(s) unifilaire(s)", (inst.circuits || []).length > 0, regimeIn(inst, "ancien") ? "Schéma simplifié admis pour les parties anciennes (8.2.1 §7)" : "");
    add("9.1.2", "Plan(s) de position", Object.keys(pos).length > 0);
    add("9.1.2", "Rapport(s) de contrôle de conformité (6.4)", !!(pv.blob || pv.date) || null, regimeIn(inst, "ancien") || regimeIn(inst, "ancienRGIE") ? "Absence tolérée pour les parties existantes (8.2.1 §9 / 8.2.2 §9)" : "");
    add("9.1.2", "Rapport(s) de visite de contrôle (6.5), le cas échéant", pv.date ? true : null);
    add("9.1.2", "Documents de sécurité du matériel (déclarations, notices), le cas échéant", null);
    if (R.travaux === "extension" || R.travaux === "modification") add("9.1.2", "Documents de la modification importante ou description succincte (datée et signée) de la modification non importante", null);
    if (hasPv(ctx)) add("7.112.2", "PV : notices d'utilisation, consignes de sécurité, références et caractéristiques du matériel", null);
    add("6.4.6.4", "Identification : propriétaire, code EAN, responsable des travaux, GRD (" + (R.grd || "?") + "), adresse et type de locaux", !!(inst.adresse && R.grd));
    return out;
  };

  Elec.donneesRapport = inst => {
    const R = inst.raccord || {}, ix = Elec.idx(inst), ctx = { inst, ix, R, regime: o => Elec.regimeOf(inst, o), answer: q => (inst.reponses || {})[q] };
    const isg = inst.devices.find(d => isIsg(ctx, d));
    const terminaux = inst.circuits.filter(c => c.usage !== "tableau" && !c.alimenteTableau).length;
    const pv = ((R.production || {}).pv) || {};
    const rows = [
      ["Tension nominale et nature du courant", R.reseau ? R.reseau.replace("1N230", "1N~ 230 V").replace("2x230", "2~ 230 V").replace("3x230", "3~ 230 V").replace("3N400", "3N~ 400 V") : "", "6.4.6.4 b.2"],
      ["Section du câble d'entrée dans le tableau principal", num(R.sectionEntree) !== null ? R.sectionEntree + " mm²" : "", "6.4.6.4 b.2"],
      ["Valeur nominale de la protection du branchement", num(R.calibre) !== null ? R.calibre + " A" : "", "6.4.6.4 b.2"],
      ["Interrupteur-sectionneur général", isg ? [isg.repere, isg.label, isg.In ? isg.In + " A" : ""].filter(Boolean).join(" ") : "", "6.4.6.4 b.2"],
      ["Type de prise de terre", (R.terre || {}).type || "", "6.4.6.4 b.3"],
      ["Résistance de dispersion de la prise de terre", terreR(ctx) !== null ? terreR(ctx) + " Ω" : "", "6.4.6.4 b.4"],
      ["Nombre de tableaux de répartition et de manœuvre", String(inst.tableaux.length), "6.4.6.4 b.3"],
      ["Nombre de circuits terminaux", String(terminaux), "6.4.6.4 b.3"]
    ];
    if (hasPv(ctx)) {
      rows.push(["PV : puissance des modules", num(pv.kwc) !== null ? pv.kwc + " kWc" : "", "7.112.4"]);
      inst.devices.filter(d => d.kind === "onduleur").forEach(d => rows.push(["PV : onduleur " + rep(d), [d.marque, d.ref, num(pv.onduleurKva) !== null ? pv.onduleurKva + " kVA" : ""].filter(Boolean).join(" · "), "7.112.4"]));
    }
    const v = Elec.prochaineVisite(inst);
    rows.push(["Prochaine visite de contrôle", v.date ? dateFr(v.date) : v.motif, v.ref]);
    return rows;
  };

  // ════════════════════════ Matrice de couverture (parties 6 à 9) ════════════════════════
  const ARTICLES = [
    ["6.1", "Introduction"],
    ["6.2", "Domaine d'application"],
    ["6.3.1", "Objet de l'agrément"],
    ["6.3.2", "Définitions"],
    ["6.3.3", "Conditions d'agrément"],
    ["6.3.3.1", "Conditions générales"],
    ["6.3.3.2", "Cas particulier"],
    ["6.3.4", "Procédure d'agrément"],
    ["6.3.5", "Renouvellement de l'agrément"],
    ["6.3.6", "Déclaration d’habilitation d'agents-visiteurs"],
    ["6.3.7", "Critères de fonctionnement"],
    ["6.3.8", "Commission d'Avis et de Surveillance"],
    ["6.3.9", "Surveillance et sanctions"],
    ["6.3.10", "Installations électriques des services publiques"],
    ["6.4.1", "Généralités"],
    ["6.4.2", "Contrôles administratifs"],
    ["6.4.3", "Contrôles visuels"],
    ["6.4.4", "Contrôles par essais"],
    ["6.4.5", "Contrôles par mesures"],
    ["6.4.5.1", "Mesures d'isolement"],
    ["6.4.5.2", "Mesures de la résistance de dispersion des prises de terre"],
    ["6.4.6", "Rapports"],
    ["6.4.6.1", "Généralités"],
    ["6.4.6.2", "Dispositions spécifiques concernant les rapports d’une nouvelle installation électrique"],
    ["6.4.6.3", "Dispositions spécifiques concernant les rapports des installations dans"],
    ["6.4.6.4", "Contenu du rapport de contrôle de conformité concernant les installations domestiques"],
    ["6.4.6.5", "Contenu du rapport de contrôle de conformité concernant les installations non-domestiques"],
    ["6.4.7", "Cas spécifiques de contrôle de conformité avant mise en usage"],
    ["6.4.7.1", "Machines et appareils électriques"],
    ["6.4.7.2", "Installation transportable, mobile ou temporaire"],
    ["6.4.7.3", "Modification ou extension"],
    ["6.5.1", "Généralités"],
    ["6.5.2", "Périodicité des visites de contrôle"],
    ["6.5.3", "Contrôles administratifs"],
    ["6.5.4", "Contrôles visuels"],
    ["6.5.5", "Contrôles par essais"],
    ["6.5.6", "Contrôles par mesures"],
    ["6.5.7", "Rapports"],
    ["6.5.7.1", "Généralités"],
    ["6.5.7.2", "Contenu du rapport de visite de contrôle concernant les installations domestiques"],
    ["6.5.7.3", "Contenu du rapport de visite de contrôle concernant les installations non-domestiques"],
    ["6.5.8", "Dispositions dérogatoires pour les installations électriques réalisées à partir du 1er juin 2020"],
    ["6.5.8.1", "Parties existantes des installations domestiques réalisées à partir du 1er juin 2020"],
    ["6.5.8.2", "Parties existantes des installations non-domestiques réalisées à partir du 1er juin 2020"],
    ["7.1.1", "Domaine d'application"],
    ["7.1.1.1", "Généralité"],
    ["7.1.1.2", "Dispositions transitoires"],
    ["7.1.2", "Termes et définitions"],
    ["7.1.3", "Détermination des caractéristiques générales"],
    ["7.1.3.1", "Généralité"],
    ["7.1.3.2", "Définitions des volumes"],
    ["7.1.3.3", "Dimensions des volumes et du lieu − Vue en plan"],
    ["7.1.3.4", "Dimensions des volumes − Vue en élévation"],
    ["7.1.4", "Protection contre les chocs électriques"],
    ["7.1.4.1", "Protection contre les chocs électriques par contact direct"],
    ["7.1.4.2", "Protection contre les chocs électriques par contact indirect sans coupure automatique de l’alimentation"],
    ["7.1.4.3", "Protection contre les chocs électriques par contact indirect avec coupure automatique de l’alimentation"],
    ["7.1.4.4", "Liaison équipotentielle supplémentaire"],
    ["7.1.4.5", "Eléments de chauffage électriques incorporés dans les parois fixes"],
    ["7.1.5", "Choix et utilisation du matériel électrique"],
    ["7.1.5.1", "Prescriptions communes- influences externes"],
    ["7.1.5.2", "Matériel électrique"],
    ["7.2.1", "Domaine d'application"],
    ["7.2.2", "Détermination des caractéristiques générales − Classification des volumes"],
    ["7.2.3", "Protection contre les chocs électriques"],
    ["7.2.3.1", "Protection contre les chocs électriques par contact indirect par l'utilisation de la très basse tension de sécurité"],
    ["7.2.3.2", "Protection contre les chocs électriques par contact direct − Degré de protection du matériel électrique"],
    ["7.2.3.3", "Séparation de sécurité des circuits"],
    ["7.2.3.4", "Liaison équipotentielle supplémentaire"],
    ["7.2.4", "Choix et mise en œuvre des matériels électriques"],
    ["7.2.4.1", "Influences externes"],
    ["7.2.4.2", "Canalisations électriques"],
    ["7.2.4.3", "Matériel électrique"],
    ["7.3.1", "Domaine d'application"],
    ["7.3.2", "Détermination des caractéristiques générales"],
    ["7.3.2.1", "Volumes"],
    ["7.3.2.2", "Influences externes"],
    ["7.3.3", "Protection contre les chocs électriques"],
    ["7.3.4", "Choix et mise en œuvre des matériels électriques"],
    ["7.3.4.1", "Degré de protection du matériel électrique"],
    ["7.3.4.2", "Canalisations électriques"],
    ["7.3.4.3", "Matériel électrique"],
    ["7.4.1", "Domaine d'application"],
    ["7.4.2", "Protection contre les chocs électriques"],
    ["7.4.2.1", "Protection contre les chocs électriques par contact indirect par coupure automatique de l'alimentation"],
    ["7.4.2.2", "Protection contre les chocs électriques par contact indirect par la très basse tension de sécurité"],
    ["7.4.3", "Choix et mise en œuvre des matériels électriques"],
    ["7.4.3.1", "Conditions d'influences externes"],
    ["7.4.3.2", "Canalisations électriques"],
    ["7.4.3.3", "Matériel électrique"],
    ["7.6.1", "Domaine d'application"],
    ["7.6.2", "Termes et définitions"],
    ["7.6.3", "Protection contre les chocs électriques"],
    ["7.6.4", "Choix et mise en œuvre des matériels électriques"],
    ["7.6.4.1", "Influences externes"],
    ["7.6.4.2", "Canalisations électriques"],
    ["7.8.1", "Domaine d'application"],
    ["7.8.2", "Point de raccordement"],
    ["7.8.3", "Protection contre les chocs électriques"],
    ["7.8.4", "Choix et mise en œuvre des matériels électriques"],
    ["7.8.4.1", "Influences externes"],
    ["7.8.4.2", "Matériel électrique"],
    ["7.9.1", "Domaine d'application"],
    ["7.9.2", "Protection contre les chocs électriques"],
    ["7.9.3", "Choix et mise en œuvre des matériels électriques"],
    ["7.9.3.1", "Influences externes"],
    ["7.9.3.2", "Matériel électrique"],
    ["7.11.1", "Domaine d'application"],
    ["7.11.2", "Protection contre les chocs électriques"],
    ["7.22.1", "Domaine d'application"],
    ["7.22.2", "Termes et définitions"],
    ["7.22.3", "Détermination des caractéristiques générales – Division des installations"],
    ["7.22.4", "Mesures de protection"],
    ["7.22.4.1", "Protection contre les chocs électriques par contact indirect"],
    ["7.22.4.2", "Protection contre les surintensités"],
    ["7.22.5", "Choix et mise en œuvre des matériels électriques"],
    ["7.22.5.1", "Influences externes"],
    ["7.22.5.2", "Coupure électrique d’urgence"],
    ["7.22.5.3", "Point de connexion"],
    ["7.22.5.4", "Unités de production décentralisées basse tension"],
    ["7.22.5.5", "Lieu des bornes de charge et de leurs places de stationnement attenantes"],
    ["7.100.1", "Domaine d'application"],
    ["7.100.2", "Détermination des caractéristiques générales − Classification des volumes"],
    ["7.100.3", "Protection contre les chocs électriques"],
    ["7.100.3.1", "Protection contre les chocs électriques par contact indirect par l'utilisation de la très basse tension de sécurité"],
    ["7.100.3.2", "Protection contre les chocs électriques par contact direct − Degré de protection du matériel électrique"],
    ["7.100.3.3", "Séparation de sécurité des circuits"],
    ["7.100.3.4", "Liaison équipotentielle supplémentaire"],
    ["7.100.4", "Choix et mise en œuvre des matériels électriques"],
    ["7.100.4.1", "Canalisations électriques"],
    ["7.100.4.2", "Matériel électrique"],
    ["7.101.1", "Domaine d'application"],
    ["7.101.2", "Protection contre les chocs électriques"],
    ["7.102.1", "Domaine d'application"],
    ["7.102.2", "Termes et définitions"],
    ["7.102.3", "Mesures générales de prévention"],
    ["7.102.4", "Classification des emplacements dangereux"],
    ["7.102.5", "Détermination des zones"],
    ["7.102.6", "Documents"],
    ["7.102.7", "Choix et utilisation des machines et appareils électriques et"],
    ["7.102.8", "Installation du matériel électrique"],
    ["7.102.8.1", "Généralités"],
    ["7.102.8.2", "Installation et entretien des machines et appareils électriques"],
    ["7.102.8.3", "Réparation des machines et appareils électriques"],
    ["7.102.8.4", "Installation des canalisations électriques"],
    ["7.102.8.5", "Appareils de protection contre les courants de défauts"],
    ["7.102.8.6", "Coupure électrique d'urgence"],
    ["7.102.9", "Protection contre les augmentations de température et la formation d'étincelles"],
    ["7.102.9.1", "Généralités"],
    ["7.102.9.2", "Courants de fuite ou de défaut"],
    ["7.102.9.3", "Egalisation des potentiels"],
    ["7.102.9.4", "Contact galvanique"],
    ["7.102.9.5", "Décharges électrostatiques"],
    ["7.102.9.6", "Protection cathodique"],
    ["7.102.10", "Exceptions par rapport au choix du matériel"],
    ["7.103.1", "Domaine d'application"],
    ["7.103.2", "Termes et définitions"],
    ["7.103.3", "Protection contre les chocs électriques"],
    ["7.103.3.1", "Généralités"],
    ["7.103.3.2", "Prescriptions particulières applicables aux ensembles de production de courant continu dont la tension nominale est inférieure ou égale à 60 V"],
    ["7.103.3.3", "Prescriptions particulières applicables aux ensembles de production de courant continu dont la tension nominale est supérieure à 60 V et inférieure ou égale à 120 V"],
    ["7.103.3.4", "Prescriptions particulières applicables aux ensembles de production de courant continu dont la tension nominale est supérieure à 120 V et inférieure ou égale à 750 V"],
    ["7.103.3.5", "Prescriptions particulières applicables aux ensembles de production de courant continu dont la tension nominale est supérieure à 750 V"],
    ["7.103.3.6", "Prescriptions complémentaires"],
    ["7.103.4", "Protection contre les risques d'explosion"],
    ["7.103.4.1", "Généralités"],
    ["7.103.4.2", "Lieux réservés aux batteries d'accumulateurs fixes"],
    ["7.103.4.3", "Prescriptions applicables aux armoires, coffres ou enceintes similaires de groupement de batteries d'accumulateurs"],
    ["7.112.1", "Domaine d'application"],
    ["7.112.2", "Mesures spécifiques"],
    ["7.112.3", "Essais et mesures"],
    ["7.112.4", "Rapports"],
    ["8.1.1", "Définitions"],
    ["8.1.2", "Installations électriques existantes contrôlées sur base de l’ancien RGIE"],
    ["8.2.1", "Parties existantes des anciennes installations électriques domestiques"],
    ["8.2.2", "Parties existantes des installations électriques domestiques ancien RGIE"],
    ["8.3.1", "Anciennes installations électriques non-domestiques"],
    ["8.3.1.1", "Installations électriques dans des lieux où ne sont pas occupées des personnes visées par l’article 2 de la loi sur le bien-être au travail du 4/08/1996"],
    ["8.3.1.2", "Installations électriques dans des lieux où sont occupées des personnes visées par l’article 2 de la loi sur le bien-être au travail du 4/08/1996"],
    ["8.3.2", "Installations électriques non-domestiques ancien RGIE"],
    ["8.3.2.1", "Généralités"],
    ["8.3.2.2", "Dispositions dérogatoires"],
    ["8.4.1", "Visite de contrôle d’une ancienne installation électrique domestique d’une unité d’habitation avant tout renforcement de la puissance de raccordement"],
    ["8.4.2", "Visite de contrôle d’une ancienne installation électrique domestique d’une unité d’habitation lors de la vente"],
    ["8.4.2.1", "Domaine d’application"],
    ["8.4.2.2", "Modalités de la visite de contrôle"],
    ["8.4.2.3", "Rapport, infractions et visite de contrôle ultérieure"],
    ["8.4.3", "Visite de contrôle d’une ancienne installation électrique domestique ne répondant pas aux critères des sections 8.4.1. et 8.4.2."],
    ["8.4.4", "Visite de contrôle d’une ancienne installation électrique non-domestique dans des lieux où ne sont pas occupées des personnes visées par l’article 2 de la loi sur le bien-être au travail"],
    ["9.1.1", "Devoirs du propriétaire, du gestionnaire ou exploitant dans les installations non-domestiques"],
    ["9.1.2", "Devoirs du propriétaire, gestionnaire ou exploitant dans les installations domestiques"],
    ["9.1.3", "Installations en infraction lors du contrôle de conformité ou de la visite de contrôle"],
    ["9.1.3.1", "Contrôle de conformité"],
    ["9.1.3.2", "Visite de contrôle"],
    ["9.1.4", "Installations en infraction lors de la visite de contrôle d'une ancienne installation domestique"],
    ["9.1.5", "Localisation des canalisations électriques souterraines"],
    ["9.1.6", "Document des influences externes"],
    ["9.1.7", "Plans de zonage"],
    ["9.2", "Attribution de la codification BA4/BA5"],
    ["9.3.1", "Domaine d'application"],
    ["9.3.2", "Prescriptions générales"],
    ["9.3.2.1", "Principe de base"],
    ["9.3.2.2", "Personnel"],
    ["9.3.2.3", "Organisation"],
    ["9.3.3", "Travaux d'exploitation"],
    ["9.3.3.1", "Généralités"],
    ["9.3.3.2", "Manœuvre sous courant et manœuvre sous tension"],
    ["9.3.4", "Procédures de travail"],
    ["9.3.4.1", "Préparation"],
    ["9.3.4.2", "Travaux hors tension"],
    ["9.3.4.3", "Travaux sous tension"],
    ["9.3.4.4", "Travaux au voisinage de pièces sous tension"],
    ["9.3.5", "Travaux d'entretien"],
    ["9.3.5.1", "Généralités"],
    ["9.3.5.2", "Personnel"],
    ["9.3.5.3", "Travaux de réparation"],
    ["9.3.5.4", "Travaux de remplacement"],
    ["9.3.5.5", "Interruption temporaire"],
    ["9.3.5.6", "Fin des travaux d'entretien ou de réparation"],
    ["9.3.6", "Précautions particulières"],
    ["9.3.6.1", "Travaux au voisinage de lignes aériennes et de câbles souterrains"],
    ["9.4.1", "Panneaux d'avertissement contre les dangers des installations électriques"],
    ["9.4.2", "Panneaux d'interdiction"],
    ["9.4.3", "Emplacement et dimensions des panneaux de signalisation"],
    ["9.5", "Interdictions"]
  ];
  const NA = new Set(["6.3.1", "6.3.2", "6.3.3", "6.3.3.1", "6.3.3.2", "6.3.4", "6.3.5", "6.3.6", "6.3.7", "6.3.8", "6.3.9", "6.3.10", "6.4.6.3", "6.4.6.5", "6.4.7.1", "6.5.7.3", "6.5.8.2",
    "7.4.3.3", "8.3.1", "8.3.1.1", "8.3.1.2", "8.3.2", "8.3.2.1", "8.3.2.2", "8.4.4", "9.1.1", "9.1.6", "9.1.7", "9.2"]);
  const NA_PREFIX = ["7.6.", "7.8.", "7.9.", "7.11.", "7.101.", "7.102.", "7.103.2", "7.103.3", "7.103.4"];
  const SI = [["7.2.", "piscine"], ["7.3.", "sauna"], ["7.100.", "fontaine"]];
  // Règles d'autres fichiers qui couvrent aussi des articles des parties 6 à 9.
  const EXTRA = { "6.4.5": ["m-isolement", "m-terre"], "6.4.5.1": ["p5-isolement", "m-isolement"], "6.4.5.2": ["m-terre"], "6.4.6.4": ["p5-continuite-pe", "m-continuite", "p5-ddr-essai"],
    "6.5.6": ["m-isolement", "m-terre"], "6.5.5": ["p5-ddr-essai", "m-ddr-essai"], "6.5.7.2": ["p5-ddr-essai", "m-ddr-essai", "p5-continuite-pe", "m-continuite"],
    "7.1.4.3": ["p4-ddr30-sdb-lavage"], "7.1.4.4": ["v-equipot-supp"], "8.2.1": ["v-partie-ancienne", "p8-modif-importante-ddr300"], "6.4.7.3": ["p8-modif-importante-ddr300"] };
  const RANK = { auto: 0, mesure: 1, visuel: 2, info: 3 };
  const refMatch = (ref, a) => { const r = String(ref || ""); return r === a || r.startsWith(a + " "); };
  for (const [a, titre] of ARTICLES) {
    const rs = MINE.filter(r => refMatch(r.ref, a)).concat((EXTRA[a] || []).map(id => (Elec.rules || []).find(r => r.id === id)).filter(Boolean));
    const si = (SI.find(([p]) => a.startsWith(p)) || [])[1];
    let statut;
    if (si || NA.has(a) || NA_PREFIX.some(p => a.startsWith(p))) statut = "na";
    else statut = rs.length ? rs.map(r => r.kind || "auto").sort((x, y) => RANK[x] - RANK[y])[0] : "info";
    Elec.article(a, titre, Number(a.split(".")[0]), statut, rs.map(r => r.id));
    if (si) Elec.coverage[Elec.coverage.length - 1].si = si;
  }
  // Matrice adaptée à l'installation : piscine / sauna / fontaine déclarés → « visuel » au lieu de « na ».
  Elec.coverageInst = inst => {
    const ctx = { inst, R: (inst && inst.raccord) || {} };
    const on = { piscine: hasPiscine(ctx), sauna: hasSauna(ctx), fontaine: hasFontaine(ctx) };
    return Elec.coverage.map(c => (c.si && on[c.si] ? Object.assign({}, c, { statut: "visuel" }) : c));
  };
  Elec.rulesP69 = MINE.map(r => r.id);
})();
