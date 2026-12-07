// Tour carte (spec #302, ticket #303) : { style, idee, calques[3..5], ajout, intitules[] }, palette d'illustration.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireCarte, intituleCourt, TAILLE_MAX, TAILLE_MAX_CARTE, JETONS_CARTE, STYLES } from '../lib/carte-svg.js';

const ID = '0001-volcans';
const svg = (interieur) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280">${interieur}</svg>`;
const il = (j) => svg(`<rect width="200" height="280" fill="var(--${j})"/>`);
const calquesIl = (n) => Array.from({ length: n }, () => il('il-ciel'));
const reponse = (o) => JSON.stringify({ style: 'moment', idee: null, calques: calquesIl(3), ajout: null, intitules: [], ...o });

test('la palette d\'illustration, les couleurs de ligne et de Palier passent ; les jetons d\'interface sont refusés', () => {
  for (const j of ['il-or', 'il-nuit-1', 'il-rouge-fr', 'ligne-sciences', 'palier-or']) assert.equal(lireCarte(reponse({ calques: [il(j), il(j), il(j)] }), ID).ok, true, j);
  for (const j of ['nuit', 'sur-nuit', 'encre-noire', 'rouge', 'accent', 'bord']) {
    const r = lireCarte(reponse({ calques: [il(j), il(j), il(j)] }), ID);
    assert.equal(r.ok, false, j);
    assert.match(r.erreurs.join(' | '), /couleur hors jetons/);
  }
  assert.equal(JETONS_CARTE.filter((j) => j.startsWith('il-')).length, 18);
});

test('lireCarte : style, idée, calques du fond vers le héros, ajout, intitulés', () => {
  const calques = calquesIl(5);
  const ajout = il('il-or');
  const r = lireCarte(reponse({ style: 'libre', idee: 'Un phare dans la tempête', calques, ajout, intitules: ['Les cratères', 'Le magma'] }), ID);
  assert.deepEqual(r, { ok: true, style: 'libre', idee: 'Un phare dans la tempête', calques, ajout, intitules: ['Les cratères', 'Le magma'], erreurs: [] });
  assert.deepEqual(STYLES, ['moment', 'papier', 'musee', 'libre']);
});

test('lireCarte : style inconnu, trop ou pas assez de calques, papier à moins de 4, libre sans idée', () => {
  const motif = (o) => { const r = lireCarte(reponse(o), ID); assert.equal(r.ok, false); return r.erreurs.join(' | '); };
  assert.match(motif({ style: 'affiche' }), /style/);
  assert.match(motif({ style: undefined }), /style/);
  assert.match(motif({ calques: calquesIl(6) }), /calques/);
  assert.match(motif({ calques: calquesIl(2) }), /calques/);
  assert.match(motif({ style: 'papier', calques: calquesIl(3) }), /papier/);
  assert.equal(lireCarte(reponse({ style: 'papier', calques: calquesIl(4) }), ID).ok, true);
  assert.match(motif({ style: 'libre', idee: '  ' }), /idée/);
  assert.match(motif({ ajout: '<text/>' }), /ajout/);
});

test('lireCarte : total (ajout compris) borné à 20 000 caractères', () => {
  const gros = svg(`<path d="M0 0 ${'L1 1 '.repeat(1800)}" fill="var(--il-or)"/>`);
  assert.ok(gros.length < TAILLE_MAX);
  assert.equal(TAILLE_MAX_CARTE, 20000);
  assert.equal(lireCarte(reponse({ calques: [gros, gros, il('il-or')], ajout: il('il-or') }), ID).ok, true);
  const r = lireCarte(reponse({ calques: [gros, gros, gros], ajout: gros }), ID);
  assert.equal(r.ok, false);
  assert.match(r.erreurs.join(' | '), /20000/);
});

test('lireCarte : illisible, ou dans un bloc de code', () => {
  assert.equal(lireCarte('pas du json', ID).ok, false);
  assert.equal(lireCarte('```json\n' + reponse({}) + '\n```', ID).ok, true);
});

test('intituleCourt : garde l\'intitulé de l\'agent, sinon coupe le titre de l\'Objectif à 25 caractères', () => {
  assert.equal(intituleCourt('Les volcans', 'Un titre d\'Objectif long'), 'Les volcans');
  assert.equal(intituleCourt(undefined, 'Court'), 'Court');
  assert.equal(intituleCourt('', 'Court'), 'Court');
  assert.equal(intituleCourt('x'.repeat(26), 'Reconnaître les différentes couches du volcan'), 'Reconnaître les différen…');
  assert.equal(intituleCourt(null, 'a'.repeat(25)), 'a'.repeat(25));
});

test('lireCarte avec les titres des Objectifs : un intitulé manquant ou trop long est remplacé par la coupe', () => {
  const titres = ['Court', 'Reconnaître les différentes couches du volcan', 'Un autre titre'];
  const r = lireCarte(reponse({ intitules: ['Mon intitulé', 'y'.repeat(40)] }), ID, titres);
  assert.deepEqual(r.intitules, ['Mon intitulé', 'Reconnaître les différen…', 'Un autre titre']);
});
