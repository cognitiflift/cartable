// Nouvelles notions du Point transmises au prof (#312) par l'API : un chapitre qui continue (notion différente rangée dans
// la même Leçon) est transmis une seule fois, au prochain tour d'une Leçon qui a une page, avec la demande d'ajouter
// seulement les Objectifs correspondants ; le Point ne lance aucun tour de Leçon ; une notion déjà connue n'est pas
// transmise ; une Leçon du Point sans page la reçoit dans sa consigne de départ, sans double envoi.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier;
const LUNDI = '2026-11-23T10:00:00.000Z'; // 2026-W48
const LUNDI_SUIVANT = '2026-11-30T10:00:00.000Z'; // 2026-W49
const J1 = '2026-11-24T10:00:00.000Z';

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-notions-'));
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, `#!/bin/sh
COUT=',"total_cost_usd":0.2'
case "$(basename "$PWD")" in
  point)
    printf '{"objectifs":[],"questions":[{"id":"p1","type":"qcm","enonce":"Combien ?","reponses":["A","B"],"bonne":0,"explication":"Parce que."}]}' > questions-point.json
    echo '{"result":"ok","session_id":"s-qp","is_error":false'"$COUT"'}'
    exit 0;;
esac
printf '%s\\n----\\n' "$*" >> '${dossier}/prompts.txt'
[ -e '${dossier}/page' ] && { mkdir -p lessons; echo '<p>page</p>' > lessons/0001-page.html; }
echo '{"result":"Bonjour !","session_id":"s-1","is_error":false'"$COUT"'}'
`, { mode: 0o755 });
  serveur = await lancerServeur({ env: { CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier, ELEVES_DIR: path.join(dossier, 'eleves'), CARTABLE_HORLOGE_INJECTABLE: '1', CARTABLE_PREPARATION: '0' } });
  base = `http://localhost:${serveur.port}`;
});

after(async () => {
  serveur.arreter();
  await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const appel = async (url, method = 'GET', body, maintenant = LUNDI) => {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Cartable-Maintenant': maintenant }, body: body && JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => null) };
};
const prompts = () => fs.readFile(path.join(dossier, 'prompts.txt'), 'utf8').catch(() => '');
const viderPrompts = () => fs.writeFile(path.join(dossier, 'prompts.txt'), '');
async function eleve(pseudo) {
  const slug = (await appel('/api/eleves', 'POST', { pseudo, age: 12, niveau: 'Secondaire 1' })).data.slug;
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Français', soutenir: true });
  return slug;
}
async function confirmer(slug, notion, maintenant) {
  const r = await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Français', notion, etat: 'vu' }] }, maintenant);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  for (let i = 0; i < 400; i++) { // la préparation des questions finit avant le Point suivant
    const { data } = await appel(`/api/eleves/${slug}/point`, 'GET', undefined, maintenant);
    if (data.cetteSemaine.matieres.every((m) => !m.notion || m.preparation !== 'en-cours')) return data.cetteSemaine.matieres.find((m) => m.categorie === 'Français').lecon;
    await new Promise((res) => setTimeout(res, 25));
  }
  throw new Error('Préparation jamais finie');
}
async function ecrirePage(slug, id) {
  await fs.writeFile(path.join(dossier, 'page'), '');
  try { assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/messages`, 'POST', { texte: 'Écris-moi une page' }, J1)).status, 200); } finally { await fs.rm(path.join(dossier, 'page'), { force: true }); }
}

test('Deux Points sur le même chapitre : la seconde notion est rangée dans la même Leçon, sans tour de prof à la confirmation, puis transmise une seule fois', async () => {
  const slug = await eleve('Notions-Un');
  const id = await confirmer(slug, 'Le COD', LUNDI);
  await ecrirePage(slug, id);
  await viderPrompts();
  assert.equal(await confirmer(slug, 'Le COD et le COI', LUNDI_SUIVANT), id, 'même Leçon');
  assert.doesNotMatch(await prompts(), /Depuis ton dernier tour|et seulement ceux-là/, 'le Point ne lance aucun tour de Leçon');
  const r = await appel(`/api/eleves/${slug}/lecons/${id}/messages`, 'POST', { texte: 'Je reviens' }, LUNDI_SUIVANT);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const recu = await prompts();
  assert.match(recu, /Le COD et le COI/);
  assert.match(recu, /et seulement ceux-là/);
  await viderPrompts();
  await appel(`/api/eleves/${slug}/lecons/${id}/messages`, 'POST', { texte: 'Encore' }, LUNDI_SUIVANT);
  assert.doesNotMatch(await prompts(), /Le COD et le COI|et seulement ceux-là/, 'transmise une seule fois');
});

test('Une notion identique à celle déjà connue de la Leçon n’est pas transmise', async () => {
  const slug = await eleve('Notions-Deux');
  const id = await confirmer(slug, 'Le COD', LUNDI);
  await ecrirePage(slug, id);
  await confirmer(slug, 'Le COD', LUNDI_SUIVANT);
  await viderPrompts();
  await appel(`/api/eleves/${slug}/lecons/${id}/messages`, 'POST', { texte: 'Je reviens' }, LUNDI_SUIVANT);
  assert.doesNotMatch(await prompts(), /et seulement ceux-là/);
});

test('Leçon du Point sans page : la nouvelle notion est dans la consigne de départ, et plus ensuite', async () => {
  const slug = await eleve('Notions-Trois');
  const id = await confirmer(slug, 'Le COD', LUNDI);
  await confirmer(slug, 'Le COD et le COI', LUNDI_SUIVANT);
  await viderPrompts();
  const d = await appel(`/api/eleves/${slug}/lecons/${id}/demarrage`, 'POST', {}, LUNDI_SUIVANT);
  assert.equal(d.status, 200, JSON.stringify(d.data));
  const depart = await prompts();
  assert.match(depart, /Depuis, la classe a aussi vu « Le COD et le COI »/);
  assert.doesNotMatch(depart, /et seulement ceux-là/, 'pas la consigne du tour suivant');
  await viderPrompts();
  await appel(`/api/eleves/${slug}/lecons/${id}/messages`, 'POST', { texte: 'Suite' }, LUNDI_SUIVANT);
  assert.doesNotMatch(await prompts(), /Le COD et le COI/, 'pas de double envoi');
});

test('Leçon du Point au bout de sa mission : une nouvelle notion en fait un tour normal, sans fin de mission ni « J\'ai fini » imposé', async () => {
  const slug = await eleve('Notions-Quatre');
  const id = await confirmer(slug, 'Le COD', LUNDI);
  await ecrirePage(slug, id);
  const url = `/api/eleves/${slug}/lecons/${id}`;
  await fs.writeFile(path.join(dossier, 'eleves', slug, 'lecons', id, 'lesson.json'), JSON.stringify({ titre: 'Le COD', categorie: 'Français', objectifs: ['Repérer le COD'] }));
  const quiz = { score: 100, page: '0001-page.html', objectifs: [1], questions: [{ id: 'q1', enonce: 'COD ?', choisie: 'oui', bonne: 'oui', juste: true, bonus: false, objectifs: [1], sur: true }] };
  assert.equal((await appel(`${url}/scores`, 'POST', quiz, J1)).status, 201);
  await appel(`${url}/retours`, 'POST', quiz, J1);
  await confirmer(slug, 'Le COD et le COI', LUNDI_SUIVANT);
  await viderPrompts();
  const r = await appel(`${url}/rebonds`, 'POST', { action: 'suivante' }, LUNDI_SUIVANT);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const recu = await prompts();
  assert.match(recu, /et seulement ceux-là/);
  assert.doesNotMatch(recu, /Ne crée ni page ni piste/, 'la mission n\'est plus au bout');
  const choix = r.data.messages.at(-1).choix ?? r.data.messages.at(-1).details?.choix;
  assert.notDeepEqual(choix, ["J'ai fini pour aujourd'hui"]);
});
