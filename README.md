# VeloCycleWeb
Page Web Coach velocycle


Page web (HTML + JavaScript, sans framework) qui guide une séance de vélo stationnaire,
téléphone en paysage sur le guidon.

## Fichiers
- `index.html` : les écrans (accueil, entraînement, fin)
- `style.css` : mise en page paysage, gros chiffres
- `moteur.js` : moteur commun, indépendant de l'appareil (bips, voix et phrases variées, lecture des séances, écran allumé, plein écran) ; réutilisable par une autre page
- `velo.js` : module de l'appareil « vélo » (terrains, conseils de forme, tenue, animation)
- `gabarits.js` : gabarits 40/20 (ou 30/30) et Tabata, en 20, 25 ou 30 min, et variantes « Surprends-moi »
- `app.js` : déroulement de la séance, pause, accueil et réglages
- `seances/mixte-25min.json` : la séance fixe « Mixte 25 min »

## Essayer
La page doit être servie en HTTP(S) (le fichier JSON est lu par `fetch`) :
```
python3 -m http.server 8000      # puis http://localhost:8000
```
Sur le téléphone, il faut HTTPS (écran toujours allumé, plus tard Bluetooth) : GitHub Pages.

Astuce de test : `?x=20` fait défiler la séance 20 fois plus vite.

À chaque version, changer le numéro `?v=…` des fichiers CSS et JS dans `index.html` : sinon le navigateur peut garder les anciens fichiers en cache (environ 10 min sur GitHub Pages).

## Pendant la séance
- **Appui long** (une demi-seconde) sur l'écran : pause. Aussi : geste retour, appel, verrouillage.
- Pause silencieuse. **Reprendre** : immédiat après moins de 30 s de pause ; sinon décompte 3-2-1 en bips et rappel de l'étape.
- Menu pause : **Reprendre**, ou **Quitter** (maintenir le bouton une seconde) qui affiche l'écran de fin.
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
- Choix du gabarit et de la durée, aperçu du profil d'intensité, « Surprends-moi » (variante au hasard).
- **Sans voix (bips seulement)** et **Programme masqué** (pas de liste des étapes : la scène prend la place, seuls le temps de l'étape et le temps total restent).
- Silhouette homme (maillot) ou femme (camisole, queue de cheval, couleur des cheveux), tenue (9 palettes) et teint, mémorisés ; le haut prend la couleur de l'intensité. Casque aérodynamique.
- Conçue pour Chrome sur Android : un avertissement s'affiche une fois sur les autres appareils.

Une autre séance peut être chargée depuis l'accueil (« Charger une séance (JSON) »), elle est mémorisée.
