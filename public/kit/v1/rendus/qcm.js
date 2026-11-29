// Kit v1 — rendu d'un QCM : les réponses dans un ordre mélangé ; toucher une réponse la choisit. Tant que la Confiance
// n'est pas donnée, toucher une autre réponse remplace le choix (un toucher par erreur se rattrape).
import { el } from '../dom.js';
import { melanger } from '../quiz-logique.js';

export function rendreQcm(q, { quandPrete }) {
  let choisi = null;
  const annulerChoix = () => {
    choisi?.classList.remove('kit-choisie');
    choisi?.setAttribute('aria-pressed', 'false');
    choisi = null;
  };
  const boutons = melanger(q.reponses.length).map((i) => {
    const bouton = el('button', { type: 'button', className: 'kit-quiz-reponse' }, q.reponses[i]);
    bouton.dataset.index = i;
    bouton.setAttribute('aria-pressed', 'false');
    bouton.addEventListener('click', () => {
      if (choisi === bouton) return;
      annulerChoix();
      choisi = bouton;
      bouton.classList.add('kit-choisie');
      bouton.setAttribute('aria-pressed', 'true');
      quandPrete(i);
    });
    return bouton;
  });
  return {
    zone: el('div', { className: 'kit-quiz-reponses' }, ...boutons),
    figer: () => boutons.forEach((b) => { b.disabled = true; }),
    annulerChoix,
    montrerCorrection: ({ juste }) => {
      for (const b of boutons) if (Number(b.dataset.index) === q.bonne) b.classList.add('kit-bonne');
      if (!juste) choisi?.classList.add('kit-fausse');
    },
  };
}
