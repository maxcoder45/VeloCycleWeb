'use strict';
/* Annonceur enregistré (V3.4) : Thierry (homme) ou Denise (femme), voix neuronales de Microsoft.
   Pour les appareils sans voix de synthèse française (casque Quest, certains téléphones), et pour une voix
   plus naturelle partout. Les annonces changent avec la séance : elles sont assemblées à partir de morceaux
   enregistrés (« Ensuite : » + « Côte » + « 5 fois » + « 40 secondes » + « Monte la résistance à 8 »),
   enchaînés avec de courts silences selon la ponctuation.
   Une phrase qui ne se découpe pas en morceaux connus (nom ou message d'un fichier JSON) est dite par la voix
   du téléphone s'il en a une en français ; sinon, seuls ses morceaux connus sont dits. */

// Les morceaux à enregistrer : JSON strict, lu aussi par outils/generer_voix.py.
// Après une modification de cette liste (ou des phrases de l'annonceur), relance le script.
const FRAGMENTS_ANNONCEUR = [
  "Bienvenue.",
  "Bonne séance.",
  "Début de la séance.",
  "La séance commence.",
  "Première étape :",
  "On démarre avec :",
  "Pour débuter :",
  "On commence par :",
  "Prochaine étape :",
  "Ensuite :",
  "Ce qui s'en vient :",
  "Dans quelques secondes :",
  "La suite :",
  "Prochain morceau :",
  "Après ça :",
  "Ça s'en vient :",
  "On repart.",
  "C'est reparti.",
  "On reprend.",
  "Reprise de la séance.",
  "Dernières 15 secondes.",
  "Encore 15 secondes.",
  "Plus que 15 secondes.",
  "15 secondes.",
  "Mi-parcours.",
  "La moitié de la séance est faite.",
  "On est à la moitié de la séance.",
  "Mi-séance.",
  "Séance terminée.",
  "Fin de la séance.",
  "Séance complétée.",
  "Branche la pince d'arrêt d'urgence de ton tapis avant de partir.",
  "Voici l'annonceur :",
  "Il décrit ta séance.",
  "Ton partenaire t'accompagne.",
  "Échauffement",
  "Échauffement progressif",
  "Effort",
  "Côte",
  "Vitesse",
  "Force",
  "Récupération",
  "Récupération active",
  "Repos",
  "Retour au calme",
  "Cardio",
  "Course",
  "Récup",
  "Segment",
  "Tabata vitesse",
  "Tabata côte",
  "Tabata force",
  "Effort facile",
  "Effort soutenu",
  "Effort difficile",
  "Effort max",
  "2 fois",
  "3 fois",
  "4 fois",
  "5 fois",
  "6 fois",
  "7 fois",
  "8 fois",
  "9 fois",
  "10 fois",
  "11 fois",
  "12 fois",
  "13 fois",
  "14 fois",
  "15 fois",
  "16 fois",
  "17 fois",
  "18 fois",
  "19 fois",
  "20 fois",
  "21 fois",
  "22 fois",
  "23 fois",
  "24 fois",
  "25 fois",
  "26 fois",
  "27 fois",
  "28 fois",
  "29 fois",
  "30 fois",
  "10 secondes",
  "20 secondes",
  "30 secondes",
  "40 secondes",
  "45 secondes",
  "1 minute",
  "1 minute 30",
  "2 minutes",
  "2 minutes 30",
  "3 minutes",
  "4 minutes",
  "5 minutes",
  "Résistance 1",
  "Résistance 2",
  "Résistance 3",
  "Résistance 4",
  "Résistance 5",
  "Résistance 6",
  "Résistance 7",
  "Résistance 8",
  "Résistance 9",
  "Résistance 10",
  "Monte la résistance à 1",
  "Monte la résistance à 2",
  "Monte la résistance à 3",
  "Monte la résistance à 4",
  "Monte la résistance à 5",
  "Monte la résistance à 6",
  "Monte la résistance à 7",
  "Monte la résistance à 8",
  "Monte la résistance à 9",
  "Monte la résistance à 10",
  "Baisse la résistance à 1",
  "Baisse la résistance à 2",
  "Baisse la résistance à 3",
  "Baisse la résistance à 4",
  "Baisse la résistance à 5",
  "Baisse la résistance à 6",
  "Baisse la résistance à 7",
  "Baisse la résistance à 8",
  "Baisse la résistance à 9",
  "Baisse la résistance à 10",
  "À ton rythme",
  "Bras actifs",
  "Jambes seules",
  "Mains sur les poignées fixes",
  "À reculons",
  "On repart vers l'avant",
  "On court",
  "Marche rapide ou footing léger",
  "Footing léger"
];

const VOIX_ANNONCEUR = { thierry: 'Thierry', denise: 'Denise' };
// Forme comparable d'un texte : minuscules, apostrophes droites, sans ponctuation ni espaces doubles.
const normaliserParole = (t) => t.toLowerCase().replace(/[’`]/g, "'").replace(/[.,:;!?«»]/g, ' ').replace(/\s+/g, ' ').trim();
// Silence après un morceau (s), selon la ponctuation qui le suit.
const pauseApres = (ponct) => (/[.!?]/.test(ponct) ? 0.32 : /[,:;]/.test(ponct) ? 0.16 : 0.05);

const annonceur = {
  voix: null,          // 'thierry', 'denise' ou null (voix du téléphone)
  index: new Map(),    // texte normalisé → clip
  tampons: new Map(),  // fichier → AudioBuffer
  sources: [],         // morceaux programmés de l'annonce en cours
  fin: 0,              // instant (horloge audio) où l'annonce en cours se termine
  // Voix enregistrées présentes dans le manifeste
  disponibles() {
    const v = new Set(enregistrements.tous().filter((c) => c.c === 'annonceur').map((c) => c.v));
    return Object.keys(VOIX_ANNONCEUR).filter((x) => v.has(x));
  },
  choisir(voix) {
    this.voix = VOIX_ANNONCEUR[voix] ? voix : null;
    this.index.clear();
    this.tampons.clear();
    if (!this.voix) return;
    for (const c of enregistrements.tous()) {
      if (c.c === 'annonceur' && c.v === this.voix) this.index.set(normaliserParole(c.t), c);
    }
    this.charger();
  },
  // Tous les morceaux de la voix choisie sont chargés d'avance (environ 140 petits fichiers).
  async charger() {
    const ctx = contexteAudio();
    if (!ctx) return;
    const voix = this.voix;
    await Promise.all([...this.index.values()].map(async (c) => {
      if (this.tampons.has(c.f)) return;
      try {
        const r = await fetch(`voix/${c.f}`);
        if (r.ok && voix === this.voix) this.tampons.set(c.f, await ctx.decodeAudioData(await r.arrayBuffer()));
      } catch (e) { /* absent : la phrase sera dite autrement */ }
    }));
  },
  // Découpe une phrase en morceaux enregistrés : par la ponctuation, puis le plus long morceau connu d'abord.
  // Renvoie { morceaux: [{ tampon, pause }], complet } ; complet : tous les mots ont été trouvés.
  decouper(texte) {
    const morceaux = [];
    let complet = true;
    for (const [, bout, ponct] of texte.matchAll(/([^.,:;!?]+)([.,:;!?]*)/g)) {
      const mots = normaliserParole(bout).split(' ').filter(Boolean);
      const trouves = [];
      let i = 0;
      while (i < mots.length) {
        let j = mots.length;
        for (; j > i; j--) {
          const c = this.index.get(mots.slice(i, j).join(' '));
          if (c && this.tampons.has(c.f)) { trouves.push({ tampon: this.tampons.get(c.f), pause: 0.05 }); break; }
        }
        if (j === i) { complet = false; trouves.length = 0; break; } // ce bout-là n'est pas enregistré
        i = j;
      }
      if (trouves.length) { trouves[trouves.length - 1].pause = pauseApres(ponct); morceaux.push(...trouves); }
    }
    return { morceaux, complet };
  },
  // Dit la phrase si possible ; renvoie false pour la laisser à la voix du téléphone.
  dire(texte, telephonePossible) {
    if (!this.voix) return false;
    const { morceaux, complet } = this.decouper(texte);
    if (!morceaux.length || (!complet && telephonePossible)) return false;
    const ctx = contexteAudio();
    initAudio();
    let t = Math.max(ctx.currentTime + 0.03, this.fin + 0.08); // à la suite d'une annonce déjà en cours
    for (const m of morceaux) {
      const src = ctx.createBufferSource();
      src.buffer = m.tampon;
      src.connect(ctx.destination);
      src.start(t);
      this.sources.push(src);
      src.onended = () => { this.sources = this.sources.filter((s) => s !== src); };
      t += m.tampon.duration + m.pause;
    }
    this.fin = t;
    return true;
  },
  parle() { const ctx = ctxAudio; return Boolean(ctx) && this.sources.length > 0 && ctx.currentTime < this.fin; },
  taire() {
    for (const s of this.sources) { try { s.stop(); } catch (e) { /* déjà fini */ } }
    this.sources = [];
    this.fin = 0;
  },
};
