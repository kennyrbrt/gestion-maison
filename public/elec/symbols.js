/* Module Électricité — bibliothèque de symboles graphiques (RGIE Livre 1 v07, chap. 2.13, tableau 2.23 ; compléments IEC 60617). Voir CONTRACT.md.
   Conventions de dessin :
   - Chaque svg(o) renvoie une chaîne <g>…</g> centrée en 0,0, sans <style> ni <use> (compatible svg2pdf).
   - o = { stroke, fill, sw, label, poles, vue ("uni" | "pos" | "tab"), modules, n, text }.
   - Appareils de tableau / origine / production : vue unifilaire verticale, port "in" en haut (0,-h/2) et "out" en bas (0,h/2).
     Les traits obliques sur la liaison aval indiquent le nombre de pôles (o.poles ≥ 2), comme pour les canalisations du tableau 2.23.
     En vue "tab" (o.vue === "tab"), les appareils modulaires sont dessinés en face avant : 20 par module × 40 de haut.
   - Points d'utilisation (~24×24) : amenée horizontale venant de la gauche, port "in" à son extrémité gauche (style unifilaire belge :
     ligne de circuit verticale, points en dérivation). En vue "pos", l'amenée (simple canalisation) est omise et le pictogramme recentré,
     sauf pour les symboles dont le trait fait partie du dessin RGIE (socles de prise de courant).
   - Les caractéristiques (In, courbe, IΔn…) sont posées par layout.js ; o.label est affiché à droite (ou dans la face avant en vue tableau). */
(function () {
  const Elec = (window.Elec = window.Elec || {});
  const RGIE = "2.13 tab. 2.23", IEC = "IEC 60617";
  const FONT = "Arial, Helvetica, sans-serif";

  // ---------- primitives ----------
  const n = v => Math.round(v * 100) / 100;
  const xe = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const st = o => ({ s: o.stroke || "currentColor", f: o.fill || "none", w: o.sw || 1.5 });
  const L = (x1, y1, x2, y2, extra) => `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"${extra || ""}/>`;
  const PL = (pts, extra) => `<polyline points="${pts.map(p => n(p[0]) + "," + n(p[1])).join(" ")}"${extra || ""}/>`;
  const PG = (pts, extra) => `<polygon points="${pts.map(p => n(p[0]) + "," + n(p[1])).join(" ")}"${extra || ""}/>`;
  const C = (cx, cy, r, extra) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"${extra || ""}/>`;
  const R = (x, y, w, h, extra) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${extra || ""}/>`;
  const P = (d, extra) => `<path d="${d}"${extra || ""}/>`;
  const T = (x, y, txt, o, size, anchor, weight) => `<text x="${n(x)}" y="${n(y)}" font-family="${FONT}" font-size="${size || 7}" text-anchor="${anchor || "middle"}"${weight ? ` font-weight="${weight}"` : ""} fill="${o.s}" stroke="none">${xe(txt)}</text>`;
  const solid = o => ` fill="${o.s}"`;
  const body = o => ` fill="${o.f}"`;
  const wrap = (o, inner) => `<g fill="none" stroke="${o.s}" stroke-width="${o.w}" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
  const arrowHead = (x, y, ang, o, len) => { const l = len || 3, a = 0.45; return PG([[x, y], [x - l * Math.cos(ang - a), y - l * Math.sin(ang - a)], [x - l * Math.cos(ang + a), y - l * Math.sin(ang + a)]], solid(o) + ' stroke-width="0.6"'); };
  // Traits obliques indiquant le nombre de pôles / conducteurs sur un trait vertical (cx, cy = centre du groupe).
  const ticksV = (cx, cy, k) => { let s = ""; for (let i = 0; i < k; i++) { const y = cy + (i - (k - 1) / 2) * 2.6; s += L(cx - 3, y + 1.6, cx + 3, y - 1.6); } return s; };
  const ticksH = (cx, cy, k) => { let s = ""; for (let i = 0; i < k; i++) { const x = cx + (i - (k - 1) / 2) * 2.6; s += L(x - 1.6, cy + 3, x + 1.6, cy - 3); } return s; };
  // "1N" (1P+N) : deux conducteurs coupés → deux traits.
  const poles = o => { const v = o && o.poles; if (/^\s*1\s*(p\s*)?\+?\s*n\s*$/i.test(String(v == null ? "" : v))) return 2; return Math.max(1, Math.min(4, parseInt(v, 10) || 1)); };
  const tilde = (cx, cy, wd) => { const h = wd / 4; return P(`M${n(cx - wd / 2)} ${n(cy)} C${n(cx - wd / 4)} ${n(cy - h * 1.6)} ${n(cx - wd / 4)} ${n(cy - h * 1.6)} ${n(cx)} ${n(cy)} S${n(cx + wd / 4)} ${n(cy + h * 1.6)} ${n(cx + wd / 2)} ${n(cy)}`); };
  const dcMark = (cx, cy, wd) => L(cx - wd / 2, cy - 1.2, cx + wd / 2, cy - 1.2) + L(cx - wd / 2, cy + 1.2, cx + wd / 2, cy + 1.2, ' stroke-dasharray="1.6 1.2"');

  // ---------- éléments RGIE réutilisés ----------
  // Interrupteur (E) : cercle + trait oblique. c = centre du cercle ; dir = 1 (vers le haut à droite) ou -1 (vers le bas à gauche).
  const SW = { r: 2.6, len: 11.5, ang: -62 * Math.PI / 180 };
  const swArm = (cx, cy, sx, sy) => { // sx, sy = ±1 : quadrant de la branche
    const ca = Math.cos(SW.ang), sa = Math.sin(SW.ang);
    const x0 = cx + sx * SW.r * ca, y0 = cy - sy * SW.r * -sa;
    const x1 = cx + sx * (SW.r + SW.len) * ca, y1 = cy - sy * (SW.r + SW.len) * -sa;
    return { x0, y0, x1, y1, ux: sx * ca, uy: sy * sa };
  };
  const hook = (a, sx) => L(a.x1, a.y1, a.x1 + sx * 3.4, a.y1 + (a.uy < 0 ? 1.4 : -1.4));
  const extraTicks = (a, sx, k) => { let s = ""; for (let i = 1; i <= k; i++) { const x = a.x1 - a.ux * 2.4 * i, y = a.y1 - a.uy * 2.4 * i; s += L(x, y, x + sx * 3.4, y + (a.uy < 0 ? 1.4 : -1.4)); } return s; };
  const switchGlyph = (cx, cy, opt) => {
    opt = opt || {};
    let s = opt.lamp ? C(cx, cy, SW.r) + L(cx - 1.8, cy - 1.8, cx + 1.8, cy + 1.8) + L(cx - 1.8, cy + 1.8, cx + 1.8, cy - 1.8) : C(cx, cy, SW.r, opt.dot ? solid(opt.o) : "");
    const arms = opt.arms || [[1, 1]];
    for (const [sx, sy] of arms) {
      const a = swArm(cx, cy, sx, sy);
      s += L(a.x0, a.y0, a.x1, a.y1);
      if (opt.hook) s += hook(a, sx);
      if (opt.ticks) s += extraTicks(a, sx, opt.ticks);
    }
    return s;
  };
  // Socle de prise de courant (F) : amenée depuis la gauche, descente, arc(s).
  const socket = (o, opt) => {
    opt = opt || {}; const k = opt.n || 1, x = 3, top = opt.top != null ? opt.top : -7, r = k > 1 ? 4 : 4.6, gap = 4.4;
    const a0 = top + 7.5; // sommet du premier arc
    let s = PL([[-12, top], [x, top], [x, a0 + (k - 1) * gap]]);
    for (let i = 0; i < k; i++) { const ay = a0 + i * gap; s += P(`M${n(x - r)} ${n(ay + r)} A${r} ${r} 0 0 1 ${n(x + r)} ${n(ay + r)}`); }
    const yb = a0 + (k - 1) * gap + r;
    if (opt.terre) s += L(x - r - 1.2, a0, x + r + 1.2, a0);
    if (opt.enfant) s += L(x - r - 2.2, yb, x - r, yb) + L(x + r, yb, x + r + 2.2, yb);
    return s;
  };

  // ---------- registre ----------
  const LIB = [];
  const BY = {};
  const add = d => {
    const def = Object.assign({ vues: ["uni", "pos"], modules: null, ref: RGIE, ports: [] }, d);
    const draw = def.draw;
    def.svg = (o = {}) => {
      const so = st(o);
      if (o.vue === "tab" && def.modules != null) return tabFace(def, o, so);
      let inner = draw(so, o);
      if (o.vue === "pos" && def.gx != null) inner = `<g transform="translate(${n(-def.gx)},0)">${inner}</g>`;
      let lab = "";
      if (o.label != null && o.label !== "") lab = T(def.w / 2 + 2, -def.h / 2 + 7, o.label, so, 7, "start", "bold");
      return `<g>${wrap(so, inner)}${lab}</g>`;
    };
    delete def.draw;
    LIB.push(def); BY[def.id] = def;
    return def;
  };
  // Appareil vertical d'unifilaire (w × 40), ports in/out.
  const V = 40, vports = (w, h) => [{ x: 0, y: -(h || V) / 2, role: "in" }, { x: 0, y: (h || V) / 2, role: "out" }];
  const pin = (w, y) => [{ x: -w / 2, y: y || 0, role: "in" }];

  // Face avant d'un appareil modulaire (vue tableau) : rectangle, manette, pictogramme réduit, repère.
  const tabFace = (def, o, so) => {
    const mods = Math.max(1, +o.modules || def.modules), W = mods * 20, H = 40;
    let g = R(-W / 2, -H / 2, W, H, body(so) + ' rx="1.5"');
    const icon = def.icon ? def.icon(so, o) : "";
    const k = 0.5;
    g += `<g transform="translate(0,-8) scale(${k})" stroke-width="${n(so.w / k * 0.8)}">${icon || def.drawUniInner(so, o)}</g>`;
    if (def.lever) { g += R(-3, 4, 6, 8, ' rx="1"') + L(-3, 8, 3, 8); }
    let lab = "";
    if (o.label != null && o.label !== "") lab = T(0, H / 2 - 3, o.label, so, mods > 1 ? 6.5 : 5.5, "middle", "bold");
    return `<g>${wrap(so, g)}${lab}</g>`;
  };
  const tabDev = d => { const def = add(d); def.drawUniInner = (so, o) => d.draw(so, Object.assign({}, o, { label: "" })); return def; };

  // ===================== ORIGINE =====================
  // Disjoncteur (D) : liaison amont, contact mobile avec verrou plein, liaison aval ; lettres de déclencheur à droite.
  const breaker = (o, opt, letters) => {
    let s = L(0, -20, 0, -7) + L(0, 20, 0, 6) + L(0, 6, -6.2, -4.6);
    // verrou (petit rectangle plein au bout du contact mobile)
    const ux = -6.2 / 12.27, uy = -10.6 / 12.27; // direction du contact
    const px = -uy, py = ux;
    const b = [-6.2, -4.6], e = [-6.2 + ux * 3.6, -4.6 + uy * 3.6];
    s += PG([[b[0] + px * 1.5, b[1] + py * 1.5], [e[0] + px * 1.5, e[1] + py * 1.5], [e[0] - px * 1.5, e[1] - py * 1.5], [b[0] - px * 1.5, b[1] - py * 1.5]], solid(o) + ' stroke-width="0.5"');
    const k = poles(opt);
    if (k > 1) s += ticksV(0, 13.5, k);
    if (letters) s += T(3.5, -9, letters, o, 7.5, "start");
    return s;
  };
  tabDev({ id: "branchement", nom: "Disjoncteur de branchement", famille: "origine", vues: ["uni", "tab"], w: 30, h: V, ports: vports(), modules: 2, lever: true,
    draw: (o, op) => breaker(o, op, "M"), ref: RGIE });
  add({ id: "coffret-branchement", nom: "Coffret de branchement", famille: "origine", vues: ["uni", "pos"], w: 14, h: V, ports: vports(),
    draw: o => L(0, -20, 0, 20) + R(-3, -11, 6, 22, body(o)) + L(-3.5, -13, 3.5, -13) + L(-3.5, 13, 3.5, 13) + C(0, 0, 1.4, solid(o)) });
  tabDev({ id: "compteur", nom: "Compteur kWh", famille: "origine", vues: ["uni", "pos", "tab"], w: 22, h: V, ports: vports(), modules: 2,
    draw: o => L(0, -20, 0, -9) + L(0, 9, 0, 20) + R(-9, -9, 18, 18, body(o)) + L(-9, -4.5, 9, -4.5) + T(0, 5.2, "kWh", o, 6.5, "middle", "bold") });
  tabDev({ id: "sectionneur", nom: "Sectionneur, interrupteur-sectionneur", famille: "origine", vues: ["uni", "tab"], w: 30, h: V, ports: vports(), modules: 2, lever: true, ref: IEC,
    draw: (o, op) => { let s = L(0, -20, 0, -7) + L(-3.5, -7, 3.5, -7) + L(0, 20, 0, 6) + L(0, 6, -6.2, -5.5); const k = poles(op); if (k > 1) s += ticksV(0, 13.5, k); return s; } });

  // ===================== PROTECTION =====================
  tabDev({ id: "disj", nom: "Interrupteur automatique, disjoncteur", famille: "protection", vues: ["uni", "tab"], w: 30, h: V, ports: vports(), modules: 1, lever: true,
    draw: (o, op) => breaker(o, op, "") });
  tabDev({ id: "diff", nom: "Dispositif de protection à courant différentiel-résiduel", famille: "protection", vues: ["uni", "tab"], w: 30, h: V, ports: vports(), modules: 2, lever: true,
    draw: (o, op) => breaker(o, op, "Δ") });
  tabDev({ id: "disjdiff", nom: "Disjoncteur différentiel (M + Δ)", famille: "protection", vues: ["uni", "tab"], w: 30, h: V, ports: vports(), modules: 2, lever: true,
    draw: (o, op) => breaker(o, op, "M+Δ") });
  tabDev({ id: "fusible", nom: "Coupe-circuit à fusible", famille: "protection", vues: ["uni", "tab"], w: 30, h: V, ports: vports(), modules: 1,
    draw: (o, op) => { let s = L(0, -20, 0, 20) + R(-4, -9, 8, 18, body(o)); const k = poles(op); if (k > 1) s += ticksV(0, 14.5, k); return s; } });
  tabDev({ id: "parafoudre", nom: "Parafoudre (dispositif de protection contre les surtensions)", famille: "protection", vues: ["uni", "tab"], w: 22, h: V, modules: 2, ref: IEC,
    ports: [{ x: 0, y: -20, role: "in" }, { x: 0, y: 20, role: "pe" }],
    draw: o => L(0, -20, 0, -9) + R(-4, -9, 8, 18, body(o)) + L(0, -6, 0, 3) + arrowHead(0, 6, Math.PI / 2, o, 3.4) + L(0, 9, 0, 13) + L(-6, 13, 6, 13) + L(-4, 16, 4, 16) + L(-2, 19, 2, 19) });

  // ===================== COMMANDE (tableau) =====================
  const boxV = (o, inner, hw, hh) => L(0, -20, 0, -hh) + L(0, hh, 0, 20) + R(-hw, -hh, hw * 2, hh * 2, body(o)) + inner;
  tabDev({ id: "contacteur", nom: "Contacteur", famille: "commande", vues: ["uni", "tab"], w: 30, h: V, ports: vports(), modules: 1, ref: IEC,
    draw: (o, op) => { let s = L(0, -20, 0, -7) + P("M-2.6 -7 A2.6 2.6 0 0 0 2.6 -7") + L(0, 20, 0, 6) + L(0, 6, -6.2, -5.5) + R(-15, -3, 6, 6, body(o)) + L(-9, 0, -3.8, 0, ' stroke-dasharray="1.5 1.2"'); const k = poles(op); if (k > 1) s += ticksV(0, 13.5, k); return s; } });
  tabDev({ id: "telerupteur", nom: "Télérupteur", famille: "commande", vues: ["uni", "pos", "tab"], w: 30, h: V, ports: vports(), modules: 1,
    draw: o => boxV(o, PL([[-9, 0], [-6, 0], [-6, -3.5]]) + PL([[6, -3.5], [6, 0], [9, 0]]), 13, 6) });
  tabDev({ id: "minuterie", nom: "Minuterie", famille: "commande", vues: ["uni", "pos", "tab"], w: 30, h: V, ports: vports(), modules: 1,
    draw: o => boxV(o, T(0, 3, "t", o, 9, "middle", "bold"), 13, 6) });
  tabDev({ id: "relais", nom: "Interrupteur horaire", famille: "commande", vues: ["uni", "pos", "tab"], w: 30, h: V, ports: vports(), modules: 1,
    draw: o => boxV(o, C(-7, 0, 3.6) + PL([[-7, -2.4], [-7, 0], [-5, 0]]) + L(-1, 0.6, 2, 0.6) + L(2, 0.6, 6.5, -2.6) + L(6.5, 0.6, 10, 0.6), 13, 6) });
  tabDev({ id: "thermostat", nom: "Thermostat", famille: "commande", vues: ["uni", "pos", "tab"], w: 30, h: V, ports: vports(), modules: 1,
    draw: o => boxV(o, C(0, 0, 3.6) + L(-3.6, 0, 3.6, 0), 13, 6) });
  tabDev({ id: "inter-tableau", nom: "Interrupteur installé dans un tableau de répartition et de manœuvre", famille: "tableau", vues: ["uni", "tab"], w: 24, h: V, ports: vports(), modules: 1, lever: true,
    draw: o => L(0, -20, 0, -10) + L(0, 12, 0, 20) + R(-10, -10, 20, 20, body(o)) + L(-10, 12, 10, 12) + switchGlyph(-3, 5, { hook: true }) });
  tabDev({ id: "actionneur-knx", nom: "Actionneur domotique (KNX) — unité de commande", famille: "commande", vues: ["uni", "tab"], w: 26, h: V, ports: vports(), modules: 4, ref: RGIE + " (J) / IEC 60617",
    draw: o => L(0, -20, 0, -13) + L(0, 13, 0, 20) + R(-11, -13, 22, 26, body(o)) + L(-11, -4, 11, -4) + T(0, -6.2, "KNX", o, 6.5, "middle", "bold") + L(-6, 7, -2, 7) + L(-2, 7, 3, 2.5) + L(3, 7, 7, 7),
    icon: o => R(-11, -13, 22, 26) + L(-11, -4, 11, -4) + T(0, -6.2, "KNX", o, 6.5, "middle", "bold") + L(-6, 7, -2, 7) + L(-2, 7, 3, 2.5) + L(3, 7, 7, 7) });
  add({ id: "domotique", nom: "Unité de commande domotique (commande / symbole de base)", famille: "commande", vues: ["uni", "pos"], w: 24, h: 30, ports: pin(24, 4), gx: 1,
    draw: o => L(-12, 4, -9, 4) + R(-9, -14, 20, 28, body(o)) + L(-9, -5, 11, -5) + P("M-6 -12 A3.5 3.5 0 0 1 -6 -7") + P("M-4 -12.6 A4.2 4.2 0 0 1 -4 -6.4") + C(4, -9.5, 2.8) + PL([[4, -11.4], [4, -9.5], [5.6, -9.5]]) + switchGlyph(-1, 8, {}) });

  // ===================== PRODUCTION / STOCKAGE =====================
  const conv = (o, tl, br, dashedDiag, extra) => L(0, -20, 0, -11) + L(0, 11, 0, 20) + R(-11, -11, 22, 22, body(o)) + L(-11, 11, 11, -11, dashedDiag ? ' stroke-dasharray="1.6 1.2"' : "") + tl + br + (extra || "");
  add({ id: "onduleur", nom: "Onduleur DC → AC", famille: "production", vues: ["uni", "pos"], w: 26, h: V, ports: vports(),
    draw: o => conv(o, dcMark(-5, -5.5, 9), tilde(5, 5, 9)) });
  add({ id: "redresseur", nom: "Redresseur/Onduleur AC ↔ DC", famille: "production", vues: ["uni", "pos"], w: 26, h: V, ports: vports(),
    draw: o => conv(o, tilde(-5, -6, 9), dcMark(5, 3.5, 9), L(1, 8, 10, 8) + arrowHead(1, 8, Math.PI, o, 2.4) + arrowHead(10, 8, 0, o, 2.4)) });
  add({ id: "hacheur", nom: "Hacheur DC → DC", famille: "production", vues: ["uni", "pos"], w: 26, h: V, ports: vports(),
    draw: o => conv(o, dcMark(-5, -6, 9), dcMark(5, 6, 9), true) });
  add({ id: "batterie", nom: "Batterie d'accumulateurs", famille: "production", vues: ["uni", "pos"], w: 22, h: V, ports: vports(), ref: IEC,
    draw: o => L(0, -20, 0, -7) + L(-8, -7, 8, -7) + L(-4, -3, 4, -3, ' stroke-width="3"') + L(-8, 2, 8, 2) + L(-4, 6, 4, 6, ' stroke-width="3"') + L(0, 6, 0, 20) + T(9, -9, "+", o, 7, "start") });
  add({ id: "pv", nom: "Panneau solaire", famille: "production", vues: ["uni", "pos"], w: 24, h: V, ports: [{ x: 0, y: -20, role: "in" }],
    draw: o => L(0, -20, 0, -10) + R(-10, -10, 20, 20, body(o)) + L(-10, 4, 10, 4) + L(4.5, -8.5, -1.5, -2.5) + arrowHead(-2.3, -1.7, 3 * Math.PI / 4, o, 3) + L(7.5, -6.5, 1.5, -0.5) + arrowHead(0.7, 0.3, 3 * Math.PI / 4, o, 3) });
  add({ id: "transformateur", nom: "Transformateur", famille: "production", vues: ["uni", "pos"], w: 20, h: V, ports: vports(),
    draw: o => L(0, -20, 0, -12) + L(0, 12, 0, 20) + C(0, -4.5, 7.5) + C(0, 4.5, 7.5) });
  add({ id: "groupe", nom: "Groupe électrogène (génératrice)", famille: "production", vues: ["uni", "pos"], w: 22, h: V, ports: vports(), ref: IEC,
    draw: o => L(0, -20, 0, -9) + L(0, 9, 0, 20) + C(0, 0, 9, body(o)) + T(0, 1, "G", o, 9, "middle", "bold") + tilde(0, 4.5, 6) });
  add({ id: "borne", nom: "Borne de charge pour véhicules électriques routiers", famille: "appareil", vues: ["uni", "pos"], w: 26, h: V, ports: [{ x: -2, y: -20, role: "in" }],
    draw: o => L(-2, -20, -2, -12) + R(-8, -12, 12, 22, body(o)) + R(-6, -9.5, 8, 4.5) + L(-2, -3, -2, 8, ' stroke-width="0.8"') + T(-4.4, 0.4, "V", o, 3.6) + T(0.4, 0.4, "E", o, 3.6) + T(-4.4, 5.6, "E", o, 3.6) + T(0.4, 5.6, "V", o, 3.6) + R(6, -12, 2.2, 18) + L(7.1, -14, 7.1, -9, ' stroke-width="2.5"') + R(-10, 10, 16, 2.4) });

  // ===================== TABLEAU =====================
  add({ id: "tableau", nom: "Tableau de répartition et de manœuvre", famille: "tableau", vues: ["uni", "pos"], w: 32, h: 24, ports: [{ x: 0, y: 12, role: "in" }, { x: 0, y: -12, role: "out" }],
    draw: (o, op) => { const k = Math.max(0, Math.min(9, parseInt(op.n, 10) || 0)); let s = R(-14, -5, 28, 10, body(o)) + L(0, 5, 0, 12); for (let i = 0; i < k; i++) { const x = k === 1 ? 0 : -12 + i * 24 / (k - 1); s += L(x, -5, x, -12); } return s; } });
  add({ id: "renvoi-tableau", nom: "Renvoi vers un tableau divisionnaire", famille: "tableau", vues: ["uni", "pos"], w: 30, h: V, ports: [{ x: 0, y: -20, role: "in" }], ref: IEC + " (adapté)",
    draw: o => L(0, -20, 0, -3) + arrowHead(0, -1.6, Math.PI / 2, o, 4) + R(-13, -1, 26, 10, body(o)) });
  tabDev({ id: "prise-tableau", nom: "Socle de prise de courant avec interrupteur unipolaire installé dans un tableau", famille: "tableau", vues: ["uni", "tab"], w: 24, h: V, ports: vports(), modules: 3,
    draw: o => L(0, -20, 0, -11) + L(0, 13, 0, 20) + R(-11, -11, 22, 22, body(o)) + L(-11, 13, 11, 13) + PL([[-8, -6], [-1, -6], [-1, 0.5]]) + P("M-5.2 4.6 A4.2 4.2 0 0 1 3.2 4.6") + L(-6.4, 0.5, 4.4, 0.5) + L(-1, 0.5, 4, -6.5) + L(4, -6.5, 7.2, -5.2) });

  // ===================== LIAISONS / CANALISATIONS =====================
  add({ id: "terre", nom: "Prise de terre, mise à la terre", famille: "liaison", vues: ["uni", "pos"], w: 20, h: 22, ports: [{ x: 0, y: -11, role: "pe" }],
    draw: o => L(0, -11, 0, 2) + L(-9, 2, 9, 2) + L(-5.5, 5.5, 5.5, 5.5) + L(-2, 9, 2, 9) });
  add({ id: "liaison-equi", nom: "Liaison équipotentielle (borne)", famille: "liaison", vues: ["uni", "pos"], w: 20, h: 22, ports: [{ x: 0, y: -11, role: "pe" }], ref: "IEC 60417-5021",
    draw: o => L(0, -11, 0, 0) + L(-8, 0, 8, 0) + L(-8, 0, 0, 9) + L(8, 0, 0, 9) });
  add({ id: "sectionneur-terre", nom: "Sectionneur de terre", famille: "liaison", vues: ["uni", "pos"], w: 40, h: 12, ports: [{ x: -20, y: 0, role: "pe" }, { x: 20, y: 0, role: "pe" }],
    draw: o => L(-20, 0, -8, 0) + L(-8, -4, -8, 4) + L(-6, -4, -6, 4) + L(-6, 0, 6, 0) + L(6, -4, 6, 4) + L(8, -4, 8, 4) + L(8, 0, 20, 0) });
  add({ id: "boite", nom: "Boîte (symbole général)", famille: "liaison", vues: ["pos"], w: 16, h: 16, ports: [{ x: -7, y: 0, role: "in" }],
    draw: o => C(0, 0, 7, body(o)) });
  add({ id: "boite-derivation", nom: "Boîte de connexion, de dérivation, de raccordement", famille: "liaison", vues: ["uni", "pos"], w: 16, h: 16, ports: [{ x: -7, y: 0, role: "in" }],
    draw: o => C(0, 0, 7, body(o)) + C(0, 0, 2.6, solid(o)) });
  const cana = (id, nom, extra, ports) => add({ id, nom, famille: "liaison", vues: ["uni", "pos"], w: 36, h: 16, ports: ports || [{ x: -18, y: 0, role: "in" }, { x: 18, y: 0, role: "out" }], draw: extra });
  cana("canalisation", "Canalisation électrique (symbole général)", o => L(-18, 0, 18, 0));
  cana("cana-souterraine", "Canalisation électrique souterraine", o => L(-18, 4, 18, 4) + L(-5, -5, 5, -5) + L(-3.5, -2.8, 3.5, -2.8) + L(-2, -0.6, 2, -0.6), [{ x: -18, y: 4, role: "in" }, { x: 18, y: 4, role: "out" }]);
  cana("cana-aerienne", "Canalisation électrique aérienne", o => L(-18, 0, -3, 0) + C(0, 0, 3) + L(3, 0, 18, 0));
  cana("cana-conduit", "Canalisation électrique dans un conduit", o => L(-18, 5, 18, 5) + `<ellipse cx="0" cy="-1.5" rx="2.6" ry="3.4"/>`, [{ x: -18, y: 5, role: "in" }, { x: 18, y: 5, role: "out" }]);
  const wallMark = x => PL([[x - 4, -2], [x - 4, -5], [x + 4, -5], [x + 4, -2]]) + L(x, -5, x, -2);
  cana("cana-encastree", "Canalisation électrique encastrée dans une paroi", o => wallMark(-10) + wallMark(10) + L(-18, 2, 18, 2), [{ x: -18, y: 2, role: "in" }, { x: 18, y: 2, role: "out" }]);
  cana("cana-apparente", "Canalisation électrique apparente posée sur une paroi", o => L(-18, -6, 18, -6) + `<g transform="translate(0,8)">${wallMark(-10) + wallMark(10)}</g>`, [{ x: -18, y: -6, role: "in" }, { x: 18, y: -6, role: "out" }]);
  cana("cana-conducteurs", "Canalisation électrique à n conducteurs", (o, op) => { const k = Math.max(1, parseInt(op.n, 10) || 3); return L(-18, 0, 18, 0) + (k <= 4 ? ticksH(0, 0, k) : L(-1.6, 3, 1.6, -3) + T(3, -4, k, o, 6, "start")); });

  // ===================== POINTS : ÉCLAIRAGE =====================
  const pt = (d, lead) => add(Object.assign({ famille: "point", vues: ["uni", "pos"], w: 24, h: 24 }, d, { ports: d.ports || pin(24, d.ay || 0) }));
  const leadTo = (x, y) => L(-12, y || 0, x, y || 0);
  const X = (cx, cy, h) => L(cx - h, cy - h, cx + h, cy + h) + L(cx - h, cy + h, cx + h, cy - h);
  pt({ id: "lampe", nom: "Point lumineux (point d'attente d'appareil d'éclairage)", gx: 5, draw: o => leadTo(5) + X(5, 0, 6) });
  pt({ id: "applique", nom: "Point d'attente d'appareil d'éclairage en applique murale", gx: 4, draw: o => leadTo(1) + X(1, 0, 5) + L(10, -8, 10, 8) });
  pt({ id: "fluo", nom: "Appareil d'éclairage à fluorescence (tube fluorescent / LED)", gx: 2, draw: o => leadTo(-8) + L(-8, 0, 12, 0, ' stroke-width="2"') + L(-8, -5, -8, 5) + L(12, -5, 12, 5) });
  pt({ id: "fluo3", nom: "Appareil d'éclairage à trois tubes fluorescents", gx: 2, draw: o => leadTo(-8) + L(-8, 0, 12, 0) + L(-8, -5, -8, 5) + L(12, -5, 12, 5) + ticksH(2, 0, 1) + T(4.5, -4, "3", o, 6.5, "start", "bold") });
  const proj = (o, k) => C(5, 0, 4.8) + X(5, 0, 3.4) + P("M2.2 -6.6 A7.2 7.2 0 0 0 2.2 6.6") + (k === 1 ? L(11, -2.2, 15, -2.2) + arrowHead(16, -2.2, 0, o, 2.6) + L(11, 2.2, 15, 2.2) + arrowHead(16, 2.2, 0, o, 2.6) : k === 2 ? L(10.5, -2.5, 14, -5.5) + arrowHead(14.8, -6.2, -0.7, o, 2.6) + L(10.5, 2.5, 14, 5.5) + arrowHead(14.8, 6.2, 0.7, o, 2.6) : "");
  pt({ id: "projecteur", nom: "Projecteur (symbole général)", gx: 3, draw: o => leadTo(-2.2) + proj(o, 0) });
  pt({ id: "projecteur-serre", nom: "Projecteur à faisceau peu divergent", w: 30, gx: 5, draw: o => leadTo(-2.2) + proj(o, 1) });
  pt({ id: "projecteur-large", nom: "Projecteur à faisceau divergent", w: 30, gx: 5, draw: o => leadTo(-2.2) + proj(o, 2) });
  pt({ id: "luminaire-inter", nom: "Luminaire avec interrupteur unipolaire incorporé", gx: 4, draw: o => leadTo(4) + X(4, 0, 6) + L(10, -6, 12.5, -3.5) });
  pt({ id: "eclairage-secu", nom: "Appareil d'éclairage de sécurité sur circuit de sécurité", gx: 5, draw: o => leadTo(5) + X(5, 0, 6) + C(5, 0, 1.8, solid(o)) });
  pt({ id: "bloc-secu", nom: "Bloc autonome d'éclairage de sécurité", gx: 3, draw: o => leadTo(-7) + R(-7, -10, 20, 20, body(o) + ' stroke-width="2.2"') + X(3, 0, 6) + C(3, 0, 1.8, solid(o)) });

  // ===================== POINTS : COMMANDE =====================
  const cmd = d => pt(Object.assign({ famille: "commande" }, d));
  cmd({ id: "interrupteur", nom: "Interrupteur (symbole général)", ay: 5, gx: 1, draw: o => leadTo(-SW.r - 1, 5) + switchGlyph(-1, 5, {}) });
  cmd({ id: "interrupteur-temoin", nom: "Interrupteur à lampe témoin", ay: 5, gx: 1, draw: o => leadTo(-SW.r - 1, 5) + switchGlyph(-1, 5, { lamp: true }) });
  cmd({ id: "interrupteur-retard", nom: "Interrupteur unipolaire à ouverture retardée", ay: 5, gx: 1, draw: o => leadTo(-SW.r - 1, 5) + switchGlyph(-1, 5, { hook: true }) + T(6.5, -1, "t", o, 7, "start", "bold") });
  cmd({ id: "interrupteur-bipolaire", nom: "Interrupteur bipolaire", ay: 5, gx: 1, draw: o => leadTo(-SW.r - 1, 5) + switchGlyph(-1, 5, { hook: true, ticks: 1 }) });
  cmd({ id: "interrupteur-tripolaire", nom: "Interrupteur tripolaire", ay: 5, gx: 1, draw: o => leadTo(-SW.r - 1, 5) + switchGlyph(-1, 5, { hook: true, ticks: 2 }) });
  cmd({ id: "commutateur", nom: "Commutateur unipolaire (double allumage)", ay: 5, gx: 0, draw: o => leadTo(-SW.r, 5) + switchGlyph(0, 5, { hook: true, arms: [[1, 1], [-1, 1]] }) });
  cmd({ id: "va-et-vient", nom: "Interrupteur unipolaire va-et-vient", h: 30, ay: 0, gx: 0, draw: o => leadTo(-SW.r, 0) + switchGlyph(0, 0, { hook: true, arms: [[1, 1], [-1, -1]] }) });
  cmd({ id: "va-et-vient-bipolaire", nom: "Interrupteur bipolaire va-et-vient", h: 30, ay: 0, gx: 0, draw: o => leadTo(-SW.r, 0) + switchGlyph(0, 0, { hook: true, ticks: 1, arms: [[1, 1], [-1, -1]] }) });
  cmd({ id: "permutateur", nom: "Commutateur intermédiaire pour va-et-vient", h: 30, ay: 0, gx: 0, draw: o => leadTo(-SW.r, 0) + switchGlyph(0, 0, { hook: true, arms: [[1, 1], [-1, 1], [1, -1], [-1, -1]] }) });
  cmd({ id: "variateur", nom: "Gradateur (variateur)", ay: 5, gx: 1, draw: o => { const a = swArm(-1, 5, 1, 1); return leadTo(-SW.r - 1, 5) + switchGlyph(-1, 5, {}) + PG([[a.x1, a.y1], [a.x1 + 5, a.y1 - 2.4], [a.x1 + 5, a.y1 + 1.6]]); } });
  cmd({ id: "tirette", nom: "Interrupteur unipolaire à tirette", ay: 5, gx: 1, draw: o => { const a = swArm(-1, 5, 1, 1); return leadTo(-SW.r - 1, 5) + switchGlyph(-1, 5, {}) + L(a.x1, a.y1, a.x1 + 3.4, a.y1) + L(a.x1 + 3.4, a.y1, a.x1 + 3.4, a.y1 + 4.2) + arrowHead(a.x1 + 3.4, a.y1 + 6, Math.PI / 2, o, 2.4); } });
  cmd({ id: "interrupteur-signal", nom: "Interrupteur unipolaire à lampe de signalisation", w: 28, ay: 5, gx: 0, ports: pin(28, 5),
    draw: o => L(-14, 5, -10.5, 5) + C(-8, 5, 2.5) + X(-8, 5, 1.7) + L(-5.5, 5, 0.4, 5) + switchGlyph(3, 5, { hook: true }) });
  const bp = (o, inner, extra) => leadTo(-6) + C(1, 0, 7, body(o)) + inner + (extra || "");
  cmd({ id: "bouton-poussoir", nom: "Bouton-poussoir", gx: 1, draw: o => bp(o, C(1, 0, 2.4)) });
  cmd({ id: "bouton-poussoir-temoin", nom: "Bouton-poussoir à lampe témoin", gx: 1, draw: o => bp(o, C(1, 0, 2.4) + X(1, 0, 1.6)) });
  cmd({ id: "bris-de-glace", nom: "Bouton-poussoir à accès protégé (glace à briser)", gx: 2, draw: o => bp(o, C(1, 0, 2.4), PL([[9.5, -10.5], [9.5, -7], [11.5, -7], [11.5, 7], [9.5, 7], [9.5, 10.5]])) });
  cmd({ id: "detecteur", nom: "Détecteur de mouvement (symbole général)", h: 26, gx: 1,
    draw: (o, op) => leadTo(-6) + R(-6, -12, 14, 24, body(o)) + L(-6, 5, 8, 5) + P("M-1 -6 A4 4 0 0 1 -1 0") + P("M1.6 -6.8 A5 5 0 0 1 1.6 0.8") + T(1, 10.5, op.text || "*", o, 5, "middle") });
  cmd({ id: "thermostat-ambiance", nom: "Thermostat (d'ambiance)", w: 28, gx: 2, ports: pin(28, 0), draw: o => L(-14, 0, -10, 0) + R(-10, -5, 24, 10, body(o)) + C(2, 0, 3.4) + L(-1.4, 0, 5.4, 0) });
  cmd({ id: "controle-ronde", nom: "Contrôleur de ronde ou verrouillage électrique par serrure", gx: 2, draw: o => leadTo(-7) + R(-7, -9, 18, 18, body(o)) + C(2, -2.5, 2.4, solid(o)) + PG([[0.8, -1], [3.2, -1], [4.4, 6], [-0.4, 6]], solid(o) + ' stroke-width="0.5"') });

  // ===================== POINTS : PRISES =====================
  const sk = d => pt(Object.assign({ ay: -7, gx: 0 }, d));
  sk({ id: "prise", nom: "Socle de prise de courant (symbole général)", draw: o => socket(o) });
  sk({ id: "prise-t", nom: "Socle de prise de courant avec contact pour conducteur de protection", draw: o => socket(o, { terre: true }) });
  sk({ id: "prise-e", nom: "Socle de prise de courant avec protection « enfant »", draw: o => socket(o, { enfant: true }) });
  sk({ id: "prise-te", nom: "Socle de prise de courant avec contact de protection et protection « enfant »", draw: o => socket(o, { terre: true, enfant: true }) });
  sk({ id: "prise2", nom: "Socle pour plusieurs prises de courant (double)", ay: -9, draw: o => socket(o, { n: 2, top: -9 }) });
  sk({ id: "prise3", nom: "Socle pour plusieurs prises de courant (figuré pour trois)", ay: -10, h: 26, draw: o => socket(o, { n: 3, top: -10 }) });
  sk({ id: "prise4", nom: "Socle pour plusieurs prises de courant (quadruple)", ay: -11, h: 28, draw: o => socket(o, { n: 4, top: -11 }) });
  sk({ id: "prise-etanche", nom: "Socle de prise de courant semi-étanche, étanche ou hermétique", draw: o => socket(o) + T(9, -1.5, "h", o, 8, "start", "bold") });
  const skSw = (o, lock) => { const x = 3, y = 0.5; const ex = x + 6, ey = y - 10; return socket(o) + (lock ? C(x, y, 1.6, solid(o)) : "") + L(x, y, ex, ey) + L(ex, ey, ex + 3.2, ey + 1.3) + L(ex - 1.2, ey + 2.1, ex + 2, ey + 3.4); };
  sk({ id: "prise-inter", nom: "Socle de prise de courant avec interrupteur bipolaire", draw: o => skSw(o, false) });
  sk({ id: "prise-verrou", nom: "Socle de prise de courant avec interrupteur bipolaire de verrouillage", draw: o => skSw(o, true) });
  sk({ id: "prise-rasoir", nom: "Socle de prise de courant avec transformateur de séparation (rasoir)", draw: o => PL([[-12, -7], [3, -7], [3, -1]]) + C(3, 2.2, 3.2) + C(3, 6.6, 3.2) });
  sk({ id: "prise-data", nom: "Socle de prise data", ay: 0, gx: -3, draw: o => L(-12, 0, -2, 0) + PL([[3, -6], [-2, -6], [-2, 6], [3, 6]]) });

  // ===================== POINTS : APPAREILS =====================
  const app = (d, inner) => pt(Object.assign({ famille: "appareil", gx: 4 }, d, { draw: (o, op) => leadTo(-4) + R(-4, -8, 16, 16, body(o)) + inner(o, op) }));
  app({ id: "autre", nom: "Appareil électrodomestique fixe (symbole général)" }, () => "");
  app({ id: "cuisson", nom: "Cuisinière électrique, taque de cuisson électrique" }, o => C(0.8, -3.4, 1.8, solid(o)) + C(7.2, -3.4, 1.8, solid(o)) + C(7.2, 3.4, 1.8, solid(o)));
  const wave = (cx, cy) => P(`M${cx - 4} ${cy} q1 -1.6 2 0 t2 0 t2 0 t2 0`);
  app({ id: "micro-ondes", nom: "Four à micro-ondes" }, o => wave(4, -3) + wave(4, -0.8) + wave(4, 2.4) + wave(4, 4.6));
  app({ id: "four", nom: "Four électrique" }, o => L(-4, -4.5, 12, -4.5) + C(4, 2, 1.9, solid(o)));
  app({ id: "lave-linge", nom: "Lave-linge" }, o => C(4, 0, 5) + C(4, 0, 1.8, solid(o)));
  app({ id: "seche-linge", nom: "Sèche-linge" }, o => C(2.4, -3, 1.6) + C(5.6, -3, 1.6) + C(4, 3, 1.8, solid(o)));
  app({ id: "lave-vaisselle", nom: "Lave-vaisselle" }, o => { const r = 3, k = r / Math.SQRT2; return C(4, 0, r) + L(-4, -8, 4 - k, -k) + L(12, -8, 4 + k, -k) + L(-4, 8, 4 - k, k) + L(12, 8, 4 + k, k); });
  const flake = (cx, cy, s) => { let g = ""; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; g += L(cx - s * Math.cos(a), cy - s * Math.sin(a), cx + s * Math.cos(a), cy + s * Math.sin(a)); } return g; };
  app({ id: "frigo", nom: "Frigo" }, o => `<g stroke-width="1.6">${flake(4, 0, 5.5)}</g>` + C(4, 0, 1.2, solid(o)));
  pt({ id: "congelateur", nom: "Congélateur, surgélateur", famille: "appareil", w: 30, gx: 6, ports: pin(30, 0), draw: o => L(-15, 0, -8, 0) + R(-8, -6, 26, 12, body(o)) + `<g stroke-width="0.8">${flake(-2.4, 0, 3) + flake(5, 0, 3) + flake(12.4, 0, 3)}</g>` });
  const hatchCircle = (cx, cy, r, step) => { let g = ""; for (let x = cx - r + step; x < cx + r - 0.1; x += step) { const dy = Math.sqrt(r * r - (x - cx) * (x - cx)); g += L(x, cy - dy, x, cy + dy); } return g; };
  pt({ id: "chauffe-eau", nom: "Chauffe-eau électrique", famille: "appareil", gx: 3, draw: o => leadTo(-5) + C(3, 0, 8, body(o)) + `<g stroke-width="0.8">${hatchCircle(3, 0, 8, 2)}</g>` });
  pt({ id: "chauffe-eau-accu", nom: "Chauffe-eau à accumulation", famille: "appareil", gx: 3, draw: o => leadTo(-6) + C(3, 0, 9, body(o)) + C(3, 0, 6) + `<g stroke-width="0.8">${hatchCircle(3, 0, 6, 1.7)}</g>` });
  const hatchRect = (x, y, w, h, step) => { let g = R(x, y, w, h); for (let xi = x + step; xi < x + w - 0.1; xi += step) g += L(xi, y, xi, y + h); return g; };
  pt({ id: "chauffage", nom: "Appareil de chauffage", famille: "appareil", gx: 4, draw: o => leadTo(-3) + `<g stroke-width="0.9">${hatchRect(-3, -7, 15, 14, 1.9)}</g>` + R(-3, -7, 15, 14) });
  pt({ id: "chauffage-accu", nom: "Appareil de chauffage à accumulation", famille: "appareil", gx: 4, draw: o => leadTo(-5) + R(-5, -8, 19, 16, body(o)) + `<g stroke-width="0.8">${hatchRect(-2, -5, 13, 10, 1.6)}</g>` });
  pt({ id: "chauffage-accu-vent", nom: "Appareil de chauffage à accumulation avec ventilateur incorporé", famille: "appareil", w: 28, gx: 4, ports: pin(28, 0), draw: o => L(-14, 0, -7, 0) + R(-7, -7, 22, 14, body(o)) + `<g stroke-width="0.8">${hatchRect(-4, -4, 9, 8, 1.5)}</g>` + C(8.6, 0, 1.9) + C(12.4, 0, 1.9) });
  app({ id: "vmc", nom: "Ventilateur, VMC" }, o => C(1.2, 0, 2.8) + C(6.8, 0, 2.8));
  app({ id: "chaudiere", nom: "Chaudière (appareil fixe, qualifié « Ch »)", ref: RGIE + " (appareil fixe) + qualificatif" }, o => T(4, 2.6, "Ch", o, 7, "middle", "bold"));
  app({ id: "pac", nom: "Pompe à chaleur (appareil fixe, qualifié « PAC »)", ref: RGIE + " (appareil fixe) + qualificatif" }, o => T(4, 2.2, "PAC", o, 5.4, "middle", "bold"));
  app({ id: "volet", nom: "Volet motorisé (moteur montée/descente)", ref: IEC + " (adapté)" }, o => T(4, 2.2, "M", o, 6.5, "middle", "bold") + PG([[1.5, -4.2], [6.5, -4.2], [4, -7]], solid(o) + ' stroke-width="0.4"') + PG([[1.5, 4.2], [6.5, 4.2], [4, 7]], solid(o) + ' stroke-width="0.4"'));
  pt({ id: "moteur", nom: "Moteur", famille: "appareil", gx: 3, draw: o => leadTo(-5) + C(3, 0, 8, body(o)) + T(3, 3.4, "M", o, 9.5, "middle", "bold") });
  pt({ id: "sonnette", nom: "Sonnerie", famille: "appareil", gx: 4, draw: o => leadTo(3) + L(3, -7, 3, 7) + P("M3 -7 A7 7 0 0 1 3 7") });
  pt({ id: "vibreur", nom: "Vibreur, trembleur", famille: "appareil", gx: 4, draw: o => leadTo(4) + L(10, -7, 10, 7) + P("M10 -7 A7 7 0 0 0 10 7") });
  pt({ id: "trompe", nom: "Trompe, corne", famille: "appareil", gx: 2, draw: o => leadTo(-4) + R(-4, -5, 10, 10, body(o)) + PG([[6, 0], [13, -4], [13, 4]]) });
  pt({ id: "sirene", nom: "Sirène", famille: "appareil", gx: 4, draw: o => leadTo(-2) + PG([[-2, -7], [12, 0], [-2, 7]], body(o)) });
  pt({ id: "horloge", nom: "Horloge", famille: "appareil", gx: 3, draw: o => leadTo(-5) + C(3, 0, 8, body(o)) + PL([[3, -5.5], [3, 0], [-1.5, 0]]) + C(3, 0, 1.2, solid(o)) });
  pt({ id: "horloge-mere", nom: "Horloge mère", famille: "appareil", gx: 3, draw: o => leadTo(-6) + C(3, 0, 9, body(o)) + C(3, 0, 6.5) + PL([[3, -4.5], [3, 0], [-0.8, 0]]) + C(3, 0, 1.1, solid(o)) });
  pt({ id: "gache", nom: "Gâche électrique", famille: "appareil", w: 28, h: 26, gx: 2, ports: [{ x: -3, y: -13, role: "in" }],
    draw: o => L(-3, -13, -3, -7) + R(-12, -7, 18, 14, body(o)) + PG([[6, -7], [14, 7], [6, 7]]) + P("M-9 1 c0 -3 2 -3 2 0 c0 -3 2 -3 2 0 c0 -3 2 -3 2 0 c0 -3 2 -3 2 0") + L(-11, 1, -9, 1) + L(-1, 1, 1, 1) });
  pt({ id: "ballast", nom: "Appareil auxiliaire pour lampe à décharge", famille: "appareil", w: 28, gx: 2, ports: pin(28, 0), draw: o => L(-14, 0, -10, 0) + R(-10, -6, 24, 12, body(o)) + R(-6, -2.5, 16, 5) });

  // ---------- recherche ----------
  Elec.symbols = LIB;
  Elec.sym = id => BY[id] || null;
  const DEVKIND = { branchement: "branchement", compteur: "compteur", sectionneur: "sectionneur", disj: "disj", diff: "diff", disjdiff: "disjdiff", fusible: "fusible",
    parafoudre: "parafoudre", contacteur: "contacteur", telerupteur: "telerupteur", relais: "relais", minuterie: "minuterie", interrupteur: "inter-tableau",
    onduleur: "onduleur", batterie: "batterie", borne: "borne", autre: "autre" };
  Elec.DEVKIND_SYM = DEVKIND;
  Elec.symFor = obj => {
    if (!obj) return "autre";
    const isPoint = obj.circuit !== undefined;
    if (!isPoint && obj.kind !== undefined) return DEVKIND[obj.kind] || (BY[obj.kind] ? obj.kind : "autre");
    return obj.kind && BY[obj.kind] ? obj.kind : "autre";
  };

  // ---------- planche de symboles (légende / vérification) ----------
  const FAM = [["origine", "Origine de l'installation"], ["protection", "Dispositifs de protection"], ["commande", "Commande"], ["tableau", "Tableaux"], ["point", "Points d'utilisation — éclairage et prises"], ["appareil", "Appareils d'utilisation"], ["production", "Sources, production et stockage"], ["liaison", "Liaisons, terre et canalisations"]];
  const wrapTxt = (s, max) => { const out = []; let cur = ""; for (const w of String(s).split(" ")) { if ((cur + " " + w).trim().length > max && cur) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim(); } if (cur) out.push(cur); return out; };
  Elec.symbolSheet = (opts = {}) => {
    const ids = opts.ids ? new Set(opts.ids) : null;
    const sc = opts.scale || 1.4, f = Math.max(1, sc / 1.4), cols = opts.cols || 8, cw = Math.round(118 * f), ch = Math.round(104 * f), pad = 16;
    const stroke = opts.stroke || "#111";
    let y = pad, body = "";
    const so = { s: stroke };
    const fams = FAM.map(([f, t]) => [f, t, LIB.filter(d => d.famille === f && (!ids || ids.has(d.id)))]).filter(x => x[2].length);
    const sec = (title, items, cellFn) => {
      body += T(pad, y + 12, title, so, 12, "start", "bold"); y += 22;
      items.forEach((d, i) => {
        const cx = pad + (i % cols) * cw + cw / 2, cy = y + Math.floor(i / cols) * ch + 34 * f;
        body += `<g transform="translate(${n(cx)},${n(cy)})">${cellFn(d)}</g>`;
        wrapTxt(d.nom, 26).slice(0, 4).forEach((ln, k) => { body += T(cx, y + Math.floor(i / cols) * ch + 70 * f + k * 8, ln, so, 6.6); });
      });
      y += Math.ceil(items.length / cols) * ch + 8;
    };
    for (const [, title, items] of fams) sec(title, items, d => `<g transform="scale(${sc})">${d.svg({ stroke, poles: d.famille === "protection" || d.famille === "origine" ? 2 : undefined, vue: d.vues.includes("uni") ? "uni" : "pos" })}</g>`);
    if (opts.tab !== false) {
      const tabs = LIB.filter(d => d.modules != null && (!ids || ids.has(d.id)));
      if (tabs.length) sec("Vue tableau (face avant, 1 module = 17,5 mm)", tabs, d => `<g transform="scale(${sc})">${d.svg({ stroke, vue: "tab", label: d.id === "disj" ? "-QF1" : "", fill: "#fff" })}</g>`);
    }
    const W = pad * 2 + cols * cw, H = y + pad;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${n(H)}" viewBox="0 0 ${W} ${n(H)}"><rect x="0" y="0" width="${W}" height="${n(H)}" fill="#fff"/>${body}</svg>`;
  };
})();
