// Leçon Bilan (#245) par l'API : créée pour une Matière à soutenir, premier quiz sur les attendus, attendus ratés
// devenus Objectifs au tour suivant, et ses Questions dans les Révisions du jour. Faux claude, dossier temporaire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier;
const JOUR = '2026-11-23T10:00:00.000Z';
const LENDEMAIN = '2026-11-24T10:00:00.000Z';

// Premier tour : une page avec le quiz des attendus a1 et a2. Tour « Suite du Bilan » : lesson.json reçoit les Objectifs
// donnés par l'appli, tels quels. Le dernier prompt d'un tour de la Leçon est gardé dans `dernier-prompt`. Les tours en
// arrière-plan hors Leçon (Propositions de l'accueil, Variantes) ne font rien : sous charge, le tour des Propositions
// relancé après le quiz finissait parfois après le tour « Suite du Bilan » et écrasait `dernier-prompt`.
const SCRIPT = `
const fs = require('node:fs');
const path = require('node:path');
const prompt = process.argv[2];
if (path.basename(path.dirname(process.cwd())) !== 'lecons') process.exit(0);
fs.writeFileSync(process.argv[3], prompt);
fs.mkdirSync('lessons', { recursive: true });
const suite = prompt.includes("Suite du Bilan") && /"objectifs": (\\[.*?\\])/.exec(prompt);
if (suite) {
  fs.writeFileSync('lesson.json', JSON.stringify({ titre: 'Bilan de Mathématiques', categorie: 'Mathématiques', objectifs: JSON.parse(suite[1]) }));
} else if (!fs.existsSync('lessons/0001-bilan.html')) {
  fs.writeFileSync('lesson.json', JSON.stringify({ titre: 'Bilan de Mathématiques', categorie: 'Mathématiques', objectifs: [] }));
  const quiz = { objectifs: [], questions: [
    { id: 'a1', type: 'qcm', enonce: 'Attendu 1 ?', reponses: ['oui', 'non'], bonne: 0, explication: '' },
    { id: 'a2', type: 'qcm', enonce: 'Attendu 2 ?', reponses: ['oui', 'non'], bonne: 0, explication: '' },
  ] };
  fs.writeFileSync('lessons/0001-bilan.html', '<script type="application/json" id="cartable-quiz">' + JSON.stringify(quiz) + '</script>');
}
`;

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-bilan-'));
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

test('Bilan : créé par l’API, quiz des attendus, attendus ratés devenus Objectifs, Questions dans les Révisions du jour', async () => {
  const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Bilan-Api', age: 12, niveau: 'Secondaire 1' })).data.slug;
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Mathématiques', soutenir: true });
  assert.deepEqual((await appel(`/api/eleves/${slug}/bilans`)).data.map((b) => [b.categorie, b.proposer]), [['Mathématiques', true]]);

  const cree = await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Mathématiques' });
  assert.equal(cree.status, 201);
  const id = cree.data.id;
  const lecon = (await appel(`/api/eleves/${slug}/lecons/${id}`)).data;
  assert.equal(lecon.bilan.categorie, 'Mathématiques');
  const [premier] = lecon.bilan.attendus;
  assert.ok(premier?.texte, 'attendus lus dans attendus/');
  assert.match(await fs.readFile(path.join(dossier, 'dernier-prompt'), 'utf8'), /Mission à écrire dans MISSION\.md : « combler les attendus ratés »/);
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Mathématiques' })).status, 409, 'pas de 2e Bilan tant que le premier est en cours');

  // Quiz : a1 raté, a2 juste.
  const corps = { score: 50, page: '0001-bilan.html', objectifs: [], questions: [
    { id: 'a1', enonce: 'Attendu 1 ?', choisie: 'non', bonne: 'oui', juste: false, bonus: false, objectifs: [], sur: false },
    { id: 'a2', enonce: 'Attendu 2 ?', choisie: 'oui', bonne: 'oui', juste: true, bonus: false, objectifs: [], sur: false },
  ] };
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/scores`, 'POST', corps)).status, 201);
  const apresRetour = (await appel(`/api/eleves/${slug}/lecons/${id}/retours`, 'POST', corps)).data;
  assert.deepEqual(apresRetour.bilan.rates, [1]);
  assert.equal((await appel(`/api/eleves/${slug}/bilans`)).data[0].fait, true);

  // Tour suivant : l'appli donne au prof l'attendu raté comme Objectif, il l'enregistre tel quel.
  const action = apresRetour.rebondsProposes[0];
  assert.ok(action, 'un Rebond est proposé');
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/rebonds`, 'POST', { action })).status, 200);
  assert.match(await fs.readFile(path.join(dossier, 'dernier-prompt'), 'utf8'), /Suite du Bilan/);
  const suite = (await appel(`/api/eleves/${slug}/lecons/${id}`)).data;
  assert.deepEqual(suite.objectifs.map((o) => o.texte), [premier.texte]);

  // Le lendemain : la Question du Bilan ratée revient dans les Révisions du jour.
  const revisions = (await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, LENDEMAIN)).data;
  assert.ok(revisions.questions.some((q) => q.lecon === id && q.id === 'a1'), 'a1 en Révision du jour');
});

test('Prérequis acquis (#279) : le Bilan suivant n’interroge plus la 6e primaire ; le Bilan déjà créé garde ses attendus', async () => {
  const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Prerequis-Api', age: 12, niveau: 'Secondaire 1' })).data.slug;
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Mathématiques', soutenir: true });
  const avant = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Mathématiques' })).data.id;
  const lireEtat = async (id) => JSON.parse(await fs.readFile(path.join(dossier, 'eleves', slug, 'lecons', id, 'etat.json'), 'utf8'));
  assert.ok((await lireEtat(avant)).bilan.attendus.some((a) => a.niveau === 'Primaire 6'), 'décochés : la 6e primaire est interrogée');

  assert.equal((await appel(`/api/eleves/${slug}`)).data.prerequisAcquis, false);
  assert.equal((await appel(`/api/eleves/${slug}`, 'PUT', { prerequisAcquis: true })).status, 200);
  assert.equal((await appel(`/api/eleves/${slug}`)).data.prerequisAcquis, true);

  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Sciences', soutenir: true });
  const cree = await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Sciences' });
  assert.equal(cree.status, 201);
  const { attendus } = (await lireEtat(cree.data.id)).bilan;
  assert.ok(attendus.length > 0);
  assert.ok(attendus.every((a) => a.niveau === 'Secondaire 1' && !a.prerequis), 'aucun attendu de 6e primaire');
  const primaire = JSON.parse(await fs.readFile(path.join(import.meta.dirname, '..', 'attendus', 'primaire-6', 'sciences.json'), 'utf8')).attendus;
  const prompt = await fs.readFile(path.join(dossier, 'dernier-prompt'), 'utf8');
  assert.ok(primaire.every((a) => !prompt.includes(a.texte)), 'le quiz ne pose aucun attendu de 6e primaire');

  assert.ok((await lireEtat(avant)).bilan.attendus.some((a) => a.niveau === 'Primaire 6'), 'le Bilan déjà créé garde ses attendus');
});

test('Périmètre (#350) : Bilan de matière et Bilan d’épreuve distincts ; un ancien Bilan sans périmètre se lit sans réécriture', async () => {
  const MAI = '2027-05-20T10:00:00.000Z';
  const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Perimetre-Api', age: 11, niveau: 'Primaire 6' }, MAI)).data.slug;
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Mathématiques', soutenir: true }, MAI);

  const epreuve = await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Mathématiques', epreuve: 'ceb-2027' }, MAI);
  assert.equal(epreuve.status, 201);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${epreuve.data.id}`, 'GET', undefined, MAI)).data.bilan.perimetre, 'epreuve');

  // Seul un Bilan d'épreuve : « Ton point de départ » reste proposé, et l'API ne le prend pas pour le Bilan de la matière. La place
  // des Mathématiques dans les recommandations va au Bilan d'épreuve ouvert, dont le quiz reste à faire (une par matière).
  const [b] = (await appel(`/api/eleves/${slug}/bilans`, 'GET', undefined, MAI)).data;
  assert.deepEqual([b.categorie, b.proposer, b.lecon ?? null], ['Mathématiques', true, null]);
  const { recommandations: recos } = (await appel(`/api/eleves/${slug}/recommandations`, 'GET', undefined, MAI)).data;
  assert.deepEqual(recos.map((r) => [r.cible, r.action]), [[`lecon:${epreuve.data.id}`, 'continuer']], 'le Bilan d’épreuve ouvert, à continuer');

  const matiere = await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Mathématiques' }, MAI);
  assert.equal(matiere.status, 201);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${matiere.data.id}`, 'GET', undefined, MAI)).data.bilan.perimetre, 'matiere');
  const [apres] = (await appel(`/api/eleves/${slug}/bilans`, 'GET', undefined, MAI)).data;
  assert.deepEqual([apres.proposer, apres.lecon], [false, matiere.data.id]);

  // Ancien Bilan sans périmètre (fichier d'avant #350) : lu comme Bilan de matière.
  const ancien = (await appel('/api/eleves', 'POST', { pseudo: 'Ancien-Api', age: 12, niveau: 'Secondaire 1' })).data.slug;
  await appel(`/api/eleves/${ancien}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Mathématiques', soutenir: true });
  const id = (await appel(`/api/eleves/${ancien}/lecons`, 'POST', { bilan: 'Mathématiques' })).data.id;
  const fichier = path.join(dossier, 'eleves', ancien, 'lecons', id, 'etat.json');
  const etat = JSON.parse(await fs.readFile(fichier, 'utf8'));
  delete etat.bilan.perimetre;
  await fs.writeFile(fichier, JSON.stringify(etat));
  const [lu] = (await appel(`/api/eleves/${ancien}/bilans`)).data;
  assert.deepEqual([lu.proposer, lu.lecon], [false, id]);
});

test('API Bilans de l’accueil : le Bilan de matière montré est le plus récent', async () => {
  const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Recent-Api', age: 12, niveau: 'Secondaire 1' })).data.slug;
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Mathématiques', soutenir: true });
  const ancien = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Mathématiques' })).data.id;
  const dossiers = path.join(dossier, 'eleves', slug, 'lecons');
  // Un second Bilan de matière, créé après le premier mais rangé plus loin dans le dossier : l'accueil doit montrer le plus récent.
  await fs.cp(path.join(dossiers, ancien), path.join(dossiers, 'zz-recent'), { recursive: true });
  const fichier = path.join(dossiers, 'zz-recent', 'etat.json');
  const etat = JSON.parse(await fs.readFile(fichier, 'utf8'));
  await fs.writeFile(fichier, JSON.stringify({ ...etat, id: 'zz-recent', creee: Date.now() + 60_000 }));
  const [b] = (await appel(`/api/eleves/${slug}/bilans`)).data;
  assert.equal(b.lecon, 'zz-recent');
});
