// Point de la semaine (#246), parcours complet de l'Élève : photo de journal fictive repérée par un faux claude, confirmation
// matière par matière (une écriture illisible demandée, pas devinée), puis les questions de la Matière à soutenir,
// dans un vrai Chromium sans interface piloté par CDP (WebSocket natif de Node). Ignoré avec un message si Chromium est
// absent. Serveur sur un port libre, Élèves dans un dossier temporaire ; tout est arrêté et supprimé en fin de test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';

const RACINE = path.join(import.meta.dirname, '..');
const dansLePath = (nom) => (process.env.PATH ?? '').split(path.delimiter).filter(Boolean).map((d) => path.join(d, nom)).find((f) => { try { accessSync(f, constants.X_OK); return statSync(f).isFile(); } catch { return false; } });
const CHROMIUM = ['chromium', 'chromium-browser', 'google-chrome-stable', 'google-chrome'].map(dansLePath).find(Boolean);
const raison = CHROMIUM ? false : 'Chromium absent : test du Point de la semaine en navigateur ignoré';
if (raison) console.log(`# ${raison}`);

let dossier, serveur, chrome, base, cdp, slug;
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const portLibre = () => new Promise((resolve, reject) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  s.on('error', reject);
});
async function jusqua(fn, message, delai = 10_000) {
  const fin = Date.now() + delai;
  for (;;) {
    try { const v = await fn(); if (v) return v; } catch { /* pas encore */ }
    if (Date.now() > fin) throw new Error(`Délai dépassé : ${message}`);
    await attendre(50);
  }
}

async function ouvrirPage(portDebug) {
  const cibles = await (await fetch(`http://127.0.0.1:${portDebug}/json/list`)).json();
  const ws = new WebSocket(cibles.find((c) => c.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('CDP injoignable')); });
  let id = 0;
  const attentes = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id && attentes.has(m.id)) { const { resolve, reject } = attentes.get(m.id); attentes.delete(m.id); m.error ? reject(new Error(m.error.message)) : resolve(m.result); }
  };
  const envoyer = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; attentes.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluer = async (expression) => {
    const { result, exceptionDetails } = await envoyer('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  await envoyer('Runtime.enable');
  await envoyer('Page.enable');
  return { envoyer, evaluer, fermer: () => ws.close() };
}

// Faux claude : dans le dossier d'une semaine du journal, un repérage (Maths lues, Langue moderne illisible, Français) ;
// dans une Leçon, lesson.json et une page.
// Élève « Cdp-Doute » (#269) : une matière lue et trois doutes sur la matière (désaccord, alternance, case vide remplie).
const FAUX = `#!/bin/sh
case "$PWD" in
  */cdp-doute/journaux/20*-W*)
    cat > reperage.json <<'FIN'
{"matieres":[{"categorie":"Sciences","notion":"Les circuits","creneaux":[{"jour":"lundi","periodes":[3,4]}]}],"doutesMatiere":[{"creneau":{"jour":"mardi","periodes":[1,2]},"contenu":"Film","categories":["Sciences","Cours philosophiques"]},{"creneau":{"jour":"mardi","periodes":[5,6]},"contenu":"Branchement de led","notion":"Le circuit électrique","categories":["Mathématiques"]},{"creneau":{"jour":"mardi","periodes":[7,8]},"contenu":"Retour éval","categories":["Mathématiques"]}]}
FIN
    echo '{"result":"ok","session_id":"s","is_error":false,"total_cost_usd":0.1}'
    exit 0;;
esac
case "$(basename "$PWD")" in
  20*-W*)
    cat > reperage.json <<'FIN'
{"matieres":[{"categorie":"Mathématiques","notion":"Les fractions"},{"categorie":"Langue moderne","notion":"","doute":"Écriture illisible"},{"categorie":"Français","notion":"Le COD","creneaux":[{"jour":"mardi","periodes":[3,4]},{"jour":"mercredi","periodes":[3,4]},{"jour":"jeudi","periodes":[1]},{"jour":"vendredi","periodes":[5,6]}]}],"absences":[{"jour":"vendredi","periodes":[1,2]}]}
FIN
    echo '{"result":"ok","session_id":"s","is_error":false,"total_cost_usd":0.1}'
    exit 0;;
esac
case "$(basename "$PWD")" in
  point)
    printf '{"objectifs":[],"questions":[' > questions-point.json
    i=1; while [ $i -le 4 ]; do
      [ $i -gt 1 ] && printf ',' >> questions-point.json
      printf '{"id":"p%s","type":"qcm","enonce":"Combien font %s plus un ?","reponses":["A","B"],"bonne":0,"explication":"Parce que."}' $i $i >> questions-point.json
      i=$((i+1))
    done
    printf ']}' >> questions-point.json
    echo '{"result":"ok","session_id":"s-qp","is_error":false,"total_cost_usd":0.1}'
    exit 0;;
esac
mkdir -p lessons
# Une page seulement quand l'Élève demande un tour du prof (« Montre-moi ») ; la Leçon ouverte par le Point reste sans page.
case "$*" in *Montre-moi*) echo '<h1>Point</h1>' > lessons/0001-point.html; echo '{"titre":"Le COD","categorie":"Français"}' > lesson.json;; esac
[ -f lesson.json ] || echo '{"titre":"Les fractions","categorie":"Mathématiques"}' > lesson.json
echo '{"result":"Bonjour !","session_id":"s-1","is_error":false,"total_cost_usd":0.1}'
`;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-cdp-'));
  const eleves = path.join(dossier, 'eleves');
  slug = (await createStore(eleves).creerEleve({ pseudo: 'Cdp-Point', age: 12, niveau: 'Secondaire 1' })).slug;
  await fs.writeFile(path.join(eleves, slug, 'bulletins.json'), JSON.stringify({ bulletins: [], matieresASoutenir: ['Mathématiques'] }));
  const faux = path.join(dossier, 'faux-claude.sh');
  await fs.writeFile(faux, FAUX, { mode: 0o755 });
  const port = await portLibre();
  base = `http://127.0.0.1:${port}/`;
  serveur = spawn(process.execPath, ['server.js'], {
    cwd: RACINE, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', ELEVES_DIR: eleves, CLAUDE_BIN: faux, TEACH_SKILL_DIR: dossier, CARTABLE_PREPARATION: '0' },
  });
  await jusqua(async () => (await fetch(`${base}api/eleves`)).ok, 'serveur démarré');
  chrome = spawn(CHROMIUM, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--disable-extensions', '--mute-audio',
    `--user-data-dir=${path.join(dossier, 'profil-chrome')}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
  const portDebug = Number((await jusqua(() => fs.readFile(path.join(dossier, 'profil-chrome', 'DevToolsActivePort'), 'utf8'), 'Chromium démarré', 45_000)).split('\n')[0]);
  cdp = await ouvrirPage(portDebug);
});

after(async () => {
  cdp?.fermer();
  for (const p of [chrome, serveur]) {
    if (p && p.exitCode === null) {
      const fini = new Promise((r) => p.once('exit', r));
      p.kill('SIGTERM');
      await Promise.race([fini, attendre(3000)]);
      if (p.exitCode === null) { p.kill('SIGKILL'); await fini; }
    }
  }
  if (dossier) await fs.rm(dossier, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); // Chromium écrit encore son profil juste après sa fin
});

const cliquer = (selecteur, texte) => cdp.evaluer(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(selecteur)})].find((x) => x.textContent.trim() === ${JSON.stringify(texte)}); if (!b) return false; b.click(); return true; })()`);
const gesteSur = (i, texte) => cdp.evaluer(`(() => { const b = [...document.querySelectorAll('.point-matiere')[${i}].querySelectorAll('button')].find((x) => x.textContent === ${JSON.stringify(texte)}); b.click(); return true; })()`);

test('Point de la semaine : photo du journal, confirmation matière par matière, questions de la Matière à soutenir', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?point=${Date.now()}#/` });
  await jusqua(() => cdp.evaluer(`!!document.querySelector('a.encart-point')`), 'encart du Point sur l’accueil');
  await cdp.evaluer(`document.querySelector('a.encart-point').click(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('#journal-fichiers')`), 'dépôt du journal affiché');

  await cdp.evaluer(`(() => { const t = new DataTransfer(); t.items.add(new File(['photo'], 'journal.jpg', { type: 'image/jpeg' }));
    document.querySelector('#journal-fichiers').files = t.files; return true; })()`);
  assert.ok(await cliquer('.point-depot button', 'Lire mon journal'));
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.point-matiere').length === 3`), 'matières repérées affichées', 20_000);
  const textes = await cdp.evaluer(`[...document.querySelectorAll('.point-matiere')].map((l) => l.textContent)`);
  assert.match(textes[0], /Les fractions \?/);
  assert.match(textes[1], /Écriture illisible\. Qu’as-tu vu \?/, 'illisible : l’appli demande');
  // Créneaux d'origine (#268), en petit sous la matière : les 3 premiers puis « +n » ; rien sans créneau lisible.
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.point-matiere')].map((l) => l.querySelector('.point-creneaux [aria-hidden=true]')?.textContent ?? null)`),
    [null, null, 'Mardi 3-4, Mercredi 3-4, Jeudi 1 +1']);
  assert.equal(await cdp.evaluer(`document.querySelector('.point-creneaux .lecteur-seul').textContent`),
    'En classe : mardi, périodes 3 et 4 ; mercredi, périodes 3 et 4 ; jeudi, période 1 ; vendredi, périodes 5 et 6');
  assert.equal(await cdp.evaluer(`document.querySelector('.point-confirmation').textContent.includes('bsen')`), false, 'l’absence ne demande aucun geste à l’Élève');
  assert.doesNotMatch(await cdp.evaluer(`document.querySelector('.point-matieres').textContent`), /undefined|false/, 'aucun enfant absent écrit en texte');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal au téléphone');

  // Sans réponse pour la Matière à soutenir, rien n'est envoyé.
  assert.ok(await cliquer('.point-actions button', 'C’est bon'));
  assert.match(await cdp.evaluer(`document.querySelector('.erreur[role=alert]').textContent`), /Mathématiques/);

  // Maths ✔️ ; Langue moderne et Français ✖️.
  await gesteSur(0, '✔️ Oui');
  await gesteSur(1, '✖️ Rien vu');
  await gesteSur(2, '✖️ Rien vu');
  assert.ok(await cliquer('.point-actions button', 'C’est bon'));
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.point-recap')`), 'Point enregistré');
  const enregistre = await (await fetch(`${base}api/eleves/${slug}/point`)).json();
  assert.deepEqual(enregistre.cetteSemaine.matieres.map((m) => [m.categorie, m.notion]),
    [['Mathématiques', 'Les fractions'], ['Langue moderne', null], ['Français', null]]);
  assert.equal(enregistre.cetteSemaine.matieres[2].creneaux.length, 4, 'les créneaux d’origine sont enregistrés avec le Point');
  assert.deepEqual(enregistre.cetteSemaine.absences, [{ jour: 'vendredi', periodes: [1, 2] }]);

  // Les questions se préparent en arrière-plan ; l'Élève ne clique rien pour cela.
  await jusqua(async () => (await (await fetch(`${base}api/eleves/${slug}/point`)).json()).questionsRestantes === 4, 'questions préparées', 20_000);
  await cdp.envoyer('Page.navigate', { url: `${base}?serie=${Date.now()}#/` });
  await jusqua(() => cdp.evaluer(`!!document.querySelector('a.encart-point')`), 'encart du Point');
  assert.match(await cdp.evaluer(`document.querySelector('a.encart-point').textContent`), /Il te reste 4 questions cette semaine\./);
  await cdp.evaluer(`document.querySelector('a.encart-point').click(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.point-recap')`), 'récapitulatif du Point');
  const recap = await cdp.evaluer(`document.querySelector('.point-recap').textContent`);
  assert.doesNotMatch(recap, /Mes 3 ou 4|C’était dur/, 'plus de bouton par matière ni « C’était dur »');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.point-recap button, .point-recap a.bouton-lien')].map((b) => b.textContent.trim())`), ['Mes questions de la semaine (4)', '← Mes leçons']);
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal au téléphone');

  assert.ok(await cliquer('.point-recap a.bouton-lien', 'Mes questions de la semaine (4)'));
  await jusqua(() => cdp.evaluer(`location.hash === '#/point/serie' && !!document.querySelector('.kit-quiz-question')`), 'série affichée', 20_000);
  assert.match(await cdp.evaluer(`document.querySelector('h2').textContent`), /Mes questions de la semaine/);
  assert.equal(await cdp.evaluer(`!!document.querySelector('.revision-origine a')`), false, 'pas de page à relire');
  await cdp.evaluer(`document.querySelector('.kit-quiz-reponse').click(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.kit-quiz-sur')`), 'Confiance demandée');
  await cdp.evaluer(`document.querySelector('.kit-quiz-sur').click(); true`);
  await jusqua(() => cdp.evaluer(`!document.querySelector('.kit-quiz-retour').hidden`), 'Retour affiché');
  const retour = await cdp.evaluer(`document.querySelector('.kit-quiz-retour strong').textContent`);
  assert.equal(retour, 'Noté ✔️, merci !');
  assert.equal(await cdp.evaluer(`document.querySelector('.kit-quiz-retour').matches('.kit-juste, .kit-faux, .kit-partiel')`), false, 'le Retour neutre ne colore pas le verdict');
  assert.match(await cdp.evaluer(`document.querySelector('.kit-quiz-retour').textContent`), /Parce que\./, 'la correction (explication) est montrée comme pour toute question');
  assert.doesNotMatch(await cdp.evaluer(`document.querySelector('.revisions').textContent`), /Parfait|Sans faute|1 réponse juste|Bravo/i);
  // « Plus tard » est un bouton secondaire (carte + filet), pas plein.
  assert.notEqual(await cdp.evaluer(`getComputedStyle(document.querySelector('.revisions a.bouton-lien.secondaire')).backgroundColor`), await cdp.evaluer(`getComputedStyle(document.querySelector('.revisions .kit-quiz-sur, .revisions p button')).backgroundColor`));

  // « Plus tard » : retour à l'accueil, la réponse est gardée, il en reste 3.
  assert.ok(await cliquer('.revisions a', 'Plus tard'));
  await jusqua(() => cdp.evaluer(`location.hash === '#/' && !!document.querySelector('a.encart-point')`), 'accueil');
  assert.match(await cdp.evaluer(`document.querySelector('a.encart-point').textContent`), /Il te reste 3 questions cette semaine\./);
  assert.equal((await (await fetch(`${base}api/eleves/${slug}/point`)).json()).questionsRestantes, 3);
});

// Doute sur la matière (#269) : une ligne à part par créneau incertain ; l'Élève tranche (Catégorie en jeu, autre
// matière, « Pas un cours »), peut changer d'avis ; le Point reste bloqué tant qu'un doute est ouvert.
const gesteDoute = (i, texte) => cdp.evaluer(`(() => { const b = [...document.querySelectorAll('.point-doute')[${i}].querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(texte)}); if (!b) return false; b.click(); return true; })()`);
const lignesVues = () => cdp.evaluer(`[...document.querySelectorAll('.point-matiere')].map((l) => [l.querySelector('strong').textContent, l.querySelector('p').textContent, l.querySelector('.point-creneaux [aria-hidden=true]')?.textContent ?? null])`);

test('Point de la semaine : doute sur la matière tranché par l’Élève, autre matière, Pas un cours, changer d’avis, blocage', { skip: raison, timeout: 60_000 }, async () => {
  const eleves = path.join(dossier, 'eleves');
  const doute = (await createStore(eleves).creerEleve({ pseudo: 'Cdp-Doute', age: 12, niveau: 'Secondaire 1' })).slug;
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(doute)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?doute=${Date.now()}#/point` });
  await jusqua(() => cdp.evaluer(`!!document.querySelector('#journal-fichiers')`), 'dépôt du journal affiché');
  await cdp.evaluer(`(() => { const t = new DataTransfer(); t.items.add(new File(['photo'], 'journal.jpg', { type: 'image/jpeg' }));
    document.querySelector('#journal-fichiers').files = t.files; return true; })()`);
  assert.ok(await cliquer('.point-depot button', 'Lire mon journal'));
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.point-doute').length === 3`), 'doutes sur la matière affichés', 20_000);

  // À l'œil « Mardi 1-2 », à l'oreille les Périodes en toutes lettres.
  assert.equal(await cdp.evaluer(`(() => { const p = document.querySelector('.point-doute p').cloneNode(true); p.querySelector('.lecteur-seul').remove(); return p.textContent; })()`),
    'Mardi 1-2 : Film, c’était en … ?');
  assert.equal(await cdp.evaluer(`document.querySelector('.point-doute .lecteur-seul').textContent`), 'mardi, périodes 1 et 2 : ');
  assert.deepEqual(await cdp.evaluer(`[...document.querySelectorAll('.point-doute')[0].querySelectorAll('button')].map((b) => b.textContent.trim())`),
    ['Sciences', 'Cours philosophiques', 'Une autre matière…', '✖️ Pas un cours']);
  assert.deepEqual(await lignesVues(), [['Sciences', 'Les circuits ?', 'Lundi 3-4']]);

  // Bloqué tant qu'un doute reste ouvert : rien n'est envoyé.
  await gesteSur(0, '✔️ Oui');
  assert.ok(await cliquer('.point-actions button', 'C’est bon'));
  assert.match(await cdp.evaluer(`document.querySelector('.erreur[role=alert]').textContent`), /Mardi 1-2/);
  assert.equal(await cdp.evaluer(`document.querySelectorAll('.point-doute .erreur').length`), 3, 'chaque doute ouvert le redit sur place');
  assert.equal(await cdp.evaluer(`document.activeElement.closest('.point-doute')?.id`), 'point-doute-0', 'le focus va au premier doute ouvert');
  assert.equal((await (await fetch(`${base}api/eleves/${doute}/point`)).json()).aProposer, true);

  // Catégorie déjà présente : le créneau rejoint sa ligne, qui garde sa notion.
  assert.ok(await gesteDoute(0, 'Sciences'));
  assert.deepEqual(await lignesVues(), [['Sciences', 'Les circuits ?', 'Lundi 3-4, Mardi 1-2']]);
  // Une autre matière… : toutes les Catégories du Niveau ; la Catégorie reçoit une ligne avec la notion lue par l'agent.
  assert.ok(await gesteDoute(1, 'Une autre matière…'));
  assert.ok(await gesteDoute(1, 'Formation manuelle, technique et technologique'));
  // Pas un cours : la ligne est retirée, rien n'est enregistré.
  assert.ok(await gesteDoute(2, '✖️ Pas un cours'));
  assert.deepEqual(await lignesVues(), [['Sciences', 'Les circuits ?', 'Lundi 3-4, Mardi 1-2'], ['Formation manuelle, technique et technologique', 'Le circuit électrique ?', 'Mardi 5-6']]);

  // Changer d'avis : le créneau quitte Sciences pour une nouvelle ligne.
  assert.ok(await gesteDoute(0, '↩️ Changer'));
  assert.ok(await gesteDoute(0, 'Cours philosophiques'));
  assert.deepEqual((await lignesVues()).map(([c, , cr]) => [c, cr]),
    [['Sciences', 'Lundi 3-4'], ['Cours philosophiques', 'Mardi 1-2'], ['Formation manuelle, technique et technologique', 'Mardi 5-6']]);
  // Sans notion lue, « Film » n'en devient pas une (revue #265) : l'Élève écrit ce qu'il a vu.
  assert.equal((await lignesVues())[1][1], 'Qu’as-tu vu cette semaine ?');
  assert.match(await cdp.evaluer(`document.querySelectorAll('.point-doute')[0].textContent`), /Film/, 'le contenu reste visible sur le doute tranché');
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal au téléphone');

  await gesteSur(2, '✔️ Oui');
  // Une matière qui a reçu un doute tranché se confirme aussi.
  assert.ok(await cliquer('.point-actions button', 'C’est bon'));
  assert.match(await cdp.evaluer(`document.querySelector('.erreur[role=alert]').textContent`), /Cours philosophiques/);
  await cdp.evaluer(`(() => { const i = document.querySelectorAll('.point-matiere')[1].querySelector('input'); i.value = 'Madame Doubtfire'; i.dispatchEvent(new Event('change')); return true; })()`);
  assert.ok(await cliquer('.point-actions button', 'C’est bon'));
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.point-recap')`), 'Point enregistré');
  const enregistre = await (await fetch(`${base}api/eleves/${doute}/point`)).json();
  assert.deepEqual(enregistre.cetteSemaine.matieres.map((m) => [m.categorie, m.notion, m.creneaux]), [
    ['Sciences', 'Les circuits', [{ jour: 'lundi', periodes: [3, 4] }]],
    ['Cours philosophiques', 'Madame Doubtfire', [{ jour: 'mardi', periodes: [1, 2] }]],
    ['Formation manuelle, technique et technologique', 'Le circuit électrique', [{ jour: 'mardi', periodes: [5, 6] }]],
  ]);
  assert.equal(JSON.stringify(enregistre.cetteSemaine).includes('Retour éval'), false, '« Pas un cours » ne laisse aucune trace');
});

// Lacune (#297) : la suggestion enregistrée au Point devient un encart discret sur l'accueil, qui mène à la Leçon.
test('Lacune : encart « on le revoit ensemble ? » sur l’accueil, lien vers la Leçon, pas de défilement horizontal', { skip: raison, timeout: 60_000 }, async () => {
  const eleves = path.join(dossier, 'eleves');
  const lac = (await createStore(eleves).creerEleve({ pseudo: 'Cdp-Lacune', age: 12, niveau: 'Secondaire 1' })).slug;
  // Point confirmé par l'API, questions préparées par le faux prof, 4 réponses fausses : lacune.
  await fetch(`${base}api/eleves/${lac}/point`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ matieres: [{ categorie: 'Français', notion: 'Les structures de textes', etat: 'vu' }] }) });
  const prete = await jusqua(async () => { const e = await (await fetch(`${base}api/eleves/${lac}/point`)).json(); return e.cetteSemaine?.matieres.every((m) => m.preparation === 'prete') && e; }, 'questions préparées', 20_000);
  const lecon = { id: prete.cetteSemaine.matieres[0].lecon };
  for (const q of (await (await fetch(`${base}api/eleves/${lac}/lecons/${lecon.id}`)).json()).questions) {
    await fetch(`${base}api/eleves/${lac}/revisions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lecon: lecon.id, page: q.page, id: q.id, choisie: 1 }) });
  }
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(lac)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?lacune=${Date.now()}#/` });
  await jusqua(() => cdp.evaluer(`!!document.querySelector('a.encart-lacune')`), 'encart de lacune sur l’accueil');
  assert.match(await cdp.evaluer(`document.querySelector('a.encart-lacune').textContent`), /Les structures de textes : on le revoit ensemble \?/);
  assert.equal(await cdp.evaluer(`document.querySelector('a.encart-lacune').getAttribute('href')`), `#/lecon/${lecon.id}`);
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= innerWidth`), true, 'pas de défilement horizontal au téléphone');
  assert.equal(await cdp.evaluer(`!/\\d\\s*%/.test(document.querySelector('a.encart-lacune').textContent)`), true, 'aucun pourcentage');
  assert.match(await cdp.evaluer(`document.querySelector('a.encart-lacune .encart-action').textContent`), /Revoir/);
  assert.doesNotMatch(await cdp.evaluer(`document.querySelector('a.encart-lacune .cartouche-type').textContent`), /Cette semaine/, 'distinct de l’encart du Point');
});

// Leçon ouverte par le Point (#298) : sa carte dit « Commencer », sans mot de Maîtrise ni Niveau ; une Leçon du chapitre
// qui a des pages garde « Continuer ».
test('Leçon ouverte par le Point : carte « Commencer » sans mot de Maîtrise ; Leçon avec page : « Continuer »', { skip: raison, timeout: 60_000 }, async () => {
  const eleves = path.join(dossier, 'eleves');
  const eleve = (await createStore(eleves).creerEleve({ pseudo: 'Cdp-Depart', age: 12, niveau: 'Secondaire 1' })).slug;
  const json = (url, method, corps) => fetch(`${base}api/eleves/${eleve}/${url}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  await json('point', 'PUT', { matieres: [{ categorie: 'Mathématiques', notion: 'Les fractions', etat: 'vu' }, { categorie: 'Français', notion: 'Le COD', etat: 'vu' }] });
  const prete = await jusqua(async () => { const e = await (await fetch(`${base}api/eleves/${eleve}/point`)).json(); return e.cetteSemaine?.matieres.every((m) => m.preparation === 'prete') && e; }, 'questions préparées', 20_000);
  // Le COD a une page : un tour du prof (faux) en écrit une.
  await json(`lecons/${prete.cetteSemaine.matieres.find((m) => m.categorie === 'Français').lecon}/messages`, 'POST', { texte: 'Montre-moi' });
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(eleve)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?depart=${Date.now()}#/` });
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('article.lecon').length === 2`), 'deux cartes de Leçon');
  const carte = (titre) => `[...document.querySelectorAll('article.lecon')].find((c) => c.querySelector('h4').textContent.includes(${JSON.stringify(titre)}))`;
  assert.equal(await cdp.evaluer(`${carte('fractions')}.querySelector('a.bouton').textContent`), 'Commencer');
  assert.equal(await cdp.evaluer(`!!${carte('fractions')}.querySelector('.maitrise, .niveau')`), false, 'ni mot de Maîtrise ni Niveau');
  assert.equal(await cdp.evaluer(`${carte('COD')}.querySelector('a.bouton').textContent`), 'Continuer');
});
