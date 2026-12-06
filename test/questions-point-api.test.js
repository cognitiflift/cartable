// Questions du Point (#292, ticket #293) par l'API : à la confirmation du Point, l'appli prépare en arrière-plan, sans clic,
// les questions de chaque matière vue (tâche `questionsPoint`, Opus), les range dans la Banque de la Leçon du chapitre
// avec leur marqueur de Point, et marque « non testée » une matière dont deux tours échouent.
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
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-qpoint-'));
  const faux = path.join(dossier, 'faux-claude.sh');
  // Dans le dossier `point` d'une Leçon : questions-point.json de 4 questions du Kit (5 si la consigne parle de
  // rétention), sauf si le fichier témoin `echec` existe (exit 1). Les arguments de chaque tour sont notés dans `args`.
  await fs.writeFile(faux, `#!/bin/sh
COUT=',"total_cost_usd":0.2'
case "$(basename "$PWD")" in
  point)
    printf '%s\\n' "$(echo "$*" | tr '\\n' ' ')" >> '${dossier}'/args
    if [ -e '${dossier}/echec' ]; then echo '{"result":"raté","is_error":true'"$COUT"'}'; exit 1; fi
    [ -e '${dossier}/lent' ] && sleep 0.4
    N=4; case "$*" in *rétention*) N=5;; esac
    printf '{"objectifs":[],"questions":[' > questions-point.json
    i=1; while [ $i -le $N ]; do
      [ $i -gt 1 ] && printf ',' >> questions-point.json
      OBJ=''; case "$*" in *"Objectif 1 :"*) OBJ=',"objectifs":[1]';; esac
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

test('Confirmer le Point prépare les questions de chaque matière vue : Opus, 4 questions marquées, Leçon sans page, coût, Vue parent', async () => {
  await raz();
  const slug = await eleve('QPoint-Un');
  const r = await confirmer(slug, [
    { categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu' },
    { categorie: 'Français', notion: 'Le COD', etat: 'vu' },
    { categorie: 'Sciences', etat: 'rien' },
  ]);
  assert.equal(r.status, 200);
  const point = await preparationFinie(slug);
  const [maths, francais, sciences] = point.matieres;
  assert.deepEqual([maths.preparation, francais.preparation, sciences.preparation ?? null], ['prete', 'prete', null]);
  assert.ok(maths.lecon && francais.lecon, 'chaque matière vue a une Leçon, soutenue ou non');

  const lus = await tours();
  assert.equal(lus.length, 2);
  assert.ok(lus.every((t) => /--model opus/.test(t)), lus[0]);

  const lecon = (await appel(`/api/eleves/${slug}/lecons/${maths.lecon}`)).data;
  assert.equal(lecon.pages.length, 0, 'sans Page de leçon visible');
  assert.equal(lecon.questions.length, 4);
  assert.ok(lecon.questions.every((q) => q.point.semaine === '2026-W48' && q.point.categorie === 'Mathématiques' && q.point.role === 'soutenir' && !q.point.reserve));
  assert.ok(lecon.questions.every((q) => q.horsRevision !== true), 'une question qui dit « texte » reste servable');
  const lecFr = (await appel(`/api/eleves/${slug}/lecons/${francais.lecon}`)).data;
  assert.deepEqual(lecFr.questions.map((q) => [q.point.role, Boolean(q.point.reserve)]), [['veille', false], ['veille', false], ['veille', true], ['veille', true]]);

  const couts = (await appel(`/api/eleves/${slug}/couts`)).data;
  assert.equal(couts.parTache.questionsPoint.tours, 2);
  assert.equal(couts.lecons.find((l) => l.id === maths.lecon).parTache.questionsPoint.tours, 1);

  const parent = (await appel(`/api/eleves/${slug}/parent`)).data;
  assert.deepEqual(parent.diagnostics.map((d) => [d.categorie, d.etat]).sort(), [['Français', 'en-attente'], ['Mathématiques', 'en-attente']]);
});

test('Un second Point reprend la notion de la semaine précédente : question de rétention en plus', async () => {
  await raz();
  const slug = await eleve('QPoint-Retention');
  await confirmer(slug, [{ categorie: 'Français', notion: 'Le COD', etat: 'vu' }]);
  await preparationFinie(slug);
  await raz();
  await confirmer(slug, [{ categorie: 'Français', notion: 'Le COI', etat: 'vu' }], LUNDI_SUIVANT);
  const point = await preparationFinie(slug, LUNDI_SUIVANT);
  assert.equal((await tours()).filter((t) => /rétention/.test(t)).length, 1, 'la rétention est demandée dans le tour de la matière');
  const lecon = (await appel(`/api/eleves/${slug}/lecons/${point.matieres[0].lecon}`)).data;
  assert.equal(lecon.questions.filter((q) => q.point.role === 'retention').length, 1);
  assert.equal(new Set(lecon.questions.map((q) => `${q.page}#${q.id}`)).size, lecon.questions.length);
});

test('Deux échecs de suite : une relance, puis la matière est « non testée » pour la semaine, et la Vue parent le dit', async () => {
  await raz();
  await fs.writeFile(path.join(dossier, 'echec'), '');
  try {
    const slug = await eleve('QPoint-Echec');
    await confirmer(slug, [{ categorie: 'Français', notion: 'Le COD', etat: 'vu' }]);
    const point = await preparationFinie(slug);
    assert.equal(point.matieres[0].preparation, 'non-testee');
    assert.equal((await tours()).length, 2, 'un tour, puis une relance');
    assert.equal((await appel(`/api/eleves/${slug}/couts`)).data.parTache.questionsPoint.tours, 2);
    const parent = (await appel(`/api/eleves/${slug}/parent`)).data;
    assert.deepEqual(parent.diagnostics.map((d) => [d.categorie, d.etat]), [['Français', 'non-testee']]);
  } finally {
    await fs.rm(path.join(dossier, 'echec'), { force: true });
  }
});

test('Les Objectifs de la Leçon vont au prof, qui rattache chaque question à l\'un d\'eux (US 28) ; sans Objectif, rien à rattacher', async () => {
  await raz();
  const slug = (await appel('/api/eleves', 'POST', { pseudo: 'QPoint-Objectifs', age: 12, niveau: 'Secondaire 1' })).data.slug;
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Sciences', soutenir: true });
  const cree = await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: 's1-sciences-10', cadrage: { deja: 'un-peu' } });
  assert.equal(cree.status, 201);
  await confirmer(slug, [{ categorie: 'Sciences', notion: 'Soluté et solvant', etat: 'vu' }, { categorie: 'Français', notion: 'Le COD', etat: 'vu' }]);
  const point = await preparationFinie(slug);
  const [sciences, francais] = point.matieres;
  assert.equal(sciences.lecon, cree.data.id);
  const [tourSciences, tourFrancais] = (await tours()).sort((a) => (/Soluté/.test(a) ? -1 : 1));
  assert.match(tourSciences, /Objectif 1 : Distinguer un mélange/);
  assert.doesNotMatch(tourFrancais, /Objectif 1 :/);
  const rattachees = (await appel(`/api/eleves/${slug}/lecons/${sciences.lecon}`)).data.questions;
  assert.ok(rattachees.length && rattachees.every((q) => q.contenu.objectifs?.includes(1)), 'chaque question garde son Objectif');
  const sansObjectif = (await appel(`/api/eleves/${slug}/lecons/${francais.lecon}`)).data.questions;
  assert.ok(sansObjectif.every((q) => !q.contenu.objectifs?.length));
});

test('Le Point de la semaine suivante confirmé pendant la préparation de la précédente est préparé aussi', async () => {
  await raz();
  const slug = await eleve('QPoint-Enchaine');
  await fs.writeFile(path.join(dossier, 'lent'), '');
  try {
    await confirmer(slug, [{ categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu' }, { categorie: 'Français', notion: 'Le COD', etat: 'vu' }]);
    await confirmer(slug, [{ categorie: 'Sciences', notion: 'Les volcans', etat: 'vu' }], LUNDI_SUIVANT); // la boucle de W48 tourne encore
    const suivante = await preparationFinie(slug, LUNDI_SUIVANT);
    assert.equal(suivante.matieres.find((m) => m.notion).preparation, 'prete');
    const precedente = (await appel(`/api/eleves/${slug}/point`, 'GET', undefined, LUNDI)).data.cetteSemaine;
    assert.ok(precedente.matieres.every((m) => m.preparation === 'prete'));
  } finally {
    await fs.rm(path.join(dossier, 'lent'), { force: true });
  }
});
