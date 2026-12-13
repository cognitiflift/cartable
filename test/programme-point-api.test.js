// « Faire le point » depuis le Programme (#352) par l'API : Bilan de matière pour toute matière qui a une liste d'attendus,
// état du bouton dans la réponse du Programme, refus (409) tant que le Bilan est en cours ou avant le lendemain de son
// quiz, 400 sans liste, un seul Bilan pour deux demandes rapprochées. Faux claude, dossier temporaire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier;
const JOUR = '2026-11-23T10:00:00.000Z';
const LENDEMAIN = '2026-11-24T10:00:00.000Z';

// Premier tour : une page avec le quiz des attendus a1 et a2 ; le tour dure un peu, pour que deux demandes rapprochées
// arrivent pendant le premier. Les tours hors Leçon ne font rien.
const SCRIPT = `
const fs = require('node:fs');
const path = require('node:path');
const prompt = process.argv[2];
if (path.basename(path.dirname(process.cwd())) !== 'lecons') process.exit(0);
fs.writeFileSync(process.argv[3], prompt);
fs.mkdirSync('lessons', { recursive: true });
if (!fs.existsSync('lessons/0001-bilan.html')) {
  fs.writeFileSync('lesson.json', JSON.stringify({ titre: 'Bilan', categorie: 'Sciences', objectifs: [] }));
  const quiz = { objectifs: [], questions: [
    { id: 'a1', type: 'qcm', enonce: 'Attendu 1 ?', reponses: ['oui', 'non'], bonne: 0, explication: '' },
    { id: 'a2', type: 'qcm', enonce: 'Attendu 2 ?', reponses: ['oui', 'non'], bonne: 0, explication: '' },
  ] };
  fs.writeFileSync('lessons/0001-bilan.html', '<script type="application/json" id="cartable-quiz">' + JSON.stringify(quiz) + '</script>');
}
`;

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-point-'));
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
const creerEleve = async (pseudo, niveau = 'Secondaire 1') => (await appel('/api/eleves', 'POST', { pseudo, age: 12, niveau })).data.slug;
const point = async (slug, maintenant) => (await appel(`/api/eleves/${slug}/programme/Sciences`, 'GET', undefined, maintenant)).data.point;
const leconsSurDisque = async (slug) => fs.readdir(path.join(dossier, 'eleves', slug, 'lecons')).catch(() => []);

// Quiz du Bilan fait à `maintenant` : a1 raté, a2 juste.
const faireLeQuiz = async (slug, id, maintenant) => {
  const corps = { score: 50, page: '0001-bilan.html', objectifs: [], questions: [
    { id: 'a1', enonce: 'Attendu 1 ?', choisie: 'non', bonne: 'oui', juste: false, bonus: false, objectifs: [], sur: false },
    { id: 'a2', enonce: 'Attendu 2 ?', choisie: 'oui', bonne: 'oui', juste: true, bonus: false, objectifs: [], sur: false },
  ] };
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', corps, maintenant)).status, 201);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/retours`, 'POST', corps, maintenant)).status, 200);
};

test('Faire le point : matière non soutenue, « faire » puis « continuer », refus le jour du quiz, « refaire » le lendemain avec l’ancienne Leçon intacte', async () => {
  const slug = await creerEleve('Point-Api');
  assert.deepEqual(await point(slug), { etat: 'faire', lecon: null });

  const cree = await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences' });
  assert.equal(cree.status, 201);
  const id = cree.data.id;
  const etat = JSON.parse(await fs.readFile(path.join(dossier, 'eleves', slug, 'lecons', id, 'etat.json'), 'utf8'));
  assert.equal(etat.bilan.categorie, 'Sciences');
  assert.equal(etat.bilan.perimetre, 'matiere');
  assert.ok(etat.bilan.attendus.length > 0);
  assert.match(await fs.readFile(path.join(dossier, 'dernier-prompt'), 'utf8'), /Bilan de Sciences/);
  assert.deepEqual(await point(slug), { etat: 'continuer', lecon: id });
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences' })).status, 409, 'quiz pas fait : refusé');

  await faireLeQuiz(slug, id, JOUR);
  const fichier = path.join(dossier, 'eleves', slug, 'lecons', id, 'lesson.json'); // le prof y écrit les Objectifs après le quiz
  await fs.writeFile(fichier, JSON.stringify({ titre: 'Bilan', categorie: 'Sciences', objectifs: ['Distinguer un mélange'] }));
  assert.deepEqual(await point(slug), { etat: 'continuer', lecon: id }, 'quiz fait mais Objectifs pas atteints : en cours');
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences' })).status, 409);

  // Plus d'Objectif à atteindre le même jour : plus en cours, mais pas avant demain.
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', { score: 100, page: '0002-suite.html', objectifs: [1], questions: [] })).status, 201);
  assert.deepEqual(await point(slug), { etat: 'rien', lecon: null });
  const trop = await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences' });
  assert.equal(trop.status, 409);
  assert.doesNotMatch(trop.data.error ?? '', /bilan/i);

  assert.deepEqual(await point(slug, LENDEMAIN), { etat: 'refaire', lecon: null });
  const nouvelle = await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences' }, LENDEMAIN);
  assert.equal(nouvelle.status, 201);
  assert.notEqual(nouvelle.data.id, id);
  const ids = (await appel(`/api/eleves/${slug}/lecons`, 'GET', undefined, LENDEMAIN)).data.map((l) => l.id);
  assert.ok(ids.includes(id) && ids.includes(nouvelle.data.id), 'l’ancienne Leçon reste');
  assert.deepEqual(await point(slug, LENDEMAIN), { etat: 'continuer', lecon: nouvelle.data.id });
});

test('Faire le point : un double toucher ne crée qu’une Leçon, la même pour les deux', async () => {
  const slug = await creerEleve('Point-Double');
  const [a, b] = await Promise.all([1, 2].map(() => appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences' })));
  assert.deepEqual([a.status, b.status].sort(), [200, 201]);
  assert.equal(a.data.id, b.data.id);
  assert.equal((await leconsSurDisque(slug)).length, 1);
});

test('Faire le point : une matière sans liste d’attendus au niveau de l’Élève est refusée (400)', async () => {
  const slug = await creerEleve('Point-Sans-Liste', 'Autre');
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences' })).status, 400);
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Inconnue' })).status, 400);
  assert.deepEqual(await leconsSurDisque(slug), []);
});

test('Faire le point : le Bilan de l’accueil d’une Matière à soutenir est celui du Programme', async () => {
  const slug = await creerEleve('Point-Accueil');
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Sciences', soutenir: true });
  const id = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences' })).data.id;
  assert.deepEqual(await point(slug), { etat: 'continuer', lecon: id });
});
