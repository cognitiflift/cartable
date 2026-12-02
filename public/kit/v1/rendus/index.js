// Kit v1 — registre des rendus par type de question (spec #48), pendant DOM de ../types/index.js. Chaque rendu vit
// dans son propre fichier de ce dossier.
//
// Un rendu est une fonction (question validée, { quandPrete, figure }) → { zone, figer(), montrerCorrection(correction), figureIntegree? } :
//   zone : l'élément où l'Élève répond (question.js y ajoute « Je ne sais pas » à la fin, sauf pour un type
//     `souvenirDeclare`, qui n'a pas non plus de Confiance : il est corrigé dès sa réponse) ;
//   figure : la copie de la figure que désigne la question, ou null (un rendu qui la travaille, comme le schéma à trous, la
//     range dans sa zone et le dit par `figureIntegree: true` : question.js ne la remontre alors pas derrière « Revoir ») ;
//   quandPrete(reponse) : à appeler quand l'Élève a donné sa réponse (propre au type, celle que corriger reçoit) ;
//     question.js demande alors la Confiance (et fige la question, sauf pour un rendu qui a annulerChoix) ;
//   figer() : plus aucune modification possible (après la réponse ou « Je ne sais pas ») ;
//   annulerChoix() (facultatif) : sa présence dit que la réponse reste modifiable jusqu'à la Confiance ; le rendu
//     rappelle alors quandPrete à chaque nouveau choix, et n'est figé qu'à la correction. annulerChoix() retire le
//     choix en cours (« Je ne sais pas » touché à la place). Sans lui, le rendu est figé dès quandPrete ;
//   montrerCorrection(correction) : marque ce qui est juste ou faux (`kit-bonne` / `kit-fausse`) d'après le résultat
//     de corriger ; sans `detail` (« Je ne sais pas »), il montre aussi la bonne réponse (reponseAttendue de
//     quiz-logique.js), comme le QCM marque la bonne. Le message et l'explication sont affichés par question.js.
// Les rendus où l'Élève compose sa réponse avant de la valider partagent leur bouton « Valider » et leur état figé
// (commun.js).
// Tout se fait avec des boutons : au toucher et au clavier, sans saisie de texte (ADR 0002).
import { rendreQcm } from './qcm.js';
import { rendreTrous } from './trous.js';
import { rendreSchema } from './schema.js';
import { rendreOrdre } from './ordre.js';
import { rendreAssocier } from './associer.js';
import { rendreClasser } from './classer.js';
import { rendreEtapes } from './etapes.js';
import { rendreDevoile } from './devoile.js';
import { rendreExplication } from './explication.js';

export const RENDUS = {
  qcm: rendreQcm,
  trous: rendreTrous,
  schema: rendreSchema,
  ordre: rendreOrdre,
  associer: rendreAssocier,
  classer: rendreClasser,
  etapes: rendreEtapes,
  devoile: rendreDevoile,
  explication: rendreExplication,
};
