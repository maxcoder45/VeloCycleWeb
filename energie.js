// Mots d'énergie de la coach, par moment. Chaque texte peut avoir un enregistrement (dossier voix/,
// créé par outils/generer_voix.py) ; sans enregistrement, la voix du téléphone le dit.
// Le bloc entre accolades doit rester du JSON valide : le script Python le lit tel quel.
const ENERGIE = {
  "depart": [
    "Allez, allez !", "Go, go, go !", "Let's go !", "Envoye !", "Envoye, envoye !", "Vas-y !",
    "C'est parti !", "Allez !", "On y va !", "Go !", "Pousse !", "Donne-toi !", "Embraye !",
    "Let's go, let's go !", "En avant !", "Allez, on y va !", "À toi de jouer !", "Attaque !",
    "Ça part !", "Go, go !"
  ],
  "sprint": [
    "À fond !", "Fonce !", "Go, go, go, go !", "Tout ce que t'as !", "Plein gaz !",
    "Lâche les chevaux !", "Envoye, envoye, envoye !", "Cent pour cent !", "Vide le réservoir !",
    "Pédale, pédale, pédale !", "Sprint !", "Explose !", "Full gaz !", "Pèse dessus !"
  ],
  "dernier": [
    "Le dernier !", "Donne tout !", "C'est le dernier !", "Lâche pas !", "Dernier, go !",
    "Tout ce qui reste !", "Dernier coup !", "Finis en force !", "Le dernier, envoye !",
    "Une dernière fois !", "On finit ça !"
  ],
  "bravo": [
    "Solide !", "Malade !", "Beau travail !", "Yes !", "Écœurant !", "Bien joué !", "Wow !",
    "Ça, c'est fait !", "Bravo !", "Mets-en !", "Une vraie machine !", "Belle job !",
    "Ayoye, bravo !", "Super !", "Excellent !", "C'est ça que ça prend !", "En force !",
    "Impressionnant !", "Tiguidou !"
  ],
  "tienbon": [
    "Lâche pas !", "Tiens bon !", "Accroche-toi !", "Tu l'as !", "Presque !", "Encore un peu !",
    "Garde ça !", "Reste là !", "Lâche rien !", "Ça achève !", "Continue !", "T'es capable !"
  ],
  "recup": [
    "Respire.", "On relâche.", "Relaxe.", "Souffle.", "Tranquille.", "Doucement.", "Récupère.",
    "Ouf !", "Prends ton souffle.", "On respire."
  ],
  "fin": [
    "Bravo !", "Séance complétée !", "Wow, bravo !", "Mission accomplie !", "Yes, c'est fini !",
    "Belle séance !", "Fini, fini, fini !", "Tu l'as fait !"
  ]
};
