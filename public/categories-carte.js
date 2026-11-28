// Les Catégories des cartes (spec #182) : la table unique, partagée par le serveur (lib/carte-generique.js) et le client
// (public/carte-ligne-texte.js, public/carte-badge-art.js). Servie telle quelle par le serveur statique, importée par le
// serveur comme public/kit/v1 : un seul module, sans DOM. Une clé est celle du jeton `--ligne-<clé>`.

export const CATEGORIES_CARTE = ['francais', 'mathematiques', 'sciences', 'histoire', 'geographie', 'langues', 'arts', 'numerique', 'eps', 'philo'];

// Intitulés officiels du tronc commun S1 à S3 (GRILLE_TRONC_COMMUN de lib/store.js) qui prennent la couleur d'une Catégorie.
const ALIAS = { 'langue moderne': 'langues', fhges: 'histoire', 'formation numerique': 'numerique', 'education culturelle et artistique': 'arts',
  'formation manuelle, technique et technologique': 'sciences', 'education physique et a la sante': 'eps', 'cours philosophiques': 'philo' };

// « Géographie » → « geographie », « FHGES » → « histoire » ; une Catégorie inconnue ou absente prend la couleur « autre ».
export function cleCategorieCarte(categorie) {
  const brute = String(categorie ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const cle = ALIAS[brute] ?? brute;
  return CATEGORIES_CARTE.includes(cle) ? cle : 'autre';
}
