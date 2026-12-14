'use strict';
/* Scène commune à tous les appareils (Canvas 2D) : toile et outils de dessin des pièces,
   décor qui défile (ciel, plans, route, objets du bord, spectateurs) et cadrage du partenaire.
   Chaque module d'appareil (velo.js, elliptique.js) s'inscrit dans APPAREILS ; app.js choisit APPAREIL.
   Le module fournit APPAREIL.dessinerPartenaire(angle) ; SOL et l'état anim viennent de velo.js. */
const APPAREILS = {};

const scene = $('scene');
let g = scene.getContext('2d'); // contexte courant (échangé pour l'aperçu de la tenue)
let W = 0, H = 0, DPR = 1;
function redimensionner() {
  const r = scene.getBoundingClientRect();
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = r.width; H = r.height;
  scene.width = Math.max(1, Math.round(W * DPR));
  scene.height = Math.max(1, Math.round(H * DPR));
}
new ResizeObserver(redimensionner).observe(scene);

// Cinématique inverse à deux segments : renvoie l'articulation (genou, coude ou épaule).
function ik(ax, ay, bx, by, l1, l2, sens) {
  const dx = bx - ax, dy = by - ay;
  const d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01));
  const a = Math.atan2(dy, dx);
  const al = Math.acos(borner((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return [ax + l1 * Math.cos(a + sens * al), ay + l1 * Math.sin(a + sens * al)];
}
// Point à une fraction du chemin entre a et b
// Pièces illustrées (pieces.js, généré depuis illustrations/) : chaque chemin SVG devient un Path2D une seule fois.
const chemins2D = new Map();
function chemin2D(d) {
  let p = chemins2D.get(d);
  if (!p) { p = new Path2D(d); chemins2D.set(d, p); }
  return p;
}
// Assombrit une couleur (#hex ou rgb(…)) : côté éloigné du vélo.
function foncer(c, f) {
  if (f === 1) return c;
  if (c[0] === '#') return ombre(c, f);
  return rgb(c.match(/[\d.]+/g).slice(0, 3).map(Number), f);
}
// Couleurs du personnage : la tenue choisie et le maillot qui suit l'intensité ; le reste garde la couleur de la planche.
function couleurClasse(classe, maillot) {
  switch (classe) {
    case 'peau': return tenue.peau;
    case 'haut': return maillot;
    case 'cuissard': return tenue.cuissard;
    case 'cheveux': return tenue.cheveux;
    case 'casque': return tenue.casque;
    case 'gants': return tenue.gants;
    case 'chaussures': return tenue.souliers;
    default: return null;
  }
}
// Dessine une pièce : son point `ancre` (coordonnées de la planche) placé en `pos`, tournée de `angle`.
function dessinerPiece(nom, pos, angle = 0, { ancre = [0, 0], f = 1, maillot = '', echelle = 1, alpha = 1 } = {}) {
  const piece = PIECES[nom];
  if (!piece || alpha <= 0) return;
  g.save();
  g.translate(pos[0], pos[1]);
  if (angle) g.rotate(angle);
  if (echelle !== 1) g.scale(echelle, echelle);
  if (ancre[0] || ancre[1]) g.translate(-ancre[0], -ancre[1]);
  for (const forme of piece.formes) {
    const st = STYLES_PIECES[forme.c] || {};
    const p = chemin2D(forme.d);
    if (st.f) {
      // ombres et reflets : noir ou blanc semi-transparent, valables sur toutes les couleurs
      g.globalAlpha = (st.o ?? 1) * alpha;
      g.fillStyle = st.o !== undefined ? st.f : foncer(couleurClasse(forme.c, maillot) || st.f, f);
      g.fill(p);
      g.globalAlpha = 1;
    }
    if (st.s) {
      g.globalAlpha = alpha * (st.so ?? 1);
      g.strokeStyle = foncer(st.s, f);
      g.lineWidth = st.w;
      g.stroke(p);
      g.globalAlpha = 1;
    }
  }
  g.restore();
}
const pivot = (nom, cle) => PIECES[nom].pivots[cle];
const angleDe = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
// point local (x, y) d'une pièce posée en `pos` et tournée de `angle`
const versMonde = (pos, angle, [x, y]) =>
  [pos[0] + x * Math.cos(angle) - y * Math.sin(angle), pos[1] + x * Math.sin(angle) + y * Math.cos(angle)];

function trait(pts, largeur, couleur) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.lineWidth = largeur;
  g.strokeStyle = couleur;
  g.stroke();
}

// Hauteur de la route sous le vélo (px du repère du vélo) : de longues bosses douces, jamais pareilles.
const reliefRoute = (d) => 7 * Math.sin(d / 520) + 3.5 * Math.sin(d / 197 + 1.3);

// Plans du décor : [pièce, vitesse (route = 1), hauteur par rapport à l'horizon, taille]
const PLANS = [['decor-montagnes', 0.04, -26, 0.8], ['decor-collines', 0.1, -14, 0.9], ['decor-campagne', 0.3, 2, 1]];
// Taille des objets : un peu moins que nature (ils sont de l'autre côté de la route), le cycliste mesure environ 100.
const ECHELLE_OBJETS = {
  'objet-arbre': 2.3, 'objet-sapin': 2.7, 'objet-poteau': 2.6, 'objet-maison': 2.6,
  'objet-panneau-cote': 2.3, 'objet-spectateur': 2.2,
};
// Nombre pseudo-aléatoire stable entre 0 et 1 pour un nombre donné (le même caillou au même endroit)
const semis = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const OBJETS = ['objet-arbre', 'objet-arbre', 'objet-sapin', 'objet-sapin', 'objet-sapin', 'objet-poteau', 'objet-poteau', 'objet-maison'];
// Garnit le bord de la route à mesure qu'on avance, et oublie ce qui est passé.
function majObjets(gauche, droite) {
  const vie = anim.vie, d = anim.defil;
  vie.droite = droite;
  if (vie.prochainObjet < d + gauche) vie.prochainObjet = d + gauche + Math.random() * 200;
  while (vie.prochainObjet < d + droite) {
    vie.objets.push({ nom: OBJETS[Math.floor(Math.random() * OBJETS.length)], x: vie.prochainObjet });
    vie.prochainObjet += 220 + Math.random() * 420;
  }
  vie.objets = vie.objets.filter((o) => o.x - d > gauche - 120);
}
// Un objet qui arrive par la droite : panneau avant une côte, spectateurs à la fin.
function placerObjet(nom, ecart = 0) {
  const x = anim.defil + (anim.vie.droite || 300) + 20 + ecart;
  anim.vie.objets = anim.vie.objets.filter((o) => !OBJETS.includes(o.nom) || Math.abs(o.x - x) > 70); // pas d'arbre dans le panneau
  anim.vie.objets.push({ nom, x });
}
function placerSpectateurs() {
  if (anim.vie.spectateurs) return;
  anim.vie.spectateurs = true;
  for (const e of [0, 40, 95]) placerObjet('objet-spectateur', e);
}

function dessinerScene(largeur, hauteur, avecDecor = true) {
  // avec décor : écran d'entraînement ; sans décor : petit aperçu de la tenue, cadré serré
  // (un appareil plus haut que le vélo, comme l'elliptique, se dessine un peu plus petit : APPAREIL.zoom)
  const ech = (avecDecor ? Math.min(largeur / 300, hauteur / 255) : Math.min(largeur / 190, hauteur / 185)) * (APPAREIL.zoom ?? 1);
  // vélo centré (il s'étend de -75 à +95 autour du pédalier), quelle que soit la largeur de la scène
  const ox = avecDecor ? largeur / 2 - 10 * ech : largeur * 0.42, oy = hauteur * (avecDecor ? 0.66 : 0.78);
  if (avecDecor) {
    const ciel = g.createLinearGradient(0, 0, 0, hauteur);
    ciel.addColorStop(0, '#18243f');
    ciel.addColorStop(1, '#0d1322');
    g.fillStyle = ciel;
    g.fillRect(0, 0, largeur, hauteur);
    // décor en plans (illustrations) : plus un plan est loin, plus il défile lentement
    const horizon = oy + (SOL - 40) * ech; // bord lointain de la route, à plat
    for (const [nom, vit, dy, taille] of PLANS) {
      const y0 = horizon + dy * ech, e = ech * taille;
      g.save();
      g.translate(0, y0);
      g.scale(e, e);
      for (let x = -((anim.defil * vit) % 1200); x * e < largeur; x += 1200) dessinerPiece(nom, [x, 0]);
      g.restore();
    }
    g.fillStyle = STYLES_PIECES['decor-milieu'].f; // sous la campagne, jusqu'au bas : pas de trou quand la route penche
    g.fillRect(0, horizon + 20 * ech, largeur, hauteur);
  }

  g.save();
  g.translate(ox, oy);
  g.scale(ech, ech);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (avecDecor) {
    // de longues bosses : le vélo monte et descend un peu sur la route, qui penche avec lui
    const d = anim.vie.route, h = reliefRoute(d), penteBosse = (reliefRoute(d + 40) - reliefRoute(d - 40)) / 80;
    g.translate(0, -h);
    g.rotate((-anim.pose.pente * Math.PI) / 180 - penteBosse * 0.6); // la route et le vélo suivent la pente
    // route : le vélo roule dans sa voie ; bord lointain et ligne du centre derrière lui
    const fond = SOL - 30, pres = SOL + 26;
    g.fillStyle = '#1b2538';                       // accotement lointain
    g.fillRect(-3000, fond - 10, 6000, 10);
    g.fillStyle = '#262e40';                       // chaussée
    g.fillRect(-3000, fond, 6000, pres - fond);
    g.fillStyle = '#18202f';                       // bas-côté proche
    g.fillRect(-3000, pres, 6000, 160);
    g.fillStyle = 'rgba(220,226,238,.35)';         // lignes de rive
    g.fillRect(-3000, fond + 1, 6000, 1.6);
    g.fillRect(-3000, pres - 3, 6000, 2.2);
    const pas = 50, dec = anim.defil % pas;
    g.fillStyle = 'rgba(255,214,90,.6)';           // ligne du centre, pointillée
    for (let x = -700 - dec; x < 700; x += pas) g.fillRect(x, SOL - 15, 24, 2.4);
    // texture : petits éclats d'asphalte qui défilent
    const pasT = 37, decT = anim.defil % pasT;
    g.fillStyle = 'rgba(255,255,255,.06)';
    for (let x = -740 - decT, k = 0; x < 740; x += pasT, k++) {
      g.fillRect(x, SOL - 6 + ((k * 7) % 13), 2, 1.2);
      g.fillRect(x + 17, SOL + 8 + ((k * 5) % 11), 2.5, 1.2);
    }
    // objets du bord de la route (arbres, poteaux, panneau de côte, spectateurs) : sur l'accotement lointain
    const gauche = -ox / ech - 60, droite = (largeur - ox) / ech + 60;
    majObjets(gauche, droite);
    for (const o of anim.vie.objets) {
      const x = o.x - anim.defil;
      const saut = o.nom === 'objet-spectateur' ? -Math.abs(Math.sin(anim.t * 5 + o.x)) * 3 : 0;
      dessinerPiece(o.nom, [x, fond - 3 + saut], 0, { echelle: ECHELLE_OBJETS[o.nom] || 2 });
    }
    // cailloux et touffes d'herbe sur l'accotement lointain, semés au hasard (toujours les mêmes au même endroit)
    const pasC = 23, premier = Math.floor((anim.defil + gauche) / pasC);
    for (let n = premier; n * pasC - anim.defil < droite; n++) {
      const h = semis(n), x = n * pasC - anim.defil + h * 14;
      if (h < 0.4) continue;
      if (h < 0.75) { // caillou
        g.fillStyle = STYLES_PIECES['decor-clair'].f;
        g.beginPath();
        g.ellipse(x, fond - 2, 1.5 + semis(n + 0.5) * 2.5, 0.9 + semis(n + 0.7) * 1.1, 0, Math.PI, 2 * Math.PI);
        g.fill();
      } else { // touffe d'herbe
        const t = 4 + semis(n + 0.3) * 5;
        g.fillStyle = STYLES_PIECES['decor-accent'].f;
        g.beginPath();
        g.moveTo(x - 4, fond - 1); g.lineTo(x - 5, fond - 1 - t * 0.8); g.lineTo(x - 1, fond - 3);
        g.lineTo(x, fond - 1 - t); g.lineTo(x + 2, fond - 3); g.lineTo(x + 4, fond - 1 - t * 0.7); g.lineTo(x + 4, fond - 1);
        g.closePath();
        g.fill();
      }
    }
    // premier plan : herbe et cailloux du bas-côté, plus rapides que la route
    for (let x = -((anim.defil * 1.4) % 1200) - 1200; x < droite; x += 1200) dessinerPiece('decor-bas-cote', [x, pres + 34]);
    // lignes de vitesse en sprint
    if (anim.pose.sprint > 0.02) {
      for (let k = 0; k < 7; k++) {
        const y = -125 + k * 21, lg = 30 + (k % 3) * 12;
        const x = -80 - ((anim.defil * 3 + k * 97) % 230);
        dessinerPiece('effet-vitesse', [x - lg, y], 0, { echelle: lg / 40, alpha: anim.pose.sprint * 0.9 });
      }
    }
  } else {
    trait([[-90, SOL], [110, SOL]], 3, '#3a4560');
  }
  APPAREIL.dessinerPartenaire(anim.angle);
  g.restore();
}

function dessiner() {
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  dessinerScene(W, H);
}

