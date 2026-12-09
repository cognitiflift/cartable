// Textes de l'écran Réglages (#327, ADR 0007), sans DOM : partagés par l'appli et testés à part. Le parent y règle le
// Modèle et l'effort de chaque appel du prof, pour tous les Élèves.

export const TEXTES_REGLAGES = {
  bouton: '⚙️ Réglages',
  titre: 'Réglages',
  retour: '← Qui es-tu ?',
  intro: 'Le Modèle et l\'effort de chaque appel du prof, pour tous les Élèves. Un changement vaut dès l\'appel suivant.',
  modele: 'Modèle',
  effort: 'Effort',
  reinitialiser: 'Revenir aux réglages conseillés',
  enregistre: 'Réglage enregistré.',
  reinitialise: 'Réglages conseillés rétablis.',
  change: 'changé',
};

export const GROUPES_REGLAGES = [
  { id: 'attend', titre: 'L\'Élève attend' },
  { id: 'arriere-plan', titre: 'En arrière-plan' },
];

export const LIBELLES_EFFORT = { low: 'faible', medium: 'moyen', high: 'élevé' };

// « Opus (conseillé) » pour l'option conseillée, « Opus » sinon.
export const libelleOption = (libelle, conseille) => (conseille ? `${libelle} (conseillé)` : libelle);

const virgule = (n, decimales) => n.toFixed(decimales).replace('.', ',');

// Ce que le parent lit sur la ligne d'un appel (#329) : « 48 s d'habitude · 0,21 $ en moyenne ». Sans durée connue,
// seulement le coût ; sans tour, « pas encore de tour ».
export function libelleMesures(mesures) {
  if (!mesures) return 'pas encore de tour';
  const cout = `${virgule(mesures.coutMoyenUsd, 2)} $ en moyenne`;
  return mesures.dureeMedianeS == null ? cout : `${Math.round(mesures.dureeMedianeS)} s d'habitude · ${cout}`;
}
