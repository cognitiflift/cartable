# Kit de l'appli, version 1

Le Kit fournit à toute nouvelle Page de leçon le **quiz** et le **style de base**. Tu n'écris jamais ton propre quiz ni ta propre feuille de style de base : tu déclares seulement les questions, en JSON. Tu peux ajouter dans la Leçon un composant propre au sujet (simulateur, atelier, schéma à manipuler…) et un peu de style pour lui, selon la section « Composant sur mesure ».

## Utilisation

Dans la page (`lessons/NNNN-titre.html`), avec des chemins absolus :

```html
<!doctype html>
<html lang="fr" data-categorie="sciences">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Le magma</title>
  <link rel="stylesheet" href="/kit/v1/base.css">
</head>
<body>
  <h1>Le magma</h1>
  <p>…contenu de la page…</p>
  <aside class="encart">🚀 Pour aller plus loin : …</aside>

  <h2>Quiz</h2>
  <script type="application/json" id="cartable-quiz">
  {
    "objectifs": [1],
    "questions": [
      {
        "id": "q1",
        "type": "qcm",
        "enonce": "Par où sort la lave ?",
        "reponses": ["Par le cratère", "Par les racines du volcan", "Par les nuages"],
        "bonne": 0,
        "explication": "La lave monte par la cheminée et sort par le cratère."
      },
      {
        "id": "q2",
        "type": "qcm",
        "enonce": "Le magma, c'est…",
        "reponses": ["de la roche fondue", "de l'eau très chaude"],
        "bonne": 0,
        "explication": "Le magma est de la roche fondue sous la terre.",
        "objectifs": [2]
      },
      {
        "id": "b1",
        "type": "qcm",
        "enonce": "Quel est le plus grand volcan connu ?",
        "reponses": ["Olympus Mons, sur Mars", "L'Etna, en Sicile"],
        "bonne": 0,
        "explication": "Olympus Mons est presque trois fois plus haut que l'Everest.",
        "bonus": true
      }
    ]
  }
  </script>
  <script type="module" src="/kit/v1/quiz.js"></script>
</body>
</html>
```

## Format du quiz

Un seul quiz par page, dans `<script type="application/json" id="cartable-quiz">`. Le Kit l'affiche à cet endroit.

- `objectifs` : numéros des Objectifs (de lesson.json) que couvre le quiz par défaut.
- `pretest` (facultatif) : `true` pour le quiz du Pré-test (la page « Devine ! » de trois questions, au début d'une Leçon). Le Kit le signale à l'appli, qui le garde hors score. Indique pour chaque question les Objectifs qu'elle couvre : ceux réussis au Pré-test seront « à confirmer ».
- `questions` : la liste, dans l'ordre d'affichage (question bonus à la fin) : une question comptée dans le score par idée-clé de la page, entre 3 et 6 (trois pour un Pré-test), plus la question bonus du Dépassement. Pour chaque question :
  - `id` : identifiant court, unique dans la page et stable (`q1`, `q2`, `b1`…).
  - `type` : le format de la question, `"qcm"` par défaut ; les autres formats sont décrits plus bas (« Formats de rappel actif »).
  - `enonce` : la question (ou la consigne : « Complète la phrase. », « Remets les étapes dans l'ordre. »).
  - Pour un `qcm` :
    - `reponses` : 2 à 5 réponses en texte. Le Kit les mélange : n'écris pas « toutes les réponses ci-dessus ».
    - `bonne` : index (à partir de 0) de la bonne réponse dans `reponses`.
    - Les réponses fausses sont **plausibles** : tirées d'idées reçues ou d'erreurs fréquentes d'un élève de cet âge, de même longueur et de même forme que la bonne (jamais absurdes, jamais « toutes les réponses »). Sans elles, l'élève reconnaît la bonne réponse au lieu de la retrouver. Cela vaut pour tout QCM, y compris `"explication"`.
    - `raisons` (facultatif) : « pourquoi c'est faux ». Une liste de la même longueur que `reponses` : pour chaque réponse fausse, une phrase courte qui dit pourquoi elle est fausse, et `null` à la place de la bonne réponse. Quand l'élève choisit une réponse fausse, le Kit montre la raison de cette réponse, puis l'`explication` ; après « Je ne sais pas », seule l'explication s'affiche. La Banque de Questions garde les raisons, les Révisions du jour les montrent et la Lecture à voix haute les lit. Une liste qui n'a pas la longueur de `reponses` est ignorée, une entrée mal formée (ou posée sur la bonne réponse) aussi ; la question reste. Une page sans `raisons` s'affiche comme avant. Exemple : `"reponses": ["Par le cratère", "Par les racines", "Par les nuages"], "bonne": 0, "raisons": [null, "Les racines sont sous terre : la lave en sort au contraire.", "Les nuages sont dans le ciel, pas dans le volcan."]`.
  - Pour les autres formats : leurs champs propres, décrits plus bas.
  - `explication` : une ou deux phrases, montrées après la réponse, juste ou fausse.
  - `bonus` (facultatif) : `true` pour la question bonus 🚀 du Dépassement, hors score. Une page qui a un Dépassement en a 1, sur son encart « Pour aller plus loin » ; la réussir fait un Dépassement réussi, qui compte pour le Badge 🚀 Curieux (les anciennes pages à 2 ou 3 questions bonus en demandent 2 réussies). Un énoncé qui commence par 🚀 compte aussi comme question bonus ; n'écris pas le 🚀 dans l'énoncé, le Kit l'affiche.
  - `objectifs` (facultatif) : numéros des Objectifs propres à cette question, à la place de ceux du quiz.
  - `image` (facultatif) : `{ "src": "…", "alt": "…" }`, une image propre à la question, affichée sous l'énoncé, et aussi quand l'élève la retrouve en révision. Même règle que pour une figure : photo distante déclarée dans `images.json` (l'appli la rapatrie et réécrit `src` en `../images/…`), `alt` qui dit ce qu'on voit. Une image mal formée est ignorée, la question reste. Pour un schéma en SVG, utilise plutôt la figure de la page, avec `figure`.
  - `figure` (facultatif) : l'`id` d'une figure du Kit de la même page (voir « Figure »), par exemple `"figure": "schema-volcan"`. Mets-le sur une question qui demande de lire ou d'interpréter ce visuel, pas sur une question de rappel dont la réponse y est écrite (voir « Figure ») : sous l'énoncé, un bouton « 👁 Revoir le schéma » (ou « Revoir la photo », « Revoir la carte »… d'après la légende, sinon « Revoir ») déplie une copie de la figure et de sa légende, puis la replie, sans faire défiler la page. Plusieurs questions peuvent désigner la même figure. Un `id` mal formé, ou qui ne désigne aucune figure du Kit de la page, est ignoré : la question s'affiche sans bouton. Si une question porte à la fois `image` et `figure`, `figure` l'emporte : l'image ne s'affiche que si la figure est introuvable. L'énoncé nomme le visuel (« Regarde le schéma… ») et ne dit jamais « ci-dessus » : la question revient aussi en révision, loin de la page.

Une question mal formée, ou d'un `type` inconnu, est ignorée : le reste du quiz s'affiche, et l'appli te la signale au tour suivant avec la raison. Il faut au moins une question hors bonus. Au plus 50 questions par quiz (les suivantes sont ignorées) ; un `id` de plus de 100 caractères ou un texte de plus de 500 caractères est coupé.

Ajouts compatibles de la version 1 : « Je ne sais pas » (résultat `jeNeSaisPas`), l'`image` d'une question, la `figure` d'une question, les formats de rappel actif (résultats `type`, `points` et `detail`, schéma à trous compris), la lecture à voix haute et les `raisons` des réponses fausses d'un QCM. Une page écrite avant eux s'affiche et s'enregistre comme avant ; un lecteur de résultats d'avant les ignore sans erreur (`choisie` et `bonne` restent du texte). Une évolution incompatible passerait par une version 2 (ADR 0004).

## Formats de rappel actif

Dans un QCM, l'élève **reconnaît** la bonne réponse ; dans ces formats, il la **retrouve** lui-même, ce qui fixe mieux la mémoire. Mets **au moins une question de rappel actif (pas un QCM) par quiz**, au format qui convient au contenu. Tous se font en touchant (ou en glissant), jamais au clavier. Chaque format a son explication, la Confiance (« sûr / pas sûr ») et « Je ne sais pas », comme un QCM (sauf « réfléchis puis dévoile », voir plus bas). Après « Je ne sais pas », le Kit montre la bonne réponse en place (mots dans les trous, éléments dans l'ordre…).

Crédit partiel : une question à plusieurs éléments rapporte la part juste (3 trous sur 4 = 0,75 question dans le score), mais elle ne compte comme « juste » (Objectifs, Banque de Questions, Révisions) que si elle est entièrement juste.

### Texte à trous : `"type": "trous"`

Pour le vocabulaire et les définitions. L'élève complète la phrase en touchant des mots d'une banque, qui contient toujours plus de mots que de trous.

```json
{
  "id": "q3",
  "type": "trous",
  "enonce": "Complète la phrase.",
  "texte": "La lave sort par le [cratère] et coule sur les [flancs] du volcan.",
  "intrus": ["racines", "nuages"],
  "explication": "Le cratère est l'ouverture au sommet ; les flancs sont ses pentes."
}
```

- `texte` : la phrase, chaque mot attendu entre crochets (1 à 10 trous, un mot ou un groupe de mots court par trou, sans crochet dedans).
- `intrus` : au moins un mot de plus (au plus 10), plausible, différent des mots attendus. La banque mélange mots attendus et intrus.

### Schéma à trous : `"type": "schema"`

Pour retrouver les noms d'un schéma de la page. Réservé aux schémas où **la place d'un élément renseigne** (les parties d'un volcan, d'une cellule, une carte légendée) : pas pour une liste d'éléments sans lien avec leur place (prends « associer » ou « classer »). L'élève touche une étiquette, puis un emplacement du schéma ; il y a toujours plus d'étiquettes que d'emplacements.

Marque chaque texte à retrouver dans le SVG de la figure par une classe `kit-place-<identifiant du trou>`, sur le `<text>` lui-même ou sur un `<g>` qui contient un `<text>` (le texte du trou est celui de ce `<text>`) :

```html
<figure class="kit-figure" id="schema-volcan">
  <svg viewBox="0 0 340 300" role="img" aria-label="Coupe d'un volcan">
    <text class="kit-place-cratere" x="170" y="55" font-size="16" text-anchor="middle" fill="currentColor">cratère</text>
    <text class="kit-place-cheminee" x="200" y="150" font-size="16" fill="currentColor">cheminée</text>
    <text class="kit-place-chambre" x="170" y="280" font-size="16" text-anchor="middle" fill="currentColor">chambre magmatique</text>
  </svg>
  <figcaption>Coupe d'un volcan</figcaption>
</figure>
```

```json
{
  "id": "q4",
  "type": "schema",
  "enonce": "Place les noms sur le schéma du volcan.",
  "figure": "schema-volcan",
  "trous": ["cratere", "cheminee", "chambre"],
  "intrus": ["nuage", "racine"],
  "explication": "Le magma monte de la chambre par la cheminée jusqu'au cratère."
}
```

- `figure` : l'`id` d'une figure du Kit de la page, dont le schéma porte les marques. La page elle-même reste intacte : le Kit masque les textes marqués dans une copie, où chaque emplacement porte un numéro.
- `trous` : de 2 à 6 identifiants de trou, tous différents, tous marqués dans la figure. Les textes attendus sont lus dans la figure, pas répétés dans le quiz.
- `intrus` : au moins une étiquette de plus (au plus 10), plausible, différente des autres intrus et des textes attendus. La banque mélange textes attendus et intrus.
- Crédit partiel : la part des emplacements bien remplis (3 sur 4 = 0,75 question). « Je ne sais pas » montre le schéma complété.
- Au plus **un par quiz**, **jamais dans le Pré-test**, et sans Variante (les Variantes restent réservées aux QCM). Une déclaration mal formée (figure introuvable, trou inconnu, trop ou pas assez de trous, intrus absents ou identiques) est ignorée et signalée au prof au tour suivant, avec sa raison.
- Dans la Banque de Questions et les Révisions du jour, la Question garde la copie de la figure avec ses marques : elle se retravaille sans rouvrir la page, et la copie n'exécute aucun code et ne charge rien d'externe, comme toute figure.
- Ajout compatible de la version 1 : une page écrite avant lui s'affiche comme avant.

### Remettre dans l'ordre : `"type": "ordre"`

Seulement pour une suite dont **un seul ordre est juste et vérifiable dans la page** : une chronologie datée, les événements d'un récit, les étapes d'un processus ou d'une méthode où chaque étape dépend de la précédente. Le Kit mélange les éléments ; l'élève les remet dans l'ordre en les déplaçant.

- Jamais pour une liste de conseils, de gestes ou d'options dont l'ordre se discute (« ce qu'on peut faire quand son frère embête ») : l'élève serait compté faux pour un ordre qui se défend. Prends alors `"classer"` ou `"associer"`, ou un QCM « que fais-tu d'abord ? ».
- Au plus une question "ordre" par quiz, et pas dans chaque quiz : varie les formats d'une page à l'autre de la Leçon. Une question "ordre" ne reprend pas les mêmes éléments qu'une question "ordre" d'une page précédente.
- Pas dans le Pré-test : pour trois questions à deviner, prends un QCM ou `"classer"`.

```json
{
  "id": "q4",
  "type": "ordre",
  "enonce": "Remets les étapes de l'éruption dans l'ordre.",
  "elements": ["Le magma monte", "La pression augmente", "La lave sort par le cratère", "La lave refroidit"],
  "explication": "Le magma monte, la pression augmente jusqu'à l'éruption, puis la lave refroidit."
}
```

- `elements` : 3 à 10 éléments, tous différents, **dans le bon ordre**.
- Crédit partiel : la part des éléments à leur place exacte (un ordre mélangé au hasard en place très peu).

### Exemple à étapes (mathématiques) : `"type": "etapes"`

Pour une méthode de mathématiques. Le Kit montre la résolution étape par étape ; à chaque étape à compléter, l'élève touche la bonne parmi des propositions mélangées.

```json
{
  "id": "q5",
  "type": "etapes",
  "enonce": "Complète le calcul de 3/4 + 1/6.",
  "etapes": [
    { "texte": "Dénominateur commun : 12" },
    { "texte": "3/4 = 9/12", "intrus": ["3/4 = 3/12", "3/4 = 7/12"] },
    { "texte": "1/6 = 2/12" },
    { "texte": "9/12 + 2/12 = 11/12", "intrus": ["9/12 + 2/12 = 11/24"] }
  ],
  "explication": "On met les fractions au même dénominateur, puis on additionne les numérateurs seulement."
}
```

- `etapes` : 2 à 10 étapes, **dans l'ordre de la résolution**. Une étape sans `intrus` est montrée telle quelle ; une étape avec `intrus` est à compléter (au moins une par question).
- `intrus` : 1 à 4 propositions fausses pour cette étape, différentes de la bonne, tirées des **erreurs fréquentes** (dénominateurs additionnés, retenue oubliée, signe perdu…) : un distracteur absurde n'apprend rien.
- Crédit partiel : la part des étapes à compléter bien choisies.
- Enchaînement : l'exemple **entièrement résolu** va dans le contenu de la page (pas dans le quiz) ; ensuite des questions `etapes` où l'on retire les étapes une à une (une étape à compléter, puis deux…) ; puis des exercices de types mélangés.

### Réfléchis puis dévoile : `"type": "devoile"`

L'élève essaie de se rappeler la réponse **dans sa tête**, la dévoile, puis dit lui-même s'il l'avait. Pour une réponse courte qu'aucun autre format ne peut vérifier sans clavier : une définition, un fait, un « pourquoi » en une phrase.

```json
{
  "id": "q6",
  "type": "devoile",
  "enonce": "Qu'est-ce que le magma ?",
  "reponse": "De la roche fondue, sous la terre.",
  "explication": "Quand le magma sort du volcan, on l'appelle la lave."
}
```

- `reponse` : la réponse attendue, courte, montrée quand l'élève la dévoile.
- Points : « je l'avais » = juste (1), « à moitié » = 0,5, « je ne l'avais pas » = faux (0).
- Pas de Confiance ni de « Je ne sais pas » : ce que l'élève dit de son souvenir les remplace. Notes de mémoire (FSRS) qui en découlent : « je l'avais » → « bien » (comme juste et sûr), « à moitié » → « difficile » (comme un crédit partiel ou un juste pas sûr), « je ne l'avais pas » → « à revoir ».
- Rien ne vérifie la réponse : ces questions restent **moins nombreuses que les autres questions comptées dans le score** (1 au plus sur un quiz de 3 ou 4, 2 sur 5 ou 6). Celles en trop (les dernières du quiz) sont ignorées et te sont signalées. Les questions bonus ne sont pas limitées.

### Choisis la meilleure explication : `"type": "explication"`

Pour un « pourquoi ? » : plusieurs explications d'un phénomène, une seule juste. L'élève s'explique les choses sans écrire. C'est un QCM (mêmes champs, même correction, le Kit ajoute la consigne « Choisis la meilleure explication ») : il ne compte pas comme question de rappel actif.

```json
{
  "id": "q7",
  "type": "explication",
  "enonce": "Pourquoi la lave devient-elle noire en refroidissant ?",
  "reponses": ["Elle se solidifie en roche", "Elle brûle", "La pluie la salit"],
  "bonne": 0,
  "explication": "En refroidissant, la lave durcit : elle devient une roche sombre, le basalte."
}
```

- `reponses`, `bonne` et `raisons` : comme pour un `qcm`. Les explications fausses sont plausibles (idées reçues, confusions fréquentes), de la même longueur que la bonne, chacune avec sa raison.

### Associer : `"type": "associer"`

Pour des paires : dieu et domaine, mot et définition, pays et capitale. Le Kit mélange chaque colonne ; l'élève touche un élément de gauche, puis celui de droite qui va avec.

```json
{
  "id": "q8",
  "type": "associer",
  "enonce": "Relie chaque dieu à son domaine.",
  "paires": [["Zeus", "le ciel"], ["Poséidon", "la mer"], ["Hadès", "les Enfers"]],
  "explication": "Les trois frères se partagent le monde."
}
```

- `paires` : 3 à 8 paires `["gauche", "droite"]`, sans le même texte deux fois dans une colonne.
- Crédit partiel : les paires justes (2 sur 3 = 0,67).

### Classer : `"type": "classer"`

Pour apprendre ce qui distingue des catégories. Le Kit mélange les éléments ; l'élève touche un élément, puis la catégorie où il le range.

```json
{
  "id": "q9",
  "type": "classer",
  "enonce": "Range chaque animal dans sa classe.",
  "categories": [
    { "nom": "Mammifères", "elements": ["la baleine", "la chauve-souris"] },
    { "nom": "Oiseaux", "elements": ["le manchot", "l'autruche"] }
  ],
  "explication": "La baleine allaite ses petits ; le manchot a des plumes."
}
```

- `categories` : 2 à 4 catégories aux noms différents, chacune avec ses `elements` (au moins deux catégories non vides ; une catégorie vide est permise, comme piège).
- 3 à 12 éléments en tout, tous différents. Choisis des éléments qui trompent (la baleine n'est pas un poisson).
- Crédit partiel : les éléments bien rangés.

## Ce que fait le Kit

Il affiche les questions dans leur format, mélange les réponses (ou les mots, ou les éléments), propose aussi « Je ne sais pas » (compté comme faux ; dans le quiz d'une page, hors Pré-test, il invite d'abord à deviner, « Pas sûr ? Devine, puis dis « pas sûr » », et place « Je ne sais pas » en bouton secondaire après les réponses ; « Valider » est le bouton plein du quiz, la ligne de texte reste sous ~75 caractères et le contenu ouvert dans une question, comme la figure revue, n'est pas une seconde carte), demande à l'élève après chaque choix s'il est « sûr » ou « pas sûr » (sa Confiance, hors score ; dans un QCM, tant qu'il ne l'a pas dit, toucher une autre réponse ou « Je ne sais pas » remplace son choix), corrige chaque réponse avec son explication, calcule le score sans les questions bonus et, une fois toutes les questions répondues, envoie le score, les Objectifs couverts, le bonus et les résultats par question (avec la Confiance) à l'appli. Tu n'as rien à écrire pour cela.

## Figure

Chaque page contient au moins un visuel qui explique (photo d'œuvre, d'objet ou de lieu, schéma, frise, carte, arbre, extrait de texte), jamais une image seulement décorative, et au moins une question du quiz s'y rapporte. Quand la page porte sur un objet, un lieu, une personne ou une œuvre réels (le site de Troie, un volcan, un tableau, un fossile, un personnage historique), son premier visuel est une photo de ce sujet ; un schéma peut s'y ajouter en second visuel. Pour un processus, une chronologie, une méthode ou une notion abstraite, choisis un schéma, une frise, une carte, un arbre ou un extrait. Le Pré-test, sans contenu à enseigner, n'a pas de photo obligatoire (une de ses questions peut toujours avoir une `image`). Mets le visuel dans la figure du Kit : le visuel, puis une légende qui dit ce qu'on regarde, puis le crédit (source, auteur, et licence ou copyright). Donne à chaque figure un `id` court, unique dans la page (une lettre d'abord, puis lettres, chiffres, `-` ou `_`), et mets `"figure": "<cet id>"` sur une question qui demande de lire ou d'interpréter le visuel (« Regarde la grille : combien de cases… ») : l'élève peut la revoir depuis la question (voir « Format du quiz »). Pas sur une question de rappel (remettre dans l'ordre, associer, texte à trous, réfléchis puis dévoile) dont la réponse est écrite dans le visuel : le remontrer donnerait la réponse. Au moins une question comptée du quiz oblige toujours à regarder le visuel. Commence la légende par ce qu'on regarde (« Schéma… », « Carte… », « Frise… », « Photo… », « Texte… ») : le bouton « Revoir » le reprend.

```html
<figure class="kit-figure" id="stromboli">
  <img src="https://exemple.org/images/stromboli-1200.jpg" alt="Le Stromboli en éruption, de nuit">
  <figcaption>
    Photo : le Stromboli projette de la lave par son cratère.
    <small class="kit-credit">Observatoire du Stromboli, Jean Dupont, CC BY-SA 4.0</small>
  </figcaption>
</figure>
```

- Schéma, frise ou carte : dessine un `<svg>` dans la figure, à la place de `<img>`. Rien à déclarer. Sur un écran de 360 px, le schéma fait environ 300 px de large ; suis ces repères :
  - Textes : au moins 14 px une fois la page lue sur un écran de 360 px, soit `font-size` ≥ largeur de la viewBox × 14 / 300 (16 pour une viewBox de 340 de large, 30 pour 640). Prends une viewBox étroite, de 320 à 400 de large, et compose en hauteur plutôt qu'en frise très large.
  - Traits : au moins 1,5 px rendu, soit `stroke-width` ≥ largeur de la viewBox × 1,5 / 300 (2 pour 400 de large).
  - Police : aucune `font-family`, ni sur le `<svg>` ni sur ses textes : le schéma garde la police du Kit.
  - Couleurs : `currentColor` pour l'encre, `var(--kit-accent)` pour un seul élément clé à mettre en évidence, `var(--kit-accent-doux)` pour une zone ; aucune couleur en dur. Elles suivent la Catégorie et restent lisibles en mode sombre. L'élément clé se reconnaît aussi sans la couleur : une étiquette, un contour épais ou un trait en pointillés (`stroke-dasharray`).
  - Étiquettes : au plus près de ce qu'elles nomment, dans le dessin, plutôt qu'expliquées dans la légende, et une légende courte qui dit ce qu'on regarde.
  - Contenu : peu d'éléments, et aucun trait ni forme qui ne porte une information.

  Après ton tour, l'appli relève un texte trop petit, une police imposée ou une couleur en dur et te les signale au tour suivant ; elle ne modifie pas la page. Ajout compatible de la version 1.

```html
<figure class="kit-figure" id="schema-volcan">
  <svg viewBox="0 0 340 300" role="img" aria-label="Coupe d'un volcan : chambre magmatique, cheminée, cratère">
    <path d="M20 270 L150 70 L190 70 L320 270 Z" fill="none" stroke="currentColor" stroke-width="2"/>
    <rect x="162" y="70" width="16" height="160" fill="var(--kit-accent-doux)"/>
    <ellipse cx="170" cy="245" rx="60" ry="18" fill="var(--kit-accent)" stroke="currentColor" stroke-width="4"/>
    <text x="170" y="55" font-size="16" text-anchor="middle" fill="currentColor">cratère</text>
    <text x="186" y="150" font-size="16" fill="currentColor">cheminée</text>
    <text x="170" y="294" font-size="16" text-anchor="middle" fill="currentColor">chambre magmatique</text>
  </svg>
  <figcaption>Schéma : le magma monte de la chambre au cratère.</figcaption>
</figure>
```

- Extrait de texte (poème, passage d'un livre, document d'histoire) quand c'est lui qu'on étudie : mets-le dans un `<blockquote>` à la place de `<img>`, un `<p>` par paragraphe ou par strophe, un `<br>` à la fin de chaque vers. Il garde la légende et le crédit (auteur, œuvre, date). La lecture à voix haute le lit vers par vers, sans le crédit. Ajout compatible de la version 1.

```html
<figure class="kit-figure" id="verlaine">
  <blockquote>
    <p>Le ciel est, par-dessus le toit,<br>Si bleu, si calme !<br>Un arbre, par-dessus le toit,<br>Berce sa palme.</p>
  </blockquote>
  <figcaption>
    Le poète regarde le ciel depuis sa prison.
    <small class="kit-credit">Paul Verlaine, « Le ciel est, par-dessus le toit… », Sagesse, 1881</small>
  </figcaption>
</figure>
```

- Photo : prends-la dans une source que tu consultes déjà pour vérifier les faits (article Wikipédia, notice d'un musée ou d'une institution). Demande dans le même WebFetch l'adresse de l'image de partage de cette page (sa balise `og:image`, à défaut `twitter:image`), que le site a déjà réduite, sa source, son auteur et sa licence ou son copyright. Cette règle vaut pour tout site : ne prends jamais le fichier original en pleine résolution (il pèse souvent plus de 5 Mo et l'appli le retire), ni sa page « Fichier : » ou « File: ». Si l'image de partage ne montre pas le sujet (logo du site, bandeau) ou s'il n'y en a pas, prends l'image principale telle qu'elle est affichée dans la page, dans sa version réduite. Garde l'adresse telle quelle, paramètres compris (`?utm_…`). Fais un autre WebFetch (une autre source sur le sujet, site d'un musée) seulement si cette source n'a pas d'image, et jamais une adresse devinée. Une œuvre protégée se montre aussi en photo : l'usage est familial, privé et éducatif, et le crédit cite toujours la source, l'auteur et la licence ou le copyright. Cite l'adresse retenue dans `src`, et déclare-la dans le manifeste `images.json`, à la racine de la Leçon (ajoute tes entrées à celles déjà présentes) :

```json
[
  {
    "url": "https://exemple.org/images/stromboli-1200.jpg",
    "source": "Observatoire du Stromboli, Jean Dupont",
    "licence": "CC BY-SA 4.0",
    "alt": "Le Stromboli en éruption, de nuit",
    "page": "0002-le-magma.html"
  }
]
```

Après ton tour, l'appli télécharge chaque image déclarée (PNG, JPEG, GIF ou WebP, 5 Mo au plus ; un fichier SVG distant est refusé : dessine plutôt le schéma toi-même en SVG dans la page) dans le dossier `images/` de la Leçon et réécrit son adresse dans la page, pour qu'elle reste affichée hors ligne. Une image injoignable, trop lourde, ou un fichier qui n'est pas une image, est retirée de la page (la légende reste) et te sera signalée au tour suivant : remplace-la par une autre image qui marche ou par un schéma SVG. Pour une image trop lourde, reprends l'image de partage déjà réduite de sa source (`og:image`, à défaut `twitter:image`), jamais le fichier original en pleine résolution. Sur une page qui porte sur un sujet réel, remplace-la par une autre photo : un schéma SVG n'y est permis que si tu ne trouves aucune photo qui marche, et la légende le dit alors.

## Prédiction

Ajout compatible de la version 1 : une page sans Prédiction s'affiche comme avant. Avant une partie de la page, une question courte où l'élève dit ce qu'il pense, **sans note** : le Kit ne la corrige pas tout de suite, et la révélation (« Tu avais pensé… ; en fait… ») s'ouvre quand l'élève atteint le titre `<h2>` suivant (la partie suivante) ou le quiz. Elle ne compte ni dans le score, ni dans la Banque de Questions, ni dans la Maîtrise, ni dans les Étoiles ; pas de Confiance, pas de « Je ne sais pas » : on devine.

Déclare-la en données, à l'endroit où elle doit s'afficher, juste sous le titre de la partie qu'elle prépare (plusieurs déclarations possibles dans la page, chacune dans son `<script>`) :

```html
<h2>Que devient la lave ?</h2>
<script type="application/json" class="cartable-prediction">
{
  "id": "p1",
  "enonce": "Que fait la lave quand elle refroidit ?",
  "reponses": ["Elle durcit en roche", "Elle redevient du magma", "Elle s'évapore"],
  "bonne": 0,
  "revelation": "La lave qui refroidit durcit et devient une roche, comme le basalte."
}
</script>
<p>…la partie, qui dit la réponse…</p>
<h2>Autre partie</h2>
```

- `id` : identifiant court, unique dans la page et stable (`p1`, `p2`…), commençant par une lettre.
- `enonce` : la question.
- `reponses` : 2 ou 3 réponses en texte (le Kit ne les mélange pas). `bonne` : index (à partir de 0) de la bonne réponse.
- `revelation` : une phrase qui dit ce qu'il en est. Le Kit la fait précéder de « Tu avais pensé « … » ; en fait, tu avais raison » ou « c'était « … » ». La partie qui suit la Prédiction doit donc donner la réponse.

Règles : au plus **une Prédiction par partie et deux par page** ; jamais dans le Pré-test (le Kit l'y ignore) ni dans une page Revoir. Ne la répète pas dans le quiz. Une déclaration mal formée (identifiant absent ou en double, moins de 2 ou plus de 3 réponses, `bonne` hors liste, texte vide) est ignorée : la page reste utilisable. Quand l'élève répond, le Kit envoie à l'appli `{ "type": "cartable-prediction", "page", "id", "juste" }` ; l'appli le note comme événement daté, seulement pour les indicateurs du parent (Prédictions faites et justes). La Lecture à voix haute lit la Prédiction avec son propre bouton « 🔊 Écouter », puis sa révélation une fois montrée.

## Composant sur mesure

Ajout compatible de la version 1 : une page sans composant sur mesure s'affiche comme avant. Quand le sujet se comprend mieux en manipulant un modèle (**méthode, phénomène, proportion, processus** : tirer au hasard, faire varier une valeur, suivre les étapes d'un mécanisme), tu peux écrire un composant interactif propre au sujet, en plus du quiz du Kit.

Règles d'usage : au plus **un par page** ; jamais dans le Pré-test ni dans une page Revoir ; seulement si manipuler apprend plus que lire (pas pour décorer). Il ne compte ni dans le score, ni dans les Étoiles, ni dans la Maîtrise, et n'entre pas dans la Banque de Questions : l'élève explore sans être noté. Ne le répète pas dans le quiz.

Contrat :

- Range ses fichiers (un script et, au besoin, une feuille de style) dans le dossier `composants/` de la Leçon, pour qu'ils suivent la Leçon.
- Le script est un module qui fait `export default function monter(conteneur)`, où `conteneur` est l'élément conteneur que la page lui donne : il dessine et anime tout dans ce conteneur.
- Pas de saisie libre (ni `<input>` texte ni `<textarea>` : l'élève touche des boutons ou des curseurs), pas d'appel réseau (ni `fetch`, ni contenu ni script externe), rien d'envoyé hors de la page.
- Couleurs et polices par les variables `--kit-*` du Kit (voir « Style de base »), jamais écrites en dur ; de vrais `<button>`, et les résultats annoncés dans un élément `aria-live`. Aucune exigence de clavier ni de lecture à voix haute au-delà de cela.
- **Aucune vérification** : tu ne peux pas le lancer et l'appli ne le contrôle pas, ne le masque pas et ne signale aucune erreur. Écris-le simple et relis-le. Chaque composant tourne dans son propre script : une erreur ne casse ni la page ni le quiz du Kit.

Exemple complet, « Les chances dans Brawl Stars » : un bouton qui ouvre 10 Prix et en affiche les résultats, pour voir qu'une chance sur dix ne garantit rien. À reprendre comme modèle.

Dans la page, à l'endroit où il s'affiche (juste sous le titre <h2> de la partie qu'il illustre) :
```html
<link rel="stylesheet" href="composants/tirage.css">
<div id="tirage"></div>
<script type="module">
  import monter from "./composants/tirage.js";
  monter(document.getElementById("tirage"));
</script>
```
Le fichier composants/tirage.js :
```js
// Les chances dans Brawl Stars : une chance sur dix ne garantit rien en dix Prix.
export default function monter(conteneur) {
  conteneur.className = "tirage";
  conteneur.innerHTML =
    '<p class="tirage-texte">Chaque Prix a 1 chance sur 10 de contenir un Brawler rare.</p>' +
    '<button type="button" class="tirage-bouton">Ouvre 10 Prix</button>' +
    '<ol class="tirage-liste" aria-live="polite"></ol>' +
    '<p class="tirage-bilan" aria-live="polite"></p>';
  const bouton = conteneur.querySelector(".tirage-bouton");
  const liste = conteneur.querySelector(".tirage-liste");
  const bilan = conteneur.querySelector(".tirage-bilan");
  bouton.addEventListener("click", () => {
    liste.textContent = "";
    let rares = 0;
    for (let i = 1; i <= 10; i++) {
      const rare = Math.random() < 0.1;
      if (rare) rares++;
      const ligne = document.createElement("li");
      ligne.textContent = "Prix " + i + " : " + (rare ? "Brawler rare !" : "rien de rare");
      if (rare) ligne.className = "tirage-rare";
      liste.appendChild(ligne);
    }
    bilan.textContent = rares === 0
      ? "Aucun Brawler rare en 10 Prix : une chance sur dix ne garantit rien."
      : rares + " Brawler" + (rares > 1 ? "s" : "") + " rare" + (rares > 1 ? "s" : "") + " en 10 Prix. Recommence : le nombre change à chaque fois.";
    bouton.textContent = "Ouvre 10 autres Prix";
  });
}
```
Le fichier composants/tirage.css (variables --kit-* uniquement) :
```css
.tirage { background: var(--kit-carte); border: 1px solid var(--kit-bord); border-radius: 12px; padding: 1rem; font-family: var(--kit-police); color: var(--kit-texte); }
.tirage-bouton { background: var(--kit-accent-fort); color: var(--kit-sur-accent); border: 0; border-radius: 8px; padding: 0.75rem 1.25rem; font: inherit; font-weight: 700; min-height: 44px; cursor: pointer; }
.tirage-liste { padding-left: 1.5rem; }
.tirage-rare { color: var(--kit-juste); font-weight: 700; }
.tirage-bilan { color: var(--kit-doux); }
```

**Promotion au Kit.** Un composant qui a servi dans au moins deux Leçons, ou que le parent décide de promouvoir plus tôt, est promu dans le Kit : à la main, hors séance, jamais par le prof ni par l'appli. On le recopie dans le Kit avec ses tests et sa documentation, et il se déclare alors en données, comme la Prédiction. C'est un ajout compatible de la version 1 : les pages existantes ne changent pas.

## Lecture à voix haute

Quand le Profil de l'élève l'active, le Kit ajoute un bouton « 🔊 Écouter la page » en haut de la page et un bouton « 🔊 Écouter » sous l'énoncé de chaque question ; chacun devient « ⏹ Arrêter » pendant la lecture. Une question est lue avec ses propositions (dans l'ordre alphabétique, jamais la réponse attendue) puis, une fois corrigée, avec sa correction, la raison de la réponse fausse choisie s'il y en a une, et son explication. Tu n'as rien à écrire : le Kit s'en charge (`lecture.js`, logique dans `lecture-logique.js`), avec la synthèse vocale du navigateur et une voix de l'appareil (française si elle existe), sans que rien ne sorte de l'appareil.

**Emoji et lecteurs d'écran.** Les emoji de ton texte, des consignes et des boutons du Kit sont masqués aux lecteurs d'écran (ils restent à l'écran) : le nom d'un bouton est son texte. Ne mets donc jamais d'information seulement dans un emoji, et ne fais pas de bouton d'un emoji seul.

Pour qu'elle soit agréable à écouter, écris le texte de la page en phrases complètes, dans des blocs (`<p>`, titres, listes, `<figcaption>`, `<aside>`, l'extrait de texte `<blockquote>` d'une figure) : ce sont eux qui sont lus, dans l'ordre. Le quiz, les crédits des figures (`kit-credit`), les schémas `<svg>` et ce qui est caché ne sont pas lus ; les émojis non plus.

L'appli transmet le réglage à la page dans son adresse (`…/0002-le-magma.html?lecture=1`). Ajout compatible de la version 1 : une page déjà écrite avec le Kit en profite sans changement.

## Espacement des lettres

Quand le Profil de l'élève l'active, l'appli ajoute `?espacement=1` à l'adresse de la page et le Kit agrandit l'espacement des lettres (0,12 em) et des mots (0,16 em), valeurs de WCAG 1.4.12. Tu n'as rien à écrire. Ne fixe pas la hauteur d'un bloc de texte et n'écris pas de `letter-spacing` sur le texte courant : le réglage doit pouvoir s'y appliquer sans perte. Les schémas `<svg>` ne sont pas touchés. Ajout compatible de la version 1 : une page ouverte sans le réglage est inchangée.

## Style de base

`/kit/v1/base.css` règle la typographie, le mode sombre et la couleur de la Catégorie, choisie par `data-categorie` sur `<html>` : `francais`, `mathematiques`, `sciences`, `histoire`, `geographie`, `langues`, `arts`, `numerique` ou `autre`. La classe `encart` (ou `<aside>`) met un bloc en valeur, par exemple l'encart « 🚀 Pour aller plus loin » : une carte teintée et cerclée de la couleur de la Catégorie.

La page prend le style de l'appli (le plan du réseau) : fond gris froid, cartes blanches, Overpass pour les titres et Atkinson Hyperlegible Next pour le texte, servies par l'appli, en clair comme en sombre. La couleur de la Catégorie est celle de la ligne de la Leçon à l'accueil. Ce changement d'apparence est entré dans la version 1 : les pages déjà écrites le prennent sans changement.

Si tu ajoutes un peu de style pour un composant sur mesure, reprends les variables du Kit au lieu d'écrire des couleurs ou des polices : `--kit-fond`, `--kit-carte`, `--kit-texte`, `--kit-doux`, `--kit-bord` ; `--kit-accent` (couleur de la Catégorie), `--kit-accent-fort` (la même, assez contrastée pour du texte ou un aplat sous `--kit-sur-accent`), `--kit-accent-doux` (sa teinte de fond) ; `--kit-juste`, `--kit-faux` et leurs fonds `--kit-juste-fond`, `--kit-faux-fond` ; `--kit-police` (texte) et `--kit-police-titre` (titres). Pas de bordure latérale pour mettre un bloc en valeur : un fond teinté et un filet complet, comme l'encart.
