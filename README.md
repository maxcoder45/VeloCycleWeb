# VeloCycleWeb
**Cardio Coach Intérieur** (anciennement « Vélo coach »)


Page web (HTML + JavaScript, sans framework) qui guide une séance d'entraînement à l'intérieur,
téléphone en paysage sur l'appareil. L'appareil se choisit à l'accueil : **vélo** stationnaire, **elliptique** (V3.1)
ou **tapis de course** (V3.2).

## Course sur tapis (V3.2)
- Deux consignes seulement : **Course** ou **Récup** (marche rapide ou footing léger), en gros à la place de la résistance. Ni allure, ni vitesse, ni pente : chacun·e règle son tapis.
- L'échauffement (footing léger) et le retour au calme gardent leur nom ; couleurs : vert à l'échauffement, bleu en récup, orange ou rouge en course.
- Le tapis met 5 à 15 s à changer de vitesse : l'étape suivante est annoncée **15 s avant** (10 s au vélo), une course dure au moins 30 s, et le **Tabata** est remplacé par le **30/30**.
- Personnaliser : répétitions et durées seulement (sans les niveaux).
- Au départ, l'annonceur rappelle de brancher la **pince d'arrêt d'urgence**.
- Partenaire provisoire : il court sur la route, toujours en course lente (seule la couleur du maillot change ; un peu plus de rebond en course), avec une casquette ; le décor défile deux fois moins vite qu'au vélo, sans lignes de vitesse.
- Pour l'essayer : `index.html?appareil=course`.

## Annonceur enregistré (V3.4)
- Deux voix au choix dans « Voix de l'annonceur » : **Thierry** (homme, Québec) et **Denise** (femme, France), voix neuronales de Microsoft ; les voix du téléphone restent offertes.
- Sans choix mémorisé, l'appli prend Thierry : utile sur les appareils sans voix française (casque Quest 3, certains téléphones).
- Les annonces changent avec la séance : l'appli les assemble à partir de **136 morceaux** enregistrés (`annonceur.js` : « Ensuite : », « Côte », « 5 fois », « 40 secondes », « Monte la résistance à 8 »…), avec de courts silences selon la ponctuation. Toutes les annonces des séances de l'appli (vélo, elliptique, course) sont couvertes.
- Un nom ou un message d'un fichier JSON qui n'est pas enregistré est dit par la voix du téléphone si elle existe ; sinon, seuls les morceaux connus sont dits (le bandeau reste à l'écran).
- Enregistrement : `python3 outils/generer_voix.py` (272 clips : 136 morceaux × 2 voix). Essai des voix candidates : `python3 outils/generer_voix.py --essai-annonceur`.

## Elliptique (V3.1)
- Mêmes séances qu'au vélo, Tabata compris ; la consigne reste la **résistance** 1-10 (pas de rampe).
- **Bras actifs** (poignées mobiles) à chaque effort, sauf un bloc d'effort sur trois en **jambes seules** (mains sur les poignées fixes).
- **À reculons** : une étape d'endurance de 2 min ou plus sur deux (hors répétitions), par exemple l'échauffement progressif.
- L'annonceur le dit (« monte la résistance à 7, bras actifs », « à reculons », « on repart vers l'avant ») ; l'écran l'affiche sous la résistance.
- Partenaire provisoire : les pièces du cycliste, debout sur les pédales, les pieds sur une ellipse, avec une casquette ; la machine est dessinée en traits. En attendant ses propres phrases (V3.3), il dit les phrases communes, celles des côtes, et du plat et des descentes qui ne parlent pas de rouler.
- Pour l'essayer sans changer le choix de l'accueil : `index.html?appareil=elliptique`.

## Fichiers
- `index.html` : les écrans (accueil, entraînement, fin)
- `style.css` : mise en page paysage, gros chiffres
- `annonceur.js` : l'annonceur enregistré (Thierry ou Denise) : la liste des morceaux à enregistrer et leur assemblage en annonces
- `moteur.js` : moteur commun, indépendant de l'appareil (bips, voix et phrases variées, lecture des séances, écran allumé, plein écran) ; réutilisable par une autre page
- `scene.js` : scène commune à tous les appareils : toile, outils de dessin des pièces, décor qui défile (plans, route, objets, spectateurs) et lignes de vitesse
- `course.js` : module de l'appareil « tapis de course » (consignes Course / Récup, coureur provisoire)
- `elliptique.js` : module de l'appareil « elliptique » (consignes bras et à reculons, machine et partenaire debout) ; il reprend les pièces du personnage de `velo.js`
- `velo.js` : module de l'appareil « vélo » (terrains, tenue, animation et dessin du cycliste sur son vélo) ; il fournit `APPAREIL`, dont `APPAREIL.dessinerPartenaire` appelé par `scene.js`
- `illustrations/` : le cycliste (femme, homme) et le vélo en SVG, en pièces articulées avec leurs pivots
- `illustrations/decor.svg` (plans du décor, objets du bord de la route) et `illustrations/effets.svg` (lignes de voix, goutte, souffle, vitesse, bidon), `illustrations/mains.svg` (mains au guidon, pouce levé) ; les bouches sont dans `homme.svg` et `femme.svg`
- `pieces.js` : ces illustrations converties pour l'animation ; généré par `python3 outils/svg_vers_js.py`, à relancer après chaque modification d'un SVG
- `cardio.js` : ceinture cardio Bluetooth (service standard « Heart Rate ») : pouls affiché, témoin de connexion, reconnexion
- `partenaire.js` : les phrases du partenaire (Antoine ou Sylvie), par moment, communes à tous les appareils : départ, avant un bloc, sprint, dernier, fin de bloc, récup…
- `partenaire-elliptique.js` et `partenaire-course.js` : les phrases propres à l'elliptique et à la course (V3.3), dont leurs moments à eux : à reculons et jambes seules ; pince d'arrêt et passages course / récup
- `partenaire-velo.js` : les phrases propres au vélo (côtes, plat et descentes, conseils de pédalage, et celles qui parlent de rouler ou de pédaler) ; ajoutées au tronc commun par `velo.js`
- `voix/` : ces phrases enregistrées en MP3, leur liste `voix/manifeste.js` et la page d'écoute `voix/ecoute.html` ; générés par `outils/generer_voix.py` (voir plus bas)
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

## Deux voix : l'annonceur et le partenaire
- **L'annonceur** (voix du téléphone, hors écran) décrit l'entraînement : l'étape suivante, sa durée et la **résistance**, les 15 dernières secondes d'un long effort, la mi-séance, la fin.
- **Le partenaire** roule à l'écran et commente, juste après l'annonceur : réactions, encouragements, conseils de forme, un peu de lui-même. Sa voix suit la silhouette : **Antoine** (homme) ou **Sylvie** (femme). Il ne nomme jamais une séance : les programmes peuvent changer sans réenregistrer.
- Le partenaire roule à sa façon : il se lève dans les côtes dures, pédale vite au sprint et plus lentement en côte. Ce n'est pas une consigne : le cycliste fait comme il veut (ni cadence ni position imposées).
- Le partenaire est **vivant** : son corps suit l'effort (bassin qui roule, coudes qui plient au coup de pédale, souffle plus court) et la fatigue, qui monte pendant les efforts et redescend en récupération (dos un peu rond, tête plus basse). Quand il parle, il hoche la tête au rythme de sa voix, avec des lignes de voix façon bande dessinée. Gouttes de sueur quand ça pousse fort, petites bouffées de souffle en récupération, lignes de vitesse au sprint. Le vélo monte et descend doucement sur la route, comme sur un vrai parcours. En danseuse, le vélo se balance sous lui à chaque coup de pédale, les mains suivent le guidon.
- Illustrations (V2.10) : le partenaire **articule** quand il parle (bouche fermée, mi-ouverte ou ouverte selon sa voix), fait « o » quand il souffle et serre les dents en plein effort. Le **décor** défile en plans (montagnes, collines, campagne, herbe du premier plan), avec des objets au bord de la route : arbres, sapins, poteaux, maisons, un **panneau de côte** avant chaque montée et des **spectateurs** dans les 40 dernières secondes. Un bidon est posé sur le cadre. Depuis la V2.11, les **mains** sont des pièces à part qui entourent le guidon (dessus, cocottes ou bas du cintre selon la prise), le partenaire a une petite **oreille**, et à la fin d'un bloc il lâche souvent le guidon une seconde pour un **pouce levé**. Depuis la V2.12, les mains ont une taille naturelle et posent les doigts autour du guidon ou devant le **levier de frein**, et la **transmission** est visible : le plateau tourne avec les manivelles, le pignon avec la roue, et la chaîne défile. Depuis la V2.13, le **guidon** est redessiné en deux couches (cintre et arrière de la cocotte, puis corps de la cocotte et levier) . Depuis la V2.13.2, la main est un **gant simple**, sans doigts, dans le prolongement de l’avant-bras (poignet droit), le poing posé sur la prise.
- Case **Partenaire qui commente** à l'accueil. Ce qu'il dit s'affiche aussi dans le bandeau. À la fin, le nombre de commentaires joués (enregistrés, ou avec la voix du téléphone).

## Voix enregistrées du partenaire (edge-tts)
Depuis la V3.3, 80 phrases nouvelles (45 pour la course, 35 pour l'elliptique) attendent leur enregistrement : tant que leurs MP3 n'existent pas, le partenaire les dit avec la voix du téléphone.
Les phrases de `partenaire.js` et des fichiers de chaque appareil (`partenaire-velo.js`, `partenaire-elliptique.js`, `partenaire-course.js`) sont enregistrées avec les voix neuronales de Microsoft (Antoine et Sylvie, français du Canada). À lancer sur un ordinateur relié à Internet :
```
python3 -m pip install edge-tts      # une seule fois, avec le même Python que la ligne suivante
winget install ffmpeg                # une seule fois (Mac : brew install ffmpeg)
python3 outils/generer_voix.py       # essai d'écoute, confirmation, puis tout le reste
```
- **Essai d'écoute** : le script enregistre d'abord 8 phrases par voix et les ouvre dans le navigateur, puis demande « Ça te convient ? (o/n) » avant les quelque 400 autres.
- Chaque phrase est **nettoyée** avec ffmpeg : silence coupé, basses inutiles retirées, compression douce de la voix, même volume pour toutes (−16 LUFS), limiteur contre la saturation. L'appli les joue telles quelles.
- Le script écrit `voix/manifeste.js`, la page d'écoute `voix/ecoute.html` (toutes les phrases, Antoine et Sylvie côte à côte) et change lui-même le `?v=` du manifeste dans `index.html`. Il reste à pousser `voix/` et `index.html`.
- `--refaire CF17` refait une phrase (par son code ou son texte) ; `--tout` refait tout ; `--voix sylvie` une seule voix.
- Après une modification d'un de ces fichiers, le relancer : seules les phrases nouvelles ou modifiées sont enregistrées, les fichiers inutiles sont supprimés.
- Sans enregistrements, le partenaire parle avec la voix du téléphone.

## Pendant la séance
- **Appui long** (une demi-seconde) sur l'écran : pause. Aussi : geste retour, appel, verrouillage.
- Pause silencieuse. **Reprendre** : immédiat après moins de 30 s de pause ; sinon décompte 3-2-1 en bips et rappel de l'étape.
- Menu pause : **Reprendre**, ou **Quitter** (maintenir le bouton une seconde) qui affiche l'écran de fin.
- À l'écran : le temps de l'étape, la **résistance** en gros, le relief (le décor du partenaire), la couleur de l'intensité.
- L'annonceur annonce l'étape suivante **avant** le changement (bandeau « Ensuite : … ») ; au changement, un bip et souvent un mot du partenaire. Dans un bloc répété, le partenaire marque la moitié, l'avant-dernier et le dernier ; les bips, toujours.
- Phrases tirées au hasard : les phrases récentes ne reviennent pas tout de suite, même d'une séance à l'autre. Sifflet au départ d'un sprint, cloche à la fin de la séance.
- Le décompte de l'étape est le temps principal ; le temps total est discret, en bas à droite, en minutes arrondies (« reste 18 min »).
- Colonne de droite regroupée par blocs : le bloc en cours en couleur, les autres en gris (✓ pour les blocs faits), points pour les répétitions.

## Format d'une séance
```json
{
  "nom": "Mixte 25 min",
  "type": "hiit",                // ou "cardio" (voix plus douce)
  "segments": [
    { "nom": "Échauffement", "duree": 180, "terrain": "plat", "effort": 3,
      "resistance": 3, "zone": 1,
      "message": "Texte dit par l'annonceur et affiché" },
    { "repeter": 4, "segments": [ { ... }, { ... } ] }
  ]
}
```
- `terrain` : plat, faux-plat, montee, montee-raide, descente : le relief du partenaire (il se lève dans les côtes dures)
- `effort` 1-10 : couleur (≤2 bleu, 3-5 vert, 6-8 orange, 9-10 rouge) et allure du partenaire
- `resistance` 1-10 : résistance relative, la même consigne pour tous les vélos (si absente, déduite du terrain)
- `cadence`, `position` et `mains` (anciennes versions) sont ignorés : le cycliste choisit
- `repeter` : bloc répété, affiché « Effort 1/4 », « Effort 2/4 »…
- `appareil` (facultatif, au niveau de la séance) : `velo`, `elliptique` ou `course` ; une séance sans ce champ se joue sur tous les appareils
- `bras` (elliptique) : `actifs` ou `jambes` ; `sens` (elliptique) : `avant` ou `arriere` ; s'ils sont absents, l'appli choisit ; le vélo les ignore

## Accueil
- En haut : le choix de l'**appareil** (Vélo, Elliptique, Course), retenu sur le téléphone.
- Onglet **Intervalles** :
  - 40/20 (10 à 45 min) et Tabata (5 à 30 min) ;
  - huit séances types à durée fixe, « 10 × (1 min / 3 min) », etc. : effort en rouge, récupération en bleu ;
  - **Personnaliser** : répétitions, durée et niveau de l'effort et de la récupération, mémorisés.
- Onglet **Cardio** : 30, 45, 60 ou 90 min « à ton rythme », sans consigne d'effort ni de résistance.
- Niveaux d'intensité : Facile (effort 1-4), Soutenu (5-6), Difficile (7-8), Max (9-10).
- **Échauffement** 10 min ou 0, **retour au calme** 5 min ou 0, pour toutes les séances. La durée choisie est celle du corps de la séance ; le total est affiché.
- **🎲 Surprends-moi** (dans la liste des séances, ou le bouton du même nom) en 10 à 60 min, échauffement et retour au calme compris (« Durée totale ») ; le bouton devient « 🎲 Une autre » pour tirer une autre séance : un intervalle au hasard (jamais le cardio) ; les séances types gardent leur forme, avec au moins 3 répétitions.
- **Sans voix (bips seulement)** et **Programme masqué** (pas de liste des étapes : la scène prend la place).
- Silhouette homme (maillot) ou femme (camisole, queue de cheval, couleur des cheveux), tenue (9 palettes) et teint, mémorisés ; le haut prend la couleur de l'intensité. Casque aérodynamique.
- Conçue pour Chrome sur Android : un avertissement s'affiche une fois sur les autres appareils.

Une autre séance peut être chargée depuis l'accueil (« Charger une séance (JSON) »), elle est mémorisée.
