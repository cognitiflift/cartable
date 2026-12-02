// Questions répétées (ticket #258, spec #252 point 8) : à la réception d'une page, l'appli relève toute question de
// son quiz qui répète une Question déjà dans la Banque de la Leçon, et la signale au prof au tour suivant, une fois,
// sans toucher à la page (comme les schémas, lib/schemas.js, et les longueurs, lib/longueur.js).
// Répétée : même énoncé une fois normalisé (casse, espaces, ponctuation), ou, pour classer, ordre, associer, trous et schema,
// le même ensemble d'éléments. Pas de similarité floue : elle se tromperait sur des questions voisines voulues.
// Le Pré-test n'est pas relevé. Fondement : difficultés désirables (Bjork & Bjork 2011) et traitement approprié au
// transfert (Morris et al. 1977), heuristique tirée d'un cadre (docs/cadres-scientifiques.md).
// Module pur : la lecture de la page et de la Banque est dans lib/store.js.
import { quizDeLaPage } from './banque.js';

const sansPonctuation = (texte) => String(texte ?? '').normalize('NFC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Éléments d'une question validée (ou de son contenu en Banque), par type ; null pour un type sans ensemble.
function elementsDe(q) {
  switch (q.type) {
    case 'classer': return (q.categories ?? []).flatMap((c) => c.elements ?? []);
    case 'ordre': return q.elements ?? [];
    case 'associer': return (q.paires ?? []).flat();
    case 'trous': return [...(q.trous ?? []), ...(q.intrus ?? [])];
    case 'schema': return [...(q.textes ?? []), ...(q.intrus ?? [])];
    default: return null;
  }
}

const cleElements = (q) => {
  const elements = elementsDe(q);
  return elements?.length ? `${q.type}|${[...new Set(elements.map(sansPonctuation))].sort().join('|')}` : null;
};

// Questions du quiz de `html` (page `page`) qui répètent une Question de `banque` (lib/banque.js) :
// [{ id, origine: { page, id, enonce } }], dans l'ordre du quiz. La même question de la même page (page réécrite)
// n'est pas une répétition.
export function questionsRepetees(html, banque = {}, page = null) {
  const quiz = quizDeLaPage(html);
  if (!quiz || quiz.pretest) return [];
  const existantes = Object.values(banque).filter((b) => b?.contenu);
  const releves = [];
  for (const q of quiz.questions) {
    const enonce = sansPonctuation(q.enonce);
    const elements = cleElements(q);
    const origine = existantes.find((b) => !(b.page === page && b.id === q.id)
      && ((enonce && sansPonctuation(b.contenu.enonce) === enonce) || (elements && cleElements(b.contenu) === elements)));
    if (origine) releves.push({ id: q.id, origine: { page: origine.page, id: origine.id, enonce: origine.contenu.enonce } });
  }
  return releves;
}
