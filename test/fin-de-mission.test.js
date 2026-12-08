import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consigneRebond, choixElargir, missionAElargir, estLeconScolaire, estAuBoutDeSaMission } from '../lib/agent.js';
import { preparationUtilisable } from '../lib/preparation.js';

// Leçon scolaire (#310) : fin de mission sans élargissement.
const ORIGINES_SCOLAIRES = {
  révision: { mode: 'revision' },
  Point: { mode: 'libre', point: { categorie: 'Mathématiques', notion: 'Fractions' } },
  attendu: { mode: 'libre', attendu: { id: 'a1', categorie: 'Mathématiques', niveau: '6e', texte: 'x' } },
  Bilan: { mode: 'libre', bilan: { categorie: 'Mathématiques', niveau: '6e', attendus: [], repli: false } },
  "Bilan d'épreuve": { mode: 'libre', bilan: { categorie: 'Mathématiques', niveau: '6e', attendus: [], repli: false, epreuve: {} } },
};
const atteinte = { objectifs: [{ texte: 'a', atteint: true }], scores: [{ score: 90, page: 'p' }] };

test('Leçon scolaire : vraie pour les cinq origines, fausse pour une Leçon libre, même avec « contrôle » au Cadrage', () => {
  for (const [nom, l] of Object.entries(ORIGINES_SCOLAIRES)) assert.equal(estLeconScolaire(l), true, nom);
  assert.equal(estLeconScolaire({ mode: 'libre', cadrage: { pourquoi: 'controle' } }), false);
  assert.equal(estLeconScolaire({ mode: 'libre' }), false);
  assert.equal(estLeconScolaire(), false);
});

test('mission à élargir : fausse pour toute Leçon scolaire, vraie pour une Leçon libre', () => {
  for (const [nom, l] of Object.entries(ORIGINES_SCOLAIRES)) assert.equal(missionAElargir({ ...l, ...atteinte }), false, nom);
  assert.equal(missionAElargir({ mode: 'libre', cadrage: { pourquoi: 'controle' }, ...atteinte }), true);
});

test("fin de mission : Réponses imposées « J'ai fini » seul, précédé de « Refaire un quiz » si un contrôle est à venir", () => {
  for (const [nom, l] of Object.entries(ORIGINES_SCOLAIRES)) {
    if (nom === 'révision') { assert.equal(estAuBoutDeSaMission({ ...l, ...atteinte }), false); continue; }
    const lecon = { ...l, ...atteinte };
    assert.equal(estAuBoutDeSaMission(lecon), true, nom);
    assert.deepEqual(choixElargir(lecon, ['Une piste']), ["J'ai fini pour aujourd'hui"], nom);
    assert.deepEqual(choixElargir({ ...lecon, joursAvantControle: 3 }), ['Refaire un quiz', "J'ai fini pour aujourd'hui"], nom);
    assert.deepEqual(choixElargir({ ...lecon, joursAvantControle: 0 }), ['Refaire un quiz', "J'ai fini pour aujourd'hui"], nom);
    assert.equal(estAuBoutDeSaMission({ ...lecon, scores: [{ score: 50, page: 'p' }] }), false, nom);
    assert.equal(estAuBoutDeSaMission({ ...lecon, objectifs: [{ texte: 'a', atteint: false }] }), false, nom);
  }
  assert.equal(estAuBoutDeSaMission({ mode: 'libre', ...atteinte }), false);
});

test('consigne de fin de mission : félicite, Révisions du jour, ni page ni piste ; la suite annoncée reste dans les Objectifs', () => {
  const c = consigneRebond('suivante', { ...ORIGINES_SCOLAIRES.Point, ...atteinte, ensuite: 'Autre chose' });
  assert.match(c, /Révisions du jour/);
  assert.match(c, /Ne crée ni page ni piste/);
  assert.doesNotMatch(c, /3 pistes au plus/);
  const enCours = consigneRebond('suivante', { ...ORIGINES_SCOLAIRES.attendu, objectifs: [{ texte: 'a', atteint: true }, { texte: 'b', atteint: false }], scores: [{ score: 90, page: 'p' }], ensuite: 'B' });
  assert.match(enCours, /Objectif pas encore atteint/);
  assert.doesNotMatch(consigneRebond('suivante', { mode: 'libre', ensuite: 'B' }), /Leçon scolaire/);
});

test('une page préparée ne sert pas en fin de mission scolaire', () => {
  const lecon = { ...ORIGINES_SCOLAIRES.Point, ...atteinte };
  assert.equal(preparationUtilisable({ action: 'suivante', page: 'p', reussi: true }, 'suivante', lecon), false);
});

test('la règle de la suite annoncée vaut à chaque tour qui peut écrire « ensuite » d\'une Leçon scolaire, pas en Leçon libre', async () => {
  const { REGLE_SUITE_SCOLAIRE } = await import('../lib/agent.js');
  const { consigneDepartPoint } = await import('../lib/point-semaine.js');
  const { consignesAttendu } = await import('../lib/programme.js');
  const { consignesBilan } = await import('../lib/bilan.js');
  assert.ok(consigneDepartPoint({ categorie: 'Mathématiques', notion: 'Fractions', niveau: '6e', diagnostic: 'd' }).includes(REGLE_SUITE_SCOLAIRE));
  assert.ok(consignesAttendu({ attendu: ORIGINES_SCOLAIRES.attendu.attendu }).includes(REGLE_SUITE_SCOLAIRE));
  assert.ok(consignesBilan({ categorie: 'Mathématiques', niveau: '6e', attendus: [], repli: false }).includes(REGLE_SUITE_SCOLAIRE));
  const enCours = { objectifs: [{ texte: 'a', atteint: false }], scores: [] };
  for (const action of ['commencer', 'revoir', 'defi', 'suivante']) {
    assert.ok(consigneRebond(action, { ...ORIGINES_SCOLAIRES.Point, ...enCours }).includes(REGLE_SUITE_SCOLAIRE), action);
    assert.ok(!consigneRebond(action, { mode: 'libre', ...enCours }).includes(REGLE_SUITE_SCOLAIRE), action);
  }
});

test('aUnControleAVenir : un nombre de jours entier, aujourd\'hui compris', async () => {
  const { aUnControleAVenir } = await import('../lib/objectifs.js');
  assert.equal(aUnControleAVenir({ joursAvantControle: 0 }), true);
  assert.equal(aUnControleAVenir({ joursAvantControle: 5 }), true);
  assert.equal(aUnControleAVenir({ joursAvantControle: -1 }), false);
  assert.equal(aUnControleAVenir({ joursAvantControle: null }), false);
  assert.equal(aUnControleAVenir({}), false);
});

test('Leçon scolaire au bout de sa mission : le prédicat est unique (objectifs et dernier quiz)', async () => {
  const { estAuBoutDeSaMission } = await import('../lib/objectifs.js');
  assert.equal(estAuBoutDeSaMission({ ...ORIGINES_SCOLAIRES.Point, ...atteinte }), true);
  assert.equal(estAuBoutDeSaMission({ mode: 'libre', ...atteinte }), false);
});

test('suite annoncée : plus de suite dès que tous les Objectifs d’une Leçon scolaire sont atteints, quiz réussi ou non (#310)', async () => {
  const { objectifsScolairesAtteints } = await import('../lib/objectifs.js');
  const point = { mode: 'libre', point: { categorie: 'Mathématiques', notion: 'Fractions' } };
  assert.equal(objectifsScolairesAtteints({ ...point, objectifs: [{ atteint: true }], messages: [] }), true);
  assert.equal(objectifsScolairesAtteints({ ...point, objectifs: [{ atteint: true }, { atteint: false }] }), false);
  assert.equal(objectifsScolairesAtteints({ mode: 'libre', objectifs: [{ atteint: true }] }), false);
});
