'use strict';
/* Module de l'appareil : vélo de route.
   Terrains, conseils de forme, tenue du cycliste et animation (Canvas 2D).
   Un autre appareil (rameur, elliptique, tapis) fournirait un fichier du même modèle. */

const APPAREIL = {
  id: 'velo',
  nom: 'Vélo',
  unite: 'RPM',
  cadenceDefaut: 85,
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
    facile:    { effort: 3,  resistance: 3, cadence: [85, 95],   terrain: 'plat' },
    soutenu:   { effort: 5,  resistance: 5, cadence: [85, 95],   terrain: 'faux-plat' },
    difficile: { effort: 8,  resistance: 7, cadence: [85, 95],   terrain: 'faux-plat' },
    max:       { effort: 10, resistance: 6, cadence: [100, 110], terrain: 'plat' },
  },
  recups: {
    facile:  { effort: 2, resistance: 2, cadence: [75, 85], terrain: 'plat' },
    soutenu: { effort: 5, resistance: 4, cadence: [85, 95], terrain: 'plat' },
  },
  // Variante debout d'un effort : en côte, un cran de résistance de plus, cadence plus basse.
  debout: (seg) => ({ position: 'debout', terrain: 'montee', resistance: Math.min(10, seg.resistance + 1), cadence: [70, 80] }),
  // Conseils de forme, par contexte (tirés au hasard, sans répéter les plus récents).
  conseils: {
    plat: [
      'Épaules basses, loin des oreilles.',
      "Coudes vers l'intérieur, légèrement fléchis.",
      'Relâche ta prise sur le guidon.',
      'Regarde devant, allonge la nuque.',
      'Poitrine ouverte, respire.',
      'Nombril vers la colonne, engage le centre.',
      'Dos long et plat.',
      'Pousse dans les talons, pieds à plat.',
      'Genoux bien alignés, comme sur des rails.',
      'Pédale en cercle : pousse et tire.',
      'Desserre les orteils.',
    ],
    effort: [
      'Fixe le bassin, zéro rebond.',
      'Poids dans les jambes, pas sur les mains.',
      'Nombril vers la colonne, engage le centre.',
      "Trouve ta zone inconfortable, c'est là que tu progresses.",
      'Ne pense pas à la fin, reste dans ce coup de pédale.',
      'Fais confiance à ton entraînement, tiens bon !',
      "C'est difficile, mais tu es capable !",
    ],
    montee: [
      'Ancre-toi dans la selle, pousse avec les fessiers.',
      'Fixe le bassin, zéro rebond.',
      'Poids dans les jambes, pas sur les mains.',
      'Dos long, poitrine ouverte, respire.',
      "C'est difficile, mais tu es capable !",
      'Ne pense pas à la fin, reste dans ce coup de pédale.',
    ],
    debout: [
      'Hanches au-dessus de la selle.',
      "Debout sur les pédales, hanches vers l'arrière.",
      'Poids dans les jambes, pas sur les mains.',
      'Regarde devant, allonge la nuque.',
      'Genoux bien alignés, comme sur des rails.',
    ],
    sprint: [
      'Garde la cadence, lâche rien !',
      'Un coup de pédale de plus à chaque seconde !',
      'Fixe le bassin, zéro rebond.',
      'Coudes fléchis, épaules basses.',
      'Haut du corps calme, tout dans les jambes.',
    ],
    recup: [
      'Scanne ta posture, de la tête aux pieds.',
      "Souffle fort, prends une gorgée d'eau.",
      "Une gorgée d'eau, garde les jambes en mouvement.",
      'Détends la mâchoire, relâche le front.',
      'Laisse redescendre le cœur.',
      'Épaules basses, loin des oreilles.',
    ],
    echauffement: [
      'Commence léger, réveille tes jambes.',
      'Laisse ta journée à la porte, ce moment-là est pour toi.',
      'Vérifie tes sangles, genoux alignés.',
      'Inspire par le nez, expire par la bouche.',
      'Pédale en cercle : pousse et tire.',
    ],
    calme: [
      'Enlève la résistance, laisse tourner les jambes.',
      'Ralentis le souffle, fais redescendre le cœur.',
      'Scanne ta posture, de la tête aux pieds.',
      'Détends la mâchoire, relâche les épaules.',
    ],
    cardio: [
      'Inspire par le nez, expire fort par la bouche.',
      'Épaules basses, loin des oreilles.',
      'Relâche ta prise sur le guidon.',
      'Dos long et plat.',
      'Pédale en cercle : pousse et tire.',
      'Genoux bien alignés, comme sur des rails.',
      'Détends la mâchoire, relâche le front.',
      "Une gorgée d'eau, garde les jambes en mouvement.",
      'Scanne ta posture, de la tête aux pieds.',
      'Ne pense pas à la fin, reste dans ce coup de pédale.',
    ],
  },
};

function contexteConseil(s) {
  if (s.libre) return 'cardio';
  if (s.nom.startsWith('Échauffement')) return 'echauffement';
  if (s.nom.startsWith('Retour au calme')) return 'calme';
  if (s.position === 'debout') return 'debout';
  if (s.intensite === 'sprint') return 'sprint';
  if (s.intensite === 'recup') return 'recup';
  if (s.terrain.startsWith('montee')) return 'montee';
  if (s.intensite === 'effort') return 'effort';
  return 'plat';
}

// Posture pour la voix : seulement « debout » (la prise des mains est au choix du cycliste).
function postureParlee(s) {
  return s.position === 'debout' && !s.libre ? 'debout' : '';
}
// Version courte pour l'écran (« debout · R8 · 70–80 »)
function resumeEcran(s) {
  if (s.libre) return 'à ton rythme';
  const p = [];
  if (s.position === 'debout') p.push('debout');
  p.push(`R${s.resistance}`);
  p.push(s.cadence[0] === s.cadence[1] ? `${s.cadence[0]}` : `${s.cadence[0]}–${s.cadence[1]}`);
  return p.join(' · ');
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
};
// Prises sur le guidon de route (vue de côté) : choisies par l'animation, sans valeur de consigne.
const PRISES = { centre: [52, -70], cocottes: [61, -72], bas: [59, -52] };
// tibia : du genou à la cheville (le pied ajoute la distance jusqu'à la pédale)
const L = { cuisse: 52, tibia: 47, bras: 31, avantBras: 30, tronc: 50, manivelle: 17 };
const SOL = VELO.roueArr[1] + VELO.rayon; // y de la route

function poseCible(s) {
  const debout = s.position === 'debout';
  let hx = -22, hy = -80, allonge = 0.9; // allonge : bras plus ou moins tendus
  if (debout) { hx = 2; hy = -87; allonge = 0.86; }
  else if (s.intensite === 'sprint') { hx = -20; allonge = 0.82; }
  else if (s.terrain.startsWith('montee')) { hx = -25; hy = -79; }
  // position naturelle des mains : centre en récupération, en bas pour un sprint assis, cocottes sinon
  const prise = s.intensite === 'recup' ? 'centre' : s.intensite === 'sprint' && !debout ? 'bas' : 'cocottes';
  if (prise === 'bas') allonge = Math.min(allonge, 0.84);
  const [mx, my] = PRISES[prise];
  return {
    hx, hy, allonge, mx, my, debout: debout ? 1 : 0,
    pente: APPAREIL.terrains[s.terrain].pente,
    couleur: hexVersRgb(COULEURS[s.intensite]),
    sprint: s.intensite === 'sprint' ? 1 : 0,
    rpm: (s.cadence[0] + s.cadence[1]) / 2,
  };
}

const anim = {
  rpm: 0, angle: 0, defil: 0, t: 0,
  pose: { hx: -22, hy: -80, allonge: 0.9, mx: 61, my: -72, debout: 0, pente: 0, couleur: [46, 204, 113], sprint: 0 },
  cible: null,
};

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
}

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
const entre = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
function trait(pts, largeur, couleur) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.lineWidth = largeur;
  g.strokeStyle = couleur;
  g.stroke();
}
// Forme galbée le long d'un membre, de a vers b. profil : [[t, côté +, côté −], …] ; le côté +
// est à gauche du sens a→b (pour un membre qui descend vers l'avant : le dessous / l'arrière).
function membre(a, b, profil, couleur) {
  const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
  const px = -dy / n, py = dx / n;
  const pt = (t, d) => [a[0] + dx * t + px * d, a[1] + dy * t + py * d];
  const cote1 = profil.map(([t, plus]) => pt(t, plus));
  const cote2 = profil.map(([t, , moins]) => pt(t, -moins)).reverse();
  contourLisse([...cote1, ...cote2], couleur);
}
// Remplit un contour fermé lissé (courbes passant par le milieu des côtés).
function contourLisse(pts, couleur) {
  const m = (i) => { const p1 = pts[i % pts.length], p2 = pts[(i + 1) % pts.length]; return [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2]; };
  g.beginPath();
  g.moveTo(...m(0));
  for (let i = 1; i <= pts.length; i++) g.quadraticCurveTo(...pts[i % pts.length], ...m(i));
  g.closePath();
  g.fillStyle = couleur;
  g.fill();
}
const eclaircir = (hex, f) => rgb(hexVersRgb(hex).map((v) => v + (255 - v) * f));

function disque(p, r, couleur) {
  g.beginPath();
  g.arc(p[0], p[1], r, 0, Math.PI * 2);
  g.fillStyle = couleur;
  g.fill();
}

function dessinerRoue(centre, rot) {
  const [cx, cy] = centre;
  const R = VELO.rayon;
  g.beginPath();
  g.arc(cx, cy, R - 2, 0, Math.PI * 2);
  g.lineWidth = 5;
  g.strokeStyle = '#11151f'; // pneu
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, R - 6, 0, Math.PI * 2);
  g.lineWidth = 3;
  g.strokeStyle = '#7d889f'; // jante
  g.stroke();
  for (let k = 0; k < 8; k++) {
    const a = rot + (k * Math.PI) / 4;
    trait([[cx, cy], [cx + (R - 7) * Math.cos(a), cy + (R - 7) * Math.sin(a)]], 0.8, '#9aa5bb');
  }
  disque(centre, 3, '#c9d2e3');
}

function dessinerVelo() {
  const cadre = '#d5dce9';
  const { roueArr, roueAv, selle, tete, douille } = VELO;
  const rot = anim.defil / VELO.rayon; // les roues tournent avec la route
  dessinerRoue(roueArr, rot);
  dessinerRoue(roueAv, rot);
  // plateau
  g.beginPath();
  g.arc(0, 0, 10, 0, Math.PI * 2);
  g.lineWidth = 2.5;
  g.strokeStyle = '#8f9ab0';
  g.stroke();
  trait([[0, 0], roueArr], 1.5, '#6c7790'); // chaîne (simplifiée)
  // cadre
  trait([[0, 0], roueArr], 4, cadre);    // base
  trait([selle, roueArr], 3.5, cadre);   // haubans
  trait([[0, 0], selle], 5, cadre);      // tube de selle
  trait([selle, tete], 5, cadre);        // tube horizontal
  trait([[0, 0], douille], 6, cadre);    // tube diagonal
  trait([tete, douille], 6, cadre);      // douille de direction
  trait([douille, [57, -26], roueAv], 4, cadre); // fourche
  // tige et selle
  trait([selle, [-17, -72]], 4, '#8f9ab0');
  trait([[-30, -75], [-8, -74]], 6, '#2a2f3a');
  // potence et cintre (vue de côté : dessus, cocotte, courbe du bas)
  trait([tete, [52, -70]], 4.5, cadre);
  g.beginPath();
  g.moveTo(52, -70);
  g.lineTo(60, -71);
  g.quadraticCurveTo(68, -70, 66, -60);
  g.quadraticCurveTo(64, -50, 56, -51);
  g.lineWidth = 4;
  g.strokeStyle = '#2a2f3a';
  g.stroke();
  trait([[59, -71], [64, -76]], 5, '#2a2f3a'); // cocotte
  disque([0, 0], 4.5, cadre);
}

function dessinerJambe(hanche, angle, proche, femme) {
  const f = proche ? 1 : 0.62;
  const cuissard = ombre(tenue.cuissard, f), peau = ombre(tenue.peau, f), soulier = ombre(tenue.souliers, f);
  const pedale = [L.manivelle * Math.cos(angle), L.manivelle * Math.sin(angle)];
  // la plante du pied sur la pédale ; la cheville bouge : talon plus bas en poussée (avant), plus haut en tirant
  const phi = 0.2 - 0.25 * Math.cos(angle);
  const cf = Math.cos(phi), sf = Math.sin(phi);
  const pied = (x, y) => [pedale[0] + x * cf - y * sf, pedale[1] + x * sf + y * cf];
  const chevilleCible = pied(-10, -5);
  const genou = ik(hanche[0], hanche[1], chevilleCible[0], chevilleCible[1], L.cuisse, L.tibia, -1);
  // si la cheville est hors de portée, elle s'arrête au bout du tibia
  const vx = chevilleCible[0] - genou[0], vy = chevilleCible[1] - genou[1], n = Math.hypot(vx, vy) || 1;
  const cheville = [genou[0] + (vx / n) * Math.min(n, L.tibia), genou[1] + (vy / n) * Math.min(n, L.tibia)];
  const dec = [cheville[0] - chevilleCible[0], cheville[1] - chevilleCible[1]];
  const piedR = (x, y) => { const q = pied(x, y); return [q[0] + dec[0], q[1] + dec[1]]; };
  // manivelle et pédale
  const metal = proche ? '#d5dce9' : '#6b7690';
  trait([[0, 0], pedale], 4.5, metal);
  trait([[pedale[0] - 6, pedale[1] + 1], [pedale[0] + 6, pedale[1] + 1]], 3.5, metal);
  // mollet galbé (côté arrière), puis cuisse galbée en cuissard (quadriceps dessus, ischios dessous)
  const k = femme ? 0.94 : 1;
  membre(genou, cheville, [[0, 4.6 * k, 4.4 * k], [0.3, 6 * k, 4 * k], [0.62, 4.4 * k, 3.2 * k], [1, 2.7, 2.7]], peau);
  disque(genou, 4.6, peau);
  // le cuissard s'arrête juste au-dessus du genou
  membre(hanche, genou, femme
    ? [[0, 8.2, 7.2], [0.35, 7.8, 8], [0.7, 6.3, 6.5], [0.88, 5.2, 5.3], [0.93, 4.6, 4.6]]
    : [[0, 8, 7.4], [0.35, 7.6, 8.4], [0.7, 6.3, 6.9], [0.88, 5.4, 5.5], [0.93, 4.8, 4.8]], cuissard);
  // soulier : la plante sur la pédale, le talon en arrière
  contourLisse([piedR(-13, -3), piedR(-9, -6.5), piedR(-3, -5.5), piedR(4, -3.2), piedR(7.5, -0.8),
    piedR(6, 1.6), piedR(-6, 1.8), piedR(-13.5, 1.2)], soulier);
}

function dessinerCycliste(angle) {
  const p = anim.pose;
  const maillot = rgb(p.couleur);
  // respiration : léger mouvement du tronc, plus rapide quand l'effort monte
  const periode = p.sprint > 0.5 ? 1.6 : 3.4;
  const souffle = Math.sin((anim.t * 2 * Math.PI) / periode);
  // debout : la hanche suit un peu le coup de pédale
  const hanche = [
    p.hx + p.debout * 1.5 * Math.sin(angle * 2),
    p.hy + p.debout * 1.5 * Math.cos(angle * 2) + souffle * 0.4,
  ];
  const main = [p.mx, p.my];
  const brasTot = L.bras + L.avantBras;
  // l'épaule se place pour que la main atteigne la prise, bras plus ou moins tendus
  const epaule = ik(hanche[0], hanche[1], main[0], main[1], L.tronc, brasTot * (p.allonge + souffle * 0.012), -1);
  const ux = (epaule[0] - hanche[0]) / L.tronc, uy = (epaule[1] - hanche[1]) / L.tronc;
  const centreTete = [epaule[0] + ux * 12 + 6, epaule[1] + uy * 12 - 4];

  const femme = tenue.silhouette === 'femme';
  const nx = -uy, ny = ux; // perpendiculaire au tronc, côté poitrine
  // la tête regarde devant (presque à l'horizontale), quelle que soit l'inclinaison du dos
  const rotTete = 0.4 + 0.15 * (Math.atan2(uy, ux) + 0.75);

  dessinerJambe(hanche, angle + Math.PI, false, femme); // jambe éloignée
  dessinerVelo();
  // tronc galbé (côté + : poitrine et ventre ; côté − : dos), taille plus fine pour la silhouette femme
  membre(hanche, epaule, femme
    ? [[0, 8, 8.4], [0.35, 6, 6.8], [0.6, 7.2, 7], [0.8, 8, 7.6], [0.95, 7, 7.8], [1.06, 3.5, 5]]
    : [[0, 8.4, 8.6], [0.35, 8, 8], [0.7, 9, 9], [0.95, 8.4, 9.4], [1.06, 4, 5.5]], maillot);
  if (femme) {
    // poitrine : galbe sur le devant du tronc
    const c = entre(hanche, epaule, 0.76);
    g.beginPath();
    g.ellipse(c[0] + nx * 6.8, c[1] + ny * 6.8, 6.3, 5.2, Math.atan2(uy, ux), 0, Math.PI * 2);
    g.fillStyle = maillot;
    g.fill();
  }
  // fessiers sur la selle
  g.beginPath();
  g.ellipse(hanche[0] - 2, hanche[1] + 0.5, femme ? 9.6 : 8.6, femme ? 8.4 : 7.8, -0.15, 0, Math.PI * 2);
  g.fillStyle = tenue.cuissard;
  g.fill();
  if (femme) dessinerQueueDeCheval(centreTete, rotTete);
  // tête, visage de profil (lunettes), casque aérodynamique
  disque(centreTete, 10, tenue.peau);
  dessinerVisage(centreTete, rotTete);
  dessinerCasque(centreTete, rotTete);
  dessinerJambe(hanche, angle, true, femme); // jambe proche
  const coude = ik(epaule[0], epaule[1], main[0], main[1], L.bras, L.avantBras, 1);
  const kb = femme ? 0.9 : 1;
  // bras galbé : épaule arrondie, biceps, avant-bras
  membre(epaule, coude, [[0, 5.6 * kb, 5.6 * kb], [0.3, 5.4 * kb, 4.8 * kb], [1, 3.7 * kb, 3.7 * kb]], tenue.peau);
  membre(coude, main, [[0, 3.7 * kb, 3.7 * kb], [0.3, 4.1 * kb, 3.7 * kb], [1, 2.8, 2.8]], tenue.peau);
  if (!femme) membre(epaule, entre(epaule, coude, 0.55), [[0, 6.4, 6.4], [1, 5.6, 5.6]], maillot); // manche courte
  disque(main, 5, tenue.gants);
}

// Visage de profil : oreille, nez, bouche, lunettes de vélo enveloppantes ; cheveux à la nuque.
function dessinerVisage(centre, rot) {
  g.save();
  g.translate(centre[0], centre[1]);
  g.rotate(rot - 0.25); // même repère que le casque : +x vers l'avant
  const peauOmbre = ombre(tenue.peau, 0.8);
  // cheveux à la nuque
  g.beginPath();
  g.ellipse(-8.6, 2.6, 2.8, 2.6, 0.3, 0, Math.PI * 2);
  g.fillStyle = tenue.cheveux;
  g.fill();
  // oreille
  g.beginPath();
  g.ellipse(-0.8, 4.6, 2.1, 2.8, 0.15, 0, Math.PI * 2);
  g.fillStyle = peauOmbre;
  g.fill();
  g.beginPath();
  g.arc(-0.5, 4.6, 1, -1.2, 1.4);
  g.lineWidth = 0.7;
  g.strokeStyle = ombre(tenue.peau, 0.62);
  g.stroke();
  // nez
  g.beginPath();
  g.moveTo(9.5, 1.6);
  g.quadraticCurveTo(11.4, 3.4, 11.7, 4.6);
  g.quadraticCurveTo(10.6, 5.6, 8.7, 5.6);
  g.closePath();
  g.fillStyle = tenue.peau;
  g.fill();
  // bouche
  trait([[6.6, 7.4], [7.7, 7.1]], 0.8, ombre(tenue.peau, 0.55));
  // branche et verres des lunettes
  trait([[5.6, 2.6], [-0.5, 3.2]], 1.1, '#1b1f2a');
  g.beginPath();
  g.moveTo(5.2, 1.6);
  g.lineTo(10.4, 1.8);
  g.quadraticCurveTo(10.6, 3.4, 9.8, 4.1);
  g.quadraticCurveTo(7.6, 4.6, 5.6, 3.8);
  g.closePath();
  const verre = g.createLinearGradient(5, 1.5, 10.5, 4.2);
  verre.addColorStop(0, '#1d2638');
  verre.addColorStop(1, '#35507a');
  g.fillStyle = verre;
  g.fill();
  trait([[6.4, 2.5], [9.6, 2.6]], 0.6, 'rgba(160,215,255,.65)'); // reflet
  g.restore();
}

// Casque aérodynamique : coque en goutte d'eau, pointe vers l'arrière, aérations, visière et sangle.
function dessinerCasque(centre, rot) {
  g.save();
  g.translate(centre[0], centre[1]);
  g.rotate(rot);
  g.rotate(-0.25); // coque à plat dans l'axe du regard
  g.beginPath();
  g.moveTo(12, 1);
  g.bezierCurveTo(12.5, -8, 6, -12.5, -2, -12.5);  // avant et dessus
  g.bezierCurveTo(-11, -12.5, -18, -7, -25, 2.5); // dos qui s'étire vers la pointe
  g.quadraticCurveTo(-17, 4, -11, 4);             // dessous de la pointe
  g.lineTo(-10, 1.5);
  g.lineTo(9, 1.5);
  g.closePath();
  g.fillStyle = tenue.casque;
  g.fill();
  // reflet sur la coque
  g.beginPath();
  g.moveTo(8, -8);
  g.quadraticCurveTo(0, -12, -10, -10);
  g.lineWidth = 1.6;
  g.strokeStyle = 'rgba(255,255,255,.35)';
  g.stroke();
  // fentes d'aération
  g.fillStyle = 'rgba(10,14,24,.55)';
  for (const [x, y, l] of [[3, -10.3, 5], [-4, -10.6, 5], [-11, -8.4, 4.5]]) {
    g.beginPath();
    g.ellipse(x, y, l / 2, 1.1, -0.08 + x * -0.012, 0, Math.PI * 2);
    g.fill();
  }
  // visière courte
  g.beginPath();
  g.moveTo(9.5, 0.2);
  g.quadraticCurveTo(12.5, -0.4, 13.4, 1.4);
  g.lineWidth = 1.6;
  g.strokeStyle = ombre(tenue.casque, 0.45);
  g.stroke();
  g.restore();
}

// Queue de cheval : une chaîne de points avec une petite physique (gravité, vent de la vitesse,
// rebond au coup de pédale), dessinée en forme ondulée à deux tons, élastique et mèches libres.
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
  const r = rot - 0.25;
  const cr = Math.cos(r), sr = Math.sin(r);
  const monde = (x, y) => [centre[0] + x * cr - y * sr, centre[1] + x * sr + y * cr];
  const base = monde(-13, 3.5);
  let pts;
  if (g === scene.getContext('2d')) pts = simulerQueue(queue, base, anim.dt || 1 / 60, anim.pose);
  else { // aperçu figé : on laisse la mèche se poser
    const q = { pts: null, prec: null };
    for (let i = 0; i < 90; i++) pts = simulerQueue(q, base, 1 / 60, anim.pose);
  }
  // forme : épaisse près de l'élastique, renflée au milieu, effilée au bout
  const larg = [3.4, 3.9, 4.2, 3.9, 3.2, 2.2, 0.6];
  const gauche = [], droite = [];
  pts.forEach((q, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
    const ond = Math.sin(i * 1.3 + anim.t * 2) * 0.5; // léger ondulé
    gauche.push([q[0] - (dy / n) * (larg[i] + ond), q[1] + (dx / n) * (larg[i] + ond)]);
    droite.push([q[0] + (dy / n) * (larg[i] - ond), q[1] - (dx / n) * (larg[i] - ond)]);
  });
  contourLisse([...gauche, ...droite.reverse()], tenue.cheveux);
  // mèches plus claires et plus foncées le long de la queue
  const ligne = (decal, l, couleur, de = 1) => {
    g.beginPath();
    pts.slice(de, -1).forEach((q, i) => {
      const j = i + de, a = pts[j - 1], b = pts[j + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1;
      const pt = [q[0] - (dy / n) * decal * larg[j] / 4, q[1] + (dx / n) * decal * larg[j] / 4];
      if (i === 0) g.moveTo(...pt); else g.lineTo(...pt);
    });
    g.lineWidth = l;
    g.strokeStyle = couleur;
    g.stroke();
  };
  ligne(-1.6, 1, eclaircir(tenue.cheveux, 0.35));
  ligne(0.4, 0.8, eclaircir(tenue.cheveux, 0.22), 2);
  ligne(2, 0.9, ombre(tenue.cheveux, 0.7));
  // mèches libres sur la nuque et élastique
  g.beginPath();
  g.moveTo(...monde(-10, 5));
  g.quadraticCurveTo(...monde(-11, 9), ...monde(-9, 11));
  g.moveTo(...monde(-7.5, 5.5));
  g.quadraticCurveTo(...monde(-8, 8.5), ...monde(-6.4, 10));
  g.lineWidth = 0.9;
  g.strokeStyle = tenue.cheveux;
  g.stroke();
  disque(base, 2.4, ombre(tenue.casque, 0.7));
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
    // collines lointaines (parallaxe lente)
    for (const [vit, haut, coul, amp] of [[0.04, 0.5, '#1a2643', 26], [0.1, 0.58, '#1f2d4d', 18]]) {
      g.beginPath();
      g.moveTo(0, hauteur);
      for (let x = 0; x <= largeur; x += 8) {
        const X = x / ech + anim.defil * vit;
        g.lineTo(x, hauteur * haut - amp * ech * (0.6 * Math.sin(X / 90) + 0.4 * Math.sin(X / 37 + 1)));
      }
      g.lineTo(largeur, hauteur);
      g.closePath();
      g.fillStyle = coul;
      g.fill();
    }
  }

  g.save();
  g.translate(ox, oy);
  g.scale(ech, ech);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (avecDecor) {
    g.rotate((-anim.pose.pente * Math.PI) / 180); // la route et le vélo suivent la pente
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
    // bornes de l'autre côté de la route
    const pasB = 150, decB = anim.defil % pasB;
    for (let x = -750 - decB; x < 750; x += pasB) {
      trait([[x, fond - 4], [x, fond - 16]], 2.6, '#55617c');
      trait([[x, fond - 15], [x, fond - 11.5]], 2.6, '#ff9230');
    }
    // lignes de vitesse en sprint
    if (anim.pose.sprint > 0.02) {
      g.globalAlpha = anim.pose.sprint * 0.55;
      for (let k = 0; k < 7; k++) {
        const y = -125 + k * 21;
        const x = -80 - ((anim.defil * 3 + k * 97) % 230);
        trait([[x, y], [x - 30 - (k % 3) * 12, y]], 2.5, '#dfe6f5');
      }
      g.globalAlpha = 1;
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

