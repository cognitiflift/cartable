// Questions du Point en Révision du jour (#292, ticket #294) par l'API : servies dès le lendemain de la confirmation,
// 3 au plus par série, les matières les moins récemment testées d'abord, une seule fois, hors de la mémoire de la Leçon.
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
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-qpoint-rev-'));
  const faux = path.join(dossier, 'faux-claude.sh');
  // Dans le dossier `point` d'une Leçon : questions-point.json de 4 questions du Kit (5 si la consigne parle de
  // rétention), sauf si le fichier témoin `echec` existe (exit 1). Les arguments de chaque tour sont notés dans `args`.
  await fs.writeFile(faux, `#!/bin/sh
COUT=',"total_cost_usd":0.2'
case "$(basename "$PWD")" in
  point)
    printf '%s\\n' "$(echo "$*" | tr '\\n' ' ')" >> '${dossier}'/args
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
# Tour de Leçon : le fichier témoin « objectifs » lui fait écrire un Objectif dans lesson.json.
[ -e '${dossier}/objectifs' ] && echo '{"objectifs":["Additionner des fractions"]}' > lesson.json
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
const J1 = '2026-11-24T10:00:00.000Z';
const J2 = '2026-11-25T10:00:00.000Z';
const revisions = (slug, maintenant, suite = '') => appel(`/api/eleves/${slug}/revisions${suite}`, 'GET', undefined, maintenant);
const repondre = (slug, lecon, q, maintenant, choisie = 1) => appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon, page: q.page, id: q.id, choisie }, maintenant);
const lecons = async (slug, id) => (await appel(`/api/eleves/${slug}/lecons/${id}`)).data;

test('Le jour de la confirmation rien ; le lendemain 3 questions du Point au plus, sans mémoire, jamais en « Encore des questions »', async () => {
  const slug = await eleve('QRev-Un');
  await confirmer(slug, [{ categorie: 'Français', notion: 'Le COD', etat: 'vu' }, { categorie: 'Sciences', notion: 'Les mélanges', etat: 'vu' }]);
  await preparationFinie(slug);
  const jour = (await revisions(slug, LUNDI)).data;
  assert.deepEqual([jour.dues, jour.questions.length], [0, 0], 'le jour de la confirmation');
  const lendemain = (await revisions(slug, J1)).data;
  assert.equal(lendemain.questions.length, 3, 'plafond de 3 par série');
  assert.equal(lendemain.dues, 8, 'huit questions du Point attendent');
  assert.ok(lendemain.questions.every((q) => q.point === true && q.prochaineRevision == null));
  assert.equal((await revisions(slug, J1, '?suite=1')).data.questions.length, 0);
});

test('Une question du Point répondue sort de la révision, son historique est gardé, la Leçon n’en est pas changée', async () => {
  const slug = await eleve('QRev-Deux');
  await confirmer(slug, [{ categorie: 'Français', notion: 'Le COD', etat: 'vu' }]);
  const { matieres: [m] } = await preparationFinie(slug);
  const avant = await lecons(slug, m.lecon);
  const [premiere] = (await revisions(slug, J1)).data.questions;
  const r = await repondre(slug, m.lecon, premiere, J1, 0);
  assert.equal(r.status, 200);
  assert.equal(r.data.juste, true);
  assert.equal(r.data.prochaineRevision, null, 'aucune mémoire');
  const apres = (await revisions(slug, J2)).data;
  assert.ok(!apres.questions.some((q) => q.id === premiere.id), 'servie une seule fois');
  assert.equal(apres.dues, 3);
  const lue = await lecons(slug, m.lecon);
  const sienne = lue.questions.find((q) => q.id === premiere.id);
  assert.deepEqual(sienne.journal.map((e) => [e.juste, e.origine]), [[true, 'revision']], 'historique gardé');
  assert.deepEqual([lue.maitrise, lue.objectifs, lue.questions.filter((q) => q.pourAcquis).length], [avant.maitrise, avant.objectifs, 0]);
  const leconsListe = (await appel('/api/eleves/' + slug + '/lecons', 'GET', undefined, J2)).data;
  assert.equal(JSON.stringify(leconsListe).includes('"questionsDues":1'), false);
});

test('Les matières les moins récemment testées d’abord', async () => {
  const slug = await eleve('QRev-Ordre');
  await confirmer(slug, [{ categorie: 'Français', notion: 'Le COD', etat: 'vu' }, { categorie: 'Sciences', notion: 'Les mélanges', etat: 'vu' }]);
  const prete = await preparationFinie(slug);
  const lecFr = prete.matieres.find((m) => m.categorie === 'Français').lecon;
  const lecSc = prete.matieres.find((m) => m.categorie === 'Sciences').lecon;
  await repondre(slug, lecFr, (await lecons(slug, lecFr)).questions[0], J1);
  const serie = (await revisions(slug, J2)).data.questions;
  assert.deepEqual(serie.map((q) => q.lecon), [lecSc, lecSc, lecSc], 'Sciences, jamais testée, passe avant Français');
});

test('Les réponses au Point alimentent l’alerte Matière à surveiller', async () => {
  const slug = await eleve('QRev-Alerte');
  await confirmer(slug, [{ categorie: 'Français', notion: 'Le COD', etat: 'vu' }]);
  const a = (await preparationFinie(slug)).matieres[0].lecon;
  await confirmer(slug, [{ categorie: 'Français', notion: 'Le COI', etat: 'vu' }], LUNDI_SUIVANT);
  const b = (await preparationFinie(slug, LUNDI_SUIVANT)).matieres[0].lecon;
  const toutes = [...(await lecons(slug, a)).questions.map((q) => [a, q]), ...(await lecons(slug, b)).questions.map((q) => [b, q])].slice(0, 6);
  assert.equal(toutes.length, 6);
  for (const [l, q] of toutes) assert.equal((await repondre(slug, l, q, '2026-12-01T10:00:00.000Z', 1)).data.juste, false);
  const parent = (await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, '2026-12-02T10:00:00.000Z')).data;
  assert.deepEqual(parent.alertes.matieres.map((x) => x.categorie), ['Français']);
});

test('Une Matière à soutenir réussie compte pour les Objectifs atteints, une question de veille jamais', async () => {
  await fs.writeFile(path.join(dossier, 'objectifs'), '');
  try {
    const slug = await eleve('QRev-Objectifs');
    await confirmer(slug, [{ categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu' }, { categorie: 'Français', notion: 'Le COD', etat: 'vu' }]);
    const prete = await preparationFinie(slug);
    const maths = prete.matieres.find((m) => m.categorie === 'Mathématiques').lecon;
    const francais = prete.matieres.find((m) => m.categorie === 'Français').lecon;
    for (const id of [maths, francais]) assert.equal((await appel(`/api/eleves/${slug}/lecons/${id}/messages`, 'POST', { texte: 'Bonjour' })).status, 200);
    for (const q of (await lecons(slug, francais)).questions) await repondre(slug, francais, q, J1, 0);
    assert.deepEqual((await lecons(slug, francais)).objectifs.map((o) => o.atteint), [false], 'la veille ne rend rien atteint');
    const qs = (await lecons(slug, maths)).questions;
    for (const q of qs.slice(0, 3)) await repondre(slug, maths, q, J1, 0);
    assert.deepEqual((await lecons(slug, maths)).objectifs.map((o) => o.atteint), [false], 'tant que les 4 questions ne sont pas répondues');
    await repondre(slug, maths, qs[3], J1, 0);
    const lue = await lecons(slug, maths);
    assert.deepEqual(lue.objectifs.map((o) => [o.atteint, o.retenu]), [[true, false]], 'atteint, jamais Retenu');
    assert.equal(lue.maitrise, null, 'la Maîtrise ne bouge pas');
    assert.equal(lue.scores.length, 0);
  } finally {
    await fs.rm(path.join(dossier, 'objectifs'), { force: true });
  }
});
