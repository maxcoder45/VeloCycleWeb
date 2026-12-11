'use strict';
/* Vélo coach — Version 1
   Minuterie, écran d'entraînement, silhouette et route, séance JSON, bips, voix, pause,
   plein écran et écran toujours allumé. Aucun framework, aucune dépendance. */

/* ============================================================
   Constantes
   ============================================================ */
const PARAMS = new URLSearchParams(location.search);
// ?x=10 accélère le temps de la séance (pour tester sans pédaler 25 minutes).
const ACCEL = Math.min(60, Math.max(1, Number(PARAMS.get('x')) || 1));
const SEANCE_BASE = 'seances/mixte-25min.json';
const CLE = { voix: 'velo.voix', modeVoix: 'velo.modeVoix', seance: 'velo.seanceJSON' };

const TERRAINS = {
  'plat':         { nom: 'Plat',         pente: 0 },
  'faux-plat':    { nom: 'Faux-plat',    pente: 3 },
  'montee':       { nom: 'Montée',       pente: 6 },
  'montee-raide': { nom: 'Montée raide', pente: 10 },
  'descente':     { nom: 'Descente',     pente: -4 },
};
const MAINS = { centre: 'mains au centre', cotes: 'mains aux côtés', bout: 'mains au bout' };
const COULEURS = { recup: '#3b8cff', endurance: '#2ecc71', effort: '#ff9230', sprint: '#ff3b3b' };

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
  const mains = normaliser(s.mains);
  const seg = {
    nom: String(s.nom || 'Segment'),
    duree: Math.max(1, Number(s.duree) || 30),
    terrain,
    effort: borner(Math.round(Number(s.effort) || 3), 1, 10),
    cadence: [Math.min(...cad), Math.max(...cad)],
    position: normaliser(s.position) === 'debout' ? 'debout' : 'assis',
    mains: MAINS[mains] ? mains : 'cotes',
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
    'Mains au bout du guidon.',
    'Hanches au-dessus de la selle, pas de balancement.',
    'Dos droit, regard devant.',
    'Laisse ton poids descendre dans les pédales.',
  ],
  sprint: [
    'Assez de résistance pour ne pas rebondir sur la selle.',
    'Regard devant, mains détendues.',
    'Lâche rien, vite les jambes !',
    'Envoye, envoye !',
  ],
  recup: [
    'Prends une gorgée d\'eau.',
    'Respire profondément, relâche les épaules.',
    'Laisse redescendre le cœur.',
    'Secoue tes mains, détends ta mâchoire.',
  ],
  general: [
    'Vérifie ta posture : épaules basses, dos long.',
    'Pense à t\'hydrater.',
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
  const p = (dispo.length ? dispo : liste)[Math.floor(Math.random() * (dispo.length || liste.length))];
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
   Navigation entre écrans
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
  const barre = $('barre-effort');
  barre.innerHTML = '<span></span>'.repeat(10);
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
  [...$('barre-effort').children].forEach((sp, k) => sp.classList.toggle('on', k < s.effort));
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
  coach.dire(`${etat.seance.nom}. Prépare-toi, on part dans 3 secondes.`, { type: 'annonce', ton: 'normal', prioritaire: true });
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
  let annonce;
  if (s.duree < 12) annonce = s.nom; // segments très courts (Tabata) : un mot suffit
  else if (prec && (s.intensite === 'effort' || s.intensite === 'sprint') && prec.effort < s.effort) annonce = `Go ! ${nom}. ${phraseCadence(s)}.`;
  else annonce = `${nom}. ${phraseCadence(s)}.`;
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
  const f = etat.faits;
  const une = (cle) => (f.has(cle) ? false : (f.add(cle), true));

  // Annonce avant le changement
  if (suiv && s.duree >= 8 && reste <= 5 && une('annonce')) {
    let t = `Dans 5 secondes, ${suiv.nom.toLowerCase()} !`;
    if (suiv.position === 'debout' && s.position !== 'debout') t += ' Prépare-toi à te lever.';
    else if (suiv.position !== 'debout' && s.position === 'debout') t += ' On se rassoit.';
    if (suiv.effort - s.effort >= 2) t += ' Monte la résistance.';
    else if (s.effort - suiv.effort >= 2) t += ' Baisse la résistance.';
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
    if (!(reste <= 6)) coach.dire(tirer('mi'), { ton: 'motive' });
  }
}

/* ============================================================
   Animation : silhouette et route (Canvas 2D)
   Repère local : pédalier en (0,0), le vélo regarde vers la droite, y vers le bas.
   ============================================================ */
const POSES = {
  assis:  { hx: -24, hy: -80, phi: 40, debout: 0 },
  montee: { hx: -28, hy: -79, phi: 47, debout: 0 },
  sprint: { hx: -22, hy: -81, phi: 55, debout: 0 },
  debout: { hx: -2,  hy: -86, phi: 28, debout: 1 },
};
const PRISES = { centre: [33, -88], cotes: [47, -91], bout: [59, -103] };
const L = { cuisse: 52, tibia: 54, bras: 27, avantBras: 26, tronc: 50, manivelle: 17 };

function poseCible(s) {
  let p = POSES.assis;
  if (s.position === 'debout') p = POSES.debout;
  else if (s.intensite === 'sprint') p = POSES.sprint;
  else if (s.terrain.startsWith('montee')) p = POSES.montee;
  const [mx, my] = PRISES[s.mains];
  return {
    ...p, mx, my,
    pente: TERRAINS[s.terrain].pente,
    couleur: hexVersRgb(COULEURS[s.intensite]),
    sprint: s.intensite === 'sprint' ? 1 : 0,
    rpm: (s.cadence[0] + s.cadence[1]) / 2,
  };
}

const anim = {
  rpm: 0, angle: 0, defil: 0, t: 0,
  pose: { hx: -24, hy: -80, phi: 40, debout: 0, mx: 47, my: -91, pente: 0, couleur: [46, 204, 113], sprint: 0 },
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
    anim.defil += anim.rpm * 1.2 * dt;
  }
  const k = 1 - Math.exp(-dt * 3);
  const p = anim.pose;
  for (const cle of ['hx', 'hy', 'phi', 'debout', 'mx', 'my', 'sprint']) p[cle] += (c[cle] - p[cle]) * k;
  p.pente += (c.pente - p.pente) * (1 - Math.exp(-dt * 1.5));
  p.couleur = p.couleur.map((v, j) => v + (c.couleur[j] - v) * k);
}

const scene = $('scene');
const g = scene.getContext('2d');
let W = 0, H = 0, DPR = 1;
function redimensionner() {
  const r = scene.getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = r.width; H = r.height;
  scene.width = Math.max(1, Math.round(W * DPR));
  scene.height = Math.max(1, Math.round(H * DPR));
}
new ResizeObserver(redimensionner).observe(scene);

// Cinématique inverse à deux segments : renvoie l'articulation (genou ou coude).
function ik(ax, ay, bx, by, l1, l2, sens) {
  const dx = bx - ax, dy = by - ay;
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const a = Math.atan2(dy, dx);
  const al = Math.acos(borner((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return [ax + l1 * Math.cos(a + sens * al), ay + l1 * Math.sin(a + sens * al)];
}
function trait(pts, largeur, couleur) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.lineWidth = largeur;
  g.strokeStyle = couleur;
  g.stroke();
}

function dessinerJambe(hanche, angle, couleur, proche) {
  const pied = [L.manivelle * Math.cos(angle), L.manivelle * Math.sin(angle)];
  const genou = ik(hanche[0], hanche[1], pied[0], pied[1], L.cuisse, L.tibia, -1);
  // si la pédale est hors de portée, le pied s'arrête au bout du tibia
  const vx = pied[0] - genou[0], vy = pied[1] - genou[1], n = Math.hypot(vx, vy) || 1;
  const cheville = [genou[0] + (vx / n) * Math.min(n, L.tibia), genou[1] + (vy / n) * Math.min(n, L.tibia)];
  // manivelle et pédale
  trait([[0, 0], pied], 5, proche ? '#d5dbe8' : '#6b7690');
  trait([[pied[0] - 7, pied[1]], [pied[0] + 7, pied[1]]], 4, proche ? '#d5dbe8' : '#6b7690');
  trait([hanche, genou], 13, couleur);
  trait([genou, cheville], 10, couleur);
  trait([[cheville[0] - 3, cheville[1] - 1], [cheville[0] + 10, cheville[1] + 1]], 7, couleur);
}

function dessinerVelo(angle) {
  const cadre = '#aab4c8';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // base et pieds
  trait([[-58, 42], [74, 42]], 6, cadre);
  trait([[-48, 42], [-12, -22]], 6, cadre);
  trait([[70, 42], [52, 6]], 6, cadre);
  // volant d'inertie
  g.beginPath();
  g.arc(52, 6, 22, 0, Math.PI * 2);
  g.fillStyle = '#1b2234';
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = cadre;
  g.stroke();
  for (let k = 0; k < 3; k++) {
    const a = angle * 2.5 + (k * Math.PI * 2) / 3;
    trait([[52, 6], [52 + 18 * Math.cos(a), 6 + 18 * Math.sin(a)]], 2, '#56627d');
  }
  // carter de chaîne, cadre, tige de selle, potence
  trait([[0, 0], [52, 6]], 9, '#39445a');
  trait([[-12, -22], [0, 0]], 6, cadre);
  trait([[-12, -22], [40, -30]], 7, cadre);
  trait([[-12, -22], [-26, -70]], 5, cadre);
  trait([[40, -30], [36, -84]], 6, cadre);
  // selle
  trait([[-40, -74], [-14, -73]], 7, '#5a647c');
  // guidon
  trait([[36, -84], [30, -88], [50, -92], [60, -104]], 5, cadre);
  g.beginPath();
  g.arc(0, 0, 5, 0, Math.PI * 2);
  g.fillStyle = cadre;
  g.fill();
}

function dessinerCycliste(angle) {
  const p = anim.pose;
  const coul = rgb(p.couleur);
  const coulLoin = rgb(p.couleur, 0.62);
  // respiration : léger mouvement du tronc, plus rapide quand l'effort monte
  const periode = p.sprint > 0.5 ? 1.6 : 3.4;
  const souffle = Math.sin((anim.t * 2 * Math.PI) / periode);
  // debout : la hanche suit un peu le coup de pédale
  const hanche = [
    p.hx + p.debout * 1.5 * Math.sin(angle * 2),
    p.hy + p.debout * 2.5 * Math.cos(angle * 2) + souffle * 0.4,
  ];
  const phi = ((p.phi + souffle * 1.2) * Math.PI) / 180;
  const u = [Math.sin(phi), -Math.cos(phi)];
  const epaule = [hanche[0] + u[0] * L.tronc, hanche[1] + u[1] * L.tronc - souffle * 0.6];
  const main = [p.mx, p.my];

  dessinerJambe(hanche, angle + Math.PI, coulLoin, false); // jambe éloignée
  dessinerVelo(angle);
  // tronc
  trait([hanche, epaule], 17, coul);
  // tête (sans visage)
  g.beginPath();
  g.arc(epaule[0] + u[0] * 16 + 5, epaule[1] + u[1] * 16 + 1, 11, 0, Math.PI * 2);
  g.fillStyle = coul;
  g.fill();
  dessinerJambe(hanche, angle, coul, true); // jambe proche
  // bras proche
  const coude = ik(epaule[0], epaule[1], main[0], main[1], L.bras, L.avantBras, 1);
  trait([epaule, coude], 9, coul);
  trait([coude, main], 8, coul);
  g.beginPath();
  g.arc(main[0], main[1], 4.5, 0, Math.PI * 2);
  g.fillStyle = coul;
  g.fill();
}

function dessiner() {
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const ciel = g.createLinearGradient(0, 0, 0, H);
  ciel.addColorStop(0, '#18243f');
  ciel.addColorStop(1, '#0d1322');
  g.fillStyle = ciel;
  g.fillRect(0, 0, W, H);

  const ech = Math.min(W / 300, H / 245);
  const ox = W * 0.5, oy = H * 0.68;

  // collines lointaines (parallaxe lente)
  for (const [vit, haut, coul, amp] of [[0.04, 0.55, '#1a2643', 26], [0.1, 0.62, '#1f2d4d', 18]]) {
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) {
      const X = x / ech + anim.defil * vit;
      g.lineTo(x, H * haut - amp * ech * (0.6 * Math.sin(X / 90) + 0.4 * Math.sin(X / 37 + 1)));
    }
    g.lineTo(W, H);
    g.closePath();
    g.fillStyle = coul;
    g.fill();
  }

  g.save();
  g.translate(ox, oy);
  g.scale(ech, ech);
  g.rotate((-anim.pose.pente * Math.PI) / 180); // la route et le vélo suivent la pente

  // route
  g.fillStyle = '#262e40';
  g.fillRect(-3000, 42, 6000, 120);
  g.fillStyle = '#3a4560';
  g.fillRect(-3000, 40, 6000, 4);
  const pas = 50, dec = anim.defil % pas;
  g.fillStyle = 'rgba(220,226,238,.55)';
  for (let x = -700 - dec; x < 700; x += pas) g.fillRect(x, 70, 24, 3);
  // bornes au bord de la route
  const pasB = 150, decB = anim.defil % pasB;
  for (let x = -750 - decB; x < 750; x += pasB) {
    trait([[x, 41], [x, 26]], 3, '#55617c');
    trait([[x, 27], [x, 31]], 3, '#ff9230');
  }

  // lignes de vitesse en sprint
  if (anim.pose.sprint > 0.02) {
    g.globalAlpha = anim.pose.sprint * 0.55;
    for (let k = 0; k < 7; k++) {
      const y = -125 + k * 21;
      const x = -55 - ((anim.defil * 3 + k * 97) % 230);
      trait([[x, y], [x - 30 - (k % 3) * 12, y]], 2.5, '#dfe6f5');
    }
    g.globalAlpha = 1;
  }

  g.lineCap = 'round';
  g.lineJoin = 'round';
  dessinerCycliste(anim.angle);
  g.restore();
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
   Accueil : séance, voix, réglages
   ============================================================ */
function afficherSeance() {
  const s = etat.seance;
  $('seance-nom').textContent = s.nom;
  $('seance-info').textContent = `${fmt(s.total)} · ${s.type === 'cardio' ? 'Cardio long' : 'Intervalles'} · `
    + `${s.segs.length} segments${s.description ? ' — ' + s.description : ''}`;
  $('commencer').disabled = false;
  $('seance-erreur').classList.add('cache');
  $('seance-base').classList.toggle('cache', !localStorage.getItem(CLE.seance));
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
    const w = Math.max(1, (seg.duree / s.total) * r.width - 1);
    const h = (seg.effort / 10) * r.height;
    x.fillStyle = COULEURS[seg.intensite];
    x.fillRect(x0, r.height - h, w, h);
  }
}

function erreurSeance(msg) {
  $('seance-erreur').textContent = msg;
  $('seance-erreur').classList.remove('cache');
}

async function chargerSeanceInitiale() {
  const perso = localStorage.getItem(CLE.seance);
  if (perso) {
    try { etat.seance = preparerSeance(JSON.parse(perso)); afficherSeance(); return; }
    catch (e) { localStorage.removeItem(CLE.seance); }
  }
  try {
    const r = await fetch(SEANCE_BASE, { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    etat.seance = preparerSeance(await r.json());
    afficherSeance();
  } catch (e) {
    $('seance-nom').textContent = 'Aucune séance';
    erreurSeance(`Impossible de lire ${SEANCE_BASE}. La page doit être servie par un serveur web `
      + '(GitHub Pages, ou « python3 -m http.server »). Tu peux aussi charger un fichier JSON.');
  }
}

function remplirVoix() {
  if (!('speechSynthesis' in window)) {
    $('avis-voix').textContent = 'La synthèse vocale n\'est pas disponible dans ce navigateur.';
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
    : 'Cette voix utilise Internet : pour l\'entraînement hors ligne, choisis une voix sans « en ligne ».';
}

/* ============================================================
   Événements
   ============================================================ */
$('commencer').addEventListener('click', demarrer);
// Les boutons de pause ignorent les touchers reçus juste après l'apparition du menu.
const siActif = (f) => () => { if (performance.now() >= etat.boutonsActifsA) f(); };
$('btn-reprendre').addEventListener('click', siActif(reprendre));
$('btn-recommencer').addEventListener('click', siActif(recommencerIntervalle));
$('btn-terminer').addEventListener('click', siActif(terminerDemande));
$('btn-accueil').addEventListener('click', () => { etat.mode = 'accueil'; montrer('accueil'); if (etat.seance) afficherSeance(); });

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
    etat.seance = preparerSeance(json);
    localStorage.setItem(CLE.seance, JSON.stringify(json));
    afficherSeance();
  } catch (err) {
    erreurSeance(`Fichier invalide : ${err.message}`);
  }
  e.target.value = '';
});
$('seance-base').addEventListener('click', () => {
  localStorage.removeItem(CLE.seance);
  etat.seance = null;
  chargerSeanceInitiale();
});

if ('speechSynthesis' in window) {
  remplirVoix();
  speechSynthesis.addEventListener?.('voiceschanged', remplirVoix);
}
chargerSeanceInitiale();
requestAnimationFrame(boucle);
