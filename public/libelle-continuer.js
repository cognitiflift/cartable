// Libellés des boutons de fin de Leçon libre (#262) : imposés au prof par lib/agent.js (choixElargir) et reconnus par
// l'écran de Leçon (public/app.js). Une seule source pour que les deux concordent.
export const libelleContinuer = (ensuite) => `Continuer : ${ensuite}`;
export const J_AI_FINI = "J'ai fini pour aujourd'hui";
// Fin de mission d'une Leçon scolaire avec un contrôle à venir : lance un quiz de révision (server.js, messages).
export const REFAIRE_UN_QUIZ = 'Refaire un quiz';
