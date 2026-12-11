'use strict';
/* Gabarits de séances (version 2).
   Chaque gabarit fabrique une séance au même format JSON que les fichiers du dossier seances/ :
   échauffement, corps de la séance, retour au calme. La durée choisie (20, 25 ou 30 min) règle
   le nombre de blocs et de répétitions ; le reste du temps va à l'échauffement et au retour au calme.
   « graine » = 0 donne la séance standard ; une autre graine donne une variante (Surprends-moi),
   toujours la même pour une même graine, pour pouvoir la refaire à l'identique. */

const DUREES = [20, 25, 30];

// Générateur pseudo-aléatoire reproductible (mulberry32).
function hasard(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function melanger(liste, alea) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

/* ---------- Segments communs ---------- */
const CADRE = { 20: { echauf: 240, calme: 180 }, 25: { echauf: 300, calme: 180 }, 30: { echauf: 300, calme: 240 } };

function echauffement(sec) {
  const prog = Math.min(120, Math.max(60, Math.round((sec * 0.4) / 30) * 30));
  return [
    { nom: 'Échauffement', duree: sec - prog, terrain: 'plat', effort: 3, resistance: 3, cadence: [80, 90],
      position: 'assis', mains: 'centre', zone: 1, message: 'On commence doucement. Épaules relâchées, pédale en cercle.' },
    { nom: 'Échauffement progressif', duree: prog, terrain: 'faux-plat', effort: 5, resistance: 4, cadence: [90, 100],
      position: 'assis', mains: 'cocottes', zone: 2, message: 'Monte un peu la résistance, réveille les jambes.' },
  ];
}
const retourCalme = (sec) => ({
  nom: 'Retour au calme', duree: sec, terrain: 'plat', effort: 2, resistance: 2, cadence: [75, 85],
  position: 'assis', mains: 'centre', zone: 1, message: 'Bravo ! On relâche, respire profondément.',
});
const recupBlocs = (sec) => ({
  nom: 'Récupération active', duree: sec, terrain: 'plat', effort: 3, resistance: 2, cadence: [80, 90],
  position: 'assis', mains: 'centre', zone: 2, message: 'Prends une gorgée, relâche les épaules.',
});

// Assemble : échauffement + blocs séparés par des récupérations + retour au calme.
// Le temps qui reste allonge d'abord les récupérations (jusqu'à reposMax), puis l'échauffement et le calme.
function assembler(minutes, blocs, dureeBloc, reposMin, reposMax) {
  const { echauf, calme } = CADRE[minutes];
  const corps = minutes * 60 - echauf - calme;
  const k = blocs.length;
  let repos = reposMin;
  let reste = corps - k * dureeBloc - (k - 1) * reposMin;
  if (k > 1 && reste > 0) {
    const ajout = Math.min(Math.floor(reste / (k - 1) / 15) * 15, reposMax - reposMin);
    repos += ajout;
    reste -= ajout * (k - 1);
  }
  const plusEchauf = Math.ceil(reste / 2 / 15) * 15;
  const segments = [...echauffement(echauf + plusEchauf)];
  blocs.forEach((b, i) => {
    segments.push(b);
    if (i < k - 1) segments.push(recupBlocs(repos));
  });
  segments.push(retourCalme(calme + reste - plusEchauf));
  return segments;
}

/* ---------- 40/20 (ou 30/30) ---------- */
const STYLES_4020 = {
  plat:    { libelle: 'plat',    seg: { nom: 'Effort',  terrain: 'plat',   effort: 8, resistance: 6, cadence: [95, 105],  position: 'assis',  mains: 'cocottes', zone: 4 } },
  cote:    { libelle: 'côte',    seg: { nom: 'Côte',    terrain: 'montee', effort: 8, resistance: 8, cadence: [70, 80],   position: 'debout', mains: 'cocottes', zone: 4 } },
  vitesse: { libelle: 'vitesse', seg: { nom: 'Vitesse', terrain: 'plat',   effort: 9, resistance: 5, cadence: [105, 115], position: 'assis',  mains: 'bas',      zone: 5 } },
};

function fabriquer4020(minutes, graine) {
  const alea = hasard(graine);
  const trenteTrente = graine !== 0 && alea() < 0.35;
  const [effort, recup] = trenteTrente ? [30, 30] : [40, 20];
  const k = minutes === 20 ? 2 : 3;
  const { echauf, calme } = CADRE[minutes];
  const reps = Math.min(8, Math.floor((minutes * 60 - echauf - calme - (k - 1) * 90) / (k * 60)));
  const ordre = graine === 0 ? ['plat', 'cote', 'vitesse'] : melanger(Object.keys(STYLES_4020), alea);
  const styles = Array.from({ length: k }, (_, i) => ordre[i % ordre.length]);
  const blocs = styles.map((st) => ({
    repeter: reps,
    segments: [
      { ...STYLES_4020[st].seg, duree: effort },
      { nom: 'Récupération', duree: recup, terrain: 'plat', effort: 2, resistance: 3, cadence: [75, 85],
        position: 'assis', mains: 'cocottes', zone: 2 },
    ],
  }));
  const nom = trenteTrente ? '30/30' : '40/20';
  return {
    nom: `${nom} · ${minutes} min`,
    type: 'hiit', gabarit: '40-20', duree: minutes, graine,
    description: `${k} blocs de ${reps} × ${effort}/${recup} : ${styles.map((s) => STYLES_4020[s].libelle).join(', ')}.`,
    segments: assembler(minutes, blocs, reps * 60, 90, 150),
  };
}

/* ---------- Tabata ---------- */
const STYLES_TABATA = {
  vitesse: { libelle: 'vitesse', seg: { nom: 'Vitesse', terrain: 'plat',   effort: 10, resistance: 5, cadence: [110, 120], position: 'assis',  mains: 'bas',      zone: 5 } },
  cote:    { libelle: 'côte',    seg: { nom: 'Côte',    terrain: 'montee', effort: 9,  resistance: 8, cadence: [75, 85],   position: 'debout', mains: 'cocottes', zone: 5 } },
  force:   { libelle: 'force',   seg: { nom: 'Force',   terrain: 'montee', effort: 9,  resistance: 7, cadence: [85, 95],   position: 'assis',  mains: 'cocottes', zone: 5 } },
};

function fabriquerTabata(minutes, graine) {
  const alea = hasard(graine);
  const k = minutes === 20 ? 2 : minutes === 25 ? 3 : 4;
  const base = ['vitesse', 'cote', 'force', 'vitesse'];
  const ordre = graine === 0 ? base : melanger(Object.keys(STYLES_TABATA), alea);
  const styles = Array.from({ length: k }, (_, i) => (graine === 0 ? base[i] : ordre[i % ordre.length]));
  const blocs = styles.map((st) => ({
    repeter: 8,
    segments: [
      { ...STYLES_TABATA[st].seg, duree: 20 },
      { nom: 'Repos', duree: 10, terrain: 'plat', effort: 2, resistance: STYLES_TABATA[st].seg.resistance,
        cadence: [70, 80], position: 'assis', mains: 'cocottes', zone: 4 },
    ],
  }));
  return {
    nom: `Tabata · ${minutes} min`,
    type: 'hiit', gabarit: 'tabata', duree: minutes, graine,
    description: `${k} blocs de 8 × 20 s à fond / 10 s de repos : ${styles.map((s) => STYLES_TABATA[s].libelle).join(', ')}.`,
    segments: assembler(minutes, blocs, 240, 90, 150),
  };
}

const GABARITS = {
  '40-20':  { nom: '40/20 (ou 30/30)', fabriquer: fabriquer4020 },
  'tabata': { nom: 'Tabata', fabriquer: fabriquerTabata },
};
