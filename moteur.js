'use strict';
/* Moteur commun — indépendant de l'appareil.
   Outils, bips, coach vocale, phrases communes, lecture des séances (blocs et répétitions),
   écran toujours allumé et plein écran. Le module de l'appareil (velo.js) fournit APPAREIL :
   terrains, conseils de forme et animation. Ce fichier peut servir à d'autres pages. */

/* ============================================================
   Outils
   ============================================================ */
const $ = (id) => document.getElementById(id);
const borner = (v, a, b) => Math.min(b, Math.max(a, v));
const normaliser = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().trim().replace(/\s+/g, '-');
function fmt(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}
const cacheTexte = new Map();
function texte(el, t) { if (cacheTexte.get(el) !== t) { cacheTexte.set(el, t); el.textContent = t; } }
function hexVersRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
const rgb = (c, f = 1) => `rgb(${c.map((v) => Math.round(v * f)).join(',')})`;
const ombre = (hex, f = 0.62) => rgb(hexVersRgb(hex), f);

// Couleur selon l'intensité : bleu récupération, vert endurance, orange effort, rouge sprint.
const COULEURS = { recup: '#3b8cff', endurance: '#2ecc71', effort: '#ff9230', sprint: '#ff3b3b' };
function intensite(seg) {
  if (seg.intensite && COULEURS[seg.intensite]) return seg.intensite;
  const e = seg.effort;
  return e <= 2 ? 'recup' : e <= 5 ? 'endurance' : e <= 8 ? 'effort' : 'sprint';
}
const estEffort = (s) => s.intensite === 'effort' || s.intensite === 'sprint';

// Niveaux d'intensité affichés : Facile (effort 1-4), Soutenu (5-6), Difficile (7-8), Max (9-10).
const NIVEAUX = { facile: 'Facile', soutenu: 'Soutenu', difficile: 'Difficile', max: 'Max' };
const niveauDe = (effort) => (effort <= 4 ? 'facile' : effort <= 6 ? 'soutenu' : effort <= 8 ? 'difficile' : 'max');

// Durée lisible : « 30 s », « 1 min », « 2 min 30 » ; et parlée : « 30 secondes », « 1 minute 30 ».
function dureeCourte(sec) {
  if (sec < 60) return `${sec} s`;
  const m = Math.floor(sec / 60), s = sec % 60;
  return s ? `${m} min ${String(s).padStart(2, '0')}` : `${m} min`;
}
function dureeParlee(sec) {
  if (sec < 60) return `${sec} secondes`;
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m} minute${m > 1 ? 's' : ''}${s ? ` ${s}` : ''}`;
}

/* ============================================================
   Séance : lecture du JSON
   Chaque élément de premier niveau de « segments » forme un bloc :
   un segment seul, ou un groupe { "repeter": n, "segments": [...] }.
   ============================================================ */
function normaliserSegment(s) {
  const terrains = APPAREIL.terrains;
  const terrain = terrains[normaliser(s.terrain)] ? normaliser(s.terrain) : Object.keys(terrains)[0];
  let cad = Array.isArray(s.cadence) ? s.cadence.map(Number) : [Number(s.cadence)];
  cad = cad.filter((n) => n > 0);
  if (!cad.length) cad = [APPAREIL.cadenceDefaut];
  const effort = borner(Math.round(Number(s.effort) || 3), 1, 10);
  // Résistance relative 1-10 ; si absente, déduite du terrain.
  let resistance = Number(s.resistance);
  if (!(resistance > 0)) resistance = effort <= 2 ? 2 : terrains[terrain].resistance;
  const seg = {
    nom: String(s.nom || 'Segment'),
    duree: Math.max(1, Number(s.duree) || 30),
    terrain,
    effort,
    resistance: borner(Math.round(resistance), 1, 10),
    cadence: [Math.min(...cad), Math.max(...cad)],
    position: normaliser(s.position) === 'debout' ? 'debout' : 'assis',
    zone: s.zone ?? null,
    message: String(s.message || ''),
    libre: Boolean(s.libre), // cardio : pas de consigne d'effort, de résistance ni de cadence
    intensite: s.intensite,
  };
  seg.intensite = intensite(seg);
  return seg;
}

// Déplie récursivement un groupe ; « pos » = rang du segment dans un tour du groupe.
// Un segment peut porter « pair » : des valeurs qui remplacent les siennes aux répétitions paires
// (ex. { "position": "debout" } pour alterner assis et debout).
function deplier(liste, sortie) {
  for (const item of liste) {
    if (item && Array.isArray(item.segments)) {
      const n = Math.max(1, Math.floor(Number(item.repeter) || 1));
      for (let k = 0; k < n; k++) {
        deplier(item.segments.map((s) => (k % 2 === 1 && s && s.pair ? { ...s, ...s.pair } : s)), sortie);
      }
    } else if (item) {
      sortie.push(normaliserSegment(item));
    }
  }
  return sortie;
}

function preparerSeance(json) {
  if (!json || !Array.isArray(json.segments)) throw new Error('Le fichier doit contenir une liste « segments ».');
  const segs = [];
  const blocs = [];
  json.segments.forEach((item) => {
    if (!item) return;
    const premier = segs.length;
    const groupe = Array.isArray(item.segments);
    const n = groupe ? Math.max(1, Math.floor(Number(item.repeter) || 1)) : 1;
    const parTour = groupe ? deplier(item.segments, []).length : 1;
    deplier([item], segs);
    if (segs.length === premier) return;
    const b = blocs.length;
    for (let j = premier; j < segs.length; j++) {
      const s = segs[j];
      s.bloc = b;
      if (n > 1) {
        s.k = Math.floor((j - premier) / parTour) + 1; // n° de la répétition
        s.n = n;
        s.pos = (j - premier) % parTour;            // rang dans la répétition (0 = l'effort)
        s.rep = `${s.k}/${n}`;
      }
    }
    const tete = segs[premier];
    const tour = segs.slice(premier, premier + parTour);
    blocs.push({
      premier, dernier: segs.length - 1, n, repete: n > 1, tete,
      // un groupe peut donner son nom (« Effort · 5 × (3 min / 3 min) ») et sa version parlée
      nom: groupe && item.nom ? String(item.nom) : n > 1
        ? `${tete.nom} · ${n} × ${tour.map((s) => s.duree).join('/')}`
        : tete.nom,
      nomParle: groupe && item.nomParle ? String(item.nomParle) : '',
    });
  });
  if (!segs.length) throw new Error('La séance ne contient aucun segment.');
  let t = 0;
  for (const s of segs) { s.debut = t; t += s.duree; s.fin = t; }
  for (const b of blocs) { b.debut = segs[b.premier].debut; b.fin = segs[b.dernier].fin; }
  let dernierEffort = -1;
  segs.forEach((s, i) => { if (estEffort(s)) dernierEffort = i; });
  return {
    nom: String(json.nom || 'Séance'),
    type: json.type === 'cardio' ? 'cardio' : 'hiit',
    description: String(json.description || ''),
    segs, blocs, total: t, dernierEffort, source: json,
  };
}

/* ============================================================
   Son : bips (Web Audio)
   ============================================================ */
let ctxAudio = null;
function initAudio() {
  if (!ctxAudio) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (C) ctxAudio = new C();
  }
  if (ctxAudio && ctxAudio.state === 'suspended') ctxAudio.resume();
}
function bip(freq = 880, duree = 0.15, vol = 0.45) {
  if (!ctxAudio) return;
  const t = ctxAudio.currentTime;
  const o = ctxAudio.createOscillator();
  const g = ctxAudio.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  o.connect(g).connect(ctxAudio.destination);
  o.start(t);
  o.stop(t + duree + 0.05);
}
const bipCompte = () => bip(880, 0.15);       // 3-2-1
const bipDepart = () => bip(1320, 0.35);      // changement de segment, reprise

/* ============================================================
   Coach vocale (Web Speech API)
   ============================================================ */
const TONS = {
  doux:   { rate: 0.95, pitch: 1.0 },
  motive: { rate: 1.12, pitch: 1.08 },
  calme:  { rate: 0.9,  pitch: 0.98 },
  normal: { rate: 1.0,  pitch: 1.0 },
};

// Phrases communes à tous les appareils. Chaque moment a plusieurs variantes.
// (Les conseils de forme, eux, viennent de APPAREIL.conseils.)
const PHRASES = {
  intro: ['Installe-toi bien.', 'Prépare-toi.', 'On se met en place.', 'Prends ta position.'],
  premier: ['Première étape :', 'On démarre avec :', 'Pour débuter :'],
  prochaine: ['Prochaine étape :', 'Ensuite :', "Ce qui s'en vient :", 'Prépare-toi pour la suite :'],
  motGo: ['Go !', "C'est parti !", 'Allez, on y va !', 'Envoye !', 'Vas-y !'],
  motSprint: ['On accélère maintenant, à fond !', 'Sprint, cent pour cent !', 'Go, à fond !'],
  motDoux: ['On y va.', 'À toi de jouer.', 'Trouve ton rythme.'],
  motRecup: ['Récupère.', 'On relâche.', 'Respire, on récupère.', 'Relâche un peu.', 'Coupe les gaz, garde un peu de résistance.'],
  derniere15: ['Dernières 15 secondes, vide le réservoir !', 'Encore 15 secondes, donne tout !'],
  deboutFin: ['Dernière minute, debout !', 'Debout pour la dernière minute, hanches au-dessus de la selle !'],
  debout: ['Debout !', 'Debout sur les pédales !'],
  assis: ['Assieds-toi en douceur, garde le rythme.', 'Assis, en douceur.'],
  finBloc: ['Bloc terminé, bravo !', 'Beau bloc !', 'Bien joué, ce bloc-là est fait.', 'Excellent, bloc complété !'],
  dernierRep: ['Dernier !', 'Le dernier, donne tout !', 'Dernière répétition !', 'Dernier effort du bloc !'],
  dernier: ['Dernier intervalle, donne tout ce qui te reste !', "C'est le dernier, vas-y à fond !", 'Dernier effort de la séance, tout ce qui reste !'],
  reprise: ['On repart.', "C'est reparti.", 'On reprend.', 'Allez, on continue.'],
  mi: ['On est à mi-chemin ! Continue comme ça.', 'La moitié est faite, lâche pas !', 'Mi-parcours, tu fais une belle job.', 'Moitié faite ! Garde ton attention sur ton souffle.'],
  fin: ["Bravo ! Séance terminée. Prends le temps de t'étirer.", 'Et voilà, séance complétée ! Bravo.', 'Terminé ! Belle séance, pense à boire et à t\'étirer.', "Beau travail aujourd'hui, bravo pour ton effort !",
        "Séance terminée ! Attends l'arrêt complet des pédales avant de descendre."],
  general: ['Vérifie ta posture : épaules basses, dos long.', "Pense à t'hydrater.", 'Belle job, continue comme ça.',
    'Inspire par le nez, expire fort par la bouche.', 'Détends la mâchoire, relâche le front.'],
};

const recents = new Map();
// Tire une phrase au hasard en évitant les plus récentes (dans PHRASES ou les conseils de l'appareil).
function tirer(banque) {
  const liste = PHRASES[banque] || APPAREIL.conseils[banque] || PHRASES.general;
  const deja = recents.get(banque) || [];
  const dispo = liste.filter((p) => !deja.includes(p));
  const choix = dispo.length ? dispo : liste;
  const p = choix[Math.floor(Math.random() * choix.length)];
  deja.push(p);
  while (deja.length > Math.max(1, Math.ceil(liste.length / 2))) deja.shift();
  recents.set(banque, deja);
  return p;
}

const coach = {
  voix: null,
  muet: false, // « Sans voix (bips seulement) »
  dire(phrase, { ton = 'normal', prioritaire = false, force = false } = {}) {
    if (!('speechSynthesis' in window) || !phrase) return;
    if (this.muet && !force) return;
    const u = new SpeechSynthesisUtterance(phrase);
    if (this.voix) { u.voice = this.voix; u.lang = this.voix.lang; } else { u.lang = 'fr-CA'; }
    const t = TONS[ton] || TONS.normal;
    u.rate = t.rate;
    u.pitch = t.pitch;
    if (prioritaire) speechSynthesis.cancel();
    speechSynthesis.speak(u);
  },
  parle() { return 'speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending); },
  taire() { if ('speechSynthesis' in window) speechSynthesis.cancel(); },
};

/* ============================================================
   Écran toujours allumé, plein écran, paysage
   ============================================================ */
let verrouEcran = null;
async function verrouiller() {
  try {
    if ('wakeLock' in navigator && !verrouEcran) {
      verrouEcran = await navigator.wakeLock.request('screen');
      verrouEcran.addEventListener('release', () => { verrouEcran = null; });
    }
  } catch (e) { /* refusé : rien à faire */ }
}
function liberer() { verrouEcran?.release().catch(() => {}); verrouEcran = null; }

async function pleinEcran() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
    await screen.orientation?.lock?.('landscape');
  } catch (e) { /* non supporté (ordinateur, iPhone) */ }
}
function quitterPleinEcran() {
  try { screen.orientation?.unlock?.(); } catch (e) { /* rien */ }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

// L'appli est conçue pour Chrome sur Android.
function estChromeAndroid() {
  const ua = navigator.userAgent;
  return /Android/i.test(ua) && /Chrome\/\d/.test(ua) && !/EdgA|OPR|SamsungBrowser|Firefox|FxiOS|YaBrowser/i.test(ua);
}
