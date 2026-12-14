'use strict';
/* Cardio Coach Intérieur — application (V3.4)
   Déroulement de la séance, écran d'entraînement, pause, accueil et réglages.
   S'appuie sur moteur.js et scene.js (communs), velo.js (appareil) et gabarits.js. */

/* ============================================================
   Constantes
   ============================================================ */
const PARAMS = new URLSearchParams(location.search);
// ?x=10 accélère le temps de la séance (pour tester sans pédaler 25 minutes).
const ACCEL = Math.min(60, Math.max(1, Number(PARAMS.get('x')) || 1));
const CLE = {
  voix: 'velo.voix', sansVoix: 'velo.sansVoix', masque: 'velo.masque', averti: 'velo.avertiVu',
  seance: 'velo.seanceJSON', gabarit: 'velo.gabarit', tenue: 'velo.tenue', teint: 'velo.teint',
  type: 'velo.type', durees: 'velo.durees', dureeCardio: 'velo.dureeCardio', dureeSurprise: 'velo.dureeSurprise',
  echauf: 'velo.echauf', calme: 'velo.calme', perso: 'velo.perso',
  silhouette: 'velo.silhouette', cheveux: 'velo.cheveux', partenaire: 'velo.partenaire',
  appareil: 'velo.appareil', // les clés gardent le préfixe « velo. » : les réglages déjà faits sont conservés
};
// L'appareil choisi à l'accueil (?appareil=elliptique dans l'adresse pour l'essayer) ; le vélo par défaut.
const APPAREIL = APPAREILS[PARAMS.get('appareil')] || APPAREILS[localStorage.getItem(CLE.appareil)] || APPAREILS.velo;
ajouterPhrases(APPAREIL.phrases); // phrases du partenaire propres à cet appareil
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
  pouls: null,          // par segment : { somme, n, max } du pouls mesuré
  prochainEchantillon: 0,
};
const segActuel = () => etat.seance?.segs[Math.max(0, etat.idx)];
const blocDe = (s) => etat.seance.blocs[s.bloc];

/* ============================================================
   Textes
   ============================================================ */
// Ce que dit l'annonceur d'une étape : la résistance (« monte la résistance à 8 »),
// plus ce que l'appareil ajoute (elliptique : « jambes seules », « à reculons »).
function infosParlees(s, ref) {
  const plus = APPAREIL.consigneParlee ? APPAREIL.consigneParlee(s, ref) : '';
  if (APPAREIL.infosParlees) return APPAREIL.infosParlees(s, ref) + plus; // course : ni résistance ni vitesse
  if (s.libre) return 'à ton rythme' + plus;
  if (!ref || ref.libre || ref.resistance === s.resistance) return `résistance ${s.resistance}` + plus;
  return `${s.resistance > ref.resistance ? 'monte' : 'baisse'} la résistance à ${s.resistance}` + plus;
}
const estMontee = (s) => Boolean(s) && s.terrain.startsWith('montee');
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// Nom d'un bloc : en mode masqué, on ne dévoile pas le nombre de répétitions.
const nomBlocEcran = (b) => (etat.masque ? b.tete.nom : b.nom);
const nomBlocParle = (b) => (b.repete && !etat.masque ? b.nomParle || `${b.tete.nom}, ${b.n} fois ${b.tete.duree} secondes` : b.tete.nom);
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
  // la seule consigne : la résistance (cardio : « À ton rythme ») ; le relief est le décor du partenaire
  // course : pas de résistance ; « Course » ou « Récup » en gros, à la place du chiffre
  document.body.classList.toggle('libre', s.libre || Boolean(APPAREIL.sansResistance));
  texte($('resistance'), APPAREIL.consigneEcran ? APPAREIL.consigneEcran(s) : s.libre ? 'À ton rythme' : String(s.resistance));
  texte($('terrain'), APPAREIL.sousTitre(s));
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
  enregistrements.prechargerTout();
  Object.assign(partenaire, { joues: 0, auTelephone: 0, attente: null });
  pleinEcran();
  verrouiller();
  history.pushState({ seance: true }, ''); // le geste retour mettra en pause
  Object.assign(etat, { ecoule: 0, idx: -1, faits: new Set(), annoncees: new Set(), miFait: false, prochainEchantillon: 0 });
  etat.pouls = etat.seance.segs.map(() => ({ somme: 0, n: 0, max: 0 }));
  majPouls();
  Object.assign(anim, { rpm: 0, angle: 0, defil: 0 });
  construireListe();
  majSegmentAffiche(0);
  anim.cible = APPAREIL.poseCible(etat.seance.segs[0]);
  Object.assign(anim.pose, anim.cible);
  reveillerPartenaire(anim.cible.charge);
  montrer('entrainement');
  redimensionner();
  const s0 = etat.seance.segs[0];
  const rappel = APPAREIL.rappelDepart ? ` ${APPAREIL.rappelDepart}` : ''; // course : la pince d'arrêt d'urgence
  coach.dire(`${tirer('accueil')}${rappel} ${tirer('premier')} ${s0.nom}. ${majuscule(infosParlees(s0))}.`, { prioritaire: true });
  partenaire.dire(APPAREIL.momentDepart ? APPAREIL.momentDepart() : 'departSeance');
  banniere(`${s0.nom} · ${APPAREIL.resumeEcran(s0)}`);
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
  partenaire.annuler();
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
  partenaire.annuler();
  if (complete) {
    cloche();
    coach.dire(tirer('fin'), { ton: 'doux' });
    partenaire.dire('finSeance');
  }
  const nomSeance = etat.masque && estSurprise() ? 'Séance surprise' : etat.seance.nom;
  $('fin-titre').textContent = complete ? 'Séance terminée 🎉' : 'Séance arrêtée';
  $('fin-detail').textContent = complete
    ? `${nomSeance} · ${fmt(etat.seance.total)}`
    : `${nomSeance} · ${fmt(Math.min(etat.ecoule, etat.seance.total))} sur ${fmt(etat.seance.total)}`;
  afficherGraphiquePouls();
  afficherBilanPartenaire();
  $('pause').classList.add('cache');
  $('decompte').classList.add('cache');
  liberer();
  quitterPleinEcran();
  montrer('fin');
}

/* Qui parle, et quand
   L'annonceur (voix du téléphone) décrit l'entraînement :
   - l'étape suivante, AVANT le changement (APPAREIL.delaiAnnonce secondes), quand on change de bloc,
     avec un bandeau « Ensuite : … » ; la résistance seulement ;
   - « Dernières 15 secondes » à la fin d'un effort de 2 min et plus ; la mi-séance ; la fin.
   Le partenaire (Antoine ou Sylvie) commente, juste après l'annonceur :
   - au départ, à l'annonce d'un bloc d'effort (côte ou non), au départ d'un effort ou d'un sprint ;
   - dans un bloc répété : mi-bloc, avant-dernier, dernier, et parfois au départ d'une répétition ;
   - à la fin d'un bloc d'effort, en récupération, pendant les longs efforts, conseils de forme ;
   - à la fin de la séance.
   Les bips 3-2-1 et le bip de départ, toujours. */
function debutSegment(i) {
  const { segs, blocs, dernierEffort } = etat.seance;
  const s = segs[i];
  const prec = segs[i - 1];
  const b = blocs[s.bloc];
  const nouveauBloc = !prec || prec.bloc !== s.bloc;
  etat.faits = new Set();
  majSegmentAffiche(i);
  anim.cible = APPAREIL.poseCible(s);
  if (i > 0 && etat.ecoule - s.debut < 0.5) bipDepart();

  let cat = null;
  if (i > 0 && nouveauBloc) {
    if (s.intensite === 'sprint') sifflet();
    if (i === dernierEffort && !b.repete) cat = 'dernier';
    else if (estEffort(prec) && !estEffort(s)) cat = 'finBloc';
    else if (s.intensite === 'sprint' && !estMontee(s)) cat = 'sprint';
    else if (estEffort(s)) cat = estMontee(prec) && !estMontee(s) ? 'platDescente' : 'departEffort';
    // pas d'annonce préalable (enchaînement de récupérations) : l'annonceur donne l'information maintenant
    if (!etat.annoncees.has(i)) coach.dire(`${s.nom}, ${infosParlees(s, prec)}.`, { ton: tonSegment(s), prioritaire: true });
  } else if (!nouveauBloc && b.repete && estEffort(s) && s.pos === 0) {
    // dans un bloc : le partenaire marque la moitié, l'avant-dernier et le dernier
    const derniere = s.k === s.n;
    const avantDerniere = s.n >= 4 && s.k === s.n - 1;
    const moitie = s.n >= 6 && s.n % 2 === 0 && s.k - 1 === s.n / 2;
    if (s.intensite === 'sprint') sifflet();
    if (derniere) cat = 'dernier';
    else if (avantDerniere) cat = 'avantDernier';
    else if (moitie) cat = 'miBloc';
    else if (auHasard(0.25)) cat = s.intensite === 'sprint' && !estMontee(s) ? 'sprint' : 'departEffort';
  }
  if (cat) partenaire.dire(cat);
  if (nouveauBloc && i > 0) banniere(s.message || `${nomBlocEcran(b)} · ${APPAREIL.resumeEcran(s)}`);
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
      const moment = APPAREIL.momentAvant ? APPAREIL.momentAvant(suiv, s) : null; // course, elliptique
      if (moment) partenaire.dire(moment);
      else if (estEffort(suiv)) partenaire.dire(estMontee(suiv) ? 'cote' : 'avantBloc');
      if (estMontee(suiv) && !estMontee(s)) placerObjet('objet-panneau-cote');
      banniere(`Ensuite : ${nomBlocEcran(bs)} · ${APPAREIL.resumeEcran(suiv)}`, Math.max(3, suiv.debut - etat.ecoule));
    }
  }
  // Dans un bloc : bandeau « Ensuite » dans les dernières secondes, sans voix
  if (suiv && suiv.bloc === s.bloc && s.duree >= 8 && reste <= 5 && une('ensuite')) {
    banniere(`Ensuite : ${nomSegEcran(suiv)} · ${APPAREIL.resumeEcran(suiv)}`, 5);
  }

  // Décompte 3-2-1 en bips
  if (s.duree >= 4) {
    for (const k of [3, 2, 1]) if (reste <= k && reste > k - 1 && une(`bip${k}`)) bipCompte();
  }

  // Effort long (2 min et plus d'affilée) : « Dernières 15 secondes » avant la récupération
  if (estEffort(s) && (!suiv || !estEffort(suiv)) && reste <= 15 && reste > 13 && une('d15')) {
    let debutEffort = s.debut;
    for (let j = i - 1; j >= 0 && estEffort(segs[j]); j--) debutEffort = segs[j].debut;
    if (s.fin - debutEffort >= 120) {
      coach.dire(tirer('derniere15'), { ton: 'motive' });
      partenaire.dire('finEffort');
    }
  }

  // Commentaires du partenaire sur les étapes d'au moins 45 s : une première fois après 15 s,
  // puis toutes les 60 s pendant un effort (en alternant conseil et encouragement) et toutes les 90 s
  // ailleurs ; dans un bloc répété, seulement sur les étapes de 2 min et plus (une fois sur deux en récup).
  // Jamais près d'une annonce. Le message propre à une étape (séance chargée) est dit par l'annonceur.
  const seul = !b.repete || s.duree >= 120;
  const pas = estEffort(s) ? 60 : 90;
  const n = Math.floor((dans - 15) / pas);
  if (s.duree >= 45 && dans >= 15 && reste > delai + 8 && une(`com${n}`)) {
    if (n === 0 && s.message && !(s.k > 1)) {
      coach.dire(s.message, { ton: tonSegment(s) });
      banniere(s.message);
    } else if (s.intensite === 'recup') {
      if (n === 0 && (seul || auHasard(0.5))) partenaire.dire('recup');
      else if (seul && n > 0) partenaire.dire('conseil');
    } else if (seul) {
      partenaire.dire(estEffort(s) && n % 2 === 1 ? 'longEffort' : 'conseil');
    }
  }

  // Des spectateurs au bord de la route pour la dernière ligne droite
  if (total - etat.ecoule <= 40) placerSpectateurs();

  // Mi-parcours, à un moment calme
  if (!etat.miFait && etat.ecoule >= total / 2 && (seul || !estEffort(s)) && dans > 3 && reste > delai + 8 && !coach.parle()) {
    etat.miFait = true;
    coach.dire(tirer('mi'), { ton: 'motive' });
  }
}

/* ============================================================
   Pouls (ceinture cardio) : affichage, mesures par étape, graphique de fin
   ============================================================ */
// Une mesure par seconde de séance (hors pauses), seulement si elle est récente et le contact bon.
function echantillonnerPouls() {
  while (etat.ecoule >= etat.prochainEchantillon) {
    etat.prochainEchantillon += 1;
    if (!cardio.valide() || etat.idx < 0) continue;
    const m = etat.pouls[Math.min(etat.idx, etat.pouls.length - 1)];
    m.somme += cardio.bpm;
    m.n++;
    m.max = Math.max(m.max, cardio.bpm);
  }
}

// Encadré du cœur : bat à chaque mesure ; gris et « -- » quand le chiffre n'est plus fiable.
function majPouls(evenement) {
  const e = cardio.etat();
  $('pouls').classList.toggle('cache', e === 'aucune');
  $('pouls').classList.toggle('perdu', e !== 'ok');
  texte($('bpm'), e === 'ok' ? String(cardio.bpm) : e === 'contact' ? 'contact ?' : '--');
  if (evenement === 'mesure' && e === 'ok') {
    const c = $('coeur');
    c.classList.remove('bat');
    void c.offsetWidth; // relance l'animation
    c.classList.add('bat');
  }
  // accueil : bouton et état de la ceinture
  const libelles = { ok: `Connectée · ♥ ${cardio.bpm}`, contact: 'Connectée · contact ?', perdu: 'Signal perdu, reconnexion…', connexion: 'Connexion…', aucune: '' };
  texte($('etat-cardio'), libelles[e]);
  texte($('btn-cardio'), cardio.appareil ? '♥ Changer de ceinture' : '♥ Connecter ma ceinture');
}

// Fin : une colonne par étape, largeur selon la durée, hauteur selon le pouls moyen, couleur de l'intensité.
function afficherGraphiquePouls() {
  const bloc = $('fin-pouls');
  const segs = etat.seance.segs;
  const fin = Math.min(etat.ecoule, etat.seance.total);
  const cols = segs.map((s, i) => ({ s, m: etat.pouls?.[i], debut: s.debut, fin: Math.min(s.fin, fin) }))
    .filter((c) => c.fin > c.debut);
  const avec = cols.filter((c) => c.m?.n);
  bloc.classList.toggle('cache', !avec.length);
  if (!avec.length) return;
  const n = avec.reduce((t, c) => t + c.m.n, 0);
  texte($('pouls-moyen'), String(Math.round(avec.reduce((t, c) => t + c.m.somme, 0) / n)));
  texte($('pouls-max'), String(Math.max(...avec.map((c) => c.m.max))));

  const svg = $('graphique-pouls');
  requestAnimationFrame(() => { // dimensions connues une fois l'écran de fin affiché
    const W = svg.clientWidth || 600, H = svg.clientHeight || 200;
    const gauche = 34, bas = H - 10, haut = 8;
    const moyennes = avec.map((c) => c.m.somme / c.m.n);
    const ymin = Math.max(40, Math.floor((Math.min(...moyennes) - 15) / 10) * 10);
    const ymax = Math.ceil((Math.max(...moyennes) + 5) / 10) * 10;
    const y = (v) => bas - ((v - ymin) / (ymax - ymin)) * (bas - haut);
    const x = (t) => gauche + ((t - cols[0].debut) / (fin - cols[0].debut)) * (W - gauche);
    let h = '';
    // lignes de repère tous les 20 battements
    for (let v = Math.ceil(ymin / 20) * 20; v <= ymax; v += 20) {
      h += `<line x1="${gauche}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="repere"/><text x="${gauche - 6}" y="${y(v) + 4}" class="axe">${v}</text>`;
    }
    for (const c of avec) {
      const x0 = x(c.debut) + 0.5, x1 = x(c.fin) - 0.5, moy = c.m.somme / c.m.n;
      h += `<rect x="${x0}" y="${y(moy)}" width="${Math.max(1, x1 - x0)}" height="${bas - y(moy)}" rx="2" fill="${COULEURS[c.s.intensite]}"/>`;
      if (x1 - x0 >= 28) h += `<text x="${(x0 + x1) / 2}" y="${y(moy) + 16}" class="valeur">${Math.round(moy)}</text>`;
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = h;
  });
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
  partenaire.tic();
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
    echantillonnerPouls();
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
const lireJSON = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; } };
const PERSO_DEFAUT = { n: 6, effort: 60, nivEffort: 'difficile', recup: 120, nivRecup: 'facile' };
const PERSO_EFFORTS = [15, 20, 30, 40, 45, 60, 90, 120, 180, 240, 300];
const PERSO_RECUPS = [10, 15, 20, 30, 45, 60, 90, 120, 150, 180, 240];
const choix = {
  type: localStorage.getItem(CLE.type) === 'cardio' ? 'cardio' : 'intervalles',
  gabarit: localStorage.getItem(CLE.gabarit) || '40-20',
  durees: lireJSON(CLE.durees, {}),          // durée choisie pour chaque gabarit (min)
  dureeCardio: Number(localStorage.getItem(CLE.dureeCardio)) || 45,
  dureeSurprise: Number(localStorage.getItem(CLE.dureeSurprise)) || 30,
  echauf: localStorage.getItem(CLE.echauf) !== '0',
  calme: localStorage.getItem(CLE.calme) !== '0',
  perso: { ...PERSO_DEFAUT, ...lireJSON(CLE.perso, {}) },
  surprise: null,                             // { graine, minutes } quand « Surprends-moi » a tiré une séance
};
if (!DUREES_CARDIO.includes(choix.dureeCardio)) choix.dureeCardio = 45;
if (choix.perso.effort < (APPAREIL.dureeMinEffort || 0)) choix.perso.effort = APPAREIL.dureeMinEffort; // course : 30 s au moins
// course : Personnaliser sans niveaux, et l'effort s'appelle « Course »
document.body.classList.toggle('sans-niveaux', Boolean(APPAREIL.sansNiveaux));
if (APPAREIL.nomEffort) $('perso-titre-effort').textContent = APPAREIL.nomEffort;
if (!DUREES_SURPRISE.includes(choix.dureeSurprise)) choix.dureeSurprise = 30;

function memoriserChoix() {
  localStorage.setItem(CLE.type, choix.type);
  localStorage.setItem(CLE.gabarit, choix.gabarit);
  localStorage.setItem(CLE.durees, JSON.stringify(choix.durees));
  localStorage.setItem(CLE.dureeCardio, choix.dureeCardio);
  localStorage.setItem(CLE.dureeSurprise, choix.dureeSurprise);
  localStorage.setItem(CLE.echauf, choix.echauf ? '1' : '0');
  localStorage.setItem(CLE.calme, choix.calme ? '1' : '0');
  localStorage.setItem(CLE.perso, JSON.stringify(choix.perso));
}

// Durées offertes pour la séance affichée (aucune pour une séance à durée fixe)
function dureesOffertes() {
  if (choix.type === 'cardio') return DUREES_CARDIO;
  if (choix.gabarit === 'surprise') return DUREES_SURPRISE;
  return GABARITS[choix.gabarit]?.durees || [];
}
function dureeChoisie() {
  if (choix.type === 'cardio') return choix.dureeCardio;
  if (choix.gabarit === 'surprise') return choix.dureeSurprise;
  const l = dureesOffertes();
  const d = choix.durees[choix.gabarit];
  return l.includes(d) ? d : l[Math.min(2, l.length - 1)];
}

function remplirChoixSeance() {
  const sel = $('choix-gabarit');
  sel.innerHTML = '';
  const groupe = (titre) => { const g = document.createElement('optgroup'); g.label = titre; sel.appendChild(g); return g; };
  sel.appendChild(new Option('🎲 Surprends-moi', 'surprise'));
  const g1 = groupe('Intervalles courts');
  for (const id of APPAREIL.gabarits || ['40-20', 'tabata']) g1.appendChild(new Option(GABARITS[id].nom, id));
  const g2 = groupe('Séances types');
  for (const t of TYPES) g2.appendChild(new Option(GABARITS[t.id].nom, t.id));
  const g3 = groupe('À ta façon');
  g3.appendChild(new Option('Personnaliser…', 'perso'));
  if (localStorage.getItem(CLE.seance)) g3.appendChild(new Option('Ma séance (fichier JSON)', 'fichier'));
  if (![...sel.options].some((o) => o.value === choix.gabarit)) choix.gabarit = '40-20';
  sel.value = choix.gabarit;
  if (choix.gabarit === 'surprise' && !choix.surprise) choix.surprise = nouvelleSurprise();
  // Personnaliser
  const remplir = (id, valeurs, texteDe) => {
    const el = $(id);
    el.innerHTML = '';
    for (const v of valeurs) el.add(new Option(texteDe(v), v));
  };
  remplir('perso-effort', PERSO_EFFORTS.filter((d) => d >= (APPAREIL.dureeMinEffort || 0)), dureeCourte);
  remplir('perso-recup', PERSO_RECUPS, dureeCourte);
  remplir('perso-nivEffort', Object.keys(NIVEAUX), (v) => NIVEAUX[v]);
  remplir('perso-nivRecup', Object.keys(APPAREIL.recups), (v) => NIVEAUX[v]);
}

// Construit le JSON de la séance choisie.
function jsonChoisi() {
  const cadre = { echauf: choix.echauf ? ECHAUFFEMENT : 0, calme: choix.calme ? RETOUR_CALME : 0 };
  if (estSurprise()) {
    if (!choix.surprise) choix.surprise = nouvelleSurprise();
    const json = fabriquerSurprise(choix.surprise.minutes, choix.surprise.graine, cadre.echauf, cadre.calme);
    if (!json) throw new Error('Aucune séance ne tient dans ce temps.');
    return json;
  }
  if (choix.type === 'cardio') return seanceComplete(fabriquerCardio(choix.dureeCardio * 60), cadre);
  if (choix.gabarit === 'fichier') return JSON.parse(localStorage.getItem(CLE.seance));
  if (choix.gabarit === 'perso') {
    const p = choix.perso;
    return seanceComplete(fabriquerIntervalles(p, `Personnalisée · ${texteIntervalles(p)}`), cadre);
  }
  const gb = GABARITS[choix.gabarit];
  const piece = gb.fabriquer(dureeChoisie() * 60, 0);
  if (!piece) throw new Error('Durée non disponible pour cette séance.');
  return seanceComplete(piece, cadre);
}

function majChoixSeance() {
  const cardio = choix.type === 'cardio';
  for (const b of $('onglets').children) b.classList.toggle('choisi', b.dataset.type === choix.type);
  $('ligne-seance').classList.toggle('cache', cardio);
  const surprise = estSurprise();
  $('surprise').classList.toggle('cache', cardio);
  $('surprise').textContent = surprise ? '🎲 Une autre' : '🎲 Surprends-moi';
  // Surprends-moi : temps disponible, échauffement et retour au calme compris
  $('titre-duree').textContent = surprise ? 'Durée totale' : 'Durée';
  // durées
  const l = dureesOffertes();
  const seg = $('choix-duree');
  seg.innerHTML = '';
  for (const m of l) {
    const b = document.createElement('button');
    b.textContent = `${m} min`;
    b.classList.toggle('choisi', m === dureeChoisie());
    b.addEventListener('click', () => {
      if (cardio) choix.dureeCardio = m;
      else if (surprise) { choix.dureeSurprise = m; choix.surprise = nouvelleSurprise(choix.surprise?.graine); }
      else choix.durees[choix.gabarit] = m;
      memoriserChoix();
      majChoixSeance();
    });
    seg.appendChild(b);
  }
  $('ligne-duree').classList.toggle('cache', !l.length);
  // Personnaliser
  const perso = !cardio && choix.gabarit === 'perso';
  $('perso').classList.toggle('cache', !perso);
  if (perso) {
    $('perso-n').textContent = String(choix.perso.n);
    for (const k of ['effort', 'recup', 'nivEffort', 'nivRecup']) $(`perso-${k}`).value = String(choix.perso[k]);
  }
  // échauffement et retour au calme
  for (const [id, on] of [['choix-echauf', choix.echauf], ['choix-calme', choix.calme]]) {
    for (const b of $(id).children) b.classList.toggle('choisi', (b.dataset.v === '1') === on);
  }

  $('seance-erreur').classList.add('cache');
  try {
    etat.seance = preparerSeance(jsonChoisi());
    afficherSeance();
  } catch (e) {
    etat.seance = null;
    $('commencer').disabled = true;
    $('seance-nom').textContent = 'Séance indisponible';
    $('seance-info').textContent = '';
    erreurSeance(e.message);
  }
}

// Titre de la séance ; « N × (effort / récup) » avec l'effort en rouge et la récupération en bleu.
function titreSeance(s) {
  const el = $('seance-nom');
  const t = s.source.titre;
  if (!t) { el.textContent = s.nom; return; }
  el.textContent = '';
  const span = (txt, cls) => { const e = document.createElement('span'); e.className = cls; e.textContent = txt; return e; };
  el.append(`${t.avant || ''}${t.n} × (`, span(t.effort, 'rouge'), ' / ', span(t.recup, 'bleu'), ')');
}

function afficherSeance() {
  const s = etat.seance;
  if (!s) return;
  const surprise = estSurprise();
  if (etat.masque && surprise) $('seance-nom').textContent = `Séance surprise · ${choix.surprise.minutes} min`;
  else {
    titreSeance(s);
    if (surprise) $('seance-nom').prepend('🎲 ');
  }
  const cadre = choix.echauf || choix.calme ? ' avec ' + [choix.echauf && 'échauffement', choix.calme && 'retour au calme'].filter(Boolean).join(' et ') : '';
  const auto = choix.gabarit === 'fichier' && !surprise && choix.type !== 'cardio';
  $('seance-info').textContent = etat.masque
    ? `Total ${fmt(s.total)} · Programme masqué : chaque étape se découvre en route.`
    : `Total ${fmt(s.total)}${auto ? '' : cadre}${s.description ? ' · ' + s.description : ''}`;
  $('commencer').disabled = false;
  const c = $('apercu');
  c.classList.toggle('cache', etat.masque);
  if (etat.masque) return;
  // aperçu du profil d'intensité
  const r = c.getBoundingClientRect();
  if (!r.width) return;
  const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * dpr);
  c.height = Math.round(r.height * dpr);
  const x = c.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, r.width, r.height);
  for (const seg of s.segs) {
    const x0 = (seg.debut / s.total) * r.width;
    const w = Math.max(1, (seg.duree / s.total) * r.width - (seg.duree > 15 ? 1 : 0));
    const h = ((seg.libre ? 5 : seg.effort) / 10) * r.height;
    x.fillStyle = COULEURS[seg.intensite];
    x.fillRect(x0, r.height - h, w, h);
  }
}

function erreurSeance(msg) {
  $('seance-erreur').textContent = msg;
  $('seance-erreur').classList.remove('cache');
}

// Une séance surprise : même graine pour garder le tirage en changeant la durée, sinon un nouveau tirage.
const estSurprise = () => choix.type !== 'cardio' && choix.gabarit === 'surprise';
const nouvelleSurprise = (graine) => ({ graine: graine || 1 + Math.floor(Math.random() * 1e9), minutes: choix.dureeSurprise });
// Bouton « Surprends-moi » : passe à la séance surprise ; une fois dessus, « Une autre » tire une autre séance.
function surprendsMoi() {
  choix.gabarit = 'surprise';
  choix.surprise = nouvelleSurprise();
  $('choix-gabarit').value = 'surprise';
  memoriserChoix();
  majChoixSeance();
}

/* ---------- Voix ----------
   Annonceur : voix enregistrée (Thierry ou Denise, valeur « enr:thierry ») ou voix française du téléphone.
   Sans choix mémorisé : Thierry, s'il est enregistré. */
function remplirVoix() {
  const telephone = 'speechSynthesis' in window ? speechSynthesis.getVoices() : [];
  const langue = (v) => (v.lang || '').replace('_', '-').toLowerCase();
  const fr = telephone.filter((v) => langue(v).startsWith('fr'));
  const score = (v) => (langue(v) === 'fr-ca' ? 2 : 0) + (v.localService ? 1 : 0);
  fr.sort((a, b) => score(b) - score(a));
  const enr = annonceur.disponibles();
  const sel = $('choix-voix');
  sel.innerHTML = '';
  for (const v of enr) sel.add(new Option(`${VOIX_ANNONCEUR[v]} (voix enregistrée)`, `enr:${v}`));
  for (const v of fr) sel.add(new Option(`${v.name} (${v.lang})${v.localService ? '' : ' · en ligne'}`, v.voiceURI));
  if (!sel.options.length) sel.add(new Option('Voix par défaut du téléphone', ''));
  const memo = localStorage.getItem(CLE.voix);
  sel.value = [...sel.options].some((o) => o.value === memo) ? memo : sel.options[0].value;
  // la voix du téléphone sert aussi de relais pour ce que l'annonceur n'a pas enregistré
  const tel = fr.find((v) => v.voiceURI === sel.value) || fr[0] || null;
  coach.voix = tel;
  const enregistree = sel.value.startsWith('enr:') ? sel.value.slice(4) : null;
  if (enregistree !== annonceur.voix) annonceur.choisir(enregistree);
  $('avis-voix').textContent = enregistree ? ''
    : !fr.length ? (telephone.length || !enr.length ? 'Aucune voix française sur cet appareil : choisis une voix enregistrée.' : '')
    : tel && !tel.localService ? "Cette voix utilise Internet : pour l'entraînement hors ligne, choisis une voix sans « en ligne »." : '';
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
    majPartenaire();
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
  choix.surprise = choix.gabarit === 'surprise' ? nouvelleSurprise() : null;
  memoriserChoix();
  majChoixSeance();
});
// Choix de l'appareil : la page se recharge avec l'appareil choisi, retenu pour la prochaine fois.
for (const b of $('choix-appareil').children) {
  b.classList.toggle('choisi', b.dataset.appareil === APPAREIL.id);
  b.addEventListener('click', () => {
    if (b.disabled || b.dataset.appareil === APPAREIL.id) return;
    localStorage.setItem(CLE.appareil, b.dataset.appareil);
    location.replace(location.pathname); // sans « ?appareil= » dans l'adresse, qui l'emporterait
  });
}
localStorage.setItem(CLE.appareil, APPAREIL.id);
for (const b of $('onglets').children) {
  b.addEventListener('click', () => {
    choix.type = b.dataset.type;
    memoriserChoix();
    majChoixSeance();
  });
}
for (const [id, cle] of [['choix-echauf', 'echauf'], ['choix-calme', 'calme']]) {
  for (const b of $(id).children) {
    b.addEventListener('click', () => {
      choix[cle] = b.dataset.v === '1';
      memoriserChoix();
      majChoixSeance();
    });
  }
}
const majPerso = (modif) => { Object.assign(choix.perso, modif); memoriserChoix(); majChoixSeance(); };
$('perso-moins').addEventListener('click', () => majPerso({ n: Math.max(2, choix.perso.n - 1) }));
$('perso-plus').addEventListener('click', () => majPerso({ n: Math.min(30, choix.perso.n + 1) }));
for (const k of ['effort', 'recup']) $(`perso-${k}`).addEventListener('change', (e) => majPerso({ [k]: Number(e.target.value) }));
for (const k of ['nivEffort', 'nivRecup']) $(`perso-${k}`).addEventListener('change', (e) => majPerso({ [k]: e.target.value }));
// Les boutons de pause ignorent les touchers reçus juste après l'apparition du menu.
const siActif = (f) => () => { if (!etat.attenteRelache && performance.now() >= etat.boutonsActifsA) f(); };
$('btn-reprendre').addEventListener('click', siActif(reprendre));
$('btn-quitter').addEventListener('pointerdown', debutQuitter);
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) $('btn-quitter').addEventListener(type, annulerQuitter);
$('btn-quitter').addEventListener('contextmenu', (e) => e.preventDefault());
// Ceinture cardio : visible seulement si le navigateur gère le Bluetooth (ou en test : ?pouls=sim).
cardio.ecouteurs.add(majPouls);
if (PARAMS.get('pouls') === 'sim') {
  cardio.simuler(() => (etat.mode === 'course' && segActuel() ? 62 + 11 * segActuel().effort : 75));
}
if (!cardio.disponible() && !cardio.simulation) {
  $('btn-cardio').disabled = true;
  texte($('avis-cardio'), 'Ceinture cardio : il faut Chrome sur Android (Bluetooth).');
}
$('btn-cardio').addEventListener('click', async () => {
  try {
    await cardio.choisir();
  } catch (err) {
    if (err.name !== 'NotFoundError') texte($('avis-cardio'), `Connexion impossible : ${err.message}`);
  }
});
majPouls();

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
  localStorage.setItem(CLE.voix, e.target.value);
  remplirVoix();
});
$('tester-voix').addEventListener('click', () => {
  initAudio();
  bipCompte();
  coach.dire("Voici l'annonceur : il décrit ta séance. Ton partenaire t'accompagne.", { prioritaire: true, force: true });
  partenaire.dire('departSeance', { force: true });
});

// Partenaire : la voix suit la silhouette (homme : Antoine, femme : Sylvie) ; on peut le faire taire.
const NOMS_PARTENAIRE = { antoine: 'Antoine', sylvie: 'Sylvie' };
function majPartenaire() {
  const v = tenue.silhouette === 'femme' ? 'sylvie' : 'antoine';
  enregistrements.changerVoix(v);
  texte($('nom-partenaire'), NOMS_PARTENAIRE[v]);
}
partenaire.actif = localStorage.getItem(CLE.partenaire) !== '0';
$('avec-partenaire').checked = partenaire.actif;
$('avec-partenaire').addEventListener('change', (e) => {
  partenaire.actif = e.target.checked;
  localStorage.setItem(CLE.partenaire, partenaire.actif ? '1' : '0');
});
// Ce que dit le partenaire s'affiche aussi dans le bandeau (pendant la séance).
partenaire.surParole = (t) => { if (etat.mode === 'course') banniere(`💬 ${t}`, 4); };

// Fin : combien de commentaires ont été joués (enregistrés ou par la voix du téléphone).
function afficherBilanPartenaire() {
  const { joues, auTelephone } = partenaire;
  const el = $('fin-partenaire');
  el.classList.toggle('cache', !joues && !auTelephone);
  const nom = NOMS_PARTENAIRE[enregistrements.voix];
  texte(el, `${nom} : ${joues} commentaire${joues > 1 ? 's' : ''} enregistré${joues > 1 ? 's' : ''}`
    + (auTelephone ? ` · ${auTelephone} avec la voix du téléphone` : ''));
}

$('fichier-json').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const json = JSON.parse(await f.text());
    preparerSeance(json); // valide avant de mémoriser
    localStorage.setItem(CLE.seance, JSON.stringify(json));
    Object.assign(choix, { type: 'intervalles', gabarit: 'fichier', surprise: null });
    memoriserChoix();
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

remplirVoix();
if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', remplirVoix);
remplirChoixSeance();
majChoixSeance();
remplirTenue();
requestAnimationFrame(boucle);
