import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerTachesDeFond } from '../lib/taches-de-fond.js';

const silencieux = () => {};

test('Un tour réussi compte son Coût et rend la réponse', async () => {
  const couts = [];
  const taches = creerTachesDeFond({ lancer: async () => ({ reponse: 'ok', cout: { coutUsd: 0.5 } }), journal: silencieux });
  const r = await taches.tour({ tache: 'bulletin', coutVers: async (c) => couts.push(c) });
  assert.equal(r.reponse, 'ok');
  assert.deepEqual(couts, [{ coutUsd: 0.5 }]);
});

test('Un tour raté compte quand même son Coût, puis rend son erreur', async () => {
  const couts = [];
  const lancer = async () => { const e = new Error('limite'); e.cout = { coutUsd: 0.25 }; throw e; };
  const taches = creerTachesDeFond({ lancer, journal: silencieux });
  await assert.rejects(taches.tour({ tache: 'variantes', coutVers: async (c) => couts.push(c) }), /limite/);
  assert.deepEqual(couts, [{ coutUsd: 0.25 }]);
});

test("Une tâche par Type et par Élève : un second départ est refusé tant qu'elle travaille, accepté ensuite", async () => {
  const taches = creerTachesDeFond({ lancer: async () => ({}), journal: silencieux });
  let finir;
  const fini = new Promise((r) => { finir = r; });
  const termine = new Promise((r) => {
    assert.equal(taches.demarrer('bulletin', 'milo', () => fini, { fin: r }), true);
  });
  assert.equal(taches.travaille('bulletin', 'milo'), true);
  assert.equal(taches.demarrer('bulletin', 'milo', async () => {}), false);
  assert.equal(taches.travaille('bulletin', 'lea'), false);
  assert.equal(taches.travaille('point', 'milo'), false);
  finir();
  await termine;
  assert.equal(taches.travaille('bulletin', 'milo'), false);
});

test('Une tâche qui échoue est journalisée et libère son Élève', async () => {
  const erreurs = [];
  const taches = creerTachesDeFond({ lancer: async () => ({}), journal: (m) => erreurs.push(m) });
  await new Promise((fin) => taches.demarrer('point', 'milo', async () => { throw new Error('illisible'); }, { libelle: 'Journal de milo', fin }));
  assert.deepEqual(erreurs, ['Journal de milo : illisible']);
  assert.equal(taches.travaille('point', 'milo'), false);
});

test("Une tâche garde une valeur que l'appli lit pendant qu'elle travaille", async () => {
  const taches = creerTachesDeFond({ lancer: async () => ({}), journal: silencieux });
  let finir;
  const fin = new Promise((r) => { taches.demarrer('propositions', 'milo', () => new Promise((f) => { finir = f; }), { valeur: ['ancienne'], fin: r }); });
  assert.deepEqual(taches.valeur('propositions', 'milo'), ['ancienne']);
  finir();
  await fin;
  assert.equal(taches.valeur('propositions', 'milo'), undefined);
});
