// Modèle selon la tâche (ADR 0005, ADR 0007) : table fermée des réglages conseillés. Elle associe à chaque type
// de tâche un Modèle et un effort (`--effort` de `claude -p`) ; le parent peut les régler par appel (#327).
import { validerTache } from './tache.js';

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

// Modèle de secours (`--fallback-model`) : jamais le Modèle principal (claude le refuse) ; le Modèle juste moins
// cher quand il existe (Opus → Sonnet, Sonnet → Haiku), sinon Sonnet pour Haiku.
const SECOURS = { opus: 'sonnet', sonnet: 'haiku', haiku: 'sonnet' };

export function modeleDeLaTache(tache) {
  const { modele, effort } = TABLE[validerTache(tache)];
  return { modele, effort, secours: SECOURS[modele] };
}
