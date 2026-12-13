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

// Phrases communes à tous les appareils, en tutoiement et neutres. Chaque moment a beaucoup de
// variantes ; les mots d'énergie (ENERGIE, energie.js) s'ajoutent devant certaines d'entre elles.
// (Les conseils de forme, eux, viennent de APPAREIL.conseils.)
const PHRASES = {
  intro: ['Installe-toi bien.', 'Prépare-toi.', 'On se met en place.', 'Prends ta position.',
    'Bienvenue sur le vélo !', 'Allez, on se réchauffe.', 'Ça va être une belle séance.',
    'Mets-toi confortable, on commence bientôt.', 'Respire un bon coup, on part.',
    "C'est ton moment, profites-en.", 'Peu importe la journée, on y va !',
    'Ajuste ta selle si besoin, on démarre.', 'Bonne séance !', 'On se met en mode vélo.'],
  premier: ['Première étape :', 'On démarre avec :', 'Pour débuter :', 'On commence par :', 'Au menu pour commencer :',
    'Premier morceau :', 'Pour te mettre en train :'],
  prochaine: ['Prochaine étape :', 'Ensuite :', "Ce qui s'en vient :", 'Prépare-toi pour la suite :',
    "Dans quelques secondes :", 'La suite :', 'Prochain morceau :', 'Après ça :', 'Ça s\'en vient :',
    'Garde de l\'énergie pour la suite :', 'Tantôt :', 'Prépare tes jambes pour :'],
  motGo: ["C'est l'effort.", "On monte l'intensité.", 'Montre-moi ce que tu as.', "C'est le temps de travailler.",
    'Pédale avec intention.', 'Fais-toi plaisir.', 'On embarque.', 'Mets de la pression sur les pédales.',
    "Ça commence à être sérieux.", 'Trouve ton rythme rapidement.', 'Les jambes, au travail !'],
  motSprint: ["C'est le sprint !", 'Sprint, cent pour cent !', 'Vite, vite, vite !', 'Tout de suite, à fond !',
    'Cadence au maximum !', 'Le plus vite possible !', 'Tu sprintes, là !', 'Fais tourner les jambes !'],
  motDoux: ['On y va.', 'À toi de jouer.', 'Trouve ton rythme.', 'Doucement, on installe le rythme.',
    'On y va tranquillement.', 'Prends le temps de te réchauffer.', 'Une chose à la fois.', 'Laisse les jambes trouver leur place.'],
  motRecup: ['Récupère.', 'On relâche.', 'Relâche un peu.', 'Coupe les gaz, garde un peu de résistance.',
    'Laisse redescendre le cœur.', 'Garde les jambes en mouvement.', 'Profites-en pour boire.',
    'Souffle un peu.', 'On reprend son souffle.', 'Respire, ça fait du bien.', 'Petit répit, profites-en.',
    'Relâche les épaules.'],
  derniere15: ['Dernières 15 secondes, vide le réservoir !', 'Encore 15 secondes, donne tout !',
    '15 secondes, tu es presque là !', 'Plus que 15 secondes !', '15 secondes, termine en force !',
    'Dernier petit 15 secondes !', '15 secondes, garde la cadence !', 'Encore 15, lâche rien !'],
  deboutFin: ['Dernière minute, debout !', 'Debout pour la dernière minute, hanches au-dessus de la selle !',
    'Une minute debout, on finit ça !', 'Debout ! Dernière minute.', 'Lève-toi, dernière minute !'],
  debout: ['Debout !', 'Debout sur les pédales !', 'Lève-toi !', 'Debout, hanches au-dessus de la selle !', 'En danseuse !'],
  assis: ['Assieds-toi en douceur, garde le rythme.', 'Assis, en douceur.', 'Retour assis.', 'Rassieds-toi, garde la cadence.',
    'Assis, on garde la pression.'],
  finBloc: ['Bloc terminé !', 'Beau bloc !', 'Ce bloc-là est fait.', 'Bloc complété !', 'Un bloc de plus derrière toi.',
    'Bloc réglé !', 'Et un bloc de fait !', 'Bloc dans la poche !', 'Ça, c\'est un bloc de fait.'],
  dernierRep: ['Dernier !', 'Dernière répétition !', 'Dernier effort du bloc !', 'Le dernier du bloc !', 'Plus qu\'un !',
    'Dernier de la série !'],
  avantDernier: ['Avant-dernier !', 'Plus que deux !', 'Encore deux !', 'Deux à faire !'],
  moitieBloc: ['Moitié du bloc !', 'La moitié est faite !', 'Mi-bloc !', 'On est à la moitié du bloc !'],
  dernier: ['Dernier intervalle, donne tout ce qui te reste !', "C'est le dernier, vas-y à fond !",
    'Dernier effort de la séance, tout ce qui reste !', "Le dernier de la séance, vide tout !",
    'Dernier effort ! Laisse tout ici.', "C'est le dernier, finis ça en beauté !", 'Dernier de la journée !'],
  reprise: ['On repart.', "C'est reparti.", 'On reprend.', 'Allez, on continue.', 'De retour en selle.',
    'On se remet en marche.', 'On reprend où on était.'],
  mi: ['On est à mi-chemin ! Continue comme ça.', 'La moitié est faite, lâche pas !', 'Mi-parcours, tu fais une belle job.',
    'Moitié faite ! Garde ton attention sur ton souffle.', 'Déjà la moitié !', 'Mi-séance, tout va bien.',
    "La moitié est derrière toi !", 'Moitié de la séance, belle constance.', 'Tu as fait la moitié, le reste se fait !'],
  fin: ["Séance terminée. Prends le temps de t'étirer.", 'Et voilà, séance complétée !', "Belle séance, pense à boire et à t'étirer.",
    "Beau travail aujourd'hui, bravo pour ton effort !", "Séance terminée ! Attends l'arrêt complet des pédales avant de descendre.",
    'Tu as de quoi sourire !', 'Ça, c\'était une vraie séance !',
    'Tes jambes vont s\'en souvenir. Bravo !', 'Bois un bon verre d\'eau, tu le mérites.', 'Merci de ta présence, à la prochaine !'],
  general: ['Vérifie ta posture : épaules basses, dos long.', "Pense à t'hydrater.", 'Belle job, continue comme ça.',
    'Inspire par le nez, expire fort par la bouche.', 'Détends la mâchoire, relâche le front.', 'Tu roules bien !',
    "Garde le sourire, ça aide !", 'Reste dans ta bulle.', 'Chaque coup de pédale compte.', 'Ça roule !',
    'Un coup de pédale à la fois.', 'Relâche les mains sur le guidon.'],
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
// Une phrase d'un moment (dans PHRASES ou les conseils de l'appareil).
const tirer = (banque) => tirerDans(banque, PHRASES[banque] || APPAREIL.conseils[banque] || PHRASES.general);
const auHasard = (p) => Math.random() < p;
const joindre = (...morceaux) => morceaux.filter(Boolean).join(' ');

/* ---------- Mots d'énergie enregistrés (voix/manifeste.js, créé par outils/generer_voix.py) ---------- */
const enregistrements = {
  voix: 'melange',         // une voix du manifeste, « melange » ou « aucune » (voix du téléphone)
  tampons: new Map(),      // fichier → AudioBuffer prêt à jouer
  enCours: new Set(),
  tous: () => (typeof CLIPS !== 'undefined' && Array.isArray(CLIPS) ? CLIPS : []),
  voixDisponibles() { return [...new Set(this.tous().map((c) => c.v))]; },
  liste(cat) {
    if (this.voix === 'aucune') return [];
    return this.tous().filter((c) => c.c === cat && (this.voix === 'melange' || c.v === this.voix));
  },
  async charger(c) {
    const ctx = contexteAudio();
    if (!ctx || this.tampons.has(c.f) || this.enCours.has(c.f)) return;
    this.enCours.add(c.f);
    try {
      const r = await fetch(`voix/${c.f}`);
      if (r.ok) this.tampons.set(c.f, await preparerVoix(await ctx.decodeAudioData(await r.arrayBuffer())));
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
  prechargerTout() { for (const cat of Object.keys(ENERGIE)) this.precharger(cat); },
};

// Prépare un enregistrement, une seule fois au chargement :
// - coupe le silence qu'edge-tts ajoute au début et surtout à la fin (fichiers rallongés à 1,9 s) ;
// - coupe les basses inutiles sur un haut-parleur de téléphone et ajoute de la présence (voix plus claire,
//   surtout pour une voix grave) ;
// - met toutes les voix au même volume, fort comme la voix du téléphone, avec un écrêtage doux.
const NIVEAU_VOIX = 0.3; // RMS visé de la parole
async function preparerVoix(brut) {
  const sr = brut.sampleRate;
  const d0 = brut.getChannelData(0);
  const seuil = 0.01;
  let a = 0;
  let b = d0.length - 1;
  while (a < b && Math.abs(d0[a]) < seuil) a++;
  while (b > a && Math.abs(d0[b]) < seuil) b--;
  const debut = Math.max(0, a - Math.round(0.03 * sr));
  const fin = Math.min(d0.length, b + Math.round(0.09 * sr));
  const ctx = new OfflineAudioContext(1, fin - debut, sr);
  const src = ctx.createBufferSource();
  src.buffer = brut;
  const passeHaut = ctx.createBiquadFilter();
  passeHaut.type = 'highpass';
  passeHaut.frequency.value = 140;
  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 3000;
  presence.Q.value = 0.8;
  presence.gain.value = 5;
  src.connect(passeHaut).connect(presence).connect(ctx.destination);
  src.start(0, debut / sr);
  const sortie = await ctx.startRendering();
  const d = sortie.getChannelData(0);
  let somme = 0;
  let n = 0;
  for (const x of d) if (Math.abs(x) > seuil) { somme += x * x; n++; }
  const gain = Math.min(8, NIVEAU_VOIX / (n ? Math.sqrt(somme / n) : 0.1));
  const coude = 0.7;
  for (let i = 0; i < d.length; i++) {
    const y = d[i] * gain;
    const m = Math.abs(y);
    d[i] = m <= coude ? y : Math.sign(y) * (coude + 0.27 * Math.tanh((m - coude) / 0.27));
  }
  return sortie;
}

// Un mot d'énergie : l'enregistrement s'il est prêt, sinon son texte pour la voix du téléphone.
function energie(cat) {
  const prets = enregistrements.liste(cat).filter((c) => enregistrements.tampons.has(c.f));
  if (prets.length) {
    const c = tirerDans(`e-${cat}`, prets, (x) => x.t);
    const tampon = enregistrements.tampons.get(c.f);
    enregistrements.tampons.delete(c.f); // libère la mémoire ; un autre est chargé à sa place
    enregistrements.precharger(cat);
    return { texte: c.t, tampon };
  }
  return { texte: tirerDans(`e-${cat}`, ENERGIE[cat] || []), tampon: null };
}

const coach = {
  voix: null,
  muet: false,   // « Sans voix (bips seulement) »
  clip: null,    // enregistrement en cours
  attente: [],   // phrases à dire après l'enregistrement en cours
  // energie : moment (depart, sprint, dernier, bravo, tienbon, recup, fin) dont un mot précède la phrase
  dire(phrase, { ton = 'normal', prioritaire = false, force = false, energie: cat = null } = {}) {
    if (this.muet && !force) return;
    if (prioritaire) this.taire();
    let texte = phrase || '';
    if (cat) {
      const e = energie(cat);
      const ctx = contexteAudio();
      if (e.tampon && ctx) {
        initAudio();
        const src = ctx.createBufferSource();
        src.buffer = e.tampon;
        src.connect(ctx.destination);
        if (this.clip) { this.attente.push([texte, ton]); return; }
        this.clip = src;
        src.onended = () => {
          if (this.clip !== src) return; // interrompu
          this.clip = null;
          if (texte) this.parler(texte, ton);
          for (const [t, tn] of this.attente.splice(0)) this.parler(t, tn);
        };
        src.start();
        return;
      }
      texte = joindre(e.texte, texte);
    }
    if (this.clip) this.attente.push([texte, ton]);
    else this.parler(texte, ton);
  },
  parler(texte, ton) {
    if (!('speechSynthesis' in window) || !texte) return;
    const u = new SpeechSynthesisUtterance(texte);
    if (this.voix) { u.voice = this.voix; u.lang = this.voix.lang; } else { u.lang = 'fr-CA'; }
    const t = TONS[ton] || TONS.normal;
    u.rate = t.rate;
    u.pitch = t.pitch;
    speechSynthesis.speak(u);
  },
  parle() { return Boolean(this.clip) || ('speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending)); },
  taire() {
    this.attente = [];
    if (this.clip) { const c = this.clip; this.clip = null; try { c.stop(); } catch (e) { /* déjà fini */ } }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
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
