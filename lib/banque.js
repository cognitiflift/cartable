// Banque de Questions d'une Leçon (spec #47, ticket #64 ; ADR 0006) : chaque Question de quiz de la Leçon, avec son
// contenu et le journal de toutes les réponses de l'Élève. Rangée par l'appli dans `questions.json` du dossier de la
// Leçon (jamais écrite par le prof) :
//   { "<page>#<id>": { id, page, contenu: { type?, enonce, …champs du type, explication, objectifs, image?, figure? }, journal: [réponse…], variantes?, lienFigure?, horsRevision? } }
// `contenu` (spec #48) : la question validée par le Kit, sans id ni bonus ; `type` absent pour un QCM (anciennes
// Banques comprises), sinon `trous`, `ordre`… avec ses champs (voir public/kit/v1/types/). C'est de quoi l'afficher et
// la corriger en Révision du jour (questionDuContenu).
// `image` (US25) : { src: '../images/<fichier>', alt }, seulement une image rapatriée dans la Leçon (une révision se
// fait hors ligne) ; une image encore distante n'est pas gardée.
// `figure` (spec #123, ticket #126) : copie de la figure du Kit de la page que la question désigne (son `figure` dans
// le quiz) : visuel, légende et crédit, passés par la liste blanche du Kit (extraireFigure,
// public/kit/v1/figure-logique.js). C'est un arbre, jamais du HTML. Une révision se fait hors ligne, et la page peut
// changer ou disparaître. Absente si la page n'a pas de figure du Kit avec cet id. Une Question peut garder `image` et
// `figure` : la figure l'emporte à l'affichage.
// `lienFigure: true` (ticket #127) : la Question est entrée ou a été mise à jour par un quiz depuis le lien `figure` ;
// sa figure, s'il y en a une, vient déjà de sa page. Une Question sans ce marqueur était dans la Banque avant ce lien :
// si elle renvoie à un visuel, elle reçoit la figure de sa page si elle n'en a qu'une (raccrocherFigures) ; sinon elle
// porte `horsRevision: true` : la Révision du jour ne la sert plus, sa mémoire et sa part de Maîtrise ne changent pas.
// Rejouée au quiz, elle perd `horsRevision` et prend `lienFigure`.
// Une réponse du journal : { date, juste, points?, sur?, jeNeSaisPas?, choisie?, origine: 'quiz' | 'revision', variante? }.
// `choisie` (#148) : le texte de la réponse fausse choisie « sûr » (QCM, sans détail propre à un format), seule à servir à
// repérer les Questions suspectes (lib/suspectes.js).
// `points` (spec #48) : crédit partiel d'une réponse pas entièrement juste (entre 0 et 1 exclus) ; `juste` reste faux.
// Le journal est la seule source de vérité : la mémoire de l'Élève (stabilité, difficulté, prochaine date) en est
// toujours recalculée, jamais rangée ici.
// Module pur : la lecture de la page et du fichier est dans lib/store.js.
import { lireQuiz, questionsIgnorees, estPartiel, typeDe, IMAGE_LOCALE_RE } from '../public/kit/v1/quiz-logique.js';
import { extraireFigure, figuresDuKit, textesDeTrous } from '../public/kit/v1/figure-logique.js';

// Contenu gardé d'une question validée par le Kit (lireQuiz) : tout sauf son id, son type QCM (implicite) et son
// marqueur bonus ; Objectifs résolus (`objectifs`) ; image seulement rapatriée dans la Leçon ; `figure` : la copie de
// la figure que la question désigne (figureDesignee), à la place de son id, ou rien si la page ne l'a pas.
export function contenuDeQuestion(q, objectifs, figure = null) {
  const { id, bonus, type, image, figure: _id, objectifs: _, ...champs } = q;
  return {
    ...(type && type !== 'qcm' && { type }), ...champs, objectifs,
    ...(IMAGE_LOCALE_RE.test(image?.src ?? '') && { image }),
    ...(figure && { figure }),
  };
}

// Copie sûre de la figure du Kit que désigne la question `q` (son `figure`) dans `html`, sa page ; null sinon.
export const figureDesignee = (html, q) => (q.figure ? extraireFigure(html, q.figure) : null);

// Noms de visuels qu'un énoncé peut désigner (spec #123, ticket #127), au singulier ou au pluriel, en mots entiers :
// « regarde » seul (« Pourquoi Persée regarde-t-il… ») ne désigne rien.
const VISUEL_RE = /(?<![\p{L}\p{N}])(?:sch[ée]mas?|photos?|photographies?|images?|dessins?|cartes?|frises?|tableaux?|textes?|cases?|figures?|illustrations?|graphiques?|croquis|diagrammes?)(?![\p{L}\p{N}])/iu;

// Vrai si l'énoncé renvoie à un visuel (schéma, photo, image, dessin, carte, frise, tableau, texte, case, figure…).
export const renvoieAUnVisuel = (enonce) => typeof enonce === 'string' && VISUEL_RE.test(enonce);

// Question d'avant le lien `figure` (ticket #127, sans `lienFigure`) encore à examiner : son énoncé renvoie à un
// visuel, elle n'a ni image ni figure, et elle n'a pas déjà été écartée.
const aRaccrocher = (q) => !q.lienFigure && !q.horsRevision && !q.contenu?.image && !q.contenu?.figure && renvoieAUnVisuel(q.contenu?.enonce);

// Pages d'origine (`page`, dans lessons/ de la Leçon) à lire pour raccrocherFigures : celles des Questions à examiner.
export const pagesARaccrocher = (banque = {}) => [...new Set(Object.values(banque).filter(aRaccrocher).map((q) => q.page))];

// Raccroche à chaque Question à examiner (voir aRaccrocher) la figure de sa page d'origine, si la page n'a qu'une
// seule figure du Kit (avec ou sans id). Sinon (aucune, plusieurs, page disparue), elle est marquée `horsRevision` :
// la Révision du jour ne la sert plus, mais son journal, donc sa mémoire et sa part de Maîtrise, ne changent pas.
// `pages` : { <page>: html | null } (voir pagesARaccrocher). Idempotente : relancée, elle renvoie la même Banque, ce qui
// évite de la réécrire. Une Question rejouée au quiz (ajouterReponsesDuQuiz) porte `lienFigure` : plus examinée.
export function raccrocherFigures(banque = {}, pages = {}) {
  let suivante = banque;
  for (const [cle, q] of Object.entries(banque)) {
    if (!aRaccrocher(q)) continue;
    const figures = figuresDuKit(pages[q.page]);
    if (suivante === banque) suivante = { ...banque };
    suivante[cle] = figures.length === 1 && figures[0]
      ? { ...q, contenu: { ...q.contenu, figure: figures[0] } }
      : { ...q, horsRevision: true };
  }
  return suivante;
}

// Question à corriger (voir corriger du Kit) d'après un contenu gardé : son type, QCM par défaut.
export const questionDuContenu = (contenu) => ({ ...contenu, type: typeDe(contenu) });

// Ce qui fait le sens d'une Question : son contenu sans explication, Objectifs, image ni figure, clés triées (comparable).
const sens = ({ explication, raisons, objectifs, image, figure, ...reste }) =>
  JSON.stringify(Object.keys(reste).sort().map((k) => [k, reste[k]]));

// Crédit partiel d'un résultat, s'il en a un (voir lireResultats du Kit).
const pointsPartiels = (r) => (estPartiel(r) ? { points: r.points } : {});

// Identifiant stable d'une Question dans sa Leçon : sa page et son identifiant dans la page.
export const cleQuestion = (page, id) => `${page}#${id}`;

export const QUIZ_RE = /<script\b[^>]*\bid=["']cartable-quiz["'][^>]*>([\s\S]*?)<\/script>/i;

// Textes des trous de la figure `id` de la page `html` : un schéma à trous (spec #287) les lit dans sa figure.
const textesDeFigure = (html) => (id) => textesDeTrous(extraireFigure(html, id));

// Quiz du Kit déclaré dans une Page de leçon (`<script type="application/json" id="cartable-quiz">`), validé comme le
// Kit le valide (lireQuiz). null sans quiz du Kit ou s'il est illisible (anciennes pages, au quiz écrit à la main).
export function quizDeLaPage(html) {
  const brut = QUIZ_RE.exec(String(html ?? ''))?.[1];
  if (!brut) return null;
  try {
    return lireQuiz(JSON.parse(brut), { textesDeFigure: textesDeFigure(html) });
  } catch {
    return null;
  }
}

// Questions du quiz du Kit d'une Page de leçon que le Kit n'affiche pas (type inconnu, mal formée…, spec #48), à
// signaler au prof : voir questionsIgnorees du Kit. Quiz illisible : signalé aussi. Sans quiz du Kit : rien.
export function questionsIgnoreesDeLaPage(html) {
  const brut = QUIZ_RE.exec(String(html ?? ''))?.[1];
  if (!brut) return [];
  try {
    return questionsIgnorees(JSON.parse(brut), { textesDeFigure: textesDeFigure(html) });
  } catch {
    return [{ raison: 'quiz illisible (JSON mal formé) : il ne s’affiche pas' }];
  }
}

// Ajoute à la Banque les réponses d'un quiz du Kit (`resultats` : résultats par question validés, voir
// lib/resultats.js) faites dans `page`, dont `quiz` est le quiz déclaré (quizDeLaPage). Une Question est créée à sa
// première réponse, puis son contenu suit la page ; ses réponses s'ajoutent à son journal. Hors Banque : les questions
// bonus (marquées par la page ou par le résultat), un quiz de Pré-test, et les résultats d'une question absente du
// quiz de la page (contenu inconnu). `nombreObjectifs` : seuls les numéros d'Objectifs existants sont gardés.
// `html` : la page elle-même, d'où vient la copie de la figure que désigne une question (figureDesignee).
// Renvoie une nouvelle Banque ; celle reçue n'est pas modifiée.
export function ajouterReponsesDuQuiz(banque = {}, { page, quiz, html = '', resultats = [], date, pretest = false, nombreObjectifs = Infinity }) {
  if (pretest || !quiz || quiz.pretest) return banque;
  const suivante = { ...banque };
  for (const r of resultats) {
    const q = quiz.questions.find((qq) => qq.id === r.id);
    if (!q || q.bonus || r.bonus) continue;
    const cle = cleQuestion(page, q.id);
    const objectifs = (q.objectifs ?? quiz.objectifs).filter((n) => n <= nombreObjectifs);
    const contenu = contenuDeQuestion(q, objectifs, figureDesignee(html, q));
    const reponse = {
      date, juste: r.juste, ...pointsPartiels(r),
      ...(typeof r.sur === 'boolean' && { sur: r.sur }),
      ...(r.jeNeSaisPas === true && { jeNeSaisPas: true }),
      ...(r.juste === false && r.sur === true && r.jeNeSaisPas !== true && !r.detail && typeof r.choisie === 'string' && r.choisie && { choisie: r.choisie }),
      origine: 'quiz',
    };
    const avant = banque[cle];
    // Question réécrite par le prof (énoncé, type ou champs du type : réponses, bonne réponse…) : ses Variantes (#69)
    // ne testent peut-être plus la même chose ; elles sont oubliées et pourront être redemandées.
    // Son contenu reprend celui de la page, figure comprise : écartée faute de visuel (#127), elle revient en Révision,
    // et `lienFigure` la soustrait à raccrocherFigures.
    // Rejouée avec un score, elle perd aussi son signalement (#146) : son contenu est celui que le prof a rendu.
    const { horsRevision, signalement, ...examinee } = avant ?? {};
    const { variantes, essaisVariantes, ...gardee } = examinee;
    const memeSens = avant && sens(avant.contenu) === sens(contenu);
    suivante[cle] = { ...(memeSens ? examinee : gardee), id: q.id, page, contenu, journal: [...(avant?.journal ?? []), reponse], lienFigure: true };
  }
  return suivante;
}

// Ajoute au journal de la Question `cle` une réponse de Révision du jour (#66), déjà corrigée par le serveur :
// { date, juste, points?, sur?, jeNeSaisPas?, variante? }. « Je ne sais pas » est faux, sans Confiance ni crédit
// partiel, comme dans le Kit.
// `variante` : index de la Variante (#69) à laquelle l'Élève a répondu ; sa réponse compte pour la Question d'origine.
// Renvoie une nouvelle Banque ; celle reçue n'est pas modifiée. Question inconnue : Banque inchangée.
export function ajouterReponseDeRevision(banque = {}, cle, { date, juste, points, sur, jeNeSaisPas = false, variante, choisie }) {
  const avant = banque[cle];
  if (!avant) return banque;
  const reponse = {
    date, juste: juste && !jeNeSaisPas, ...(!jeNeSaisPas && pointsPartiels({ juste, points })),
    ...(typeof sur === 'boolean' && !jeNeSaisPas && { sur }),
    ...(jeNeSaisPas && { jeNeSaisPas: true }),
    ...(!juste && sur === true && !jeNeSaisPas && typeof choisie === 'string' && choisie && { choisie }),
    origine: 'revision',
    ...(Number.isInteger(variante) && { variante }),
  };
  return { ...banque, [cle]: { ...avant, journal: [...avant.journal, reponse] } };
}

// Signale la Question `cle` (#146) : { raison, auteur: 'eleve', date }, `raison` de RAISONS_SIGNALEMENT. Une Question
// signalée sort des Révisions du jour, de la Maîtrise et de Retenu ; son journal reste entier. `transmis: true` s'ajoute
// quand le prof l'a reçue (préambule de relais), pour ne la lui donner qu'une fois. Signalée de nouveau : le signalement
// est remplacé et redevient à transmettre. Question inconnue : Banque inchangée.
export function signalerQuestion(banque = {}, cle, { raison, auteur, date }) {
  if (!banque[cle]) return banque;
  return { ...banque, [cle]: { ...banque[cle], signalement: { raison, auteur, date } } };
}

// Retire le signalement de la Question `cle` (#148, « Rétablir ») : rien d'autre ne change, sa mémoire se recalcule depuis
// son journal, resté entier. Question inconnue ou non signalée : Banque inchangée.
export function retablirQuestion(banque = {}, cle) {
  if (!banque[cle]?.signalement) return banque;
  const { signalement, ...question } = banque[cle];
  return { ...banque, [cle]: question };
}

// Marque `transmis` les signalements des Questions `cles` : le prof les a reçus.
export function transmettreSignalements(banque = {}, cles = []) {
  let suivante = banque;
  for (const cle of cles) {
    if (!banque[cle]?.signalement || banque[cle].signalement.transmis) continue;
    if (suivante === banque) suivante = { ...banque };
    suivante[cle] = { ...banque[cle], signalement: { ...banque[cle].signalement, transmis: true } };
  }
  return suivante;
}

// Questions de la Banque, telles que la Leçon les expose : dans l'ordre de leur première réponse.
export const questionsDeLaBanque = (banque = {}) => Object.values(banque);

// Rôles d'une question du Point (`point.role`) : la matière est soutenue ou en veille ; la question de rétention porte sur
// la notion de la semaine précédente. Un seul prédicat pour « question de la notion vue » (hors rétention).
export const ROLE_SOUTENIR = 'soutenir';
export const ROLE_VEILLE = 'veille';
export const ROLE_RETENTION = 'retention';
export const estDeLaNotion = (q) => Boolean(q.point) && q.point.role !== ROLE_RETENTION;

// Question active : non signalée (#146). Une Question signalée sort des Révisions, des Questions fragiles et du Retenu.
// Une Question du Point (#292, marqueur `point`) n'est pas active non plus : servie une fois, jamais dans la mémoire de la Leçon.
export const estActive = (q) => !q.signalement && !q.point;

// Dernière réponse (ms) à une question du Point, par catégorie : sert à tester d'abord les matières les moins récemment
// testées (Révision du jour, série du Point). `saufSemaine` : les questions de cette semaine n'y comptent pas. Jamais
// testée : la catégorie est absente.
export function derniersTestsDuPoint(questions = [], { saufSemaine } = {}) {
  const derniers = {};
  for (const q of questions) {
    if (!q.point || q.point.semaine === saufSemaine) continue;
    const t = Math.max(...(q.journal ?? []).map((r) => Date.parse(r.date)).filter((x) => !Number.isNaN(x)));
    if (Number.isFinite(t)) derniers[q.point.categorie] = Math.max(derniers[q.point.categorie] ?? -Infinity, t);
  }
  return derniers;
}

// Question du Point (#292) jamais répondue : celle qu'une Révision du jour sert, une seule fois (#294). Répondue, elle sort
// de la révision, son journal gardé ; signalée ou hors révision, elle n'est pas servie non plus.
export const estPointAServir = (q) => Boolean(q.point) && !q.journal?.length && !q.signalement && !q.horsRevision;

// Formats du Kit refusés au Point : « schema » demande une figure de page (le Point n'en a pas) ; « devoile » est une
// auto-évaluation, alors que le Point mesure ce que l'élève sait.
export const FORMATS_HORS_POINT = ['schema', 'devoile'];

// Quiz du Kit écrit par l'agent pour le Point (questions-point.json), validé comme le Kit le valide, sans les formats
// hors Point ; null s'il est illisible ou s'il ne lui reste aucune question.
export function quizDuPoint(brut) {
  try {
    const quiz = lireQuiz(brut);
    const questions = (quiz?.questions ?? []).filter((q) => !FORMATS_HORS_POINT.includes(typeDe(q)));
    return questions.length ? { ...quiz, questions } : null;
  } catch {
    return null;
  }
}

// Questions du Point (#292) : le nouveau chemin d'entrée dans la Banque, sans Page de leçon. `quiz` : le quiz du Kit que
// l'agent a écrit (lireQuiz), `page` : la page virtuelle de la semaine (aucun fichier dans lessons/), `role` : 'veille' ou
// 'soutenir'. Une entrée par question, sans journal, marquée `point` { semaine, categorie, role, date?, reserve? } (`date` : celle de la confirmation du Point, ISO) ; les
// `nRetention` dernières questions sont celles de la rétention (rôle 'retention', notion de la semaine précédente) ; parmi
// les autres, un rôle `veille` garde les `nReserve` dernières en réserve (posées après une erreur seulement). Le bonus est
// refusé. `lienFigure` les soustrait à raccrocherFigures (aucune page où chercher un visuel). Idempotente : une Question
// déjà entrée (même page et même id) est laissée telle quelle. Renvoie une nouvelle Banque.
export function ajouterQuestionsDuPoint(banque = {}, { page, quiz, semaine, categorie, role, date, nReserve = 2, nRetention = 0 }) {
  const questions = (quiz?.questions ?? []).filter((q) => !q.bonus);
  const nPrincipales = questions.length - Math.min(nRetention, questions.length);
  const suivante = { ...banque };
  questions.forEach((q, i) => {
    const cle = cleQuestion(page, q.id);
    if (Object.hasOwn(suivante, cle)) return;
    const retention = i >= nPrincipales;
    const reserve = !retention && role === ROLE_VEILLE && i >= nPrincipales - nReserve;
    suivante[cle] = {
      id: q.id, page, contenu: contenuDeQuestion(q, q.objectifs ?? []), journal: [], lienFigure: true,
      point: { semaine, categorie, role: retention ? ROLE_RETENTION : role, ...(date && { date }), ...(reserve && { reserve: true }) },
    };
  });
  return suivante;
}
