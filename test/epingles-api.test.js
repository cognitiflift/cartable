// Épingles du parent (#284) par l'API : « Choisi pour toi » dans le Programme de l'Élève, trois au plus par matière, et
// la rubrique Programme de la Vue parent. Vraies listes d'attendus (attendus/), dossier temporaire, aucun agent appelé.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier, slug;

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-epingles-'));
  serveur = await lancerServeur({ env: { CLAUDE_BIN: '/usr/bin/true', TEACH_SKILL_DIR: dossier, ELEVES_DIR: path.join(dossier, 'eleves'), CARTABLE_PREPARATION: '0' } });
  base = `http://localhost:${serveur.port}`;
  slug = (await appel('/api/eleves', 'POST', { pseudo: 'Epingles', age: 12, niveau: 'Secondaire 1' })).data.slug;
});

after(async () => {
  serveur.arreter();
  await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const appel = async (url, method = 'GET', body) => {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
};
const epingler = (categorie, id, epingle = true) => appel(`/api/eleves/${slug}/parent/epingles`, 'PUT', { categorie, id, epingle });

test('épingler un attendu : il ouvre « Choisi pour toi » ; une 4e épingle est refusée avec un message clair ; retirer libère la place', async () => {
  const r = await epingler('Sciences', 's1-sciences-14');
  assert.equal(r.status, 200);
  assert.equal(r.data.categorie, 'Sciences');
  assert.deepEqual(r.data.choisis.map((a) => a.id), ['s1-sciences-14']);
  const p = (await appel(`/api/eleves/${slug}/programme/Sciences`)).data;
  assert.equal(p.choisis[0].id, 's1-sciences-14');
  assert.equal(p.themes.flatMap((t) => t.attendus).find((a) => a.id === 's1-sciences-14').epingle, true);

  await epingler('Sciences', 's1-sciences-10');
  await epingler('Sciences', 's1-sciences-01');
  const refus = await epingler('Sciences', 's1-sciences-02');
  assert.equal(refus.status, 409);
  assert.match(refus.data.erreur, /Trois attendus au plus par matière : retire d’abord une épingle\./);

  assert.deepEqual((await epingler('Sciences', 's1-sciences-10', false)).data.choisis.map((a) => a.id), ['s1-sciences-14', 's1-sciences-01']);
  assert.deepEqual((await epingler('Sciences', 's1-sciences-02')).data.choisis.map((a) => a.id), ['s1-sciences-14', 's1-sciences-01', 's1-sciences-02']);
  assert.deepEqual((await appel(`/api/eleves/${slug}`)).data.epingles, { Sciences: ['s1-sciences-14', 's1-sciences-01', 's1-sciences-02'] });
});

test('épingle refusée : attendu d’une autre Catégorie, inconnu, d’un autre niveau, ou choix qui n’est pas oui ou non', async () => {
  assert.equal((await epingler('Mathématiques', 's1-sciences-14')).status, 400);
  assert.equal((await epingler('Sciences', 's1-sciences-99')).status, 400);
  assert.equal((await epingler('Sciences', 'p6-sciences-01')).status, 400);
  assert.equal((await epingler('Sciences', 's1-sciences-14', 'oui')).status, 400);
});

test('rubrique Programme de la Vue parent : toutes les matières de la liste, chacune avec son résumé et ses attendus par thème', async () => {
  const { status, data } = await appel(`/api/eleves/${slug}/parent/programme`);
  assert.equal(status, 200);
  assert.equal(data.matieres.length, 10);
  const sciences = data.matieres.find((m) => m.categorie === 'Sciences');
  assert.equal(sciences.resume.total, sciences.themes.flatMap((t) => t.attendus).length);
  assert.ok(sciences.themes.length > 1);
  assert.ok(data.matieres.every((m) => m.resume && m.themes.length));
});
