// Leçon d'attendu (#281) par l'API : toucher un attendu du Programme crée sa Leçon (Cadrage réduit à « Tu en sais
// déjà… », Pré-test) ou rouvre celle qui existe, jamais deux, même sur un double toucher ; l'état dans le Programme suit
// l'Objectif « attendu ». Faux claude, dossier temporaire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier;
const JOUR = '2026-11-23T10:00:00.000Z';
const ID = 's1-sciences-10';

// Premier tour d'une Leçon : lesson.json avec l'attendu (lu dans le prompt) comme premier Objectif, et la page du
// Pré-test. Le dernier prompt d'un tour de Leçon est gardé dans `dernier-prompt` ; les tours hors Leçon ne font rien.
// Le tour dure un peu, pour que deux touchers rapprochés arrivent pendant le premier.
const SCRIPT = `
const fs = require('node:fs');
const path = require('node:path');
const prompt = process.argv[2];
if (path.basename(path.dirname(process.cwd())) !== 'lecons') process.exit(0);
fs.writeFileSync(process.argv[3], prompt);
fs.mkdirSync('lessons', { recursive: true });
if (!fs.existsSync('lesson.json')) {
  const texte = /tel qu'écrit dans le référentiel : « (.*) »/.exec(prompt)?.[1] ?? 'inconnu';
  fs.writeFileSync('lesson.json', JSON.stringify({ titre: texte, categorie: 'Sciences', objectifs: [texte] }));
  const quiz = { pretest: true, objectifs: [texte], questions: [{ id: 'p1', type: 'qcm', enonce: 'Devine ?', reponses: ['oui', 'non'], bonne: 0, explication: '', objectifs: [1] }] };
  fs.writeFileSync('lessons/0001-pretest.html', '<script type="application/json" id="cartable-quiz">' + JSON.stringify(quiz) + '</script>');
}
`;

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-programme-'));
  await fs.writeFile(path.join(dossier, 'faux.cjs'), SCRIPT);
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, `#!/bin/sh
sleep 0.3
"${process.execPath}" '${dossier}/faux.cjs' "$2" '${dossier}/dernier-prompt' >/dev/null 2>&1
echo '{"result":"Bonjour !","session_id":"s-1","is_error":false,"total_cost_usd":0.1}'
`, { mode: 0o755 });
  serveur = await lancerServeur({ env: { CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier, ELEVES_DIR: path.join(dossier, 'eleves'), CARTABLE_HORLOGE_INJECTABLE: '1', CARTABLE_PREPARATION: '0' } });
  base = `http://localhost:${serveur.port}`;
});

after(async () => {
  serveur.arreter();
  await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const appel = async (url, method = 'GET', body, maintenant = JOUR) => {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Cartable-Maintenant': maintenant }, body: body && JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
};
const creerEleve = async (pseudo) => (await appel('/api/eleves', 'POST', { pseudo, age: 12, niveau: 'Secondaire 1' })).data.slug;
const leconsSurDisque = async (slug) => fs.readdir(path.join(dossier, 'eleves', slug, 'lecons')).catch(() => []);
const etatDe = async (slug) => (await appel(`/api/eleves/${slug}/programme/Sciences`)).data.themes.flatMap((t) => t.attendus).find((a) => a.id === ID);

test('toucher un attendu : Leçon d’attendu créée avec son Pré-test, puis rouverte, jamais deux ; l’état suit son Objectif', async () => {
  const slug = await creerEleve('Attendu-Api');
  assert.equal((await etatDe(slug)).etat, 'pas-commence');

  const cree = await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID, cadrage: { deja: 'un-peu' } });
  assert.equal(cree.status, 201);
  const { id } = cree.data;
  const etat = JSON.parse(await fs.readFile(path.join(dossier, 'eleves', slug, 'lecons', id, 'etat.json'), 'utf8'));
  assert.deepEqual(etat.attendu, { id: ID, categorie: 'Sciences', niveau: 'Secondaire 1', texte: "Distinguer un mélange d'un corps pur avec un modèle moléculaire et différencier soluté, solvant et solution" });
  assert.equal(etat.mode, 'libre');
  assert.deepEqual(etat.cadrage, { deja: 'un-peu' });
  const prompt = await fs.readFile(path.join(dossier, 'dernier-prompt'), 'utf8');
  assert.match(prompt, /« Distinguer un mélange d'un corps pur/);
  assert.match(prompt, /Mission à écrire dans MISSION\.md : « savoir Distinguer un mélange d'un corps pur/);
  assert.match(prompt, /Pré-test/);
  assert.match(prompt, /Tu en sais déjà… Un peu/);
  assert.doesNotMatch(prompt, /Où as-tu croisé/, 'pas de question du prof');

  const rouverte = await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID });
  assert.deepEqual([rouverte.status, rouverte.data.id], [200, id]);
  assert.deepEqual(await leconsSurDisque(slug), [id]);

  const programme = await etatDe(slug);
  assert.deepEqual([programme.etat, programme.lecon], ['pas-commence', id]);
  const quiz = { score: 100, page: '0002-melanges.html', objectifs: [1], questions: [
    { id: 'q1', enonce: 'Mélange ?', choisie: 'oui', bonne: 'oui', juste: true, bonus: false, objectifs: [1], sur: true },
  ] };
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', quiz)).status, 201);
  assert.equal((await etatDe(slug)).etat, 'atteint');
});

test('double toucher rapide : une seule Leçon d’attendu', async () => {
  const slug = await creerEleve('Double-Toucher');
  const [a, b] = await Promise.all([
    appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID }),
    appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [200, 201]);
  assert.equal(a.data.id, b.data.id);
  assert.equal((await leconsSurDisque(slug)).length, 1);
});

test('Leçon d’attendu archivée : une nouvelle est créée', async () => {
  const slug = await creerEleve('Attendu-Archive');
  const premiere = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID })).data.id;
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${premiere}/archivage`, 'POST')).status, 200);
  const nouvelle = await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID });
  assert.equal(nouvelle.status, 201);
  assert.notEqual(nouvelle.data.id, premiere);
});

test('Leçon d’attendu refusée : question « Pourquoi ? », attendu inconnu ou d’un autre niveau', async () => {
  const slug = await creerEleve('Attendu-Refus');
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID, cadrage: { pourquoi: 'ecole' } })).status, 400);
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: 'inconnu-01' })).status, 400);
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: 'p6-sciences-01' })).status, 400);
  assert.deepEqual(await leconsSurDisque(slug), []);
});

test('un attendu Retenu perd son épingle, dans le Profil aussi ; l’épingler est refusé', async () => {
  const slug = await creerEleve('Attendu-Retenu');
  const epingler = () => appel(`/api/eleves/${slug}/parent/epingles`, 'PUT', { categorie: 'Sciences', id: ID, epingle: true });
  const profil = async () => (await appel(`/api/eleves/${slug}`)).data.epingles;
  const { id } = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID })).data;
  assert.equal((await epingler()).status, 200);
  assert.deepEqual(await profil(), { Sciences: [ID] });
  // Deux quiz réussis sur l'Objectif « attendu », à deux jours d'écart : Retenu.
  const quiz = { score: 100, page: '0002-melanges.html', objectifs: [1] };
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', quiz)).status, 201);
  const plusTard = '2026-11-25T10:00:00.000Z';
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', quiz, plusTard)).status, 201);

  const parent = (await appel(`/api/eleves/${slug}/parent/programme`, 'GET', undefined, plusTard)).data;
  const sciences = parent.matieres.find((m) => m.categorie === 'Sciences');
  assert.equal(sciences.themes.flatMap((t) => t.attendus).find((a) => a.id === ID).etat, 'retenu');
  assert.deepEqual(sciences.choisis, []);
  assert.deepEqual(await profil(), {}, 'retirée du Profil, pas seulement cachée');

  const refus = await epingler();
  assert.equal(refus.status, 409);
  assert.match(refus.data.erreur, /déjà Retenu/);
  assert.deepEqual(await profil(), {});
});

test('l’Élève qui ouvre son Programme retire aussi l’épingle d’un attendu Retenu', async () => {
  const slug = await creerEleve('Attendu-Retenu-Eleve');
  const { id } = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID })).data;
  await appel(`/api/eleves/${slug}/parent/epingles`, 'PUT', { categorie: 'Sciences', id: ID, epingle: true });
  const quiz = { score: 100, page: '0002-melanges.html', objectifs: [1] };
  await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', quiz);
  await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', quiz, '2026-11-25T10:00:00.000Z');
  const p = (await appel(`/api/eleves/${slug}/programme/Sciences`, 'GET', undefined, '2026-11-25T11:00:00.000Z')).data;
  assert.deepEqual(p.choisis, []);
  assert.deepEqual((await appel(`/api/eleves/${slug}`)).data.epingles, {});
});
