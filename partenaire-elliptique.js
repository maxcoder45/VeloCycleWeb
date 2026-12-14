// Phrases du partenaire propres à l'elliptique (V3.3) : ajoutées au tronc commun (partenaire.js).
// Nouveaux moments : « reculons » (passage à reculons) et « jambesSeules » (mains sur les poignées fixes).
// L'elliptique reprend aussi les côtes du vélo, et le plat et les descentes qui ne parlent pas de rouler (elliptique.js).
// Le contenu entre accolades est du JSON strict : il est lu aussi par outils/generer_voix.py.
const PHRASES_ELLIPTIQUE = {
  "departSeance": [
    {"id": "EL-DS1", "t": "Salut ! On fait de l'elliptique ensemble aujourd'hui ?"},
    {"id": "EL-DS2", "a": "Content de m'entraîner avec toi !", "s": "Contente de m'entraîner avec toi !"},
    {"id": "EL-DS3", "t": "Aujourd'hui, on bouge ensemble du début à la fin."}
  ],
  "sprint": [
    {"id": "EL-SP1", "t": "Pousse, pousse, pousse !"}
  ],
  "longEffort": [
    {"id": "EL-LE1", "t": "Pense à rien, juste à pousser."},
    {"id": "EL-LE2", "t": "Pousse, tire, pousse, tire… t'as le rythme."}
  ],
  "recup": [
    {"id": "EL-RE1", "t": "On récupère, mais les jambes continuent de tourner."}
  ],
  "reculons": [
    {"id": "EL-AR1", "t": "À reculons ! Ça réveille les cuisses."},
    {"id": "EL-AR2", "t": "On recule… c'est drôle, hein ?"},
    {"id": "EL-AR3", "t": "À reculons, le poids un peu sur les talons."},
    {"id": "EL-AR4", "t": "Garde le dos droit, on recule tranquille."},
    {"id": "EL-AR5", "t": "Les fessiers travaillent autrement, on en profite."}
  ],
  "jambesSeules": [
    {"id": "EL-JS1", "t": "Jambes seules : les mains sur les poignées fixes."},
    {"id": "EL-JS2", "t": "On lâche les bras, tout passe par les jambes."},
    {"id": "EL-JS3", "t": "Juste les jambes ! Le tronc travaille pour l'équilibre."},
    {"id": "EL-JS4", "t": "Sans les bras, c'est plus dur… on y va !"}
  ],
  "conseil": [
    {"id": "EL-CF1", "t": "Garde les talons posés sur les pédales."},
    {"id": "EL-CF2", "t": "Ne t'appuie pas sur la console, laisse les jambes travailler."},
    {"id": "EL-CF3", "t": "Pousse avec les fessiers, pas juste avec les cuisses."},
    {"id": "EL-CF4", "t": "Les bras poussent et tirent, ils aident les jambes."},
    {"id": "EL-CF5", "t": "Le dos droit, la tête haute, comme moi."},
    {"id": "EL-CF6", "t": "Les épaules basses, loin des oreilles."},
    {"id": "EL-CF7", "t": "Les genoux restent souples, jamais verrouillés."},
    {"id": "EL-CF8", "t": "Le poids bien centré sur tes pieds."},
    {"id": "EL-CF9", "t": "Tiens les poignées sans les serrer."},
    {"id": "EL-CF10", "t": "On respire par le ventre, tranquillement."},
    {"id": "EL-CF11", "t": "Un mouvement rond et fluide, sans à-coups."},
    {"id": "EL-CF12", "t": "Les orteils détendus dans les souliers."},
    {"id": "EL-CF13", "t": "Le regard devant, pas sur la console."},
    {"id": "EL-CF14", "t": "Tire avec les bras autant que tu pousses avec les jambes."},
    {"id": "EL-CF15", "t": "Le bassin stable, il ne balance pas de gauche à droite."},
    {"id": "EL-CF16", "t": "Expire un peu plus longtemps que t'inspires."},
    {"id": "EL-CF17", "t": "Rentre un peu le nombril : le tronc t'aide à rester droit."},
    {"id": "EL-CF18", "t": "Une gorgée d'eau pendant la récup, si t'en as besoin."}
  ],
  "finSeance": [
    {"id": "EL-FS1", "t": "Merci d'avoir fait cette séance avec moi !"}
  ]
};
