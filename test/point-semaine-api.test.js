// Point de la semaine (#246) par l'API : photo du journal repérée par un faux claude, confirmation matière par matière,
// questions seulement pour les Matières à soutenir, rangées dans la Leçon du chapitre (nouvelle, existante ou au choix).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { lancerServeur } from './aide-serveur.js';

let serveur, base, dossier;
const LUNDI = '2026-11-23T10:00:00.000Z';
const LUNDI_SUIVANT = '2026-11-30T10:00:00.000Z';

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-point-'));
  const faux = path.join(dossier, 'faux-claude.sh');
  // Dans le dossier d'une semaine du journal : reperage.json (illisible si le fichier `illisible` existe). Dans une
  // Leçon : lesson.json (toujours « Les fractions », Mathématiques) et une page ; le prompt est noté dans `prompt-<leçon>`.
  await fs.writeFile(faux, `#!/bin/sh
COUT=',"total_cost_usd":0.1'
case "$(basename "$PWD")" in
  20*-W*)
    if [ -e '${dossier}/illisible' ]; then echo '{"illisible":true}' > reperage.json; else
    cat > reperage.json <<'FIN'
{"matieres":[{"categorie":"Mathématiques","notion":"Les fractions"},{"categorie":"Langue moderne","notion":"","doute":"Écriture illisible"},{"categorie":"Français","notion":"Le COD"}]}
FIN
    fi
    echo '{"result":"ok","session_id":"s-point","is_error":false'"$COUT"'}'
    exit 0;;
esac
printf '%s' "$2" > '${dossier}'/prompt-"$(basename "$PWD")"
mkdir -p lessons
echo '{"titre":"Les fractions","categorie":"Mathématiques"}' > lesson.json
echo '<h1>Point</h1>' > lessons/0001-point.html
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
const photo = [{ nom: 'journal.jpg', data: Buffer.from('photo').toString('base64') }];
async function reperageFini(slug) {
  for (let i = 0; i < 200; i++) {
    const { data } = await appel(`/api/eleves/${slug}/point`);
    if (data.reperage && data.reperage.etat !== 'en-cours') return data;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('Repérage jamais fini');
}
async function eleveS1(pseudo) {
  const slug = (await appel('/api/eleves', 'POST', { pseudo, age: 12, niveau: 'Secondaire 1' })).data.slug;
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Mathématiques', soutenir: true });
  return slug;
}

test('Point de la semaine : photo du journal, confirmation, questions seulement pour les Matières à soutenir, Leçon du chapitre', async () => {
  const slug = await eleveS1('Point-Journal');
  const avant = (await appel(`/api/eleves/${slug}/point`)).data;
  assert.equal(avant.semaine, '2026-W48');
  assert.equal(avant.aProposer, true);
  assert.deepEqual(avant.soutenir, ['Mathématiques']);
  assert.ok(avant.proposees.find((p) => p.categorie === 'Mathématiques').notions.length > 0, 'Réponses proposées sans photo');

  assert.equal((await appel(`/api/eleves/${slug}/point/journal`, 'POST', { fichiers: photo })).status, 202);
  const lu = await reperageFini(slug);
  assert.equal(lu.reperage.etat, 'pret');
  assert.deepEqual(lu.reperage.matieres.map((m) => [m.categorie, m.notion, m.doute ?? null]),
    [['Mathématiques', 'Les fractions', null], ['Langue moderne', '', 'Écriture illisible'], ['Français', 'Le COD', null]]);
  const photos = await fs.readdir(path.join(dossier, 'eleves', slug, 'journaux', '2026-W48'));
  assert.ok(photos.includes('journal-01.jpg'), 'la photo reste dans l’espace de l’Élève');
  assert.equal((await appel(`/api/eleves/${slug}/couts`)).data.parTache.point.tours, 1);

  // L'Élève confirme : Maths ✔️, Langue moderne corrigée, Français ✖️.
  const confirme = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [
    { categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu' },
    { categorie: 'Langue moderne', notion: 'Le présent', etat: 'vu' },
    { categorie: 'Français', etat: 'rien' },
  ] })).data;
  assert.equal(confirme.aProposer, false);
  const [maths, langue, francais] = confirme.cetteSemaine.matieres;
  assert.equal(maths.questions, true);
  assert.ok(maths.lecon, 'une Leçon est ouverte pour ce chapitre');
  assert.deepEqual([langue.questions, langue.lecon], [false, undefined]);
  assert.equal(francais.notion, null);
  const lecon = (await appel(`/api/eleves/${slug}/lecons/${maths.lecon}`)).data;
  assert.deepEqual(lecon.point, { categorie: 'Mathématiques', notion: 'Les fractions' });

  // Les questions : un tour du prof dans la Leçon du chapitre.
  const r = await appel(`/api/eleves/${slug}/point/questions`, 'POST', { categorie: 'Mathématiques' });
  assert.equal(r.status, 201);
  assert.equal(r.data.id, maths.lecon);
  const prompt = await fs.readFile(path.join(dossier, `prompt-${maths.lecon}`), 'utf8');
  assert.match(prompt, /3 ou 4 questions/);
  assert.match(prompt, /chapitre nouveau/);
  assert.equal((await appel(`/api/eleves/${slug}/point/questions`, 'POST', { categorie: 'Français' })).status, 400);

  // Semaine suivante : le chapitre continue, la Leçon existante est complétée.
  const suite = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Mathématiques', notion: 'Fractions (suite)', etat: 'vu' }] }, LUNDI_SUIVANT)).data;
  assert.equal(suite.semaine, '2026-W49');
  assert.equal(suite.cetteSemaine.matieres[0].lecon, maths.lecon);
  await appel(`/api/eleves/${slug}/point/questions`, 'POST', { categorie: 'Mathématiques' }, LUNDI_SUIVANT);
  assert.match(await fs.readFile(path.join(dossier, `prompt-${maths.lecon}`), 'utf8'), /continue la Leçon/);
  assert.equal((await appel(`/api/eleves/${slug}/lecons`)).data.length, 1, 'jamais une Leçon de plus pour un chapitre en cours');
});

test('Point de la semaine : notion ambiguë entre deux Leçons, l’Élève choisit ; « nouvelle » ouvre une Leçon', async () => {
  const slug = await eleveS1('Point-Doute');
  const premier = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Mathématiques', notion: 'Fractions', etat: 'vu', lecon: 'nouvelle' }] })).data;
  await appel(`/api/eleves/${slug}/point/questions`, 'POST', { categorie: 'Mathématiques' });
  // Une deuxième Leçon de Maths au même titre (le faux prof écrit toujours « Les fractions »).
  await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'Fractions égales' });
  const ambigu = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu' }] }, LUNDI_SUIVANT)).data;
  assert.equal(ambigu.aProposer, true, 'rien n’est enregistré tant que l’Élève n’a pas choisi');
  assert.equal(ambigu.aChoisir[0].categorie, 'Mathématiques');
  assert.equal(ambigu.aChoisir[0].lecons.length, 2);
  const choix = ambigu.aChoisir[0].lecons[1].id;
  const fait = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu', lecon: choix }] }, LUNDI_SUIVANT)).data;
  assert.equal(fait.cetteSemaine.matieres[0].lecon, choix);
  assert.ok(premier.cetteSemaine.matieres[0].lecon);
  assert.equal((await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Mathématiques', notion: 'x', etat: 'vu', lecon: 'inconnue' }] })).status, 400);
});

test('Point de la semaine : journal illisible, l’agent ne devine pas ; les Réponses proposées suffisent', async () => {
  await fs.writeFile(path.join(dossier, 'illisible'), '');
  try {
    const slug = await eleveS1('Point-Flou');
    await appel(`/api/eleves/${slug}/point/journal`, 'POST', { fichiers: photo });
    const lu = await reperageFini(slug);
    assert.equal(lu.reperage.etat, 'echec');
    const sansPhoto = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Mathématiques', notion: lu.proposees[0].notions[0] ?? 'Fractions', etat: 'vu' }] })).data;
    assert.equal(sansPhoto.aProposer, false);
    assert.equal(sansPhoto.reperage, null, 'le repérage raté est effacé une fois le Point fait');
  } finally {
    await fs.rm(path.join(dossier, 'illisible'), { force: true });
  }
});
