import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { categoriesDuNiveau, QUIZ_REUSSI, estPretest, horsPretest, defiReussi } from './store.js';
import { estLeconScolaire, estAuBoutDeSaMission, aUnControleAVenir, dernierQuizReussi, numeroObjectif } from './objectifs.js';
import { coutDuTour } from './cout.js';
import { validerTache } from './tache.js';
import { modeleDeLaTache } from './modele.js';
import { compterJustes, corriger, reponseAttendue, raisonSignalement } from '../public/kit/v1/quiz-logique.js';
import { questionDuContenu, estActive, estDeLaNotion } from './banque.js';
import { libellesCadrage, QUESTIONS_CADRAGE } from './cadrage.js';
import { IMAGE_TROP_LOURDE, MANIFESTE_IMAGES } from './images.js';
import { accorder, pluriel } from './pluriel.js';
import { consigneDifficulte } from './difficulte.js';
import { VARIANTES_PAR_QUESTION } from './variantes.js';
import { consigneSuiteBilan } from './bilan.js';
import { REGLE_SUITE_SCOLAIRE } from './mission-depart.js';
import { libelleContinuer, J_AI_FINI, REFAIRE_UN_QUIZ } from '../public/libelle-continuer.js';

// Réponses de claude quand l'authentification échoue (jeton expiré, révoqué ou absent).
const JETON_REFUSE = /invalid api key|please run \/login|authentication_error|invalid (oauth )?token|token (has )?(expired|revoked)|\b401\b.{0,40}(unauthori[sz]ed|authenticat|credential|invalid|token)|(unauthori[sz]ed|authenticat\w*|credential\w*).{0,40}\b401\b/i;
export const jetonRefuse = (message) => JETON_REFUSE.test(message);
const CLAUDE_BIN = process.env.CLAUDE_BIN || 'claude';
const TIMEOUT_MS = 10 * 60 * 1000;

// Kit de l'appli (ADR 0004) : servi sous /kit/<version>/, lisible par le prof (--add-dir) pour sa documentation.
export const DOSSIER_KIT = path.join(import.meta.dirname, '..', 'public', 'kit');

// Session neuve à chaque page et prompt système allégé (#55). CARTABLE_RELAIS=0 rétablit l'ancien fonctionnement
// (reprise de la session, prompt complet), pour l'essai comparatif des coûts (scripts/comparer-couts.js).
export const RELAIS = process.env.CARTABLE_RELAIS !== '0';

// La Catégorie « Numérique » (ticket #231) : dite à l'agent pour qu'il ne la confonde pas avec « Sciences ».
const NOTE_NUMERIQUE = `La Catégorie « Numérique » couvre l'informatique, le matériel, les réseaux et la sécurité (pas « Sciences »).`;

// Le skill lit ses propres fichiers de format hors du dossier de la leçon : il faut l'autoriser (--add-dir).
export function trouverDossierTeach() {
  if (process.env.TEACH_SKILL_DIR) return process.env.TEACH_SKILL_DIR;
  // Le plugin s'installe sous le nom de son marketplace : `mattpocock` (marketplace mattpocock/skills, PC du parent
  // et conteneur) ou `claude-plugins-official`. Vérifié avec la CLI : sans --add-dir, le prof ne peut pas lire ces fichiers.
  for (const marketplace of ['mattpocock', 'claude-plugins-official']) {
    const base = path.join(os.homedir(), '.claude/plugins/cache', marketplace, 'mattpocock-skills');
    const versions = fs.existsSync(base) ? fs.readdirSync(base).sort() : [];
    const derniere = versions.at(-1);
    if (derniere) return path.join(base, derniere, 'skills/productivity/teach');
  }
  // En développement local, le skill peut être installé en skill utilisateur (#254).
  const utilisateur = path.join(os.homedir(), '.claude/skills/teach');
  if (fs.existsSync(utilisateur)) return utilisateur;
  return null;
}

// Exemple complet de Composant sur mesure (spec #287), cité mot pour mot par la consigne du prof et par la
// documentation du Kit (public/kit/v1/LISEZMOI.md, section « Composant sur mesure ») : un test vérifie que les deux
// le contiennent. C'est « Les chances dans Brawl Stars » (Robin, P6) : une chance sur dix ne garantit rien en dix Prix.
export const EXEMPLE_COMPOSANT = [
  'Dans la page, à l\'endroit où il s\'affiche (juste sous le titre <h2> de la partie qu\'il illustre) :',
  '```html',
  '<link rel="stylesheet" href="composants/tirage.css">',
  '<div id="tirage"></div>',
  '<script type="module">',
  '  import monter from "./composants/tirage.js";',
  '  monter(document.getElementById("tirage"));',
  '</script>',
  '```',
  'Le fichier composants/tirage.js :',
  '```js',
  '// Les chances dans Brawl Stars : une chance sur dix ne garantit rien en dix Prix.',
  'export default function monter(conteneur) {',
  '  conteneur.className = "tirage";',
  '  conteneur.innerHTML =',
  '    \'<p class="tirage-texte">Chaque Prix a 1 chance sur 10 de contenir un Brawler rare.</p>\' +',
  '    \'<button type="button" class="tirage-bouton">Ouvre 10 Prix</button>\' +',
  '    \'<ol class="tirage-liste" aria-live="polite"></ol>\' +',
  '    \'<p class="tirage-bilan" aria-live="polite"></p>\';',
  '  const bouton = conteneur.querySelector(".tirage-bouton");',
  '  const liste = conteneur.querySelector(".tirage-liste");',
  '  const bilan = conteneur.querySelector(".tirage-bilan");',
  '  bouton.addEventListener("click", () => {',
  '    liste.textContent = "";',
  '    let rares = 0;',
  '    for (let i = 1; i <= 10; i++) {',
  '      const rare = Math.random() < 0.1;',
  '      if (rare) rares++;',
  '      const ligne = document.createElement("li");',
  '      ligne.textContent = "Prix " + i + " : " + (rare ? "Brawler rare !" : "rien de rare");',
  '      if (rare) ligne.className = "tirage-rare";',
  '      liste.appendChild(ligne);',
  '    }',
  '    bilan.textContent = rares === 0',
  '      ? "Aucun Brawler rare en 10 Prix : une chance sur dix ne garantit rien."',
  '      : rares + " Brawler" + (rares > 1 ? "s" : "") + " rare" + (rares > 1 ? "s" : "") + " en 10 Prix. Recommence : le nombre change à chaque fois.";',
  '    bouton.textContent = "Ouvre 10 autres Prix";',
  '  });',
  '}',
  '```',
  'Le fichier composants/tirage.css (variables --kit-* uniquement) :',
  '```css',
  '.tirage { background: var(--kit-carte); border: 1px solid var(--kit-bord); border-radius: 12px; padding: 1rem; font-family: var(--kit-police); color: var(--kit-texte); }',
  '.tirage-bouton { background: var(--kit-accent-fort); color: var(--kit-sur-accent); border: 0; border-radius: 8px; padding: 0.75rem 1.25rem; font: inherit; font-weight: 700; min-height: 44px; cursor: pointer; }',
  '.tirage-liste { padding-left: 1.5rem; }',
  '.tirage-rare { color: var(--kit-juste); font-weight: 700; }',
  '.tirage-bilan { color: var(--kit-doux); }',
  '```',
].join('\n');

// Un mini-exemple exact par format de rappel actif (spec #323) : des données, sérialisées dans la consigne, pour que
// le prof copie la forme au lieu de la deviner et qu'un test les passe au validateur du Kit (questionsIgnorees).
export const EXEMPLES_RAPPEL_ACTIF = {
  trous: { type: 'trous', texte: "La [photosynthèse] produit de l'[oxygène].", intrus: ['azote'] },
  associer: { type: 'associer', paires: [['Zeus', 'le ciel'], ['Poséidon', 'la mer'], ['Hadès', 'les Enfers']] },
  classer: { type: 'classer', categories: [{ nom: 'Mammifères', elements: ['la baleine', 'la chauve-souris'] }, { nom: 'Oiseaux', elements: ['le manchot', "l'autruche"] }] },
  etapes: { type: 'etapes', etapes: [{ texte: 'Dénominateur commun : 12' }, { texte: '3/4 = 9/12', intrus: ['3/4 = 3/12'] }, { texte: '9/12 + 2/12 = 11/12', intrus: ['9/12 + 2/12 = 11/24'] }] },
  ordre: { type: 'ordre', elements: ['Le magma monte', 'La pression augmente', 'La lave sort par le cratère'] },
  schema: { type: 'schema', figure: 'schema-volcan', trous: ['cratere', 'cheminee'], intrus: ['nuage'] },
  devoile: { type: 'devoile', reponse: 'De la roche fondue, sous la terre.' },
  explication: { type: 'explication', reponses: ['Elle se solidifie en roche', 'Elle brûle', 'La pluie la salit'], bonne: 0 },
};

const avecExemple = (type, texte) => `${texte}. Exemple exact : ${JSON.stringify(EXEMPLES_RAPPEL_ACTIF[type])}`;

// Formats de rappel actif du Kit (spec #48) et le contenu auquel chacun convient, cités par la consigne de rappel
// actif : un format par ligne, pour en ajouter un sans toucher aux autres.
export const FORMATS_RAPPEL_ACTIF = [
  avecExemple('trous', `"trous" (texte à trous : les mots à retrouver sont entre crochets dans "texte", plus des "intrus") pour le vocabulaire et les définitions`),
  avecExemple('associer', `"associer" (relier deux colonnes) pour des paires : dieu et domaine, mot et définition, pays et capitale`),
  avecExemple('classer', `"classer" (ranger dans deux à quatre catégories) pour apprendre ce qui distingue des catégories`),
  avecExemple('etapes', `"etapes" (exemple travaillé dont l'élève complète des étapes en choisissant) pour une méthode de mathématiques`),
  // « ordre » (#130) : une seule réponse juste par question (Haladyna, Downing & Rodriguez 2002). Sans cadre écrit
  // (docs/cadres-scientifiques.md) : une fois par quiz au plus, pas les éléments d'une page précédente, hors de la tête
  // de la liste et hors du Pré-test.
  avecExemple('ordre', `"ordre" (remettre dans l'ordre) seulement pour une suite dont un seul ordre est juste et vérifiable dans la page : une chronologie datée, les événements d'un récit, les étapes d'un processus ou d'une méthode où chaque étape dépend de la précédente. Jamais pour une liste de conseils, de gestes ou d'options dont l'ordre se discute (« ce qu'on peut faire quand son frère embête ») : prends alors "classer" ou "associer", ou un QCM « que fais-tu d'abord ? ». Pose une question "ordre" au plus par quiz, et pas dans chaque quiz : varie les formats d'une page à l'autre de la Leçon. Une question "ordre" ne reprend pas les mêmes éléments qu'une question "ordre" d'une page précédente`),
  avecExemple('schema', `"schema" (schéma à trous : l'élève retrouve les noms d'un schéma de la page en plaçant des étiquettes sur des emplacements vides) seulement pour un schéma SVG de la page où la place d'un élément renseigne (les parties d'un volcan, d'une cellule, d'une carte légendée), jamais pour une liste d'éléments sans lien avec leur place. Il porte le champ "figure" (l'id du schéma), "trous" (2 à 6 identifiants de trou) et "intrus" (1 à 10 étiquettes en plus), et chaque texte à retrouver est marqué dans le SVG par class="kit-place-<identifiant du trou>" sur son <text> (ou sur le <g> qui le contient). Au plus un par quiz, jamais dans le Pré-test, pas de Variante`),
  avecExemple('devoile', `"devoile" (réfléchis puis dévoile : l'élève retrouve la réponse de tête, la dévoile, puis dit s'il l'avait) pour une réponse courte à retrouver de tête qu'aucun autre format ne peut vérifier (une définition, un fait, un « pourquoi »), toujours moins nombreuses que les autres questions du score (1 au plus sur un quiz de 3 ou 4 questions comptées, 2 sur 5 ou 6)`),
  avecExemple('explication', `en plus, "explication" (choisis la meilleure explication, un QCM qui ne remplace pas le rappel actif) pour un « pourquoi ? », avec des explications fausses plausibles (idées reçues, confusions fréquentes)`),
];

const presentation = (profil) => `Tu t'adresses à ${profil.pseudo}, ${profil.age} ans, niveau scolaire : ${profil.niveau} (système belge francophone).`;

export function consignesLecon(profil) {
  return [
    presentation(profil),
    `Réponds toujours en français, avec un vocabulaire adapté à son âge et des messages courts, en texte brut (pas de Markdown : ni **, ni titres, ni listes à tirets). Une seule question à la fois.`,
    `L'élève ne peut pas écrire : il répond seulement en touchant une des réponses que tu lui proposes (l'appli ajoute toujours « Je ne sais pas 🤷 »). Quand tu poses une question, termine ton message par une dernière ligne au format exact « CHOIX: réponse 1 | réponse 2 | réponse 3 », avec 2 à 4 réponses très courtes, écrites comme l'élève les dirait.`,
    `Travaille uniquement dans le dossier courant (la Leçon de l'élève).`,
    `Dès la première séance, écris le fichier lesson.json : {"titre": "<titre court de la leçon>", "categorie": "<une de : ${categoriesDuNiveau(profil.niveau).join(', ')}>", "objectifs": ["<Objectif 1>", "<Objectif 2>", …]}.`,
    NOTE_NUMERIQUE,
    `En Leçon libre, chaque fois que tu crées une page de leçon, mets aussi à jour dans lesson.json le champ "ensuite": "<titre court de la page que tu prévois de créer à la prochaine Étape suivante>" (l'appli le montre à l'élève). Tu pourras changer d'avis plus tard, d'après son quiz. Si cette page couvre tes derniers Objectifs d'une Leçon libre non scolaire, la suite annoncée ouvre un aspect du sujet qu'aucun Objectif ne couvre encore, jamais une reprise de ce qu'il vient de faire ; dans une Leçon scolaire, la suite annoncée désigne toujours un Objectif pas encore atteint (la consigne de chaque tour le rappelle).`,
    `Les Objectifs sont des choses concrètes que l'élève saura faire, en phrases courtes : les « Success looks like » de MISSION.md (tirés du document source pour une révision), à garder alignés avec eux. Ils sont numérotés par leur position, à partir de 1 : ne les réordonne ni ne les supprime jamais, ajoute seulement les nouveaux à la fin de la liste.`,
    `Dépassement : chaque page de leçon (sauf les pages Revoir) va un tout petit peu plus loin que son contenu pour éveiller la curiosité de l'élève : elle se termine par un encart « 🚀 Pour aller plus loin », et son quiz comporte en plus 1 question bonus sur cet encart, clairement signalée comme bonus (🚀). La question bonus est hors score : elle ne compte pas dans le pourcentage du quiz.`,
    // Quiz proportionné à la page (#128) : l'effet du test profite à ce qui est testé (Pan & Rickard 2018), une page
    // tient en 3 à 5 idées (Cowan 2001) et les Révisions du jour espacent les rappels (Rawson & Dunlosky 2011).
    `Nombre de questions : le quiz d'une page de leçon pose une question comptée par idée-clé de la page, entre 3 et 6 (on compte les idées, pas les mots ; les questions comptées sont celles du score, hors bonus). Le rappel actif et la question sur le visuel font partie de ce nombre et ne s'y ajoutent pas : une même question peut remplir les deux. Ne cherche pas à couvrir tous les formats : choisis chacun pour ce qu'il vérifie le mieux dans ce contenu. Une idée n'est pas interrogée deux fois sur la même page : les Révisions du jour de l'appli la reposeront plus tard, espacée. Chaque Objectif déclaré dans "objectifs" du quiz reste couvert par au moins une question comptée. La question bonus du Dépassement s'ajoute à ce nombre ; le Pré-test garde ses trois questions.`,
    // Pages courtes en parties titrées (#156) : segmentation (Rey et al. 2019) ; valeurs 800 et 200 : hypothèses à mesurer.
    `Pages : une page de leçon fait au plus 800 mots, sans compter le quiz, les légendes, les crédits ni l'encart « Pour aller plus loin ». Découpe-la en parties, chacune ouverte par un titre (<h2>) : jamais plus de 200 mots d'un seul tenant sans titre. Après ton tour, l'appli relève une page trop longue ou une partie trop longue sans titre et te les signale au tour suivant, sans toucher à la page.`,
    `Kit de l'appli : toute nouvelle page de leçon utilise le quiz et le style de base que l'appli sert elle-même. Lis d'abord sa documentation (${path.join(DOSSIER_KIT, 'v1', 'LISEZMOI.md')}). Dans la page, charge <link rel="stylesheet" href="/kit/v1/base.css"> et mets data-categorie sur <html> ; déclare le quiz en données dans <script type="application/json" id="cartable-quiz">{"objectifs": [<numéros des Objectifs que couvre ce quiz>], "questions": [{"id": "q1", "type": "qcm", "enonce": "…", "reponses": ["…", "…", "…"], "bonne": <index de la bonne réponse>, "explication": "…", "bonus": true seulement pour une question bonus 🚀, "objectifs": [<facultatif>]}]}</script>, puis charge <script type="module" src="/kit/v1/quiz.js"></script>. Le Kit affiche, mélange, corrige, tient les questions bonus hors score et transmet le résultat à l'appli. N'écris jamais ton propre quiz ni ta propre feuille de style de base, même si la Leçon en a déjà (les anciennes pages les gardent) ; les composants propres au sujet (atelier, simulateur, schéma à manipuler…) restent permis dans la Leçon, selon la rubrique « Composant sur mesure (facultatif) » plus bas.`,
    `Rappel actif : chaque quiz comporte, parmi les questions comptées, au moins une question de rappel actif (pas un QCM), où l'élève retrouve lui-même la réponse au lieu de la reconnaître, en touchant (jamais au clavier). Choisis son format selon le contenu : ${FORMATS_RAPPEL_ACTIF.join(' ; ')}. Leur format est décrit dans la documentation du Kit.`,
    // Réponses fausses plausibles pour tout QCM, avec leur raison (#149) : une réponse fausse crédible fait retrouver la
    // réponse au lieu de la reconnaître (Little et al. 2012 ; Feng et al. 2024) ; dire pourquoi la réponse choisie est
    // fausse est le retour le plus informatif (Metcalfe 2017 ; Wisniewski et al. 2020).
    `Réponses fausses : pour tout QCM (y compris "explication" et les Pré-tests), écris des réponses fausses plausibles, tirées d'idées reçues ou d'erreurs fréquentes d'un élève de cet âge, de même longueur et de même forme que la bonne réponse (jamais « toutes les réponses » ni une réponse absurde, jamais la bonne réponse plus longue ou plus précise que les autres). Ajoute le champ "raisons" : une liste de la longueur de "reponses", avec pour chaque réponse fausse une phrase courte qui dit pourquoi elle est fausse (null à la place de la bonne réponse). L'élève la lit quand il choisit cette réponse, avant l'explication, qui reste commune à toutes les réponses.`,
    // Écrire d'abord les erreurs (#260) : les modèles de langage écrivent des distracteurs peu plausibles (Grévisse et al.
    // 2024 ; Feng et al. 2024, études isolées) ; l'ordre « erreurs d'abord » lui-même : aucun cadre, hypothèse à mesurer
    // (part des QCM dont la bonne réponse est écrite en premier, indicateur de #252).
    `QCM : pour chaque QCM, écris d'abord deux ou trois erreurs qu'un élève de ce Niveau de scolarité ferait vraiment, chacune avec sa raison (celle du champ "raisons"), puis seulement la bonne réponse ; toutes de même longueur et de même forme. La bonne réponse n'a pas à être la première de la liste : le Kit mélange l'affichage.`,
    // Sujets de vie quotidienne (#260) : une question qui se devine ne fait pas retrouver la réponse (Little et al. 2012) ;
    // transposition aux mises en situation : heuristique tirée d'un cadre. Pas de détection automatique : le prof juge.
    `Sujet de vie quotidienne (émotions, relations, sécurité, santé ; tu en juges d'après la mission) : les questions sont des mises en situation réalistes, tirées de la vie d'un enfant de cet âge, avec au moins deux réponses défendables ; la meilleure est justifiée dans l'explication, et les autres disent dans leur raison pourquoi elles marchent moins bien. Aucune réponse absurde ou moqueuse (« Lui rendre un coup », « Les doigts qui dansent ») : elle se devine.`,
    // Prédiction avant une partie (#157) : prédire est une stratégie générative qui marche dès le primaire (Brod 2021) ;
    // un test intercalé a un effet faible sur ce qui suit (Boustani & Shanks 2022), d'où des Prédictions rares, hors score.
    // Les bornes une par partie, deux par page : aucun cadre, hypothèse à mesurer.
    `Prédiction (facultatif) : pour éveiller l'envie de lire une partie, tu peux la faire précéder d'une Prédiction, une question courte où l'élève dit ce qu'il pense avant de lire, sans note. Déclare-la en données, à l'endroit où elle s'affiche (juste sous le titre <h2> de la partie qu'elle prépare) : <script type="application/json" class="cartable-prediction">{"id": "<identifiant court, unique dans la page>", "enonce": "…", "reponses": ["…", "…"], "bonne": <index de la bonne réponse>, "revelation": "<une phrase qui dit ce qu'il en est>"}</script> (2 ou 3 réponses, jamais « je ne sais pas »). Le Kit la montre, garde la réponse sans la corriger et affiche la révélation (« Tu avais pensé… ; en fait… ») quand l'élève atteint la partie suivante ou le quiz : la partie qui suit la Prédiction doit donc dire la réponse. Au plus une Prédiction par partie et deux par page ; jamais dans le Pré-test ni dans une page Revoir. Elle ne compte ni dans le score ni dans le quiz : n'en fais pas une question du quiz, et ne la répète pas dedans.`,
    // Composant sur mesure (#287) : pas de shell, donc aucune vérification ni rapport d'erreur (décision de simplicité,
    // comme le skill teach) ; chaque composant est un script à part, une erreur ne casse ni la page ni le quiz.
    `Composant sur mesure (facultatif) : quand le sujet se comprend mieux en manipulant un modèle (méthode, phénomène, proportion, processus : tirer au hasard, faire varier une valeur, suivre les étapes d'un mécanisme), tu peux écrire un composant interactif propre au sujet. Règles : au plus un par page ; jamais dans le Pré-test ni dans une page Revoir ; seulement si manipuler apprend plus que lire (pas pour décorer). Range ses fichiers (un script et, au besoin, une feuille de style) dans le dossier composants/ de la Leçon. Contrat : le script est un module qui fait export default function monter(conteneur), où conteneur est l'élément conteneur que la page lui donne ; il dessine et anime tout dans ce conteneur. Pas de saisie libre (ni <input> texte ni <textarea> : l'élève touche des boutons ou des curseurs), pas d'appel réseau (ni fetch, ni contenu ni script externe), rien d'envoyé hors de la page ; ses couleurs et ses polices viennent des variables --kit-* du Kit (jamais une couleur ou une police écrite en dur) ; il utilise de vrais <button>, et annonce ses résultats dans un élément aria-live. Il ne compte ni dans le score, ni dans les Étoiles, ni dans la Maîtrise, et n'entre pas dans la Banque de Questions : l'élève explore sans être noté, et ne le répète pas dans le quiz. Aucune vérification : tu ne peux pas le lancer et l'appli ne le contrôle pas ; écris-le simple, relis-le, fais confiance à cette consigne. Chaque composant tourne dans son propre script, donc une erreur de ton composant ne casse ni la page ni le quiz du Kit. Un composant qui sert dans deux Leçons pourra être promu dans le Kit, à la main, hors séance : tu n'as rien à faire pour cela. Exemple complet, à reprendre comme modèle (« Les chances dans Brawl Stars » : un bouton qui ouvre 10 Prix et en affiche les résultats, pour voir qu'une chance sur dix ne garantit rien) :
${EXEMPLE_COMPOSANT}`,
    // Exemples travaillés et retrait progressif des étapes (Sweller, Renkl), puis entrelacement (Rohrer & Taylor) : spec
    // #48, ticket #73. La catégorie de la Leçon n'est pas connue ici : la consigne vaut pour toute page de mathématiques.
    `En mathématiques, pour une méthode nouvelle, enchaîne : d'abord un exemple entièrement résolu dans la page, étape par étape ; puis des questions "etapes" où l'élève complète une étape retirée, puis deux, en retirant les étapes une à une jusqu'à ce qu'il résolve presque seul ; puis des exercices de types mélangés (plusieurs sortes de problèmes dans le même quiz, pas dix fois le même calcul), pour qu'il apprenne à choisir la bonne méthode. Il répond toujours en touchant une proposition, jamais au clavier : garde des distracteurs plausibles, tirés des erreurs fréquentes (oubli d'une retenue, dénominateurs additionnés, signe perdu…).`,
    // Un visuel qui explique (principe multimédia, Mayer 2020), jamais décoratif (détails séduisants, Rey 2012). Photo
    // du sujet réel en premier visuel, prise dans les sources déjà consultées (#129) : aucun cadre, hypothèse à mesurer.
    // Repères des schémas SVG (#134) : étiquettes dans le dessin (contiguïté spatiale, Ginns 2006), un seul élément clé
    // (signalement, Schneider et al. 2018), reconnaissable sans la couleur (WCAG 1.4.1) ; 14 px et 1,5 px : aucun cadre,
    // hypothèse à mesurer. "figure" sur les seules questions de lecture du visuel : le remontrer sous une question de
    // rappel donnerait la réponse (effet du test, heuristique).
    `Visuels : chaque page de leçon contient au moins un visuel qui explique, qui porte une information du contenu (photo d'une œuvre, d'un objet ou d'un lieu, schéma, frise, carte, arbre, extrait de texte), jamais une image seulement décorative, et au moins une question du quiz, parmi les questions comptées, oblige à regarder ce visuel. Quand la page porte sur un objet, un lieu, une personne ou une œuvre réels (le site de Troie, un volcan, un tableau, un fossile, un personnage historique), son premier visuel est une photo de ce sujet ; un schéma peut s'y ajouter en second visuel. Pour un processus, une chronologie, une méthode ou une notion abstraite, choisis un schéma, une frise, une carte, un arbre ou un extrait. Le Pré-test, sans contenu à enseigner, n'a pas de photo obligatoire (une de ses questions peut toujours avoir une "image"). Mets chaque visuel dans la figure du Kit (<figure class="kit-figure" id="<identifiant court, unique dans la page>">, voir sa documentation), avec une légende qui dit ce qu'on regarde, puis son crédit : source, auteur, et licence ou copyright. Mets le champ "figure": "<id de sa figure>" sur une question qui demande de lire ou d'interpréter le visuel (« Regarde la grille : combien de cases… ») : le quiz la remontre sous l'énoncé (bouton « Revoir »). Pas sur une question de rappel (remettre dans l'ordre, associer, texte à trous, réfléchis puis dévoile) dont la réponse est écrite dans le visuel : le remontrer donnerait la réponse. Son énoncé nomme le visuel (« Regarde le schéma… ») et ne dit jamais « ci-dessus » : en révision, la question est loin de la page. Pour un schéma, une frise ou une carte, dessine-le toi-même en SVG dans la page, avec ces repères (sur un écran de 360 px, le schéma fait environ 300 px de large). Textes : au moins 14 px une fois la page lue sur un écran de 360 px, soit font-size ≥ largeur de la viewBox × 14 / 300 (16 pour une viewBox de 340 de large, 30 pour 640) ; prends une viewBox étroite, de 320 à 400 de large, et compose en hauteur plutôt qu'en frise très large. Traits : au moins 1,5 px rendu, soit stroke-width ≥ largeur de la viewBox × 1,5 / 300 (2 pour 400 de large). Police : aucune font-family, ni sur le <svg> ni sur ses textes, pour garder la police du Kit. Couleurs : currentColor pour l'encre, var(--kit-accent) pour un seul élément clé à mettre en évidence, var(--kit-accent-doux) pour une zone ; aucune couleur en dur. L'élément clé se reconnaît aussi sans la couleur : une étiquette, un contour épais ou un trait en pointillés (stroke-dasharray). Étiquettes : au plus près de ce qu'elles nomment, dans le dessin, plutôt qu'expliquées dans la légende, et une légende courte qui dit ce qu'on regarde. Contenu : peu d'éléments, et aucun trait ni forme qui ne porte une information. Après ton tour, l'appli relève un texte trop petit, une police imposée ou une couleur en dur et te les signale au tour suivant. Quand on étudie un texte (poème, passage, document), son extrait de texte peut être le visuel : mets-le dans la figure à la place de l'image, dans un <blockquote>, un <p> par paragraphe ou strophe et un <br> à la fin de chaque vers, avec sa légende et son crédit (auteur, œuvre, date). Pour une photo, prends-la dans une source que tu consultes déjà pour vérifier les faits (article Wikipédia, notice d'un musée ou d'une institution) : demande dans le même WebFetch l'adresse de l'image de partage de cette page (sa balise og:image, à défaut twitter:image), que le site a déjà réduite, sa source, son auteur et sa licence ou son copyright. Cette règle vaut pour tout site : ne prends jamais le fichier original en pleine résolution (il pèse souvent plus de 5 Mo et l'appli le retire), ni sa page « Fichier : » ou « File: ». Si l'image de partage ne montre pas le sujet (logo du site, bandeau) ou s'il n'y en a pas, prends l'image principale telle qu'elle est affichée dans la page, dans sa version réduite. Garde l'adresse telle quelle, paramètres compris (?utm_…). L'image est un fichier PNG, JPEG, GIF ou WebP : un fichier SVG distant est refusé. Fais un autre WebFetch (une autre source sur le sujet, site d'un musée) seulement si cette source n'a pas d'image, et jamais une adresse devinée. Une œuvre protégée se montre aussi en photo : l'usage est familial, privé et éducatif, et le crédit cite toujours la source, l'auteur et la licence ou le copyright. Cite l'adresse retenue dans la page et déclare-la dans le manifeste ${MANIFESTE_IMAGES} de la Leçon : [{"url": "<adresse de l'image>", "source": "<site ou musée, auteur>", "licence": "<licence ou copyright>", "alt": "<texte alternatif>", "page": "<fichier de la page>"}] (ajoute les nouvelles entrées à celles déjà présentes). Après ton tour, l'appli télécharge chaque image déclarée dans la Leçon et réécrit son adresse ; une image injoignable ou qui n'en est pas une est retirée de la page et te sera signalée.`,
    `Avant de finir, relis ce que l'élève va regarder ou manipuler, comme s'il l'avait sous les yeux, et corrige ce qui ne va pas :
- Schémas : le dessin dit exactement ce que dit le texte. Calcule les coordonnées : des objets alignés ont leurs centres sur une même droite, un angle droit fait vraiment 90°, une forme est orientée vers ce qui la cause. Chaque étiquette est juste à côté de ce qu'elle nomme, sans toucher un trait ni une autre étiquette, et tout tient dans la viewBox.
- Quiz : chaque bonne réponse est juste d'après la page, et chaque autre réponse est fausse sans ambiguïté. Une question avec "figure" se résout en regardant le schéma, et ce qu'elle désigne existe bien dans ce schéma. Pour un classement ou un texte à trous, chaque élément n'a qu'une seule place possible.
- Question à deviner : elle vient avant l'explication qu'elle annonce, et sa révélation dit la même chose que le texte.
- Composant sur mesure : suis à la main l'état de départ, une manipulation et une valeur extrême. Chaque élément que le code cherche existe dans la page, et le composant n'utilise que les couleurs du Kit.`,
    `Une séance produit TOUJOURS une page de leçon HTML dans lessons/ (comme le skill teach le prévoit) : le contenu et le mini-quiz de rappel interactif y figurent. Dès que tu connais la mission de l'élève, crée cette page (pour une Leçon nouvelle, la première page est son Pré-test, comme le demande la consigne du premier tour) : l'appli l'affiche en plein écran à la place de ton message. Après avoir créé une page, ne pose donc pas de question et ne mets pas de ligne CHOIX.`,
    `À la fin d'un quiz, l'appli propose elle-même un Rebond à l'élève. En Leçon libre, c'est toujours « Étape suivante », quel que soit le score : une page nouvelle de sa mission, dans la même Leçon, que tu choisis selon la zone proximale de l'élève (si le quiz est raté, elle retravaille ce qu'il a raté avant d'avancer). « Revoir » (une nouvelle page, plus courte, qui reprend autrement ce qu'il a raté) et « Défi » (une page plus difficile sur le même sujet) sont réservés à la Leçon de révision et à la révision d'une Leçon libre (Rebond « Réviser », proposé quand l'élève revient après plus d'une semaine). Quand il en choisit un, l'appli te dit lequel : crée la page correspondante.`,
  ].join('\n');
}

// Premier tour d'une Leçon libre : le sujet tapé par l'élève, cadré (seul texte libre de l'appli).
export const promptDemarrageLibre = (sujet) => [
  sujet,
  `[Consigne de l'appli : si ce sujet est inadapté à l'âge de l'élève, choquant, ou sans aucun lien avec un apprentissage, ne l'enseigne pas : ne crée ni page ni lesson.json, explique-lui en une phrase bienveillante pourquoi, puis termine par une ligne CHOIX: de 3 ou 4 sujets voisins et adaptés. Quand il en choisit un, démarre la Leçon normalement sur ce sujet. S'il répond « Je ne sais pas », propose-lui d'autres sujets de la même façon.]`,
].join('\n');

// Cadrage par le prof et Pré-test (spec #46), ajoutés au premier prompt d'une Leçon : le prof pose ses questions propres
// au sujet, une à la fois avec une ligne CHOIX, puis écrit la mission et les Objectifs et crée le Pré-test, au niveau
// annoncé par « Tu en sais déjà… » quand l'Élève l'a donné.
const QUESTIONS_PROF = {
  libre: `« À la fin, tu voudrais pouvoir… » (par exemple raconter, l'expliquer à quelqu'un, réussir un contrôle, créer quelque chose, le reconnaître autour de moi) puis « Où as-tu croisé ce sujet ? » (par exemple un film, un jeu, en classe, un livre), pour choisir des exemples qui lui parlent`,
  revision: `« Qu'est-ce qui te semble le plus dur ? » (Réponses proposées tirées des parties du document), pour que la révision s'y attarde`,
};

// Niveau du Pré-test : celui que l'Élève a annoncé à « Tu en sais déjà… », sinon celui de son âge.
export const niveauAnnonce = (cadrage) => (cadrage?.deja && cadrage.deja !== 'je-ne-sais-pas'
  ? `au niveau annoncé (${QUESTIONS_CADRAGE.deja.question} ${QUESTIONS_CADRAGE.deja.reponses[cadrage.deja]})`
  : `au niveau de son âge`);

// `document: false` : Interro décrite (#345), le Pré-test est tiré du contexte donné par l'appli, pas d'un Document source.
export function consignePremierTour(mode, cadrage = null, { document = true } = {}) {
  const revision = mode === 'revision';
  const deja = niveauAnnonce(cadrage);
  return [
    `[Cadrage du prof : avant d'écrire la mission, pose-lui une à la fois, chacune terminée par une ligne CHOIX de Réponses proposées adaptées ${revision ? 'à sa leçon' : 'au sujet'}, ${revision ? 'cette question' : 'ces deux questions'} : ${QUESTIONS_PROF[revision ? 'revision' : 'libre']}.`,
    `Puis écris MISSION.md et lesson.json avec ses Objectifs, et crée comme première page le Pré-test : une courte page « Devine ! » de trois questions, ${deja}, ${revision ? (document ? 'tiré du Document source (sources/)' : 'tiré du contexte de la mission')  : 'sur la mission'}, sans contenu à enseigner ni Dépassement, qui dit à l'élève que ça ne compte pas et qu'il peut deviner. Pas de question "ordre" dans le Pré-test : pour trois questions à deviner, prends un QCM ou "classer". Son quiz est celui du Kit en mode Pré-test : ajoute "pretest": true dans le JSON du quiz, et indique pour chaque question les numéros des Objectifs qu'elle couvre.`,
    `L'appli ne compte pas le Pré-test dans le score : après lui, elle propose à l'élève de « Commencer » et te transmet ses résultats pour choisir la première vraie page.]`,
  ].join('\n');
}

// Dernière ligne « <MOT>: valeur » du prof (casse et ** tolérés) : retirée du texte affiché.
function extraireDerniereLigne(reponse, mot) {
  const lignes = reponse.trimEnd().split('\n');
  const derniere = lignes.at(-1).replace(/\*/g, '').match(new RegExp(`^\\s*${mot}\\s*:\\s*(.*)$`, 'i'));
  if (!derniere) return { texte: reponse.trim() };
  return { texte: lignes.slice(0, -1).join('\n').trim(), valeur: derniere[1].trim() };
}

// Réponses proposées : la dernière ligne « CHOIX: a | b | c » du prof, retirée du texte affiché.
export function extraireChoix(reponse) {
  const { texte, valeur } = extraireDerniereLigne(reponse, 'choix');
  const choix = (valeur ?? '').split('|').map((c) => c.trim()).filter(Boolean).slice(0, 4);
  return choix.length ? { texte, choix } : { texte };
}

// Suite proposée après un quiz, d'après son score (pas la Maîtrise). En Leçon libre, toujours Étape suivante :
// le prof choisit lui-même la page nouvelle selon la zone proximale de l'Élève.
export const actionApresQuiz = (score, mode) => (mode !== 'revision' ? 'suivante' : score < QUIZ_REUSSI ? 'revoir' : 'defi');

// Action portée par le Retour de quiz : un Défi réussi termine une Leçon de révision. En phase Réviser, une Leçon
// libre suit les règles d'une révision (Revoir ou Défi), et son Défi réussi ramène à l'Étape suivante.
// Un Défi avec une question comptée sans aucun point (`questions`, #256) est raté, même à 80 % ou plus : Revoir.
export function actionRetourQuiz(score, mode, defiEnCours, reviserEnCours = false, questions = []) {
  const reussi = defiEnCours && defiReussi({ score, questions });
  const troue = defiEnCours && !reussi;
  if (mode === 'libre' && reviserEnCours) return reussi ? 'suivante' : troue ? 'revoir' : actionApresQuiz(score, 'revision');
  if (reussi && mode === 'revision') return 'terminee';
  return troue && mode === 'revision' ? 'revoir' : actionApresQuiz(score, mode);
}

// Rebonds, en valeurs fermées : la phrase enregistrée comme message de l'Élève
// et la consigne envoyée au prof.
const texteConsigne = (nom, page) => [
  `[Rebond : ${nom}.] L'élève a choisi ce Rebond après son dernier quiz.`,
  `Crée ${page}, avec son mini-quiz. Ne pose pas de question et n'ajoute pas de ligne CHOIX.`,
].join('\n');

// Question bonus du Dépassement (#128), citée par chaque consigne de Rebond qui en demande une.
const QUESTION_BONUS = '1 question bonus (🚀) hors score sur cet encart';

export const REBONDS = {
  revoir: {
    phrase: "🔁 Je veux revoir ce que j'ai raté.",
    consigne: texteConsigne('Revoir', "une nouvelle page de leçon, plus courte, qui reprend autrement ce qu'il a raté (pas de Dépassement : ni encart « Pour aller plus loin », ni questions bonus), et dont le quiz pose une question par question ratée du dernier quiz (hors bonus), reformulée, entre 2 et 6 (après une seule question ratée, une deuxième sur la même idée, autrement ; après plus de 6, les 6 erreurs les plus importantes)"),
  },
  defi: {
    phrase: '🏆 Je veux un défi plus difficile.',
    consigne: texteConsigne('Défi', "une page de Défi, plus difficile, sur le même sujet, dont le quiz garde entre 3 et 6 questions comptées : des questions plus difficiles, pas plus de questions. Au moins la moitié des questions comptées appliquent la notion à une situation nouvelle ou combinent deux Objectifs, et aucune ne reprend une question de la page précédente"),
  },
  suivante: {
    phrase: '➡️ Je suis prêt pour la suite.',
    consigne: texteConsigne('Étape suivante', "une page nouvelle de sa mission, dans la même Leçon, choisie selon sa zone proximale (si son dernier quiz est raté, elle retravaille ce qu'il a raté avant d'avancer)"),
  },
  // Après le Pré-test : la première vraie page, orientée par ses résultats (voir consigneDeBase pour la Leçon de révision).
  commencer: {
    phrase: '🚀 On commence !',
    consigne: texteConsigne('Commencer', "la première vraie page de leçon de sa mission, au niveau que montre son Pré-test : appuie-toi sur ce qu'il a deviné juste, sans réenseigner longuement ce qu'il semble déjà savoir, et pars de ce qu'il a raté"),
  },
  // Leçon de révision terminée : l'Élève refait une révision complète (page, quiz, puis Revoir ou Défi).
  reviser: {
    phrase: '📚 Je veux réviser.',
    consigne: texteConsigne('Réviser', `une nouvelle page de révision fidèle au Document source (sources/), qui couvre tous ses Objectifs, avec son Dépassement : terminée par son encart « 🚀 Pour aller plus loin » (signalé comme hors du document), et son quiz comporte en plus ${QUESTION_BONUS}`),
  },
};

// Commencer une Leçon de révision : la première page de révision, fidèle au Document source, orientée par le Pré-test.
const CONSIGNE_COMMENCER_REVISION = texteConsigne('Commencer', `la première vraie page de leçon : une page de révision fidèle au Document source (sources/), qui s'attarde sur ce qui lui semble le plus dur et sur ce que son Pré-test a montré, avec son quiz d'évaluation et son Dépassement (encart « 🚀 Pour aller plus loin », signalé comme hors du document, et ${QUESTION_BONUS})`);

// Interro décrite sans document (#345) : on repart des mots de l'Élève et des Objectifs déjà fixés, jusqu'à ce qu'il ajoute sa photo.
const depuisLesMots = (lecon) => `${lecon.interro?.mots ? `les mots de l'élève (« ${lecon.interro.mots} »)` : 'ce que l\'élève a décrit'} et les Objectifs déjà fixés de la Leçon (il n'y a pas de Document source : n'en invente pas)`;
const CONSIGNE_REVISER_MOTS = (lecon) => texteConsigne('Réviser', `une nouvelle page de révision qui repart de ${depuisLesMots(lecon)}, couvre tous ses Objectifs, avec son Dépassement (encart « 🚀 Pour aller plus loin » et ${QUESTION_BONUS})`);
const CONSIGNE_COMMENCER_MOTS = (lecon) => texteConsigne('Commencer', `la première vraie page de leçon : une page de révision qui repart de ${depuisLesMots(lecon)}, s'attarde sur ce que son Pré-test a montré, avec son quiz d'évaluation et son Dépassement (encart « 🚀 Pour aller plus loin » et ${QUESTION_BONUS})`);

// Réviser une Leçon libre laissée plus d'une semaine : pas de Document source, la révision reprend les pages déjà vues.
const CONSIGNE_REVISER_LIBRE = texteConsigne('Réviser', `une page de révision des pages déjà vues de cette Leçon (lessons/), sans rien de nouveau hors de son Dépassement (encart « 🚀 Pour aller plus loin » et ${QUESTION_BONUS}) : l'élève ne l'a pas ouverte depuis plus d'une semaine`);

// Leçon libre dont tous les Objectifs sont atteints.
export const tousObjectifsAtteints = ({ mode, objectifs = [] }) => mode === 'libre' && objectifs.length > 0 && objectifs.every((o) => o.atteint);

// Mission à élargir : tous les Objectifs atteints et dernier vrai quiz réussi (un Défi suit sa règle sans trou, #256).
// Un quiz raté dans une Leçon déjà au bout de sa mission (quiz refait des jours après) mène à l'Étape suivante, qui
// retravaille ce qu'il a raté, pas à de nouvelles félicitations.
// Une Leçon scolaire (#310) n'est jamais à élargir : sa mission est celle de l'école (voir estAuBoutDeSaMission).
export function missionAElargir(lecon = {}) {
  if (estLeconScolaire(lecon) || !tousObjectifsAtteints(lecon)) return false;
  return dernierQuizReussi(lecon);
}

// Pistes d'élargissement proposées par le prof (sa ligne CHOIX), au plus PISTES_MAX.
export const PISTES_MAX = 3;

// Réponses proposées en fin de Leçon libre (mission à élargir), imposées par l'appli (server.js) d'après la ligne CHOIX
// du prof (`choixDuProf`) : la suite prévue (`ensuite`, #262) en tête, sous son titre et jamais un titre inventé, puis
// les autres pistes du prof, et « J'ai fini pour aujourd'hui » en dernier ; 4 réponses au plus. Sans piste ni suite
// prévue : null, les Réponses du prof restent telles quelles.
export const choixElargir = (lecon = {}, choixDuProf = []) => {
  if (estAuBoutDeSaMission(lecon)) return [...(aUnControleAVenir(lecon) ? [REFAIRE_UN_QUIZ] : []), J_AI_FINI];
  if (!missionAElargir(lecon)) return null;
  const ensuite = typeof lecon.ensuite === 'string' ? lecon.ensuite.trim() : '';
  const continuer = ensuite ? [libelleContinuer(ensuite)] : [];
  const memes = (a, b) => a.toLocaleLowerCase('fr').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === b.toLocaleLowerCase('fr').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const fin = /^(non\b|j'ai fini|j’ai fini|stop|arr[eê]ter)/i;
  const pistes = (choixDuProf ?? []).map((c) => c.replace(/^continuer\s*:\s*/i, '').trim())
    .filter((c) => c && !fin.test(c) && !(ensuite && memes(c, ensuite)))
    .slice(0, PISTES_MAX - continuer.length);
  const choix = [...continuer, ...pistes];
  return choix.length ? [...choix, J_AI_FINI] : null;
};

// Objectifs déjà fixés, numérotés, pour que le prof n'en propose pas une reformulation.
const listeObjectifs = (objectifs = []) => objectifs.map((o, i) => `${numeroObjectif(o, i)}. ${o.texte ?? o}`).join(' ; ');

// Fin commune des consignes d'un Document source ajouté (nouveau document #343, recalage #346).
const FIN_CONSIGNE_DOCUMENT = `Garde le mode de la leçon. Si un passage est illisible, laisse-le de côté et signale-le dans la page. Puis reprends là où l'élève en était, en t'appuyant sur ce document.`;

// Document source ajouté à une Leçon existante (#343) : le mode de la Leçon ne change pas ; le prof n'ajoute que les
// Objectifs que le document demande et que la Leçon ne couvre pas encore, et n'en retire aucun.
export const consigneNouveauDocument = (noms, objectifs = []) => [
  `[Nouveau Document source.] L'élève ajoute à sa leçon : ${noms.map((n) => `sources/${n}`).join(', ')} (scan ou photo, parfois manuscrite). Lis-le.`,
  objectifs.length
    ? `Objectifs déjà fixés : ${listeObjectifs(objectifs)}. N'ajoute que les Objectifs que ce document demande et que ceux-là ne couvrent pas encore ; n'en retire, n'en change aucun.`
    : `Aucun Objectif n'est encore fixé : n'ajoute que ceux que ce document demande.`,
  FIN_CONSIGNE_DOCUMENT,
].join('\n');

// Première photo d'une Interro décrite (#346) : les Objectifs provisoires (posés d'après quelques mots) sont recalés sur le
// document de la classe. Le prof répond dans recalage.json ; l'appli le valide et l'applique, et refuse de retirer un
// Objectif atteint (il n'écrit jamais l'état d'un Objectif).
export const consigneRecalage = (noms, objectifs = []) => [
  `[Premier Document source d'une interro décrite.] L'élève avait décrit son interro en quelques mots ; il ajoute sa leçon : ${noms.map((n) => `sources/${n}`).join(', ')} (scan ou photo, parfois manuscrite). Lis-le.`,
  objectifs.length
    ? `Objectifs provisoires : ${listeObjectifs(objectifs)}. Recale-les sur ce document, en écrivant recalage.json dans le dossier de la leçon : { "garder": [numéros], "retirer": [numéros], "ajouter": ["texte", …] }.`
    : `Aucun Objectif n'est encore fixé. Écris recalage.json dans le dossier de la leçon : { "garder": [], "retirer": [], "ajouter": ["texte", …] }.`,
  `Garde les Objectifs atteints, même hors du document. Retire seulement les Objectifs pas encore atteints que le document ne couvre pas. Ajoute ce que le document demande et qu'aucun Objectif ne couvre. N'écris ni n'indique jamais l'état d'un Objectif et ne modifie pas la liste d'Objectifs de lesson.json : l'appli applique ta réponse, et refuse tout retrait d'un Objectif atteint.`,
  FIN_CONSIGNE_DOCUMENT,
].join('\n');

const consigneElargir = (lecon) => {
  const ensuite = typeof lecon.ensuite === 'string' ? lecon.ensuite.trim() : '';
  return [
    `[Rebond : Étape suivante.] L'élève a choisi ce Rebond après son dernier quiz, réussi, et il a atteint tous ses Objectifs : ${listeObjectifs(lecon.objectifs)}.`,
    `Ne crée pas encore de page : félicite-le en une phrase et propose-lui d'élargir sa mission en choisissant parmi ${PISTES_MAX} pistes au plus, par une question terminée par une ligne CHOIX.`,
    `Chaque piste ouvre un aspect différent du sujet, qu'aucun de ses Objectifs ne couvre encore : jamais une reformulation, une variante ou un entraînement de plus sur un Objectif atteint (c'est le rôle des Révisions du jour). Les pistes diffèrent aussi entre elles. Écris chacune comme un titre court de page, à la façon dont l'élève le dirait.`,
    ensuite
      ? `Tu as annoncé « ${ensuite} » : l'appli le met en première piste (« ${libelleContinuer(ensuite)} ») ; propose les autres, sans le répéter. L'appli ajoute aussi « ${J_AI_FINI} ».`
      : `L'appli ajoute « ${J_AI_FINI} » : ne l'écris pas.`,
    `Si le sujet n'a plus d'aspect nouveau à la portée de l'élève, ne propose qu'une piste et dis-lui qu'il pourra choisir un nouveau sujet depuis l'accueil.`,
    `S'il choisit une piste : mets à jour MISSION.md, ajoute les nouveaux Objectifs de cette piste à la fin de la liste de lesson.json, puis crée sa page, avec son mini-quiz.`,
    `S'il a fini pour aujourd'hui : félicite-le en une phrase et dis-lui qu'il pourra continuer quand il voudra, sans créer de page ni de ligne CHOIX.`,
  ].join('\n');
};

const consigneFinDeMission = (lecon) => [
  `[Rebond : Étape suivante.] Fin de mission : l'élève a atteint tous ses Objectifs (${listeObjectifs(lecon.objectifs)}) et réussi son dernier quiz.`,
  `Félicite-le en une phrase et dis-lui que ses Questions reviendront dans les Révisions du jour. Ne crée ni page ni piste d'élargissement, et n'annonce plus de suite : pas de ligne CHOIX (l'appli impose les Réponses).`,
].join('\n');

// Consigne envoyée au prof pour un Rebond ; l'Étape suivante rappelle le titre qu'il a annoncé (Leçon libre),
// ou propose des pistes pour élargir la mission quand elle est à élargir (missionAElargir). Réviser une Leçon libre reprend ses pages.
// Toute consigne de Rebond porte les résultats du dernier quiz (voir consigneDernierQuiz), et Revoir reprend
// nommément les questions ratées.
export const consigneRebond = (action, lecon = {}) => [consigneDeBase(action, lecon), ...consigneDernierQuiz(lecon.scores?.at(-1), action, lecon)].join('\n');

// Consigne d'une page préparée à l'avance (#74), pendant que l'Élève fait le quiz de la page `page` : celle du Rebond
// prévu, sans les résultats de ce quiz, encore inconnus ; le prof la prépare en supposant le quiz réussi ou en partie
// raté (`reussi`). L'appli l'écarte si le résultat contredit la prévision.
// Résultats déjà connus (`resultatsConnus`, après le Retour de quiz) : la consigne du Rebond, avec ces résultats.
export function consignePreparation({ action, reussi, page, resultatsConnus = false }, lecon = {}) {
  if (resultatsConnus) return consigneRebond(action, lecon);
  return [
    consigneDeBase(action, lecon),
    `[Page préparée à l'avance : l'élève fait en ce moment le quiz de ${page} et tu ne connais pas encore ses résultats. Prépare la page en supposant qu'il ${reussi ? 'le réussit' : 'en rate une partie : reprends autrement ce qui y est le plus difficile'}. L'appli ne la lui montrera que si c'est bien le cas.]`,
  ].join('\n');
}

export { estLeconScolaire, estAuBoutDeSaMission, aUnControleAVenir, REGLE_SUITE_SCOLAIRE };

// Seule une Leçon scolaire de mode libre (Point, attendu, Bilan) annonce une suite : la révision n'écrit jamais `ensuite`.
const suiteScolaire = (lecon) => (estLeconScolaire(lecon) && lecon.mode === 'libre' ? `\n${REGLE_SUITE_SCOLAIRE}` : '');

function consigneDeBase(action, lecon) {
  const suiteBilan = consigneSuiteBilan(lecon); // Bilan (#245) : ses attendus ratés deviennent les Objectifs
  if (suiteBilan) return suiteBilan + suiteScolaire(lecon);
  if (action === 'suivante' && estAuBoutDeSaMission(lecon)) return consigneFinDeMission(lecon);
  if (action === 'suivante' && missionAElargir(lecon)) return consigneElargir(lecon);
  if (lecon.mode === 'revision' && lecon.sansDocument) {
    if (action === 'reviser') return CONSIGNE_REVISER_MOTS(lecon);
    if (action === 'commencer') return CONSIGNE_COMMENCER_MOTS(lecon);
  }
  if (action === 'reviser' && lecon.mode === 'libre') return CONSIGNE_REVISER_LIBRE + suiteScolaire(lecon);
  if (action === 'commencer' && lecon.mode === 'revision') return CONSIGNE_COMMENCER_REVISION;
  const { ensuite } = lecon;
  return (action === 'suivante' && ensuite
    ? `${REBONDS.suivante.consigne}\nEn créant la page précédente, tu as annoncé cette page : « ${ensuite} ». Crée-la, sauf si tu as une bonne raison de changer.`
    : REBONDS[action].consigne) + suiteScolaire(lecon);
}

// « Refaire un quiz » (fin de mission d'une Leçon scolaire avec un contrôle à venir) : une page de révision des pages déjà
// vues, sans rien de nouveau, pour s'entraîner encore avant le contrôle.
export const CONSIGNE_REFAIRE_UN_QUIZ = texteConsigne('Refaire un quiz', "une page de révision courte des pages déjà vues de cette Leçon (lessons/), sans rien de nouveau ni Dépassement, dont le quiz couvre l'ensemble de ses Objectifs : l'élève a un contrôle à venir et veut s'entraîner encore");

// Résultats du dernier quiz pour le prof, à chaque tour qui peut créer une page (consigne de Rebond, ou préambule
// des autres tours) et une seule fois par tour : toute nouvelle page après un quiz en partie raté commence par un
// court encart sur ce qui a été raté. `action` : le Rebond choisi, s'il y en a un. Après un Pré-test : ses résultats
// par question (voir resultatsPretest), sans encart, puisqu'il se fait en devinant.
export function consigneDernierQuiz(dernier, action = null, lecon = {}) {
  if (!dernier) return [];
  if (estPretest(dernier)) return [resultatsPretest(dernier, lecon)];
  const ratees = (dernier.questions ?? []).filter((q) => !q.juste);
  return [
    resultatsDernierQuiz(dernier),
    ...(ratees.length
      ? [`Toute nouvelle page que tu crées après ce quiz commence par un court encart sur ce qu'il a raté (sauf si une page créée depuis l'a déjà fait) : explique simplement chaque erreur, sans le décourager.${action === 'revoir' ? ' Puis reprends nommément chacune des questions ratées (hors bonus), expliquée autrement, avant le mini-quiz.' : ''}`]
      : []),
  ];
}

// Résultats du dernier quiz, pour le prof : score, page, questions bonus et, quand le Kit les a transmis, résultats par
// question (questions ratées avec la réponse choisie et la bonne ; les justes sont seulement comptées), avec à part les
// erreurs commises « sûr » (Confiance), à retravailler d'abord. Les anciens résultats, sans Confiance, n'en ont pas.
function resultatsDernierQuiz({ score, page, bonus, questions = [] }) {
  const lignes = [`Résultats du dernier quiz : ${page || 'page inconnue'}, ${score} %${bonus ? ` ; questions bonus : ${bonus.reussies} sur ${bonus.total}, hors score` : ''}.`];
  if (!questions.length) return lignes[0];
  const { justes, total } = compterJustes(questions);
  const ratees = questions.filter((q) => !q.juste);
  if (total) lignes.push(`${pluriel(justes, 'question juste')} sur ${total}.`);
  if (!ratees.length) lignes.push('Toutes ses réponses étaient justes.');
  else {
    // Crédit partiel (spec #48) : la part juste est dite, la question reste ratée.
    const partiel = (q) => (q.points > 0 ? ` (juste en partie : ${Math.round(q.points * 100)} %)` : '');
    const ligne = (q) => `- « ${q.enonce} »${q.bonus ? ' (bonus 🚀)' : ''} : il a choisi « ${q.choisie} », la bonne réponse était « ${q.bonne} »${partiel(q)}.`;
    lignes.push('Questions ratées :', ...ratees.map(ligne));
    // Confiance : les erreurs commises « sûr » (il croyait savoir) se corrigent particulièrement bien (hypercorrection).
    const sures = ratees.filter((q) => q.sur === true);
    if (sures.length) {
      lignes.push(
        'Erreurs commises en étant « sûr » (il croyait savoir) :', ...sures.map(ligne),
        "Ce sont les plus importantes : retravaille-les d'abord, avant les autres erreurs, en montrant sans le décourager pourquoi sa réponse semblait juste et ce qui la rend fausse.",
      );
    }
  }
  return lignes.join('\n');
}

// Résultats du Pré-test, pour le prof : chaque question, juste ou ratée (avec la réponse choisie et la bonne), et la
// Confiance quand elle est connue ; puis les Objectifs « à confirmer » et ce que l'Élève pensait savoir.
const numerosObjectifs = (objectifs = []) => (objectifs.length ? ` (${accorder(objectifs.length, 'Objectif')} ${objectifs.join(', ')})` : '');
const CONFIANCE = { true: ', il était sûr', false: ", il n'était pas sûr" };

function resultatsPretest({ score, page, questions = [] }, { objectifs = [], cadrage = null } = {}) {
  const { justes, total } = compterJustes(questions);
  const lignes = [`Résultats du Pré-test (hors score) : ${page || 'page inconnue'}, ${total ? `${pluriel(justes, 'question juste')} sur ${total}` : `${score} %`}.`];
  lignes.push(...questions.filter((q) => !q.bonus).map((q) => `- « ${q.enonce} »${numerosObjectifs(q.objectifs)} : ${q.juste ? 'juste' : `il a choisi « ${q.choisie} », la bonne réponse était « ${q.bonne} »`}${CONFIANCE[q.sur] ?? ''}.`));
  const aConfirmer = objectifs.flatMap((o, i) => (o.aConfirmer ? [numeroObjectif(o, i)] : []));
  if (aConfirmer.length) lignes.push(`À confirmer : ${aConfirmer.join(', ')} (Objectifs réussis au Pré-test, pas encore atteints) : aborde-les plus vite, sans les sauter, un vrai quiz doit les confirmer.`);
  if (cadrage?.deja) lignes.push(`Avant le Pré-test, il pensait : ${QUESTIONS_CADRAGE.deja.question} ${QUESTIONS_CADRAGE.deja.reponses[cadrage.deja]}.`);
  return lignes.join('\n');
}

// Résultats du Point (#292), pour le prof : texte commun à toute consigne qui les reçoit. `reussies` : les énoncés réussis ;
// `ratees` : { enonce, choisie?, bonne }. Quelques réponses d'un Point ne disent pas ce que l'élève sait de la notion
// entière : le texte interdit toute conclusion générale.
export function blocResultatsDuPoint({ notion, reussies = [], ratees = [] }) {
  const lignes = [`Résultats du Point sur « ${notion} » (hors score) :`];
  if (!reussies.length && !ratees.length) lignes.push("l'élève n'a pas encore répondu aux questions du Point.");
  if (reussies.length) lignes.push(`réussies : ${reussies.map((e) => `« ${e} »`).join(' ; ')}.`);
  if (ratees.length) lignes.push(`ratées : ${ratees.map((r) => `« ${r.enonce} » (${r.choisie ? `il a choisi « ${r.choisie} », ` : ''}la bonne réponse était « ${r.bonne} »)`).join(' ; ')}.`);
  lignes.push("Ces quelques réponses ne disent pas tout ce que l'élève sait ou ignore de la notion : n'en conclus rien de général (ni « il sait tout reconnaître », ni « il ne comprend rien »), appuie-toi seulement sur ce qui a été réussi ou raté.");
  return lignes.join('\n');
}

// Les questions du Point d'une notion (Banque de la Leçon, marqueur `point`, hors rétention), sous la forme de
// blocResultatsDuPoint : la dernière réponse de chaque question répondue.
export function resultatsDeQuestionsDuPoint(questions = []) {
  const reussies = [], ratees = [];
  for (const q of questions.filter((x) => estDeLaNotion(x) && x.journal?.length)) {
    const derniere = q.journal.at(-1);
    if (derniere.juste === true) reussies.push(q.contenu.enonce);
    else ratees.push({ enonce: q.contenu.enonce, ...(derniere.choisie && { choisie: derniere.choisie }), bonne: bonneReponse(q.contenu) });
  }
  return { reussies, ratees };
}

// Images retirées au tour précédent (adresse morte, fichier qui n'est pas une image…), signalées une seule fois au prof.
export function consigneImagesRetirees(retirees = []) {
  if (!retirees.length) return [];
  return [
    `Images retirées par l'appli au tour précédent (leur légende est restée dans la page) :`,
    ...retirees.map(({ url, page, raison }) => `- ${url}${page ? ` (${page})` : ''} : ${raison}`),
    `Remplace chacune par une autre image qui marche (déclarée dans ${MANIFESTE_IMAGES}) ou par un schéma SVG, et retire son entrée du manifeste.`,
    `Sur une page qui porte sur un objet, un lieu, une personne ou une œuvre réels, remplace-la par une autre photo : un schéma SVG n'y est permis que si tu ne trouves aucune photo qui marche, et la légende le dit alors.`,
    ...(retirees.some(({ raison }) => raison === IMAGE_TROP_LOURDE)
      ? [`Pour une image trop lourde, reprends l'image de partage déjà réduite de sa source (og:image, à défaut twitter:image), jamais le fichier original en pleine résolution.`]
      : []),
  ];
}

// Questions de quiz ignorées par le Kit dans les pages écrites au tour précédent (type inconnu, question mal formée,
// spec #48), signalées une seule fois au prof, discrètement : l'élève a eu le reste du quiz.
const ligneQuestionIgnoree = ({ page, id, position, raison }) => `- ${[page, id ?? (position && `question n° ${position}`)].filter(Boolean).join(', ')} : ${raison}`;
export function consigneQuestionsIgnorees(ignorees = []) {
  if (!ignorees.length) return [];
  return [
    `Questions ignorées par le Kit dans les pages du tour précédent (l'élève ne les a pas vues, le reste du quiz marche) :`,
    ...ignorees.map(ligneQuestionIgnoree),
    `Corrige-les dans la page d'après la documentation du Kit si c'est utile (sinon, soigne leur format dans tes prochaines pages).`,
  ];
}

// Schémas SVG des pages écrites au tour précédent qui seront mal lus (ticket #134, lib/schemas.js), signalés une seule
// fois au prof : la page n'a pas été modifiée, il décide s'il redessine le schéma.
const RAISONS_SCHEMA = { 'texte-trop-petit': 'texte trop petit', 'police-imposee': 'police imposée', 'couleur-en-dur': 'couleur en dur' };
export function consigneSchemasAReprendre(schemas = []) {
  if (!schemas.length) return [];
  return [
    `Schémas à reprendre dans les pages du tour précédent (l'appli ne les a pas modifiés) :`,
    ...schemas.map(({ page, figure, position, raison, detail }) =>
      `- ${page}, ${figure ? `figure « ${figure} »` : `figure n° ${position}`}, ${RAISONS_SCHEMA[raison] ?? raison} : ${detail}`),
    `Redessine-les d'après les repères de la consigne « Visuels » si c'est utile (sinon, applique-les dans tes prochaines pages).`,
  ];
}

// Pages trop longues et parties trop longues sans titre des pages écrites au tour précédent (ticket #156,
// lib/longueur.js), signalées une seule fois au prof : la page n'a pas été modifiée, il décide s'il la reprend.
const RAISONS_LONGUEUR = { 'page-trop-longue': 'page trop longue', 'partie-trop-longue': 'partie trop longue sans titre' };
export function consigneLongueursAReprendre(longueurs = []) {
  if (!longueurs.length) return [];
  return [
    `Pages à raccourcir ou à découper dans le tour précédent (l'appli ne les a pas modifiées) :`,
    ...longueurs.map(({ page, raison, detail }) => `- ${page}, ${RAISONS_LONGUEUR[raison] ?? raison} : ${detail}`),
    `Reprends-les d'après la consigne « Pages » si c'est utile (sinon, applique-la dans tes prochaines pages).`,
  ];
}

// Questions des pages écrites au tour précédent qui répètent une Question de la Banque (ticket #258, lib/repetees.js),
// signalées une seule fois au prof : la page n'a pas été modifiée. Une question ratée doit revenir sous une autre forme.
export function consigneQuestionsRepetees(repetees = []) {
  if (!repetees.length) return [];
  return [
    `Questions qui en répètent une autre de la Leçon dans les pages du tour précédent (l'appli ne les a pas modifiées) :`,
    ...repetees.map(({ page, id, origine }) => `- ${page}, ${id} : reprend ${origine.page}, ${origine.id} (« ${origine.enonce} »)`),
    `Dans tes prochaines pages, repose ces notions sous une autre forme (autre situation, autres éléments, autre format), jamais le même énoncé ni les mêmes éléments.`,
  ];
}

// Erreurs de forme des quiz des pages écrites au tour précédent (ticket #259, lib/controle-quiz.js), signalées une
// seule fois au prof : la page n'a pas été modifiée. Le prof ne peut pas tester son quiz, l'appli le fait pour lui.
const ERREURS_QUIZ = {
  'bonne-hors-reponses': () => '« bonne » ne désigne aucune des réponses',
  'bonne-en-liste': () => '« bonne » est une liste : un QCM attend un seul index, pas une liste',
  'plusieurs-bonnes': () => 'plusieurs bonnes réponses, une seule est attendue',
  'figure-absente': (e) => `figure « ${e.figure} » absente de la page`,
};
const ligneQuizMalForme = (e) => (e.raison === 'illisible'
  ? `- ${e.page} : quiz illisible (JSON mal formé), il ne s'affiche pas`
  : `- ${e.page}, ${e.id} : ${ERREURS_QUIZ[e.raison]?.(e) ?? e.raison}`);
const FORME_DU_QUIZ = `JSON valide, « bonne » = index d'une seule réponse, « figure » = id d'une figure du Kit de la même page`;
export function consigneQuizMalFormes(erreurs = []) {
  if (!erreurs.length) return [];
  return [
    `Erreurs de forme dans les quiz des pages du tour précédent (l'appli ne les a pas modifiées) :`,
    ...erreurs.map(ligneQuizMalForme),
    `Corrige-les si la page sert encore (sinon, évite-les dans tes prochaines pages) : ${FORME_DU_QUIZ}.`,
  ];
}

// Quiz à corriger avant que l'Élève voie la page (#328) : à la fin d'un tour, les questions ignorées par le Kit et les
// erreurs de forme du quiz des pages qu'il vient d'écrire, mêmes relevés et mêmes lignes que le signalement au tour
// suivant, envoyés au prof dans la même session pour une seule relance. Un quiz illisible, relevé des deux côtés, n'est
// cité qu'une fois. '' : rien à corriger.
export function consigneCorrectionQuiz(ignorees = [], malFormes = []) {
  const illisibles = new Set(malFormes.filter((e) => e.raison === 'illisible').map((e) => e.page));
  const lignes = [...ignorees.filter((q) => q.id || !illisibles.has(q.page)).map(ligneQuestionIgnoree), ...malFormes.map(ligneQuizMalForme)];
  if (!lignes.length) return '';
  return [
    `Quiz à corriger dans les pages que tu viens d'écrire, avant que l'élève les voie :`,
    ...lignes,
    `Corrige ces questions dans la page, d'après le format de chaque type de question (« Exemple exact » de ta consigne, documentation du Kit) : ${FORME_DU_QUIZ}. Ne change rien d'autre, et réponds en une phrase : l'élève ne lit pas ta réponse.`,
  ].join('\n');
}

// Questions les plus fragiles de la Leçon (spec #47, « Consignes du prof ») : celles de la Banque dont la probabilité
// de se souvenir aujourd'hui (`rappel`, exposé par la Leçon) est la plus basse, citées au début d'une nouvelle page pour
// que le prof puisse les réinjecter. L'espacement reste l'affaire de l'appli (ADR 0006) : c'est une piste, pas un
// ordre. Rien sans Questions (anciennes Leçons, quiz hors Kit).
export const QUESTIONS_FRAGILES = 3;
export function consigneQuestionsFragiles(questions = []) {
  const fragiles = questions.filter((q) => estActive(q) && Number.isFinite(q.rappel)).sort((a, b) => a.rappel - b.rappel).slice(0, QUESTIONS_FRAGILES);
  if (!fragiles.length) return [];
  return [
    `Questions les plus fragiles de la Leçon (l'élève risque le plus de les oublier) ; si c'est utile, repose-en une ou deux dans le quiz de la page, telles quelles ou reformulées, sans leur consacrer la page ni en faire un nouvel Objectif (les Révisions du jour les feront revenir) :`,
    ...fragiles.map((q) => `- « ${q.contenu.enonce} » (${q.page}) : ${Math.round(q.rappel * 100)} % de chances de s'en souvenir aujourd'hui`),
  ];
}

// Idées fausses récurrentes (spec #252, ticket #257) : pour une Question active (non signalée), la même réponse fausse
// choisie au moins FOIS_IDEE_FAUSSE fois, au quiz ou en Révision du jour, quel que soit le jour. Les réponses aux
// Variantes comptent par leur texte (`choisie`), avec celles de la Question d'origine. Au plus IDEES_FAUSSES_MAX, la
// plus récemment choisie d'abord. Calculées depuis le journal (ADR 0006), sans tour de plus. Seuil : hypothèse à
// mesurer (docs/cadres-scientifiques.md) ; le sens vient de l'apprentissage par l'erreur (Metcalfe 2017).
export const FOIS_IDEE_FAUSSE = 2;
export const IDEES_FAUSSES_MAX = 3;
export function ideesFaussesRecurrentes(questions = []) {
  const idees = [];
  for (const q of questions) {
    if (!estActive(q)) continue;
    const groupes = new Map();
    for (const r of q.journal ?? []) {
      if (r.juste !== false || r.jeNeSaisPas === true || typeof r.choisie !== 'string' || !r.choisie) continue;
      const g = groupes.get(r.choisie) ?? { fois: 0, derniere: '' };
      g.fois += 1;
      if (String(r.date) > g.derniere) g.derniere = String(r.date);
      groupes.set(r.choisie, g);
    }
    for (const [choisie, { fois, derniere }] of groupes) {
      if (fois >= FOIS_IDEE_FAUSSE) idees.push({ enonce: q.contenu?.enonce, page: q.page, choisie, fois, derniere });
    }
  }
  return idees.sort((a, b) => b.derniere.localeCompare(a.derniere)).slice(0, IDEES_FAUSSES_MAX);
}
export function consigneIdeesFausses(questions = []) {
  const idees = ideesFaussesRecurrentes(questions);
  if (!idees.length) return [];
  return [
    `Idées fausses récurrentes de l'élève (la même réponse fausse choisie plusieurs fois) ; si c'est utile, explique-les autrement dans la page :`,
    ...idees.map((i) => `- « ${i.enonce} » (${i.page}) : réponse fausse « ${i.choisie} » choisie ${i.fois} fois`),
  ];
}

// Questions signalées par l'élève (ticket #146) pas encore transmises : listées une seule fois au prof, avec l'énoncé,
// la bonne réponse et la raison choisie dans la liste fermée de l'appli. Il les réécrit dans une nouvelle page ou dit
// qu'elles sont justes ; l'appli lève le signalement quand le nouveau contenu arrive avec un score.
const bonneReponse = (contenu) => corriger(questionDuContenu(contenu), reponseAttendue(questionDuContenu(contenu))).bonne;
export const questionsASignaler = (questions = []) => questions.filter((q) => q.signalement && !q.signalement.transmis);
export function consigneQuestionsSignalees(questions = []) {
  const signalees = questionsASignaler(questions);
  if (!signalees.length) return [];
  return [
    `Questions signalées par l'élève (il les croit fausses ou peu claires ; l'appli ne les lui repose plus tant qu'elles ne sont pas revues) :`,
    ...signalees.map((q) => `- « ${q.contenu.enonce} » (${q.page}) : bonne réponse « ${bonneReponse(q.contenu)} » ; raison : ${raisonSignalement(q.signalement.raison)?.pourLeProf ?? q.signalement.raison}`),
    `Si c'est utile, réécris-les dans ta prochaine page (énoncé, bonne réponse ou image corrigés), ou dis simplement qu'elles sont justes.`,
  ];
}

// Suggestion de Leçon suivie (#297) : la page qu'écrit le prof commence par un exemple résolu sur ce que l'élève a raté
// aux questions du Point de cette notion. `questions` : celles de la suggestion (questionsDeLaSuggestion) ; rien si aucune
// n'a été ratée. Le texte des résultats est celui du Point (blocResultatsDuPoint), qui interdit toute conclusion générale.
export function consigneQuestionsPointRatees(questions = [], suggestion) {
  const { reussies, ratees } = resultatsDeQuestionsDuPoint(questions);
  if (!ratees.length) return [];
  return [
    blocResultatsDuPoint({ notion: suggestion.notion, reussies, ratees }),
    `L'élève vient travailler cette Leçon après ce Point : commence ta prochaine page par un exemple résolu, pas à pas, sur ce qui a été raté, avant le reste de la page.`,
  ];
}

// Un score récent, pour le prof : « 80 % (0002-page.html) le 2026-10-01 », marqué s'il vient du Pré-test.
export const resumeScore = (s) => `${s.score} %${s.page ? ` (${s.page})` : ''}${estPretest(s) ? ' (Pré-test, hors score)' : ''} le ${s.date.slice(0, 10)}`;

// Consigne Nombres (#260) : pour une Leçon de Mathématiques ou de Sciences, ou dont une Question contient un calcul
// (opération ou fraction entre nombres). Refaire le calcul à rebours : aucun cadre, hypothèse à mesurer (Questions
// signalées « la bonne réponse me semble fausse ») ; consigne seule, sans second appel de modèle (spec #252).
// Pas les dates, heures ni intervalles : « 3-6 », « 10:30 », « le 12/11 », « 12/11/2025 ». Le tiret et le deux-points
// ne comptent qu'entourés d'espaces (« 12 : 4 », « 7 - 2 ») ; la barre, hors date (deux barres, ou après le/du/au).
const CALCUL = /\d\s*[+×x*÷=]\s*\d|\d\s+[:−-]\s+\d|(?<![\d/]|\b(?:le|du|au)\s)\d+\s*\/\s*\d+(?![\d/])/i;
const texteDeQuestion = (q) => JSON.stringify(q?.contenu ?? {});
export function consigneNombres({ categorie, questions = [] } = {}) {
  const casNombres = categorie === 'Mathématiques' || categorie === 'Sciences' || questions.some((q) => CALCUL.test(texteDeQuestion(q)));
  if (!casNombres) return [];
  return [`Nombres : avant d'écrire la page, refais chaque calcul à rebours (le résultat redonne-t-il les données ?). Écris les résultats sous la forme que la page enseigne (« 1 chance sur 5 » plutôt que « 3/15 »). Une explication de calcul tient si on la lit seule, sans la page : elle redonne les nombres et l'opération.`];
}

// Préambule de relais : après la première Séance, chaque tour du prof démarre une session neuve (sans --resume).
// L'appli lui passe l'état qu'elle connaît ; le reste (mission, lesson.json) est dans les fichiers de teach.
// `resultatsQuiz: false` : les résultats du dernier quiz sont déjà dans la consigne (Rebond), on ne les répète pas.
export function preambuleRelais(lecon, { resultatsQuiz = true, signalements = true } = {}) {
  const { objectifs = [], scores = [], maitrise, ensuite, pages = [], messages = [], imagesRetirees = [], questionsIgnorees = [], schemasAReprendre = [], longueursAReprendre = [], questionsRepetees = [], quizMalFormes = [] } = lecon;
  const lignes = [
    `[Passage de relais de l'appli : tu reprends cette Leçon dans une session neuve, sans souvenir des tours précédents. Avant d'agir, relis MISSION.md et lesson.json du dossier courant, et au besoin les pages déjà créées.]`,
  ];
  if (pages.length) lignes.push(`Pages déjà créées (lessons/) : ${pages.join(', ')}.`);
  if (objectifs.length) {
    lignes.push(`Objectifs :`, ...objectifs.map((o, i) => `${numeroObjectif(o, i)}. ${o.texte} : ${o.atteint ? 'atteint' : o.aConfirmer ? 'à confirmer (réussi au Pré-test)' : 'pas encore atteint'}`));
  } else {
    lignes.push(`Cette Leçon n'a pas encore d'Objectifs : ajoute dans lesson.json la liste "objectifs", alignée sur les « Success looks like » de MISSION.md, et indique dans chaque quiz les numéros des Objectifs qu'il couvre.`);
  }
  if (scores.length) {
    const recents = scores.slice(-5).map(resumeScore);
    lignes.push(`Scores aux quiz : ${recents.join(' ; ')}.${maitrise ? ` Maîtrise : ${maitrise.pourcentage} %, ${maitrise.palier}.` : ''}`);
    if (resultatsQuiz) lignes.push(...consigneDernierQuiz(scores.at(-1), null, lecon));
    lignes.push(...consigneDifficulte(scores));
  }
  if (ensuite) lignes.push(`Titre annoncé pour la prochaine page : « ${ensuite} ».`);
  lignes.push(...consigneNombres(lecon));
  lignes.push(...consigneQuestionsFragiles(lecon.questions));
  lignes.push(...consigneIdeesFausses(lecon.questions));
  if (signalements) lignes.push(...consigneQuestionsSignalees(lecon.questions));
  lignes.push(...consigneImagesRetirees(imagesRetirees));
  lignes.push(...consigneQuestionsIgnorees(questionsIgnorees));
  lignes.push(...consigneSchemasAReprendre(schemasAReprendre));
  lignes.push(...consigneLongueursAReprendre(longueursAReprendre));
  lignes.push(...consigneQuestionsRepetees(questionsRepetees));
  lignes.push(...consigneQuizMalFormes(quizMalFormes));
  const dernier = messages.at(-1);
  if (dernier?.role === 'agent' && dernier.choix?.length) {
    lignes.push(`Ton dernier message à l'élève, auquel il répond : « ${dernier.texte} » (réponses proposées : ${dernier.choix.join(' | ')}).`);
  }
  return lignes.join('\n');
}

const resumeLecon =({ titre, categorie, maitrise: m }) =>
  `- ${titre} (${categorie}) : Maîtrise ${m ? `${m.pourcentage} %, ${m.palier}` : 'pas encore évaluée'}`;

// Cadrages des Leçons les plus récentes (les Leçons arrivent de la plus récente à la plus ancienne), pour les Propositions.
const CADRAGES_RECENTS = 5;
function resumeCadrages(lecons) {
  const cadrees = lecons.filter((l) => l.cadrage).slice(0, CADRAGES_RECENTS);
  if (!cadrees.length) return [];
  return [
    `Ce qu'il a répondu au Cadrage de ses Leçons récentes (pourquoi il apprend, ce qu'il en savait déjà), pour coller à ses envies :`,
    ...cadrees.map((l) => `- ${l.titre} : ${libellesCadrage(l.cadrage)}`),
  ];
}

// Tour hors Leçon : l'agent écrit les Propositions dans le dossier courant, sans skill teach.
// Nombre de Propositions réglé dans le profil, dont 2 au programme quel que soit leur type ; uniquement des originaux sans Leçon.
// `dejaProposes` : titres des derniers lots (« D'autres idées » seulement), du plus ancien au plus récent.
export function consignesPropositions(profil, lecons = [], dejaProposes = []) {
  const n = profil.nombrePropositions;
  const type = lecons.length ? `"type": "suite" ou "type": "original"` : `"type": "original"`;
  return [
    presentation(profil),
    ...(lecons.length
      ? [
          `Ses Leçons :`,
          ...lecons.map(resumeLecon),
          ...resumeCadrages(lecons),
          `Ton rôle : proposer à l'élève ${n} sujets de nouvelles Leçons libres, en choisissant toi-même combien de chaque type : des suites de ce qu'il a déjà étudié (approfondir, consolider ce qui n'est pas encore bien en tête, ou passer à l'étape suivante), et des sujets originaux, sans rapport avec ses Leçons, adaptés à son âge et à son niveau scolaire.`,
        ]
      : [`Ton rôle : proposer à l'élève ${n} sujets originaux de nouvelles Leçons libres, adaptés à son âge et à son niveau scolaire.`]),
    `Exactement 2 d'entre eux sont au programme scolaire officiel de ${profil.niveau} (Fédération Wallonie-Bruxelles) : des notions qu'il étudie ou va étudier en classe cette année. Une suite comme un sujet original peut être au programme. Appuie-toi sur tes connaissances et, au besoin, sur une recherche web.`,
    ...(dejaProposes.length
      ? [
          `Sujets déjà proposés à l'élève, du plus ancien au plus récent :`,
          ...dejaProposes.map((titre) => `- ${titre}`),
          `Il veut d'autres idées : ne reprends aucun de ces sujets, même reformulé. Privilégie d'autres matières (quand c'est possible, des catégories absentes du dernier lot, qui termine cette liste) et aborde chaque sujet sous d'autres angles (autre approche, autre format, autre facette du thème). Cela vaut aussi pour les suites : elles prolongent toujours ses Leçons, mais par un angle différent des suites déjà proposées.`,
        ]
      : []),
    NOTE_NUMERIQUE,
    `Varie les matières. Écris uniquement le fichier propositions.json dans le dossier courant, au format :`,
    `[{"titre": "<titre court>", "categorie": "<une de : ${categoriesDuNiveau(profil.niveau).join(', ')}>", "accroche": "<une phrase courte qui donne envie>", ${type}, "auProgramme": true ou false}]`,
    `Chaque accroche tutoie l'élève (« tu », « ton », « tes », jamais « vous » ni « vos ») : une phrase courte, adaptée à son âge, qui tient en deux lignes.`,
    `N'écris aucun autre fichier et ne pose pas de question : l'élève ne lit pas ta réponse.`,
  ].join('\n');
}

// Tour hors Séance des Variantes (#69) : l'agent lit questions-a-varier.json et écrit variantes.json dans le dossier
// courant, sans skill teach. L'appli valide ensuite chaque variante (lib/variantes.js) et écarte les mal formées.
export function consignesVariantes(profil) {
  return [
    presentation(profil),
    `Ton rôle : écrire des variantes de questions de quiz qu'il a déjà rencontrées, pour vérifier qu'il a compris et pas seulement retenu la phrase.`,
    `Le fichier questions-a-varier.json du dossier courant liste les questions : [{"cle", "type" (facultatif : "explication" pour une question « choisis la meilleure explication »), "enonce", "reponses", "bonne" (index de la bonne réponse), "raisons" (facultatif : pourquoi chaque réponse fausse est fausse), "explication", "image" (facultatif : description d'une image montrée avec la question, et aussi avec ses variantes), "figure" (facultatif : description, sa légende, d'une figure de la page montrée avec la question, et aussi avec ses variantes)}].`,
    `Pour chacune, écris ${VARIANTES_PAR_QUESTION} variantes : une autre formulation ou une autre situation qui teste exactement la même chose, avec la même bonne réponse en sens, de nouvelles réponses fausses plausibles (idées reçues ou erreurs fréquentes, de même longueur que la bonne), une courte raison pour chaque réponse fausse (\"raisons\", une liste de la longueur de \"reponses\", null pour la bonne réponse) et une courte explication. Pour une question "explication", chaque variante pose aussi un « pourquoi ? », avec une seule explication juste et des explications fausses plausibles. Jamais l'énoncé d'origine recopié, jamais de question bonus.`,
    `Écris uniquement le fichier variantes.json dans le dossier courant, au format :`,
    `{"<cle>": [{"enonce": "<question>", "reponses": ["<réponse>", …], "bonne": <index de la bonne réponse>, "raisons": [<pourquoi c'est faux, ou null pour la bonne réponse>, …], "explication": "<une phrase>"}, …]}`,
    `N'écris aucun autre fichier et ne pose pas de question : l'élève ne lit pas ta réponse.`,
  ].join('\n');
}

// Réglages du parent (ADR 0007) : `lire()` les renvoie, relus à chaque appel pour qu'un changement vaille dès le
// suivant. Le serveur le branche sur le store au démarrage ; sans lui (tests), le conseil s'applique.
let lireReglages = async () => ({});
export const definirLecteurReglages = (lire) => { lireReglages = lire; };

// `tache` : type de tâche du tour (lib/tache.js), gardé avec son coût ; avec les Réglages du parent, il fixe le
// Modèle, l'effort et le Modèle de secours passés à claude (Modèle selon la tâche, ADR 0005 et 0007).
// `kit` : le dossier du Kit (sa documentation et son code) lisible par l'agent ; par défaut avec le skill teach.
// `lectureSeule` : un dossier (celui d'une Leçon, pour le tour « carte ») que l'agent peut lire ; il n'écrit alors plus aucun fichier.
export async function lancerAgent({ cwd, prompt, sessionId, consignes, tache, teach = true, kit = teach, lectureSeule = null }) {
  validerTache(tache);
  // Cloisonnement : écriture dans le dossier de travail seulement (Leçon ou Propositions, acceptEdits), web autorisé pour sourcer
  // les leçons, aucun shell. Seuls les réglages utilisateur sont chargés (pour le plugin teach) : les élèves
  // vivent dans le dépôt, dont les réglages de projet autorisent des commandes git destructrices.
  const choix = modeleDeLaTache(tache, await lireReglages().catch(() => ({})));
  const args = [
    '-p', prompt,
    '--model', choix.modele,
    '--effort', choix.effort,
    '--fallback-model', choix.secours,
    '--output-format', 'json',
    '--permission-mode', 'acceptEdits',
    '--setting-sources', 'user',
    '--allowedTools', 'WebSearch,WebFetch',
    '--disallowedTools', lectureSeule ? 'Bash,PowerShell,Write,Edit,MultiEdit,NotebookEdit' : 'Bash,PowerShell',
    '--append-system-prompt', consignes,
  ];
  // Prompt système allégé : sections propres à la machine (cwd, env, git) hors du prompt système, et aucun serveur MCP
  // (le prof n'en utilise pas). Les réglages utilisateur restent : ils activent le plugin du skill teach.
  if (RELAIS) args.push('--exclude-dynamic-system-prompt-sections', '--strict-mcp-config');
  const dossierTeach = teach && trouverDossierTeach();
  if (dossierTeach) args.push('--add-dir', dossierTeach);
  if (kit) args.push('--add-dir', DOSSIER_KIT);
  if (lectureSeule) args.push('--add-dir', lectureSeule);
  if (sessionId) args.push('--resume', sessionId);

  return new Promise((resolve, reject) => {
    const child = spawn(CLAUDE_BIN, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), TIMEOUT_MS);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error(e.code === 'ENOENT'
        ? `Claude est introuvable : la commande « ${CLAUDE_BIN} » n'est pas installée ou pas dans le PATH du serveur. À signaler au parent.`
        : `Impossible de lancer Claude (${e.message})`));
    });
    child.on('close', () => {
      clearTimeout(timer);
      let data;
      try {
        data = JSON.parse(out);
      } catch {
        return reject(new Error(err.trim() || 'Réponse illisible de Claude'));
      }
      if (data.is_error) {
        // Un tour raté a pu coûter : son coût, s'il est connu, accompagne l'erreur (`erreur.cout`).
        const brut = typeof data.result === 'string' ? data.result : 'Erreur de Claude';
        const erreur = new Error(jetonRefuse(brut) ? `Le jeton de Claude est expiré ou révoqué : le parent doit en générer un nouveau et redémarrer l'appli. (${brut})` : brut);
        if (data.total_cost_usd !== undefined) erreur.cout = coutDuTour(data, tache);
        return reject(erreur);
      }
      resolve({ reponse: data.result, sessionId: data.session_id, cout: coutDuTour(data, tache) });
    });
  });
}
