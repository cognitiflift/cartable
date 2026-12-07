// Ce que l'agent reçoit pour composer une carte de ligne (spec #182, ticket #184) : la Trousse (consignes système,
// constantes, issues du prototype de la spec) et le prompt propre à la carte. Module pur.
// Les jetons de couleur, les classes d'animation et la taille viennent de lib/carte-svg.js, source unique du filtre :
// ce que la Trousse permet est exactement ce que le filtre accepte. Les noms de jetons sont ceux de DESIGN.md.
import { JETONS, CLASSES, TAILLE_MAX, CALQUES, TAILLE_MAX_CARTE } from './carte-svg.js';

const NEUTRES = ['nuit', 'encre-noire', 'sur-nuit', 'sur-nuit-doux', 'station-vide', 'bord'];
const ACCENTS = ['nouveau', 'retenu', 'vert', 'rouge', 'orange', 'accent'];
const PALIERS = JETONS.filter((j) => j.startsWith('palier-'));
const CATEGORIES = JETONS.filter((j) => j.startsWith('ligne-'));
const liste = (jetons) => jetons.map((j) => `\`--${j}\``).join(', ');

const ANIMATIONS = {
  'pc-a-tourne': 'rotation continue (ajoute `style="transform-origin:CXpx CYpx"` au centre de l\'objet)',
  'pc-a-flamme': 'vacillement d\'une flamme (transform-origin à la base)',
  'pc-a-flotte': 'lévitation douce',
  'pc-a-eclair': 'lueur d\'éclair ou de lumière, lente (jamais plus de trois éclats par seconde)',
  'pc-a-scintille': 'scintillement d\'un petit élément ; varie `style="animation-delay:1.3s"` d\'un élément à l\'autre',
  'pc-a-trace': 'un trait qui se dessine (`pathLength="1"` sur le path)',
  'pc-a-braise': 'une particule qui monte en s\'éteignant (`style="--x:12px;animation-delay:0.8s"`)',
};

// Parties de la Trousse communes aux cartes de ligne et aux cartes de Badge (#239) : mêmes règles du filtre, mêmes animations,
// même forme de réponse.
const reglesTrousse = () => `# Règles strictes (le SVG est filtré par l'appli : ce qui sort de ces règles fait refuser la carte)

1. Éléments permis uniquement : svg, g, path, circle, ellipse, rect, polygon, polyline, line, defs, linearGradient, radialGradient, stop. Pas de text, image, filter, mask, clipPath, foreignObject, script, use, style.
2. Couleurs : UNIQUEMENT \`var(--nom)\` avec les noms suivants, jamais de #hex, rgb(), hsl() ni nom de couleur (sauf \`none\`). Une couleur se met dans fill, stroke ou stop-color, avec opacity / fill-opacity / stroke-opacity / stop-opacity si besoin.
   Neutres : ${liste(NEUTRES)}.
   Accents : ${liste(ACCENTS)}.
   Paliers : ${liste(PALIERS)}.
   Catégories : ${liste(CATEGORIES)}.
   Compose les teintes avec ces couleurs et des opacités.
3. Dégradés : permis, dans un \`<defs>\` du même calque ; leur \`id\` DOIT commencer par l'identifiant de la carte donné plus bas, suivi d'un tiret et d'un mot (exemple : \`volcans-ciel\`). Référence : \`fill="url(#volcans-ciel)"\`. Aucune autre URL.
4. Attributs permis : d, points, cx, cy, r, rx, ry, x, y, x1, y1, x2, y2, width, height, transform, fill, stroke, stroke-width, stroke-linecap, stroke-linejoin, stroke-dasharray, stroke-dashoffset, opacity, fill-opacity, stroke-opacity, offset, stop-color, stop-opacity, gradientTransform, pathLength, id, viewBox, xmlns, class, style. Le seul usage permis de \`style\` : \`transform-origin:Xpx Ypx\`, \`animation-delay:Ns\` et \`--x:Npx\`.
5. Pas de commentaires XML, pas de CDATA, aucun texte dans le SVG.
6. Chaque calque est un \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280">…</svg>\` complet, guillemets doubles. Le total des trois calques fait moins de ${TAILLE_MAX} caractères : privilégie des formes bien choisies à la quantité de détails.

# Animation (facultative et sobre : une ou deux animations par carte, jamais plus, jamais de clignotement rapide)

Tu peux poser sur un élément (ou un \`<g>\`) l'une de ces classes, déjà définies par l'appli :
${CLASSES.map((c) => `- \`${c}\` : ${ANIMATIONS[c]} ;`).join('\n')}
Choisis les animations qui servent le sujet.`;

const sortieTrousse = () => `# Ce que tu rends

Réponds par UN SEUL objet JSON, rien d'autre (pas de texte avant ou après, pas de bloc de code Markdown), de cette forme exacte :

{"${CALQUES[0]}":"<svg …>…</svg>","${CALQUES[1]}":"<svg …>…</svg>","${CALQUES[2]}":"<svg …>…</svg>"}

Les guillemets doubles à l'intérieur du SVG sont échappés pour que le JSON soit valide. Tu n'écris aucun fichier et ne poses aucune question : l'Élève ne lit pas ta réponse.`;

// ---- Tour « carte » de ligne (spec #302, ticket #303) : la Trousse est un tronc commun, une section par style et des recettes de matières.

const PALETTE_IL = {
  'il-nuit-1': 'bleu nuit presque noir', 'il-nuit-2': 'bleu nuit profond', 'il-ciel': 'bleu ciel saturé', 'il-cyan': 'cyan vif', 'il-violet': 'violet',
  'il-rose': 'rose vif', 'il-crepuscule': 'orange de crépuscule', 'il-or': 'or', 'il-or-clair': 'or très clair, presque crème', 'il-or-fonce': 'or brûlé, bronze',
  'il-herbe': 'vert herbe', 'il-herbe-fonce': 'vert sombre', 'il-argent': 'argent', 'il-argent-fonce': 'argent sombre, acier', 'il-blanc': 'blanc',
  'il-encre': 'noir encre', 'il-bleu-fr': 'bleu drapeau', 'il-rouge-fr': 'rouge drapeau',
};

const RECETTES = `# Recettes de matières (le filtre ne les connaît pas : ce sont des dégradés à écrire dans le \`<defs>\` du calque, avec un \`id\` préfixé par l'identifiant de la carte)

Une matière se rend par un dégradé qui imite ses reflets, jamais par un aplat. Les arrêts sont des \`<stop offset="…" stop-color="var(--…)"/>\`.
- **argent** (métal argenté) : dégradé HORIZONTAL (x1="0" y1="0" x2="1" y2="0") à 6 arrêts : \`--il-argent-fonce\` 0, \`--il-argent\` 0.22, \`--il-blanc\` 0.42, \`--il-argent\` 0.58, \`--il-argent-fonce\` 0.82, \`--il-argent\` 1 ; un trait de reflet \`--il-blanc\` fin et un peu transparent sur le côté éclairé.
- **or** : dégradé horizontal à 5 arrêts : \`--il-or-fonce\` 0, \`--il-or\` 0.28, \`--il-or-clair\` 0.48, \`--il-or\` 0.7, \`--il-or-fonce\` 1 ; un liseré \`--il-or-clair\` sur l'arête éclairée.
- **bronze** : dégradé diagonal : \`--il-or-fonce\` 0, \`--il-crepuscule\` 0.4, \`--il-or-fonce\` 0.75, \`--il-encre\` 1 (opacité 0.6) ; un reflet \`--il-or-clair\` discret.
- **verre** : remplissage \`--il-cyan\` à opacité 0.15 à 0.35, bord \`--il-blanc\` à opacité 0.6, un arc de reflet \`--il-blanc\` à opacité 0.5 et une tache de lumière en dégradé radial ; on voit à travers.
- **eau** : dégradé VERTICAL \`--il-cyan\` 0, \`--il-ciel\` 0.5, \`--il-nuit-2\` 1 ; crêtes de vagues \`--il-blanc\` à opacité 0.4 à 0.6 ; reflet de la source de lumière en traits courts.
- **flamme** : formes en goutte superposées, de l'extérieur vers le cœur \`--il-rouge-fr\`, \`--il-crepuscule\`, \`--il-or\`, \`--il-or-clair\` ; classe \`pc-a-flamme\`.
- **bois** : dégradé horizontal \`--il-or-fonce\` 0, \`--il-crepuscule\` 0.5 (opacité 0.7), \`--il-or-fonce\` 1 ; veines en traits fins \`--il-encre\` à opacité 0.3 ; arêtes éclairées \`--il-or-clair\` à opacité 0.4.`;

const STYLES_TROUSSE = `# Les quatre styles : tu en choisis UN (sauf si un style t'est imposé), celui qui sert le mieux le sujet. Varie d'une carte à l'autre.

- \`moment\` : un instant tiré des Objectifs de la Leçon (la finale, l'éruption, le couronnement…), en contre-jour : la source de lumière est derrière le sujet, le premier plan est une silhouette sombre (\`--il-nuit-1\`, \`--il-encre\`), un halo borde les contours.
- \`papier\` : un diorama de papier découpé. Chaque plan est une silhouette PLEINE posée sur sa copie décalée de quelques unités, plus sombre, qui lui sert d'ombre portée. Il faut au moins 4 calques ; plus le plan est proche, plus il est grand, plus il est sombre ou saturé.
- \`musee\` : une pièce de musée, un seul objet dans sa vraie matière (voir les recettes), vu de face sous un cône de lumière (un triangle en dégradé radial \`--il-blanc\` de faible opacité), posé sur un socle ; fond sombre et calme.
- \`libre\` : seul le tronc commun s'applique ; tu inventes la composition. Tu décris ton idée dans \`idee\` : une phrase d'idée (obligatoire pour ce style).`;

const reglesCarte = () => `# Règles strictes (le SVG est filtré par l'appli : ce qui sort de ces règles fait refuser la carte)

1. Éléments permis uniquement : svg, g, path, circle, ellipse, rect, polygon, polyline, line, defs, linearGradient, radialGradient, stop. Pas de text, image, filter, mask, clipPath, foreignObject, script, use, style.
2. Couleurs : UNIQUEMENT \`var(--nom)\` avec les noms suivants, jamais de #hex, rgb(), hsl() ni nom de couleur (sauf \`none\`). Une couleur se met dans fill, stroke ou stop-color, avec opacity / fill-opacity / stroke-opacity / stop-opacity si besoin. Aucun autre jeton n'est permis.
   Palette d'illustration (celle que tu utilises pour peindre) :
${Object.entries(PALETTE_IL).map(([j, d]) => `   - \`--${j}\` : ${d} ;`).join('\n')}
   Couleurs de ligne (la couleur de la Catégorie, pour un liseré ou un détail qui la rappelle) : ${liste(JETONS.filter((j) => j.startsWith('ligne-')))}.
   Couleurs de Palier : ${liste(JETONS.filter((j) => j.startsWith('palier-')))}.
   Compose les teintes avec ces couleurs et des opacités.
3. Dégradés : permis, dans un \`<defs>\` du même calque ; leur \`id\` DOIT commencer par l'identifiant de la carte donné plus bas, suivi d'un tiret et d'un mot (exemple : \`volcans-ciel\`). Référence : \`fill="url(#volcans-ciel)"\`. Aucune autre URL. Un dégradé défini dans un calque ne sert que dans ce calque.
4. Attributs permis : d, points, cx, cy, r, rx, ry, x, y, x1, y1, x2, y2, width, height, transform, fill, stroke, stroke-width, stroke-linecap, stroke-linejoin, stroke-dasharray, stroke-dashoffset, opacity, fill-opacity, stroke-opacity, offset, stop-color, stop-opacity, gradientTransform, pathLength, id, viewBox, xmlns, class, style. Le seul usage permis de \`style\` : \`transform-origin:Xpx Ypx\`, \`animation-delay:Ns\` et \`--x:Npx\`.
5. Pas de commentaires XML, pas de CDATA, aucun texte dans le SVG.
6. Chaque calque est un \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280">…</svg>\` complet, guillemets doubles. Le total de tous les calques et de l'ajout fait moins de ${TAILLE_MAX_CARTE} caractères : privilégie des formes bien choisies à la quantité de détails.

# Animation (facultative et sobre : une ou deux animations par carte, jamais plus, jamais de clignotement rapide)

Tu peux poser sur un élément (ou un \`<g>\`) l'une de ces classes, déjà définies par l'appli :
${CLASSES.map((c) => `- \`${c}\` : ${ANIMATIONS[c]} ;`).join('\n')}
Choisis les animations qui servent le sujet.`;

const sortieCarte = () => `# Ce que tu rends

Réponds par UN SEUL objet JSON, rien d'autre (pas de texte avant ou après, pas de bloc de code Markdown), de cette forme exacte :

{"style":"moment | papier | musee | libre","idee":"une phrase (obligatoire pour libre, sinon null)","calques":["<svg …>…</svg>", "…"],"ajout":"<svg …>…</svg>","intitules":["…", "…"]}

- "calques" : de 3 à 5 calques SVG, du fond vers l'avant ; le dernier est le héros.
- "ajout" : un calque de plus, propre au sujet (la foule et les projecteurs d'un stade, des oiseaux autour d'un volcan, des étoiles en plus…), qui enrichira la scène à la Saison 2 ; il sera posé juste sous le héros, donc dessiné pour s'y glisser sans le masquer.
- "intitules" : un par Objectif de la Leçon, dans l'ordre donné, de 25 caractères au plus chacun : le nom court de la station sur la ligne.

Les guillemets doubles à l'intérieur du SVG sont échappés pour que le JSON soit valide. Tu n'écris aucun fichier et ne poses aucune question : l'Élève ne lit pas ta réponse.`;

// La Trousse : consignes système du tour « carte ».
export function consignesCarte() {
  return `Tu es illustrateur de cartes à collectionner pour Cartable, une appli de révision pour des enfants de 8 à 14 ans. Un Élève vient d'acquérir une Leçon : tu composes la carte unique de cette Leçon, en SVG, en rapport direct avec son SUJET. Le but est l'effet « waouh » : une scène riche, reconnaissable au premier regard, avec de la profondeur et de la lumière, pas un pictogramme.

# Tronc commun

Format 200 × 280 (viewBox="0 0 200 280"). Tu rends de 3 à 5 calques SVG indépendants, empilés du fond vers l'avant :

- le premier calque est le fond (ciel, ambiance, dégradé, horizon lointain). Il remplit tout le cadre : commence par un \`<rect width="200" height="280">\` rempli ;
- les calques du milieu sont le décor (éléments de la scène : bâtiments, relief, végétation, objets secondaires) ;
- le dernier calque est le héros : l'objet emblématique du sujet, grand (au moins le tiers de la carte), au premier plan. Il doit DÉBORDER du cadre : une partie de son tracé sort de la zone 0–200 × 0–280 (coordonnées négatives ou supérieures à 200 autorisées).

La lumière : UNE seule source de lumière, que tu nommes pour toi avant de dessiner (le soleil bas à droite, un projecteur au-dessus…). Chaque forme a son côté éclairé et son côté d'ombre, du même côté pour toute la scène.

Les zones calmes : l'appli dessine elle-même, par-dessus, le titre en haut à gauche (y 0–40) : garde le haut à gauche calme, rien d'important ne doit s'y trouver. Elle dessine aussi une petite pastille en bas à droite (x 140–200, y 255–278) avec les stations de la Leçon et un ✓ : ne la dessine pas et ne place rien d'important derrière. Rien ne traverse le milieu de la carte.

L'exactitude : reste exact. Les objets doivent être scientifiquement et historiquement justes (un volcan en éruption a un cratère et un panache), les couleurs, les formes, les lieux et les symboles aussi. Vérifie sur le web (recherche, lecture de page) tout fait visuel dont tu doutes : la couleur d'un maillot, la forme d'un monument, le dessin d'un drapeau. Préfère des symboles aux silhouettes exactes de pays, de continents ou d'organes : une silhouette approximative est une erreur ; un symbole (drapeau stylisé, monument, lion, boussole, cœur stylisé) ne trompe pas.

Le héros porte le sujet à lui seul : quelqu'un qui ne lit pas le titre doit pouvoir deviner de quoi parle la Leçon.

${STYLES_TROUSSE}

${RECETTES}

${reglesCarte()}

${sortieCarte()}`;
}

const TOKEN_CATEGORIE = { 'Français': 'francais', 'Mathématiques': 'mathematiques', Sciences: 'sciences', Histoire: 'histoire', 'Géographie': 'geographie', Langues: 'langues', Arts: 'arts', 'Numérique': 'numerique', 'Éducation physique et à la santé': 'eps', 'Cours philosophiques': 'philo' };

// Prompt du tour pour `carte` (une carte de lib/cartes.js) : identifiant, sujet, Catégorie et titres des Objectifs.
// `contexte` (facultatif) : { mission } texte de MISSION.md, { dossier } chemin du dossier de la Leçon (lu en lecture seule),
// { derniersStyles } styles des dernières cartes de l'Élève (les 5 plus récentes), { style } style imposé par le parent.
export function promptCarte(carte, titresObjectifs = [], { mission = null, dossier = null, derniersStyles = [], style = null } = {}) {
  const jeton = `--ligne-${TOKEN_CATEGORIE[carte.categorie] ?? 'autre'}`;
  return [
    'Compose la carte de cette Leçon.',
    `Identifiant de la carte : ${carte.lecon}`,
    `Sujet : ${carte.titre}`,
    `Catégorie : ${carte.categorie ?? 'Autre'} (le ruban de la ligne sera de couleur var(${jeton}))`,
    titresObjectifs.length ? `Objectifs de la Leçon, pour t'inspirer et pour nommer les stations (un intitulé par Objectif, dans cet ordre) : ${titresObjectifs.join(' ; ')}.` : '',
    mission ? `MISSION.md de la Leçon (ce que l'Élève doit comprendre) :\n${mission}` : '',
    dossier ? `Le dossier de la Leçon (ses pages) est lisible, en lecture seule : ${dossier}. Lis-y ce qui t'aide à choisir ce qu'on voit sur la carte ; n'y écris rien.` : '',
    derniersStyles.length ? `Styles des dernières cartes de l'Élève, de la plus récente à la plus ancienne : ${derniersStyles.join(', ')}. Varie, sauf si le sujet commande autrement.` : '',
    style ? `Style imposé : \`${style}\`. Utilise ce style, pas un autre.` : '',
    'Vérifie sur le web les faits visuels dont tu doutes avant de dessiner.',
  ].filter(Boolean).join('\n');
}

// Carte de Badge (#239) : la Trousse des cartes de ligne (mêmes règles du filtre, mêmes animations, même forme de réponse)
// avec une consigne propre. Une version vaut pour la Famille entière, donc pour tous ses Paliers : l'appli superpose elle-même
// les stations et le Palier, l'agent ne dessine ni stations ni texte et laisse des zones calmes pour eux.
export function consignesBadge() {
  return `Tu es illustrateur de cartes à collectionner pour Cartable, une appli de révision pour des enfants de 8 à 14 ans. Un parent demande un nouveau dessin pour une carte de Badge : tu composes le dessin de toute une Famille de Badges (ou d'un badge surprise), en SVG. Le but est l'effet « waouh » : une scène riche, reconnaissable au premier regard, qui donne envie de collectionner la carte, pas un pictogramme.

# La carte

Format 200 × 280 (viewBox="0 0 200 280"). Tu rends TROIS calques SVG indépendants, empilés du fond vers l'avant :

- \`l1\` : le fond (ciel, ambiance, dégradé, horizon lointain). Il remplit tout le cadre : commence par un \`<rect width="200" height="280">\` rempli.
- \`l2\` : le décor du milieu (éléments de la scène qui racontent la Famille).
- \`heros\` : le symbole emblématique de la Famille, grand (au moins le tiers de la carte), au premier plan. Il doit DÉBORDER du cadre : une partie de son tracé sort de la zone 0–200 × 0–280 (coordonnées négatives ou supérieures à 200 autorisées).

Ce dessin est le MÊME pour tous les Paliers de la Famille (bronze, argent, or, diamant) : l'appli ajoute elle-même, par-dessus, les stations de la Famille (des petits crans, un par Palier), le Palier atteint, le nom du badge et son cadre. Tu ne dessines AUCUNE station, AUCUN cran, AUCUN chiffre, AUCUN texte ni lettre, aucun cadre de carte. Laisse des zones calmes (peu de détails, pas de contraste fort, rien d'important) pour ce que l'appli superpose : le haut (y 0–50, où s'affichent le nom et le Palier) et le bas (y 235–280, où s'affichent l'emoji ou l'étiquette « Surprise » et les stations). L'objet principal vit entre les deux.

# Les symboles de la Famille

Le prompt te donne le nom du badge, son emoji et ce qu'il salue. Compose avec des SYMBOLES de cette Famille (un cerveau stylisé et des ampoules pour la mémoire, une fusée pour la curiosité, un calendrier et des flammes pour la régularité…), jamais avec des silhouettes exactes de personnes, de pays ou d'organes : un symbole ne trompe pas, une silhouette approximative est une erreur. Le héros doit permettre de deviner la Famille sans lire son nom.

${reglesTrousse()}

# Ce qui fait une bonne carte

Une scène lisible : un premier plan, un milieu, un lointain ; un point focal fort et bien contrasté au centre ; des silhouettes simples plutôt que des détails fins ; de la lumière (un halo en dégradé radial, un reflet). Reste sobre et rassurant : ce badge salue l'effort, pas la performance.

${sortieTrousse()}`;
}

// Prompt du tour « carteBadge » pour `badge` ({ id, emoji, nom, phrase, surprise }) : identifiant (préfixe des dégradés),
// nom, emoji et ce que le badge salue. L'« Identifiant de la carte » est la ligne que lit aussi le faux `claude` des tests.
export function promptBadge(badge) {
  return [
    badge.surprise ? 'Compose le dessin de ce badge surprise.' : 'Compose le dessin de cette Famille de Badges.',
    `Identifiant de la carte : ${badge.id}`,
    `Badge : ${badge.nom} ${badge.emoji}`,
    `Ce qu'il salue : ${badge.phrase}`,
    badge.surprise ? 'C’est un badge surprise : un seul Palier, caché jusqu’à son obtention.' : 'Quatre Paliers au plus (bronze, argent, or, diamant) : le dessin est le même pour tous.',
  ].join('\n');
}
