// Migration du Point au démarrage (#299, lib/migration-point.js) : le serveur démarre sur un dossier `eleves/` à l'ancien
// format (sondage à 1 question répondu, page de Matière à soutenir, `dur`, `sondage`, matières vues sans questions cette
// semaine) et le passe au nouveau avant d'écouter ; un second démarrage ne change rien. Le dossier de l'Élève est préparé à
// la main, à l'ancien format : c'est tout ce que ce test sait de la forme des fichiers.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';
import { createStore } from '../lib/store.js';
import { semaineDe } from '../lib/point-semaine.js';

let dossier, eleves, faux, serveur, base, slug;
const ids = {};

const quiz = (...questions) => ({ objectifs: [], questions: questions.map((id) => ({ id, type: 'qcm', enonce: `Question ${id} ?`, reponses: ['A', 'B'], bonne: 0, explication: 'Parce que.' })) });
const page = (q) => `<h1>Point</h1><script type="application/json" id="cartable-quiz">${JSON.stringify(q)}</script>`;
const reponse = (juste) => ({ date: '2026-10-01T10:00:00.000Z', juste, origine: 'quiz' });
const entree = (id, q, journal = []) => ({ id, page: '0001-point.html', contenu: { enonce: `Question ${id} ?`, reponses: ['A', 'B'], bonne: 0, objectifs: [] }, journal, lienFigure: true, ...q });

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-migration-'));
  eleves = path.join(dossier, 'eleves');
  faux = path.join(dossier, 'faux-claude.sh');
  // Dossier `point` d'une Leçon : questions-point.json de 4 questions ; chaque tour est noté dans `args`.
  await fs.writeFile(faux, `#!/bin/sh
case "$(basename "$PWD")" in
  point)
    echo tour >> '${dossier}'/args
    printf '{"objectifs":[],"questions":[' > questions-point.json
    i=1; while [ $i -le 4 ]; do
      [ $i -gt 1 ] && printf ',' >> questions-point.json
      printf '{"id":"p%s","type":"qcm","enonce":"Combien font %s plus un ?","reponses":["A","B"],"bonne":0,"explication":"Parce que."}' $i $i >> questions-point.json
      i=$((i+1))
    done
    printf ']}' >> questions-point.json
    echo '{"result":"ok","session_id":"s-qp","is_error":false,"total_cost_usd":0.2}'
    exit 0;;
esac
echo '{"result":"Bonjour !","session_id":"s-1","is_error":false,"total_cost_usd":0.1}'
`, { mode: 0o755 });

  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Migration-Point', age: 12, niveau: 'Secondaire 1' })).slug;
  await fs.writeFile(path.join(eleves, slug, 'bulletins.json'), JSON.stringify({ bulletins: [], matieresASoutenir: ['Mathématiques'] }));

  // Une Leçon de l'ancien Point : le message « 🗓️ Point de la semaine : … » puis la page écrite par le prof, son quiz, sa Banque.
  const lecon = async (nom, categorie, notion, { html, banque, objectifs = [], scores, ordinaire }) => {
    const { id } = await store.creerLecon(slug, { sujet: notion, mode: 'libre', ...(!ordinaire && { point: { categorie, notion } }) });
    const dir = path.join(eleves, slug, 'lecons', id);
    await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: notion, categorie, objectifs }));
    if (scores) {
      const etat = JSON.parse(await fs.readFile(path.join(dir, 'etat.json'), 'utf8'));
      await fs.writeFile(path.join(dir, 'etat.json'), JSON.stringify({ ...etat, scores, scoresCommentes: scores.length }));
    }
    if (notion && html) {
      await store.enregistrerTour(slug, id, { question: `🗓️ Point de la semaine : ${notion}`, reponse: 'Bonjour !' });
      await fs.mkdir(path.join(dir, 'lessons'), { recursive: true });
      await fs.writeFile(path.join(dir, 'lessons', '0001-point.html'), html);
      await fs.writeFile(path.join(dir, 'questions.json'), JSON.stringify(banque));
    }
    ids[nom] = id;
  };
  const score = (page, objectifs) => ({ page, score: 100, date: '2026-10-01T10:00:00.000Z', objectifs });
  await lecon('sciences', 'Sciences', 'Les mélanges', { html: page(quiz('s1')), objectifs: ['Séparer un mélange'], scores: [score('0001-point.html', [1])], banque: { '0001-point.html#s1': entree('s1', {}, [reponse(false)]) } });
  await lecon('maths', 'Mathématiques', 'Les fractions', {
    html: page(quiz('m1', 'm2', 'm3', 'm4')),
    banque: { '0001-point.html#m1': entree('m1', {}, [reponse(true)]), '0001-point.html#m2': entree('m2', {}, [reponse(false)]), '0001-point.html#m3': entree('m3', {}) },
  });
  await lecon('francais', 'Français', 'Le COD', {});
  // Leçon ordinaire (sans marqueur de Point) où le sondage a écrit sa page ; et Leçon ordinaire dont la page de 3 questions
  // n'a rien d'un sondage : celle-là n'est ni retirée ni marquée Point. Semaine passée : rien à préparer.
  await lecon('histoire', 'Histoire', 'Les Romains', { ordinaire: true, html: page(quiz('h1')), banque: { '0001-point.html#h1': entree('h1', {}, [reponse(true)]) } });
  await lecon('geo', 'Géographie', 'Les cartes', { ordinaire: true, html: page(quiz('g1', 'g2', 'g3')),
    banque: { '0001-point.html#g1': entree('g1', {}, [reponse(true)]), '0001-point.html#g2': entree('g2', {}, [reponse(true)]), '0001-point.html#g3': entree('g3', {}, [reponse(true)]) } });
  const sansLecon = {}; // matière vue sans Leçon : l'appli lui en ouvre une, sans page

  const semaine = semaineDe(Date.now());
  const date = new Date(Date.now() - 60_000).toISOString();
  const passee = new Date(Date.now() - 14 * 86_400_000).toISOString();
  await fs.writeFile(path.join(eleves, slug, 'point.json'), JSON.stringify({
    points: [{
      semaine: semaineDe(Date.now() - 14 * 86_400_000), date: passee,
      matieres: [
        { categorie: 'Histoire', notion: 'Les Romains', questions: true, veille: true, lecon: ids.histoire },
        { categorie: 'Géographie', notion: 'Les cartes', questions: true, veille: true, lecon: ids.geo },
      ],
    }, {
      semaine, date,
      matieres: [
        { categorie: 'Sciences', notion: 'Les mélanges', questions: true, veille: true, lecon: ids.sciences, sondage: { reste: 2 } },
        { categorie: 'Mathématiques', notion: 'Les fractions', questions: true, lecon: ids.maths },
        { categorie: 'Français', notion: 'Le COD', questions: false, veille: true, lecon: ids.francais },
        { categorie: 'Langue moderne', notion: 'Le présent', questions: false, ...sansLecon },
        { categorie: 'FHGES', notion: null, questions: false },
      ],
      dur: ['Sciences'], reportees: ['FHGES'],
    }],
  }));
});

after(async () => {
  serveur?.arreter();
  await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const demarrer = async () => {
  serveur = await lancerServeur({ env: { CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier, ELEVES_DIR: eleves, CARTABLE_HORLOGE_INJECTABLE: '1', CARTABLE_PREPARATION: '0' } });
  base = `http://localhost:${serveur.port}`;
};
const appel = async (url, maintenant) => {
  const r = await fetch(base + `/api/eleves/${slug}${url}`, { headers: { 'X-Cartable-Maintenant': maintenant ?? new Date().toISOString() } });
  return r.json();
};
const tours = async () => (await fs.readFile(path.join(dossier, 'args'), 'utf8').catch(() => '')).split('\n').filter(Boolean).length;
async function preparationFinie() {
  for (let i = 0; i < 400; i++) {
    const { cetteSemaine } = await appel('/point');
    if (cetteSemaine.matieres.filter((m) => m.notion).every((m) => m.preparation === 'prete' || m.preparation === 'non-testee')) return cetteSemaine;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('Préparation jamais finie');
}
const photo = async () => {
  const point = await appel('/point');
  const lecons = await Promise.all(Object.values(ids).map((id) => appel(`/lecons/${id}`)));
  return JSON.stringify({ point: point.cetteSemaine, lecons: lecons.map((l) => [l.id, l.pages, l.questions.map((q) => [q.id, q.point, q.journal.length])]), couts: (await appel('/couts')).parTache });
};

test('Démarrage sur l’ancien format : questions marquées Point, sondage retiré, matières sans questions mises en préparation', async () => {
  await demarrer();
  const cette = await preparationFinie();
  const [sciences, maths, francais, langue, fhges] = cette.matieres;

  // Plus rien de l'ancien Point dans le fichier.
  assert.equal(cette.dur, undefined);
  assert.equal(cette.reportees, undefined);
  assert.ok(cette.matieres.every((m) => !('questions' in m) && !('sondage' in m)));
  assert.deepEqual([sciences.preparation, maths.preparation, francais.preparation, langue.preparation], ['prete', 'prete', 'prete', 'prete']);
  assert.equal(fhges.preparation, undefined, 'une matière sans notion reste sans questions');

  // Sondage à 1 question répondu : sa page est retirée, la question reste, marquée Point, historique gardé ; la Leçon dit « Commencer ».
  const s = await appel(`/lecons/${ids.sciences}`);
  assert.deepEqual([s.pages, s.messages], [[], []], 'sans page ni message : « Commencer »');
  assert.deepEqual(s.questions.map((q) => [q.id, q.point.role, q.point.semaine, q.journal.length]), [['s1', 'veille', semaineDe(Date.now()), 1]]);
  // Le score de la page retirée part avec elle : l'Objectif qu'il allumait ne l'est plus.
  assert.deepEqual([s.scores, s.objectifs.map((o) => o.atteint)], [[], [false]]);

  // Leçon ordinaire dont le sondage est retiré : elle porte le marqueur de Point, donc « Commencer ».
  const h = await appel(`/lecons/${ids.histoire}`);
  assert.deepEqual([h.pages, h.messages, Boolean(h.point)], [[], [], true]);
  // Page de 3 questions qui n'a rien d'un sondage : ni retirée ni marquée Point.
  const g = await appel(`/lecons/${ids.geo}`);
  assert.equal(g.pages.length, 1);
  assert.ok(g.questions.every((q) => !q.point));

  // Matière à soutenir : la page reste ; répondues, ses questions sortent de la révision avec leur historique.
  const m = await appel(`/lecons/${ids.maths}`);
  assert.equal(m.pages.length, 1);
  assert.deepEqual(m.questions.map((q) => [q.id, Boolean(q.point), q.journal.length]), [['m1', true, 1], ['m2', true, 1], ['m3', true, 0]]);
  assert.ok(m.questions.every((q) => q.point.role === 'soutenir'));

  // Matières vues sans questions cette semaine : la préparation s'est mise en file (Français, et Langue moderne avec sa Leçon neuve).
  assert.equal(await tours(), 2);
  assert.ok(langue.lecon && langue.lecon !== francais.lecon);
  const neuve = await appel(`/lecons/${langue.lecon}`);
  assert.deepEqual([neuve.pages.length, neuve.questions.length], [0, 4]);
  assert.equal((await appel('/couts')).parTache.questionsPoint.tours, 2);

  // Révisions du jour (deux jours plus tard) : les questions du Point jamais répondues seulement.
  const revisions = await appel('/revisions', new Date(Date.now() + 2 * 86_400_000).toISOString());
  assert.equal(revisions.dues, 1 + 4 + 4 + 3, 'm3, les 4 du Français, les 4 de Langue moderne, les 3 questions ordinaires de Géographie');
  assert.ok(!revisions.questions.some((q) => ['s1', 'm1', 'm2'].includes(q.id)));
});

test('Second démarrage : rien ne change, aucun nouveau tour', async () => {
  const avant = await photo();
  const toursAvant = await tours();
  serveur.arreter();
  await new Promise((r) => serveur.processus.once('exit', r));
  await demarrer();
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(await photo(), avant);
  assert.equal(await tours(), toursAvant);
});
