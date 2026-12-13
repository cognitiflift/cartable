import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { resultatQuiz } from './resultats.js';
import { cumulerCouts } from './cout.js';
import { HttpError } from './http-error.js';
import { ecartPretest } from './pretest.js';
import { decisionDeRecalage } from './recaler-objectifs.js';
import { estPretest, estScoreDuPoint, objectifsScolairesAtteints, horsPretest, QUIZ_REUSSI, defiReussi, questionsSansPoint, objectifsAtteints, etatObjectifs, STABILITE_RETENU } from './objectifs.js';
export { estPretest, horsPretest, QUIZ_REUSSI, defiReussi, questionsSansPoint, objectifsAtteints, etatObjectifs, STABILITE_RETENU };
import { compterJustes, corriger, estPartiel, raisonSignalement } from '../public/kit/v1/quiz-logique.js';
import { estActive, ROLE_SOUTENIR, quizDeLaPage, ajouterReponsesDuQuiz, ajouterQuestionsDuPoint, quizDuPoint, questionsDeLaBanque, cleQuestion, ajouterReponseDeRevision, questionDuContenu, questionsIgnoreesDeLaPage, pagesARaccrocher, raccrocherFigures, signalerQuestion, retablirQuestion, transmettreSignalements } from './banque.js';
import { problemesDesSchemas } from './schemas.js';
import { problemesDeLongueur } from './longueur.js';
import { questionsRepetees } from './repetees.js';
import { erreursDuQuiz } from './controle-quiz.js';
import { memoireDeQuestion, derniereReponseARevoir, comparerPlanificateurs } from './memoire.js';
import { jourLocal, joursAvant } from './jour.js';
import { MODES_OBJECTIF, MINUTES_PROPOSEES, MINUTES_DEFAUT } from './temps-actif.js';
import { lireVariantes, questionsAVarier, noterDemande, demandeDeVariantes, rattacherVariantes } from './variantes.js';
import { questionsPourAcquis, cheminVersAcquis } from './vers-acquis.js';
import { pagesDuPoint, marquerBanque, pagesDeSondage, sansMessagesDuPoint, sansScoresDesPages, migrerPoint } from './migration-point.js';
import { reglageValide, reglagesValides, egalAuConseil } from './modele.js';
import { TACHES } from './tache.js';

export { HttpError };

export const NIVEAUX = [
  ...[1, 2, 3, 4, 5, 6].map((n) => `Primaire ${n}`),
  ...[1, 2, 3, 4, 5, 6].map((n) => `Secondaire ${n}`),
  'Autre',
];

export const NOMBRE_PROPOSITIONS_DEFAUT = 4;

const HISTORIQUE_PROPOSITIONS_MAX = 10; // titres retenus pour « D'autres idées »

export const CATEGORIES = ['Français', 'Mathématiques', 'Sciences', 'Histoire', 'Géographie', 'Langues', 'Arts', 'Numérique', 'Autre'];

const JOUR_MS = 86_400_000;

// Maîtrise (spec #47, ticket #67) : pour une Leçon qui a des Questions (Banque, lib/banque.js), moyenne de la
// probabilité de se souvenir de chacune (`rappel`, calculé à `maintenant` depuis son journal par lib/memoire.js, voir
// lireLecon ; la date de contrôle n'y change rien, elle ne déplace que la prochaine révision) : elle baisse
// vite pour ce qui vient d'être raté, doucement pour ce qui a été bien révisé. Une Question dont la dernière réponse est
// « à revoir » compte 0 jusqu'à une réponse juste ou juste en partie (ADR 0006, mise à jour du 2026-10-15) : juste
// après la correction, la courbe d'oubli la donnerait sue. Sans Questions (anciennes Leçons, quiz hors Kit) : moyenne des 3 derniers scores, moins 10 points par semaine entière sans quiz au-delà de 3 semaines.
// Palier de Maîtrise d'après le pourcentage et l'état des Objectifs (voir palierDeMaitrise). null = pas encore évaluée.
// Le Pré-test n'y entre pas.
export function calculerMaitrise(tous = [], maintenant = Date.now(), questions = [], objectifs = []) {
  const rappels = questions.filter((q) => Number.isFinite(q.rappel)).map((q) => (derniereReponseARevoir(q.journal) ? 0 : q.rappel));
  const pourcentage = rappels.length ? Math.round((100 * rappels.reduce((a, b) => a + b, 0)) / rappels.length) : maitriseDesScores(tous, maintenant);
  if (pourcentage === null) return null;
  return { pourcentage, palier: palierDeMaitrise(pourcentage, objectifs) };
}

// Paliers de Maîtrise, en mots de mémoire (spec #84) : à revoir sous 50 %, à consolider de 50 % à moins de 80 %,
// bien en tête à 80 % ou plus. Acquis (#88) : 80 % ou plus et tous les Objectifs Retenus, au moins un ; une Leçon sans
// Objectifs plafonne à bien en tête. `objectifs` : leur état tel que la Leçon l'expose (etatObjectifs). Rien n'est
// stocké : une Leçon acquise puis oubliée redescend d'elle-même.
export const SEUIL_A_CONSOLIDER = 50; // en %
export const SEUIL_BIEN_EN_TETE = 80; // en %, aussi le seuil des Questions fragiles de la Vue parent (lib/parent.js)
export function palierDeMaitrise(pourcentage, objectifs = []) {
  if (pourcentage < SEUIL_A_CONSOLIDER) return 'à revoir';
  if (pourcentage < SEUIL_BIEN_EN_TETE) return 'à consolider';
  return objectifs.length > 0 && objectifs.every((o) => o.retenu) ? 'acquis' : 'bien en tête';
}

// Calcul d'avant la Banque de Questions, gardé tel quel pour les Leçons sans Questions. null sans score.
function maitriseDesScores(tous, maintenant) {
  const scores = horsPretest(tous);
  if (scores.length === 0) return null;
  const derniers = scores.slice(-3);
  const moyenne = derniers.reduce((total, s) => total + s.score, 0) / derniers.length;
  const joursSansQuiz = (maintenant - Date.parse(scores.at(-1).date)) / JOUR_MS;
  const penalite = joursSansQuiz > 21 ? 10 * Math.floor((joursSansQuiz - 21) / 7) : 0;
  return Math.max(0, Math.round(moyenne - penalite));
}

// Niveau de Leçon (Leçon libre) : Objectifs atteints + 1. null sans Objectifs ou pour une Leçon de révision.
export function niveauLecon(objectifs = [], mode) {
  if (mode !== 'libre' || objectifs.length === 0) return null;
  return objectifs.filter((o) => o.atteint).length + 1;
}

// Les questions d'une notion d'une Matière à soutenir au Point (#294), d'après la Banque : tant qu'une n'est pas répondue,
// null ; sinon { semaine, categorie, score (% de réponses justes, dernière réponse de chaque), objectifs (numéros couverts) }.
function resultatDeLaNotionSoutenue(banque, { semaine, categorie }) {
  const siennes = banque.filter((q) => q.point?.role === ROLE_SOUTENIR && q.point.semaine === semaine && q.point.categorie === categorie);
  if (!siennes.length || siennes.some((q) => !q.journal.length)) return null;
  const justes = siennes.filter((q) => q.journal.at(-1).juste === true).length;
  return { semaine, categorie, score: Math.round((100 * justes) / siennes.length), objectifs: [...new Set(siennes.flatMap((q) => q.contenu?.objectifs ?? []))] };
}

// Liste d'Objectifs écrite par l'agent dans lesson.json ; absente ou mal formée = pas d'Objectifs.
const objectifsValides = (brut) =>
  Array.isArray(brut) && brut.every((o) => typeof o === 'string' && o.trim()) ? brut.map((o) => o.trim()) : [];

// Titre de la page que le prof prévoit ensuite (Leçon libre seulement), écrit dans lesson.json quand il crée une page.
// Anciennes Leçons, sans ce champ : le titre annoncé par la ligne ENSUITE du dernier Retour de quiz. Sinon null.
const ENSUITE_MAX = 120;
export function ensuiteLecon(meta, messages = [], mode) {
  if (mode !== 'libre') return null;
  const ecrit = typeof meta?.ensuite === 'string' ? meta.ensuite.trim() : '';
  if (ecrit && ecrit.length <= ENSUITE_MAX) return ecrit;
  return messages.findLast((m) => m.retourQuiz)?.retourQuiz.ensuite ?? null;
}

// Numéros d'Objectifs couverts par un quiz : entiers existants seulement, sans doublon.
const numerosValides = (brut, nombre) =>
  Array.isArray(brut) ? [...new Set(brut.filter((n) => Number.isInteger(n) && n >= 1 && n <= nombre))] : [];

// Dépassement réussi : dans un même quiz, autant de questions bonus réussies que min(2, total). Une page à 1 question
// bonus (#128) la demande réussie ; les anciennes pages à 2 ou 3, et les résultats sans total, en demandent 2.
const BONUS_REQUIS_ANCIENNES_PAGES = 2;
export function depassementReussi(bonus) {
  const reussies = bonus?.reussies ?? 0;
  const total = bonus?.total ?? BONUS_REQUIS_ANCIENNES_PAGES;
  return reussies > 0 && reussies >= Math.min(BONUS_REQUIS_ANCIENNES_PAGES, total);
}

// Récompenses par Page de leçon (Étoiles en Leçon libre, Dépassements réussis) : une au plus par page, datée par le premier score
// qui l'a gagnée, dans l'ordre où elles ont été gagnées. Ne comptent ni le Pré-test, ni les quiz faits en Révisant une
// Leçon libre (la révision n'y rapporte rien) ; en Leçon de révision, ceux faits en Révisant comptent. Un ancien score
// sans page compte comme une page à lui seul. `gagne(score)` : le score rapporte-t-il la récompense ?
function recompensesDesPages(scores = [], mode, gagne) {
  const vues = new Set();
  const recompenses = [];
  scores.forEach((s, i) => {
    if (estPretest(s) || (mode === 'libre' && s.reviser) || !gagne(s)) return;
    const cle = s.page ?? `#${i}`;
    if (vues.has(cle)) return;
    vues.add(cle);
    recompenses.push({ page: s.page ?? null, date: s.date ?? null });
  });
  return recompenses;
}

// Dépassements réussis d'une Leçon, dans les deux modes : une par page dont un quiz compte un Dépassement réussi.
// Ils ne rapportent rien à compter, mais font monter 🚀 Curieux et ses badges surprise. [{ page, date }]
export const depassementsDesPages = (scores = [], mode) => recompensesDesPages(scores, mode, (s) => depassementReussi(s.bonus));

// Clés des trois Étoiles, dans leur ordre d'affichage et d'annonce.
export const ETOILES = ['quiz', 'bonus', 'defi'];

// Étoiles d'une Leçon libre : une par page dont un quiz est réussi, sans maximum. [{ page, date }] ; vide en Leçon de
// révision, qui a ses 3 Étoiles nommées.
export const etoilesDesPages = (scores = [], mode) =>
  mode === 'libre' ? recompensesDesPages(scores, mode, (s) => s.score >= QUIZ_REUSSI) : [];

// Étoiles d'une Leçon, acquises pour toujours, indépendantes de la Maîtrise. En Leçon libre : leur nombre (voir
// etoilesDesPages). En Leçon de révision, les 3 Étoiles nommées : quiz = un score hors Défi réussi ; bonus = un
// Dépassement réussi ; defi = Leçon terminée.
export function etoilesLecon(tous = [], terminee, mode) {
  if (mode === 'libre') return etoilesDesPages(tous, mode).length;
  const scores = horsPretest(tous);
  return {
    quiz: scores.some((s) => s.defi !== true && s.score >= QUIZ_REUSSI),
    bonus: scores.some((s) => depassementReussi(s.bonus)),
    defi: Boolean(terminee),
  };
}

// Étoiles gagnées entre deux états, dans l'ordre quiz, bonus, defi. En Leçon libre (nombres d'Étoiles) : « page » une
// fois par Étoile gagnée.
export const nouvellesEtoiles = (avant, apres) => (typeof apres === 'number'
  ? Array(Math.max(0, apres - (avant ?? 0))).fill('page')
  : ETOILES.filter((e) => apres?.[e] && !avant?.[e]));

// Étoiles annoncées par un Retour de quiz : gagnées depuis les Retours de quiz précédents. `dejaComptes` : nombre de
// scores déjà pris en compte par ces Retours ; `terminee` / `termineeApres` : date de fin avant et après ce Retour.
// Un Retour sans score enregistré avant lui n'annonce donc rien pour les scores, et un score dont le Retour a échoué
// est annoncé au Retour suivant.
export function etoilesGagnees({ scores = [], dejaComptes, terminee, termineeApres, mode }) {
  return nouvellesEtoiles(etoilesLecon(scores.slice(0, dejaComptes), terminee, mode), etoilesLecon(scores, termineeApres, mode));
}

// Rebonds proposés à l'Élève : déduits du Retour de quiz, tant qu'il est le dernier message (pas encore choisi).
// Après le Défi réussi qui a terminé la Leçon : « Réviser » (plus de « Nouveau défi »).
// Après le premier Pré-test : « Commencer » seulement (un Pré-test refait ensuite n'en propose aucun).
const REBONDS_PROPOSES = { revoir: ['revoir'], defi: ['defi'], suivante: ['suivante'], terminee: ['reviser'], commencer: ['commencer'] };

// Leçon libre laissée plus d'une semaine (`dernierePage` : date, en ms, de sa page la plus récente) : « Réviser »
// s'ajoute à « Étape suivante ».
const PAUSE_AVANT_REVISER_MS = 7 * JOUR_MS;

export function rebondsProposes(messages = [], dernierePage = null, maintenant = Date.now()) {
  const action = messages.at(-1)?.retourQuiz?.action;
  if (!Object.hasOwn(REBONDS_PROPOSES, action ?? '')) return [];
  const laissee = action === 'suivante' && dernierePage !== null && maintenant - dernierePage > PAUSE_AVANT_REVISER_MS;
  return [...REBONDS_PROPOSES[action], ...(laissee ? ['reviser'] : [])];
}

// Fichiers d'une Leçon gérés par l'appli seule, hors du dossier d'une page préparée (#74) : état, Banque de Questions,
// dossier des Variantes et compte des échecs passagers de téléchargement d'images.
const FICHIERS_DE_L_APPLI = ['etat.json', 'questions.json', 'variantes', 'point', 'images-echecs.json'];
const DOSSIER_SOURCES = 'sources'; // Documents source d'une Leçon de révision
const PREPARATIONS_GARDEES = 50; // issues des pages préparées gardées par Élève

const EXTENSIONS_SOURCE =['.pdf', '.jpg', '.jpeg', '.png', '.webp'];
const PSEUDO_RE = /^[\p{L}\p{N}-]{2,20}$/u;
const ID_MAX = 60;
const ID_RE = new RegExp(`^[a-z0-9-]{1,${ID_MAX}}$`);

// Grille commune de la S1 (FAQ de la réforme S1, mars 2026 ; spec #242, « Programme »), reprise aussi en S2 et S3
// (tronc commun) ; plus l'accompagnement personnalisé, sans résultat au bulletin. « Autre » pour les intitulés hors grille.
export const GRILLE_TRONC_COMMUN = ['Français', 'Mathématiques', 'Langue moderne', 'FHGES', 'Sciences', 'Éducation physique et à la santé',
  'Cours philosophiques', 'Formation numérique', 'Éducation culturelle et artistique', 'Formation manuelle, technique et technologique', 'Autre'];

const CATEGORIES_CONNUES = new Set([...CATEGORIES, ...GRILLE_TRONC_COMMUN]);
const ID_ATTENDU_RE = /^[a-z0-9]+(-[a-z0-9]+)*-\d{2}$/;
// Épingles du parent (#284) : au plus EPINGLES_MAX attendus par Catégorie, sous « Choisi pour toi ». Règle appliquée par
// basculerEpingle (lib/programme.js), avec son message ; le Profil la revérifie.
export const EPINGLES_MAX = 3;
const epinglesValides = (e) => !!e && typeof e === 'object' && !Array.isArray(e)
  && Object.entries(e).every(([c, ids]) => CATEGORIES_CONNUES.has(c) && Array.isArray(ids) && ids.length <= EPINGLES_MAX
    && ids.every((id) => typeof id === 'string' && ID_ATTENDU_RE.test(id)) && new Set(ids).size === ids.length);

// Propositions de Bilan du parent (#354) : au plus une par Catégorie, { perimetre: 'matiere' | 'theme', theme?, date } ; elles ne
// comptent pas dans les épingles. Règles de remplacement : lib/bilan.js (proposerBilan).
const THEME_PROPOSITION_MAX = 200;
const propositionsBilanValides = (e) => !!e && typeof e === 'object' && !Array.isArray(e)
  && Object.entries(e).every(([c, p]) => CATEGORIES_CONNUES.has(c) && !!p && typeof p === 'object' && Number.isFinite(Date.parse(p.date))
    && (p.perimetre === 'matiere' ? p.theme === undefined : p.perimetre === 'theme' && typeof p.theme === 'string' && p.theme.length > 0 && p.theme.length <= THEME_PROPOSITION_MAX));

// Catégories du Niveau de scolarité : les intitulés officiels en S1 à S3, celles de base sinon.
export const categoriesDuNiveau = (niveau) => (/^Secondaire [123]$/.test(niveau ?? '') ? GRILLE_TRONC_COMMUN : CATEGORIES);

// Une Leçon garde l'intitulé officiel de sa matière (FHGES…) : toute Catégorie de base ou de la grille est valide,
// même si le Niveau de l'Élève a changé depuis.
const categorieValide = (categorie) => (CATEGORIES.includes(categorie) || GRILLE_TRONC_COMMUN.includes(categorie) ? categorie : 'Autre');

export function slugify(pseudo) {
  return pseudo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

const LIGATURES = { œ: 'oe', æ: 'ae', ß: 'ss' };
const slugSujet = (sujet) =>
  slugify(sujet).replace(/[œæß]/g, (l) => LIGATURES[l]).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lecon';

// Coupe un slug à `max` caractères, de préférence sur un tiret.
function tronquer(nom, max) {
  if (nom.length <= max) return nom;
  const tiret = nom.lastIndexOf('-', max);
  return tiret > 0 ? nom.slice(0, tiret) : nom.slice(0, max);
}

// `elevesDir` : le dossier qui contient les Espaces personnels des Élèves.
export function createStore(elevesDir) {
  const readJson = async (file, fallback) => {
    try {
      return JSON.parse(await fs.readFile(file, 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT') return fallback;
      throw e;
    }
  };
  // Écriture d'un coup (fichier temporaire puis renommage) : une lecture simultanée, par exemple la date de contrôle lue
  // pendant qu'un score réécrit etat.json, ne tombe jamais sur un fichier vide ou à moitié écrit. Nom temporaire
  // unique : deux écritures simultanées du même fichier ne se marchent pas dessus.
  let ecritures = 0;
  const writeJson = async (file, data) => {
    const tmp = `${file}.${process.pid}-${++ecritures}.tmp`;
    try {
      await fs.writeFile(tmp, JSON.stringify(data, null, 2));
      await fs.rename(tmp, file);
    } catch (e) {
      await fs.rm(tmp, { force: true });
      throw e;
    }
  };

  const reglagesFile = path.join(elevesDir, 'reglages.json'); // Réglages du parent (#327), à côté des Élèves
  const lireReglages = async () => reglagesValides(await readJson(reglagesFile, {}).catch(() => ({})));

  // Banque de Questions de la Leçon (voir lib/banque.js), rangée par l'appli ; Leçons sans quiz du Kit : vide.
  const banqueFile = (dir) => path.join(dir, 'questions.json');
  const lireBanque = (dir) => readJson(banqueFile(dir), {}).catch(() => ({}));
  // Modifications d'un même fichier une à une (#66) : un score de quiz et des réponses de Révision du jour simultanés
  // lisent puis réécrivent le même fichier ; sans file d'attente, l'un effacerait ce qu'a écrit l'autre.
  // `operation()` lit, modifie et réécrit le fichier `file` ; elle ne commence qu'à la fin de la précédente.
  const filesDAttente = new Map(); // fichier → fin de la dernière opération en attente sur lui
  const unAUn = (file, operation) => {
    const resultat = (filesDAttente.get(file) ?? Promise.resolve()).then(operation);
    const terminee = resultat.catch(() => {});
    filesDAttente.set(file, terminee);
    terminee.then(() => filesDAttente.get(file) === terminee && filesDAttente.delete(file));
    return resultat;
  };
  // Modification de la Banque d'une Leçon : `modifier(banque)` renvoie [nouvelle Banque, résultat].
  const modifierBanque = (dir, modifier) => unAUn(banqueFile(dir), async () => {
    const avant = await lireBanque(dir);
    const [apres, resultat] = await modifier(avant);
    if (apres !== avant) await writeJson(banqueFile(dir), apres);
    return resultat;
  });
  // Nom de fichier d'une page de la Leçon (lessons/<page>), sans chemin : null sinon.
  const nomDePage = (page) => (typeof page === 'string' && /^[^/\\]+\.html$/.test(page) && !page.startsWith('.') ? page : null);
  // Banque lue après avoir raccroché aux Questions d'avant le lien `figure` la figure de leur page (ticket #127, voir
  // raccrocherFigures). Faite à chaque lecture, elle ne lit des pages et ne réécrit la Banque que s'il reste des
  // Questions à examiner : une seule fois par Question.
  const lireBanqueRaccrochee = (dir) => modifierBanque(dir, async (banque) => {
    const noms = pagesARaccrocher(banque);
    if (!noms.length) return [banque, banque];
    const html = await Promise.all(noms.map((p) => (nomDePage(p) ? fs.readFile(path.join(dir, 'lessons', p), 'utf8').catch(() => null) : null)));
    const suivante = raccrocherFigures(banque, Object.fromEntries(noms.map((p, i) => [p, html[i]])));
    return [suivante, suivante];
  });

  const eleveDir = (slug) => {
    if (!ID_RE.test(slug)) throw new HttpError(400, 'Pseudo invalide');
    return path.join(elevesDir, slug);
  };
  const leconDir = (slug, id) => {
    if (!ID_RE.test(id)) throw new HttpError(400, 'Identifiant de leçon invalide');
    return path.join(leconsDir(slug), id);
  };
  const leconsDir = (slug) => path.join(eleveDir(slug), 'lecons');
  const propositionsDir = (slug) => path.join(eleveDir(slug), 'propositions');
  const historiquePropositionsFile = (slug) => path.join(eleveDir(slug), 'historique-propositions.json');
  // Fichiers du Coût des tours hors Leçon, un par Type de tâche (deux tours de tâches différentes peuvent écrire en
  // même temps) ; noms gardés, les données existantes les lisent. Lus par lireCouts et par lireToursDuProf.
  const FICHIERS_COUT_HORS_LECON = { propositions: 'couts-propositions.json', variantes: 'couts-variantes.json', bulletin: 'couts-bulletins.json', emploiDuTemps: 'couts-emploi-du-temps.json', point: 'couts-point.json' };
  const lireFichiersDeCout = async (slug) => (await Promise.all(Object.values(FICHIERS_COUT_HORS_LECON).map((nom) => readJson(path.join(eleveDir(slug), nom), []).catch(() => [])))).flat();
  // Coût d'un tour hors Leçon, ajouté daté à son fichier de coûts (un fichier par tâche, lu par `couts`).
  const ajouterCout = (file, cout) => unAUn(file, async () => writeJson(file, [...(await readJson(file, [])), { date: new Date().toISOString(), ...cout }]));
  // Pages préparées à l'avance (#74) : un dossier de travail par Leçon, hors de la Leçon, et le journal de leur issue.
  const pagesPrepareesDir = (slug, id) => path.join(eleveDir(slug), 'pages-preparees', path.basename(leconDir(slug, id)));
  const preparationsFile = (slug) => path.join(eleveDir(slug), 'preparations.json');
  const empreintesPreparees = new Map(); // dossier de travail → empreintes de ses fichiers juste après la copie
  // Empreinte (SHA-1) de chaque fichier d'un dossier de travail : chemin relatif → empreinte. Hors Documents source
  // (le prof ne les écrit pas) et hors fichiers de l'appli.
  const empreintes = async (dir) => {
    const resultat = new Map();
    for (const relatif of await fs.readdir(dir, { recursive: true })) {
      const racine = relatif.split(path.sep)[0];
      if (FICHIERS_DE_L_APPLI.includes(racine) || racine === DOSSIER_SOURCES) continue;
      const fichier = path.join(dir, relatif);
      if (!(await fs.stat(fichier)).isFile()) continue;
      resultat.set(relatif, createHash('sha1').update(await fs.readFile(fichier)).digest('hex'));
    }
    return resultat;
  };

  // Identifiant lisible AAAA-MM-JJ-<nom>, suffixé -2, -3… si le dossier existe déjà.
  // mkdir sans `recursive` échoue sur un dossier existant : deux créations simultanées
  // ne visent donc jamais le même dossier.
  async function creerDossierLecon(slug, nom) {
    await fs.mkdir(leconsDir(slug), { recursive: true });
    const date = jourLocal(Date.now()); // jour local de création (pas UTC)
    for (let n = 1; ; n++) {
      const suffixe = n > 1 ? `-${n}` : '';
      const id = `${date}-${tronquer(nom, ID_MAX - date.length - 1 - suffixe.length)}${suffixe}`;
      const dir = leconDir(slug, id);
      try {
        await fs.mkdir(dir);
        return { id, dir };
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
      }
    }
  }

  // `lectureVoixHaute` (#76) : le Kit propose de lire la page et les questions avec la synthèse vocale de l'appareil.
  // `preparerPages` : page suivante préparée pendant le quiz (#74), active par défaut.
  // `objectifMode` et `objectifMinutes` (#243) : l'Objectif du jour se mesure en activité (défaut, et Profils existants)
  // ou en minutes de temps actif (MINUTES_PROPOSEES, 15 par défaut).
  function validerProfil({ age, niveau, nombrePropositions = NOMBRE_PROPOSITIONS_DEFAUT, lectureVoixHaute = false, espacementLettres = false, preparerPages = true, objectifMode = 'activite', objectifMinutes = MINUTES_DEFAUT, epreuvesRetirees = [], prerequisAcquis = false, epingles = {}, propositionsBilan = {} }) {
    const a = Number(age);
    if (!Number.isInteger(a) || a < 3 || a > 99) throw new HttpError(400, 'Âge invalide');
    if (!NIVEAUX.includes(niveau)) throw new HttpError(400, 'Niveau invalide');
    const n = Number(nombrePropositions);
    if (!Number.isInteger(n) || n < 2 || n > 10) throw new HttpError(400, 'Nombre de Propositions : un nombre entier de 2 à 10');
    if (typeof lectureVoixHaute !== 'boolean') throw new HttpError(400, 'Lecture à voix haute : oui ou non');
    if (typeof espacementLettres !== 'boolean') throw new HttpError(400, 'Espacement des lettres : oui ou non');
    if (typeof preparerPages !== 'boolean') throw new HttpError(400, 'Page préparée : oui ou non');
    if (!MODES_OBJECTIF.includes(objectifMode)) throw new HttpError(400, 'Objectif du jour : en activité ou en minutes');
    const minutes = Number(objectifMinutes);
    if (!MINUTES_PROPOSEES.includes(minutes)) throw new HttpError(400, `Objectif du jour : ${MINUTES_PROPOSEES.join(', ')} minutes`);
    // `epreuvesRetirees` (#248) : ids des Épreuves externes que le parent a retirées (epreuves/).
    if (!Array.isArray(epreuvesRetirees) || !epreuvesRetirees.every((e) => typeof e === 'string' && /^[a-z0-9-]{1,40}$/.test(e))) throw new HttpError(400, 'Épreuves retirées invalides');
    // `prerequisAcquis` (#279) : coché par le parent (par exemple après un CEB réussi), les Bilans à venir sautent le
    // niveau d'avant (lib/bilan.js).
    if (typeof prerequisAcquis !== 'boolean') throw new HttpError(400, 'Prérequis acquis : oui ou non');
    // `epingles` (#284) : ids d'attendus épinglés par le parent, par Catégorie (« Choisi pour toi »), EPINGLES_MAX au plus.
    if (!epinglesValides(epingles)) throw new HttpError(400, 'Épingles invalides');
    if (!propositionsBilanValides(propositionsBilan)) throw new HttpError(400, 'Propositions de Bilan invalides');
    return { age: a, niveau, nombrePropositions: n, lectureVoixHaute, espacementLettres, preparerPages, objectifMode, objectifMinutes: minutes, epreuvesRetirees: [...new Set(epreuvesRetirees)], prerequisAcquis, epingles, propositionsBilan };
  }

  return {
    elevesDir,
    leconDir,

    async listerEleves() {
      await fs.mkdir(elevesDir, { recursive: true });
      // Dossiers seulement : le fichier des Réglages (reglages.json) vit à côté des Espaces personnels.
      const entrees = await fs.readdir(elevesDir, { withFileTypes: true });
      const eleves = await Promise.all(entrees.filter((e) => e.isDirectory()).map((e) => readJson(path.join(elevesDir, e.name, 'profil.json'), null)));
      return eleves.filter(Boolean).sort((a, b) => a.pseudo.localeCompare(b.pseudo, 'fr'));
    },

    // Réglages du parent (ADR 0007), communs à tous les Élèves : seules les tâches changées sont dans le fichier.
    // Fichier absent ou illisible, entrée invalide : ignorés (le conseil s'applique).
    lireReglages,

    // Réglage { modele, effort } d'une tâche ; égal au conseil, il retire l'entrée du fichier. Réglages renvoyés.
    async ecrireReglage(tache, reglage) {
      if (!TACHES.includes(tache)) throw new HttpError(400, `Type de tâche inconnu : ${tache}`);
      const valide = reglageValide(reglage);
      if (!valide) throw new HttpError(400, 'Réglage invalide : Modèle haiku, sonnet ou opus ; effort low, medium ou high');
      return unAUn(reglagesFile, async () => {
        const reglages = await lireReglages();
        if (egalAuConseil(tache, valide)) delete reglages[tache];
        else reglages[tache] = valide;
        await fs.mkdir(elevesDir, { recursive: true });
        await writeJson(reglagesFile, reglages);
        return reglages;
      });
    },

    async reinitialiserReglages() {
      return unAUn(reglagesFile, async () => {
        await fs.mkdir(elevesDir, { recursive: true });
        await writeJson(reglagesFile, {});
        return {};
      });
    },

    async creerEleve({ pseudo, age, niveau, nombrePropositions, lectureVoixHaute, espacementLettres, preparerPages, objectifMode, objectifMinutes }) {
      if (typeof pseudo !== 'string' || !PSEUDO_RE.test(pseudo)) {
        throw new HttpError(400, 'Pseudo : 2 à 20 lettres, chiffres ou tirets');
      }
      const profil = { pseudo, slug: slugify(pseudo), ...validerProfil({ age, niveau, nombrePropositions, lectureVoixHaute, espacementLettres, preparerPages, objectifMode, objectifMinutes }) };
      const dir = eleveDir(profil.slug);
      const existe = await fs.access(path.join(dir, 'profil.json')).then(() => true, () => false);
      if (existe) throw new HttpError(409, 'Ce pseudo existe déjà');
      await fs.mkdir(path.join(dir, 'lecons'), { recursive: true });
      await writeJson(path.join(dir, 'profil.json'), profil);
      return profil;
    },

    async lireEleve(slug) {
      const profil = await readJson(path.join(eleveDir(slug), 'profil.json'), null);
      if (!profil) throw new HttpError(404, 'Élève introuvable');
      return { nombrePropositions: NOMBRE_PROPOSITIONS_DEFAUT, lectureVoixHaute: false, espacementLettres: false, preparerPages: true, objectifMode: 'activite', objectifMinutes: MINUTES_DEFAUT, epreuvesRetirees: [], prerequisAcquis: false, epingles: {}, propositionsBilan: {}, ...profil }; // profils créés avant ces réglages
    },

    async modifierProfil(slug, champs) {
      const profil = await this.lireEleve(slug);
      Object.assign(profil, validerProfil({
        age: champs.age ?? profil.age,
        niveau: champs.niveau ?? profil.niveau,
        nombrePropositions: champs.nombrePropositions ?? profil.nombrePropositions,
        lectureVoixHaute: champs.lectureVoixHaute === undefined ? profil.lectureVoixHaute : champs.lectureVoixHaute,
        espacementLettres: champs.espacementLettres === undefined ? profil.espacementLettres : champs.espacementLettres,
        preparerPages: champs.preparerPages === undefined ? profil.preparerPages : champs.preparerPages,
        objectifMode: champs.objectifMode ?? profil.objectifMode,
        objectifMinutes: champs.objectifMinutes ?? profil.objectifMinutes,
        epreuvesRetirees: champs.epreuvesRetirees ?? profil.epreuvesRetirees,
        prerequisAcquis: champs.prerequisAcquis === undefined ? profil.prerequisAcquis : champs.prerequisAcquis,
        epingles: champs.epingles ?? profil.epingles,
        propositionsBilan: champs.propositionsBilan ?? profil.propositionsBilan,
      }));
      await writeJson(path.join(eleveDir(slug), 'profil.json'), profil);
      return profil;
    },

    // `cadrage` : réponses du Cadrage posé par l'appli, déjà validées (lib/cadrage.js) ; absent si null.
    // `dateControle` (AAAA-MM-JJ, déjà validée) : date du contrôle d'une Leçon de révision (#68) ; absente si null.
    // `bilan` : Leçon Bilan d'une Matière à soutenir (#245, lib/bilan.js) : { categorie, niveau, attendus, repli, perimetre: 'matiere'|'theme'|'epreuve'[, theme, epreuve] }, puis `rates`. Sans `perimetre` : perimetreDuBilan.
    // `point` : Leçon ouverte par un Point de la semaine (#246, lib/point-semaine.js) : { categorie, notion }.
    // `attendu` : Leçon d'attendu du Programme (#276, lib/programme.js) : { id, categorie, niveau, texte }.
    // `interro` : Interro décrite (#345, lib/interro.js) : { categorie, mots }, la matière choisie par l'Élève et ses quelques mots.
    async creerLecon(slug, { sujet, mode, cadrage = null, dateControle = null, bilan = null, point = null, attendu = null, interro = null }) {
      await this.lireEleve(slug);
      const { id, dir } = await creerDossierLecon(slug, mode === 'revision' ? 'revision' : slugSujet(sujet));
      const maintenant = new Date().toISOString();
      const etat = { id, sujet, mode, ...(cadrage && { cadrage }), ...(dateControle && { dateControle }), ...(bilan && { bilan }), ...(point && { point }), ...(attendu && { attendu }), ...(interro && { interro }), sessionId: null, creee: maintenant, derniereActivite: maintenant, messages: [], scores: [] };
      await writeJson(path.join(dir, 'etat.json'), etat);
      return etat;
    },

    // Date de contrôle (#344) d'une Leçon existante : la nouvelle date (AAAA-MM-JJ, déjà validée) remplace l'ancienne ;
    // les révisions se resserrent tout de suite, `lireLecon` la lit dans etat.json.
    async definirDateControle(slug, id, dateControle) {
      const file = path.join(leconDir(slug, id), 'etat.json');
      await unAUn(file, async () => {
        const etat = await readJson(file, null);
        if (!etat) throw new HttpError(404, 'Leçon introuvable');
        await writeJson(file, { ...etat, dateControle });
      });
      return this.lireLecon(slug, id);
    },

    // Leçon d'une notion du Point (#292) : Leçon libre sans page, qui dit « Commencer » ; `attendu` quand elle devient la Leçon d'un attendu.
    async creerLeconDuPoint(slug, { categorie, notion, attendu = null }) {
      return this.creerLecon(slug, { sujet: notion, mode: 'libre', point: { categorie, notion }, ...(attendu && { attendu }) });
    },

    // Fusionne l'état géré par l'appli (etat.json) et les métadonnées écrites par l'agent (lesson.json).
    // `maintenant` (ms) : date à laquelle la Leçon est lue (voir lib/horloge.js), pour la Maîtrise et la mémoire des Questions.
    // `planificateur` : celui de l'Élève (voir planificateurDe), calculé ici s'il n'est pas donné.
    async lireLecon(slug, id, { maintenant = Date.now(), planificateur } = {}) {
      planificateur ??= await this.planificateurDe(slug);
      const dir = leconDir(slug, id);
      const etat = await readJson(path.join(dir, 'etat.json'), null);
      if (!etat) throw new HttpError(404, 'Leçon introuvable');
      const meta = await readJson(path.join(dir, 'lesson.json'), {});
      const pagesHtml = async (sousDossier) => (await fs.readdir(path.join(dir, sousDossier)).catch(() => [])).filter((f) => f.endsWith('.html')).sort();
      const pages = await pagesHtml('lessons');
      // Date (ms) de la page la plus récente, d'après ses fichiers : null sans page.
      const dates = await Promise.all(pages.map((p) => fs.stat(path.join(dir, 'lessons', p)).then((st) => st.mtimeMs, () => null)));
      const dernierePage = dates.some((d) => d !== null) ? Math.max(...dates.filter((d) => d !== null)) : null;
      // Banque de Questions (voir lib/banque.js), chaque Question avec sa mémoire à `maintenant`, calculée une seule fois
      // depuis son journal (lib/memoire.js) : stabilité, probabilité de se souvenir (`rappel`, 0 à 1) et date ISO de sa
      // prochaine révision, resserrée par la date de contrôle (#68). Ses Variantes (#69) sont relues et validées (liste
      // vide sans Variantes), le compte des essais reste interne.
      const banque = questionsDeLaBanque(await lireBanqueRaccrochee(dir)).map(({ essaisVariantes, ...q }) => {
        const memoire = memoireDeQuestion(q.journal, { maintenant, dateControle: etat.dateControle, planificateur });
        const { stabilite = null, rappel = null, prochaineRevision = null } = memoire ?? {};
        return { ...q, variantes: lireVariantes(q.variantes, q.contenu), stabilite, rappel, prochaineRevision };
      });
      // Une Question signalée (#146) sort de la Maîtrise et de Retenu comme si la Leçon ne l'avait pas ; son journal reste.
      const valides = banque.filter(estActive);
      // Objectifs retirés d'une Interro décrite (#346) : ils quittent la ligne mais gardent leur numéro (scores, Banque et
      // quiz des pages les désignent par leur rang). Chaque Objectif exposé porte son `numero`.
      const retires = new Set(etat.objectifsRetires ?? []);
      const objectifs = etatObjectifs(objectifsValides(meta.objectifs), etat.scores, etat.mode, valides, { aConfirmerTous: etat.bilan?.aConfirmer === true })
        .map((o, i) => ({ ...o, numero: i + 1 })).filter((o) => !retires.has(o.numero));
      const quiz = (etat.scores ?? []).filter((s) => !estScoreDuPoint(s)); // les scores du Point (#294) ne comptent que pour les Objectifs atteints
      const maitrise = calculerMaitrise(quiz, maintenant, valides, objectifs);
      const pourAcquis = new Set(questionsPourAcquis(banque, maintenant));
      const dernierPretest = (etat.scores ?? []).findLast(estPretest);
      const { couts, ...reste } = etat; // tours du prof : seul leur cumul est exposé
      return {
        ...reste,
        // Planificateur de mémoire de l'Élève (#161) : 'fsrs6' par défaut, 'fsrs5' s'il prédit mieux ses réponses.
        planificateur,
        titre: typeof meta.titre === 'string' && meta.titre ? meta.titre : etat.sujet,
        // Réponses au Cadrage posé par l'appli ; null sans Cadrage (Leçons d'avant le Cadrage comprises).
        cadrage: etat.cadrage ?? null,
        // Date du contrôle d'une Leçon de révision (#68), AAAA-MM-JJ ; null sans contrôle (Leçons d'avant comprises).
        dateControle: etat.dateControle ?? null,
        // Jours restants avant ce contrôle à `maintenant`, pour le compte à rebours de l'accueil ; null sans contrôle.
        joursAvantControle: joursAvant(etat.dateControle, maintenant),
        // Avant sa première page, une Leçon ouverte par le Point, un Bilan ou un attendu n'a pas de lesson.json : sa
        // matière d'ouverture, dans l'ordre de matiereDe (lib/point-semaine.js), plutôt que « Autre ».
        categorie: categorieValide(etat.interro?.categorie ?? meta.categorie ?? etat.point?.categorie ?? etat.bilan?.categorie ?? etat.attendu?.categorie),
        // Date ISO où l'Élève a rangé la Leçon (#203) ; null si elle n'est pas archivée.
        archivee: typeof meta.archivee === 'string' && meta.archivee ? meta.archivee : null,
        pages,
        // Leçon de révision sans aucun Document source (Interro décrite, #345) : lui donne sa recommandation « 📷 Ajoute la photo ».
        sansDocument: etat.mode === 'revision' && !(await fs.readdir(path.join(dir, DOSSIER_SOURCES)).catch(() => [])).length,
        // Documents de référence du prof (glossaire, fiche), ouverts par « 📋 Ma fiche » dans la Séance.
        references: await pagesHtml('reference'),
        scores: quiz,
        maitrise,
        // Écart entre « Tu en sais déjà… » et le dernier Pré-test (voir lib/pretest.js) ; null sans Pré-test.
        pretest: dernierPretest ? ecartPretest({ deja: etat.cadrage?.deja, ...compterJustes(dernierPretest.questions) }) : null,
        objectifs,
        // Banque de Questions : vide pour les Leçons sans quiz du Kit, anciennes comprises. La stabilité reste interne ;
        // `pourAcquis` dit si la Question peut faire avancer la Leçon aujourd'hui (lib/vers-acquis.js).
        questions: banque.map((q) => { const { stabilite, ...reste } = q; return { ...reste, pourAcquis: pourAcquis.has(q) }; }),
        // Ce qui reste pour que la Leçon passe à Acquise (lib/vers-acquis.js) ; null sans Objectifs ou déjà Acquise.
        versAcquis: cheminVersAcquis({ objectifs, maitrise, questions: banque }, maintenant),
        niveauLecon: niveauLecon(objectifs, etat.mode),
        // Absents des Leçons créées avant la Leçon terminée : non terminée, pas de Défi en cours.
        defiEnCours: etat.defiEnCours === true,
        // Phase Réviser en cours : du Rebond « Réviser » jusqu'au Défi réussi suivant.
        reviserEnCours: etat.reviserEnCours === true,
        terminee: etat.terminee ?? null,
        etoiles: etoilesLecon(etat.scores, etat.terminee, etat.mode),
        // Scores déjà pris en compte par les Retours de quiz (Étoiles annoncées). Leçons d'avant ce champ : un score
        // par Retour de quiz.
        scoresCommentes: etat.scoresCommentes
          ?? Math.min(etat.messages.filter((m) => m.retourQuiz).length, (etat.scores ?? []).length),
        rebondsProposes: rebondsProposes(etat.messages, dernierePage),
        // Leçon scolaire au bout de ses Objectifs : plus de suite annoncée (#310).
        ensuite: objectifsScolairesAtteints({ ...etat, objectifs }) ? null : ensuiteLecon(meta, etat.messages, etat.mode),
        // Le quiz de la dernière page n'est pas encore fait : « Continuer » ramène à cette page, pas à la suite annoncée.
        quizEnAttente: pages.length > 0 && !(etat.scores ?? []).some((s) => s.page === pages.at(-1)),
        // Images retirées au dernier tour du prof, à lui signaler au tour suivant (voir lib/images.js).
        imagesRetirees: etat.imagesRetirees ?? [],
        // Questions de quiz ignorées par le Kit dans les pages du dernier tour, à lui signaler au tour suivant (spec #48).
        questionsIgnorees: etat.questionsIgnorees ?? [],
        // Schémas SVG des pages du dernier tour qui seront mal lus, à lui signaler au tour suivant (ticket #134).
        schemasAReprendre: etat.schemasAReprendre ?? [],
        // Pages trop longues ou parties trop longues sans titre du dernier tour, à lui signaler au tour suivant (ticket #156).
        longueursAReprendre: etat.longueursAReprendre ?? [],
        // Questions des pages du dernier tour qui en répètent une de la Banque, à lui signaler au tour suivant (ticket #258).
        questionsRepetees: etat.questionsRepetees ?? [],
        // Erreurs de forme des quiz des pages du dernier tour, à lui signaler au tour suivant (ticket #259).
        quizMalFormes: etat.quizMalFormes ?? [],
        // Coût cumulé des tours du prof (Leçons d'avant la mesure : rien de compté).
        cout: cumulerCouts(couts).total,
      };
    },

    // `maintenant` (ms) : comme pour lireLecon.
    // `archivees` (#203) : 'sans' (par défaut, l'accueil), 'avec' (toutes : les Propositions ne reproposent pas une Leçon
    // rangée) ou 'seules' (la section « Archivées »).
    async listerLecons(slug, { maintenant = Date.now(), archivees = 'sans' } = {}) {
      const ids = await fs.readdir(leconsDir(slug)).catch(() => []);
      const planificateur = await this.planificateurDe(slug);
      const lecons = await Promise.all(ids.map((id) => this.lireLecon(slug, id, { maintenant, planificateur }).catch(() => null)));
      return lecons
        .filter((l) => l && (archivees === 'avec' || (archivees === 'seules') === (l.archivee !== null)))
        .map(({ planificateur: _, messages, sessionId, scores, questions, defiEnCours, reviserEnCours, rebondsProposes, scoresCommentes, imagesRetirees, questionsIgnorees, schemasAReprendre, longueursAReprendre, questionsRepetees, quizMalFormes, ...resume }) => resume)
        .sort((a, b) => b.derniereActivite.localeCompare(a.derniereActivite));
    },

    // Leçon archivée (#203) : un marqueur `archivee` (date ISO) dans lesson.json, rien n'est supprimé ni déplacé.
    // Modifié un à un comme les autres écritures de la Leçon ; archiver une Leçon déjà archivée garde sa date.
    async archiverLecon(slug, id, { maintenant = Date.now() } = {}) {
      return this.marquerArchivee(slug, id, (meta) => (typeof meta.archivee === 'string' && meta.archivee ? meta : { ...meta, archivee: new Date(maintenant).toISOString() }));
    },
    async restaurerLecon(slug, id) {
      return this.marquerArchivee(slug, id, ({ archivee: _, ...meta }) => meta);
    },
    async marquerArchivee(slug, id, modifier) {
      const dir = leconDir(slug, id);
      const file = path.join(dir, 'lesson.json');
      await unAUn(file, async () => {
        if (!(await readJson(path.join(dir, 'etat.json'), null))) throw new HttpError(404, 'Leçon introuvable');
        await writeJson(file, modifier(await readJson(file, {})));
      });
      return this.lireLecon(slug, id);
    },

    // Suppression définitive (#203) d'une Leçon archivée : son dossier et ses pages préparées. Ne touche ni badges.json,
    // ni cartes.json, ni evenements.jsonl : Paliers de Badge et Cartes de ligne restent à l'Élève. Les files d'attente de
    // la Leçon passent avant, pour qu'aucune écriture en cours ne recrée un fichier après coup.
    async supprimerLecon(slug, id) {
      const dir = leconDir(slug, id);
      const etat = path.join(dir, 'etat.json');
      const meta = path.join(dir, 'lesson.json');
      await unAUn(etat, () => unAUn(meta, () => unAUn(banqueFile(dir), async () => {
        if (!(await readJson(etat, null))) throw new HttpError(404, 'Leçon introuvable');
        const { archivee } = await readJson(meta, {});
        if (typeof archivee !== 'string' || !archivee) throw new HttpError(409, "Cette leçon n'est pas rangée : on ne peut pas la supprimer");
        await this.ecarterPreparation(slug, id);
        await fs.rm(dir, { recursive: true, force: true });
      })));
    },

    // Documents source (PDF, photos) envoyés en base64, rangés dans sources/ du workspace.
    async enregistrerSources(slug, id, fichiers) {
      if (!Array.isArray(fichiers) || fichiers.length === 0 || fichiers.length > 10) {
        throw new HttpError(400, 'Envoie entre 1 et 10 fichiers');
      }
      const dir = path.join(leconDir(slug, id), DOSSIER_SOURCES);
      await fs.mkdir(dir, { recursive: true });
      // Numérotées à la suite de celles déjà rangées : un Document source ajouté plus tard n'écrase pas les anciens.
      const deja = (await fs.readdir(dir)).map((f) => parseInt(f, 10)).filter(Number.isInteger);
      const debut = Math.max(0, ...deja);
      const noms = [];
      for (const [i, { nom, data }] of fichiers.entries()) {
        const ext = path.extname(String(nom)).toLowerCase();
        if (!EXTENSIONS_SOURCE.includes(ext)) throw new HttpError(400, `Format non accepté : ${nom} (PDF ou image)`);
        const fichier = `${String(debut + i + 1).padStart(2, '0')}${ext}`;
        await fs.writeFile(path.join(dir, fichier), Buffer.from(String(data), 'base64'));
        noms.push(fichier);
      }
      return noms;
    },

    // `objectifs` : numéros des Objectifs couverts par ce quiz ; les numéros inexistants ou mal formés sont ignorés.
    // `questions` : résultats par question du Kit (voir lib/resultats.js), qui font foi pour le score et le bonus.
    // `pretest: true` : quiz du Pré-test, enregistré avec son marqueur, hors Maîtrise, Objectifs atteints et Étoiles.
    // `maintenant` (ms) : date du quiz (voir lib/horloge.js), pour le score et le journal des Questions.
    async enregistrerScore(slug, id, { score, page, objectifs, bonus, questions, pretest }, { maintenant = Date.now() } = {}) {
      const file = path.join(leconDir(slug, id), 'etat.json');
      const meta = await readJson(path.join(leconDir(slug, id), 'lesson.json'), {}).catch(() => ({}));
      const nombreObjectifs = objectifsValides(meta.objectifs).length;
      const couverts = numerosValides(objectifs, nombreObjectifs);
      const resultat = resultatQuiz({ score, bonus, questions }, nombreObjectifs);
      const date = new Date(maintenant).toISOString();
      await unAUn(file, async () => {
        const etat = await readJson(file, null);
        if (!etat) throw new HttpError(404, 'Leçon introuvable');
        // Marqueurs « quiz de Défi » et « quiz fait en Révisant » posés par le serveur, « Pré-test » par le Kit ; absents des
        // scores ordinaires et anciens.
        // Résultat bonus du Dépassement gardé à part, s'il est valide.
        const entree = {
          score: resultat.score, date, ...(typeof page === 'string' && { page }),
          ...(couverts.length && { objectifs: couverts }), ...(etat.defiEnCours === true && { defi: true }),
          ...(etat.reviserEnCours === true && { reviser: true }),
          ...(typeof page === 'string' && typeof etat.rebondDesPages?.[page] === 'string' && { rebond: etat.rebondDesPages[page] }),
          ...(pretest === true && { pretest: true }),
          ...(resultat.bonus && { bonus: resultat.bonus }),
          ...(resultat.questions.length && { questions: resultat.questions }),
        };
        etat.scores = [...(etat.scores ?? []), entree];
        etat.derniereActivite = date;
        await writeJson(file, etat);
      });
      await this.ajouterABanque(slug, id, { page, resultats: resultat.questions, date, pretest: pretest === true, nombreObjectifs });
      return this.lireLecon(slug, id, { maintenant });
    },

    // Recalage des Objectifs d'une Interro décrite (#346) : lit recalage.json, écrit par le prof dans le dossier de la
    // Leçon, le valide (lib/recaler-objectifs.js) et l'applique : les retirés sont marqués dans etat.json (numéros
    // gardés), les ajoutés vont à la fin de lesson.json. Le fichier est supprimé dans tous les cas. Renvoie la décision
    // (null : réponse absente ou mal formée, rien n'a changé).
    async appliquerRecalage(slug, id, { maintenant = Date.now() } = {}) {
      const dir = leconDir(slug, id);
      const fichier = path.join(dir, 'recalage.json');
      try {
        const brut = await readJson(fichier, null).catch(() => null);
        const decision = decisionDeRecalage((await this.lireLecon(slug, id, { maintenant })).objectifs, brut);
        if (!decision || (!decision.retirer.length && !decision.ajouter.length)) return decision;
        const etatFile = path.join(dir, 'etat.json');
        const metaFile = path.join(dir, 'lesson.json');
        await unAUn(etatFile, () => unAUn(metaFile, async () => {
          const etat = await readJson(etatFile, null);
          if (!etat) throw new HttpError(404, 'Leçon introuvable');
          const meta = await readJson(metaFile, {});
          await writeJson(etatFile, { ...etat, objectifsRetires: [...new Set([...(etat.objectifsRetires ?? []), ...decision.retirer])].sort((a, b) => a - b) });
          if (decision.ajouter.length) await writeJson(metaFile, { ...meta, objectifs: [...objectifsValides(meta.objectifs), ...decision.ajouter] });
        }));
        return decision;
      } finally {
        await fs.rm(fichier, { force: true });
      }
    },

    // Réponses d'un quiz du Kit ajoutées à la Banque de Questions (voir ajouterReponsesDuQuiz). Le contenu des Questions
    // vient du quiz déclaré dans la page, la copie de la figure qu'une question désigne, de la page elle-même : sans
    // page lisible ni quiz du Kit, rien n'est ajouté.
    async ajouterABanque(slug, id, { page, resultats, date, pretest, nombreObjectifs }) {
      const nom = nomDePage(page);
      if (!nom || !resultats.length || pretest) return;
      const dir = leconDir(slug, id);
      const html = await fs.readFile(path.join(dir, 'lessons', nom), 'utf8').catch(() => null);
      const quiz = quizDeLaPage(html);
      if (!quiz) return;
      await modifierBanque(dir, (avant) => [ajouterReponsesDuQuiz(avant, { page: nom, quiz, html, resultats, date, nombreObjectifs })]);
    },

    // Signalement d'une Question par l'Élève (#146) : la Question `id` de la page `page` de la Leçon `lecon`, avec une
    // `raison` de la liste fermée du Kit (RAISONS_SIGNALEMENT) ; toute autre valeur est refusée (400).
    async signalerQuestion(slug, { lecon, page, id, raison }, { maintenant = Date.now(), auteur = 'eleve' } = {}) {
      if (typeof lecon !== 'string') throw new HttpError(400, 'Leçon manquante');
      if (!raisonSignalement(raison)) throw new HttpError(400, 'Raison inconnue');
      const dir = leconDir(slug, lecon);
      const cle = cleQuestion(page, id);
      const date = new Date(maintenant).toISOString();
      return modifierBanque(dir, (banque) => {
        if (typeof page !== 'string' || typeof id !== 'string' || !Object.hasOwn(banque, cle)) throw new HttpError(404, 'Question introuvable');
        return [signalerQuestion(banque, cle, { raison, auteur, date }), { raison, auteur, date }];
      });
    },

    // Rétablir une Question signalée (#148), depuis la Vue parent : le signalement est retiré, la Question revient en
    // Révision du jour et dans la Maîtrise, sa mémoire recalculée depuis son journal. 404 si la Question n'existe pas,
    // 409 si elle n'est pas signalée.
    async retablirQuestion(slug, { lecon, page, id }) {
      if (typeof lecon !== 'string') throw new HttpError(400, 'Leçon manquante');
      const dir = leconDir(slug, lecon);
      const cle = cleQuestion(page, id);
      return modifierBanque(dir, (banque) => {
        if (typeof page !== 'string' || typeof id !== 'string' || !Object.hasOwn(banque, cle)) throw new HttpError(404, 'Question introuvable');
        if (!banque[cle].signalement) throw new HttpError(409, 'Question non signalée');
        return [retablirQuestion(banque, cle), { retablie: true }];
      });
    },

    // Le prof a reçu les signalements des Questions `cles` (préambule de relais) : ils ne lui sont plus donnés.
    async signalementsTransmis(slug, id, cles) {
      await modifierBanque(leconDir(slug, id), (banque) => [transmettreSignalements(banque, cles)]);
    },

    // Pages de leçon (lessons/*.html) et leur date de modification (ms), pour savoir lesquelles un tour du prof a écrites.
    async instantanePages(slug, id) {
      const dossierPages = path.join(leconDir(slug, id), 'lessons');
      const noms = (await fs.readdir(dossierPages).catch(() => [])).filter((n) => n.endsWith('.html'));
      return Object.fromEntries(await Promise.all(noms.map(async (n) => [n, (await fs.stat(path.join(dossierPages, n))).mtimeMs])));
    },

    // Questions de quiz ignorées par le Kit (spec #48) dans les pages créées ou modifiées depuis l'instantané `avant`
    // (instantanePages) : [{ page, id?, position?, raison }].
    async questionsIgnoreesDepuis(slug, id, avant = {}) {
      return this.releverDepuis(slug, id, avant, questionsIgnoreesDeLaPage);
    },

    // Schémas SVG à reprendre (ticket #134, lib/schemas.js) dans les pages créées ou modifiées depuis l'instantané
    // `avant` : [{ page, figure, position, raison, detail }].
    async schemasAReprendreDepuis(slug, id, avant = {}) {
      return this.releverDepuis(slug, id, avant, problemesDesSchemas);
    },

    // Pages trop longues et parties trop longues sans titre (ticket #156, lib/longueur.js) dans les pages créées ou
    // modifiées depuis l'instantané `avant` : [{ page, raison, detail }].
    async longueursAReprendreDepuis(slug, id, avant = {}) {
      return this.releverDepuis(slug, id, avant, problemesDeLongueur);
    },

    // Questions qui répètent une Question de la Banque (ticket #258, lib/repetees.js) dans les pages créées ou modifiées
    // depuis l'instantané `avant` : [{ page, id, origine: { page, id, enonce } }].
    async questionsRepeteesDepuis(slug, id, avant = {}) {
      const banque = await lireBanque(leconDir(slug, id));
      return this.releverDepuis(slug, id, avant, (html, page) => questionsRepetees(html, banque, page));
    },

    // Erreurs de forme des quiz (ticket #259, lib/controle-quiz.js) dans les pages créées ou modifiées depuis
    // l'instantané `avant` : [{ page, raison, id?, figure? }].
    async quizMalFormesDepuis(slug, id, avant = {}) {
      return this.releverDepuis(slug, id, avant, erreursDuQuiz);
    },

    // Pages créées ou modifiées depuis l'instantané `avant` (instantanePages), triées.
    async pagesEcritesDepuis(slug, id, avant = {}) {
      const apres = await this.instantanePages(slug, id);
      return Object.keys(apres).filter((n) => apres[n] !== avant[n]).sort();
    },

    // `relever(html)` sur chaque page créée ou modifiée depuis l'instantané `avant`, chaque relevé avec sa page.
    async releverDepuis(slug, id, avant, relever) {
      const ecrites = await this.pagesEcritesDepuis(slug, id, avant);
      const dossierPages = path.join(leconDir(slug, id), 'lessons');
      const parPage = await Promise.all(ecrites.map(async (page) =>
        relever(await fs.readFile(path.join(dossierPages, page), 'utf8'), page).map((q) => ({ page, ...q }))));
      return parPage.flat();
    },

    // Quiz à corriger avant l'Élève (#328) dans les pages qu'un tour vient d'écrire : celles de la Leçon créées ou
    // modifiées depuis l'instantané `avant`, ou, avec `preparee`, celles que le prof a écrites dans le dossier de la Page
    // préparée depuis sa copie. { ignorees, malFormes } : mêmes relevés que le signalement au tour suivant.
    async quizACorriger(slug, id, { avant = {}, preparee = false } = {}) {
      const dir = preparee ? pagesPrepareesDir(slug, id) : leconDir(slug, id);
      let pages;
      if (preparee) {
        const copie = empreintesPreparees.get(dir) ?? new Map();
        pages = [...(await empreintes(dir))]
          .filter(([relatif, empreinte]) => path.dirname(relatif) === 'lessons' && relatif.endsWith('.html') && copie.get(relatif) !== empreinte)
          .map(([relatif]) => path.basename(relatif)).sort();
      } else {
        pages = await this.pagesEcritesDepuis(slug, id, avant);
      }
      const releves = await Promise.all(pages.map(async (page) => {
        const html = await fs.readFile(path.join(dir, 'lessons', page), 'utf8');
        return [questionsIgnoreesDeLaPage(html), erreursDuQuiz(html)].map((r) => r.map((q) => ({ page, ...q })));
      }));
      return { ignorees: releves.flatMap(([i]) => i), malFormes: releves.flatMap(([, m]) => m) };
    },

    // Dossier de travail du tour de Propositions : l'agent n'y écrit que propositions.json.
    async preparerPropositionsDir(slug) {
      await this.lireEleve(slug);
      const dir = propositionsDir(slug);
      await fs.mkdir(dir, { recursive: true });
      return dir;
    },

    // Propositions écrites par l'agent, validées à la lecture. null = pas (encore) de Propositions utilisables.
    async lirePropositions(slug) {
      const { nombrePropositions } = await this.lireEleve(slug);
      const file = path.join(propositionsDir(slug), 'propositions.json');
      let brut;
      try {
        brut = await readJson(file, null);
      } catch {
        return null; // fichier illisible (en cours d'écriture ou mal formé)
      }
      const propositions = (Array.isArray(brut) ? brut : [])
        .filter((p) => typeof p?.titre === 'string' && p.titre.trim())
        .slice(0, nombrePropositions)
        .map((p) => ({
          titre: p.titre.trim(),
          categorie: categorieValide(p.categorie),
          accroche: typeof p.accroche === 'string' ? p.accroche.trim() : '',
          type: p.type === 'suite' ? 'suite' : 'original',
          auProgramme: p.auProgramme === true,
        }));
      return propositions.length ? propositions : null;
    },

    // Remet des Propositions déjà validées (après une régénération ratée).
    async ecrirePropositions(slug, propositions) {
      await writeJson(path.join(await this.preparerPropositionsDir(slug), 'propositions.json'), propositions);
    },

    // Titres des Propositions déjà affichées, du plus ancien au plus récent ; hors du dossier de travail de l'agent.
    async lireHistoriquePropositions(slug) {
      await this.lireEleve(slug);
      return readJson(historiquePropositionsFile(slug), []);
    },

    async ajouterHistoriquePropositions(slug, titres) {
      const historique = [...(await this.lireHistoriquePropositions(slug)), ...titres].slice(-HISTORIQUE_PROPOSITIONS_MAX);
      await writeJson(historiquePropositionsFile(slug), historique);
    },

    // Coût d'un tour hors Leçon (voir coutDuTour), daté et ajouté aux tours de l'Élève, dans le fichier de son Type de tâche.
    async enregistrerCout(slug, tache, cout) {
      const fichier = FICHIERS_COUT_HORS_LECON[tache];
      if (!fichier) throw new Error(`Pas de Coût hors Leçon pour la tâche ${tache}`);
      await this.lireEleve(slug);
      await ajouterCout(path.join(eleveDir(slug), fichier), cout);
    },

    // Bulletins (#244) : `bulletins.json` (voir lib/bulletin.js), et un dossier de travail pour le relevé en cours,
    // hors des Leçons. `modifier(fichier)` renvoie [nouveau fichier, résultat], une modification à la fois.
    bulletinsDir: (slug) => path.join(eleveDir(slug), 'bulletins'),
    async modifierBulletins(slug, modifier) {
      await this.lireEleve(slug);
      const file = path.join(eleveDir(slug), 'bulletins.json');
      return unAUn(file, async () => {
        const avant = await readJson(file, null);
        const [apres, resultat] = await modifier(avant);
        if (apres !== avant) await writeJson(file, apres);
        return resultat;
      });
    },
    // Photos ou PDF d'un bulletin déposés pour le relevé : le dossier de travail est vidé, les fichiers y sont écrits.
    async preparerReleve(slug, fichiers) {
      if (!Array.isArray(fichiers) || fichiers.length === 0 || fichiers.length > 10) throw new HttpError(400, 'Envoie entre 1 et 10 fichiers');
      for (const { nom } of fichiers) {
        if (!EXTENSIONS_SOURCE.includes(path.extname(String(nom)).toLowerCase())) throw new HttpError(400, `Format non accepté : ${nom} (PDF ou photo)`);
      }
      const dir = path.join(eleveDir(slug), 'bulletins', 'releve');
      await fs.rm(dir, { recursive: true, force: true });
      await fs.mkdir(dir, { recursive: true });
      const noms = [];
      for (const [i, { nom, data }] of fichiers.entries()) {
        const fichier = `bulletin-${String(i + 1).padStart(2, '0')}${path.extname(String(nom)).toLowerCase()}`;
        await fs.writeFile(path.join(dir, fichier), Buffer.from(String(data), 'base64'));
        noms.push(fichier);
      }
      return { dir, noms };
    },
    // Relevé écrit par l'agent (releve.json du dossier de travail), ou null s'il manque ou est illisible.
    async lireReleveExtrait(slug) {
      return readJson(path.join(eleveDir(slug), 'bulletins', 'releve', 'releve.json'), null).catch(() => null);
    },

    // Emploi du temps (#267) : `emploi-du-temps.json` (voir lib/emploi-du-temps.js), et un dossier de travail pour le
    // relevé en cours (emploi-du-temps/horaire/), où l'agent écrit grille.json.
    horaireDir: (slug) => path.join(eleveDir(slug), 'emploi-du-temps', 'horaire'),
    async lireEmploiDuTemps(slug) {
      await this.lireEleve(slug);
      return readJson(path.join(eleveDir(slug), 'emploi-du-temps.json'), null);
    },
    async modifierEmploiDuTemps(slug, modifier) {
      await this.lireEleve(slug);
      const file = path.join(eleveDir(slug), 'emploi-du-temps.json');
      return unAUn(file, async () => {
        const avant = await readJson(file, null);
        const [apres, resultat] = await modifier(avant);
        if (apres !== avant) await writeJson(file, apres);
        return resultat;
      });
    },
    // Photos ou PDF de l'horaire déposés pour le relevé : le dossier de travail est vidé, les fichiers y sont écrits.
    async preparerHoraire(slug, fichiers) {
      if (!Array.isArray(fichiers) || fichiers.length === 0 || fichiers.length > 4) throw new HttpError(400, 'Envoie entre 1 et 4 fichiers');
      for (const { nom } of fichiers) {
        if (!EXTENSIONS_SOURCE.includes(path.extname(String(nom)).toLowerCase())) throw new HttpError(400, `Format non accepté : ${nom} (PDF ou photo)`);
      }
      const dir = this.horaireDir(slug);
      await fs.rm(dir, { recursive: true, force: true });
      await fs.mkdir(dir, { recursive: true });
      for (const [i, { nom, data }] of fichiers.entries()) {
        await fs.writeFile(path.join(dir, `horaire-${String(i + 1).padStart(2, '0')}${path.extname(String(nom)).toLowerCase()}`), Buffer.from(String(data), 'base64'));
      }
    },
    // Grille écrite par l'agent (grille.json du dossier de travail), ou null si elle manque ou est illisible.
    async lireGrilleExtraite(slug) {
      return readJson(path.join(this.horaireDir(slug), 'grille.json'), null).catch(() => null);
    },

    // Point de la semaine (#246) : `point.json` (voir lib/point-semaine.js). Les photos du journal restent dans l'espace
    // de l'Élève, une semaine par dossier (journaux/<semaine>/), comme un Document source ; l'agent y écrit reperage.json.
    journalDir: (slug, semaine) => path.join(eleveDir(slug), 'journaux', String(semaine).replace(/[^\w-]/g, '')),
    async modifierPoint(slug, modifier) {
      await this.lireEleve(slug);
      const file = path.join(eleveDir(slug), 'point.json');
      return unAUn(file, async () => {
        const avant = await readJson(file, null);
        const [apres, resultat] = await modifier(avant);
        if (apres !== avant) await writeJson(file, apres);
        return resultat;
      });
    },
    // Migration du Point à son nouveau fonctionnement (#299, lib/migration-point.js), passée au démarrage du serveur pour un
    // Élève : questions des pages écrites par un ancien Point marquées Point, pages de l'ancien sondage retirées, clés de
    // l'ancien format retirées de point.json, matières vues de la semaine `semaine` sans questions mises « en-cours ».
    // Idempotente. Renvoie { aPreparer } : vrai quand la tâche de préparation des questions doit se mettre en file.
    async migrerPoint(slug, semaine) {
      await this.lireEleve(slug);
      const file = path.join(eleveDir(slug), 'point.json');
      return unAUn(file, async () => {
        const avant = await readJson(file, null).catch(() => null);
        if (!Array.isArray(avant?.points)) return { aPreparer: false };
        const ids = await fs.readdir(leconsDir(slug)).catch(() => []);
        const banques = {};
        for (const id of ids) {
          const dir = leconDir(slug, id);
          const etat = await readJson(path.join(dir, 'etat.json'), null).catch(() => null);
          if (!etat) continue;
          const noms = (await fs.readdir(path.join(dir, 'lessons')).catch(() => [])).filter((f) => f.endsWith('.html')).sort();
          const pages = await Promise.all(noms.map(async (nom) => {
            const chemin = path.join(dir, 'lessons', nom);
            const [st, html] = await Promise.all([fs.stat(chemin).catch(() => null), fs.readFile(chemin, 'utf8').catch(() => '')]);
            return { nom, mtime: st?.mtimeMs ?? 0, ids: (quizDeLaPage(html)?.questions ?? []).filter((q) => !q.bonus).map((q) => q.id) };
          }));
          const trouvees = pagesDuPoint({ id, messages: etat.messages, pages, points: avant.points });
          if (trouvees.length) {
            await modifierBanque(dir, (banque) => [marquerBanque(banque, trouvees), null]);
            const retirees = pagesDeSondage(trouvees);
            for (const page of retirees) await fs.rm(path.join(dir, 'lessons', page), { force: true });
            if (retirees.length) {
              // Le score d'une page retirée part avec elle. Sans autre page, la Leçon repasse à « Commencer » : sans les messages
              // de l'ancien Point et avec le marqueur `point` que lit l'écran (une Leçon ordinaire ne l'avait pas).
              const sansPage = !noms.some((n) => !retirees.includes(n));
              const sondage = trouvees.find((t) => retirees.includes(t.page));
              await unAUn(path.join(dir, 'etat.json'), async () => {
                const courant = await readJson(path.join(dir, 'etat.json'), null);
                if (!courant) return;
                let suivant = sansScoresDesPages(courant, retirees);
                if (sansPage) {
                  const messages = sansMessagesDuPoint(suivant.messages);
                  suivant = { ...suivant, messages, ...(!suivant.point && { point: { categorie: sondage.categorie, notion: sondage.notion } }) };
                }
                if (suivant !== courant && JSON.stringify(suivant) !== JSON.stringify(courant)) await writeJson(path.join(dir, 'etat.json'), suivant);
              });
            }
          }
          banques[id] = await lireBanque(dir);
        }
        // Matière vue de la semaine en cours sans Leçon : une Leçon sans page, comme à la confirmation d'un Point.
        const courant = avant.points.find((p) => p.semaine === semaine);
        const sansLecon = courant?.matieres.filter((m) => m.notion && !m.preparation && !m.lecon) ?? [];
        const creees = new Map();
        for (const m of sansLecon) creees.set(m, (await this.creerLeconDuPoint(slug, m)).id);
        const complet = creees.size ? { ...avant, points: avant.points.map((p) => (p !== courant ? p : { ...p, matieres: p.matieres.map((m) => (creees.has(m) ? { ...m, lecon: creees.get(m) } : m)) })) } : avant;
        for (const id of creees.values()) banques[id] = {};
        const soutenir = (await this.modifierBulletins(slug, (f) => [f, f]))?.matieresASoutenir ?? [];
        const { fichier, aPreparer } = migrerPoint(complet, { semaine, lecons: banques, soutenir });
        if (fichier !== avant) await writeJson(file, fichier);
        return { aPreparer };
      });
    },
    // Photos du journal (une ou deux pages, 4 au plus) : ajoutées au dossier de la semaine, l'ancien repérage effacé.
    async deposerJournal(slug, semaine, fichiers) {
      if (!Array.isArray(fichiers) || fichiers.length === 0 || fichiers.length > 4) throw new HttpError(400, 'Envoie entre 1 et 4 photos du journal');
      for (const { nom } of fichiers) {
        if (!EXTENSIONS_SOURCE.includes(path.extname(String(nom)).toLowerCase())) throw new HttpError(400, `Format non accepté : ${nom} (PDF ou photo)`);
      }
      const dir = this.journalDir(slug, semaine);
      await fs.mkdir(dir, { recursive: true });
      await fs.rm(path.join(dir, 'reperage.json'), { force: true });
      const deja = (await fs.readdir(dir)).filter((f) => f.startsWith('journal-')).length;
      for (const [i, { nom, data }] of fichiers.entries()) {
        await fs.writeFile(path.join(dir, `journal-${String(deja + i + 1).padStart(2, '0')}${path.extname(String(nom)).toLowerCase()}`), Buffer.from(String(data), 'base64'));
      }
      return dir;
    },
    async lireReperage(slug, semaine) {
      return readJson(path.join(this.journalDir(slug, semaine), 'reperage.json'), null).catch(() => null);
    },

    // Tous les tours enregistrés, tous Élèves confondus (#329), pour les mesures des Réglages. Les cartes de ligne ne
    // sont prises que dans l'état de la Leçon : `cartes.json` les garde une seconde fois (seuls les badges y sont lus).
    async lireToursDuProf() {
      const parEleve = await Promise.all((await this.listerEleves()).map(async ({ slug }) => {
        const dir = eleveDir(slug);
        const fichiers = await lireFichiersDeCout(slug);
        const cartes = await readJson(path.join(dir, 'cartes.json'), null).catch(() => null);
        const badges = Object.values(cartes?.badges ?? {}).flatMap((e) => e.couts ?? []);
        const ids = await fs.readdir(leconsDir(slug)).catch(() => []);
        const lecons = await Promise.all(ids.map((id) => readJson(path.join(leconDir(slug, id), 'etat.json'), null).then((e) => e?.couts ?? []).catch(() => [])));
        return [...fichiers, ...badges, ...lecons.flat()];
      }));
      return parEleve.flat().filter((t) => t && typeof t === 'object');
    },
    // Coût de l'Élève : le total et le détail par type de tâche (Propositions comprises), puis par Leçon.
    async lireCouts(slug) {
      await this.lireEleve(slug); // Élève inconnu : erreur, comme avant
      const horsLecon = await lireFichiersDeCout(slug); // Propositions, variantes, Bulletins, Emplois du temps, Point (#244, #246, #267)
      const cartesBadge = Object.values((await readJson(path.join(eleveDir(slug), 'cartes.json'), null))?.badges ?? {}).flatMap((e) => e.couts ?? []); // sans Leçon : gardés avec le badge (#239)
      const ids = await fs.readdir(leconsDir(slug)).catch(() => []);
      // Une Leçon illisible est écartée, comme dans listerLecons : elle ne fait pas échouer le reste.
      const lecons = (await Promise.all(ids.map(async (id) => {
        const etat = await readJson(path.join(leconDir(slug, id), 'etat.json'), null);
        if (!etat) return null;
        const { titre, archivee } = await this.lireLecon(slug, id);
        return { id, titre, archivee: archivee !== null, couts: etat.couts ?? [] };
      }).map((lecon) => lecon.catch(() => null)))).filter(Boolean);
      return {
        ...cumulerCouts([...horsLecon, ...cartesBadge, ...lecons.flatMap((l) => l.couts)]),
        lecons: lecons.map(({ id, titre, archivee, couts }) => ({ id, titre, archivee, ...cumulerCouts(couts) })),
      };
    },

    // `etatLecon` : champs de l'état de la Leçon (Défi en cours, Réviser en cours, date de fin, images retirées) modifiés par ce tour.
    // `cout` : coût du tour (voir coutDuTour), daté et ajouté aux tours de la Leçon.
    // `pagesRebond` : { pages, rebond } les pages écrites par ce tour et le Rebond qui les a fait créer (#147), gardés pour
    // le marquer sur les scores de leurs quiz.
    async enregistrerTour(slug, id, { sessionId, question, reponse, details, etatLecon, cout, pagesRebond }) {
      const file = path.join(leconDir(slug, id), 'etat.json');
      await unAUn(file, async () => {
        const etat = await readJson(file, null);
        if (sessionId) etat.sessionId = sessionId;
        Object.assign(etat, etatLecon);
        if (pagesRebond?.pages.length) {
          etat.rebondDesPages = { ...etat.rebondDesPages, ...Object.fromEntries(pagesRebond.pages.map((p) => [p, pagesRebond.rebond])) };
        }
        etat.messages.push({ role: 'eleve', texte: question }, { role: 'agent', texte: reponse, ...details });
        etat.derniereActivite = new Date().toISOString();
        if (cout) etat.couts = [...(etat.couts ?? []), { date: etat.derniereActivite, ...cout }];
        await writeJson(file, etat);
      });
    },

    // Comparaison des planificateurs de mémoire sur les journaux de toutes les Leçons de l'Élève (#161, voir
    // comparerPlanificateurs) ; les journaux sont lus tels que rangés, sans rien écrire.
    async comparaisonPlanificateurs(slug) {
      const ids = await fs.readdir(leconsDir(slug)).catch(() => []);
      const banques = await Promise.all(ids.map((id) => lireBanque(leconDir(slug, id))));
      return comparerPlanificateurs(banques.flatMap((b) => Object.values(b).map((q) => q?.journal ?? [])));
    },
    // Planificateur de mémoire de l'Élève : FSRS-6, sauf si FSRS-5 prédit mieux ses réponses.
    async planificateurDe(slug) {
      return (await this.comparaisonPlanificateurs(slug)).choisi;
    },

    // Toutes les Leçons de l'Élève, lues en entier à `maintenant` (voir lireLecon) : Révisions du jour (#66), rythme
    // (#75, lib/rythme.js) et vue parent (#77, lib/parent.js). Une Leçon illisible est écartée, comme dans listerLecons.
    async leconsLues(slug, { maintenant = Date.now() } = {}) {
      await this.lireEleve(slug);
      const ids = await fs.readdir(leconsDir(slug)).catch(() => []);
      const planificateur = await this.planificateurDe(slug);
      return (await Promise.all(ids.map((id) => this.lireLecon(slug, id, { maintenant, planificateur }).catch(() => null)))).filter(Boolean);
    },

    // Réponse à une Question en Révision du jour (#66) : la Question `id` de la page `page` de la Leçon `lecon`.
    // `choisie` : réponse propre au type de la Question (index de la réponse avant mélange pour un QCM, voir
    // public/kit/v1/types/), ou JE_NE_SAIS_PAS ; `sur` : Confiance.
    // Le serveur corrige lui-même avec la bonne réponse qu'il connaît (le `juste` du client n'est pas lu) et ajoute la
    // réponse, datée de `maintenant`, au journal. Renvoie la correction et la prochaine révision de la Question.
    async repondreEnRevision(slug, { lecon, page, id, choisie, sur, variante }, { maintenant = Date.now() } = {}) {
      if (typeof lecon !== 'string') throw new HttpError(400, 'Leçon manquante');
      const dir = leconDir(slug, lecon);
      const cle = cleQuestion(page, id);
      const date = new Date(maintenant).toISOString();
      const { dateControle } = await readJson(path.join(dir, 'etat.json'), {}); // révision resserrée avant un contrôle (#68)
      const planificateur = await this.planificateurDe(slug);
      let soutenue = null; // dernière réponse d'une notion d'une Matière à soutenir au Point : de quoi compter pour les Objectifs atteints
      const reponse = await modifierBanque(dir, (banque) => {
        const question = typeof page === 'string' && typeof id === 'string' && Object.hasOwn(banque, cle) ? banque[cle] : null;
        if (!question) throw new HttpError(404, 'Question introuvable');
        // Réponse à une Variante (#69) : corrigée avec son propre contenu, journalisée sur la Question d'origine.
        const variantes = lireVariantes(question.variantes, question.contenu);
        if (variante !== undefined && !(Number.isInteger(variante) && variante >= 0 && variante < variantes.length)) throw new HttpError(400, 'Variante inconnue');
        const contenu = variante === undefined ? question.contenu : variantes[variante];
        // Corrigée selon son type (spec #48) : une réponse impossible pour ce type (sans réponse choisie) est refusée.
        const { juste, points, bonne, choisie: texteChoisi, explication, detail, jeNeSaisPas = false } = corriger(questionDuContenu(contenu), choisie);
        if (texteChoisi === null) throw new HttpError(400, 'Réponse invalide');
        const apres = ajouterReponseDeRevision(banque, cle, { date, juste, points, sur, jeNeSaisPas, variante, choisie: detail ? undefined : texteChoisi });
        // Une Question du Point (#292, #294) n'entre pas dans la mémoire : pas de prochaine révision, servie une seule fois.
        const { prochaineRevision } = question.point ? { prochaineRevision: null } : memoireDeQuestion(apres[cle].journal, { maintenant, dateControle, planificateur });
        if (question.point?.role === ROLE_SOUTENIR) soutenue = resultatDeLaNotionSoutenue(Object.values(apres), question.point);
        return [apres, { juste, ...(estPartiel({ juste, points }) && { points }), bonne, explication, prochaineRevision }];
      });
      if (soutenue) await this.compterPourLesObjectifs(slug, lecon, soutenue, date);
      return reponse;
    },

    // Matière à soutenir (#294) : les 4 questions d'une notion répondues comptent pour les Objectifs atteints, comme un
    // quiz réussi : un score `point: true` (ni Pré-test, ni Maîtrise, ni Niveau de Leçon, ni Retenu : lireLecon ne
    // l'expose pas, voir etatObjectifs). Rien sans Objectif couvert, rien deux fois pour la même notion.
    async compterPourLesObjectifs(slug, id, { semaine, categorie, score, objectifs }, date) {
      const dir = leconDir(slug, id);
      const meta = await readJson(path.join(dir, 'lesson.json'), {}).catch(() => ({}));
      const couverts = numerosValides(objectifs, objectifsValides(meta.objectifs).length);
      if (!couverts.length) return;
      const file = path.join(dir, 'etat.json');
      await unAUn(file, async () => {
        const etat = await readJson(file, null);
        if (!etat || (etat.scores ?? []).some((s) => s.point === true && s.semaine === semaine && s.categorie === categorie)) return;
        etat.scores = [...(etat.scores ?? []), { score, date, objectifs: couverts, point: true, semaine, categorie }];
        await writeJson(file, etat);
      });
    },

    // Variantes (#69) : dossier de travail du tour de Variantes d'une Leçon (l'agent n'y lit que questions-a-varier.json
    // et n'y écrit que variantes.json), hors des pages de la Leçon.
    variantesDir: (slug, id) => path.join(leconDir(slug, id), 'variantes'),

    // Questions du Point (#292) : dossier de travail du tour `questionsPoint` d'une Leçon (l'agent n'y écrit que
    // questions-point.json), vidé à la fin du tour ; hors des pages de la Leçon.
    pointDir: (slug, id) => path.join(leconDir(slug, id), 'point'),
    async preparerPointDir(slug, id) {
      const dir = this.pointDir(slug, id);
      await fs.rm(dir, { recursive: true, force: true });
      await fs.mkdir(dir, { recursive: true });
      return dir;
    },

    // Fin d'un tour de questions du Point réussi : le quiz de questions-point.json, validé comme le Kit le valide, entre
    // dans la Banque de la Leçon avec son marqueur (voir ajouterQuestionsDuPoint). Renvoie le nombre de questions
    // rangées, 0 si le fichier manque ou est illisible. Leçon supprimée pendant le tour : rien n'est recréé. Le dossier
    // de travail est vidé dans tous les cas.
    async rattacherQuestionsDuPoint(slug, id, { semaine, categorie, role, date, nRetention = 0 }) {
      const travail = this.pointDir(slug, id);
      try {
        if (!(await readJson(path.join(leconDir(slug, id), 'etat.json'), null).catch(() => null))) return 0;
        const brut = await readJson(path.join(travail, 'questions-point.json'), null).catch(() => null);
        const quiz = quizDuPoint(brut);
        const questions = (quiz?.questions ?? []).filter((q) => !q.bonus);
        if (!questions.length) return 0;
        const page = `point-${semaine}.html`; // page virtuelle : aucun fichier dans lessons/
        await modifierBanque(leconDir(slug, id), (banque) => [ajouterQuestionsDuPoint(banque, { page, quiz: { ...quiz, questions }, semaine, categorie, role, date, nRetention })]);
        return questions.length;
      } finally {
        await fs.rm(travail, { recursive: true, force: true });
      }
    },

    // Cartes de ligne (#184) : dossier de travail du tour « carte » de l'Élève (une composition à la fois par Élève),
    // vide, hors des Leçons (la Leçon d'une carte peut avoir été supprimée) ; l'agent n'y écrit rien, sa réponse est lue.
    async preparerDossierCarte(slug) {
      const dir = path.join(eleveDir(slug), 'travail-carte', 'carte');
      await fs.rm(path.dirname(dir), { recursive: true, force: true });
      await fs.mkdir(dir, { recursive: true });
      return dir;
    },
    async viderDossierCarte(slug) {
      await fs.rm(path.join(eleveDir(slug), 'travail-carte'), { recursive: true, force: true });
    },

    // Titres des Objectifs d'une Leçon (lesson.json), vides si la Leçon est introuvable : pour inspirer la carte.
    async titresObjectifs(slug, id) {
      const meta = await readJson(path.join(leconDir(slug, id), 'lesson.json'), {});
      return (Array.isArray(meta.objectifs) ? meta.objectifs : []).filter((o) => typeof o === 'string');
    },

    // Ce que le tour « carte » lit de la Leçon (#303) : son dossier (donné à l'agent en lecture seule) et le texte de MISSION.md ;
    // { dossier: null, mission: null } si la Leçon n'existe plus. Rien n'est écrit.
    async contexteCarte(slug, id) {
      const dossier = leconDir(slug, id);
      const mission = await fs.readFile(path.join(dossier, 'MISSION.md'), 'utf8').catch(() => null);
      const existe = mission !== null || await fs.stat(dossier).then((s) => s.isDirectory(), () => false);
      return { dossier: existe ? dossier : null, mission: mission?.trim() ? mission.trim() : null };
    },

    // Prépare un tour de Variantes pour la Leçon : les Questions à varier (voir questionsAVarier) reçoivent un essai de
    // plus et sont écrites dans questions-a-varier.json. Renvoie leurs clés ; aucune : pas de tour à lancer.
    async demanderVariantes(slug, id) {
      const dir = leconDir(slug, id);
      return modifierBanque(dir, async (banque) => {
        const cles = questionsAVarier(banque);
        if (!cles.length) return [banque, []];
        await fs.mkdir(this.variantesDir(slug, id), { recursive: true });
        await writeJson(path.join(this.variantesDir(slug, id), 'questions-a-varier.json'), demandeDeVariantes(banque, cles));
        return [noterDemande(banque, cles), cles];
      });
    },

    // Fin d'un tour de Variantes, réussi ou non : les variantes valides de variantes.json sont rattachées aux Questions
    // demandées (`cles`), puis le dossier de travail est vidé.
    async rattacherVariantes(slug, id, cles) {
      const travail = this.variantesDir(slug, id);
      try {
        // Leçon supprimée pendant le tour (#203) : rien à rattacher, rien à recréer.
        if (!(await readJson(path.join(leconDir(slug, id), 'etat.json'), null).catch(() => null))) return;
        const ecrites = await readJson(path.join(travail, 'variantes.json'), {}).catch(() => ({}));
        await modifierBanque(leconDir(slug, id), (banque) => [rattacherVariantes(banque, cles, ecrites)]);
      } finally {
        await fs.rm(path.join(travail, 'variantes.json'), { force: true });
        await fs.rm(path.join(travail, 'questions-a-varier.json'), { force: true });
      }
    },

    // Indicateurs (#78) : événements datés de l'Élève (voir lib/indicateurs.js), ajoutés un à un, une ligne JSON
    // chacun, à la fin de evenements.jsonl : le journal grandit sans jamais être relu ni réécrit pour un ajout.
    async enregistrerEvenement(slug, evenement) {
      const file = path.join(eleveDir(slug), 'evenements.jsonl');
      await unAUn(file, () => fs.appendFile(file, `${JSON.stringify(evenement)}\n`));
    },

    // Les événements de l'Élève, dans l'ordre : ceux de l'ancien evenements.json (tableau JSON) puis ceux du journal.
    // Une ligne illisible est ignorée.
    async lireEvenements(slug) {
      await this.lireEleve(slug);
      const anciens = await readJson(path.join(eleveDir(slug), 'evenements.json'), []);
      const journal = await fs.readFile(path.join(eleveDir(slug), 'evenements.jsonl'), 'utf8').catch((e) => {
        if (e.code === 'ENOENT') return '';
        throw e;
      });
      const lignes = journal.split('\n').filter(Boolean).map((ligne) => {
        try {
          return JSON.parse(ligne);
        } catch {
          return null;
        }
      });
      return [...anciens, ...lignes.filter(Boolean)];
    },

    // Quiz du Kit de la page `page` de la Leçon (voir quizDeLaPage) ; null sans page lisible ni quiz du Kit.
    async quizDeLaPage(slug, id, page) {
      const nom = nomDePage(page);
      return nom ? quizDeLaPage(await fs.readFile(path.join(leconDir(slug, id), 'lessons', nom), 'utf8').catch(() => null)) : null;
    },

    // Page préparée à l'avance (#74) : son dossier de travail est une copie de la Leçon, sans les fichiers gérés par
    // l'appli (état, Banque de Questions, Variantes), que le prof lit comme la Leçon et où il écrit sa page. Les
    // Documents source (sources/, souvent de gros PDF), que le prof ne fait que lire, y sont des liens physiques, sans
    // copie (copiés si le lien est impossible) : un lien symbolique mènerait hors du dossier de travail, où le prof
    // n'a pas accès. Une empreinte de chaque fichier copié est gardée, pour ne reprendre que ce que le prof a écrit.
    async preparerDossierPreparation(slug, id) {
      const dir = pagesPrepareesDir(slug, id);
      await this.ecarterPreparation(slug, id);
      const source = leconDir(slug, id);
      const horsCopie = [...FICHIERS_DE_L_APPLI, DOSSIER_SOURCES];
      await fs.cp(source, dir, { recursive: true, filter: (f) => !horsCopie.includes(path.relative(source, f)) });
      const sources = await fs.readdir(path.join(source, DOSSIER_SOURCES)).catch(() => []);
      if (sources.length) await fs.mkdir(path.join(dir, DOSSIER_SOURCES));
      for (const nom of sources) {
        const [de, vers] = [source, dir].map((d) => path.join(d, DOSSIER_SOURCES, nom));
        await fs.link(de, vers).catch(() => fs.cp(de, vers, { recursive: true }));
      }
      empreintesPreparees.set(dir, await empreintes(dir));
      return dir;
    },

    // Page préparée retenue : les fichiers que le prof a créés ou modifiés dans le dossier de travail depuis sa copie
    // rejoignent la Leçon (page, lesson.json, notes, images…), puis le dossier est vidé. Un fichier qu'il n'a pas
    // touché n'est pas recopié : la Leçon a pu changer depuis, sa copie serait périmée.
    async adopterPreparation(slug, id) {
      const dir = pagesPrepareesDir(slug, id);
      const lecon = leconDir(slug, id);
      const avant = empreintesPreparees.get(dir) ?? new Map();
      for (const [relatif, empreinte] of await empreintes(dir)) {
        if (avant.get(relatif) === empreinte) continue;
        await fs.mkdir(path.dirname(path.join(lecon, relatif)), { recursive: true });
        await fs.copyFile(path.join(dir, relatif), path.join(lecon, relatif));
      }
      await this.ecarterPreparation(slug, id);
    },

    async ecarterPreparation(slug, id) {
      const dir = pagesPrepareesDir(slug, id);
      empreintesPreparees.delete(dir);
      await fs.rm(dir, { recursive: true, force: true });
    },

    // Coût d'un tour du prof sans message, ajouté aux tours de la Leçon (page préparée puis écartée).
    async ajouterCoutLecon(slug, id, cout) {
      const file = path.join(leconDir(slug, id), 'etat.json');
      await unAUn(file, async () => {
        const etat = await readJson(file, null);
        if (!etat) return;
        etat.couts = [...(etat.couts ?? []), { date: new Date().toISOString(), ...cout }];
        await writeJson(file, etat);
      });
    },

    // Issue d'une page préparée (`utilisee` ou non), datée, pour le taux de pages inutilisées (voir lib/preparation.js).
    async noterPreparation(slug, { lecon, action, utilisee }) {
      const file = preparationsFile(slug);
      await unAUn(file, async () => writeJson(file, [...(await readJson(file, [])), { date: new Date().toISOString(), lecon, action, utilisee }].slice(-PREPARATIONS_GARDEES)));
    },

    async lirePreparations(slug) {
      await this.lireEleve(slug);
      return readJson(preparationsFile(slug), []);
    },

    // Fichier de Badges de l'Espace personnel (#95, voir lib/badges.js), modifié un à un : `modifier(fichier)` reçoit le
    // fichier (null tant qu'il n'existe pas) et renvoie [nouveau fichier, résultat] ; le même fichier n'est pas réécrit.
    async modifierBadges(slug, modifier) {
      await this.lireEleve(slug);
      const file = path.join(eleveDir(slug), 'badges.json');
      return unAUn(file, async () => {
        const avant = await readJson(file, null);
        const [apres, resultat] = await modifier(avant);
        if (apres !== avant) await writeJson(file, apres);
        return resultat;
      });
    },

    // Moment de révision (#154, voir lib/moment.js), dans l'Espace personnel : { moment, proposeLe } (`proposeLe` : jour
    // AAAA-MM-JJ où la question a été posée). `modifier(fichier)` reçoit le fichier et renvoie [nouveau fichier, résultat].
    async modifierMoment(slug, modifier) {
      await this.lireEleve(slug);
      const file = path.join(eleveDir(slug), 'moment.json');
      return unAUn(file, async () => {
        const avant = (await readJson(file, null)) ?? { moment: null, proposeLe: null };
        const [apres, resultat] = await modifier(avant);
        if (apres !== avant) await writeJson(file, apres);
        return resultat;
      });
    },

    // Journal du jour des recommandations (#341, voir lib/recommandations.js) : { jour, liste, suivi }, null tant qu'il n'existe pas.
    // Modifié un à un comme celui des Badges.
    async modifierRecommandations(slug, modifier) {
      await this.lireEleve(slug);
      const file = path.join(eleveDir(slug), 'recommandations.json');
      return unAUn(file, async () => {
        const avant = await readJson(file, null);
        const [apres, resultat] = await modifier(avant);
        if (apres !== avant) await writeJson(file, apres);
        return resultat;
      });
    },

    // Fichier de cartes de l'Espace personnel (#183, voir lib/cartes.js), modifié un à un comme celui des Badges.
    async modifierCartes(slug, modifier) {
      await this.lireEleve(slug);
      const file = path.join(eleveDir(slug), 'cartes.json');
      return unAUn(file, async () => {
        const avant = await readJson(file, null);
        const [apres, resultat] = await modifier(avant);
        if (apres !== avant) await writeJson(file, apres);
        return resultat;
      });
    },

    // Au redémarrage : chaque composition de carte interrompue redevient « à composer » (voir reprendreCompositions).
    async reprendreCartes(reprendre) {
      for (const { slug } of await this.listerEleves()) {
        const file = path.join(eleveDir(slug), 'cartes.json');
        await unAUn(file, async () => {
          const avant = await readJson(file, null);
          if (!avant) return;
          const apres = reprendre(avant);
          if (apres !== avant) await writeJson(file, apres);
        });
      }
    },

    // Fichier de cartes lu seulement (indicateurs, #190) : null s'il n'existe pas encore.
    async lireCartes(slug) {
      await this.lireEleve(slug);
      return readJson(path.join(eleveDir(slug), 'cartes.json'), null);
    },

    // Fichier de Badges lu seulement (Vue parent, #100) : null s'il n'existe pas encore.
    async lireBadges(slug) {
      await this.lireEleve(slug);
      return readJson(path.join(eleveDir(slug), 'badges.json'), null);
    },
  };
}
