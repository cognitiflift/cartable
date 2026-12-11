// Lacune et Leçon suggérée (#292, ticket #297) par l'API : au moins 2 erreurs et moins de 60 % font apparaître une
// suggestion ; 2 au plus, les plus récentes d'abord ; elle disparaît après une page terminée (suivie) ou 2 semaines
// (expirée) ; la Vue parent la montre ; la page écrite ensuite reçoit les questions du Point ratées.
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
const PLUS_15_JOURS = '2026-12-09T10:00:00.000Z';

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-lacune-'));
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
printf '%s\\n----\\n' "$*" >> '${dossier}/prompts.txt'
# Tour de Leçon : le fichier témoin « page » lui fait écrire une page (lessons/0001-page.html).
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


// Prépare un Point avec une notion par matière et répond : `reponses` = bonnes réponses sur les 4 questions (les autres fausses).
async function pointAvecLacune(pseudo, notions, bonnes) {
  const slug = await eleve(pseudo);
  await confirmer(slug, notions.map(([categorie, notion]) => ({ categorie, notion, etat: 'vu' })));
  const prete = await preparationFinie(slug);
  const ids = {};
  for (const [categorie, , n, instant] of notions.map((x, i) => [...x, bonnes[i]]).map(([c, no, n], i) => [c, no, n, [LUNDI, J1, J2][i]])) {
    const id = prete.matieres.find((m) => m.categorie === categorie).lecon;
    ids[categorie] = id;
    for (const [i, q] of (await lecons(slug, id)).questions.entries()) await repondre(slug, id, q, instant, i < n ? 0 : 1);
  }
  return { slug, ids };
}
// Les suggestions actives (sans issue) : la Lacune se lit dans le diagnostic de la Vue parent (plus d'encart sur l'accueil, ADR 0008).
const accueil = async (slug, maintenant) => (await parent(slug, maintenant)).diagnostics.filter((d) => d.suggestion && !d.suggestion.issue);

test('Lacune : 2 erreurs sur 4 (50 %) suggèrent la Leçon ; 1 erreur sur 4, ou 60 % pile, non', async () => {
  const a = await pointAvecLacune('Lac-Un', [['Français', 'Les structures de textes']], [2]);
  const sug = await accueil(a.slug, J2);
  assert.deepEqual(sug.map((s) => [s.categorie, s.notion, s.lecon]), [['Français', 'Les structures de textes', a.ids['Français']]]);
  const b = await pointAvecLacune('Lac-Deux', [['Français', 'Le COD']], [3]);
  assert.deepEqual(await accueil(b.slug, J2), [], '1 erreur sur 4 : pas de lacune');
  // 3 justes sur 5 = 60 % avec 2 erreurs : une réponse de plus à une question, pas une lacune.
  const c = await pointAvecLacune('Lac-Trois', [['Français', 'Le COI']], [3]);
  const qs = (await lecons(c.slug, c.ids['Français'])).questions;
  await repondre(c.slug, c.ids['Français'], qs[0], J2, 1); // 3 justes sur 5 : 2 erreurs, 60 % pile
  assert.deepEqual(await accueil(c.slug, J2), [], '60 % pile : pas une lacune');
});

test('Recommandations du prof : la Lacune est recommandée sans sa raison ; une page terminée la fait disparaître', async () => {
  const { slug, ids } = await pointAvecLacune('Lac-Reco', [['Français', 'Le COD']], [1]);
  // Le Point de la semaine a aussi vu la notion en classe (raison dite) ; la Lacune, elle, n'est jamais dite. Les Bilans des Matières à soutenir (#340) sont à part.
  const lire = async () => ({ recommandations: (await appel(`/api/eleves/${slug}/recommandations`, 'GET', undefined, J2)).data.recommandations.filter((r) => r.cible.startsWith('lecon:')) });
  assert.deepEqual((await lire()).recommandations, [{ cible: `lecon:${ids['Français']}`, lecon: ids['Français'], action: 'continuer', libelle: 'Le COD : on le revoit ensemble ?', raison: 'Vu en classe lundi', nouveau: false, faite: false }]);
  const bilan = (await appel(`/api/eleves/${slug}/recommandations`, 'GET', undefined, J2)).data.recommandations.find((r) => r.cible === 'bilan:Mathématiques');
  assert.deepEqual([bilan.action, bilan.creation, bilan.raison, bilan.libelle], ['bilan', { bilan: 'Mathématiques' }, null, 'Ton point de départ en Mathématiques'], 'Matière à soutenir sans Bilan : jamais dit « soutien »');
  await appel(`/api/eleves/${slug}/lecons/${ids['Français']}/scores`, 'POST', { score: 80, page: '0001-page.html' }, J2);
  assert.deepEqual((await lire()).recommandations.map((r) => [r.cible, r.faite]), [[`lecon:${ids['Français']}`, true]], 'cochée ✓ jusqu’au lendemain');
  await lire();
  const evenements = (await fs.readFile(path.join(dossier, 'eleves', slug, 'evenements.jsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.type.startsWith('recommandation') && e.cible.startsWith('lecon:'));
  assert.deepEqual(evenements.map((e) => [e.type, e.cible]), [['recommandation-affichee', `lecon:${ids['Français']}`], ['recommandation-faite', `lecon:${ids['Français']}`]], 'une fois par jour et par cible');
});

test('Vue parent (#342) : recommandations du jour avec toutes leurs raisons, « Ne plus recommander » et « Rétablir »', async () => {
  const { slug, ids } = await pointAvecLacune('Lac-Parent', [['Français', 'Le COD']], [1]);
  const cible = `lecon:${ids['Français']}`;
  // La notion vue au Point et le Bilan de la Matière à soutenir (#340) sont d'autres recommandations : seule celle de la Lacune compte ici.
  const lire = async () => (await appel(`/api/eleves/${slug}/recommandations`, 'GET', undefined, J2)).data.recommandations.filter((r) => r.cible === cible);
  const ecarter = (ecartee) => appel(`/api/eleves/${slug}/parent/recommandations`, 'PUT', { cible, libelle: 'Le COD', ecartee }, J2);
  assert.equal((await lire()).length, 1);
  const vue = (await parent(slug, J2)).recommandations;
  assert.deepEqual(vue.aujourdhui.filter((r) => r.cible === cible).map((r) => [r.cible, r.raisons.toSorted()]), [[cible, ['Lacune : Le COD, relevée le 23/11 (1 sur 3)', 'Vu en classe lundi']]], 'la raison de Lacune est dite au parent, pas à l’Élève');
  assert.deepEqual(vue.historique.filter((h) => h.cible === cible).map((h) => [h.cible, h.issue]), [[cible, null]]);
  const r = await ecarter(true);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.ecartees, [{ cible, libelle: 'Le COD' }]);
  assert.deepEqual(await lire(), [], 'écartée : partie sans bruit de l’accueil');
  assert.deepEqual((await parent(slug, J2)).recommandations.aujourdhui.filter((r) => r.cible === cible), []);
  assert.equal((await appel(`/api/eleves/${slug}/parent/recommandations`, 'PUT', { cible: 'n’importe quoi', ecartee: true }, J2)).status, 400);
  assert.deepEqual((await ecarter(false)).data.ecartees, []);
  assert.equal((await lire()).length, 1, 'rétablie : elle revient');
  const evenements = (await fs.readFile(path.join(dossier, 'eleves', slug, 'evenements.jsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.type === 'recommandation-affichee');
  assert.equal(evenements[0].source, 'lacune', 'l’événement porte la source, pour l’indicateur');
});

test('Lacune : 3 notions en lacune, 3 suggestions ; Vue parent : issue « expirée » après 2 semaines', async () => {
  const { slug, ids } = await pointAvecLacune('Lac-Max', [['Français', 'Le COD'], ['Sciences', 'Les mélanges'], ['Mathématiques', 'Les fractions']], [0, 0, 0]);
  const sug = await accueil(slug, J2);
  assert.deepEqual(sug.map((s) => s.categorie).sort(), ['Français', 'Mathématiques', 'Sciences']);
  assert.equal(sug.find((s) => s.categorie === 'Mathématiques').lecon, ids['Mathématiques']);
  assert.deepEqual(await accueil(slug, PLUS_15_JOURS), [], 'plus rien 2 semaines après');
  const vue = await parent(slug, PLUS_15_JOURS);
  assert.deepEqual(vue.diagnostics.map((d) => d.suggestion?.issue), ['expiree', 'expiree', 'expiree']);
  assert.equal(vue.diagnostics.find((d) => d.categorie === 'Mathématiques').suggestion.date, '2026-11-25T10:00:00.000Z');
});

test('Lacune : une Page de leçon terminée de la Leçon fait disparaître l’encart ; Vue parent : « suivie »', async () => {
  const { slug, ids } = await pointAvecLacune('Lac-Suivie', [['Français', 'Le COD']], [1]);
  assert.equal((await accueil(slug, J2)).length, 1);
  await appel(`/api/eleves/${slug}/lecons/${ids['Français']}/scores`, 'POST', { score: 80, page: '0001-page.html' }, J2);
  assert.deepEqual(await accueil(slug, J2), []);
  assert.equal((await parent(slug, J2)).diagnostics[0].suggestion.issue, 'suivie');
});

test('Lacune suivie : le tour du prof sur une Leçon qui a une page reçoit les questions du Point ratées et demande un exemple résolu, une seule fois', async () => {
  const { slug, ids } = await pointAvecLacune('Lac-Consigne', [['Français', 'Le COD']], [1]);
  const id = ids['Français'];
  await fs.writeFile(path.join(dossier, 'page'), '');
  try {
    const premier = await appel(`/api/eleves/${slug}/lecons/${id}/messages`, 'POST', { texte: 'Écris-moi une page' }, J2);
    assert.equal(premier.status, 200, JSON.stringify(premier.data));
  } finally {
    await fs.rm(path.join(dossier, 'page'), { force: true });
  }
  await fs.writeFile(path.join(dossier, 'prompts.txt'), '');
  const r = await appel(`/api/eleves/${slug}/lecons/${id}/messages`, 'POST', { texte: 'Je viens revoir ça' }, J2);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const prompts = await fs.readFile(path.join(dossier, 'prompts.txt'), 'utf8');
  assert.match(prompts, /exemple résolu/);
  assert.match(prompts, /Combien font 4 plus un texte \?/, 'l’énoncé d’une question ratée');
  assert.match(prompts, /n.en conclus rien de général/);
  await fs.writeFile(path.join(dossier, 'prompts.txt'), '');
  await appel(`/api/eleves/${slug}/lecons/${id}/messages`, 'POST', { texte: 'Encore' }, J2);
  assert.doesNotMatch(await fs.readFile(path.join(dossier, 'prompts.txt'), 'utf8'), /exemple résolu/, 'transmise une seule fois');
});
