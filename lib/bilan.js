// Bilan (CONTEXT.md, #245) : Leçon sans document, proposée par Matière à soutenir, qui interroge l'Élève sur les attendus
// du niveau d'avant (prérequis, sauf Prérequis acquis) puis de son Niveau de scolarité. Les attendus ratés deviennent ses Objectifs.
// Attendus rangés dans le dépôt : attendus/<niveau>/<catégorie>.json, { niveau, categorie, sources: [{ id, titre, url,
// consulte }], attendus: [{ id, theme, texte, source: { id, page, section? } }] }. `id` est stable (`s1-sciences-07` :
// niveau, fichier, rang à l'ajout ; jamais renuméroté) ; `theme` regroupe des attendus contigus. Pas de liste écrite de
// mémoire : chaque attendu renvoie à sa source. Un niveau sans liste se rabat sur le relevé du bulletin seul (`repli`).
import fs from 'node:fs/promises';
import path from 'node:path';
import { NIVEAUX } from './store.js';
import { competencesEvaluees } from './bulletin.js';
import { consigneMission, MISSION_BILAN, REGLE_SUITE_SCOLAIRE } from './mission-depart.js';
import { horsPretest } from './objectifs.js';
import { jourLocal, jourDe, dateValide } from './jour.js';

// Sous ce nombre d'attendus, le quiz du Bilan pose plusieurs questions par attendu, de difficulté croissante : une
// seule question par compétence du bulletin donnait un Bilan de 1 à 3 questions (Milo, S1, novembre 2026).
const PEU_D_ATTENDUS = 6;
const QUESTIONS_PAR_ATTENDU = 3;

// Niveaux interrogés : celui d'avant puis celui de l'Élève (la S1 commence par la fin du primaire). Rien pour « Autre ».
// Prérequis acquis (case de la Vue parent, #279, par exemple après un CEB réussi) : le niveau de l'Élève seul.
export function niveauxDuBilan(niveau, { prerequisAcquis = false } = {}) {
  const i = NIVEAUX.indexOf(niveau);
  if (i < 0 || niveau === 'Autre') return [];
  if (prerequisAcquis) return [niveau];
  return i === 0 ? [niveau] : [NIVEAUX[i - 1], niveau];
}

// Attendus d'une liste, dans son ordre, chacun avec sa source complète (titre, url… de `sources`, sans `id` ni `consulte`).
export function attendusAvecSource(liste) {
  const sources = new Map((liste?.sources ?? []).map((s) => [s.id, s]));
  return (liste?.attendus ?? []).map((a) => {
    const { id: _id, consulte: _c, ...src } = sources.get(a.source?.id) ?? {};
    return { ...a, source: { ...a.source, ...src } };
  });
}

// Attendus du Bilan d'une Catégorie, prérequis d'abord, chacun avec sa source complète, puis les compétences du
// dernier bulletin pour cette matière (`matiere`), sauf les « Non évalué » : leur appréciation est dans `bulletin`.
// Numérotées comme les autres, leurs ratés deviennent aussi des Objectifs. `repli` : le niveau de l'Élève n'a pas de
// liste pour cette Catégorie, le Bilan s'appuie sur le relevé du bulletin (et la Vue parent le dit).
export function attendusDuBilan(listes, niveau, categorie, matiere = null, { prerequisAcquis = false } = {}) {
  const niveaux = niveauxDuBilan(niveau, { prerequisAcquis });
  const attendus = niveaux.flatMap((n) => {
    const liste = listes?.[n]?.[categorie];
    if (!liste) return [];
    return attendusAvecSource(liste).map((a) => ({ id: a.id, texte: a.texte, niveau: n, prerequis: n !== niveau, source: a.source }));
  });
  const competences = competencesEvaluees(matiere)
    .map((c) => ({ texte: c.intitule, niveau, prerequis: false, bulletin: c.appreciation || 'en échec' }));
  return { attendus: [...attendus, ...competences], repli: !listes?.[niveau]?.[categorie] };
}

// Attendus d'un thème (#353) pour un Bilan de thème : ceux du thème au niveau de l'Élève, dans l'ordre du référentiel,
// sans prérequis ni compétences du Bulletin. Vide si le thème (ou la liste) est inconnu.
export const attendusDuTheme = (listes, niveau, categorie, theme) => attendusAvecSource(listes?.[niveau]?.[categorie])
  .filter((a) => a.id && a.theme === theme)
  .map((a) => ({ id: a.id, texte: a.texte, niveau, prerequis: false, source: a.source }));

// Numéros (à partir de 1) des attendus ratés : une question hors bonus d'id « a<n> » (ou « a<n>-… ») fausse. Un attendu
// réussi par une question et raté par une autre est raté.
export function attendusRates(nombre, questions = []) {
  const rates = new Set();
  for (const q of questions) {
    const n = Number(/^a(\d+)(?:-|$)/.exec(q.id ?? '')?.[1]);
    if (!q.bonus && !q.juste && n >= 1 && n <= nombre) rates.add(n);
  }
  return [...rates].sort((a, b) => a - b);
}

// Objectifs de la Leçon Bilan : les textes des attendus ratés, dans l'ordre de la liste.
export const objectifsDuBilan = (attendus, rates) => [...rates].sort((a, b) => a - b).map((n) => attendus[n - 1]?.texte).filter(Boolean);

// Périmètre d'un Bilan (#350) : 'matiere', 'theme' ou 'epreuve'. Un ancien Bilan sans périmètre se lit comme 'epreuve' s'il
// porte une épreuve, sinon comme 'matiere' ; aucun fichier n'est réécrit.
export const perimetreDuBilan = (bilan) => bilan?.perimetre ?? (bilan?.epreuve ? 'epreuve' : 'matiere');

// Leçon Bilan de la matière entière : ni Bilan de thème, ni Bilan d'épreuve (qui ne tient jamais lieu de « point de départ »).
export const estBilanDeMatiere = (lecon) => Boolean(lecon?.bilan) && perimetreDuBilan(lecon.bilan) === 'matiere';

// « Le plus récent » (spec #349) : la date de création de la Leçon, une seule définition pour tous les Bilans (ISO avec ou sans
// décalage, ou millisecondes ; une date illisible vaut le plus ancien). `parCreationRecente` : le comparateur, le plus récent d'abord.
const creationMs = (lecon) => (typeof lecon?.creee === 'number' ? lecon.creee : dateValide(lecon?.creee) ? Date.parse(lecon.creee) : 0);
export const parCreationRecente = (a, b) => creationMs(b) - creationMs(a);

// La plus récente de `lecons` selon `mesure` (ms, plus grand = plus récent) ; en cas d'égalité la première. null si aucune.
export const laPlusRecente = (lecons, mesure = creationMs) => lecons.reduce((a, b) => (a && mesure(b) <= mesure(a) ? a : b), null);

// Bilans d'une Catégorie pour la Vue parent (#355), du plus récent au plus ancien : tous les périmètres, archivés compris
// (le parent voit l'historique). `fait` : le quiz a rendu ses attendus ratés ; `aTravailler` sur `sur` attendus (compétences
// du bulletin comprises). Ni note ni pourcentage.
export const historiqueBilans = (lecons = [], categorie) => lecons
  .filter((l) => l.bilan?.categorie === categorie)
  .sort(parCreationRecente)
  .map((l) => {
    const { perimetre, theme, epreuve } = { ...l.bilan, perimetre: perimetreDuBilan(l.bilan) };
    const fait = Array.isArray(l.bilan.rates);
    return { lecon: l.id, date: dateValide(l.creee) ? jourDe(l.creee) : null, perimetre, ...(theme && { theme }), ...(epreuve && { epreuve }), fait, aTravailler: fait ? l.bilan.rates.length : 0, sur: (l.bilan.attendus ?? []).length };
  });

// Bilans de matière non archivés d'une Catégorie, du plus récent au plus ancien (#352).
export const bilansDeMatiere = (lecons = [], categorie) => lecons
  .filter((l) => estBilanDeMatiere(l) && l.bilan.categorie === categorie && !l.archivee)
  .sort(parCreationRecente);

// Bilan en cours (#352) : son quiz n'est pas fait, la suite n'a pas encore écrit ses Objectifs (même sans attendu raté, ils
// sont écrits « à confirmer »), ou un de ses Objectifs n'est pas atteint.
export const bilanEnCours = (lecon) => !Array.isArray(lecon?.bilan?.rates) || !(lecon.objectifs ?? []).length || lecon.objectifs.some((o) => !o.atteint);

// Jour local (AAAA-MM-JJ) du quiz d'un Bilan : son premier score hors Pré-test ; à défaut, sa dernière activité.
const jourDuQuiz = (lecon) => {
  const date = horsPretest(lecon.scores ?? []).map((s) => s.date).find(dateValide) ?? lecon.derniereActivite;
  return dateValide(date) ? jourDe(date) : null;
};

// État du bouton « Faire le point » (#352) d'après les Bilans d'un même périmètre, du plus récent au plus ancien (un
// périmètre de thème, #353, passe les siens) : 'faire' (aucun), 'continuer' (le dernier est en cours, avec sa Leçon),
// 'refaire' (son quiz date d'avant aujourd'hui, jour local) ou 'rien' (quiz fait aujourd'hui : pas de bouton).
export function etatBilans(bilans = [], maintenant = Date.now()) {
  const [dernier] = bilans;
  if (!dernier) return { etat: 'faire', lecon: null };
  if (bilanEnCours(dernier)) return { etat: 'continuer', lecon: dernier.id };
  const jour = jourDuQuiz(dernier);
  return { etat: jour && jourLocal(maintenant) <= jour ? 'rien' : 'refaire', lecon: null };
}

// Bilans de thème non archivés d'un thème, du plus récent au plus ancien (#353).
export const bilansDeTheme = (lecons = [], categorie, theme) => lecons
  .filter((l) => perimetreDuBilan(l.bilan) === 'theme' && l.bilan.categorie === categorie && l.bilan.theme === theme && !l.archivee)
  .sort(parCreationRecente);

// Bilans non archivés d'un périmètre ('matiere' ou 'theme', avec son `theme`), du plus récent au plus ancien.
export const bilansDuPerimetre = (lecons, { categorie, perimetre, theme }) => (perimetre === 'theme' ? bilansDeTheme(lecons, categorie, theme) : bilansDeMatiere(lecons, categorie));

// État du bouton d'une matière, ou d'un de ses thèmes (`theme`, #353) : les deux sont indépendants.
export const etatBoutonBilan = (lecons, categorie, maintenant, { theme } = {}) => etatBilans(bilansDuPerimetre(lecons, { categorie, perimetre: theme ? 'theme' : 'matiere', theme }), maintenant);

// Création d'un Bilan du périmètre : { ok: true } ou { refus: 'en-cours' | 'trop-tot' } (409).
export function peutCreerBilan(bilans, maintenant) {
  const { etat } = etatBilans(bilans, maintenant);
  return etat === 'continuer' ? { refus: 'en-cours' } : etat === 'rien' ? { refus: 'trop-tot' } : { ok: true };
}

// ── Proposition du parent (#354) ─────────────────────────────────────────────────────────────────────────────────────
// `propositionsBilan` du Profil : { [catégorie]: { perimetre: 'matiere' | 'theme', theme?, date } }, une par matière ; elle n'expire
// pas, ne compte pas dans les épingles et ne crée aucune Leçon : l'Élève la démarre en touchant la recommandation.
export const cibleDeProposition = ({ categorie, perimetre, theme }) => (perimetre === 'theme' ? `bilan:${categorie}|theme|${theme}` : `bilan:${categorie}|matiere`);

// Lecture de la cible : ce qui suit `bilan:` → { categorie, perimetre, theme? }. `<matière>` seule (« Ton point de départ ») est le Bilan de matière.
export function perimetreDeCible(reste) {
  const [categorie, perimetre = 'matiere', ...theme] = reste.split('|');
  return { categorie, perimetre, ...(perimetre === 'theme' && { theme: theme.join('|') }) };
}

export const proposerBilan = (propositions = {}, { categorie, perimetre, theme, maintenant }) => ({
  ...propositions, [categorie]: { perimetre, ...(perimetre === 'theme' && { theme }), date: new Date(maintenant).toISOString() } });

export const retirerProposition = (propositions = {}, categorie) => Object.fromEntries(Object.entries(propositions).filter(([c]) => c !== categorie));

// La proposition de la matière si elle porte sur ce périmètre (et ce thème), sinon null.
export const propositionCorrespondante = (propositions = {}, { categorie, perimetre, theme }) => {
  const p = propositions[categorie];
  return p && p.perimetre === perimetre && (perimetre !== 'theme' || p.theme === theme) ? p : null;
};

// Retire la proposition quand le Bilan créé est celui qu'elle demandait ; une proposition d'un autre périmètre reste.
export const consommerProposition = (propositions = {}, bilan) => (propositionCorrespondante(propositions, bilan) ? retirerProposition(propositions, bilan.categorie) : propositions);

// Matières à soutenir qui n'ont pas encore de Leçon Bilan de matière.
export const bilansAProposer = (matieres = [], lecons = []) => {
  const faites = new Set(lecons.filter(estBilanDeMatiere).map((l) => l.bilan.categorie).filter(Boolean));
  return matieres.filter((c) => !faites.has(c));
};

// Toutes les listes du dossier attendus/ : { [niveau]: { [catégorie]: liste } }. Un fichier illisible est ignoré.
export async function lireAttendus(dir) {
  const listes = {};
  const niveaux = await fs.readdir(dir).catch(() => []);
  for (const n of niveaux) {
    for (const f of (await fs.readdir(path.join(dir, n)).catch(() => [])).filter((x) => x.endsWith('.json'))) {
      const liste = await fs.readFile(path.join(dir, n, f), 'utf8').then(JSON.parse, () => null);
      if (liste?.niveau && liste?.categorie && Array.isArray(liste.attendus)) (listes[liste.niveau] ??= {})[liste.categorie] = liste;
    }
  }
  return listes;
}

// Consignes du premier tour d'une Leçon Bilan. `attendus` comprend les compétences du bulletin (attendusDuBilan) ;
// `matiere` n'apporte plus que les remarques du professeur.
// Bilan de thème (#353, `perimetre: 'theme'` et `theme`) : seulement les attendus du thème, sans prérequis ni bulletin.
export function consignesBilan({ categorie, niveau, attendus, repli, matiere, mission = MISSION_BILAN, perimetre = 'matiere', theme = null }) {
  const deTheme = perimetre === 'theme' && Boolean(theme);
  const plusieurs = attendus.length > 0 && attendus.length < PEU_D_ATTENDUS;
  const ids = plusieurs
    ? `${QUESTIONS_PAR_ATTENDU} questions par attendu, de la plus simple à la plus exigeante, dont l'id est "a" suivi du numéro de l'attendu puis du numéro de la question ("a1-1", "a1-2", "a1-3", "a2-1"…)`
    : `une question par attendu, dont l'id est "a" suivi du numéro de l'attendu ("a1", "a2"…)`;
  const marque = (a) => (a.prerequis ? ` (prérequis, ${a.niveau})` : a.bulletin ? ` (bulletin : ${a.bulletin})` : '');
  return [
    `[Bilan de ${categorie}${deTheme ? ` : ${theme}` : ''} (${niveau}) : ne pose pas de question de cadrage. Il n'y a pas de Document source.`,
    consigneMission(mission),
    repli ? `Ce niveau n'a pas encore de liste d'attendus dans l'appli : les attendus ci-dessous viennent du bulletin. Un intitulé vague (« notions du thème », « introduction au cours ») se lit avec le programme de ${categorie} en ${niveau} ; dis dans ta réponse au parent ce que tu as supposé.` : '',
    attendus.length
      ? `Attendus à vérifier, dans cet ordre${deTheme ? ` (le thème « ${theme} » seulement)` : ' (prérequis d\'abord, compétences du bulletin à la fin)'} :\n${attendus.map((a, i) => `${i + 1}. ${a.texte}${marque(a)}`).join('\n')}`
      : `Ni liste d'attendus ni compétence au bulletin : vérifie les attendus de ${categorie} en ${niveau} du référentiel du tronc commun.`,
    `${deTheme ? 'Chaque' : 'Sauf les prérequis, chaque'} question est au niveau ${niveau} : ce qui a été évalué cette année, pas une révision de l'an passé.`,
    matiere?.remarques ? `Remarques du professeur au bulletin : ${matiere.remarques}` : '',
    `Écris aussi lesson.json avec "objectifs": [] et la catégorie « ${categorie} », puis crée comme première page le Bilan : une courte page sans contenu à enseigner, qui dit à l'élève que c'est un point de départ et pas une note, et un quiz du Kit de ${attendus.length ? ids : 'quatre à six questions'}. Pas de Pré-test ni de Dépassement.`,
    REGLE_SUITE_SCOLAIRE,
    `Après ce quiz, l'appli te donnera les attendus ratés : ce seront les Objectifs de la Leçon. Pour chaque notion ratée, une page commence par un exemple résolu, puis des exercices gradués.]`,
  ].filter(Boolean).join('\n');
}

// Consigne du tour qui suit le quiz du Bilan : les attendus ratés deviennent les Objectifs, que le prof écrit tels quels
// dans lesson.json. null tant que le quiz n'est pas fait (`rates` absent) ou une fois les Objectifs écrits.
export function consigneSuiteBilan(lecon = {}) {
  const { bilan, objectifs = [] } = lecon;
  if (!Array.isArray(bilan?.rates) || objectifs.length) return null;
  const textes = objectifsDuBilan(bilan.attendus ?? [], bilan.rates);
  if (!textes.length && perimetreDuBilan(bilan) === 'theme') {
    return `[Suite du Bilan : aucun attendu raté dans le thème. Félicite l'élève en une phrase. Écris dans lesson.json "objectifs": ${JSON.stringify((bilan.attendus ?? []).map((a) => a.texte))}, les attendus du thème, tels quels et dans cet ordre. Ils sont à confirmer : l'élève ne les a réussis qu'une fois, l'appli ne les compte atteints qu'au quiz suivant. Puis crée une page de consolidation du thème, avec son quiz du Kit qui indique les Objectifs couverts.]`;
  }
  if (!textes.length) {
    return `[Suite du Bilan : aucun attendu raté. Félicite l'élève en une phrase. Écris dans lesson.json comme "objectifs" les attendus de son niveau (pas les prérequis), puis crée une page qui va un cran plus loin, avec son quiz.]`;
  }
  return [
    `[Suite du Bilan : voici les attendus ratés au quiz du Bilan. Ce sont les Objectifs de la Leçon : écris dans lesson.json "objectifs": ${JSON.stringify(textes)}, tels quels et dans cet ordre.`,
    `Puis crée la page du premier Objectif, prérequis d'abord : un exemple résolu pas à pas, puis des exercices gradués, du plus guidé au plus autonome, et son quiz du Kit qui indique les Objectifs couverts.]`,
  ].join('\n');
}
