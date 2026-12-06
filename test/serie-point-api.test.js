// Série « Mes questions de la semaine » (#292, ticket #295) par l'API : GET /point/serie, réponses par POST /revisions.
// Ordre, budget de 10 minutes, relance sans tour du prof, préparation partielle, « Plus tard » sans perte.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier;
const LUNDI = '2026-11-23T10:00:00.000Z'; // semaine 2026-W48
const LUNDI_SUIVANT = '2026-11-30T10:00:00.000Z'; // 2026-W49

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-serie-point-'));
  const faux = path.join(dossier, 'faux-claude.sh');
  // Dans le dossier `point` d'une Leçon : questions-point.json de 4 questions du Kit (5 si la consigne parle de
  // rétention), sauf si le fichier témoin `echec` existe (exit 1). Les arguments de chaque tour sont notés dans `args`.
  await fs.writeFile(faux, `#!/bin/sh
COUT=',"total_cost_usd":0.2'
case "$(basename "$PWD")" in
  point)
    printf '%s\\n' "$(echo "$*" | tr '\\n' ' ')" >> '${dossier}'/args
    case "$*" in *Sciences*) while [ -e '${dossier}/bloque' ]; do sleep 0.05; done; [ -e '${dossier}/echec-sciences' ] && { echo '{"result":"raté","is_error":true'"$COUT"'}'; exit 1; };; esac
    if [ -e '${dossier}/echec' ]; then echo '{"result":"raté","is_error":true'"$COUT"'}'; exit 1; fi
    N=4; case "$*" in *rétention*) N=5;; esac
    printf '{"objectifs":[],"questions":[' > questions-point.json
    i=1; while [ $i -le $N ]; do
      [ $i -gt 1 ] && printf ',' >> questions-point.json
      OBJ=''; [ -e '${dossier}/objectifs' ] && OBJ=',"objectifs":[1]'
      printf '{"id":"p%s","type":"qcm","enonce":"Combien font %s plus un texte ?","reponses":["A","B"],"bonne":0,"explication":"Parce que."%s}' $i $i "$OBJ" >> questions-point.json
      i=$((i+1))
    done
    printf ']}' >> questions-point.json
    echo '{"result":"ok","session_id":"s-qp","is_error":false'"$COUT"'}'
    exit 0;;
esac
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
async function eleve(pseudo) {
  const slug = (await appel('/api/eleves', 'POST', { pseudo, age: 12, niveau: 'Secondaire 1' })).data.slug;
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Mathématiques', soutenir: true });
  return slug;
}
const confirmer = (slug, matieres, maintenant = LUNDI) => appel(`/api/eleves/${slug}/point`, 'PUT', { matieres }, maintenant);
async function preparationFinie(slug, maintenant = LUNDI) {
  for (let i = 0; i < 400; i++) {
    const { data } = await appel(`/api/eleves/${slug}/point`, 'GET', undefined, maintenant);
    const vues = data.cetteSemaine.matieres.filter((m) => m.notion);
    if (vues.every((m) => m.preparation === 'prete' || m.preparation === 'non-testee')) return data.cetteSemaine;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('Préparation jamais finie');
}
const tours = async () => (await fs.readFile(path.join(dossier, 'args'), 'utf8').catch(() => '')).split('\n').filter(Boolean);
const raz = () => fs.rm(path.join(dossier, 'args'), { force: true });
const J1 = '2026-11-24T10:00:00.000Z';
const serie = (slug, maintenant = LUNDI) => appel(`/api/eleves/${slug}/point/serie`, 'GET', undefined, maintenant);
const repondre = (slug, lecon, q, maintenant = LUNDI, choisie = 0) => appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon, page: q.page, id: q.id, choisie }, maintenant);
const vu = (categorie, notion = `Notion de ${categorie}`) => ({ categorie, notion, etat: 'vu' });
const categories = (s) => s.questions.map((q) => q.categorie);

test('Ordre : la Matière à soutenir d’abord (4), puis 2 par matière non soutenue, mélangées ; pas de réserve', async () => {
  const slug = await eleve('Serie-Ordre');
  await confirmer(slug, [vu('Français'), vu('Sciences'), vu('Mathématiques')]);
  await preparationFinie(slug);
  const { status, data } = await serie(slug);
  assert.equal(status, 200);
  assert.equal(data.restantes, 8);
  assert.equal(data.enPreparation, false);
  assert.deepEqual(categories(data).slice(0, 4), Array(4).fill('Mathématiques'));
  const reste = categories(data).slice(4);
  assert.deepEqual([...reste].sort(), ['Français', 'Français', 'Sciences', 'Sciences']);
  assert.notEqual(reste[0], reste[1], 'matières mélangées');
  assert.ok(data.questions.every((q) => !q.reserve && q.point === true && q.prochaineRevision == null));
});

test('Les matières les moins récemment testées d’abord', async () => {
  const slug = await eleve('Serie-Recente');
  await confirmer(slug, [vu('Français', 'Le COD'), vu('Sciences', 'Les mélanges')]);
  const prete = await preparationFinie(slug);
  const lecFr = prete.matieres.find((m) => m.categorie === 'Français').lecon;
  const premiere = (await serie(slug)).data.questions.find((q) => q.categorie === 'Français');
  await repondre(slug, lecFr, premiere, LUNDI);
  const semaine2 = '2026-11-30T10:00:00.000Z';
  await confirmer(slug, [vu('Français', 'Le COI'), vu('Sciences', 'Les solutions')], semaine2);
  await preparationFinie(slug, semaine2);
  const { data } = await serie(slug, semaine2);
  assert.deepEqual(categories(data).slice(0, 2).sort(), ['Français', 'Sciences']);
  assert.equal(categories(data)[0], 'Sciences', 'Sciences, jamais testée, passe avant Français');
});

test('Budget de 10 minutes : 16 questions au plus ; le reste n’est pas dans la série mais passe en Révision du jour', async () => {
  const slug = await eleve('Serie-Budget');
  await confirmer(slug, ['Mathématiques', 'Français', 'Sciences', 'FHGES', 'Langue moderne', 'Cours philosophiques', 'Formation numérique', 'Éducation physique et à la santé'].map((c) => vu(c)));
  await preparationFinie(slug);
  const { data } = await serie(slug);
  assert.equal(data.restantes, 16);
  assert.equal(data.questions.length, 16);
  const attendues = new Set(data.questions.map((q) => `${q.lecon}/${q.id}`));
  const lendemain = (await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, J1)).data;
  assert.equal(lendemain.dues, 8 * 4, 'toutes les questions non répondues sont dues demain, dont celles hors série');
  assert.ok(lendemain.questions.some((q) => !attendues.has(`${q.lecon}/${q.id}`)), 'le dépassement est servi en Révision du jour');
});

test('Relance : une erreur parmi les 2 premières réponses ajoute les 2 questions de réserve, sans tour du prof', async () => {
  await raz();
  const slug = await eleve('Serie-Relance');
  await confirmer(slug, [vu('Français')]);
  const { matieres: [m] } = await preparationFinie(slug);
  const avant = (await tours()).length;
  const [q1, q2] = (await serie(slug)).data.questions;
  assert.equal((await serie(slug)).data.restantes, 2);
  assert.equal((await repondre(slug, m.lecon, q1, LUNDI, 0)).data.juste, true);
  assert.equal((await serie(slug)).data.restantes, 1, 'une réponse juste : rien de plus');
  assert.equal((await repondre(slug, m.lecon, q2, LUNDI, 1)).data.juste, false);
  const { data } = await serie(slug);
  assert.equal(data.restantes, 2, 'les 2 questions de réserve s’ajoutent');
  assert.ok(data.questions.every((q) => q.reserve === true));
  assert.equal((await tours()).length, avant, 'aucun tour du prof');
});

test('Relance dans le budget : série pleine, la réserve d\'une erreur ne la dépasse pas et passe en Révision du jour', async () => {
  const slug = await eleve('Serie-Relance-Budget');
  await confirmer(slug, ['Mathématiques', 'Français', 'Sciences', 'FHGES', 'Langue moderne', 'Cours philosophiques', 'Formation numérique', 'Éducation physique et à la santé'].map((c) => vu(c)));
  await preparationFinie(slug);
  const q1 = (await serie(slug)).data.questions.find((q) => q.role === 'veille');
  assert.equal((await repondre(slug, q1.lecon, q1, LUNDI, 1)).data.juste, false);
  const { data } = await serie(slug);
  assert.equal(data.questions.length, 15, 'les 16 questions du budget, moins celle répondue');
  assert.ok(data.questions.every((q) => !q.reserve), 'la réserve ne tient pas dans le budget');
  const lendemain = (await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, J1)).data;
  assert.ok(lendemain.dues >= 16, 'la réserve attend la Révision du jour');
});

const attendreMatiere = async (slug, categorie, etat, maintenant = LUNDI) => {
  for (let i = 0; i < 400; i++) {
    const { data } = await appel(`/api/eleves/${slug}/point`, 'GET', undefined, maintenant);
    if (data.cetteSemaine.matieres.find((m) => m.categorie === categorie)?.preparation === etat) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`${categorie} jamais ${etat}`);
};

test('Préparation en cours : la série démarre avec les questions prêtes, puis s’agrandit', async () => {
  await fs.writeFile(path.join(dossier, 'bloque'), '');
  const slug = await eleve('Serie-Partielle');
  try {
    await confirmer(slug, [vu('Français'), vu('Sciences')]);
    await attendreMatiere(slug, 'Français', 'prete');
    const { status, data } = await serie(slug);
    assert.equal(status, 200);
    assert.equal(data.enPreparation, true);
    assert.deepEqual(categories(data), ['Français', 'Français']);
    assert.equal((await appel(`/api/eleves/${slug}/point`)).data.enPreparation, true);
  } finally {
    await fs.rm(path.join(dossier, 'bloque'), { force: true });
  }
  await preparationFinie(slug);
  const fin = (await serie(slug)).data;
  assert.deepEqual([fin.enPreparation, fin.restantes], [false, 4]);
});

test('Matière « non testée » : absente de la série, sans erreur', async () => {
  await fs.writeFile(path.join(dossier, 'echec-sciences'), '');
  try {
    const slug = await eleve('Serie-NonTestee');
    await confirmer(slug, [vu('Français'), vu('Sciences')]);
    await preparationFinie(slug);
    const { status, data } = await serie(slug);
    assert.equal(status, 200);
    assert.deepEqual(categories(data), ['Français', 'Français']);
    assert.equal(data.enPreparation, false);
  } finally {
    await fs.rm(path.join(dossier, 'echec-sciences'), { force: true });
  }
});

test('« Plus tard » ne perd rien : les réponses sont gardées une à une, le compteur de l’écran du Point est juste', async () => {
  const slug = await eleve('Serie-PlusTard');
  await confirmer(slug, [vu('Mathématiques')]);
  const { matieres: [m] } = await preparationFinie(slug);
  assert.equal((await appel(`/api/eleves/${slug}/point`)).data.questionsRestantes, 4);
  const qs = (await serie(slug)).data.questions;
  await repondre(slug, m.lecon, qs[0]);
  await repondre(slug, m.lecon, qs[1]);
  const apres = (await serie(slug)).data;
  assert.equal(apres.restantes, 2);
  assert.deepEqual(apres.questions.map((q) => q.id), qs.slice(2).map((q) => q.id));
  const etat = (await appel(`/api/eleves/${slug}/point`)).data;
  assert.equal(etat.questionsRestantes, 2);
  assert.equal(etat.enPreparation, false);
});
