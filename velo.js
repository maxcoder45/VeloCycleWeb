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
const L = { cuisse: 52, tibia: 54, bras: 31, avantBras: 30, tronc: 50, manivelle: 17 };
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

function dessinerJambe(hanche, angle, proche) {
  const f = proche ? 1 : 0.62;
  const cuissard = ombre(tenue.cuissard, f), peau = ombre(tenue.peau, f), soulier = ombre(tenue.souliers, f);
  const pied = [L.manivelle * Math.cos(angle), L.manivelle * Math.sin(angle)];
  const genou = ik(hanche[0], hanche[1], pied[0], pied[1], L.cuisse, L.tibia, -1);
  // si la pédale est hors de portée, le pied s'arrête au bout du tibia
  const vx = pied[0] - genou[0], vy = pied[1] - genou[1], n = Math.hypot(vx, vy) || 1;
  const cheville = [genou[0] + (vx / n) * Math.min(n, L.tibia), genou[1] + (vy / n) * Math.min(n, L.tibia)];
  // manivelle et pédale
  const metal = proche ? '#d5dce9' : '#6b7690';
  trait([[0, 0], pied], 4.5, metal);
  trait([[pied[0] - 6, pied[1]], [pied[0] + 6, pied[1]]], 3.5, metal);
  // cuisse en cuissard, mollet nu, soulier
  trait([hanche, genou], 13, cuissard);
  trait([genou, cheville], 9.5, peau);
  trait([genou, entre(genou, cheville, 0.12)], 10, cuissard); // bas du cuissard au genou
  trait([[cheville[0] - 4, cheville[1] - 2], [cheville[0] + 10, cheville[1] + 1]], 7, soulier);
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
  const rotTete = Math.atan2(uy, ux) + Math.PI / 2 - 0.35;

  dessinerJambe(hanche, angle + Math.PI, false); // jambe éloignée
  dessinerVelo();
  // tronc : maillot ou camisole, avec le cuissard à la taille
  trait([hanche, epaule], femme ? 16.5 : 18, maillot);
  if (femme) {
    // poitrine : léger galbe sur le devant du tronc
    const c = entre(hanche, epaule, 0.76);
    g.beginPath();
    g.ellipse(c[0] + nx * 6.8, c[1] + ny * 6.8, 6.3, 5.2, Math.atan2(uy, ux), 0, Math.PI * 2);
    g.fillStyle = maillot;
    g.fill();
  }
  disque(hanche, 9, tenue.cuissard);
  if (femme) dessinerQueueDeCheval(centreTete, rotTete);
  // tête sans visage et casque aérodynamique
  disque(centreTete, 10, tenue.peau);
  dessinerCasque(centreTete, rotTete);
  dessinerJambe(hanche, angle, true); // jambe proche
  const coude = ik(epaule[0], epaule[1], main[0], main[1], L.bras, L.avantBras, 1);
  if (femme) {
    // camisole : bras nu jusqu'à l'épaule
    trait([epaule, coude], 7.5, tenue.peau);
    trait([coude, main], 6.8, tenue.peau);
  } else {
    // maillot : manche courte, avant-bras nu
    trait([epaule, coude], 8.5, tenue.peau);
    trait([epaule, entre(epaule, coude, 0.55)], 10, maillot);
    trait([coude, main], 7.5, tenue.peau);
  }
  disque(main, 5, tenue.gants);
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
  g.moveTo(9, -1.5);
  g.quadraticCurveTo(14.5, -2.5, 15.5, 1.5);
  g.lineWidth = 2.2;
  g.strokeStyle = '#1b1f2a';
  g.stroke();
  g.restore();
}

// Queue de cheval : sort sous l'arrière du casque et se balance avec le pédalage.
function dessinerQueueDeCheval(centre, rot) {
  const p = anim.pose;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const monde = (x, y) => [centre[0] + x * cr - y * sr, centre[1] + x * sr + y * cr];
  const base = monde(-12, 4);
  // balancement : suit le coup de pédale, plus ample debout et quand la cadence monte
  const ampl = 0.12 + 0.18 * p.debout + 0.1 * borner((anim.rpm - 60) / 60, 0, 1);
  const bal = Math.sin(anim.angle * 2) * ampl + Math.sin(anim.t * 1.7) * 0.04;
  const dir = Math.PI * 0.9 + bal; // vers l'arrière et un peu vers le bas
  const lg = 19;
  const milieu = [base[0] + Math.cos(dir - 0.25) * lg * 0.5, base[1] + Math.sin(dir - 0.25) * lg * 0.5];
  const bout = [base[0] + Math.cos(dir) * lg, base[1] + Math.sin(dir) * lg + 3];
  for (const [l, f] of [[7, 0], [5.5, 0.35], [3.5, 0.65], [1.8, 0.85]]) {
    g.beginPath();
    g.moveTo(...entre(base, milieu, f));
    g.quadraticCurveTo(...milieu, ...entre(milieu, bout, f));
    g.lineTo(...bout);
    g.lineWidth = l;
    g.strokeStyle = tenue.cheveux;
    g.stroke();
  }
  // nuque et élastique
  disque(monde(-8, 4), 4.5, tenue.cheveux);
  disque(base, 2.6, ombre(tenue.casque, 0.7));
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
    // route
    g.fillStyle = '#262e40';
    g.fillRect(-3000, SOL, 6000, 140);
    g.fillStyle = '#3a4560';
    g.fillRect(-3000, SOL - 2, 6000, 4);
    const pas = 50, dec = anim.defil % pas;
    g.fillStyle = 'rgba(220,226,238,.55)';
    for (let x = -700 - dec; x < 700; x += pas) g.fillRect(x, SOL + 26, 24, 3);
    // bornes au bord de la route
    const pasB = 150, decB = anim.defil % pasB;
    for (let x = -750 - decB; x < 750; x += pasB) {
      trait([[x, SOL - 1], [x, SOL - 16]], 3, '#55617c');
      trait([[x, SOL - 15], [x, SOL - 11]], 3, '#ff9230');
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

