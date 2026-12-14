'use strict';
/* Module de l'appareil : elliptique.
   La consigne reste la résistance 1-10, comme au vélo, avec deux variantes :
   « jambes seules » (mains sur les poignées fixes, sinon bras actifs) et « à reculons ».
   Le partenaire est provisoire (V3.1) : les pièces du cycliste, debout sur les pédales,
   les pieds sur une ellipse ; la machine est dessinée en traits. Il dépend de velo.js
   (tenue, pièces du personnage, anim) et de scene.js (outils de dessin, décor). */

APPAREILS.elliptique = {
  id: 'elliptique',
  nom: 'Elliptique',
  delaiAnnonce: 10,
  // Le terrain reste le décor du partenaire ; il donne la résistance (pas de rampe).
  terrains: {
    'plat':         { nom: 'Plat',         pente: 0,  resistance: 3 },
    'faux-plat':    { nom: 'Faux-plat',    pente: 3,  resistance: 5 },
    'montee':       { nom: 'Montée',       pente: 6,  resistance: 7 },
    'montee-raide': { nom: 'Montée raide', pente: 10, resistance: 8 },
    'descente':     { nom: 'Descente',     pente: -4, resistance: 2 },
  },
  niveaux: APPAREILS.velo.niveaux,
  recups: APPAREILS.velo.recups,
  // Ses phrases (partenaire-elliptique.js), plus les côtes du vélo, et le plat et les descentes
  // qui ne parlent pas de rouler.
  phrases: {
    ...PHRASES_ELLIPTIQUE,
    cote: PHRASES_VELO.cote,
    platDescente: PHRASES_VELO.platDescente.filter((p) => !['PD5', 'PD6', 'PD7'].includes(p.id)),
  },
  vitesseDecor: 2.1, // l'elliptique tourne moins vite qu'un pédalier : le décor défile comme au vélo
  vent: 0.3,         // la machine ne bouge pas : presque pas de vent dans les cheveux
  zoom: 0.85,        // debout, le partenaire est plus haut qu'au vélo
  resumeEcran(s) {
    if (s.libre) return 'à ton rythme';
    return [`Résistance ${s.resistance}`, ...variantesEcran(s)].join(' · ');
  },
  sousTitre(s) {
    if (s.libre) return 'Cardio';
    const v = variantesEcran(s);
    return v.length ? v.join(' · ') : this.terrains[s.terrain].nom;
  },
  // Ce que l'annonceur ajoute à la résistance : les bras à chaque effort, le sens quand il change.
  consigneParlee(s, ref) {
    const plus = [];
    if (estEffort(s) && !s.libre) plus.push(s.bras === 'jambes' ? 'jambes seules, mains sur les poignées fixes' : 'bras actifs');
    if (s.sens === 'arriere' && (!ref || ref.sens !== 'arriere')) plus.push('à reculons');
    else if (s.sens !== 'arriere' && ref && ref.sens === 'arriere') plus.push("on repart vers l'avant");
    return plus.length ? `, ${plus.join(', ')}` : '';
  },
  // Variantes ajoutées aux séances (sauf si le JSON les donne) : un bloc d'effort sur trois en jambes seules,
  // et une étape d'endurance de 2 min ou plus sur deux à reculons (hors répétitions et cardio libre).
  varier(seance) {
    let nEffort = 0, nEndurance = 0;
    for (const b of seance.blocs) {
      const tete = b.tete;
      if (tete.libre) continue;
      if (estEffort(tete)) {
        const jambes = nEffort++ % 3 === 2;
        for (let j = b.premier; j <= b.dernier; j++) {
          const s = seance.segs[j];
          if (estEffort(s) && !s.bras) s.bras = jambes ? 'jambes' : 'actifs';
        }
      } else if (!b.repete && tete.intensite === 'endurance' && tete.duree >= 120) {
        if (nEndurance++ % 2 === 1 && !tete.sens) tete.sens = 'arriere';
      }
    }
    for (const s of seance.segs) { s.bras = s.bras || 'actifs'; s.sens = s.sens || 'avant'; }
  },
  // Moments propres : passage à reculons, bloc en jambes seules.
  momentAvant(suiv, s) {
    if (suiv.sens === 'arriere' && s.sens !== 'arriere') return 'reculons';
    if (estEffort(suiv) && suiv.bras === 'jambes' && auHasard(0.7)) return 'jambesSeules';
    return null;
  },
  poseCible: (s) => poseElliptique(s),
  dessinerPartenaire: (angle) => dessinerElliptique(angle),
};

function variantesEcran(s) {
  const v = [];
  if (estEffort(s)) v.push(s.bras === 'jambes' ? 'Jambes seules' : 'Bras actifs');
  if (s.sens === 'arriere') v.push('À reculons');
  return v;
}

// Cadence (tours par minute ; 2 foulées par tour) : environ 130 foulées/min en endurance, 160 au sprint.
function cadenceElliptique(s) {
  if (s.libre) return 62;
  const base = { recup: 55, endurance: 65, effort: 72, sprint: 80 }[s.intensite] || 65;
  const relief = { 'faux-plat': -2, montee: -6, 'montee-raide': -9, descente: -4 }[s.terrain] || 0;
  return base + relief;
}

function poseElliptique(s) {
  const dur = !s.libre && s.terrain.startsWith('montee') && s.effort >= 7; // côte dure : buste plus en avant
  return {
    penche: dur ? 0.3 : s.intensite === 'sprint' ? 0.24 : 0.16, // inclinaison du buste vers l'avant (rad)
    bras: !s.libre && s.bras === 'jambes' ? 0 : 1,              // 1 : poignées mobiles ; 0 : poignées fixes
    sens: s.sens === 'arriere' ? -1 : 1,
    pente: APPAREIL.terrains[s.terrain].pente,
    couleur: hexVersRgb(COULEURS[s.intensite]),
    sprint: s.intensite === 'sprint' ? 1 : 0,
    debout: 0,
    rpm: cadenceElliptique(s),
    charge: s.libre ? 0.45 : s.effort / 10,
  };
}

/* ------------------------------------------------------------
   Dessin (repère du vélo : x vers l'avant, SOL = plancher)
   ------------------------------------------------------------ */
const ELL = {
  volant: [52, SOL - 24], rVolant: 19, // carter du volant, à l'avant
  manivelle: 18,                         // rayon de la manivelle
  rail: SOL - 9, roulette: -62,          // l'arrière du bras de pédale roule sur le rail
  pied: 0.42,                            // place de la plate-forme sur le bras (0 : roulette, 1 : manivelle)
  pivotPoignee: [46, -48], poignee: 68,  // poignées mobiles : pivot sur la colonne, longueur
  poigneeFixe: [37, -104],               // poignées fixes, sous la console
};
const METAL = '#8d99ae', METAL_CLAIR = '#aeb8c9', CARTER = '#3b465c';

// Un côté de la machine pour un angle de manivelle : roulette, manivelle, plate-forme et poignée.
function coteMachine(angle) {
  const [fx, fy] = ELL.volant, R = ELL.manivelle;
  const manivelle = [fx + R * Math.cos(angle), fy + R * Math.sin(angle)];
  const roulette = [ELL.roulette + R * Math.cos(angle), ELL.rail];
  const k = ELL.pied;
  const pied = [roulette[0] + (manivelle[0] - roulette[0]) * k, roulette[1] + (manivelle[1] - roulette[1]) * k];
  // la poignée va à l'opposé du pied : pied devant, main derrière
  const aPoignee = -Math.PI / 2 - 0.36 - 0.22 * Math.cos(angle);
  const [px, py] = ELL.pivotPoignee;
  const main = [px + ELL.poignee * Math.cos(aPoignee), py + ELL.poignee * Math.sin(aPoignee)];
  const bas = [px - 22 * Math.cos(aPoignee), py - 22 * Math.sin(aPoignee)];
  return { manivelle, roulette, pied, main, bas, aBras: angleDe(roulette, manivelle) };
}

function dessinerBrasPedale(c, f) {
  const sombre = (hex) => rgb(hexVersRgb(hex), f);
  trait([c.roulette, c.manivelle], 3.2, sombre(METAL));
  trait([c.bas, c.manivelle], 2.2, sombre(METAL)); // biellette de la poignée
  g.fillStyle = sombre('#2c3548');
  g.beginPath(); g.arc(c.roulette[0], c.roulette[1], 3.2, 0, 2 * Math.PI); g.fill();
  // plate-forme du pied, dans l'axe du bras
  const a = c.aBras;
  const p0 = versMonde(c.pied, a, [-12, 2.5]), p1 = versMonde(c.pied, a, [14, 2.5]);
  trait([p0, p1], 3.6, sombre('#4a566e'));
}

function dessinerPoignee(c, f) {
  trait([c.bas, c.main], 3, rgb(hexVersRgb(METAL_CLAIR), f));
  trait([c.main, versMonde(c.main, angleDe(c.bas, c.main), [8, 0])], 4.2, rgb(hexVersRgb('#2c3548'), f)); // mousse
}

function dessinerBati() {
  const [fx, fy] = ELL.volant;
  // rail et pieds au sol
  trait([[-92, SOL - 4], [64, SOL - 4]], 5, '#4a566e');
  trait([[-92, SOL - 1], [-80, SOL - 1]], 3, '#2c3548');
  trait([[52, SOL - 1], [66, SOL - 1]], 3, '#2c3548');
  trait([[-75, SOL - 4], [-75, ELL.rail + 3]], 2.5, METAL);
  trait([[-75, ELL.rail + 3], [-40, ELL.rail + 3]], 2.2, METAL);
  // colonne et console
  trait([[fx + 4, fy - 8], ELL.pivotPoignee, [40, -108]], 4.2, METAL);
  g.save();
  g.translate(40, -112);
  g.rotate(-0.35);
  g.fillStyle = '#2c3548';
  g.fillRect(-9, -6, 18, 10);
  g.fillStyle = 'rgba(46,204,113,.55)';
  g.fillRect(-6, -4, 12, 5);
  g.restore();
  trait([[38, -106], ELL.poigneeFixe], 3, METAL_CLAIR);
  trait([ELL.poigneeFixe, [ELL.poigneeFixe[0] - 6, ELL.poigneeFixe[1] + 2]], 4.2, '#2c3548');
  // carter du volant
  g.fillStyle = CARTER;
  g.beginPath(); g.arc(fx, fy, ELL.rVolant, 0, 2 * Math.PI); g.fill();
  g.strokeStyle = '#4a566e'; g.lineWidth = 1.4;
  g.beginPath(); g.arc(fx, fy, ELL.rVolant - 4, 0, 2 * Math.PI); g.stroke();
  g.fillStyle = METAL_CLAIR;
  g.beginPath(); g.arc(fx, fy, 3, 0, 2 * Math.PI); g.fill();
}

// Jambe debout sur la plate-forme : la semelle suit le bras de pédale, le genou plie à peine.
function dessinerJambeElliptique(hanche, c, proche, sil) {
  const f = proche ? 1 : 0.62;
  const soulier = 'chaussure-' + sil;
  const phi = c.aBras;
  const appui = versMonde(c.pied, phi, [2, 0]); // l'avant-pied sur la plate-forme
  const chevilleCible = versMonde(appui, phi, pivot(soulier, 'chaussure-pedale').map((v) => -v));
  const genou = ik(hanche[0], hanche[1], chevilleCible[0], chevilleCible[1], L.cuisse, L.tibia, -1);
  const vx = chevilleCible[0] - genou[0], vy = chevilleCible[1] - genou[1], n = Math.hypot(vx, vy) || 1;
  const cheville = [genou[0] + (vx / n) * Math.min(n, L.tibia), genou[1] + (vy / n) * Math.min(n, L.tibia)];
  dessinerPiece('cuisse-' + sil, hanche, angleDe(hanche, genou), { f });
  dessinerPiece('tibia-' + sil, genou, angleDe(genou, cheville), { f });
  dessinerPiece(soulier, cheville, phi, { f });
}

// Bras jusqu'à la poignée (mobile ou fixe), même construction qu'au vélo : avant-bras et gant d'un seul tenant.
function dessinerBrasElliptique(epaule, main, sil, maillot, f) {
  const echMain = sil === 'femme' ? 0.92 : 1;
  const pw = pivot('avant-bras-' + sil, 'avantbras-poignet');
  const avantBras = Math.hypot(pw[0], pw[1]);
  const coude = ik(epaule[0], epaule[1], main[0], main[1], L.bras, avantBras + GANT_LONG * echMain, 1);
  const a = angleDe(coude, main);
  const poignet = [coude[0] + avantBras * Math.cos(a), coude[1] + avantBras * Math.sin(a)];
  dessinerPiece('bras-' + sil, epaule, angleDe(epaule, coude), { maillot, f });
  dessinerPiece('avant-bras-' + sil, coude, a - Math.atan2(pw[1], pw[0]), { f });
  if (f === 1) dessinerGant(poignet, a, echMain);
  else {
    g.save(); g.globalAlpha = 0.75; dessinerGant(poignet, a, echMain); g.restore();
  }
}

// Casquette, palette vers l'avant, dans la couleur du « casque » de la tenue (repère de la tête).
function dessinerCasquette(centre, rot) {
  g.save();
  g.translate(centre[0], centre[1]);
  g.rotate(rot);
  g.fillStyle = tenue.casque;
  g.beginPath();
  g.moveTo(-10.8, -0.5);
  g.bezierCurveTo(-11, -8, -5, -12, 0.5, -12);
  g.bezierCurveTo(6, -12, 10, -8, 10.4, -3.2);
  g.lineTo(18.5, -2.2);
  g.bezierCurveTo(19.5, -2, 19.5, -0.6, 18.4, -0.5);
  g.lineTo(9.5, -1);
  g.bezierCurveTo(3, -2.6, -4, -2.2, -10.8, -0.5);
  g.closePath();
  g.fill();
  g.globalAlpha = 0.28;
  g.fillStyle = '#000000';
  g.beginPath(); // dessous de la palette et bandeau
  g.moveTo(9.5, -1); g.lineTo(18.4, -0.5); g.lineTo(18.2, -1.4); g.lineTo(10, -2.2); g.closePath(); g.fill();
  g.fillRect(-10.8, -2.3, 20.8, 1.2);
  g.globalAlpha = 0.18;
  g.fillStyle = '#ffffff';
  g.beginPath(); g.ellipse(-1, -8.5, 5.5, 2, -0.15, 0, 2 * Math.PI); g.fill();
  g.restore();
}

function dessinerElliptique(angle) {
  const p = anim.pose;
  const vivant = g === scene.getContext('2d');
  const v = vivant ? anim.vie : { charge: 0.3, fatigue: 0, voix: 0, parle: 0 };
  const maillot = rgb(p.couleur);
  const sil = tenue.silhouette === 'femme' ? 'femme' : 'homme';
  const essouffle = Math.min(1, v.charge * 0.8 + v.fatigue * 0.5);
  if (vivant) anim.phaseSouffle = (anim.phaseSouffle || 0) + (anim.dt || 0) * 2 * Math.PI / (3.6 - 2.2 * essouffle);
  const souffle = Math.sin(vivant ? anim.phaseSouffle : 0);

  const proche = coteMachine(angle), loin = coteMachine(angle + Math.PI);
  // bassin au-dessus des pieds : il monte et descend un peu à chaque foulée, recule légèrement avec la fatigue
  const milieu = (proche.pied[0] + loin.pied[0]) / 2;
  const hanche = [
    milieu - 6 + 1.2 * Math.sin(angle * 2) - v.fatigue * 1.5,
    proche.pied[1] - 93 + (2 + 1.5 * v.charge) * Math.cos(angle * 2) + souffle * 0.5 + v.fatigue * 1.5,
  ];
  const penche = (p.penche ?? 0.16) + v.fatigue * 0.05 + 0.02 * Math.sin(angle * 2);
  const aTronc = -Math.PI / 2 + penche;
  const epaule = [hanche[0] + L.tronc * Math.cos(aTronc), hanche[1] + L.tronc * Math.sin(aTronc)];
  const hoche = v.parle * (0.13 * Math.sin(anim.t * 2 * Math.PI * 1.6) + 0.22 * v.voix - 0.05);
  const rotTete = 0.05 + 0.25 * penche + v.fatigue * 0.1 + hoche;
  const cou = versMonde(hanche, aTronc, pivot('tronc-' + sil, 'tronc-cou'));
  const decal = versMonde([0, 0], rotTete, COU_TETE);
  const centreTete = [cou[0] - decal[0], cou[1] - decal[1]];
  // mains : poignées mobiles (bras actifs) ou fixes (jambes seules), avec une transition douce
  const b = p.bras ?? 1;
  const versMain = (c) => [c.main[0] * b + ELL.poigneeFixe[0] * (1 - b), c.main[1] * b + ELL.poigneeFixe[1] * (1 - b)];

  // de l'arrière vers l'avant : côté éloigné, bâti, personnage, côté proche
  dessinerBrasPedale(loin, 0.62);
  dessinerPoignee(loin, 0.62);
  dessinerBrasElliptique(epaule, versMain(loin), sil, maillot, 0.62);
  dessinerJambeElliptique(hanche, loin, false, sil);
  dessinerBati();
  dessinerBrasPedale(proche, 1);
  if (sil === 'femme') dessinerQueueDeCheval(centreTete, rotTete);
  dessinerPiece('tronc-' + sil, hanche, aTronc, { maillot });
  dessinerPiece('fessier-' + sil, hanche, aTronc);
  dessinerJambeElliptique(hanche, proche, true, sil);
  dessinerPiece('tete-' + sil, centreTete, rotTete);
  if (sil === 'homme') dessinerPiece('cheveux-homme', centreTete, rotTete);
  dessinerPiece('oreille-' + sil, centreTete, rotTete);
  dessinerPiece(`bouche-${boucheDuMoment(v, vivant)}-${sil}`, centreTete, rotTete);
  dessinerCasquette(centreTete, rotTete);
  dessinerPoignee(proche, 1);
  dessinerBrasElliptique(epaule, versMain(proche), sil, maillot, 1);
  if (vivant) dessinerEffetsBD(centreTete, rotTete, v, sil);
}
