import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore, HttpError, NIVEAUX, CATEGORIES, NOMBRE_PROPOSITIONS_DEFAUT, QUIZ_REUSSI, defiReussi, etoilesGagnees, horsPretest } from './lib/store.js';
import { resultatQuiz } from './lib/resultats.js';
import { additionnerCouts, mesuresParTache } from './lib/cout.js';
import { consigneDifficulte } from './lib/difficulte.js';
import { creerTachesDeFond } from './lib/taches-de-fond.js';
import { lancerAgent, definirLecteurReglages, consignesLecon, consignesPropositions, consignesVariantes, extraireChoix, actionRetourQuiz, promptDemarrageLibre, consigneRebond, choixElargir, consigneDernierQuiz, consignePremierTour, blocResultatsDuPoint, resultatsDeQuestionsDuPoint, consigneImagesRetirees, consigneQuestionsIgnorees, consigneSchemasAReprendre, consigneLongueursAReprendre, consigneQuestionsRepetees, consigneQuizMalFormes, consigneCorrectionQuiz, consigneQuestionsFragiles, consigneIdeesFausses, consigneQuestionsSignalees, consigneQuestionsPointRatees, estLeconScolaire, consigneNouveauDocument, consigneRecalage, questionsASignaler, consignePreparation, estAuBoutDeSaMission, aUnControleAVenir, CONSIGNE_REFAIRE_UN_QUIZ, REBONDS, preambuleRelais, resumeScore, RELAIS, DOSSIER_KIT } from './lib/agent.js';
import { creerEtapesDuTour } from './lib/etapes-tour.js';
import { MODELES, EFFORTS, etatDesReglages } from './lib/modele.js';
import { messageDemarrage } from './lib/demarrage.js';
import { texteRetourQuiz, texteRetourPretest } from './lib/retour.js';
import { ecartPretest } from './lib/pretest.js';
import { compterJustes } from './public/kit/v1/quiz-logique.js';
import { avecAdressesDImages, adresseDImageServie } from './public/kit/v1/figure-logique.js';
import { validerCadrage, promptCadrage, QUESTIONS_CADRAGE, QUESTIONS_AVEC_SUJET, questionsDuMode } from './lib/cadrage.js';
import { rapatrierImages, imagesASignaler } from './lib/images.js';
import { maintenantDe } from './lib/horloge.js';
import { serieDuPoint } from './lib/serie-point.js';
import { revisionsDuJour, revisionDeLaLecon } from './lib/revisions.js';
import { vueParent } from './lib/parent.js';
import { tendanceMatieres } from './lib/tendance.js';
import { choisirVersionBadge, calquesBadgesActifs } from './lib/cartes-badge.js';
import { indicateurs, periodeDesIndicateurs, joursDesEvenements } from './lib/indicateurs.js';
import { regleObjectif, tempsActifParJour } from './lib/temps-actif.js';
import { activiteParJour, joursTravailles, meilleureSerie, objectifDuJour, reparationDeSerie, serieDeJours, recapitulatifSemaine } from './lib/rythme.js';
import { VARIANTES_PAR_QUESTION } from './lib/variantes.js';
import { jourValide, minuitDu, jourLocal } from './lib/jour.js';
import { rattachementInterro, contexteInterro, consigneInterroDecrite } from './lib/interro.js';
import { pagePrevue, preparationUtilisable, bilanPreparations, historiqueRevision } from './lib/preparation.js';
import { fusionnerCartes, ajouterCoutCarte, retournerCarte, reglerSon, reprendreCompositions, vueCartes, prochaineAComposer, commencerComposition, terminerComposition, echouerComposition, generiquesEpuisees, choisirVersion, demanderRegeneration, demanderRegenerationsAuto, prochaineARegenerer, prochaineAutoARegenerer, derniersStyles, commencerRegeneration, terminerRegeneration, echouerRegeneration } from './lib/cartes.js';
import { demanderRegenerationBadge, prochainBadgeARegenerer, commencerRegenerationBadge, terminerRegenerationBadge, echouerRegenerationBadge, reprendreRegenerationsBadge, ajouterCoutBadge } from './lib/cartes-badge.js';
import { STATUT_DEMANDEE } from './lib/regeneration.js';
import { consigneMission, missionRevision, missionEpreuve } from './lib/mission-depart.js';
import { consignesCarte, promptCarte, consignesBadge, promptBadge } from './lib/carte-agent.js';
import { REFAIRE_UN_QUIZ } from './public/libelle-continuer.js';
import { intituleCourt, lireCalques, lireCarte, STYLES as STYLES_CARTE } from './lib/carte-svg.js';
import { FAMILLES, SURPRISES, vueMesBadges, marquerVu, paliersObtenus } from './lib/badges.js';
import { calendrier } from './lib/calendrier.js';
import { MOMENTS, validerMoment, validerHeures, heuresDe, fichierIcal } from './lib/moment.js';
import { totauxRecompenses, validerAjustementEtoiles } from './lib/recompenses.js';
import { validerReleve, matieresProposees, enregistrerBulletin, basculerMatiere, categoriesDuNiveau, vueBulletins, consignesBulletin, competencesEvaluees, estNonAcquis } from './lib/bulletin.js';
import { validerGrille, grilleVide, enregistrerGrille, grilleActive, vueEmploiDuTemps, consignesEmploiDuTemps } from './lib/emploi-du-temps.js';
import { recommandations, ciblesEnBesoin, ecarteurDuJournal, majJournal, vueJournal } from './lib/recommandations.js';
import { ecarterCible, retablirCible, ecarteurDesCibles, vueParent as vueParentRecommandations, matieresSansDonnee, CIBLE_VALIDE } from './lib/recommandations-parent.js';
import { nouvellesSuggestions, suggestionsAvecIssue, questionsDeLaSuggestion, cleSuggestion, suggestionsNonTransmises, suggestionTransmise, avecSuggestions } from './lib/suggestions.js';
import { ROLE_SOUTENIR, ROLE_VEILLE } from './lib/banque.js';
import { semaineDe, validerReperage, reponsesProposees, rattacher, matiereDe, confirmerPoint, pointAProposer, pointsDe, consignesReperage, consigneDepartPoint, avecNotionsDeClasse, notionsDeClasseAEnvoyer, notionsDeClasseEnvoyees, consigneNotionsDeClasse, attenduDeLaNotion, consigneQuestionsPoint, marquerPreparation, ETAT_PREPARATION, diagnosticsDuPoint, absencesDesPoints, doutesOuverts, texteCreneau } from './lib/point-semaine.js';
import { alertesVeille, matieresRetention, RECO_QUOTA_HEURES } from './lib/veille.js';
import { attendusDuBilan, bilansAProposer, historiqueBilans, perimetreDuBilan, bilansDeMatiere, bilansDuPerimetre, attendusDuTheme, peutCreerBilan, etatBoutonBilan, lireAttendus, consignesBilan, attendusRates, proposerBilan, retirerProposition, propositionCorrespondante, consommerProposition } from './lib/bilan.js';
import { matieresDuProgramme, programmeDeMatiere, consignesAttendu, attenduDeLId, attenduDeLaLecon, leconAOuvrir, leconDAttendu, attendusDuReperage, attendusDeMatiere, basculerEpingle, epinglesSansRetenus } from './lib/programme.js';
import { creerAttribution } from './lib/attribution.js';
import { epreuvesAVenir, controleDiscipline, bilansEpreuveAProposer, preparationEpreuves, lireEpreuves } from './lib/epreuves.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const ATTENDUS = lireAttendus(path.join(ROOT, 'attendus')); // listes d'attendus du Bilan (#245), lues une fois
const EPREUVES = lireEpreuves(path.join(ROOT, 'epreuves')); // sessions des Épreuves externes (#248), lues une fois
const ELEVES = process.env.ELEVES_DIR || path.join(ROOT, 'eleves');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const store = createStore(ELEVES);
const attribution = creerAttribution({ store, composerCartes: (slug) => composerCartes(slug) });
definirLecteurReglages(() => store.lireReglages()); // Réglages du parent, relus à chaque appel (ADR 0007)
const taches = creerTachesDeFond({ lancer: lancerAgent }); // tâches de fond : un tour à la fois par Type et par Élève, Coût compté
const SUJET_MAX = 80; // sujet libre, après trim

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.md': 'text/markdown; charset=utf-8', '.woff2': 'font/woff2' };
const EXTENSIONS_IMAGE = ['.jpg', '.jpeg', '.png', '.webp']; // Documents source qui sont des photos (le reste : PDF)
const enCours = new Set(); // Leçons (cleLecon) dont l'agent travaille : un seul agent par Leçon à la fois
const attendusEnCreation = new Map(); // `${slug}/${idAttendu}` → création en cours d'une Leçon d'attendu (double toucher)
const bilansEnCreation = new Map(); // `${slug}/bilan:${catégorie}` → création en cours d'un Bilan de matière (double toucher, #352)
const propositionsARelancer = new Set(); // élèves dont une séance a avancé pendant la génération : une relance à la fin
const variantesARelancer = new Map(); // élève → Leçons dont des Questions ont pu devenir à varier pendant ce tour
// Hors des tâches de fond (lib/taches-de-fond.js) : sa boucle attend qu'aucune Séance ne travaille.
const cartesEnCours = new Set(); // élèves dont une composition de carte travaille : une seule à la fois par Élève
const etapesDuTour = creerEtapesDuTour(); // étape du tour de Leçon que l'Élève attend (#330), absente sans tour
const preparations = new Map(); // cleLecon → page préparée pendant le quiz (#74) : { prevision, fin }, une seule par Leçon
const PREPARATION = process.env.CARTABLE_PREPARATION !== '0'; // CARTABLE_PREPARATION=0 coupe les pages préparées

// Clé d'une Leçon dans les verrous et les pages préparées : deux Élèves peuvent avoir une Leçon du même identifiant.
const cleLecon = (slug, id) => `${slug}/${id}`;

const json = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
};

// Indicateurs (#78) : un événement daté de l'Élève, enregistré sans jamais faire échouer la requête qui l'a produit.
const noterEvenement = (slug, evenement) =>
  store.enregistrerEvenement(slug, evenement).catch((e) => console.error(`Événement de ${slug} : ${e.message}`));

// Période des indicateurs lue dans la requête (?du=AAAA-MM-JJ&au=AAAA-MM-JJ, bornes comprises), complétée par la
// période par défaut (lib/indicateurs.js). 400 pour une date invalide ou une période à l'envers.
function periodeDe(url, maintenant) {
  const [du, au] = ['du', 'au'].map((cle) => url.searchParams.get(cle) ?? undefined);
  const periode = periodeDesIndicateurs(maintenant, { du, au });
  if (!jourValide(periode.du) || !jourValide(periode.au) || periode.du > periode.au) throw new HttpError(400, 'Période invalide');
  return periode;
}

async function lireCorps(req, max = 100_000) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > max) throw new HttpError(413, 'Envoi trop volumineux');
  }
  try {
    return body ? JSON.parse(body) : {};
  } catch {
    throw new HttpError(400, 'JSON invalide');
  }
}

async function envoyerFichier(res, base, relatif) {
  const fichier = path.resolve(base, relatif);
  if (fichier !== base && !fichier.startsWith(base + path.sep)) throw new HttpError(403, 'Interdit');
  try {
    const contenu = await fs.readFile(fichier);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(fichier)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(contenu);
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'EISDIR') throw new HttpError(404, 'Introuvable');
    throw e;
  }
}

// Tour repris dans la session en cours (première Séance, ou CARTABLE_RELAIS=0) : l'agent reçoit les scores récents et
// les résultats du dernier quiz pour cibler les erreurs (l'Élève ne voit pas cet ajout), et, pour une Leçon qui n'en a
// pas encore (Leçons d'avant les Objectifs), la demande de fixer ses Objectifs. Les Questions les plus fragiles y sont
// citées comme dans le préambule de relais. `resultatsQuiz: false` : comme pour le préambule de relais.
function preambule(prompt, lecon, { resultatsQuiz = true } = {}) {
  const lignes = [];
  if (lecon.scores.length) {
    const m = lecon.maitrise; // null après un Pré-test seul
    lignes.push(`[Scores aux quiz : ${lecon.scores.slice(-5).map(resumeScore).join(' ; ')}.${m ? ` Maîtrise : ${m.pourcentage} %, ${m.palier}.` : ''}]`);
    if (resultatsQuiz) lignes.push(...consigneDernierQuiz(lecon.scores.at(-1), null, lecon));
    lignes.push(...consigneDifficulte(lecon.scores));
  }
  lignes.push(...consigneQuestionsFragiles(lecon.questions));
  lignes.push(...consigneIdeesFausses(lecon.questions));
  lignes.push(...consigneQuestionsSignalees(lecon.questions));
  lignes.push(...consigneImagesRetirees(lecon.imagesRetirees));
  lignes.push(...consigneQuestionsIgnorees(lecon.questionsIgnorees));
  lignes.push(...consigneSchemasAReprendre(lecon.schemasAReprendre));
  lignes.push(...consigneLongueursAReprendre(lecon.longueursAReprendre));
  lignes.push(...consigneQuestionsRepetees(lecon.questionsRepetees));
  lignes.push(...consigneQuizMalFormes(lecon.quizMalFormes));
  if (!lecon.objectifs.length) {
    lignes.push(`[Cette Leçon n'a pas encore d'Objectifs : ajoute dans lesson.json la liste "objectifs", alignée sur les « Success looks like » de MISSION.md, et indique dans chaque quiz les numéros des Objectifs qu'il couvre.]`);
  }
  return lignes.length ? `${lignes.join('\n')}\n\n${prompt}` : prompt;
}

// `prompt` part vers l'agent ; `affiche` est ce que l'élève voit de son propre message.
// La réponse du prof est stockée sans sa ligne CHOIX, avec ses Réponses proposées.
// `tache` : type de tâche du tour, gardé avec son coût ; par défaut, première Séance tant que la Leçon n'a aucune
// Page de leçon, page ensuite. `resultatsQuiz: false` : le prompt porte déjà les résultats du dernier quiz (Rebond),
// le préambule de relais ne les répète pas.
// Le tour attend d'abord la page préparée en cours, s'il y en a une, et l'écarte : un seul agent par Leçon à la fois.
// Puis la page qu'il laisse affichée fait préparer la suivante (voir preparerPageSuivante).
// `tour.maintenant` : l'horloge de la requête (lib/horloge.js), qui date l'attente de l'Élève.
async function tourDeParole(tour) {
  const lecon = await occuper(tour.slug, tour.id, () => chronometrer(tour.slug, tour.id, tour.maintenant, async () => {
    await ecarterPreparation(tour.slug, tour.id, await prendrePreparation(tour.slug, tour.id));
    return tourDuProf(tour);
  }));
  preparerPageSuivante(tour.slug, tour.id);
  return lecon;
}

// La Leçon `id` de l'Élève `slug` est occupée le temps de `operation()` (tour du prof, Retour de quiz) : une seule
// opération à la fois.
async function occuper(slug, id, operation) {
  const cle = cleLecon(slug, id);
  if (enCours.has(cle)) throw new HttpError(409, "L'agent est déjà en train de répondre");
  enCours.add(cle);
  try {
    return await operation();
  } finally {
    enCours.delete(cle);
    composerCartes(slug); // la Séance est finie : les cartes en attente peuvent se composer
  }
}

// Cartes de ligne (#184) : la composition d'une carte « à composer » par l'agent (type de tâche « carte »), en
// arrière-plan : l'Élève ne l'attend jamais. Une seule composition à la fois par Élève, et seulement quand aucune tâche
// de Séance (tour du prof, page préparée) ne travaille pour cet Élève ; une Séance qui commence pendant une composition
// ne l'interrompt pas, la suivante attend. Appelée quand une carte est enregistrée, à la fin d'une tâche de Séance et au
// démarrage du serveur.
const seanceEnCours = (slug) => [...enCours].some((cle) => cle.startsWith(`${slug}/`)) || [...preparations].some(([cle, p]) => p.travaille && cle.startsWith(`${slug}/`));

function composerCartes(slug) {
  if (cartesEnCours.has(slug)) return;
  cartesEnCours.add(slug);
  (async () => {
    while (!seanceEnCours(slug)) {
      // Les régénérations demandées par le parent (#237) passent avant les premières compositions : même file, même tour unique.
      const { carte, regeneration, badge } = await store.modifierCartes(slug, (avant) => {
        if (!avant) return [avant, {}];
        const f = generiquesEpuisees(avant, Date.now());
        const redo = prochaineARegenerer(f);
        if (redo) return [commencerRegeneration(f, redo), { carte: f.cartes[redo], regeneration: true }];
        // Les cartes de Badge (#239) passent dans la même file, juste après les cartes de ligne régénérées.
        const redoBadge = prochainBadgeARegenerer(f);
        if (redoBadge) return [commencerRegenerationBadge(f, redoBadge), { badge: redoBadge }];
        const id = prochaineAComposer(f);
        if (id) return [commencerComposition(f, id), { carte: f.cartes[id] }];
        // La Régénération automatique (#303) passe en dernier : après les tâches de Séance, les régénérations demandées et les compositions.
        const auto = prochaineAutoARegenerer(f);
        return [auto ? commencerRegeneration(f, auto) : f, { carte: auto && f.cartes[auto], regeneration: Boolean(auto) }];
      });
      if (badge) { await regenererUnBadge(slug, badge); continue; }
      if (!carte) break;
      await composerUneCarte(slug, carte, regeneration);
    }
  })()
    .catch((e) => console.error(`Cartes de ${slug} : ${e.message}`))
    .finally(() => cartesEnCours.delete(slug));
}

// Une tentative de composition : la réponse de l'agent est lue et filtrée (lib/carte-svg.js) ; un SVG refusé, une
// réponse illisible ou une panne est un échec de la tentative. Le Coût du tour, réussi ou non, est rattaché à la Leçon.
// `regeneration` : le tour ajoute une version (#237) au lieu de composer la carte ; un échec n'ajoute jamais de scène générique.
async function composerUneCarte(slug, carte, regeneration = false) {
  let dessin = null;
  const couts = []; // gardés aussi sur la carte : ils survivent à la suppression de la Leçon
  try {
    const [titres, cwd, contexte, fichier] = await Promise.all([store.titresObjectifs(slug, carte.lecon), store.preparerDossierCarte(slug), store.contexteCarte(slug, carte.lecon), store.lireCartes(slug)]);
    // MISSION.md, le dossier de la Leçon en lecture seule, les styles des 5 dernières cartes et le style imposé par le parent (#303).
    const prompt = promptCarte(carte, titres, { mission: contexte.mission, dossier: contexte.dossier, derniersStyles: derniersStyles(fichier, carte.lecon), style: carte.regeneration?.style ?? null });
    const { reponse, cout } = await lancerAgent({ cwd, prompt, consignes: consignesCarte(), tache: 'carte', teach: false, lectureSeule: contexte.dossier });
    await store.ajouterCoutLecon(slug, carte.lecon, cout).catch(() => {});
    couts.push(cout);
    const lu = lireCarte(reponse, carte.lecon, titres);
    if (lu.ok) dessin = lu;
    else console.error(`Carte de ${slug}/${carte.lecon} : calque refusé (${lu.erreurs.slice(0, 3).join(' ; ')})`);
  } catch (e) {
    console.error(`Carte de ${slug}/${carte.lecon} : ${e.message}`);
    if (e.cout) {
      await store.ajouterCoutLecon(slug, carte.lecon, e.cout).catch(() => {});
      couts.push(e.cout);
    }
  }
  await store.viderDossierCarte(slug).catch(() => {});
  await store.modifierCartes(slug, (avant) => {
    const [reussir, echouer] = regeneration ? [terminerRegeneration, echouerRegeneration] : [terminerComposition, echouerComposition];
    const composee = dessin ? reussir(avant, carte.lecon, dessin, Date.now()) : echouer(avant, carte.lecon, Date.now());
    return [couts.reduce((f, cout) => ajouterCoutCarte(f, carte.lecon, cout), composee), null];
  });
}

// Une tentative de régénération d'une carte de Badge (#239), type de tâche « carteBadge » : même filtre SVG que les cartes de
// ligne (lib/carte-svg.js, l'identifiant du badge préfixe les dégradés). Réussie, elle ajoute une version sans changer l'active ;
// deux essais ratés l'abandonnent (la version active ne change pas, le parent est averti). Le Coût du tour, réussi ou non,
// est gardé avec le badge : il n'a pas de Leçon.
async function regenererUnBadge(slug, id) {
  const badge = [...FAMILLES.map((f) => ({ ...f, surprise: false })), ...SURPRISES.map((s) => ({ ...s, surprise: true }))].find((b) => b.id === id);
  let calques = null;
  let cout = null;
  try {
    const cwd = await store.preparerDossierCarte(slug);
    const reponse = await lancerAgent({ cwd, prompt: promptBadge(badge), consignes: consignesBadge(), tache: 'carteBadge', teach: false });
    cout = reponse.cout;
    const lu = lireCalques(reponse.reponse, id);
    if (lu.ok) calques = lu.calques;
    else console.error(`Carte de Badge de ${slug}/${id} : calque refusé (${lu.erreurs.slice(0, 3).join(' ; ')})`);
  } catch (e) {
    console.error(`Carte de Badge de ${slug}/${id} : ${e.message}`);
    cout = e.cout ?? null;
  }
  await store.viderDossierCarte(slug).catch(() => {});
  await store.modifierCartes(slug, (avant) => {
    const maintenant = Date.now();
    const suite = calques ? terminerRegenerationBadge(avant, id, calques, maintenant) : echouerRegenerationBadge(avant, id, maintenant);
    return [ajouterCoutBadge(suite, id, cout, maintenant), null];
  });
}

// Attente de l'Élève (#78) le temps de `operation()` (tour du prof, ou page préparée attendue puis retenue), notée en
// événement `tour`. Datée par l'horloge de la requête `maintenant` (ms), comme les autres événements ; sa durée est
// celle, réelle, de `operation()`. La préparation en arrière-plan, que l'Élève n'attend pas, n'en est pas une.
async function chronometrer(slug, id, maintenant, operation) {
  const depuis = Date.now();
  try {
    return await operation();
  } finally {
    const [debut, fin] = [maintenant, maintenant + Date.now() - depuis].map((ms) => new Date(ms).toISOString());
    await noterEvenement(slug, { type: 'tour', lecon: id, debut, fin });
  }
}

// Suggestion de Leçon suivie (#297) : la Leçon `id` a une suggestion du Point pas encore transmise au prof, avec des
// questions du Point ratées ; la consigne de son prochain tour les reçoit une seule fois.
async function suggestionSuivie(slug, id, lecon) {
  const fichier = await store.modifierPoint(slug, (f) => [f, f]);
  for (const s of suggestionsNonTransmises(fichier, id)) {
    const lignes = consigneQuestionsPointRatees(questionsDeLaSuggestion(lecon.questions, s), s);
    if (lignes.length) return { cle: s.cle, lignes };
  }
  return null;
}

// Nouvelles notions vues en classe (#312), à transmettre au prof : lues dans point.json, puis marquées envoyées une fois
// le tour réussi (une seule transmission par notion).
const notionsDeClasseDe = async (slug, id) => notionsDeClasseAEnvoyer(await store.modifierPoint(slug, (f) => [f, f]), id);
const marquerNotionsEnvoyees = (slug, id, notions) => notions.length
  ? store.modifierPoint(slug, (f) => [notionsDeClasseEnvoyees(f, notions.map((n) => n.cle)), null]).catch((e) => console.error(`Notions du Point de ${id} : ${e.message}`))
  : null;

async function tourDuProf({ slug, id, prompt, affiche = prompt, premier, etatLecon, tache, resultatsQuiz = true, maintenant, rebond, choixImposes }) {
  let suiviTour = null; // étape que l'Élève attend, propre à ce tour (lib/etapes-tour.js)
  try {
    const profil = await store.lireEleve(slug);
    const lecon = await store.lireLecon(slug, id);
    // Session neuve dès que la Leçon a sa première page : le prof relance le skill teach et reçoit le préambule de relais.
    const neuve = RELAIS && lecon.pages.length > 0;
    const pagesAvant = await store.instantanePages(slug, id);
    const pointRate = premier || !lecon.pages.length ? null : await suggestionSuivie(slug, id, lecon);
    if (pointRate) prompt = `${pointRate.lignes.join('\n')}\n\n${prompt}`;
    // Hors premier tour d'une Leçon scolaire (le premier les reçoit dans sa consigne de départ).
    const notionsDeClasse = premier || !lecon.pages.length || !estLeconScolaire(lecon) ? [] : await notionsDeClasseDe(slug, id);
    if (notionsDeClasse.length) prompt = `${consigneNotionsDeClasse(notionsDeClasse).join('\n')}\n\n${prompt}`;
    const tacheDuTour = tache ?? (lecon.pages.length ? 'page' : 'premiereSeance');
    const cwd = store.leconDir(slug, id);
    suiviTour = etapesDuTour.commencer(slug);
    const tour = await lancerAgent({
      cwd,
      prompt: premier ? `/mattpocock-skills:teach ${prompt}` : neuve ? `/mattpocock-skills:teach ${preambuleRelais(lecon, { resultatsQuiz })}\n\n${prompt}` : preambule(prompt, lecon, { resultatsQuiz }),
      sessionId: neuve ? null : lecon.sessionId,
      consignes: consignesLecon(profil),
      tache: tacheDuTour,
    });
    const { reponse, sessionId, cout } = await corrigerQuiz(tour, { slug, id, cwd, profil, tache: tacheDuTour, avant: pagesAvant, surRelance: suiviTour.relit });
    // Les Questions signalées que ce tour a données au prof (#146) ne lui seront plus données.
    if (pointRate) await store.modifierPoint(slug, (f) => [suggestionTransmise(f, pointRate.cle), null]).catch((e) => console.error(`Point de ${id} : ${e.message}`));
    await marquerNotionsEnvoyees(slug, id, notionsDeClasse);
    if (!premier) await store.signalementsTransmis(slug, id, questionsASignaler(lecon.questions).map((q) => `${q.page}#${q.id}`)).catch((e) => console.error(`Signalements de ${id} : ${e.message}`));
    return await conclureTour({ slug, id, lecon, premier, pagesAvant, affiche, etatLecon, reponse, sessionId, cout: cout && { ...cout, relais: neuve }, maintenant, rebond, choixImposes });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    console.error(`Prof de ${slug}/${id} : ${e.message}`);
    if (/limit/i.test(e.message)) quotaEpuiseLe.set(slug, maintenant);
    throw new HttpError(502, /limit/i.test(e.message) ? "Claude est fatigué pour l'instant, réessaie plus tard." : e.message);
  } finally {
    suiviTour?.fin();
  }
}

// Quiz mal formé corrigé avant l'Élève (#328) : le quiz des pages que le tour `tour` ({ reponse, sessionId, cout } de
// lancerAgent) vient d'écrire passe au validateur du Kit et au contrôle de forme (store.quizACorriger, `avant` ou
// `preparee`). S'il en sort une question à corriger, la même session est relancée une seule fois (`--resume`), même
// tâche, donc même Modèle et même effort ; son coût et sa durée s'ajoutent au tour, dont la réponse reste celle de
// l'Élève. Encore mal formé, ou relance ratée : la page part telle quelle, et conclureTour la signale au tour suivant.
async function corrigerQuiz(tour, { slug, id, cwd, profil, tache, avant, preparee = false, surRelance }) {
  const { ignorees, malFormes } = await store.quizACorriger(slug, id, { avant, preparee }).catch((e) => {
    console.error(`Quiz à corriger de ${id} : ${e.message}`);
    return { ignorees: [], malFormes: [] };
  });
  const prompt = consigneCorrectionQuiz(ignorees, malFormes);
  if (!prompt || !tour.sessionId) return tour;
  try {
    surRelance?.(); // étape « relit » (#330) : seul le tour que l'Élève attend le demande, jamais une page préparée
    const relance = await lancerAgent({ cwd, prompt, sessionId: tour.sessionId, consignes: consignesLecon(profil), tache });
    return { ...tour, sessionId: relance.sessionId ?? tour.sessionId, cout: additionnerCouts(tour.cout, relance.cout) };
  } catch (e) {
    console.error(`Correction du quiz de ${id} : ${e.message}`);
    return { ...tour, cout: additionnerCouts(tour.cout, e.cout) };
  }
}

// Fin d'un tour du prof, dont les fichiers sont déjà dans la Leçon (`pagesAvant` : ses pages avant le tour) : images,
// questions ignorées, schémas à reprendre, réponse et coût enregistrés. Sert aussi à la page préparée retenue.
// Une Leçon libre qui avait des Objectifs et en a davantage après le tour a été élargie (le prof a ajouté des Objectifs
// à sa mission) : événement `mission-elargie` daté de `maintenant`, pour le badge surprise « Mission élargie » (#97).
// L'Élève accepte d'élargir par une Réponse proposée libre du prof (voir lib/agent.js), pas par une action de l'appli :
// c'est donc l'ajout d'Objectifs, constaté après le tour, qui marque l'élargissement.
async function conclureTour({ slug, id, lecon, premier, pagesAvant, affiche, etatLecon, reponse, sessionId, cout, maintenant, rebond = 'nouvelle', choixImposes }) {
  const extrait = extraireChoix(reponse);
  const { texte } = extrait;
  // Images déclarées par le prof rapatriées dans la Leçon ; celles retirées sont signalées au tour suivant (une fois).
  // Celles d'avant ce tour restent à signaler tant que son prompt ne les a pas portées (premier tour : pas de préambule).
  const nouvelles = await rapatrierImages(store.leconDir(slug, id)).catch((e) => {
    console.error(`Images de ${id} : ${e.message}`);
    return [];
  });
  const imagesRetirees = imagesASignaler(premier ? lecon.imagesRetirees : [], nouvelles);
  // Questions de quiz ignorées par le Kit dans les pages écrites par ce tour (spec #48) : signalées au tour suivant,
  // une fois, comme les images retirées.
  const ignorees = await store.questionsIgnoreesDepuis(slug, id, pagesAvant).catch((e) => {
    console.error(`Quiz de ${id} : ${e.message}`);
    return [];
  });
  const questionsIgnorees = [...(premier ? lecon.questionsIgnorees : []), ...ignorees];
  // Schémas SVG mal lisibles des pages écrites par ce tour (ticket #134) : signalés de même, la page n'est pas touchée.
  const schemas = await store.schemasAReprendreDepuis(slug, id, pagesAvant).catch((e) => {
    console.error(`Schémas de ${id} : ${e.message}`);
    return [];
  });
  const schemasAReprendre = [...(premier ? lecon.schemasAReprendre : []), ...schemas];
  // Pages et parties trop longues des pages écrites par ce tour (ticket #156) : signalées de même, page intacte.
  const longueurs = await store.longueursAReprendreDepuis(slug, id, pagesAvant).catch((e) => {
    console.error(`Longueur des pages de ${id} : ${e.message}`);
    return [];
  });
  const longueursAReprendre = [...(premier ? lecon.longueursAReprendre : []), ...longueurs];
  // Questions qui répètent une Question de la Banque (ticket #258) : signalées de même, page intacte.
  const repetees = await store.questionsRepeteesDepuis(slug, id, pagesAvant).catch((e) => {
    console.error(`Questions répétées de ${id} : ${e.message}`);
    return [];
  });
  const questionsRepetees = [...(premier ? lecon.questionsRepetees : []), ...repetees];
  // Erreurs de forme des quiz (ticket #259) : signalées de même, page intacte.
  const malFormes = await store.quizMalFormesDepuis(slug, id, pagesAvant).catch((e) => {
    console.error(`Contrôle des quiz de ${id} : ${e.message}`);
    return [];
  });
  const quizMalFormes = [...(premier ? lecon.quizMalFormes : []), ...malFormes];
  // Rebond qui a fait créer les pages de ce tour (#147) : « nouvelle » sauf Revoir, Défi et Réviser.
  const pages = await store.pagesEcritesDepuis(slug, id, pagesAvant).catch(() => []);
  // Fin de Leçon libre (mission à élargir) ou fin de mission d'une Leçon scolaire (#310) : l'appli met en forme les pistes du prof, la suite prévue `ensuite` (#262)
  // en tête sous son titre, et « J'ai fini pour aujourd'hui » en dernier (voir choixElargir).
  const choix = (choixImposes && !pages.length && choixImposes(extrait.choix)) || extrait.choix;
  await store.enregistrerTour(slug, id, { sessionId, question: affiche, reponse: texte, details: choix && { choix }, etatLecon: { ...etatLecon, imagesRetirees, questionsIgnorees, schemasAReprendre, longueursAReprendre, questionsRepetees, quizMalFormes }, cout, pagesRebond: { pages, rebond } });
  relancerPropositions(slug);
  const apres = await store.lireLecon(slug, id);
  if (apres.mode === 'libre' && lecon.objectifs.length > 0 && apres.objectifs.length > lecon.objectifs.length) {
    await noterEvenement(slug, { type: 'mission-elargie', date: new Date(maintenant).toISOString(), lecon: id });
  }
  return apres;
}

// Page suivante préparée pendant le quiz (#74) : quand un tour laisse une Page de leçon affichée, un seul tour du prof
// en arrière-plan prépare la page du Rebond le plus probable (lib/preparation.js), dans un dossier à part. Sans page
// préparée pendant le quiz, son Retour en fait préparer une, qui reçoit alors les résultats du quiz. Jamais en
// même temps qu'un autre tour de la Leçon : il ne démarre pas si la Leçon est occupée, et tout tour suivant l'attend.
// Coupée sans relais (la session du prof ne se reprend pas ailleurs que dans la Leçon), par CARTABLE_PREPARATION=0,
// par le Profil ou quand trop de pages préparées restent inutilisées.
function preparerPageSuivante(slug, id) {
  (async () => {
    const cle = cleLecon(slug, id);
    if (enCours.has(cle) || preparations.has(cle)) return;
    const profil = await store.lireEleve(slug);
    const { active, suspendue } = await etatPreparations(slug, profil);
    if (!active || suspendue) return;
    const lecon = await store.lireLecon(slug, id);
    // Historique de révision de l'Élève, lu seulement quand la prévision en dépend (révision, ou Leçon qu'il Révise).
    const historique = lecon.mode === 'revision' || lecon.reviserEnCours ? historiqueRevision(await store.leconsLues(slug)) : [];
    const prevision = pagePrevue(lecon, await store.quizDeLaPage(slug, id, lecon.pages.at(-1)), historique);
    if (!prevision || enCours.has(cle) || preparations.has(cle)) return;
    const fin = (async () => {
      const cwd = await store.preparerDossierPreparation(slug, id);
      const tour = await lancerAgent({
        cwd,
        prompt: `/mattpocock-skills:teach ${preambuleRelais(lecon, { resultatsQuiz: false, signalements: false })}\n\n${consignePreparation(prevision, lecon)}`,
        consignes: consignesLecon(profil),
        tache: 'rebond',
      });
      const { reponse, sessionId, cout } = await corrigerQuiz(tour, { slug, id, cwd, profil, tache: 'rebond', preparee: true });
      return { reponse, sessionId, cout: cout && { ...cout, relais: true, preparee: true } };
    })().catch(async (e) => {
      // Préparation ratée : écartée, mais son coût, s'il est connu, compte avec la Leçon.
      console.error(`Page préparée de ${id} : ${e.message}`);
      await store.ecarterPreparation(slug, id).catch(() => {});
      if (e.cout) await store.ajouterCoutLecon(slug, id, { ...e.cout, relais: true, preparee: true, inutilisee: true }).catch(() => {});
      return null;
    });
    const preparation = { prevision, fin, travaille: true };
    preparations.set(cle, preparation);
    fin.finally(() => {
      preparation.travaille = false; // finie, même si la page attend encore l'Élève : la file des cartes peut reprendre
      composerCartes(slug);
    });
  })().catch((e) => console.error(`Page préparée de ${id} : ${e.message}`));
}

// Pages préparées de l'Élève : `active` (ni coupée par CARTABLE_PREPARATION=0 ou par le Profil, ni sans relais), et le
// bilan de leurs issues (taux d'inutilisation, suspension, voir lib/preparation.js).
async function etatPreparations(slug, profil) {
  return { active: RELAIS && PREPARATION && profil.preparerPages, ...bilanPreparations(await store.lirePreparations(slug)) };
}

// Page préparée de la Leçon, attendue si elle est en cours, et retirée : { prevision, reponse, sessionId, cout },
// ou null (aucune, ou tour raté).
async function prendrePreparation(slug, id) {
  const preparation = preparations.get(cleLecon(slug, id));
  if (!preparation) return null;
  const resultat = await preparation.fin;
  preparations.delete(cleLecon(slug, id));
  return resultat && { ...preparation, ...resultat };
}

// Page préparée inutilisée : écartée, son coût compté avec la Leçon, son issue notée.
async function ecarterPreparation(slug, id, preparation) {
  if (!preparation) return;
  await store.ecarterPreparation(slug, id);
  if (preparation.cout) await store.ajouterCoutLecon(slug, id, { ...preparation.cout, inutilisee: true });
  await store.noterPreparation(slug, { lecon: id, action: preparation.prevision.action, utilisee: false });
}

// Page préparée retenue pour le Rebond `action` : elle devient la Page de leçon, sans nouveau tour.
async function adopterPreparation(slug, id, preparation, action, maintenant) {
  const lecon = await store.lireLecon(slug, id);
  const pagesAvant = await store.instantanePages(slug, id);
  await store.adopterPreparation(slug, id);
  await store.noterPreparation(slug, { lecon: id, action, utilisee: true });
  const { reponse, sessionId, cout } = preparation;
  return conclureTour({ slug, id, lecon, premier: false, pagesAvant, affiche: REBONDS[action].phrase, etatLecon: ETAT_APRES_REBOND[action], reponse, sessionId, cout, maintenant, rebond: REBOND_DE_PAGE[action] });
}

// Suppression définitive d'une Leçon archivée (#203). La Leçon est occupée le temps de la suppression (un tour du prof ou
// un Retour de quiz en cours : 409) ; la page préparée en cours est attendue puis effacée avec elle, et les tâches de
// fond (Variantes, composition de carte) qui finissent après coup ne recréent rien (voir store.supprimerLecon).
async function supprimerLecon(slug, id) {
  const { archivee } = await store.lireLecon(slug, id); // 404 si absente
  if (!archivee) throw new HttpError(409, "Cette leçon n'est pas rangée : on ne peut pas la supprimer");
  await occuper(slug, id, async () => {
    await prendrePreparation(slug, id);
    await store.supprimerLecon(slug, id);
  });
  variantesARelancer.get(slug)?.delete(id);
  return { supprimee: id };
}

// Tour d'agent hors Leçon, en arrière-plan : on ne l'attend pas. Pendant ce tour, on sert les `anciennes` Propositions
// (l'agent réécrit le fichier sur place) ; s'il échoue sans laisser de Propositions utilisables, on les remet.
// `varier` (« D'autres idées » seulement) : l'agent reçoit l'historique des titres déjà proposés pour s'en écarter.
function genererPropositions(slug, anciennes = [], { varier = false } = {}) {
  taches.demarrer('propositions', slug, async () => {
    try {
      const profil = await store.lireEleve(slug);
      const lecons = await store.listerLecons(slug, { archivees: 'avec' }); // une Leçon rangée n'est pas reproposée (#203)
      const dejaProposes = varier ? await store.lireHistoriquePropositions(slug) : [];
      await taches.tour({
        cwd: await store.preparerPropositionsDir(slug),
        prompt: `Prépare ${profil.nombrePropositions} Propositions de nouvelles Leçons pour cet élève.`,
        consignes: consignesPropositions(profil, lecons, dejaProposes),
        tache: 'propositions',
        teach: false,
        coutVers: (cout) => store.enregistrerCout(slug, 'propositions', cout),
      });
    } catch (e) {
      console.error(`Propositions de ${slug} : ${e.message}`);
    }
    // Un lot validé et nouveau, que l'Élève va voir, rejoint l'historique, même si l'agent a échoué après l'avoir écrit.
    // Un lot raté (restauré) ou laissé tel quel n'y entre pas.
    const lot = await store.lirePropositions(slug);
    if (!lot) {
      if (anciennes.length) await store.ecrirePropositions(slug, anciennes);
      return;
    }
    const titres = lot.map((p) => p.titre);
    if (titres.join('\n') !== anciennes.map((p) => p.titre).join('\n')) await store.ajouterHistoriquePropositions(slug, titres);
  }, {
    libelle: `Propositions de ${slug}`,
    valeur: anciennes, // servies pendant ce tour : l'agent réécrit le fichier sur place
    fin: () => { if (propositionsARelancer.delete(slug)) relancerPropositions(slug); },
  });
}

async function lirePropositions(slug) {
  if (taches.travaille('propositions', slug)) return { etat: 'en préparation', propositions: taches.valeur('propositions', slug) };
  const propositions = await store.lirePropositions(slug);
  return propositions ? { etat: 'prêtes', propositions } : { etat: 'indisponibles', propositions: [] };
}

// Après chaque tour de séance : Propositions mises à jour d'après les Leçons, sans retarder la réponse à l'élève.
// Si une génération est déjà en cours, elle a lu les Leçons avant ce tour : on en relance une seule après elle.
function relancerPropositions(slug) {
  if (taches.travaille('propositions', slug)) {
    propositionsARelancer.add(slug);
    return;
  }
  store.lirePropositions(slug)
    .then((anciennes) => genererPropositions(slug, anciennes ?? []))
    .catch((e) => console.error(`Propositions de ${slug} : ${e.message}`));
}

// « D'autres idées » : relance la génération sans l'attendre, jamais deux à la fois pour un même Élève.
// Bulletin (#244) : ce que la Vue parent montre. Un relevé « en cours » sans tour qui travaille (serveur redémarré
// pendant le relevé) est montré comme raté : le parent peut redéposer ou tout saisir à la main.
async function etatBulletins(slug) {
  const profil = await store.lireEleve(slug);
  const fichier = await store.modifierBulletins(slug, (f) => [f, f]);
  let releve = fichier?.releve ?? null;
  if (releve?.etat === 'en-cours' && !taches.travaille('bulletin', slug)) releve = { etat: 'echec' };
  const categories = categoriesDuNiveau(profil.niveau);
  return { ...vueBulletins(fichier), releve, categories, bilans: await bilansDe(slug), ...(releve?.etat === 'pret' && { proposees: matieresProposees(releve.releve) }) };
}

// « Ton prof te recommande » (#339, #341, ADR 0008) : calculé par l'appli, sans tour du prof, puis figé dans le journal du jour
// (`recommandations.json`) : la route écrit. Au client, seulement ce que l'Élève peut lire : jamais la raison d'une Lacune, d'un
// Bulletin ou d'une Matière à soutenir (`raisons` reste dans le journal). Événements : « affichée » une fois par jour et par
// cible, « faite » une fois.
async function recommandationsDe(slug, maintenant) {
  const [programme, profil, point, bulletins, evenements, sessions, emploiDuTemps] = await Promise.all([lireProgramme(slug, maintenant), store.lireEleve(slug), store.modifierPoint(slug, (f) => [f, f]),
    store.modifierBulletins(slug, (f) => [f, f]), store.lireEvenements(slug), EPREUVES, store.lireEmploiDuTemps(slug)]);
  const { lecons, soutenir, epingles, propositionsBilan, listes, niveau } = programme;
  const alertes = alertesVeille({ lecons, soutenir, ignorees: bulletins?.alertesIgnorees ?? {}, maintenant });
  const nonAcquis = Object.fromEntries((bulletins?.bulletins?.at(-1)?.releve?.matieres ?? [])
    .map((m) => [m.categorie, competencesEvaluees(m).filter((c) => estNonAcquis(c.appreciation)).map((c) => c.intitule)]).filter(([, c]) => c.length));
  const entree = { lecons, suggestions: point?.suggestions ?? [], soutenir, maintenant, surveiller: alertes.matieres.map((m) => m.categorie), points: pointsDe(point),
    epreuves: epreuvesAVenir(sessions, profil, maintenant), chapitres: alertes.chapitres, epingles, propositionsBilan, attendus: attendusDuReperage(listes, niveau, Object.keys(listes[niveau] ?? {})), nonAcquis,
    grille: grilleActive(emploiDuTemps), quotaEpuise: quotaEpuise(slug, maintenant) };
  const { liste, noter } = await store.modifierRecommandations(slug, (journal) => {
    // Cibles écartées par le parent (#342) : jamais recommandées, et sorties sans bruit de la liste du jour.
    const ecartee = ecarteurDesCibles(journal), lassee = ecarteurDuJournal(journal, maintenant);
    const candidates = recommandations({ ...entree, ecarter: (c) => ecartee(c) || lassee(c) });
    const existent = new Set([...ciblesEnBesoin(entree)].filter((cible) => !ecartee({ cible })));
    const [apres, { affichees, faites, disparues }] = majJournal(journal, candidates, { maintenant, lecons, evenements, existent });
    const source = (cible) => apres.liste.find((e) => e.cible === cible)?.source;
    return [apres, { liste: apres.liste, noter: [...affichees.map((cible) => ['recommandation-affichee', cible, source(cible)]), ...faites.map((cible) => ['recommandation-faite', cible, source(cible)]), ...disparues.map((cible) => ['recommandation-disparue', cible, source(cible)])] }];
  });
  const date = new Date(maintenant).toISOString();
  for (const [type, cible, source] of noter) await noterEvenement(slug, { type, date, cible, ...(cible.startsWith('lecon:') && { lecon: cible.slice(6) }), ...(source && { source }) });
  return { recommandations: vueJournal(liste) };
}

// Quota (#340) : l'appli ne le lit nulle part ; « Claude est fatigué » au dernier tour d'un Élève le tient pour épuisé
// RECO_QUOTA_HEURES heures (en mémoire : un redémarrage l'oublie). À rang égal, les recommandations sans tour du prof passent devant.
const quotaEpuiseLe = new Map();
const quotaEpuise = (slug, maintenant) => maintenant - (quotaEpuiseLe.get(slug) ?? -Infinity) < RECO_QUOTA_HEURES * 3_600_000;

// Emploi du temps (#267) : la grille active, le relevé en cours (comme le Bulletin : « en cours » sans tour qui
// travaille est montré comme raté) et les Catégories du Niveau.
async function etatEmploiDuTemps(slug) {
  const profil = await store.lireEleve(slug);
  const fichier = await store.lireEmploiDuTemps(slug);
  let releve = fichier?.releve ?? null;
  if (releve?.etat === 'en-cours' && !taches.travaille('emploiDuTemps', slug)) releve = { etat: 'echec' };
  return { ...vueEmploiDuTemps(fichier), releve, categories: categoriesDuNiveau(profil.niveau) };
}

// Rubrique « Recommandations » de la Vue parent (#342) : celles du jour avec toutes leurs raisons, l'historique de 14 jours, les
// cibles écartées, et les matières de la grille sans donnée de classe depuis SEMAINES_SANS_DONNEE semaines. Lecture seule : le journal n'est écrit
// que par l'accueil de l'Élève.
async function recommandationsParent(slug, { lecons, point, bulletins, maintenant }) {
  const [journal, edt] = await Promise.all([store.modifierRecommandations(slug, (j) => [j, j]), store.lireEmploiDuTemps(slug)]);
  return { ...vueParentRecommandations(journal, { lecons, maintenant }),
    sansDonnee: matieresSansDonnee({ grille: grilleActive(edt), points: pointsDe(point), lecons, bulletins: bulletins?.bulletins ?? [], maintenant }) };
}

// « Ne plus recommander » (ecartee: true) ou « Rétablir » (false) une cible : { cible, libelle, ecartee } ; l'accueil n'en parle plus.
async function ecarterRecommandation(slug, corps, maintenant) {
  const { cible, libelle, ecartee } = corps ?? {};
  if (typeof cible !== 'string' || !CIBLE_VALIDE.test(cible) || typeof ecartee !== 'boolean') throw new HttpError(400, 'Cible ou choix invalide');
  await store.modifierRecommandations(slug, (j) => [ecartee ? ecarterCible(j, { cible, libelle: typeof libelle === 'string' ? libelle : cible, maintenant }) : retablirCible(j, cible), null]);
}

// Bilans (#245) : pour chaque Matière à soutenir, s'il est à proposer, la Leçon Bilan déjà ouverte, et `repli` quand le
// niveau de l'Élève n'a pas encore de liste d'attendus (le Bilan s'appuie alors sur le bulletin seul).
async function bilansDe(slug) {
  const [profil, fichier, lecons, listes] = await Promise.all([store.lireEleve(slug), store.modifierBulletins(slug, (f) => [f, f]), store.leconsLues(slug), ATTENDUS]);
  const matieres = fichier?.matieresASoutenir ?? [];
  const aProposer = bilansAProposer(matieres, lecons);
  return matieres.map((categorie) => {
    const [lecon] = bilansDeMatiere(lecons, categorie);
    return { categorie, repli: attendusDuBilan(listes, profil.niveau, categorie).repli, proposer: aProposer.includes(categorie), ...(lecon && { lecon: lecon.id, fait: Array.isArray(lecon.bilan.rates) }) };
  });
}

// Lectures du Programme (#280, #284) : Profil, Matières à soutenir, Leçons et listes d'attendus. Un attendu devenu Retenu
// perd ici son épingle, dans le Profil aussi (écrit seulement s'il change) : elle ne revient pas si sa Maîtrise baisse.
// `{ niveau, epingles, soutenir, lecons, listes }`, et de quoi appeler programmeDeMatiere pour une Catégorie.
async function lireProgramme(slug, maintenant) {
  const [profil, fichier, lecons, listes] = await Promise.all([store.lireEleve(slug), store.modifierBulletins(slug, (f) => [f, f]), store.leconsLues(slug, { maintenant }), ATTENDUS]);
  const { niveau } = profil;
  let epingles = epinglesSansRetenus({ epingles: profil.epingles, listes, niveau, lecons });
  if (epingles !== profil.epingles) ({ epingles } = await store.modifierProfil(slug, { epingles }));
  const matiere = (categorie, points) => {
    const programme = programmeDeMatiere({ listes, niveau, categorie, lecons, epingles, points, maintenant });
    // Boutons « Faire le point » (#352) de la matière et (#353) de chaque thème.
    return programme && { ...programme, point: etatBoutonBilan(lecons, categorie, maintenant), themes: programme.themes.map((t) => ({ ...t, point: etatBoutonBilan(lecons, categorie, maintenant, { theme: t.theme }) })) };
  };
  return { niveau, epingles, propositionsBilan: profil.propositionsBilan ?? {}, soutenir: fichier?.matieresASoutenir ?? [], lecons, listes, matiere };
}

// Programme de l'Élève (#280, lib/programme.js) : sans `categorie`, ses matières qui ont une liste d'attendus (Matières à
// soutenir d'abord) ; avec, les attendus de cette matière par thème et leur état (null si elle n'a pas de liste).
async function programmeDe(slug, categorie, maintenant) {
  const p = await lireProgramme(slug, maintenant);
  if (!categorie) return { matieres: matieresDuProgramme(p) };
  return p.matiere(categorie, pointsDe(await store.modifierPoint(slug, (f) => [f, f]))); // « Vu en classe » (#283)
}

// Rubrique Programme de la Vue parent (#284) : le Programme de chaque matière qui a une liste, en une lecture.
async function programmeParent(slug, maintenant) {
  const p = await lireProgramme(slug, maintenant);
  return { matieres: matieresDuProgramme(p).map((m) => ({ ...p.matiere(m.categorie), soutenir: m.soutenir, bilans: historiqueBilans(p.lecons, m.categorie), proposition: p.propositionsBilan[m.categorie] ?? null })) };
}

// Épingle du parent posée ou retirée (#284) : l'attendu doit être de cette Catégorie et du niveau de l'Élève ; une
// épingle de plus que EPINGLES_MAX est refusée, comme celle d'un attendu Retenu.
async function basculerEpingleDe(slug, { categorie, id, epingle }, maintenant) {
  const p = await lireProgramme(slug, maintenant);
  const attendu = typeof id === 'string' ? attenduDeLId(p.listes, id) : null;
  if (typeof epingle !== 'boolean' || !attendu || attendu.categorie !== categorie || attendu.niveau !== p.niveau) throw new HttpError(400, 'Attendu ou choix invalide');
  const r = basculerEpingle({ epingles: p.epingles, categorie, id, epingle, attendus: attendusDeMatiere({ ...p, categorie }) });
  if (r.refus === 'max') throw new HttpError(409, 'Trois attendus au plus par matière : retire d’abord une épingle.');
  if (r.refus === 'retenu') throw new HttpError(409, 'Cet attendu est déjà Retenu : pas besoin de l’épingler.');
  const { epingles } = await store.modifierProfil(slug, { epingles: r.epingles });
  return programmeDeMatiere({ ...p, categorie, epingles, maintenant });
}

// Le thème est dans la liste d'attendus de la matière au niveau de l'Élève (Bilan de thème, #353, et sa proposition, #354).
const themeConnu = (listes, niveau, categorie, theme) => typeof theme === 'string' && attendusDuTheme(listes, niveau, categorie, theme).length > 0;

// Bilan proposé par le parent (#354), ou retiré : { categorie, perimetre, theme?, propose } → la matière à jour. Une seule
// proposition par matière (la nouvelle remplace l'ancienne), qui ne crée aucune Leçon et ne coûte aucun tour. Même validité
// que la création du Bilan : une matière avec liste d'attendus au niveau, un thème de cette liste.
async function proposerBilanDe(slug, { categorie, perimetre, theme, propose }, maintenant) {
  if (typeof propose !== 'boolean' || typeof categorie !== 'string') throw new HttpError(400, 'Matière ou choix invalide');
  const p = await lireProgramme(slug, maintenant);
  let propositionsBilan = p.propositionsBilan;
  if (propose) {
    if (perimetre !== 'matiere' && perimetre !== 'theme') throw new HttpError(400, 'Périmètre invalide');
    if (!p.listes?.[p.niveau]?.[categorie]) throw new HttpError(400, "Cette matière n'a pas de liste d'attendus pour son niveau");
    if (perimetre === 'theme' && !themeConnu(p.listes, p.niveau, categorie, theme)) throw new HttpError(400, "Ce thème n'est pas dans son programme");
    propositionsBilan = proposerBilan(propositionsBilan, { categorie, perimetre, theme, maintenant });
  } else propositionsBilan = retirerProposition(propositionsBilan, categorie);
  ({ propositionsBilan } = await store.modifierProfil(slug, { propositionsBilan }));
  return { ...p.matiere(categorie), proposition: propositionsBilan[categorie] ?? null };
}

// Nouvelle Leçon Bilan de matière (#245, #352) ou de thème (#353) : Leçon libre sans document ni Cadrage. Matière : le premier
// quiz porte sur les attendus du niveau d'avant (sauf Prérequis acquis, #279) puis du sien, et sur les compétences en échec
// du dernier bulletin ; toute matière qui a une liste d'attendus (une Matière à soutenir sans liste s'appuie sur son
// bulletin). Thème : seulement les attendus du thème au niveau de l'Élève (400 si le thème est inconnu). 409 tant que le
// Bilan précédent du même périmètre est en cours ou avant le lendemain de son quiz ; un Bilan de matière et un Bilan de
// thème peuvent être en cours ensemble. Un 2e appel pendant la création reçoit la même Leçon : { statut: 201 | 200, lecon }.
async function nouveauBilan(slug, categorie, maintenant, { theme = null } = {}) {
  const perimetre = theme === null ? 'matiere' : 'theme';
  const cle = `${slug}/bilan:${categorie}${theme === null ? '' : `|${theme}`}`;
  const [profil, fichier, lecons, listes] = await Promise.all([store.lireEleve(slug), store.modifierBulletins(slug, (f) => [f, f]), store.leconsLues(slug), ATTENDUS]);
  if (perimetre === 'theme') {
    if (!themeConnu(listes, profil.niveau, categorie, theme)) throw new HttpError(400, "Ce thème n'est pas dans ton programme");
  } else if (!listes?.[profil.niveau]?.[categorie] && !(fichier?.matieresASoutenir ?? []).includes(categorie)) throw new HttpError(400, "Cette matière n'a pas de liste d'attendus pour ton niveau");
  // Vérifié après les lectures et sans `await` jusqu'au `set` : une demande arrivée pendant ces lectures voit la création.
  if (bilansEnCreation.has(cle)) return { statut: 200, lecon: await bilansEnCreation.get(cle) };
  // Une proposition du parent (#354) passe outre « refaire dès le lendemain », pas l'unicité d'un Bilan en cours.
  const proposition = propositionCorrespondante(profil.propositionsBilan, { categorie, perimetre, theme });
  const refus = peutCreerBilan(bilansDuPerimetre(lecons, { categorie, perimetre, theme }), maintenant).refus;
  if (refus === 'en-cours') throw new HttpError(409, 'Ton point est déjà en cours : continue-le.');
  if (refus && !proposition) throw new HttpError(409, 'Tu pourras refaire le point demain.');
  const creation = (async () => {
    const matiere = fichier?.bulletins?.at(-1)?.releve?.matieres?.find((m) => m.categorie === categorie) ?? null;
    const { attendus, repli } = perimetre === 'theme'
      ? { attendus: attendusDuTheme(listes, profil.niveau, categorie, theme), repli: false }
      : attendusDuBilan(listes, profil.niveau, categorie, matiere, { prerequisAcquis: profil.prerequisAcquis });
    const sujet = perimetre === 'theme' ? `Bilan de ${categorie} : ${theme}` : `Bilan de ${categorie}`;
    const lecon = await store.creerLecon(slug, { sujet, mode: 'libre', bilan: { categorie, niveau: profil.niveau, attendus, repli, perimetre, ...(theme !== null && { theme }), ...(proposition && { propose: true }) } });
    const prompt = consignesBilan({ categorie, niveau: profil.niveau, attendus, repli, matiere: perimetre === 'theme' ? null : matiere, perimetre, theme });
    const tour = await tourDeParole({ slug, id: lecon.id, prompt, affiche: sujet, premier: true, maintenant });
    // Le premier tour est parti : la proposition est consommée (relue, le parent a pu en poser une autre entre-temps).
    if (proposition) await store.modifierProfil(slug, { propositionsBilan: consommerProposition((await store.lireEleve(slug)).propositionsBilan, { categorie, perimetre, theme }) });
    return tour;
  })();
  bilansEnCreation.set(cle, creation);
  try {
    return { statut: 201, lecon: await creation };
  } finally {
    bilansEnCreation.delete(cle);
  }
}

// Toucher un attendu du Programme (#281) : rouvre sa Leçon d'attendu non archivée (200) ou en crée une (201), Leçon
// libre dont la mission est l'attendu et dont le seul Cadrage est « Tu en sais déjà… ». Un 2e toucher pendant la création
// attend la même création et reçoit la même Leçon : jamais deux Leçons pour un attendu.
async function leconDAttenduOuNouvelle(slug, idAttendu, brut, maintenant) {
  const cadrage = validerCadrage(brut, 'attendu');
  const cle = `${slug}/${idAttendu}`;
  const [profil, bulletins, lecons, listes] = await Promise.all([store.lireEleve(slug), store.modifierBulletins(slug, (f) => [f, f]), store.leconsLues(slug, { maintenant }), ATTENDUS]);
  const attendu = attenduDeLId(listes, idAttendu);
  if (!attendu || attendu.niveau !== profil.niveau) throw new HttpError(400, "Cet attendu n'est pas dans ton programme");
  const existante = leconAOuvrir(lecons, idAttendu);
  if (existante) return { statut: 200, lecon: await store.lireLecon(slug, existante.id, { maintenant }) };
  // Vérifié après les lectures et sans `await` jusqu'au `set` : un toucher arrivé pendant ces lectures voit la création.
  if (attendusEnCreation.has(cle)) return { statut: 200, lecon: await attendusEnCreation.get(cle) };
  const creation = (async () => {
    const soutenir = bulletins?.matieresASoutenir?.includes(attendu.categorie);
    const matiere = soutenir ? bulletins.bulletins?.at(-1)?.releve?.matieres?.find((m) => m.categorie === attendu.categorie) : null;
    const competences = competencesEvaluees(matiere).map((c) => c.intitule);
    const { texte } = attendu;
    const lecon = await store.creerLecon(slug, { sujet: texte, mode: 'libre', cadrage, attendu: attenduDeLaLecon(attendu) });
    const prompt = `${promptCadrage(texte, cadrage)}\n${consignesAttendu({ attendu, cadrage, competences })}`;
    return tourDeParole({ slug, id: lecon.id, prompt, affiche: texte, premier: true, maintenant });
  })();
  attendusEnCreation.set(cle, creation);
  try {
    return { statut: 201, lecon: await creation };
  } finally {
    attendusEnCreation.delete(cle);
  }
}

// Diagnostic du parent (#296) avec, quand il y en a une, la suggestion de Leçon de sa notion et son issue (#297).
function diagnosticsAvecSuggestions(diagnostics, suggestions = [], lecons, maintenant) {
  const avecIssue = suggestionsAvecIssue(suggestions, lecons, maintenant);
  return diagnostics.map((d) => {
    const s = avecIssue.find((x) => x.cle === cleSuggestion(d));
    return s ? { ...d, suggestion: { date: s.date, issue: s.issue } } : d;
  });
}

// Lacune (#297) : après une réponse aux questions du Point, une notion qui montre une lacune fait enregistrer une
// suggestion de Leçon (point.json, `suggestions`) ; l'issue (suivie, expirée) se dérive à la lecture, sans autre écriture.
async function noterSuggestions(slug, maintenant) {
  const [fichier, lecons] = await Promise.all([store.modifierPoint(slug, (f) => [f, f]), store.leconsLues(slug, { maintenant })]);
  const nouvelles = nouvellesSuggestions({ diagnostics: diagnosticsDuPoint(pointsDe(fichier), lecons), suggestions: fichier?.suggestions ?? [], maintenant });
  if (!nouvelles.length) return;
  await store.modifierPoint(slug, (f) => [avecSuggestions(f, nouvelles), null]);
}

// Point de la semaine (#246, lib/point-semaine.js) : ce que l'Élève voit cette semaine. Un repérage « en cours » sans tour
// qui travaille (serveur redémarré) est montré comme raté : l'Élève passe aux Réponses proposées.
async function etatPoint(slug, maintenant) {
  const semaine = semaineDe(maintenant);
  // Les tâches d'arrière-plan se lisent AVANT le fichier : une tâche qui finit entre les deux a déjà écrit son résultat.
  const repereEnCours = taches.travaille('point', slug);
  const preparationEnCours = taches.travaille('questionsPoint', slug);
  const [profil, bulletins, fichier, lecons, listes] = await Promise.all([
    store.lireEleve(slug), store.modifierBulletins(slug, (f) => [f, f]), store.modifierPoint(slug, (f) => [f, f]), store.leconsLues(slug, { maintenant }), ATTENDUS]);
  const categories = categoriesDuNiveau(profil.niveau);
  let reperage = fichier?.reperage?.semaine === semaine ? fichier.reperage : null;
  if (reperage?.etat === 'en-cours' && !repereEnCours) reperage = { etat: 'echec' };
  const point = pointsDe(fichier).find((p) => p.semaine === semaine);
  // Serveur redémarré pendant la préparation des questions du Point (#292) : elle reprend là où elle en était.
  if (point?.matieres.some((m) => m.preparation === ETAT_PREPARATION.EN_COURS) && !preparationEnCours) preparerQuestionsDuPoint(slug, semaine);
  const leconDe = (id) => lecons.find((l) => l.id === id);
  const { restantes, enPreparation } = serieDuPoint({ lecons, points: pointsDe(fichier), semaine }); // série « Mes questions de la semaine » (#295)
  return {
    semaine,
    questionsRestantes: restantes,
    enPreparation,
    aProposer: pointAProposer(fichier, semaine),
    soutenir: bulletins?.matieresASoutenir ?? [],
    categories,
    proposees: reponsesProposees(listes, profil.niveau, categories),
    // Le rapprochement notion → attendu (#282) reste côté serveur : l'Élève ne le voit pas.
    reperage: reperage && { etat: reperage.etat, matieres: (reperage.matieres ?? []).map(({ attendu: _a, ...m }) => m), absences: reperage.absences ?? [], doutesMatiere: reperage.doutesMatiere ?? [] },
    cetteSemaine: point ? { ...point, matieres: point.matieres.map((m) => (m.lecon
      ? { ...m, titreLecon: leconDe(m.lecon)?.titre ?? m.notion }
      : m)) } : null,
  };
}

// Point confirmé par l'Élève : chaque matière vue et à soutenir est rangée dans la Leçon de son chapitre (`lecon` : un id
// choisi, « nouvelle », ou rien pour laisser l'appli la reconnaître). Une notion qui hésite entre deux Leçons n'enregistre
// rien : la réponse liste `aChoisir`, l'Élève choisit. Les Leçons nouvelles sont créées ici, sans tour du prof.
// Attendu (#282) : une notion vue garde l'attendu que l'agent lui a relié au repérage (attenduDeLaNotion), jamais celui
// envoyé par le client ; ses questions vont dans la Leçon d'attendu, et une Leçon nouvelle pour elle en devient une.
async function confirmerPointSemaine(slug, corps, maintenant) {
  const semaine = semaineDe(maintenant);
  const [profil, bulletins, lecons, listes] = await Promise.all([
    store.lireEleve(slug), store.modifierBulletins(slug, (f) => [f, f]), store.leconsLues(slug, { maintenant }), ATTENDUS]);
  const categories = categoriesDuNiveau(profil.niveau);
  const attendus = attendusDuReperage(listes, profil.niveau, categories);
  const soutenir = bulletins?.matieresASoutenir ?? [];
  const matieres = (Array.isArray(corps?.matieres) ? corps.matieres : []).filter((m) => m && categories.includes(m.categorie)).slice(0, 30);
  if (!matieres.length) throw new HttpError(400, 'Confirme au moins une matière');
  const fichierPoint = await store.modifierPoint(slug, (f) => [f, f]);
  const reperage = fichierPoint?.reperage?.etat === 'pret' && fichierPoint.reperage.semaine === semaine ? fichierPoint.reperage : null;
  // « Pas d'école cette semaine » (revue #265) : une semaine sans cours, ses doutes sur la matière n'ont plus d'objet et
  // ses absences lues n'en sont pas. Sinon, aucun Point tant qu'un doute reste ouvert : l'appli ne range jamais un cours
  // à la place de l'Élève (son créneau dans une ligne, ou « Pas un cours » dans `doutes`).
  const conge = corps?.conge === true;
  const ouverts = conge ? [] : doutesOuverts(reperage?.doutesMatiere, matieres, corps?.doutes);
  if (ouverts.length) {
    throw new HttpError(400, `Dis d’abord dans quelle matière ranger ${ouverts.map((d) => (d.creneau ? texteCreneau(d.creneau) : `« ${d.contenu} »`)).join(', ')} (ou « Pas un cours »).`);
  }
  // Rétention (lib/veille.js) : une ou deux des matières non soutenues vues, à tour de rôle, reprennent la notion de la
  // semaine précédente.
  const notionDe = (m) => (typeof m.notion === 'string' ? m.notion.trim().slice(0, 160) : '');
  const vues = matieres.filter((m) => m.etat === 'vu' && notionDe(m));
  const anciens = pointsDe(fichierPoint).filter((p) => p.semaine < semaine).sort((a, b) => a.semaine.localeCompare(b.semaine));
  const nonSoutenues = vues.map((m) => m.categorie).filter((c) => !soutenir.includes(c));
  const precedentes = (anciens.at(-1)?.matieres ?? []).filter((e) => e.veille && e.notion && nonSoutenues.includes(e.categorie));
  const tour = matieresRetention(precedentes.map((e) => e.categorie), semaine);
  const retention = Object.fromEntries(precedentes.filter((e) => tour.includes(e.categorie)).map((e) => [e.categorie, e.notion]));
  const aChoisir = [];
  const choisies = [];
  for (const m of matieres) {
    const notion = notionDe(m);
    // Créneaux d'origine (#268) : envoyés avec la ligne, nettoyés par confirmerPoint.
    const etat = m.etat === 'vu' && notion ? 'vu' : 'rien';
    const attendu = etat === 'vu' ? attenduDeLaNotion({ categorie: m.categorie, notion }, reperage, attendus) : null;
    const entree = { categorie: m.categorie, notion, etat, ...(Array.isArray(m.creneaux) && { creneaux: m.creneaux }), ...(attendu && { attendu }) };
    if (entree.etat !== 'vu') choisies.push(entree);
    else if (m.lecon === 'nouvelle') choisies.push({ ...entree, lecon: null });
    else if (typeof m.lecon === 'string') {
      if (!lecons.some((l) => l.id === m.lecon && matiereDe(l) === m.categorie)) throw new HttpError(400, 'Cette Leçon n’est pas une Leçon de cette matière');
      choisies.push({ ...entree, lecon: m.lecon });
    } else {
      const r = rattacher(entree, lecons);
      if (r.statut === 'doute') aChoisir.push({ categorie: m.categorie, notion, lecons: r.lecons.map((id) => ({ id, titre: lecons.find((l) => l.id === id).titre })) });
      else choisies.push({ ...entree, lecon: r.statut === 'existante' ? r.lecon : null });
    }
  }
  if (aChoisir.length) return { ...(await etatPoint(slug, maintenant)), aChoisir };
  const crees = new Set();
  for (const m of choisies.filter((x) => x.lecon === null)) {
    // Notion reliée à un attendu : la Leçon nouvelle devient sa Leçon d'attendu, sauf s'il en a déjà une (pas de doublon).
    const a = m.attendu && !leconDAttendu(lecons, m.attendu) && attenduDeLId(listes, m.attendu);
    m.lecon = (await store.creerLeconDuPoint(slug, { categorie: m.categorie, notion: m.notion, ...(a && { attendu: attenduDeLaLecon(a) }) })).id;
    crees.add(m.lecon);
  }
  const date = new Date(maintenant).toISOString();
  await store.modifierPoint(slug, (f) => {
    // Absences (#268) : celles du repérage de la semaine, sans geste de l'Élève ; aucune pour une semaine sans école.
    const absences = !conge && f?.reperage?.semaine === semaine ? f.reperage.absences ?? [] : [];
    // Nouvelles notions (#312) : calculées avant que ce Point ne remplace celui de la semaine ; les Leçons créées ici sont neuves.
    const rangees = choisies.filter((m) => m.etat === 'vu' && m.lecon && !crees.has(m.lecon) && estLeconScolaire(lecons.find((l) => l.id === m.lecon))).map((m) => ({ lecon: m.lecon, notion: m.notion }));
    const { reperage: _fini, ...reste } = avecNotionsDeClasse(confirmerPoint(f, { semaine, date, matieres: choisies, soutenir, retention, absences }), { semaine, rangees, lecons });
    return [reste, null];
  });
  preparerQuestionsDuPoint(slug, semaine); // sans attendre : l'Élève n'a rien à cliquer (#292)
  return etatPoint(slug, maintenant);
}

// Questions du Point (#292) : pour chaque matière vue de la semaine, un tour d'arrière-plan de l'agent (tâche
// `questionsPoint`, Opus) écrit les questions de la notion dans questions-point.json ; l'appli les range dans la Banque de
// la Leçon du chapitre, marquées Point. Un échec relance une fois ; un second échec marque la matière « non testée ».
// Un seul tour à la fois par Élève ; la file se relit à chaque matière, un Point refait en cours de route est repris.
function preparerQuestionsDuPoint(slug, semaine) {
  // Une préparation déjà en cours reprend la semaine demandée à son tour de boucle : rien n'est perdu.
  if (taches.travaille('questionsPoint', slug)) { taches.valeur('questionsPoint', slug).add(semaine); return; }
  const semaines = new Set([semaine]);
  taches.demarrer('questionsPoint', slug, async () => {
    const traitees = new Set();
    for (;;) {
      const [fichier, bulletins] = await Promise.all([store.modifierPoint(slug, (f) => [f, f]), store.modifierBulletins(slug, (f) => [f, f])]);
      let pointDeLaSemaine; let m; let semaineDeM;
      for (const sem of semaines) {
        pointDeLaSemaine = pointsDe(fichier).find((p) => p.semaine === sem);
        m = pointDeLaSemaine?.matieres.find((x) => x.preparation === ETAT_PREPARATION.EN_COURS && x.lecon && !traitees.has(`${sem}/${x.categorie}/${x.lecon}/${x.notion}`));
        if (m) { semaineDeM = sem; break; }
      }
      if (!m) return;
      traitees.add(`${semaineDeM}/${m.categorie}/${m.lecon}/${m.notion}`);
      const role = (bulletins?.matieresASoutenir ?? []).includes(m.categorie) ? ROLE_SOUTENIR : ROLE_VEILLE;
      const prete = await questionsDeLaMatiere(slug, semaineDeM, m, role, pointDeLaSemaine.date).catch((e) => { console.error(`Questions du Point de ${slug}/${m.categorie} : ${e.message}`); return false; });
      await store.modifierPoint(slug, (f) => [marquerPreparation(f, semaineDeM, m.categorie, prete ? ETAT_PREPARATION.PRETE : ETAT_PREPARATION.NON_TESTEE), null]);
    }
  }, { libelle: `Questions du Point de ${slug}`, valeur: semaines });
}

// Les questions d'une matière vue : deux essais au plus ; vrai si au moins une question est rangée. Le coût de chaque
// tour, échoué compris, va au Coût de la Leçon.
async function questionsDeLaMatiere(slug, semaine, m, role, date) {
  const lecon = await store.lireLecon(slug, m.lecon);
  const attendu = lecon.attendu?.texte ?? null;
  // Objectifs exposés (avec leur numéro : un Objectif retiré, #346, n'y figure plus et laisse un trou).
  const objectifs = lecon.objectifs?.length ? lecon.objectifs : attendu ? [attendu] : [];
  const profil = await store.lireEleve(slug);
  const consignes = consigneQuestionsPoint({ categorie: m.categorie, notion: m.notion, role, retention: m.retention ?? null, attendu, objectifs, profil, lisezmoi: path.join(DOSSIER_KIT, 'v1', 'LISEZMOI.md') });
  for (let essai = 0; essai < 2; essai++) {
    const travail = await store.preparerPointDir(slug, m.lecon);
    try {
      await taches.tour({
        cwd: travail,
        prompt: `Écris questions-point.json : les questions du Point de la semaine sur « ${m.notion} ».`,
        consignes,
        tache: 'questionsPoint', // Opus par la tâche (ADR 0005 et 0007)
        teach: false,
        kit: true, // la documentation du Kit, pour ses formats de question ; pas le skill teach : aucune page à écrire
        coutVers: (cout) => store.ajouterCoutLecon(slug, m.lecon, cout),
      });
    } catch (e) {
      console.error(`Questions du Point de ${slug}/${m.categorie} (essai ${essai + 1}) : ${e.message}`);
    }
    if (await store.rattacherQuestionsDuPoint(slug, m.lecon, { semaine, categorie: m.categorie, role, date, nRetention: m.retention ? 1 : 0 })) return true;
    // Tour fini sans question gardée (fichier absent, illisible ou d'un autre format) : sans cette ligne, l'échec est muet.
    console.error(`Questions du Point de ${slug}/${m.categorie} (essai ${essai + 1}) : aucune question valide dans questions-point.json`);
  }
  return false;
}

// Première Séance d'une Leçon ouverte par le Point (#298) : sans Cadrage ni Pré-test, la consigne de la première page reçoit
// la notion et le diagnostic du Point (questions réussies et ratées). Refusée si la Leçon n'a pas été ouverte par le Point
// ou a déjà une page ou un message : elle poursuit alors sa suite habituelle.
async function demarrerLeconDuPoint(slug, id, maintenant) {
  const lecon = await store.lireLecon(slug, id, { maintenant });
  if (!lecon.point) throw new HttpError(400, "Cette Leçon n'a pas été ouverte par le Point");
  if (lecon.pages.length || lecon.messages?.length) throw new HttpError(409, 'Cette Leçon est déjà commencée');
  const { categorie, notion } = lecon.point;
  const diagnostic = blocResultatsDuPoint({ notion, ...resultatsDeQuestionsDuPoint(lecon.questions) });
  // Notions vues en classe depuis l'ouverture de la Leçon (#312) : dans la consigne de départ, sans double envoi.
  const notionsDeClasse = await notionsDeClasseDe(slug, id);
  const prompt = consigneDepartPoint({ categorie, notion, niveau: (await store.lireEleve(slug)).niveau, attendu: lecon.attendu?.texte ?? null, diagnostic, notionsDeClasse });
  const retour = await tourDeParole({ slug, id, prompt, affiche: `🚀 ${notion}`, premier: true, maintenant });
  await marquerNotionsEnvoyees(slug, id, notionsDeClasse);
  return retour;
}

// Relevé d'un document déposé (Bulletin, Emploi du temps, journal du Point) : un tour de l'agent en arrière-plan, un
// seul à la fois par Élève, qui écrit un JSON dans son dossier ; son Coût est compté, tour raté compris. `preparer`
// rend le tour et la lecture validée de ce qu'il a écrit ; `etat` en fait l'état prêt ou échec (lecture nulle, tour
// raté), que `ecrire` garde. Un relevé « en cours » sans tâche qui travaille (serveur redémarré) se lit comme raté.
function releverDocument(tache, slug, { libelle, preparer, etat, ecrire }) {
  taches.demarrer(tache, slug, async () => {
    let lu = null;
    try {
      const { tour, lire } = await preparer();
      await taches.tour({ ...tour, tache, teach: false, coutVers: (cout) => store.enregistrerCout(slug, tache, cout) });
      lu = await lire();
    } catch (e) {
      console.error(`${libelle} : ${e.message}`);
    }
    await ecrire(etat(lu));
  }, { libelle });
}

// Repérage du journal de classe : un tour de l'agent en arrière-plan (tâche `point`), qui écrit reperage.json dans le
// dossier de la semaine ; son coût est compté. Illisible ou tour raté : `echec`, l'Élève passe aux Réponses proposées.
function lireJournal(slug, semaine) {
  releverDocument('point', slug, {
    libelle: `Journal de ${slug}`,
    async preparer() {
      const profil = await store.lireEleve(slug);
      const categories = categoriesDuNiveau(profil.niveau);
      // Emploi du temps (#270) : la grille active, s'il y en a une, sert à lire un journal qui ne note que les Périodes.
      const grille = grilleActive(await store.lireEmploiDuTemps(slug));
      // Attendus du Programme (#282) : l'agent peut relier chaque notion à au plus un d'entre eux.
      const attendus = attendusDuReperage(await ATTENDUS, profil.niveau, categories);
      return {
        tour: {
          cwd: store.journalDir(slug, semaine),
          prompt: 'Lis le journal de classe photographié dans ce dossier (fichiers journal-*) et écris reperage.json.',
          consignes: consignesReperage(profil, categories, grille, attendus),
        },
        lire: async () => validerReperage(await store.lireReperage(slug, semaine), categories, grille, attendus),
      };
    },
    etat: (reperage) => (reperage && !reperage.illisible
      ? { etat: 'pret', semaine, matieres: reperage.matieres, ...(reperage.absences && { absences: reperage.absences }),
        ...(reperage.doutesMatiere && { doutesMatiere: reperage.doutesMatiere }) } : { etat: 'echec', semaine }),
    ecrire: (etat) => store.modifierPoint(slug, (f) => [{ ...(f ?? {}), reperage: etat }, null]),
  });
}

// Épreuves externes (#248) : l'épreuve à venir de l'Élève (selon son Niveau), avec sa
// préparation par discipline et, pour l'accueil, les disciplines dont la Leçon Bilan est encore à proposer.
async function epreuvesDe(slug, maintenant) {
  const [profil, lecons, sessions] = await Promise.all([store.lireEleve(slug), store.leconsLues(slug, { maintenant }), EPREUVES]);
  // Une épreuve retirée reste dans la liste (`retiree`) : la Vue parent peut la remettre ; l'accueil l'ignore.
  const aVenir = epreuvesAVenir(sessions, { niveau: profil.niveau }, maintenant);
  return preparationEpreuves(aVenir, lecons, maintenant).map((p, i) => {
    const aProposer = new Set(bilansEpreuveAProposer(aVenir[i], lecons).map((d) => d.categorie));
    const retiree = profil.epreuvesRetirees.includes(p.id);
    return { ...p, retiree, disciplines: p.disciplines.map((d) => ({ ...d, proposer: !retiree && aProposer.has(d.categorie) })) };
  });
}

// Leçon Bilan d'une discipline d'une Épreuve externe (#248) : comme un Bilan de Matière à soutenir (attendus du niveau
// d'avant, sauf Prérequis acquis, puis du sien), avec la date de l'épreuve de cette discipline comme date de contrôle.
async function nouveauBilanEpreuve(slug, categorie, idEpreuve, maintenant) {
  const [profil, lecons, sessions, listes] = await Promise.all([store.lireEleve(slug), store.leconsLues(slug), EPREUVES, ATTENDUS]);
  const epreuve = epreuvesAVenir(sessions, profil, maintenant).find((e) => e.id === idEpreuve);
  const discipline = epreuve && bilansEpreuveAProposer(epreuve, lecons).find((d) => d.categorie === categorie);
  if (!discipline) throw new HttpError(400, "Ce Bilan n'est pas proposé");
  const { attendus, repli } = attendusDuBilan(listes, profil.niveau, categorie, null, { prerequisAcquis: profil.prerequisAcquis });
  const dateControle = controleDiscipline(epreuve, categorie);
  const sujet = `Bilan ${epreuve.nom} : ${discipline.nom}`;
  const lecon = await store.creerLecon(slug, { sujet, mode: 'libre', dateControle, bilan: { categorie, niveau: profil.niveau, attendus, repli, perimetre: 'epreuve', epreuve: epreuve.id } });
  const prompt = [
    consignesBilan({ categorie, niveau: profil.niveau, attendus, repli, matiere: null, mission: missionEpreuve(epreuve.nom) }),
    `[Ce Bilan prépare l'épreuve externe ${epreuve.nom} (${discipline.nom}), le ${dateControle}.${repli ? ` Il n'y a pas de bulletin : appuie-toi sur les attendus de fin de ${profil.niveau} du référentiel du tronc commun pour cette discipline.` : ''} Pose des questions dans l'esprit des épreuves des années précédentes.]`,
  ].join('\n');
  return tourDeParole({ slug, id: lecon.id, prompt, affiche: sujet, premier: true, maintenant });
}

// Relevé d'un bulletin déposé : un tour de l'agent en arrière-plan (tâche `bulletin`), qui écrit releve.json ; son
// coût est compté. Bulletin illisible, relevé vide ou tour raté : `echec`, et le parent saisit à la main.
function lireBulletin(slug) {
  releverDocument('bulletin', slug, {
    libelle: `Bulletin de ${slug}`,
    async preparer() {
      const profil = await store.lireEleve(slug);
      const categories = categoriesDuNiveau(profil.niveau);
      return {
        tour: {
          cwd: path.join(store.bulletinsDir(slug), 'releve'),
          prompt: 'Relève le bulletin déposé dans ce dossier (fichiers bulletin-*) et écris releve.json.',
          consignes: consignesBulletin(profil, categories),
        },
        lire: async () => { const brut = await store.lireReleveExtrait(slug); return brut && !brut.illisible ? validerReleve(brut, categories) : null; },
      };
    },
    etat: (releve) => (releve?.matieres.length ? { etat: 'pret', releve } : { etat: 'echec' }),
    ecrire: (etat) => store.modifierBulletins(slug, (f) => [{ ...f, releve: etat }, null]),
  });
}

// Relevé de l'horaire déposé : un tour de l'agent en arrière-plan (tâche `emploiDuTemps`, même Modèle que le
// Bulletin), qui écrit grille.json ; son coût est compté. Illisible, grille vide ou tour raté : `echec`, et le parent
// remplit la grille à la main.
function lireEmploiDuTemps(slug) {
  releverDocument('emploiDuTemps', slug, {
    libelle: `Emploi du temps de ${slug}`,
    async preparer() {
      const profil = await store.lireEleve(slug);
      const categories = categoriesDuNiveau(profil.niveau);
      return {
        tour: {
          cwd: store.horaireDir(slug),
          prompt: "Relève l'horaire des cours déposé dans ce dossier (fichiers horaire-*) et écris grille.json.",
          consignes: consignesEmploiDuTemps(profil, categories),
        },
        lire: async () => { const brut = await store.lireGrilleExtraite(slug); return brut && !brut.illisible ? validerGrille(brut, categories) : null; },
      };
    },
    etat: (grille) => (grille && !grilleVide(grille) ? { etat: 'pret', grille } : { etat: 'echec' }),
    ecrire: (etat) => store.modifierEmploiDuTemps(slug, (f) => [{ ...f, releve: etat }, null]),
  });
}

async function regenererPropositions(slug) {
  const anciennes = await store.lirePropositions(slug); // 404 si l'Élève n'existe pas
  if (taches.travaille('propositions', slug)) throw new HttpError(409, 'Des idées sont déjà en préparation');
  genererPropositions(slug, anciennes ?? [], { varier: true });
  return lirePropositions(slug);
}

// Variantes des Questions (#69) : après une réponse à une Question (quiz de page ou Révision du jour), un tour du prof
// en arrière-plan, que l'Élève n'attend jamais, écrit des Variantes pour les Questions de la Leçon à varier (voir
// lib/variantes.js). Un seul tour à la fois par Élève : une Leçon arrivée pendant ce tour est reprise juste après.
function varierQuestions(slug, id) {
  const lance = taches.demarrer('variantes', slug, async () => {
    const cles = await store.demanderVariantes(slug, id);
    if (!cles.length) return;
    try {
      const profil = await store.lireEleve(slug);
      await taches.tour({
        cwd: store.variantesDir(slug, id),
        prompt: `Écris ${VARIANTES_PAR_QUESTION} variantes pour chacune des ${cles.length} questions de questions-a-varier.json.`,
        consignes: consignesVariantes(profil), // le Profil pour présenter l'Élève (âge, niveau)
        tache: 'variantes', // Modèle fixé par la tâche, pas par le Profil (ADR 0005)
        teach: false,
        coutVers: (cout) => store.enregistrerCout(slug, 'variantes', cout),
      });
    } catch (e) {
      console.error(`Variantes de ${slug}/${id} : ${e.message}`);
    } finally {
      await store.rattacherVariantes(slug, id, cles);
    }
  }, {
    libelle: `Variantes de ${slug}/${id}`,
    fin: () => {
      // La Leçon de ce tour n'est pas reprise tout de suite (un tour raté n'est pas retenté sans nouvelle réponse).
      const suivantes = [...(variantesARelancer.get(slug) ?? [])].filter((lecon) => lecon !== id);
      variantesARelancer.delete(slug);
      for (const lecon of suivantes) varierQuestions(slug, lecon);
    },
  });
  if (!lance) variantesARelancer.set(slug, new Set([...(variantesARelancer.get(slug) ?? []), id]));
}

// Images d'une Question servie hors de sa Page de leçon (Révisions du jour) : son image (US25) et celles de la copie
// de sa figure (#126). Leur adresse relative à la page (`../images/<fichier>`, voir lib/banque.js) devient celle du
// fichier de la Leçon servi sous /fichiers, encodée, et telle que la liste blanche de la figure l'accepte.
const avecAdresseDImage = (slug, q) => {
  const adresse = (src) => adresseDImageServie(slug, q.lecon, src);
  return {
    ...q,
    ...(q.image && { image: { ...q.image, src: adresse(q.image.src) } }),
    ...(q.figure && { figure: avecAdressesDImages(q.figure, adresse) }),
  };
};

async function nouvelleRevision(slug, { fichiers, dateControle, cadrage: brut, interro: demande }, maintenant) {
  const cadrage = validerCadrage(brut, 'revision');
  // Écran « Préparer une interro » (#344) : la matière choisie (et la notion du Point, s'il y en a une) reste dans la Leçon.
  let interro = null;
  if (demande?.categorie !== undefined) {
    if (!categoriesDuNiveau((await store.lireEleve(slug)).niveau).includes(demande.categorie)) throw new HttpError(400, 'Matière inconnue');
    interro = { categorie: demande.categorie, mots: typeof demande.mots === 'string' ? demande.mots.trim().slice(0, SUJET_MAX) : '' };
  }
  // Date de contrôle (#68) : gardée dans la Leçon, c'est l'appli qui resserre les révisions jusqu'à elle (lib/memoire.js).
  const controle = jourValide(dateControle) ? dateControle : null;
  const lecon = await store.creerLecon(slug, { sujet: 'Révision', mode: 'revision', cadrage, dateControle: controle, interro });
  const noms = await store.enregistrerSources(slug, lecon.id, fichiers);
  // Badge surprise « Cliché ! » (#221) : une Leçon créée à partir d'un Document source image (photo), pas d'un PDF seul.
  if (noms.some((n) => EXTENSIONS_IMAGE.includes(path.extname(n)))) {
    await noterEvenement(slug, { type: 'photo-lecon', date: new Date(maintenant).toISOString(), lecon: lecon.id });
  }
  const prompt = [
    `Leçon de révision. L'élève a fourni sa leçon scolaire : ${noms.map((n) => `sources/${n}`).join(', ')} (scan ou photo, parfois manuscrite).`,
    consigneMission(missionRevision(controle)),
    `Lis le document. Après le Pré-test viendra une révision fidèle au document (seul le Dépassement va au-delà, signalé comme hors document), avec un quiz d'évaluation. Si un passage est illisible, laisse-le de côté et signale-le dans la page.`,
    consignePremierTour('revision', cadrage),
  ].join('\n');
  const affiche = `📄 Voici ma leçon à réviser${controle ? ` (contrôle le ${new Date(minuitDu(controle)).toLocaleDateString('fr-BE')})` : ''}.`;
  return tourDeParole({ slug, id: lecon.id, prompt: promptCadrage(prompt, cadrage), affiche, premier: true, maintenant });
}

// Interro décrite (#345, spec #338 §3) : quelques mots, sans photo. Leçon de révision sans Document source, marquée par sa
// matière et ses mots ; le prof reçoit la mission, le contexte de la matière et la limite de 3 ou 4 Objectifs.
async function nouvelleInterroDecrite(slug, { interro, dateControle, cadrage: brut }, maintenant) {
  const mots = typeof interro?.mots === 'string' ? interro.mots.trim() : '';
  if (!mots) throw new HttpError(400, 'Dis-moi en quelques mots ce que tu dois savoir');
  if (mots.length > SUJET_MAX) throw new HttpError(400, `C'est un peu long (${SUJET_MAX} caractères au plus)`);
  const profil = await store.lireEleve(slug);
  if (!categoriesDuNiveau(profil.niveau).includes(interro.categorie)) throw new HttpError(400, 'Matière inconnue');
  const cadrage = validerCadrage(brut, 'revision');
  const controle = jourValide(dateControle) ? dateControle : null;
  const [lecons, fichierPoint, bulletins, listes] = await Promise.all([store.leconsLues(slug, { maintenant }), store.modifierPoint(slug, (f) => [f, f]), store.modifierBulletins(slug, (f) => [f, f]), ATTENDUS]);
  const contexte = contexteInterro({ categorie: interro.categorie, fichierPoint, bulletins, listes, lecons, maintenant });
  const lecon = await store.creerLecon(slug, { sujet: 'Révision', mode: 'revision', cadrage, dateControle: controle, interro: { categorie: interro.categorie, mots } });
  const prompt = [
    consigneInterroDecrite({ mots, niveau: profil.niveau, dateControle: controle, ...contexte }),
    consignePremierTour('revision', cadrage, { document: false }),
  ].join('\n');
  return tourDeParole({ slug, id: lecon.id, prompt: promptCadrage(prompt, cadrage), affiche: `📝 Mon interro : ${mots}.`, premier: true, maintenant });
}

// Le prochain tour du prof reçoit le document et les Objectifs de la Leçon (mode inchangé).
async function ajouterDocumentSource(slug, id, fichiers, maintenant) {
  const lecon = await store.lireLecon(slug, id); // 404 si absente
  if (lecon.archivee) throw new HttpError(409, "Cette leçon est rangée : restaure-la d'abord");
  if (enCours.has(cleLecon(slug, id))) throw new HttpError(409, "L'agent est déjà en train de répondre"); // avant d'écrire
  const premiere = Boolean(lecon.interro) && lecon.sansDocument === true; // Interro décrite, aucune photo avant (#346)
  const noms = await store.enregistrerSources(slug, id, fichiers);
  if (noms.some((n) => EXTENSIONS_IMAGE.includes(path.extname(n)))) {
    await noterEvenement(slug, { type: 'photo-lecon', date: new Date(maintenant).toISOString(), lecon: id });
  }
  const affiche = `📷 Voici la photo de ma leçon${noms.length > 1 ? ' (plusieurs pages)' : ''}.`;
  if (!premiere) return tourDeParole({ slug, id, prompt: consigneNouveauDocument(noms, lecon.objectifs), affiche, premier: false, maintenant });
  // Un recalage mal formé ou absent ne change rien : les Objectifs provisoires restent, comme avec la règle ordinaire.
  await fs.rm(path.join(store.leconDir(slug, id), 'recalage.json'), { force: true }); // jamais un reste d'un tour précédent
  const retour = await tourDeParole({ slug, id, prompt: consigneRecalage(noms, lecon.objectifs), affiche, premier: false, maintenant });
  await store.appliquerRecalage(slug, id, { maintenant }).catch((e) => console.error(`Recalage de ${id} : ${e.message}`));
  return store.lireLecon(slug, id, { maintenant });
}

// Attendus ratés d'un Bilan au premier quiz ; Bilan de thème sans raté (#353) : `aConfirmer`, ses Objectifs seront tous à confirmer.
const bilanApresQuiz = (bilan, questions) => {
  const rates = attendusRates(bilan.attendus.length, questions);
  return { ...bilan, rates, ...(!rates.length && perimetreDuBilan(bilan) === 'theme' && { aConfirmer: true }) };
};

// Fin de quiz : Retour de quiz instantané (ADR 0002), composé par l'appli sans tour du prof ; il porte l'action que
// l'appli propose ensuite. Le score lui-même s'enregistre par /scores. Un Défi réussi termine la Leçon de révision
// (date de fin posée une seule fois, jamais retirée) ; dans tous les cas, le Défi en cours prend fin avec ce Retour de
// quiz, et un Défi réussi met aussi fin à la phase Réviser.
// Le résultat bonus du Dépassement (hors score) n'entre pas dans l'action : le Retour le salue seulement.
// Avec des résultats par question (Kit), le score et le bonus en sont tirés, comme pour le score enregistré.
// Pré-test (`pretest: true`) : hors Étoiles et hors Rebond ordinaire, l'appli propose seulement « Commencer » (tant que
// la Leçon n'a aucun vrai score), et le Retour montre l'écart avec « Tu en sais déjà… ».
// Dans les deux cas, les Badges sont recalculés et le Retour annonce les Paliers que ce quiz a fait atteindre (#98),
// gardés dans ses détails (`nouveauxBadges`) : annoncés une seule fois. L'attribution d'office n'annonce rien.
async function retourQuiz(slug, id, { score, bonus, questions, pretest }, maintenant) {
  const { score: arrondi, bonus: resultatBonus, questions: resultats } = resultatQuiz({ score, bonus, questions });
  // Lecture puis écriture de l'état : la Leçon est occupée le temps du Retour, comme pendant un tour du prof.
  return occuper(slug, id, async () => {
    const { mode, defiEnCours, reviserEnCours, terminee, scores, scoresCommentes, cadrage, bilan } = await store.lireLecon(slug, id);
    // `nouvellesCartesLigne` (#197) : de quoi proposer la carte de ligne gagnée, face cachée, sur l'écran du Retour.
    const badgesRetour = await attribution.apresQuiz(slug, maintenant);
    if (pretest === true) {
      // Pré-test refait en cours de Leçon (après un vrai score) : toujours hors score, mais sans « Commencer », et le
      // Défi en cours continue.
      const debut = horsPretest(scores).length === 0;
      await store.enregistrerTour(slug, id, {
        question: '🔮 Pré-test terminé',
        reponse: texteRetourPretest(ecartPretest({ deja: cadrage?.deja, ...compterJustes(resultats) }), badgesRetour.nouveauxBadges ?? [], { objectifDuJour: badgesRetour.objectifDuJour === true }),
        details: { retourQuiz: { score: arrondi, ...(debut && { action: 'commencer' }), pretest: true, ...badgesRetour } },
        etatLecon: { ...(debut && { defiEnCours: false }), scoresCommentes: scores.length },
      });
      return await store.lireLecon(slug, id);
    }
    const action = actionRetourQuiz(arrondi, mode, defiEnCours, reviserEnCours, resultats);
    // Défi à 80 % ou plus, mais avec une question comptée sans aucun point (#256) : raté, et le Retour dit pourquoi.
    const defiTroue = defiEnCours && arrondi >= QUIZ_REUSSI && !defiReussi({ score: arrondi, questions: resultats });
    const termineeApres = action === 'terminee' ? terminee ?? new Date().toISOString() : terminee;
    const etoiles = etoilesGagnees({ scores, dejaComptes: scoresCommentes, terminee, termineeApres, mode });
    const retour = {
      score: arrondi, action, ...(resultatBonus && { bonus: resultatBonus }), ...(etoiles.length && { nouvellesEtoiles: etoiles }),
      ...badgesRetour,
    };
    await store.enregistrerTour(slug, id, {
      question: `📝 Quiz terminé : ${retour.score} %`,
      reponse: texteRetourQuiz({ ...retour, questions: resultats, rang: scores.length, defiTroue }),
      details: { retourQuiz: retour },
      etatLecon: {
        defiEnCours: false,
        scoresCommentes: scores.length,
        ...(defiEnCours && defiReussi({ score: arrondi, questions: resultats }) && { reviserEnCours: false }),
        ...(action === 'terminee' && { terminee: termineeApres }),
        // Premier quiz d'une Leçon Bilan (#245) : ses attendus ratés, qui deviendront les Objectifs au tour suivant.
        // Bilan de thème sans raté (#353) : ses attendus deviennent les Objectifs, tous à confirmer (lib/objectifs.js).
        ...(bilan && !Array.isArray(bilan.rates) && { bilan: bilanApresQuiz(bilan, scores.at(-1)?.questions) }),
      },
    });
    return store.lireLecon(slug, id);
  });
}

// Les cartes de ligne que le client dessine (#302) : une carte sans intitulés (scène générique, carte ancienne) en reçoit,
// à la lecture seulement, la coupe du titre complet de chaque Objectif (comme `intituleCourt`) pour les stations du coup d'envoi.
async function avecIntitulesDeRepli(slug, vue) {
  const cartesLigne = await Promise.all(vue.cartesLigne.map(async (c) => {
    if (c.intitules?.length || !c.calques) return c;
    const titres = await store.titresObjectifs(slug, c.lecon);
    return titres.length ? { ...c, intitules: titres.map((t) => intituleCourt('', t)) } : c;
  }));
  return { ...vue, cartesLigne };
}

// Règle de l'Objectif du jour du Profil (#243) : en activité, ou en minutes de temps actif.
const objectifDe = async (slug) => regleObjectif(await store.lireEleve(slug));

// Temps actif envoyé par l'écran (#243) : les instants (ms) des gestes de l'Élève sur une Page de leçon, un quiz ou une
// Révision du jour. Seuls ceux des dernières 24 heures, pas dans le futur, comptent ; le temps est partagé par jour local
// (lib/temps-actif.js) et noté en événements `temps-actif`. L'écran garde le dernier geste d'un paquet comme départ du
// suivant : chaque écart n'est envoyé qu'une fois. Renvoie { parJour, recompenses? } (voir attribution.apresTempsActif).
const GESTES_MAX = 5000;
async function enregistrerTempsActif(slug, instants, maintenant) {
  if (!Array.isArray(instants) || instants.length > GESTES_MAX) throw new HttpError(400, 'Temps actif mal formé');
  const valides = instants.filter((t) => Number.isFinite(t) && t <= maintenant && t >= maintenant - 86_400_000);
  const parJour = tempsActifParJour(valides);
  const date = new Date(maintenant).toISOString();
  for (const [jour, secondes] of Object.entries(parJour)) await noterEvenement(slug, { type: 'temps-actif', date, jour, secondes });
  // En minutes, l'Objectif du jour peut être atteint ici, sans réponse ni quiz qui suive : son Étoile est notée.
  const recompenses = await attribution.apresTempsActif(slug, maintenant);
  return { parJour, ...(recompenses && { recompenses }) };
}

// Choix d'un Rebond : une action fermée, parmi les Rebonds proposés par la Leçon lue, dont le serveur tire la
// consigne du prof et la phrase de l'Élève. Choisir le Défi le met en cours jusqu'au Retour de quiz suivant ;
// choisir Réviser ouvre la phase Réviser jusqu'au Défi réussi.
// Rebond qui crée la page, tel que les indicateurs le comptent (#147) ; les autres (Étape suivante, Commencer) créent une page nouvelle.
const REBOND_DE_PAGE = { revoir: 'revoir', defi: 'defi', reviser: 'reviser' };
const ETAT_APRES_REBOND = { defi: { defiEnCours: true }, reviser: { reviserEnCours: true } };

async function rebond(slug, id, { action }, maintenant) {
  if (typeof action !== 'string' || !Object.hasOwn(REBONDS, action)) throw new HttpError(400, 'Rebond inconnu');
  const lecon = await store.lireLecon(slug, id);
  if (!lecon.rebondsProposes.includes(action)) throw new HttpError(400, "Ce Rebond n'est pas proposé");
  // La page préparée pendant le quiz s'affiche dès qu'elle est prête si elle correspond ; sinon, tour normal. Dans les
  // deux cas, l'attente de l'Élève compte, même nulle : celle d'une préparation qui n'avait pas fini comprise.
  const apres = await occuper(slug, id, () => chronometrer(slug, id, maintenant, async () => {
    const preparation = await prendrePreparation(slug, id);
    if (preparation && preparationUtilisable(preparation.prevision, action, lecon)) return adopterPreparation(slug, id, preparation, action, maintenant);
    await ecarterPreparation(slug, id, preparation);
    // Une notion vue en classe à transmettre rouvre la mission : tour normal qui ajoute ses Objectifs, pas de fin de mission (#312).
    const leconDuTour = action === 'suivante' && estLeconScolaire(lecon) && (await notionsDeClasseDe(slug, id)).length
      ? { ...lecon, objectifs: lecon.objectifs.map((o) => ({ ...o, atteint: false })) } : lecon;
    return tourDuProf({ slug, id, prompt: consigneRebond(action, leconDuTour), affiche: REBONDS[action].phrase, premier: false, tache: 'rebond', resultatsQuiz: false, etatLecon: ETAT_APRES_REBOND[action], maintenant, rebond: REBOND_DE_PAGE[action], choixImposes: action === 'suivante' ? (choixDuProf) => choixElargir(leconDuTour, choixDuProf) : null });
  }));
  preparerPageSuivante(slug, id);
  return apres;
}

// Une Proposition n'est ni bornée ni cadrée comme un sujet libre : elle vient de l'agent, pas de l'Élève.
async function nouvelleDepuisProposition(slug, titre, brut, maintenant) {
  const cadrage = validerCadrage(brut, 'libre');
  const proposition = (await store.lirePropositions(slug))?.find((p) => p.titre === titre);
  if (!proposition) throw new HttpError(400, "Cette idée n'est plus proposée");
  const lecon = await store.creerLecon(slug, { sujet: proposition.titre, mode: 'libre', cadrage });
  const prompt = `${promptCadrage(proposition.titre, cadrage)}\n${consignePremierTour('libre', cadrage)}`;
  return tourDeParole({ slug, id: lecon.id, prompt, affiche: proposition.titre, premier: true, maintenant });
}

// Réglages du parent (#327, ADR 0007) : GET l'état de chaque tâche et les listes permises, PUT /:tache le réglage
// { modele, effort } d'une tâche, DELETE le retour aux réglages conseillés. Chaque réponse renvoie l'état à jour.
async function apiReglages(req, res, m, tache) {
  if (m === 'PUT' && tache) await store.ecrireReglage(tache, await lireCorps(req));
  else if (m === 'DELETE' && !tache) await store.reinitialiserReglages();
  else if (m !== 'GET' || tache) throw new HttpError(405, 'Non supporté');
  const mesures = mesuresParTache(await store.lireToursDuProf());
  const taches = etatDesReglages(await store.lireReglages()).map((t) => ({ ...t, mesures: mesures[t.cle] }));
  return json(res, 200, { taches, modeles: MODELES, efforts: EFFORTS });
}

async function api(req, res, segments) {
  const [r1, slug, r2, id, r3] = segments;
  const m = req.method;
  const maintenant = maintenantDe(req.headers); // lu une fois par requête (lib/horloge.js)
  if (r1 === 'config' && m === 'GET') return json(res, 200, { niveaux: NIVEAUX, categories: CATEGORIES, categoriesParNiveau: Object.fromEntries(NIVEAUX.map((n) => [n, categoriesDuNiveau(n)])), nombrePropositionsDefaut: NOMBRE_PROPOSITIONS_DEFAUT, modeles: MODELES, cadrage: QUESTIONS_CADRAGE, cadrageAvecSujet: QUESTIONS_AVEC_SUJET, questionsCadrage: { libre: questionsDuMode('libre'), revision: questionsDuMode('revision'), attendu: questionsDuMode('attendu') }, sujetMax: SUJET_MAX });
  if (r1 === 'reglages' && !r2) return await apiReglages(req, res, m, slug);
  if (r1 !== 'eleves') throw new HttpError(404, 'Introuvable');

  if (!slug) {
    if (m === 'GET') return json(res, 200, await store.listerEleves());
    if (m === 'POST') {
      const profil = await store.creerEleve(await lireCorps(req));
      genererPropositions(profil.slug);
      return json(res, 201, profil);
    }
  } else if (!r2) {
    if (m === 'GET') return json(res, 200, await store.lireEleve(slug));
    if (m === 'PUT') return json(res, 200, await store.modifierProfil(slug, await lireCorps(req)));
  } else if (r2 === 'couts' && !id) {
    if (m === 'GET') return json(res, 200, await store.lireCouts(slug));
  } else if (r2 === 'tour' && !id) {
    if (m === 'GET') return json(res, 200, etapesDuTour.de(slug) ? { etape: etapesDuTour.de(slug) } : null);
  } else if (r2 === 'preparations' && !id) {
    if (m === 'GET') return json(res, 200, await etatPreparations(slug, await store.lireEleve(slug)));
  } else if (r2 === 'revisions' && !id) {
    // Révisions du jour (#66) : servies et corrigées par l'appli, jamais de tour du prof.
    if (m === 'GET') {
      const parametres = new URL(req.url, 'http://x').searchParams;
      const suite = parametres.get('suite') === '1';
      const lecons = await store.leconsLues(slug, { maintenant });
      // `lecon` : Révision de la Leçon (« Rejouer les questions », menu ⋯ de sa carte), toutes
      // ses Questions prêtes, série après série.
      if (parametres.get('lecon')) {
        const { questions } = revisionDeLaLecon(lecons, parametres.get('lecon'));
        return json(res, 200, { questions: questions.map((q) => avecAdresseDImage(slug, q)) });
      }
      const { dues, questions: serie } = revisionsDuJour(lecons, { maintenant, suite });
      return json(res, 200, { dues, questions: serie.map((q) => avecAdresseDImage(slug, q)) });
    }
    if (m === 'POST') {
      await store.lireEleve(slug);
      const corps = await lireCorps(req);
      const reponse = await store.repondreEnRevision(slug, corps, { maintenant });
      await noterEvenement(slug, { type: 'revision', date: new Date(maintenant).toISOString(), lecon: corps.lecon, juste: reponse.juste });
      varierQuestions(slug, corps.lecon);
      await noterSuggestions(slug, maintenant).catch((e) => console.error(`Suggestions de ${slug} : ${e.message}`));
      const recompenses = await attribution.apresReponseDeRevision(slug, reponse.juste, maintenant);
      return json(res, 200, { ...reponse, ...(recompenses && { recompenses }) });
    }
  } else if (r2 === 'signalements' && !id) {
    // Signaler une Question (#146), en quiz de page ou en Révision du jour : une raison de la liste fermée du Kit, jamais
    // de tour du prof (il reçoit le signalement au tour suivant de la Leçon).
    if (m === 'POST') {
      await store.lireEleve(slug);
      const corps = await lireCorps(req);
      const signalement = await store.signalerQuestion(slug, corps, { maintenant });
      await noterEvenement(slug, { type: 'signalement', date: signalement.date, lecon: corps.lecon, raison: signalement.raison });
      return json(res, 200, signalement);
    }
  } else if (r2 === 'temps-actif' && !id) {
    // Temps actif (#243) : instants des gestes de l'Élève, partagés par jour local (voir enregistrerTempsActif).
    if (m === 'POST') {
      await store.lireEleve(slug);
      const { instants } = await lireCorps(req);
      return json(res, 200, await enregistrerTempsActif(slug, instants, maintenant));
    }
  } else if (r2 === 'predictions' && !id) {
    // Prédiction du Kit (#157) : l'Élève a dit ce qu'il pensait avant une partie de la page. Seulement un événement daté,
    // pour les indicateurs : ni score, ni Banque, ni Maîtrise, ni tour du prof.
    if (m === 'POST') {
      await store.lireEleve(slug);
      const { lecon, page, id: prediction, juste } = await lireCorps(req);
      if (typeof lecon !== 'string') throw new HttpError(400, 'Leçon manquante');
      if (![page, prediction].every((t) => typeof t === 'string' && t.trim() && t.length <= 200)) throw new HttpError(400, 'Prédiction mal formée');
      if (typeof juste !== 'boolean') throw new HttpError(400, 'Résultat manquant');
      await store.lireLecon(slug, lecon, { maintenant });
      const date = new Date(maintenant).toISOString();
      await noterEvenement(slug, { type: 'prediction', date, lecon, juste });
      return json(res, 200, { date, juste });
    }
  } else if (r2 === 'revisions' && id === 'terminee' && !r3) {
    // Révision du jour menée jusqu'au bout (#94) : l'écran le signale après la dernière réponse d'une série.
    if (m === 'POST') return json(res, 200, await attribution.revisionDuJourTerminee(slug, (await lireCorps(req)).questions, maintenant));
  } else if (r2 === 'parent' && id === 'signalements' && !r3) {
    // Le parent signale lui-même une Question (#148) : même liste fermée de raisons, auteur parent, jamais de tour du prof.
    if (m === 'POST') {
      await store.lireEleve(slug);
      const corps = await lireCorps(req);
      const signalement = await store.signalerQuestion(slug, corps, { maintenant, auteur: 'parent' });
      await noterEvenement(slug, { type: 'signalement', date: signalement.date, lecon: corps.lecon, raison: signalement.raison, auteur: 'parent' });
      return json(res, 200, signalement);
    }
  } else if (r2 === 'parent' && id === 'etoiles' && !r3) {
    // Ajustement d'Étoiles (#291) : le parent en ajoute ou en retire, avec un commentaire. Un événement `etoiles-ajustees`
    // change le solde de l'Élève, jamais ses Étoiles gagnées ni ses Badges. Écrit sans avaler l'erreur : le parent doit la voir.
    if (m === 'POST') {
      const [lecons, evenements] = await Promise.all([store.leconsLues(slug, { maintenant }), store.lireEvenements(slug)]);
      const { delta, commentaire } = validerAjustementEtoiles(await lireCorps(req), totauxRecompenses({ lecons, evenements, maintenant }).solde);
      await store.enregistrerEvenement(slug, { type: 'etoiles-ajustees', date: new Date(maintenant).toISOString(), delta, commentaire });
      return json(res, 200, { delta, commentaire });
    }
  } else if (r2 === 'parent' && id === 'retablissements' && !r3) {
    // Rétablir une Question signalée (#148) : le signalement est retiré, la mémoire se recalcule depuis le journal.
    if (m === 'POST') {
      await store.lireEleve(slug);
      const corps = await lireCorps(req);
      const reponse = await store.retablirQuestion(slug, corps);
      await noterEvenement(slug, { type: 'retablissement', date: new Date(maintenant).toISOString(), lecon: corps.lecon });
      return json(res, 200, reponse);
    }
  } else if (r2 === 'parent' && id === 'cartes' && r3 === 'version') {
    // Version active d'une carte (#236) : le parent la choisit, retour à une version précédente compris. Remplace celle de
    // l'Élève partout, sans changer l'état de retournement ni rejouer la cérémonie. Aucune version n'est supprimée.
    if (m === 'POST') {
      const { id: carte, version } = await lireCorps(req);
      const { statut } = await store.modifierCartes(slug, (avant) => {
        if (!avant) return [avant, { statut: 'introuvable' }];
        const r = choisirVersion(avant, carte, version);
        return [r.fichier, r];
      });
      if (statut === 'introuvable') throw new HttpError(404, 'Carte introuvable');
      if (statut === 'sans-version') throw new HttpError(404, 'Version introuvable');
      return json(res, 200, { statut });
    }
  } else if (r2 === 'parent' && id === 'cartes' && r3 === 'badge-version') {
    // Version active d'une carte de Badge (#238) : une par Famille ou badge surprise, pour tous ses Paliers. Même règles que
    // pour une carte de ligne : remplace celle de l'Élève dans Mes badges, ne touche pas au retournement.
    if (m === 'POST') {
      const { id: badge, version } = await lireCorps(req);
      if (![...FAMILLES, ...SURPRISES].some((b) => b.id === badge)) throw new HttpError(404, 'Badge introuvable');
      const { statut } = await store.modifierCartes(slug, (avant) => {
        const r = choisirVersionBadge(avant, badge, version);
        return [r.fichier, r];
      });
      if (statut === 'sans-version') throw new HttpError(404, 'Version introuvable');
      return json(res, 200, { statut });
    }
  } else if (r2 === 'parent' && id === 'cartes' && r3 === 'badge-regeneration') {
    // Régénérer une carte de Badge (#239) : un clic, sans confirmation ni plafond ; même file et mêmes règles que pour une
    // carte de ligne (un seul tour à la fois par Élève, après les tâches de Séance), la réponse n'attend pas l'agent.
    if (m === 'POST') {
      const { id: badge } = await lireCorps(req);
      if (![...FAMILLES, ...SURPRISES].some((b) => b.id === badge)) throw new HttpError(404, 'Badge introuvable');
      const { statut } = await store.modifierCartes(slug, (avant) => {
        const r = demanderRegenerationBadge(avant, badge);
        return [r.fichier, r];
      });
      if (statut === STATUT_DEMANDEE) composerCartes(slug);
      return json(res, 200, { statut });
    }
  } else if (r2 === 'parent' && id === 'cartes' && r3 === 'regeneration') {
    // Régénérer une carte de ligne (#237) : un clic, sans confirmation ni plafond. Le tour part en arrière-plan (un seul à la
    // fois par Élève, après les tâches de Séance) et ajoute une version ; la réponse n'attend pas l'agent.
    if (m === 'POST') {
      const { id: carte, style } = await lireCorps(req);
      if (style !== undefined && style !== null && !STYLES_CARTE.includes(style)) throw new HttpError(400, `Style inconnu (${STYLES_CARTE.join(', ')})`);
      const existantes = (await store.leconsLues(slug, { maintenant })).map((l) => l.id);
      const { statut } = await store.modifierCartes(slug, (avant) => {
        if (!avant) return [avant, { statut: 'introuvable' }];
        const r = demanderRegeneration(avant, carte, existantes, style ?? undefined);
        return [r.fichier, r];
      });
      if (statut === 'introuvable') throw new HttpError(404, 'Carte introuvable');
      if (statut === 'lecon-supprimee') throw new HttpError(409, 'La Leçon de cette carte n’existe plus : on ne peut pas la redessiner');
      if (statut === STATUT_DEMANDEE) composerCartes(slug);
      return json(res, 200, { statut });
    }
  } else if (r2 === 'parent' && id === 'bulletins' && !r3) {
    // Bulletin (#244) : GET l'historique, les Matières à soutenir et le relevé en cours ; POST { fichiers } lance le relevé
    // en arrière-plan (202) ; PUT { releve, soutenir } enregistre le relevé relu par le parent, daté, sans effacer les anciens.
    if (m === 'GET') return json(res, 200, await etatBulletins(slug));
    if (m === 'POST') {
      const { fichiers } = await lireCorps(req, 40_000_000);
      if (taches.travaille('bulletin', slug)) throw new HttpError(409, 'Un bulletin est déjà en cours de lecture');
      await store.preparerReleve(slug, fichiers);
      await store.modifierBulletins(slug, (f) => [{ ...f, releve: { etat: 'en-cours', depuis: new Date(maintenant).toISOString() } }, null]);
      lireBulletin(slug);
      return json(res, 202, await etatBulletins(slug));
    }
    if (m === 'PUT') {
      const corps = await lireCorps(req);
      const categories = categoriesDuNiveau((await store.lireEleve(slug)).niveau);
      const releve = validerReleve(corps.releve, categories);
      if (!releve.matieres.length) throw new HttpError(400, 'Ajoute au moins une matière avant d’enregistrer');
      const soutenir = (Array.isArray(corps.soutenir) ? corps.soutenir : []).filter((c) => categories.includes(c));
      await store.modifierBulletins(slug, (f) => {
        const { releve: _enCours, ...reste } = enregistrerBulletin(f, { releve, soutenir, date: new Date(maintenant).toISOString() });
        return [reste, null];
      });
      return json(res, 200, await etatBulletins(slug));
    }
  } else if (r2 === 'parent' && id === 'emploi-du-temps' && !r3) {
    // Emploi du temps (#267) : GET la grille active et le relevé en cours ; POST { fichiers } lance le relevé en
    // arrière-plan (202) ; PUT { grille } enregistre la grille relue par le parent, datée : elle devient la seule active,
    // les anciennes sont gardées sans être montrées ; DELETE abandonne le relevé (relecture annulée, échec lu).
    if (m === 'GET') return json(res, 200, await etatEmploiDuTemps(slug));
    if (m === 'POST') {
      const { fichiers } = await lireCorps(req, 40_000_000);
      if (taches.travaille('emploiDuTemps', slug)) throw new HttpError(409, 'Un horaire est déjà en cours de lecture');
      await store.preparerHoraire(slug, fichiers);
      await store.modifierEmploiDuTemps(slug, (f) => [{ ...f, releve: { etat: 'en-cours', depuis: new Date(maintenant).toISOString() } }, null]);
      lireEmploiDuTemps(slug);
      return json(res, 202, await etatEmploiDuTemps(slug));
    }
    if (m === 'PUT') {
      const corps = await lireCorps(req);
      const grille = validerGrille(corps.grille, categoriesDuNiveau((await store.lireEleve(slug)).niveau));
      if (grilleVide(grille)) throw new HttpError(400, 'Remplis au moins une case avant d’enregistrer');
      await store.modifierEmploiDuTemps(slug, (f) => [enregistrerGrille(f, { grille, date: new Date(maintenant).toISOString() }), null]);
      return json(res, 200, await etatEmploiDuTemps(slug));
    }
    if (m === 'DELETE') {
      // Relevé abandonné (relecture annulée, ou échec lu) : la grille active ne change pas.
      if (taches.travaille('emploiDuTemps', slug)) throw new HttpError(409, 'Un horaire est en cours de lecture');
      await store.modifierEmploiDuTemps(slug, (f) => { if (!f?.releve) return [f, null]; const { releve: _abandonne, ...reste } = f; return [reste, null]; });
      return json(res, 200, await etatEmploiDuTemps(slug));
    }
  } else if (r2 === 'parent' && id === 'matieres-a-soutenir' && !r3) {
    // Matière à soutenir cochée ou décochée à la main : { categorie, soutenir }.
    if (m === 'PUT') {
      const { categorie, soutenir } = await lireCorps(req);
      if (!categoriesDuNiveau((await store.lireEleve(slug)).niveau).includes(categorie) || typeof soutenir !== 'boolean') throw new HttpError(400, 'Matière ou choix invalide');
      await store.modifierBulletins(slug, (f) => [basculerMatiere(f, categorie, soutenir), null]);
      return json(res, 200, await etatBulletins(slug));
    }
  } else if (r2 === 'parent' && id === 'programme' && !r3 && m === 'GET') {
    return json(res, 200, await programmeParent(slug, maintenant));
  } else if (r2 === 'parent' && id === 'epingles' && !r3 && m === 'PUT') {
    // Épingle « Choisi pour toi » posée ou retirée : { categorie, id, epingle } → la matière à jour.
    return json(res, 200, await basculerEpingleDe(slug, await lireCorps(req), maintenant));
  } else if (r2 === 'parent' && id === 'bilans-proposes' && !r3 && m === 'PUT') {
    // Bilan proposé ou retiré : { categorie, perimetre, theme?, propose } → la matière à jour. Aucune Leçon, aucun tour.
    return json(res, 200, await proposerBilanDe(slug, await lireCorps(req), maintenant));
  } else if (r2 === 'parent' && id === 'recommandations' && !r3 && m === 'PUT') {
    await ecarterRecommandation(slug, await lireCorps(req), maintenant);
    const [lecons, point, bulletins] = await Promise.all([store.leconsLues(slug, { maintenant }), store.modifierPoint(slug, (f) => [f, f]), store.modifierBulletins(slug, (f) => [f, f])]);
    return json(res, 200, await recommandationsParent(slug, { lecons, point, bulletins, maintenant }));
  } else if (r2 === 'parent' && id === 'alertes' && !r3) {
    // « Ignorer » une alerte de veille (#250) : { cle } ; elle revient à la prochaine erreur dans la matière ou la Leçon.
    if (m === 'POST') {
      const { cle } = await lireCorps(req);
      if (typeof cle !== 'string' || !/^(matiere|chapitre):.{1,200}$/.test(cle)) throw new HttpError(400, 'Alerte inconnue');
      const date = new Date(maintenant).toISOString();
      await store.modifierBulletins(slug, (f) => [{ ...(f ?? {}), alertesIgnorees: { ...(f?.alertesIgnorees ?? {}), [cle]: date } }, null]);
      return json(res, 200, { cle, date });
    }
  } else if (r2 === 'parent' && !id) {
    // Vue parent (#77) : agrégats lus seulement, jamais de tour du prof. Le fichier de Badges est lu, jamais modifié (#100).
    if (m === 'GET') {
      const [lecons, couts, evenements, badges, cartes] = await Promise.all([
        store.leconsLues(slug, { maintenant }), store.lireCouts(slug), store.lireEvenements(slug), store.lireBadges(slug), store.lireCartes(slug)]);
      // Tendance des Matières à soutenir (#247) : Points de la semaine, dernier bulletin et Leçons par chapitre.
      const [bulletins, point] = await Promise.all([store.modifierBulletins(slug, (f) => [f, f]), store.modifierPoint(slug, (f) => [f, f])]);
      const tendance = tendanceMatieres({ matieres: bulletins?.matieresASoutenir ?? [], points: pointsDe(point), lecons, bulletins: bulletins?.bulletins ?? [] });
      // Veille (#250) : Matières à surveiller et Chapitres en difficulté ; rien ne bascule sans le parent.
      const alertes = alertesVeille({ lecons, soutenir: bulletins?.matieresASoutenir ?? [], ignorees: bulletins?.alertesIgnorees ?? {}, maintenant });
      return json(res, 200, { ...vueParent(lecons, { couts, maintenant, evenements, badges, cartes, objectif: await objectifDe(slug) }), epreuves: await epreuvesDe(slug, maintenant), tendance, alertes, recommandations: await recommandationsParent(slug, { lecons, point, bulletins, maintenant }), absences: absencesDesPoints(pointsDe(point)), diagnostics: diagnosticsAvecSuggestions(diagnosticsDuPoint(pointsDe(point), lecons), point?.suggestions, lecons, maintenant) });
    }
  } else if (r2 === 'indicateurs' && !id) {
    // Indicateurs (#78) : calculés sur la période demandée à partir des événements datés, jamais de tour du prof.
    if (m === 'GET') {
      const periode = periodeDe(new URL(req.url, 'http://x'), maintenant);
      const [evenements, lecons, cartes] = await Promise.all([
        store.lireEvenements(slug), store.leconsLues(slug, { maintenant }), store.lireCartes(slug)]);
      return json(res, 200, indicateurs(evenements, { maintenant, lecons, cartes, ...periode }));
    }
  } else if (r2 === 'rythme' && !id) {
    // Rythme (#75) : Objectif du jour, Série de jours avec jokers et récapitulatif de la semaine, pour cet Élève seul.
    // Lu par l'accueil de l'Élève : son affichage est noté (événement `accueil`), pour ne montrer le récapitulatif
    // qu'au premier retour de la semaine.
    if (m === 'GET') {
      const [lecons, evenements, objectif] = await Promise.all([store.leconsLues(slug, { maintenant }), store.lireEvenements(slug), objectifDe(slug)]);
      await noterEvenement(slug, { type: 'accueil', date: new Date(maintenant).toISOString() });
      const activite = activiteParJour(lecons, { evenements, objectif });
      return json(res, 200, {
        objectifDuJour: objectifDuJour(activite, maintenant, objectif),
        serieDeJours: serieDeJours(activite, maintenant),
        // Réparation proposée aujourd'hui (#159) ; meilleure série et total des Jours travaillés, montrés après une série repartie.
        reparation: reparationDeSerie(activite, maintenant, objectif),
        meilleureSerie: meilleureSerie(activite, maintenant).meilleure,
        joursTravailles: joursTravailles(lecons).filter((j) => j <= jourLocal(maintenant)).length,
        recapitulatif: recapitulatifSemaine(lecons, maintenant, { joursActifs: [...joursDesEvenements(evenements)], evenements, objectif }),
      });
    }
  } else if (r2 === 'moment' && id === 'heures' && !r3) {
    // Rappel calendrier (#155) : le parent règle l'heure de chaque moment (lib/moment.js), gardée dans le fichier du moment.
    // Lecture pour la Vue parent : ne marque pas la question du jour comme posée (GET …/moment le fait, pour l'Élève).
    if (m === 'GET') {
      const f = await store.modifierMoment(slug, (x) => [x, x]);
      return json(res, 200, { moment: f.moment, choix: MOMENTS, heures: heuresDe(f.heures) });
    }
    if (m === 'PUT') {
      const { heures } = await lireCorps(req);
      const valides = validerHeures(heures);
      return json(res, 200, await store.modifierMoment(slug, (f) => {
        const reglees = { ...f.heures, ...valides };
        return [{ ...f, heures: reglees }, { moment: f.moment, aProposer: false, choix: MOMENTS, heures: heuresDe(reglees) }];
      }));
    }
  } else if (r2 === 'moment' && id === 'calendrier.ics' && !r3) {
    // Fichier iCalendar du rappel (#155), généré ici et rendu tel quel : rien n'est envoyé ni hébergé (ADR 0001).
    if (m === 'GET') {
      const [profil, f] = await Promise.all([store.lireEleve(slug), store.modifierMoment(slug, (x) => [x, x])]);
      const ics = fichierIcal({ moment: f.moment, heures: f.heures, pseudo: profil.pseudo, maintenant });
      res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="rappel-${slug}.ics"` });
      return res.end(ics);
    }
  } else if (r2 === 'moment' && !id) {
    // Moment de révision (#154) : proposé une fois par jour, une fois l'Objectif du jour atteint ; valeur fermée (lib/moment.js).
    const jour = jourLocal(maintenant);
    if (m === 'GET') {
      const [lecons, evenements, objectif] = await Promise.all([store.leconsLues(slug, { maintenant }), store.lireEvenements(slug), objectifDe(slug)]);
      const atteint = objectifDuJour(activiteParJour(lecons, { evenements, objectif }), maintenant, objectif).atteint;
      return json(res, 200, await store.modifierMoment(slug, (f) => {
        const aProposer = atteint && f.proposeLe !== jour;
        return [aProposer ? { ...f, proposeLe: jour } : f, { moment: f.moment, aProposer, choix: MOMENTS, heures: heuresDe(f.heures) }];
      }));
    }
    if (m === 'PUT') {
      const { moment } = await lireCorps(req);
      const valeur = validerMoment(moment === undefined ? 'inconnu' : moment);
      return json(res, 200, await store.modifierMoment(slug, (f) => [{ ...f, moment: valeur, proposeLe: jour }, { moment: valeur, aProposer: false, choix: MOMENTS, heures: heuresDe(f.heures) }]));
    }
  } else if (r2 === 'badges' && !id) {
    // Mes badges (#95) : la collection, recalculée et fusionnée à la lecture, le total d'Étoiles (#96) et
    // le calendrier des Jours travaillés (#99), sans aucun score. Ouverture de l'écran (?ouverture=1) : la réponse
    // montre encore « Nouveau » et le mot d'accueil, effacés pour la suite.
    if (m === 'GET') {
      const { fichier, calcul, cartes, totaux, lecons, evenements, objectif } = await attribution.mesBadges(slug, maintenant);
      if (new URL(req.url, 'http://x').searchParams.get('ouverture') === '1') await store.modifierBadges(slug, (f) => [marquerVu(f, maintenant), null]);
      const jours = calendrier({ lecons, evenements, paliers: paliersObtenus(fichier, calcul), maintenant, objectif });
      return json(res, 200, { ...vueMesBadges(fichier, calcul), ...await avecIntitulesDeRepli(slug, vueCartes(cartes)), calquesBadge: calquesBadgesActifs(cartes), totaux, calendrier: jours });
    }
  } else if (r2 === 'cartes' && id === 'retournement' && !r3) {
    // Retournement d'une carte (#183) : { type: 'ligne', id }, { type: 'palier', id, palier } ou { type: 'saison', id, saison } (#306) ; idempotent.
    if (m === 'POST') {
      const { type, id: carte, palier, saison } = await lireCorps(req);
      const { statut } = await store.modifierCartes(slug, (avant) => {
        if (!avant) return [avant, { statut: 'introuvable' }];
        const r = retournerCarte(avant, { type, id: carte, palier, saison }, maintenant);
        return [r.fichier, r];
      });
      if (statut === 'introuvable') throw new HttpError(404, 'Carte introuvable');
      if (statut === 'pas-prete') throw new HttpError(409, "Cette carte n'est pas encore prête");
      return json(res, 200, { statut });
    }
  } else if (r2 === 'cartes' && id === 'ligne' && r3) {
    // État d'une carte de ligne (#197) : relu pendant l'attente de la cérémonie, sans recalcul ni composition. Les
    // calques ne sont montrés que pour une carte prête ou générique.
    if (m === 'GET') {
      const carte = (await avecIntitulesDeRepli(slug, vueCartes(await store.lireCartes(slug)))).cartesLigne.find((c) => c.lecon === r3);
      if (!carte) throw new HttpError(404, 'Carte introuvable');
      return json(res, 200, { carte });
    }
  } else if (r2 === 'cartes' && id === 'son' && !r3) {
    // Réglage du carillon (#187), éteint par défaut : lu et écrit depuis le Profil. Le réglage ne calcule rien : s'il crée
    // le fichier, c'est sans livraison (le premier calcul la fixera, voir fusionnerCartes).
    if (m === 'GET') return json(res, 200, { son: (await store.modifierCartes(slug, (f) => [f, f]))?.son === true });
    if (m === 'PUT') {
      const { son } = await lireCorps(req);
      if (typeof son !== 'boolean') throw new HttpError(400, 'Le réglage du carillon est vrai ou faux');
      const fichier = await store.modifierCartes(slug, (avant) => { const apres = reglerSon(avant, son); return [apres, apres]; });
      return json(res, 200, { son: fichier.son === true });
    }
  } else if (r2 === 'point') {
    // Point de la semaine (#246) : GET l'état de la semaine ; PUT { matieres } le confirme ; POST journal { fichiers } lance
    // le repérage en arrière-plan (202) ; GET serie : la série des questions de la semaine.
    if (!id && m === 'GET') return json(res, 200, await etatPoint(slug, maintenant));
    if (!id && m === 'PUT') return json(res, 200, await confirmerPointSemaine(slug, await lireCorps(req), maintenant));
    // Série « Mes questions de la semaine » (#295) : les questions du Point de la semaine, dans le budget, relance comprise.
    // Les réponses vont par POST /revisions, une à une ; relire la série après chacune donne la relance.
    if (id === 'serie' && !r3 && m === 'GET') {
      const serie = serieDuPoint({ lecons: await store.leconsLues(slug, { maintenant }), points: pointsDe(await store.modifierPoint(slug, (f) => [f, f])), semaine: semaineDe(maintenant) });
      return json(res, 200, { ...serie, questions: serie.questions.map((q) => avecAdresseDImage(slug, q)) });
    }
    if (id === 'journal' && !r3 && m === 'POST') {
      const { fichiers } = await lireCorps(req, 40_000_000);
      if (taches.travaille('point', slug)) throw new HttpError(409, 'Le journal est déjà en cours de lecture');
      const semaine = semaineDe(maintenant);
      await store.deposerJournal(slug, semaine, fichiers);
      await store.modifierPoint(slug, (f) => [{ ...(f ?? {}), reperage: { etat: 'en-cours', semaine } }, null]);
      lireJournal(slug, semaine);
      return json(res, 202, await etatPoint(slug, maintenant));
    }
  } else if (r2 === 'programme' && !r3 && m === 'GET') {
    const programme = await programmeDe(slug, id, maintenant);
    if (!programme) throw new HttpError(404, 'Pas de programme pour cette matière');
    return json(res, 200, programme);
  } else if (r2 === 'recommandations' && !id && m === 'GET') {
    return json(res, 200, await recommandationsDe(slug, maintenant));
  } else if (r2 === 'interro' && id === 'rattachement' && m === 'GET') {
    // Préparer une interro (#344) : où ranger la photo de la matière choisie, sans tour du prof.
    const demande = new URL(req.url, 'http://x').searchParams;
    const categorie = demande.get('categorie');
    if (!categoriesDuNiveau((await store.lireEleve(slug)).niveau).includes(categorie)) throw new HttpError(400, 'Matière inconnue');
    const [lecons, fichierPoint] = await Promise.all([store.leconsLues(slug, { maintenant }), store.modifierPoint(slug, (f) => [f, f])]);
    return json(res, 200, rattachementInterro({ categorie, titre: demande.get('titre') ?? '', lecons, fichierPoint, maintenant }));
  } else if (r2 === 'bilans' && !id && m === 'GET') {
    return json(res, 200, await bilansDe(slug));
  } else if (r2 === 'epreuves' && !id && m === 'GET') {
    return json(res, 200, await epreuvesDe(slug, maintenant));
  } else if (r2 === 'propositions' && !id) {
    if (m === 'GET') return json(res, 200, await lirePropositions(slug));
    if (m === 'POST') return json(res, 202, await regenererPropositions(slug));
  } else if (r2 === 'lecons') {
    if (!id) {
      if (m === 'GET') {
        // Section « Archivées » (#203) : ?archivees=1 ne liste que les Leçons rangées ; l'accueil ne les voit pas.
        const archivees = new URL(req.url, 'http://x').searchParams.get('archivees') === '1' ? 'seules' : 'sans';
        return json(res, 200, await store.listerLecons(slug, { maintenant, archivees }));
      }
      if (m === 'POST') {
        const corps = await lireCorps(req, 40_000_000);
        if (corps.interro && !corps.fichiers) return json(res, 201, await nouvelleInterroDecrite(slug, corps, maintenant));
        if (corps.fichiers) return json(res, 201, await nouvelleRevision(slug, corps, maintenant));
        if (typeof corps.attendu === 'string') {
          const { statut, lecon } = await leconDAttenduOuNouvelle(slug, corps.attendu, corps.cadrage, maintenant);
          return json(res, statut, lecon);
        }
        if (typeof corps.bilan === 'string' && typeof corps.epreuve === 'string') return json(res, 201, await nouveauBilanEpreuve(slug, corps.bilan, corps.epreuve, maintenant));
        if (typeof corps.bilan === 'string') {
          const { statut, lecon } = await nouveauBilan(slug, corps.bilan, maintenant, { theme: corps.theme ?? null });
          return json(res, statut, lecon);
        }
        if (corps.proposition !== undefined) return json(res, 201, await nouvelleDepuisProposition(slug, corps.proposition, corps.cadrage, maintenant));
        const sujet = typeof corps.sujet === 'string' ? corps.sujet.trim() : '';
        if (!sujet) throw new HttpError(400, 'Dis-moi ce que tu veux apprendre');
        if (sujet.length > SUJET_MAX) throw new HttpError(400, `Ton sujet est trop long (${SUJET_MAX} caractères au plus)`);
        const cadrage = validerCadrage(corps.cadrage, 'libre');
        const lecon = await store.creerLecon(slug, { sujet, mode: 'libre', cadrage });
        const prompt = `${promptCadrage(promptDemarrageLibre(sujet), cadrage)}\n${consignePremierTour('libre', cadrage)}`;
        return json(res, 201, await tourDeParole({ slug, id: lecon.id, prompt, affiche: sujet, premier: true, maintenant }));
      }
    } else if (!r3) {
      if (m === 'GET') {
        const lecon = await store.lireLecon(slug, id, { maintenant });
        // Ouverture par l'Élève dans sa Séance (?ouverture=1, #78) : une Leçon lue ailleurs (vue parent…) n'en est pas une.
        if (new URL(req.url, 'http://x').searchParams.get('ouverture') === '1') {
          await noterEvenement(slug, { type: 'ouverture', date: new Date(maintenant).toISOString(), lecon: id });
        }
        return json(res, 200, lecon);
      }
      if (m === 'DELETE') return json(res, 200, await supprimerLecon(slug, id));
    } else if (r3 === 'archivage' && m === 'POST') {
      // Archiver (#203) : la Leçon n'est pas occupée par un tour du prof (qui réécrit lesson.json) ; rien n'est effacé.
      return json(res, 200, await occuper(slug, id, () => store.archiverLecon(slug, id, { maintenant })));
    } else if (r3 === 'restauration' && m === 'POST') {
      return json(res, 200, await occuper(slug, id, () => store.restaurerLecon(slug, id)));
    } else if (r3 === 'scores' && m === 'POST') {
      const corps = await lireCorps(req);
      const lecon = await attribution.enregistrerScore(slug, id, corps, maintenant);
      varierQuestions(slug, id);
      return json(res, 201, lecon);
    } else if (r3 === 'retours' && m === 'POST') {
      const lecon = await retourQuiz(slug, id, await lireCorps(req), maintenant); // annonce aussi les nouveaux Badges (#98)
      preparerPageSuivante(slug, id); // aucune page préparée pendant le quiz : une, avec ses résultats (#74)
      return json(res, 200, lecon);
    } else if (r3 === 'rebonds' && m === 'POST') {
      return json(res, 200, await rebond(slug, id, await lireCorps(req), maintenant));
    } else if (r3 === 'demarrage' && m === 'POST') {
      return json(res, 200, await demarrerLeconDuPoint(slug, id, maintenant));
    } else if (r3 === 'controle' && m === 'POST') {
      // Date de contrôle d'une Leçon existante (#344) : une date à venir, qui remplace l'ancienne.
      const { dateControle } = await lireCorps(req);
      if (!jourValide(dateControle) || dateControle < jourLocal(maintenant)) throw new HttpError(400, 'Choisis un jour à venir');
      const lecon = await store.lireLecon(slug, id); // 404 si absente
      if (lecon.archivee) throw new HttpError(409, "Cette leçon est rangée : restaure-la d'abord");
      return json(res, 200, await occuper(slug, id, () => store.definirDateControle(slug, id, dateControle)));
    } else if (r3 === 'sources' && m === 'POST') {
      // Document source ajouté à une Leçon existante (#343) : mêmes formats et limites qu'à la création d'une Leçon de révision.
      const { fichiers } = await lireCorps(req, 40_000_000);
      return json(res, 201, await ajouterDocumentSource(slug, id, fichiers, maintenant));
    } else if (r3 === 'messages' && m === 'POST') {
      const { texte } = await lireCorps(req);
      if (typeof texte !== 'string' || !texte.trim()) throw new HttpError(400, 'Message vide');
      if (texte.trim() === REFAIRE_UN_QUIZ) {
        // Réponse imposée en fin de mission d'une Leçon scolaire avec un contrôle à venir (choixElargir) : un quiz, pas un message.
        const lecon = await store.lireLecon(slug, id, { maintenant });
        if (estAuBoutDeSaMission(lecon) && aUnControleAVenir(lecon)) {
          return json(res, 200, await occuper(slug, id, () => chronometrer(slug, id, maintenant, () => tourDuProf({ slug, id, prompt: CONSIGNE_REFAIRE_UN_QUIZ, affiche: REFAIRE_UN_QUIZ, premier: false, tache: 'rebond', resultatsQuiz: false, maintenant, rebond: 'reviser' }))));
        }
      }
      return json(res, 200, await tourDeParole({ slug, id, prompt: texte.trim(), premier: false, maintenant }));
    }
  }
  throw new HttpError(405, 'Non supporté');
}

const serveur = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (segments[0] === 'api') return await api(req, res, segments.slice(1));
    if (segments[0] === 'fichiers' && segments.length > 3) {
      // /fichiers/<pseudo>/<leçon>/<chemin> : pages HTML et assets de la leçon, relatifs au workspace
      const [, slug, id, ...reste] = segments;
      return await envoyerFichier(res, store.leconDir(slug, id), reste.join('/'));
    }
    return await envoyerFichier(res, PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    json(res, status, { erreur: status === 500 ? 'Erreur interne' : e.message });
  }
});

// Point de la semaine passé à son nouveau fonctionnement (#299, lib/migration-point.js) : avant d'écouter, pour chaque Élève ;
// une erreur sur un Élève est journalisée sans empêcher le démarrage. La préparation des questions manquantes de la
// semaine en cours se met en file sans attendre.
for (const { slug } of await store.listerEleves()) {
  try {
    const semaine = semaineDe(Date.now());
    if ((await store.migrerPoint(slug, semaine)).aPreparer) preparerQuestionsDuPoint(slug, semaine);
  } catch (e) {
    console.error(`Migration du Point de ${slug} : ${e.message}`);
  }
}
await store.reprendreCartes((f) => reprendreRegenerationsBadge(reprendreCompositions(f)));
// Régénération automatique (#303) : une seule fois, pour les cartes de ligne de chaque Élève dont la Leçon existe encore.
for (const { slug } of await store.listerEleves()) {
  try {
    const existantes = (await store.leconsLues(slug)).map((l) => l.id);
    await store.modifierCartes(slug, (avant) => [demanderRegenerationsAuto(avant, existantes), null]);
  } catch (e) {
    console.error(`Régénération automatique des cartes de ${slug} : ${e.message}`);
  }
}
for (const { slug } of await store.listerEleves()) composerCartes(slug); // les cartes restées « à composer »
serveur.listen(PORT, HOST, () => console.log(messageDemarrage({ host: HOST, port: PORT, adressePublique: process.env.ADRESSE_PUBLIQUE })));
