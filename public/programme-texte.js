// Textes de l'écran Programme (#280), sans DOM : partagés par l'appli et testés à part. Ni note, ni pourcentage, ni
// comparaison : un résumé en nombres d'attendus, et l'état de chaque attendu dit en mots à côté de sa station.

import { pluriel } from './vers-acquis-texte.js';
import { nomDuJour } from './jours.js';

export const LIBELLES_ETAT_ATTENDU = { 'pas-commence': 'pas commencé', 'a-confirmer': 'à confirmer', atteint: 'atteint', retenu: 'Retenu' };

// « 4 sur 15 · 1 Retenu » ; rien après le total tant qu'aucun attendu n'est Retenu.
export const texteResume = ({ total = 0, atteints = 0, retenus = 0 } = {}) =>
  `${atteints} sur ${total}${retenus ? ` · ${pluriel(retenus, 'Retenu')}` : ''}`;

// « vu le lundi 23/11 » pour le jour AAAA-MM-JJ d'un attendu « Vu en classe » (#283).
export const texteVuLe = (jour) => `vu le ${nomDuJour(jour)} ${jour.slice(8, 10)}/${jour.slice(5, 7)}`;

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
};

// Nom accessible du bouton d'épingle : sans emoji, avec l'attendu qu'il touche (plusieurs boutons pareils par matière).
export const libelleEpingle = ({ texte, epingle }) => `${epingle ? 'Retirer l’épingle' : 'Épingler'} : ${texte}`;

// Libellé du bouton de la matière d'après l'état du point (`point.etat`) ; null (pas de bouton) le jour même du quiz.
export const libellePoint = (etat) => ({ faire: TEXTES_PROGRAMME.fairePoint, continuer: TEXTES_PROGRAMME.continuerPoint, refaire: TEXTES_PROGRAMME.refairePoint })[etat] ?? null;
