// Kit v1 — rendu d'un schéma à trous (spec #287, lot A) : la copie de la figure, dont les textes marqués sont remplacés
// par un numéro d'emplacement, puis la liste des emplacements et la banque d'étiquettes mélangée. L'Élève touche une
// étiquette puis un emplacement (dans la liste ou sur le schéma) : sans glisser, sans clavier requis. Toucher un
// emplacement rempli rend son étiquette à la banque ; toucher un autre emplacement avec une étiquette choisie la
// remplace. « Valider » quand tous les emplacements sont remplis. Le masquage ne touche que la copie, jamais la page.
import { el } from '../dom.js';
import { melanger, reponseAttendue } from '../quiz-logique.js';
import { etiquettesDe } from '../types/schema.js';
import { trousDeFigure } from '../figure.js';
import { validation } from './commun.js';

// ①, ②… ⑥ : le numéro de l'emplacement, dans le schéma et sur son bouton.
const numero = (i) => String.fromCodePoint(0x2460 + i);

export function rendreSchema(q, { quandPrete, figure = null }) {
  const mots = etiquettesDe(q);
  let places = q.trous.map(() => null); // index de l'étiquette (dans `mots`) placée dans chaque emplacement
  let choisie = null; // étiquette touchée, en attente d'un emplacement
  const valider = validation({ quandPrete, reponse: () => (places.includes(null) ? null : [...places]), rafraichir });
  if (figure) figure.hidden = false;
  const dessin = figure ? trousDeFigure(figure) : {};
  const emplacementsDuDessin = q.trous.map((id) => dessin[id] ?? null);

  const toucherEmplacement = (i) => {
    if (valider.fige) return;
    places[i] = choisie; // null : l'étiquette placée retourne à la banque
    choisie = null;
    rafraichir();
  };
  const boutonsEmplacements = q.trous.map((_, i) => {
    const bouton = el('button', { type: 'button', className: 'kit-trou' });
    bouton.addEventListener('click', () => toucherEmplacement(i));
    return bouton;
  });
  emplacementsDuDessin.forEach((s, i) => {
    if (!s) return;
    s.marque.classList.add('kit-schema-vide');
    s.marque.addEventListener('click', () => toucherEmplacement(i));
  });
  const boutonsMots = melanger(mots.length).map((j) => {
    const bouton = el('button', { type: 'button', className: 'kit-quiz-reponse kit-mot' }, mots[j]);
    bouton.addEventListener('click', () => {
      if (valider.fige || places.includes(j)) return;
      choisie = choisie === j ? null : j;
      rafraichir();
    });
    bouton.dataset.index = j;
    return bouton;
  });

  function rafraichir() {
    q.trous.forEach((_, i) => {
      const mot = places[i] === null ? null : mots[places[i]];
      boutonsEmplacements[i].textContent = `${numero(i)} ${mot ?? '…'}`;
      boutonsEmplacements[i].setAttribute('aria-label', `Emplacement ${i + 1} : ${mot ?? 'vide'}`);
      boutonsEmplacements[i].disabled = valider.fige;
      if (emplacementsDuDessin[i]?.cible) emplacementsDuDessin[i].cible.textContent = mot ?? numero(i);
      emplacementsDuDessin[i]?.marque.classList.toggle('kit-schema-place', mot !== null);
    });
    for (const b of boutonsMots) {
      const j = Number(b.dataset.index);
      b.disabled = valider.fige || places.includes(j);
      b.classList.toggle('kit-choisie', choisie === j);
    }
    valider.actualiser();
  }
  rafraichir();

  return {
    zone: el('div', { className: 'kit-quiz-reponses' },
      figure ? el('div', { className: 'kit-revoir' }, figure) : null,
      el('div', { className: 'kit-schema-emplacements' }, ...boutonsEmplacements),
      el('div', { className: 'kit-trous-banque' }, ...boutonsMots),
      valider.bouton),
    // La figure est dans la zone : question.js ne la remontre pas derrière « Revoir ».
    figureIntegree: true,
    figer: valider.figer,
    montrerCorrection: ({ detail }) => {
      // Sans réponse (« Je ne sais pas ») : les bons textes en place.
      if (!detail) {
        places = reponseAttendue(q);
        rafraichir();
      }
      q.trous.forEach((_, i) => {
        const classe = mots[places[i]] === q.textes[i] ? 'kit-bonne' : 'kit-fausse';
        boutonsEmplacements[i].classList.add(classe);
        emplacementsDuDessin[i]?.marque.classList.add(classe);
      });
    },
  };
}
