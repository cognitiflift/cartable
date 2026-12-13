// Textes de l'écran Programme (#280), sans DOM : partagés par l'appli et testés à part. Ni note, ni pourcentage, ni
// comparaison : un résumé en nombres d'attendus, et l'état de chaque attendu dit en mots à côté de sa station.

import { pluriel } from './vers-acquis-texte.js';
import { nomDuJour } from './jours.js';

export const LIBELLES_ETAT_ATTENDU = { 'pas-commence': 'pas commencé', 'a-confirmer': 'à confirmer', atteint: 'atteint', retenu: 'Retenu' };

// « 4 sur 15 · 1 Retenu » ; rien après le total tant qu'aucun attendu n'est Retenu.
export const texteResume = ({ total = 0, atteints = 0, retenus = 0 } = {}) =>
  `${atteints} sur ${total}${retenus ? ` · ${pluriel(retenus, 'Retenu')}` : ''}`;

// « vu le lundi 23/11 » pour le jour AAAA-MM-JJ d'un attendu « Vu en classe » (#283).
export const texteVuLe = (jour) => `vu le ${texteJour(jour)}`;

// « lundi 23/11 » : le jour AAAA-MM-JJ d'un Bilan dans la liste de la Vue parent, ou d'un attendu « Vu en classe ».
export const texteJour = (jour) => `${nomDuJour(jour)} ${jour.slice(8, 10)}/${jour.slice(5, 7)}`;

// Une ligne de la liste des Bilans d'une matière dans la Vue parent (#355) : son périmètre (« Matière », le nom du thème,
// « Épreuve externe ») et son résultat en mots, « 3 attendus à travailler sur 12 » ou « en cours » tant que le quiz n'est
// pas fait. Ni pourcentage ni comparaison entre deux Bilans.
export const texteBilanParent = ({ perimetre, theme, fait, aTravailler = 0, sur = 0 } = {}) => ({
  portee: perimetre === 'theme' ? (theme || TEXTES_PROGRAMME.bilanMatiere) : perimetre === 'epreuve' ? TEXTES_PROGRAMME.bilanEpreuve : TEXTES_PROGRAMME.bilanMatiere,
  resultat: fait ? `${pluriel(aTravailler, 'attendu')} à travailler sur ${sur}` : TEXTES_PROGRAMME.bilanEnCours,
});

export const TEXTES_PROGRAMME = {
  bouton: '🗺️ Mon programme',
  titre: 'Mon programme',
  intro: 'Ce que tu dois savoir faire cette année, matière par matière.',
  soutenir: 'à soutenir',
  vide: 'Pas encore de programme pour ton niveau.',
  retourMatieres: '← Mes matières',
  vuEnClasse: 'Vu en classe',
  choisis: 'Choisi pour toi',
  // « Faire le point » (#352) : jamais le mot « Bilan » côté Élève.
  fairePoint: 'Faire le point',
  continuerPoint: 'Continuer',
  refairePoint: 'Refaire le point',
  // Vue parent (#284) : rubrique Programme et épingles « Choisi pour toi ».
  epingler: '📌 Épingler',
  retirerEpingle: 'Retirer l’épingle',
  introParent: 'Épingle jusqu’à trois attendus par matière : ils apparaissent en tête de son Programme, sous « Choisi pour toi ». Un attendu Retenu perd son épingle.',
  videParent: 'Pas encore de programme pour son niveau.',
  // Liste des Bilans d'une matière dans la Vue parent (#355).
  titreBilans: 'Bilans',
  bilanMatiere: 'Matière',
  bilanEpreuve: 'Épreuve externe',
  bilanEnCours: 'en cours',
  // Bilan proposé par le parent (#354) : le mot « Bilan » est permis côté parent.
  proposerBilan: 'Proposer un Bilan',
  proposerBilanMatiere: 'Proposer un Bilan de la matière',
  retirerProposition: 'Retirer la proposition',
};

// Nom accessible du bouton d'épingle : sans emoji, avec l'attendu qu'il touche (plusieurs boutons pareils par matière).
export const libelleEpingle = ({ texte, epingle }) => `${epingle ? 'Retirer l’épingle' : 'Épingler'} : ${texte}`;

// Nom accessible des boutons de proposition (#354) : plusieurs boutons pareils par matière, chacun dit son périmètre.
export const libelleProposition = (propose, portee) => `${propose ? TEXTES_PROGRAMME.retirerProposition : TEXTES_PROGRAMME.proposerBilan} : ${portee}`;

// Sujet d'une Leçon de « Faire le point » vu par l'Élève (voile d'attente) : jamais le mot « Bilan ».
export const sujetPoint = (categorie, theme = null) => (theme ? `Faire le point : ${theme}` : `Faire le point en ${categorie}`);

// Libellé du bouton de la matière d'après l'état du point (`point.etat`) ; null (pas de bouton) le jour même du quiz.
export const libellePoint = (etat) => ({ faire: TEXTES_PROGRAMME.fairePoint, continuer: TEXTES_PROGRAMME.continuerPoint, refaire: TEXTES_PROGRAMME.refairePoint })[etat] ?? null;

// Nom accessible du bouton d'un thème (#353) : plusieurs boutons pareils par matière, chacun dit son thème.
export const libelleThemePoint = (etat, theme) => `${libellePoint(etat)} : ${theme}`;
