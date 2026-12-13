// Bilan proposé par le parent (#354) par l'API : aucune Leçon ni tour à la proposition, une par matière, recommandation de
// rang 3 « Choisi pour toi », création par l'Élève qui la consomme, outrepasse « demain ». Faux claude, dossier temporaire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier;
const JOUR = '2026-11-23T10:00:00.000Z';
const LENDEMAIN = '2026-11-24T10:00:00.000Z';

// Le prompt de chaque tour de Leçon est gardé dans `dernier-prompt` ; « Suite du Bilan » écrit les Objectifs donnés.
const SCRIPT = `
const fs = require('node:fs');
const path = require('node:path');
const prompt = process.argv[2];
if (path.basename(path.dirname(process.cwd())) !== 'lecons') process.exit(0);
fs.writeFileSync(process.argv[3], prompt);
fs.mkdirSync('lessons', { recursive: true });
const suite = prompt.includes("Suite du Bilan") && /"objectifs": (\\[.*?\\])/.exec(prompt);
if (suite) fs.writeFileSync('lesson.json', JSON.stringify({ titre: 'Bilan', categorie: 'Sciences', objectifs: JSON.parse(suite[1]) }));
else if (!fs.existsSync('lessons/0001-bilan.html')) {
  fs.writeFileSync('lesson.json', JSON.stringify({ titre: 'Bilan', categorie: 'Sciences', objectifs: [] }));
  fs.writeFileSync('lessons/0001-bilan.html', '<script type="application/json" id="cartable-quiz">' + JSON.stringify({ objectifs: [], questions: [{ id: 'a1-1', type: 'qcm', enonce: 'Q ?', reponses: ['oui', 'non'], bonne: 0, explication: '' }] }) + '</script>');
}
`;

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-bilan-propose-'));
  await fs.writeFile(path.join(dossier, 'faux.cjs'), SCRIPT);
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, `#!/bin/sh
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
const attendusSciences = async () => JSON.parse(await fs.readFile(path.join(import.meta.dirname, '..', 'attendus', 'secondaire-1', 'sciences.json'), 'utf8')).attendus;
const eleve = async (pseudo) => (await appel('/api/eleves', 'POST', { pseudo, age: 12, niveau: 'Secondaire 1' })).data.slug;
const themeDe = async (slug, theme, maintenant = JOUR) => (await appel(`/api/eleves/${slug}/programme/Sciences`, 'GET', undefined, maintenant)).data.themes.find((t) => t.theme === theme);

// Quiz du Bilan : `rates` = numéros d'attendus faux (a<n>-1), les autres justes.
const faireLeQuiz = async (slug, id, nombre, rates = [], maintenant = JOUR) => {
  const questions = Array.from({ length: nombre }, (_, i) => ({ id: `a${i + 1}-1`, enonce: 'Q ?', choisie: 'oui', bonne: 'oui', juste: !rates.includes(i + 1), bonus: false, objectifs: [], sur: false }));
  const corps = { score: Math.round(100 * (nombre - rates.length) / nombre), page: '0001-bilan.html', objectifs: [], questions };
  await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', corps, maintenant);
  return (await appel(`/api/eleves/${slug}/lecons/${id}/retours`, 'POST', corps, maintenant)).data;
};

const appelFaux = async () => fs.readFile(path.join(dossier, 'dernier-prompt'), 'utf8').catch(() => null);
const proposer = (slug, corps, maintenant) => appel(`/api/eleves/${slug}/parent/bilans-proposes`, 'PUT', { propose: true, ...corps }, maintenant);
const recos = async (slug, maintenant = JOUR) => (await appel(`/api/eleves/${slug}/recommandations`, 'GET', undefined, maintenant)).data.recommandations;
const parentSciences = async (slug) => (await appel(`/api/eleves/${slug}/parent/programme`)).data.matieres.find((m) => m.categorie === 'Sciences');

// La suite du Bilan est passée : le prof a écrit un Objectif, atteint par un quiz de page réussi le même jour.
const suiteEcrite = async (slug, id, maintenant = JOUR) => {
  await fs.writeFile(path.join(dossier, 'eleves', slug, 'lecons', id, 'lesson.json'), JSON.stringify({ titre: 'Bilan', categorie: 'Sciences', objectifs: ['Distinguer un mélange'] }));
  await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', { score: 100, page: '0002-suite.html', objectifs: [1], questions: [] }, maintenant);
};

test('proposer un Bilan : aucune Leçon, aucun tour, une recommandation de rang 3 « Choisi pour toi », pas une épingle', async () => {
  const slug = await eleve('Propose-Base');
  await fs.rm(path.join(dossier, 'dernier-prompt'), { force: true });
  const r = await proposer(slug, { categorie: 'Sciences', perimetre: 'theme', theme: 'Biologie' });
  assert.equal(r.status, 200);
  assert.equal(r.data.proposition.theme, 'Biologie');
  assert.deepEqual((await appel(`/api/eleves/${slug}/lecons`)).data, []);
  assert.equal(await appelFaux(), null, 'aucun appel à claude');
  const [reco] = await recos(slug);
  assert.deepEqual([reco.cible, reco.libelle, reco.raison, reco.action, reco.creation], ['bilan:Sciences|theme|Biologie', 'Faire le point : Biologie', 'Choisi pour toi', 'bilan', { bilan: 'Sciences', theme: 'Biologie' }]);
  assert.deepEqual((await appel(`/api/eleves/${slug}`)).data.epingles, {}, 'pas une épingle');
  // Trois épingles plus une proposition.
  const ids = (await attendusSciences()).slice(0, 3).map((a) => a.id);
  for (const id of ids) assert.equal((await appel(`/api/eleves/${slug}/parent/epingles`, 'PUT', { categorie: 'Sciences', id, epingle: true })).status, 200);
  assert.equal((await parentSciences(slug)).proposition.theme, 'Biologie');
});

test('une deuxième proposition remplace la première ; le retrait la fait disparaître de l’accueil', async () => {
  const slug = await eleve('Propose-Remplace');
  await proposer(slug, { categorie: 'Sciences', perimetre: 'theme', theme: 'Biologie' });
  await proposer(slug, { categorie: 'Sciences', perimetre: 'matiere' });
  assert.deepEqual((await recos(slug)).map((r) => [r.cible, r.libelle]), [['bilan:Sciences|matiere', 'Faire le point en Sciences']]);
  const retrait = await appel(`/api/eleves/${slug}/parent/bilans-proposes`, 'PUT', { categorie: 'Sciences', propose: false });
  assert.equal(retrait.status, 200);
  assert.equal(retrait.data.proposition, null);
  assert.deepEqual(await recos(slug), []);
});

test('proposition refusée : thème inconnu, périmètre invalide, matière sans liste', async () => {
  const slug = await eleve('Propose-Refus');
  assert.equal((await proposer(slug, { categorie: 'Sciences', perimetre: 'theme', theme: 'Astrologie' })).status, 400);
  assert.equal((await proposer(slug, { categorie: 'Sciences', perimetre: 'theme' })).status, 400);
  assert.equal((await proposer(slug, { categorie: 'Sciences', perimetre: 'galaxie' })).status, 400);
  assert.equal((await proposer(slug, { categorie: 'Éducation physique', perimetre: 'matiere' })).status, 400);
  assert.equal((await appel(`/api/eleves/${slug}/parent/bilans-proposes`, 'PUT', { categorie: 'Sciences' })).status, 400);
  assert.equal((await parentSciences(slug)).proposition, null);
});

test('toucher la recommandation crée le Bilan du bon périmètre et consomme la proposition ; faite au premier quiz', async () => {
  const slug = await eleve('Propose-Creation');
  const biologie = (await attendusSciences()).filter((a) => a.theme === 'Biologie');
  await proposer(slug, { categorie: 'Sciences', perimetre: 'theme', theme: 'Biologie' });
  const [reco] = await recos(slug);
  const cree = await appel(`/api/eleves/${slug}/lecons`, 'POST', reco.creation);
  assert.equal(cree.status, 201);
  const lecon = (await appel(`/api/eleves/${slug}/lecons/${cree.data.id}`)).data;
  assert.deepEqual([lecon.bilan.perimetre, lecon.bilan.theme], ['theme', 'Biologie']);
  assert.equal((await parentSciences(slug)).proposition, null, 'consommée');
  assert.equal((await recos(slug)).some((r) => r.faite), false);
  await faireLeQuiz(slug, cree.data.id, biologie.length, [], JOUR);
  const apres = await recos(slug);
  assert.deepEqual(apres.map((r) => [r.cible, r.faite]), [['bilan:Sciences|theme|Biologie', true]]);
});

test('la proposition passe outre « Refaire dès le lendemain », pas un Bilan en cours', async () => {
  const slug = await eleve('Propose-Outrepasse');
  const biologie = (await attendusSciences()).filter((a) => a.theme === 'Biologie');
  const id = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 'Biologie' })).data.id;
  await faireLeQuiz(slug, id, biologie.length, [], JOUR);
  await suiteEcrite(slug, id);
  const corps = { bilan: 'Sciences', theme: 'Biologie' };
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', corps)).status, 409, 'sans proposition : demain');
  await proposer(slug, { categorie: 'Sciences', perimetre: 'theme', theme: 'Biologie' });
  assert.equal((await recos(slug))[0].cible, 'bilan:Sciences|theme|Biologie', 'proposée le jour même du quiz');
  const nouveau = await appel(`/api/eleves/${slug}/lecons`, 'POST', corps);
  assert.equal(nouveau.status, 201);
  assert.notEqual(nouveau.data.id, id);
  // Un Bilan en cours : le 409 « en cours » reste, la proposition aussi.
  await proposer(slug, { categorie: 'Sciences', perimetre: 'theme', theme: 'Biologie' });
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', corps)).status, 409);
  assert.equal((await parentSciences(slug)).proposition.theme, 'Biologie');
});

test('un autre périmètre ne consomme pas la proposition', async () => {
  const slug = await eleve('Propose-Autre');
  await proposer(slug, { categorie: 'Sciences', perimetre: 'theme', theme: 'Biologie' });
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences' })).status, 201);
  assert.equal((await parentSciences(slug)).proposition.theme, 'Biologie');
});
