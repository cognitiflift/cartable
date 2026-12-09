// Réglages du parent (#327, ADR 0007) par l'API HTTP avec un faux `claude` : un serveur à part, parce que le fichier
// des Réglages est commun à tous les Élèves et persisterait d'un test à l'autre de test/api.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';
import { TACHES } from '../lib/tache.js';

let serveur, base, dossier, eleves;

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-reglages-'));
  eleves = path.join(dossier, 'eleves');
  // Faux `claude` : chaque tour d'une Leçon écrit une page ; les arguments du dernier tour sont notés dans
  // `args-lecon` ou `args-propositions`.
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, `#!/bin/sh
if [ "$(basename "$PWD")" = propositions ]; then
  printf '%s\\n' "$@" > '${dossier}/args-propositions'
  echo '[]' > propositions.json
  echo '{"result":"ok","session_id":"s-prop","is_error":false}'
  exit 0
fi
printf '%s\\n' "$@" > '${dossier}/args-lecon'
mkdir -p lessons
N=$(( $(ls lessons | grep -c '\\.html$') + 1 ))
echo '{"titre":"Les volcans","categorie":"Sciences","objectifs":["Nommer les parties d’un volcan"]}' > lesson.json
echo "<p>Page $N</p>" > lessons/000$N-page.html
echo '{"result":"Page '$N'","session_id":"s-'$N'","is_error":false,"duration_ms":48000,"total_cost_usd":0.21}'
`, { mode: 0o755 });
  serveur = await lancerServeur({ env: { CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier, ELEVES_DIR: eleves, CARTABLE_PREPARATION: '0' } });
  base = `http://localhost:${serveur.port}`;
});

after(async () => {
  serveur.arreter();
  await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const appel = async (url, method = 'GET', body) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => null) };
};
const args = (qui) => fs.readFile(path.join(dossier, `args-${qui}`), 'utf8');
const fichierReglages = () => path.join(eleves, 'reglages.json');
const attendreQue = async (condition) => {
  for (let i = 0; i < 200; i++) {
    if (await condition().catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('Condition jamais remplie');
};

test('GET /api/reglages : les 11 tâches en deux groupes, le conseil, l\'effectif, et les listes permises', async () => {
  await appel('/api/reglages', 'DELETE');
  const { status, data } = await appel('/api/reglages');
  assert.equal(status, 200);
  assert.deepEqual(data.taches.map((t) => t.cle), TACHES);
  assert.deepEqual([...new Set(data.taches.map((t) => t.groupe))], ['attend', 'arriere-plan']);
  const page = data.taches.find((t) => t.cle === 'page');
  assert.equal(page.libelle, 'Page de leçon');
  assert.ok(page.role);
  assert.deepEqual(page.conseille, { modele: 'opus', effort: 'low' });
  assert.deepEqual(page.effectif, { modele: 'opus', effort: 'low' });
  assert.equal(page.change, false);
  assert.deepEqual(data.modeles.map((m) => m.id), ['haiku', 'sonnet', 'opus']);
  assert.deepEqual(data.efforts, ['low', 'medium', 'high']);
});

test('PUT /api/reglages/page (Sonnet, medium) : la page suivante part en Sonnet medium, les autres appels gardent le conseil ; DELETE ramène le conseil', async () => {
  const put = await appel('/api/reglages/page', 'PUT', { modele: 'sonnet', effort: 'medium' });
  assert.equal(put.status, 200);
  assert.equal(put.data.taches.find((t) => t.cle === 'page').change, true);
  assert.deepEqual(JSON.parse(await fs.readFile(fichierReglages(), 'utf8')), { page: { modele: 'sonnet', effort: 'medium' } });
  // Le fichier à côté des Élèves ne casse pas « Qui es-tu ? ».
  const cree = await appel('/api/eleves', 'POST', { pseudo: 'Regl-1', age: 10, niveau: 'Primaire 5' });
  assert.equal(cree.status, 201);
  assert.deepEqual((await appel('/api/eleves')).data.map((e) => e.slug), ['regl-1']);
  await attendreQue(async () => (await args('propositions')).includes('--model'));
  assert.match(await args('propositions'), /--model\nhaiku\n--effort\nlow\n--fallback-model\nsonnet\n/);

  const lecon = (await appel('/api/eleves/regl-1/lecons', 'POST', { sujet: 'les volcans' })).data;
  assert.match(await args('lecon'), /--model\nopus\n--effort\nlow\n--fallback-model\nsonnet\n/); // Pré-test : conseil
  assert.equal((await appel(`/api/eleves/regl-1/lecons/${lecon.id}/messages`, 'POST', { texte: 'Continue' })).status, 200);
  assert.match(await args('lecon'), /--model\nsonnet\n--effort\nmedium\n--fallback-model\nhaiku\n/);

  assert.equal((await appel('/api/reglages', 'DELETE')).status, 200);
  assert.deepEqual(JSON.parse(await fs.readFile(fichierReglages(), 'utf8')), {});
  assert.equal((await appel(`/api/eleves/regl-1/lecons/${lecon.id}/messages`, 'POST', { texte: 'Encore' })).status, 200);
  assert.match(await args('lecon'), /--model\nopus\n--effort\nlow\n--fallback-model\nsonnet\n/);
  assert.ok((await appel('/api/reglages')).data.taches.every((t) => !t.change));
});

test('PUT /api/reglages : valeur invalide → 400 ; valeur égale au conseil → entrée retirée du fichier', async () => {
  for (const [tache, corps] of [['page', { modele: 'gpt', effort: 'low' }], ['page', { modele: 'opus', effort: 'max' }], ['inconnue', { modele: 'opus', effort: 'low' }]]) {
    assert.equal((await appel(`/api/reglages/${tache}`, 'PUT', corps)).status, 400, tache);
  }
  await appel('/api/reglages/carte', 'PUT', { modele: 'sonnet', effort: 'high' });
  await appel('/api/reglages/page', 'PUT', { modele: 'haiku', effort: 'low' });
  assert.equal((await appel('/api/reglages/page', 'PUT', { modele: 'opus', effort: 'low' })).status, 200);
  assert.deepEqual(JSON.parse(await fs.readFile(fichierReglages(), 'utf8')), { carte: { modele: 'sonnet', effort: 'high' } });
  await appel('/api/reglages', 'DELETE');
});

test('Une entrée invalide écrite à la main dans le fichier est ignorée', async () => {
  await fs.writeFile(fichierReglages(), JSON.stringify({ page: { modele: 'gpt', effort: 'low' }, rebond: { modele: 'sonnet', effort: 'high' } }));
  const { data } = await appel('/api/reglages');
  const page = data.taches.find((t) => t.cle === 'page');
  assert.deepEqual(page.effectif, { modele: 'opus', effort: 'low' });
  assert.equal(page.change, false);
  assert.deepEqual(data.taches.find((t) => t.cle === 'rebond').effectif, { modele: 'sonnet', effort: 'high' });
  await appel('/api/reglages', 'DELETE');
});

test('Mesures (#329) : sans tour → null ; un tour du faux claude → durée médiane et Coût moyen de la tâche', async () => {
  const cree = await appel('/api/eleves', 'POST', { pseudo: 'Mesu-1', age: 10, niveau: 'Primaire 5' });
  assert.equal(cree.status, 201);
  const avant = (await appel('/api/reglages')).data.taches;
  assert.equal(avant.find((t) => t.cle === 'point').mesures, null);
  const lecon = await appel('/api/eleves/mesu-1/lecons', 'POST', { sujet: 'Les volcans' });
  assert.equal(lecon.status, 201);
  await attendreQue(async () => (await appel('/api/reglages')).data.taches.find((t) => t.cle === 'premiereSeance').mesures);
  const { mesures } = (await appel('/api/reglages')).data.taches.find((t) => t.cle === 'premiereSeance');
  assert.ok(mesures.tours >= 1);
  assert.equal(mesures.dureeMedianeS, 48);
  assert.equal(mesures.coutMoyenUsd, 0.21);
});

test('Mesures (#329) : seuls les 20 derniers tours comptent, tous Élèves confondus, un tour sans durée hors de la médiane', async () => {
  const tour = (jour, coutUsd, dureeMs) => ({ tache: 'bulletin', coutUsd, entree: 0, sortie: 0, cacheLu: 0, cacheEcrit: 0, dureeMs, modeles: [], date: `2026-01-${String(jour).padStart(2, '0')}T10:00:00.000Z` });
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Mesu-2', age: 10, niveau: 'Primaire 5' })).status, 201);
  // 21 tours répartis entre deux Élèves : le plus ancien (jour 1, 100 $, 999 s) est écarté.
  const lot = [tour(1, 100, 999_000), ...Array.from({ length: 20 }, (_, i) => tour(i + 2, 0.1, i === 0 ? 0 : i % 2 ? 10_000 : 30_000))];
  await fs.writeFile(path.join(eleves, 'mesu-1', 'couts-bulletins.json'), JSON.stringify(lot.filter((_, i) => i % 2)));
  await fs.writeFile(path.join(eleves, 'mesu-2', 'couts-bulletins.json'), JSON.stringify(lot.filter((_, i) => !(i % 2))));
  const { mesures } = (await appel('/api/reglages')).data.taches.find((t) => t.cle === 'bulletin');
  assert.equal(mesures.tours, 20);
  assert.equal(mesures.coutMoyenUsd, 0.1);
  assert.equal(mesures.dureeMedianeS, 10); // 19 durées (le tour sans durée écarté) : 10 de 10 s, 9 de 30 s
});
