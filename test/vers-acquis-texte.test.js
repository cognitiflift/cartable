import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VERS_ACQUIS, REJOUER } from '../public/vers-acquis-texte.js';

const regle = `${VERS_ACQUIS.regle.avant} ● ${VERS_ACQUIS.regle.apres}`;
const etapes = [VERS_ACQUIS.etapes.quiz, VERS_ACQUIS.etapes.rejouer(3), VERS_ACQUIS.etapes.demain, VERS_ACQUIS.etapes.bientot];

test('Vers Acquis : la règle dit des jours différents, avec du temps entre, et ce qui allume Acquis ; ni décompte ni pourcentage', () => {
  assert.match(regle, /des jours différents, avec du temps entre les deux/);
  assert.match(regle, /toutes les stations sont pleines, Acquis s’allume/);
  assert.doesNotMatch([regle, ...etapes].join(' '), /\d+ (Objectif|station)|%/i);
});

test('Vers Acquis : chaque étape dit quoi faire maintenant, au singulier comme au pluriel, sans parler de « révisions » à faire', () => {
  assert.equal(VERS_ACQUIS.etapes.rejouer(1), 'Tu peux déjà rejouer 1 question de cette leçon pour te rapprocher d’Acquis.');
  assert.match(VERS_ACQUIS.etapes.rejouer(3), /rejouer 3 questions/);
  assert.match(VERS_ACQUIS.etapes.demain, /Reviens demain/);
  assert.doesNotMatch(VERS_ACQUIS.etapes.bientot, /demain/); // rien ne garantit demain
  assert.match(VERS_ACQUIS.etapes.quiz, /réussis le quiz/);
  assert.doesNotMatch(VERS_ACQUIS.etapes.rejouer(3), /révis/i);
});

test('Rejouer : le bouton ne répète pas le nombre ; l\'entrée du menu dit pourquoi elle attend, selon l\'étape', () => {
  assert.doesNotMatch(REJOUER.bouton, /\d/);
  assert.equal(REJOUER.attente.quiz, 'D’abord, réussis le quiz');
  assert.match(REJOUER.attente.demain, /demain/);
  assert.doesNotMatch(REJOUER.attente.bientot, /demain/);
});

test('Ponctuation : une espace insécable avant « : », « ? » et « ! », jamais une espace simple', () => {
  const tout = [regle, ...etapes, VERS_ACQUIS.terminus, REJOUER.titre('Doué'), REJOUER.fin, REJOUER.acquise].join(' ');
  assert.doesNotMatch(tout, / [:?!]/);
});
