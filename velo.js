'use strict';
/* Module de l'appareil : vélo de route.
   Terrains (le décor du partenaire), tenue du cycliste et animation (Canvas 2D).
   Un autre appareil (rameur, elliptique, tapis) fournirait un fichier du même modèle. */

const APPAREIL = {
  id: 'velo',
  nom: 'Vélo',
  delaiAnnonce: 10, // secondes : annonce de l'étape suivante avant le changement
  terrains: {
    'plat':         { nom: 'Plat',         pente: 0,  resistance: 3 },
    'faux-plat':    { nom: 'Faux-plat',    pente: 3,  resistance: 5 },
    'montee':       { nom: 'Montée',       pente: 6,  resistance: 7 },
    'montee-raide': { nom: 'Montée raide', pente: 10, resistance: 8 },
    'descente':     { nom: 'Descente',     pente: -4, resistance: 2 },
  },
  // Consignes pour chaque niveau d'intensité (séances types, Personnaliser).
  niveaux: {
    facile:    { effort: 3,  resistance: 3, terrain: 'plat' },
    soutenu:   { effort: 5,  resistance: 5, terrain: 'faux-plat' },
    difficile: { effort: 8,  resistance: 7, terrain: 'faux-plat' },
    max:       { effort: 10, resistance: 6, terrain: 'plat' },
  },
  recups: {
    facile:  { effort: 2, resistance: 2, terrain: 'plat' },
    soutenu: { effort: 5, resistance: 4, terrain: 'plat' },
  },
};

// Version courte pour l'écran (« Résistance 8 »)
const resumeEcran = (s) => (s.libre ? 'à ton rythme' : `Résistance ${s.resistance}`);

// Le partenaire roule à sa façon : il se lève dans les côtes dures, et sa cadence suit l'effort et le relief.
// (Ce n'est pas une consigne : le cycliste fait comme il veut.)
const partenaireDebout = (s) => !s.libre && s.terrain.startsWith('montee') && s.effort >= 7;
function cadencePartenaire(s) {
  if (s.libre) return 85;
  const base = { recup: 75, endurance: 86, effort: 92, sprint: 114 }[s.intensite] || 85;
  const relief = { 'faux-plat': -4, montee: -14, 'montee-raide': -20, descente: -10 }[s.terrain] || 0;
  return base + relief;
}

// Tenue : tout sauf le maillot, qui suit l'intensité.
const TENUES = {
  'noir-blanc':  { nom: 'Noir et blanc',  cuissard: '#1b1e25', casque: '#f1f3f7', gants: '#1b1e25', souliers: '#f1f3f7' },
  'marine-gris': { nom: 'Marine et gris', cuissard: '#1d2b4f', casque: '#c5ccd8', gants: '#1d2b4f', souliers: '#c5ccd8' },
  'noir-rouge':  { nom: 'Noir et rouge',  cuissard: '#15171c', casque: '#d6303b', gants: '#d6303b', souliers: '#15171c' },
  'noir-jaune':  { nom: 'Noir et jaune',  cuissard: '#15171c', casque: '#ffd23f', gants: '#15171c', souliers: '#ffd23f' },
  'blanc':       { nom: 'Tout blanc',     cuissard: '#e8ebf1', casque: '#ffffff', gants: '#e8ebf1', souliers: '#ffffff' },
  'rose-noir':       { nom: 'Rose et noir',       cuissard: '#15171c', casque: '#ff5fa2', gants: '#15171c', souliers: '#ff5fa2' },
  'violet-blanc':    { nom: 'Violet et blanc',    cuissard: '#3b2466', casque: '#f1f3f7', gants: '#8e5bd6', souliers: '#f1f3f7' },
  'turquoise-blanc': { nom: 'Turquoise et blanc', cuissard: '#0f5f68', casque: '#2ad4c8', gants: '#f1f3f7', souliers: '#f1f3f7' },
  'corail-marine':   { nom: 'Corail et marine',   cuissard: '#1d2b4f', casque: '#ff7a5c', gants: '#ff7a5c', souliers: '#1d2b4f' },
};
const SILHOUETTES = { homme: 'Homme', femme: 'Femme' };
const CHEVEUX = {
  brun: { nom: 'Brun', couleur: '#5b3a24' },
  noir: { nom: 'Noir', couleur: '#1e1a18' },
  blond: { nom: 'Blond', couleur: '#d9b56a' },
  roux: { nom: 'Roux', couleur: '#b5532a' },
  gris: { nom: 'Gris', couleur: '#a7a9ad' },
};
const TEINTS = {
  clair: { nom: 'Clair', peau: '#f1c7a5' },
  moyen: { nom: 'Moyen', peau: '#d39b72' },
  fonce: { nom: 'Foncé', peau: '#8d5a3b' },
  tresFonce: { nom: 'Très foncé', peau: '#5a3825' },
};

/* ============================================================
   Animation : vélo de route, cycliste et route (Canvas 2D)
   Repère local : pédalier en (0,0), le vélo regarde vers la droite, y vers le bas.
   ============================================================ */
const VELO = {
  roueArr: [-41, -7], roueAv: [60, -7], rayon: 34,
  selle: [-14, -62], tete: [46, -64], douille: [49, -50],
  tigeSelle: [-2.2, -6], // selle montée : la tige sort plus du cadre (dans l'axe de la tige illustrée)
};
// Prises sur le guidon de route (vue de côté) : choisies par l'animation, sans valeur de consigne.
// pivots de prise du guidon illustré (repère de la potence, ajouté à VELO.tete)
const PRISES = Object.fromEntries([['centre', 'dessus'], ['cocottes', 'cocottes'], ['bas', 'bas']].map(([nom, pv]) => {
  const [x, y] = PIECES['guidon-arriere'].pivots['prise-' + pv];
  return [nom, [VELO.tete[0] + x, VELO.tete[1] + y]];
}));
// tibia : du genou à la cheville (le pied ajoute la distance jusqu'à la pédale)
// Nom de la main illustrée pour la prise la plus proche de la position des mains
const MAINS = { centre: 'dessus', cocottes: 'cocottes', bas: 'bas' };
function priseProche(x, y) {
  let meilleure = 'cocottes', d = Infinity;
  for (const [nom, [px, py]] of Object.entries(PRISES)) {
    const e = Math.hypot(px - x, py - y);
    if (e < d) { d = e; meilleure = nom; }
  }
  return MAINS[meilleure];
}
const L = { cuisse: 52, tibia: 47, bras: 31, avantBras: 30, tronc: 50, manivelle: 17 };
const SOL = VELO.roueArr[1] + VELO.rayon; // y de la route

function poseCible(s) {
  const debout = partenaireDebout(s);
  // assis : genou à environ 150° en bas du coup de pédale, coudes à environ 150° (bras presque tendus)
  let hx = -22, hy = -86, allonge = 0.97; // allonge : distance épaule-main / longueur du bras tendu
  if (debout) { hx = 2; hy = -87; allonge = 0.95; }
  else if (s.intensite === 'sprint') { hx = -20; allonge = 0.93; }
  else if (s.terrain.startsWith('montee')) { hx = -25; hy = -85; }
  // position naturelle des mains : centre en récupération, en bas pour un sprint assis, cocottes sinon
  const prise = s.intensite === 'recup' ? 'centre' : s.intensite === 'sprint' && !debout ? 'bas' : 'cocottes';
  if (prise === 'bas') allonge = Math.min(allonge, 0.93); // bas du guidon : coudes un peu plus pliés
  const [mx, my] = PRISES[prise];
  return {
    hx, hy, allonge, mx, my, debout: debout ? 1 : 0,
    pente: APPAREIL.terrains[s.terrain].pente,
    couleur: hexVersRgb(COULEURS[s.intensite]),
    sprint: s.intensite === 'sprint' ? 1 : 0,
    rpm: cadencePartenaire(s),
    charge: s.libre ? 0.45 : s.effort / 10, // effort fourni par le partenaire (0 à 1)
  };
}

const anim = {
  rpm: 0, angle: 0, defil: 0, t: 0,
  pose: { hx: -22, hy: -86, allonge: 0.97, mx: 61, my: -72, debout: 0, pente: 0, couleur: [46, 204, 113], sprint: 0 },
  cible: null,
  // Partenaire vivant : quelques grandeurs continues, lissées, qui pilotent tout le langage du corps.
  vie: {
    charge: 0.3,   // effort du moment (bassin, épaules, souffle)
    fatigue: 0,    // monte pendant les efforts, redescend en récupération (dos rond, tête basse)
    voix: 0,       // niveau de la voix du partenaire (hochement de tête, lignes de voix)
    parle: 0,      // 0 à 1 : le partenaire est en train de parler (lissé)
    route: 0,      // distance pour le relief de la route (montées et descentes douces)
    gouttes: [], bouffees: [], prochaineGoutte: 0, prochaineBouffee: 0,
    souffleJusqua: 0, // la bouche fait « o » pendant une expiration
    objets: [],       // objets du bord de la route : { nom, x } (x : position sur la route)
    prochainObjet: 0, spectateurs: false,
    pouce: 0, pouceJusqua: 0, // pouce levé (0 : main au guidon, 1 : pouce en l'air)
  },
};
// Le partenaire lâche le guidon une seconde pour un pouce levé (jamais en plein effort).
function leverLePouce() {
  if (anim.vie.charge > 0.75 || anim.pose.debout > 0.3) return;
  anim.vie.pouceJusqua = anim.t + 1.4;
}
// Remet le partenaire « frais » au départ d'une séance.
function reveillerPartenaire(charge = 0.3) {
  Object.assign(anim.vie, {
    charge, fatigue: 0, voix: 0, parle: 0, route: 0, gouttes: [], bouffees: [],
    objets: [], prochainObjet: 0, spectateurs: false, pouce: 0, pouceJusqua: 0,
  });
}

function majAnim(dt, enCours) {
  anim.t += dt;
  anim.dt = dt;
  const c = anim.cible;
  if (!c) return;
  if (enCours) {
    // Cadence : transition progressive, puis rotation calculée sur le temps réel.
    anim.rpm += (c.rpm - anim.rpm) * (1 - Math.exp(-dt / 1.2));
    anim.angle += (anim.rpm / 60) * 2 * Math.PI * dt;
    anim.defil += anim.rpm * 1.6 * dt; // la route (et les roues) suivent la cadence
  }
  const k = 1 - Math.exp(-dt * 3);
  const p = anim.pose;
  for (const cle of ['hx', 'hy', 'allonge', 'mx', 'my', 'debout', 'sprint']) p[cle] += (c[cle] - p[cle]) * k;
  p.pente += (c.pente - p.pente) * (1 - Math.exp(-dt * 1.5));
  p.couleur = p.couleur.map((v, j) => v + (c.couleur[j] - v) * k);
  majVie(dt, enCours);
}

function majVie(dt, enCours) {
  const v = anim.vie, c = anim.cible;
  v.charge += (c.charge - v.charge) * (1 - Math.exp(-dt / 2));
  if (enCours) {
    // environ 2 min d'effort maximal pour être « vidé », 1 min 30 de récupération pour s'en remettre
    v.fatigue += v.charge > 0.6 ? dt * (v.charge - 0.55) / 50 : -dt * (0.6 - v.charge) / 35;
    v.fatigue = Math.min(1, Math.max(0, v.fatigue));
    v.route += anim.rpm * 1.6 * dt;
  }
  // la voix : attaque rapide, relâche un peu plus lente (la tête ne tremble pas)
  const niveau = typeof partenaire !== 'undefined' ? partenaire.niveauVoix() : 0;
  v.voix += (niveau - v.voix) * (1 - Math.exp(-dt * (niveau > v.voix ? 25 : 8)));
  const parle = niveau > 0.02 || (typeof coach !== 'undefined' && coach.clip) ? 1 : 0;
  v.parle += (parle - v.parle) * (1 - Math.exp(-dt * 5));
  const pouce = anim.t < v.pouceJusqua ? 1 : 0;
  v.pouce += (pouce - v.pouce) * (1 - Math.exp(-dt * 7));
  // petites particules façon BD : gouttes de sueur à l'effort, bouffées de souffle en récupération
  for (const q of v.gouttes) { q.vy += 260 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vie -= dt; }
  v.gouttes = v.gouttes.filter((q) => q.vie > 0);
  for (const b of v.bouffees) { b.x += b.vx * dt; b.y += b.vy * dt; b.r += 11 * dt; b.vie -= dt; }
  v.bouffees = v.bouffees.filter((b) => b.vie > 0);
}

// Hauteur de la route sous le vélo (px du repère du vélo) : de longues bosses douces, jamais pareilles.
const reliefRoute = (d) => 7 * Math.sin(d / 520) + 3.5 * Math.sin(d / 197 + 1.3);

// réglée depuis l'accueil ; silhouette : homme (maillot à manches courtes) ou femme (camisole, queue de cheval)
const tenue = { ...TENUES['noir-blanc'], peau: TEINTS.moyen.peau, silhouette: 'homme', cheveux: CHEVEUX.brun.couleur };

const scene = $('scene');
let g = scene.getContext('2d'); // contexte courant (échangé pour l'aperçu de la tenue)
let W = 0, H = 0, DPR = 1;
function redimensionner() {
  const r = scene.getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = r.width; H = r.height;
  scene.width = Math.max(1, Math.round(W * DPR));
  scene.height = Math.max(1, Math.round(H * DPR));
}
new ResizeObserver(redimensionner).observe(scene);

// Cinématique inverse à deux segments : renvoie l'articulation (genou, coude ou épaule).
function ik(ax, ay, bx, by, l1, l2, sens) {
  const dx = bx - ax, dy = by - ay;
  const d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01));
  const a = Math.atan2(dy, dx);
  const al = Math.acos(borner((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return [ax + l1 * Math.cos(a + sens * al), ay + l1 * Math.sin(a + sens * al)];
}
// Point à une fraction du chemin entre a et b
// Pièces illustrées (pieces.js, généré depuis illustrations/) : chaque chemin SVG devient un Path2D une seule fois.
const chemins2D = new Map();
function chemin2D(d) {
  let p = chemins2D.get(d);
  if (!p) { p = new Path2D(d); chemins2D.set(d, p); }
  return p;
}
// Assombrit une couleur (#hex ou rgb(…)) : côté éloigné du vélo.
function foncer(c, f) {
  if (f === 1) return c;
  if (c[0] === '#') return ombre(c, f);
  return rgb(c.match(/[\d.]+/g).slice(0, 3).map(Number), f);
}
// Couleurs du personnage : la tenue choisie et le maillot qui suit l'intensité ; le reste garde la couleur de la planche.
function couleurClasse(classe, maillot) {
  switch (classe) {
    case 'peau': return tenue.peau;
    case 'haut': return maillot;
    case 'cuissard': return tenue.cuissard;
    case 'cheveux': return tenue.cheveux;
    case 'casque': return tenue.casque;
    case 'gants': return tenue.gants;
    case 'chaussures': return tenue.souliers;
    default: return null;
  }
}
// Dessine une pièce : son point `ancre` (coordonnées de la planche) placé en `pos`, tournée de `angle`.
function dessinerPiece(nom, pos, angle = 0, { ancre = [0, 0], f = 1, maillot = '', echelle = 1, alpha = 1 } = {}) {
  const piece = PIECES[nom];
  if (!piece || alpha <= 0) return;
  g.save();
  g.translate(pos[0], pos[1]);
  if (angle) g.rotate(angle);
  if (echelle !== 1) g.scale(echelle, echelle);
  if (ancre[0] || ancre[1]) g.translate(-ancre[0], -ancre[1]);
  for (const forme of piece.formes) {
    const st = STYLES_PIECES[forme.c] || {};
    const p = chemin2D(forme.d);
    if (st.f) {
      // ombres et reflets : noir ou blanc semi-transparent, valables sur toutes les couleurs
      g.globalAlpha = (st.o ?? 1) * alpha;
      g.fillStyle = st.o !== undefined ? st.f : foncer(couleurClasse(forme.c, maillot) || st.f, f);
      g.fill(p);
      g.globalAlpha = 1;
    }
    if (st.s) {
      g.globalAlpha = alpha * (st.so ?? 1);
      g.strokeStyle = foncer(st.s, f);
      g.lineWidth = st.w;
      g.stroke(p);
      g.globalAlpha = 1;
    }
  }
  g.restore();
}
const pivot = (nom, cle) => PIECES[nom].pivots[cle];
const angleDe = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
// point local (x, y) d'une pièce posée en `pos` et tournée de `angle`
const versMonde = (pos, angle, [x, y]) =>
  [pos[0] + x * Math.cos(angle) - y * Math.sin(angle), pos[1] + x * Math.sin(angle) + y * Math.cos(angle)];
// bas du cou sous la tête (repère de la tête) : la tête s'y accroche au pivot du cou du tronc
const COU_TETE = [-8, 10];

function trait(pts, largeur, couleur) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.lineWidth = largeur;
  g.strokeStyle = couleur;
  g.stroke();
}

function dessinerVelo() {
  const rot = anim.defil / VELO.rayon; // les roues tournent avec la route
  for (const roue of ['roue-arriere', 'roue-avant']) {
    const c = pivot(roue, roue);
    dessinerPiece(roue, c, rot, { ancre: c });
  }
  dessinerPiece('cadre-velo', [0, 0]);
  // bidon dans son porte-bidon, sur le dessus du tube diagonal (du pédalier vers la potence)
  const [px, py] = pivot('cadre-velo', 'potence'), a = Math.atan2(py, px);
  const base = [px * 0.22 + Math.sin(a) * 6, py * 0.22 - Math.cos(a) * 6];
  dessinerPiece('bidon-velo', base, a + Math.PI / 2);
  const [sx, sy] = VELO.selle, [tx, ty] = VELO.tigeSelle;
  const st = STYLES_PIECES['velo-tiges'];
  trait([[sx, sy], [sx + tx, sy + ty]], st.w, st.s);
  dessinerPiece('selle-velo', [sx + tx, sy + ty]);
  dessinerGuidon();
  dessinerTransmission(rot);
}
// Guidon en deux couches : l'arrière (potence, cintre, arrière de la cocotte) et l'avant
// (corps de la cocotte, levier de frein). Les mains se glissent entre les deux.
function dessinerGuidon(couche) {
  if (couche !== 'avant') dessinerPiece('guidon-arriere', VELO.tete);
  if (couche !== 'arriere') dessinerPiece('guidon-avant', VELO.tete);
}
// Transmission : plateau (tourne avec les manivelles), pignon (avec la roue), dérailleur, et la chaîne qui défile.
const PIGNON = VELO.roueArr, DERAILLEUR = [VELO.roueArr[0] + 0.8, VELO.roueArr[1] + 2.2];
function dessinerTransmission(rotRoue) {
  const Rp = 10.6, rp = 4; // rayons où passe la chaîne
  const [hx, hy] = versMonde(DERAILLEUR, 0, pivot('derailleur-velo', 'roulette-haut'));
  const [bx, by] = versMonde(DERAILLEUR, 0, pivot('derailleur-velo', 'roulette-bas'));
  dessinerPiece('derailleur-velo', DERAILLEUR);
  dessinerPiece('pignon-velo', PIGNON, rotRoue);
  dessinerPiece('plateau-velo', [0, 0], anim.angle);
  // la chaîne : une boucle (brin du haut vers l'arrière), en pointillés qui avancent avec le plateau
  g.beginPath();
  g.moveTo(0, -Rp);
  g.lineTo(PIGNON[0], PIGNON[1] - rp);
  g.arc(PIGNON[0], PIGNON[1], rp, -Math.PI / 2, Math.PI / 2, true);
  g.lineTo(hx + 1.5, hy);
  g.lineTo(bx - 1.5, by + 0.5);
  g.lineTo(0, Rp);
  g.arc(0, 0, Rp, Math.PI / 2, -Math.PI / 2, true);
  g.lineWidth = 1.7;
  g.strokeStyle = '#4b5568';
  g.stroke();
  g.setLineDash([1.3, 1.1]);
  g.lineDashOffset = -anim.angle * Rp;
  g.lineWidth = 1.1;
  g.strokeStyle = '#9aa5b8';
  g.stroke();
  g.setLineDash([]);
}

// Balancement du vélo en danseuse : vu de profil, le vélo qui penche à gauche puis à droite paraît
// s'écraser un peu (deux fois par tour de pédale) et bascule à peine. Le cycliste, lui, reste stable.
const balancement = { sy: 1, r: 0 };
const BASCULE = [10, SOL]; // le vélo bascule autour du sol, entre les roues
function regler(debout, angle) {
  const penche = debout * 0.28 * Math.sin(angle);   // inclinaison latérale (rad), une fois par tour
  balancement.sy = Math.cos(penche);
  balancement.r = debout * 0.014 * Math.sin(angle);
}
function versVelo([x, y]) { // point du vélo → point de la scène, balancement compris
  const [ox, oy] = BASCULE, { sy, r } = balancement;
  return versMonde([ox, oy], r, [x - ox, (y - oy) * sy]);
}
function dansLeVelo(dessin) {
  const [ox, oy] = BASCULE, { sy, r } = balancement;
  g.save();
  g.translate(ox, oy);
  g.rotate(r);
  g.scale(1, sy);
  g.translate(-ox, -oy);
  dessin();
  g.restore();
}

function dessinerJambe(hanche, angle, proche, sil) {
  const f = proche ? 1 : 0.62;
  const pedaleVelo = [L.manivelle * Math.cos(angle), L.manivelle * Math.sin(angle)];
  dansLeVelo(() => {
    dessinerPiece('manivelle-velo', [0, 0], angle, { f });
    dessinerPiece('pedale-velo', pedaleVelo, 0, { f });
  });
  const pedale = versVelo(pedaleVelo);
  // la plante du pied sur la pédale ; la cheville bouge : talon plus bas en poussée (avant), plus haut en tirant
  const phi = 0.2 - 0.25 * Math.cos(angle) + balancement.r;
  const soulier = 'chaussure-' + sil;
  const chevilleCible = versMonde(pedale, phi, pivot(soulier, 'chaussure-pedale').map((v) => -v));
  const genou = ik(hanche[0], hanche[1], chevilleCible[0], chevilleCible[1], L.cuisse, L.tibia, -1);
  // si la cheville est hors de portée, elle s'arrête au bout du tibia
  const vx = chevilleCible[0] - genou[0], vy = chevilleCible[1] - genou[1], n = Math.hypot(vx, vy) || 1;
  const cheville = [genou[0] + (vx / n) * Math.min(n, L.tibia), genou[1] + (vy / n) * Math.min(n, L.tibia)];
  dessinerPiece('cuisse-' + sil, hanche, angleDe(hanche, genou), { f });
  dessinerPiece('tibia-' + sil, genou, angleDe(genou, cheville), { f });
  dessinerPiece(soulier, cheville, phi, { f });
}

function dessinerCycliste(angle) {
  const p = anim.pose;
  const vivant = g === scene.getContext('2d'); // l'aperçu de la tenue reste calme
  const v = vivant ? anim.vie : { charge: 0.3, fatigue: 0, voix: 0, parle: 0 };
  const maillot = rgb(p.couleur);
  // respiration : plus rapide et plus ample quand l'effort monte ou que la fatigue s'installe
  const essouffle = Math.min(1, v.charge * 0.8 + v.fatigue * 0.5);
  if (vivant) anim.phaseSouffle = (anim.phaseSouffle || 0) + (anim.dt || 0) * 2 * Math.PI / (3.6 - 2.2 * essouffle);
  const souffle = Math.sin(vivant ? anim.phaseSouffle : 0);
  // bassin : debout, la hanche suit le coup de pédale ; assis, elle roule un peu plus quand l'effort monte
  const roule = p.debout * 1.5 + (1 - p.debout) * 0.7 * v.charge;
  const hanche = [
    p.hx + roule * Math.sin(angle * 2) - v.fatigue * 1.2,
    p.hy + roule * Math.cos(angle * 2) + souffle * (0.4 + 0.5 * essouffle) + v.fatigue * 1.5,
  ];
  regler(vivant ? p.debout : 0, angle);
  const main = versVelo([p.mx, p.my]); // les mains suivent le guidon
  const sil = tenue.silhouette === 'femme' ? 'femme' : 'homme';
  // la main (pièce à part) tient la prise ; l'avant-bras s'arrête au poignet
  const prise = priseProche(p.mx, p.my);
  const echMain = sil === 'femme' ? 0.92 : 1;
  const poignetPrise = versMonde(main, balancement.r, pivot(`main-${prise}-paume`, 'poignet').map((c) => c * echMain));
  const pw = pivot('avant-bras-' + sil, 'avantbras-poignet');
  const avantBras = Math.hypot(pw[0], pw[1]);
  // bras : les coudes plient un peu à chaque coup de pédale quand ça pousse, et davantage avec la fatigue
  const bras = p.allonge + souffle * 0.006 - v.fatigue * 0.03
    + (0.004 + 0.012 * v.charge + 0.01 * p.debout) * Math.sin(angle * 2 + 0.6);
  // l'épaule se place pour que la main atteigne la prise, bras plus ou moins tendus
  const epaule = ik(hanche[0], hanche[1], poignetPrise[0], poignetPrise[1], L.tronc, (L.bras + avantBras) * bras, -1);
  const aTronc = angleDe(hanche, epaule);
  // la tête regarde devant (presque à l'horizontale), quelle que soit l'inclinaison du dos
  // quand il parle : hochements de tête au rythme de la voix ; fatigué : la tête tombe un peu
  const hoche = v.parle * (0.13 * Math.sin(anim.t * 2 * Math.PI * 1.6) + 0.22 * v.voix - 0.05);
  const rotTete = 0.15 + 0.15 * (aTronc + 0.75) + v.fatigue * 0.1 + hoche;
  const cou = versMonde(hanche, aTronc, pivot('tronc-' + sil, 'tronc-cou'));
  const decal = versMonde([0, 0], rotTete, COU_TETE);
  const centreTete = [cou[0] - decal[0], cou[1] - decal[1]];

  dessinerJambe(hanche, angle + Math.PI, false, sil); // jambe éloignée
  dansLeVelo(dessinerVelo);
  if (sil === 'femme') dessinerQueueDeCheval(centreTete, rotTete);
  dessinerPiece('tronc-' + sil, hanche, aTronc, { maillot });
  dessinerPiece('fessier-' + sil, hanche, aTronc);
  dessinerJambe(hanche, angle, true, sil); // jambe proche
  dessinerPiece('tete-' + sil, centreTete, rotTete);
  if (sil === 'homme') dessinerPiece('cheveux-homme', centreTete, rotTete);
  dessinerPiece('oreille-' + sil, centreTete, rotTete);
  dessinerPiece(`bouche-${boucheDuMoment(v, vivant)}-${sil}`, centreTete, rotTete);
  dessinerPiece('casque-aero', centreTete, rotTete);
  // pouce levé : le poignet quitte le guidon et monte devant la poitrine, une seconde
  const lev = vivant ? anim.vie.pouce : 0;
  const haut = [p.mx - 14, p.my - 28];
  const poignet = lev > 0.001
    ? [poignetPrise[0] + (haut[0] - poignetPrise[0]) * lev, poignetPrise[1] + (haut[1] - poignetPrise[1]) * lev]
    : poignetPrise;
  // main et avant-bras d'un seul tenant (poignet droit) : un gant simple, sans doigts, au bout de l'avant-bras ;
  // le segment coude → prise a la longueur de l'avant-bras plus celle du gant
  const pos = lev > 0.001 ? [main[0] + poignet[0] - poignetPrise[0], main[1] + poignet[1] - poignetPrise[1]] : main;
  const longGant = GANT_LONG * echMain;
  const coude = ik(epaule[0], epaule[1], pos[0], pos[1], L.bras, avantBras + longGant, 1);
  const aAvantBras = angleDe(coude, pos);
  const poignetDroit = [coude[0] + avantBras * Math.cos(aAvantBras), coude[1] + avantBras * Math.sin(aAvantBras)];
  dessinerPiece('bras-' + sil, epaule, angleDe(epaule, coude), { maillot });
  dessinerPiece('avant-bras-' + sil, coude, aAvantBras - Math.atan2(pw[1], pw[0]));
  if (lev > 0.5) dessinerPiece('main-pouce', poignetDroit, 0, { echelle: echMain });
  else dessinerGant(poignetDroit, aAvantBras, echMain);
  if (vivant) dessinerEffetsBD(centreTete, rotTete, v, sil);
}

// Gant simple (sans doigts) : une moufle arrondie dans l'axe de l'avant-bras, le poing posé sur la prise.
const GANT_LONG = 9; // du poignet au centre du poing
function dessinerGant(poignet, angle, ech) {
  g.save();
  g.translate(poignet[0], poignet[1]);
  g.rotate(angle);
  g.scale(ech, ech);
  const L = GANT_LONG;
  const forme = new Path2D();
  forme.moveTo(-1.5, -3.2);
  forme.bezierCurveTo(2.5, -3.6, L - 3, -4.2, L, -4);
  forme.arc(L, 0, 4, -Math.PI / 2, Math.PI / 2);
  forme.bezierCurveTo(L - 3, 4.2, 2.5, 3.6, -1.5, 3.2);
  forme.closePath();
  g.fillStyle = STYLES_PIECES.gants.f;
  g.fill(forme);
  // poignet du gant (revers) et reflet sur le dos de la main
  g.globalAlpha = 0.18;
  g.fillStyle = '#ffffff';
  g.fillRect(-1.5, -3.3, 1.6, 6.6);
  g.beginPath();
  g.moveTo(2, -2.6);
  g.quadraticCurveTo(L - 2, -3.4, L + 2.2, -2.6);
  g.lineWidth = 0.8;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.globalAlpha = 0.24;
  g.beginPath();
  g.moveTo(2, 2.8);
  g.quadraticCurveTo(L - 2, 3.6, L + 2.6, 2.4);
  g.lineWidth = 1;
  g.strokeStyle = '#000000';
  g.stroke();
  g.restore();
}

// Bouche (pièces de l'illustrateur, dans le repère de la tête) : elle suit la voix et l'effort.
function boucheDuMoment(v, vivant) {
  if (!vivant) return 'fermee';
  if (v.parle > 0.3) return v.voix > 0.42 ? 'ouverte' : v.voix > 0.14 ? 'mi' : 'fermee';
  if (anim.t < anim.vie.souffleJusqua) return 'souffle';
  const p = anim.pose;
  if (v.charge > 0.85 || (p.debout > 0.5 && v.charge > 0.65) || v.fatigue > 0.8) return 'effort';
  return 'fermee';
}

// Effets façon bande dessinée autour de la tête : lignes de voix, sueur, souffle.
function dessinerEffetsBD(centre, rot, v, sil) {
  const bouche = versMonde(centre, rot, pivot('bouche-fermee-' + sil, 'bouche'));
  const t = anim.t, vie = anim.vie;
  // lignes de voix : elles battent avec la voix
  if (v.parle > 0.03) {
    const pos = versMonde(bouche, rot, [2.5, -1]);
    dessinerPiece('effet-voix', pos, rot - 0.12, {
      echelle: 1.5 + 0.9 * v.voix + 0.15 * Math.sin(t * 9),
      alpha: v.parle * (0.75 + 0.25 * v.voix),
    });
  }
  // sueur : des gouttes qui partent du casque quand ça pousse fort ou que la fatigue est là
  const sueur = Math.max(0, v.charge - 0.65) * 2.5 + Math.max(0, v.fatigue - 0.45) * 1.6;
  if (sueur > 0 && anim.rpm > 0 && t > vie.prochaineGoutte) {
    const d = versMonde(centre, rot, [-2 + Math.random() * 8, -6 + Math.random() * 6]);
    vie.gouttes.push({ x: d[0], y: d[1], vx: -45 - Math.random() * 40, vy: -40 - Math.random() * 30, vie: 0.9 });
    vie.prochaineGoutte = t + (0.5 + Math.random() * 0.9) / Math.min(1.5, sueur);
  }
  for (const q of vie.gouttes) { // la pointe de la goutte regarde d'où elle vient
    dessinerPiece('effet-goutte', [q.x, q.y], Math.atan2(-q.vx, q.vy), { echelle: 1.5, alpha: Math.min(1, q.vie * 2) });
  }
  // souffle : une bouffée à chaque expiration quand il récupère après l'effort
  const pff = v.charge < 0.45 && v.fatigue > 0.1;
  if (pff && anim.rpm > 0 && v.parle < 0.1 && t > vie.prochaineBouffee) {
    vie.bouffees.push({ x: bouche[0] + 1.5, y: bouche[1], vx: 22, vy: -6, r: 0, vie: 1.3 });
    vie.prochaineBouffee = t + Math.max(1.3, 3.6 - 2.2 * Math.min(1, v.charge * 0.8 + v.fatigue * 0.5));
    vie.souffleJusqua = t + 0.6;
  }
  for (const b of vie.bouffees) {
    dessinerPiece('effet-souffle', [b.x, b.y], 0, { echelle: 1 + (1.3 - b.vie) * 1.3, alpha: Math.min(1, Math.max(0, b.vie)) });
  }
}

// Queue de cheval : une chaîne de points avec une petite physique (gravité, vent de la vitesse,
// rebond au coup de pédale) ; chaque maillon porte un segment illustré.
const queue = { pts: null, prec: null };
function simulerQueue(q, base, dt, p) {
  const N = 7, lg = 3.9;
  if (!q.pts) {
    q.pts = Array.from({ length: N }, (_, i) => [base[0] - i * lg, base[1] + i * 1.2]);
    q.prec = q.pts.map((v) => [...v]);
  }
  dt = Math.min(dt, 1 / 30);
  const vent = 380 + 4.5 * anim.rpm + 400 * p.sprint;        // la vitesse pousse les cheveux vers l'arrière
  const rebond = Math.sin(anim.angle * 2) * (240 + 520 * p.debout + 420 * p.sprint); // coup de pédale
  const ax = -vent, ay = 300 + rebond;
  q.pts[0] = [...base];
  for (let i = 1; i < N; i++) {
    const v = q.pts[i], o = q.prec[i];
    const nx = v[0] + (v[0] - o[0]) * 0.9 + ax * dt * dt;
    const ny = v[1] + (v[1] - o[1]) * 0.9 + ay * dt * dt;
    q.prec[i] = v;
    q.pts[i] = [nx, ny];
  }
  for (let it = 0; it < 4; it++) {
    for (let i = 1; i < N; i++) {
      const a = q.pts[i - 1], b = q.pts[i];
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      const k = (d - lg) / d;
      if (i === 1) { b[0] -= dx * k; b[1] -= dy * k; } else { a[0] += dx * k * 0.5; a[1] += dy * k * 0.5; b[0] -= dx * k * 0.5; b[1] -= dy * k * 0.5; }
      // un peu de raideur : la mèche garde sa forme et ne plie pas d'un coup
      if (i >= 2) {
        const z = q.pts[i - 2];
        const cx = a[0] + (a[0] - z[0]), cy = a[1] + (a[1] - z[1]);
        b[0] += (cx - b[0]) * 0.12; b[1] += (cy - b[1]) * 0.12;
      }
    }
    q.pts[0] = [...base];
  }
  return q.pts;
}

function dessinerQueueDeCheval(centre, rot) {
  const base = versMonde(centre, rot, [-11, 1.5]); // élastique à l'arrière du crâne
  let pts;
  if (g === scene.getContext('2d')) pts = simulerQueue(queue, base, anim.dt || 1 / 60, anim.pose);
  else { // aperçu figé : on laisse la mèche se poser
    const q = { pts: null, prec: null };
    for (let i = 0; i < 90; i++) pts = simulerQueue(q, base, 1 / 60, anim.pose);
  }
  // du bout vers l'élastique : les segments épais recouvrent les fins
  for (let i = pts.length - 1; i >= 0; i--) {
    const dir = i < pts.length - 1 ? angleDe(pts[i], pts[i + 1]) : angleDe(pts[i - 1], pts[i]);
    dessinerPiece('qdc-seg-' + (i + 1), pts[i], dir);
  }
  dessinerPiece('queue-de-cheval-femme', base, angleDe(pts[0], pts[1]));
}
// Plans du décor : [pièce, vitesse (route = 1), hauteur par rapport à l'horizon, taille]
const PLANS = [['decor-montagnes', 0.04, -26, 0.8], ['decor-collines', 0.1, -14, 0.9], ['decor-campagne', 0.3, 2, 1]];
// Taille des objets : un peu moins que nature (ils sont de l'autre côté de la route), le cycliste mesure environ 100.
const ECHELLE_OBJETS = {
  'objet-arbre': 2.3, 'objet-sapin': 2.7, 'objet-poteau': 2.6, 'objet-maison': 2.6,
  'objet-panneau-cote': 2.3, 'objet-spectateur': 2.2,
};
// Nombre pseudo-aléatoire stable entre 0 et 1 pour un nombre donné (le même caillou au même endroit)
const semis = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const OBJETS = ['objet-arbre', 'objet-arbre', 'objet-sapin', 'objet-sapin', 'objet-sapin', 'objet-poteau', 'objet-poteau', 'objet-maison'];
// Garnit le bord de la route à mesure qu'on avance, et oublie ce qui est passé.
function majObjets(gauche, droite) {
  const vie = anim.vie, d = anim.defil;
  vie.droite = droite;
  if (vie.prochainObjet < d + gauche) vie.prochainObjet = d + gauche + Math.random() * 200;
  while (vie.prochainObjet < d + droite) {
    vie.objets.push({ nom: OBJETS[Math.floor(Math.random() * OBJETS.length)], x: vie.prochainObjet });
    vie.prochainObjet += 220 + Math.random() * 420;
  }
  vie.objets = vie.objets.filter((o) => o.x - d > gauche - 120);
}
// Un objet qui arrive par la droite : panneau avant une côte, spectateurs à la fin.
function placerObjet(nom, ecart = 0) {
  const x = anim.defil + (anim.vie.droite || 300) + 20 + ecart;
  anim.vie.objets = anim.vie.objets.filter((o) => !OBJETS.includes(o.nom) || Math.abs(o.x - x) > 70); // pas d'arbre dans le panneau
  anim.vie.objets.push({ nom, x });
}
function placerSpectateurs() {
  if (anim.vie.spectateurs) return;
  anim.vie.spectateurs = true;
  for (const e of [0, 40, 95]) placerObjet('objet-spectateur', e);
}

function dessinerScene(largeur, hauteur, avecDecor = true) {
  // avec décor : écran d'entraînement ; sans décor : petit aperçu de la tenue, cadré serré
  const ech = avecDecor ? Math.min(largeur / 300, hauteur / 255) : Math.min(largeur / 190, hauteur / 185);
  // vélo centré (il s'étend de -75 à +95 autour du pédalier), quelle que soit la largeur de la scène
  const ox = avecDecor ? largeur / 2 - 10 * ech : largeur * 0.42, oy = hauteur * (avecDecor ? 0.66 : 0.78);
  if (avecDecor) {
    const ciel = g.createLinearGradient(0, 0, 0, hauteur);
    ciel.addColorStop(0, '#18243f');
    ciel.addColorStop(1, '#0d1322');
    g.fillStyle = ciel;
    g.fillRect(0, 0, largeur, hauteur);
    // décor en plans (illustrations) : plus un plan est loin, plus il défile lentement
    const horizon = oy + (SOL - 40) * ech; // bord lointain de la route, à plat
    for (const [nom, vit, dy, taille] of PLANS) {
      const y0 = horizon + dy * ech, e = ech * taille;
      g.save();
      g.translate(0, y0);
      g.scale(e, e);
      for (let x = -((anim.defil * vit) % 1200); x * e < largeur; x += 1200) dessinerPiece(nom, [x, 0]);
      g.restore();
    }
    g.fillStyle = STYLES_PIECES['decor-milieu'].f; // sous la campagne, jusqu'au bas : pas de trou quand la route penche
    g.fillRect(0, horizon + 20 * ech, largeur, hauteur);
  }

  g.save();
  g.translate(ox, oy);
  g.scale(ech, ech);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (avecDecor) {
    // de longues bosses : le vélo monte et descend un peu sur la route, qui penche avec lui
    const d = anim.vie.route, h = reliefRoute(d), penteBosse = (reliefRoute(d + 40) - reliefRoute(d - 40)) / 80;
    g.translate(0, -h);
    g.rotate((-anim.pose.pente * Math.PI) / 180 - penteBosse * 0.6); // la route et le vélo suivent la pente
    // route : le vélo roule dans sa voie ; bord lointain et ligne du centre derrière lui
    const fond = SOL - 30, pres = SOL + 26;
    g.fillStyle = '#1b2538';                       // accotement lointain
    g.fillRect(-3000, fond - 10, 6000, 10);
    g.fillStyle = '#262e40';                       // chaussée
    g.fillRect(-3000, fond, 6000, pres - fond);
    g.fillStyle = '#18202f';                       // bas-côté proche
    g.fillRect(-3000, pres, 6000, 160);
    g.fillStyle = 'rgba(220,226,238,.35)';         // lignes de rive
    g.fillRect(-3000, fond + 1, 6000, 1.6);
    g.fillRect(-3000, pres - 3, 6000, 2.2);
    const pas = 50, dec = anim.defil % pas;
    g.fillStyle = 'rgba(255,214,90,.6)';           // ligne du centre, pointillée
    for (let x = -700 - dec; x < 700; x += pas) g.fillRect(x, SOL - 15, 24, 2.4);
    // texture : petits éclats d'asphalte qui défilent
    const pasT = 37, decT = anim.defil % pasT;
    g.fillStyle = 'rgba(255,255,255,.06)';
    for (let x = -740 - decT, k = 0; x < 740; x += pasT, k++) {
      g.fillRect(x, SOL - 6 + ((k * 7) % 13), 2, 1.2);
      g.fillRect(x + 17, SOL + 8 + ((k * 5) % 11), 2.5, 1.2);
    }
    // objets du bord de la route (arbres, poteaux, panneau de côte, spectateurs) : sur l'accotement lointain
    const gauche = -ox / ech - 60, droite = (largeur - ox) / ech + 60;
    majObjets(gauche, droite);
    for (const o of anim.vie.objets) {
      const x = o.x - anim.defil;
      const saut = o.nom === 'objet-spectateur' ? -Math.abs(Math.sin(anim.t * 5 + o.x)) * 3 : 0;
      dessinerPiece(o.nom, [x, fond - 3 + saut], 0, { echelle: ECHELLE_OBJETS[o.nom] || 2 });
    }
    // cailloux et touffes d'herbe sur l'accotement lointain, semés au hasard (toujours les mêmes au même endroit)
    const pasC = 23, premier = Math.floor((anim.defil + gauche) / pasC);
    for (let n = premier; n * pasC - anim.defil < droite; n++) {
      const h = semis(n), x = n * pasC - anim.defil + h * 14;
      if (h < 0.4) continue;
      if (h < 0.75) { // caillou
        g.fillStyle = STYLES_PIECES['decor-clair'].f;
        g.beginPath();
        g.ellipse(x, fond - 2, 1.5 + semis(n + 0.5) * 2.5, 0.9 + semis(n + 0.7) * 1.1, 0, Math.PI, 2 * Math.PI);
        g.fill();
      } else { // touffe d'herbe
        const t = 4 + semis(n + 0.3) * 5;
        g.fillStyle = STYLES_PIECES['decor-accent'].f;
        g.beginPath();
        g.moveTo(x - 4, fond - 1); g.lineTo(x - 5, fond - 1 - t * 0.8); g.lineTo(x - 1, fond - 3);
        g.lineTo(x, fond - 1 - t); g.lineTo(x + 2, fond - 3); g.lineTo(x + 4, fond - 1 - t * 0.7); g.lineTo(x + 4, fond - 1);
        g.closePath();
        g.fill();
      }
    }
    // premier plan : herbe et cailloux du bas-côté, plus rapides que la route
    for (let x = -((anim.defil * 1.4) % 1200) - 1200; x < droite; x += 1200) dessinerPiece('decor-bas-cote', [x, pres + 34]);
    // lignes de vitesse en sprint
    if (anim.pose.sprint > 0.02) {
      for (let k = 0; k < 7; k++) {
        const y = -125 + k * 21, lg = 30 + (k % 3) * 12;
        const x = -80 - ((anim.defil * 3 + k * 97) % 230);
        dessinerPiece('effet-vitesse', [x - lg, y], 0, { echelle: lg / 40, alpha: anim.pose.sprint * 0.9 });
      }
    }
  } else {
    trait([[-90, SOL], [110, SOL]], 3, '#3a4560');
  }
  dessinerCycliste(anim.angle);
  g.restore();
}

function dessiner() {
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  dessinerScene(W, H);
}

// Petit aperçu statique de la tenue sur l'accueil
function dessinerApercuTenue() {
  const c = $('apercu-cycliste');
  const r = c.getBoundingClientRect();
  if (!r.width) return;
  const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * dpr);
  c.height = Math.round(r.height * dpr);
  const sauve = { g, pose: { ...anim.pose }, angle: anim.angle, cible: anim.cible };
  g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, r.width, r.height);
  anim.cible = poseCible(normaliserSegment({ effort: 6 }));
  Object.assign(anim.pose, anim.cible);
  anim.angle = 0.6;
  dessinerScene(r.width, r.height, false);
  g = sauve.g;
  Object.assign(anim, { pose: sauve.pose, angle: sauve.angle, cible: sauve.cible });
}

