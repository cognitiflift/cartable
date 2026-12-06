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
    printf '%s' "$*" > '${dossier}'/consignes-"$(basename "$(dirname "$(dirname "$PWD")")")"
    # Élève « …-Attendu » (#282) : Sciences reliée à s1-sciences-10 (autre notion la semaine suivante), FHGES sans attendu.
    case "$(basename "$(dirname "$(dirname "$PWD")")")" in *attendu*)
      NOTION='Les mélanges et corps purs'; [ "$(basename "$PWD")" = 2026-W49 ] && NOTION='Soluté et solvant'
      printf '{"matieres":[{"categorie":"Sciences","notion":"%s","attendu":"s1-sciences-10"},{"categorie":"FHGES","notion":"Chapitre 2 intro","attendu":"s1-inconnu-01"}]}' "$NOTION" > reperage.json
      echo '{"result":"ok","session_id":"s-point","is_error":false'"$COUT"'}'
      exit 0;;
    esac
    if [ -e '${dossier}/illisible' ]; then echo '{"illisible":true}' > reperage.json; else
    cat > reperage.json <<'FIN'
{"matieres":[{"categorie":"Mathématiques","notion":"Les fractions"},{"categorie":"Langue moderne","notion":"","doute":"Écriture illisible"},{"categorie":"Français","notion":"Le COD","creneaux":[{"jour":"mardi","periodes":[3,4]},{"jour":"mercredi","periodes":[3,4]}]},{"categorie":"Autre","notion":"Absent","creneaux":[{"jour":"vendredi","periodes":[1,2]}]}],"doutesMatiere":[{"creneau":{"jour":"mardi","periodes":[1,2]},"contenu":"Film","categories":["Sciences","Astrologie"]}]}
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
  ], doutes: [{ creneau: { jour: 'mardi', periodes: [1, 2] }, contenu: 'Film', categorie: null }] })).data;
  assert.equal(confirme.aProposer, false);
  const [maths, langue, francais] = confirme.cetteSemaine.matieres;
  assert.equal(maths.questions, true);
  assert.ok(maths.lecon, 'une Leçon est ouverte pour ce chapitre');
  // Langue moderne, non soutenue, est sondée (#250) : une question de veille, rangée dans la Leçon de son chapitre.
  assert.deepEqual([langue.questions, langue.veille, Boolean(langue.lecon)], [true, true, true]);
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
  assert.equal((await appel(`/api/eleves/${slug}/lecons`)).data.length, 2, 'jamais une Leçon de plus pour un chapitre en cours');
});

test('Point de la semaine (#268) : créneaux d’origine par matière et absence relevée, enregistrés avec le Point et montrés au parent', async () => {
  const slug = await eleveS1('Point-Creneaux');
  await appel(`/api/eleves/${slug}/point/journal`, 'POST', { fichiers: photo });
  const lu = await reperageFini(slug);
  assert.deepEqual(lu.reperage.matieres.map((m) => m.categorie), ['Mathématiques', 'Langue moderne', 'Français'], '« Absent » n’est pas une matière');
  assert.deepEqual(lu.reperage.matieres[2].creneaux, [{ jour: 'mardi', periodes: [3, 4] }, { jour: 'mercredi', periodes: [3, 4] }]);
  assert.deepEqual(lu.reperage.absences, [{ jour: 'vendredi', periodes: [1, 2] }]);
  // Doute sur la matière (#269) : transmis à l'écran, sa Catégorie hors liste écartée.
  assert.deepEqual(lu.reperage.doutesMatiere, [{ creneau: { jour: 'mardi', periodes: [1, 2] }, contenu: 'Film', categories: ['Sciences'] }]);

  const lignes = lu.reperage.matieres.map((m) => ({ ...m, notion: m.notion || 'Le présent', etat: 'vu' }));
  // Revue #265 : un doute sur la matière laissé ouvert, le Point est refusé ; l'appli ne range jamais un cours seule.
  const ouvert = await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: lignes });
  assert.equal(ouvert.status, 400);
  assert.match(ouvert.data.erreur, /Mardi 1-2/);
  assert.equal((await appel(`/api/eleves/${slug}/point`)).data.aProposer, true, 'rien n’est enregistré');
  // Tranché en Sciences : son créneau est dans la ligne ; c'est accepté (« Pas un cours » : premier test).
  const confirme = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [...lignes,
    { categorie: 'Sciences', notion: 'Les circuits', etat: 'vu', creneaux: [{ jour: 'mardi', periodes: [1, 2] }] }] })).data;
  assert.deepEqual(confirme.cetteSemaine.matieres.find((m) => m.categorie === 'Sciences').creneaux, [{ jour: 'mardi', periodes: [1, 2] }]);
  assert.deepEqual(confirme.cetteSemaine.matieres.find((m) => m.categorie === 'Français').creneaux, [{ jour: 'mardi', periodes: [3, 4] }, { jour: 'mercredi', periodes: [3, 4] }]);
  assert.deepEqual(confirme.cetteSemaine.absences, [{ jour: 'vendredi', periodes: [1, 2] }], 'l’absence est enregistrée sans geste de l’Élève');

  const parent = (await appel(`/api/eleves/${slug}/parent`)).data;
  assert.deepEqual(parent.absences, [{ semaine: '2026-W48', absences: [{ jour: 'vendredi', periodes: [1, 2] }] }]);
});

test('Point de la semaine (revue #265) : « Pas d’école cette semaine » passe malgré les doutes, sans les absences lues', async () => {
  const slug = await eleveS1('Point-Conge');
  await appel(`/api/eleves/${slug}/point/journal`, 'POST', { fichiers: photo });
  const lu = await reperageFini(slug);
  assert.equal(lu.reperage.doutesMatiere.length, 1);
  assert.equal(lu.reperage.absences.length, 1);
  const r = await appel(`/api/eleves/${slug}/point`, 'PUT', { conge: true, matieres: [{ categorie: 'Mathématiques', etat: 'rien' }] });
  assert.equal(r.status, 200);
  assert.equal(r.data.cetteSemaine.absences, undefined, 'une semaine sans école n’a pas d’absence');
  assert.deepEqual((await appel(`/api/eleves/${slug}/parent`)).data.absences, []);
});

const question = (juste, i) => ({ id: `q${i}`, enonce: `Question ${i}`, choisie: 'a', bonne: juste ? 'a' : 'b', juste });
const quiz = (justes, fausses) => [...Array(justes).fill(true), ...Array(fausses).fill(false)].map(question);

test('Veille (#250) : sondage d’une matière non soutenue, rétention, alerte au parent, Ignorer puis Passer en Matière à soutenir', async () => {
  const slug = await eleveS1('Point-Veille');
  const s1 = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Sciences', notion: 'Les mélanges', etat: 'vu' }] })).data;
  const sciences = s1.cetteSemaine.matieres[0];
  assert.deepEqual([sciences.questions, sciences.veille], [true, true]);
  await appel(`/api/eleves/${slug}/point/questions`, 'POST', { categorie: 'Sciences' });
  const prompt = await fs.readFile(path.join(dossier, `prompt-${sciences.lecon}`), 'utf8');
  assert.match(prompt, /1 question/);
  assert.match(prompt, /l'appli te dira/);
  await appel(`/api/eleves/${slug}/lecons/${sciences.lecon}/scores`, 'POST', { page: '0001-point.html', questions: quiz(1, 4) });

  // Semaine suivante : à son tour de rôle, la notion précédente revient en rétention.
  const s2 = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Sciences', notion: 'Les mélanges (suite)', etat: 'vu' }] }, LUNDI_SUIVANT)).data;
  assert.equal(s2.cetteSemaine.matieres[0].retention, 'Les mélanges');
  await appel(`/api/eleves/${slug}/lecons/${sciences.lecon}/scores`, 'POST', { page: '0002-point.html', questions: quiz(2, 2) }, LUNDI_SUIVANT);

  // 3/9 sur 3 semaines : Matière à surveiller, avec la raison en clair.
  const vue = (await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, LUNDI_SUIVANT)).data;
  assert.equal(vue.alertes.matieres.length, 1);
  assert.match(vue.alertes.matieres[0].raison, /^Sciences : 3\/9 sur 3 semaines, surtout « /);
  assert.equal(vue.alertes.chapitres.length, 0);

  // Ignorer masque l'alerte ; rien n'a basculé.
  assert.equal((await appel(`/api/eleves/${slug}/parent/alertes`, 'POST', { cle: vue.alertes.matieres[0].cle }, LUNDI_SUIVANT)).status, 200);
  const apres = (await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, LUNDI_SUIVANT)).data;
  assert.equal(apres.alertes.matieres.length, 0);
  assert.deepEqual((await appel(`/api/eleves/${slug}/point`, 'GET', undefined, LUNDI_SUIVANT)).data.soutenir, ['Mathématiques']);
  assert.equal((await appel(`/api/eleves/${slug}/parent/alertes`, 'POST', { cle: 'n’importe quoi' })).status, 400);

  // Passer en Matière à soutenir (le parent seul) : le Chapitre en difficulté prend le relais.
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Sciences', soutenir: true });
  const soutenue = (await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, LUNDI_SUIVANT)).data;
  assert.equal(soutenue.alertes.chapitres.length, 1);
  assert.equal(soutenue.alertes.chapitres[0].lecon, sciences.lecon);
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

test('Veille (#250) : une Révision du jour garde au plus 2 questions de veille', async () => {
  const slug = await eleveS1('Point-Plafond');
  const s1 = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Sciences', notion: 'Les mélanges', etat: 'vu' }] })).data;
  const { lecon, veille } = s1.cetteSemaine.matieres[0];
  assert.equal(veille, true);
  const questions = Array.from({ length: 5 }, (_, i) => ({ id: `v${i}`, type: 'qcm', enonce: `Veille ${i} ?`, reponses: ['oui', 'non'], bonne: 0, explication: '' }));
  const dir = path.join(dossier, 'eleves', slug, 'lecons', lecon, 'lessons');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, '0005-veille.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify({ objectifs: [1], questions })}</script>`);
  const corps = { score: 0, page: '0005-veille.html', objectifs: [1], questions: questions.map((q) => ({ id: q.id, enonce: q.enonce, choisie: 'non', bonne: 'oui', juste: false, bonus: false, objectifs: [1], sur: false })) };
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${lecon}/scores`, 'POST', corps)).status, 201);
  const { data } = await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, '2026-11-24T10:00:00.000Z');
  assert.ok(data.dues >= 5, `cinq Questions dues (${data.dues})`);
  assert.equal(data.questions.filter((q) => q.lecon === lecon).length, 2);
});

test('Veille (#250) : « C’était dur » au Point fait sonder la matière d’abord la semaine suivante', async () => {
  const slug = await eleveS1('Point-Dur');
  // Mathématiques soutenue et vue (2 min), cinq matières non soutenues : le budget (6 min, 1 min 30 chacune) en sonde quatre.
  const vues = ['Sciences', 'Français', 'FHGES', 'Langue moderne', 'Cours philosophiques'];
  const s1 = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: ['Mathématiques', ...vues].map((categorie) => ({ categorie, notion: `Notion ${categorie}`, etat: 'vu' })) })).data;
  const sondees = s1.cetteSemaine.matieres.filter((m) => m.veille && m.questions).map((m) => m.categorie);
  assert.equal(sondees.length, 4);
  const derniere = sondees.at(-1);
  assert.equal((await appel(`/api/eleves/${slug}/point/dur`, 'PUT', { categorie: 'Mathématiques', dur: true })).status, 400, 'seulement une matière sondée');
  assert.equal((await appel(`/api/eleves/${slug}/point/dur`, 'PUT', { categorie: derniere })).status, 400);
  const marque = await appel(`/api/eleves/${slug}/point/dur`, 'PUT', { categorie: derniere, dur: true });
  assert.equal(marque.status, 200);
  assert.deepEqual(marque.data.cetteSemaine.dur, [derniere]);
  // Semaine suivante, mêmes matières : la reportée passe d'abord, puis la « dure », alors que sans cela la dernière sondée attendrait.
  const s2 = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: ['Mathématiques', ...vues].map((categorie) => ({ categorie, notion: `Suite ${categorie}`, etat: 'vu' })) }, LUNDI_SUIVANT)).data;
  const sondees2 = s2.cetteSemaine.matieres.filter((m) => m.veille && m.questions).map((m) => m.categorie);
  assert.ok(sondees2.includes(derniere), `${derniere} sondée de nouveau (${sondees2})`);
  assert.ok(sondees2.includes(vues.find((c) => !sondees.includes(c))), 'la matière reportée est sondée aussi');
});

test('Veille (#250) : l’appli impose la relance du sondage, 2 questions après une erreur, rien après une réussite', async () => {
  const sonder = async (pseudo) => {
    const slug = await eleveS1(pseudo);
    const s = (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: [{ categorie: 'Sciences', notion: 'Les mélanges', etat: 'vu' }] })).data;
    const { lecon } = s.cetteSemaine.matieres[0];
    await appel(`/api/eleves/${slug}/point/questions`, 'POST', { categorie: 'Sciences' });
    return { slug, lecon, prompt: () => fs.readFile(path.join(dossier, `prompt-${lecon}`), 'utf8') };
  };
  const finir = async ({ slug, lecon }, page, questions) => {
    assert.equal((await appel(`/api/eleves/${slug}/lecons/${lecon}/scores`, 'POST', { page, questions })).status, 201);
    const l = (await appel(`/api/eleves/${slug}/lecons/${lecon}/retours`, 'POST', { questions })).data;
    return { l, sondage: (await appel(`/api/eleves/${slug}/point`)).data.cetteSemaine.matieres[0].sondage };
  };

  const rate = await sonder('Veille-Rate');
  assert.doesNotMatch(await rate.prompt(), /2 questions de plus/, 'l’agent ne décide plus seul de la relance');
  const apres = await finir(rate, '0001-point.html', quiz(0, 1));
  assert.deepEqual(apres.sondage, { reste: 2 });
  const action = apres.l.rebondsProposes[0];
  assert.equal((await appel(`/api/eleves/${rate.slug}/lecons/${rate.lecon}/rebonds`, 'POST', { action })).status, 200);
  const relance = await rate.prompt();
  assert.match(relance, /exactement 2 questions/);
  assert.match(relance, /Les mélanges/);
  assert.match(relance, /sans exemple ni leçon/);
  assert.equal((await finir(rate, '0001-point.html', quiz(1, 1))).sondage, 'fini', 'après les 2 questions de plus : fini');

  // La question de rétention, posée après celle de la notion, ne compte pas : la notion réussie suffit.
  const reussi = await sonder('Veille-Reussi');
  assert.equal((await finir(reussi, '0001-point.html', quiz(1, 1))).sondage, 'fini');
});

// Point lu par l'Emploi du temps (#270) : la grille active va dans la consigne du repérage ; un Point enregistré ne
// change pas quand la grille est rechargée.
test('Point de la semaine (#270) : la grille active va au repérage ; la recharger ne change pas le Point enregistré', async () => {
  const grille = JSON.parse(await fs.readFile(new URL('./emploi-du-temps-s1.json', import.meta.url), 'utf8'));
  const sans = await eleveS1('Point-Sans-Grille');
  await appel(`/api/eleves/${sans}/point/journal`, 'POST', { fichiers: photo });
  await reperageFini(sans);
  assert.doesNotMatch(await fs.readFile(path.join(dossier, `consignes-${sans}`), 'utf8'), /Période 1 \(/, 'sans grille, consigne inchangée');

  const slug = await eleveS1('Point-Grille');
  assert.equal((await appel(`/api/eleves/${slug}/parent/emploi-du-temps`, 'PUT', { grille })).status, 200);
  await appel(`/api/eleves/${slug}/point/journal`, 'POST', { fichiers: photo });
  const lu = await reperageFini(slug);
  const consignes = await fs.readFile(path.join(dossier, `consignes-${slug}`), 'utf8');
  assert.match(consignes, /Période 1 \(8:30-9:15\) : lundi Français/);
  assert.match(consignes, /jour \+ numéro de Période/);

  await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: lu.reperage.matieres.map((m) => ({ ...m, notion: m.notion || 'Le présent', etat: 'vu' })) });
  const avant = (await appel(`/api/eleves/${slug}/point`)).data.cetteSemaine;
  const autre = { periodes: [{ numero: 1, cases: { lundi: { type: 'cours', matieres: [{ categorie: 'Sciences', intitule: 'Sciences' }] } } }] };
  assert.equal((await appel(`/api/eleves/${slug}/parent/emploi-du-temps`, 'PUT', { grille: autre })).status, 200);
  assert.deepEqual((await appel(`/api/eleves/${slug}/point`)).data.cetteSemaine, avant);
});

// Rapprochement notion → attendu (#282).
const etatLecon = async (slug, id) => JSON.parse(await fs.readFile(path.join(dossier, 'eleves', slug, 'lecons', id, 'etat.json'), 'utf8'));
const pointJson = async (slug) => JSON.parse(await fs.readFile(path.join(dossier, 'eleves', slug, 'point.json'), 'utf8'));
async function pointDuJournal(slug, maintenant, matieres) {
  await appel(`/api/eleves/${slug}/point/journal`, 'POST', { fichiers: photo }, maintenant);
  for (let i = 0; i < 200; i++) {
    const { data } = await appel(`/api/eleves/${slug}/point`, 'GET', undefined, maintenant);
    if (data.reperage && data.reperage.etat !== 'en-cours') {
      assert.equal(data.reperage.etat, 'pret');
      return { lu: data, confirme: (await appel(`/api/eleves/${slug}/point`, 'PUT', { matieres: matieres(data.reperage.matieres) }, maintenant)).data };
    }
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('Repérage jamais fini');
}
const toutVu = (lignes) => lignes.map((m) => ({ categorie: m.categorie, notion: m.notion, etat: 'vu' }));

test('Point (#282) : notion reliée à un attendu, enregistrée avec le Point ; sa Leçon devient Leçon d’attendu, reprise la semaine suivante', async () => {
  const slug = await eleveS1('Point-Attendu');
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Sciences', soutenir: true });
  const { lu, confirme } = await pointDuJournal(slug, LUNDI, toutVu);
  assert.match(await fs.readFile(path.join(dossier, `consignes-${slug}`), 'utf8'), /s1-sciences-10 : Distinguer un mélange/);
  assert.ok(lu.reperage.matieres.every((m) => !('attendu' in m)), 'l’Élève ne voit pas le rapprochement');
  assert.ok(confirme.cetteSemaine.matieres.every((m) => !('attendu' in m) || m.attendu), 'réponse lisible comme avant');

  const [point] = (await pointJson(slug)).points;
  const sciences = point.matieres.find((m) => m.categorie === 'Sciences');
  const fhges = point.matieres.find((m) => m.categorie === 'FHGES');
  assert.equal(sciences.attendu, 's1-sciences-10');
  assert.equal(fhges.attendu, undefined, 'id inconnu ignoré, aucun rapprochement forcé');
  assert.deepEqual((await etatLecon(slug, sciences.lecon)).attendu,
    { id: 's1-sciences-10', categorie: 'Sciences', niveau: 'Secondaire 1', texte: "Distinguer un mélange d'un corps pur avec un modèle moléculaire et différencier soluté, solvant et solution" });
  if (fhges.lecon) assert.equal((await etatLecon(slug, fhges.lecon)).attendu, undefined);

  // Semaine suivante : une autre notion du même attendu, sans mot commun avec la Leçon : ses questions vont dans la Leçon d'attendu.
  const avant = (await appel(`/api/eleves/${slug}/lecons`)).data.length;
  await pointDuJournal(slug, LUNDI_SUIVANT, (lignes) => toutVu(lignes.filter((m) => m.categorie === 'Sciences')));
  const suivant = (await pointJson(slug)).points.find((p) => p.semaine === '2026-W49').matieres[0];
  assert.deepEqual([suivant.notion, suivant.attendu, suivant.lecon], ['Soluté et solvant', 's1-sciences-10', sciences.lecon]);
  assert.equal((await appel(`/api/eleves/${slug}/lecons`)).data.length, avant, 'aucune nouvelle Leçon');
});

test('Point (#282) : Leçon d’attendu ouverte d’abord depuis le Programme, les questions du Point y vont ; notion corrigée, aucun attendu', async () => {
  const slug = await eleveS1('Attendu-Prog');
  await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Sciences', soutenir: true });
  const cree = await appel(`/api/eleves/${slug}/lecons`, 'POST', { attendu: 's1-sciences-10', cadrage: { deja: 'un-peu' } });
  assert.equal(cree.status, 201);
  await pointDuJournal(slug, LUNDI, (lignes) => toutVu(lignes.filter((m) => m.categorie === 'Sciences')));
  const [sciences] = (await pointJson(slug)).points[0].matieres;
  assert.deepEqual([sciences.attendu, sciences.lecon], ['s1-sciences-10', cree.data.id]);

  // L'Élève corrige la notion : le rapprochement de l'agent ne vaut plus.
  const autre = await eleveS1('Attendu-Corrige');
  await appel(`/api/eleves/${autre}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Sciences', soutenir: true });
  await pointDuJournal(autre, LUNDI, () => [{ categorie: 'Sciences', notion: 'Les volcans', etat: 'vu' }]);
  const [corrigee] = (await pointJson(autre)).points[0].matieres;
  assert.equal(corrigee.attendu, undefined);
  assert.equal((await etatLecon(autre, corrigee.lecon)).attendu, undefined);
});
