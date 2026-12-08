// Fin de mission (#310) par l'API : une Leçon scolaire (attendu, Bilan) au bout de ses Objectifs reçoit la consigne de
// fin de mission et les Réponses « J'ai fini pour aujourd'hui » (précédées de « Refaire un quiz » avec un contrôle à
// venir) ; une Leçon libre et une Proposition au programme gardent pistes et « Continuer : <suite> » ; une Leçon
// scolaire n'annonce plus de suite une fois tout atteint. Faux claude qui garde le prompt de chaque Leçon.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier;
const JOUR = '2026-11-23T10:00:00.000Z';
const ID = 's1-sciences-10';
const FIN = "J'ai fini pour aujourd'hui";
const REFAIRE = 'Refaire un quiz';

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-fin-mission-'));
  const faux = path.join(dossier, 'faux-claude.sh');
  // Dans une Leçon : un Objectif, une page et la suite annoncée « La suite » au premier tour ; le prompt est gardé dans
  // `prompt-<leçon>` ; la réponse propose une piste. Hors Leçon (Propositions, Point) : rien.
  await fs.writeFile(faux, `#!/bin/sh
case "$(basename "$(dirname "$PWD")")" in
  lecons) ;;
  *) echo '{"result":"ok","session_id":"s-0","is_error":false,"total_cost_usd":0.1}'; exit 0;;
esac
printf '%s' "$2" > '${dossier}'/prompt-"$(basename "$PWD")"
mkdir -p lessons
[ -f lesson.json ] || echo '{"titre":"Les mélanges","categorie":"Sciences","objectifs":["Distinguer un mélange"],"ensuite":"La suite"}' > lesson.json
[ -f lessons/0001-page.html ] || echo '<h1>Page</h1>' > lessons/0001-page.html
printf '%s\\n' '{"result":"Bravo !\\nCHOIX: Une piste inventée","session_id":"s-1","is_error":false,"total_cost_usd":0.1}'
`, { mode: 0o755 });
  serveur = await lancerServeur({ env: { CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier, ELEVES_DIR: path.join(dossier, 'eleves'), CARTABLE_HORLOGE_INJECTABLE: '1', CARTABLE_PREPARATION: '0' } });
  base = `http://localhost:${serveur.port}`;
});

after(async () => {
  serveur.arreter();
  await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const appel = async (url, method = 'GET', body) => {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Cartable-Maintenant': JOUR }, body: body && JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
};
const creerEleve = async (pseudo) => (await appel('/api/eleves', 'POST', { pseudo, age: 12, niveau: 'Secondaire 1' })).data.slug;
const prompt = (id) => fs.readFile(path.join(dossier, `prompt-${id}`), 'utf8');
const choixDe = (r) => r.data.messages.at(-1).choix ?? r.data.messages.at(-1).details?.choix;

// Réussit le quiz de la page (Objectif 1, question juste) puis choisit l'Étape suivante : renvoie la réponse du Rebond.
async function finirMission(slug, id) {
  const url = `/api/eleves/${slug}/lecons/${id}`;
  const quiz = { score: 100, page: '0001-page.html', objectifs: [1], questions: [{ id: 'q1', enonce: 'Mélange ?', choisie: 'oui', bonne: 'oui', juste: true, bonus: false, objectifs: [1], sur: true }] };
  assert.equal((await appel(`${url}/scores`, 'POST', quiz)).status, 201);
  await appel(`${url}/retours`, 'POST', quiz);
  const r = await appel(`${url}/rebonds`, 'POST', { action: 'suivante' });
  assert.equal(r.status, 200);
  return r;
}
function assertFinDeMission(consigne) {
  assert.match(consigne, /Révisions du jour/);
  assert.match(consigne, /Ne crée ni page ni piste/);
  assert.doesNotMatch(consigne, /pistes au plus/);
}

test("Leçon d'attendu au bout de sa mission : consigne de fin de mission, « J'ai fini » seul, plus de suite annoncée", async () => {
  const slug = await creerEleve('Fin-Attendu');
  const { id } = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID, cadrage: { deja: 'un-peu' } })).data;
  const r = await finirMission(slug, id);
  assertFinDeMission(await prompt(id));
  assert.deepEqual(choixDe(r), [FIN]);
  assert.equal(r.data.ensuite, null);
});

test("Leçon de Bilan au bout de sa mission : consigne de fin de mission et « J'ai fini » seul", async () => {
  const slug = await creerEleve('Fin-Bilan');
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Mathématiques', soutenir: true });
  const { id } = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Mathématiques' })).data;
  const r = await finirMission(slug, id);
  assertFinDeMission(await prompt(id));
  assert.deepEqual(choixDe(r), [FIN]);
});

test('Leçon scolaire avec un contrôle à venir : « Refaire un quiz » précède « J\'ai fini pour aujourd\'hui »', async () => {
  const slug = await creerEleve('Fin-Controle');
  const { id } = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID, cadrage: { deja: 'un-peu' } })).data;
  const fichier = path.join(dossier, 'eleves', slug, 'lecons', id, 'etat.json');
  const etat = JSON.parse(await fs.readFile(fichier, 'utf8'));
  await fs.writeFile(fichier, JSON.stringify({ ...etat, dateControle: '2026-12-15' }));
  const r = await finirMission(slug, id);
  assertFinDeMission(await prompt(id));
  assert.deepEqual(choixDe(r), [REFAIRE, FIN]);
});

test('Leçon libre et Proposition au programme au bout de leur mission : pistes et « Continuer : <suite> » comme avant', async () => {
  const slug = await creerEleve('Fin-Libre');
  const libre = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'Les mélanges' })).data;
  const r = await finirMission(slug, libre.id);
  assert.match(await prompt(libre.id), /3 pistes au plus/);
  assert.deepEqual(choixDe(r), ['Continuer : La suite', 'Une piste inventée', FIN]);

  await fs.mkdir(path.join(dossier, 'eleves', slug, 'propositions'), { recursive: true });
  await fs.writeFile(path.join(dossier, 'eleves', slug, 'propositions', 'propositions.json'), JSON.stringify([{ titre: 'Les fractions', categorie: 'Mathématiques', accroche: 'Partager', type: 'original', auProgramme: true }]));
  const prop = await appel(`/api/eleves/${slug}/lecons`, 'POST', { proposition: 'Les fractions' });
  assert.equal(prop.status, 201);
  const r2 = await finirMission(slug, prop.data.id);
  assert.match(await prompt(prop.data.id), /3 pistes au plus/);
  assert.deepEqual(choixDe(r2), ['Continuer : La suite', 'Une piste inventée', FIN]);
});

test('Leçon scolaire déjà élargie : elle garde ses Objectifs, et la fin de mission vaut sur tous', async () => {
  const slug = await creerEleve('Fin-Elargie');
  const { id } = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID, cadrage: { deja: 'un-peu' } })).data;
  const dir = path.join(dossier, 'eleves', slug, 'lecons', id);
  await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: 'Les mélanges', categorie: 'Sciences', objectifs: ['Distinguer un mélange', 'Comparer deux solutions'], ensuite: 'La suite' }));
  const url = `/api/eleves/${slug}/lecons/${id}`;
  assert.deepEqual((await appel(url)).data.objectifs.map((o) => o.texte), ['Distinguer un mélange', 'Comparer deux solutions']);
  // Un seul des deux Objectifs atteint : pas de fin de mission, la suite reste annoncée.
  const quiz = (objectifs) => ({ score: 100, page: '0001-page.html', objectifs, questions: [{ id: 'q1', enonce: 'Mélange ?', choisie: 'oui', bonne: 'oui', juste: true, bonus: false, objectifs, sur: true }] });
  await appel(`${url}/scores`, 'POST', quiz([1]));
  const partiel = (await appel(url)).data;
  assert.equal(partiel.ensuite, 'La suite');
  await appel(`${url}/scores`, 'POST', quiz([2]));
  const fin = (await appel(url)).data;
  assert.deepEqual(fin.objectifs.map((o) => [o.texte, o.atteint]), [['Distinguer un mélange', true], ['Comparer deux solutions', true]]);
  assert.equal(fin.ensuite, null);
});

test('« Refaire un quiz » lance un tour de quiz au lieu d\'un message libre ; sans contrôle à venir, c\'est un message ordinaire', async () => {
  const slug = await creerEleve('Fin-Refaire');
  const { id } = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: ID, cadrage: { deja: 'un-peu' } })).data;
  const fichier = path.join(dossier, 'eleves', slug, 'lecons', id, 'etat.json');
  const etat = JSON.parse(await fs.readFile(fichier, 'utf8'));
  await fs.writeFile(fichier, JSON.stringify({ ...etat, dateControle: '2026-12-15' }));
  await finirMission(slug, id);
  const r = await appel(`/api/eleves/${slug}/lecons/${id}/messages`, 'POST', { texte: 'Refaire un quiz' });
  assert.equal(r.status, 200);
  assert.match(await prompt(id), /Rebond : Refaire un quiz/);

  const slug2 = await creerEleve('Fin-Refaire-Sans');
  const l2 = (await appel(`/api/eleves/${slug2}/lecons`, 'POST', { attendu: ID, cadrage: { deja: 'un-peu' } })).data;
  await finirMission(slug2, l2.id);
  await appel(`/api/eleves/${slug2}/lecons/${l2.id}/messages`, 'POST', { texte: 'Refaire un quiz' });
  assert.doesNotMatch(await prompt(l2.id), /Rebond : Refaire un quiz/);
});
