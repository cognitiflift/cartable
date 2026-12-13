// Bilan de thème (#353) par l'API : attendus du thème seulement, ratés devenus Objectifs, sans raté Objectifs à confirmer,
// « Continuer » et « Refaire le point » par thème, indépendants du Bilan de matière. Faux claude, dossier temporaire.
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
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-bilan-theme-'));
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

// La suite du Bilan est passée : le prof a écrit un Objectif, atteint par un quiz de page réussi le même jour.
const suiteEcrite = async (slug, id, maintenant = JOUR) => {
  await fs.writeFile(path.join(dossier, 'eleves', slug, 'lecons', id, 'lesson.json'), JSON.stringify({ titre: 'Bilan', categorie: 'Sciences', objectifs: ['Distinguer un mélange'] }));
  await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', { score: 100, page: '0002-suite.html', objectifs: [1], questions: [] }, maintenant);
};

test('Bilan de thème : seulement les attendus du thème, sans prérequis ni bulletin, 3 questions par attendu ; indépendant du Bilan de matière', async () => {
  const slug = await eleve('Theme-Api');
  const biologie = (await attendusSciences()).filter((a) => a.theme === 'Biologie');
  const cree = await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 'Biologie' });
  assert.equal(cree.status, 201);
  const lecon = (await appel(`/api/eleves/${slug}/lecons/${cree.data.id}`)).data;
  assert.equal(lecon.sujet, 'Bilan de Sciences : Biologie');
  assert.deepEqual([lecon.bilan.perimetre, lecon.bilan.theme], ['theme', 'Biologie']);
  assert.deepEqual(lecon.bilan.attendus.map((a) => a.texte), biologie.map((a) => a.texte));
  assert.ok(lecon.bilan.attendus.every((a) => !a.prerequis));
  const prompt = await fs.readFile(path.join(dossier, 'dernier-prompt'), 'utf8');
  assert.match(prompt, /Bilan de Sciences : Biologie/);
  assert.ok(biologie.every((a) => prompt.includes(a.texte)));
  assert.ok((await attendusSciences()).filter((a) => a.theme !== 'Biologie').every((a) => !prompt.includes(a.texte)), 'aucun attendu des autres thèmes');
  assert.doesNotMatch(prompt, /prérequis|bulletin/);
  assert.match(prompt, /3 questions par attendu/);

  // En cours : pas de 2e Bilan du même thème, mais un autre thème et la matière restent possibles.
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 'Biologie' })).status, 409);
  assert.equal((await themeDe(slug, 'Biologie')).point.etat, 'continuer');
  assert.equal((await themeDe(slug, 'Biologie')).point.lecon, cree.data.id);
  assert.equal((await themeDe(slug, 'Chimie')).point.etat, 'faire');
  assert.equal((await appel(`/api/eleves/${slug}/programme/Sciences`)).data.point.etat, 'faire', 'le Bilan de thème ne change pas le bouton de la matière');
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 'Chimie' })).status, 201);
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences' })).status, 201);
});

test('Bilan de thème : les attendus ratés deviennent les Objectifs ; « Refaire le point » dès le lendemain', async () => {
  const slug = await eleve('Theme-Rates');
  const biologie = (await attendusSciences()).filter((a) => a.theme === 'Biologie');
  const id = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 'Biologie' })).data.id;
  const retour = await faireLeQuiz(slug, id, biologie.length, [2, 4]);
  assert.deepEqual(retour.bilan.rates, [2, 4]);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/rebonds`, 'POST', { action: retour.rebondsProposes[0] })).status, 200);
  assert.match(await fs.readFile(path.join(dossier, 'dernier-prompt'), 'utf8'), /Suite du Bilan/);
  const lecon = (await appel(`/api/eleves/${slug}/lecons/${id}`)).data;
  assert.deepEqual(lecon.objectifs.map((o) => o.texte), [biologie[1].texte, biologie[3].texte]);
  assert.ok(lecon.objectifs.every((o) => !o.aConfirmer), 'des ratés ne sont pas à confirmer');
  assert.equal((await themeDe(slug, 'Biologie')).point.etat, 'continuer', 'des Objectifs restent à atteindre');
});

test('Bilan de thème sans raté : les attendus du thème sont les Objectifs, à confirmer, et la suite demande une consolidation', async () => {
  const slug = await eleve('Theme-Sans-Rate');
  const biologie = (await attendusSciences()).filter((a) => a.theme === 'Biologie');
  const id = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 'Biologie' })).data.id;
  const retour = await faireLeQuiz(slug, id, biologie.length);
  assert.deepEqual(retour.bilan.rates, []);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/rebonds`, 'POST', { action: retour.rebondsProposes[0] })).status, 200);
  const prompt = await fs.readFile(path.join(dossier, 'dernier-prompt'), 'utf8');
  assert.match(prompt, /Suite du Bilan : aucun attendu raté/);
  assert.match(prompt, /consolidation/);
  const lecon = (await appel(`/api/eleves/${slug}/lecons/${id}`)).data;
  assert.deepEqual(lecon.objectifs.map((o) => o.texte), biologie.map((a) => a.texte));
  assert.ok(lecon.objectifs.every((o) => o.aConfirmer && !o.atteint), 'tous à confirmer sans Pré-test');

  // Même état dans le Programme (#351) : les attendus du thème sont « à confirmer », pas pas commencés.
  const theme = await themeDe(slug, 'Biologie');
  assert.ok(theme.attendus.every((a) => a.etat === 'a-confirmer'), JSON.stringify(theme.attendus.map((a) => a.etat)));
  assert.equal((await themeDe(slug, 'Chimie')).attendus.some((a) => a.etat === 'a-confirmer'), false);

  // Le quiz de consolidation réussi les rend atteints : plus à confirmer.
  const corps = { score: 100, page: '0002-conso.html', objectifs: biologie.map((_, i) => i + 1), questions: biologie.map((_, i) => ({ id: `c${i + 1}`, enonce: 'Q ?', choisie: 'oui', bonne: 'oui', juste: true, bonus: false, objectifs: [i + 1], sur: false })) };
  await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', corps);
  assert.ok((await themeDe(slug, 'Biologie')).attendus.every((a) => a.etat === 'atteint' || a.etat === 'retenu'));
});

test('Bilan de thème : « Refaire le point » le lendemain du quiz, par thème', async () => {
  const slug = await eleve('Theme-Refaire');
  const biologie = (await attendusSciences()).filter((a) => a.theme === 'Biologie');
  const id = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 'Biologie' })).data.id;
  await faireLeQuiz(slug, id, biologie.length, [], JOUR);
  // Sans raté, tant que la suite n'a pas écrit les Objectifs : encore en cours. Une fois écrits et atteints, même jour : pas de bouton, le lendemain : refaire.
  assert.equal((await themeDe(slug, 'Biologie')).point.etat, 'continuer');
  await suiteEcrite(slug, id);
  assert.equal((await themeDe(slug, 'Biologie')).point.etat, 'rien');
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 'Biologie' })).status, 409);
  assert.equal((await themeDe(slug, 'Biologie', LENDEMAIN)).point.etat, 'refaire');
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 'Biologie' }, LENDEMAIN)).status, 201);
});

test('Bilan de thème : un thème inconnu est refusé ; il ne retire pas « Ton point de départ »', async () => {
  const slug = await eleve('Theme-Inconnu');
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 'Astrologie' })).status, 400);
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 5 })).status, 400);
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Français', theme: 'Biologie' })).status, 400);
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Sciences', soutenir: true });
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences', theme: 'Biologie' })).status, 201);
  const [b] = (await appel(`/api/eleves/${slug}/bilans`)).data;
  assert.deepEqual([b.categorie, b.proposer, b.lecon ?? null], ['Sciences', true, null]);
});
