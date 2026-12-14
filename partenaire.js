// Phrases du partenaire (Antoine ou Sylvie), par moment : le tronc commun, dit sur tous les appareils.
// Les phrases propres à un appareil sont dans partenaire-velo.js (et, plus tard, partenaire-course.js, partenaire-elliptique.js).
// Révisées dans le document « Vélo coach · Phrases du partenaire (V2.8) ».
// t : phrase dite par les deux ; a / s : versions d'Antoine et de Sylvie quand la phrase s'accorde selon qui parle.
// Le contenu entre accolades est du JSON strict : il est lu aussi par outils/generer_voix.py.
const PARTENAIRE = {
  "departSeance": [
    {"id": "DS2", "t": "Allô ! Prends ta place, on part tranquille."},
    {"id": "DS3", "t": "Bon, on se fait une belle séance ?"},
    {"id": "DS5", "t": "J'avais hâte ! On y va ?"},
    {"id": "DS6", "t": "On commence doucement, on a tout notre temps."},
    {"id": "DS7", "t": "Laisse ta journée à la porte, c'est notre moment."},
    {"id": "DS8", "t": "Installe-toi, je t'attends."},
    {"id": "DS9", "t": "Prêts pas prêts, on part !"},
    {"id": "DS10", "t": "On réveille les jambes, pas de presse."},
    {"id": "DS11", "a": "Je suis prêt, et toi ?", "s": "Je suis prête, et toi ?"},
    {"id": "DS12", "t": "Une bouteille d'eau pas loin ? Moi j'ai la mienne."},
    {"id": "DS14", "t": "Hey ! Ça fait plaisir de te revoir."},
    {"id": "DS15", "t": "Bon, on se met en marche."}
  ],
  "avantBloc": [
    {"id": "AB1", "t": "Oh boy… OK, on y va ensemble."},
    {"id": "AB2", "t": "Ça va brasser, ça !"},
    {"id": "AB3", "t": "On prend une grande respiration avant."},
    {"id": "AB4", "t": "Celle-là, on la fait ensemble."},
    {"id": "AB5", "t": "Tu me suis ?"},
    {"id": "AB6", "t": "J'ai entendu ça… on est capables."},
    {"id": "AB7", "t": "Ah, enfin un peu d'action !"},
    {"id": "AB8", "a": "Je suis prêt. Et toi ?", "s": "Je suis prête. Et toi ?"},
    {"id": "AB9", "t": "Prépare tes jambes, ça arrive."},
    {"id": "AB10", "t": "Un bloc à la fois, pas plus."},
    {"id": "AB11", "t": "On reste ensemble, d'accord ?"},
    {"id": "AB12", "t": "Ça va piquer un peu… c'est correct."},
    {"id": "AB13", "t": "Ok, ok… on se concentre."},
    {"id": "AB14", "t": "Ça, j'aime ça !"},
    {"id": "AB15", "t": "On l'attaque sans peur."},
    {"id": "AB16", "t": "Ça s'en vient, je le sens."}
  ],
  "departEffort": [
    {"id": "DE1", "t": "Allez, allez !"},
    {"id": "DE2", "t": "Go, go, go !"},
    {"id": "DE3", "t": "Let's go !"},
    {"id": "DE4", "t": "Envoye !"},
    {"id": "DE5", "t": "C'est parti !"},
    {"id": "DE6", "t": "On y va !"},
    {"id": "DE7", "t": "Embraye !"},
    {"id": "DE8", "t": "Pousse !"},
    {"id": "DE10", "t": "Allez, on part !"},
    {"id": "DE11", "t": "Avec moi !"},
    {"id": "DE12", "t": "En force !"},
    {"id": "DE13", "t": "Donne-toi !"},
    {"id": "DE15", "t": "Ensemble, go !"},
    {"id": "DE16", "t": "Mets-en !"},
    {"id": "DE17", "t": "Allez hop !"},
    {"id": "DE18", "t": "Attaque !"}
  ],
  "sprint": [
    {"id": "SP1", "t": "Sprint ! Vide le réservoir !"},
    {"id": "SP2", "t": "Vite, vite, vite !"},
    {"id": "SP4", "t": "Full gaz !"},
    {"id": "SP5", "t": "On fait la course ?"},
    {"id": "SP6", "t": "Rattrape-moi si tu peux !"},
    {"id": "SP7", "t": "Lâche tout !"},
    {"id": "SP8", "t": "Plein gaz !"},
    {"id": "SP9", "t": "À fond !"},
    {"id": "SP10", "t": "Explose !"},
    {"id": "SP11", "t": "Tout ce que t'as !"},
    {"id": "SP12", "t": "Le plus vite possible !"},
    {"id": "SP13", "t": "Go, go, go, go !"},
    {"id": "SP14", "t": "Tu voles, là !"}
  ],
  "longEffort": [
    {"id": "LE1", "t": "On est bien, là."},
    {"id": "LE2", "t": "Continue, t'es solide."},
    {"id": "LE3", "t": "Je suis encore là, hein !"},
    {"id": "LE4", "t": "Garde ça, c'est parfait."},
    {"id": "LE5", "t": "Ça brûle un peu… c'est normal."},
    {"id": "LE6", "t": "J'ai chaud ! Toi ?"},
    {"id": "LE7", "t": "Tu tiens le coup ? Moi oui… à peu près."},
    {"id": "LE8", "t": "On lâche pas, on est une équipe."},
    {"id": "LE9", "t": "Respire, ça va passer."},
    {"id": "LE10", "t": "Un bout à la fois, on y arrive."},
    {"id": "LE11", "a": "Je suis fatigué, mais je lâche pas !", "s": "Je suis fatiguée, mais je lâche pas !"},
    {"id": "LE12", "t": "Tu fais une belle job !"},
    {"id": "LE13", "t": "Garde le rythme, c'est toi le boss."},
    {"id": "LE15", "t": "J'ai les cuisses en feu !"},
    {"id": "LE16", "t": "On est plus forts que ça !"}
  ],
  "finEffort": [
    {"id": "LE17", "t": "Presque fini, lâche pas !"},
    {"id": "LE18", "t": "Tiens bon, c'est la fin !"},
    {"id": "LE19", "t": "Les dernières secondes, on donne tout !"},
    {"id": "LE20", "t": "Encore un peu, encore un peu…"}
  ],
  "miBloc": [
    {"id": "MB1", "t": "Déjà la moitié !"},
    {"id": "MB2", "t": "La moitié de faite, le reste se fait bien."},
    {"id": "MB3", "t": "On est à mi-chemin, ça descend maintenant."},
    {"id": "MB4", "t": "Moitié du bloc, t'es sur une lancée !"},
    {"id": "MB5", "t": "La moitié ! Je commence à sentir mes jambes."}
  ],
  "avantDernier": [
    {"id": "MB6", "t": "Avant-dernier ! On y est presque."},
    {"id": "MB7", "t": "Plus que deux, on les fait ensemble."},
    {"id": "MB8", "t": "Avant-dernier, garde des forces pour le dernier !"},
    {"id": "MB9", "t": "Encore deux, je compte sur toi."},
    {"id": "MB10", "t": "Deux, c'est rien pour nous !"}
  ],
  "dernier": [
    {"id": "DR1", "t": "Le dernier ! On donne tout !"},
    {"id": "DR2", "t": "Dernier, envoye !"},
    {"id": "DR3", "t": "C'est le dernier, vide tout !"},
    {"id": "DR4", "t": "Le dernier, après on souffle."},
    {"id": "DR5", "t": "Un dernier, juste pour moi ?"},
    {"id": "DR6", "t": "Dernier ! Celui-là, il compte double."},
    {"id": "DR7", "t": "Allez, le dernier, on finit en beauté !"},
    {"id": "DR8", "t": "C'est le dernier, lâche rien !"},
    {"id": "DR9", "t": "Dernier effort, je suis avec toi !"},
    {"id": "DR10", "t": "Le dernier… tout ce qui reste, on le met là !"},
    {"id": "DR11", "t": "Dernier ! Fais-toi fier !"},
    {"id": "DR12", "t": "On finit ça ensemble !"}
  ],
  "finBloc": [
    {"id": "FB1", "t": "Solide !"},
    {"id": "FB2", "t": "Yes ! Bloc terminé !"},
    {"id": "FB3", "t": "Malade !"},
    {"id": "FB4", "t": "Écœurant !"},
    {"id": "FB5", "t": "Tiguidou !"},
    {"id": "FB6", "t": "Beau travail !"},
    {"id": "FB7", "t": "Ouf ! Celle-là piquait."},
    {"id": "FB8", "t": "On l'a eu !"},
    {"id": "FB9", "t": "Bravo, on fait une bonne équipe."},
    {"id": "FB10", "t": "Wow ! T'es une machine !"},
    {"id": "FB11", "t": "Pas pire pantoute !"},
    {"id": "FB12", "t": "C'est fait, ça !"},
    {"id": "FB13", "t": "Bien joué !"},
    {"id": "FB14", "a": "Je suis fier de toi !", "s": "Je suis fière de toi !"},
    {"id": "FB15", "t": "Un de plus dans la poche !"},
    {"id": "FB16", "t": "Belle job !"},
    {"id": "FB17", "t": "Ayoye… mais on l'a fait !"},
    {"id": "FB18", "t": "Excellent !"}
  ],
  "recup": [
    {"id": "RE1", "t": "Ahhh… ça fait du bien."},
    {"id": "RE2", "t": "On souffle un peu."},
    {"id": "RE3", "t": "Prends une gorgée, moi aussi."},
    {"id": "RE4", "t": "Je reprends mon souffle… toi aussi ?"},
    {"id": "RE5", "t": "Relâche, t'as bien travaillé."},
    {"id": "RE6", "t": "Profites-en, ça repart bientôt."},
    {"id": "RE7", "t": "On laisse redescendre le cœur."},
    {"id": "RE8", "t": "Les jambes tournent, la tête se repose."},
    {"id": "RE9", "t": "Ouf… j'en avais besoin."},
    {"id": "RE10", "t": "Petit répit, on l'a mérité."},
    {"id": "RE11", "t": "Secoue un peu les épaules, ça détend."},
    {"id": "RE13", "t": "Respire lentement, par le nez."},
    {"id": "RE14", "t": "C'est le moment de boire."},
    {"id": "RE15", "t": "Belle récup, on se prépare pour la suite."}
  ],
  "finSeance": [
    {"id": "FS1", "t": "Bravo ! On l'a fait !"},
    {"id": "FS2", "a": "Séance terminée ! Je suis vidé.", "s": "Séance terminée ! Je suis vidée."},
    {"id": "FS4", "t": "À la prochaine, on remet ça !"},
    {"id": "FS5", "t": "Prends le temps de t'étirer, moi c'est ce que je fais."},
    {"id": "FS6", "a": "T'as été solide, je suis fier de toi !", "s": "T'as été solide, je suis fière de toi !"},
    {"id": "FS7", "t": "C'est dans la poche ! Belle séance."},
    {"id": "FS8", "t": "Bois un bon verre d'eau, tu l'as mérité."},
    {"id": "FS9", "t": "Wow, quelle séance ! Bravo !"},
    {"id": "FS10", "t": "Fini, fini, fini !"},
    {"id": "FS11", "t": "On fait une maudite bonne équipe !"},
    {"id": "FS12", "t": "Prends une seconde pour savourer ça."},
    {"id": "FS13", "t": "Repose-toi bien, on se revoit bientôt."},
    {"id": "FS14", "t": "Mission accomplie !"}
  ]
};

// Ajoute les phrases d'un appareil à celles du tronc commun (mêmes catégories, mêmes identifiants de clips).
function ajouterPhrases(phrases) {
  for (const [cat, liste] of Object.entries(phrases)) PARTENAIRE[cat] = (PARTENAIRE[cat] || []).concat(liste);
}
