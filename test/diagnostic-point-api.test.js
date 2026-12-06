// Diagnostic par notion dans la Vue parent (#292, ticket #296) par l'API : « x justes sur y » (toutes réponses aux
// questions du Point, au Point ou en Révision du jour), « en attente », « non testée » ; pour toutes les matières ;
// le repère « Point raté deux semaines de suite » lit ce diagnostic ; rien ne bascule une matière en « à soutenir ».
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier;
const LUNDI = '2026-11-23T10:00:00.000Z'; // semaine 2026-W48
const LUNDI_SUIVANT = '2026-11-30T10:00:00.000Z'; // 2026-W49
const J1 = '2026-11-24T10:00:00.000Z';
const J2 = '2026-11-25T10:00:00.000Z';

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-diag-'));
  const faux = path.join(dossier, 'faux-claude.sh');
  // Dans le dossier `point` d'une Leçon : questions-point.json de 4 questions du Kit (5 si la consigne parle de
  // rétention), sauf si le fichier témoin `echec` existe (exit 1).
  await fs.writeFile(faux, `#!/bin/sh
COUT=',"total_cost_usd":0.2'
case "$(basename "$PWD")" in
  point)
    if [ -e '${dossier}/echec' ]; then echo '{"result":"raté","is_error":true'"$COUT"'}'; exit 1; fi
    N=4; case "$*" in *rétention*) N=5;; esac
    printf '{"objectifs":[],"questions":[' > questions-point.json
    i=1; while [ $i -le $N ]; do
      [ $i -gt 1 ] && printf ',' >> questions-point.json
      printf '{"id":"p%s","type":"qcm","enonce":"Combien font %s plus un texte ?","reponses":["A","B"],"bonne":0,"explication":"Parce que."}' $i $i >> questions-point.json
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
const lecons = async (slug, id) => (await appel(`/api/eleves/${slug}/lecons/${id}`)).data;
// choisie 0 = la bonne réponse, 1 = une erreur.
const repondre = (slug, lecon, q, maintenant, choisie) => appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon, page: q.page, id: q.id, choisie }, maintenant);
const parent = async (slug, maintenant) => (await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, maintenant)).data;

test('« x justes sur y » compte toutes les réponses, au Point comme en révision, pour une matière non soutenue ; « en attente » sans réponse', async () => {
  const slug = await eleve('Diag-Un');
  await confirmer(slug, [{ categorie: 'Français', notion: 'Le COD', etat: 'vu' }, { categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu' }]);
  const prete = await preparationFinie(slug);
  const francais = prete.matieres.find((m) => m.categorie === 'Français').lecon;
  const qs = (await lecons(slug, francais)).questions;
  await repondre(slug, francais, qs[0], LUNDI, 0);
  await repondre(slug, francais, qs[1], J1, 1);
  await repondre(slug, francais, qs[2], J1, 0);
  assert.deepEqual((await parent(slug, J1)).diagnostics.find((d) => d.categorie === 'Français'), { semaine: '2026-W48', categorie: 'Français', notion: 'Le COD', lecon: francais, etat: 'resultat', justes: 2, repondues: 3 });
  await repondre(slug, francais, qs[3], J2, 0);
  const vue = await parent(slug, J2);
  const [fr, maths] = ['Français', 'Mathématiques'].map((c) => vue.diagnostics.find((d) => d.categorie === c));
  assert.deepEqual([fr.etat, fr.justes, fr.repondues], ['resultat', 3, 4], 'toutes réponses comptées : Point et révisions');
  assert.deepEqual([maths.etat, maths.justes, maths.repondues], ['en-attente', 0, 0]);
  assert.equal(JSON.stringify(vue.diagnostics).includes('score'), false, 'aucune note');
});

test('Une matière dont la préparation a échoué deux fois est « non testée »', async () => {
  await fs.writeFile(path.join(dossier, 'echec'), '');
  try {
    const slug = await eleve('Diag-Echec');
    await confirmer(slug, [{ categorie: 'Sciences', notion: 'Les mélanges', etat: 'vu' }]);
    await preparationFinie(slug);
    assert.deepEqual((await parent(slug, J1)).diagnostics.map((d) => [d.categorie, d.etat, d.repondues]), [['Sciences', 'non-testee', 0]]);
  } finally {
    await fs.rm(path.join(dossier, 'echec'), { force: true });
  }
});

test('Deux semaines de suite sous 80 % : le repère lit le diagnostic ; rien ne bascule la matière', async () => {
  const slug = await eleve('Diag-Repere');
  await confirmer(slug, [{ categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu' }, { categorie: 'Français', notion: 'Le COD', etat: 'vu' }]);
  const a = await preparationFinie(slug);
  await confirmer(slug, [{ categorie: 'Mathématiques', notion: 'Les décimaux', etat: 'vu' }, { categorie: 'Français', notion: 'Le COI', etat: 'vu' }], LUNDI_SUIVANT);
  const b = await preparationFinie(slug, LUNDI_SUIVANT);
  const ids = (p, c) => p.matieres.find((m) => m.categorie === c).lecon;
  // Français (non soutenue) : 3 justes sur 4 chaque semaine.
  for (const [p, sem] of [[a, '2026-W48'], [b, '2026-W49']]) {
    const l = ids(p, 'Français');
    for (const [i, q] of (await lecons(slug, l)).questions.filter((x) => x.point.semaine === sem).entries()) await repondre(slug, l, q, '2026-12-01T10:00:00.000Z', i === 0 ? 1 : 0);
  }
  // Mathématiques : S48 à 1 sur 4 (25 %), S49 à 2 sur 4 (50 %).
  for (const [p, sem, bonnes] of [[a, '2026-W48', 1], [b, '2026-W49', 2]]) {
    const l = ids(p, 'Mathématiques');
    const qs = (await lecons(slug, l)).questions.filter((x) => x.point.semaine === sem);
    for (const [i, q] of qs.entries()) await repondre(slug, l, q, '2026-12-01T10:00:00.000Z', i < bonnes ? 0 : 1);
  }
  const vue = await parent(slug, '2026-12-02T10:00:00.000Z');
  const [maths] = vue.tendance;
  assert.equal(maths.categorie, 'Mathématiques');
  assert.equal(maths.deuxSemainesRatees, true);
  assert.deepEqual(maths.semaines.map((s) => [s.semaine, s.diagnostic.justes, s.diagnostic.repondues]), [['2026-W49', 2, 4], ['2026-W48', 1, 4]]);
  assert.deepEqual(vue.tendance.map((m) => m.categorie), ['Mathématiques'], 'Français reste non soutenue : seul le parent bascule');
  assert.equal(vue.diagnostics.filter((d) => d.categorie === 'Français').length, 2, 'diagnostic présent pour la matière non soutenue');
});
