// Phrases du partenaire propres à la course sur tapis (V3.3) : ajoutées au tronc commun (partenaire.js).
// Nouveaux moments : « pince » (rappel de la pince d'arrêt au départ), « passageCourse » et « passageRecup »
// (avant le changement de vitesse du tapis). Jamais de vitesse ni d'allure.
// Le contenu entre accolades est du JSON strict : il est lu aussi par outils/generer_voix.py.
const PHRASES_COURSE = {
  "departSeance": [
    {"id": "TC-DS1", "t": "Salut ! On court ensemble aujourd'hui ?"},
    {"id": "TC-DS2", "a": "Content de courir avec toi !", "s": "Contente de courir avec toi !"},
    {"id": "TC-DS3", "t": "Aujourd'hui, on court ensemble du début à la fin."},
    {"id": "TC-DS4", "t": "On part au petit trot, tranquille."},
    {"id": "TC-DS5", "t": "Le tapis est prêt, moi aussi !"}
  ],
  "pince": [
    {"id": "TC-PI1", "t": "Ta pince d'arrêt est branchée ? La mienne, oui !"},
    {"id": "TC-PI2", "t": "Petite vérif : la pince est bien accrochée ?"},
    {"id": "TC-PI3", "t": "La pince sur le chandail, et on part."},
    {"id": "TC-PI4", "t": "Sécurité d'abord : la pince est branchée ?"}
  ],
  "passageCourse": [
    {"id": "TC-PC1", "t": "Prépare-toi, on repart à la course."},
    {"id": "TC-PC2", "t": "Le tapis prend quelques secondes, on s'ajuste en douceur."},
    {"id": "TC-PC3", "t": "À la course dans quelques secondes !"},
    {"id": "TC-PC4", "t": "On se replace au centre du tapis, ça repart."},
    {"id": "TC-PC5", "t": "Respire, et on repart à la course."},
    {"id": "TC-PC6", "t": "Ça repart ! Foulée légère."}
  ],
  "passageRecup": [
    {"id": "TC-PR1", "t": "Bientôt la récup, on tient jusque-là."},
    {"id": "TC-PR2", "t": "Encore un peu, et on marche."},
    {"id": "TC-PR3", "t": "La récup s'en vient, garde ta foulée jusqu'au bout."},
    {"id": "TC-PR4", "t": "Presque ! Après, on souffle."}
  ],
  "longEffort": [
    {"id": "TC-LE1", "t": "Pense à rien, juste à courir."},
    {"id": "TC-LE2", "t": "Une foulée à la fois."},
    {"id": "TC-LE3", "t": "Le tapis roule, nous on suit."}
  ],
  "recup": [
    {"id": "TC-RE1", "t": "On récupère, mais on continue d'avancer."},
    {"id": "TC-RE2", "t": "Marche rapide ou petit trot, comme tu veux."},
    {"id": "TC-RE3", "t": "On laisse redescendre le souffle en marchant."}
  ],
  "conseil": [
    {"id": "TC-CF1", "t": "Petite foulée : le pied se pose sous le bassin."},
    {"id": "TC-CF2", "t": "Les épaules basses et relâchées, comme moi."},
    {"id": "TC-CF3", "t": "Le regard devant, pas sur tes pieds."},
    {"id": "TC-CF4", "t": "Les bras pliés balancent d'avant en arrière."},
    {"id": "TC-CF5", "t": "Les mains détendues, comme si tu tenais des chips."},
    {"id": "TC-CF6", "t": "Grandis-toi : la tête haute, le dos droit."},
    {"id": "TC-CF7", "t": "Pose le pied en douceur, sans taper sur le tapis."},
    {"id": "TC-CF8", "t": "Reste au centre du tapis, pas trop près de la console."},
    {"id": "TC-CF9", "t": "On respire par le ventre, tranquillement."},
    {"id": "TC-CF10", "t": "Lâche les poignées : on court avec les bras libres."},
    {"id": "TC-CF11", "t": "Penche-toi un tout petit peu vers l'avant, à partir des chevilles."},
    {"id": "TC-CF12", "t": "Des pas rapides et légers, pas de grands bonds."},
    {"id": "TC-CF13", "t": "Les coudes près du corps, ils ne croisent pas devant toi."},
    {"id": "TC-CF14", "t": "Relâche la mâchoire, le visage aussi se repose."},
    {"id": "TC-CF15", "t": "Si ça brûle trop, ralentis : c'est toi qui décides."},
    {"id": "TC-CF16", "t": "Expire un peu plus longtemps que t'inspires."},
    {"id": "TC-CF17", "t": "Des pas réguliers, comme un métronome."},
    {"id": "TC-CF18", "t": "Une gorgée d'eau pendant la récup, si t'en as besoin."}
  ],
  "finSeance": [
    {"id": "TC-FS1", "t": "Merci d'avoir couru avec moi !"},
    {"id": "TC-FS2", "t": "Ralentis le tapis doucement avant de descendre."}
  ]
};
