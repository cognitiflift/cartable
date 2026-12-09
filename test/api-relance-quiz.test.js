// Quiz mal formé corrigé avant l'Élève (#328), par l'API HTTP avec un faux `claude` propre à ce fichier : à la fin d'un
// tour, l'appli relance une seule fois la même session (`--resume`) quand le quiz d'une page écrite est mal formé.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';
import { questionsIgnoreesDeLaPage } from '../lib/banque.js';

let serveur, base, dossier, eleves;

const quizTrous = (question) => JSON.stringify({ objectifs: [1], questions: [{ id: 't1', type: 'trous', enonce: 'Complète', explication: 'Le cratère.', ...question }] });
// Le cas de la spec : `{1}` et `banque` au lieu de `[mot]` et `intrus`.
const MAL_FORME = quizTrous({ texte: 'La {1} sort du cratère.', trous: ['lave'], banque: ['lave', 'neige'] });
const CORRIGE = quizTrous({ texte: 'La [lave] sort du cratère.', intrus: ['neige'] });

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-relance-'));
  eleves = path.join(dossier, 'eleves');
  // Faux `claude` : chaque tour écrit la page suivante de lessons/ et note « debut|fin <qui> <élève>/<leçon> » dans
  // `journal` (<qui> : lecon, ou preparation dans le dossier d'une page préparée). Son quiz `trous` est correct, ou mal
  // formé si le fichier `mal-forme-<qui>` existe. Une reprise (`--resume`) est la relance de correction : notée
  // « relance <qui> <élève>/<leçon> », ses arguments dans `args-relance` ; elle corrige la dernière page, sauf avec
  // `reste-mal-forme`, et échoue après un tour payé avec `echouer-relance`. Chaque appel coûte 0,25 $ et dure 1 s.
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, `#!/bin/sh
if [ "$(basename "$PWD")" = propositions ]; then
  echo '[]' > propositions.json
  echo '{"result":"ok","session_id":"s-prop","is_error":false}'
  exit 0
fi
LECON=$(basename "$(dirname "$(dirname "$PWD")")")/$(basename "$PWD")
if [ "$(basename "$(dirname "$PWD")")" = pages-preparees ]; then QUI=preparation; else QUI=lecon; fi
COUT='"total_cost_usd":0.25,"duration_ms":1000,"modelUsage":{"claude-opus-test":{"costUSD":0.25}}'
case "$*" in *--resume*)
  echo "relance $QUI $LECON" >> '${dossier}/journal'
  printf '%s\\n' "$@" > '${dossier}/args-relance'
  while [ -e '${dossier}/attendre-relance' ]; do sleep 0.05; done
  if [ -e '${dossier}/echouer-relance' ]; then
    echo '{"result":"Erreur","is_error":true,'"$COUT"'}'
    exit 0
  fi
  DERNIERE=$(ls lessons | grep '\\.html$' | sort | tail -1)
  [ -e '${dossier}/reste-mal-forme' ] || cat > "lessons/$DERNIERE" <<'FIN'
<p>corrigée</p>
<script type="application/json" id="cartable-quiz">${CORRIGE}</script>
FIN
  echo '{"result":"Corrigé.","session_id":"s-reprise","is_error":false,'"$COUT"'}'
  exit 0
esac
echo "debut $QUI $LECON" >> '${dossier}/journal'
mkdir -p lessons
N=$(( $(ls lessons | grep -c '\\.html$') + 1 ))
echo '{"titre":"Les volcans","categorie":"Sciences","objectifs":["Nommer les parties d’un volcan","Expliquer une éruption"]}' > lesson.json
if [ -e '${dossier}/mal-forme-'$QUI ]; then QUIZ='${MAL_FORME}'; else QUIZ='${CORRIGE}'; fi
if [ $N = 1 ]; then QUIZ=$(printf '%s' "$QUIZ" | sed 's/^{/{"pretest":true,/'); fi
cat > lessons/000$N-page.html <<FIN
<p>$QUI</p>
<script type="application/json" id="cartable-quiz">$QUIZ</script>
FIN
echo "fin $QUI $LECON" >> '${dossier}/journal'
echo '{"result":"Page '$N' ('$QUI')","session_id":"s-'$N'","is_error":false,'"$COUT"'}'
`, { mode: 0o755 });
  serveur = await lancerServeur({
    env: { CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier, ELEVES_DIR: eleves, CARTABLE_PREPARATION: '1', CARTABLE_HORLOGE_INJECTABLE: '1' },
  });
  base = `http://localhost:${serveur.port}`;
});

after(async () => {
  serveur.arreter();
  await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const appel = async (url, method = 'GET', body) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => null) };
};

const attendreQue = async (condition) => {
  for (let i = 0; i < 200; i++) {
    if (await condition()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return false;
};
// Fichiers de réglage du faux `claude` présents le temps de `fn()`.
async function avec(fichiers, fn) {
  for (const f of fichiers) await fs.writeFile(path.join(dossier, f), '');
  try {
    return await fn();
  } finally {
    for (const f of fichiers) await fs.rm(path.join(dossier, f), { force: true });
  }
}

const lignes = async (cle) => (await fs.readFile(path.join(dossier, 'journal'), 'utf8').catch(() => '')).split('\n').filter((l) => l.endsWith(` ${cle}`));
const relances = async (cle, qui = 'lecon') => (await lignes(cle)).filter((l) => l === `relance ${qui} ${cle}`).length;
const pageServie = async (slug, id, page) => (await fetch(`${base}/fichiers/${slug}/${id}/lessons/${page}`)).text();
const etat = async (slug, id) => JSON.parse(await fs.readFile(path.join(eleves, slug, 'lecons', id, 'etat.json'), 'utf8'));
const coutsDe = async (slug, id) => (await appel(`/api/eleves/${slug}/couts`)).data.lecons.find((l) => l.id === id);

let numero = 0;
async function nouvelEleve() {
  const pseudo = `Relance-${++numero}`;
  await appel('/api/eleves', 'POST', { pseudo, age: 10, niveau: 'Primaire 5' });
  return pseudo.toLowerCase();
}
const nouvelleLecon = async (slug) => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les volcans' }));

test('Quiz mal formé : une seule relance de la même session, la page servie est corrigée et le Coût compte avec le tour', async () => {
  const slug = await nouvelEleve();
  const cree = await avec(['mal-forme-lecon'], () => nouvelleLecon(slug));
  assert.equal(cree.status, 201);
  const { id } = cree.data;
  const cle = `${slug}/${id}`;

  assert.equal(await relances(cle), 1);
  const message = await fs.readFile(path.join(dossier, 'args-relance'), 'utf8');
  assert.match(message, /^-p\nQuiz à corriger dans les pages que tu viens d'écrire/);
  assert.match(message, /\n- 0001-page\.html, t1 : question « trous » mal formée/);
  assert.match(message, /\n--resume\ns-1\n/);

  const page = await pageServie(slug, id, '0001-page.html');
  assert.match(page, /corrigée/);
  assert.deepEqual(questionsIgnoreesDeLaPage(page), []);
  assert.deepEqual((await etat(slug, id)).questionsIgnorees, []);
  // Le message de l'Élève reste celui du tour, pas la réponse de la relance.
  assert.equal(cree.data.messages.at(-1).texte, 'Page 1 (lecon)');

  const couts = await coutsDe(slug, id);
  assert.equal(couts.parTache.premiereSeance.tours, 1);
  assert.equal(couts.parTache.premiereSeance.coutUsd, 0.5);
  assert.equal(couts.parTache.premiereSeance.dureeMs, 2000);
});

test('Quiz encore mal formé après la relance : la page part sans deuxième relance, et reste signalée au tour suivant', async () => {
  const slug = await nouvelEleve();
  const cree = await avec(['mal-forme-lecon', 'reste-mal-forme'], () => nouvelleLecon(slug));
  assert.equal(cree.status, 201);
  const { id } = cree.data;
  assert.equal(await relances(`${slug}/${id}`), 1);
  assert.notDeepEqual(questionsIgnoreesDeLaPage(await pageServie(slug, id, '0001-page.html')), []);
  assert.ok((await etat(slug, id)).questionsIgnorees.some((q) => q.page === '0001-page.html' && q.id === 't1'));
  assert.equal((await coutsDe(slug, id)).parTache.premiereSeance.tours, 1);
});

test('Relance ratée : la page part comme avant, et le Coût de la relance compte avec le tour', async () => {
  const slug = await nouvelEleve();
  const cree = await avec(['mal-forme-lecon', 'echouer-relance'], () => nouvelleLecon(slug));
  assert.equal(cree.status, 201);
  const { id } = cree.data;
  assert.equal(await relances(`${slug}/${id}`), 1);
  assert.ok((await etat(slug, id)).questionsIgnorees.some((q) => q.id === 't1'));
  const couts = await coutsDe(slug, id);
  assert.equal(couts.parTache.premiereSeance.tours, 1);
  assert.equal(couts.parTache.premiereSeance.coutUsd, 0.5);
});

test('Page préparée au quiz mal formé : relancée de la même façon dans son dossier, puis adoptée corrigée', async () => {
  const slug = await nouvelEleve();
  const { id } = (await nouvelleLecon(slug)).data;
  const cle = `${slug}/${id}`;
  const url = `/api/eleves/${slug}/lecons/${id}`;
  // Pages correctes : aucune relance.
  assert.equal(await relances(cle), 0);
  await appel(`${url}/scores`, 'POST', { score: 50, page: '0001-page.html', pretest: true });
  await appel(`${url}/retours`, 'POST', { score: 50, pretest: true });
  const preparations = async () => (await lignes(cle)).filter((l) => l === `debut preparation ${cle}`).length;
  const suite = await avec(['mal-forme-preparation'], async () => {
    const avant = await preparations();
    assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'commencer' })).status, 200);
    // Préparation de la page 3 lancée en arrière-plan ; le rebond suivant l'attend, relance comprise.
    for (let i = 0; i < 200 && (await preparations()) === avant; i++) await new Promise((r) => setTimeout(r, 25));
    await appel(`${url}/scores`, 'POST', { score: 90, page: '0002-page.html' });
    await appel(`${url}/retours`, 'POST', { score: 90 });
    return appel(`${url}/rebonds`, 'POST', { action: 'suivante' });
  });
  assert.equal(suite.status, 200);
  assert.deepEqual(suite.data.pages, ['0001-page.html', '0002-page.html', '0003-page.html']);
  assert.equal(await relances(cle), 0);
  assert.equal(await relances(cle, 'preparation'), 1);
  assert.match(await fs.readFile(path.join(dossier, 'args-relance'), 'utf8'), /\n--resume\ns-3\n/);
  const page = await pageServie(slug, id, '0003-page.html');
  assert.match(page, /corrigée/);
  assert.deepEqual(questionsIgnoreesDeLaPage(page), []);
  assert.equal(suite.data.messages.at(-1).texte, 'Page 3 (preparation)');
  const couts = await coutsDe(slug, id);
  assert.equal(couts.parTache.rebond.tours, 2); // commencer, puis la page préparée relancée
  assert.equal(couts.parTache.rebond.coutUsd, 0.75);
});

const etape = async (slug) => (await appel(`/api/eleves/${slug}/tour`)).data;

test('Étape du tour (#330) : ecrit pendant l\'écriture, relit pendant la relance, puis plus rien', async () => {
  const slug = await nouvelEleve();
  assert.equal(await etape(slug), null);
  await fs.writeFile(path.join(dossier, 'mal-forme-lecon'), '');
  await fs.writeFile(path.join(dossier, 'attendre-relance'), '');
  try {
    const creation = nouvelleLecon(slug);
    assert.ok(await attendreQue(async () => (await etape(slug))?.etape === 'relit'), 'étape relit attendue');
    assert.equal((await etape(slug)).etape, 'relit');
    await fs.rm(path.join(dossier, 'attendre-relance'), { force: true });
    assert.equal((await creation).status, 201);
  } finally {
    await fs.rm(path.join(dossier, 'mal-forme-lecon'), { force: true });
    await fs.rm(path.join(dossier, 'attendre-relance'), { force: true });
  }
  assert.equal(await etape(slug), null);
});

test('Étape du tour (#330) : la relance d\'une Page préparée ne change pas l\'étape', async () => {
  const slug = await nouvelEleve();
  const { id } = (await nouvelleLecon(slug)).data;
  const cle = `${slug}/${id}`;
  const url = `/api/eleves/${slug}/lecons/${id}`;
  await appel(`${url}/scores`, 'POST', { score: 50, page: '0001-page.html', pretest: true });
  await appel(`${url}/retours`, 'POST', { score: 50, pretest: true });
  await fs.writeFile(path.join(dossier, 'mal-forme-preparation'), '');
  await fs.writeFile(path.join(dossier, 'attendre-relance'), '');
  try {
    const avant = (await lignes(cle)).filter((l) => l === `debut preparation ${cle}`).length;
    assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'commencer' })).status, 200);
    // La préparation écrit sa page, puis sa relance attend le témoin : l'Élève n'attend aucun tour.
    assert.ok(await attendreQue(() => fs.access(path.join(dossier, 'args-relance')).then(async () => (await relances(cle, 'preparation')) > 0, () => false)));
    assert.equal(await etape(slug), null);
  } finally {
    await fs.rm(path.join(dossier, 'mal-forme-preparation'), { force: true });
    await fs.rm(path.join(dossier, 'attendre-relance'), { force: true });
  }
  await attendreQue(async () => (await lignes(cle)).some((l) => l === `fin preparation ${cle}`));
});
