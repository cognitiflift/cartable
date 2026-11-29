// Textes de l'écran Programme (#280), sans DOM : partagés par l'appli et testés à part. Ni note, ni pourcentage, ni
// comparaison : un résumé en nombres d'attendus, et l'état de chaque attendu dit en mots à côté de sa station.

export const LIBELLES_ETAT_ATTENDU = { 'pas-commence': 'pas commencé', 'a-confirmer': 'à confirmer', atteint: 'atteint', retenu: 'Retenu' };

// « 4 sur 15 · 1 Retenu » ; rien après le total tant qu'aucun attendu n'est Retenu.
export const texteResume = ({ total = 0, atteints = 0, retenus = 0 } = {}) =>
  `${atteints} sur ${total}${retenus ? ` · ${retenus} Retenu${retenus > 1 ? 's' : ''}` : ''}`;

// « vu le lundi 23/11 » pour le jour AAAA-MM-JJ d'un attendu « Vu en classe » (#283) ; midi local, à l'abri des
// changements d'heure.
const JOURS_SEMAINE = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
export function texteVuLe(jour) {
  const d = new Date(`${jour}T12:00`);
  const deux = (n) => String(n).padStart(2, '0');
  return `vu le ${JOURS_SEMAINE[d.getDay()]} ${deux(d.getDate())}/${deux(d.getMonth() + 1)}`;
}

export const TEXTES_PROGRAMME = {
  bouton: '🗺️ Mon programme',
  titre: 'Mon programme',
  intro: 'Ce que tu dois savoir faire cette année, matière par matière.',
  soutenir: 'à soutenir',
  vide: 'Pas encore de programme pour ton niveau.',
  retourMatieres: '← Mes matières',
  vuEnClasse: 'Vu en classe',
  choisis: 'Choisi pour toi',
  // Vue parent (#284) : rubrique Programme et épingles « Choisi pour toi ».
  epingler: '📌 Épingler',
  retirerEpingle: 'Retirer l’épingle',
  introParent: 'Épingle jusqu’à trois attendus par matière : ils apparaissent en tête de son Programme, sous « Choisi pour toi ». Un attendu Retenu perd son épingle.',
  videParent: 'Pas encore de programme pour son niveau.',
};

// Nom accessible du bouton d'épingle : sans emoji, avec l'attendu qu'il touche (plusieurs boutons pareils par matière).
export const libelleEpingle = ({ texte, epingle }) => `${epingle ? 'Retirer l’épingle' : 'Épingler'} : ${texte}`;
