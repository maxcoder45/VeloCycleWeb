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
      "Respire avec le coup de pédale.",
      "Les épaules restent basses, même quand ça brûle.",
      "C'est là que ça se passe, reste avec moi !",
      "Ça brûle ? C'est normal, c'est le progrès.",
      "Garde ta cadence, ne lâche pas le rythme.",
      "Mains légères, jambes lourdes.",
    ],
    montee: [
      'Ancre-toi dans la selle, pousse avec les fessiers.',
      'Fixe le bassin, zéro rebond.',
      'Poids dans les jambes, pas sur les mains.',
      'Dos long, poitrine ouverte, respire.',
      "C'est difficile, mais tu es capable !",
      'Ne pense pas à la fin, reste dans ce coup de pédale.',
      "Grosse côte, petits pas : garde la cadence régulière.",
      "Pousse vers le bas, tire vers le haut.",
      "La côte finit toujours par finir !",
      "Respire profondément, la montée se gère.",
    ],
    debout: [
      'Hanches au-dessus de la selle.',
      "Debout sur les pédales, hanches vers l'arrière.",
      'Poids dans les jambes, pas sur les mains.',
      'Regarde devant, allonge la nuque.',
      'Genoux bien alignés, comme sur des rails.',
      "Laisse le vélo se balancer un peu sous toi.",
      "Le centre engagé, pas de rebond.",
      "Respire, garde les bras souples.",
    ],
    sprint: [
      'Garde la cadence, lâche rien !',
      'Un coup de pédale de plus à chaque seconde !',
      'Fixe le bassin, zéro rebond.',
      'Coudes fléchis, épaules basses.',
      'Haut du corps calme, tout dans les jambes.',
      "Jambes rapides, haut du corps immobile !",
      "Tout dans les jambes, rien dans les épaules !",
      "Plus vite, plus vite !",
      "Tu voles, là !",
    ],
    recup: [
      'Scanne ta posture, de la tête aux pieds.',
      "Souffle fort, prends une gorgée d'eau.",
      "Une gorgée d'eau, garde les jambes en mouvement.",
      'Détends la mâchoire, relâche le front.',
      'Laisse redescendre le cœur.',
      'Épaules basses, loin des oreilles.',
      "Profites-en, tu l'as mérité.",
      "Laisse tomber les épaules, secoue les mains.",
      "Respire lentement, ça va revenir.",
      "Prépare-toi mentalement pour le prochain.",
    ],
    echauffement: [
      'Commence léger, réveille tes jambes.',
      'Laisse ta journée à la porte, ce moment-là est pour toi.',
      'Vérifie tes sangles, genoux alignés.',
      'Inspire par le nez, expire par la bouche.',
      'Pédale en cercle : pousse et tire.',
      "Monte la cadence petit à petit.",
      "Réveille les hanches, les genoux, les chevilles.",
      "On construit le moteur, tranquillement.",
    ],
    calme: [
      'Enlève la résistance, laisse tourner les jambes.',
      'Ralentis le souffle, fais redescendre le cœur.',
      'Scanne ta posture, de la tête aux pieds.',
      'Détends la mâchoire, relâche les épaules.',
      "Bravo pour ta séance, laisse le corps se détendre.",
      "Respire lentement, longue expiration.",
      "Garde les jambes en mouvement, sans effort.",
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
  tigeSelle: [-2.2, -6], // selle montée : la tige sort plus du cadre (dans l'axe de la tige illustrée)
};
// Prises sur le guidon de route (vue de côté) : choisies par l'animation, sans valeur de consigne.
const PRISES = { centre: [52, -71.5], cocottes: [58, -73], bas: [57.5, -57.8] }; // pivots du guidon illustré
// tibia : du genou à la cheville (le pied ajoute la distance jusqu'à la pédale)
const L = { cuisse: 52, tibia: 47, bras: 31, avantBras: 30, tronc: 50, manivelle: 17 };
const SOL = VELO.roueArr[1] + VELO.rayon; // y de la route

function poseCible(s) {
  const debout = s.position === 'debout';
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
    rpm: (s.cadence[0] + s.cadence[1]) / 2,
  };
}

const anim = {
  rpm: 0, angle: 0, defil: 0, t: 0,
  pose: { hx: -22, hy: -86, allonge: 0.97, mx: 61, my: -72, debout: 0, pente: 0, couleur: [46, 204, 113], sprint: 0 },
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
function dessinerPiece(nom, pos, angle = 0, { ancre = [0, 0], f = 1, maillot = '' } = {}) {
  const piece = PIECES[nom];
  if (!piece) return;
  g.save();
  g.translate(pos[0], pos[1]);
  if (angle) g.rotate(angle);
  if (ancre[0] || ancre[1]) g.translate(-ancre[0], -ancre[1]);
  for (const forme of piece.formes) {
    const st = STYLES_PIECES[forme.c] || {};
    const p = chemin2D(forme.d);
    if (st.f) {
      // ombres et reflets : noir ou blanc semi-transparent, valables sur toutes les couleurs
      g.globalAlpha = st.o ?? 1;
      g.fillStyle = st.o !== undefined ? st.f : foncer(couleurClasse(forme.c, maillot) || st.f, f);
      g.fill(p);
      g.globalAlpha = 1;
    }
    if (st.s) {
      g.strokeStyle = foncer(st.s, f);
      g.lineWidth = st.w;
      g.stroke(p);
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
  const [sx, sy] = VELO.selle, [tx, ty] = VELO.tigeSelle;
  const st = STYLES_PIECES['velo-tiges'];
  trait([[sx, sy], [sx + tx, sy + ty]], st.w, st.s);
  dessinerPiece('selle-velo', [sx + tx, sy + ty]);
  dessinerPiece('guidon-velo', VELO.tete);
}

function dessinerJambe(hanche, angle, proche, sil) {
  const f = proche ? 1 : 0.62;
  const pedale = [L.manivelle * Math.cos(angle), L.manivelle * Math.sin(angle)];
  dessinerPiece('manivelle-velo', [0, 0], angle, { f });
  dessinerPiece('pedale-velo', pedale, 0, { f });
  // la plante du pied sur la pédale ; la cheville bouge : talon plus bas en poussée (avant), plus haut en tirant
  const phi = 0.2 - 0.25 * Math.cos(angle);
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
  const sil = tenue.silhouette === 'femme' ? 'femme' : 'homme';
  const pm = pivot('avant-bras-' + sil, 'main'); // de coude à main (prise), plus long que coude-poignet
  const avantBras = Math.hypot(pm[0], pm[1]);
  // l'épaule se place pour que la main atteigne la prise, bras plus ou moins tendus
  const epaule = ik(hanche[0], hanche[1], main[0], main[1], L.tronc, (L.bras + avantBras) * (p.allonge + souffle * 0.006), -1);
  const aTronc = angleDe(hanche, epaule);
  // la tête regarde devant (presque à l'horizontale), quelle que soit l'inclinaison du dos
  const rotTete = 0.15 + 0.15 * (aTronc + 0.75);
  const cou = versMonde(hanche, aTronc, pivot('tronc-' + sil, 'tronc-cou'));
  const decal = versMonde([0, 0], rotTete, COU_TETE);
  const centreTete = [cou[0] - decal[0], cou[1] - decal[1]];

  dessinerJambe(hanche, angle + Math.PI, false, sil); // jambe éloignée
  dessinerVelo();
  if (sil === 'femme') dessinerQueueDeCheval(centreTete, rotTete);
  dessinerPiece('tronc-' + sil, hanche, aTronc, { maillot });
  dessinerPiece('fessier-' + sil, hanche, aTronc);
  dessinerJambe(hanche, angle, true, sil); // jambe proche
  dessinerPiece('tete-' + sil, centreTete, rotTete);
  if (sil === 'homme') dessinerPiece('cheveux-homme', centreTete, rotTete);
  dessinerPiece('casque-aero', centreTete, rotTete);
  // bras : la main (au bout de l'avant-bras) tient la prise
  const coude = ik(epaule[0], epaule[1], main[0], main[1], L.bras, avantBras, 1);
  dessinerPiece('bras-' + sil, epaule, angleDe(epaule, coude), { maillot });
  dessinerPiece('avant-bras-' + sil, coude, angleDe(coude, main) - Math.atan2(pm[1], pm[0]));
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

