# Module Électricité — contrat d'architecture (à respecter par tous les fichiers de `app/elec/`)

Spécification fonctionnelle : `docs/spec-elec.md` (résumé) — doc complète : https://claude.ai/artifact/PvS65KiYbz4RyXVLgSXis3
Texte officiel : RGIE Livre 1, version 07 (d'application au 1/11/2026), texte brut : `docs/rgie-livre1-v07.txt` (numéros de lignes stables).

## Principes
- Langue de l'interface : français (Belgique). Ton sobre, technique.
- JavaScript vanilla, **sans dépendance npm ni build**. Chaque fichier est un script classique (pas de module ES) chargé dans cet ordre par `index.html` :
  `model.js → symbols.js → rules-engine.js → rules-p1-5.js → rules-p6-9.js → layout.js → editor.js → ui.js → report.js → ai.js`.
- Tout s'enregistre sous l'objet global `window.Elec` (créé par `model.js`). Aucune autre variable globale.
- Le module doit fonctionner à la fois dans l'artefact Claude (prototype) et en prod Cloudflare : il n'utilise **que** les helpers hôtes listés ci-dessous et `S.db`, `S.assets`, `S.sample`, `S.downloads`.
- Une seule installation (une adresse, un raccordement), plusieurs tableaux. Document unique en base : `elec/installation`. Révisions figées : `elecrev/<id>`.
- Pas de `localStorage`. Pas d'`alert/confirm/prompt` natifs (utiliser `modal`/`confirmBox`).
- Tous les textes affichés passent par `esc()` ; jamais d'HTML non échappé issu des données.

## Helpers hôtes disponibles (définis dans `index.html`, globaux)
`$(sel, el)`, `esc(s)`, `clone(o)`, `today()` (AAAA-MM-JJ), `fmtD(iso)`, `uid()`, `clip(s,n)`, `toast(msg,ms)`, `modal(html, onMount(m))`, `closeModal()`, `confirmBox(msg, okLabel)` → Promise<bool>, `blobUrl(id)` → URL d'un fichier stocké, `isImg(a)`, `shrinkImage(file,max)` → Blob JPEG,
PDF (jsPDF, A4, mm) : `newDoc(orientation)` → doc, `pdfHead(doc,kicker,title,sub)` → y, `h2(doc,y,txt)` → y, `para(doc,y,title,txt)` → y, `tbl(doc,y,head|null,rows,{kv,cols})` → y, `ensure(doc,y,need)` → y, `T(txt)` (texte compatible police PDF), `saveDoc(doc,filename)`, `loadSvg2pdf()` n'existe plus : `report.js` charge svg2pdf lui-même (`https://cdnjs.cloudflare.com/ajax/libs/svg2pdf.js/2.2.4/svg2pdf.umd.min.js`) et prévoit un repli raster.
État hôte : `S.db` (`.doc(path).get()/set()/onSnapshot()`, `.collection(c).doc(id)`), `S.assets.upload(blob)` → `{id}`, `S.sample(prompt,{modelTier,images,onText,signal})` → `{text}` et `S.sample.json(...)` → objet (peut être `null` si IA indisponible), `S.downloads` (présent si les téléchargements sont possibles).
CSS hôte réutilisable : `.card .section .hd .form .f .full .check .unit .btn .btn.primary .btn.small .btn.danger .pill.ok/.warn/.bad/.neutral .tag .list .item .note .row .spread .two .tbl-wrap table.t .kv .toolbar .empty .tile .tiles`. Variables : `--bg --surface --surface-2 --ink --muted --line --accent --plan --ok --warn --bad --font-mono`.
Chaque fichier peut injecter son propre CSS via `Elec.css(id, text)` (balise `<style>` unique par id), préfixé `.elec-`.

## Montage dans l'hôte
- `index.html` ajoute l'onglet `["elec","Électricité"]`. La vue appelle `Elec.mount(rootEl)` (défini dans `ui.js`) dans un conteneur `<div id="elecRoot">`. `loadElec()` vérifie après chaque fichier que son API est enregistrée (`Elec.blank`, `Elec.symbols`, `Elec.analyze`, règles, `Elec.layoutUni`, `Elec.openEditor`, `Elec.mount`, `Elec.pdfDossier`, `Elec.digitize`) ; sinon message et bouton « Réessayer » (rechargement complet). L’hôte ne connaît rien d’autre.
- `ui.js` gère **ses propres événements** par délégation sur `rootEl` avec des attributs `data-e="action"` (jamais `data-act`, réservé à l'hôte) et `data-k="chemin"` pour les champs liés. L'éditeur graphique s'ouvre en plein écran dans `#elecOverlay` (créé par `editor.js` dans `document.body`).

## Modèle de données (`model.js`) — document `elec/installation`
```js
{
  v: 1, rgie: "07", maj: "ISO",
  adresse: "",
  raccord: {            // questionnaire (section 3 de la spec)
    grd: "", reseau: "",            // "1N230" | "2x230" | "3x230" | "3N400"
    calibre: null,                   // A, disjoncteur de branchement
    compteur: { type: "", tarif: "", emplacement: "" },  // type: electromeca|electronique|communicant ; tarif: simple|bihoraire|exclusif-nuit
    terre: { schema: "TT", type: "", R: null, dateMesure: "" },     // R en ohms
    icc: null,                       // kA présumé à l'origine (GRD) si connu
    travaux: "",                     // neuve | extension | modification | existante
    production: { pv: { kwc: null, onduleurKva: null, phases: 1 }, batterie: { kwh: null, kva: null }, groupe: false },
    borne: { kw: null, phases: 1 },
    sectionEntree: null,             // mm², câble d'alimentation du tableau principal (6.4.6.4 b.2) — question du questionnaire
    locauxSpeciaux: [],              // "sdb","douche","exterieur","garage","piscine","sauna","jardin"
    consommateurs: []                // "cuisson","four","lave-linge","seche-linge","lave-vaisselle","chauffe-eau","pac","chauffage","borne"
  },
  tableaux: [ { id, nom, repere, local, rangees: 4, modules: 13, ip: "" /* "IP4X"… */, regime: "nouveau", alimentePar: null /* id d'appareil amont */ } ],
  devices: [ {        // appareils de tableau et de l'origine
    id, tableau, parent /* id appareil amont ou null */, kind, repere, label,
    poles: 2 /* 1 | "1N" (1P+N : 1 pôle protégé + neutre sectionné) | 2 | 3 | 4 */, In: null, courbe: "", pdc: null /* kA */, idn: null /* mA */, typeDiff: "" /* A|B|F|AC */, selectif: false,
    marque: "", ref: "", modules: null, regime: null /* null = hérite du tableau */
  } ],
  // kind ∈ "branchement","compteur","sectionneur","disj","diff","disjdiff","fusible","parafoudre","contacteur","telerupteur","relais","minuterie","interrupteur","onduleur","batterie","borne","autre"
  circuits: [ { id, lettre, nom, device /* protection */, usage /* eclairage|prises|mixte|dedie|tableau|production|autre */, dedie: "" /* consommateur */,
                cable: { type: "XVB", cond: "3G", section: 2.5, longueur: null, pose: "" }, alimenteTableau: null, regime: null } ],
  points: [ { id, circuit, ordre, kind /* id de symbole */, nom, local, qty: 1, puissanceW: null, ip: "" /* "IP44" */, hauteurCm: null, volumeSdb: null /* 0|1|2|hors */, regime: null } ],
  locaux: [ { id, nom, niveau, type /* sec|humide|sdb|douche|exterieur|garage|cave|technique */ } ],
  plans: [ { id, niveau, nom, blob /* id S.assets */, w, h, rot: 0, crop: null, echelle: null /* {p1:{x,y},p2:{x,y},mm} */ } ],
  vues: {
    uni: { pos: { /* objId: {x,y} */ }, manuel: false },
    position: { pos: { /* pointId|tableauId: {plan, x, y, rot} */ } },
    tableau: { pos: { /* deviceId: {rangee, slot} */ } }
  },
  cartouche: {          // saisi dans l'onglet Validation, bloc « Cartouche et responsable » (3.1.2.1, 3.1.2)
    auteur: "",         // nom du responsable de l'exécution des travaux
    qualite: "",        // qualité (propriétaire, installateur…)
    tva: "",            // n° TVA si d'application
    proprietaire: "", numero: "" /* n° du dossier */, version: "" /* version des schémas : jamais inventée par le PDF */, remarques: ""
  },
  justifs: { /* "<ruleId>|<objId>" ou "<ruleId>|<objId>#<sub>": {texte, date} */ },
  reponses: { /* "<questionId>": valeur — réponses aux questions posées par les règles (conditions de dérogation…) */ },
  mesures: { terreR: null, continuite: { ok: null, note: "" }, isolement: { /* circuitId: MΩ */ }, diffs: { /* deviceId: {test:bool, tms:null, ima:null} */ }, visuels: { /* itemId: true|false */ } },
  validations: [ { date, rev, bilan, fp /* Elec.fingerprint(inst) au moment de la validation */ } ],
  pv: { blob: null, date: "", organisme: "", resultat: "", prochaineVisite: "" },
  chat: [ { role, text, date } ]
}
```
Conventions de saisie : `ip` est stocké sous la forme « IP44 » (`Elec.normIp` accepte aussi « 44 », « ip44 » en lecture et à la saisie) ; `poles` vaut 1, 2, 3, 4 ou `"1N"` (`Elec.normPoles`, `Elec.polesText` → « 1P+N », `Elec.polesCut` → 2 conducteurs coupés). Par 4.4.4.2, le 1P+N n'est admis en domestique que pour un disjoncteur différentiel.

Régimes (Livre 1 partie 8) : `"nouveau"` (nouvelle ou modifiée, Livre 1 en vigueur), `"ancienRGIE"` (examen de conformité selon l'ancien RGIE, dérogations 8.2.2), `"ancien"` (avant le 1/10/1981, dérogations 8.2.1). Un objet hérite du régime de son tableau si `regime` est null.

## API de `model.js` (écrit par l'orchestrateur)
`Elec.blank()`, `Elec.normalize(doc)`, `Elec.load()` → Promise<inst>, `Elec.save(inst)`, `Elec.flush()` (appelé aussi automatiquement sur `pagehide` et `visibilitychange` → hidden), `Elec.fingerprint(inst)` (empreinte des seules données d'installation : adresse, raccord hors progression du questionnaire, tableaux, devices, circuits, points, locaux, plans, vues, cartouche ; le statut « Validée » reste acquis tant qu'elle ne change pas), `Elec.remove(inst, type, id)` (suppression en cascade et nettoyage des positions des trois vues, justifications, mesures isolement/diffs, `tableaux[].alimentePar/local`, `circuits[].alimenteTableau`), `Elec.snapshot(inst, bilan)` → revId, `Elec.idx(inst)` → index (voir ci-dessous), `Elec.regimeOf(inst, obj)`, `Elec.nextLetter(inst)`, `Elec.renumber(inst, circuitId)`, `Elec.ref(point, inst)` → "A3", `Elec.css(id, text)`, `Elec.on(evt, fn)` / `Elec.emit(evt, data)` (évènements : `"change"` après toute modification du modèle, `"select"` {type,id} pour la sélection croisée entre vues).
Index : `{ dev(id), circ(id), point(id), tab(id), local(id), childrenDev(devId), circuitsOfDev(devId) /* directs */, circuitsUnder(devId) /* récursif */, pointsOf(circuitId) /* triés par ordre */, devicesOfTab(tabId), diffAbove(devId|circuitId) /* chaîne de diff amont */, protOfCircuit(circuitId), root /* appareils sans parent */ }`.

## API du moteur de règles (`rules-engine.js`)
```js
Elec.rule({ id, ref /* "4.2.4.3" */, partie: 4, titre, scope /* installation|tableau|device|circuit|point|local */,
            kind /* auto|mesure|visuel|info */, gravite /* "nc"|"av"|"rec" */,
            regimes: { nouveau: "nc", ancienRGIE: "rec" | null, ancien: null },   // null = ne s'applique pas
            derogation: "8.2.1 §2",            // facultatif : référence de la dérogation appliquée
            question: { id, texte, options },   // facultatif : condition à demander à l'utilisateur (réponse dans inst.reponses)
            questions: [{ id, texte, options }], // facultatif : plusieurs questions pour la même règle
            applies(ctx) { return bool },       // facultatif : la règle (et ses questions) concerne-t-elle cette installation ?
            check(obj, ctx) { return null | { msg, fix?, objs? } } })
Elec.analyze(inst) → [{ key, ruleId, ref, titre, gravite, statut /* ouvert|justifie */, scope, objId, msg, fix }]   // < 200 ms pour 40 circuits
Elec.coverage → [{ article, titre, partie, statut /* auto|mesure|visuel|info|na */, rules: [ids] }]
Elec.checklist(inst) → points de contrôle manuels (règles kind mesure|visuel) pour le rapport
Elec.article(article /* "4.2.4.3" */, titre, partie, statut /* auto|mesure|visuel|info|na */, ruleIds) // une entrée de la matrice de couverture par article (sous-section) du Livre 1
Elec.coverageStats() → { total, traites, taux }
Elec.questions(inst) → questions des seules règles applicables (objets du scope présents, régime visé présent, applies(ctx) vrai), sans doublon
Elec.allQuestions() → toutes les questions déclarées
```
Règles `mesure`/`visuel` : champs supplémentaires `consigne` (texte de la vérification), `mesure` ({ champ: "terreR"|"isolement"|"diffs"|..., unite, seuil }) et `applies(ctx)` → bool (la vérification concerne-t-elle cette installation ?).
Un résultat porte `objId` = id réel de l'objet (jamais d'id synthétique pour un tableau, un appareil…) ; pour distinguer plusieurs résultats d'une même règle sur un même objet, ajouter `sub` (clé `règle|objet#sub`, le détail va dans `msg`).
`check(obj, ctx, regime)` reçoit aussi le régime résolu ; il peut renvoyer un tableau de résultats et surcharger `gravite` (ex. "av" quand une donnée manque).
`ctx = { inst, ix: Elec.idx(inst), regime(obj), answer(questionId) }`. Les règles kind `mesure`/`visuel` ne produisent pas d'alerte automatique tant que la mesure n'est pas saisie : elles alimentent `Elec.checklist`.

## API des symboles (`symbols.js`)
`Elec.symbols` = tableau de `{ id, nom, famille, vues: ["uni","pos","tab"], w, h, ports: [{x,y,role:"in"|"out"|"pe"}], svg(o) /* → chaîne <g>…</g> centrée en 0,0 ; o={stroke,fill,label,poles} */, modules /* largeur DIN */, ref /* "2.13 tableau x" */ }`.
`Elec.sym(id)` → définition ; `Elec.symFor(obj)` → id de symbole par défaut pour un appareil ou un point.

## API layout / éditeur / UI / rapport / IA
- `layout.js` : `Elec.layoutUni(inst)` → `{w,h,items:[{id,type,x,y}], wires:[{from,to,pts}]}` déterministe ; `Elec.layoutTableau(inst, tabId)` → rangées/modules ; `Elec.svgUni(inst, opts)` / `Elec.svgPosition(inst, planId, opts)` / `Elec.svgTableau(inst, tabId, opts)` → chaîne SVG autonome (utilisée par l'éditeur ET le PDF).
- `editor.js` : `Elec.openEditor(view /* uni|position|tableau */, opts)` ; plein écran ; glisser-déposer depuis la bibliothèque, accroche, propriétés, annuler/rétablir (100 états au plus, données de dessin seulement : tableaux, devices, circuits, points, locaux, plans, vues), enregistrement auto (`Elec.save`), calage d'un scan (`Elec.calibratePlan(planId)`).
- `ui.js` : `Elec.mount(root)` : questionnaire, formulaires (tableaux, appareils, circuits, points, locaux), panneau Contrôles, validation (dont le bloc « Cartouche et responsable »), mesures, PV. Quitter `#elec` ferme l'éditeur (enregistré), l'assistant et la numérisation (`Elec.closeDigitize(force)`).
- `report.js` : `Elec.pdfDossier(inst)` (unifilaire + plans + tableaux, A3/A4 paysage, cartouche), `Elec.pdfAutocontrole(inst)`.
- `ai.js` : `Elec.digitize(files)` (page par page, écran de relecture), `Elec.openAssistant()` (panneau de discussion, actions typées proposées puis appliquées).

## Tests
- Tests unitaires node sans dépendance : `tools/elec-tests/*.test.js`, lancés par `node tools/elec-tests/run.js` (charge les scripts dans un `vm` avec un faux `window`).
- Tests d'interface : Playwright (déjà installé, `require('playwright')`) contre `DEV=1 MOCK_AI=1 node tools/dev-server.mjs 8788`, bibliothèques PDF servies localement depuis `/tmp/jsl/` (voir `tools/elec-tests/README.md`).
- Ne **jamais** committer ni pousser : l'orchestrateur intègre et publie.
