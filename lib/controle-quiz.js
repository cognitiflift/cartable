// Contrôle du quiz à la réception d'une page (ticket #259, spec #252 point 11) : le prof ne peut pas tester son quiz
// (pas de shell, choix voulu), l'appli relève donc les erreurs de forme et les signale au prof au tour suivant, une
// fois, sans toucher à la page (même chemin que lib/repetees.js, lib/schemas.js et lib/longueur.js).
// Contrôles, sur le JSON tel qu'écrit (avant la validation du Kit, qui écarterait la question sans dire pourquoi) :
// quiz illisible ; `bonne` hors des réponses ; `bonne` en liste d'un seul index (le Kit attend un nombre) ; plusieurs bonnes réponses dans un QCM ; figure citée absente de la page.
// Un quiz illisible reste refusé à l'affichage par le Kit, comme avant. Module pur.
import { QUIZ_RE } from './banque.js';
import { typeDe } from '../public/kit/v1/quiz-logique.js';
import { extraireFigure } from '../public/kit/v1/figure-logique.js';

const texteComparable = (t) => String(t ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

function erreurQcm(q) {
  if (!Array.isArray(q.reponses)) return null;
  if (Array.isArray(q.bonne)) return q.bonne.length > 1 ? 'plusieurs-bonnes' : 'bonne-en-liste';
  if (!Number.isInteger(q.bonne) || q.bonne < 0 || q.bonne >= q.reponses.length) return 'bonne-hors-reponses';
  const bonne = texteComparable(q.reponses[q.bonne]);
  return q.reponses.filter((r) => texteComparable(r) === bonne).length > 1 ? 'plusieurs-bonnes' : null;
}

// Erreurs de forme du quiz du Kit de `html` : [{ raison: 'illisible' }] ou [{ id, raison, figure? }], dans l'ordre du
// quiz ; [] sans quiz ou pour un quiz correct.
export function erreursDuQuiz(html) {
  const brut = QUIZ_RE.exec(String(html ?? ''))?.[1];
  if (!brut) return [];
  let quiz;
  try {
    quiz = JSON.parse(brut);
  } catch {
    return [{ raison: 'illisible' }];
  }
  const erreurs = [];
  for (const q of Array.isArray(quiz?.questions) ? quiz.questions : []) {
    if (!q || typeof q !== 'object') continue;
    const id = String(q.id ?? '?');
    const raison = typeDe(q) === 'qcm' ? erreurQcm(q) : null;
    if (raison) erreurs.push({ id, raison });
    if (typeof q.figure === 'string' && q.figure && !extraireFigure(html, q.figure)) erreurs.push({ id, raison: 'figure-absente', figure: q.figure });
  }
  return erreurs;
}
