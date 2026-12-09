// Modèle selon la tâche (ADR 0005, ADR 0007) : table fermée des réglages conseillés. Elle associe à chaque type
// de tâche un Modèle et un effort (`--effort` de `claude -p`) ; le parent peut les régler par appel dans les Réglages
// (#327), communs à tous les Élèves : son réglage d'une tâche remplace le conseil.
import { TACHES, validerTache } from './tache.js';

// Modèles proposés (liste fermée, Réglages du parent) : alias de `claude --model`, qui suivent la dernière version.
export const MODELES = [
  { id: 'haiku', libelle: 'Haiku', description: 'rapide' },
  { id: 'sonnet', libelle: 'Sonnet', description: 'équilibré' },
  { id: 'opus', libelle: 'Opus', description: 'le plus réfléchi' },
];

export const EFFORTS = ['low', 'medium', 'high'];

const OPUS_LOW = { modele: 'opus', effort: 'low' };

const TABLE = {
  premiereSeance: OPUS_LOW,
  page: OPUS_LOW,
  rebond: OPUS_LOW,
  propositions: { modele: 'haiku', effort: 'low' }, // seul appel confié à Haiku (mesures du banc, ADR 0007)
  variantes: OPUS_LOW,
  carte: OPUS_LOW, // la carte de ligne (spec #302) : elle se dessine une fois et se regarde longtemps
  carteBadge: OPUS_LOW,
  bulletin: OPUS_LOW,
  emploiDuTemps: OPUS_LOW, // même Modèle que le Bulletin (spec #265)
  point: OPUS_LOW,
  questionsPoint: OPUS_LOW, // les questions du Point (#292) : écrites une fois, relues longtemps
};

// Ce que l'écran Réglages montre de chaque tâche : son groupe (`attend` : l'Élève attend la réponse ; `arriere-plan`),
// son libellé et sa phrase de rôle, sans nom technique.
const INFOS = {
  premiereSeance: { groupe: 'attend', libelle: 'Pré-test', role: 'Commence une nouvelle Leçon\u00a0: le pré-test et la première page.' },
  page: { groupe: 'attend', libelle: 'Page de leçon', role: 'Écrit la page suivante d\'une Leçon.' },
  rebond: { groupe: 'attend', libelle: 'Rebond', role: 'Répond à «\u00a0Étape suivante\u00a0», «\u00a0Revoir\u00a0», «\u00a0Défi\u00a0» et «\u00a0Réviser\u00a0».' },
  propositions: { groupe: 'attend', libelle: 'Propositions', role: 'Propose des idées de nouvelles Leçons.' },
  variantes: { groupe: 'arriere-plan', libelle: 'Variantes', role: 'Reformule les questions de quiz déjà rencontrées.' },
  carte: { groupe: 'arriere-plan', libelle: 'Carte de ligne', role: 'Dessine la carte d\'une Leçon Acquise.' },
  carteBadge: { groupe: 'arriere-plan', libelle: 'Carte de Badge', role: 'Redessine une carte de Badge à la demande du parent.' },
  bulletin: { groupe: 'arriere-plan', libelle: 'Bulletin', role: 'Relève les résultats d\'un bulletin déposé par le parent.' },
  emploiDuTemps: { groupe: 'arriere-plan', libelle: 'Emploi du temps', role: 'Relève la grille de cours d\'un horaire déposé.' },
  point: { groupe: 'arriere-plan', libelle: 'Point', role: 'Lit le journal de classe pour le Point de la semaine.' },
  questionsPoint: { groupe: 'arriere-plan', libelle: 'Questions du Point', role: 'Écrit les questions du Point sur une notion.' },
};

// Modèle de secours (`--fallback-model`) : jamais le Modèle principal (claude le refuse) ; le Modèle juste moins
// cher quand il existe (Opus → Sonnet, Sonnet → Haiku), sinon Sonnet pour Haiku.
const SECOURS = { opus: 'sonnet', sonnet: 'haiku', haiku: 'sonnet' };

// Réglage { modele, effort } fait de valeurs permises ; null sinon.
export function reglageValide(reglage) {
  if (!reglage || typeof reglage !== 'object') return null;
  const { modele, effort } = reglage;
  return MODELES.some((m) => m.id === modele) && EFFORTS.includes(effort) ? { modele, effort } : null;
}

export const egalAuConseil = (tache, { modele, effort }) => TABLE[tache].modele === modele && TABLE[tache].effort === effort;

// Réglages du parent lus d'un fichier : seules les entrées valides (tâche connue, Modèle et effort permis) restent.
export function reglagesValides(brut) {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return {};
  const valides = {};
  for (const tache of TACHES) {
    const reglage = Object.hasOwn(brut, tache) && reglageValide(brut[tache]);
    if (reglage) valides[tache] = reglage;
  }
  return valides;
}

// `reglages` : Réglages du parent ({ <tâche>: { modele, effort } }) ; sans entrée valide pour la tâche, le conseil.
export function modeleDeLaTache(tache, reglages = {}) {
  validerTache(tache);
  const { modele, effort } = reglagesValides(reglages)[tache] ?? TABLE[tache];
  return { modele, effort, secours: SECOURS[modele] };
}

// État des Réglages pour l'écran : chaque tâche, dans l'ordre de TACHES, avec son conseil et son réglage effectif.
export function etatDesReglages(reglages = {}) {
  const valides = reglagesValides(reglages);
  return TACHES.map((cle) => {
    const conseille = { ...TABLE[cle] };
    const effectif = valides[cle] ?? conseille;
    return { cle, ...INFOS[cle], conseille, effectif, change: !egalAuConseil(cle, effectif) };
  });
}
