'use strict';
/* Moteur commun — indépendant de l'appareil.
   Outils, bips, coach vocale, phrases communes, lecture des séances (blocs et répétitions),
   écran toujours allumé et plein écran. Le module de l'appareil choisi (velo.js, elliptique.js) fournit APPAREIL :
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
    zone: s.zone ?? null,
    message: String(s.message || ''),
    libre: Boolean(s.libre), // cardio : pas de consigne d'effort ni de résistance
    // (les anciens champs « cadence » et « position » sont ignorés : le cycliste choisit)
    intensite: s.intensite,
    // elliptique : « bras » (actifs ou jambes) et « sens » (avant ou arriere) ; ignorés par le vélo
    bras: s.bras === 'jambes' ? 'jambes' : s.bras === 'actifs' ? 'actifs' : null,
    sens: s.sens === 'arriere' ? 'arriere' : s.sens === 'avant' ? 'avant' : null,
  };
  seg.intensite = intensite(seg);
  if (APPAREIL.adapterSegment) APPAREIL.adapterSegment(seg); // course : noms Course / Récup, 30 s au moins
  return seg;
}

// Déplie récursivement un groupe ; « pos » = rang du segment dans un tour du groupe.
// Un segment peut porter « pair » : des valeurs qui remplacent les siennes aux répétitions paires
// (ex. { "terrain": "montee" } pour alterner plat et côte).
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
  // champ facultatif « appareil » : une séance prévue pour un seul appareil ; sans ce champ, elle va sur tous
  if (json.appareil && APPAREILS[json.appareil] && json.appareil !== APPAREIL.id) {
    throw new Error(`Cette séance est prévue pour : ${APPAREILS[json.appareil].nom}.`);
  }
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
  const seance = {
    nom: String(json.nom || 'Séance'),
    type: json.type === 'cardio' ? 'cardio' : 'hiit',
    description: String(json.description || ''),
    segs, blocs, total: t, dernierEffort, source: json,
  };
  if (APPAREIL.varier) APPAREIL.varier(seance); // l'appareil ajoute ses variantes (elliptique : bras, à reculons)
  return seance;
}

/* ============================================================
   Son : bips (Web Audio)
   ============================================================ */
let ctxAudio = null;
// Contexte audio, créé au besoin (il ne joue qu'après un geste de l'utilisateur, voir initAudio).
function contexteAudio() {
  if (!ctxAudio) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (C) ctxAudio = new C();
  }
  return ctxAudio;
}
function initAudio() {
  contexteAudio();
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

// Coup de sifflet (départ d'un sprint) : son aigu qui roule, fabriqué sans fichier.
function sifflet() {
  if (!ctxAudio) return;
  const t = ctxAudio.currentTime;
  const o = ctxAudio.createOscillator(), g = ctxAudio.createGain();
  const lfo = ctxAudio.createOscillator(), prof = ctxAudio.createGain();
  o.frequency.value = 2900;
  lfo.frequency.value = 28;   // roulement de la bille
  prof.gain.value = 140;
  lfo.connect(prof).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22, t + 0.03);
  g.gain.setValueAtTime(0.22, t + 0.42);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  o.connect(g).connect(ctxAudio.destination);
  for (const n of [o, lfo]) { n.start(t); n.stop(t + 0.6); }
}
// Cloche (fin de séance) : quelques harmoniques qui s'éteignent lentement.
function cloche() {
  if (!ctxAudio) return;
  const t = ctxAudio.currentTime;
  [[1, 0.3], [2.76, 0.14], [5.4, 0.07], [8.93, 0.04]].forEach(([k, vol]) => {
    const o = ctxAudio.createOscillator(), g = ctxAudio.createGain();
    o.frequency.value = 660 * k;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2 / Math.sqrt(k));
    o.connect(g).connect(ctxAudio.destination);
    o.start(t);
    o.stop(t + 2.3);
  });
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

// Phrases de l'annonceur (voix du téléphone) : il décrit l'entraînement, sans plus.
// Les commentaires, encouragements et conseils viennent du partenaire (PARTENAIRE, partenaire.js).
const PHRASES = {
  accueil: ['Bienvenue.', 'Bonne séance.', 'Début de la séance.', 'La séance commence.'],
  premier: ['Première étape :', 'On démarre avec :', 'Pour débuter :', 'On commence par :'],
  prochaine: ['Prochaine étape :', 'Ensuite :', "Ce qui s'en vient :", 'Dans quelques secondes :', 'La suite :',
    'Prochain morceau :', 'Après ça :', "Ça s'en vient :"],
  reprise: ['On repart.', "C'est reparti.", 'On reprend.', 'Reprise de la séance.'],
  derniere15: ['Dernières 15 secondes.', 'Encore 15 secondes.', 'Plus que 15 secondes.', '15 secondes.'],
  mi: ['Mi-parcours.', 'La moitié de la séance est faite.', 'On est à la moitié de la séance.', 'Mi-séance.'],
  fin: ['Séance terminée.', 'Fin de la séance.', 'Séance complétée.'],
};

// Tirages récents, gardés d'une séance à l'autre : la séance suivante ne recommence pas pareil.
const CLE_RECENTS = 'velo.recents';
const recents = new Map(Object.entries((() => {
  try { return JSON.parse(localStorage.getItem(CLE_RECENTS)) || {}; } catch { return {}; }
})()));
let minuterieRecents = null;
function memoriserRecents() {
  clearTimeout(minuterieRecents);
  minuterieRecents = setTimeout(() => {
    try { localStorage.setItem(CLE_RECENTS, JSON.stringify(Object.fromEntries(recents))); } catch { /* plein */ }
  }, 500);
}
// Tire au hasard dans une liste en évitant les tirages récents (60 % de la liste).
function tirerDans(cle, liste, valeur = (x) => x) {
  const deja = recents.get(cle) || [];
  const dispo = liste.filter((p) => !deja.includes(valeur(p)));
  const choix = dispo.length ? dispo : liste;
  const p = choix[Math.floor(Math.random() * choix.length)];
  deja.push(valeur(p));
  while (deja.length > Math.max(1, Math.ceil(liste.length * 0.6))) deja.shift();
  recents.set(cle, deja);
  memoriserRecents();
  return p;
}
// Une phrase de l'annonceur.
const tirer = (banque) => tirerDans(banque, PHRASES[banque]);
const auHasard = (p) => Math.random() < p;

/* ---------- Voix du partenaire enregistrées (voix/manifeste.js, créé par outils/generer_voix.py) ----------
   Les fichiers sont déjà nettoyés par le script (silence coupé, volume égalisé) : l'appli les joue tels quels. */
const enregistrements = {
  voix: 'antoine',         // voix du partenaire (suit la silhouette)
  tampons: new Map(),      // fichier → AudioBuffer prêt à jouer
  enCours: new Set(),
  tous: () => (typeof CLIPS !== 'undefined' && Array.isArray(CLIPS) ? CLIPS : []),
  // seulement les phrases de l'appareil choisi (tronc commun + son fichier) : pas de « on roule » sur le tapis
  liste(cat) {
    const ids = new Set((PARTENAIRE[cat] || []).map((e) => e.id));
    return this.tous().filter((c) => c.c === cat && c.v === this.voix && ids.has(c.id));
  },
  async charger(c) {
    const ctx = contexteAudio();
    if (!ctx || this.tampons.has(c.f) || this.enCours.has(c.f)) return;
    this.enCours.add(c.f);
    try {
      const r = await fetch(`voix/${c.f}`);
      if (r.ok) this.tampons.set(c.f, await ctx.decodeAudioData(await r.arrayBuffer()));
    } catch (e) { /* fichier absent : la voix du téléphone prendra le relais */ }
    this.enCours.delete(c.f);
  },
  // Garde trois enregistrements prêts par moment, choisis au hasard.
  precharger(cat) {
    const l = this.liste(cat);
    const reste = l.filter((c) => !this.tampons.has(c.f) && !this.enCours.has(c.f));
    for (let prets = l.length - reste.length; prets < 3 && reste.length; prets++) {
      this.charger(reste.splice(Math.floor(Math.random() * reste.length), 1)[0]);
    }
  },
  prechargerTout() { for (const cat of Object.keys(PARTENAIRE)) this.precharger(cat); },
  changerVoix(v) {
    if (v === this.voix) return;
    this.voix = v;
    this.tampons.clear();
    this.prechargerTout();
  },
};

/* ---------- Le partenaire : Antoine (silhouette homme) ou Sylvie (silhouette femme) ----------
   Il roule avec le cycliste et commente. Il parle APRÈS l'annonceur, une demi-seconde après que la voix
   du téléphone s'est tue (Android baisse parfois le son de l'appli pendant qu'elle parle). Un commentaire
   qui attend trop longtemps est abandonné. Sans enregistrement, sa phrase est dite par la voix du téléphone. */
const PAUSE_APRES_ANNONCE = 500; // ms
const ATTENTE_MAX = 8000;         // ms
const partenaire = {
  actif: true,
  attente: null,     // { cat, pret, expire, force }
  finAnnonce: 0,     // dernier instant où la voix du téléphone parlait
  joues: 0,          // commentaires enregistrés joués pendant la séance
  auTelephone: 0,    // commentaires dits par la voix du téléphone (enregistrement absent ou pas prêt)
  surParole: null,   // (texte) => … : l'appli affiche le commentaire
  telDepuis: 0,      // instant où le partenaire a commencé à parler avec la voix du téléphone (0 : non)
  texte(e) { return (enregistrements.voix === 'sylvie' ? e.s : e.a) || e.t; },
  // Demande un commentaire d'un moment ; le plus récent remplace celui qui attendait.
  dire(cat, { delai = 0, force = false } = {}) {
    if (!PARTENAIRE[cat] || (!force && (!this.actif || coach.muet))) return;
    const t = performance.now() + delai * 1000;
    this.attente = { cat, pret: t, expire: t + ATTENTE_MAX, force };
  },
  annuler() { this.attente = null; },
  // Pour l'animation : 0 (silence) à 1 (parle fort). Enregistrement : niveau mesuré ; téléphone : niveau simulé.
  niveauVoix() {
    if (coach.clip) return coach.niveau();
    if (this.telDepuis && telephoneParle()) return 0.35 + 0.3 * Math.abs(Math.sin(performance.now() / 110));
    return 0;
  },
  // À chaque image : dit le commentaire en attente quand la voie est libre.
  tic() {
    const t = performance.now();
    if (telephoneParle() || (typeof annonceur !== 'undefined' && annonceur.parle())) this.finAnnonce = t;
    else if (this.telDepuis && t - this.telDepuis > 400) this.telDepuis = 0;
    const a = this.attente;
    if (!a) return;
    if (t > a.expire) { this.attente = null; return; }
    if (t < a.pret || coach.parle() || t - this.finAnnonce < PAUSE_APRES_ANNONCE) return;
    this.attente = null;
    this.jouer(a.cat);
  },
  jouer(cat) {
    const ctx = contexteAudio();
    const prets = enregistrements.liste(cat).filter((c) => enregistrements.tampons.has(c.f));
    let texte;
    if (ctx && prets.length) {
      const c = tirerDans(`p-${cat}`, prets, (x) => x.t);
      const tampon = enregistrements.tampons.get(c.f);
      enregistrements.tampons.delete(c.f); // libère la mémoire ; un autre est chargé à sa place
      enregistrements.precharger(cat);
      coach.jouerClip(tampon);
      texte = c.t;
      // bravo de fin de bloc : souvent, un pouce levé
      if (cat === 'finBloc' && Math.random() < 0.6 && typeof leverLePouce === 'function') leverLePouce();
      this.joues++;
    } else {
      texte = this.texte(tirerDans(`p-${cat}`, PARTENAIRE[cat], (e) => this.texte(e)));
      coach.parlerTelephone(texte, 'motive'); // jamais avec la voix de l'annonceur
      this.telDepuis = performance.now();
      this.auTelephone++;
    }
    if (this.surParole) this.surParole(texte);
  },
};
const telephoneParle = () => 'speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending);

// L'annonceur (voix du téléphone) ; joue aussi les enregistrements du partenaire.
const coach = {
  voix: null,
  muet: false,   // « Sans voix (bips seulement) »
  clip: null,    // enregistrement du partenaire en cours
  attente: [],   // annonces à dire après l'enregistrement en cours
  dire(phrase, { ton = 'normal', prioritaire = false, force = false } = {}) {
    if ((this.muet && !force) || !phrase) return;
    if (prioritaire) this.taire();
    if (this.clip) this.attente.push([phrase, ton]);
    else this.parler(phrase, ton);
  },
  jouerClip(tampon) {
    const ctx = contexteAudio();
    initAudio();
    const src = ctx.createBufferSource();
    src.buffer = tampon;
    // l'analyseur mesure le niveau de la voix : le personnage bouge la tête en parlant
    if (!this.analyseur) {
      this.analyseur = ctx.createAnalyser();
      this.analyseur.fftSize = 512;
      this.mesure = new Float32Array(this.analyseur.fftSize);
    }
    src.connect(this.analyseur);
    src.connect(ctx.destination);
    this.clip = src;
    src.onended = () => {
      if (this.clip !== src) return; // interrompu
      this.clip = null;
      for (const [t, tn] of this.attente.splice(0)) this.parler(t, tn);
    };
    src.start();
  },
  // L'annonceur enregistré (annonceur.js) d'abord, s'il est choisi ; sinon la voix du téléphone.
  parler(texte, ton) {
    if (!texte) return;
    if (typeof annonceur !== 'undefined' && annonceur.dire(texte, Boolean(this.voix))) return;
    this.parlerTelephone(texte, ton);
  },
  parlerTelephone(texte, ton) {
    if (!('speechSynthesis' in window) || !texte) return;
    const u = new SpeechSynthesisUtterance(texte);
    if (this.voix) { u.voice = this.voix; u.lang = this.voix.lang; } else { u.lang = 'fr-CA'; }
    const t = TONS[ton] || TONS.normal;
    u.rate = t.rate;
    u.pitch = t.pitch;
    speechSynthesis.speak(u);
  },
  parle() { return Boolean(this.clip) || telephoneParle() || (typeof annonceur !== 'undefined' && annonceur.parle()); },
  analyseur: null,
  mesure: null,
  niveau() { // niveau efficace de l'enregistrement en cours, ramené vers 0..1
    if (!this.clip || !this.analyseur) return 0;
    this.analyseur.getFloatTimeDomainData(this.mesure);
    let q = 0;
    for (const v of this.mesure) q += v * v;
    return Math.min(1, Math.sqrt(q / this.mesure.length) * 4);
  },
  taire() {
    this.attente = [];
    if (this.clip) { const c = this.clip; this.clip = null; try { c.stop(); } catch (e) { /* déjà fini */ } }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (typeof annonceur !== 'undefined') annonceur.taire();
  },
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
