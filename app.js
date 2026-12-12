'use strict';
/* Vélo coach — application (V2.2.1)
   Déroulement de la séance, écran d'entraînement, pause, accueil et réglages.
   S'appuie sur moteur.js (commun), velo.js (appareil) et gabarits.js. */

/* ============================================================
   Constantes
   ============================================================ */
const PARAMS = new URLSearchParams(location.search);
// ?x=10 accélère le temps de la séance (pour tester sans pédaler 25 minutes).
const ACCEL = Math.min(60, Math.max(1, Number(PARAMS.get('x')) || 1));
const SEANCE_FIXE = 'seances/mixte-25min.json';
const CLE = {
  voix: 'velo.voix', sansVoix: 'velo.sansVoix', masque: 'velo.masque', averti: 'velo.avertiVu',
  seance: 'velo.seanceJSON', gabarit: 'velo.gabarit', duree: 'velo.duree', tenue: 'velo.tenue', teint: 'velo.teint',
  silhouette: 'velo.silhouette', cheveux: 'velo.cheveux',
};
const PAUSE_COURTE = 30; // s : en dessous, la reprise est immédiate, sans décompte
const APPUI_LONG = 500;  // ms : appui long pour mettre en pause
const APPUI_QUITTER = 1000; // ms : appui long sur « Quitter »

/* ============================================================
   État de la séance
   ============================================================ */
const etat = {
  seance: null,
  mode: 'accueil',     // accueil | decompte | course | pause | fin
  ecoule: 0,           // secondes de séance écoulées (hors pauses)
  idx: -1,
  faits: new Set(),    // événements déjà déclenchés pour le segment en cours
  annoncees: new Set(), // segments dont l'arrivée a déjà été annoncée
  miFait: false,
  decompteReste: 0,
  decompteApres: 'debut',
  decompteAffiche: 0,
  pauseDepuis: 0,
  pauseEnDecompte: false,
  boutonsActifsA: 0,
  attenteRelache: false,
  masque: localStorage.getItem(CLE.masque) === '1',
  tsPrec: null,
};
const segActuel = () => etat.seance?.segs[Math.max(0, etat.idx)];
const blocDe = (s) => etat.seance.blocs[s.bloc];

/* ============================================================
   Textes
   ============================================================ */
function phraseCadence(s) {
  return s.cadence[0] === s.cadence[1] ? `cadence ${s.cadence[0]}` : `cadence ${s.cadence[0]} à ${s.cadence[1]}`;
}
// « debout, monte la résistance à 8, cadence 70 à 80 »
function infosParlees(s, ref) {
  const m = [];
  const post = postureParlee(s);
  if (post) m.push(post);
  if (!ref || ref.resistance === s.resistance) m.push(`résistance ${s.resistance}`);
  else m.push(`${s.resistance > ref.resistance ? 'monte' : 'baisse'} la résistance à ${s.resistance}`);
  m.push(phraseCadence(s));
  return m.join(', ');
}
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// Nom d'un bloc : en mode masqué, on ne dévoile pas le nombre de répétitions.
const nomBlocEcran = (b) => (etat.masque ? b.tete.nom : b.nom);
const nomBlocParle = (b) => (b.repete && !etat.masque ? `${b.tete.nom}, ${b.n} fois ${b.tete.duree} secondes` : b.tete.nom);
const nomSegEcran = (s) => (s.rep && !etat.masque ? `${s.nom} ${s.rep}` : s.nom);

function tonSegment(s) {
  if (s.intensite === 'recup') return 'calme';
  if (estEffort(s)) return 'motive';
  return etat.seance?.type === 'cardio' ? 'doux' : 'normal';
}

/* ============================================================
   Écran d'entraînement : affichage
   ============================================================ */
function montrer(id) {
  for (const e of document.querySelectorAll('.ecran')) e.classList.toggle('actif', e.id === id);
  document.body.classList.toggle('en-seance', id === 'entrainement');
  document.body.classList.toggle('masque', id === 'entrainement' && etat.masque);
}

// Colonne de droite : un élément par bloc, avec des points pour les répétitions.
function construireListe() {
  const ol = $('liste-segments');
  ol.innerHTML = '';
  for (const b of etat.seance.blocs) {
    const li = document.createElement('li');
    li.innerHTML = '<span class="pt"></span><span class="n"></span>';
    li.querySelector('.n').textContent = b.nom;
    if (b.repete) {
      const pts = document.createElement('span');
      pts.className = 'reps';
      pts.innerHTML = '<i></i>'.repeat(b.n);
      li.querySelector('.n').after(pts);
      li.classList.add('a-reps');
    }
    ol.appendChild(li);
  }
  $('barre-effort').innerHTML = '<span></span>'.repeat(10);
  $('barre-resistance').innerHTML = '<span></span>'.repeat(10);
}

function majSegmentAffiche(i) {
  const s = etat.seance.segs[i];
  const lis = $('liste-segments').children;
  for (let k = 0; k < lis.length; k++) {
    lis[k].classList.toggle('actuel', k === s.bloc);
    lis[k].classList.toggle('passe', k < s.bloc);
    const pts = lis[k].querySelector('.reps');
    if (!pts) continue;
    [...pts.children].forEach((p, r) => {
      const faite = k < s.bloc || (k === s.bloc && r < s.k - 1);
      p.className = faite ? 'fait' : k === s.bloc && r === s.k - 1 ? 'encours' : '';
    });
  }
  // garder le bloc en cours visible, avec un peu de contexte au-dessus
  const ol = $('liste-segments');
  const li = lis[s.bloc];
  if (li) ol.scrollTo({ top: Math.max(0, li.offsetTop - ol.offsetTop - li.offsetHeight), behavior: 'smooth' });

  document.documentElement.style.setProperty('--int', COULEURS[s.intensite]);
  texte($('nom-seg'), nomSegEcran(s));
  texte($('cadence'), s.cadence[0] === s.cadence[1] ? `${s.cadence[0]}` : `${s.cadence[0]}–${s.cadence[1]}`);
  texte($('terrain'), APPAREIL.terrains[s.terrain].nom);
  texte($('posture'), s.position === 'debout' ? 'Debout' : 'Assis');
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
  Object.assign(etat, { ecoule: 0, idx: -1, faits: new Set(), annoncees: new Set(), miFait: false });
  Object.assign(anim, { rpm: 0, angle: 0, defil: 0 });
  construireListe();
  majSegmentAffiche(0);
  anim.cible = poseCible(etat.seance.segs[0]);
  Object.assign(anim.pose, anim.cible);
  montrer('entrainement');
  redimensionner();
  const s0 = etat.seance.segs[0];
  coach.dire(`${tirer('intro')} ${tirer('premier')} ${s0.nom}. ${majuscule(infosParlees(s0))}.`, { prioritaire: true });
  banniere(`${s0.nom} · ${resumeEcran(s0)}`);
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
  if (etat.decompteApres === 'reprise') {
    const s = segActuel();
    bipDepart();
    coach.dire(`${tirer('reprise')} ${s.nom}, ${infosParlees(s)}.`, { ton: tonSegment(s), prioritaire: true });
  }
  // 'debut' : debutSegment() s'en charge au prochain calcul.
}

// Pause : silencieuse, écran assombri.
function pause() {
  if (etat.mode !== 'course' && etat.mode !== 'decompte') return;
  etat.pauseEnDecompte = etat.mode === 'decompte';
  etat.mode = 'pause';
  etat.pauseDepuis = performance.now();
  // le toucher qui met en pause ne doit pas « cliquer » le bouton qui apparaît sous le doigt
  etat.boutonsActifsA = performance.now() + 700;
  $('decompte').classList.add('cache');
  $('pause').classList.remove('cache');
  annulerQuitter();
  coach.taire();
}

// Reprise : immédiate après une courte pause ; décompte en bips et rappel après une longue.
function reprendre() {
  initAudio();
  pleinEcran();
  verrouiller();
  coach.taire();
  const duree = (performance.now() - etat.pauseDepuis) / 1000;
  if (etat.pauseEnDecompte) {
    lancerDecompte(etat.decompteApres);
  } else if (duree < PAUSE_COURTE) {
    $('pause').classList.add('cache');
    etat.mode = 'course';
    bipDepart();
  } else {
    lancerDecompte('reprise');
  }
}

// Quitter : appui long sur le bouton, qui se remplit ; l'écran de fin s'affiche ensuite.
let minuterieQuitter = null;
function annulerQuitter() {
  clearTimeout(minuterieQuitter);
  minuterieQuitter = null;
  $('btn-quitter').classList.remove('maintien');
}
function debutQuitter(e) {
  e.preventDefault();
  if (etat.mode !== 'pause' || etat.attenteRelache || performance.now() < etat.boutonsActifsA) return;
  annulerQuitter();
  const b = $('btn-quitter');
  b.style.setProperty('--maintien', `${APPUI_QUITTER}ms`);
  void b.offsetWidth; // relance la transition
  b.classList.add('maintien');
  minuterieQuitter = setTimeout(() => { annulerQuitter(); finir(false); }, APPUI_QUITTER);
}

function finir(complete) {
  etat.mode = 'fin';
  coach.taire();
  if (complete) {
    bip(1320, 0.5);
    coach.dire(tirer('fin'), { ton: 'doux' });
  }
  const nomSeance = etat.masque && choix.graine !== 0 ? 'Séance surprise' : etat.seance.nom;
  $('fin-titre').textContent = complete ? 'Séance terminée 🎉' : 'Séance arrêtée';
  $('fin-detail').textContent = complete
    ? `${nomSeance} · ${fmt(etat.seance.total)}`
    : `${nomSeance} · ${fmt(Math.min(etat.ecoule, etat.seance.total))} sur ${fmt(etat.seance.total)}`;
  $('pause').classList.add('cache');
  $('decompte').classList.add('cache');
  liberer();
  quitterPleinEcran();
  montrer('fin');
}

/* Règles de la voix
   - L'étape suivante est annoncée AVANT le changement (APPAREIL.delaiAnnonce secondes),
     quand on change de bloc ; un bandeau « Ensuite : … » l'accompagne.
   - Au changement : un mot court (« Go ! », « Récupère. ») ; dans un bloc répété, rien
     sauf « Dernier ! » à la dernière répétition et un mot à la fin du bloc.
   - Conseils de forme seulement sur les segments seuls d'au moins 45 s.
   - Les bips 3-2-1 et le bip de départ, toujours. */
function debutSegment(i) {
  const { segs, blocs, dernierEffort } = etat.seance;
  const s = segs[i];
  const prec = segs[i - 1];
  const b = blocs[s.bloc];
  const nouveauBloc = !prec || prec.bloc !== s.bloc;
  etat.faits = new Set();
  majSegmentAffiche(i);
  anim.cible = poseCible(s);
  if (i > 0 && etat.ecoule - s.debut < 0.5) bipDepart();

  let phrase = '';
  if (i > 0 && nouveauBloc) {
    if (i === dernierEffort && !b.repete) phrase = tirer('dernier');
    else if (blocs[prec.bloc].repete) phrase = `${tirer('finBloc')}${s.intensite === 'recup' ? ' ' + tirer('motRecup') : ''}`;
    else phrase = estEffort(s) ? tirer('motGo') : s.intensite === 'recup' ? tirer('motRecup') : tirer('motDoux');
    // pas d'annonce préalable (enchaînement de récupérations) : on donne l'information maintenant
    if (!etat.annoncees.has(i)) phrase += ` ${s.nom}, ${infosParlees(s, prec)}.`;
  } else if (!nouveauBloc && b.repete && s.pos === 0 && s.k === s.n && estEffort(s)) {
    phrase = tirer('dernierRep');
  }
  if (phrase) coach.dire(phrase, { ton: tonSegment(s), prioritaire: true });
  if (nouveauBloc && i > 0) banniere(s.message || `${nomBlocEcran(b)} · ${resumeEcran(s)}`);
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
  const b = blocDe(s);
  const dans = etat.ecoule - s.debut;
  const reste = s.fin - etat.ecoule;
  const delai = APPAREIL.delaiAnnonce;
  const une = (cle) => (etat.faits.has(cle) ? false : (etat.faits.add(cle), true));

  // Annonce du prochain bloc, avant le changement
  if (suiv && suiv.bloc !== s.bloc && !etat.annoncees.has(i + 1)) {
    const moment = Math.max(s.debut + 0.5, suiv.debut - delai);
    const recupVersRecup = suiv.intensite === 'recup' && s.intensite === 'recup';
    if (etat.ecoule >= moment && !recupVersRecup) {
      etat.annoncees.add(i + 1);
      const bs = blocDe(suiv);
      coach.dire(`${tirer('prochaine')} ${nomBlocParle(bs)}. ${majuscule(infosParlees(suiv, s))}.`, { ton: tonSegment(suiv) });
      banniere(`Ensuite : ${nomBlocEcran(bs)} · ${resumeEcran(suiv)}`, Math.max(3, suiv.debut - etat.ecoule));
    }
  }
  // Dans un bloc : bandeau « Ensuite » dans les dernières secondes, sans voix
  if (suiv && suiv.bloc === s.bloc && s.duree >= 8 && reste <= 5 && une('ensuite')) {
    banniere(`Ensuite : ${nomSegEcran(suiv)} · ${resumeEcran(suiv)}`, 5);
  }

  // Décompte 3-2-1 en bips
  if (s.duree >= 4) {
    for (const k of [3, 2, 1]) if (reste <= k && reste > k - 1 && une(`bip${k}`)) bipCompte();
  }

  // Conseils de forme : segments seuls et assez longs, jamais près d'une annonce
  const seul = !b.repete;
  if (seul && s.duree >= 45 && dans >= 15 && reste > delai + 8 && une('conseil0')) {
    const c = s.message || tirer(contexteConseil(s));
    coach.dire(c, { ton: tonSegment(s) });
    banniere(c);
  }
  const n = Math.floor((dans - 15) / 150);
  if (seul && n >= 1 && reste > delai + 15 && une(`conseil${n}`)) {
    const c = tirer(Math.random() < 0.3 ? 'general' : contexteConseil(s));
    coach.dire(c, { ton: tonSegment(s) });
    banniere(c);
  }

  // Mi-parcours, à un moment calme
  if (!etat.miFait && etat.ecoule >= total / 2 && seul && dans > 3 && reste > delai + 8 && !coach.parle()) {
    etat.miFait = true;
    coach.dire(tirer('mi'), { ton: 'motive' });
  }
}

/* ============================================================
   Boucle d'animation
   ============================================================ */
function majInterface() {
  const s = segActuel();
  if (!s) return;
  const dans = borner(etat.ecoule - s.debut, 0, s.duree);
  texte($('temps-seg'), fmt(s.duree - dans));
  // temps total en minutes, arrondi à la minute supérieure (« reste 18 min » … « reste 1 min »)
  texte($('temps-total'), `reste ${Math.max(1, Math.ceil((etat.seance.total - etat.ecoule) / 60))} min`);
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
    majAnim(dt, etat.mode === 'course');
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
  if (!s) return;
  const surprise = etat.masque && choix.graine !== 0;
  $('seance-nom').textContent = surprise ? `Séance surprise · ${choix.duree} min` : s.nom;
  $('seance-info').textContent = etat.masque
    ? `${fmt(s.total)} · Programme masqué : chaque étape se découvre en route.`
    : `${fmt(s.total)} · ${s.type === 'cardio' ? 'Cardio long' : 'Intervalles'}${s.description ? ' — ' + s.description : ''}`;
  $('commencer').disabled = false;
  const c = $('apercu');
  c.classList.toggle('cache', etat.masque);
  if (etat.masque) return;
  // aperçu du profil d'intensité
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
  const ss = $('choix-silhouette');
  for (const [id, nom] of Object.entries(SILHOUETTES)) ss.add(new Option(nom, id));
  ss.value = SILHOUETTES[localStorage.getItem(CLE.silhouette)] ? localStorage.getItem(CLE.silhouette) : 'homme';
  const sc = $('choix-cheveux');
  for (const [id, c] of Object.entries(CHEVEUX)) sc.add(new Option(c.nom, id));
  sc.value = CHEVEUX[localStorage.getItem(CLE.cheveux)] ? localStorage.getItem(CLE.cheveux) : 'brun';
  const appliquer = () => {
    Object.assign(tenue, TENUES[st.value], {
      peau: TEINTS[sp.value].peau, silhouette: ss.value, cheveux: CHEVEUX[sc.value].couleur,
    });
    $('ligne-cheveux').classList.toggle('cache', ss.value !== 'femme');
    localStorage.setItem(CLE.tenue, st.value);
    localStorage.setItem(CLE.teint, sp.value);
    localStorage.setItem(CLE.silhouette, ss.value);
    localStorage.setItem(CLE.cheveux, sc.value);
    dessinerApercuTenue();
  };
  for (const sel of [st, sp, ss, sc]) sel.addEventListener('change', appliquer);
  appliquer();
}

/* ============================================================
   Pause par appui long
   ============================================================ */
let appui = null; // { id, x, y, minuterie }
function annulerAppui() {
  if (appui) clearTimeout(appui.minuterie);
  appui = null;
  $('appui').classList.remove('actif');
}
$('entrainement').addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  if (etat.mode !== 'course' && etat.mode !== 'decompte') return;
  annulerAppui();
  appui = {
    id: e.pointerId, x: e.clientX, y: e.clientY,
    minuterie: setTimeout(() => { annulerAppui(); etat.attenteRelache = true; pause(); }, APPUI_LONG),
  };
  // cercle qui se remplit sous le doigt
  const a = $('appui');
  a.style.left = `${e.clientX}px`;
  a.style.top = `${e.clientY}px`;
  void a.offsetWidth; // relance l'animation
  a.classList.add('actif');
});
window.addEventListener('pointermove', (e) => {
  if (appui && e.pointerId === appui.id && Math.hypot(e.clientX - appui.x, e.clientY - appui.y) > 25) annulerAppui();
});
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, (e) => {
    if (appui && e.pointerId === appui.id) annulerAppui();
    // le doigt qui a mis en pause vient de se lever : les boutons deviennent actifs peu après
    if (etat.attenteRelache) {
      etat.attenteRelache = false;
      etat.boutonsActifsA = performance.now() + 300;
    }
  });
}
$('entrainement').addEventListener('contextmenu', (e) => e.preventDefault());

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
const siActif = (f) => () => { if (!etat.attenteRelache && performance.now() >= etat.boutonsActifsA) f(); };
$('btn-reprendre').addEventListener('click', siActif(reprendre));
$('btn-quitter').addEventListener('pointerdown', debutQuitter);
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) $('btn-quitter').addEventListener(type, annulerQuitter);
$('btn-quitter').addEventListener('contextmenu', (e) => e.preventDefault());
$('btn-accueil').addEventListener('click', () => {
  etat.mode = 'accueil';
  montrer('accueil');
  majChoixSeance();
  dessinerApercuTenue();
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
  if (document.hidden) pause();
  else if (etat.mode === 'pause') verrouiller();
});

// Sans voix (bips seulement) — reprend l'ancien réglage « Voix coupée » s'il existait.
if (localStorage.getItem(CLE.sansVoix) == null && localStorage.getItem('velo.modeVoix') === 'coupee') {
  localStorage.setItem(CLE.sansVoix, '1');
}
coach.muet = localStorage.getItem(CLE.sansVoix) === '1';
$('sans-voix').checked = coach.muet;
$('sans-voix').addEventListener('change', (e) => {
  coach.muet = e.target.checked;
  localStorage.setItem(CLE.sansVoix, coach.muet ? '1' : '0');
});
$('masque').checked = etat.masque;
$('masque').addEventListener('change', (e) => {
  etat.masque = e.target.checked;
  localStorage.setItem(CLE.masque, etat.masque ? '1' : '0');
  afficherSeance();
});

$('choix-voix').addEventListener('change', (e) => {
  coach.voix = speechSynthesis.getVoices().find((v) => v.voiceURI === e.target.value) || null;
  localStorage.setItem(CLE.voix, e.target.value);
  remplirVoix();
});
$('tester-voix').addEventListener('click', () => {
  initAudio();
  bipCompte();
  coach.dire('Salut ! Je vais te guider pendant ta séance. On y va quand tu veux.', { ton: 'motive', prioritaire: true, force: true });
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

// Avertissement unique hors de Chrome sur Android
if (!estChromeAndroid() && !localStorage.getItem(CLE.averti)) $('avertissement').classList.remove('cache');
$('btn-compris').addEventListener('click', () => {
  localStorage.setItem(CLE.averti, '1');
  $('avertissement').classList.add('cache');
});

if ('speechSynthesis' in window) {
  remplirVoix();
  speechSynthesis.addEventListener?.('voiceschanged', remplirVoix);
}
remplirChoixSeance();
majChoixSeance();
remplirTenue();
requestAnimationFrame(boucle);
