'use strict';
/* Gabarits de séances (V2.8 : sans cadence ni position).
   Chaque gabarit fabrique le corps d'une séance au même format JSON que les fichiers chargés :
   des blocs, répétés ou non. emballer() ajoute l'échauffement (10 min ou 0) et le retour au calme
   (5 min ou 0). La durée choisie est celle du corps de la séance, sauf pour « Surprends-moi »
   où elle comprend l'échauffement et le retour au calme.
   « graine » = 0 donne la séance standard ; une autre graine donne une variante (Surprends-moi),
   toujours la même pour une même graine. */

const ECHAUFFEMENT = 600; // s
const RETOUR_CALME = 300; // s
const DUREES_SURPRISE = [10, 15, 20, 30, 45, 60];
const DUREES_CARDIO = [30, 45, 60, 90];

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

/* ---------- Échauffement, retour au calme, récupérations ---------- */
function echauffement(sec) {
  if (sec <= 0) return [];
  const prog = Math.max(30, Math.round((sec * 0.4) / 30) * 30);
  return [
    { nom: 'Échauffement', duree: sec - prog, terrain: 'plat', effort: 3, resistance: 3, zone: 1 },
    { nom: 'Échauffement progressif', duree: prog, terrain: 'faux-plat', effort: 5, resistance: 4, zone: 2 },
  ].filter((s) => s.duree > 0);
}
const retourCalme = (sec) => ({
  nom: 'Retour au calme', duree: sec, terrain: 'plat', effort: 2, resistance: 2, zone: 1,
});
const recupBlocs = (sec) => ({
  nom: 'Récupération active', duree: sec, terrain: 'plat', effort: 2, resistance: 2, zone: 2,
});

// Échauffement + corps + retour au calme. « surplus » (s) allonge l'échauffement et le retour au calme.
function emballer(corps, echauf, calme, surplus = 0) {
  let e = echauf, c = calme;
  if (surplus > 0) {
    if (e > 0 && c > 0) { const moitie = Math.round(surplus / 2 / 15) * 15; e += moitie; c += surplus - moitie; }
    else if (e > 0) e += surplus;
    else c += surplus; // sans échauffement ni retour au calme : le surplus devient un retour au calme
  }
  return [...echauffement(e), ...corps, ...(c > 0 ? [retourCalme(c)] : [])];
}

/* ---------- 40/20 (ou 30/30) ---------- */
const STYLES_4020 = {
  plat:    { libelle: 'plat',    seg: { nom: 'Effort',  terrain: 'plat',   effort: 8, resistance: 6,  zone: 4 } },
  cote:    { libelle: 'côte',    seg: { nom: 'Côte',    terrain: 'montee', effort: 8, resistance: 8, zone: 4 } },
  vitesse: { libelle: 'vitesse', seg: { nom: 'Vitesse', terrain: 'plat',   effort: 9, resistance: 5,  zone: 5 } },
};

// Répartit « sec » secondes en k blocs de p répétitions d'une minute, séparés par des récupérations
// d'environ 2 min (entre 1 et 3 min). Renvoie le meilleur découpage, ou null.
function decouper4020(sec, alea) {
  const options = [];
  for (let k = 1; k <= 8; k++) {
    for (let p = 3; p <= 10; p++) {
      const travail = k * p * 60;
      if (travail > sec) continue;
      if (k === 1) { if (travail === sec) options.push({ k, p, repos: 0, score: 1 + Math.abs(p - 6) * 0.5 }); continue; }
      const repos = (sec - travail) / (k - 1);
      if (repos < 60 || repos > 180) continue;
      options.push({ k, p, repos, score: Math.abs(repos - 120) / 30 + Math.max(0, p - 6) + Math.max(0, 5 - p) * 0.6 + k * 0.05 });
    }
  }
  if (!options.length) return null;
  options.sort((a, b) => a.score - b.score);
  return options[alea ? Math.floor(alea() * Math.min(2, options.length)) : 0];
}

// forme : '40-20', '30-30' (gabarit du tapis, à la place du Tabata) ou rien (Surprends-moi : au hasard)
function fabriquer4020(sec, graine, forme) {
  const alea = hasard(graine);
  const d = decouper4020(sec, graine ? alea : null);
  if (!d) return null;
  const trenteTrente = forme ? forme === '30-30' : graine !== 0 && alea() < 0.35;
  const [effort, recup] = trenteTrente ? [30, 30] : [40, 20];
  const ordre = graine === 0 ? ['plat', 'cote', 'vitesse'] : melanger(Object.keys(STYLES_4020), alea);
  const styles = Array.from({ length: d.k }, (_, i) => ordre[i % ordre.length]);
  const nomSeance = trenteTrente ? '30/30' : '40/20';
  const corps = [];
  // récupérations entre blocs en secondes entières ; le reste (quelques secondes) va à la première
  const reposBase = Math.floor(d.repos);
  let resteRepos = d.k > 1 ? sec - d.k * d.p * 60 - reposBase * (d.k - 1) : 0;
  styles.forEach((st, i) => {
    const seg = STYLES_4020[st].seg;
    const nom = APPAREIL.nomEffort || seg.nom; // course : tous les blocs s'appellent « Course »
    corps.push({
      repeter: d.p,
      nom: `${nom} · ${d.p} × ${effort}/${recup}`,
      nomParle: `${nom}, ${d.p} fois ${effort} secondes`,
      segments: [
        { ...seg, duree: effort },
        { nom: 'Récupération', duree: recup, terrain: 'plat', effort: 2, resistance: 3, zone: 2 },
      ],
    });
    if (i < d.k - 1) { corps.push(recupBlocs(reposBase + resteRepos)); resteRepos = 0; }
  });
  return {
    nom: `${nomSeance} · ${Math.round(sec / 60)} min`,
    description: `${d.k > 1 ? `${d.k} blocs de ` : ''}${d.p} × ${effort}/${recup}`
      + (APPAREIL.nomEffort ? ' : course et récup.' : ` : ${styles.map((s) => STYLES_4020[s].libelle).join(', ')}.`),
    corps,
  };
}

/* ---------- Tabata : blocs de 8 × (20 s / 10 s) suivis d'une minute de récupération ---------- */
const STYLES_TABATA = {
  vitesse: { libelle: 'vitesse', seg: { nom: 'Vitesse', terrain: 'plat',   effort: 10, resistance: 5,  zone: 5 } },
  cote:    { libelle: 'côte',    seg: { nom: 'Côte',    terrain: 'montee', effort: 9,  resistance: 8, zone: 5 } },
  force:   { libelle: 'force',   seg: { nom: 'Force',   terrain: 'montee', effort: 9,  resistance: 7,  zone: 5 } },
};

function fabriquerTabata(sec, graine) {
  const k = Math.floor(sec / 300);
  if (k < 1 || k * 300 !== sec) return null;
  const alea = hasard(graine);
  const base = ['vitesse', 'cote', 'force'];
  const ordre = graine === 0 ? base : melanger(base, alea);
  const styles = Array.from({ length: k }, (_, i) => ordre[i % ordre.length]);
  const corps = [];
  for (const st of styles) {
    const seg = STYLES_TABATA[st].seg;
    corps.push({
      repeter: 8,
      nom: `${seg.nom} · Tabata 8 × 20/10`,
      nomParle: `Tabata ${seg.nom.toLowerCase()}, 8 fois 20 secondes`,
      segments: [
        { ...seg, duree: 20 },
        { nom: 'Repos', duree: 10, terrain: 'plat', effort: 2, resistance: seg.resistance, zone: 4 },
      ],
    });
    corps.push(recupBlocs(60));
  }
  return {
    nom: `Tabata · ${sec / 60} min`,
    description: `${k} bloc${k > 1 ? 's' : ''} de 8 × 20 s à fond / 10 s de repos : ${styles.map((s) => STYLES_TABATA[s].libelle).join(', ')}.`,
    corps,
  };
}

/* ---------- Intervalles « N × (effort / récupération) » : séances types et Personnaliser ----------
   Ni cadence ni position : le cycliste choisit. Le relief sert de décor au partenaire. */
function blocIntervalles({ n, effort, recup, nivEffort = 'difficile', nivRecup = 'facile' }) {
  const N = APPAREIL.niveaux[nivEffort] || APPAREIL.niveaux.difficile;
  const R = APPAREIL.recups[nivRecup] || APPAREIL.recups.facile;
  const eff = { nom: 'Effort', ...N, duree: effort };
  const rec = { nom: 'Récupération', ...R, intensite: 'recup', duree: recup };
  const segments = [eff, rec];
  return {
    repeter: n,
    nom: `${n} × (${dureeCourte(effort)} / ${dureeCourte(recup)})`,
    nomParle: APPAREIL.nomEffort ? `${APPAREIL.nomEffort}, ${n} fois ${dureeParlee(effort)}`
      : `Effort ${(NIVEAUX[nivEffort] || 'difficile').toLowerCase()}, ${n} fois ${dureeParlee(effort)}`,
    segments,
  };
}

// Séances types (durée fixe). Récupération Facile, ou Soutenu après les efforts de 3 à 5 min.
const TYPES = [
  { id: 't-1-3', n: 10, effort: 60, recup: 180, nivEffort: 'difficile', nivRecup: 'facile' },
  { id: 't-1-2', n: 10, effort: 60, recup: 120, nivEffort: 'difficile', nivRecup: 'facile' },
  { id: 't-1-1', n: 10, effort: 60, recup: 60, nivEffort: 'difficile', nivRecup: 'facile' },
  { id: 't-3-3', n: 5, effort: 180, recup: 180, nivEffort: 'difficile', nivRecup: 'soutenu' },
  { id: 't-5-3', n: 5, effort: 300, recup: 180, nivEffort: 'difficile', nivRecup: 'soutenu' },
  { id: 't-6x5-3', n: 6, effort: 300, recup: 180, nivEffort: 'difficile', nivRecup: 'soutenu' },
  { id: 't-30-230', n: 5, effort: 30, recup: 150, nivEffort: 'max', nivRecup: 'facile' },
  { id: 't-30-130', n: 8, effort: 30, recup: 90, nivEffort: 'max', nivRecup: 'facile' },
];
const texteIntervalles = (t) => `${t.n} × (${dureeCourte(t.effort)} / ${dureeCourte(t.recup)})`;

function fabriquerIntervalles(t, nom) {
  const N = NIVEAUX[t.nivEffort], R = NIVEAUX[t.nivRecup];
  return {
    nom: nom || texteIntervalles(t),
    // titre en couleur sur l'accueil : effort en rouge, récupération en bleu
    titre: { avant: nom ? `${nom.split(' · ')[0]} · ` : '', n: t.n, effort: dureeCourte(t.effort), recup: dureeCourte(t.recup) },
    description: APPAREIL.sansNiveaux ? `Course ${dureeCourte(t.effort)}, récup ${dureeCourte(t.recup)}.`
      : `Effort ${N.toLowerCase()} ${dureeCourte(t.effort)}, récupération ${R.toLowerCase()} ${dureeCourte(t.recup)}.`,
    corps: [blocIntervalles(t)],
  };
}

/* ---------- Cardio : à ton rythme ---------- */
function fabriquerCardio(sec) {
  return {
    nom: `Cardio · ${sec / 60} min`,
    type: 'cardio',
    description: "À ton rythme, sans consigne d'effort ni de résistance.",
    corps: [{
      nom: 'Cardio', duree: sec, libre: true, terrain: 'plat', effort: 4, resistance: 4,
    }],
  };
}

/* ---------- Catalogue de l'onglet Intervalles ---------- */
const GABARITS = {
  '40-20':  { nom: '40/20', durees: [10, 15, 20, 30, 45], fabriquer: (sec, graine) => fabriquer4020(sec, graine) },
  '30-30':  { nom: '30/30', durees: [10, 15, 20, 30, 45], fabriquer: (sec, graine) => fabriquer4020(sec, graine, '30-30') },
  'tabata': { nom: 'Tabata', durees: [5, 10, 15, 20, 30], fabriquer: (sec, graine) => fabriquerTabata(sec, graine) },
};
for (const t of TYPES) GABARITS[t.id] = { nom: texteIntervalles(t), type: t, fabriquer: () => fabriquerIntervalles(t) };

// Séance complète (format JSON du moteur) à partir d'une pièce fabriquée.
function seanceComplete(piece, { echauf, calme, surplus = 0, ...extra }) {
  return {
    nom: piece.nom, titre: piece.titre, type: piece.type || 'hiit', description: piece.description,
    segments: emballer(piece.corps, echauf, calme, surplus), ...extra,
  };
}

/* ---------- Surprends-moi : un intervalle au hasard qui tient dans le temps choisi ----------
   Le temps comprend l'échauffement et le retour au calme (s'ils ne sont pas à 0) ; pour les
   séances types, on garde la forme et on ajuste le nombre de répétitions (3 au minimum). */
function fabriquerSurprise(minutes, graine, echauf, calme) {
  const alea = hasard(graine);
  let e = echauf, c = calme;
  let corps = minutes * 60 - e - c;
  if (corps < 300 && (e || c)) { // trop court : échauffement et retour au calme raccourcis
    e = e ? 180 : 0; c = c ? 120 : 0;
    corps = minutes * 60 - e - c;
  }
  const familles = [];
  const p4020 = fabriquer4020(corps, graine);
  if (p4020) familles.push(() => ({ piece: p4020, surplus: 0 }));
  const tab = Math.floor(corps / 300) * 300;
  const avecTabata = (APPAREIL.gabarits || ['tabata']).includes('tabata'); // pas de Tabata sur le tapis
  if (tab >= 300 && avecTabata) familles.push(() => ({ piece: fabriquerTabata(tab, graine), surplus: corps - tab }));
  const types = [];
  for (const t of TYPES) {
    const n = Math.min(t.n, Math.floor(corps / (t.effort + t.recup)));
    const surplus = corps - n * (t.effort + t.recup);
    if (n >= 3 && surplus <= 360) types.push({ ...t, n, surplus });
  }
  if (types.length) {
    familles.push(() => {
      const t = types[Math.floor(alea() * types.length)];
      return { piece: fabriquerIntervalles(t), surplus: t.surplus };
    });
  }
  if (!familles.length) return null;
  const { piece, surplus } = familles[Math.floor(alea() * familles.length)]();
  return seanceComplete(piece, { echauf: e, calme: c, surplus, gabarit: 'surprise', duree: minutes, graine });
}
