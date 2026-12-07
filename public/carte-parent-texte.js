// Les textes de la rubrique « Cartes » de la Vue parent (spec #235, ticket #236), sans DOM : testés à part.
// Une carte vue par le parent est une ligne de `cartes.lignes` (lib/cartes.js, vueParentCartes).

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

export const INTRO_CARTES = 'Les cartes de l’Élève, retournées ou non. La version active est celle qu’il voit.';
export const VIDE_CARTES = 'Aucune carte pour l’instant : elle arrive quand une Leçon devient Acquise.';

// Les repères d'une carte, dans l'ordre où on les lit : son état, puis ce qui la distingue.
export function reperesCarte(c) {
  return [
    { 'face-cachee': 'Face cachée', retournee: 'Retournée', 'en-composition': 'En composition' }[c.statut],
    c.generique && 'Scène générique',
    c.leconSupprimee && 'Leçon supprimée',
  ].filter(Boolean);
}

// Ce que dit l'état à qui se demande pourquoi une carte n'a pas de dessin ou pas de bouton.
export function noteCarte(c) {
  if (c.statut === 'en-composition') return 'Le prof la dessine : elle apparaîtra ici dès qu’elle est prête.';
  if (c.statut === 'face-cachee') return 'L’Élève ne l’a pas encore retournée : changer de version ne la lui montre pas.';
  return null;
}

// Les Saisons de la carte (#306), pour le parent seulement : le nombre gagné et la date à partir de laquelle la prochaine est
// possible (l'Élève ne voit jamais de date ni de décompte). `dire(jour)` met le jour en mots. null sans Saisons dans la ligne.
export function notesSaisons(c, dire) {
  if (!Number.isInteger(c.saison)) return null;
  const gagnees = `Saisons gagnées : ${c.saison} sur 4.`;
  return c.prochaineSaisonLe ? `${gagnees} La prochaine est possible dès ${dire(c.prochaineSaisonLe)}, si la Leçon est encore Acquise et réussie en révision.` : `${gagnees} Toutes les Saisons sont gagnées.`;
}

export const titreVersions = (c) => `Versions (${c.versions.length})`;
export const libelleVersion = (v) => `Version ${v.numero}`;

// Style d'une version (#303) : moment, papier, musee ou libre ; une version ancienne n'en a pas.
export const LIBELLES_STYLE = { moment: 'Le moment', papier: 'Papier découpé', musee: 'Pièce de musée', libre: 'Style libre' };
// Le style dit sous la version, avec l'idée pour un style libre ; null pour une version ancienne.
export const noteStyleVersion = (v) => (v.style ? [LIBELLES_STYLE[v.style] ?? v.style, v.style === 'libre' && v.idee ? `« ${v.idee} »` : null].filter(Boolean).join(' : ') : null);

// Régénération avec un style imposé : « Au choix de l'agent » (aucun style transmis) par défaut.
export const OPTIONS_STYLE = [{ valeur: '', libelle: 'Au choix de l’agent' }, ...Object.entries(LIBELLES_STYLE).map(([valeur, libelle]) => ({ valeur, libelle }))];
export const libelleChoixStyle = (c) => `Style du nouveau dessin de la carte « ${c.titre} »`;
export const libelleChoisir = (c, v) => `Utiliser la version ${v.numero} de la carte « ${c.titre} »`;
export const libelleCarteParent = (c) => `Carte de la ligne « ${c.titre} », ${c.categorie}, ${pluriel(c.versions.length, 'version')}`;

// Régénération (ticket #237) : « Régénérer » demande un nouveau dessin, qui s'ajoute à la galerie sans changer la version active.
export const libelleRegenerer = 'Régénérer';
export const libelleRegenerationEnCours = 'En composition…';
export const libelleRegenererCarte = (c) => `Régénérer la carte « ${c.titre} » : un nouveau dessin s’ajoute aux versions`;
export const VERSION_EN_COMPOSITION = 'Nouvelle version';

// Le dernier tour s'est soldé par un abandon (deux essais ratés) et aucun autre n'est en cours : le parent est averti.
export const regenerationAbandonnee = (c) => !c.regeneration && Boolean(c.echecRegeneration);

// Ce que disent la régénération en cours, son abandon et l'absence de bouton ; une phrase par ligne, dans l'ordre à lire.
export function notesRegeneration(c) {
  return [
    c.regeneration && (c.versions.length
      ? 'Une nouvelle version est en cours : elle arrivera dans la galerie.'
      : null),
    regenerationAbandonnee(c) && 'Nouvelle version abandonnée après deux essais ratés. La version active n’a pas changé.',
    c.leconSupprimee && 'La Leçon n’existe plus : pas de nouveau dessin, mais les versions restent à choisir.',
  ].filter(Boolean);
}
