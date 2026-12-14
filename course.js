'use strict';
/* Module de l'appareil : tapis de course.
   Deux consignes seulement : Course ou Récup (marche rapide ou footing léger). Ni allure, ni vitesse,
   ni pente : chacun·e règle son tapis. Le tapis met 5 à 15 s à changer de vitesse : l'étape suivante
   est annoncée 15 s avant, une course dure au moins 30 s, et le Tabata est remplacé par du 30/30.
   Partenaire provisoire (V3.2) : les pièces du cycliste, qui court sur la route en course lente ;
   seule la couleur du maillot change. Dépend de velo.js (tenue, pièces, anim) et de scene.js. */

APPAREILS.course = {
  id: 'course',
  nom: 'Course',
  delaiAnnonce: 15,
  sansResistance: true, // pas de résistance : l'écran montre « Course » ou « Récup » en gros
  sansNiveaux: true,    // Personnaliser : répétitions et durées seulement
  dureeMinEffort: 30,
  gabarits: ['40-20', '30-30'],
  nomEffort: 'Course',
  // Pas de pente : la route reste plate (son léger relief est de l'ambiance).
  terrains: {
    'plat':         { nom: 'Plat',         pente: 0, resistance: 3 },
    'faux-plat':    { nom: 'Faux-plat',    pente: 0, resistance: 5 },
    'montee':       { nom: 'Montée',       pente: 0, resistance: 7 },
    'montee-raide': { nom: 'Montée raide', pente: 0, resistance: 8 },
    'descente':     { nom: 'Descente',     pente: 0, resistance: 2 },
  },
  niveaux: APPAREILS.velo.niveaux,
  recups: APPAREILS.velo.recups,
  phrases: PHRASES_COURSE, // partenaire-course.js
  rappelDepart: "Branche la pince d'arrêt d'urgence de ton tapis avant de partir.",
  vitesseDecor: 0.85, // un coureur va environ trois fois moins vite qu'un cycliste : le décor défile deux fois moins vite
  vent: 0.5,
  zoom: 0.85,
  // Noms à l'écran : « Course », « Récup », et l'échauffement et le retour au calme gardent le leur.
  adapterSegment(s) {
    s.terrain = 'plat'; // pas de côte ni de panneau : seulement course et récup
    if (estEffort(s)) s.nom = 'Course';
    else if (s.intensite === 'recup' && !/calme|échauffement/i.test(s.nom)) s.nom = 'Récup';
    if (estEffort(s) && s.duree < this.dureeMinEffort) s.duree = this.dureeMinEffort;
  },
  consigneEcran(s) {
    if (s.libre) return 'À ton rythme';
    if (estEffort(s)) return 'Course';
    if (s.intensite === 'recup') return 'Récup';
    return 'Footing';
  },
  resumeEcran(s) {
    if (s.libre) return 'à ton rythme';
    if (estEffort(s)) return 'course';
    return s.intensite === 'recup' ? 'marche rapide ou footing léger' : 'footing léger';
  },
  sousTitre(s) {
    if (s.libre) return 'Cardio';
    return estEffort(s) ? 'Ton allure de course' : s.intensite === 'recup' ? 'Marche ou footing' : 'Footing léger';
  },
  // L'annonceur ne parle jamais de vitesse : il dit seulement ce qu'on fait.
  infosParlees(s) {
    if (s.libre) return 'à ton rythme';
    if (estEffort(s)) return 'on court';
    return s.intensite === 'recup' ? 'marche rapide ou footing léger' : 'footing léger';
  },
  // Moments propres au tapis : la pince au départ, et avant chaque changement de vitesse.
  momentDepart: () => (auHasard(0.5) ? 'pince' : 'departSeance'),
  momentAvant(suiv, s) {
    if (estEffort(suiv) && !estEffort(s)) return auHasard(0.5) ? 'passageCourse' : 'avantBloc';
    if (estEffort(s) && !estEffort(suiv) && auHasard(0.4)) return 'passageRecup';
    return null;
  },
  poseCible: (s) => poseCoureur(s),
  dessinerPartenaire: (angle) => dessinerCoureur(angle),
};

// Toujours en course lente, même en récup : en course, la foulée est un peu plus vive et rebondit plus.
function poseCoureur(s) {
  const fort = estEffort(s) && !s.libre;
  return {
    rebond: fort ? 1 : 0,
    couleur: hexVersRgb(COULEURS[s.intensite]),
    pente: 0, sprint: 0, debout: 0,
    rpm: s.libre ? 80 : { recup: 76, endurance: 79, effort: 84, sprint: 87 }[s.intensite] || 80, // foulées doubles/min
    charge: s.libre ? 0.45 : s.effort / 10,
  };
}

/* ------------------------------------------------------------
   Dessin (repère du vélo : x vers l'avant, SOL = la route)
   ------------------------------------------------------------ */
const CHEVILLE_SOL = SOL - 6.5; // la semelle touche la route

// Position du pied (cheville) par rapport à la hanche pour une phase de foulée (0 à 2π) :
// appui de 0 à π (le pied glisse vers l'arrière sous le bassin), puis le talon remonte derrière et revient devant.
function piedCoureur(phase, hx) {
  const t = ((phase % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  if (t < Math.PI) {
    const u = t / Math.PI;
    return { x: hx + 20 - 44 * u, y: CHEVILLE_SOL, angle: -0.12 + 0.3 * u }; // talon, puis pointe
  }
  const u = (t - Math.PI) / Math.PI;
  const x = hx - 24 + 44 * (1 - Math.cos(Math.PI * u)) / 2;
  const leve = Math.sin(Math.PI * Math.min(1, u * 1.2));         // le talon monte tôt derrière, puis le pied revient devant
  return { x: x - 10 * Math.sin(Math.PI * u), y: CHEVILLE_SOL - 40 * leve * (1 - 0.4 * u), angle: 0.7 * Math.sin(Math.PI * u) - 0.12 * u };
}

function dessinerJambeCoureur(hanche, phase, proche, sil) {
  const f = proche ? 1 : 0.62;
  const pied = piedCoureur(phase, hanche[0]);
  const genou = ik(hanche[0], hanche[1], pied.x, pied.y, L.cuisse, L.tibia, -1);
  const vx = pied.x - genou[0], vy = pied.y - genou[1], n = Math.hypot(vx, vy) || 1;
  const cheville = [genou[0] + (vx / n) * Math.min(n, L.tibia), genou[1] + (vy / n) * Math.min(n, L.tibia)];
  dessinerPiece('cuisse-' + sil, hanche, angleDe(hanche, genou), { f });
  dessinerPiece('tibia-' + sil, genou, angleDe(genou, cheville), { f });
  dessinerPiece('chaussure-' + sil, cheville, pied.angle, { f });
}

// Bras pliés à environ 90°, qui balancent d'avant en arrière sans croiser le corps.
function dessinerBrasCoureur(epaule, phase, sil, maillot, f) {
  const aBras = Math.PI / 2 + 0.12 + 0.55 * Math.cos(phase);    // bras vers le bas, en avant ou en arrière
  const coude = [epaule[0] + L.bras * Math.cos(aBras), epaule[1] + L.bras * Math.sin(aBras)];
  const aAvant = aBras - 1.75 - 0.2 * Math.cos(phase);          // coude plié : l'avant-bras remonte vers l'avant
  const pw = pivot('avant-bras-' + sil, 'avantbras-poignet');
  const lg = Math.hypot(pw[0], pw[1]);
  const poing = [coude[0] + (lg + 3) * Math.cos(aAvant), coude[1] + (lg + 3) * Math.sin(aAvant)];
  dessinerPiece('bras-' + sil, epaule, aBras, { maillot, f });
  dessinerPiece('avant-bras-' + sil, coude, aAvant - Math.atan2(pw[1], pw[0]), { f });
  g.fillStyle = rgb(hexVersRgb(tenue.peau), f); // poing fermé
  g.beginPath(); g.arc(poing[0], poing[1], 4.2 * (sil === 'femme' ? 0.92 : 1), 0, 2 * Math.PI); g.fill();
}

function dessinerCoureur(angle) {
  const p = anim.pose;
  const vivant = g === scene.getContext('2d');
  const v = vivant ? anim.vie : { charge: 0.3, fatigue: 0, voix: 0, parle: 0 };
  const maillot = rgb(p.couleur);
  const sil = tenue.silhouette === 'femme' ? 'femme' : 'homme';
  const essouffle = Math.min(1, v.charge * 0.8 + v.fatigue * 0.5);
  if (vivant) anim.phaseSouffle = (anim.phaseSouffle || 0) + (anim.dt || 0) * 2 * Math.PI / (3.6 - 2.2 * essouffle);
  const souffle = Math.sin(vivant ? anim.phaseSouffle : 0);
  // deux petits rebonds par cycle : le bassin est au plus haut pendant la phase de vol
  const rebond = 2.2 + 1.3 * (p.rebond ?? 0);
  const hanche = [-12 - v.fatigue * 1.5, CHEVILLE_SOL - 95 - rebond * Math.abs(Math.cos(angle)) + souffle * 0.4 + v.fatigue * 1.5];
  const aTronc = -Math.PI / 2 + 0.17 + 0.03 * (p.rebond ?? 0) + v.fatigue * 0.05;
  // rotation du buste : vue de côté, l'épaule avance et recule un peu, à l'opposé de la hanche
  const epaule = [hanche[0] + L.tronc * Math.cos(aTronc) + 1.5 * Math.sin(angle), hanche[1] + L.tronc * Math.sin(aTronc)];
  const hoche = v.parle * (0.13 * Math.sin(anim.t * 2 * Math.PI * 1.6) + 0.22 * v.voix - 0.05);
  const rotTete = 0.04 + v.fatigue * 0.1 + hoche + 0.02 * Math.cos(angle * 2);
  const cou = versMonde(hanche, aTronc, pivot('tronc-' + sil, 'tronc-cou'));
  const decal = versMonde([0, 0], rotTete, COU_TETE);
  const centreTete = [cou[0] - decal[0], cou[1] - decal[1]];

  // la jambe proche suit « angle », l'éloignée est à l'opposé ; le bras proche recule quand la jambe proche avance
  dessinerBrasCoureur(epaule, angle + Math.PI, sil, maillot, 0.62);
  dessinerJambeCoureur(hanche, angle + Math.PI, false, sil);
  if (sil === 'femme') dessinerQueueDeCheval(centreTete, rotTete);
  dessinerPiece('tronc-' + sil, hanche, aTronc, { maillot });
  dessinerPiece('fessier-' + sil, hanche, aTronc);
  dessinerJambeCoureur(hanche, angle, true, sil);
  dessinerPiece('tete-' + sil, centreTete, rotTete);
  if (sil === 'homme') dessinerPiece('cheveux-homme', centreTete, rotTete);
  dessinerPiece('oreille-' + sil, centreTete, rotTete);
  dessinerPiece(`bouche-${boucheDuMoment(v, vivant)}-${sil}`, centreTete, rotTete);
  dessinerCasquette(centreTete, rotTete);
  dessinerBrasCoureur(epaule, angle, sil, maillot, 1);
  if (vivant) dessinerEffetsBD(centreTete, rotTete, v, sil);
}
