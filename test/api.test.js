import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { lancerServeur } from './aide-serveur.js';
import { slugify } from '../lib/store.js';
import { contenuAServir } from '../lib/variantes.js';
import { lireQuiz, messageScore, corriger } from '../public/kit/v1/quiz-logique.js';

let serveur, base, dossier, eleves;
const elevesDuDepot = path.join(import.meta.dirname, '..', 'eleves');
const JOUR_MS = 86_400_000;

before(async () => {
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-'));
  eleves = path.join(dossier, 'eleves'); // propre à cette exécution : jamais le `eleves/` du dépôt
  // Faux `claude` : écrit lesson.json et une page, renvoie un JSON comme --output-format json.
  // Dans le dossier des Propositions, il note chaque lancement (`lancements-propositions`) et ses arguments
  // (`args-propositions`), et écrit propositions.json ; le fichier `attendre` le fait patienter, le fichier `echouer` le fait échouer, le fichier
  // `autres` lui fait écrire d'autres idées, `inchange` le fait réussir sans réécrire propositions.json et
  // `ecrire-puis-echouer` le fait échouer après avoir écrit d'autres idées. Dans une Leçon, il signale son démarrage (`demarre-<leçon>`)
  // et le fichier `lent` le fait répondre lentement ; il note ses arguments (`args-<leçon>`) et le fichier `choix`
  // lui fait finir sa réponse par une ligne CHOIX ; le fichier `refuser` simule un prof qui refuse le sujet
  // (ni page ni lesson.json, des sujets voisins en CHOIX) ; le fichier `ensuite` lui fait écrire dans lesson.json
  // le titre de la prochaine page qu'il prévoit (`ensuite`) ; le fichier `objectifs` lui fait écrire trois Objectifs dans lesson.json,
  // `objectifs-elargis` quatre (une mission élargie) et `objectifs-dix` dix.
  // Les fichiers `images-page` et `images-manifeste` sont recopiés tels quels en lessons/0002-images.html et images.json.
  // Comme le vrai `claude -p`, il renvoie un coût et un usage (0,25 $ par tour de Leçon, 0,0625 $ par tour de
  // Propositions) ; le fichier `sans-cout` le fait répondre sans ces champs.
  // CARTABLE_IMAGES_LOCALES=1 : le serveur accepte les images du petit serveur local lancé par les tests de Visuels.
  // CARTABLE_HORLOGE_INJECTABLE=1 : le serveur prend « maintenant » dans l'en-tête X-Cartable-Maintenant (révisions datées).
  // Dans le dossier des Variantes d'une Leçon, il note chaque lancement (`lancements-variantes`) et ses arguments
  // (`args-variantes`), puis écrit variantes.json d'après questions-a-varier.json (faux-variantes.mjs) : pour chaque
  // Question, deux variantes valides (réponses inversées) et une mal formée. `variantes-attendre` le fait patienter,
  // `variantes-echouer` le fait échouer, `variantes-mal-formees` ne lui fait écrire que des variantes mal formées.
  await fs.writeFile(path.join(dossier, 'faux-variantes.mjs'), `import fs from 'node:fs';
const demandes = JSON.parse(fs.readFileSync('questions-a-varier.json', 'utf8'));
const malFormees = fs.existsSync(process.argv[2]);
const avecRaisons = fs.existsSync(process.argv[3]);
const variante = (q, n) => ({ enonce: q.enonce + ' (variante ' + n + ')', reponses: [...q.reponses].reverse(), bonne: q.reponses.length - 1 - q.bonne, explication: q.explication,
  // \`variantes-raisons\` : la variante 1 donne une raison à chaque réponse, la bonne comprise (écartée) ; la variante 2 une liste mal formée (écartée, la variante reste).
  ...(avecRaisons && { raisons: n === 1 ? q.reponses.map((_, i) => 'Raison ' + i) : ['une seule'] }) });
const sortie = Object.fromEntries(demandes.map((q) => [q.cle, [
  ...(malFormees ? [] : [variante(q, 1), variante(q, 2)]),
  { enonce: q.enonce + ' (mal formée)', reponses: q.reponses, bonne: 9, explication: '' },
  { enonce: '', reponses: ['a'], bonne: 0 },
]]));
fs.writeFileSync('variantes.json', JSON.stringify(sortie));
`);
  // Dans le dossier d'une carte de ligne, il note chaque lancement (`lancements-carte`), ses arguments (`args-carte`) et
  // le prompt reçu (`prompt-carte`), puis répond trois calques conformes (faux-carte.mjs, 0,5 $ le tour). `carte-attendre` le fait
  // patienter, `carte-echouer` le fait échouer, `carte-refusee` lui fait rendre un SVG refusé par le filtre,
  // `carte-premiere-refusee` seulement au premier lancement.
  await fs.writeFile(path.join(dossier, 'faux-carte.mjs'), `import fs from 'node:fs';
const prompt = process.argv[2];
const id = /Identifiant de la carte : (\\S+)/.exec(prompt)[1];
const lancements = fs.readFileSync(process.argv[3], 'utf8').trim().split('\\n').length;
const refuse = fs.existsSync(process.argv[4]) || (fs.existsSync(process.argv[5]) && lancements === 1);
const svg = (interieur) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280">' + interieur + '</svg>';
const calques = {
  l1: svg('<defs><linearGradient id="' + id + '-ciel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--nuit)"/><stop offset="1" stop-color="var(--ligne-sciences)"/></linearGradient></defs><rect width="200" height="280" fill="url(#' + id + '-ciel)"/>'),
  l2: svg('<path d="M0 150 L60 100 L120 150 Z" fill="var(--encre-noire)"/>'),
  heros: svg(refuse ? '<text x="1" y="1">volcan</text>' : '<path d="M40 200 L100 60 L230 200 Z" fill="var(--rouge)" class="pc-a-flamme" style="transform-origin:100px 200px"/>'),
};
// Carte de ligne (prompt avec « Sujet : »), format du tour carte (#303) : style (imposé ou « moment »), calques, ajout, intitulés.
// Le tour de Badge garde ses trois calques l1, l2, heros.
const impose = /Style imposé : .(\\w+)/.exec(prompt)?.[1];
const dessin = {
  style: impose ?? 'moment', idee: impose === 'libre' ? 'Un phare dans la tempête' : null,
  calques: [calques.l1.replace('var(--nuit)', 'var(--il-nuit-1)').replace('var(--ligne-sciences)', 'var(--il-crepuscule)'), svg('<path d="M0 150 L60 100 L120 150 Z" fill="var(--il-encre)"/>'), calques.heros.replace('var(--rouge)', 'var(--il-rouge-fr)')],
  ajout: svg('<circle cx="30" cy="60" r="6" fill="var(--il-or)" class="pc-a-scintille"/>'), intitules: ['Cratères', 'Magma', 'Éruptions'],
};
const reponse = prompt.includes('Sujet : ') ? dessin : calques;
console.log(JSON.stringify({ result: JSON.stringify(reponse), session_id: 's-carte', is_error: false, total_cost_usd: 0.5, duration_ms: 1000, usage: { input_tokens: 10, output_tokens: 100 }, modelUsage: { 'claude-sonnet-test': { costUSD: 0.5 } } }));
`);
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, `#!/bin/sh
USAGE='"duration_ms":1000,"usage":{"input_tokens":10,"output_tokens":100,"cache_read_input_tokens":1000,"cache_creation_input_tokens":200}'
if [ "$(basename "$PWD")" = propositions ]; then
  COUT=',"total_cost_usd":0.0625,'"$USAGE"',"modelUsage":{"claude-haiku-test":{"costUSD":0.0625}}'
else
  COUT=',"total_cost_usd":0.25,'"$USAGE"',"modelUsage":{"claude-sonnet-test":{"costUSD":0.25}}'
fi
[ -e '${dossier}/sans-cout' ] && COUT=''
if [ "$(basename "$PWD")" = carte ]; then
  echo lancement >> '${dossier}/lancements-carte'
  printf '%s\n' "$@" > '${dossier}/args-carte'
  printf '%s' "$2" > '${dossier}/prompt-carte'
  printf '%s\\n' "$2" | sed -n 's/.*Identifiant de la carte : \\([^ ]*\\).*/\\1/p' >> '${dossier}/ordre-carte'
  while [ -e '${dossier}/carte-attendre' ]; do sleep 0.05; done
  if [ -e '${dossier}/carte-echouer' ]; then
    echo '{"result":"You have hit your limit","is_error":true}'
    exit 0
  fi
  node '${dossier}/faux-carte.mjs' "$2" '${dossier}/lancements-carte' '${dossier}/carte-refusee' '${dossier}/carte-premiere-refusee'
  exit 0
fi
if [ "$(basename "$PWD")" = releve ]; then
  printf '%s\n' "$@" > '${dossier}/args-bulletin'
  if [ -e '${dossier}/bulletin-illisible' ]; then
    echo '{"illisible":true}' > releve.json
  else
    cat > releve.json <<'FIN'
{"echelle":"A = Acquis, NA = Non acquis, NE = Non évalué","matieres":[
  {"intitule":"FHGES","categorie":"FHGES","resultat":{"forme":"appreciation","valeur":"NA"},"competences":[],"remarques":"Doit relire ses notes."},
  {"intitule":"Sciences","categorie":"Sciences","resultat":{"forme":"appreciation","valeur":"NE"},"competences":[]},
  {"intitule":"Mathématiques","categorie":"Mathématiques","resultat":{"forme":"points","valeur":12,"sur":20,"seuil":10},"competences":[]}
]}
FIN
  fi
  echo '{"result":"ok","session_id":"s-bul","is_error":false'"$COUT"'}'
  exit 0
fi
if [ "$(basename "$PWD")" = horaire ]; then
  printf '%s\n' "$@" > '${dossier}/args-horaire'
  if [ -e '${dossier}/horaire-illisible' ]; then
    echo '{"illisible":true}' > grille.json
  else
    cp '${path.join(import.meta.dirname, 'emploi-du-temps-s1.json')}' grille.json
  fi
  echo '{"result":"ok","session_id":"s-edt","is_error":false'"$COUT"'}'
  exit 0
fi
if [ "$(basename "$PWD")" = variantes ]; then
  echo lancement >> '${dossier}/lancements-variantes'
  printf '%s\n' "$@" > '${dossier}/args-variantes'
  while [ -e '${dossier}/variantes-attendre' ]; do sleep 0.05; done
  if [ -e '${dossier}/variantes-echouer' ]; then
    echo '{"result":"You have hit your limit","is_error":true}'
    exit 0
  fi
  node '${dossier}/faux-variantes.mjs' '${dossier}/variantes-mal-formees' '${dossier}/variantes-raisons'
  echo '{"result":"ok","session_id":"s-var","is_error":false,"total_cost_usd":0.01,"modelUsage":{"claude-haiku-test":{"costUSD":0.01}}}'
  exit 0
fi
if [ "$(basename "$PWD")" = propositions ]; then
  echo lancement >> '${dossier}/lancements-propositions'
  printf '%s\n' "$@" > '${dossier}/args-propositions'
  while [ -e '${dossier}/attendre' ]; do sleep 0.05; done
  if [ -e '${dossier}/inchange' ]; then
    echo '{"result":"ok","session_id":"s-prop","is_error":false'"$COUT"'}'
    exit 0
  fi
  if [ -e '${dossier}/ecrire-puis-echouer' ]; then
    echo '[{"titre":"Les abeilles","categorie":"Sciences","accroche":"Comment font-elles le miel ?","type":"original"}]' > propositions.json
    echo '{"result":"You have hit your limit","is_error":true}'
    exit 0
  fi
  if [ -e '${dossier}/echouer' ]; then
    echo '{"result":"You have hit your limit","is_error":true}'
    exit 0
  fi
  if [ -e '${dossier}/autres' ]; then
    echo '[{"titre":"Les abeilles","categorie":"Sciences","accroche":"Comment font-elles le miel ?","type":"original"}]' > propositions.json
    echo '{"result":"ok","session_id":"s-prop","is_error":false'"$COUT"'}'
    exit 0
  fi
  cat > propositions.json <<'FIN'
[
  {"titre":"Les dinosaures","categorie":"Sciences","accroche":"Qui était le plus grand ?","type":"original","auProgramme":true},
  {"titre":"Les pyramides","categorie":"Histoire","accroche":"Comment les a-t-on construites ?","type":"original","auProgramme":"oui"},
  {"titre":"Les fractions en cuisine","categorie":"Cuisine","accroche":"Une demi-tarte, ça fait combien ?","type":"original"},
  {"titre":"Les planètes","categorie":"Numérique","accroche":"Pourquoi Mars est rouge ?","type":"suite","auProgramme":true},
  {"titre":"Les nuages","categorie":"Sciences","accroche":"De quoi sont-ils faits ?","type":"original"}
]
FIN
  echo '{"result":"ok","session_id":"s-prop","is_error":false'"$COUT"'}'
  exit 0
fi
touch '${dossier}'/demarre-"$(basename "$PWD")"
while [ -e '${dossier}/lent' ]; do sleep 0.05; done
printf '%s\\n' "$@" > '${dossier}'/args-"$(basename "$PWD")"
if [ -e '${dossier}/refuser' ]; then
  printf '%s\\n' '{"result":"Parlons plutôt d’autre chose.\\nCHOIX: Les volcans | Les dinosaures | Les planètes","session_id":"s-123","is_error":false'"$COUT"'}'
  exit 0
fi
mkdir -p lessons
if [ -e '${dossier}/objectifs' ]; then
  echo '{"titre":"Les volcans","categorie":"Sciences","objectifs":["Nommer les parties d’un volcan","Expliquer une éruption","Situer trois volcans"]}' > lesson.json
else
  echo '{"titre":"Les volcans","categorie":"Sciences"}' > lesson.json
fi
[ -e '${dossier}/objectifs-elargis' ] && echo '{"titre":"Les volcans","categorie":"Sciences","objectifs":["Nommer les parties d’un volcan","Expliquer une éruption","Situer trois volcans","Comparer deux volcans"]}' > lesson.json
[ -e '${dossier}/objectifs-dix' ] && echo '{"titre":"Les volcans","categorie":"Sciences","objectifs":["O1","O2","O3","O4","O5","O6","O7","O8","O9","O10"]}' > lesson.json
[ -e '${dossier}/categorie-histoire' ] && echo '{"titre":"Les volcans","categorie":"Histoire"}' > lesson.json
[ -e '${dossier}/ensuite' ] && echo '{"titre":"Les volcans","categorie":"Sciences","ensuite":"Les volcans endormis"}' > lesson.json
[ -e '${dossier}/recalage' ] && cp '${dossier}/recalage' recalage.json
echo '<h1>Volcans</h1>' > lessons/0001-volcans.html
[ -e '${dossier}/images-page' ] && cp '${dossier}/images-page' lessons/0002-images.html
[ -e '${dossier}/images-manifeste' ] && cp '${dossier}/images-manifeste' images.json
if [ -e '${dossier}/choix' ]; then
  printf '%s\\n' '{"result":"Pourquoi ?\\nCHOIX: Un exposé | Un devoir","session_id":"s-123","is_error":false'"$COUT"'}'
  exit 0
fi
echo '{"result":"Bonjour !","session_id":"s-123","is_error":false'"$COUT"'}'
`, { mode: 0o755 });
  serveur = await lancerServeur({
    env: { CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier, ELEVES_DIR: eleves, CARTABLE_IMAGES_LOCALES: '1', CARTABLE_HORLOGE_INJECTABLE: '1', CARTABLE_PREPARATION: '0' },
  });
  base = `http://localhost:${serveur.port}`;
});

after(async () => {
  serveur.arreter();
  // Un faux `claude` de Propositions lancé juste avant l'arrêt peut encore écrire ici : on réessaie.
  await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

// `entetes` : en-têtes en plus, comme X-Cartable-Maintenant pour fixer la date du serveur.
const appel = async (url, method = 'GET', body, entetes = {}) => {
  const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...entetes }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => null), res };
};

test('slugify retire accents et majuscules', () => {
  assert.equal(slugify('Zoé-Test'), 'zoe-test');
});

test('les Élèves sont rangés dans ELEVES_DIR, jamais dans le eleves/ du dépôt', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Isole-Test', age: 9, niveau: 'Primaire 4' })).status, 201);
  assert.equal(JSON.parse(await fs.readFile(path.join(eleves, 'isole-test', 'profil.json'), 'utf8')).pseudo, 'Isole-Test');
  await assert.rejects(fs.access(path.join(elevesDuDepot, 'isole-test')), { code: 'ENOENT' });
});

test('parcours : créer élève, leçon, message, fichier de leçon', async () => {
  const cree = await appel('/api/eleves', 'POST', { pseudo: 'Zoé-Test', age: 11, niveau: 'Primaire 6' });
  assert.equal(cree.status, 201);
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'zoe-test', age: 11, niveau: 'Primaire 6' })).status, 409);
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: '../x', age: 11, niveau: 'Primaire 6' })).status, 400);

  const lecon = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans' });
  assert.equal(lecon.status, 201);
  assert.equal(lecon.data.titre, 'Les volcans');
  assert.equal(lecon.data.categorie, 'Sciences');
  assert.equal(lecon.data.sessionId, 's-123');
  assert.deepEqual(lecon.data.pages, ['0001-volcans.html']);

  const suite = await appel(`/api/eleves/zoe-test/lecons/${lecon.data.id}/messages`, 'POST', { texte: 'ok' });
  assert.equal(suite.data.messages.length, 4);

  const liste = await appel('/api/eleves/zoe-test/lecons');
  assert.equal(liste.data[0].categorie, 'Sciences');
  assert.equal(liste.data[0].messages, undefined);

  const page = await fetch(`${base}/fichiers/zoe-test/${lecon.data.id}/lessons/0001-volcans.html`);
  assert.equal(page.status, 200);
  assert.equal((await fetch(`${base}/fichiers/zoe-test/${lecon.data.id}/..%2F..%2Fprofil.json`)).status, 403);
});

test('Séance : Réponses proposées sur le message du prof, retour de quiz avec action recommandée', async () => {
  await fs.writeFile(path.join(dossier, 'choix'), '');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les tornades' })).data;
  await fs.rm(path.join(dossier, 'choix'));
  assert.equal(lecon.messages.at(-1).texte, 'Pourquoi ?');
  assert.deepEqual(lecon.messages.at(-1).choix, ['Un exposé', 'Un devoir']);

  const retours = `/api/eleves/zoe-test/lecons/${lecon.id}/retours`;
  assert.equal((await appel(retours, 'POST', { score: 'beaucoup' })).status, 400);
  // Retour de quiz instantané : composé par l'appli, sans lancer le prof.
  const demarre = path.join(dossier, `demarre-${lecon.id}`);
  await fs.rm(demarre);
  const retour = await appel(retours, 'POST', { score: 70, page: '0001-volcans.html' });
  assert.equal(retour.status, 200);
  await assert.rejects(fs.access(demarre), { code: 'ENOENT' });
  const [eleve, prof] = retour.data.messages.slice(-2);
  assert.equal(eleve.texte, '📝 Quiz terminé : 70 %');
  assert.equal(prof.role, 'agent');
  assert.equal(prof.texte, 'Bien joué : 70 %. Tu es sur la bonne voie ! 💪\nLa prochaine page commencera par ce que tu as raté.');
  assert.deepEqual(prof.retourQuiz, { score: 70, action: 'suivante' }); // Leçon libre : toujours Étape suivante
  assert.equal(retour.data.scores.length, 0); // le score s'enregistre par /scores
  assert.equal(retour.data.cout.tours, 1); // aucun tour du prof compté pour le Retour
});

test('sujet libre : 80 caractères au plus, espaces autour non comptés', async () => {
  const refus = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'a'.repeat(81) });
  assert.equal(refus.status, 400);
  assert.match(refus.data.erreur, /80/);
  const lecon = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: `  ${'b'.repeat(80)}  ` });
  assert.equal(lecon.status, 201);
  assert.equal(lecon.data.sujet, 'b'.repeat(80));
});

test('sujet libre cadré : le prof reçoit la consigne ; s\'il refuse, la Leçon garde son sujet et propose des sujets voisins', async () => {
  const lecon = await avecFichier('refuser', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'un sujet bizarre' })).data);
  const args = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  assert.match(args, /un sujet bizarre/);
  assert.match(args, /choquant/);
  assert.equal(lecon.titre, 'un sujet bizarre');
  assert.deepEqual(lecon.pages, []);
  assert.equal(lecon.messages[0].texte, 'un sujet bizarre');
  assert.deepEqual(lecon.messages.at(-1).choix, ['Les volcans', 'Les dinosaures', 'Les planètes']);
  const resume = (await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id);
  assert.equal(resume.titre, 'un sujet bizarre');
  assert.equal((await appel(`/api/eleves/zoe-test/lecons/${lecon.id}`)).data.titre, 'un sujet bizarre');

  // L'élève choisit un sujet voisin : la Leçon démarre normalement, sans nouvelle consigne de cadrage.
  const suite = (await message(lecon, 'Les volcans')).data;
  assert.equal(suite.titre, 'Les volcans');
  assert.deepEqual(suite.pages, ['0001-volcans.html']);
  assert.doesNotMatch(await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8'), /choquant/);
});

test('Rebond : l\'action recommandée par le dernier Retour de quiz construit la consigne du prof', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les séismes' })).data;
  const rebonds = `/api/eleves/zoe-test/lecons/${lecon.id}/rebonds`;
  const args = path.join(dossier, `args-${lecon.id}`);
  // Sans Retour de quiz, aucun Rebond n'est proposé.
  assert.equal((await appel(rebonds, 'POST', { action: 'suivante' })).status, 400);

  await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/retours`, 'POST', { score: 90 });
  assert.equal((await appel(rebonds, 'POST', { action: 'sauter' })).status, 400);
  assert.equal((await appel(rebonds, 'POST', { action: 'toString' })).status, 400);
  assert.equal((await appel(rebonds, 'POST', { texte: 'Je veux passer à la suite.' })).status, 400);
  const incoherent = await appel(rebonds, 'POST', { action: 'defi' }); // Leçon libre : Étape suivante seulement
  assert.equal(incoherent.status, 400);
  assert.equal((await appel(`/api/eleves/zoe-test/lecons/${lecon.id}`)).data.messages.length, 4);

  const suite = await appel(rebonds, 'POST', { action: 'suivante' });
  assert.equal(suite.status, 200);
  const consigne = await fs.readFile(args, 'utf8');
  assert.match(consigne, /Rebond : Étape suivante/);
  // Un Rebond déjà choisi ne se rejoue pas (double clic).
  assert.equal((await appel(rebonds, 'POST', { action: 'suivante' })).status, 400);
  assert.match(consigne, /même Leçon/);
  assert.doesNotMatch(consigne, /Je veux/);
  const eleve = suite.data.messages.at(-2);
  assert.equal(eleve.role, 'eleve');
  assert.equal(eleve.texte, '➡️ Je suis prêt pour la suite.');

  // Leçon libre : même après un quiz raté, Étape suivante ; Revoir est refusé.
  const rate = await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/retours`, 'POST', { score: 40 });
  assert.equal(rate.data.messages.at(-1).retourQuiz.action, 'suivante');
  assert.equal((await appel(rebonds, 'POST', { action: 'revoir' })).status, 400);
  assert.equal((await appel(rebonds, 'POST', { action: 'suivante' })).status, 200);
  assert.match(await fs.readFile(args, 'utf8'), /Rebond : Étape suivante/);
});

test('Rebonds proposés : exposés par la Leçon lue, pas par la liste ; la route refuse les autres', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const rebond = (action) => appel(`${url}/rebonds`, 'POST', { action });
  assert.deepEqual(lecon.rebondsProposes, []);
  assert.equal((await rebond('defi')).status, 400);

  assert.deepEqual((await appel(`${url}/retours`, 'POST', { score: 50 })).data.rebondsProposes, ['revoir']);
  assert.equal((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id).rebondsProposes, undefined);
  assert.equal((await rebond('defi')).status, 400);
  const revoir = await rebond('revoir');
  assert.equal(revoir.status, 200);
  assert.deepEqual(revoir.data.rebondsProposes, []);

  assert.deepEqual((await appel(`${url}/retours`, 'POST', { score: 90 })).data.rebondsProposes, ['defi']);
  assert.equal((await rebond('defi')).status, 200);
  const termine = (await appel(`${url}/retours`, 'POST', { score: 90 })).data;
  assert.equal(termine.messages.at(-1).retourQuiz.action, 'terminee');
  assert.deepEqual(termine.rebondsProposes, ['reviser']);
  assert.deepEqual((await appel(url)).data.rebondsProposes, ['reviser']);
});

test('Score enregistré pendant un Défi en cours : marqué « quiz de Défi »', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const quiz = async (score) => {
    await appel(`${url}/scores`, 'POST', { score, page: 'p.html' });
    return (await appel(`${url}/retours`, 'POST', { score, page: 'p.html' })).data;
  };
  await quiz(90);
  await appel(`${url}/rebonds`, 'POST', { action: 'defi' });
  const apres = await quiz(95);
  assert.equal(apres.scores[0].defi, undefined);
  assert.equal(apres.scores[1].defi, true);
  assert.equal(apres.scores[1].score, 95);
});

test('Continuer : en Leçon libre, le prof écrit la suite prévue dans lesson.json en créant la page ; la Leçon et la liste l\'exposent', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les laves' })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const args = path.join(dossier, `args-${lecon.id}`);
  assert.equal(lecon.ensuite, null);
  assert.match(await fs.readFile(args, 'utf8'), /"ensuite": "<titre court/);

  const page = await avecFichier('ensuite', () => message(lecon, 'ok'));
  assert.equal(page.data.ensuite, 'Les volcans endormis');
  assert.equal((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id).ensuite, 'Les volcans endormis');
  // Tant que le quiz de la dernière page n'est pas fait, « Continuer » ramène à cette page : la carte n'annonce pas la suite.
  assert.equal(page.data.quizEnAttente, true);
  assert.equal((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id).quizEnAttente, true);
  await appel(`${url}/scores`, 'POST', { score: 40, page: '0001-volcans.html' });
  assert.equal((await appel(url)).data.quizEnAttente, false);
  assert.equal((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id).quizEnAttente, false);

  // Le Retour de quiz, instantané, garde le titre annoncé ; l'Étape suivante le rappelle au prof.
  const retour = (await appel(`${url}/retours`, 'POST', { score: 40 })).data;
  assert.equal(retour.ensuite, 'Les volcans endormis');
  assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'suivante' })).status, 200);
  assert.match(await fs.readFile(args, 'utf8'), /annoncé cette page : « Les volcans endormis »/);
  // La nouvelle page n'annonce rien : plus de titre annoncé.
  assert.equal((await appel(url)).data.ensuite, null);
});

test('Continuer : une ancienne Leçon libre garde le titre annoncé par son dernier Retour de quiz, tant que lesson.json n\'en a pas', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les geysers' })).data;
  const dir = path.join(eleves, 'zoe-test', 'lecons', lecon.id);
  const etat = JSON.parse(await fs.readFile(path.join(dir, 'etat.json'), 'utf8'));
  etat.messages.push(
    { role: 'eleve', texte: '📝 Quiz terminé : 70 %' },
    { role: 'agent', texte: 'Bravo !', retourQuiz: { score: 70, action: 'suivante', ensuite: 'Les geysers d\'Islande' } },
  );
  await fs.writeFile(path.join(dir, 'etat.json'), JSON.stringify(etat));
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  assert.equal((await appel(url)).data.ensuite, 'Les geysers d\'Islande');
  assert.equal((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id).ensuite, 'Les geysers d\'Islande');

  // Dès que le prof l'écrit dans lesson.json, c'est ce titre-là qui compte.
  await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: 'Les geysers', ensuite: 'Les sources chaudes' }));
  assert.equal((await appel(url)).data.ensuite, 'Les sources chaudes');
});

test('Continuer : une Leçon de révision n\'annonce pas de suite', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = await avecFichier('ensuite', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data);
  assert.equal(lecon.ensuite, null);
  await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/retours`, 'POST', { score: 85 });
  assert.equal((await appel(`/api/eleves/zoe-test/lecons/${lecon.id}`)).data.ensuite, null);
});

test('Rebond : Défi après un quiz réussi en Leçon de révision', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const rebonds = `/api/eleves/zoe-test/lecons/${lecon.id}/rebonds`;
  await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/retours`, 'POST', { score: 85 });
  assert.equal((await appel(rebonds, 'POST', { action: 'suivante' })).status, 400);
  const defi = await appel(rebonds, 'POST', { action: 'defi' });
  assert.equal(defi.status, 200);
  assert.equal(defi.data.messages.at(-2).texte, '🏆 Je veux un défi plus difficile.');
  const consigne = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  assert.match(consigne, /Rebond : Défi/);
  assert.match(consigne, /au moins la moitié des questions comptées/i);
  assert.match(consigne, /ne reprend une question de la page précédente/);
});

test('Consignes du prof (#260) : Défi, QCM, Nombres et sujets de vie, chacune dans son cas', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les séismes' })).data;
  const args = path.join(dossier, `args-${lecon.id}`);
  const premier = await fs.readFile(args, 'utf8');
  // QCM et sujets de vie : toujours dans les consignes, le prof juge du cas (un QCM écrit, une mission de vie quotidienne).
  assert.match(premier, /écris d'abord deux ou trois erreurs/);
  assert.match(premier, /sujet de vie quotidienne/i);
  assert.match(premier, /au moins deux réponses défendables/);
  // Pas de Défi en Leçon libre, et pas encore de Catégorie au premier tour : ni consigne de Défi ni de Nombres.
  assert.doesNotMatch(premier, /au moins la moitié des questions comptées/i);
  assert.doesNotMatch(premier, /refais chaque calcul à rebours/);
  // Catégorie Sciences : la consigne Nombres accompagne l'Étape suivante, sans celle du Défi.
  await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/retours`, 'POST', { score: 90 });
  await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/rebonds`, 'POST', { action: 'suivante' });
  const suite = await fs.readFile(args, 'utf8');
  assert.match(suite, /refais chaque calcul à rebours/);
  assert.match(suite, /1 chance sur 5/);
  assert.doesNotMatch(suite, /au moins la moitié des questions comptées/i);

  // Catégorie Histoire, sans calcul dans ses questions : pas de consigne Nombres.
  await fs.writeFile(path.join(dossier, 'categorie-histoire'), '');
  try {
    const histoire = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les châteaux forts' })).data;
    await appel(`/api/eleves/zoe-test/lecons/${histoire.id}/retours`, 'POST', { score: 90 });
    await appel(`/api/eleves/zoe-test/lecons/${histoire.id}/rebonds`, 'POST', { action: 'suivante' });
    assert.doesNotMatch(await fs.readFile(path.join(dossier, `args-${histoire.id}`), 'utf8'), /refais chaque calcul à rebours/);
  } finally {
    await fs.rm(path.join(dossier, 'categorie-histoire'), { force: true });
  }
});

test('Leçon terminée : un Défi réussi termine la Leçon de révision, un Défi raté ne la « dé-termine » pas', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  // Une Leçon sans les nouveaux champs (comme les Leçons existantes) se lit comme non terminée.
  assert.equal(lecon.terminee, null);
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const retour = async (score) => (await appel(`${url}/retours`, 'POST', { score })).data;
  const rebond = (action) => appel(`${url}/rebonds`, 'POST', { action });
  const resume = async () => (await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id);

  // Un quiz ordinaire réussi recommande un Défi sans terminer la Leçon, même deux fois de suite.
  assert.equal((await retour(95)).messages.at(-1).retourQuiz.action, 'defi');
  assert.equal((await retour(95)).terminee, null);
  // Tant que la Leçon n'est pas terminée, aucun autre Rebond que celui recommandé.
  assert.equal((await rebond('terminee')).status, 400);

  // Défi raté : Revoir, toujours pas terminée.
  assert.equal((await rebond('defi')).status, 200);
  const rate = await retour(60);
  assert.deepEqual(rate.messages.at(-1).retourQuiz, { score: 60, action: 'revoir' });
  assert.equal(rate.terminee, null);
  assert.equal((await rebond('defi')).status, 400);
  assert.equal((await rebond('revoir')).status, 200);

  // Quiz de la page Revoir réussi (pas un Défi), puis Défi réussi : Leçon terminée.
  assert.equal((await retour(85)).messages.at(-1).retourQuiz.action, 'defi');
  assert.equal((await rebond('defi')).status, 200);
  const reussi = await retour(90);
  assert.deepEqual(reussi.messages.at(-1).retourQuiz, { score: 90, action: 'terminee', nouvellesEtoiles: ['defi'] });
  assert.match(reussi.messages.at(-1).texte, /ta Leçon est terminée/);
  const terminee = reussi.terminee;
  assert.ok(!Number.isNaN(Date.parse(terminee)));
  assert.equal((await resume()).terminee, terminee);
  assert.equal((await appel(url)).data.terminee, terminee);
  // La Maîtrise ne dépend pas de l'état terminé.
  assert.equal(reussi.maitrise, null);

  // Sur une Leçon terminée, seul Réviser est proposé : plus de « Nouveau défi ».
  assert.deepEqual(reussi.rebondsProposes, ['reviser']);
  assert.equal((await rebond('terminee')).status, 400);
  assert.equal((await rebond('defi')).status, 400);
  const reviser = await rebond('reviser');
  assert.equal(reviser.status, 200);
  assert.equal(reviser.data.messages.at(-2).texte, '📚 Je veux réviser.');
  const args = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  assert.match(args, /Rebond : Réviser/);
  assert.match(args, /page de révision fidèle au Document source/);
  assert.doesNotMatch(args, /Je veux réviser/);
  assert.equal((await rebond('reviser')).status, 400); // une seule fois par Retour de quiz
  assert.equal(reviser.data.terminee, terminee);

  // Le cycle d'une révision reprend : quiz raté → Revoir, la Leçon reste terminée.
  const rateApres = await retour(30);
  assert.equal(rateApres.messages.at(-1).retourQuiz.action, 'revoir');
  assert.equal(rateApres.terminee, terminee);
  assert.equal((await rebond('defi')).status, 400);
  assert.equal((await rebond('revoir')).status, 200);
  // Quiz réussi → Défi ; Défi raté → Revoir, toujours terminée (même date).
  assert.equal((await retour(85)).messages.at(-1).retourQuiz.action, 'defi');
  assert.equal((await rebond('defi')).status, 200);
  const defiRate = await retour(40);
  assert.equal(defiRate.messages.at(-1).retourQuiz.action, 'revoir');
  assert.equal(defiRate.terminee, terminee);
  assert.equal((await rebond('revoir')).status, 200);
  assert.equal((await retour(90)).messages.at(-1).retourQuiz.action, 'defi');
  assert.equal((await rebond('defi')).status, 200);
  // Nouveau Défi réussi : Leçon terminée, date de fin inchangée, et Réviser de nouveau proposé.
  const reussiApres = await retour(100);
  assert.equal(reussiApres.messages.at(-1).retourQuiz.action, 'terminee');
  assert.equal(reussiApres.terminee, terminee);
  assert.deepEqual(reussiApres.rebondsProposes, ['reviser']);
});

test('Leçon libre laissée plus d\'une semaine : Réviser à côté d\'Étape suivante, révision sans rien rapporter, puis Étape suivante', () =>
  avecFichier('objectifs', async () => {
    const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les sources chaudes' })).data;
    const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
    const page = path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'lessons', '0001-volcans.html');
    const rebond = (action) => appel(`${url}/rebonds`, 'POST', { action });
    const quiz = async (score, objectifs, bonus) => {
      await appel(`${url}/scores`, 'POST', { score, page: '0001-volcans.html', objectifs, bonus });
      return (await appel(`${url}/retours`, 'POST', { score, page: '0001-volcans.html' })).data;
    };

    // Dernière page récente : seulement Étape suivante.
    assert.deepEqual((await quiz(85, [1])).rebondsProposes, ['suivante']);
    assert.equal((await rebond('reviser')).status, 400);
    // La page la plus récente vieillit de 8 jours : Réviser s'ajoute.
    const ilYa8Jours = new Date(Date.now() - 8 * JOUR_MS);
    await fs.utimes(page, ilYa8Jours, ilYa8Jours);
    assert.deepEqual((await appel(url)).data.rebondsProposes, ['suivante', 'reviser']);

    const reviser = await rebond('reviser');
    assert.equal(reviser.status, 200);
    assert.equal(reviser.data.reviserEnCours, true);
    assert.equal(reviser.data.messages.at(-2).texte, '📚 Je veux réviser.');
    const args = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
    assert.match(args, /Rebond : Réviser/);
    assert.match(args, /page de révision des pages déjà vues/);

    // Règles d'une révision : raté → Revoir, réussi → Défi, Défi réussi → Étape suivante et fin de la phase.
    assert.deepEqual((await quiz(50, [2])).rebondsProposes, ['revoir']);
    assert.equal((await rebond('revoir')).status, 200);
    assert.deepEqual((await quiz(90, [2])).rebondsProposes, ['defi']);
    assert.equal((await rebond('defi')).status, 200);
    const fin = await quiz(95, [2, 3], { reussies: 3, total: 3 });
    assert.deepEqual(fin.messages.at(-1).retourQuiz, { score: 95, action: 'suivante' });
    assert.deepEqual(fin.rebondsProposes, ['suivante']);
    assert.equal(fin.reviserEnCours, false);
    assert.equal(fin.terminee, null);

    // Scores de la révision marqués : ils comptent dans la Maîtrise, n'atteignent aucun Objectif, Niveau inchangé.
    assert.deepEqual(fin.scores.map((s) => s.reviser), [undefined, true, true, true]);
    assert.deepEqual(fin.objectifs.map((o) => o.atteint), [true, false, false]);
    assert.equal(fin.niveauLecon, 2);
    assert.equal(fin.maitrise.pourcentage, 78); // (50 + 90 + 95) / 3
  }));

test('Réviser en cours : les scores faits en Révisant sont marqués, jusqu\'au Défi réussi', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const rebond = (action) => appel(`${url}/rebonds`, 'POST', { action });
  const quiz = async (score) => {
    await appel(`${url}/scores`, 'POST', { score, page: 'p.html' });
    return (await appel(`${url}/retours`, 'POST', { score, page: 'p.html' })).data;
  };
  assert.equal(lecon.reviserEnCours, false);
  await quiz(90);
  await rebond('defi');
  await quiz(90); // Leçon terminée
  assert.equal((await rebond('reviser')).data.reviserEnCours, true);
  await quiz(50);
  await rebond('revoir');
  await quiz(85);
  await rebond('defi');
  const fin = await quiz(95);
  assert.equal(fin.reviserEnCours, false);
  assert.deepEqual(fin.scores.map((s) => s.reviser), [undefined, undefined, true, true, true]);
  // Après le Défi réussi, plus en Révisant : un score n'est plus marqué.
  await appel(`${url}/scores`, 'POST', { score: 70, page: 'p.html' });
  assert.equal((await appel(url)).data.scores.at(-1).reviser, undefined);
});

test('Leçon terminée : une Leçon libre ne l\'est jamais', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les comètes' })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  await appel(`${url}/retours`, 'POST', { score: 90 });
  assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'defi' })).status, 400);
  assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'suivante' })).status, 200);
  const apres = (await appel(`${url}/retours`, 'POST', { score: 100 })).data;
  assert.equal(apres.messages.at(-1).retourQuiz.action, 'suivante');
  assert.equal(apres.terminee, null);
  assert.equal((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id).terminee, null);
});

test('Leçon terminée : une Leçon existante, sans les nouveaux champs, se lit comme non terminée', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  // Leçon d'avant les Leçons terminées : etat.json tel qu'il était écrit alors.
  const fichier = path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'etat.json');
  const { id, sujet, mode, sessionId, creee, derniereActivite, messages, scores } = JSON.parse(await fs.readFile(fichier, 'utf8'));
  await fs.writeFile(fichier, JSON.stringify({ id, sujet, mode, sessionId, creee, derniereActivite, messages, scores }));
  assert.equal((await appel(url)).data.terminee, null);
  assert.equal((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id).terminee, null);
  // Pas de Défi en cours : un quiz réussi recommande un Défi, sans terminer la Leçon.
  const apres = (await appel(`${url}/retours`, 'POST', { score: 90 })).data;
  assert.equal(apres.messages.at(-1).retourQuiz.action, 'defi');
  assert.equal(apres.terminee, null);
});

test('révision :documents rangés dans sources/, formats refusés', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const refus = await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'virus.exe', data: pdf }] });
  assert.equal(refus.status, 400);

  const lecon = await appel('/api/eleves/zoe-test/lecons', 'POST', {
    fichiers: [{ nom: 'page1.PDF', data: pdf }, { nom: 'photo.jpg', data: pdf }],
    dateControle: '2026-10-09',
  });
  assert.equal(lecon.status, 201);
  assert.equal(lecon.data.mode, 'revision');
  assert.match(lecon.data.messages[0].texte, /contrôle le/);
  assert.doesNotMatch(await fs.readFile(path.join(dossier, `args-${lecon.data.id}`), 'utf8'), /choquant/);
  const sources = await fs.readdir(path.join(eleves, 'zoe-test', 'lecons', lecon.data.id, 'sources'));
  assert.deepEqual(sources, ['01.pdf', '02.jpg']);
});

test('Révision avec photo depuis l\'écran interro : la Leçon garde la matière choisie et la notion', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const url = '/api/eleves/zoe-test/lecons';
  assert.equal((await appel(url, 'POST', { fichiers: [{ nom: 'p.pdf', data: pdf }], interro: { categorie: 'Cuisine', mots: '' } })).status, 400);
  const creee = await appel(url, 'POST', { fichiers: [{ nom: 'p.pdf', data: pdf }], interro: { categorie: 'Sciences', mots: 'Les volcans' }, dateControle: '2999-01-10' });
  assert.equal(creee.status, 201);
  assert.deepEqual(creee.data.interro, { categorie: 'Sciences', mots: 'Les volcans' });
  assert.equal(creee.data.categorie, 'Sciences');
  assert.equal(creee.data.sansDocument, false);
});

test('Interro décrite : des mots sans photo ouvrent une Leçon de révision sans Document source, calibrée par le prof', async () => {
  const url = '/api/eleves/zoe-test/lecons';
  const mots = 'les volcans et les séismes';
  assert.equal((await appel(url, 'POST', { interro: { categorie: 'Sciences', mots: '   ' } })).status, 400);
  assert.equal((await appel(url, 'POST', { interro: { categorie: 'Sciences', mots: 'x'.repeat(81) } })).status, 400);
  assert.equal((await appel(url, 'POST', { interro: { categorie: 'Cuisine', mots } })).status, 400);

  const creee = await appel(url, 'POST', { interro: { categorie: 'Sciences', mots }, dateControle: '2999-01-10' });
  assert.equal(creee.status, 201);
  const lecon = creee.data;
  assert.equal(lecon.mode, 'revision');
  assert.deepEqual(lecon.interro, { categorie: 'Sciences', mots });
  assert.equal(lecon.categorie, 'Sciences');
  assert.equal(lecon.dateControle, '2999-01-10');
  assert.equal(lecon.sansDocument, true);
  assert.equal(lecon.messages[0].texte, `📝 Mon interro : ${mots}.`);
  await assert.rejects(fs.readdir(path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'sources')), { code: 'ENOENT' });
  const args = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  assert.match(args, new RegExp(`Mission à écrire dans MISSION\\.md : « préparer ton interro sur ${mots}, comme on le voit en classe de Primaire 6, pour ton contrôle du 2999-01-10 »`));
  assert.match(args, /3 ou 4 Objectifs au plus/);
  assert.match(args, /Pré-test[^\n]*tiré du contexte de la mission/);
  assert.doesNotMatch(args, /sources\//);
  const liste = (await appel(url)).data.find((l) => l.id === lecon.id);
  assert.equal(liste.interro.mots, mots);
});

test('photo ajoutée à une Leçon existante : rangée à la suite des sources, lue par le prof, mode inchangé, refus', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const { data: lecon } = await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page1.pdf', data: pdf }] });
  const avant = (await appel('/api/eleves/zoe-test/lecons')).data.length;
  const lecture = () => fs.readdir(path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'sources'));
  assert.deepEqual(await lecture(), ['01.pdf']);

  const refus = await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/sources`, 'POST', { fichiers: [{ nom: 'virus.exe', data: pdf }] });
  assert.equal(refus.status, 400);
  assert.equal((await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/sources`, 'POST', { fichiers: [] })).status, 400);
  assert.equal((await appel('/api/eleves/zoe-test/lecons/inconnue/sources', 'POST', { fichiers: [{ nom: 'a.jpg', data: pdf }] })).status, 404);

  const ajout = await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/sources`, 'POST', { fichiers: [{ nom: 'photo.JPG', data: pdf }, { nom: 'suite.pdf', data: pdf }] });
  assert.equal(ajout.status, 201);
  assert.equal(ajout.data.id, lecon.id);
  assert.equal(ajout.data.mode, 'revision');
  assert.deepEqual(await lecture(), ['01.pdf', '02.jpg', '03.pdf'], 'les anciennes sources ne sont pas écrasées');
  assert.equal((await appel('/api/eleves/zoe-test/lecons')).data.length, avant, 'aucune nouvelle Leçon');
  const args = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  assert.match(args, /sources\/02\.jpg, sources\/03\.pdf/);
  assert.match(args, /n'ajoute que les Objectifs|n'ajoute que ceux/);
  const evenements = await fs.readFile(path.join(eleves, 'zoe-test', 'evenements.jsonl'), 'utf8').catch(() => '');
  assert.match(evenements, /photo-lecon/);

  await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/archivage`, 'POST');
  assert.equal((await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/sources`, 'POST', { fichiers: [{ nom: 'a.jpg', data: pdf }] })).status, 409);
});

test('Interro décrite : la première photo recale les Objectifs (retrait, ajout, atteint gardé) ; la deuxième n\'enlève rien', async () => {
  const jpg = Buffer.from('%PDF-1.4 faux').toString('base64');
  const { data: lecon } = await appel('/api/eleves/zoe-test/lecons', 'POST', { interro: { categorie: 'Sciences', mots: 'les volcans' }, dateControle: '2999-01-10' });
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  await fs.writeFile(path.join(dossier, 'objectifs'), '');
  await appel(`${url}/messages`, 'POST', { texte: 'ok' }); // le prof pose 3 Objectifs provisoires
  await appel(`${url}/scores`, 'POST', { score: 100, page: '0001-volcans.html', objectifs: [1] });
  assert.equal((await appel(url)).data.sansDocument, true);
  // Il veut retirer le 1 (atteint : refusé) et le 2, et ajouter un Objectif.
  await fs.writeFile(path.join(dossier, 'recalage'), JSON.stringify({ garder: [3], retirer: [1, 2], ajouter: ['Comparer deux volcans'] }));
  const premiere = await appel(`${url}/sources`, 'POST', { fichiers: [{ nom: 'photo.jpg', data: jpg }] });
  assert.equal(premiere.status, 201);
  assert.match(await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8'), /recalage\.json/);
  assert.deepEqual(premiere.data.objectifs.map((o) => [o.numero, o.texte, o.atteint]),
    [[1, 'Nommer les parties d’un volcan', true], [3, 'Situer trois volcans', false], [4, 'Comparer deux volcans', false]]);
  assert.equal(premiere.data.sansDocument, false);
  // Deuxième photo : règle ordinaire, même si le prof écrit encore un recalage.
  await fs.writeFile(path.join(dossier, 'recalage'), JSON.stringify({ retirer: [3, 4] }));
  const seconde = await appel(`${url}/sources`, 'POST', { fichiers: [{ nom: 'suite.jpg', data: jpg }] });
  assert.deepEqual(seconde.data.objectifs.map((o) => o.numero).slice(0, 2), [1, 3], 'rien de plus retiré, le 2 reste retiré');
  assert.match(await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8'), /N'ajoute que les Objectifs/);
  await fs.rm(path.join(dossier, 'recalage'));
  await fs.rm(path.join(dossier, 'objectifs'));
});

test('Interro décrite : un recalage mal formé ne change rien ; une photo sur une autre Leçon garde la règle ordinaire', async () => {
  const jpg = Buffer.from('%PDF-1.4 faux').toString('base64');
  await fs.writeFile(path.join(dossier, 'objectifs'), '');
  const { data: lecon } = await appel('/api/eleves/zoe-test/lecons', 'POST', { interro: { categorie: 'Sciences', mots: 'les volcans' } });
  await fs.writeFile(path.join(dossier, 'recalage'), '{ pas du json');
  const r = await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/sources`, 'POST', { fichiers: [{ nom: 'photo.jpg', data: jpg }] });
  assert.equal(r.status, 201);
  assert.deepEqual(r.data.objectifs.map((o) => o.numero), [1, 2, 3]);
  const { data: autre } = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les cartes' });
  await fs.writeFile(path.join(dossier, 'recalage'), JSON.stringify({ retirer: [1, 2, 3] }));
  const a = await appel(`/api/eleves/zoe-test/lecons/${autre.id}/sources`, 'POST', { fichiers: [{ nom: 'photo.jpg', data: jpg }] });
  assert.deepEqual(a.data.objectifs.map((o) => o.numero), [1, 2, 3]);
  assert.match(await fs.readFile(path.join(dossier, `args-${autre.id}`), 'utf8'), /N'ajoute que les Objectifs/);
  await fs.rm(path.join(dossier, 'recalage'));
  await fs.rm(path.join(dossier, 'objectifs'));
});

test('Préparer une interro : la date de contrôle d\'une Leçon existante, remplacée par une nouvelle date future', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const { data: lecon } = await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page1.pdf', data: pdf }], dateControle: '2999-01-10' });
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}/controle`;
  const avant = (await appel('/api/eleves/zoe-test/lecons')).data.length;
  const posee = await appel(url, 'POST', { dateControle: '2999-01-05' });
  assert.equal(posee.status, 200);
  assert.equal(posee.data.dateControle, '2999-01-05', 'la nouvelle date remplace l\'ancienne');
  assert.equal((await appel(`/api/eleves/zoe-test/lecons/${lecon.id}`)).data.dateControle, '2999-01-05');
  assert.equal((await appel('/api/eleves/zoe-test/lecons')).data.length, avant, 'aucune nouvelle Leçon');
  for (const dateControle of ['2000-01-01', '2999-02-31', '', undefined]) assert.equal((await appel(url, 'POST', { dateControle })).status, 400, String(dateControle));
  assert.equal((await appel('/api/eleves/zoe-test/lecons/inconnue/controle', 'POST', { dateControle: '2999-01-05' })).status, 404);
  await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/archivage`, 'POST');
  assert.equal((await appel(url, 'POST', { dateControle: '2999-01-06' })).status, 409);
});

test('Préparer une interro : le rattachement d\'une matière, sans tour du prof', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page1.pdf', data: pdf }] });
  assert.equal((await appel('/api/eleves/zoe-test/interro/rattachement')).status, 400);
  assert.equal((await appel('/api/eleves/zoe-test/interro/rattachement?categorie=Inconnue')).status, 400);
  const lancements = await fs.readdir(dossier);
  const r = await appel(`/api/eleves/zoe-test/interro/rattachement?categorie=${encodeURIComponent('Français')}&titre=${encodeURIComponent('conjugaison')}`);
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.data), ['meilleure', 'recentes', 'notions']);
  assert.deepEqual(await fs.readdir(dossier), lancements, 'aucun claude lancé');
});

test('Maîtrise : pas encore évaluée, puis moyenne des 3 derniers scores et paliers', async () => {
  const { data: lecon } = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les fractions' });
  const maitrise = async () => (await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id).maitrise;
  assert.equal(await maitrise(), null);

  assert.equal((await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/scores`, 'POST', { score: 140 })).status, 400);
  // Comme le Retour de quiz : un score absent ou vide est refusé (pas compté comme 0 %).
  for (const score of [null, '', undefined]) {
    assert.equal((await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/scores`, 'POST', { score })).status, 400);
  }
  const score = (s) => appel(`/api/eleves/zoe-test/lecons/${lecon.id}/scores`, 'POST', { score: s, page: '0001-volcans.html' });

  assert.equal((await score(20)).status, 201);
  assert.deepEqual(await maitrise(), { pourcentage: 20, palier: 'à revoir' });
  await score(70);
  await score(90);
  assert.deepEqual(await maitrise(), { pourcentage: 60, palier: 'à consolider' });
  await score(80);
  assert.deepEqual(await maitrise(), { pourcentage: 80, palier: 'bien en tête' });
});

test('Maîtrise : paliers en mots, à revoir sous 50 %, à consolider jusqu’à 80 %, bien en tête à 80 % ou plus', async () => {
  const { data: lecon } = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les paliers' });
  const horloge = { 'X-Cartable-Maintenant': '2026-10-01T10:00:00.000Z' };
  const score = (s) => appel(`/api/eleves/zoe-test/lecons/${lecon.id}/scores`, 'POST', { score: s, page: '0001-paliers.html' }, horloge);
  const maitrise = async () => (await appel(`/api/eleves/zoe-test/lecons/${lecon.id}`, 'GET', undefined, horloge)).data.maitrise;
  assert.equal(await maitrise(), null);
  await score(49);
  assert.deepEqual(await maitrise(), { pourcentage: 49, palier: 'à revoir' });
  await score(51);
  assert.deepEqual(await maitrise(), { pourcentage: 50, palier: 'à consolider' });
  for (const s of [79, 79, 79]) await score(s);
  assert.deepEqual(await maitrise(), { pourcentage: 79, palier: 'à consolider' });
  await score(81);
  assert.deepEqual(await maitrise(), { pourcentage: 80, palier: 'bien en tête' });
});

test('Maîtrise : baisse de 10 points par semaine sans quiz au-delà de 3 semaines', async () => {
  const { data: lecon } = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans' });
  // Les scores sont stockés en clair dans etat.json (Espace personnel lisible) : on y place un vieux score.
  const fichier = path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'etat.json');
  const etat = JSON.parse(await fs.readFile(fichier, 'utf8'));
  etat.scores = [{ score: 90, date: new Date(Date.now() - 35 * JOUR_MS).toISOString() }];
  await fs.writeFile(fichier, JSON.stringify(etat));

  const liste = await appel('/api/eleves/zoe-test/lecons');
  assert.deepEqual(liste.data.find((l) => l.id === lecon.id).maitrise, { pourcentage: 70, palier: 'à consolider' });
});

test('Niveau de Leçon : niveau 1 au départ, monte quand un quiz réussi couvre un nouvel Objectif', async () => {
  const lecon = await avecFichier('objectifs', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans' })).data);
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const resume = async () => (await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id);
  const score = async (s, objectifs) => {
    const res = await appel(`${url}/scores`, 'POST', { score: s, page: '0001-volcans.html', objectifs });
    assert.equal(res.status, 201);
    return res.data;
  };
  assert.equal(lecon.niveauLecon, 1);
  assert.deepEqual(lecon.objectifs, [
    { texte: 'Nommer les parties d’un volcan', atteint: false, retenu: false, aConfirmer: false, numero: 1 },
    { texte: 'Expliquer une éruption', atteint: false, retenu: false, aConfirmer: false, numero: 2 },
    { texte: 'Situer trois volcans', atteint: false, retenu: false, aConfirmer: false, numero: 3 },
  ]);
  assert.equal((await resume()).niveauLecon, 1);

  // Quiz raté : rien ne change.
  assert.equal((await score(60, [1])).niveauLecon, 1);
  // Quiz réussi couvrant l'Objectif 1 : Niveau 2 ; numéros inexistants ou mal formés ignorés sans erreur.
  const reussi = await score(85, [1, 9, 0, '2', 1.5]);
  assert.equal(reussi.niveauLecon, 2);
  assert.deepEqual(reussi.objectifs.map((o) => o.atteint), [true, false, false]);
  assert.deepEqual(reussi.scores.at(-1).objectifs, [1]);
  // Objectif déjà atteint, puis quiz raté : le Niveau ne bouge pas, l'Objectif reste atteint.
  assert.equal((await score(100, [1])).niveauLecon, 2);
  assert.equal((await score(20, [1, 2])).niveauLecon, 2);
  assert.equal((await resume()).niveauLecon, 2);
  assert.deepEqual((await resume()).objectifs.map((o) => o.atteint), [true, false, false]);
  // Objectifs absents ou mal formés : le score s'enregistre quand même.
  assert.equal((await appel(`${url}/scores`, 'POST', { score: 90, objectifs: 'tous' })).status, 201);

  // Le Retour de quiz accepte aussi les numéros.
  assert.equal((await appel(`${url}/retours`, 'POST', { score: 90, page: '0001-volcans.html', objectifs: [2] })).status, 200);
});

test('Retenu : un Objectif réussi de nouveau au moins 24 heures plus tard est Retenu, dans la Leçon et la liste', async () => {
  const lecon = await avecFichier('objectifs', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans' })).data);
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const fichier = path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'etat.json');
  const retenus = (l) => l.objectifs.map((o) => o.retenu);
  const resume = async () => (await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id);
  // Dates des entrées de score fixées par le test, dans etat.json (Espace personnel lisible).
  const dater = async (...dates) => {
    const etat = JSON.parse(await fs.readFile(fichier, 'utf8'));
    etat.scores = etat.scores.map((s, i) => ({ ...s, date: dates[i] }));
    await fs.writeFile(fichier, JSON.stringify(etat));
  };
  for (const [score, objectifs] of [[85, [1, 2]], [90, [1]], [100, [2]]]) {
    assert.equal((await appel(`${url}/scores`, 'POST', { score, page: '0001-volcans.html', objectifs })).status, 201);
  }

  // Deux succès le même jour : atteints, pas Retenus.
  await dater('2026-10-01T09:00:00.000Z', '2026-10-01T18:00:00.000Z', '2026-10-01T20:00:00.000Z');
  assert.deepEqual(retenus((await appel(url)).data), [false, false, false]);
  assert.deepEqual(retenus(await resume()), [false, false, false]);

  // Objectif 1 réussi de nouveau 25 heures plus tard : Retenu ; le Niveau de Leçon ne change pas.
  await dater('2026-10-01T09:00:00.000Z', '2026-10-02T10:00:00.000Z', '2026-10-01T20:00:00.000Z');
  const lue = (await appel(url)).data;
  assert.deepEqual(retenus(lue), [true, false, false]);
  assert.deepEqual(lue.objectifs.map((o) => o.atteint), [true, true, false]);
  assert.equal(lue.niveauLecon, 3);
  assert.deepEqual(retenus(await resume()), [true, false, false]);

  // Un quiz raté ensuite ne retire rien : Retenu pour toujours.
  const rate = (await appel(`${url}/scores`, 'POST', { score: 10, page: '0001-volcans.html', objectifs: [1] })).data;
  assert.deepEqual(retenus(rate), [true, false, false]);
});

test('Niveau de Leçon : pas de Niveau sans Objectifs, ni pour une Leçon de révision', async () => {
  const libre = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les geysers' })).data;
  assert.equal(libre.niveauLecon, null);
  assert.deepEqual(libre.objectifs, []);
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const revision = await avecFichier('objectifs', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data);
  assert.equal(revision.niveauLecon, null);
  assert.equal(revision.objectifs.length, 3);
  assert.equal((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === revision.id).niveauLecon, null);
});

test('Objectifs : consignes demandées au prof, et à la reprise d\'une Leçon sans Objectifs, demande de les ajouter', async () => {
  const sans = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les laves' })).data;
  const args = async (lecon) => fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  assert.match(await args(sans), /"objectifs"/);
  assert.match(await args(sans), /"objectifs": \[/);
  await message(sans, 'ok');
  assert.match(await args(sans), /n'a pas encore d'Objectifs/);

  const avec = await avecFichier('objectifs', async () => {
    const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les cratères' })).data;
    await message(lecon, 'ok');
    return lecon;
  });
  assert.doesNotMatch(await args(avec), /n'a pas encore d'Objectifs/);
});

test('Élargir la mission : quand tous les Objectifs sont atteints, l\'Étape suivante propose d\'élargir avant toute page', async () => {
  const args = async (lecon) => fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  await avecFichier('objectifs', async () => {
    const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans' })).data;
    const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
    // Des Objectifs restent à atteindre : consigne d'Étape suivante inchangée.
    await appel(`${url}/scores`, 'POST', { score: 90, page: '0001-volcans.html', objectifs: [1, 2] });
    await appel(`${url}/retours`, 'POST', { score: 90, page: '0001-volcans.html' });
    assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'suivante' })).status, 200);
    assert.match(await args(lecon), /Rebond : Étape suivante/);
    assert.doesNotMatch(await args(lecon), /élargir/);
    assert.match(await args(lecon), /Crée une page nouvelle/);

    // Tous atteints : proposer d'élargir la mission avant toute page, par une question avec CHOIX.
    await appel(`${url}/scores`, 'POST', { score: 90, page: '0001-volcans.html', objectifs: [3] });
    await appel(`${url}/retours`, 'POST', { score: 90, page: '0001-volcans.html' });
    assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'suivante' })).status, 200);
    const consigne = await args(lecon);
    assert.match(consigne, /tous ses Objectifs/);
    assert.match(consigne, /élargir sa mission/);
    assert.match(consigne, /ligne CHOIX/);
    assert.match(consigne, /MISSION\.md/);
    assert.doesNotMatch(consigne, /learning record/);
    assert.doesNotMatch(consigne, /avec un learning record/i);
    assert.match(consigne, /à la fin de la liste/);
    assert.match(consigne, /nouveau sujet/);
    assert.doesNotMatch(consigne, /Crée une page nouvelle/);
    assert.doesNotMatch(consigne, /n'ajoute pas de ligne CHOIX/);
  });
});

test('Élargir la mission : après l\'ajout d\'Objectifs, le Niveau reste le même puis remonte', async () => {
  const lecon = await avecFichier('objectifs', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans' })).data);
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const score = async (objectifs) => (await appel(`${url}/scores`, 'POST', { score: 90, page: '0001-volcans.html', objectifs })).data;
  assert.equal((await score([1, 2, 3])).niveauLecon, 4);
  // Le prof ajoute deux Objectifs à la fin de la liste.
  const meta = path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'lesson.json');
  const contenu = JSON.parse(await fs.readFile(meta, 'utf8'));
  contenu.objectifs.push('Comparer deux types d’éruption', 'Expliquer les risques volcaniques');
  await fs.writeFile(meta, JSON.stringify(contenu));
  const lue = (await appel(url)).data;
  assert.equal(lue.niveauLecon, 4);
  assert.deepEqual(lue.objectifs.map((o) => o.atteint), [true, true, true, false, false]);
  assert.equal((await score([5])).niveauLecon, 5);
});

test('Dépassement : le résultat bonus est gardé avec le score, un résultat invalide est ignoré, la Maîtrise n\'en dépend pas', async () => {
  const { data: lecon } = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les marées' });
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const score = (corps) => appel(`${url}/scores`, 'POST', { page: '0001-volcans.html', ...corps });
  // Plus de Fusée (🚀) : ni dans la Leçon, ni dans la liste des Leçons.
  assert.equal('fusees' in (await appel(url)).data, false);

  // Invalides : ignorés sans erreur, le score principal s'enregistre quand même.
  for (const bonus of [{ reussies: 2, total: 4 }, { reussies: 3, total: 2 }, { reussies: -1, total: 3 }, { reussies: 1.5, total: 3 }, { total: 3 }, 'beaucoup']) {
    const r = await score({ score: 60, bonus });
    assert.equal(r.status, 201);
    assert.equal(r.data.scores.at(-1).bonus, undefined);
  }
  const sansBonus = (await appel(url)).data;

  // 1 bonus sur 3 : gardé, pas de Dépassement réussi.
  const un = await score({ score: 60, bonus: { reussies: 1, total: 3 } });
  assert.deepEqual(un.data.scores.at(-1).bonus, { reussies: 1, total: 3 });

  // 2 bonus sur 3 : Dépassement réussi, sans effet sur le score ni la Maîtrise.
  const deux = await score({ score: 60, bonus: { reussies: 2, total: 3 } });
  assert.equal(deux.data.scores.at(-1).score, 60);
  assert.deepEqual(deux.data.maitrise, sansBonus.maitrise);
  assert.deepEqual(deux.data.scores.at(-1).bonus, { reussies: 2, total: 3 });
  assert.equal('fusees' in (await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id), false);
});

test('Kit : les polices de l\'appli que cite le style de base sont servies à une Page de leçon (#111)', async () => {
  const css = await (await fetch(`${base}/kit/v1/base.css`)).text();
  const polices = [...css.matchAll(/url\((\/polices\/[^)]+\.woff2)\)/g)].map((m) => m[1]);
  assert.deepEqual(new Set(polices), new Set(['/polices/atkinson-latin.woff2', '/polices/atkinson-latin-ext.woff2', '/polices/overpass-latin.woff2', '/polices/overpass-latin-ext.woff2']));
  for (const police of polices) assert.equal((await fetch(`${base}${police}`)).status, 200, police);
});

test('Kit : servi sous son chemin versionné (quiz, rendu d\'une question, logique, style de base et du quiz, documentation)', async () => {
  for (const [fichier, type] of [['quiz.js', 'text/javascript'], ['question.js', 'text/javascript'], ['quiz-logique.js', 'text/javascript'], ['lecture.js', 'text/javascript'], ['lecture-logique.js', 'text/javascript'], ['base.css', 'text/css'], ['quiz.css', 'text/css'], ['LISEZMOI.md', 'text/markdown']]) {
    const res = await fetch(`${base}/kit/v1/${fichier}`);
    assert.equal(res.status, 200, fichier);
    assert.match(res.headers.get('content-type'), new RegExp(type));
  }
  assert.equal((await fetch(`${base}/kit/v9/quiz.js`)).status, 404);

  // Le prof peut lire la documentation du Kit, hors du dossier de la Leçon.
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les geysers' })).data;
  const args = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  assert.ok(args.includes(`--add-dir\n${path.join(import.meta.dirname, '..', 'public', 'kit')}\n`));
});

test('Résultats par question : enregistrés avec le score, questions mal formées ignorées, score recalculé hors bonus', async () => {
  const { data: lecon } = await avecFichier('objectifs', () => appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'le magma' }));
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const q = (id, juste, autres = {}) => ({ id, enonce: `Question ${id} ?`, choisie: juste ? 'oui' : 'non', bonne: 'oui', juste, bonus: false, objectifs: [1], ...autres });
  const r = await appel(`${url}/scores`, 'POST', {
    score: 100, // annoncé par la page, démenti par ses questions
    page: '0002-magma.html',
    objectifs: [1, 2],
    questions: [
      q('q1', true),
      q('q2', false, { objectifs: [2, 9, 'x'] }),
      q('q3', true, { bonus: true }),
      { id: 'q4', enonce: 'Sans juste', choisie: 'a', bonne: 'b' },
      { enonce: 'Sans id', choisie: 'a', bonne: 'a', juste: true },
      'pas une question',
    ],
  });
  assert.equal(r.status, 201);
  const entree = r.data.scores.at(-1);
  assert.equal(entree.score, 50);
  assert.deepEqual(entree.bonus, { reussies: 1, total: 1 });
  assert.deepEqual(entree.questions, [
    { id: 'q1', enonce: 'Question q1 ?', choisie: 'oui', bonne: 'oui', juste: true, bonus: false, objectifs: [1] },
    { id: 'q2', enonce: 'Question q2 ?', choisie: 'non', bonne: 'oui', juste: false, bonus: false, objectifs: [2] },
    { id: 'q3', enonce: 'Question q3 ?', choisie: 'oui', bonne: 'oui', juste: true, bonus: true, objectifs: [1] },
  ]);

  // Le Retour de quiz s'appuie sur le même score que celui enregistré.
  const retour = await appel(`${url}/retours`, 'POST', { score: 100, page: '0002-magma.html', questions: [q('q1', true), q('q2', false)] });
  assert.equal(retour.data.messages.at(-1).retourQuiz.score, 50);

  // Questions toutes mal formées, ou absentes : le score de la page fait foi, sans résultats par question.
  const sans = await appel(`${url}/scores`, 'POST', { score: 70, questions: [{ id: 'x' }] });
  assert.equal(sans.status, 201);
  assert.equal(sans.data.scores.at(-1).score, 70);
  assert.equal(sans.data.scores.at(-1).questions, undefined);
});

test('Résultats par question : la consigne du Rebond suivant porte les questions ratées et les réponses choisies, une seule fois', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const args = path.join(dossier, `args-${lecon.id}`);
  const corps = {
    score: 50, page: '0001-volcans.html',
    questions: [
      { id: 'q1', enonce: 'Qu’est-ce que le magma ?', choisie: 'De la lave refroidie', bonne: 'De la roche fondue', juste: false, bonus: false },
      { id: 'q2', enonce: 'Où sort la lave ?', choisie: 'Par le cratère', bonne: 'Par le cratère', juste: true, bonus: false },
    ],
  };
  await appel(`${url}/scores`, 'POST', corps);
  const retour = (await appel(`${url}/retours`, 'POST', corps)).data;
  assert.deepEqual(retour.rebondsProposes, ['revoir']);
  assert.match(retour.messages.at(-1).texte, /: 1 réponse juste sur 2\./);

  assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'revoir' })).status, 200);
  const consigne = await fs.readFile(args, 'utf8');
  assert.match(consigne, /Rebond : Revoir/);
  assert.match(consigne, /« Qu’est-ce que le magma \? » : il a choisi « De la lave refroidie », la bonne réponse était « De la roche fondue »/);
  assert.match(consigne, /reprends nommément chacune des questions ratées/);
  assert.match(consigne, /court encart sur ce qu'il a raté/);
  assert.equal(consigne.split('Résultats du dernier quiz').length, 2); // pas répétés par le préambule de relais
  assert.equal(consigne.split('court encart').length, 2);

  // Un tour de page ordinaire après ce quiz porte aussi les résultats et l'encart, par le préambule de relais.
  assert.equal((await message(lecon, 'ok')).status, 200);
  const page = await fs.readFile(args, 'utf8');
  assert.equal(page.split('Résultats du dernier quiz').length, 2);
  assert.match(page, /il a choisi « De la lave refroidie »/);
  assert.equal(page.split('court encart sur ce qu\'il a raté').length, 2);
});

test('Confiance : gardée dans les résultats par question, sans effet sur le score ; les erreurs commises « sûr » sont listées à part dans la consigne du Rebond', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const args = path.join(dossier, `args-${lecon.id}`);
  const q = (id, juste, sur) => ({ id, enonce: `Question ${id} ?`, choisie: juste ? 'oui' : 'non', bonne: 'oui', juste, bonus: false, ...(sur !== undefined && { sur }) });
  const corps = { score: 0, page: '0001-volcans.html', questions: [q('q1', false, true), q('q2', false, false), q('q3', true, true), q('q4', false, 'oui'), q('q5', true)] };
  const r = await appel(`${url}/scores`, 'POST', corps);
  assert.equal(r.status, 201);
  const entree = r.data.scores.at(-1);
  assert.equal(entree.score, 40);
  assert.deepEqual(entree.questions.map((x) => x.sur), [true, false, true, undefined, undefined]);
  assert.equal(Object.hasOwn(entree.questions[3], 'sur'), false, 'une Confiance invalide est ignorée');

  assert.deepEqual((await appel(`${url}/retours`, 'POST', corps)).data.rebondsProposes, ['revoir']);
  assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'revoir' })).status, 200);
  const consigne = await fs.readFile(args, 'utf8');
  const [, sures] = consigne.split('Erreurs commises en étant « sûr »');
  assert.ok(sures, 'la consigne porte une liste des erreurs commises « sûr »');
  assert.match(sures, /^[^]*?- « Question q1 \? »/);
  assert.doesNotMatch(sures.split('\n\n')[0], /Question q2|Question q3|Question q4/);
  assert.match(consigne, /retravaille-les d'abord/);
});

test('Confiance : un quiz sans Confiance (anciens scores) ne porte aucune liste d\'erreurs « sûr »', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const corps = { score: 50, page: 'p.html', questions: [{ id: 'q1', enonce: 'A ?', choisie: 'non', bonne: 'oui', juste: false, bonus: false }, { id: 'q2', enonce: 'B ?', choisie: 'oui', bonne: 'oui', juste: true, bonus: false }] };
  assert.equal((await appel(`${url}/scores`, 'POST', corps)).status, 201);
  await appel(`${url}/retours`, 'POST', corps);
  assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'revoir' })).status, 200);
  const consigne = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  assert.doesNotMatch(consigne, /« sûr »/);
  assert.match(consigne, /il a choisi « non »/);
});

test('Étoiles : exposées par la Leçon et la liste d\'une Leçon de révision, gagnées par les quiz et annoncées par le Retour de quiz', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const resume = async () => (await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id);
  // Comme l'écran : le score s'enregistre, puis le Retour de quiz.
  const quiz = async (corps) => {
    await appel(`${url}/scores`, 'POST', { page: '0001-volcans.html', ...corps });
    return (await appel(`${url}/retours`, 'POST', { page: '0001-volcans.html', ...corps })).data;
  };

  assert.deepEqual(lecon.etoiles, { quiz: false, bonus: false, defi: false });
  assert.deepEqual((await resume()).etoiles, { quiz: false, bonus: false, defi: false });

  // 2 bonus sur 3 sous 80 % : Étoile « bonus », pas « quiz ».
  const bonus = await quiz({ score: 60, bonus: { reussies: 2, total: 3 } });
  assert.deepEqual(bonus.etoiles, { quiz: false, bonus: true, defi: false });
  assert.deepEqual(bonus.messages.at(-1).retourQuiz.nouvellesEtoiles, ['bonus']);
  assert.match(bonus.messages.at(-1).texte, /Nouvelle Étoile : questions bonus réussies/);

  // Un quiz qui ne gagne rien n'annonce aucune Étoile.
  const rien = await quiz({ score: 50, bonus: { reussies: 2, total: 3 } });
  assert.equal(rien.messages.at(-1).retourQuiz.nouvellesEtoiles, undefined);
  assert.doesNotMatch(rien.messages.at(-1).texte, /Étoile/);

  // Quiz ordinaire réussi : Étoile « quiz ».
  const reussi = await quiz({ score: 85 });
  assert.deepEqual(reussi.etoiles, { quiz: true, bonus: true, defi: false });
  assert.deepEqual(reussi.messages.at(-1).retourQuiz.nouvellesEtoiles, ['quiz']);

  // Défi réussi : Étoile « defi », Leçon terminée.
  assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'defi' })).status, 200);
  const defi = await quiz({ score: 90 });
  assert.ok(defi.terminee);
  assert.deepEqual(defi.etoiles, { quiz: true, bonus: true, defi: true });
  assert.deepEqual(defi.messages.at(-1).retourQuiz.nouvellesEtoiles, ['defi']);
  assert.deepEqual((await resume()).etoiles, { quiz: true, bonus: true, defi: true });

  // Une Étoile ne se perd jamais, même si la Maîtrise baisse.
  for (const score of [10, 10, 10]) await appel(`${url}/scores`, 'POST', { score });
  const apres = (await appel(url)).data;
  assert.equal(apres.maitrise.palier, 'à revoir');
  assert.deepEqual(apres.etoiles, { quiz: true, bonus: true, defi: true });
});

test('Étoiles : le Retour de quiz n\'annonce que ce qu\'il fait gagner, avec ou sans score enregistré avant lui', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const score = (s) => appel(`${url}/scores`, 'POST', { score: s });
  const retour = async (s) => (await appel(`${url}/retours`, 'POST', { score: s })).data.messages.at(-1).retourQuiz.nouvellesEtoiles;

  // Retour sans score enregistré avant lui : aucune Étoile.
  assert.equal(await retour(90), undefined);
  // Score puis Retour : l'Étoile « quiz » est annoncée.
  await score(85);
  assert.deepEqual(await retour(85), ['quiz']);
  // Retour de même valeur qu'un score plus ancien, sans nouveau score : pas d'Étoile une seconde fois.
  assert.equal(await retour(85), undefined);
});

test('Étoiles : un nombre pour une Leçon libre ; une ancienne Leçon de révision les tire de son historique', async () => {
  const libre = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'Les volcans' })).data;
  assert.equal(libre.etoiles, 0);
  await appel(`/api/eleves/zoe-test/lecons/${libre.id}/scores`, 'POST', { score: 100, bonus: { reussies: 3, total: 3 } });
  const lue = (await appel(`/api/eleves/zoe-test/lecons/${libre.id}`)).data;
  assert.equal(lue.etoiles, 1);
  assert.equal((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === libre.id).etoiles, 1);

  // Leçon de révision d'avant cette version : scores sans contexte, date de fin posée.
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const ancienne = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const fichier = path.join(eleves, 'zoe-test', 'lecons', ancienne.id, 'etat.json');
  const etat = JSON.parse(await fs.readFile(fichier, 'utf8'));
  etat.scores = [{ score: 85, date: '2026-09-01T10:00:00.000Z' }];
  etat.terminee = '2026-09-02T10:00:00.000Z';
  await fs.writeFile(fichier, JSON.stringify(etat));
  assert.deepEqual((await appel(`/api/eleves/zoe-test/lecons/${ancienne.id}`)).data.etoiles, { quiz: true, bonus: false, defi: true });
});

test('Dépassement : le Retour de quiz accepte le résultat bonus, le Rebond et la fin de Leçon n\'en dépendent pas', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const retour = (corps) => appel(`${url}/retours`, 'POST', { page: '0001-volcans.html', ...corps });

  // Toutes les questions bonus réussies ne rattrapent pas un quiz raté.
  const rate = await retour({ score: 70, bonus: { reussies: 3, total: 3 } });
  assert.equal(rate.status, 200);
  assert.deepEqual(rate.data.messages.at(-1).retourQuiz, { score: 70, action: 'revoir', bonus: { reussies: 3, total: 3 } });
  assert.match(rate.data.messages.at(-1).texte, /Dépassement réussi : 3 questions bonus sur 3/);
  // Un résultat invalide est ignoré sans erreur.
  const invalide = await retour({ score: 90, bonus: { reussies: 5, total: 3 } });
  assert.equal(invalide.status, 200);
  assert.deepEqual(invalide.data.messages.at(-1).retourQuiz, { score: 90, action: 'defi' });
  assert.doesNotMatch(invalide.data.messages.at(-1).texte, /🚀/);
  // Aucune question bonus réussie n'empêche le Défi, ni sa réussite de terminer la Leçon.
  assert.equal((await retour({ score: 90, bonus: { reussies: 0, total: 2 } })).data.messages.at(-1).retourQuiz.action, 'defi');
  assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'defi' })).status, 200);
  const defi = await retour({ score: 85, bonus: { reussies: 0, total: 3 } });
  assert.equal(defi.data.messages.at(-1).retourQuiz.action, 'terminee');
  assert.ok(defi.data.terminee);
});

test('Dépassement : le prof reçoit la consigne de l\'encart et des questions bonus, fidèle au document en révision, aucun en Revoir', async () => {
  const libre = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les aurores' })).data;
  const argsLibre = await fs.readFile(path.join(dossier, `args-${libre.id}`), 'utf8');
  assert.match(argsLibre, /🚀 Pour aller plus loin/);
  assert.match(argsLibre, /1 question bonus/);
  assert.match(argsLibre, /"bonus": true/); // question bonus déclarée au Kit

  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const revision = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
  const argsRevision = path.join(dossier, `args-${revision.id}`);
  const demarrage = await fs.readFile(argsRevision, 'utf8');
  assert.doesNotMatch(demarrage, /n'ajoute pas de notions hors programme/);
  assert.match(demarrage, /fidèle au document/);
  assert.match(demarrage, /seul le Dépassement va au-delà/);
  assert.match(demarrage, /hors document/);

  await appel(`/api/eleves/zoe-test/lecons/${revision.id}/retours`, 'POST', { score: 40 });
  assert.equal((await appel(`/api/eleves/zoe-test/lecons/${revision.id}/rebonds`, 'POST', { action: 'revoir' })).status, 200);
  assert.match(await fs.readFile(argsRevision, 'utf8'), /Rebond : Revoir[\s\S]*pas de Dépassement/);
});

// Interroge `lire` toutes les 50 ms (5 s au plus) jusqu'à ce que `ok` accepte la valeur lue.
const sonderJusqua = async (lire, ok, echec) => {
  for (let i = 0; i < 100; i++) {
    const valeur = await lire();
    if (ok(valeur)) return valeur;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(echec);
};
const existe = (fichier) => fs.access(fichier).then(() => true, () => false);
const demarre = (lecon) => existe(path.join(dossier, `demarre-${lecon.id}`));
const message = (lecon, texte) => appel(`/api/eleves/zoe-test/lecons/${lecon.id}/messages`, 'POST', { texte });

// Pose un fichier de contrôle du faux `claude` (attendre, echouer, lent) le temps de `fn`.
const avecFichier = async (nom, fn) => {
  await fs.writeFile(path.join(dossier, nom), '');
  try {
    return await fn();
  } finally {
    await fs.rm(path.join(dossier, nom), { force: true });
  }
};

const attendrePropositions = (slug) => sonderJusqua(
  async () => (await appel(`/api/eleves/${slug}/propositions`)).data,
  (data) => data.etat !== 'en préparation',
  'Propositions jamais prêtes');

test('Propositions : générées à la création du profil, Catégorie hors liste ramenée à « Autre », choisir une démarre une Leçon libre', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Prop-Test', age: 9, niveau: 'Primaire 4' })).status, 201);
  const { etat, propositions } = await attendrePropositions('prop-test');
  assert.equal(etat, 'prêtes');
  assert.equal(propositions.length, 4);
  assert.deepEqual(propositions[0], { titre: 'Les dinosaures', categorie: 'Sciences', accroche: 'Qui était le plus grand ?', type: 'original', auProgramme: true });
  assert.equal(propositions[2].categorie, 'Autre');
  assert.equal(propositions[3].categorie, 'Numérique'); // ticket #231 : une Catégorie de la liste est conservée
  assert.deepEqual(propositions.map((p) => p.type), ['original', 'original', 'original', 'suite']);
  // Marque absente ou invalide : pas au programme. Le faux agent en écrit 5 : on n'en garde que 4, le nombre par défaut.
  assert.deepEqual(propositions.map((p) => p.auProgramme), [true, false, false, true]);

  // Choisir une Proposition démarre une Leçon libre sur son sujet, sans la consigne de cadrage du sujet libre.
  assert.equal((await appel('/api/eleves/prop-test/lecons', 'POST', { proposition: 'Un sujet inventé' })).status, 400);
  const lecon = await appel('/api/eleves/prop-test/lecons', 'POST', { proposition: propositions[1].titre });
  assert.equal(lecon.status, 201);
  assert.equal(lecon.data.mode, 'libre');
  assert.equal(lecon.data.sujet, 'Les pyramides');
  assert.equal(lecon.data.messages[0].texte, 'Les pyramides');
  assert.doesNotMatch(await fs.readFile(path.join(dossier, `args-${lecon.data.id}`), 'utf8'), /choquant/);
});

test('Nombre de Propositions : réglé à la création et dans le profil, 400 hors de 2 à 10 ou non entier', async () => {
  for (const invalide of [1, 11, 3.5, 'beaucoup']) {
    const cree = await appel('/api/eleves', 'POST', { pseudo: 'Nb-Invalide', age: 9, niveau: 'Primaire 4', nombrePropositions: invalide });
    assert.equal(cree.status, 400);
    assert.match(cree.data.erreur, /Nombre de Propositions : un nombre entier de 2 à 10/);
  }
  const cree = await appel('/api/eleves', 'POST', { pseudo: 'Nb-Test', age: 9, niveau: 'Primaire 4', nombrePropositions: 7 });
  assert.equal(cree.status, 201);
  assert.equal(cree.data.nombrePropositions, 7);
  for (const invalide of [1, 11, 3.5, 'beaucoup']) {
    assert.equal((await appel('/api/eleves/nb-test', 'PUT', { nombrePropositions: invalide })).status, 400);
  }
  assert.equal((await appel('/api/eleves/nb-test', 'PUT', { age: 9, niveau: 'Primaire 4', nombrePropositions: '3' })).data.nombrePropositions, 3);
  assert.equal((await appel('/api/eleves/nb-test')).data.nombrePropositions, 3);
});

test('Lecture à voix haute : coupée par défaut, réglée à la création et dans le Profil, 400 si ce n\'est pas oui ou non', async () => {
  const defaut = await appel('/api/eleves', 'POST', { pseudo: 'Voix-Defaut', age: 7, niveau: 'Primaire 2' });
  assert.equal(defaut.data.lectureVoixHaute, false);
  for (const invalide of ['oui', 1, null]) {
    assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Voix-Invalide', age: 7, niveau: 'Primaire 2', lectureVoixHaute: invalide })).status, 400);
  }
  const cree = await appel('/api/eleves', 'POST', { pseudo: 'Voix-Test', age: 7, niveau: 'Primaire 2', lectureVoixHaute: true });
  assert.equal(cree.status, 201);
  assert.equal(cree.data.lectureVoixHaute, true);
  assert.equal((await appel('/api/eleves/voix-test', 'PUT', { lectureVoixHaute: 'non' })).status, 400);
  // Changer un autre réglage garde la lecture ; la couper vaut ensuite à chaque lecture du Profil.
  assert.equal((await appel('/api/eleves/voix-test', 'PUT', { age: 8 })).data.lectureVoixHaute, true);
  assert.equal((await appel('/api/eleves/voix-test', 'PUT', { lectureVoixHaute: false })).data.lectureVoixHaute, false);
  assert.equal((await appel('/api/eleves/voix-test')).data.lectureVoixHaute, false);
  await attendrePropositions('voix-defaut');
  await attendrePropositions('voix-test');
});

test('Espacement des lettres : coupé par défaut, réglé à la création et dans le Profil, 400 si ce n\'est pas oui ou non', async () => {
  const defaut = await appel('/api/eleves', 'POST', { pseudo: 'Esp-Defaut', age: 7, niveau: 'Primaire 2' });
  assert.equal(defaut.data.espacementLettres, false);
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Esp-Invalide', age: 7, niveau: 'Primaire 2', espacementLettres: 'oui' })).status, 400);
  const cree = await appel('/api/eleves', 'POST', { pseudo: 'Esp-Test', age: 7, niveau: 'Primaire 2', espacementLettres: true });
  assert.equal(cree.data.espacementLettres, true);
  assert.equal((await appel('/api/eleves/esp-test', 'PUT', { espacementLettres: 1 })).status, 400);
  assert.equal((await appel('/api/eleves/esp-test', 'PUT', { age: 8 })).data.espacementLettres, true, 'un autre réglage ne le change pas');
  assert.equal((await appel('/api/eleves/esp-test', 'PUT', { espacementLettres: false })).data.espacementLettres, false);
  assert.equal((await appel('/api/eleves/esp-test')).data.espacementLettres, false);
  await attendrePropositions('esp-defaut');
  await attendrePropositions('esp-test');
});

test('Espacement des lettres : un Élève existant sans ce réglage ne l\'a pas', async () => {
  await fs.mkdir(path.join(eleves, 'ancien-esp', 'lecons'), { recursive: true });
  await fs.writeFile(path.join(eleves, 'ancien-esp', 'profil.json'), JSON.stringify({ pseudo: 'Ancien-Esp', slug: 'ancien-esp', age: 10, niveau: 'Primaire 5' }));
  assert.equal((await appel('/api/eleves/ancien-esp')).data.espacementLettres, false);
});

test('Lecture à voix haute : un Élève existant sans ce réglage ne l\'a pas', async () => {
  await fs.mkdir(path.join(eleves, 'ancien-voix', 'lecons'), { recursive: true });
  await fs.writeFile(path.join(eleves, 'ancien-voix', 'profil.json'), JSON.stringify({ pseudo: 'Ancien-Voix', slug: 'ancien-voix', age: 10, niveau: 'Primaire 5' }));
  assert.equal((await appel('/api/eleves/ancien-voix')).data.lectureVoixHaute, false);
});

test('Nombre de Propositions : un Élève existant sans ce champ en a 4', async () => {
  await fs.mkdir(path.join(eleves, 'ancien', 'lecons'), { recursive: true });
  await fs.writeFile(path.join(eleves, 'ancien', 'profil.json'), JSON.stringify({ pseudo: 'Ancien', slug: 'ancien', age: 10, niveau: 'Primaire 5' }));
  assert.equal((await appel('/api/eleves/ancien')).data.nombrePropositions, 4);
  assert.equal((await appel('/api/eleves/ancien/propositions', 'POST')).status, 202);
  assert.equal((await attendrePropositions('ancien')).propositions.length, 4);
});

test('Propositions : l\'agent est prié d\'en écrire le nombre réglé, dont 2 au programme ; l\'API n\'en garde pas plus', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Prop-Trois', age: 9, niveau: 'Primaire 4', nombrePropositions: 3 })).status, 201);
  const { propositions } = await attendrePropositions('prop-trois');
  assert.deepEqual(propositions.map((p) => p.titre), ['Les dinosaures', 'Les pyramides', 'Les fractions en cuisine']);
  const args = await fs.readFile(path.join(dossier, 'args-propositions'), 'utf8');
  assert.match(args, /Prépare 3 Propositions/);
  assert.match(args, /3 sujets originaux/);
  assert.match(args, /Exactement 2 d'entre eux sont au programme scolaire officiel de Primaire 4/);

  // Baisser le réglage ne relance pas de génération : on montre seulement les premières.
  await fs.rm(path.join(dossier, 'lancements-propositions'), { force: true });
  assert.equal((await appel('/api/eleves/prop-trois', 'PUT', { nombrePropositions: 2 })).status, 200);
  assert.deepEqual((await appel('/api/eleves/prop-trois/propositions')).data, { etat: 'prêtes', propositions: propositions.slice(0, 2) });
  await assert.rejects(fs.access(path.join(dossier, 'lancements-propositions')), { code: 'ENOENT' });
});

test('Propositions : « en préparation » tant que l\'agent travaille, sans retarder la création', async () => {
  await avecFichier('attendre', async () => {
    assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Prop-Lent', age: 14, niveau: 'Secondaire 2' })).status, 201);
    assert.deepEqual((await appel('/api/eleves/prop-lent/propositions')).data, { etat: 'en préparation', propositions: [] });
    // Le sujet libre reste utilisable pendant la préparation.
    assert.equal((await appel('/api/eleves/prop-lent/lecons', 'POST', { sujet: 'les volcans' })).status, 201);
  });
  assert.equal((await attendrePropositions('prop-lent')).etat, 'prêtes');
});

test('Propositions : un échec de génération laisse l\'appli utilisable, sans Propositions', async () => {
  await avecFichier('echouer', async () => {
    assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Prop-Echec', age: 7, niveau: 'Primaire 2' })).status, 201);
    assert.deepEqual(await attendrePropositions('prop-echec'), { etat: 'indisponibles', propositions: [] });
  });
  assert.equal((await appel('/api/eleves/prop-echec/lecons', 'POST', { sujet: 'les volcans' })).status, 201);
});

test('Propositions : élève inconnu', async () => {
  assert.equal((await appel('/api/eleves/personne/propositions')).status, 404);
  assert.equal((await appel('/api/eleves/personne/propositions', 'POST')).status, 404);
});

test('Propositions : « D\'autres idées » régénère sans attendre l\'agent, en gardant les anciennes visibles', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Prop-Autres', age: 10, niveau: 'Primaire 5' })).status, 201);
  const anciennes = (await attendrePropositions('prop-autres')).propositions;
  assert.equal(anciennes[0].titre, 'Les dinosaures');

  const { etat, propositions } = await avecFichier('autres', async () => {
    await avecFichier('attendre', async () => {
      const relance = await appel('/api/eleves/prop-autres/propositions', 'POST');
      assert.equal(relance.status, 202);
      assert.deepEqual(relance.data, { etat: 'en préparation', propositions: anciennes });
      // Pendant la génération, les anciennes Propositions restent lisibles (et donc cliquables).
      assert.deepEqual((await appel('/api/eleves/prop-autres/propositions')).data, { etat: 'en préparation', propositions: anciennes });
    });
    return attendrePropositions('prop-autres');
  });
  assert.equal(etat, 'prêtes');
  assert.equal(propositions[0].titre, 'Les abeilles');
});

test('Propositions : les anciennes restent servies pendant l\'écriture des nouvelles, et après un échec de régénération', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Prop-Garde', age: 8, niveau: 'Primaire 3' })).status, 201);
  const anciennes = (await attendrePropositions('prop-garde')).propositions;
  const fichier = path.join(eleves, 'prop-garde', 'propositions', 'propositions.json');

  await avecFichier('echouer', () => avecFichier('attendre', async () => {
    assert.equal((await appel('/api/eleves/prop-garde/propositions', 'POST')).status, 202);
    await fs.writeFile(fichier, '[{"titre":"Les'); // l'agent est en train d'écrire
    assert.deepEqual((await appel('/api/eleves/prop-garde/propositions')).data, { etat: 'en préparation', propositions: anciennes });
  }).then(() => attendrePropositions('prop-garde')).then((data) => {
    assert.deepEqual(data, { etat: 'prêtes', propositions: anciennes });
  }));
});

test('Propositions : une seconde demande pendant une génération en cours ne lance pas de second agent', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Prop-Double', age: 12, niveau: 'Secondaire 1' })).status, 201);
  await attendrePropositions('prop-double');
  const lancements = path.join(dossier, 'lancements-propositions');
  await fs.rm(lancements, { force: true });

  await avecFichier('attendre', async () => {
    assert.equal((await appel('/api/eleves/prop-double/propositions', 'POST')).status, 202);
    const second = await appel('/api/eleves/prop-double/propositions', 'POST');
    assert.equal(second.status, 409);
    assert.equal(second.data.erreur, 'Des idées sont déjà en préparation');
  });
  await attendrePropositions('prop-double');
  assert.equal((await fs.readFile(lancements, 'utf8')).trim().split('\n').length, 1);

  // Une fois la génération finie, on peut de nouveau en demander une.
  assert.equal((await appel('/api/eleves/prop-double/propositions', 'POST')).status, 202);
  await attendrePropositions('prop-double');
});

test('Propositions : régénérées après chaque tour de séance, d\'après le titre, la Catégorie et la Maîtrise des Leçons', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Prop-Suite', age: 11, niveau: 'Primaire 6' })).status, 201);
  await attendrePropositions('prop-suite');
  const lancements = path.join(dossier, 'lancements-propositions');
  const args = path.join(dossier, 'args-propositions');
  const nbLancements = async () => (await fs.readFile(lancements, 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).length;
  await fs.rm(lancements, { force: true });

  // Premier tour de la Leçon : régénération, sans retarder la réponse à l'élève (le faux agent des Propositions attend).
  const { data: lecon } = await avecFichier('attendre', async () => {
    const reponse = await appel('/api/eleves/prop-suite/lecons', 'POST', { sujet: 'les volcans' });
    assert.equal(reponse.status, 201);
    await sonderJusqua(nbLancements, (n) => n === 1, 'Pas de régénération après le premier tour');
    assert.equal((await appel('/api/eleves/prop-suite/propositions')).data.etat, 'en préparation');
    assert.match(await fs.readFile(args, 'utf8'), /Les volcans \(Sciences\) : Maîtrise pas encore évaluée/);
    // Un tour pendant une génération en cours ne la double pas : il en relance une seule, une fois celle-ci finie.
    await appel(`/api/eleves/prop-suite/lecons/${reponse.data.id}/scores`, 'POST', { score: 30 });
    assert.equal((await appel(`/api/eleves/prop-suite/lecons/${reponse.data.id}/messages`, 'POST', { texte: 'ok' })).status, 200);
    assert.equal((await appel(`/api/eleves/prop-suite/lecons/${reponse.data.id}/messages`, 'POST', { texte: 'ok' })).status, 200);
    assert.equal(await nbLancements(), 1);
    return reponse;
  });
  await sonderJusqua(nbLancements, (n) => n === 2, 'Pas de relance après la génération en cours');
  await attendrePropositions('prop-suite');
  assert.equal(await nbLancements(), 2);
  assert.match(await fs.readFile(args, 'utf8'), /Les volcans \(Sciences\) : Maîtrise 30 %, à revoir/);

  // Message suivant : nouvelle régénération, qui voit la Maîtrise à jour.
  await appel(`/api/eleves/prop-suite/lecons/${lecon.id}/scores`, 'POST', { score: 90 });
  await appel(`/api/eleves/prop-suite/lecons/${lecon.id}/scores`, 'POST', { score: 90 });
  await appel(`/api/eleves/prop-suite/lecons/${lecon.id}/scores`, 'POST', { score: 90 });
  assert.equal((await appel(`/api/eleves/prop-suite/lecons/${lecon.id}/messages`, 'POST', { texte: 'encore' })).status, 200);
  await sonderJusqua(nbLancements, (n) => n === 3, 'Pas de régénération après un message');
  await attendrePropositions('prop-suite');
  const consignes = await fs.readFile(args, 'utf8');
  assert.match(consignes, /Les volcans \(Sciences\) : Maîtrise 90 %, bien en tête/);
  assert.match(consignes, /11 ans/);
  assert.match(consignes, /Primaire 6/);
});

test('Modèle selon la tâche : les Pages de leçon partent en Opus low, même pour un Profil avec un ancien Modèle ; les Propositions en Haiku low ; un Modèle de secours à chaque appel', async () => {
  const { data: config } = await appel('/api/config');
  assert.equal(config.modeleDefaut, undefined);

  const cree = await appel('/api/eleves', 'POST', { pseudo: 'Mod-Test', age: 9, niveau: 'Primaire 4', modele: 'haiku' });
  assert.equal(cree.status, 201);
  await attendrePropositions('mod-test');
  assert.match(await argsPropositions(), /--model\nhaiku\n/);
  assert.match(await argsPropositions(), /--effort\nlow\n/);
  assert.match(await argsPropositions(), /--fallback-model\nsonnet\n/);

  // Un Profil existant dont le fichier porte encore un Modèle : sans effet, ni migration.
  const fichier = path.join(eleves, 'mod-test', 'profil.json');
  await fs.writeFile(fichier, JSON.stringify({ ...JSON.parse(await fs.readFile(fichier, 'utf8')), modele: 'haiku' }));
  assert.equal((await appel('/api/eleves/mod-test', 'PUT', { age: 10 })).status, 200);
  assert.equal(JSON.parse(await fs.readFile(fichier, 'utf8')).modele, 'haiku');

  const lecon = (await appel('/api/eleves/mod-test/lecons', 'POST', { sujet: 'les comètes' })).data;
  const args = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  assert.match(args, /--model\nopus\n/);
  assert.match(args, /--effort\nlow\n/);
  assert.match(args, /--fallback-model\nsonnet\n/);
  await attendrePropositions('mod-test');
});

const historique = (slug) => fs.readFile(path.join(eleves, slug, 'historique-propositions.json'), 'utf8').then(JSON.parse);
const argsPropositions = () => fs.readFile(path.join(dossier, 'args-propositions'), 'utf8');

test('Historique des Propositions : « D\'autres idées » transmet les titres des lots précédents à l\'agent, puis y ajoute le nouveau lot', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Hist-Test', age: 10, niveau: 'Primaire 5' })).status, 201);
  await attendrePropositions('hist-test');
  assert.doesNotMatch(await argsPropositions(), /déjà proposés/);
  const premierLot = ['Les dinosaures', 'Les pyramides', 'Les fractions en cuisine', 'Les planètes'];
  assert.deepEqual(await historique('hist-test'), premierLot); // lot automatique, vu par l'Élève

  await avecFichier('autres', async () => {
    assert.equal((await appel('/api/eleves/hist-test/propositions', 'POST')).status, 202);
    await attendrePropositions('hist-test');
  });
  const consignes = await argsPropositions();
  assert.match(consignes, /déjà proposés/);
  assert.match(consignes, new RegExp(premierLot.map((t) => `- ${t}`).join('\n')));
  assert.deepEqual(await historique('hist-test'), [...premierLot, 'Les abeilles']);
});

test('Historique des Propositions : au plus les 10 titres les plus récents', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Hist-Dix', age: 10, niveau: 'Primaire 5' })).status, 201);
  await attendrePropositions('hist-dix');
  const vieux = Array.from({ length: 10 }, (_, i) => `Vieux sujet ${i + 1}`);
  await fs.writeFile(path.join(eleves, 'hist-dix', 'historique-propositions.json'), JSON.stringify(vieux));

  await avecFichier('autres', async () => {
    assert.equal((await appel('/api/eleves/hist-dix/propositions', 'POST')).status, 202);
    await attendrePropositions('hist-dix');
  });
  assert.match(await argsPropositions(), new RegExp(vieux.map((t) => `- ${t}`).join('\n')));
  assert.deepEqual(await historique('hist-dix'), [...vieux.slice(1), 'Les abeilles']);

  assert.equal((await appel('/api/eleves/hist-dix/propositions', 'POST')).status, 202);
  await attendrePropositions('hist-dix');
  const consignes = await argsPropositions();
  assert.doesNotMatch(consignes, /- Vieux sujet 1\n/);
  assert.match(consignes, /- Vieux sujet 2\n[^]*- Vieux sujet 10\n- Les abeilles\n/);
  assert.deepEqual(await historique('hist-dix'), [...vieux.slice(5), 'Les abeilles', 'Les dinosaures', 'Les pyramides', 'Les fractions en cuisine', 'Les planètes']);
});

test('Historique des Propositions : la génération automatique après un tour de séance ne le transmet pas', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Hist-Auto', age: 10, niveau: 'Primaire 5' })).status, 201);
  await attendrePropositions('hist-auto');
  const lancements = path.join(dossier, 'lancements-propositions');
  await fs.rm(lancements, { force: true });
  assert.equal((await appel('/api/eleves/hist-auto/lecons', 'POST', { sujet: 'les volcans' })).status, 201);
  await sonderJusqua(() => existe(lancements), Boolean, 'Pas de régénération après le tour');
  await attendrePropositions('hist-auto');
  const consignes = await argsPropositions();
  assert.match(consignes, /Les volcans \(Sciences\)/);
  assert.doesNotMatch(consignes, /déjà proposés/);
  assert.equal((await historique('hist-auto')).length, 4); // le second lot automatique, identique, n'est pas nouveau
});

test('Historique des Propositions : une génération ratée ne le modifie pas', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Hist-Echec', age: 10, niveau: 'Primaire 5' })).status, 201);
  const anciennes = (await attendrePropositions('hist-echec')).propositions;
  const avant = await historique('hist-echec');
  await avecFichier('echouer', async () => {
    assert.equal((await appel('/api/eleves/hist-echec/propositions', 'POST')).status, 202);
    assert.deepEqual(await attendrePropositions('hist-echec'), { etat: 'prêtes', propositions: anciennes });
  });
  assert.deepEqual(await historique('hist-echec'), avant);
});

test('Historique des Propositions : seul un lot nouveau y entre, même si l\'agent échoue après l\'avoir écrit', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Hist-Lot', age: 10, niveau: 'Primaire 5' })).status, 201);
  const anciennes = (await attendrePropositions('hist-lot')).propositions;
  const avant = await historique('hist-lot');
  await avecFichier('inchange', async () => {
    assert.equal((await appel('/api/eleves/hist-lot/propositions', 'POST')).status, 202);
    assert.deepEqual(await attendrePropositions('hist-lot'), { etat: 'prêtes', propositions: anciennes });
  });
  assert.deepEqual(await historique('hist-lot'), avant);

  await avecFichier('ecrire-puis-echouer', async () => {
    assert.equal((await appel('/api/eleves/hist-lot/propositions', 'POST')).status, 202);
    assert.equal((await attendrePropositions('hist-lot')).propositions[0].titre, 'Les abeilles');
  });
  assert.deepEqual(await historique('hist-lot'), [...avant, 'Les abeilles']);
});

test('Concurrence : un second message pendant que l\'agent répond est refusé, puis la Leçon en accepte de nouveau', async () => {
  const { data: lecon } = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans' });
  await fs.rm(path.join(dossier, `demarre-${lecon.id}`), { force: true });
  const { premier } = await avecFichier('lent', async () => {
    const premier = message(lecon, 'premier');
    await sonderJusqua(() => demarre(lecon), Boolean, "L'agent n'a jamais démarré");
    // Sans verrou, le second message attendrait l'agent lent : on le borne pour échouer plutôt que bloquer.
    let minuteur;
    const sansReponse = new Promise((r) => (minuteur = setTimeout(() => r({ status: 'pas de réponse en 2 s' }), 2000)));
    const second = await Promise.race([message(lecon, 'second'), sansReponse]);
    clearTimeout(minuteur);
    assert.equal(second.status, 409);
    assert.equal(second.data.erreur, 'L\'agent est déjà en train de répondre');
    return { premier }; // pas encore résolue : l'agent attend la levée de `lent`
  });
  assert.equal((await premier).status, 200);

  const apres = await message(lecon, 'troisième');
  assert.equal(apres.status, 200);
  const envoyes = apres.data.messages.filter((m) => m.role === 'eleve').map((m) => m.texte);
  assert.deepEqual(envoyes, ['les volcans', 'premier', 'troisième']);
});

test('Concurrence : la Leçon est occupée pendant qu\'un Retour de quiz l\'écrit, sans Retour perdu ni compté deux fois', async () => {
  await appel('/api/eleves', 'POST', { pseudo: 'Retour-Occupe', age: 10, niveau: 'Primaire 5' });
  const { data: lecon } = await appel('/api/eleves/retour-occupe/lecons', 'POST', { sujet: 'les volcans' });
  const url = `/api/eleves/retour-occupe/lecons/${lecon.id}`;
  const statuts = (await Promise.all(Array.from({ length: 5 }, () => appel(`${url}/retours`, 'POST', { score: 90 })))).map((r) => r.status);
  assert.equal(statuts.filter((s) => s === 200).length + statuts.filter((s) => s === 409).length, 5);
  const retours = (await appel(url)).data.messages.filter((m) => m.retourQuiz);
  assert.equal(retours.length, statuts.filter((s) => s === 200).length);
});

test('Concurrence : deux Leçons différentes reçoivent des messages en même temps', async () => {
  const { data: a } = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans' });
  const { data: b } = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les fractions' });
  await Promise.all([a, b].map((l) => fs.rm(path.join(dossier, `demarre-${l.id}`), { force: true })));
  const { reponses } = await avecFichier('lent', async () => {
    const reponses = Promise.all([message(a, 'ok'), message(b, 'ok')]);
    reponses.catch(() => {}); // une erreur éventuelle est constatée plus bas
    // Les deux agents ont démarré alors qu'aucun n'a encore répondu.
    await sonderJusqua(() => Promise.all([demarre(a), demarre(b)]), (d) => d.every(Boolean), 'Les deux agents ne travaillent pas en même temps');
    return { reponses };
  });
  assert.deepEqual((await reponses).map((r) => r.status), [200, 200]);
});

test('Concurrence : deux Élèves dont les Leçons ont le même identifiant ne se bloquent pas l\'un l\'autre', async () => {
  const slugs = ['meme-id-a', 'meme-id-b'];
  for (const pseudo of slugs) await appel('/api/eleves', 'POST', { pseudo, age: 10, niveau: 'Primaire 5' });
  const creer = async (slug) => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les orages' })).data;
  const a = await creer(slugs[0]);
  const b = await creer(slugs[1]);
  assert.equal(a.id, b.id); // même sujet, même jour : même identifiant de Leçon
  await fs.rm(path.join(dossier, `demarre-${a.id}`), { force: true });
  const ecrire = (slug) => appel(`/api/eleves/${slug}/lecons/${a.id}/messages`, 'POST', { texte: 'ok' });
  const { reponses } = await avecFichier('lent', async () => {
    const premiere = ecrire(slugs[0]);
    premiere.catch(() => {});
    await sonderJusqua(() => existe(path.join(dossier, `demarre-${a.id}`)), Boolean, "L'agent n'a jamais démarré");
    // La Leçon de l'autre Élève n'est pas occupée : sa requête attend l'agent lent au lieu d'être refusée.
    let minuteur;
    const seconde = ecrire(slugs[1]);
    seconde.catch(() => {});
    const refusee = await Promise.race([seconde.then((r) => r.status === 409), new Promise((r) => (minuteur = setTimeout(() => r(false), 1000)))]);
    clearTimeout(minuteur);
    assert.equal(refusee, false);
    return { reponses: Promise.all([premiere, seconde]) };
  });
  assert.deepEqual((await reponses).map((r) => r.status), [200, 200]);
  for (const slug of slugs) await attendrePropositions(slug);
});

test('Coût mesuré : chaque tour du prof s\'ajoute au coût cumulé de la Leçon, exposé par la Leçon lue et par la liste', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Cout-Lecon', age: 10, niveau: 'Primaire 5' })).status, 201);
  const lecons = '/api/eleves/cout-lecon/lecons';
  const lecon = (await appel(lecons, 'POST', { sujet: 'les volcans' })).data;
  assert.deepEqual(lecon.cout, { coutUsd: 0.25, tours: 1, entree: 10, sortie: 100, cacheLu: 1000, cacheEcrit: 200, dureeMs: 1000 });

  // Le Retour de quiz ne fait pas travailler le prof : il ne coûte rien.
  assert.equal((await appel(`${lecons}/${lecon.id}/retours`, 'POST', { score: 90 })).data.cout.tours, 1);
  const apresRebond = (await appel(`${lecons}/${lecon.id}/rebonds`, 'POST', { action: 'suivante' })).data;
  assert.equal(apresRebond.cout.coutUsd, 0.5);
  assert.equal(apresRebond.cout.tours, 2);

  // Un tour sans coût ni usage compte comme un tour gratuit, sans rien casser.
  const sansCout = await avecFichier('sans-cout', () => appel(`${lecons}/${lecon.id}/messages`, 'POST', { texte: 'ok' }));
  assert.equal(sansCout.status, 200);
  assert.equal(sansCout.data.cout.coutUsd, 0.5);
  assert.equal(sansCout.data.cout.tours, 3);

  assert.equal((await appel(`${lecons}/${lecon.id}`)).data.cout.coutUsd, 0.5);
  assert.equal((await appel(lecons)).data.find((l) => l.id === lecon.id).cout.coutUsd, 0.5);
  await attendrePropositions('cout-lecon');
});

test('Coût mesuré : la route de l\'Élève donne le total et le détail par Leçon et par type de tâche, Propositions comprises', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Cout-Eleve', age: 10, niveau: 'Primaire 5' })).status, 201);
  await attendrePropositions('cout-eleve');
  assert.equal((await appel('/api/eleves/cout-eleve/couts')).data.parTache.propositions.coutUsd, 0.0625);

  const lecons = '/api/eleves/cout-eleve/lecons';
  const a = (await appel(lecons, 'POST', { sujet: 'les volcans' })).data;
  await appel(`${lecons}/${a.id}/messages`, 'POST', { texte: 'ok' }); // la Leçon a déjà sa page : tour de page
  await appel(`${lecons}/${a.id}/retours`, 'POST', { score: 90 }); // Retour de quiz : aucun tour du prof
  await appel(`${lecons}/${a.id}/rebonds`, 'POST', { action: 'suivante' });
  const b = await avecFichier('refuser', async () => (await appel(lecons, 'POST', { sujet: 'un sujet bizarre' })).data);
  await avecFichier('refuser', () => appel(`${lecons}/${b.id}/messages`, 'POST', { texte: 'Je ne sais pas' })); // toujours sans page
  await attendrePropositions('cout-eleve');

  const { status, data } = await appel('/api/eleves/cout-eleve/couts');
  assert.equal(status, 200);
  const parId = Object.fromEntries(data.lecons.map((l) => [l.id, l]));
  assert.equal(parId[a.id].titre, 'Les volcans');
  assert.equal(parId[a.id].total.coutUsd, 0.75);
  assert.deepEqual(Object.fromEntries(Object.entries(parId[a.id].parTache).map(([t, c]) => [t, c.tours])),
    { premiereSeance: 1, page: 1, rebond: 1, propositions: 0, variantes: 0, carte: 0, carteBadge: 0, bulletin: 0, emploiDuTemps: 0, point: 0, questionsPoint: 0 });
  assert.equal(parId[b.id].total.coutUsd, 0.5);
  assert.equal(parId[b.id].parTache.premiereSeance.tours, 2);

  const propositions = data.parTache.propositions;
  assert.ok(propositions.tours >= 2); // à la création, puis après les tours de séance
  assert.equal(propositions.coutUsd, propositions.tours * 0.0625);
  assert.equal(data.parTache.premiereSeance.coutUsd, 0.75);
  assert.equal(data.parTache.page.coutUsd, 0.25);
  assert.equal(data.parTache.rebond.coutUsd, 0.25);
  assert.equal(data.total.coutUsd, 1.25 + propositions.coutUsd);
  assert.equal(data.total.tours, 5 + propositions.tours);

  assert.equal((await appel('/api/eleves/inconnu/couts')).status, 404);
});

test('Session neuve : la première Séance reprend sa session ; après la première page, chaque tour repart sans --resume, avec le préambule de relais', async () => {
  const args = async (lecon) => (await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8')).split('\n');
  // Première Séance sans page encore (le prof cadre le sujet) : la session est reprise.
  const lecon = await avecFichier('refuser', async () => {
    const cree = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'un sujet flou' })).data;
    await message(cree, 'Les volcans');
    return cree;
  });
  let recus = await args(lecon);
  assert.equal(recus[recus.indexOf('--resume') + 1], 's-123');
  assert.ok(!recus.join('\n').includes('Passage de relais'));

  // La première page existe : le tour suivant démarre une session neuve, avec le skill teach et le préambule.
  await message(lecon, 'Les volcans');
  await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/scores`, 'POST', { score: 60, page: '0001-volcans.html' });
  // Idée fausse récurrente (#257) : la même réponse fausse choisie deux fois, au quiz puis en Révision du jour.
  const fausse = (date, origine) => ({ date, juste: false, sur: true, choisie: 'Le cratère', origine });
  await fs.writeFile(path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'questions.json'), JSON.stringify({
    '0001-volcans.html#q1': { id: 'q1', page: '0001-volcans.html', contenu: { enonce: 'Où naît le magma ?', reponses: ['Le cratère', 'Le manteau'], bonne: 1, explication: '', objectifs: [1] },
      journal: [fausse('2026-10-01T10:00:00.000Z', 'quiz'), fausse('2026-10-03T10:00:00.000Z', 'revision')] },
  }));
  for (const tour of [
    () => message(lecon, 'ok'),
    () => appel(`/api/eleves/zoe-test/lecons/${lecon.id}/retours`, 'POST', { score: 60, page: '0001-volcans.html' }),
    () => appel(`/api/eleves/zoe-test/lecons/${lecon.id}/rebonds`, 'POST', { action: 'suivante' }),
  ]) {
    assert.equal((await tour()).status, 200);
    recus = await args(lecon);
    assert.ok(!recus.includes('--resume'));
    assert.equal(recus[recus.indexOf('-p') + 1], '/mattpocock-skills:teach [Passage de relais de l\'appli : tu reprends cette Leçon dans une session neuve, sans souvenir des tours précédents. Avant d\'agir, relis MISSION.md et lesson.json du dossier courant, et au besoin les pages déjà créées.]');
    assert.match(recus.join('\n'), /Résultats du dernier quiz : 0001-volcans\.html, 60 %/);
    assert.match(recus.join('\n'), /« Où naît le magma \? » \(0001-volcans\.html\) : réponse fausse « Le cratère » choisie 2 fois/);
    assert.doesNotMatch(recus.join('\n'), /learning-records|NOTES\.md/);
  }
});

test('Prompt système allégé : sections dynamiques exclues, réglages utilisateur seulement, aucun serveur MCP', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les geysers' })).data;
  const recus = (await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8')).split('\n');
  assert.ok(recus.includes('--exclude-dynamic-system-prompt-sections'));
  assert.ok(recus.includes('--strict-mcp-config'));
  assert.equal(recus[recus.indexOf('--setting-sources') + 1], 'user');
});

const argsDe = (lecon) => fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
const nombreDeLecons = async (slug) => (await appel(`/api/eleves/${slug}/lecons`)).data.length;

test('Cadrage : une Leçon libre l\'enregistre et le premier prompt du prof en porte les libellés', async () => {
  const lecon = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les comètes', cadrage: { pourquoi: 'expose', deja: 'un-peu' } });
  assert.equal(lecon.status, 201);
  assert.deepEqual(lecon.data.cadrage, { pourquoi: 'expose', deja: 'un-peu' });
  assert.equal(lecon.data.messages[0].texte, 'les comètes'); // l'Élève voit son sujet, pas le Cadrage
  assert.equal(lecon.data.messages.length, 2); // un seul tour du prof : le Cadrage ne coûte aucun token
  assert.equal(lecon.data.cout.tours, 1);
  const args = await argsDe(lecon.data);
  assert.match(args, /Pourquoi \? Pour un exposé ou un projet/);
  assert.match(args, /Tu en sais déjà… Un peu/);
  assert.deepEqual((await appel(`/api/eleves/zoe-test/lecons/${lecon.data.id}`)).data.cadrage, { pourquoi: 'expose', deja: 'un-peu' });
  assert.deepEqual((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.data.id).cadrage, { pourquoi: 'expose', deja: 'un-peu' });
});

test('Cadrage : questions et réponses fermées servies par la configuration, avec « Je ne sais pas », et les questions posées selon le mode', async () => {
  const { cadrage, questionsCadrage } = (await appel('/api/config')).data;
  assert.equal(cadrage.pourquoi.question, 'Pourquoi ?');
  assert.deepEqual(questionsCadrage, { libre: ['pourquoi', 'deja'], revision: ['deja'], attendu: ['deja'] });
  assert.equal((await appel('/api/config')).data.sujetMax, 80);
  assert.equal(cadrage.deja.reponses['je-ne-sais-pas'], 'Je ne sais pas');
  assert.equal(cadrage.pourquoi.reponses.controle, 'Pour un contrôle');
});

test('Cadrage : la configuration sert aussi chaque question telle qu\'elle se pose quand le sujet est connu', async () => {
  const { cadrageAvecSujet } = (await appel('/api/config')).data;
  assert.deepEqual(cadrageAvecSujet, { pourquoi: 'Pourquoi veux-tu apprendre « {sujet} » ?', deja: 'Sur « {sujet} », tu en sais déjà…' });
});

test('Cadrage : valeurs inconnues refusées (400) sans créer de Leçon ; Cadrage absent accepté', async () => {
  const avant = await nombreDeLecons('zoe-test');
  assert.equal((await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les comètes', cadrage: { pourquoi: 'pour rire' } })).status, 400);
  assert.equal((await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les comètes', cadrage: { deja: 'rien', envie: 'x' } })).status, 400);
  assert.equal(await nombreDeLecons('zoe-test'), avant);
  const sans = await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les comètes' });
  assert.equal(sans.status, 201);
  assert.equal(sans.data.cadrage, null);
  assert.doesNotMatch(await argsDe(sans.data), /Tu en sais déjà/);
});

test('Cadrage : une Leçon depuis une Proposition l\'enregistre et le transmet au prof, valeurs inconnues refusées', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Cadre-Prop', age: 10, niveau: 'Primaire 5' })).status, 201);
  const { propositions } = await attendrePropositions('cadre-prop');
  const refus = await appel('/api/eleves/cadre-prop/lecons', 'POST', { proposition: propositions[0].titre, cadrage: { deja: 'tout' } });
  assert.equal(refus.status, 400);
  assert.equal(await nombreDeLecons('cadre-prop'), 0);
  const lecon = await appel('/api/eleves/cadre-prop/lecons', 'POST', { proposition: propositions[0].titre, cadrage: { pourquoi: 'curiosite', deja: 'je-ne-sais-pas' } });
  assert.equal(lecon.status, 201);
  assert.deepEqual(lecon.data.cadrage, { pourquoi: 'curiosite', deja: 'je-ne-sais-pas' });
  const args = await argsDe(lecon.data);
  assert.match(args, /Pourquoi \? Par curiosité ; Tu en sais déjà… Je ne sais pas/);
});

test('Cadrage : une Leçon de révision ne garde que « Tu en sais déjà… », « Pourquoi ? » refusé', async () => {
  const fichiers = [{ nom: 'page1.pdf', data: Buffer.from('%PDF-1.4 faux').toString('base64') }];
  const avant = await nombreDeLecons('zoe-test');
  assert.equal((await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers, cadrage: { pourquoi: 'controle', deja: 'rien' } })).status, 400);
  assert.equal((await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers, cadrage: { deja: 'tout' } })).status, 400);
  assert.equal(await nombreDeLecons('zoe-test'), avant);
  const lecon = await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers, cadrage: { deja: 'beaucoup' } });
  assert.equal(lecon.status, 201);
  assert.deepEqual(lecon.data.cadrage, { deja: 'beaucoup' });
  const args = await argsDe(lecon.data);
  assert.match(args, /Tu en sais déjà… Beaucoup/);
  assert.doesNotMatch(args, /Pourquoi \?/);
});

test('Cadrage : les Propositions reçoivent un résumé des Cadrages récents', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Cadre-Idees', age: 10, niveau: 'Primaire 5' })).status, 201);
  await attendrePropositions('cadre-idees');
  const args = path.join(dossier, 'args-propositions');
  await fs.rm(args, { force: true });
  await appel('/api/eleves/cadre-idees/lecons', 'POST', { sujet: 'les requins', cadrage: { pourquoi: 'en-parler', deja: 'beaucoup' } });
  await sonderJusqua(() => fs.readFile(args, 'utf8').catch(() => ''), (a) => a.includes('Les volcans (Sciences)'), 'Pas de régénération après le tour');
  await attendrePropositions('cadre-idees');
  const consignes = await fs.readFile(args, 'utf8');
  assert.match(consignes, /Cadrage/);
  assert.match(consignes, /Pourquoi \? Pour en parler avec quelqu'un ; Tu en sais déjà… Beaucoup/);
});

// Visuels : petit serveur d'images local, lancé par le test (aucun accès réseau extérieur).
// PNG de 1 pixel sous /tableau.png ; /page.png sert du HTML sous un type d'image ; /texte.txt du texte ; le reste, 404.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const avecServeurImages = async (fn) => {
  const serveurImages = http.createServer((req, res) => {
    if (req.url === '/tableau.png') return res.writeHead(200, { 'Content-Type': 'image/png' }).end(PNG);
    if (req.url === '/page.png') return res.writeHead(200, { 'Content-Type': 'image/png' }).end('<html>pas une image</html>');
    if (req.url === '/texte.txt') return res.writeHead(200, { 'Content-Type': 'text/plain' }).end('bonjour');
    res.writeHead(404).end();
  });
  await new Promise((r) => serveurImages.listen(0, '127.0.0.1', r));
  try {
    return await fn(`http://127.0.0.1:${serveurImages.address().port}`);
  } finally {
    serveurImages.close();
  }
};

// Le prof écrit une page avec des figures et le manifeste d'images, le temps de `fn`.
const avecPageImages = async ({ page, manifeste }, fn) => {
  await fs.writeFile(path.join(dossier, 'images-page'), page);
  await fs.writeFile(path.join(dossier, 'images-manifeste'), JSON.stringify(manifeste));
  try {
    return await fn();
  } finally {
    await fs.rm(path.join(dossier, 'images-page'), { force: true });
    await fs.rm(path.join(dossier, 'images-manifeste'), { force: true });
  }
};

const figure = (src, legende) => `<figure class="kit-figure"><img src="${src}" alt="${legende}"><figcaption>${legende}</figcaption></figure>`;
const lirePage = async (lecon, page) => (await fetch(`${base}/fichiers/zoe-test/${lecon.id}/lessons/${page}`)).text();

test('Visuels : consigne du prof (visuel qui explique, légende, source et licence, question du quiz, manifeste) et figure du Kit documentée', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les tableaux' })).data;
  const args = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  for (const attendu of [/au moins un visuel/, /légende/, /licence/, /au moins une question du quiz/, /décorati/, /image de partage/, /SVG/, /currentColor/, /images\.json/, /kit-figure/]) {
    assert.match(args, attendu);
  }
  const doc = await (await fetch(`${base}/kit/v1/LISEZMOI.md`)).text();
  assert.match(doc, /class="kit-figure"/);
  assert.match(doc, /images\.json/);
  assert.match(doc, /currentColor/);
  assert.match(await (await fetch(`${base}/kit/v1/base.css`)).text(), /\.kit-figure/);
  // Spec #123 : un id sur chaque figure, `figure` sur chaque question qui oblige à la regarder, plus de « ci-dessus ».
  for (const texte of [args, doc]) {
    assert.match(texte, /<figure class="kit-figure" id="/);
    assert.match(texte, /"figure": "/);
    assert.match(texte, /ci-dessus/);
  }
  assert.match(doc, /`figure` l'emporte/);
});

test('Visuels : photo du sujet réel en premier visuel, prise dans une source déjà consultée, crédit avec copyright, Pré-test exempté (#129)', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'Troie' })).data;
  const args = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  const doc = await (await fetch(`${base}/kit/v1/LISEZMOI.md`)).text();
  const figureDoc = doc.slice(doc.indexOf('## Figure'), doc.indexOf('## Lecture à voix haute'));
  for (const texte of [args, figureDoc]) {
    assert.match(texte, /objet, un lieu, une personne ou une œuvre réels/);
    assert.match(texte, /premier visuel est une photo de ce sujet/);
    assert.match(texte, /processus, une chronologie, une méthode ou une notion abstraite/);
    assert.match(texte, /même WebFetch/);
    assert.match(texte, /jamais une adresse devinée/);
    assert.match(texte, /source, auteur, et licence ou copyright/);
    assert.match(texte, /copyright/);
    assert.match(texte, /Pré-test[^.]*pas de photo obligatoire/);
    assert.doesNotMatch(texte, /libres? de droits|images? libres?|photos? libres?/);
  }
});

test('Visuels : repères de dessin des schémas SVG et « figure » réservé aux questions de lecture, mêmes termes dans la consigne et le LISEZMOI (#134)', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les probabilités' })).data;
  const args = await argsDe(lecon);
  const doc = await (await fetch(`${base}/kit/v1/LISEZMOI.md`)).text();
  const figureDoc = doc.slice(doc.indexOf('## Figure'), doc.indexOf('## Lecture à voix haute')).replaceAll('`', '');
  for (const phrase of [
    'au moins 14 px une fois la page lue sur un écran de 360 px',
    'font-size ≥ largeur de la viewBox × 14 / 300',
    'une viewBox étroite, de 320 à 400 de large',
    'stroke-width ≥ largeur de la viewBox × 1,5 / 300',
    'aucune font-family, ni sur le <svg> ni sur ses textes',
    'currentColor pour l\'encre, var(--kit-accent) pour un seul élément clé à mettre en évidence, var(--kit-accent-doux) pour une zone ; aucune couleur en dur',
    'L\'élément clé se reconnaît aussi sans la couleur',
    'au plus près de ce qu\'elles nomment, dans le dessin',
    'aucun trait ni forme qui ne porte une information',
    'qui demande de lire ou d\'interpréter le visuel',
    'Pas sur une question de rappel (remettre dans l\'ordre, associer, texte à trous, réfléchis puis dévoile) dont la réponse est écrite dans le visuel : le remontrer donnerait la réponse.',
  ]) {
    assert.ok(args.includes(phrase), `consigne : ${phrase}`);
    assert.ok(figureDoc.includes(phrase), `LISEZMOI : ${phrase}`);
  }
  assert.doesNotMatch(args, /sur chaque question qui oblige à regarder un visuel/);
  assert.doesNotMatch(doc, /sur chaque question qui oblige à (la|le) regarder/);
  assert.match(args, /au moins une question du quiz, parmi les questions comptées, oblige à regarder ce visuel/);
  assert.match(figureDoc, /<svg viewBox="0 0 3\d\d /);
});

test('Visuels : la photo est l\'image de partage déjà réduite de la source (og:image), sur tout site, jamais le fichier original (#139)', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les arcs-en-ciel' })).data;
  const args = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  const doc = await (await fetch(`${base}/kit/v1/LISEZMOI.md`)).text();
  const figureDoc = doc.slice(doc.indexOf('## Figure'), doc.indexOf('## Lecture à voix haute'));
  for (const texte of [args, figureDoc]) {
    const photo = texte.slice(texte.search(/Pour une photo|Photo : prends-la/), texte.indexOf('Une œuvre protégée'));
    assert.match(photo, /image de partage/);
    assert.match(photo, /og:image/);
    assert.match(photo, /twitter:image/);
    assert.match(photo, /jamais le fichier original/);
    assert.match(photo, /« Fichier : »/);
    assert.match(photo, /telle qu'elle est affichée dans la page/);
    assert.doesNotMatch(photo, /adresse directe du fichier de son image principale/);
    // La règle vaut pour tout site : aucun n'y est nommé comme cas particulier.
    assert.doesNotMatch(photo, /Wikimedia|Commons/);
  }
  // L'exemple de figure du LISEZMOI, que le prof recopie, ne cite pas un fichier original de Commons.
  assert.doesNotMatch(figureDoc, /upload\.wikimedia\.org|Wikimedia Commons/);
});

test('Visuels : un extrait de texte (poème, passage, document) peut être le visuel d\'une figure, consigne et LISEZMOI à l\'appui', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les poèmes' })).data;
  const args = await fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  assert.match(args, /extrait de texte/);
  assert.match(args, /<blockquote>/);
  const doc = await (await fetch(`${base}/kit/v1/LISEZMOI.md`)).text();
  assert.match(doc, /extrait de texte/i);
  assert.match(doc, /<figure class="kit-figure"[^>]*>\s*<blockquote>\s*<p>[^<]+<br>/);
  assert.match(await (await fetch(`${base}/kit/v1/base.css`)).text(), /\.kit-figure blockquote/);
});

test('Visuels : une image déclarée est rapatriée dans la Leçon et son adresse réécrite dans la page', () => avecServeurImages(async (serveurImages) => {
  const distante = `${serveurImages}/tableau.png`;
  const lecon = await avecPageImages({
    page: `<h1>Magritte</h1>${figure(distante, 'Le tableau')}`,
    manifeste: [{ url: distante, source: 'Musée test', licence: 'CC BY-SA 4.0', alt: 'Le tableau', page: '0002-images.html' }],
  }, async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'Magritte' })).data);

  const html = await lirePage(lecon, '0002-images.html');
  assert.ok(!html.includes(distante));
  const locale = html.match(/<img src="([^"]+)"/)[1];
  assert.match(locale, /^\.\.\/images\/[^/]+\.png$/);
  const image = await fetch(new URL(locale, `${base}/fichiers/zoe-test/${lecon.id}/lessons/0002-images.html`));
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), PNG);
  assert.match(html, /<figcaption>Le tableau<\/figcaption>/);
}));

test('Visuels : une adresse morte, un fichier qui n\'est pas une image ou une adresse hors HTTP(S) est retiré de la page, légende gardée, et signalé au tour suivant seulement', () => avecServeurImages(async (serveurImages) => {
  const mortes = [`${serveurImages}/disparue.png`, `${serveurImages}/page.png`, `${serveurImages}/texte.txt`, 'file:///etc/passwd'];
  const lecon = await avecPageImages({
    page: `<h1>Magritte</h1>${mortes.map((url, i) => figure(url, `Légende ${i}`)).join('')}`,
    manifeste: mortes.map((url) => ({ url, source: 'Musée test', licence: 'CC0', alt: 'x', page: '0002-images.html' })),
  }, async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'Magritte encore' })).data);

  const html = await lirePage(lecon, '0002-images.html');
  assert.doesNotMatch(html, /<img/);
  for (let i = 0; i < mortes.length; i++) assert.match(html, new RegExp(`<figcaption>Légende ${i}</figcaption>`));

  const args = async () => fs.readFile(path.join(dossier, `args-${lecon.id}`), 'utf8');
  assert.doesNotMatch(await args(), /Images retirées/);
  await message(lecon, 'ok');
  const signale = await args();
  assert.match(signale, /Images retirées/);
  assert.ok(signale.includes(`${serveurImages}/disparue.png (0002-images.html) : adresse morte (erreur 404)`));
  assert.ok(signale.includes(`${serveurImages}/page.png (0002-images.html) : fichier qui n'est pas une image`));
  assert.ok(signale.includes(`${serveurImages}/texte.txt (0002-images.html) : fichier qui n'est pas une image`));
  assert.ok(signale.includes('file:///etc/passwd (0002-images.html) : adresse qui n\'est pas en HTTP(S)'));
  // #129 : sur un sujet réel, une autre photo d'abord ; le schéma SVG seulement faute de photo qui marche, et la
  // légende le dit. Sur une autre page, le message reste le même.
  assert.match(signale, /œuvre réels, remplace-la par une autre photo/);
  assert.match(signale, /schéma SVG[^.]*aucune photo qui marche[^.]*la légende le dit/);
  assert.match(signale, /par une autre image qui marche \(déclarée dans images\.json\) ou par un schéma SVG/);
  await message(lecon, 'ok');
  assert.doesNotMatch(await args(), /Images retirées/);
}));

test('Ma fiche : la Leçon lue expose ses documents de référence (reference/*.html), liste vide sinon', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les glaciers' })).data;
  assert.deepEqual(lecon.references, []);
  const dossierReference = path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'reference');
  await fs.mkdir(dossierReference);
  await fs.writeFile(path.join(dossierReference, 'glossaire.html'), '<h1>Glossaire</h1>');
  await fs.writeFile(path.join(dossierReference, 'fiche.html'), '<h1>Fiche</h1>');
  await fs.writeFile(path.join(dossierReference, 'notes.txt'), 'pas un document');
  const lue = (await appel(`/api/eleves/zoe-test/lecons/${lecon.id}`)).data;
  assert.deepEqual(lue.references, ['fiche.html', 'glossaire.html']);
  assert.equal((await fetch(`${base}/fichiers/zoe-test/${lecon.id}/reference/fiche.html`)).status, 200);
});

test('Pré-test : la consigne du premier tour d\'une Leçon libre fait poser deux questions au prof, puis mission, Objectifs et Pré-test', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les comètes', cadrage: { pourquoi: 'curiosite', deja: 'un-peu' } })).data;
  const args = await argsDe(lecon);
  assert.match(args, /« À la fin, tu voudrais pouvoir… »/);
  assert.match(args, /« Où as-tu croisé ce sujet \? »/);
  assert.match(args, /une à la fois/);
  assert.match(args, /Pré-test/);
  assert.match(args, /trois questions/);
  assert.match(args, /"pretest": true/);
  assert.match(args, /niveau annoncé \(Tu en sais déjà… Un peu\)/);
  assert.doesNotMatch(args, /le plus dur/);
  // Les tours suivants de la première Séance (réponses aux questions du prof) ne la répètent pas.
  assert.equal((await message(lecon, 'Le reconnaître dans le ciel')).status, 200);
  assert.doesNotMatch(await argsDe(lecon), /Où as-tu croisé ce sujet/);
});

test('Pré-test : une Leçon de révision demande « Qu\'est-ce qui te semble le plus dur ? » et un Pré-test tiré du Document source', async () => {
  const fichiers = [{ nom: 'page1.pdf', data: Buffer.from('%PDF-1.4 faux').toString('base64') }];
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers, cadrage: { deja: 'beaucoup' } })).data;
  const args = await argsDe(lecon);
  assert.match(args, /« Qu'est-ce qui te semble le plus dur \? »/);
  assert.match(args, /Pré-test/);
  assert.match(args, /tiré du Document source/);
  assert.match(args, /niveau annoncé \(Tu en sais déjà… Beaucoup\)/);
  assert.doesNotMatch(args, /À la fin, tu voudrais pouvoir/);
  assert.doesNotMatch(args, /Où as-tu croisé/);
});

test('Pré-test : sans Cadrage, la consigne du premier tour vise le niveau de l\'élève', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les marées' })).data;
  const args = await argsDe(lecon);
  assert.match(args, /« À la fin, tu voudrais pouvoir… »/);
  assert.match(args, /Pré-test/);
  assert.doesNotMatch(args, /niveau annoncé/);
});

// Résultats d'un Pré-test de trois questions, tels qu'envoyés par le Kit : q1 (Objectif 1) et q2 (Objectif 2) justes, q3 (Objectif 3) ratée.
const corpsPretest = () => ({
  score: 67, page: '0001-volcans.html', objectifs: [1, 2, 3], pretest: true,
  questions: [
    { id: 'q1', enonce: 'Où sort la lave ?', choisie: 'Par le cratère', bonne: 'Par le cratère', juste: true, bonus: false, objectifs: [1], sur: false },
    { id: 'q2', enonce: 'Le magma, c’est…', choisie: 'De la roche fondue', bonne: 'De la roche fondue', juste: true, bonus: false, objectifs: [2] },
    { id: 'q3', enonce: 'Où est l’Etna ?', choisie: 'En Islande', bonne: 'En Sicile', juste: false, bonus: false, objectifs: [3], sur: true },
  ],
});

test('Pré-test : son score est enregistré à part, hors Maîtrise, Objectifs et Étoiles ; Objectifs réussis « à confirmer »', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = await avecFichier('objectifs', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }], cadrage: { deja: 'rien' } })).data);
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const r = await appel(`${url}/scores`, 'POST', { ...corpsPretest(), questions: corpsPretest().questions.map((q) => ({ ...q, juste: true, choisie: q.bonne })) });
  assert.equal(r.status, 201);
  const lue = r.data;
  assert.equal(lue.scores.at(-1).pretest, true);
  assert.equal(lue.scores.at(-1).score, 100);
  assert.equal(lue.maitrise, null);
  assert.deepEqual(lue.objectifs.map((o) => o.atteint), [false, false, false]);
  assert.deepEqual(lue.etoiles, { quiz: false, bonus: false, defi: false });
  assert.deepEqual(lue.objectifs.map((o) => o.aConfirmer), [true, true, true]);
  // Un vrai quiz réussi ensuite atteint l'Objectif 1 : il n'est plus « à confirmer ».
  const vrai = (await appel(`${url}/scores`, 'POST', { score: 100, page: '0002-volcans.html', objectifs: [1] })).data;
  assert.deepEqual(vrai.objectifs.map((o) => [o.atteint, o.aConfirmer]), [[true, false], [false, true], [false, true]]);
  assert.equal(vrai.maitrise.pourcentage, 100);
  assert.equal(vrai.etoiles.quiz, true);
  assert.equal(vrai.scores.at(-1).pretest, undefined);
  const resume = (await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id);
  assert.deepEqual(resume.objectifs.map((o) => o.aConfirmer), [false, true, true]);
});

test('Pré-test : l\'écart avec « Tu en sais déjà… » est exposé par la Leçon', async () => {
  const lecon = await avecFichier('objectifs', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans', cadrage: { pourquoi: 'curiosite', deja: 'rien' } })).data);
  assert.equal(lecon.pretest, null);
  const lue = (await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/scores`, 'POST', corpsPretest())).data;
  assert.equal(lue.pretest.ecart, 'plus');
  assert.deepEqual([lue.pretest.deja, lue.pretest.justes, lue.pretest.total], ['rien', 2, 3]);
  assert.match(lue.pretest.texte, /^Tu pensais découvrir ce sujet, et tu as trouvé 2 réponses sur 3 : tu en sais plus/);
  assert.equal(lue.maitrise, null);
});

test('Pré-test : le Retour montre l\'écart, seul « Commencer » est proposé, et sa consigne porte les résultats par question', async () => {
  const lecon = await avecFichier('objectifs', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans', cadrage: { pourquoi: 'curiosite', deja: 'beaucoup' } })).data);
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  assert.equal((await appel(`${url}/scores`, 'POST', corpsPretest())).status, 201);
  const retour = (await appel(`${url}/retours`, 'POST', corpsPretest())).data;
  const prof = retour.messages.at(-1);
  assert.deepEqual(prof.retourQuiz, { score: 67, action: 'commencer', pretest: true });
  assert.equal(retour.messages.at(-2).texte, '🔮 Pré-test terminé');
  assert.match(prof.texte, /Tu pensais en savoir beaucoup, et tu as trouvé 2 réponses sur 3 : tu te connais bien/);
  assert.doesNotMatch(prof.texte, /Bravo|Étoile|%/);
  assert.deepEqual(retour.rebondsProposes, ['commencer']);
  assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'suivante' })).status, 400);

  const suite = await appel(`${url}/rebonds`, 'POST', { action: 'commencer' });
  assert.equal(suite.status, 200);
  assert.equal(suite.data.messages.at(-2).texte, '🚀 On commence !');
  const consigne = await argsDe(lecon);
  assert.match(consigne, /Rebond : Commencer/);
  assert.match(consigne, /première vraie page de leçon/);
  assert.match(consigne, /Résultats du Pré-test/);
  assert.match(consigne, /« Où sort la lave \? » \(Objectif 1\) : juste/);
  assert.match(consigne, /« Le magma, c’est… » \(Objectif 2\) : juste/);
  assert.match(consigne, /« Où est l’Etna \? » \(Objectif 3\) : il a choisi « En Islande », la bonne réponse était « En Sicile »/);
  assert.match(consigne, /À confirmer : 1, 2/);
  assert.match(consigne, /Tu en sais déjà… Beaucoup/);
  assert.doesNotMatch(consigne, /Résultats du dernier quiz/);
  // Un quiz ordinaire après le Pré-test retrouve les Rebonds habituels.
  const ordinaire = { score: 50, page: '0002-volcans.html' };
  await appel(`${url}/scores`, 'POST', ordinaire);
  assert.deepEqual((await appel(`${url}/retours`, 'POST', ordinaire)).data.rebondsProposes, ['suivante']);
});

test('Pré-test : un Retour de Pré-test en Leçon de révision ne fait gagner aucune Étoile et ne propose que « Commencer »', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = await avecFichier('objectifs', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data);
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const parfait = { ...corpsPretest(), questions: corpsPretest().questions.map((q) => ({ ...q, juste: true, choisie: q.bonne })) };
  await appel(`${url}/scores`, 'POST', parfait);
  const retour = (await appel(`${url}/retours`, 'POST', parfait)).data;
  assert.equal(retour.messages.at(-1).retourQuiz.nouvellesEtoiles, undefined);
  assert.deepEqual(retour.rebondsProposes, ['commencer']);
  assert.match(retour.messages.at(-1).texte, /Tu as trouvé 3 réponses sur 3 avant même la leçon/);
  // Le score suivant (vrai quiz) gagne bien son Étoile, annoncée par son propre Retour.
  await appel(`${url}/rebonds`, 'POST', { action: 'commencer' });
  await appel(`${url}/scores`, 'POST', { score: 90 });
  assert.deepEqual((await appel(`${url}/retours`, 'POST', { score: 90 })).data.messages.at(-1).retourQuiz.nouvellesEtoiles, ['quiz']);
});

test('Pré-test : refait en cours de Leçon, il reste hors score mais ne propose pas « Commencer » et n\'annule pas le Défi en cours', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const lecon = await avecFichier('objectifs', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data);
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  await appel(`${url}/scores`, 'POST', { score: 90 });
  assert.deepEqual((await appel(`${url}/retours`, 'POST', { score: 90 })).data.rebondsProposes, ['defi']);
  assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'defi' })).data.defiEnCours, true);

  await appel(`${url}/scores`, 'POST', corpsPretest());
  const retour = (await appel(`${url}/retours`, 'POST', corpsPretest())).data;
  assert.equal(retour.defiEnCours, true);
  assert.deepEqual(retour.rebondsProposes, []);
  assert.equal(retour.messages.at(-1).retourQuiz.pretest, true);
  assert.equal(retour.maitrise.pourcentage, 90);
  // Le Défi suivant, réussi, termine bien la Leçon.
  await appel(`${url}/scores`, 'POST', { score: 85 });
  assert.equal((await appel(`${url}/retours`, 'POST', { score: 85 })).data.messages.at(-1).retourQuiz.action, 'terminee');
});

test('Pré-test : un marqueur invalide est ignoré, le score compte comme un quiz ordinaire', async () => {
  const lecon = await avecFichier('objectifs', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans' })).data);
  const lue = (await appel(`/api/eleves/zoe-test/lecons/${lecon.id}/scores`, 'POST', { ...corpsPretest(), pretest: 'oui' })).data;
  assert.equal(Object.hasOwn(lue.scores.at(-1), 'pretest'), false);
  assert.equal(lue.maitrise.pourcentage, 67);
  assert.equal(lue.pretest, null);
});

// Banque de Questions (#64) : le prof écrit une page avec le quiz du Kit, l'Élève y répond.
const quizBanque = {
  objectifs: [1],
  questions: [
    { id: 'q1', type: 'qcm', enonce: 'Où sort la lave ?', reponses: ['Par le cratère', 'Par les racines'], bonne: 0, explication: 'Le cratère.' },
    { id: 'q2', type: 'qcm', enonce: 'Le magma, c’est…', reponses: ['De la glace', 'De la roche fondue'], bonne: 1, explication: 'Roche fondue.', objectifs: [2] },
    { id: 'b1', type: 'qcm', enonce: '🚀 Le plus grand volcan ?', reponses: ['Olympus Mons', 'Etna'], bonne: 0, explication: 'Sur Mars.' },
  ],
};
// Leçon de zoe-test (créée si besoin : ces tests peuvent tourner seuls), avec trois Objectifs.
const leconBanque = async (corps = { sujet: 'les volcans' }) => {
  await appel('/api/eleves', 'POST', { pseudo: 'Zoé-Test', age: 11, niveau: 'Primaire 6' });
  return avecFichier('objectifs', async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', corps)).data);
};
const ecrirePageQuiz = async (lecon, page, quiz) => {
  const dir = path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'lessons');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, page), `<!doctype html><html><body><h1>Volcans</h1>
<script type="application/json" id="cartable-quiz">${JSON.stringify(quiz)}</script>
<script type="module" src="/kit/v1/quiz.js"></script></body></html>`);
};
// Résultats envoyés par le Kit pour `quizBanque` : q1 juste « pas sûr », q2 « Je ne sais pas », b1 (bonus) juste.
const corpsBanque = (page, autres = {}) => ({
  score: 50, page, objectifs: [1, 2],
  questions: [
    { id: 'q1', enonce: 'Où sort la lave ?', choisie: 'Par le cratère', bonne: 'Par le cratère', juste: true, bonus: false, objectifs: [1], sur: false },
    { id: 'q2', enonce: 'Le magma, c’est…', choisie: 'Je ne sais pas', bonne: 'De la roche fondue', juste: false, jeNeSaisPas: true, bonus: false, objectifs: [2] },
    // Question bonus ratée : réussie, la seule question bonus du quiz ferait un Dépassement réussi (#128).
    { id: 'b1', enonce: 'Le plus grand volcan ?', choisie: 'Etna', bonne: 'Olympus Mons', juste: false, bonus: true, objectifs: [1] },
  ],
  ...autres,
});

test('Banque de Questions : un quiz crée les Questions de la Leçon, le même quiz refait ajoute des réponses sans les dupliquer', async () => {
  const lecon = await leconBanque();
  assert.deepEqual(lecon.questions, []);
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  await ecrirePageQuiz(lecon, '0002-volcans.html', quizBanque);

  const premiere = await appel(`${url}/scores`, 'POST', corpsBanque('0002-volcans.html'));
  assert.equal(premiere.status, 201);
  // Le bonus n'entre pas dans la Banque.
  assert.deepEqual(premiere.data.questions.map((q) => q.id), ['q1', 'q2']);
  const [q1, q2] = premiere.data.questions;
  assert.equal(q1.page, '0002-volcans.html');
  assert.deepEqual(q1.contenu, { enonce: 'Où sort la lave ?', reponses: ['Par le cratère', 'Par les racines'], bonne: 0, explication: 'Le cratère.', objectifs: [1] });
  assert.deepEqual(q2.contenu.objectifs, [2]);
  // Journal : date, juste, Confiance si présente, « Je ne sais pas », origine.
  assert.equal(q1.journal.length, 1);
  assert.ok(!Number.isNaN(Date.parse(q1.journal[0].date)));
  assert.deepEqual({ ...q1.journal[0], date: 'd' }, { date: 'd', juste: true, sur: false, origine: 'quiz' });
  assert.deepEqual({ ...q2.journal[0], date: 'd' }, { date: 'd', juste: false, jeNeSaisPas: true, origine: 'quiz' });

  // Le même quiz refait : mêmes Questions, une réponse de plus chacune.
  const corps = corpsBanque('0002-volcans.html');
  corps.questions[1] = { ...corps.questions[1], choisie: 'De la roche fondue', juste: true, jeNeSaisPas: undefined, sur: true };
  const refait = (await appel(`${url}/scores`, 'POST', corps)).data;
  assert.deepEqual(refait.questions.map((q) => [q.id, q.journal.length]), [['q1', 2], ['q2', 2]]);
  assert.deepEqual({ ...refait.questions[1].journal[1], date: 'd' }, { date: 'd', juste: true, sur: true, origine: 'quiz' });
  // Exposées aussi par la lecture de la Leçon, pas par la liste des Leçons.
  assert.equal((await appel(url)).data.questions.length, 2);
  assert.equal(Object.hasOwn((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id), 'questions'), false);
});

test('Banque de Questions : le quiz du Pré-test n\'y entre pas', async () => {
  const lecon = await leconBanque();
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  await ecrirePageQuiz(lecon, '0001-devine.html', { ...quizBanque, pretest: true });
  const r = await appel(`${url}/scores`, 'POST', corpsBanque('0001-devine.html', { pretest: true }));
  assert.equal(r.status, 201);
  assert.deepEqual(r.data.questions, []);
  // Même si la page ne porte pas le marqueur, celui du résultat suffit (et inversement).
  await ecrirePageQuiz(lecon, '0002-devine.html', quizBanque);
  assert.deepEqual((await appel(`${url}/scores`, 'POST', corpsBanque('0002-devine.html', { pretest: true }))).data.questions, []);
  assert.deepEqual((await appel(`${url}/scores`, 'POST', corpsBanque('0001-devine.html'))).data.questions, []);
});

test('Banque de Questions : sans quiz du Kit (anciennes Leçons et pages), pas de Questions, et la Leçon reste lisible', async () => {
  const lecon = await leconBanque();
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  // Page du faux prof, au quiz écrit à la main ; score sans résultats par question ; page inexistante ou hors Leçon.
  for (const corps of [corpsBanque('0001-volcans.html'), { score: 80, page: '0001-volcans.html' }, corpsBanque('9999-absente.html'), corpsBanque('../etat.json')]) {
    const r = await appel(`${url}/scores`, 'POST', corps);
    assert.equal(r.status, 201);
    assert.deepEqual(r.data.questions, []);
  }
  // Une Banque illisible ne rend pas la Leçon illisible.
  await fs.writeFile(path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'questions.json'), '{ pas du json');
  const lue = await appel(url);
  assert.equal(lue.status, 200);
  assert.deepEqual(lue.data.questions, []);
  assert.ok((await appel('/api/eleves/zoe-test/lecons')).data.some((l) => l.id === lecon.id));
});

// Planificateur FSRS (#65) : la Leçon expose, pour chaque Question, sa probabilité de se souvenir à la date du serveur
// et sa prochaine révision, recalculées depuis le journal.
test('Mémoire des Questions : la Leçon expose probabilité de se souvenir et prochaine révision, à la date du serveur', async () => {
  const lecon = await leconBanque();
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const banque = {
    '0002-volcans.html#q1': { id: 'q1', page: '0002-volcans.html', contenu: { enonce: 'Où sort la lave ?', reponses: ['a', 'b'], bonne: 0, explication: '', objectifs: [1] },
      journal: [{ date: '2026-10-01T10:00:00.000Z', juste: true, origine: 'quiz' }] },
    '0002-volcans.html#q2': { id: 'q2', page: '0002-volcans.html', contenu: { enonce: 'Le magma ?', reponses: ['a', 'b'], bonne: 1, explication: '', objectifs: [1] },
      journal: [{ date: '2026-10-01T10:00:00.000Z', juste: false, jeNeSaisPas: true, origine: 'quiz' }] },
  };
  await fs.writeFile(path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'questions.json'), JSON.stringify(banque));
  const lire = async (maintenant) => (await appel(url, 'GET', undefined, { 'X-Cartable-Maintenant': maintenant })).data.questions;

  const [q1, q2] = await lire('2026-10-01T10:00:00.000Z');
  // Juste et sûr → revue 2 jours plus tard ; « Je ne sais pas » → dès le lendemain.
  assert.equal(q1.prochaineRevision, '2026-10-03T10:00:00.000Z');
  assert.equal(q2.prochaineRevision, '2026-10-02T10:00:00.000Z');
  assert.equal(q1.rappel, 1);
  // La probabilité baisse avec la date du serveur ; le journal n'a pas bougé (rien n'est rangé en double).
  const [plusTard] = await lire('2026-10-20T10:00:00.000Z');
  assert.ok(plusTard.rappel < 0.9 && plusTard.rappel > 0, `${plusTard.rappel}`);
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'questions.json'), 'utf8')), banque);
  // Sans en-tête : la date réelle, après la dernière réponse.
  const [reel] = (await appel(url)).data.questions;
  assert.ok(reel.rappel > 0 && reel.rappel < 1);
});

test('Mémoire des Questions : un quiz répondu à la date du serveur est daté de ce jour-là', async () => {
  const lecon = await leconBanque();
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  await ecrirePageQuiz(lecon, '0002-volcans.html', quizBanque);
  const jour = { 'X-Cartable-Maintenant': '2026-11-02T08:00:00.000Z' };
  const r = await appel(`${url}/scores`, 'POST', corpsBanque('0002-volcans.html'), jour);
  assert.equal(r.status, 201);
  assert.equal(r.data.scores.at(-1).date, '2026-11-02T08:00:00.000Z');
  const [q1, q2] = r.data.questions;
  assert.equal(q1.journal[0].date, '2026-11-02T08:00:00.000Z');
  assert.equal(q1.rappel, 1);
  // Juste mais pas sûr → difficile (1,18 jour : le lendemain) ; « Je ne sais pas » → à revoir, le lendemain aussi.
  assert.equal(q1.prochaineRevision, '2026-11-03T08:00:00.000Z');
  assert.equal(q2.prochaineRevision, '2026-11-03T08:00:00.000Z');
});

// Révisions du jour (#66) : les Questions dues de toutes les Leçons d'un Élève, servies et corrigées par l'appli,
// sans tour du prof. Chaque test a son propre Élève : la route couvre toutes ses Leçons.
const BANQUE_DATE = '2026-11-02T12:00:00.000Z'; // quiz du Kit répondu ce jour-là : q1 juste pas sûr, q2 « Je ne sais pas »
const LENDEMAIN = '2026-11-03T12:00:00.000Z'; // leur prochaine révision (voir « Mémoire des Questions »)
const le = (date) => ({ 'X-Cartable-Maintenant': date });
// Élève neuf avec `nombre` Leçons, chacune avec les Questions de `quizBanque` répondues à BANQUE_DATE. Attend ses
// Propositions et efface les traces de lancement du faux `claude`, pour vérifier ensuite qu'aucun n'est lancé.
const eleveRevisions = async (pseudo, nombre = 2) => {
  const slug = slugify(pseudo);
  await appel('/api/eleves', 'POST', { pseudo, age: 11, niveau: 'Primaire 6' });
  const lecons = [];
  for (let i = 0; i < nombre; i++) {
    const lecon = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: `sujet ${i}` })).data);
    const dir = path.join(eleves, slug, 'lecons', lecon.id, 'lessons');
    await fs.writeFile(path.join(dir, '0002-volcans.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify(quizBanque)}</script>`);
    await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corpsBanque('0002-volcans.html'), le(BANQUE_DATE));
    lecons.push(lecon);
  }
  await attendrePropositions(slug);
  await fs.rm(path.join(dossier, 'lancements-propositions'), { force: true });
  for (const l of lecons) await fs.rm(path.join(dossier, `demarre-${l.id}`), { force: true });
  return { slug, lecons };
};
const aucunClaudeLance = async (lecons) => {
  assert.equal(await existe(path.join(dossier, 'lancements-propositions')), false);
  for (const l of lecons) assert.equal(await demarre(l), false);
};

test('Révisions du jour : les Questions dues de toutes les Leçons, mélangées entre Leçons, sans lancer le prof', async () => {
  const { slug, lecons } = await eleveRevisions('Revis-Due');
  const url = `/api/eleves/${slug}/revisions`;
  // Le jour du quiz : rien n'est dû.
  const avant = await appel(url, 'GET', undefined, le(BANQUE_DATE));
  assert.equal(avant.status, 200);
  assert.deepEqual(avant.data, { dues: 0, questions: [], controles: [] });
  // Le lendemain : les quatre Questions, deux par Leçon, jamais deux de suite de la même Leçon.
  const { data } = await appel(url, 'GET', undefined, le(LENDEMAIN));
  assert.equal(data.dues, 4);
  assert.equal(data.questions.length, 4);
  assert.deepEqual(new Set(data.questions.map((q) => q.lecon)), new Set(lecons.map((l) => l.id)));
  for (let i = 1; i < data.questions.length; i++) assert.notEqual(data.questions[i].lecon, data.questions[i - 1].lecon);
  // Tout ce qu'il faut pour l'afficher avec le rendu du Kit, et ouvrir la Page de leçon d'origine.
  const q1 = data.questions.find((q) => q.id === 'q1');
  assert.equal(q1.page, '0002-volcans.html');
  assert.equal(q1.titreLecon, 'Les volcans');
  assert.equal(q1.enonce, 'Où sort la lave ?');
  assert.deepEqual(q1.reponses, ['Par le cratère', 'Par les racines']);
  assert.equal(q1.explication, 'Le cratère.');
  // Dû le jour même, dès le matin : la date compte, pas l'heure.
  assert.equal((await appel(url, 'GET', undefined, le('2026-11-03T11:00:00.000Z'))).data.dues, 4);
  await aucunClaudeLance(lecons);
});

test('Révisions du jour : une série de 10 Questions au plus, les plus en retard d\'abord', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Revis-Serie', 1);
  // Douze Questions de plus, répondues justes et sûres trois jours avant les deux premières : plus en retard.
  const questions = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, type: 'qcm', enonce: `Question ${i} ?`, reponses: ['oui', 'non'], bonne: 0, explication: '' }));
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'lessons', '0003-serie.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify({ objectifs: [1], questions })}</script>`);
  const corps = { score: 100, page: '0003-serie.html', objectifs: [1], questions: questions.map((q) => ({ id: q.id, enonce: q.enonce, choisie: 'oui', bonne: 'oui', juste: true, bonus: false, objectifs: [1], sur: true })) };
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corps, le('2026-10-30T12:00:00.000Z'))).status, 201);

  const { data } = await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN));
  assert.equal(data.dues, 14);
  assert.equal(data.questions.length, 10);
  assert.ok(data.questions.every((q) => q.page === '0003-serie.html'));
});

// Rejouer les questions (Révision de la Leçon, menu ⋯ de la carte) : seulement ses Questions qui peuvent faire avancer une station aujourd'hui.
test('Révision de la Leçon : ses Questions prêtes seulement, pas celles des autres Leçons, ni celles répondues aujourd\'hui, ni d\'une Leçon rangée', async () => {
  const { slug, lecons: [a, b] } = await eleveRevisions('Revis-Lecon');
  const url = `/api/eleves/${slug}/revisions`;
  // Le jour du quiz : rien n'avance avant demain ; un Objectif n'est pas encore atteint, la Leçon dit de réussir un quiz.
  assert.deepEqual((await appel(`${url}?lecon=${a.id}`, 'GET', undefined, le(BANQUE_DATE))).data.questions, []);
  assert.deepEqual((await appel(`/api/eleves/${slug}/lecons/${a.id}`, 'GET', undefined, le(BANQUE_DATE))).data.versAcquis, { etape: 'quiz', restantes: 3, pretes: 0 });
  // Le lendemain : les deux Questions de A, aucune de B.
  const { data } = await appel(`${url}?lecon=${a.id}`, 'GET', undefined, le(LENDEMAIN));
  assert.deepEqual(data.questions.map((q) => q.lecon), [a.id, a.id]);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${a.id}`, 'GET', undefined, le(LENDEMAIN))).data.versAcquis.pretes, 2);
  // Une réponse donnée : cette Question attend demain, l'autre reste prête ; B n'a pas bougé.
  await appel(url, 'POST', { lecon: a.id, page: '0002-volcans.html', id: 'q1', choisie: 0, sur: true }, le(LENDEMAIN));
  assert.deepEqual((await appel(`${url}?lecon=${a.id}`, 'GET', undefined, le(LENDEMAIN))).data.questions.map((q) => q.id), ['q2']);
  assert.equal((await appel(`${url}?lecon=${b.id}`, 'GET', undefined, le(LENDEMAIN))).data.questions.length, 2);
  // Une Leçon rangée (#203) n'est pas servie, même demandée par son adresse.
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${b.id}/archivage`, 'POST', undefined, le(LENDEMAIN))).status, 200);
  assert.deepEqual((await appel(`${url}?lecon=${b.id}`, 'GET', undefined, le(LENDEMAIN))).data.questions, []);
});

test('Révisions du jour : une réponse est corrigée par le serveur et journalisée ; ratée, la Question revient bientôt, sue, elle s\'éloigne', async () => {
  const { slug, lecons } = await eleveRevisions('Revis-Reponse', 1);
  const [lecon] = lecons;
  const url = `/api/eleves/${slug}/revisions`;
  const repondre = (corps, date = LENDEMAIN) => appel(url, 'POST', { lecon: lecon.id, page: '0002-volcans.html', ...corps }, le(date));

  // q1 : bonne réponse (index 0 avant mélange), sûr. Le `juste` envoyé par le client est ignoré.
  const sue = await repondre({ id: 'q1', choisie: 0, sur: true, juste: false });
  assert.equal(sue.status, 200);
  assert.equal(sue.data.juste, true);
  assert.equal(sue.data.bonne, 'Par le cratère');
  assert.equal(sue.data.explication, 'Le cratère.');
  // q2 : mauvaise réponse, pourtant annoncée juste par le client.
  const ratee = await repondre({ id: 'q2', choisie: 0, sur: true, juste: true });
  assert.equal(ratee.data.juste, false);
  assert.equal(ratee.data.bonne, 'De la roche fondue');

  // Journal : origine « revision », date du serveur, Confiance.
  const { questions } = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(LENDEMAIN))).data;
  const [q1, q2] = questions;
  assert.deepEqual(q1.journal.at(-1), { date: LENDEMAIN, juste: true, sur: true, origine: 'revision' });
  assert.deepEqual(q2.journal.at(-1), { date: LENDEMAIN, juste: false, sur: true, choisie: 'De la glace', origine: 'revision' });
  // Ratée : de nouveau due le lendemain. Sue : plusieurs jours plus tard.
  assert.equal(q2.prochaineRevision, '2026-11-04T12:00:00.000Z');
  assert.ok(Date.parse(q1.prochaineRevision) >= Date.parse('2026-11-06T12:00:00.000Z'), q1.prochaineRevision);
  assert.deepEqual((await appel(url, 'GET', undefined, le(LENDEMAIN))).data, { dues: 0, questions: [], controles: [] });
  assert.deepEqual((await appel(url, 'GET', undefined, le('2026-11-04T12:00:00.000Z'))).data.questions.map((q) => q.id), ['q2']);

  // « Je ne sais pas » : faux, sans Confiance, comme dans le Kit.
  const jnsp = await repondre({ id: 'q2', choisie: 'je-ne-sais-pas', sur: true }, '2026-11-04T12:00:00.000Z');
  assert.equal(jnsp.data.juste, false);
  const relu = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`)).data.questions[1];
  assert.deepEqual(relu.journal.at(-1), { date: '2026-11-04T12:00:00.000Z', juste: false, jeNeSaisPas: true, origine: 'revision' });
  await aucunClaudeLance(lecons);
});

test('Révisions du jour : après les Questions dues, « continuer » propose celles qui ne le sont pas encore, sauf celles déjà répondues aujourd\'hui', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Revis-Suite', 1);
  const url = `/api/eleves/${slug}/revisions`;
  await appel(url, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', choisie: 0, sur: true }, le(LENDEMAIN));
  // q2 reste due : « continuer » ne la sert pas (elle est dans la série du jour), ni q1, répondue aujourd'hui.
  assert.deepEqual((await appel(`${url}?suite=1`, 'GET', undefined, le(LENDEMAIN))).data, { dues: 1, questions: [], controles: [] });
  // Le surlendemain, q2 répondue la veille et revue aujourd'hui : q1, pas encore due, peut être revue en plus.
  await appel(url, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q2', choisie: 1, sur: true }, le('2026-11-04T09:00:00.000Z'));
  const suite = (await appel(`${url}?suite=1`, 'GET', undefined, le('2026-11-04T12:00:00.000Z'))).data;
  assert.equal(suite.dues, 0);
  assert.deepEqual(suite.questions.map((q) => q.id), ['q1']);
});

test('Révisions du jour : réponse refusée pour une Question inconnue (404) ou un choix invalide (400), sans rien journaliser', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Revis-Refus', 1);
  const url = `/api/eleves/${slug}/revisions`;
  const repondre = (corps) => appel(url, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', choisie: 0, ...corps });
  for (const corps of [{ id: 'inconnue' }, { page: '0009-autre.html' }, { lecon: '2026-01-01-inconnue' }]) assert.equal((await repondre(corps)).status, 404, JSON.stringify(corps));
  for (const corps of [{ choisie: 2 }, { choisie: -1 }, { choisie: '0' }, { choisie: null }, { lecon: '../x' }]) assert.equal((await repondre(corps)).status, 400, JSON.stringify(corps));
  const { questions } = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`)).data;
  assert.deepEqual(questions.map((q) => q.journal.length), [1, 1]);
});

test('Révisions du jour : réponses de révision et score de quiz simultanés, aucune réponse perdue', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Revis-Ensemble', 1);
  // Un quiz de page qui se termine pendant des réponses de révision (deux onglets) : trois réponses par Question.
  const revision = (i) => appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: i % 2 ? 'q1' : 'q2', choisie: 1 });
  const envois = [revision(0), revision(1), revision(2), appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corpsBanque('0002-volcans.html')), revision(3), revision(4), revision(5)];
  const reponses = await Promise.all(envois);
  assert.ok(reponses.every((r) => r.status < 300), JSON.stringify(reponses.map((r) => [r.status, r.data?.erreur])));
  const { questions } = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`)).data;
  // Réponse du premier quiz, du quiz simultané, et trois de révision.
  assert.deepEqual(questions.map((q) => q.journal.length), [5, 5]);
});

// Date de contrôle (#68) : une Leçon de révision de l'Élève `slug`, avec le quiz de `quizBanque` répondu à BANQUE_DATE.
const PDF = Buffer.from('%PDF-1.4 faux').toString('base64');
const leconControle = async (slug, dateControle) => {
  const lecon = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { fichiers: [{ nom: 'lecon.pdf', data: PDF }], dateControle })).data;
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'lessons', '0002-volcans.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify(quizBanque)}</script>`);
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corpsBanque('0002-volcans.html'), le(BANQUE_DATE));
  await fs.rm(path.join(dossier, `demarre-${lecon.id}`), { force: true });
  return lecon;
};
// Minuit local du jour J de novembre 2026, en ISO : le planificateur compte en jours de l'Élève (heure du serveur).
const minuitNovembre = (jour) => new Date(2026, 10, jour).toISOString();

test('Date de contrôle : gardée et exposée par la Leçon de révision, sans consigne d\'espacement au prof', async () => {
  const { slug } = await eleveRevisions('Controle-Date', 0);
  const lecon = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { fichiers: [{ nom: 'lecon.pdf', data: PDF }], dateControle: '2026-11-20' })).data;
  assert.equal(lecon.dateControle, '2026-11-20');
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${lecon.id}`)).data.dateControle, '2026-11-20');
  assert.equal((await appel(`/api/eleves/${slug}/lecons`)).data.find((l) => l.id === lecon.id).dateControle, '2026-11-20');
  // Compte à rebours de l'accueil : jours locaux restants avant le contrôle, à la date de la lecture.
  const le18 = { 'X-Cartable-Maintenant': new Date(2026, 10, 18, 23, 30).toISOString() };
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'GET', undefined, le18)).data.find((l) => l.id === lecon.id).joursAvantControle, 2);
  const prompt = await argsDe(lecon);
  assert.match(prompt, /Mission à écrire dans MISSION\.md : « réviser ce document pour ton contrôle du 2026-11-20 »/);
  assert.match(prompt, /Qu'est-ce qui te semble le plus dur/);
  assert.doesNotMatch(prompt, /révision espacée/);
  // Sans date, ou illisible : null.
  const sans = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { fichiers: [{ nom: 'lecon.pdf', data: PDF }], dateControle: 'bientôt' })).data;
  assert.equal(sans.dateControle, null);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${sans.id}`)).data.dateControle, null);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${sans.id}`)).data.joursAvantControle, null);
  const sansPrompt = await argsDe(sans);
  assert.match(sansPrompt, /Mission à écrire dans MISSION\.md : « réviser ce document »/);
  assert.doesNotMatch(sansPrompt, /pour ton contrôle/);
  // Une date impossible (mois 13, 30 février) n'est pas gardée non plus.
  for (const impossible of ['2026-13-45', '2027-02-30']) {
    const lecon = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { fichiers: [{ nom: 'lecon.pdf', data: PDF }], dateControle: impossible })).data;
    assert.equal(lecon.dateControle, null, impossible);
  }
  const libre = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les volcans' })).data;
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${libre.id}`)).data.dateControle, null);
});

test('Date de contrôle : les Questions de la Leçon passent en premier dans les Révisions du jour', async () => {
  const { slug, lecons: [libre] } = await eleveRevisions('Controle-Priorite', 1);
  const controle = await leconControle(slug, '2026-11-20');
  const { data } = await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN));
  assert.equal(data.dues, 4);
  assert.deepEqual(data.questions.map((q) => q.lecon), [controle.id, controle.id, libre.id, libre.id]);
  // Le contrôle passé, plus de priorité : de nouveau mélangées entre Leçons.
  const apres = (await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le('2026-11-21T12:00:00.000Z'))).data.questions;
  for (let i = 1; i < apres.length; i++) assert.notEqual(apres[i].lecon, apres[i - 1].lecon);
});

test('Date de contrôle : une révision qui tomberait après la date est avancée à la veille, puis le planificateur reprend son cours', async () => {
  const { slug } = await eleveRevisions('Controle-Avance', 0);
  const lecon = await leconControle(slug, '2026-11-06');
  // q1 sue et sûre le 3 : sans contrôle, revue le 6 ou plus tard ; avec un contrôle le 6, la veille.
  const reponse = await appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', choisie: 0, sur: true }, le(LENDEMAIN));
  assert.equal(reponse.data.prochaineRevision, minuitNovembre(5));
  const lue = async (date) => (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(date))).data.questions.find((q) => q.id === 'q1');
  assert.equal((await lue('2026-11-04T12:00:00.000Z')).prochaineRevision, minuitNovembre(5));
  const dues = async (date) => (await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(date))).data.questions.map((q) => q.id);
  assert.ok((await dues('2026-11-05T12:00:00.000Z')).includes('q1'));
  // Après le contrôle : la date normale, plus tard que la veille.
  assert.ok(Date.parse((await lue('2026-11-07T12:00:00.000Z')).prochaineRevision) >= Date.parse('2026-11-06T12:00:00.000Z'));
});

// Maîtrise et Retenu appuyés sur la mémoire des Questions (#67).
test('Maîtrise : une Leçon avec Questions suit leur probabilité de se souvenir ; Retenu suit leur stabilité', async () => {
  const lecon = await leconBanque();
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  // Deux quiz réussis couvrant l'Objectif 1, à un jour d'écart.
  await appel(`${url}/scores`, 'POST', { score: 100, page: '0001-volcans.html', objectifs: [1] }, { 'X-Cartable-Maintenant': '2026-10-01T10:00:00.000Z' });
  await appel(`${url}/scores`, 'POST', { score: 100, page: '0001-volcans.html', objectifs: [1] }, { 'X-Cartable-Maintenant': '2026-10-02T10:00:00.000Z' });
  const question = (id, journal) => ({ id, page: '0002-volcans.html', contenu: { enonce: `${id} ?`, reponses: ['a', 'b'], bonne: 0, explication: '', objectifs: [1] }, journal });
  const ecrire = (banque) => fs.writeFile(path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'questions.json'), JSON.stringify(banque));
  const lire = async (maintenant) => (await appel(url, 'GET', undefined, { 'X-Cartable-Maintenant': maintenant })).data;

  // Une Question répondue juste une seule fois : stabilité 2,3065 jours (FSRS-6), donc 90 % au bout de 2,3065 jours.
  await ecrire({ '0002-volcans.html#q1': question('q1', [{ date: '2026-10-02T10:00:00.000Z', juste: true, origine: 'quiz' }]) });
  const t = Date.parse('2026-10-02T10:00:00.000Z');
  assert.deepEqual((await lire(new Date(t + 2.3065 * JOUR_MS).toISOString())).maitrise, { pourcentage: 90, palier: 'bien en tête' });
  assert.deepEqual((await lire(new Date(t + 30 * JOUR_MS).toISOString())).maitrise, { pourcentage: 67, palier: 'à consolider' });
  // Stabilité de quelques jours seulement : pas Retenu, même avec deux quiz réussis espacés.
  assert.equal((await lire('2026-10-03T10:00:00.000Z')).objectifs[0].retenu, false);

  // Répondue juste deux jours de suite : stabilité d'environ 6 jours, Retenu.
  await ecrire({ '0002-volcans.html#q1': question('q1', [
    { date: '2026-10-01T10:00:00.000Z', juste: true, origine: 'quiz' }, { date: '2026-10-02T10:00:00.000Z', juste: true, origine: 'quiz' },
  ]) });
  const lue = await lire('2026-10-03T10:00:00.000Z');
  assert.equal(lue.objectifs[0].retenu, true);
  assert.equal(lue.objectifs[1].retenu, false);
  // La liste des Leçons montre la même Maîtrise, à la même date.
  const resume = (await appel('/api/eleves/zoe-test/lecons', 'GET', undefined, { 'X-Cartable-Maintenant': '2026-10-03T10:00:00.000Z' })).data.find((l) => l.id === lecon.id);
  assert.deepEqual(resume.maitrise, lue.maitrise);
});

// « Acquis » (#88) : tous les Objectifs Retenus et une Maîtrise d'au moins 80 %, lu par tous depuis la Leçon.
// Banque où chaque Objectif (1 à 3) est couvert par une Question répondue juste aux `dates` données.
const banqueParObjectif = (dates) => Object.fromEntries([1, 2, 3].map((n) => [`0002-volcans.html#q${n}`, {
  id: `q${n}`, page: '0002-volcans.html',
  contenu: { enonce: `Question ${n} ?`, reponses: ['a', 'b'], bonne: 0, explication: '', objectifs: [n] },
  journal: dates.map((date) => ({ date, juste: true, origine: 'quiz' })),
}]));
// Élève neuf avec une Leçon à trois Objectifs, tous atteints par des quiz réussis aux `dates`, et leur Banque de Questions.
const leconAcquise = async (pseudo, dates, corps = { sujet: 'les volcans' }) => {
  const slug = slugify(pseudo);
  await appel('/api/eleves', 'POST', { pseudo, age: 11, niveau: 'Primaire 6' });
  const lecon = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', corps)).data);
  const url = `/api/eleves/${slug}/lecons/${lecon.id}`;
  for (const date of dates) await appel(`${url}/scores`, 'POST', { score: 100, page: '0001-volcans.html', objectifs: [1, 2, 3] }, le(date));
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'questions.json'), JSON.stringify(banqueParObjectif(dates)));
  await attendrePropositions(slug);
  await fs.rm(path.join(eleves, slug, 'cartes.json'), { force: true }); // l'historique date d'avant les cartes : jamais calculées
  return { slug, lecon, url };
};

test('Maîtrise : acquis quand tous les Objectifs sont Retenus et la Maîtrise d\'au moins 80 %, puis redescend sans révision', async () => {
  const { slug, lecon, url } = await leconAcquise('Acquis-Test', ['2026-10-01T10:00:00.000Z', '2026-10-02T10:00:00.000Z']);
  const lue = (await appel(url, 'GET', undefined, le('2026-10-03T10:00:00.000Z'))).data;
  assert.deepEqual(lue.objectifs.map((o) => o.retenu), [true, true, true]);
  assert.equal(lue.maitrise.palier, 'acquis');
  assert.ok(lue.maitrise.pourcentage >= 80);
  const resume = (await appel(`/api/eleves/${slug}/lecons`, 'GET', undefined, le('2026-10-03T10:00:00.000Z'))).data.find((l) => l.id === lecon.id);
  assert.deepEqual(resume.maitrise, lue.maitrise);

  // Des mois plus tard, sans révision : toujours Retenus, mais la Maîtrise a baissé, plus « acquis ».
  const oubliee = (await appel(url, 'GET', undefined, le('2027-03-01T10:00:00.000Z'))).data;
  assert.deepEqual(oubliee.objectifs.map((o) => o.retenu), [true, true, true]);
  assert.ok(oubliee.maitrise.pourcentage < 80);
  assert.notEqual(oubliee.maitrise.palier, 'acquis');
});

test('Maîtrise : des quiz tous réussis le jour même (Objectifs atteints, pas Retenus) donnent au mieux « bien en tête »', async () => {
  const { url } = await leconAcquise('Acquis-Jour-Meme', ['2026-10-01T09:00:00.000Z', '2026-10-01T18:00:00.000Z']);
  const lue = (await appel(url, 'GET', undefined, le('2026-10-01T19:00:00.000Z'))).data;
  assert.deepEqual(lue.objectifs.map((o) => [o.atteint, o.retenu]), [[true, false], [true, false], [true, false]]);
  assert.ok(lue.maitrise.pourcentage >= 80);
  assert.equal(lue.maitrise.palier, 'bien en tête');
});

test('Maîtrise : une Leçon sans Objectifs plafonne à « bien en tête »', async () => {
  await appel('/api/eleves', 'POST', { pseudo: 'Sans-Objectifs', age: 11, niveau: 'Primaire 6' });
  const lecon = (await appel('/api/eleves/sans-objectifs/lecons', 'POST', { sujet: 'les comètes' })).data;
  const url = `/api/eleves/sans-objectifs/lecons/${lecon.id}`;
  await appel(`${url}/scores`, 'POST', { score: 100, page: '0001-cometes.html' }, le('2026-10-01T10:00:00.000Z'));
  await attendrePropositions('sans-objectifs');
  const lue = (await appel(url, 'GET', undefined, le('2026-10-01T10:00:00.000Z'))).data;
  assert.deepEqual(lue.objectifs, []);
  assert.deepEqual(lue.maitrise, { pourcentage: 100, palier: 'bien en tête' });
});

test('Maîtrise : « acquis » porté par le préambule de relais et le résumé des Leçons transmis au prof', async () => {
  // Horloge réelle : le tour du prof lit la Leçon à l'heure du serveur.
  const avant = (jours) => new Date(Date.now() - jours * JOUR_MS).toISOString();
  const { slug, lecon, url } = await leconAcquise('Acquis-Prof', [avant(2), avant(1)]);
  assert.equal((await appel(url)).data.maitrise.palier, 'acquis');
  // Le faux `claude` réécrit lesson.json à chaque tour : il y garde les trois Objectifs.
  assert.equal((await avecFichier('objectifs', () => appel(`${url}/messages`, 'POST', { texte: 'Page suivante' }))).status, 200);
  const prompt = await argsDe(lecon);
  assert.match(prompt, /Passage de relais/);
  assert.match(prompt, /Maîtrise : \d+ %, acquis\./);
  await attendrePropositions(slug);
  assert.match(await fs.readFile(path.join(dossier, 'args-propositions'), 'utf8'), /\) : Maîtrise \d+ %, acquis/);
});

test('Difficulté visée : le préambule de relais porte la réussite récente et la consigne de la page suivante', async () => {
  const avant = (jours) => new Date(Date.now() - jours * JOUR_MS).toISOString();
  const { slug, lecon, url } = await leconAcquise('Difficulte-Visee', [avant(2), avant(1)]);
  assert.equal((await avecFichier('objectifs', () => appel(`${url}/messages`, 'POST', { texte: 'Page suivante' }))).status, 200);
  const prompt = await argsDe(lecon);
  assert.match(prompt, /Passage de relais/);
  assert.match(prompt, /Réussite récente : 100 % en moyenne sur les 2 derniers quiz de cette Leçon.*plus difficile/);
  await attendrePropositions(slug);
});

test('Vue parent : un contrôle à venir porte « acquis » comme la lecture de sa Leçon de révision', async () => {
  const dates = ['2026-10-01T10:00:00.000Z', '2026-10-02T10:00:00.000Z'];
  const { slug, lecon, url } = await leconAcquise('Acquis-Parent', dates, { fichiers: [{ nom: 'lecon.pdf', data: PDF }], dateControle: '2026-10-20' });
  assert.equal(lecon.mode, 'revision');
  const lue = (await appel(url, 'GET', undefined, le('2026-10-03T10:00:00.000Z'))).data;
  assert.equal(lue.maitrise.palier, 'acquis');
  const { data } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-10-03T10:00:00.000Z'));
  assert.deepEqual(data.controles.map((c) => [c.lecon, c.maitrise]), [[lecon.id, lue.maitrise]]);
});

// Consignes du prof (spec #47) : au début d'une nouvelle page, le préambule cite les Questions les plus fragiles.
const banqueFragile = () => {
  const question = (id, enonce, journal) => [`0002-volcans.html#${id}`, { id, page: '0002-volcans.html', contenu: { enonce, reponses: ['a', 'b'], bonne: 0, explication: '', objectifs: [1] }, journal }];
  const le = (jour, juste, autres = {}) => ({ date: `2026-10-0${jour}T10:00:00.000Z`, juste, origine: 'quiz', ...autres });
  return Object.fromEntries([
    question('solide', 'Question bien sue ?', [le(1, true), le(3, true), le(7, true)]),
    question('ratee', 'Question ratée ?', [le(7, false)]),
    question('hesitante', 'Question hésitante ?', [le(7, true, { sur: false })]),
    question('sue', 'Question sue une fois ?', [le(7, true)]),
  ]);
};
const fragilesDans = (prompt) => ['Question bien sue', 'Question ratée', 'Question hésitante', 'Question sue une fois'].filter((e) => prompt.includes(`« ${e} ? »`));

test('Consignes du prof : le préambule de relais cite les trois Questions les plus fragiles, de la plus fragile à la moins fragile', async () => {
  const lecon = await leconBanque();
  await fs.writeFile(path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'questions.json'), JSON.stringify(banqueFragile()));
  assert.equal((await message(lecon, 'Page suivante')).status, 200);
  const prompt = await argsDe(lecon);
  assert.match(prompt, /Passage de relais/);
  assert.match(prompt, /Questions les plus fragiles/);
  assert.deepEqual(fragilesDans(prompt), ['Question ratée', 'Question hésitante', 'Question sue une fois']);
  assert.ok(prompt.indexOf('Question ratée') < prompt.indexOf('Question hésitante') && prompt.indexOf('Question hésitante') < prompt.indexOf('Question sue une fois'));
  assert.match(prompt, /« Question ratée \? » \(0002-volcans\.html\)/);
});

test('Consignes du prof : le préambule d\'une session reprise cite aussi les Questions les plus fragiles ; rien sans Questions', async () => {
  const lecon = await leconBanque();
  const dir = path.join(eleves, 'zoe-test', 'lecons', lecon.id);
  // Pas encore de page : la session est reprise, avec le préambule court.
  await fs.rm(path.join(dir, 'lessons'), { recursive: true });
  await fs.writeFile(path.join(dir, 'questions.json'), JSON.stringify(banqueFragile()));
  assert.equal((await message(lecon, 'On continue')).status, 200);
  const prompt = await argsDe(lecon);
  assert.doesNotMatch(prompt, /Passage de relais/);
  assert.deepEqual(fragilesDans(prompt), ['Question ratée', 'Question hésitante', 'Question sue une fois']);

  const sans = await leconBanque();
  assert.equal((await message(sans, 'Page suivante')).status, 200);
  assert.doesNotMatch(await argsDe(sans), /Questions les plus fragiles/);
});

// Variantes des Questions (#69), écrites en arrière-plan par le faux `claude` (voir faux-variantes.mjs).
const nbLancementsVariantes = async () => (await fs.readFile(path.join(dossier, 'lancements-variantes'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).length;
const pause = (ms = 200) => new Promise((r) => setTimeout(r, ms));
// Élève neuf avec `nombre` Leçons dont la page 0002-volcans.html porte `quizBanque` ; Propositions attendues et traces
// de lancement des Variantes effacées.
const eleveVariantes = async (pseudo, nombre = 1) => {
  const slug = slugify(pseudo);
  await appel('/api/eleves', 'POST', { pseudo, age: 11, niveau: 'Primaire 6' });
  const lecons = [];
  for (let i = 0; i < nombre; i++) {
    const lecon = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: `sujet ${i}` })).data);
    await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'lessons', '0002-volcans.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify(quizBanque)}</script>`);
    lecons.push(lecon);
  }
  await attendrePropositions(slug);
  await fs.rm(path.join(dossier, 'lancements-variantes'), { force: true });
  const quiz = (lecon, date = BANQUE_DATE) => appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corpsBanque('0002-volcans.html'), le(date));
  const lire = async (lecon) => (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(BANQUE_DATE))).data.questions;
  const avecVariantes = (lecon) => sonderJusqua(() => lire(lecon), (qs) => qs.length && qs.every((q) => q.variantes?.length), 'Variantes jamais rattachées');
  // Plus aucun tour de Variantes en cours : le dossier de travail est vidé à la fin de chaque tour.
  const finDuTour = (lecon) => sonderJusqua(() => existe(path.join(eleves, slug, 'lecons', lecon.id, 'variantes', 'questions-a-varier.json')), (e) => !e, 'Tour de Variantes jamais fini');
  return { slug, lecons, quiz, lire, avecVariantes, finDuTour };
};

test('Variantes : demandées en arrière-plan quand une Question atteint deux réponses, au Modèle le moins cher, puis rattachées', async () => {
  const { lecons: [lecon], quiz, lire, avecVariantes } = await eleveVariantes('Var-Lance');
  // Une seule réponse par Question : pas de Variantes.
  assert.equal((await quiz(lecon)).status, 201);
  await pause();
  assert.equal(await nbLancementsVariantes(), 0);

  // Deuxième réponse : un tour en arrière-plan, que l'Élève n'attend pas.
  await avecFichier('variantes-attendre', async () => {
    assert.equal((await quiz(lecon)).status, 201);
    await sonderJusqua(nbLancementsVariantes, (n) => n === 1, 'Variantes jamais demandées');
    assert.ok((await lire(lecon)).every((q) => !q.variantes?.length));
  });
  const questions = await avecVariantes(lecon);
  const args = await fs.readFile(path.join(dossier, 'args-variantes'), 'utf8');
  assert.match(args, /--model\nopus\n/);
  assert.match(args, /--effort\nlow\n/);
  assert.doesNotMatch(args, /--add-dir/);
  // Deux variantes valides par Question, les mal formées écartées ; Objectifs de la Question d'origine.
  const q1 = questions.find((q) => q.id === 'q1');
  assert.deepEqual(q1.variantes, [
    { enonce: 'Où sort la lave ? (variante 1)', reponses: ['Par les racines', 'Par le cratère'], bonne: 1, explication: 'Le cratère.', objectifs: [1] },
    { enonce: 'Où sort la lave ? (variante 2)', reponses: ['Par les racines', 'Par le cratère'], bonne: 1, explication: 'Le cratère.', objectifs: [1] },
  ]);
  // Coût du tour gardé avec son type de tâche.
  assert.equal((await appel('/api/eleves/var-lance/couts')).data.parTache.variantes.tours, 1);
  // Un nouveau quiz garde les Variantes et n'en redemande pas.
  await quiz(lecon);
  await pause();
  assert.equal(await nbLancementsVariantes(), 1);
  assert.equal((await lire(lecon)).find((q) => q.id === 'q1').variantes.length, 2);
});

test('Variantes : un seul tour à la fois par Élève, les Questions d\'une autre Leçon sont variées après', async () => {
  const { lecons: [a, b], quiz, avecVariantes } = await eleveVariantes('Var-Seul', 2);
  await quiz(a);
  await quiz(b);
  await avecFichier('variantes-attendre', async () => {
    await quiz(a);
    await sonderJusqua(nbLancementsVariantes, (n) => n === 1, 'Variantes jamais demandées');
    // Pendant le tour de la Leçon a, b atteint deux réponses : pas de second tour simultané.
    assert.equal((await quiz(b)).status, 201);
    await pause();
    assert.equal(await nbLancementsVariantes(), 1);
  });
  await avecVariantes(a);
  await avecVariantes(b);
  assert.equal(await nbLancementsVariantes(), 2);
});

test('Variantes : un tour raté ou sans variante valide ne rattache rien, et n\'est retenté qu\'une fois', async () => {
  const { lecons: [lecon], quiz, lire, finDuTour } = await eleveVariantes('Var-Echec');
  await quiz(lecon);
  await avecFichier('variantes-echouer', async () => {
    await quiz(lecon);
    await sonderJusqua(nbLancementsVariantes, (n) => n === 1, 'Variantes jamais demandées');
    await finDuTour(lecon);
  });
  assert.ok((await lire(lecon)).every((q) => !q.variantes?.length));
  // Réponse suivante : un second essai, qui n'écrit que des variantes mal formées.
  await avecFichier('variantes-mal-formees', async () => {
    await quiz(lecon);
    await sonderJusqua(nbLancementsVariantes, (n) => n === 2, 'Variantes jamais redemandées');
    await finDuTour(lecon);
  });
  assert.ok((await lire(lecon)).every((q) => !q.variantes?.length));
  // Plus d'essai ensuite : la Question reste sans Variantes.
  await quiz(lecon);
  await pause();
  assert.equal(await nbLancementsVariantes(), 2);
});

test('Variantes : une Révision du jour sert la Question ou une variante ; la réponse met à jour la Question d\'origine', async () => {
  const { slug, lecons: [lecon], quiz, avecVariantes } = await eleveVariantes('Var-Revision');
  await quiz(lecon);
  await quiz(lecon);
  await avecVariantes(lecon);
  const url = `/api/eleves/${slug}/revisions`;
  // Tirage au hasard : sur 30 séries, la Question d'origine et ses deux variantes sont servies.
  const servies = new Set();
  for (let i = 0; i < 30; i++) {
    const { data } = await appel(url, 'GET', undefined, le(LENDEMAIN));
    const q1 = data.questions.find((q) => q.id === 'q1');
    servies.add(q1.variante ?? 'origine');
    if (q1.variante !== undefined) {
      assert.equal(q1.enonce, `Où sort la lave ? (variante ${q1.variante + 1})`);
      assert.deepEqual(q1.reponses, ['Par les racines', 'Par le cratère']);
    } else assert.equal(q1.enonce, 'Où sort la lave ?');
  }
  assert.deepEqual(servies, new Set(['origine', 0, 1]));
  assert.equal((await appel(url, 'GET', undefined, le(LENDEMAIN))).data.dues, 2);

  // Réponse à la variante 1 : corrigée avec sa propre bonne réponse, journalisée sur la Question d'origine.
  const repondre = (corps) => appel(url, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', ...corps }, le(LENDEMAIN));
  assert.equal((await repondre({ choisie: 0, variante: 1 })).data.juste, false);
  assert.equal((await repondre({ choisie: 9, variante: 1 })).status, 400);
  assert.equal((await repondre({ choisie: 1, variante: 5 })).status, 400);
  const juste = await repondre({ choisie: 1, variante: 1, sur: true });
  assert.equal(juste.status, 200);
  assert.equal(juste.data.juste, true);
  assert.equal(juste.data.bonne, 'Par le cratère');
  const q1 = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(LENDEMAIN))).data.questions.find((q) => q.id === 'q1');
  assert.deepEqual(q1.journal.slice(-2), [
    { date: LENDEMAIN, juste: false, origine: 'revision', variante: 1 },
    { date: LENDEMAIN, juste: true, sur: true, origine: 'revision', variante: 1 },
  ]);
  // Même état de mémoire : la Question (et donc ses variantes) n'est plus due aujourd'hui.
  assert.equal((await appel(url, 'GET', undefined, le(LENDEMAIN))).data.dues, 1);
});

test('Variantes : leurs raisons sont gardées pour les réponses fausses seulement, une raison mal formée est écartée sans perdre la Variante, et la Révision du jour les sert', async () => {
  const { slug, lecons: [lecon], quiz, avecVariantes } = await eleveVariantes('Var-Raisons');
  await quiz(lecon);
  await avecFichier('variantes-raisons', async () => {
    await quiz(lecon);
    await avecVariantes(lecon);
  });
  const args = await fs.readFile(path.join(dossier, 'args-variantes'), 'utf8');
  assert.match(args, /raison pour chaque réponse fausse[^]*plausibles|plausibles[^]*raison pour chaque réponse fausse/);
  const q1 = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(BANQUE_DATE))).data.questions.find((q) => q.id === 'q1');
  // Variante 1 : réponses inversées, la bonne est la dernière ; sa raison est écartée (null). Variante 2 : raisons mal formées, absentes.
  assert.equal(q1.variantes.length, 2);
  assert.deepEqual(q1.variantes[0].raisons, ['Raison 0', null]);
  assert.equal(Object.hasOwn(q1.variantes[1], 'raisons'), false);
  // La Révision du jour sert la Variante avec ses raisons ; le Kit en tire celle de la réponse fausse choisie.
  let servie = null;
  for (let i = 0; i < 30 && !servie; i++) {
    const { data } = await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN));
    const q = data.questions.find((x) => x.id === 'q1');
    if (q.variante === 0) servie = q;
  }
  assert.ok(servie, 'variante 1 jamais servie');
  assert.deepEqual(servie.raisons, ['Raison 0', null]);
  assert.equal(corriger(lireQuiz({ objectifs: [1], questions: [servie] }).questions[0], 0).raison, 'Raison 0');
});

test('Variantes : une Question réécrite par le prof perd ses Variantes, qui sont redemandées', async () => {
  const { slug, lecons: [lecon], quiz, lire, avecVariantes } = await eleveVariantes('Var-Reecrite');
  await quiz(lecon);
  await quiz(lecon);
  await avecVariantes(lecon);
  const reecrit = { ...quizBanque, questions: quizBanque.questions.map((q) => (q.id === 'q1' ? { ...q, enonce: 'D’où sort la lave ?' } : q)) };
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'lessons', '0002-volcans.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify(reecrit)}</script>`);
  await avecFichier('variantes-attendre', async () => {
    await quiz(lecon);
    const questions = await lire(lecon);
    assert.deepEqual(questions.find((q) => q.id === 'q1').variantes, []);
    assert.equal(questions.find((q) => q.id === 'q2').variantes.length, 2);
    await sonderJusqua(nbLancementsVariantes, (n) => n === 2, 'Variantes jamais redemandées');
  });
  const q1 = (await avecVariantes(lecon)).find((q) => q.id === 'q1');
  assert.equal(q1.variantes[0].enonce, 'D’où sort la lave ? (variante 1)');
});

test('Révisions du jour : une Question avec une image la garde dans la Leçon et dans la révision (US25)', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Revis-Image', 1);
  // Le prof ajoute une image rapatriée (images/ de la Leçon) à q1, une image distante à q2 : l'Élève refait le quiz.
  const quiz = structuredClone(quizBanque);
  quiz.questions[0].image = { src: '../images/cratere.png', alt: 'Le cratère du Stromboli' };
  quiz.questions[1].image = { src: 'https://upload.wikimedia.org/magma.png', alt: 'Du magma' };
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'lessons', '0002-volcans.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify(quiz)}</script>`);
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corpsBanque('0002-volcans.html'), le(BANQUE_DATE));
  const questions = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(BANQUE_DATE))).data.questions;
  assert.deepEqual(questions.find((q) => q.id === 'q1').contenu.image, { src: '../images/cratere.png', alt: 'Le cratère du Stromboli' });
  // Une image qui n'est pas dans la Leçon (non rapatriée) n'est pas gardée : la révision se fait hors ligne.
  assert.equal(questions.find((q) => q.id === 'q2').contenu.image, undefined);
  // En révision, son adresse est celle du fichier de la Leçon servi par l'appli.
  const { data } = await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN));
  assert.deepEqual(data.questions.find((q) => q.id === 'q1').image, { src: `/fichiers/${slug}/${lecon.id}/images/cratere.png`, alt: 'Le cratère du Stromboli' });
  assert.equal(data.questions.find((q) => q.id === 'q2').image, undefined);
  // Ses Variantes gardent son image, comme ses Objectifs : elles testent la même chose.
  const fichier = path.join(eleves, slug, 'lecons', lecon.id, 'questions.json');
  const banque = JSON.parse(await fs.readFile(fichier, 'utf8'));
  banque['0002-volcans.html#q1'].variantes = [{ enonce: 'Par où la lave sort-elle ?', reponses: ['Le cratère', 'Les racines'], bonne: 0, explication: '' }];
  await fs.writeFile(fichier, JSON.stringify(banque));
  const [variante] = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`)).data.questions.find((q) => q.id === 'q1').variantes;
  assert.deepEqual(variante.image, { src: '../images/cratere.png', alt: 'Le cratère du Stromboli' });
});

test('Révisions du jour : une Question qui désigne une figure de sa page en garde une copie sûre, servie dépliée (#126)', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Revis-Figure', 1);
  const quiz = structuredClone(quizBanque);
  quiz.questions[0].figure = 'volcan';
  quiz.questions[1].figure = 'absente';
  const page = path.join(eleves, slug, 'lecons', lecon.id, 'lessons', '0002-volcans.html');
  const figure = '<figure class="kit-figure" id="volcan"><svg viewBox="0 0 10 10" onload="alert(1)"><script>alert(2)</script>'
    + '<path d="M0 10 L5 0 L10 10" stroke="currentColor" fill="none"/></svg><img src="../images/cratere.png" alt="Cratère">'
    + '<img src="https://pirate.example/x.png" alt="distante"><figcaption>Schéma du volcan <span class="kit-credit">Arno</span></figcaption></figure>';
  await fs.writeFile(page, `${figure}<script type="application/json" id="cartable-quiz">${JSON.stringify(quiz)}</script>`);
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corpsBanque('0002-volcans.html'), le(BANQUE_DATE));
  const questions = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(BANQUE_DATE))).data.questions;
  const copie = questions.find((q) => q.id === 'q1').contenu.figure;
  assert.deepEqual(copie.enfants.map((e) => e.balise), ['svg', 'img', 'figcaption']);
  assert.doesNotMatch(JSON.stringify(copie), /alert|script|onload|pirate/);
  // Une figure introuvable dans la page n'est pas gardée : la Question reste, sans figure.
  assert.equal(questions.find((q) => q.id === 'q2').contenu.figure, undefined);
  // La figure de la page change : la copie la suit au quiz suivant, sans être une réécriture de la Question (variantes
  // gardées). Puis la page disparaît : la copie reste, la révision se fait sans la page.
  const fichier = path.join(eleves, slug, 'lecons', lecon.id, 'questions.json');
  const banque = JSON.parse(await fs.readFile(fichier, 'utf8'));
  banque['0002-volcans.html#q1'].variantes = [{ enonce: 'Par où la lave sort-elle ?', reponses: ['Le cratère', 'Les racines'], bonne: 0, explication: '' }];
  await fs.writeFile(fichier, JSON.stringify(banque));
  await fs.writeFile(page, `<figure class="kit-figure" id="volcan"><figcaption>Autre</figcaption></figure><script type="application/json" id="cartable-quiz">${JSON.stringify(quiz)}</script>`);
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corpsBanque('0002-volcans.html'), le(BANQUE_DATE));
  const q1 = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`)).data.questions.find((q) => q.id === 'q1');
  assert.equal(q1.variantes.length, 1);
  assert.deepEqual(q1.variantes[0].figure, q1.contenu.figure);
  await fs.rm(page);
  // En révision, servie avec sa copie, dont les images ont l'adresse du fichier de la Leçon servi par l'appli.
  const { data } = await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN));
  const servie = data.questions.find((q) => q.id === 'q1');
  assert.equal(servie.figure.enfants.find((e) => e.balise === 'figcaption').enfants[0], 'Autre');
  await fs.writeFile(page, `${figure}<script type="application/json" id="cartable-quiz">${JSON.stringify(quiz)}</script>`);
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corpsBanque('0002-volcans.html'), le(BANQUE_DATE));
  const revue = (await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN))).data.questions.find((q) => q.id === 'q1');
  assert.equal(revue.figure.enfants.find((e) => e.balise === 'img').attributs.src, `/fichiers/${slug}/${lecon.id}/images/cratere.png`);
});

test('Révisions du jour : une Question d\'avant le lien `figure` qui renvoie à un visuel retrouve la seule figure de sa page, sinon n\'est plus servie (#127)', async () => {
  const { slug, lecons } = await eleveRevisions('Revis-Raccroche', 2);
  const fig = (legende) => `<figure class="kit-figure"><svg viewBox="0 0 10 10"><path d="M0 0 L10 10"/></svg><figcaption>${legende}</figcaption></figure>`;
  const dir = (l) => path.join(eleves, slug, 'lecons', l.id);
  const lire = async (l) => (await appel(`/api/eleves/${slug}/lecons/${l.id}`, 'GET', undefined, le(LENDEMAIN))).data;
  const avant = await lire(lecons[1]);
  // Les deux Leçons : q1 renvoie au schéma, et a été écrite avant le lien `figure` (sans `lienFigure`). Une figure
  // dans la première page, deux dans la seconde. q2, entrée par le quiz depuis ce lien, n'est pas examinée.
  for (const [i, l] of lecons.entries()) {
    const fichier = path.join(dir(l), 'questions.json');
    const banque = JSON.parse(await fs.readFile(fichier, 'utf8'));
    assert.equal(banque['0002-volcans.html#q1'].lienFigure, true);
    delete banque['0002-volcans.html#q1'].lienFigure;
    banque['0002-volcans.html#q1'].contenu.enonce = 'Regarde le schéma : où sort la lave ?';
    banque['0002-volcans.html#q2'].contenu.enonce = 'Sur la carte, où est le volcan ?';
    await fs.writeFile(fichier, JSON.stringify(banque));
    await fs.writeFile(path.join(dir(l), 'lessons', '0002-volcans.html'), `${fig('Volcan')}${i ? fig('Autre') : ''}<p>Fin</p>`);
  }
  const [une, deux] = [await lire(lecons[0]), await lire(lecons[1])];
  assert.equal(une.questions.find((q) => q.id === 'q1').contenu.figure.enfants.at(-1).enfants[0], 'Volcan');
  // Écartée : sa mémoire et la Maîtrise de la Leçon ne changent pas.
  const ecartee = deux.questions.find((q) => q.id === 'q1');
  assert.equal(ecartee.contenu.figure, undefined);
  const memoire = ({ rappel, prochaineRevision, journal }) => ({ rappel, prochaineRevision, journal });
  assert.deepEqual(memoire(ecartee), memoire(avant.questions.find((q) => q.id === 'q1')));
  assert.deepEqual(deux.maitrise, avant.maitrise);
  const { data } = await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN));
  const servies = data.questions.map((q) => `${q.lecon}/${q.id}`).sort();
  assert.deepEqual(servies, [`${lecons[0].id}/q1`, `${lecons[0].id}/q2`, `${lecons[1].id}/q2`].sort());
  assert.ok(data.questions.find((q) => q.lecon === lecons[0].id && q.id === 'q1').figure);
  // Relancée (une autre lecture), rien ne change : la Banque n'est pas réécrite.
  const fichiers = await Promise.all(lecons.map((l) => fs.readFile(path.join(dir(l), 'questions.json'), 'utf8')));
  await lire(lecons[0]);
  await lire(lecons[1]);
  assert.deepEqual(await Promise.all(lecons.map((l) => fs.readFile(path.join(dir(l), 'questions.json'), 'utf8'))), fichiers);
});

// Formats de rappel actif (spec #48, ticket #70) : texte à trous et remettre dans l'ordre, dans la Banque et les
// Révisions du jour, avec crédit partiel. Le corps envoyé est celui que le Kit lui-même construit.
const quizRappel = {
  objectifs: [1],
  questions: [
    { id: 'q1', type: 'qcm', enonce: 'Où sort la lave ?', reponses: ['Par le cratère', 'Par les racines'], bonne: 0, explication: 'Le cratère.' },
    { id: 't1', type: 'trous', enonce: 'Complète.', texte: 'La lave sort par le [cratère] du [volcan].', intrus: ['nuage'], explication: 'En haut.' },
    { id: 'o1', type: 'ordre', enonce: 'Dans l’ordre ?', elements: ['Le magma monte', 'La lave sort', 'La lave refroidit'], explication: 'Dans cet ordre.' },
  ],
};
const corpsRappel = (page, choix, confiance = {}) => {
  const { type, ...corps } = messageScore(lireQuiz(quizRappel), choix, page, confiance);
  return corps;
};

test('Formats de rappel actif : le score compte le crédit partiel, la Banque garde le contenu de chaque format, et un partiel revient vite', async () => {
  const lecon = await leconBanque();
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  await ecrirePageQuiz(lecon, '0002-rappel.html', quizRappel);
  // q1 juste sûr ; t1 à moitié (un trou sur deux), sûr ; o1 juste sûr.
  const corps = corpsRappel('0002-rappel.html', { q1: 0, t1: [0, 2], o1: [0, 1, 2] }, { q1: true, t1: true, o1: true });
  const r = await appel(`${url}/scores`, 'POST', { ...corps, score: 0 }, le(BANQUE_DATE));
  assert.equal(r.status, 201);
  assert.equal(r.data.scores.at(-1).score, 83); // (1 + 0,5 + 1) / 3, recalculé par le serveur
  // La phrase du Retour s'accorde au % : 2 justes et 1 juste en partie, sans « 2 réponses sur 3 » seul (#255).
  const lue = (await appel(`${url}/retours`, 'POST', { ...corps, score: 0 }, le(BANQUE_DATE))).data;
  assert.match(lue.messages.at(-1).texte, /^[^\n]*: 2 réponses justes sur 3, et 1 juste en partie/);
  const t1Resultat = r.data.scores.at(-1).questions.find((q) => q.id === 't1');
  assert.deepEqual(t1Resultat, {
    id: 't1', type: 'trous', enonce: 'Complète.', choisie: 'La lave sort par le [cratère] du [nuage].', bonne: 'La lave sort par le [cratère] du [volcan].',
    juste: false, points: 0.5, detail: { places: ['cratère', 'nuage'] }, bonus: false, objectifs: [1], sur: true,
  });

  const [, t1, o1] = r.data.questions;
  assert.deepEqual(t1.contenu, { type: 'trous', enonce: 'Complète.', segments: ['La lave sort par le ', ' du ', '.'], trous: ['cratère', 'volcan'], intrus: ['nuage'], explication: 'En haut.', objectifs: [1] });
  assert.deepEqual(o1.contenu, { type: 'ordre', enonce: 'Dans l’ordre ?', elements: ['Le magma monte', 'La lave sort', 'La lave refroidit'], explication: 'Dans cet ordre.', objectifs: [1] });
  // Partiel : pas juste au journal, avec ses points ; noté « difficile » (revu le lendemain), le juste et sûr plus tard.
  assert.deepEqual(t1.journal[0], { date: BANQUE_DATE, juste: false, points: 0.5, sur: true, origine: 'quiz' });
  assert.equal(t1.prochaineRevision, LENDEMAIN);
  assert.ok(Date.parse(o1.prochaineRevision) > Date.parse(LENDEMAIN), o1.prochaineRevision);
});

test('Formats de rappel actif : en Révision du jour, le serveur corrige chaque format lui-même, crédit partiel compris', async () => {
  const slug = slugify('Revis-Rappel');
  await appel('/api/eleves', 'POST', { pseudo: 'Revis-Rappel', age: 11, niveau: 'Primaire 6' });
  const lecon = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'rappel' })).data);
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'lessons', '0002-rappel.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify(quizRappel)}</script>`);
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corpsRappel('0002-rappel.html', { q1: 0, t1: [1, 0], o1: [2, 1, 0] }), le(BANQUE_DATE));
  await attendrePropositions(slug);

  const { data } = await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN));
  const servie = data.questions.find((q) => q.id === 't1');
  assert.equal(servie.type, 'trous');
  assert.deepEqual(servie.trous, ['cratère', 'volcan']);

  const url = `/api/eleves/${slug}/revisions`;
  const repondre = (id, choisie) => appel(url, 'POST', { lecon: lecon.id, page: '0002-rappel.html', id, choisie, sur: true, juste: true }, le(LENDEMAIN));
  const partiel = await repondre('o1', [0, 2, 1]);
  assert.equal(partiel.status, 200);
  assert.equal(partiel.data.juste, false);
  assert.equal(partiel.data.points, 1 / 3); // seul « Le magma monte » est à sa place
  assert.equal(partiel.data.bonne, 'Le magma monte → La lave sort → La lave refroidit');
  const juste = await repondre('t1', [0, 1]);
  assert.equal(juste.data.juste, true);
  for (const choisie of [0, [0, 0], [0, 1, 2], 'cratère']) assert.equal((await repondre('t1', choisie)).status, 400, JSON.stringify(choisie));

  const { questions } = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(LENDEMAIN))).data;
  assert.deepEqual(questions.find((q) => q.id === 'o1').journal.at(-1), { date: LENDEMAIN, juste: false, points: 1 / 3, sur: true, origine: 'revision' });
  assert.deepEqual(questions.find((q) => q.id === 't1').journal.at(-1), { date: LENDEMAIN, juste: true, sur: true, origine: 'revision' });
});

test('Formats de rappel actif : la consigne demande au moins une question de rappel actif par quiz, et le Kit documente ses formats', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les saisons' })).data;
  const args = await argsDe(lecon);
  assert.match(args, /au moins une question de rappel actif \(pas un QCM\)/);
  assert.match(args, /"trous"/);
  assert.match(args, /"ordre"/);
  const doc = await (await fetch(`${base}/kit/v1/LISEZMOI.md`)).text();
  assert.match(doc, /"type": "trous"/);
  assert.match(doc, /"intrus"/);
  assert.match(doc, /"type": "ordre"/);
  assert.match(doc, /"elements"/);
  for (const fichier of ['types/index.js', 'types/trous.js', 'types/ordre.js', 'rendus/index.js', 'rendus/trous.js', 'rendus/ordre.js']) {
    assert.equal((await fetch(`${base}/kit/v1/${fichier}`)).status, 200, fichier);
  }
});

test('Formats de rappel actif : le Kit réserve « ordre » aux suites à un seul ordre juste, une fois par quiz au plus, hors Pré-test (#130)', async () => {
  const doc = await (await fetch(`${base}/kit/v1/LISEZMOI.md`)).text();
  const section = doc.slice(doc.indexOf('### Remettre dans l\'ordre'), doc.indexOf('### Exemple à étapes'));
  assert.match(section, /un seul ordre est juste et vérifiable dans la page/);
  assert.match(section, /liste de conseils[^\n]*"classer"[^\n]*"associer"/);
  assert.match(section, /au plus une question "ordre" par quiz/i);
  assert.match(section, /pas dans le Pré-test/i);
});

// Mathématiques (spec #48, ticket #73) : exemple travaillé à étapes à compléter.
const quizEtapes = {
  objectifs: [1],
  questions: [
    { id: 'q1', type: 'qcm', enonce: 'Combien font 2 + 2 ?', reponses: ['4', '22'], bonne: 0, explication: 'Deux et deux.' },
    {
      id: 'e1', type: 'etapes', enonce: 'Calcule 3/4 + 1/6.', explication: 'Même dénominateur, puis on additionne les numérateurs.',
      etapes: [{ texte: 'Dénominateur commun : 12' }, { texte: '3/4 = 9/12', intrus: ['3/4 = 3/12'] }, { texte: '9/12 + 2/12 = 11/12', intrus: ['9/12 + 2/12 = 11/24'] }],
    },
  ],
};

test('Exemple à étapes : son crédit partiel compte dans le score, la Banque le garde et la Révision du jour le corrige', async () => {
  const slug = slugify('Revis-Etapes');
  await appel('/api/eleves', 'POST', { pseudo: 'Revis-Etapes', age: 11, niveau: 'Primaire 6' });
  const lecon = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'fractions' })).data);
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'lessons', '0002-etapes.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify(quizEtapes)}</script>`);
  const { type, ...corps } = messageScore(lireQuiz(quizEtapes), { q1: 0, e1: [0, 1] }, '0002-etapes.html', { q1: true, e1: true });
  const r = await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', { ...corps, score: 0 }, le(BANQUE_DATE));
  assert.equal(r.status, 201);
  assert.equal(r.data.scores.at(-1).score, 75);
  const e1 = r.data.questions.find((q) => q.id === 'e1');
  assert.deepEqual(e1.contenu.etapes, quizEtapes.questions[1].etapes);
  assert.deepEqual(e1.journal[0], { date: BANQUE_DATE, juste: false, points: 0.5, sur: true, origine: 'quiz' });
  await attendrePropositions(slug);

  const url = `/api/eleves/${slug}/revisions`;
  const servie = (await appel(url, 'GET', undefined, le(LENDEMAIN))).data.questions.find((q) => q.id === 'e1');
  assert.equal(servie.type, 'etapes');
  const repondre = (choisie) => appel(url, 'POST', { lecon: lecon.id, page: '0002-etapes.html', id: 'e1', choisie, sur: true, juste: true }, le(LENDEMAIN));
  const juste = await repondre([0, 0]);
  assert.equal(juste.status, 200);
  assert.equal(juste.data.juste, true);
  assert.equal(juste.data.bonne, 'étape 2 : 3/4 = 9/12 ; étape 3 : 9/12 + 2/12 = 11/12');
  for (const choisie of [0, [0], [0, 2]]) assert.equal((await repondre(choisie)).status, 400, JSON.stringify(choisie));
});

test('Exemple à étapes : la consigne de page le demande en mathématiques, et le Kit le documente et le sert', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les fractions' })).data;
  const args = await argsDe(lecon);
  assert.match(args, /En mathématiques[^\n]*exemple entièrement résolu[^\n]*"etapes"[^\n]*mélangés/);
  const doc = await (await fetch(`${base}/kit/v1/LISEZMOI.md`)).text();
  assert.match(doc, /"type": "etapes"/);
  assert.match(doc, /"intrus"/);
  for (const fichier of ['types/etapes.js', 'rendus/etapes.js']) assert.equal((await fetch(`${base}/kit/v1/${fichier}`)).status, 200, fichier);
});

test('Formats de rappel actif : une question mal formée ou d\'un type inconnu est rendue au prof par une relance du tour (#328), puis signalée au tour suivant si elle le reste', async () => {
  const quiz = { objectifs: [1], questions: [quizRappel.questions[0], { id: 'x1', type: 'mystere', enonce: '?' }, { ...quizRappel.questions[1], intrus: [] }] };
  const lecon = await avecPageImages({ page: `<script type="application/json" id="cartable-quiz">${JSON.stringify(quiz)}</script>`, manifeste: [] },
    async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'quiz bancal' })).data);
  // Dernier appel du tour : la relance de la même session (le faux `claude` réécrit la même page, toujours mal formée).
  const relance = await argsDe(lecon);
  assert.match(relance, /^-p\nQuiz à corriger dans les pages que tu viens d'écrire/);
  assert.ok(relance.includes('- 0002-images.html, x1 : type inconnu « mystere »'), relance);
  assert.match(relance, /\n--resume\ns-123\n/);
  assert.doesNotMatch(relance, /Questions ignorées/);
  await message(lecon, 'ok');
  const signale = await argsDe(lecon);
  assert.match(signale, /Questions ignorées/);
  assert.ok(signale.includes('- 0002-images.html, x1 : type inconnu « mystere »'), signale);
  assert.ok(signale.includes('- 0002-images.html, t1 : question « trous » mal formée'), signale);
  assert.equal(Object.hasOwn((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id), 'questionsIgnorees'), false);
  await message(lecon, 'ok');
  assert.doesNotMatch(await argsDe(lecon), /Questions ignorées/);
});

test('Visuels : un schéma SVG illisible est signalé au prof au tour suivant seulement, sans toucher à la page (#134)', async () => {
  const html = '<figure class="kit-figure" id="troie"><svg viewBox="0 0 640 200" font-family="sans-serif"><text font-size="13" fill="#d33">Troie</text></svg><figcaption>Frise : la guerre de Troie.</figcaption></figure>';
  const lecon = await avecPageImages({ page: html, manifeste: [] },
    async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'schéma illisible' })).data);
  assert.doesNotMatch(await argsDe(lecon), /Schémas à reprendre/);
  await message(lecon, 'ok');
  const signale = await argsDe(lecon);
  assert.match(signale, /Schémas à reprendre/);
  assert.ok(signale.includes('- 0002-images.html, figure « troie », texte trop petit : texte « Troie » à environ 6 px'), signale);
  assert.ok(signale.includes('- 0002-images.html, figure « troie », police imposée : police « sans-serif »'), signale);
  assert.ok(signale.includes('- 0002-images.html, figure « troie », couleur en dur : fill="#d33"'), signale);
  assert.equal(await lirePage(lecon, '0002-images.html'), html);
  assert.equal(Object.hasOwn((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id), 'schemasAReprendre'), false);
  await message(lecon, 'ok');
  assert.doesNotMatch(await argsDe(lecon), /Schémas à reprendre/);
});

test('Pas deux fois la même question : une question qui répète une Question de la Banque est signalée au prof au tour suivant seulement, sans toucher à la page (#258)', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'composants' })).data;
  await fs.writeFile(path.join(eleves, 'zoe-test', 'lecons', lecon.id, 'questions.json'), JSON.stringify({
    '0001-intro.html#c1': { id: 'c1', page: '0001-intro.html', contenu: { type: 'classer', enonce: 'Range ces composants', categories: [{ nom: 'Garde', elements: ['SSD', 'Clé USB'] }, { nom: 'Oublie', elements: ['RAM'] }] }, journal: [] },
  }));
  const quiz = { objectifs: [1], questions: [{ id: 'c2', type: 'classer', enonce: 'Trie ces pièces', explication: 'e', categories: [{ nom: 'A', elements: ['ram', 'SSD'] }, { nom: 'B', elements: ['clé USB'] }] }] };
  const html = `<p>Page</p><script type="application/json" id="cartable-quiz">${JSON.stringify(quiz)}</script>`;
  await avecPageImages({ page: html, manifeste: [] }, () => message(lecon, 'ok'));
  assert.doesNotMatch(await argsDe(lecon), /Questions qui en répètent une autre/);
  await message(lecon, 'ok');
  const signale = await argsDe(lecon);
  assert.match(signale, /Questions qui en répètent une autre/);
  assert.ok(signale.includes('- 0002-images.html, c2 : reprend 0001-intro.html, c1 (« Range ces composants »)'), signale);
  assert.equal(await lirePage(lecon, '0002-images.html'), html);
  assert.equal(Object.hasOwn((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id), 'questionsRepetees'), false);
  await message(lecon, 'ok');
  assert.doesNotMatch(await argsDe(lecon), /Questions qui en répètent une autre/);
});

const scriptQuiz = (json) => `<script type="application/json" id="cartable-quiz">${json}</script>`;
const qcmControle = (champs) => ({ id: 'q1', enonce: 'Combien de pattes ?', reponses: ['4', '6', '8'], bonne: 1, explication: 'e', ...champs });
for (const [nom, html, ligne] of [
  ['quiz illisible', `<p>Page</p>${scriptQuiz('{ "questions": [ ')}`, '- 0002-images.html : quiz illisible (JSON mal formé), il ne s\'affiche pas'],
  ['bonne hors des réponses', `<p>Page</p>${scriptQuiz(JSON.stringify({ objectifs: [1], questions: [qcmControle({ bonne: 3 })] }))}`, '- 0002-images.html, q1 : « bonne » ne désigne aucune des réponses'],
  ['plusieurs bonnes réponses', `<p>Page</p>${scriptQuiz(JSON.stringify({ objectifs: [1], questions: [qcmControle({ bonne: [0, 1] })] }))}`, '- 0002-images.html, q1 : plusieurs bonnes réponses, une seule est attendue'],
  ['figure absente', `<p>Page</p>${scriptQuiz(JSON.stringify({ objectifs: [1], questions: [qcmControle({ figure: 'insecte' })] }))}`, '- 0002-images.html, q1 : figure « insecte » absente de la page'],
]) {
  test(`Contrôle du quiz à la réception (#259) : ${nom} est rendu au prof par une relance du tour (#328), puis signalé au tour suivant s'il reste, sans que l'appli touche à la page`, async () => {
    const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'insectes' })).data;
    await avecPageImages({ page: html, manifeste: [] }, () => message(lecon, 'ok'));
    const relance = await argsDe(lecon);
    assert.match(relance, /^-p\nQuiz à corriger dans les pages que tu viens d'écrire/);
    assert.ok(relance.includes(ligne), relance);
    assert.match(relance, /\n--resume\ns-123\n/);
    assert.doesNotMatch(relance, /Erreurs de forme dans les quiz/);
    await message(lecon, 'ok');
    const signale = await argsDe(lecon);
    assert.match(signale, /Erreurs de forme dans les quiz/);
    assert.ok(signale.includes(ligne), signale);
    assert.equal(await lirePage(lecon, '0002-images.html'), html);
    assert.equal(Object.hasOwn((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id), 'quizMalFormes'), false);
    await message(lecon, 'ok');
    assert.doesNotMatch(await argsDe(lecon), /Erreurs de forme dans les quiz/);
  });
}

test('Contrôle du quiz à la réception (#259) : une page correcte ne produit aucun relevé', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'insectes' })).data;
  const html = `<figure class="kit-figure" id="insecte"><figcaption>Un insecte</figcaption></figure>${scriptQuiz(JSON.stringify({ objectifs: [1], questions: [qcmControle({ figure: 'insecte' })] }))}`;
  await avecPageImages({ page: html, manifeste: [] }, () => message(lecon, 'ok'));
  assert.doesNotMatch(await argsDe(lecon), /Quiz à corriger|--resume/); // aucune relance
  await message(lecon, 'ok');
  assert.doesNotMatch(await argsDe(lecon), /Erreurs de forme dans les quiz/);
});

test('Pages courtes : une page ou une partie trop longue est signalée au prof au tour suivant seulement, sans toucher à la page (#156)', async () => {
  const mots = (n) => Array(n).fill('mot').join(' ');
  const html = `<h1>Troie</h1><p>${mots(850)}</p><figure class="kit-figure" id="f"><figcaption>${mots(300)}</figcaption></figure><aside class="encart">${mots(300)}</aside>`;
  const lecon = await avecPageImages({ page: html, manifeste: [] },
    async () => (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'page trop longue' })).data);
  assert.doesNotMatch(await argsDe(lecon), /Pages à raccourcir/);
  await message(lecon, 'ok');
  const signale = await argsDe(lecon);
  assert.match(signale, /Pages à raccourcir/);
  assert.ok(signale.includes('- 0002-images.html, page trop longue : 850 mots'), signale);
  assert.ok(signale.includes('- 0002-images.html, partie trop longue sans titre : 850 mots d\'un seul tenant sous « Troie »'), signale);
  assert.equal(await lirePage(lecon, '0002-images.html'), html);
  assert.equal(Object.hasOwn((await appel('/api/eleves/zoe-test/lecons')).data.find((l) => l.id === lecon.id), 'longueursAReprendre'), false);
  await message(lecon, 'ok');
  assert.doesNotMatch(await argsDe(lecon), /Pages à raccourcir/);
});

test('Pages : la consigne du prof donne les bornes de 800 et de 200 mots (#156)', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les volcans' })).data;
  assert.match(await argsDe(lecon), /Pages : [^\n]*au plus 800 mots[^\n]*200 mots d'un seul tenant sans titre/);
});

// Formats « réfléchis puis dévoile » et « meilleure explication » (spec #48, ticket #72).
const quizDevoile = {
  objectifs: [1],
  questions: [
    { id: 'q1', type: 'qcm', enonce: 'Où sort la lave ?', reponses: ['Par le cratère', 'Par les racines'], bonne: 0, explication: 'Le cratère.' },
    { id: 'e1', type: 'explication', enonce: 'Pourquoi la lave devient-elle noire ?', reponses: ['Elle se solidifie en roche', 'Elle brûle', 'La pluie la salit'], bonne: 0, explication: 'Elle refroidit.' },
    { id: 'o1', type: 'ordre', enonce: 'Dans l’ordre ?', elements: ['Le magma monte', 'La lave sort', 'La lave refroidit'], explication: 'Dans cet ordre.' },
    { id: 'd1', type: 'devoile', enonce: 'Qu’est-ce que le magma ?', reponse: 'De la roche fondue sous terre.', explication: 'Il devient lave en sortant.' },
    { id: 'd2', type: 'devoile', enonce: 'Qu’est-ce qu’un cratère ?', reponse: 'L’ouverture au sommet du volcan.', explication: 'La lave en sort.' },
  ],
};

test('Dévoile et meilleure explication : « à moitié » vaut 0,5 et revient le lendemain, « je l\'avais » plus tard, et la Révision du jour les corrige', async () => {
  const slug = slugify('Revis-Devoile');
  await appel('/api/eleves', 'POST', { pseudo: 'Revis-Devoile', age: 11, niveau: 'Primaire 6' });
  const lecon = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'dévoile' })).data);
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'lessons', '0002-devoile.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify(quizDevoile)}</script>`);
  const { type, ...corps } = messageScore(lireQuiz(quizDevoile), { q1: 0, e1: 0, o1: [0, 1, 2], d1: 'moitie', d2: 'avais' }, '0002-devoile.html', { q1: true, e1: true, o1: true });
  const r = await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', { ...corps, score: 0 }, le(BANQUE_DATE));
  assert.equal(r.status, 201);
  assert.equal(r.data.scores.at(-1).score, 90); // (1 + 1 + 1 + 0,5 + 1) / 5
  await attendrePropositions(slug);

  const url = `/api/eleves/${slug}/lecons/${lecon.id}`;
  const banque = (await appel(url, 'GET', undefined, le(BANQUE_DATE))).data.questions;
  const [e1, d1, d2] = ['e1', 'd1', 'd2'].map((id) => banque.find((q) => q.id === id));
  assert.deepEqual(e1.contenu, { type: 'explication', enonce: 'Pourquoi la lave devient-elle noire ?', reponses: ['Elle se solidifie en roche', 'Elle brûle', 'La pluie la salit'], bonne: 0, explication: 'Elle refroidit.', objectifs: [1] });
  assert.deepEqual(d1.contenu, { type: 'devoile', enonce: 'Qu’est-ce que le magma ?', reponse: 'De la roche fondue sous terre.', explication: 'Il devient lave en sortant.', objectifs: [1] });
  // « À moitié » : juste en partie, noté « difficile » ; « je l'avais » : juste (vaut sûr), noté « bien ».
  assert.deepEqual(d1.journal[0], { date: BANQUE_DATE, juste: false, points: 0.5, origine: 'quiz' });
  assert.equal(d1.prochaineRevision, LENDEMAIN);
  assert.deepEqual(d2.journal[0], { date: BANQUE_DATE, juste: true, origine: 'quiz' });
  assert.ok(Date.parse(d2.prochaineRevision) > Date.parse(LENDEMAIN), d2.prochaineRevision);

  const repondre = (id, choisie) => appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-devoile.html', id, choisie }, le(LENDEMAIN));
  const pas = await repondre('d1', 'pas');
  assert.equal(pas.status, 200);
  assert.equal(pas.data.juste, false);
  assert.equal(Object.hasOwn(pas.data, 'points'), false);
  assert.equal(pas.data.bonne, 'De la roche fondue sous terre.');
  assert.equal((await repondre('e1', 0)).data.juste, true);
  for (const choisie of [0, 'oui', ['avais']]) assert.equal((await repondre('d1', choisie)).status, 400, JSON.stringify(choisie));
});

// « Pourquoi c'est faux » (spec #145, ticket #149).
const quizRaisons = {
  objectifs: [1],
  questions: [{
    id: 'q1', enonce: 'Par où la lave quitte-t-elle le volcan ?', reponses: ['Par le cratère', 'Par les racines', 'Par les nuages'], bonne: 0,
    raisons: [null, 'Les racines sont sous terre.', 'Les nuages sont dans le ciel.'], explication: 'Le cratère.',
  }],
};

test('Pourquoi c\'est faux : la Banque garde les raisons et la Révision du jour les sert, une raison mal formée est écartée sans perdre la Question', async () => {
  const lecon = await leconBanque();
  const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
  const corps = (quiz) => { const { type, ...c } = messageScore(lireQuiz(quiz), { q1: 0 }, '0002-raisons.html', { q1: false }); return c; };
  await ecrirePageQuiz(lecon, '0002-raisons.html', quizRaisons);
  const r = await appel(`${url}/scores`, 'POST', corps(quizRaisons), le(BANQUE_DATE));
  assert.equal(r.status, 201);
  assert.deepEqual(r.data.questions[0].contenu.raisons, quizRaisons.questions[0].raisons);
  await attendrePropositions('zoe-test');
  // La série du jour est plafonnée (SERIE_MAX) et les Questions des autres tests la remplissent : on vérifie ce que la Révision sert pour cette Question.
  assert.deepEqual(contenuAServir(r.data.questions[0], () => 0).raisons, quizRaisons.questions[0].raisons);

  // Mal formées (pas de la longueur des réponses), elles disparaissent de la Banque ; la Question reste.
  await ecrirePageQuiz(lecon, '0002-raisons.html', { ...quizRaisons, questions: [{ ...quizRaisons.questions[0], raisons: ['une seule'] }] });
  const apres = await appel(`${url}/scores`, 'POST', corps(quizRaisons), le(LENDEMAIN));
  assert.equal(apres.data.questions[0].journal.length, 2);
  assert.equal(Object.hasOwn(apres.data.questions[0].contenu, 'raisons'), false);
});

test('Pourquoi c\'est faux : la consigne demande des réponses fausses plausibles pour tout QCM, avec leur raison, aux pages comme aux Variantes', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les marées' })).data;
  const args = await argsDe(lecon);
  assert.match(args, /pour tout QCM[^]*réponses fausses plausibles[^]*idées reçues ou[^]*erreurs fréquentes[^]*de même longueur et de même forme que la bonne/);
  assert.match(args, /"raisons"/);
  const doc = await (await fetch(`${base}/kit/v1/LISEZMOI.md`)).text();
  assert.match(doc, /`raisons`/);
  assert.match(doc, /pourquoi c'est faux/i);
});

test('Dévoile et meilleure explication : la consigne dit quand les utiliser, et le Kit les documente', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les orages' })).data;
  const args = await argsDe(lecon);
  assert.match(args, /"devoile"/);
  assert.match(args, /"explication"/);
  const doc = await (await fetch(`${base}/kit/v1/LISEZMOI.md`)).text();
  assert.match(doc, /"type": "devoile"/);
  assert.match(doc, /"type": "explication"/);
  assert.match(doc, /FSRS/);
  for (const fichier of ['types/devoile.js', 'types/explication.js', 'rendus/devoile.js', 'rendus/explication.js']) {
    assert.equal((await fetch(`${base}/kit/v1/${fichier}`)).status, 200, fichier);
  }
});

// Formats associer et classer (spec #48, ticket #71), dans la Banque et les Révisions du jour, avec crédit partiel.
const quizAssocierClasser = {
  objectifs: [1],
  questions: [
    { id: 'q1', type: 'qcm', enonce: 'Qui règne sur l’Olympe ?', reponses: ['Zeus', 'Hadès'], bonne: 0, explication: 'Zeus.' },
    { id: 'a1', type: 'associer', enonce: 'Relie.', paires: [['Zeus', 'le ciel'], ['Poséidon', 'la mer'], ['Hadès', 'les Enfers']], explication: 'Trois frères.' },
    { id: 'c1', type: 'classer', enonce: 'Range.', categories: [{ nom: 'Dieux', elements: ['Zeus', 'Héra'] }, { nom: 'Héros', elements: ['Ulysse', 'Achille'] }], explication: 'Les héros sont mortels.' },
  ],
};
const corpsAssocierClasser = (page, choix, confiance = {}) => {
  const { type, ...corps } = messageScore(lireQuiz(quizAssocierClasser), choix, page, confiance);
  return corps;
};

test('Formats associer et classer : la Banque garde leur contenu, et le serveur les corrige lui-même en Révision du jour', async () => {
  const slug = slugify('Revis-Associer');
  await appel('/api/eleves', 'POST', { pseudo: 'Revis-Associer', age: 11, niveau: 'Primaire 6' });
  const lecon = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'mythes' })).data);
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'lessons', '0002-mythes.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify(quizAssocierClasser)}</script>`);
  // q1 juste ; a1 : une paire juste sur trois ; c1 : Héra chez les héros, 3 sur 4.
  const r = await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', { ...corpsAssocierClasser('0002-mythes.html', { q1: 0, a1: [0, 2, 1], c1: [0, 1, 1, 1] }, { q1: true, a1: true, c1: true }), score: 0 }, le(BANQUE_DATE));
  assert.equal(r.status, 201);
  assert.equal(r.data.scores.at(-1).score, 69); // (1 + 1/3 + 0,75) / 3 = 69,4 %, recalculé par le serveur
  const c1Resultat = r.data.scores.at(-1).questions.find((q) => q.id === 'c1');
  assert.deepEqual(c1Resultat.detail, { categories: [{ nom: 'Dieux', elements: ['Zeus'] }, { nom: 'Héros', elements: ['Héra', 'Ulysse', 'Achille'] }] });
  const [, a1, c1] = r.data.questions;
  assert.deepEqual(a1.contenu, { type: 'associer', enonce: 'Relie.', paires: quizAssocierClasser.questions[1].paires, explication: 'Trois frères.', objectifs: [1] });
  assert.deepEqual(c1.contenu, { type: 'classer', enonce: 'Range.', categories: quizAssocierClasser.questions[2].categories, explication: 'Les héros sont mortels.', objectifs: [1] });
  assert.deepEqual(c1.journal[0], { date: BANQUE_DATE, juste: false, points: 0.75, sur: true, origine: 'quiz' });
  await attendrePropositions(slug);

  const { data } = await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN));
  assert.deepEqual(data.questions.find((q) => q.id === 'a1').paires, quizAssocierClasser.questions[1].paires);
  const url = `/api/eleves/${slug}/revisions`;
  const repondre = (id, choisie) => appel(url, 'POST', { lecon: lecon.id, page: '0002-mythes.html', id, choisie, sur: true, juste: true }, le(LENDEMAIN));
  const partiel = await repondre('c1', [0, 0, 1, 0]);
  assert.equal(partiel.status, 200);
  assert.equal(partiel.data.juste, false);
  assert.equal(partiel.data.points, 0.75);
  assert.equal(partiel.data.bonne, 'Dieux : Zeus, Héra ; Héros : Ulysse, Achille');
  assert.equal((await repondre('a1', [0, 1, 2])).data.juste, true);
  for (const choisie of [0, [0, 0, 1], [0, 1], 'Zeus']) assert.equal((await repondre('a1', choisie)).status, 400, JSON.stringify(choisie));
  for (const choisie of [[0, 0, 1], [0, 0, 1, 2]]) assert.equal((await repondre('c1', choisie)).status, 400, JSON.stringify(choisie));
});

test('Formats associer et classer : la consigne les cite pour les paires et les catégories, et le Kit les documente', async () => {
  const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { sujet: 'les animaux' })).data;
  const args = await argsDe(lecon);
  assert.match(args, /"associer"[^\n]*paires/);
  assert.match(args, /"classer"[^\n]*catégories/);
  const doc = await (await fetch(`${base}/kit/v1/LISEZMOI.md`)).text();
  assert.match(doc, /"type": "associer"/);
  assert.match(doc, /"paires"/);
  assert.match(doc, /"type": "classer"/);
  assert.match(doc, /"categories"/);
  for (const fichier of ['types/associer.js', 'types/classer.js', 'rendus/associer.js', 'rendus/classer.js']) {
    assert.equal((await fetch(`${base}/kit/v1/${fichier}`)).status, 200, fichier);
  }
});

// Vue parent (#77) : agrégats d'un Élève pour le parent, tirés des données existantes, à la date du serveur.
test('Vue parent : les Révisions du jour et les quiz faits, jour par jour, sur les 7 derniers jours', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Parent-Jours', 1);
  const reviser = (id, choisie) => appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id, choisie }, le(LENDEMAIN));
  await reviser('q1', 0); // juste
  await reviser('q2', 0); // ratée
  const { status, data } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le(LENDEMAIN));
  assert.equal(status, 200);
  assert.deepEqual(data.jours.map((j) => j.jour), ['2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03']);
  assert.deepEqual(data.jours.at(-1), { jour: '2026-11-03', revisions: 2, justes: 1, quiz: 0 });
  assert.deepEqual(data.jours.at(-2), { jour: '2026-11-02', revisions: 0, justes: 0, quiz: 1 });
  assert.deepEqual(data.jours[0], { jour: '2026-10-28', revisions: 0, justes: 0, quiz: 0 });
  assert.equal((await appel('/api/eleves/inconnu/parent')).status, 404);
  await aucunClaudeLance([lecon]);
});

test('Vue parent : les Objectifs Retenus, et les Objectifs fragiles (atteints mais pas encore Retenus), avec leur Leçon', async () => {
  const { slug } = await eleveRevisions('Parent-Objectifs', 0);
  const lecon = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les volcans' })).data);
  const url = `/api/eleves/${slug}/lecons/${lecon.id}/scores`;
  // Objectif 1 réussi deux jours de suite : Retenu ; Objectif 2 réussi une fois : atteint, fragile ; Objectif 3 jamais.
  await appel(url, 'POST', { score: 100, page: '0001-volcans.html', objectifs: [1] }, le('2026-10-01T10:00:00.000Z'));
  await appel(url, 'POST', { score: 100, page: '0001-volcans.html', objectifs: [1, 2] }, le('2026-10-02T10:00:00.000Z'));
  const { data } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-10-03T10:00:00.000Z'));
  assert.deepEqual(data.objectifs, {
    retenus: [{ lecon: lecon.id, titreLecon: 'Les volcans', texte: 'Nommer les parties d’un volcan' }],
    fragiles: [{ lecon: lecon.id, titreLecon: 'Les volcans', texte: 'Expliquer une éruption' }],
  });
});

test('Vue parent : « Pour en parler avec lui » tire au plus trois invitations des Objectifs Retenus des Leçons travaillées ces 7 derniers jours, et garde une phrase fixe sur l\'autonomie', async () => {
  const { slug } = await eleveRevisions('Parent-Parler', 0);
  const lecon = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les volcans' })).data);
  const url = `/api/eleves/${slug}/lecons/${lecon.id}/scores`;
  await appel(url, 'POST', { score: 100, page: '0001-volcans.html', objectifs: [1] }, le('2026-10-01T10:00:00.000Z'));
  await appel(url, 'POST', { score: 100, page: '0001-volcans.html', objectifs: [1, 2] }, le('2026-10-02T10:00:00.000Z'));
  const { data } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-10-03T10:00:00.000Z'));
  assert.deepEqual(data.pourEnParler.invitations, [
    { lecon: lecon.id, titreLecon: 'Les volcans', texte: 'Demande-lui de t’expliquer : Nommer les parties d’un volcan' },
  ]);
  assert.match(data.pourEnParler.autonomie, /s’organiser et à expliquer/);
  assert.match(data.pourEnParler.autonomie, /refaire les exercices/);
  // Dix jours plus tard : plus d'activité récente, donc aucune invitation inventée, mais la phrase fixe reste.
  const { data: plusTard } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-10-13T10:00:00.000Z'));
  assert.deepEqual(plusTard.pourEnParler.invitations, []);
  assert.ok(plusTard.pourEnParler.autonomie);
});

test('Vue parent : les Questions fragiles (moins de 80 % de chances de s\'en souvenir aujourd\'hui), la plus fragile d\'abord', async () => {
  const { slug } = await eleveRevisions('Parent-Questions', 0);
  const lecon = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les volcans' })).data);
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'questions.json'), JSON.stringify(banqueFragile()));
  // Le 12 octobre : ratée 61 %, hésitante 79 %, sue une fois 85 %, bien sue 97 %.
  const { data } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-10-12T10:00:00.000Z'));
  assert.deepEqual(data.questionsFragiles, [
    { lecon: lecon.id, titreLecon: 'Les volcans', page: '0002-volcans.html', id: 'ratee', enonce: 'Question ratée ?', pourcentage: 61 },
    { lecon: lecon.id, titreLecon: 'Les volcans', page: '0002-volcans.html', id: 'hesitante', enonce: 'Question hésitante ?', pourcentage: 79 },
  ]);
});

test('Vue parent : les contrôles à venir, le plus proche d\'abord, avec la préparation de chacun ; un contrôle passé n\'y est plus', async () => {
  const { slug } = await eleveRevisions('Parent-Controles', 0);
  const loin = await leconControle(slug, '2026-11-20');
  const proche = await leconControle(slug, '2026-11-06');
  await leconControle(slug, '2026-11-01'); // déjà passé le 3 novembre
  const { data } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le(LENDEMAIN));
  const maitrise = async (lecon) => (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(LENDEMAIN))).data.maitrise;
  assert.deepEqual(data.controles, [
    { lecon: proche.id, titreLecon: 'Les volcans', dateControle: '2026-11-06', joursAvant: 3, maitrise: await maitrise(proche), questionsDues: 2 },
    { lecon: loin.id, titreLecon: 'Les volcans', dateControle: '2026-11-20', joursAvant: 17, maitrise: await maitrise(loin), questionsDues: 2 },
  ]);
  assert.ok(data.controles[0].maitrise.pourcentage > 0);
  assert.ok(['à revoir', 'à consolider', 'bien en tête'].includes(data.controles[0].maitrise.palier));
});

test('Vue parent : le coût des Leçons, total de l\'Élève (Propositions comprises) et coût de chaque Leçon, la plus coûteuse d\'abord', async () => {
  const { slug, lecons: [a, b] } = await eleveRevisions('Parent-Cout', 2);
  await appel(`/api/eleves/${slug}/lecons/${b.id}/messages`, 'POST', { texte: 'ok' }); // un tour de plus pour b
  await attendrePropositions(slug);
  const { data } = await appel(`/api/eleves/${slug}/parent`);
  assert.deepEqual(data.cout.total, (await appel(`/api/eleves/${slug}/couts`)).data.total);
  assert.deepEqual(data.cout.lecons.map((l) => [l.id, l.titre, l.coutUsd, l.tours]), [[b.id, 'Les volcans', 0.5, 2], [a.id, 'Les volcans', 0.25, 1]]);
});

// Indicateurs (#78) : calculés par l'appli sur une période, à partir des événements datés qu'elle enregistre (tours du
// prof, réponses aux Révisions du jour, ouverture d'une Leçon). Jamais de tour du prof pour les lire.
test('Indicateurs : les réponses aux Révisions du jour donnent le taux de souvenir de la période', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Indic-Souvenir', 1);
  const reviser = (id, choisie) => appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id, choisie }, le(LENDEMAIN));
  await reviser('q1', 0); // juste
  await reviser('q2', 0); // ratée
  const { status, data } = await appel(`/api/eleves/${slug}/indicateurs?du=2026-11-01&au=2026-11-03`, 'GET', undefined, le(LENDEMAIN));
  assert.equal(status, 200);
  assert.deepEqual(data.periode, { du: '2026-11-01', au: '2026-11-03' });
  assert.deepEqual(data.souvenir, { reponses: 2, justes: 1, pourcentage: 50 });
  // Période par défaut : les 28 derniers jours.
  assert.deepEqual((await appel(`/api/eleves/${slug}/indicateurs`, 'GET', undefined, le(LENDEMAIN))).data.periode, { du: '2026-10-07', au: '2026-11-03' });
  // Une période mal formée est refusée ; un Élève inconnu n'a pas d'indicateurs.
  for (const requete of ['du=hier', 'au=2026-02-30', 'du=2026-11-03&au=2026-11-01']) {
    assert.equal((await appel(`/api/eleves/${slug}/indicateurs?${requete}`)).status, 400, requete);
  }
  assert.equal((await appel('/api/eleves/inconnu/indicateurs')).status, 404);
  await aucunClaudeLance([lecon]);
});

test('Indicateurs : ouvrir une Leçon puis revenir la semaine d\'après compte dans le retour à 7 jours', async () => {
  const { slug, lecons: [a, b] } = await eleveRevisions('Indic-Retour', 2);
  // L'Élève ouvre une Leçon dans sa Séance (?ouverture=1).
  const ouvrir = (lecon, date) => appel(`/api/eleves/${slug}/lecons/${lecon.id}?ouverture=1`, 'GET', undefined, le(date));
  await ouvrir(a, '2026-11-02T12:00:00.000Z');
  await ouvrir(b, '2026-11-03T12:00:00.000Z');
  await ouvrir(a, '2026-11-10T12:00:00.000Z'); // a : J+8, b : J+7
  const { data } = await appel(`/api/eleves/${slug}/indicateurs?du=2026-11-01&au=2026-11-30`, 'GET', undefined, le('2026-11-30T12:00:00.000Z'));
  assert.deepEqual(data.retour, { lecons: 2, revenus: 2, enAttente: 0, pourcentage: 100 });
  await aucunClaudeLance([a, b]);
});

test('Indicateurs : une Leçon lue sans être ouverte par l\'Élève (vue parent, autre écran) ne compte pas comme un retour', async () => {
  const { slug, lecons: [a] } = await eleveRevisions('Indic-Lue', 1);
  // La préparation de l'Élève laisse des événements à l'heure réelle : sans les ôter, le test dépendrait du jour où il tourne
  // (le 9 novembre 2026, J+7 de la première ouverture, ils comptaient comme un retour).
  await fs.rm(path.join(eleves, slug, 'evenements.jsonl'), { force: true });
  await appel(`/api/eleves/${slug}/lecons/${a.id}?ouverture=1`, 'GET', undefined, le('2026-11-02T12:00:00.000Z'));
  await appel(`/api/eleves/${slug}/lecons/${a.id}`, 'GET', undefined, le('2026-11-10T12:00:00.000Z')); // le parent la lit
  const { data } = await appel(`/api/eleves/${slug}/indicateurs?du=2026-11-01&au=2026-11-30`, 'GET', undefined, le('2026-11-30T12:00:00.000Z'));
  assert.deepEqual(data.retour, { lecons: 1, revenus: 0, enAttente: 0, pourcentage: 0 });
});

// Mesures « avant » du ticket #147 : « Je ne sais pas », réussite selon le Rebond qui a créé la page, révisions des jours dus.
test('Indicateurs : « Je ne sais pas », réussite par Rebond et révisions des jours dus, lues dans les journaux', async () => {
  const { slug } = await eleveRevisions('Indic-Mesures', 0);
  const l = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { fichiers: [{ nom: 'page.pdf', data: Buffer.from('%PDF-1.4 faux').toString('base64') }] }, le('2026-11-02T10:00:00.000Z'))).data;
  const url = `/api/eleves/${slug}/lecons/${l.id}`;
  const quiz = (page, corps, date) => appel(`${url}/scores`, 'POST', { page, ...corps }, le(date));
  const questions = [
    { id: 'q1', enonce: 'A ?', choisie: 'Je ne sais pas', bonne: 'x', juste: false, jeNeSaisPas: true },
    { id: 'q2', enonce: 'B ?', choisie: 'x', bonne: 'x', juste: true },
  ];
  await quiz((await appel(url)).data.pages.at(-1), { score: 50, questions }, '2026-11-02T11:00:00.000Z');
  await appel(`${url}/retours`, 'POST', { score: 50, questions }, le('2026-11-02T11:00:00.000Z'));
  assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'revoir' }, le('2026-11-02T12:00:00.000Z'))).status, 200);
  await quiz((await appel(url)).data.pages.at(-1), { score: 90 }, '2026-11-03T11:00:00.000Z');
  const { data } = await appel(`/api/eleves/${slug}/indicateurs?du=2026-11-01&au=2026-11-05`, 'GET', undefined, le('2026-11-05T12:00:00.000Z'));
  assert.deepEqual(data.jeNeSaisPas.quiz, { reponses: 2, jeNeSaisPas: 1, pourcentage: 50 });
  assert.deepEqual(data.jeNeSaisPas.revision, { reponses: 0, jeNeSaisPas: 0, pourcentage: null });
  assert.equal(data.reussiteParRebond.nouvelle.pourcentage, 50);
  assert.deepEqual(data.reussiteParRebond.revoir, { quiz: 1, pourcentage: 90 });
  assert.deepEqual(data.reussiteParRebond.defi, { quiz: 0, pourcentage: null });
  // La Vue parent porte les mêmes mesures.
  const parent = (await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-11-05T12:00:00.000Z'))).data;
  assert.deepEqual(parent.indicateurs.reussiteParRebond.revoir, { quiz: 1, pourcentage: 90 });
});

test('Indicateurs : chaque tour du prof attendu par l\'Élève compte dans le temps d\'attente', async () => {
  const { slug } = await eleveRevisions('Indic-Attente', 0);
  const lecon = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les volcans' })).data;
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}/messages`, 'POST', { texte: 'ok' });
  const { attente } = (await appel(`/api/eleves/${slug}/indicateurs`)).data;
  assert.equal(attente.tours, 2);
  assert.ok(attente.moyenneSecondes >= 0 && attente.maxSecondes >= attente.medianeSecondes);
  await attendrePropositions(slug);
});

test('Indicateurs : la calibration de la mémoire compare la probabilité prédite à la réponse en Révision du jour', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Indic-Calibration', 1);
  const reviser = (choisie) => appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', choisie }, le(LENDEMAIN));
  await reviser(0);
  const { data } = await appel(`/api/eleves/${slug}/indicateurs`, 'GET', undefined, le(LENDEMAIN));
  assert.equal(data.calibration.reduce((t, x) => t + x.reponses, 0), 1);
  const tranche = data.calibration.find((t) => t.reponses);
  assert.equal(tranche.justes, 1);
  assert.equal(tranche.pourcentage, 100);
  assert.ok(tranche.predit >= tranche.de && tranche.predit <= tranche.a);
  for (const t of data.calibration.filter((x) => !x.reponses)) assert.equal(t.pourcentage, null);
  assert.deepEqual(data.retenu30, { objectifs: 0, encoreRetenus: 0, pourcentage: null });
});

test('Vue parent : les indicateurs des 28 derniers jours y figurent', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Parent-Indic', 1);
  await appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', choisie: 0 }, le(LENDEMAIN));
  const { data } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le(LENDEMAIN));
  assert.deepEqual(data.indicateurs, (await appel(`/api/eleves/${slug}/indicateurs`, 'GET', undefined, le(LENDEMAIN))).data);
  assert.deepEqual(data.indicateurs.souvenir, { reponses: 1, justes: 1, pourcentage: 100 });
});

// Rythme (#75) : Objectif du jour, série avec jokers et récapitulatif de la semaine, calculés par l'appli à partir de
// l'historique de l'Élève (quiz de page et Révisions du jour), à la date de la requête.
test('Rythme : Objectif du jour, série de jours et récapitulatif de la semaine passée, d\'après l\'historique', async () => {
  // Lundi 2 novembre : une page terminée (le quiz de `quizBanque`).
  const { slug, lecons: [lecon] } = await eleveRevisions('Rythme-Api', 1);
  const url = `/api/eleves/${slug}/rythme`;
  const lundi = await appel(url, 'GET', undefined, le(BANQUE_DATE));
  assert.equal(lundi.status, 200);
  assert.deepEqual(lundi.data, {
    objectifDuJour: { mode: 'activite', revisions: 0, revisionsVisees: 5, pages: 1, pagesVisees: 1, atteint: true },
    serieDeJours: { jours: 1, jokers: 3, jokersUtilises: 0, aujourdhui: true },
    reparation: null,
    meilleureSerie: 1,
    joursTravailles: 1,
    recapitulatif: null,
  });
  // Mardi 3 : quatre Révisions du jour, pas encore l'objectif ; la série d'hier tient, la journée n'est pas finie.
  const reviser = (i) => appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: i % 2 ? 'q1' : 'q2', choisie: 1 }, le(LENDEMAIN));
  for (let i = 0; i < 4; i++) assert.equal((await reviser(i)).status, 200);
  const mardi = (await appel(url, 'GET', undefined, le(LENDEMAIN))).data;
  assert.deepEqual(mardi.objectifDuJour, { mode: 'activite', revisions: 4, revisionsVisees: 5, pages: 0, pagesVisees: 1, atteint: false });
  assert.deepEqual(mardi.serieDeJours, { jours: 1, jokers: 3, jokersUtilises: 0, aujourdhui: false });
  // La cinquième : objectif atteint, deux jours de suite.
  await reviser(4);
  assert.deepEqual((await appel(url, 'GET', undefined, le(LENDEMAIN))).data.serieDeJours, { jours: 2, jokers: 3, jokersUtilises: 0, aujourdhui: true });
  // Lundi 9 : le récapitulatif de la semaine passée ; cinq jours manqués, plus que les 3 Jokers : la série est à refaire.
  const suivant = (await appel(url, 'GET', undefined, le('2026-11-09T12:00:00.000Z'))).data;
  assert.deepEqual(suivant.recapitulatif, { du: '2026-11-02', au: '2026-11-08', objectifsRetenus: 0, revisions: 5, pages: 1, joursAtteints: 2 });
  assert.equal(suivant.serieDeJours.jours, 0);
  // Revenu lundi : mardi 10, plus de récapitulatif (premier retour de la semaine seulement).
  assert.equal((await appel(url, 'GET', undefined, le('2026-11-10T12:00:00.000Z'))).data.recapitulatif, null);
});

// Réparation de la Série de jours (#159) : une pause qui dépasse les Jokers d'un seul jour se répare le jour du retour
// en atteignant deux fois l'Objectif du jour ; le jour réparé a sa marque dans le calendrier de Mes badges.
test('Rythme : réparer sa série le jour du retour (deux fois l\'Objectif du jour), meilleure série et Jours travaillés', async () => {
  // Lundi 2 novembre : une page terminée. Mardi 3, mercredi 4 et jeudi 5 couverts par les 3 Jokers ; vendredi 6 non couvert.
  const { slug, lecons: [lecon] } = await eleveRevisions('Rythme-Reparation', 1);
  const url = `/api/eleves/${slug}/rythme`;
  const samedi = '2026-11-07T12:00:00.000Z';
  const rythme = async () => (await appel(url, 'GET', undefined, le(samedi))).data;
  // Samedi 7, rien encore : la série est repartie, la réparation est proposée, la meilleure série reste sous les yeux.
  const avant = await rythme();
  assert.equal(avant.serieDeJours.jours, 0);
  assert.deepEqual(avant.reparation, { jourManque: '2026-11-06', serieAvant: 1, revisions: 0, revisionsVisees: 10, pages: 0, pagesVisees: 2 });
  assert.equal(avant.meilleureSerie, 1);
  assert.equal(avant.joursTravailles, 1);
  // Neuf Révisions du jour : pas encore deux fois l'objectif.
  const reviser = (i) => appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: i % 2 ? 'q1' : 'q2', choisie: 1 }, le(samedi));
  for (let i = 0; i < 9; i++) assert.equal((await reviser(i)).status, 200);
  const presque = await rythme();
  assert.equal(presque.reparation.revisions, 9);
  assert.equal(presque.serieDeJours.jours, 1);
  // La dixième : la série d'avant reprend (1 jour + le retour), le jour manqué est réparé et compte comme couvert.
  await reviser(9);
  const apres = await rythme();
  assert.equal(apres.reparation, null);
  assert.deepEqual(apres.serieDeJours, { jours: 2, jokers: 0, jokersUtilises: 4, aujourdhui: true });
  assert.equal(apres.meilleureSerie, 2);
  const { calendrier } = (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le(samedi))).data;
  assert.deepEqual(calendrier.jours.filter((j) => j.repare).map((j) => [j.jour, j.joker]), [['2026-11-06', false]]);
  assert.deepEqual(calendrier.jours.filter((j) => j.joker).map((j) => j.jour), ['2026-11-03', '2026-11-04', '2026-11-05']);
  // Dimanche 8 : plus de réparation à proposer, et le jour réparé reste réparé.
  const dimanche = (await appel(url, 'GET', undefined, le('2026-11-08T12:00:00.000Z'))).data;
  assert.equal(dimanche.reparation, null);
  assert.equal(dimanche.serieDeJours.jours, 2);
});

test('Rythme : 3 Jokers par semaine dès la première,qui protègent tout seuls la série des jours manqués', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Rythme-Jokers', 1); // lundi 2 novembre : une page terminée
  const page = (jour) => appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', { score: 90, page: '0002-volcans.html' }, le(`2026-11-${jour}T12:00:00.000Z`));
  for (const jour of ['03', '04', '05', '06', '07', '08']) assert.equal((await page(jour)).status, 201);
  const url = `/api/eleves/${slug}/rythme`;
  // Dimanche 8 : sept jours de suite, les 3 Jokers de la semaine intacts.
  assert.deepEqual((await appel(url, 'GET', undefined, le('2026-11-08T18:00:00.000Z'))).data.serieDeJours, { jours: 7, jokers: 3, jokersUtilises: 0, aujourdhui: true });
  // Lundi 9 manqué ; mardi 10 : une page, la série continue grâce à un Joker de la nouvelle semaine.
  await page('10');
  const mardi = (await appel(url, 'GET', undefined, le('2026-11-10T18:00:00.000Z'))).data;
  assert.deepEqual(mardi.serieDeJours, { jours: 8, jokers: 2, jokersUtilises: 1, aujourdhui: true });
  assert.deepEqual(mardi.objectifDuJour, { mode: 'activite', revisions: 0, revisionsVisees: 5, pages: 1, pagesVisees: 1, atteint: true });
});

// Moment de révision (#154) : une question fermée posée une fois par jour, après l'Objectif du jour atteint.
test('Moment de révision : proposé une seule fois par jour, après l\'Objectif du jour atteint, et la valeur est fermée', async () => {
  const { slug } = await eleveRevisions('Moment-Api', 1); // lundi 2 novembre : une page terminée, Objectif du jour atteint
  const url = `/api/eleves/${slug}/moment`;
  const lundi = await appel(url, 'GET', undefined, le(BANQUE_DATE));
  assert.equal(lundi.status, 200);
  assert.equal(lundi.data.moment, null);
  assert.equal(lundi.data.aProposer, true);
  assert.deepEqual(lundi.data.choix.map((c) => c.id), ['apres-ecole', 'apres-repas', 'matin', 'week-end', 'je-ne-sais-pas']);
  // Déjà proposé : pas une seconde fois le même jour, sans que l'Élève ait rien choisi.
  assert.equal((await appel(url, 'GET', undefined, le(BANQUE_DATE))).data.aProposer, false);
  // Valeur inconnue refusée, rien d'enregistré.
  assert.equal((await appel(url, 'PUT', { moment: 'minuit' }, le(BANQUE_DATE))).status, 400);
  assert.equal((await appel(url, 'PUT', {}, le(BANQUE_DATE))).status, 400);
  assert.equal((await appel(url, 'GET', undefined, le(BANQUE_DATE))).data.moment, null);
  // « Je ne sais pas » est une réponse valide ; l'Élève peut ensuite changer ou retirer son choix.
  assert.equal((await appel(url, 'PUT', { moment: 'je-ne-sais-pas' }, le(BANQUE_DATE))).data.moment, 'je-ne-sais-pas');
  assert.equal((await appel(url, 'PUT', { moment: 'matin' }, le(BANQUE_DATE))).data.moment, 'matin');
  assert.equal((await appel(url, 'GET', undefined, le(BANQUE_DATE))).data.moment, 'matin');
  assert.equal((await appel(url, 'PUT', { moment: null }, le(BANQUE_DATE))).data.moment, null);
  // Le lendemain, l'Objectif du jour n'est pas atteint : rien à proposer.
  assert.equal((await appel(url, 'GET', undefined, le(LENDEMAIN))).data.aProposer, false);
});

test('Moment de révision : proposé de nouveau le jour suivant, quand l\'Objectif du jour y est atteint', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Moment-Jours', 1);
  const url = `/api/eleves/${slug}/moment`;
  await appel(url, 'GET', undefined, le(BANQUE_DATE));
  for (let i = 0; i < 5; i++) await appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: i % 2 ? 'q1' : 'q2', choisie: 1 }, le(LENDEMAIN));
  const mardi = await appel(url, 'GET', undefined, le(LENDEMAIN));
  assert.equal(mardi.data.aProposer, true);
  assert.equal((await appel(url, 'GET', undefined, le(LENDEMAIN))).data.aProposer, false);
});

// Rappel calendrier (#155) : le parent règle l'heure de chaque moment et télécharge un fichier iCalendar.
test('Rappel calendrier : heures réglables, gardées pour l\'Élève, et refus des valeurs mal formées', async () => {
  const { slug } = await eleveRevisions('Rappel-Heures', 1);
  const url = `/api/eleves/${slug}/moment`;
  const depart = await appel(url, 'GET', undefined, le(BANQUE_DATE));
  assert.equal(depart.data.heures['apres-ecole'], '16:30'); // valeur proposée
  // La lecture de la Vue parent ne consomme pas la question du jour de l'Élève (ici déjà posée par le GET ci-dessus).
  const { slug: autre } = await eleveRevisions('Rappel-Lecture', 1);
  assert.equal((await appel(`/api/eleves/${autre}/moment/heures`, 'GET', undefined, le(BANQUE_DATE))).data.heures.matin, '07:30');
  assert.equal((await appel(`/api/eleves/${autre}/moment`, 'GET', undefined, le(BANQUE_DATE))).data.aProposer, true);
  assert.deepEqual(Object.keys(depart.data.heures).sort(), ['apres-ecole', 'apres-repas', 'matin', 'week-end']);
  assert.equal((await appel(`${url}/heures`, 'PUT', { heures: { matin: '25:00' } }, le(BANQUE_DATE))).status, 400);
  assert.equal((await appel(`${url}/heures`, 'PUT', { heures: { minuit: '08:00' } }, le(BANQUE_DATE))).status, 400);
  assert.equal((await appel(`${url}/heures`, 'PUT', { heures: { matin: 'sept heures' } }, le(BANQUE_DATE))).status, 400);
  const ok = await appel(`${url}/heures`, 'PUT', { heures: { 'apres-ecole': '17:15' } }, le(BANQUE_DATE));
  assert.equal(ok.data.heures['apres-ecole'], '17:15');
  assert.equal(ok.data.heures.matin, '07:30');
  // Gardées, y compris quand l'Élève change de moment.
  await appel(url, 'PUT', { moment: 'apres-ecole' }, le(BANQUE_DATE));
  const relu = await appel(url, 'GET', undefined, le(BANQUE_DATE));
  assert.equal(relu.data.heures['apres-ecole'], '17:15');
  assert.equal(relu.data.moment, 'apres-ecole');
});

test('Rappel calendrier : fichier iCalendar quotidien, alarme, heure locale, suit le moment choisi', async () => {
  const { slug } = await eleveRevisions('Rappel-Ics', 1);
  const url = `/api/eleves/${slug}/moment`;
  await appel(url, 'PUT', { moment: 'apres-repas' }, le(BANQUE_DATE));
  await appel(`${url}/heures`, 'PUT', { heures: { 'apres-repas': '19:45' } }, le(BANQUE_DATE));
  const res = await fetch(`${base}${url}/calendrier.ics`, { headers: le(BANQUE_DATE) });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^text\/calendar/);
  assert.match(res.headers.get('content-disposition'), /attachment; filename="[^"]+\.ics"/);
  const ics = await res.text();
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'fins de ligne CRLF');
  for (const ligne of ['VERSION:2.0', 'BEGIN:VEVENT', 'RRULE:FREQ=DAILY', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'END:VALARM', 'END:VEVENT']) assert.ok(ics.includes(`\r\n${ligne}\r\n`), ligne);
  assert.match(ics, /\r\nDTSTART:\d{8}T194500\r\n/); // heure locale flottante, ni Z ni TZID
  assert.match(ics, /\r\nUID:[^\r]+\r\n/);
  assert.match(ics, /\r\nDTSTAMP:\d{8}T\d{6}Z\r\n/);
  assert.match(ics, /\r\nTRIGGER:-?PT0S\r\n/);
  // Suit le moment choisi.
  await appel(url, 'PUT', { moment: 'matin' }, le(BANQUE_DATE));
  assert.match(await (await fetch(`${base}${url}/calendrier.ics`, { headers: le(BANQUE_DATE) })).text(), /\r\nDTSTART:\d{8}T073000\r\n/);
});

test('Rappel calendrier : sans moment choisi, ou « Je ne sais pas », pas de fichier vide', async () => {
  const { slug } = await eleveRevisions('Rappel-Vide', 1);
  const url = `/api/eleves/${slug}/moment/calendrier.ics`;
  assert.equal((await fetch(`${base}${url}`, { headers: le(BANQUE_DATE) })).status, 409);
  await appel(`/api/eleves/${slug}/moment`, 'PUT', { moment: 'je-ne-sais-pas' }, le(BANQUE_DATE));
  const res = await fetch(`${base}${url}`, { headers: le(BANQUE_DATE) });
  assert.equal(res.status, 409);
  assert.match((await res.json()).erreur, /moment/i);
  assert.equal((await fetch(`${base}/api/eleves/personne-ici/moment/calendrier.ics`)).status, 404);
});

test('Moment de révision : Élève inconnu', async () => {
  assert.equal((await appel('/api/eleves/personne-ici/moment')).status, 404);
  assert.equal((await appel('/api/eleves/personne-ici/moment', 'PUT', { moment: 'matin' })).status, 404);
});

test('Rythme : Élève inconnu', async () => {
  assert.equal((await appel('/api/eleves/personne-ici/rythme')).status, 404);
});

// Badges (#95) : calculés par l'appli depuis l'historique de l'Élève, recalculés après chaque quiz et fusionnés avec
// le fichier de Badges de son Espace personnel, sans jamais en retirer ; jamais de tour du prof.
// Un quiz de page (score puis Retour de quiz) à la date `date`.
const quizDuJour = async (slug, lecon, date, page = '0002-volcans.html') => {
  const corps = { score: 90, page };
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corps, le(date))).status, 201);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${lecon.id}/retours`, 'POST', corps, le(date))).status, 200);
};
const badgeDe = (vue, id) => vue.collection.find((b) => b.id === id);

test('Badges : un Élève avec un historique et sans fichier reçoit d\'office ses Badges datés, sans « Nouveau », avec le mot d\'accueil', async () => {
  // Lundi 2 novembre : une page terminée ; mardi 3 et mercredi 4 aussi, scores enregistrés sans Retour de quiz (historique d'avant les Badges).
  const { slug, lecons } = await eleveRevisions('Badges-Office', 1);
  for (const jour of ['03', '04']) await appel(`/api/eleves/${slug}/lecons/${lecons[0].id}/scores`, 'POST', { score: 90, page: '0002-volcans.html' }, le(`2026-11-${jour}T12:00:00.000Z`));
  assert.equal(await existe(path.join(eleves, slug, 'badges.json')), false);
  const url = `/api/eleves/${slug}/badges`;
  const vue = (await appel(url, 'GET', undefined, le('2026-11-10T12:00:00.000Z'))).data;
  const regulier = { id: 'regulier', emoji: '📅', nom: 'Régulier', palier: 'bronze', jour: '2026-11-04' };
  assert.equal(badgeDe(vue, 'regulier').palier, 'bronze');
  assert.equal(badgeDe(vue, 'regulier').paliers[0].jour, '2026-11-04');
  assert.deepEqual(vue.nouveaux, []);
  assert.deepEqual(vue.dernier, regulier);
  assert.equal(vue.accueil, true);
  // Première ouverture de Mes badges : le mot d'accueil s'affiche encore cette fois, puis plus jamais.
  assert.equal((await appel(`${url}?ouverture=1`, 'GET', undefined, le('2026-11-10T12:00:00.000Z'))).data.accueil, true);
  assert.equal((await appel(url, 'GET', undefined, le('2026-11-10T12:01:00.000Z'))).data.accueil, false);
  await aucunClaudeLance(lecons);
});

test('Badges : recalculés après un quiz ; « Nouveau » jusqu\'à l\'ouverture de Mes badges, le dernier Badge gagné reste', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Badges-Quiz', 1); // lundi 2 novembre : une page terminée
  const url = `/api/eleves/${slug}/badges`;
  await appel(`${url}?ouverture=1`, 'GET', undefined, le(BANQUE_DATE)); // Mes badges ouvert : rien encore
  await quizDuJour(slug, lecon, '2026-11-03T12:00:00.000Z');
  assert.equal(badgeDe((await appel(url, 'GET', undefined, le('2026-11-03T13:00:00.000Z'))).data, 'regulier').compte, 2);
  await quizDuJour(slug, lecon, '2026-11-04T12:00:00.000Z');
  // Le fichier est à jour dès le Retour de quiz.
  const fichier = JSON.parse(await fs.readFile(path.join(eleves, slug, 'badges.json'), 'utf8'));
  assert.equal(fichier.badges.regulier.bronze.jour, '2026-11-04');
  const regulier = { id: 'regulier', emoji: '📅', nom: 'Régulier', palier: 'bronze', jour: '2026-11-04' };
  const vue = (await appel(url, 'GET', undefined, le('2026-11-04T13:00:00.000Z'))).data;
  assert.deepEqual(vue.nouveaux, [regulier]);
  assert.deepEqual(vue.dernier, regulier);
  assert.equal(vue.accueil, false);
  // Ouvrir Mes badges efface « Nouveau » (la réponse montre encore ce qui était nouveau).
  assert.deepEqual((await appel(`${url}?ouverture=1`, 'GET', undefined, le('2026-11-04T13:00:00.000Z'))).data.nouveaux, [regulier]);
  const apres = (await appel(url, 'GET', undefined, le('2026-11-04T13:01:00.000Z'))).data;
  assert.deepEqual(apres.nouveaux, []);
  assert.deepEqual(apres.dernier, regulier);
});

test('Badges : un Palier atteint reste après la suppression de la Leçon qui l\'a fait atteindre ; la progression suit le compte actuel', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Badges-Suppr', 1);
  const etatFile = path.join(eleves, slug, 'lecons', lecon.id, 'etat.json');
  await fs.writeFile(etatFile, JSON.stringify({ ...JSON.parse(await fs.readFile(etatFile, 'utf8')), terminee: BANQUE_DATE }));
  const url = `/api/eleves/${slug}/badges`;
  const avant = badgeDe((await appel(url, 'GET', undefined, le(LENDEMAIN))).data, 'jusquau-bout');
  assert.deepEqual({ compte: avant.compte, palier: avant.palier }, { compte: 1, palier: 'bronze' });
  await fs.rm(path.join(eleves, slug, 'lecons', lecon.id), { recursive: true });
  const apres = badgeDe((await appel(url, 'GET', undefined, le(LENDEMAIN))).data, 'jusquau-bout');
  assert.deepEqual({ compte: apres.compte, palier: apres.palier, jour: apres.paliers[0].jour }, { compte: 0, palier: 'bronze', jour: '2026-11-02' });
  assert.deepEqual(apres.prochain, { palier: 'argent', seuil: 3 });
});

test('Calendrier de Mes badges (#99) : Jours travaillés, ce qui a été fait et gagné chaque jour, sans aucun score', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Badges-Calendrier', 1); // lundi 2 novembre : une page terminée
  await quizDuJour(slug, lecon, '2026-11-03T12:00:00.000Z', '0003-volcans.html');
  await quizDuJour(slug, lecon, '2026-11-04T12:00:00.000Z', '0004-volcans.html');
  // Jeudi 5 : la Leçon est seulement ouverte, sans quiz : le jour reste vide.
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}?ouverture=1`, 'GET', undefined, le('2026-11-05T12:00:00.000Z'));
  const { calendrier } = (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le('2026-11-05T13:00:00.000Z'))).data;
  assert.equal(calendrier.aujourdhui, '2026-11-05');
  const volcans = { id: lecon.id, titre: 'Les volcans' };
  assert.deepEqual(calendrier.jours, [
    { jour: '2026-11-02', etat: 'plein', joker: false, repare: false, lecons: [volcans], quiz: 1, revisions: 0, gains: { etoiles: 0, paliers: [] } },
    // Les 3 et 4, la page et l'Objectif du jour atteint au Retour de quiz (#243) : deux Étoiles chaque jour.
    { jour: '2026-11-03', etat: 'plein', joker: false, repare: false, lecons: [volcans], quiz: 1, revisions: 0, gains: { etoiles: 2, paliers: [] } },
    { jour: '2026-11-04', etat: 'plein', joker: false, repare: false, lecons: [volcans], quiz: 1, revisions: 0,
      gains: { etoiles: 2, paliers: [{ id: 'regulier', emoji: '📅', nom: 'Régulier', palier: 'bronze' }] } },
  ]);
  assert.doesNotMatch(JSON.stringify(calendrier), /score|%/i);
});

// Cartes de ligne (#183) : une Leçon qui devient Acquise après la livraison enregistre une carte « à composer »,
// définitive ; les Leçons déjà Acquises à la livraison sont écartées ; rien n'est composé ici.
const cartesDe = async (slug, date, ouverture = false) => (await appel(`/api/eleves/${slug}/badges${ouverture ? '?ouverture=1' : ''}`, 'GET', undefined, le(date))).data;

test('Cartes de ligne : fichier absent, réponse valide, sans carte', async () => {
  await appel('/api/eleves', 'POST', { pseudo: 'Cartes-Vide', age: 11, niveau: 'Primaire 6' });
  assert.equal(await existe(path.join(eleves, 'cartes-vide', 'cartes.json')), false);
  const vue = await cartesDe('cartes-vide', '2026-10-03T10:00:00.000Z');
  assert.deepEqual([vue.cartesLigne, vue.aRetourner, vue.son], [[], [], false]);
});

test('Cartes de ligne : une Leçon qui devient Acquise après la livraison donne une carte, qui reste', async () => {
  const { slug, lecon } = await leconAcquise('Cartes-Acquise', ['2026-10-01T10:00:00.000Z', '2026-10-02T10:00:00.000Z']);
  // La livraison a eu lieu avant : fichier de cartes déjà là, la Leçon n'y est pas écartée.
  await fs.writeFile(path.join(eleves, slug, 'cartes.json'), JSON.stringify({ version: 1, livraison: '2026-09-30T10:00:00.000Z', son: false, ecartees: [], cartes: {}, paliers: {} }));
  const vue = await cartesDe(slug, '2026-10-03T10:00:00.000Z');
  assert.equal(vue.cartesLigne.length, 1);
  assert.deepEqual({ ...vue.cartesLigne[0] }, {
    lecon: lecon.id, titre: 'Les volcans', categorie: vue.cartesLigne[0].categorie, objectifs: 3, jourAcquisition: '2026-10-03',
    etat: 'a-composer', essais: 0, calques: null, prete: null, retourne: null, saison: 1, saisonVue: 1, saisonADecouvrir: null,
  });
  assert.deepEqual(vue.aRetourner.filter((c) => c.type === 'ligne'), []); // pas prête : pas de carte de ligne à retourner
  // La Leçon redescend, puis est supprimée : la carte reste, une seule.
  assert.equal((await cartesDe(slug, '2027-03-01T10:00:00.000Z')).cartesLigne.length, 1);
  await fs.rm(path.join(eleves, slug, 'lecons', lecon.id), { recursive: true });
  const fin = await cartesDe(slug, '2027-03-02T10:00:00.000Z');
  assert.deepEqual(fin.cartesLigne.map((c) => c.titre), ['Les volcans']);
  // La composition se fait en arrière-plan (#184) : la carte finit prête, même sans Leçon.
  const prete = await sonderJusqua(async () => (await cartesDe(slug, '2027-03-02T10:00:00.000Z')).cartesLigne[0], (c) => c.etat === 'prete', 'Carte jamais prête');
  assert.equal(prete.etat, 'prete');
});

// Cérémonie à l'endroit du gain (#197) : le Retour de quiz et la fin de Révision du jour portent de quoi proposer la carte
// de ligne gagnée (face cachée, prête ou non) ; les réponses sans carte gagnée n'ont pas ce champ.
test('Cartes de ligne : le Retour de quiz qui fait gagner une carte de ligne la porte, prête ou non', async () => {
  const { slug, lecon, url } = await leconAcquise('Cartes-Gain-Quiz', ['2026-10-01T10:00:00.000Z', '2026-10-02T10:00:00.000Z']);
  await fs.writeFile(path.join(eleves, slug, 'cartes.json'), JSON.stringify({ version: 1, livraison: '2026-09-30T10:00:00.000Z', son: false, ecartees: [], cartes: {}, paliers: {} }));
  const corps = { score: 90, page: '0001-volcans.html' };
  const gagne = (await appel(`${url}/retours`, 'POST', corps, le('2026-10-03T10:00:00.000Z'))).data;
  assert.deepEqual(gagne.messages.at(-1).retourQuiz.nouvellesCartesLigne, [lecon.id]);
  // Annoncée une seule fois : le quiz suivant ne la repropose pas.
  const encore = (await appel(`${url}/retours`, 'POST', corps, le('2026-10-03T11:00:00.000Z'))).data;
  assert.equal(encore.messages.at(-1).retourQuiz.nouvellesCartesLigne, undefined);
});

test('Cartes de ligne : l\'état d\'une carte se relit seul, sans calques tant qu\'elle n\'est pas prête, sans nouvelle composition', async () => {
  const { slug, lecon, declencher } = await eleveCarte('Carte-Etat');
  await avecFichier('carte-attendre', async () => {
    await declencher();
    await sonderJusqua(nbLancementsCartes, (n) => n === 1, 'Composition jamais lancée');
    const attente = (await appel(`/api/eleves/${slug}/cartes/ligne/${lecon.id}`)).data;
    assert.deepEqual([attente.carte.lecon, attente.carte.etat, attente.carte.calques], [lecon.id, 'en-composition', null]);
  });
  await sonderJusqua(async () => (await appel(`/api/eleves/${slug}/cartes/ligne/${lecon.id}`)).data.carte, (c) => c.etat === 'prete' && c.calques, 'Carte jamais prête');
  assert.equal(await nbLancementsCartes(), 1);
  assert.equal((await appel(`/api/eleves/${slug}/cartes/ligne/inconnue`)).status, 404);
});

// Composition des cartes de ligne par l'agent (#184), faux `claude` (voir faux-carte.mjs).
const nbLancementsCartes = async () => (await fs.readFile(path.join(dossier, 'lancements-carte'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).length;
const carteDe = async (slug) => JSON.parse(await fs.readFile(path.join(eleves, slug, 'cartes.json'), 'utf8')).cartes;
// Élève dont la Leçon vient de devenir Acquise : fichier de cartes déjà livré, carte non encore enregistrée ; les
// traces des compositions précédentes sont effacées. `declencher()` enregistre la carte (un calcul de Badges).
// Les tests précédents laissent parfois une composition ou une régénération partir en arrière-plan (autre Élève, même
// dossier de traces) : elle écrirait dans `lancements-carte` après son effacement, et le compte exact attendu serait faussé.
const attendreCartesAuRepos = async () => {
  const occupe = async () => {
    for (const slug of await fs.readdir(eleves).catch(() => [])) {
      const f = await fs.readFile(path.join(eleves, slug, 'cartes.json'), 'utf8').then(JSON.parse, () => null);
      if (Object.values(f?.cartes ?? {}).some((c) => ['a-composer', 'en-composition'].includes(c.etat) || c.regeneration)) return true;
      if (Object.values(f?.badges ?? {}).some((b) => b.regeneration)) return true; // régénération de Badge (#239)
    }
    return false;
  };
  for (let i = 0; i < 100 && await occupe(); i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 100)); // le dernier lancement a fini d'écrire ses traces
};
const eleveCarte = async (pseudo) => {
  await attendreCartesAuRepos();
  const { slug, lecon } = await leconAcquise(pseudo, ['2026-10-01T10:00:00.000Z', '2026-10-02T10:00:00.000Z']);
  await fs.writeFile(path.join(eleves, slug, 'cartes.json'), JSON.stringify({ version: 1, livraison: '2026-09-30T10:00:00.000Z', son: false, ecartees: [], cartes: {}, paliers: {} }));
  for (const f of ['lancements-carte', 'args-carte', 'prompt-carte']) await fs.rm(path.join(dossier, f), { force: true });
  const declencher = () => cartesDe(slug, '2026-10-03T10:00:00.000Z');
  const etat = (id = lecon.id) => sonderJusqua(() => carteDe(slug), (c) => ['prete', 'generique'].includes(c[id]?.etat), 'Carte jamais composée');
  return { slug, lecon, declencher, etat };
};

test('Carte de ligne : composée en arrière-plan par Opus, dessin filtré gardé, MISSION.md et dossier de la Leçon donnés, Coût rattaché à la Leçon', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-Compose');
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'MISSION.md'), '# Mission\nComprendre pourquoi un volcan entre en éruption.');
  await avecFichier('carte-attendre', async () => {
    const vue = await declencher(); // la réponse n'attend pas la composition
    assert.equal(vue.cartesLigne[0].etat, 'a-composer');
    await sonderJusqua(nbLancementsCartes, (n) => n === 1, 'Composition jamais lancée');
    assert.equal((await carteDe(slug))[lecon.id].etat, 'en-composition');
  });
  const carte = (await etat())[lecon.id];
  assert.equal(carte.etat, 'prete');
  assert.equal(carte.essais, 1);
  assert.equal(carte.calques.length, 3);
  assert.match(carte.calques[0], new RegExp(`id="${lecon.id}-ciel"`));
  assert.deepEqual([carte.style, carte.idee, carte.intitules], ['moment', null, ['Cratères', 'Magma', 'Éruptions']]);
  assert.match(carte.ajout, /var\(--il-or\)/);
  assert.equal(carte.versions, undefined);
  const args = await fs.readFile(path.join(dossier, 'args-carte'), 'utf8');
  assert.match(args, /--model\nopus\n/);
  assert.match(args, /--effort\nlow\n/);
  assert.match(args, /--fallback-model\nsonnet\n/);
  assert.ok(args.includes(`--add-dir\n${path.join(eleves, slug, 'lecons', lecon.id)}\n`), 'dossier de la Leçon en lecture');
  assert.match(args, /--disallowedTools\nBash,PowerShell,Write,Edit/);
  const prompt = await fs.readFile(path.join(dossier, 'prompt-carte'), 'utf8');
  assert.ok(prompt.includes(`Identifiant de la carte : ${lecon.id}`));
  assert.match(prompt, /Sujet : Les volcans/);
  assert.match(prompt, /var\(--ligne-sciences\)/);
  assert.match(prompt, /Nommer les parties d’un volcan ; Expliquer une éruption ; Situer trois volcans/);
  assert.match(prompt, /Comprendre pourquoi un volcan entre en éruption/);
  assert.doesNotMatch(prompt, /Style imposé/);
  // Le Coût du tour est rattaché à la Leçon, avec son type de tâche.
  const couts = (await appel(`/api/eleves/${slug}/couts`)).data;
  const lecture = couts.lecons.find((l) => l.id === lecon.id);
  assert.equal(lecture.parTache.carte.tours, 1);
  assert.equal(lecture.parTache.carte.coutUsd, 0.5);
  assert.equal(couts.parTache.carte.tours, 1);
  // La carte est à retourner, et ne se recompose pas.
  assert.deepEqual((await declencher()).aRetourner.filter((c) => c.type === 'ligne'), [{ type: 'ligne', id: lecon.id }]);
  await pause();
  assert.equal(await nbLancementsCartes(), 1);
});

test('Carte de ligne : un SVG refusé est un échec ; deux tentatives au plus, la seconde seulement après un échec', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-Refusee');
  await avecFichier('carte-premiere-refusee', async () => {
    await declencher();
    assert.equal((await etat())[lecon.id].etat, 'prete');
  });
  assert.equal(await nbLancementsCartes(), 2); // refusée, puis acceptée
  assert.equal((await carteDe(slug))[lecon.id].essais, 2);
  assert.equal((await appel(`/api/eleves/${slug}/couts`)).data.parTache.carte.tours, 2); // chaque tour compte
});

test('Carte de ligne : deux échecs donnent la scène générique, sans troisième appel à l\'agent', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-Generique');
  await avecFichier('carte-refusee', async () => {
    await declencher();
    assert.equal((await etat())[lecon.id].etat, 'generique');
  });
  assert.equal(await nbLancementsCartes(), 2);
  const carte = (await carteDe(slug))[lecon.id];
  assert.equal(carte.calques.length, 4); // la scène générique : 4 plans de papier découpé
  assert.equal(carte.style, 'papier');
  assert.deepEqual((await cartesDe(slug, '2026-10-03T11:00:00.000Z')).aRetourner.filter((c) => c.type === 'ligne'), [{ type: 'ligne', id: lecon.id }]); // retournable
  await pause();
  assert.equal(await nbLancementsCartes(), 2);
});

test('Carte de ligne : la scène générique n\'a pas d\'intitulés, la vue en donne la coupe du titre de chaque Objectif (#302)', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-Repli');
  await avecFichier('carte-refusee', async () => {
    await declencher();
    assert.equal((await etat())[lecon.id].etat, 'generique');
  });
  const fichier = path.join(eleves, slug, 'cartes.json');
  assert.deepEqual((await carteDe(slug))[lecon.id].intitules ?? [], []);
  const vue = (await appel(`/api/eleves/${slug}/badges`)).data.cartesLigne.find((c) => c.lecon === lecon.id);
  assert.deepEqual(vue.intitules, ['Nommer les parties d’un…', 'Expliquer une éruption', 'Situer trois volcans']);
  assert.deepEqual((await appel(`/api/eleves/${slug}/cartes/ligne/${lecon.id}`)).data.carte.intitules, vue.intitules);
  assert.deepEqual((await carteDe(slug))[lecon.id].intitules ?? [], [], `${fichier} : rien n'est écrit`);
});

test('Carte de ligne : une panne de l\'agent est un échec de la tentative, deux pannes donnent la scène générique', async () => {
  const { lecon, declencher, etat } = await eleveCarte('Carte-Panne');
  await avecFichier('carte-echouer', async () => {
    await declencher();
    assert.equal((await etat())[lecon.id].etat, 'generique');
  });
  assert.equal(await nbLancementsCartes(), 2);
});

test('Carte de ligne : après les tâches de Séance seulement, sans bloquer la Séance', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-Apres-Seance');
  const autre = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les pyramides' })).data);
  await fs.rm(path.join(dossier, `demarre-${autre.id}`), { force: true });
  await avecFichier('lent', async () => {
    const tour = appel(`/api/eleves/${slug}/lecons/${autre.id}/messages`, 'POST', { texte: 'Encore' });
    await sonderJusqua(() => existe(path.join(dossier, `demarre-${autre.id}`)), (d) => d, 'Tour jamais démarré');
    await declencher(); // une Séance travaille : la carte attend
    await pause(400);
    assert.equal(await nbLancementsCartes(), 0);
    assert.equal((await carteDe(slug))[lecon.id].etat, 'a-composer');
    assert.equal((await appel(`/api/eleves/${slug}`)).status, 200); // l'Élève n'est pas bloqué
    await fs.rm(path.join(dossier, 'lent'), { force: true });
    assert.equal((await tour).status, 200);
  });
  assert.equal((await etat())[lecon.id].etat, 'prete'); // la Séance finie, la composition part
  assert.equal(await nbLancementsCartes(), 1);
});

test('Carte de ligne : une seule composition à la fois par Élève, dans l\'ordre', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-Une-Seule');
  const dates = ['2026-10-01T10:00:00.000Z', '2026-10-02T10:00:00.000Z'];
  const seconde = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les pyramides' })).data);
  for (const date of dates) await appel(`/api/eleves/${slug}/lecons/${seconde.id}/scores`, 'POST', { score: 100, page: '0001-volcans.html', objectifs: [1, 2, 3] }, le(date));
  await fs.writeFile(path.join(eleves, slug, 'lecons', seconde.id, 'questions.json'), JSON.stringify(banqueParObjectif(dates)));
  await avecFichier('carte-attendre', async () => {
    await declencher(); // deux Leçons Acquises : deux cartes « à composer »
    await sonderJusqua(nbLancementsCartes, (n) => n === 1, 'Composition jamais lancée');
    await pause(400);
    assert.equal(await nbLancementsCartes(), 1); // une seule à la fois
    assert.deepEqual(Object.values(await carteDe(slug)).map((c) => c.etat).sort(), ['a-composer', 'en-composition']);
  });
  await etat(lecon.id);
  await etat(seconde.id);
  assert.equal(await nbLancementsCartes(), 2);
});

// Régénération d'une carte de ligne (#237) : un clic ajoute une version, jamais de scène générique, un tour à la fois.
const regenerer = (slug, id) => appel(`/api/eleves/${slug}/parent/cartes/regeneration`, 'POST', { id });
const versionsDe = async (slug, id) => { const c = (await carteDe(slug))[id]; return [c.versions?.length ?? 1, c.versionActive ?? 1, c.regeneration]; };

test('Régénérer : ajoute une version avec la même consigne, sans changer l\'active, Coût compté', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-Regenere');
  await declencher();
  await etat();
  const avant = (await carteDe(slug))[lecon.id].calques;
  const prompt = await fs.readFile(path.join(dossier, 'prompt-carte'), 'utf8');
  assert.deepEqual((await regenerer(slug, lecon.id)).data, { statut: 'demandee' });
  await sonderJusqua(() => versionsDe(slug, lecon.id), ([n, , r]) => n === 2 && !r, 'Version jamais ajoutée');
  const carte = (await carteDe(slug))[lecon.id];
  assert.deepEqual([carte.versions.map((v) => v.numero), carte.versionActive, carte.calques], [[1, 2], 1, avant]);
  assert.equal(await fs.readFile(path.join(dossier, 'prompt-carte'), 'utf8'), prompt, 'même consigne');
  assert.equal((await appel(`/api/eleves/${slug}/couts`)).data.parTache.carte.tours, 2);
  assert.equal(carte.cout.tours, 2);
  const vue = (await appel(`/api/eleves/${slug}/parent`)).data.cartes.lignes[0];
  assert.deepEqual([vue.versions.length, vue.versionActive, vue.regeneration, vue.echecRegeneration], [2, 1, false, false]);
  assert.equal((await regenerer(slug, 'inconnue')).status, 404);
});

test('Régénérer avec un style imposé : le style part à l\'agent, la version le garde, un style inconnu est refusé', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-Regen-Style');
  await declencher();
  await etat();
  const refuse = await appel(`/api/eleves/${slug}/parent/cartes/regeneration`, 'POST', { id: lecon.id, style: 'affiche' });
  assert.equal(refuse.status, 400);
  assert.deepEqual((await appel(`/api/eleves/${slug}/parent/cartes/regeneration`, 'POST', { id: lecon.id, style: 'libre' })).data, { statut: 'demandee' });
  await sonderJusqua(() => versionsDe(slug, lecon.id), ([n, , r]) => n === 2 && !r, 'Version jamais ajoutée');
  assert.match(await fs.readFile(path.join(dossier, 'prompt-carte'), 'utf8'), /Style imposé : `libre`/);
  const carte = (await carteDe(slug))[lecon.id];
  assert.deepEqual([carte.versions[1].style, carte.versions[1].idee, carte.versionActive], ['libre', 'Un phare dans la tempête', 1]);
  const vue = (await appel(`/api/eleves/${slug}/parent`)).data.cartes.lignes[0];
  assert.deepEqual(vue.versions.map((v) => [v.numero, v.style, v.idee]), [[1, 'moment', null], [2, 'libre', 'Un phare dans la tempête']]);
});

test('Régénérer : un tour à la fois, la carte est « en composition » dans la galerie le temps du tour', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-Regen-Un');
  await declencher();
  await etat();
  await avecFichier('carte-attendre', async () => {
    await regenerer(slug, lecon.id);
    await sonderJusqua(nbLancementsCartes, (n) => n === 2, 'Régénération jamais lancée');
    assert.equal((await appel(`/api/eleves/${slug}/parent`)).data.cartes.lignes[0].regeneration, true);
    assert.deepEqual((await regenerer(slug, lecon.id)).data, { statut: 'deja' });
    await pause(300);
    assert.equal(await nbLancementsCartes(), 2);
  });
  await sonderJusqua(() => versionsDe(slug, lecon.id), ([n, , r]) => n === 2 && !r, 'Version jamais ajoutée');
  assert.equal(await nbLancementsCartes(), 2);
});

test('Régénérer : deux échecs, version active inchangée, parent averti, aucune scène générique ; une demande suivante efface l\'avertissement', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-Regen-Echec');
  await declencher();
  await etat();
  await avecFichier('carte-refusee', async () => {
    await regenerer(slug, lecon.id);
    await sonderJusqua(async () => (await appel(`/api/eleves/${slug}/parent`)).data.cartes.lignes[0], (l) => l.echecRegeneration, 'Échec jamais signalé');
  });
  const carte = (await carteDe(slug))[lecon.id];
  assert.deepEqual([carte.etat, carte.versions ?? null, carte.regeneration], ['prete', null, undefined]);
  assert.equal(await nbLancementsCartes(), 3); // composition + deux essais de régénération
  assert.equal((await appel(`/api/eleves/${slug}/couts`)).data.parTache.carte.tours, 3); // chaque tour compte
  await regenerer(slug, lecon.id);
  await sonderJusqua(() => versionsDe(slug, lecon.id), ([n, , r]) => n === 2 && !r, 'Version jamais ajoutée');
  assert.equal((await appel(`/api/eleves/${slug}/parent`)).data.cartes.lignes[0].echecRegeneration, false);
});

// Régénération d'une carte de Badge (#239) : type de tâche « carteBadge », même file et mêmes règles que les cartes de ligne.
const regenererBadge = (slug, id) => appel(`/api/eleves/${slug}/parent/cartes/badge-regeneration`, 'POST', { id });
const badgesDe = async (slug) => JSON.parse(await fs.readFile(path.join(eleves, slug, 'cartes.json'), 'utf8')).badges ?? {};
const eleveBadge = async (pseudo) => {
  await attendreCartesAuRepos();
  const slug = (await appel('/api/eleves', 'POST', { pseudo, age: 11, niveau: 'Primaire 6' })).data.slug;
  await fs.writeFile(path.join(eleves, slug, 'cartes.json'), JSON.stringify({ version: 1, livraison: '2026-09-30T10:00:00.000Z', son: false, ecartees: [], cartes: {}, paliers: {} }));
  for (const f of ['lancements-carte', 'args-carte', 'prompt-carte']) await fs.rm(path.join(dossier, f), { force: true });
  const fini = (id, n) => sonderJusqua(async () => (await badgesDe(slug))[id], (e) => e && !e.regeneration && (e.versions?.length === n || e.echecRegeneration), 'Régénération de Badge jamais finie');
  return { slug, fini };
};

test('Régénérer un Badge : ajoute une version de Famille avec la Trousse de Badge, sans changer l\'active, Coût compté', async () => {
  const { slug, fini } = await eleveBadge('Badge-Regenere');
  assert.deepEqual((await regenererBadge(slug, 'memoire')).data, { statut: 'demandee' });
  await fini('memoire', 1);
  const prompt = await fs.readFile(path.join(dossier, 'prompt-carte'), 'utf8');
  assert.match(prompt, /Identifiant de la carte : memoire/);
  assert.match(prompt, /Famille de Badges/);
  assert.match((await fs.readFile(path.join(dossier, 'args-carte'), 'utf8')), /AUCUNE station/); // la Trousse de Badge est la consigne système
  assert.match((await fs.readFile(path.join(dossier, 'args-carte'), 'utf8')), /sonnet/);
  const e = (await badgesDe(slug)).memoire;
  assert.deepEqual([e.versions.map((v) => v.numero), e.versionActive, e.regeneration], [[2], 1, undefined]);
  assert.deepEqual(Object.keys(e.versions[0].calques), ['l1', 'l2', 'heros']);
  const couts = (await appel(`/api/eleves/${slug}/couts`)).data;
  assert.equal(couts.parTache.carteBadge.tours, 1);
  assert.equal(couts.parTache.carteBadge.coutUsd, 0.5);
  const vue = (await appel(`/api/eleves/${slug}/parent`)).data.cartes.badges.find((b) => b.id === 'memoire');
  assert.deepEqual([vue.versions.map((v) => v.numero), vue.versionActive, vue.regeneration, vue.echecRegeneration, vue.cout], [[1, 2], 1, false, false, { coutUsd: 0.5, tours: 1 }]);
  // La version choisie est celle de l'Élève ; la version 1 et la régénération suivante restent dans la galerie.
  assert.equal((await appel(`/api/eleves/${slug}/parent/cartes/badge-version`, 'POST', { id: 'memoire', version: 2 })).data.statut, 'choisie');
  assert.deepEqual((await regenererBadge(slug, 'memoire')).data, { statut: 'demandee' });
  await fini('memoire', 2);
  const apres = (await badgesDe(slug)).memoire;
  assert.deepEqual([apres.versions.map((v) => v.numero), apres.versionActive, apres.couts.length], [[2, 3], 2, 2]);
  assert.equal((await regenererBadge(slug, 'inconnu')).status, 404);
});

test('Régénérer un Badge surprise : même chemin, une version de plus', async () => {
  const { slug, fini } = await eleveBadge('Badge-Surprise');
  assert.equal((await regenererBadge(slug, 'content-de-te-revoir')).data.statut, 'demandee');
  await fini('content-de-te-revoir', 1);
  assert.match(await fs.readFile(path.join(dossier, 'prompt-carte'), 'utf8'), /badge surprise/);
});

test('Régénérer un Badge : un seul tour à la fois par Élève, les autres attendent leur tour', async () => {
  const { slug, fini } = await eleveBadge('Badge-Un-Tour');
  await avecFichier('carte-attendre', async () => {
    await regenererBadge(slug, 'memoire');
    await sonderJusqua(nbLancementsCartes, (n) => n === 1, 'Régénération jamais lancée');
    assert.equal((await appel(`/api/eleves/${slug}/parent`)).data.cartes.badges.find((b) => b.id === 'memoire').regeneration, true);
    assert.deepEqual((await regenererBadge(slug, 'memoire')).data, { statut: 'deja' });
    assert.deepEqual((await regenererBadge(slug, 'curieux')).data, { statut: 'demandee' });
    await pause(300);
    assert.equal(await nbLancementsCartes(), 1, 'le second badge attend la fin du premier');
  });
  await fini('memoire', 1);
  await fini('curieux', 1);
  assert.equal(await nbLancementsCartes(), 2);
});

test('Régénérer un Badge : deux échecs, version active inchangée, parent averti, Coût des deux tours compté ; une demande suivante efface l\'avertissement', async () => {
  const { slug, fini } = await eleveBadge('Badge-Echec');
  await avecFichier('carte-refusee', async () => {
    await regenererBadge(slug, 'memoire');
    await sonderJusqua(async () => (await appel(`/api/eleves/${slug}/parent`)).data.cartes.badges.find((b) => b.id === 'memoire'), (b) => b.echecRegeneration && !b.regeneration, 'Échec jamais signalé');
  });
  const e = (await badgesDe(slug)).memoire;
  assert.deepEqual([e.versions, e.versionActive, e.regeneration], [[], 1, undefined]);
  assert.equal(await nbLancementsCartes(), 2); // deux essais, aucun repli générique
  assert.equal((await appel(`/api/eleves/${slug}/couts`)).data.parTache.carteBadge.tours, 2);
  assert.deepEqual((await appel(`/api/eleves/${slug}/badges`)).data.calquesBadge ?? {}, {});
  await regenererBadge(slug, 'memoire');
  await fini('memoire', 1);
  assert.equal((await appel(`/api/eleves/${slug}/parent`)).data.cartes.badges.find((b) => b.id === 'memoire').echecRegeneration, false);
});

test('Régénérer un Badge : une panne de l\'agent compte aussi comme essai raté', async () => {
  const { slug } = await eleveBadge('Badge-Panne');
  await avecFichier('carte-echouer', async () => {
    await regenererBadge(slug, 'curieux');
    await sonderJusqua(async () => (await badgesDe(slug)).curieux, (e) => e?.echecRegeneration, 'Échec jamais signalé');
  });
  assert.equal(await nbLancementsCartes(), 2);
  assert.equal((await badgesDe(slug)).curieux.versions.length, 0);
});

test('Régénérer : refusé pour une Leçon supprimée, dont les versions restent choisissables', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-Regen-Supp');
  await declencher();
  await etat();
  await regenerer(slug, lecon.id);
  await sonderJusqua(() => versionsDe(slug, lecon.id), ([n, , r]) => n === 2 && !r, 'Version jamais ajoutée');
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}/archivage`, 'POST');
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'DELETE');
  const lancements = await nbLancementsCartes();
  assert.equal((await regenerer(slug, lecon.id)).status, 409);
  assert.equal(await nbLancementsCartes(), lancements);
  assert.equal((await appel(`/api/eleves/${slug}/parent/cartes/version`, 'POST', { id: lecon.id, version: 2 })).data.statut, 'choisie');
  assert.equal((await appel(`/api/eleves/${slug}/parent`)).data.cartes.lignes[0].leconSupprimee, true);
});

test('Cartes de ligne : une Leçon déjà Acquise à la livraison est écartée, même si elle redescend puis redevient Acquise', async () => {
  const { slug, url } = await leconAcquise('Cartes-Ecartee', ['2026-10-01T10:00:00.000Z', '2026-10-02T10:00:00.000Z']);
  assert.deepEqual((await cartesDe(slug, '2026-10-03T10:00:00.000Z')).cartesLigne, []); // livraison : déjà Acquise
  assert.equal((await appel(url, 'GET', undefined, le('2027-03-01T10:00:00.000Z'))).data.maitrise.palier !== 'acquis', true);
  assert.deepEqual((await cartesDe(slug, '2027-03-01T10:00:00.000Z')).cartesLigne, []);
  // Elle redevient Acquise (nouveaux quiz réussis, Questions rejouées) : toujours aucune carte.
  const dates = ['2027-03-02T10:00:00.000Z', '2027-03-03T10:00:00.000Z'];
  for (const date of dates) await appel(`${url}/scores`, 'POST', { score: 100, page: '0001-volcans.html', objectifs: [1, 2, 3] }, le(date));
  await fs.writeFile(path.join(eleves, slug, 'lecons', url.split('/').pop(), 'questions.json'), JSON.stringify(banqueParObjectif(dates)));
  assert.equal((await appel(url, 'GET', undefined, le('2027-03-04T10:00:00.000Z'))).data.maitrise.palier, 'acquis');
  assert.deepEqual((await cartesDe(slug, '2027-03-04T10:00:00.000Z')).cartesLigne, []);
  const fichier = JSON.parse(await fs.readFile(path.join(eleves, slug, 'cartes.json'), 'utf8'));
  assert.equal(fichier.ecartees.length, 1);
  assert.deepEqual(fichier.cartes, {});
});

test('Cartes : le carillon est éteint par défaut, se règle (vrai ou faux seulement) et se retrouve dans Mes badges', async () => {
  const { slug } = await eleveRevisions('Cartes-Son', 1);
  const son = (corps) => appel(`/api/eleves/${slug}/cartes/son`, 'PUT', corps, le('2026-11-03T12:00:00.000Z'));
  assert.deepEqual((await appel(`/api/eleves/${slug}/cartes/son`, 'GET')).data, { son: false });
  assert.deepEqual((await son({ son: true })).data, { son: true });
  assert.equal((await appel(`/api/eleves/${slug}/cartes/son`, 'GET')).data.son, true);
  assert.equal((await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le('2026-11-03T13:00:00.000Z'))).data.son, true);
  assert.equal((await son({ son: 'oui' })).status, 400);
  assert.deepEqual((await son({ son: false })).data, { son: false });
  assert.equal((await appel('/api/eleves/personne-ici/cartes/son', 'GET')).status, 404);
});

test('Cartes de ligne : la Leçon qui devient Acquise au tout premier quiz donne sa carte', async () => {
  const { slug, lecon, url } = await leconAcquise('Cartes-Premier-Quiz', ['2026-10-01T10:00:00.000Z']);
  const dates = ['2026-10-01T10:00:00.000Z', '2026-10-02T10:00:00.000Z'];
  await fs.rm(path.join(eleves, slug, 'cartes.json'), { force: true }); // jamais calculé avant ce quiz
  const corps = { score: 100, page: '0001-volcans.html', objectifs: [1, 2, 3] };
  assert.equal((await appel(`${url}/scores`, 'POST', corps, le(dates[1]))).status, 201);
  // Les réponses de ce quiz entrent dans la Banque : la Leçon devient Acquise pendant ce quiz.
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'questions.json'), JSON.stringify(banqueParObjectif(dates)));
  assert.equal((await appel(`${url}/retours`, 'POST', corps, le(dates[1]))).status, 200);
  const fichier = JSON.parse(await fs.readFile(path.join(eleves, slug, 'cartes.json'), 'utf8'));
  assert.deepEqual(fichier.ecartees, []);
  assert.deepEqual(Object.keys(fichier.cartes), [lecon.id]);
});

test('Cartes : régler le carillon ne fixe pas la livraison ; le premier calcul la fixe ensuite en gardant le son', async () => {
  const { slug, url } = await leconAcquise('Cartes-Son-Seul', []);
  assert.equal(await existe(path.join(eleves, slug, 'cartes.json')), false);
  assert.equal((await appel(`/api/eleves/${slug}/cartes/son`, 'PUT', { son: true }, le('2026-10-03T10:00:00.000Z'))).status, 200);
  let fichier = JSON.parse(await fs.readFile(path.join(eleves, slug, 'cartes.json'), 'utf8'));
  assert.deepEqual([fichier.livraison, fichier.son, fichier.ecartees, fichier.cartes], [null, true, [], {}]);
  await appel(`${url}/scores`, 'POST', { score: 100, page: '0001-volcans.html', objectifs: [1, 2, 3] }, le('2026-10-04T10:00:00.000Z'));
  fichier = JSON.parse(await fs.readFile(path.join(eleves, slug, 'cartes.json'), 'utf8'));
  assert.equal(fichier.livraison, '2026-10-04T10:00:00.000Z');
  assert.equal(fichier.son, true);
});

test('Cartes : les Paliers d\'avant la livraison sont visibles d\'emblée, les suivants à retourner ; ouvrir Mes badges ne les retourne pas', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Cartes-Paliers', 1); // lundi 2 novembre : une page terminée
  const badgesAvant = path.join(eleves, slug, 'badges.json');
  await quizDuJour(slug, lecon, '2026-11-03T12:00:00.000Z'); // le fichier de Badges existe : pas de Palier encore
  const avant = (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le('2026-11-03T13:00:00.000Z'))).data;
  assert.deepEqual(avant.aRetourner, []);
  const contenuAvant = await fs.readFile(badgesAvant, 'utf8');
  await quizDuJour(slug, lecon, '2026-11-04T12:00:00.000Z'); // Régulier bronze, gagné après la livraison
  const vue = (await appel(`/api/eleves/${slug}/badges?ouverture=1`, 'GET', undefined, le('2026-11-04T13:00:00.000Z'))).data;
  assert.deepEqual(vue.aRetourner, [{ type: 'palier', id: 'regulier', palier: 'bronze' }]);
  // Ouvrir Mes badges n'efface pas la carte à retourner.
  assert.equal((await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le('2026-11-04T13:01:00.000Z'))).data.aRetourner.length, 1);
  assert.notEqual(await fs.readFile(badgesAvant, 'utf8'), contenuAvant); // le fichier de Badges garde sa forme (voir plus bas)
  const retourner = (corps, date = '2026-11-05T09:00:00.000Z') => appel(`/api/eleves/${slug}/cartes/retournement`, 'POST', corps, le(date));
  assert.equal((await retourner({ type: 'palier', id: 'regulier', palier: 'bronze' })).status, 200);
  assert.equal((await retourner({ type: 'palier', id: 'regulier', palier: 'bronze' }, '2026-11-06T09:00:00.000Z')).status, 200); // idempotent
  const fichier = JSON.parse(await fs.readFile(path.join(eleves, slug, 'cartes.json'), 'utf8'));
  assert.equal(fichier.paliers['regulier/bronze'].retourne, '2026-11-05T09:00:00.000Z');
  assert.deepEqual((await cartesDe(slug, '2026-11-06T10:00:00.000Z')).aRetourner, []);
  assert.equal((await retourner({ type: 'palier', id: 'regulier', palier: 'diamant' })).status, 404);
  assert.equal((await retourner({ type: 'ligne', id: 'inconnue' })).status, 404);
  assert.equal((await appel('/api/eleves/personne-ici/cartes/retournement', 'POST', { type: 'ligne', id: 'x' })).status, 404);
});

test('Cartes : les Paliers déjà gagnés à la livraison sont visibles sans retournement ; le fichier de Badges est inchangé', async () => {
  const { slug, lecons } = await eleveRevisions('Cartes-Anciens', 1);
  for (const jour of ['03', '04']) await appel(`/api/eleves/${slug}/lecons/${lecons[0].id}/scores`, 'POST', { score: 90, page: '0002-volcans.html' }, le(`2026-11-${jour}T12:00:00.000Z`));
  await fs.rm(path.join(eleves, slug, 'cartes.json'), { force: true }); // l'historique date d'avant les cartes
  const vue = (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le('2026-11-10T12:00:00.000Z'))).data;
  assert.equal(vue.collection.find((b) => b.id === 'regulier').palier, 'bronze');
  assert.deepEqual(vue.aRetourner, []);
  const badges = JSON.parse(await fs.readFile(path.join(eleves, slug, 'badges.json'), 'utf8'));
  assert.deepEqual(Object.keys(badges.badges.regulier.bronze).sort(), ['ajoute', 'jour']); // aucune migration
});

test('Badges : Élève inconnu', async () => {
  assert.equal((await appel('/api/eleves/personne-ici/badges')).status, 404);
});

// Badges surprise (#97) : cachés dans Mes badges tant qu'ils ne sont pas obtenus.
test('Badges surprise : « Mission élargie » quand le prof ajoute des Objectifs à une Leçon libre, pas sinon', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Mission-Test', age: 10, niveau: 'Primaire 5' })).status, 201);
  const slug = 'mission-test';
  const url = `/api/eleves/${slug}/badges`;
  // Premier tour : la Leçon reçoit ses trois Objectifs (pas un élargissement).
  const lecon = await avecFichier('objectifs', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les volcans' }, le('2026-11-02T12:00:00.000Z'))).data);
  const messageLe = (date) => appel(`/api/eleves/${slug}/lecons/${lecon.id}/messages`, 'POST', { texte: 'Encore !' }, le(date));
  await avecFichier('objectifs', () => messageLe('2026-11-03T12:00:00.000Z')); // mêmes Objectifs
  assert.equal(badgeDe((await appel(url, 'GET', undefined, le('2026-11-03T13:00:00.000Z'))).data, 'mission-elargie'), undefined);
  await avecFichier('objectifs-elargis', () => messageLe('2026-11-04T12:00:00.000Z'));
  const vue = (await appel(url, 'GET', undefined, le('2026-11-04T13:00:00.000Z'))).data;
  const mission = { id: 'mission-elargie', emoji: '🗺️', nom: 'Mission élargie', phrase: 'Tu as élargi ta mission avec de nouveaux Objectifs.', surprise: true, palier: 'unique', jour: '2026-11-04' };
  assert.deepEqual(badgeDe(vue, 'mission-elargie'), mission);
  assert.deepEqual(vue.nouveaux, [{ id: 'mission-elargie', emoji: '🗺️', nom: 'Mission élargie', palier: 'unique', jour: '2026-11-04' }]);
  const journal = (await fs.readFile(path.join(eleves, slug, 'evenements.jsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
  assert.deepEqual(journal.filter((e) => e.type === 'mission-elargie'), [{ type: 'mission-elargie', date: '2026-11-04T12:00:00.000Z', lecon: lecon.id }]);
});

test('Badges surprise : attribués d\'office d\'après l\'historique (« Content de te revoir », « Prêt pour le contrôle »)', async () => {
  // Lundi 2 novembre : une page terminée ; 15 jours sans rien ; mercredi 18 : une Révision du jour, veille d'un contrôle.
  const { slug, lecons: [lecon] } = await eleveRevisions('Surprise-Office', 1);
  const etatFile = path.join(eleves, slug, 'lecons', lecon.id, 'etat.json');
  const etat = JSON.parse(await fs.readFile(etatFile, 'utf8'));
  await fs.writeFile(etatFile, JSON.stringify({ ...etat, mode: 'revision', dateControle: '2026-11-19' }));
  const questionsFile = path.join(eleves, slug, 'lecons', lecon.id, 'questions.json');
  const questions = JSON.parse(await fs.readFile(questionsFile, 'utf8'));
  Object.values(questions)[0].journal.push({ date: '2026-11-18T12:00:00.000Z', juste: true, origine: 'revision' });
  await fs.writeFile(questionsFile, JSON.stringify(questions));
  const vue = (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le('2026-11-20T12:00:00.000Z'))).data;
  assert.equal(badgeDe(vue, 'content-de-te-revoir')?.jour, '2026-11-18');
  assert.equal(badgeDe(vue, 'pret-pour-le-controle')?.jour, '2026-11-18');
  assert.equal(badgeDe(vue, 'mission-elargie'), undefined);
  assert.deepEqual(vue.nouveaux, []);
  await aucunClaudeLance([lecon]);
});

// Étoiles par Page de leçon (#91, #92) : une au plus par page, annoncées par le Retour de quiz qui les gagne.
// `quizDePage` : comme l'écran, le score s'enregistre, puis le Retour de quiz ; renvoie la Leçon lue après le Retour.
const quizDePage = async (slug, lecon, corps, entetes = {}) => {
  const url = `/api/eleves/${slug}/lecons/${lecon.id}`;
  await appel(`${url}/scores`, 'POST', corps, entetes);
  return (await appel(`${url}/retours`, 'POST', corps, entetes)).data;
};
const resumeLecon = async (slug, lecon) => (await appel(`/api/eleves/${slug}/lecons`)).data.find((l) => l.id === lecon.id);
// Ouvre la phase Réviser directement dans l'état de la Leçon.
const enRevisant = async (slug, lecon) => {
  const fichier = path.join(eleves, slug, 'lecons', lecon.id, 'etat.json');
  const etat = JSON.parse(await fs.readFile(fichier, 'utf8'));
  await fs.writeFile(fichier, JSON.stringify({ ...etat, reviserEnCours: true }));
};

test('Leçon libre : une Étoile par page (un Dépassement réussi ne rapporte pas de Fusée), annoncée une seule fois, pas une deuxième quand le quiz est refait', async () => {
  const { slug } = await eleveRevisions('Etoiles-Libre', 0);
  const lecon = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'Les volcans' })).data;
  assert.equal(lecon.etoiles, 0);
  assert.equal('fusees' in lecon, false);

  // Pré-test réussi avec Dépassement : pas d'Étoile.
  const pretest = await quizDePage(slug, lecon, { score: 100, page: '0001-a.html', bonus: { reussies: 3, total: 3 }, pretest: true });
  assert.equal(pretest.etoiles, 0);

  // Page 1 réussie avec Dépassement : une Étoile annoncée, le Dépassement salué, pas de Fusée.
  const premier = await quizDePage(slug, lecon, { score: 90, page: '0001-a.html', bonus: { reussies: 2, total: 3 } });
  assert.equal(premier.etoiles, 1);
  assert.deepEqual(premier.messages.at(-1).retourQuiz.nouvellesEtoiles, ['page']);
  assert.match(premier.messages.at(-1).texte, /⭐ Nouvelle Étoile : page réussie !/);
  assert.match(premier.messages.at(-1).texte, /🚀 Dépassement réussi/);
  assert.doesNotMatch(premier.messages.at(-1).texte, /Fusée/);

  // Même page refaite : rien de plus, rien d'annoncé.
  const refait = await quizDePage(slug, lecon, { score: 100, page: '0001-a.html', bonus: { reussies: 3, total: 3 } });
  assert.equal(refait.etoiles, 1);
  assert.equal(refait.messages.at(-1).retourQuiz.nouvellesEtoiles, undefined);
  assert.doesNotMatch(refait.messages.at(-1).texte, /Étoile|Fusée/);

  // Page 2 : réussie sans Dépassement, une Étoile seulement.
  const deuxieme = await quizDePage(slug, lecon, { score: 80, page: '0002-b.html' });
  assert.equal(deuxieme.etoiles, 2);
  assert.match(deuxieme.messages.at(-1).texte, /Nouvelle Étoile/);
  assert.doesNotMatch(deuxieme.messages.at(-1).texte, /Fusée/);
  const resume = await resumeLecon(slug, lecon);
  assert.equal(resume.etoiles, 2);
});

test('Leçon libre : Étoiles datées par page, quiz faits en Révisant exclus', async () => {
  const { slug } = await eleveRevisions('Pages-Datees', 0);
  const lecon = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'Les volcans' })).data;
  await quizDePage(slug, lecon, { score: 90, page: '0001-a.html', bonus: { reussies: 2, total: 3 } }, le('2026-11-02T12:00:00.000Z'));
  await quizDePage(slug, lecon, { score: 85, page: '0002-b.html' }, le('2026-11-03T12:00:00.000Z'));
  await enRevisant(slug, lecon);
  const revise = await quizDePage(slug, lecon, { score: 100, page: '0003-c.html', bonus: { reussies: 3, total: 3 } }, le('2026-11-04T12:00:00.000Z'));
  // Chaque Étoile au jour du quiz qui l'a gagnée, rien pour le quiz fait en Révisant (calendrier de Mes badges).
  const { calendrier } = (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le('2026-11-04T13:00:00.000Z'))).data;
  assert.deepEqual(calendrier.jours.map(({ jour, gains }) => ({ jour, gains: Object.keys(gains).sort(), etoiles: gains.etoiles })), [
    // Plus, chaque jour, l'Étoile de l'Objectif du jour atteint (#243), qui appartient à l'Élève, pas à la Leçon.
    ...[['2026-11-02', 2], ['2026-11-03', 2], ['2026-11-04', 1]].map(([jour, etoiles]) => ({ jour, gains: ['etoiles', 'paliers'], etoiles })),
  ]);
  assert.doesNotMatch(revise.messages.at(-1).texte, /Nouvelle Étoile|Fusée/);
});

test('Leçon de révision : le premier Dépassement réussi rapporte l\'Étoile « questions bonus réussies », sans Fusée', async () => {
  const { slug } = await eleveRevisions('Depassement-Revision', 0);
  const lecon = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { fichiers: [{ nom: 'lecon.pdf', data: PDF }] })).data;
  assert.deepEqual(lecon.etoiles, { quiz: false, bonus: false, defi: false });
  const premier = await quizDePage(slug, lecon, { score: 60, page: '0001-a.html', bonus: { reussies: 2, total: 3 } });
  assert.deepEqual(premier.etoiles, { quiz: false, bonus: true, defi: false });
  assert.deepEqual(premier.messages.at(-1).retourQuiz.nouvellesEtoiles, ['bonus']);
  assert.match(premier.messages.at(-1).texte, /⭐ Nouvelle Étoile : questions bonus réussies !/);
  assert.doesNotMatch(premier.messages.at(-1).texte, /Fusée/);
});

test('Étoiles : un ancien historique compte d\'emblée, sans annonce rétroactive', async () => {
  const { slug } = await eleveRevisions('Historique-Pages', 0);
  const lecon = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'Les volcans' })).data;
  const fichier = path.join(eleves, slug, 'lecons', lecon.id, 'etat.json');
  const etat = JSON.parse(await fs.readFile(fichier, 'utf8'));
  // Anciens scores sans page, chacun déjà commenté par un Retour de quiz.
  etat.scores = [
    { score: 90, date: '2026-09-01T10:00:00.000Z', bonus: { reussies: 2, total: 3 } },
    { score: 85, date: '2026-09-02T10:00:00.000Z' },
  ];
  etat.scoresCommentes = 2;
  await fs.writeFile(fichier, JSON.stringify(etat));
  const lue = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`)).data;
  assert.equal(lue.etoiles, 2);
  // Le quiz suivant n'annonce que ce qu'il gagne.
  const suivant = await quizDePage(slug, lecon, { score: 50, page: '0001-a.html' });
  assert.doesNotMatch(suivant.messages.at(-1).texte, /Nouvelle Étoile|Fusée/); // seule l'Étoile de l'Objectif du jour (#243)
});

// Étoile de la Révision du jour (#94) : quand l'Élève a répondu à chaque Question d'une série, l'écran le signale ;
// la première série menée jusqu'au bout de la journée rapporte une Étoile, quel que soit le score. Jamais de tour du prof.
const repondreRevision = (slug, lecon, id, choisie, date) =>
  appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id, choisie, sur: true }, le(date));
const terminerRevision = (slug, date) => appel(`/api/eleves/${slug}/revisions/terminee`, 'POST', {}, le(date));

test('Étoile de la Révision du jour : une série menée jusqu\'au bout rapporte une Étoile, même avec des erreurs ; une deuxième le même jour, non ; le lendemain, oui', async () => {
  const { slug, lecons } = await eleveRevisions('Etoile-Revis', 1);
  const [lecon] = lecons;
  // Une série : q1 fausse, q2 « Je ne sais pas ».
  await repondreRevision(slug, lecon, 'q1', 1, LENDEMAIN);
  await repondreRevision(slug, lecon, 'q2', 'je-ne-sais-pas', LENDEMAIN);
  const fin = await terminerRevision(slug, LENDEMAIN);
  assert.equal(fin.status, 200);
  assert.deepEqual(fin.data, { recompenses: { etoile: true, paliers: [] }, etoilesRevisionDuJour: 1 });
  // « Encore des questions », menée jusqu'au bout le même jour : pas d'autre Étoile.
  await repondreRevision(slug, lecon, 'q1', 0, '2026-11-03T16:00:00.000Z');
  const encore = await terminerRevision(slug, '2026-11-03T16:00:00.000Z');
  assert.deepEqual(encore.data, { recompenses: { etoile: false, paliers: [] }, etoilesRevisionDuJour: 1 });
  // Le jour suivant : une nouvelle Étoile, et q2, ratée les jours précédents, est réussie : 💪 Retour gagnant (#95).
  await repondreRevision(slug, lecon, 'q2', 1, '2026-11-04T12:00:00.000Z');
  const demain = await terminerRevision(slug, '2026-11-04T12:00:00.000Z');
  assert.deepEqual(demain.data, { recompenses: { etoile: true, paliers: [{ id: 'retour-gagnant', palier: 'bronze', jour: '2026-11-04' }], annonce: '🏅 Nouveau badge : Retour gagnant, bronze !' }, etoilesRevisionDuJour: 2 });
  // L'événement daté est dans le journal des événements de l'Élève.
  const journal = (await fs.readFile(path.join(eleves, slug, 'evenements.jsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
  assert.deepEqual(journal.filter((e) => e.type === 'revision-terminee').map((e) => e.date), [LENDEMAIN, '2026-11-03T16:00:00.000Z', '2026-11-04T12:00:00.000Z']);
  await aucunClaudeLance(lecons);
});

test('Étoile de la Révision du jour : une série abandonnée ne rapporte rien ; les jours passés avec une réponse de Révision du jour comptent', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Etoile-Passe', 1);
  // Avant l'Étoile de la Révision du jour : une réponse le 3 novembre suffit à compter ce jour-là.
  await repondreRevision(slug, lecon, 'q1', 0, LENDEMAIN);
  await repondreRevision(slug, lecon, 'q2', 1, '2026-11-04T12:00:00.000Z');
  assert.deepEqual((await terminerRevision(slug, '2026-11-04T12:00:00.000Z')).data.etoilesRevisionDuJour, 2);
  // Le 5, série abandonnée : l'écran ne signale rien, et le 6 le compte n'a pris que ce jour-là.
  await repondreRevision(slug, lecon, 'q2', 1, '2026-11-05T12:00:00.000Z');
  await repondreRevision(slug, lecon, 'q1', 0, '2026-11-06T12:00:00.000Z');
  assert.deepEqual((await terminerRevision(slug, '2026-11-06T12:00:00.000Z')).data, { recompenses: { etoile: true, paliers: [] }, etoilesRevisionDuJour: 3 });
});

test('Étoile de la Révision du jour : refusée (400) sans réponse de Révision du jour dans la journée, rien n\'est enregistré', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Etoile-Refus', 1);
  assert.equal((await terminerRevision(slug, LENDEMAIN)).status, 400);
  await repondreRevision(slug, lecon, 'q1', 0, LENDEMAIN);
  assert.deepEqual((await terminerRevision(slug, LENDEMAIN)).data.recompenses, { etoile: true, paliers: [] });
  assert.equal((await terminerRevision('inconnu-etoile', LENDEMAIN)).status, 404);
});

// Badges Étoiles et Révisions du jour (#96).
test('Badges : une fin de Révision du jour recalcule les Badges et annonce le Palier 🔁 qu\'elle fait atteindre', async () => {
  const { slug, lecons } = await eleveRevisions('Badges-Revis', 1);
  const url = `/api/eleves/${slug}/badges`;
  assert.equal(badgeDe((await appel(url, 'GET', undefined, le(BANQUE_DATE))).data, 'revisions').palier, null); // fichier de Badges créé
  await repondreRevision(slug, lecons[0], 'q2', 1, LENDEMAIN);
  const fin = await terminerRevision(slug, LENDEMAIN);
  assert.deepEqual(fin.data.recompenses.paliers.filter((p) => p.id === 'revisions'), [{ id: 'revisions', palier: 'bronze', jour: '2026-11-03' }]);
  assert.equal(fin.data.recompenses.annonce, '🏅 Nouveaux badges : Révisions du jour, bronze ; Retour gagnant, bronze !'); // annoncé à l'écran de fin (#98)
  const fichier = JSON.parse(await fs.readFile(path.join(eleves, slug, 'badges.json'), 'utf8'));
  assert.equal(fichier.badges.revisions.bronze.jour, '2026-11-03');
  await aucunClaudeLance(lecons);
});

test('Badges : une série du jour commencée mais pas finie ne compte pas ; la première fin de série fait bouger le total et 🔁', async () => {
  const { slug, lecons } = await eleveRevisions('Badges-Transition', 1);
  const url = `/api/eleves/${slug}/badges`;
  await repondreRevision(slug, lecons[0], 'q2', 1, LENDEMAIN);
  // Mes badges ouvert en pleine série : ni Étoile de la Révision du jour, ni 🔁.
  const avant = (await appel(url, 'GET', undefined, le(LENDEMAIN))).data;
  assert.equal(avant.totaux.etoiles, 0);
  assert.equal(badgeDe(avant, 'revisions').palier, null);
  const fin = await terminerRevision(slug, LENDEMAIN);
  assert.equal(fin.data.recompenses.etoile, true);
  assert.deepEqual(fin.data.recompenses.paliers.filter((p) => p.id === 'revisions'), [{ id: 'revisions', palier: 'bronze', jour: '2026-11-03' }]);
  assert.equal((await appel(url, 'GET', undefined, le(LENDEMAIN))).data.totaux.etoiles, 1);
});

test('Mes badges : total d\'Étoiles (sans Fusée), toutes Leçons et Révisions du jour confondues', async () => {
  const { slug, lecons } = await eleveRevisions('Badges-Totaux', 2);
  const url = `/api/eleves/${slug}/badges`;
  assert.deepEqual((await appel(url, 'GET', undefined, le(BANQUE_DATE))).data.totaux, { etoiles: 0, solde: 0 });
  // Leçon 1 : une page réussie avec un Dépassement ; Leçon 2 : deux pages réussies ; une Révision du jour menée jusqu'au bout.
  const quiz = async (lecon, page, bonus) => {
    const corps = { score: 90, page, ...(bonus && { bonus: { reussies: 2, total: 3 } }) };
    await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corps, le(LENDEMAIN));
    await appel(`/api/eleves/${slug}/lecons/${lecon.id}/retours`, 'POST', corps, le(LENDEMAIN));
  };
  await quiz(lecons[0], '0003-a.html', true);
  await quiz(lecons[1], '0003-a.html', false);
  await quiz(lecons[1], '0004-b.html', false);
  await repondreRevision(slug, lecons[0], 'q2', 1, LENDEMAIN);
  await terminerRevision(slug, LENDEMAIN);
  const vue = (await appel(url, 'GET', undefined, le(LENDEMAIN))).data;
  assert.deepEqual(vue.totaux, { etoiles: 5, solde: 5 }); // dont l'Étoile de l'Objectif du jour (#243)
  assert.equal(badgeDe(vue, 'curieux').palier, 'bronze');
  assert.equal(badgeDe(vue, 'etoiles').compte, 5);
});

// Badges dans la Vue parent (#100) : les Paliers atteints ces 7 derniers jours et le total d'Étoiles,
// lus sans jamais modifier le fichier de Badges (aucun effet sur « Nouveau »).
test('Vue parent : les Badges des 7 derniers jours (Palier et date) et le total d\'Étoiles, sans toucher au fichier de Badges', async () => {
  const { slug, lecons } = await eleveRevisions('Parent-Badges', 1);
  const [lecon] = lecons;
  // Leçon terminée le 1er octobre : 🏆 bronze ce jour-là, trop ancien pour la Vue parent du 4 novembre.
  const etatFile = path.join(eleves, slug, 'lecons', lecon.id, 'etat.json');
  await fs.writeFile(etatFile, JSON.stringify({ ...JSON.parse(await fs.readFile(etatFile, 'utf8')), terminee: '2026-10-01T12:00:00.000Z' }));
  await quizDuJour(slug, lecon, '2026-11-03T12:00:00.000Z');
  await quizDuJour(slug, lecon, '2026-11-04T12:00:00.000Z'); // 📅 bronze : 3 Jours travaillés
  const corps = { score: 90, page: '0003-a.html', bonus: { reussies: 2, total: 3 } }; // une question bonus réussie : 🚀 bronze
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corps, le('2026-11-04T12:00:00.000Z'));
  await appel(`/api/eleves/${slug}/lecons/${lecon.id}/retours`, 'POST', corps, le('2026-11-04T12:00:00.000Z'));
  const fichierBadges = path.join(eleves, slug, 'badges.json');
  const avant = await fs.readFile(fichierBadges, 'utf8');
  const { status, data } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-11-04T13:00:00.000Z'));
  assert.equal(status, 200);
  assert.deepEqual(data.badges, {
    recents: [
      { id: 'regulier', emoji: '📅', nom: 'Régulier', palier: 'bronze', jour: '2026-11-04' },
      { id: 'curieux', emoji: '🚀', nom: 'Curieux', palier: 'bronze', jour: '2026-11-04' },
    ],
    etoiles: 4, solde: 4, // les pages 0002 et 0003 réussies, et l'Objectif du jour atteint les 3 et 4 (#243)
  });
  // Le fichier de Badges est intact : « Nouveau » reste pour Mes badges.
  assert.equal(await fs.readFile(fichierBadges, 'utf8'), avant);
  const { nouveaux } = (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le('2026-11-04T13:00:00.000Z'))).data;
  assert.deepEqual(nouveaux.map((n) => n.id).sort(), ['curieux', 'regulier']);
  await aucunClaudeLance(lecons);
});

test('Vue parent : sans fichier de Badges, les Badges récents viennent de l\'historique et aucun fichier n\'est créé', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Parent-SansBadge', 1);
  // Scores sans Retour de quiz (historique d'avant les Badges) : 3 Jours travaillés, du 2 au 4 novembre.
  for (const jour of ['03', '04']) await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', { score: 90, page: '0002-volcans.html' }, le(`2026-11-${jour}T12:00:00.000Z`));
  const { data } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-11-10T12:00:00.000Z'));
  assert.deepEqual(data.badges, { recents: [{ id: 'regulier', emoji: '📅', nom: 'Régulier', palier: 'bronze', jour: '2026-11-04' }], etoiles: 1, solde: 1 });
  // Le 11 novembre, le 4 sort des 7 derniers jours (du 5 au 11).
  assert.deepEqual((await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-11-11T12:00:00.000Z'))).data.badges.recents, []);
  assert.equal(await existe(path.join(eleves, slug, 'badges.json')), false);
});

test('Vue parent : les badges surprise obtenus ces 7 derniers jours y figurent, sans Palier nommé', async () => {
  // Comme « Badges surprise : attribués d'office » : retour le 18 novembre après 15 jours de pause, veille d'un contrôle.
  const { slug, lecons: [lecon] } = await eleveRevisions('Parent-Surprise', 1);
  const etatFile = path.join(eleves, slug, 'lecons', lecon.id, 'etat.json');
  const etat = JSON.parse(await fs.readFile(etatFile, 'utf8'));
  await fs.writeFile(etatFile, JSON.stringify({ ...etat, mode: 'revision', dateControle: '2026-11-19' }));
  const questionsFile = path.join(eleves, slug, 'lecons', lecon.id, 'questions.json');
  const questions = JSON.parse(await fs.readFile(questionsFile, 'utf8'));
  Object.values(questions)[0].journal.push({ date: '2026-11-18T12:00:00.000Z', juste: true, origine: 'revision' });
  await fs.writeFile(questionsFile, JSON.stringify(questions));
  const { data } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-11-20T12:00:00.000Z'));
  const surprises = data.badges.recents.filter((b) => b.palier === 'unique');
  assert.deepEqual(surprises.map(({ id, jour }) => ({ id, jour })).sort((x, y) => x.id.localeCompare(y.id)), [
    { id: 'content-de-te-revoir', jour: '2026-11-18' },
    { id: 'pret-pour-le-controle', jour: '2026-11-18' },
  ]);
  assert.equal(await existe(path.join(eleves, slug, 'badges.json')), false);
  // Le 25 novembre, le 18 sort des 7 derniers jours (du 19 au 25).
  const tard = (await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-11-25T12:00:00.000Z'))).data;
  assert.deepEqual(tard.badges.recents.filter((b) => b.palier === 'unique'), []);
  await aucunClaudeLance([lecon]);
});

// Annonce des nouveaux Badges (#98) : un Palier nouvellement atteint s'annonce par une phrase préparée dans le Retour
// de quiz qui l'a fait atteindre, et sur l'écran de fin de Révision du jour ; jamais lors de l'attribution d'office.
const dernierTexte = (lecon) => lecon.messages.at(-1).texte;

test('Annonce des Badges : le quiz qui fait atteindre un Palier l\'annonce dans son Retour de quiz, une seule fois', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Annonce-Quiz', 1); // lundi 2 novembre : une page terminée
  const corps = { score: 90, page: '0002-volcans.html' };
  // Mardi 3 : premier calcul des Badges, attribué d'office (rien à atteindre encore), rien d'annoncé.
  assert.doesNotMatch(dernierTexte(await quizDePage(slug, lecon, corps, le('2026-11-03T12:00:00.000Z'))), /🏅/);
  // Mercredi 4 : troisième jour où l'Objectif du jour est atteint, 📅 Régulier bronze.
  const mercredi = await quizDePage(slug, lecon, corps, le('2026-11-04T12:00:00.000Z'));
  assert.match(dernierTexte(mercredi), /\n🏅 Nouveau badge : Régulier, bronze !/);
  // Le même jour, un autre quiz : déjà annoncé, plus rien.
  assert.doesNotMatch(dernierTexte(await quizDePage(slug, lecon, corps, le('2026-11-04T13:00:00.000Z'))), /🏅/);
});

test('Annonce des Badges : l\'attribution d\'office n\'annonce rien, même au premier Retour de quiz', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Annonce-Office', 1);
  // Historique d'avant les Badges : scores des 3 et 4 novembre, sans Retour de quiz.
  for (const jour of ['03', '04']) await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', { score: 90, page: '0002-volcans.html' }, le(`2026-11-${jour}T12:00:00.000Z`));
  const lue = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}/retours`, 'POST', { score: 90, page: '0002-volcans.html' }, le('2026-11-04T12:00:00.000Z'))).data;
  assert.doesNotMatch(dernierTexte(lue), /🏅/);
  // Le Palier est bien attribué, sans « Nouveau ».
  const vue = (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le('2026-11-04T13:00:00.000Z'))).data;
  assert.equal(badgeDe(vue, 'regulier').palier, 'bronze');
  assert.deepEqual(vue.nouveaux, []);
});

test('Annonce des Badges : la fin de Révision du jour qui fait atteindre un Palier l\'annonce par une phrase préparée', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Annonce-Revis', 1);
  await repondreRevision(slug, lecon, 'q2', 'je-ne-sais-pas', LENDEMAIN);
  assert.equal((await terminerRevision(slug, LENDEMAIN)).data.recompenses.annonce, undefined); // attribution d'office
  await repondreRevision(slug, lecon, 'q2', 1, '2026-11-04T12:00:00.000Z');
  const { recompenses } = (await terminerRevision(slug, '2026-11-04T12:00:00.000Z')).data;
  assert.deepEqual(recompenses.paliers, [{ id: 'retour-gagnant', palier: 'bronze', jour: '2026-11-04' }]);
  assert.equal(recompenses.annonce, '🏅 Nouveau badge : Retour gagnant, bronze !');
});

// Signaler une Question (spec #145, ticket #146) : l'Élève signale une Question après sa correction ; elle sort des
// Révisions du jour, de la Maîtrise et de Retenu, son journal reste entier, et le prof la reçoit une fois.
const signalements = (slug) => `/api/eleves/${slug}/signalements`;
const evenementsDe = async (slug) => (await fs.readFile(path.join(eleves, slug, 'evenements.jsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l));

test('Signaler une Question : le serveur enregistre raison, auteur Élève et date, et refuse une raison inconnue (400)', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Signal-Enreg', 1);
  const corps = { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', raison: 'reponse-fausse' };
  for (const raison of ['au-hasard', undefined, 3, '']) {
    assert.equal((await appel(signalements(slug), 'POST', { ...corps, raison }, le(LENDEMAIN))).status, 400, String(raison));
  }
  assert.equal((await appel(signalements(slug), 'POST', { ...corps, id: 'inconnue' }, le(LENDEMAIN))).status, 404);
  assert.equal((await appel(signalements(slug), 'POST', { ...corps, lecon: undefined }, le(LENDEMAIN))).status, 400);
  const lue = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(LENDEMAIN))).data;
  assert.equal(lue.questions.find((q) => q.id === 'q1').signalement, undefined);

  assert.equal((await appel(signalements(slug), 'POST', corps, le(LENDEMAIN))).status, 200);
  const apres = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(LENDEMAIN))).data;
  assert.deepEqual(apres.questions.find((q) => q.id === 'q1').signalement, { raison: 'reponse-fausse', auteur: 'eleve', date: LENDEMAIN });
  assert.equal(apres.questions.find((q) => q.id === 'q2').signalement, undefined);
  // Événement daté, pour les indicateurs.
  const evenement = (await evenementsDe(slug)).find((e) => e.type === 'signalement');
  assert.deepEqual(evenement, { type: 'signalement', date: LENDEMAIN, lecon: lecon.id, raison: 'reponse-fausse' });
});

test('Signaler une Question : plus servie ni comptée dans les Questions dues, journal intact, hors Maîtrise', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Signal-Sort', 1);
  const url = `/api/eleves/${slug}/lecons/${lecon.id}`;
  const avant = (await appel(url, 'GET', undefined, le(LENDEMAIN))).data;
  const q2Avant = avant.questions.find((q) => q.id === 'q2');
  assert.equal((await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN))).data.dues, 2);
  await appel(signalements(slug), 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q2', raison: 'pas-claire' }, le(LENDEMAIN));
  const revisions = (await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN))).data;
  assert.equal(revisions.dues, 1);
  assert.deepEqual(revisions.questions.map((q) => q.id), ['q1']);
  assert.equal((await appel(`/api/eleves/${slug}/revisions?suite=1`, 'GET', undefined, le(LENDEMAIN))).data.questions.some((q) => q.id === 'q2'), false);
  const apres = (await appel(url, 'GET', undefined, le(LENDEMAIN))).data;
  assert.deepEqual(apres.questions.find((q) => q.id === 'q2').journal, q2Avant.journal);
  // La Maîtrise est celle de la seule q1 : q2, « Je ne sais pas », ne la tire plus vers le bas.
  assert.ok(apres.maitrise.pourcentage > avant.maitrise.pourcentage, `${apres.maitrise.pourcentage} > ${avant.maitrise.pourcentage}`);
});

test('Signaler une Question : une Question signalée ne bloque plus Retenu', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Signal-Retenu', 1);
  const url = `/api/eleves/${slug}/lecons/${lecon.id}`;
  const page = '0002-volcans.html';
  const fichier = path.join(eleves, slug, 'lecons', lecon.id, 'questions.json');
  const banque = JSON.parse(await fs.readFile(fichier, 'utf8'));
  // q1 et q2 couvrent l'Objectif 1 : q1 tenue sur trois semaines, q2 ratée la veille.
  const reponse = (jour, juste) => ({ date: `${jour}T10:00:00.000Z`, juste, ...(juste && { sur: true }), origine: 'quiz' });
  banque[`${page}#q1`].contenu.objectifs = [1];
  banque[`${page}#q1`].journal = [reponse('2026-09-01', true), reponse('2026-09-05', true), reponse('2026-09-20', true)];
  banque[`${page}#q2`].contenu.objectifs = [1];
  banque[`${page}#q2`].journal = [reponse('2026-09-20', false)];
  await fs.writeFile(fichier, JSON.stringify(banque));
  const maintenant = le('2026-09-21T10:00:00.000Z');
  // L'Objectif 1 est atteint (un quiz à 100 % qui le couvre, sans résultats par question).
  await appel(`${url}/scores`, 'POST', { score: 100, page: '0003-volcans.html', objectifs: [1] }, le('2026-09-20T11:00:00.000Z'));
  const retenu = async () => (await appel(url, 'GET', undefined, maintenant)).data.objectifs[0].retenu;
  assert.equal(await retenu(), false, 'une Question oubliée empêche Retenu');
  await appel(signalements(slug), 'POST', { lecon: lecon.id, page, id: 'q2', raison: 'reponse-fausse' }, maintenant);
  assert.equal(await retenu(), true, 'signalée, elle ne pèse plus');
});

test('Signaler une Question : le préambule de relais la donne au prof une seule fois, avec la raison', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Signal-Prof', 1);
  await appel(signalements(slug), 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', raison: 'pas-claire' }, le(LENDEMAIN));
  const envoyer = () => appel(`/api/eleves/${slug}/lecons/${lecon.id}/messages`, 'POST', { texte: 'Page suivante' });
  assert.equal((await avecFichier('objectifs', envoyer)).status, 200);
  const prompt = await argsDe(lecon);
  assert.match(prompt, /Passage de relais/);
  assert.match(prompt, /Questions signalées par l'élève/);
  assert.match(prompt, /« Où sort la lave \? » \(0002-volcans\.html\) : bonne réponse « Par le cratère » ; raison : la question n'est pas claire/);
  assert.match(prompt, /réécris-les/);
  assert.equal(prompt.split('raison : ').length, 2, 'une seule Question signalée listée');
  // Une seule fois.
  assert.equal((await avecFichier('objectifs', envoyer)).status, 200);
  assert.doesNotMatch(await argsDe(lecon), /Questions signalées/);
  // Toujours signalée tant que son contenu n'a pas changé.
  const lue = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`)).data;
  assert.equal(lue.questions.find((q) => q.id === 'q1').signalement.raison, 'pas-claire');
});

test('Signaler une Question : rejouée avec un nouveau contenu et un score, elle perd son signalement', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Signal-Reecrite', 1);
  const url = `/api/eleves/${slug}/lecons/${lecon.id}`;
  await appel(signalements(slug), 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', raison: 'image-differente' }, le(LENDEMAIN));
  const reecrit = { ...quizBanque, questions: quizBanque.questions.map((q) => (q.id === 'q1' ? { ...q, enonce: 'Par où sort la lave ?' } : q)) };
  const dir = path.join(eleves, slug, 'lecons', lecon.id, 'lessons');
  await fs.writeFile(path.join(dir, '0002-volcans.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify(reecrit)}</script>`);
  const apres = (await appel(`${url}/scores`, 'POST', corpsBanque('0002-volcans.html'), le(LENDEMAIN))).data;
  const q1 = apres.questions.find((q) => q.id === 'q1');
  assert.equal(q1.signalement, undefined);
  assert.equal(q1.contenu.enonce, 'Par où sort la lave ?');
  assert.equal(q1.journal.length, 2);
});

// Prédiction (spec #145, ticket #157) : le Kit envoie un résultat, l'appli le note comme événement daté, rien d'autre.
const predictions = (slug) => `/api/eleves/${slug}/predictions`;

test('Prédiction : le serveur note un événement daté et ne touche ni la Banque ni les scores', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Prediction-Enreg', 1);
  const url = `/api/eleves/${slug}/lecons/${lecon.id}`;
  const avant = (await appel(url, 'GET', undefined, le(LENDEMAIN))).data;
  const corps = { lecon: lecon.id, page: '0002-volcans.html', id: 'pred-1', juste: true };
  assert.equal((await appel(predictions(slug), 'POST', corps, le(LENDEMAIN))).status, 200);
  assert.equal((await appel(predictions(slug), 'POST', { ...corps, id: 'pred-2', juste: false }, le(LENDEMAIN))).status, 200);
  const evenements = (await evenementsDe(slug)).filter((e) => e.type === 'prediction');
  assert.deepEqual(evenements, [
    { type: 'prediction', date: LENDEMAIN, lecon: lecon.id, juste: true },
    { type: 'prediction', date: LENDEMAIN, lecon: lecon.id, juste: false },
  ]);
  const apres = (await appel(url, 'GET', undefined, le(LENDEMAIN))).data;
  assert.deepEqual(apres.questions.map((q) => q.id), avant.questions.map((q) => q.id));
  assert.deepEqual(apres.scores, avant.scores);
  assert.equal(apres.maitrise.pourcentage, avant.maitrise.pourcentage);
});

test('Prédiction : un résultat mal formé est refusé (400) et ne laisse aucun événement', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Prediction-Refus', 1);
  const corps = { lecon: lecon.id, page: '0002-volcans.html', id: 'pred-1', juste: true };
  for (const mauvais of [{ juste: 'oui' }, { juste: undefined }, { id: '' }, { id: 3 }, { page: undefined }, { lecon: undefined }]) {
    assert.equal((await appel(predictions(slug), 'POST', { ...corps, ...mauvais }, le(LENDEMAIN))).status, 400, JSON.stringify(mauvais));
  }
  assert.equal((await appel(predictions(slug), 'POST', { ...corps, lecon: 'inconnue' }, le(LENDEMAIN))).status, 404);
  assert.equal((await evenementsDe(slug)).some((e) => e.type === 'prediction'), false);
});

test('Prédiction : les indicateurs de la Vue parent comptent les Prédictions faites et justes', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Prediction-Parent', 1);
  const corps = { lecon: lecon.id, page: '0002-volcans.html', id: 'pred-1' };
  await appel(predictions(slug), 'POST', { ...corps, juste: true }, le(LENDEMAIN));
  await appel(predictions(slug), 'POST', { ...corps, id: 'pred-2', juste: false }, le(LENDEMAIN));
  const { data } = await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le(LENDEMAIN));
  assert.deepEqual(data.indicateurs.predictions, { faites: 2, justes: 1, pourcentage: 50 });
});

// FSRS-6 (#161) : planificateur par défaut ; FSRS-5 ne le remplace que s'il prédit mieux sur les Révisions du jour de l'Élève, avec assez de réponses.
const banqueDeRevisions = (nombre, juste) => Object.fromEntries(Array.from({ length: nombre }, (_, i) => [`0002-volcans.html#p${i}`, {
  id: `p${i}`, page: '0002-volcans.html',
  contenu: { enonce: `Planificateur ${i} ?`, reponses: ['a', 'b'], bonne: 0, explication: '' },
  journal: [{ date: '2026-10-01T10:00:00.000Z', juste: true, origine: 'quiz' }, { date: '2026-10-31T10:00:00.000Z', juste, origine: 'revision' }],
}]));

test('Planificateur : FSRS-6 par défaut pour un Élève sans assez de réponses en Révision du jour, comparaison exposée', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Planif-Peu', 1);
  await fs.writeFile(path.join(eleves, slug, 'lecons', lecon.id, 'questions.json'), JSON.stringify(banqueDeRevisions(5, true)));
  const maintenant = le('2026-10-31T12:00:00.000Z');
  const { data } = await appel(`/api/eleves/${slug}/indicateurs`, 'GET', undefined, maintenant);
  assert.equal(data.planificateur.utilise, 'fsrs6');
  assert.equal(data.planificateur.reponses, 5);
  assert.ok(data.planificateur.fsrs6.perte < data.planificateur.fsrs5.perte);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, maintenant)).data.planificateur, 'fsrs6');
});

test('Planificateur : FSRS-5 pour un Élève dont il prédit mieux les réponses, sans migration, la mémoire le suit', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Planif-Beaucoup', 1);
  const fichier = path.join(eleves, slug, 'lecons', lecon.id, 'questions.json');
  const maintenant = le('2026-10-31T12:00:00.000Z');
  await fs.writeFile(fichier, JSON.stringify(banqueDeRevisions(5, false)));
  const avant = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, maintenant)).data.questions.find((q) => q.id === 'p0');
  await fs.writeFile(fichier, JSON.stringify(banqueDeRevisions(200, false)));
  const { data } = await appel(`/api/eleves/${slug}/indicateurs`, 'GET', undefined, maintenant);
  assert.equal(data.planificateur.utilise, 'fsrs5');
  assert.equal(data.planificateur.reponses, 200);
  const lue = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, maintenant)).data;
  assert.equal(lue.planificateur, 'fsrs5');
  // Le même journal, rejoué avec l'autre planificateur : une autre prochaine révision, sans aucune migration du fichier.
  assert.notEqual(lue.questions.find((q) => q.id === 'p0').prochaineRevision, avant.prochaineRevision);
  assert.deepEqual(Object.keys(JSON.parse(await fs.readFile(fichier, 'utf8'))['0002-volcans.html#p0']), ['id', 'page', 'contenu', 'journal']);
  // Le résumé de la liste des Leçons n'expose pas le planificateur.
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'GET', undefined, maintenant)).data[0].planificateur, undefined);
});

// Vue parent : Questions signalées, suspectes, Rétablir et Signaler (spec #145, ticket #148).
const parentSignalements = (slug) => `/api/eleves/${slug}/parent/signalements`;
const parentRetablissements = (slug) => `/api/eleves/${slug}/parent/retablissements`;
const vueParentDe = async (slug, date) => (await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le(date))).data;

test('Vue parent : le parent signale une Question (auteur parent), elle est listée avec sa bonne réponse et sa raison', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Parent-Signale', 1);
  const corps = { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', raison: 'reponse-fausse' };
  assert.equal((await vueParentDe(slug, LENDEMAIN)).questionsSignalees.length, 0);
  for (const raison of ['au-hasard', undefined, '']) {
    assert.equal((await appel(parentSignalements(slug), 'POST', { ...corps, raison }, le(LENDEMAIN))).status, 400, String(raison));
  }
  assert.equal((await appel(parentSignalements(slug), 'POST', { ...corps, id: 'inconnue' }, le(LENDEMAIN))).status, 404);
  assert.equal((await appel(parentSignalements(slug), 'POST', corps, le(LENDEMAIN))).status, 200);

  const vue = await vueParentDe(slug, LENDEMAIN);
  assert.deepEqual(vue.questionsSignalees, [{
    lecon: lecon.id, titreLecon: 'Les volcans', page: '0002-volcans.html', id: 'q1', enonce: 'Où sort la lave ?', bonne: 'Par le cratère',
    raison: 'reponse-fausse', libelleRaison: 'La bonne réponse me semble fausse', auteur: 'parent', date: LENDEMAIN,
  }]);
  // Plus signalable ; les autres Questions le restent.
  assert.deepEqual(vue.questionsSignalables.flatMap((l) => l.questions.map((q) => q.id)), ['q2']);
  const evenement = (await evenementsDe(slug)).find((e) => e.type === 'signalement');
  assert.deepEqual(evenement, { type: 'signalement', date: LENDEMAIN, lecon: lecon.id, raison: 'reponse-fausse', auteur: 'parent' });
  // Comme celle de l'Élève : plus servie.
  assert.deepEqual((await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN))).data.questions.map((q) => q.id), ['q2']);
});

test('Vue parent : Rétablir retire le signalement sans perte (Révision du jour, Maîtrise, journal) et note un événement', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Parent-Retablit', 1);
  const url = `/api/eleves/${slug}/lecons/${lecon.id}`;
  const avant = (await appel(url, 'GET', undefined, le(LENDEMAIN))).data;
  const corps = { lecon: lecon.id, page: '0002-volcans.html', id: 'q1' };
  assert.equal((await appel(parentRetablissements(slug), 'POST', corps, le(LENDEMAIN))).status, 409, 'pas signalée');
  await appel(signalements(slug), 'POST', { ...corps, raison: 'pas-claire' }, le(LENDEMAIN)); // signalée par l'Élève
  assert.equal((await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN))).data.dues, 1);
  assert.equal((await appel(parentRetablissements(slug), 'POST', { ...corps, id: 'inconnue' }, le(LENDEMAIN))).status, 404);
  assert.equal((await appel(parentRetablissements(slug), 'POST', { ...corps, lecon: undefined }, le(LENDEMAIN))).status, 400);
  assert.equal((await appel(parentRetablissements(slug), 'POST', corps, le(LENDEMAIN))).status, 200);

  const apres = (await appel(url, 'GET', undefined, le(LENDEMAIN))).data;
  assert.equal(apres.questions.find((q) => q.id === 'q1').signalement, undefined);
  assert.deepEqual(apres.questions.find((q) => q.id === 'q1').journal, avant.questions.find((q) => q.id === 'q1').journal);
  assert.deepEqual(apres.maitrise, avant.maitrise);
  assert.equal((await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN))).data.dues, 2);
  assert.deepEqual((await vueParentDe(slug, LENDEMAIN)).questionsSignalees, []);
  assert.deepEqual((await evenementsDe(slug)).find((e) => e.type === 'retablissement'), { type: 'retablissement', date: LENDEMAIN, lecon: lecon.id });
  // Les indicateurs comptent la Question signalée puis rétablie.
  assert.deepEqual((await vueParentDe(slug, LENDEMAIN)).indicateurs.questionsSignalees, { signalees: 1, retablies: 1, suspectes: 0 });
});

test('Vue parent : une Question suspecte est montrée sans être retirée ni stockée, et le parent peut la signaler', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Parent-Suspecte', 1);
  const fichier = path.join(eleves, slug, 'lecons', lecon.id, 'questions.json');
  const banque = JSON.parse(await fs.readFile(fichier, 'utf8'));
  const cle = '0002-volcans.html#q1';
  const rep = (jour, juste, variante) => ({ date: `2026-10-0${jour}T10:00:00.000Z`, juste, origine: 'revision', ...(variante !== undefined && { variante }) });
  // Question d'origine réussie deux fois, sa Variante ratée deux fois sur deux.
  banque[cle].journal = [rep(1, true), rep(2, true), rep(3, false, 0), rep(4, false, 0)];
  await fs.writeFile(fichier, JSON.stringify(banque));

  const vue = await vueParentDe(slug, LENDEMAIN);
  assert.equal(vue.questionsSuspectes.length, 1);
  assert.deepEqual(vue.questionsSuspectes[0], {
    lecon: lecon.id, titreLecon: 'Les volcans', page: '0002-volcans.html', id: 'q1', enonce: 'Où sort la lave ?', bonne: 'Par le cratère',
    motifs: [{ type: 'variante', variante: 0, ratees: 2, reponses: 2, origine: { ratees: 0, reponses: 2 } }],
  });
  assert.equal(vue.indicateurs.questionsSignalees.suspectes, 1);
  // Jamais retirée d'office : toujours dans la Banque, sans signalement.
  assert.equal(JSON.parse(await fs.readFile(fichier, 'utf8'))[cle].signalement, undefined);
  // Signalée par le parent : elle quitte la liste des suspectes.
  await appel(parentSignalements(slug), 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', raison: 'pas-claire' }, le(LENDEMAIN));
  assert.deepEqual((await vueParentDe(slug, LENDEMAIN)).questionsSuspectes, []);
});

test('Vue parent : la réponse fausse choisie en Révision du jour est gardée au journal (pour repérer les Questions suspectes)', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Parent-Choisie', 1);
  const reponse = await appel(`/api/eleves/${slug}/revisions`, 'POST', { lecon: lecon.id, page: '0002-volcans.html', id: 'q1', choisie: 1, sur: true }, le(LENDEMAIN));
  assert.equal(reponse.data.juste, false);
  const journal = (await appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(LENDEMAIN))).data.questions.find((q) => q.id === 'q1').journal;
  assert.equal(journal.at(-1).choisie, 'Par les racines');
  assert.equal(journal.at(-1).sur, true);
});

// Leçon archivée (#203) : rangée depuis l'accueil, exclue des listes et des Révisions du jour, gains et historique intacts.
const ARCHIVE_JOUR = '2026-11-02T12:00:00.000Z';
const vueArchive = async (slug) => {
  const { data } = await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le(ARCHIVE_JOUR));
  return { totaux: data.totaux, calendrier: data.calendrier, cartes: data.cartesLigne, collection: data.collection };
};

test('Archiver : la Leçon quitte l\'accueil et les Révisions du jour, mais reste ouvrable ; Étoiles, Badges, cartes et calendrier ne bougent pas ; restaurer remet tout', async () => {
  const { slug, lecons } = await eleveRevisions('Archive-Test', 2);
  const [a, b] = lecons;
  const url = (id) => `/api/eleves/${slug}/lecons/${id}`;
  const avant = await vueArchive(slug);
  const duesAvant = (await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN))).data;
  assert.ok(duesAvant.questions.some((q) => q.lecon === a.id));

  const archivee = await appel(`${url(a.id)}/archivage`, 'POST', undefined, le(ARCHIVE_JOUR));
  assert.equal(archivee.status, 200);
  assert.equal(archivee.data.archivee, '2026-11-02T12:00:00.000Z');
  // Accueil, section « Archivées » et adresse directe.
  assert.deepEqual((await appel(`/api/eleves/${slug}/lecons`)).data.map((l) => l.id), [b.id]);
  assert.deepEqual((await appel(`/api/eleves/${slug}/lecons?archivees=1`)).data.map((l) => l.id), [a.id]);
  assert.equal((await appel(url(a.id))).status, 200);
  // Révisions du jour : ni servies ni comptées.
  const duesApres = (await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN))).data;
  assert.ok(duesApres.questions.every((q) => q.lecon === b.id));
  assert.ok(duesApres.dues < duesAvant.dues);
  // Aucun gain ne bouge.
  assert.deepEqual(await vueArchive(slug), avant);
  // Recharger (relire les fichiers) donne le même état ; restaurer remet la Leçon et ses Questions dues.
  assert.equal((await appel(`${url(a.id)}/restauration`, 'POST')).data.archivee, null);
  assert.deepEqual((await appel(`/api/eleves/${slug}/lecons`)).data.map((l) => l.id).sort(), [a.id, b.id].sort());
  assert.deepEqual((await appel(`/api/eleves/${slug}/lecons?archivees=1`)).data, []);
  assert.deepEqual((await appel(`/api/eleves/${slug}/revisions`, 'GET', undefined, le(LENDEMAIN))).data, duesAvant);
  assert.deepEqual(await vueArchive(slug), avant);
});

test('Archiver : une Leçon absente répond 404, une Leçon occupée 409', async () => {
  const { slug } = await eleveRevisions('Archive-404', 0);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/2026-11-02-absente/archivage`, 'POST')).status, 404);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/2026-11-02-absente`, 'DELETE')).status, 404);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/2026-11-02-absente/restauration`, 'POST')).status, 404);
});

test('Supprimer : refusé (409) tant que la Leçon n\'est pas archivée, rien n\'est effacé', async () => {
  const { slug, lecons } = await eleveRevisions('Supprime-409', 1);
  const dir = path.join(eleves, slug, 'lecons', lecons[0].id);
  const r = await appel(`/api/eleves/${slug}/lecons/${lecons[0].id}`, 'DELETE');
  assert.equal(r.status, 409);
  assert.equal(await existe(dir), true);
  assert.equal((await appel(`/api/eleves/${slug}/lecons/${lecons[0].id}`)).status, 200);
});

test('Supprimer : le dossier et les pages préparées disparaissent pour de bon ; Paliers de Badge et cartes restent ; le total d\'Étoiles baisse de celles de la Leçon', async () => {
  const { slug, lecons } = await eleveRevisions('Supprime-Test', 2);
  const [a, b] = lecons;
  const url = (id) => `/api/eleves/${slug}/lecons/${id}`;
  await appel(`${url(a.id)}/scores`, 'POST', { score: 90, page: '0002-volcans.html' }, le('2026-11-01T12:00:00.000Z')); // un jour où seule `a` a travaillé
  const avant = await vueArchive(slug);
  await fs.mkdir(path.join(eleves, slug, 'pages-preparees', a.id), { recursive: true });
  await fs.writeFile(path.join(eleves, slug, 'pages-preparees', a.id, 'x.html'), '<p>x</p>');
  await appel(`${url(a.id)}/archivage`, 'POST');
  assert.equal((await appel(url(a.id), 'DELETE')).status, 200);
  assert.equal(await existe(path.join(eleves, slug, 'lecons', a.id)), false);
  assert.equal(await existe(path.join(eleves, slug, 'pages-preparees', a.id)), false);
  assert.equal((await appel(url(a.id))).status, 404);
  assert.deepEqual((await appel(`/api/eleves/${slug}/lecons`)).data.map((l) => l.id), [b.id]);
  assert.deepEqual((await appel(`/api/eleves/${slug}/lecons?archivees=1`)).data, []);
  // Rien ne recrée le dossier (tâches de fond comprises).
  await pause(400);
  assert.equal(await existe(path.join(eleves, slug, 'lecons', a.id)), false);
  // Paliers de Badge acquis : jamais retirés ; le total d'Étoiles est recalculé depuis les Leçons restantes.
  const apres = await vueArchive(slug);
  for (const badge of avant.collection) {
    const reste = badgeDe({ collection: apres.collection }, badge.id);
    assert.equal(reste.palier, badge.palier, `Palier de ${badge.id} conservé`);
  }
  assert.ok(apres.totaux.etoiles <= avant.totaux.etoiles);
  // Calendrier et Série de jours (#203) : calculés depuis les Leçons restantes. Un jour où seule la Leçon supprimée a travaillé
  // disparaît ; un jour où une autre Leçon a travaillé reste « plein », avec moins de quiz.
  const jours = (vue) => Object.fromEntries(vue.calendrier.jours.map((j) => [j.jour, j.quiz]));
  assert.deepEqual([jours(avant)['2026-11-01'], jours(avant)['2026-11-02']], [1, 2]);
  assert.deepEqual([jours(apres)['2026-11-01'], jours(apres)['2026-11-02']], [undefined, 1]);
  assert.deepEqual(apres.cartes, avant.cartes);
  // Recharger : la Leçon ne revient pas.
  assert.equal((await appel(`/api/eleves/${slug}/lecons`)).data.some((l) => l.id === a.id), false);
});

test('Propositions : une Leçon archivée compte toujours parmi les Leçons déjà faites (pas reproposée)', async () => {
  const { slug, lecons } = await eleveRevisions('Archive-Propositions', 1);
  await appel(`/api/eleves/${slug}/lecons/${lecons[0].id}/archivage`, 'POST');
  await appel(`/api/eleves/${slug}/propositions`, 'POST');
  await attendrePropositions(slug);
  assert.match(await argsPropositions(), /Les volcans/);
});

// Badges surprise du Rythme (#219) : sans rétroactivité, annoncées une fois au Retour de quiz qui les gagne, avec leur phrase.
test('Badges surprise du Rythme : rien d\'office avant la livraison ; « Sept d\'un coup » annoncé une fois, avec sa phrase', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Surprise-Rythme', 1); // lundi 2 novembre : une page terminée
  const url = `/api/eleves/${slug}/badges`;
  await appel(`${url}?ouverture=1`, 'GET', undefined, le('2026-11-10T12:00:00.000Z'));
  const retour = async (jour) => {
    const corps = { score: 90, page: '0002-volcans.html' };
    const date = `2026-11-${jour}T12:00:00.000Z`;
    await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corps, le(date));
    return (await appel(`/api/eleves/${slug}/lecons/${lecon.id}/retours`, 'POST', corps, le(date))).data.messages.at(-1).texte;
  };
  for (const jour of ['11', '12', '13', '14', '15', '16']) assert.doesNotMatch(await retour(jour), /Sept d’un coup/);
  assert.equal(badgeDe((await appel(url, 'GET', undefined, le('2026-11-16T13:00:00.000Z'))).data, 'sept-d-un-coup'), undefined, 'cachée tant que non trouvée');
  assert.match(await retour('17'), /Nouveau badge : Sept d’un coup/);
  const vue = (await appel(url, 'GET', undefined, le('2026-11-17T13:00:00.000Z'))).data;
  const sept = badgeDe(vue, 'sept-d-un-coup');
  assert.deepEqual({ jour: sept.jour, palier: sept.palier, surprise: sept.surprise }, { jour: '2026-11-17', palier: 'unique', surprise: true });
  assert.match(sept.phrase, /Sept jours d’affilée/);
  assert.deepEqual(vue.nouveaux.filter((n) => n.id === 'sept-d-un-coup').length, 1);
  assert.doesNotMatch(await retour('18'), /Sept d’un coup/, 'pas d\'annonce en double');
  assert.equal(badgeDe((await appel(url, 'GET', undefined, le('2026-11-18T13:00:00.000Z'))).data, 'mois-complet'), undefined);
});

// Badges surprise de la Curiosité (#221) : événements `photo-lecon` et nombre de Questions de la série terminée.
test('📸 Cliché ! : une Leçon créée à partir d\'une photo note `photo-lecon` et trouve la surprise ; un PDF seul, non', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Cliche-Test', age: 11, niveau: 'Primaire 6' })).status, 201);
  const slug = 'cliche-test';
  const url = `/api/eleves/${slug}/badges`;
  const faux = Buffer.from('faux').toString('base64');
  const creer = (nom, date) => avecFichier('objectifs', () => appel(`/api/eleves/${slug}/lecons`, 'POST', { fichiers: [{ nom, data: faux }] }, le(date)));
  assert.equal((await creer('page.pdf', '2026-11-12T12:00:00.000Z')).status, 201);
  assert.deepEqual((await evenementsDe(slug)).filter((e) => e.type === 'photo-lecon'), []);
  assert.equal(badgeDe((await appel(url, 'GET', undefined, le('2026-11-12T13:00:00.000Z'))).data, 'cliche'), undefined);
  const photo = await creer('page.JPG', '2026-11-13T12:00:00.000Z');
  assert.equal(photo.status, 201);
  assert.deepEqual((await evenementsDe(slug)).filter((e) => e.type === 'photo-lecon'), [{ type: 'photo-lecon', date: '2026-11-13T12:00:00.000Z', lecon: photo.data.id }]);
  const vue = (await appel(url, 'GET', undefined, le('2026-11-13T13:00:00.000Z'))).data;
  assert.deepEqual(badgeDe(vue, 'cliche'), { id: 'cliche', emoji: '📸', nom: 'Cliché !', phrase: 'Une Leçon créée à partir d’une photo.', surprise: true, palier: 'unique', jour: '2026-11-13' });
});

test('🔟 Série pleine : la fin de Révision du jour note le nombre de Questions servies que l\'écran envoie', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Serie-Pleine', 1);
  await repondreRevision(slug, lecon, 'q1', 0, LENDEMAIN);
  const fin = (corps, date) => appel(`/api/eleves/${slug}/revisions/terminee`, 'POST', corps, le(date));
  assert.equal((await fin({ questions: 10 }, LENDEMAIN)).status, 200);
  assert.equal((await fin({ questions: 'dix' }, LENDEMAIN)).status, 200);
  assert.deepEqual((await evenementsDe(slug)).filter((e) => e.type === 'revision-terminee').map((e) => e.questions), [10, undefined]);
});

// Badges surprise de Mémoire et progression (#220) : l'événement `niveau-atteint` et « Haut niveau ».
test('Badges surprise : « Haut niveau » d\'après l\'événement `niveau-atteint`, noté une seule fois, avec sa phrase', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Niveau-Test', age: 10, niveau: 'Primaire 5' })).status, 201);
  const slug = 'niveau-test';
  const lecon = await avecFichier('objectifs-elargis', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les volcans' }, le('2026-11-12T12:00:00.000Z'))).data);
  const score = (jour, objectifs) => appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', { score: 90, page: '0002-volcans.html', objectifs }, le(`2026-11-${jour}T12:00:00.000Z`));
  const niveaux = async () => (await evenementsDe(slug)).filter((e) => e.type === 'niveau-atteint');
  assert.equal((await score('13', [1, 2, 3])).data.niveauLecon, 4);
  assert.deepEqual(await niveaux(), [], 'Niveau 4 : rien');
  const url = `/api/eleves/${slug}/badges`;
  assert.equal(badgeDe((await appel(url, 'GET', undefined, le('2026-11-13T13:00:00.000Z'))).data, 'haut-niveau'), undefined);
  assert.equal((await score('14', [4])).data.niveauLecon, 5);
  assert.deepEqual(await niveaux(), [{ type: 'niveau-atteint', date: '2026-11-14T12:00:00.000Z', lecon: lecon.id, niveau: 5 }]);
  await score('15', [1, 2, 3, 4]);
  assert.equal((await niveaux()).length, 1, 'une seule fois par Leçon et par niveau');
  const vue = (await appel(url, 'GET', undefined, le('2026-11-15T13:00:00.000Z'))).data;
  const haut = badgeDe(vue, 'haut-niveau');
  assert.deepEqual({ jour: haut.jour, palier: haut.palier, surprise: haut.surprise }, { jour: '2026-11-14', palier: 'unique', surprise: true });
  assert.match(haut.phrase, /Niveau 5/);
  assert.equal(badgeDe(vue, 'sommet'), undefined);
});

test('Badges surprise : un saut du Niveau 4 au Niveau 10 en un quiz donne « Haut niveau » et « Sommet », annoncés une seule fois', async () => {
  assert.equal((await appel('/api/eleves', 'POST', { pseudo: 'Saut-Niveau', age: 10, niveau: 'Primaire 5' })).status, 201);
  const slug = 'saut-niveau';
  const lecon = await avecFichier('objectifs-dix', async () => (await appel(`/api/eleves/${slug}/lecons`, 'POST', { sujet: 'les volcans' }, le('2026-11-12T12:00:00.000Z'))).data);
  const url = `/api/eleves/${slug}/badges`;
  const quiz = async (jour, objectifs) => {
    const corps = { score: 90, page: '0002-volcans.html', objectifs };
    const date = `2026-11-${jour}T12:00:00.000Z`;
    const score = await appel(`/api/eleves/${slug}/lecons/${lecon.id}/scores`, 'POST', corps, le(date));
    const retour = await appel(`/api/eleves/${slug}/lecons/${lecon.id}/retours`, 'POST', corps, le(date));
    return { niveau: score.data.niveauLecon, texte: retour.data.messages.at(-1).texte };
  };
  assert.equal((await quiz('13', [1, 2, 3])).niveau, 4);
  const saut = await quiz('14', [4, 5, 6, 7, 8, 9]);
  assert.equal(saut.niveau, 10);
  assert.deepEqual((await evenementsDe(slug)).filter((e) => e.type === 'niveau-atteint').map((e) => e.niveau), [5, 10]);
  assert.match(saut.texte, /Haut niveau/);
  assert.match(saut.texte, /Sommet/);
  const vue = (await appel(url, 'GET', undefined, le('2026-11-14T13:00:00.000Z'))).data;
  assert.deepEqual([badgeDe(vue, 'haut-niveau').jour, badgeDe(vue, 'sommet').jour], ['2026-11-14', '2026-11-14']);
  assert.equal(vue.nouveaux.filter((n) => n.id === 'haut-niveau').length, 1);
  assert.equal(vue.nouveaux.filter((n) => n.id === 'sommet').length, 1);
  const deuxieme = (await appel(url, 'GET', undefined, le('2026-11-14T14:00:00.000Z'))).data;
  assert.deepEqual(deuxieme.collection.filter((b) => ['haut-niveau', 'sommet'].includes(b.id)), vue.collection.filter((b) => ['haut-niveau', 'sommet'].includes(b.id)));
  for (const id of ['haut-niveau', 'sommet']) assert.equal(deuxieme.nouveaux.filter((n) => n.id === id).length, 1, 'pas de doublon à la deuxième lecture');
  const suite = await quiz('15', [10]);
  assert.doesNotMatch(suite.texte, /Haut niveau|Sommet/, 'pas d\'annonce en double');
});

// Cartes de ligne, versions (#236) : la Vue parent liste les cartes (Leçon supprimée comprise), le parent choisit la
// version active, sans changer l'état de retournement de l'Élève.
test('Vue parent : rubrique Cartes et choix de la version active, retournement intact', async () => {
  const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Cartes-Versions', age: 11, niveau: 'Primaire 6' })).data.slug;
  const svg = (n) => ({ l1: `<svg id="a${n}"/>`, l2: `<svg id="b${n}"/>`, heros: `<svg id="c${n}"/>` });
  const carte = { lecon: 'sans-lecon', titre: 'Les volcans', categorie: 'Sciences', objectifs: 3, jourAcquisition: '2026-10-03', etat: 'prete', essais: 1, calques: svg(1), prete: '2026-10-03T10:00:00.000Z', retourne: '2026-10-04T10:00:00.000Z' };
  const ancien = { version: 1, livraison: '2026-09-30T10:00:00.000Z', son: false, ecartees: [], cartes: { [carte.lecon]: carte }, paliers: {} };
  await fs.writeFile(path.join(eleves, slug, 'cartes.json'), JSON.stringify(ancien)); // fichier d'avant les versions
  const lire = async () => (await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-10-10T10:00:00.000Z'))).data.cartes.lignes;
  const avant = await lire();
  assert.deepEqual(avant.map((c) => [c.lecon, c.statut, c.leconSupprimee, c.versionActive, c.versions.length]), [['sans-lecon', 'retournee', true, 1, 1]]);
  // Une deuxième version, ajoutée comme le fera la régénération (#237) : le fichier garde la 1.
  const { ajouterVersion } = await import('../lib/cartes.js');
  await fs.writeFile(path.join(eleves, slug, 'cartes.json'), JSON.stringify(ajouterVersion(ancien, 'sans-lecon', { style: 'moment', idee: null, calques: Object.values(svg(2)), ajout: null, intitules: [] }, Date.parse('2026-10-05T10:00:00.000Z'))));
  const url = `/api/eleves/${slug}/parent/cartes/version`;
  assert.deepEqual((await appel(url, 'POST', { id: 'sans-lecon', version: 2 })).data, { statut: 'choisie' });
  const vue = (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le('2026-10-10T10:00:00.000Z'))).data.cartesLigne[0];
  assert.deepEqual([vue.calques, vue.retourne], [Object.values(svg(2)), '2026-10-04T10:00:00.000Z']);
  assert.deepEqual((await appel(url, 'POST', { id: 'sans-lecon', version: 1 })).data, { statut: 'choisie' }); // retour à la 1
  assert.equal((await lire())[0].versions.length, 2);
  assert.equal((await appel(url, 'POST', { id: 'sans-lecon', version: 9 })).status, 404);
  assert.equal((await appel(url, 'POST', { id: 'inconnue', version: 1 })).status, 404);
});

// Cartes de Badge, versions (#238) : la Vue parent liste Familles et surprises (pas encore trouvées comprises), le choix
// vaut pour tous les Paliers et remplace le dessin de Mes badges, sans toucher au retournement.
test('Vue parent : cartes de Badge, choix de la version active pour la Famille entière', async () => {
  const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Cartes-Badges', age: 11, niveau: 'Primaire 6' })).data.slug;
  const svg = { l1: '<svg id="l1"/>', l2: '<svg id="l2"/>', heros: '<svg id="heros"/>' };
  const { ajouterVersionBadge } = await import('../lib/cartes-badge.js');
  const retourne = { 'memoire/bronze': { retourne: '2026-10-04T10:00:00.000Z' }, 'memoire/argent': { retourne: null } };
  const ancien = { version: 1, livraison: '2026-09-30T10:00:00.000Z', son: false, ecartees: [], cartes: {}, paliers: retourne };
  await fs.writeFile(path.join(eleves, slug, 'cartes.json'), JSON.stringify(ancien)); // fichier d'avant les cartes de Badge
  const lire = async () => (await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, le('2026-10-10T10:00:00.000Z'))).data.cartes.badges;
  const avant = await lire();
  assert.ok(avant.find((b) => b.id === 'memoire' && b.versionActive === 1 && b.versions.length === 1));
  assert.ok(avant.find((b) => b.surprise && !b.trouve), 'une surprise pas encore trouvée est visible du parent');
  await fs.writeFile(path.join(eleves, slug, 'cartes.json'), JSON.stringify(ajouterVersionBadge(ancien, 'memoire', svg, Date.parse('2026-10-05T10:00:00.000Z'))));
  const url = `/api/eleves/${slug}/parent/cartes/badge-version`;
  assert.deepEqual((await appel(url, 'POST', { id: 'memoire', version: 2 })).data, { statut: 'choisie' });
  const eleve = (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le('2026-10-10T10:00:00.000Z'))).data;
  assert.deepEqual(eleve.calquesBadge, { memoire: svg });
  const fichier = JSON.parse(await fs.readFile(path.join(eleves, slug, 'cartes.json'), 'utf8'));
  assert.deepEqual(fichier.paliers, retourne, 'le retournement ne change pas');
  assert.deepEqual((await appel(url, 'POST', { id: 'memoire', version: 1 })).data, { statut: 'choisie' }); // retour au dessin d'origine
  assert.equal((await lire()).find((b) => b.id === 'memoire').versions.length, 2);
  assert.equal((await appel(url, 'POST', { id: 'memoire', version: 9 })).status, 404);
  assert.equal((await appel(url, 'POST', { id: 'inconnu', version: 1 })).status, 404);
});

test('Régénérer un Badge sans fichier de cartes livré : la régénération part, le Badge appartient à l\'Élève', async () => {
  await attendreCartesAuRepos();
  const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Badge-Sans-Cartes', age: 11, niveau: 'Primaire 6' })).data.slug;
  await fs.rm(path.join(eleves, slug, 'cartes.json'), { force: true });
  for (const f of ['lancements-carte', 'args-carte', 'prompt-carte']) await fs.rm(path.join(dossier, f), { force: true });
  assert.deepEqual((await regenererBadge(slug, 'memoire')).data, { statut: 'demandee' });
  const e = await sonderJusqua(async () => (await badgesDe(slug)).memoire, (x) => x && !x.regeneration && x.versions?.length === 1, 'Régénération jamais finie');
  assert.deepEqual([e.versions.map((v) => v.numero), e.versionActive], [[2], 1]);
});

test('Régénérer, file mixte : un seul tour à la fois par Élève, les cartes de ligne passent avant les cartes de Badge en attente', async () => {
  const { slug, lecon, declencher, etat } = await eleveCarte('Carte-File-Mixte');
  await declencher();
  await etat();
  await fs.rm(path.join(dossier, 'ordre-carte'), { force: true });
  await avecFichier('carte-attendre', async () => {
    await regenererBadge(slug, 'memoire'); // premier tour : il occupe l'Élève
    await sonderJusqua(nbLancementsCartes, (n) => n === 2, 'Régénération de Badge jamais lancée');
    await regenererBadge(slug, 'curieux');
    await regenerer(slug, lecon.id); // demandée après le Badge en attente, mais passe avant lui
    await pause(300);
    assert.equal(await nbLancementsCartes(), 2, 'un seul tour à la fois');
  });
  await sonderJusqua(async () => ((await badgesDe(slug)).curieux?.versions?.length ?? 0) + ((await versionsDe(slug, lecon.id))[0] - 1), (n) => n === 2, 'File jamais vidée');
  await sonderJusqua(async () => (await badgesDe(slug)).curieux, (e) => e && !e.regeneration, 'Régénération jamais finie');
  assert.equal(await nbLancementsCartes(), 4);
  assert.deepEqual((await fs.readFile(path.join(dossier, 'ordre-carte'), 'utf8')).trim().split('\n'), ['memoire', lecon.id, 'curieux']);
});

// Objectif du jour en minutes (#243) : le temps actif envoyé par l'écran, l'objectif lu dans le Profil, l'Étoile et
// l'annonce au Retour de quiz seulement, une fois par jour.
const gestesToutesLesMinutes = (debut, minutes) => Array.from({ length: minutes + 1 }, (_, i) => Date.parse(debut) + i * 60_000);

test('Objectif du jour en minutes : temps actif enregistré par jour, Profil en minutes, annonce et Étoile au Retour de quiz une fois par jour', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Minutes-Api', 1);
  assert.equal((await appel(`/api/eleves/${slug}`)).data.objectifMode, 'activite');
  assert.equal((await appel(`/api/eleves/${slug}`, 'PUT', { objectifMode: 'minutes', objectifMinutes: 15 })).status, 200);
  const temps = (instants, date = LENDEMAIN) => appel(`/api/eleves/${slug}/temps-actif`, 'POST', { instants }, le(date));
  assert.equal((await temps('beaucoup')).status, 400);
  // 10 minutes de gestes, puis un geste 3 minutes plus tard (pause non comptée), puis un geste dans le futur (ignoré).
  const dix = gestesToutesLesMinutes('2026-11-03T10:00:00.000Z', 10);
  assert.deepEqual((await temps([...dix, dix.at(-1) + 180_000, Date.parse(LENDEMAIN) + 60_000])).data.parJour, { '2026-11-03': 600 });
  const rythme = async () => (await appel(`/api/eleves/${slug}/rythme`, 'GET', undefined, le(LENDEMAIN))).data;
  assert.deepEqual((await rythme()).objectifDuJour, { mode: 'minutes', revisions: 0, revisionsVisees: 5, pages: 0, pagesVisees: 1, atteint: false, minutes: 10, minutesVisees: 15 });
  // Un quiz de page ne suffit plus en minutes : pas d'annonce.
  const quiz = (page) => quizDuJour(slug, lecon, LENDEMAIN, page).then(() => appel(`/api/eleves/${slug}/lecons/${lecon.id}`, 'GET', undefined, le(LENDEMAIN)));
  const sansAnnonce = (await quiz('0003-volcans.html')).data.messages.at(-1);
  assert.equal(sansAnnonce.retourQuiz.objectifDuJour, undefined);
  assert.doesNotMatch(sansAnnonce.texte, /Objectif du jour/);
  // 5 minutes de plus : objectif atteint, annoncé à la fin de la page suivante seulement, avec son Étoile.
  await temps(gestesToutesLesMinutes('2026-11-03T11:00:00.000Z', 5));
  assert.equal((await rythme()).objectifDuJour.atteint, true);
  const annonce = (await quiz('0004-volcans.html')).data.messages.at(-1);
  assert.equal(annonce.retourQuiz.objectifDuJour, true);
  assert.match(annonce.texte, /🎯 Objectif du jour atteint : une Étoile de plus ! Tu peux t’arrêter là, ou continuer/);
  const encore = (await quiz('0005-volcans.html')).data.messages.at(-1);
  assert.equal(encore.retourQuiz.objectifDuJour, undefined, 'une seule annonce et une seule Étoile par jour');
  assert.deepEqual((await evenementsDe(slug)).filter((e) => e.type === 'objectif-atteint').map((e) => e.date), [LENDEMAIN]);
  assert.deepEqual((await evenementsDe(slug)).filter((e) => e.type === 'temps-actif').map((e) => [e.jour, e.secondes]), [['2026-11-03', 600], ['2026-11-03', 300]]);
});

test('Objectif du jour en minutes : atteint par le Temps actif seul (lecture d\'une page, puis l\'Élève s\'arrête), il rapporte son Étoile', async () => {
  const { slug } = await eleveRevisions('Minutes-Seules', 1);
  await appel(`/api/eleves/${slug}`, 'PUT', { objectifMode: 'minutes', objectifMinutes: 10 });
  const etoiles = async () => (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le(LENDEMAIN))).data.totaux.etoiles;
  const avant = await etoiles();
  const neuf = await appel(`/api/eleves/${slug}/temps-actif`, 'POST', { instants: gestesToutesLesMinutes('2026-11-03T10:00:00.000Z', 9) }, le(LENDEMAIN));
  assert.equal(neuf.data.recompenses, undefined);
  const dix = await appel(`/api/eleves/${slug}/temps-actif`, 'POST', { instants: gestesToutesLesMinutes('2026-11-03T10:09:00.000Z', 1) }, le(LENDEMAIN));
  assert.equal(dix.data.recompenses.objectifDuJour, true);
  assert.equal(await etoiles(), avant + 1);
});

test('Objectif du jour : son Étoile s\'ajoute à celle de la Révision du jour menée jusqu\'au bout, annoncée à la fin de la série', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Minutes-Revision', 1);
  await appel(`/api/eleves/${slug}`, 'PUT', { objectifMode: 'minutes', objectifMinutes: 10 });
  const etoiles = async () => (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le(LENDEMAIN))).data.totaux.etoiles;
  const avant = await etoiles();
  // Le Temps actif atteint l'Objectif et note son Étoile ; la réponse en révision qui suit l'annonce, une seule fois.
  await appel(`/api/eleves/${slug}/temps-actif`, 'POST', { instants: gestesToutesLesMinutes('2026-11-03T10:00:00.000Z', 10) }, le(LENDEMAIN));
  const reponse = (await repondreRevision(slug, lecon, 'q1', 0, LENDEMAIN)).data;
  assert.equal(reponse.recompenses.objectifDuJour, true);
  const fin = (await terminerRevision(slug, LENDEMAIN)).data;
  assert.equal(fin.recompenses.etoile, true);
  assert.equal(fin.recompenses.objectifDuJour, undefined);
  assert.equal(await etoiles(), avant + 2);
  // Le même jour, une autre série : ni l'une ni l'autre Étoile.
  await repondreRevision(slug, lecon, 'q2', 1, '2026-11-03T16:00:00.000Z');
  const encore = (await terminerRevision(slug, '2026-11-03T16:00:00.000Z')).data;
  assert.equal(encore.recompenses.etoile, false);
  assert.equal(encore.recompenses.objectifDuJour, undefined);
});

test('Révision : une Étoile toutes les 10 bonnes réponses du jour, 2 Étoiles de révision au plus par jour, série terminée comprise', async () => {
  const { slug, lecons: [lecon] } = await eleveRevisions('Dix-Bonnes', 1);
  await appel(`/api/eleves/${slug}`, 'PUT', { objectifMode: 'minutes', objectifMinutes: 30 }); // l'Objectif du jour reste hors jeu
  const etoiles = async (date = LENDEMAIN) => (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le(date))).data.totaux.etoiles;
  const avant = await etoiles();
  const gagnees = [];
  // Une fausse (ne compte pas), puis 10 justes : l'Étoile arrive à la 10e juste, pas avant.
  assert.equal((await repondreRevision(slug, lecon, 'q1', 1, LENDEMAIN)).data.recompenses, undefined);
  for (let i = 1; i <= 10; i++) gagnees.push((await repondreRevision(slug, lecon, 'q1', 0, LENDEMAIN)).data.recompenses?.etoileBonnes === true);
  assert.deepEqual(gagnees, [...Array(9).fill(false), true]);
  assert.equal(await etoiles(), avant + 1);
  // La série terminée rapporte la 2e : le plafond du jour est atteint, 10 justes de plus ne rapportent rien.
  assert.equal((await terminerRevision(slug, LENDEMAIN)).data.recompenses.etoile, true);
  for (let i = 1; i <= 10; i++) assert.equal((await repondreRevision(slug, lecon, 'q1', 0, LENDEMAIN)).data.recompenses, undefined);
  assert.equal(await etoiles(), avant + 2);
  assert.deepEqual((await evenementsDe(slug)).filter((e) => e.type === 'bonnes-reponses').map((e) => e.total), [10]);
  // Le lendemain, 20 justes d'abord : 2 Étoiles, et la série terminée ensuite n'en rapporte pas (l'écran le dit).
  const SURLENDEMAIN = '2026-11-04T10:00:00.000Z';
  for (let i = 1; i <= 20; i++) await repondreRevision(slug, lecon, 'q1', 0, SURLENDEMAIN);
  const fin = (await terminerRevision(slug, SURLENDEMAIN)).data.recompenses;
  assert.equal(fin.etoile, false);
  assert.equal(fin.plafondRevision, true);
  assert.equal(await etoiles(SURLENDEMAIN), avant + 4);
});

// Bulletin (#244) : dépôt, relevé en arrière-plan (tâche « bulletin », Coût compté), relecture, historique et Matières à soutenir.
const bulletins = (slug) => `/api/eleves/${slug}/parent/bulletins`;
const releveFini = (slug) => sonderJusqua(async () => (await appel(bulletins(slug))).data, (d) => d.releve && d.releve.etat !== 'en-cours', 'Relevé du bulletin jamais fini');
const photo = [{ nom: 'bulletin.jpg', data: Buffer.from('photo').toString('base64') }];

test('Bulletin : un dépôt donne un relevé modifiable, proposé sans « Non évalué », puis gardé daté', async () => {
  await fs.rm(path.join(dossier, 'bulletin-illisible'), { force: true });
  const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Bulletin-S1', age: 12, niveau: 'Secondaire 1' })).data.slug;
  assert.equal((await appel(bulletins(slug), 'POST', { fichiers: photo })).status, 202);
  const d = await releveFini(slug);
  assert.equal(d.releve.etat, 'pret');
  assert.deepEqual(d.releve.releve.matieres.map((m) => m.resultat.valeur), ['NA', 'NE', 12]); // tels quels
  assert.deepEqual(d.proposees, ['FHGES']);
  assert.ok(d.categories.includes('FHGES'));
  assert.equal((await appel(`/api/eleves/${slug}/couts`)).data.parTache.bulletin.tours, 1);
  // Le parent corrige puis enregistre : le relevé relu fait foi.
  const releve = { ...d.releve.releve, matieres: d.releve.releve.matieres.map((m) => (m.intitule === 'Sciences' ? { ...m, remarques: 'Absent au contrôle.' } : m)) };
  const apres = (await appel(bulletins(slug), 'PUT', { releve, soutenir: ['FHGES', 'Inconnue'] })).data;
  assert.deepEqual(apres.matieresASoutenir, ['FHGES']);
  assert.equal(apres.releve, null);
  assert.equal(apres.bulletins[0].releve.matieres[1].remarques, 'Absent au contrôle.');
  // Un deuxième bulletin met à jour les Matières à soutenir, le premier reste consultable.
  const second = (await appel(bulletins(slug), 'PUT', { releve: { matieres: [{ intitule: 'Sciences', categorie: 'Sciences', resultat: { forme: 'appreciation', valeur: 'Non acquis' } }] }, soutenir: ['Sciences'] })).data;
  assert.equal(second.bulletins.length, 2);
  assert.deepEqual(second.matieresASoutenir, ['Sciences']);
  // Et à la main.
  const coche = (await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'FHGES', soutenir: true })).data;
  assert.deepEqual(coche.matieresASoutenir, ['Sciences', 'FHGES']);
  assert.equal((await appel(`/api/eleves/${slug}/parent/matieres-a-soutenir`, 'PUT', { categorie: 'Cuisine', soutenir: true })).status, 400);
});

test('Bulletin illisible : échec annoncé, saisie à la main possible', async () => {
  await fs.writeFile(path.join(dossier, 'bulletin-illisible'), '');
  try {
    const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Bulletin-Flou', age: 8, niveau: 'Primaire 3' })).data.slug;
    await appel(bulletins(slug), 'POST', { fichiers: photo });
    assert.equal((await releveFini(slug)).releve.etat, 'echec');
    assert.equal((await appel(bulletins(slug), 'PUT', { releve: { matieres: [] } })).status, 400);
    const main = (await appel(bulletins(slug), 'PUT', { releve: { matieres: [{ intitule: 'Éveil', categorie: 'Sciences', resultat: { forme: 'points', valeur: 4, sur: 10 } }] }, soutenir: ['Sciences'] })).data;
    assert.equal(main.bulletins.length, 1);
    assert.deepEqual(main.matieresASoutenir, ['Sciences']);
  } finally {
    await fs.rm(path.join(dossier, 'bulletin-illisible'), { force: true });
  }
});

// Emploi du temps (#267) : dépôt, relevé en arrière-plan (tâche « emploiDuTemps », Coût compté), relecture, grille
// active et anciennes gardées.
const emploiDuTemps = (slug) => `/api/eleves/${slug}/parent/emploi-du-temps`;
const horaireFini = (slug) => sonderJusqua(async () => (await appel(emploiDuTemps(slug))).data, (d) => d.releve && d.releve.etat !== 'en-cours', 'Relevé de l’horaire jamais fini');
const horaire = [{ nom: 'horaire.jpg', data: Buffer.from('photo').toString('base64') }];

test('Emploi du temps : sans grille, rien d’actif ; un dépôt donne une grille à relire, puis enregistrée et active', async () => {
  await fs.rm(path.join(dossier, 'horaire-illisible'), { force: true });
  const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Horaire-S1', age: 12, niveau: 'Secondaire 1' })).data.slug;
  const vide = (await appel(emploiDuTemps(slug))).data;
  assert.equal(vide.active, null);
  assert.ok(vide.categories.includes('FHGES'));
  assert.equal((await appel(emploiDuTemps(slug), 'POST', { fichiers: horaire })).status, 202);
  const d = await horaireFini(slug);
  assert.equal(d.releve.etat, 'pret');
  assert.equal(d.releve.grille.periodes.length, 8);
  assert.deepEqual(d.releve.grille.periodes[4].cases.mardi.matieres.map((m) => m.intitule), ['FMTT', 'Maths G2']);
  assert.equal(d.active, null, 'rien n’est actif tant que le parent n’a pas relu');
  const args = await fs.readFile(path.join(dossier, 'args-horaire'), 'utf8');
  assert.match(args, /--model\nopus/);
  assert.match(args, /FRges/);
  assert.equal((await appel(`/api/eleves/${slug}/couts`)).data.parTache.emploiDuTemps.tours, 1);
  assert.equal((await appel(`/api/eleves/${slug}/couts`)).data.parTache.bulletin.tours, 0);
  // Le parent réduit l'alternance à Maths (son groupe), puis enregistre.
  const grille = structuredClone(d.releve.grille);
  for (const p of grille.periodes.filter((x) => [5, 6].includes(x.numero))) p.cases.mardi.matieres = [p.cases.mardi.matieres[1]];
  const apres = (await appel(emploiDuTemps(slug), 'PUT', { grille })).data;
  assert.equal(apres.releve, null);
  assert.deepEqual(apres.active.grille.periodes[4].cases.mardi, { type: 'cours', matieres: [{ categorie: 'Mathématiques', intitule: 'Maths G2' }] });
  assert.ok(apres.active.date);
});

test('Emploi du temps : illisible, saisie à la main ; recharger garde l’ancienne grille, datée, seule la dernière active', async () => {
  await fs.writeFile(path.join(dossier, 'horaire-illisible'), '');
  try {
    const slug = (await appel('/api/eleves', 'POST', { pseudo: 'Horaire-Flou', age: 9, niveau: 'Primaire 4' })).data.slug;
    await appel(emploiDuTemps(slug), 'POST', { fichiers: horaire });
    assert.equal((await horaireFini(slug)).releve.etat, 'echec');
    assert.equal((await appel(emploiDuTemps(slug), 'DELETE')).data.releve, null, 'l’échec lu est oublié');
    assert.equal((await appel(emploiDuTemps(slug), 'PUT', { grille: { periodes: [{ numero: 1, cases: {} }] } })).status, 400);
    const cours = (categorie, intitule) => ({ type: 'cours', matieres: [{ categorie, intitule }] });
    const premiere = { periodes: [{ numero: 1, cases: { lundi: cours('Français', 'Français'), mardi: cours('Cuisine', 'Atelier') } }] };
    const un = (await appel(emploiDuTemps(slug), 'PUT', { grille: premiere }, { 'X-Cartable-Maintenant': '2026-09-01T08:00:00.000Z' })).data;
    assert.equal(un.active.grille.periodes[0].cases.mardi.matieres[0].categorie, 'Autre');
    const seconde = { periodes: [{ numero: 2, heures: '9:00-9:50', cases: { jeudi: cours('Mathématiques', 'Maths') } }] };
    const deux = (await appel(emploiDuTemps(slug), 'PUT', { grille: seconde }, { 'X-Cartable-Maintenant': '2027-09-01T08:00:00.000Z' })).data;
    assert.equal(deux.active.date, '2027-09-01T08:00:00.000Z');
    assert.deepEqual(deux.active.grille.periodes.map((p) => p.numero), [2]);
    assert.equal(deux.grilles, undefined, 'les anciennes ne sont pas montrées');
    const fichier = JSON.parse(await fs.readFile(path.join(eleves, slug, 'emploi-du-temps.json'), 'utf8'));
    assert.deepEqual(fichier.grilles.map((g) => g.date), ['2026-09-01T08:00:00.000Z', '2027-09-01T08:00:00.000Z']);
  } finally {
    await fs.rm(path.join(dossier, 'horaire-illisible'), { force: true });
  }
});

test('Épreuve externe (#248) : CEB proposé en 6e primaire, Bilan par discipline daté de l’épreuve, retrait par le parent', async () => {
  const quand = { 'X-Cartable-Maintenant': '2027-03-01T10:00:00.000Z' };
  const { slug } = (await appel('/api/eleves', 'POST', { pseudo: 'Ceb-Test', age: 11, niveau: 'Primaire 6' })).data;
  const [ceb] = (await appel(`/api/eleves/${slug}/epreuves`, 'GET', undefined, quand)).data;
  assert.equal(ceb.id, 'ceb-2027');
  assert.ok(ceb.disciplines.every((d) => d.proposer));
  const lecon = (await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Mathématiques', epreuve: 'ceb-2027' }, quand)).data;
  assert.equal(lecon.dateControle, '2027-06-21');
  assert.match(await argsDe(lecon), /Mission à écrire dans MISSION\.md : « être prêt pour [^»]*CEB[^»]* »/);
  const apres = (await appel(`/api/eleves/${slug}/epreuves`, 'GET', undefined, quand)).data[0];
  assert.equal(apres.disciplines.find((d) => d.categorie === 'Mathématiques').proposer, false);
  assert.equal((await appel(`/api/eleves/${slug}/parent`, 'GET', undefined, quand)).data.epreuves[0].id, 'ceb-2027');
  await appel(`/api/eleves/${slug}`, 'PUT', { epreuvesRetirees: ['ceb-2027'] });
  const retiree = (await appel(`/api/eleves/${slug}/epreuves`, 'GET', undefined, quand)).data[0];
  assert.equal(retiree.retiree, true);
  assert.ok(retiree.disciplines.every((d) => !d.proposer));
  assert.equal((await appel(`/api/eleves/${slug}/lecons`, 'POST', { bilan: 'Français', epreuve: 'ceb-2027' }, quand)).status, 400);
  // Changer de niveau la fait disparaître.
  await appel(`/api/eleves/${slug}`, 'PUT', { niveau: 'Secondaire 1' });
  assert.deepEqual((await appel(`/api/eleves/${slug}/epreuves`, 'GET', undefined, quand)).data, []);
});

// #256 : un Défi n'est réussi qu'à 80 % et sans aucune question comptée restée à 0 point (bonus exclus).
test('Défi sans trou : 83 % avec une question à 0 point → raté, Revoir ; sans question à 0 → réussi ; bonus à 0 sans effet', async () => {
  const pdf = Buffer.from('%PDF-1.4 faux').toString('base64');
  const q = (id, juste, autres = {}) => ({ id, enonce: `Question ${id} ?`, choisie: juste ? 'oui' : 'non', bonne: 'oui', juste, bonus: false, objectifs: [1], ...autres });
  const nouvelle = async () => {
    const lecon = (await appel('/api/eleves/zoe-test/lecons', 'POST', { fichiers: [{ nom: 'page.pdf', data: pdf }] })).data;
    const url = `/api/eleves/zoe-test/lecons/${lecon.id}`;
    await appel(`${url}/retours`, 'POST', { score: 90 });
    assert.equal((await appel(`${url}/rebonds`, 'POST', { action: 'defi' })).status, 200);
    return url;
  };
  const defi = async (url, questions) => {
    await appel(`${url}/scores`, 'POST', { score: 0, page: '0002-defi.html', questions });
    return (await appel(`${url}/retours`, 'POST', { score: 0, page: '0002-defi.html', questions })).data;
  };

  // 5 justes et 1 à 0 point : 83 %, mais un trou.
  const troue = await nouvelle();
  const rate = await defi(troue, [q('a', true), q('b', true), q('c', true), q('d', true), q('e', true), q('f', false)]);
  assert.equal(rate.messages.at(-1).retourQuiz.score, 83);
  assert.equal(rate.messages.at(-1).retourQuiz.action, 'revoir');
  assert.match(rate.messages.at(-1).texte, /Presque ! Une question est restée sans aucun point : on la revoit/);
  assert.doesNotMatch(rate.messages.at(-1).texte, /réussi/);
  assert.equal(rate.terminee, null);
  assert.equal((await appel(`${troue}/rebonds`, 'POST', { action: 'revoir' })).status, 200);

  // 4 justes et 2 justes à moitié : 83 %, aucun trou → réussi.
  const pleine = await nouvelle();
  const moitie = { points: 0.5 };
  const reussi = await defi(pleine, [q('a', true), q('b', true), q('c', true), q('d', true), q('e', false, moitie), q('f', false, moitie)]);
  assert.equal(reussi.messages.at(-1).retourQuiz.score, 83);
  assert.equal(reussi.messages.at(-1).retourQuiz.action, 'terminee');
  assert.ok(reussi.terminee);

  // Une question bonus à 0 ne compte pas.
  const bonus = await nouvelle();
  const avecBonus = await defi(bonus, [q('a', true), q('b', true), q('c', true), q('d', true), q('z', false, { bonus: true })]);
  assert.equal(avecBonus.messages.at(-1).retourQuiz.action, 'terminee');
});

// Vue parent : le parent ajoute ou retire des Étoiles à la main, avec un commentaire (le solde de l'Élève bouge, pas ses gains).
test('Vue parent : ajuster les Étoiles d\'un Élève change son solde, garde un historique commenté et ne touche pas aux Étoiles gagnées', async () => {
  const { slug } = await eleveRevisions('Parent-Etoiles', 1);
  const url = `/api/eleves/${slug}/parent/etoiles`;
  const solde = async () => (await appel(`/api/eleves/${slug}/badges`, 'GET', undefined, le(LENDEMAIN))).data.totaux;
  const avant = await solde();
  assert.equal(avant.solde, avant.etoiles);
  assert.equal((await appel(url, 'POST', { delta: 5, commentaire: '' }, le(LENDEMAIN))).status, 400);
  assert.equal((await appel(url, 'POST', { delta: 0, commentaire: 'x' }, le(LENDEMAIN))).status, 400);
  assert.equal((await appel(url, 'POST', { delta: -(avant.solde + 1), commentaire: 'Cinéma' }, le(LENDEMAIN))).status, 400, 'sous zéro');
  assert.equal((await appel(url, 'POST', { delta: 200, commentaire: 'Bonne action' }, le(LENDEMAIN))).status, 200);
  assert.equal((await appel(url, 'POST', { delta: -150, commentaire: 'Cinéma' }, le(LENDEMAIN))).status, 200);
  assert.equal((await appel(url, 'POST', { delta: -100, commentaire: 'Trop' }, le(LENDEMAIN))).status, 400);

  const apres = await solde();
  assert.equal(apres.etoiles, avant.etoiles);
  assert.equal(apres.solde, avant.etoiles + 50);
  const vue = await vueParentDe(slug, LENDEMAIN);
  assert.equal(vue.badges.solde, apres.solde);
  assert.deepEqual(vue.ajustementsEtoiles, [
    { date: LENDEMAIN, delta: -150, commentaire: 'Cinéma' },
    { date: LENDEMAIN, delta: 200, commentaire: 'Bonne action' },
  ]);
  assert.equal((await appel(url, 'GET', undefined, le(LENDEMAIN))).status, 405);
});

// Saisons de carte (#306) : le calcul tourne à la lecture de Mes badges, la Saison à découvrir se retourne une seule fois.
test('Saisons de carte : gagnée avec une réponse juste de Révision après 30 jours, à découvrir, retournée une fois', async () => {
  const { slug, lecon } = await leconAcquise('Cartes-Saison', ['2026-10-01T10:00:00.000Z', '2026-10-02T10:00:00.000Z']);
  const calques = ['<svg viewBox="0 0 10 10"></svg>', '<svg viewBox="0 0 10 10"></svg>', '<svg viewBox="0 0 10 10"></svg>'];
  const carte = { lecon: lecon.id, titre: 'Les volcans', categorie: 'Sciences', objectifs: 3, jourAcquisition: '2026-10-02', etat: 'prete', essais: 1, calques, prete: '2026-10-02T11:00:00.000Z', retourne: '2026-10-03T10:00:00.000Z' };
  await fs.writeFile(path.join(eleves, slug, 'cartes.json'), JSON.stringify({ version: 1, livraison: '2026-09-30T10:00:00.000Z', son: false, ecartees: [], cartes: { [lecon.id]: carte }, paliers: {} }));
  const avant = (await cartesDe(slug, '2026-11-05T10:00:00.000Z')).cartesLigne[0];
  assert.deepEqual([avant.saison, avant.saisonADecouvrir], [1, null]);
  const questionsFile = path.join(eleves, slug, 'lecons', lecon.id, 'questions.json');
  const questions = JSON.parse(await fs.readFile(questionsFile, 'utf8'));
  const [premiere] = Object.values(questions);
  premiere.journal.push({ date: '2026-11-05T12:00:00.000Z', juste: true, origine: 'revision' });
  await fs.writeFile(questionsFile, JSON.stringify(questions));
  const vue = await cartesDe(slug, '2026-11-05T13:00:00.000Z');
  assert.deepEqual([vue.cartesLigne[0].saison, vue.cartesLigne[0].saisonVue, vue.cartesLigne[0].saisonADecouvrir], [2, 1, 2]);
  assert.deepEqual(vue.aRetourner.filter((c) => c.type === 'saison'), [{ type: 'saison', id: lecon.id, saison: 2 }]);
  assert.equal(JSON.stringify(vue.cartesLigne[0]).includes('2026-11-05'), false); // jamais de date pour l'Élève
  const retourner = (corps, date) => appel(`/api/eleves/${slug}/cartes/retournement`, 'POST', corps, le(date));
  assert.equal((await retourner({ type: 'saison', id: lecon.id, saison: 2 }, '2026-11-06T09:00:00.000Z')).status, 200);
  assert.equal((await retourner({ type: 'saison', id: lecon.id, saison: 2 }, '2026-11-07T09:00:00.000Z')).status, 200); // idempotent
  assert.equal((await retourner({ type: 'saison', id: lecon.id, saison: 3 }, '2026-11-07T09:00:00.000Z')).status, 404);
  const fichier = JSON.parse(await fs.readFile(path.join(eleves, slug, 'cartes.json'), 'utf8'));
  assert.deepEqual(fichier.cartes[lecon.id].saisons, [{ saison: 2, jour: '2026-11-05', vue: '2026-11-06T09:00:00.000Z' }]);
  const apres = await cartesDe(slug, '2026-11-08T10:00:00.000Z');
  assert.deepEqual([apres.aRetourner.filter((c) => c.type === 'saison'), apres.cartesLigne[0].saisonADecouvrir, apres.cartesLigne[0].saisonVue], [[], null, 2]);
});
