# VeloCycleWeb
Page Web Coach velocycle


Page web (HTML + JavaScript, sans framework) qui guide une séance de vélo stationnaire,
téléphone en paysage sur le guidon.

## Fichiers
- `index.html` : les écrans (accueil, entraînement, fin)
- `style.css` : mise en page paysage, gros chiffres
- `moteur.js` : moteur commun, indépendant de l'appareil (bips, voix et phrases variées, lecture des séances, écran allumé, plein écran) ; réutilisable par une autre page
- `velo.js` : module de l'appareil « vélo » (terrains, conseils de forme, tenue, animation)
- `illustrations/` : le cycliste (femme, homme) et le vélo en SVG, en pièces articulées avec leurs pivots
- `pieces.js` : ces illustrations converties pour l'animation ; généré par `python3 outils/svg_vers_js.py`, à relancer après chaque modification d'un SVG
- `cardio.js` : ceinture cardio Bluetooth (service standard « Heart Rate ») : pouls affiché, témoin de connexion, reconnexion
- `energie.js` : les mots d'énergie de la coach (« Allez, allez ! », « Lâche pas ! », « Malade ! »…), par moment : départ, sprint, dernier, bravo, tiens bon, récup, fin
- `voix/` : ces mots enregistrés en MP3 et leur liste `voix/manifeste.js` ; générés par `outils/generer_voix.py` (voir plus bas)
- `gabarits.js` : 40/20, Tabata, séances types « N × (effort / récup) », Personnaliser, Cardio et « Surprends-moi »
- `app.js` : déroulement de la séance, pause, accueil et réglages

## Essayer
La page doit être servie en HTTP(S) :
```
python3 -m http.server 8000      # puis http://localhost:8000
```
Sur le téléphone, il faut HTTPS (écran toujours allumé, plus tard Bluetooth) : GitHub Pages.

Astuce de test : `?x=20` fait défiler la séance 20 fois plus vite ; `?pouls=sim` simule une ceinture cardio.

À chaque version, changer le numéro `?v=…` des fichiers CSS et JS dans `index.html` : sinon le navigateur peut garder les anciens fichiers en cache (environ 10 min sur GitHub Pages).

## Voix enregistrées (edge-tts)
Les mots d'énergie peuvent être dits par des voix neuronales enregistrées (Sylvie et Antoine, français du Canada), plus vivantes que la voix du téléphone. Les consignes (résistance, cadence) restent dites par la voix du téléphone, juste après le mot enregistré. À lancer sur un ordinateur relié à Internet :
```
python3 -m pip install edge-tts      # avec le même Python que la ligne suivante
python3 outils/generer_voix.py              # les deux voix ; --voix sylvie pour une seule
```
Le script crée les MP3 manquants dans `voix/` et réécrit `voix/manifeste.js`. Ensuite : changer le `?v=…` dans `index.html`, puis pousser `voix/`. Après une modification de `energie.js`, le relancer : seuls les nouveaux textes sont créés et les fichiers devenus inutiles sont supprimés.
Au chargement, l'appli prépare chaque enregistrement : silence d'edge-tts coupé, voix plus claire sur un haut-parleur de téléphone, et toutes les voix mises au même volume, fort. Sans enregistrements, la voix du téléphone dit les mêmes mots. À l'accueil, le choix **Encouragements** (mélange des voix, une seule voix ou voix du téléphone) apparaît dès qu'il y a des enregistrements.

## Pendant la séance
- **Appui long** (une demi-seconde) sur l'écran : pause. Aussi : geste retour, appel, verrouillage.
- Pause silencieuse. **Reprendre** : immédiat après moins de 30 s de pause ; sinon décompte 3-2-1 en bips et rappel de l'étape.
- Menu pause : **Reprendre**, ou **Quitter** (maintenir le bouton une seconde) qui affiche l'écran de fin.
- Phrases variées : un mot d'énergie, la phrase et parfois un encouragement sont tirés au hasard et combinés ; les phrases récentes ne reviennent pas tout de suite, même d'une séance à l'autre. Sifflet au départ d'un sprint, cloche à la fin de la séance.
- La coach annonce l'étape suivante **avant** le changement (bandeau « Ensuite : … ») ; au changement, un mot ou un bip.
  Dans un bloc répété, elle ne parle qu'au début, à la dernière répétition et à la fin ; les bips, toujours.
- Le décompte de l'étape est le temps principal ; le temps total est discret, en bas à droite, en minutes arrondies (« reste 18 min »).
- Colonne de droite regroupée par blocs : le bloc en cours en couleur, les autres en gris (✓ pour les blocs faits), points pour les répétitions.
- La prise des mains est au choix du cycliste : seule la position (assis ou debout) est indiquée.

## Format d'une séance
```json
{
  "nom": "Mixte 25 min",
  "type": "hiit",                // ou "cardio" (voix plus douce)
  "segments": [
    { "nom": "Échauffement", "duree": 180, "terrain": "plat", "effort": 3,
      "cadence": [80, 90], "resistance": 3, "position": "assis", "zone": 1,
      "message": "Texte dit et affiché par la coach" },
    { "repeter": 4, "segments": [ { ... }, { ... } ] }
  ]
}
```
- `terrain` : plat, faux-plat, montee, montee-raide, descente (pente de la route)
- `effort` 1-10 : couleur (≤2 bleu, 3-5 vert, 6-8 orange, 9-10 rouge, posture sprint)
- `resistance` 1-10 : résistance relative, la même consigne pour tous les vélos (si absente, déduite du terrain)
- `position` : assis ou debout (un ancien champ `mains` est ignoré)
- `repeter` : bloc répété, affiché « Effort 1/4 », « Effort 2/4 »…

## Accueil
- Onglet **Intervalles** :
  - 40/20 (10 à 45 min) et Tabata (5 à 30 min) ;
  - huit séances types à durée fixe, « 10 × (1 min / 3 min) », etc. : effort en rouge, récupération en bleu ;
  - **Personnaliser** : répétitions, durée et niveau de l'effort et de la récupération, mémorisés.
- Onglet **Cardio** : 30, 45, 60 ou 90 min « à ton rythme », sans consigne d'effort ni de cadence.
- Niveaux d'intensité : Facile (effort 1-4), Soutenu (5-6), Difficile (7-8), Max (9-10).
- Séances types : efforts de 1 min en alternance assis / debout ; de 3 à 5 min, la dernière minute debout ; sprints de 30 s assis.
- **Échauffement** 10 min ou 0, **retour au calme** 5 min ou 0, pour toutes les séances. La durée choisie est celle du corps de la séance ; le total est affiché.
- **🎲 Surprends-moi** (dans la liste des séances, ou le bouton du même nom) en 10 à 60 min, échauffement et retour au calme compris (« Durée totale ») ; le bouton devient « 🎲 Une autre » pour tirer une autre séance : un intervalle au hasard (jamais le cardio) ; les séances types gardent leur forme, avec au moins 3 répétitions.
- **Sans voix (bips seulement)** et **Programme masqué** (pas de liste des étapes : la scène prend la place).
- Silhouette homme (maillot) ou femme (camisole, queue de cheval, couleur des cheveux), tenue (9 palettes) et teint, mémorisés ; le haut prend la couleur de l'intensité. Casque aérodynamique.
- Conçue pour Chrome sur Android : un avertissement s'affiche une fois sur les autres appareils.

Une autre séance peut être chargée depuis l'accueil (« Charger une séance (JSON) »), elle est mémorisée.
