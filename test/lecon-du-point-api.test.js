// Leçon ouverte par le Point (#292, ticket #298) par l'API : sans page, sans mot de Maîtrise ; sa première Séance saute
// le Cadrage et le Pré-test et reçoit la notion et le diagnostic du Point ; une Leçon qui a des pages n'est pas touchée.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier;
const LUNDI = '2026-11-23T10:00:00.000Z';
const J1 = '2026-11-24T10:00:00.000Z';

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-depart-'));
  const faux = path.join(dossier, 'faux-claude.sh');
  // Dossier `point` : 4 questions du Point. Leçon : lesson.json et une page ; le prompt est gardé dans `prompt-<leçon>`.
  await fs.writeFile(faux, `#!/bin/sh
COUT=',"total_cost_usd":0.2'
case "$(basename "$PWD")" in
  point)
    printf '{"objectifs":[],"questions":[' > questions-point.json
    i=1; while [ $i -le 4 ]; do
      [ $i -gt 1 ] && printf ',' >> questions-point.json
      printf '{"id":"p%s","type":"qcm","enonce":"Combien font %s plus un ?","reponses":["bon%s","mauvais%s"],"bonne":0,"explication":"Parce que."}' $i $i $i $i >> questions-point.json
      i=$((i+1))
    done
    printf ']}' >> questions-point.json
    echo '{"result":"ok","session_id":"s-qp","is_error":false'"$COUT"'}'
    exit 0;;
esac
printf '%s' "$2" > '${dossier}'/prompt-"$(basename "$PWD")"
mkdir -p lessons
echo '{"titre":"Les fractions","categorie":"Mathématiques"}' > lesson.json
echo '<h1>Page</h1>' > lessons/0001-page.html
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
async function eleveAvecPoint(pseudo) {
  const slug = (await appel('/api/eleves', 'POST', { pseudo, age: 12, niveau: 'Secondaire 1' })).data.slug;
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Mathématiques', soutenir: true });
  await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu' }] });
  for (let i = 0; i < 400; i++) {
    const m = (await appel(`/api/eleves/${slug}/point`)).data.cetteSemaine.matieres[0];
    if (m.preparation === 'prete') return { slug, id: m.lecon };
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('Préparation jamais finie');
}
const lecon = async (slug, id) => (await appel(`/api/eleves/${slug}/lecons/${id}`)).data;
const prompt = (id) => fs.readFile(path.join(dossier, `prompt-${id}`), 'utf8');

test('Leçon ouverte par le Point : sans page, sans Maîtrise même après des réponses ; la première Séance saute Cadrage et Pré-test et reçoit le diagnostic', async () => {
  const { slug, id } = await eleveAvecPoint('Depart-Un');
  const avant = await lecon(slug, id);
  assert.deepEqual([avant.pages, avant.maitrise], [[], null]);
  assert.equal(avant.categorie, 'Mathématiques', 'sans lesson.json, la matière du Point, pas « Autre »');
  // 3 réponses justes, 1 erreur, en Révision du jour.
  for (const [i, q] of avant.questions.entries()) await appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: id, page: q.page, id: q.id, choisie: i === 3 ? 1 : 0 }, J1);
  assert.equal((await lecon(slug, id)).maitrise, null, 'les questions du Point ne donnent pas de Maîtrise');

  const r = await appel(`/api/eleves/${slug}/lecons/${id}/demarrage`, 'POST', {}, J1);
  assert.equal(r.status, 200);
  assert.equal(r.data.pages.length, 1);
  const consigne = await prompt(id);
  assert.match(consigne, /Les fractions/);
  assert.match(consigne, /Combien font 4 plus un/, 'la question ratée');
  assert.match(consigne, /bon4/, 'sa bonne réponse');
  assert.match(consigne, /Combien font 1 plus un/, 'une question réussie');
  assert.match(consigne, /n'en conclus rien/);
  assert.doesNotMatch(consigne, /Cadrage du prof/);
  assert.doesNotMatch(consigne, /Devine/);
  assert.equal((await appel(`/api/eleves/${slug}/couts`)).data.parTache.premiereSeance.tours, 1);

  // Une Leçon qui a déjà une page : la route refuse, « Continuer » mène à sa suite habituelle.
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/demarrage`, 'POST', {}, J1)).status, 409);
});

test("Le démarrage est refusé pour une Leçon qui n'est pas ouverte par le Point", async () => {
  const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Depart-Deux', age: 12, niveau: 'Secondaire 1' })).data.slug;
  const libre = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'Les volcans', mode: 'libre' })).data;
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${libre.id}/demarrage`, 'POST', {})).status, 400);
});
