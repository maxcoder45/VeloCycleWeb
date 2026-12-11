'use strict';
/* Vélo coach — Version 2
   V1 : minuterie, écran d'entraînement, silhouette et route, bips, voix, pause, plein écran, écran allumé.
   V2 : vélo de route, tenue au choix, barre de résistance, gabarits 40/20 et Tabata, « Surprends-moi ».
   Aucun framework, aucune dépendance. Les gabarits sont dans gabarits.js. */

/* ============================================================
   Constantes
   ============================================================ */
const PARAMS = new URLSearchParams(location.search);
// ?x=10 accélère le temps de la séance (pour tester sans pédaler 25 minutes).
const ACCEL = Math.min(60, Math.max(1, Number(PARAMS.get('x')) || 1));
const SEANCE_FIXE = 'seances/mixte-25min.json';
const CLE = {
  voix: 'velo.voix', modeVoix: 'velo.modeVoix', seance: 'velo.seanceJSON',
  gabarit: 'velo.gabarit', duree: 'velo.duree', tenue: 'velo.tenue', teint: 'velo.teint',
};

const TERRAINS = {
  'plat':         { nom: 'Plat',         pente: 0,  resistance: 3 },
  'faux-plat':    { nom: 'Faux-plat',    pente: 3,  resistance: 5 },
  'montee':       { nom: 'Montée',       pente: 6,  resistance: 7 },
  'montee-raide': { nom: 'Montée raide', pente: 10, resistance: 8 },
  'descente':     { nom: 'Descente',     pente: -4, resistance: 2 },
};
// Prises sur un guidon de route ; les anciens noms (V1) restent acceptés.
const MAINS = { centre: 'mains au centre', cocottes: 'mains sur les cocottes', bas: 'mains en bas du guidon' };
const ALIAS_MAINS = { cotes: 'cocottes', bout: 'cocottes', drops: 'bas', haut: 'centre' };
const COULEURS = { recup: '#3b8cff', endurance: '#2ecc71', effort: '#ff9230', sprint: '#ff3b3b' };

// Tenue : tout sauf le maillot, qui suit l'intensité.
const TENUES = {
  'noir-blanc':  { nom: 'Noir et blanc',    cuissard: '#1b1e25', casque: '#f1f3f7', gants: '#1b1e25', souliers: '#f1f3f7' },
  'marine-gris': { nom: 'Marine et gris',   cuissard: '#1d2b4f', casque: '#c5ccd8', gants: '#1d2b4f', souliers: '#c5ccd8' },
  'noir-rouge':  { nom: 'Noir et rouge',    cuissard: '#15171c', casque: '#d6303b', gants: '#d6303b', souliers: '#15171c' },
  'noir-jaune':  { nom: 'Noir et jaune',    cuissard: '#15171c', casque: '#ffd23f', gants: '#15171c', souliers: '#ffd23f' },
  'blanc':       { nom: 'Tout blanc',       cuissard: '#e8ebf1', casque: '#ffffff', gants: '#e8ebf1', souliers: '#ffffff' },
};
const TEINTS = {
  clair: { nom: 'Clair', peau: '#f1c7a5' },
  moyen: { nom: 'Moyen', peau: '#d39b72' },
  fonce: { nom: 'Foncé', peau: '#8d5a3b' },
  tresFonce: { nom: 'Très foncé', peau: '#5a3825' },
};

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

/* ============================================================
   Séance : lecture du JSON
   ============================================================ */
function intensite(seg) {
  if (seg.intensite && COULEURS[seg.intensite]) return seg.intensite;
  const e = seg.effort;
  return e <= 2 ? 'recup' : e <= 5 ? 'endurance' : e <= 8 ? 'effort' : 'sprint';
}

function normaliserSegment(s) {
  const terrain = TERRAINS[normaliser(s.terrain)] ? normaliser(s.terrain) : 'plat';
  let cad = Array.isArray(s.cadence) ? s.cadence.map(Number) : [Number(s.cadence)];
  cad = cad.filter((n) => n > 0);
  if (!cad.length) cad = [85];
  let mains = normaliser(s.mains);
  mains = ALIAS_MAINS[mains] || mains;
  const effort = borner(Math.round(Number(s.effort) || 3), 1, 10);
  // Résistance relative 1-10 ; si absente, déduite du terrain.
  let resistance = Number(s.resistance);
  if (!(resistance > 0)) resistance = effort <= 2 ? 2 : TERRAINS[terrain].resistance;
  const seg = {
    nom: String(s.nom || 'Segment'),
    duree: Math.max(1, Number(s.duree) || 30),
    terrain,
    effort,
    resistance: borner(Math.round(resistance), 1, 10),
    cadence: [Math.min(...cad), Math.max(...cad)],
    position: normaliser(s.position) === 'debout' ? 'debout' : 'assis',
    mains: MAINS[mains] ? mains : 'cocottes',
    zone: s.zone ?? null,
    message: String(s.message || ''),
    intensite: s.intensite,
  };
  seg.intensite = intensite(seg);
  return seg;
}

// Déplie les blocs { "repeter": n, "segments": [...] } en une liste plate.
function aplatir(liste, sortie = []) {
  for (const item of liste) {
    if (item && Array.isArray(item.segments)) {
      const n = Math.max(1, Math.floor(Number(item.repeter) || 1));
      for (let k = 0; k < n; k++) {
        const debut = sortie.length;
        aplatir(item.segments, sortie);
        for (let j = debut; j < sortie.length; j++) if (!sortie[j].rep && n > 1) sortie[j].rep = `${k + 1}/${n}`;
      }
    } else if (item) {
      sortie.push(normaliserSegment(item));
    }
  }
  return sortie;
}

function preparerSeance(json) {
  if (!json || !Array.isArray(json.segments)) throw new Error('Le fichier doit contenir une liste « segments ».');
  const segs = aplatir(json.segments);
  if (!segs.length) throw new Error('La séance ne contient aucun segment.');
  let t = 0;
  for (const s of segs) { s.debut = t; t += s.duree; s.fin = t; }
  let dernierEffort = -1;
  segs.forEach((s, i) => { if (s.intensite === 'effort' || s.intensite === 'sprint') dernierEffort = i; });
  return {
    nom: String(json.nom || 'Séance'),
    type: json.type === 'cardio' ? 'cardio' : 'hiit',
    description: String(json.description || ''),
    segs, total: t, dernierEffort, source: json,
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

/* ============================================================
   Coach vocale (Web Speech API)
   ============================================================ */
const TONS = {
  doux:   { rate: 0.95, pitch: 1.0 },
  motive: { rate: 1.12, pitch: 1.08 },
  calme:  { rate: 0.9,  pitch: 0.98 },
  normal: { rate: 1.0,  pitch: 1.0 },
};

const PHRASES = {
  plat: [
    'Épaules relâchées, coudes légèrement fléchis.',
    'Engage tes abdos, le haut du corps reste calme.',
    'Pédale en cercle : pousse, puis tire.',
    'Trouve ton rythme, respire profondément.',
  ],
  montee: [
    'Recule un peu sur la selle.',
    "Haut du corps immobile, c'est les jambes qui travaillent.",
    'Garde une cadence régulière, même si ça force.',
    "Ça monte, mais t'es capable. Respire.",
  ],
  debout: [
    'Mains sur les cocottes, prise légère.',
    'Hanches au-dessus de la selle, pas de balancement.',
    'Dos droit, regard devant.',
    'Laisse ton poids descendre dans les pédales.',
  ],
  sprint: [
    'Assez de résistance pour ne pas rebondir sur la selle.',
    'Regard devant, mains détendues.',
    'En bas du guidon, dos plat, coudes fléchis.',
    'Lâche rien, vite les jambes !',
    'Envoye, envoye !',
  ],
  recup: [
    "Prends une gorgée d'eau.",
    'Respire profondément, relâche les épaules.',
    'Laisse redescendre le cœur.',
    'Secoue tes mains, détends ta mâchoire.',
  ],
  general: [
    'Vérifie ta posture : épaules basses, dos long.',
    "Pense à t'hydrater.",
    'Belle job, continue comme ça.',
  ],
  mi: ['On est à mi-chemin ! Continue comme ça.', 'La moitié est faite, lâche pas !'],
  dernier: ['Dernier intervalle, donne tout ce qui te reste !', "C'est le dernier, vas-y à fond !"],
  encore10: ['Encore 10 secondes, lâche rien !', '10 secondes, tiens bon !', 'Plus que 10 secondes !'],
};
const recents = new Map();
// Tire une phrase au hasard en évitant les plus récentes.
function tirer(banque) {
  const liste = PHRASES[banque];
  const deja = recents.get(banque) || [];
  const dispo = liste.filter((p) => !deja.includes(p));
  const choix = dispo.length ? dispo : liste;
  const p = choix[Math.floor(Math.random() * choix.length)];
  deja.push(p);
  while (deja.length > Math.max(1, Math.floor(liste.length / 2))) deja.shift();
  recents.set(banque, deja);
  return p;
}

const coach = {
  voix: null,
  mode: localStorage.getItem(CLE.modeVoix) || 'complete',
  // type : 'annonce' (changements, décompte) ou 'conseil' (conseils, encouragements)
  dire(phrase, { ton = 'normal', type = 'conseil', prioritaire = false, force = false } = {}) {
    if (!('speechSynthesis' in window) || !phrase) return;
    if (!force && (this.mode === 'coupee' || (this.mode === 'annonces' && type === 'conseil'))) return;
    const u = new SpeechSynthesisUtterance(phrase);
    if (this.voix) { u.voice = this.voix; u.lang = this.voix.lang; } else { u.lang = 'fr-CA'; }
    const t = TONS[ton] || TONS.normal;
    u.rate = t.rate;
    u.pitch = t.pitch;
    if (prioritaire) speechSynthesis.cancel();
    speechSynthesis.speak(u);
  },
  taire() { if ('speechSynthesis' in window) speechSynthesis.cancel(); },
};

function tonSegment(s) {
  if (s.intensite === 'recup') return 'calme';
  if (s.intensite === 'effort' || s.intensite === 'sprint') return 'motive';
  return etat.seance?.type === 'cardio' ? 'doux' : 'normal';
}

function contexteConseil(s) {
  if (s.position === 'debout') return 'debout';
  if (s.intensite === 'sprint') return 'sprint';
  if (s.intensite === 'recup') return 'recup';
  if (s.terrain.startsWith('montee')) return 'montee';
  return 'plat';
}

/* ============================================================
   État de la séance
   ============================================================ */
const etat = {
  seance: null,
  mode: 'accueil', // accueil | decompte | course | pause | fin
  ecoule: 0,       // secondes de séance écoulées (hors pauses)
  idx: -1,
  faits: new Set(), // événements déjà déclenchés pour le segment en cours
  miFait: false,
  decompteReste: 0,
  decompteApres: 'debut',
  decompteAffiche: 0,
  ignorerTapJusqua: 0,
  boutonsActifsA: 0,
  tsPrec: null,
};
const segActuel = () => etat.seance?.segs[Math.max(0, etat.idx)];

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

/* ============================================================
   Écran d'entraînement : affichage
   ============================================================ */
function montrer(id) {
  for (const e of document.querySelectorAll('.ecran')) e.classList.toggle('actif', e.id === id);
  document.body.classList.toggle('en-seance', id === 'entrainement');
}

function construireListe() {
  const ol = $('liste-segments');
  ol.innerHTML = '';
  for (const s of etat.seance.segs) {
    const li = document.createElement('li');
    li.innerHTML = '<span class="pt"></span><span class="d"></span><span class="n"></span>';
    li.querySelector('.pt').style.background = COULEURS[s.intensite];
    li.querySelector('.d').textContent = fmt(s.duree);
    li.querySelector('.n').textContent = s.rep ? `${s.nom} ${s.rep}` : s.nom;
    ol.appendChild(li);
  }
  $('barre-effort').innerHTML = '<span></span>'.repeat(10);
  $('barre-resistance').innerHTML = '<span></span>'.repeat(10);
}

function majSegmentAffiche(i) {
  const s = etat.seance.segs[i];
  const lis = $('liste-segments').children;
  for (let k = 0; k < lis.length; k++) {
    lis[k].classList.toggle('actuel', k === i);
    lis[k].classList.toggle('passe', k < i);
  }
  // garder le segment en cours visible, avec un peu de contexte au-dessus
  const ol = $('liste-segments');
  const li = lis[i];
  if (li) ol.scrollTo({ top: Math.max(0, li.offsetTop - ol.offsetTop - li.offsetHeight * 1.2), behavior: 'smooth' });

  document.documentElement.style.setProperty('--int', COULEURS[s.intensite]);
  texte($('nom-seg'), s.rep ? `${s.nom} ${s.rep}` : s.nom);
  texte($('cadence'), s.cadence[0] === s.cadence[1] ? `${s.cadence[0]}` : `${s.cadence[0]}–${s.cadence[1]}`);
  texte($('terrain'), TERRAINS[s.terrain].nom);
  texte($('posture'), `${s.position === 'debout' ? 'Debout' : 'Assis'} · ${MAINS[s.mains]}`);
  texte($('effort-val'), String(s.effort));
  texte($('resistance-val'), String(s.resistance));
  [...$('barre-effort').children].forEach((sp, k) => sp.classList.toggle('on', k < s.effort));
  [...$('barre-resistance').children].forEach((sp, k) => sp.classList.toggle('on', k < s.resistance));
  texte($('zone-cible'), s.zone != null ? `zone ${s.zone}` : '');
}

let minuterieBanniere = null;
function banniere(t, secondes = 6) {
  const el = $('banniere-texte');
  el.textContent = t;
  el.classList.add('visible');
  clearTimeout(minuterieBanniere);
  minuterieBanniere = setTimeout(() => el.classList.remove('visible'), secondes * 1000);
}

/* ============================================================
   Déroulement
   ============================================================ */
function demarrer() {
  if (!etat.seance) return;
  initAudio();
  pleinEcran();
  verrouiller();
  history.pushState({ seance: true }, ''); // le geste retour mettra en pause
  Object.assign(etat, { ecoule: 0, idx: -1, faits: new Set(), miFait: false });
  Object.assign(anim, { rpm: 0, angle: 0, defil: 0 });
  construireListe();
  majSegmentAffiche(0);
  anim.cible = poseCible(etat.seance.segs[0]);
  Object.assign(anim.pose, anim.cible);
  montrer('entrainement');
  redimensionner();
  coach.dire(`${etat.seance.nom.replace('·', ',')}. Prépare-toi, on part dans 3 secondes.`, { type: 'annonce', prioritaire: true });
  lancerDecompte('debut');
}

function lancerDecompte(apres) {
  etat.mode = 'decompte';
  etat.decompteApres = apres;
  etat.decompteReste = 3;
  etat.decompteAffiche = 0;
  $('pause').classList.add('cache');
  $('decompte').classList.remove('cache');
}

function finDecompte() {
  $('decompte').classList.add('cache');
  etat.mode = 'course';
  etat.ignorerTapJusqua = performance.now() + 500;
  if (etat.decompteApres === 'reprise') {
    const s = segActuel();
    bip(1320, 0.35);
    coach.dire(`On reprend. ${s.nom}, ${phraseCadence(s)}.`, { type: 'annonce', ton: tonSegment(s), prioritaire: true });
  }
  // 'debut' et 'recommencer' : debutSegment() s'en charge au prochain calcul.
}

function pause(silencieux = false) {
  if (etat.mode !== 'course' && etat.mode !== 'decompte') return;
  etat.mode = 'pause';
  // Le toucher qui met en pause ne doit pas « cliquer » le bouton qui apparaît sous le doigt.
  etat.boutonsActifsA = performance.now() + 700;
  $('decompte').classList.add('cache');
  $('pause').classList.add('verrouille');
  $('pause').classList.remove('cache');
  setTimeout(() => $('pause').classList.remove('verrouille'), 700);
  reinitTerminer();
  coach.taire();
  if (!silencieux) coach.dire('Pause. Prends ton temps.', { type: 'annonce', ton: 'calme' });
}

function reprendre() {
  initAudio();
  pleinEcran();
  verrouiller();
  coach.taire();
  lancerDecompte('reprise');
}

function recommencerIntervalle() {
  const s = segActuel();
  etat.ecoule = s.debut;
  etat.idx = -1; // forcer une nouvelle annonce du segment
  initAudio();
  pleinEcran();
  coach.taire();
  lancerDecompte('recommencer');
}

let minuterieTerminer = null;
function reinitTerminer() {
  clearTimeout(minuterieTerminer);
  const b = $('btn-terminer');
  b.dataset.confirmer = '';
  b.textContent = 'Terminer';
}
function terminerDemande() {
  const b = $('btn-terminer');
  if (b.dataset.confirmer) { reinitTerminer(); finir(false); return; }
  b.dataset.confirmer = '1';
  b.textContent = 'Confirmer la fin ?';
  minuterieTerminer = setTimeout(reinitTerminer, 3000);
}

function finir(complete) {
  etat.mode = 'fin';
  coach.taire();
  if (complete) {
    bip(1320, 0.5);
    coach.dire("Bravo ! Séance terminée. Prends le temps de t'étirer.", { type: 'annonce', ton: 'doux' });
  }
  const segsFaits = complete ? etat.seance.segs.length : Math.max(0, etat.idx);
  $('fin-titre').textContent = complete ? 'Séance terminée 🎉' : 'Séance interrompue';
  $('fin-detail').textContent = `${etat.seance.nom} · ${fmt(etat.ecoule)} sur ${fmt(etat.seance.total)} · `
    + `${segsFaits} segment${segsFaits > 1 ? 's' : ''} sur ${etat.seance.segs.length}`
    + (complete ? '' : ' (séance partielle)');
  $('pause').classList.add('cache');
  $('decompte').classList.add('cache');
  liberer();
  quitterPleinEcran();
  montrer('fin');
}

function phraseCadence(s) {
  return s.cadence[0] === s.cadence[1] ? `cadence ${s.cadence[0]}` : `cadence ${s.cadence[0]} à ${s.cadence[1]}`;
}

function debutSegment(i) {
  const segs = etat.seance.segs;
  const s = segs[i];
  const prec = segs[i - 1];
  etat.faits = new Set();
  majSegmentAffiche(i);
  anim.cible = poseCible(s);
  if (i > 0 && etat.ecoule - s.debut < 0.5) bip(1320, 0.35);

  const ton = tonSegment(s);
  const nom = s.rep ? `${s.nom}, ${s.rep.replace('/', ' sur ')}` : s.nom;
  const res = !prec || prec.resistance !== s.resistance ? `Résistance ${s.resistance}, ` : '';
  let annonce;
  if (s.duree < 12) annonce = s.nom; // segments très courts (Tabata) : un mot suffit
  else if (s.duree <= 30 && prec && prec.duree <= 30) annonce = `${s.rep && s.intensite !== 'recup' ? nom : s.nom} !`; // enchaînements rapides
  else if (prec && (s.intensite === 'effort' || s.intensite === 'sprint') && prec.effort < s.effort) annonce = `Go ! ${nom}. ${res}${phraseCadence(s)}.`;
  else annonce = `${nom}. ${res}${phraseCadence(s)}.`;
  coach.dire(annonce, { type: 'annonce', ton, prioritaire: true });

  if (i === etat.seance.dernierEffort && i > 0) coach.dire(tirer('dernier'), { ton: 'motive' });
  banniere(s.message || `${s.nom} · ${phraseCadence(s)}`);
}

// Appelée à chaque image pendant la course.
function gererTemps() {
  const { segs, total } = etat.seance;
  if (etat.ecoule >= total) { finir(true); return; }
  let i = 0;
  while (i < segs.length - 1 && etat.ecoule >= segs[i].fin) i++;
  if (i !== etat.idx) { etat.idx = i; debutSegment(i); }

  const s = segs[i];
  const suiv = segs[i + 1];
  const dans = etat.ecoule - s.debut;
  const reste = s.fin - etat.ecoule;
  const une = (cle) => (etat.faits.has(cle) ? false : (etat.faits.add(cle), true));

  // Annonce avant le changement (pas sur les segments trop courts, comme le repos Tabata)
  if (suiv && s.duree >= 15 && reste <= 5 && une('annonce')) {
    let t = `Dans 5 secondes, ${suiv.nom.toLowerCase()} !`;
    if (suiv.position === 'debout' && s.position !== 'debout') t += ' Prépare-toi à te lever.';
    else if (suiv.position !== 'debout' && s.position === 'debout') t += ' On se rassoit.';
    if (suiv.resistance - s.resistance >= 2) t += ` Monte la résistance à ${suiv.resistance}.`;
    else if (s.resistance - suiv.resistance >= 2) t += ` Baisse la résistance à ${suiv.resistance}.`;
    coach.dire(t, { type: 'annonce', ton: tonSegment(suiv), prioritaire: true });
    banniere(t, 5);
  }

  // Décompte 3-2-1 en bips
  if (s.duree >= 4) {
    for (const k of [3, 2, 1]) if (reste <= k && reste > k - 1 && une(`bip${k}`)) bip(880, 0.15);
  }

  // « Encore 10 secondes » sur les efforts
  if ((s.intensite === 'effort' || s.intensite === 'sprint') && s.duree >= 25 && reste <= 10 && reste > 8 && une('encore10')) {
    coach.dire(tirer('encore10'), { ton: 'motive' });
  }

  // Conseil de forme : un par segment, puis toutes les 2,5 minutes sur les longs segments
  if (s.duree >= 20 && dans >= 6 && reste > 8 && une('conseil0')) {
    let c;
    if (s.message) c = s.message;
    else if (s.intensite === 'recup' && suiv && suiv.effort > s.effort + 2 && s.duree >= 20) {
      c = `Prends une gorgée, le prochain arrive dans ${Math.round(reste)} secondes.`;
    } else c = tirer(contexteConseil(s));
    coach.dire(c, { ton: tonSegment(s) });
    if (c !== s.message) banniere(c);
  }
  const n = Math.floor((dans - 6) / 150);
  if (n >= 1 && reste > 20 && une(`conseil${n}`)) {
    const c = tirer(Math.random() < 0.3 ? 'general' : contexteConseil(s));
    coach.dire(c, { ton: tonSegment(s) });
    banniere(c);
  }

  // Mi-parcours
  if (!etat.miFait && etat.ecoule >= total / 2) {
    etat.miFait = true;
    if (reste > 6) coach.dire(tirer('mi'), { ton: 'motive' });
  }
}

/* ============================================================
   Animation : vélo de route, cycliste et route (Canvas 2D)
   Repère local : pédalier en (0,0), le vélo regarde vers la droite, y vers le bas.
   ============================================================ */
const VELO = {
  roueArr: [-41, -7], roueAv: [60, -7], rayon: 34,
  selle: [-14, -62], tete: [46, -64], douille: [49, -50],
};
// Prises sur le guidon de route (vue de côté)
const PRISES = { centre: [52, -70], cocottes: [61, -72], bas: [59, -52] };
const L = { cuisse: 52, tibia: 54, bras: 31, avantBras: 30, tronc: 50, manivelle: 17 };
const SOL = VELO.roueArr[1] + VELO.rayon; // y de la route

function poseCible(s) {
  const debout = s.position === 'debout';
  let hx = -22, hy = -80, allonge = 0.9; // allonge : bras plus ou moins tendus
  if (debout) { hx = 2; hy = -87; allonge = 0.86; }
  else if (s.intensite === 'sprint') { hx = -20; allonge = 0.82; }
  else if (s.terrain.startsWith('montee')) { hx = -25; hy = -79; }
  if (s.mains === 'bas' && !debout) allonge = Math.min(allonge, 0.84);
  const [mx, my] = PRISES[s.mains];
  return {
    hx, hy, allonge, mx, my, debout: debout ? 1 : 0,
    pente: TERRAINS[s.terrain].pente,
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

function majAnim(dt) {
  anim.t += dt;
  const c = anim.cible;
  if (!c) return;
  if (etat.mode === 'course') {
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

const tenue = { ...TENUES[localStorage.getItem(CLE.tenue)] || TENUES['noir-blanc'] };
tenue.peau = (TEINTS[localStorage.getItem(CLE.teint)] || TEINTS.moyen).peau;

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

  dessinerJambe(hanche, angle + Math.PI, false); // jambe éloignée
  dessinerVelo();
  // tronc : maillot, avec le cuissard à la taille
  trait([hanche, epaule], 18, maillot);
  disque(hanche, 9, tenue.cuissard);
  // tête sans visage et casque
  disque(centreTete, 10, tenue.peau);
  g.save();
  g.translate(centreTete[0], centreTete[1]);
  g.rotate(Math.atan2(uy, ux) + Math.PI / 2 - 0.35);
  g.beginPath();
  g.moveTo(-13, 1);
  g.quadraticCurveTo(-12, -13, 1, -13);
  g.quadraticCurveTo(13, -12, 12, 0);
  g.lineTo(8, 1);
  g.closePath();
  g.fillStyle = tenue.casque;
  g.fill();
  g.restore();
  dessinerJambe(hanche, angle, true); // jambe proche
  // bras proche : manche courte du maillot, avant-bras nu, gant
  const coude = ik(epaule[0], epaule[1], main[0], main[1], L.bras, L.avantBras, 1);
  trait([epaule, coude], 8.5, tenue.peau);
  trait([epaule, entre(epaule, coude, 0.55)], 10, maillot);
  trait([coude, main], 7.5, tenue.peau);
  disque(main, 5, tenue.gants);
}

function dessinerScene(largeur, hauteur, avecDecor = true) {
  // avec décor : écran d'entraînement ; sans décor : petit aperçu de la tenue, cadré serré
  const ech = avecDecor ? Math.min(largeur / 300, hauteur / 255) : Math.min(largeur / 190, hauteur / 185);
  const ox = largeur * (avecDecor ? 0.47 : 0.42), oy = hauteur * (avecDecor ? 0.66 : 0.78);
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
  anim.cible = poseCible(normaliserSegment({ effort: 6, mains: 'cocottes' }));
  Object.assign(anim.pose, anim.cible);
  anim.angle = 0.6;
  dessinerScene(r.width, r.height, false);
  g = sauve.g;
  Object.assign(anim, { pose: sauve.pose, angle: sauve.angle, cible: sauve.cible });
}

/* ============================================================
   Interface en cours de séance
   ============================================================ */
function majInterface() {
  const s = segActuel();
  if (!s) return;
  const dans = borner(etat.ecoule - s.debut, 0, s.duree);
  texte($('temps-seg'), fmt(s.duree - dans));
  texte($('temps-total'), fmt(etat.seance.total - etat.ecoule));
  $('arc').style.strokeDashoffset = String(276.46 * (dans / s.duree));
}

function boucle(ts) {
  const dt = etat.tsPrec == null ? 0 : Math.min(0.1, (ts - etat.tsPrec) / 1000);
  etat.tsPrec = ts;
  if (etat.mode === 'decompte') {
    etat.decompteReste -= dt;
    const n = Math.ceil(etat.decompteReste);
    if (n !== etat.decompteAffiche && n > 0) {
      etat.decompteAffiche = n;
      $('decompte-chiffre').textContent = String(n);
      bip(660, 0.15);
    }
    if (etat.decompteReste <= 0) finDecompte();
  }
  if (etat.mode === 'course') {
    etat.ecoule += dt * ACCEL;
    gererTemps();
  }
  if (etat.mode !== 'accueil' && etat.mode !== 'fin') {
    majAnim(dt);
    dessiner();
    majInterface();
  }
  requestAnimationFrame(boucle);
}

/* ============================================================
   Accueil : choix de la séance
   ============================================================ */
const choix = {
  gabarit: localStorage.getItem(CLE.gabarit) || '40-20',
  duree: Number(localStorage.getItem(CLE.duree)) || 25,
  graine: 0,
};
if (!DUREES.includes(choix.duree)) choix.duree = 25;

function remplirChoixSeance() {
  const sel = $('choix-gabarit');
  sel.innerHTML = '';
  for (const [id, gb] of Object.entries(GABARITS)) sel.add(new Option(gb.nom, id));
  sel.add(new Option('Mixte 25 min (séance fixe)', 'fixe'));
  if (localStorage.getItem(CLE.seance)) sel.add(new Option('Ma séance (fichier JSON)', 'fichier'));
  if (![...sel.options].some((o) => o.value === choix.gabarit)) choix.gabarit = '40-20';
  sel.value = choix.gabarit;
  const seg = $('choix-duree');
  seg.innerHTML = '';
  for (const m of DUREES) {
    const b = document.createElement('button');
    b.textContent = `${m} min`;
    b.dataset.min = m;
    b.addEventListener('click', () => {
      choix.duree = m;
      choix.graine = 0;
      localStorage.setItem(CLE.duree, m);
      majChoixSeance();
    });
    seg.appendChild(b);
  }
}

async function majChoixSeance() {
  const ajustable = Boolean(GABARITS[choix.gabarit]);
  for (const b of $('choix-duree').children) {
    b.disabled = !ajustable;
    b.classList.toggle('choisi', ajustable && Number(b.dataset.min) === choix.duree);
  }
  $('seance-erreur').classList.add('cache');
  try {
    let json;
    if (ajustable) json = GABARITS[choix.gabarit].fabriquer(choix.duree, choix.graine);
    else if (choix.gabarit === 'fichier') json = JSON.parse(localStorage.getItem(CLE.seance));
    else {
      const r = await fetch(SEANCE_FIXE, { cache: 'no-cache' });
      if (!r.ok) throw new Error(`${SEANCE_FIXE} introuvable (${r.status})`);
      json = await r.json();
    }
    etat.seance = preparerSeance(json);
    afficherSeance();
  } catch (e) {
    etat.seance = null;
    $('commencer').disabled = true;
    $('seance-nom').textContent = 'Séance indisponible';
    $('seance-info').textContent = '';
    erreurSeance(location.protocol === 'file:'
      ? 'La page doit être servie par un serveur web (GitHub Pages, ou « python3 -m http.server »).'
      : e.message);
  }
}

function afficherSeance() {
  const s = etat.seance;
  $('seance-nom').textContent = s.nom;
  $('seance-info').textContent = `${fmt(s.total)} · ${s.type === 'cardio' ? 'Cardio long' : 'Intervalles'}`
    + `${s.description ? ' — ' + s.description : ''}`;
  $('commencer').disabled = false;
  // aperçu du profil d'intensité
  const c = $('apercu');
  const r = c.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * dpr);
  c.height = Math.round(r.height * dpr);
  const x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, r.width, r.height);
  for (const seg of s.segs) {
    const x0 = (seg.debut / s.total) * r.width;
    const w = Math.max(1, (seg.duree / s.total) * r.width - (seg.duree > 15 ? 1 : 0));
    const h = (seg.effort / 10) * r.height;
    x.fillStyle = COULEURS[seg.intensite];
    x.fillRect(x0, r.height - h, w, h);
  }
}

function erreurSeance(msg) {
  $('seance-erreur').textContent = msg;
  $('seance-erreur').classList.remove('cache');
}

function surprendsMoi() {
  const ids = Object.keys(GABARITS);
  choix.gabarit = ids[Math.floor(Math.random() * ids.length)];
  choix.graine = 1 + Math.floor(Math.random() * 1e9);
  $('choix-gabarit').value = choix.gabarit;
  localStorage.setItem(CLE.gabarit, choix.gabarit);
  majChoixSeance();
}

/* ---------- Voix ---------- */
function remplirVoix() {
  if (!('speechSynthesis' in window)) {
    $('avis-voix').textContent = "La synthèse vocale n'est pas disponible dans ce navigateur.";
    return;
  }
  const toutes = speechSynthesis.getVoices();
  const langue = (v) => (v.lang || '').replace('_', '-').toLowerCase();
  const fr = toutes.filter((v) => langue(v).startsWith('fr'));
  const score = (v) => (langue(v) === 'fr-ca' ? 2 : 0) + (v.localService ? 1 : 0);
  fr.sort((a, b) => score(b) - score(a));
  const sel = $('choix-voix');
  sel.innerHTML = '';
  if (!fr.length) {
    sel.add(new Option('Voix par défaut du téléphone', ''));
    $('avis-voix').textContent = toutes.length
      ? 'Aucune voix française trouvée : installe les données vocales françaises (Réglages Android › Synthèse vocale).'
      : '';
    coach.voix = null;
    return;
  }
  for (const v of fr) sel.add(new Option(`${v.name} (${v.lang})${v.localService ? '' : ' · en ligne'}`, v.voiceURI));
  const memo = localStorage.getItem(CLE.voix);
  const choisie = fr.find((v) => v.voiceURI === memo) || fr[0];
  sel.value = choisie.voiceURI;
  coach.voix = choisie;
  $('avis-voix').textContent = choisie.localService ? ''
    : "Cette voix utilise Internet : pour l'entraînement hors ligne, choisis une voix sans « en ligne ».";
}

/* ---------- Tenue ---------- */
function remplirTenue() {
  const st = $('choix-tenue');
  for (const [id, t] of Object.entries(TENUES)) st.add(new Option(t.nom, id));
  st.value = TENUES[localStorage.getItem(CLE.tenue)] ? localStorage.getItem(CLE.tenue) : 'noir-blanc';
  const sp = $('choix-teint');
  for (const [id, t] of Object.entries(TEINTS)) sp.add(new Option(t.nom, id));
  sp.value = TEINTS[localStorage.getItem(CLE.teint)] ? localStorage.getItem(CLE.teint) : 'moyen';
  const appliquer = () => {
    Object.assign(tenue, TENUES[st.value], { peau: TEINTS[sp.value].peau });
    localStorage.setItem(CLE.tenue, st.value);
    localStorage.setItem(CLE.teint, sp.value);
    dessinerApercuTenue();
  };
  st.addEventListener('change', appliquer);
  sp.addEventListener('change', appliquer);
}

/* ============================================================
   Événements
   ============================================================ */
$('commencer').addEventListener('click', demarrer);
$('surprise').addEventListener('click', surprendsMoi);
$('choix-gabarit').addEventListener('change', (e) => {
  choix.gabarit = e.target.value;
  choix.graine = 0;
  localStorage.setItem(CLE.gabarit, choix.gabarit);
  majChoixSeance();
});
// Les boutons de pause ignorent les touchers reçus juste après l'apparition du menu.
const siActif = (f) => () => { if (performance.now() >= etat.boutonsActifsA) f(); };
$('btn-reprendre').addEventListener('click', siActif(reprendre));
$('btn-recommencer').addEventListener('click', siActif(recommencerIntervalle));
$('btn-terminer').addEventListener('click', siActif(terminerDemande));
$('btn-accueil').addEventListener('click', () => {
  etat.mode = 'accueil';
  montrer('accueil');
  majChoixSeance();
  dessinerApercuTenue();
});

// Un toucher n'importe où pendant la séance met en pause.
$('entrainement').addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  if ((etat.mode === 'course' || etat.mode === 'decompte') && performance.now() > etat.ignorerTapJusqua) {
    e.preventDefault();
    pause();
  }
});
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' && e.code !== 'Escape') return;
  if (etat.mode === 'course' || etat.mode === 'decompte') { e.preventDefault(); pause(); }
  else if (etat.mode === 'pause' && e.code === 'Space') { e.preventDefault(); reprendre(); }
});

// Geste retour Android : pause au lieu de quitter.
window.addEventListener('popstate', () => {
  if (['course', 'decompte', 'pause'].includes(etat.mode)) {
    pause();
    history.pushState({ seance: true }, '');
  }
});
// Sortie du plein écran (souvent par le geste retour) : pause.
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && etat.mode === 'course') pause();
});
// Appel, verrouillage, changement d'appli : pause automatique.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause(true);
  else if (etat.mode === 'pause') verrouiller();
});

$('mode-voix').value = coach.mode;
$('mode-voix').addEventListener('change', (e) => { coach.mode = e.target.value; localStorage.setItem(CLE.modeVoix, coach.mode); });
$('choix-voix').addEventListener('change', (e) => {
  coach.voix = speechSynthesis.getVoices().find((v) => v.voiceURI === e.target.value) || null;
  localStorage.setItem(CLE.voix, e.target.value);
  remplirVoix();
});
$('tester-voix').addEventListener('click', () => {
  initAudio();
  bip(880, 0.15);
  coach.dire('Salut ! Je vais te guider pendant ta séance. On y va quand tu veux.', { type: 'annonce', ton: 'motive', prioritaire: true, force: true });
});
$('fichier-json').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const json = JSON.parse(await f.text());
    preparerSeance(json); // valide avant de mémoriser
    localStorage.setItem(CLE.seance, JSON.stringify(json));
    choix.gabarit = 'fichier';
    localStorage.setItem(CLE.gabarit, 'fichier');
    remplirChoixSeance();
    majChoixSeance();
  } catch (err) {
    erreurSeance(`Fichier invalide : ${err.message}`);
  }
  e.target.value = '';
});

if ('speechSynthesis' in window) {
  remplirVoix();
  speechSynthesis.addEventListener?.('voiceschanged', remplirVoix);
}
remplirChoixSeance();
majChoixSeance();
remplirTenue();
dessinerApercuTenue();
requestAnimationFrame(boucle);
