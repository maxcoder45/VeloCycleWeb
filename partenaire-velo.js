// Phrases du partenaire propres au vélo : côtes, plat et descentes, conseils de pédalage,
// et les phrases qui parlent de rouler ou de pédaler. Ajoutées au tronc commun (partenaire.js) par velo.js.
// Le contenu entre accolades est du JSON strict : il est lu aussi par outils/generer_voix.py.
const PHRASES_VELO = {
  "departSeance": [
    {"id": "DS1", "t": "Salut ! On roule ensemble aujourd'hui ?"},
    {"id": "DS4", "a": "Content de rouler avec toi !", "s": "Contente de rouler avec toi !"},
    {"id": "DS13", "t": "Aujourd'hui, on roule ensemble du début à la fin."}
  ],
  "cote": [
    {"id": "CO1", "t": "Ouh, une côte ! On grimpe ensemble ?"},
    {"id": "CO2", "t": "Je la vois d'ici… elle a l'air longue."},
    {"id": "CO3", "t": "Moi je me lève un peu. Toi, fais comme tu le sens."},
    {"id": "CO4", "t": "Ça monte ! Petit à petit."},
    {"id": "CO5", "t": "Je sens mes mollets. Toi ?"},
    {"id": "CO6", "t": "Un coup de pédale à la fois."},
    {"id": "CO7", "t": "Pas de presse, on grimpe."},
    {"id": "CO8", "t": "Regarde pas en haut, regarde la route."},
    {"id": "CO9", "t": "Le sommet s'en vient !"},
    {"id": "CO10", "t": "On l'aura, cette côte-là !"},
    {"id": "CO11", "t": "Ça tire dans les cuisses… c'est bon signe."},
    {"id": "CO12", "t": "Grimpe à ton rythme, je reste avec toi."},
    {"id": "CO13", "t": "Allez, on monte !"},
    {"id": "CO14", "t": "Elle est raide, mais on est plus forts qu'elle."},
    {"id": "CO15", "t": "Encore un petit bout, après ça redescend."},
    {"id": "CO16", "t": "Ouf, celle-là, elle se mérite !"}
  ],
  "sprint": [
    {"id": "SP3", "t": "Pédale, pédale, pédale !"}
  ],
  "platDescente": [
    {"id": "PD1", "t": "Belle route plate, on garde le rythme."},
    {"id": "PD2", "t": "Ah, du plat ! On respire."},
    {"id": "PD3", "t": "Une descente ! On récupère un peu."},
    {"id": "PD4", "t": "Ça descend, profites-en."},
    {"id": "PD5", "t": "Wouhou ! Ça roule vite !"},
    {"id": "PD6", "t": "Le vent dans la face, j'adore ça."},
    {"id": "PD7", "t": "On se laisse rouler un peu."},
    {"id": "PD8", "t": "Faux-plat… ça a l'air de rien, mais ça travaille."},
    {"id": "PD9", "t": "Ça monte à peine, on garde la pression."},
    {"id": "PD10", "t": "Belle vue d'ici, hein ?"},
    {"id": "PD11", "t": "Route tranquille, on jase un peu ?"},
    {"id": "PD12", "t": "En bas de la descente, ça repart."}
  ],
  "longEffort": [
    {"id": "LE14", "t": "Pense à rien, juste à pédaler."}
  ],
  "recup": [
    {"id": "RE12", "t": "On récupère, mais on arrête pas de pédaler."}
  ],
  "conseil": [
    {"id": "CF1", "t": "Moi je relâche les épaules… fais pareil !"},
    {"id": "CF2", "t": "On respire par le ventre, tranquillement."},
    {"id": "CF3", "t": "Desserre les mains sur le guidon, comme moi."},
    {"id": "CF4", "t": "Garde le dos long, la tête haute."},
    {"id": "CF5", "t": "Pédale en rond, pas juste en poussant."},
    {"id": "CF6", "t": "Les genoux bien droits, dans l'axe des pieds."},
    {"id": "CF7", "t": "Pense à boire, moi j'ai soif !"},
    {"id": "CF8", "t": "Regarde devant, pas tes pieds."},
    {"id": "CF9", "t": "La mâchoire relâchée, ça aide."},
    {"id": "CF10", "t": "Inspire par le nez, souffle par la bouche."},
    {"id": "CF11", "t": "Le haut du corps calme, les jambes travaillent."},
    {"id": "CF12", "t": "Laisse tomber les épaules loin des oreilles."},
    {"id": "CF13", "t": "Respire avec le coup de pédale."},
    {"id": "CF14", "t": "Les coudes un peu pliés, comme des amortisseurs."},
    {"id": "CF15", "t": "Les pieds stables sur les pédales, sans crisper les orteils."},
    {"id": "CF16", "t": "Tu peux sourire, ça aide, je te jure !"},
    {"id": "CF17", "t": "Engage tes abdos. Le dos droit."},
    {"id": "CF18", "t": "Écoute ton corps, c'est lui le patron."}
  ],
  "finSeance": [
    {"id": "FS3", "t": "Merci d'avoir roulé avec moi !"}
  ]
};
