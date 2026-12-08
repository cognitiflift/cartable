// Vers Acquis : le terminus de la carte ouvre « Pour allumer Acquis », et « Rejouer les questions » (panneau et menu ⋯)
// sert ses Questions prêtes, joués dans un vrai Chrome ou Chromium sans interface piloté par CDP (harnais de l'archivage, #203).
// Ignoré avec un message si le navigateur est absent (échec en CI). Serveur sur un port libre, dossier d'Élèves temporaire.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua, attendre } from './aide-navigateur.js';

const raison = raisonNavigateur();

let dossier, environnement, base, cdp, slug;

const clic = (sel) => cdp.evaluer(`document.querySelector(${JSON.stringify(sel)}).click(); true`);
const existe = (sel) => cdp.evaluer(`!!document.querySelector(${JSON.stringify(sel)})`);
const visible = (sel) => cdp.evaluer(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && !e.hidden && e.getClientRects().length > 0; })()`);
const texte = (sel) => cdp.evaluer(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);
const touche = (key) => cdp.envoyer('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: 27 }); // Échap
const titres = () => cdp.evaluer(`[...document.querySelectorAll('.lecon h4')].map((h) => h.textContent)`);

async function ouvrirAccueil(largeur) {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: largeur, height: 800, deviceScaleFactor: 1, mobile: largeur < 600 });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); location.hash = '#/'; location.reload(); true`);
  await jusqua(() => existe('.lecon'), 'accueil affiché');
}

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-acquis-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Acquis-Nav', age: 11, niveau: 'Primaire 6' })).slug;
  // Les volcans : un quiz réussi avant-hier couvre ses deux Objectifs ; ses deux Questions sont prêtes aujourd'hui.
  // Les rivières : aucun quiz, rien de prêt.
  for (const sujet of ['Les volcans', 'Les rivières']) {
    const l = await store.creerLecon(slug, { sujet, mode: 'libre' });
    const dir = path.join(eleves, slug, 'lecons', l.id);
    await fs.writeFile(path.join(dir, 'lesson.json'), JSON.stringify({ titre: sujet, categorie: 'Sciences', objectifs: ['Dire où sort la lave', 'Nommer un volcan'] }));
    if (sujet !== 'Les volcans') continue;
    const questions = [
      { id: 'q1', type: 'qcm', enonce: 'Où sort la lave ?', reponses: ['Par le cratère', 'Par les racines'], bonne: 0, explication: 'Le cratère.', objectifs: [1] },
      { id: 'q2', type: 'qcm', enonce: 'Le Vésuve est-il un volcan ?', reponses: ['Oui', 'Non'], bonne: 0, explication: 'Oui.', objectifs: [2] },
    ];
    await fs.mkdir(path.join(dir, 'lessons'), { recursive: true });
    await fs.writeFile(path.join(dir, 'lessons', '0001-volcans.html'), `<script type="application/json" id="cartable-quiz">${JSON.stringify({ objectifs: [1, 2], questions })}</script>`);
    const resultats = questions.map((q) => ({ id: q.id, enonce: q.enonce, choisie: q.reponses[0], bonne: q.reponses[0], juste: true, bonus: false, objectifs: q.objectifs, sur: true }));
    await store.enregistrerScore(slug, l.id, { score: 100, page: '0001-volcans.html', objectifs: [1, 2], questions: resultats }, { maintenant: Date.now() - 2 * 86_400_000 });
  }
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, cdp } = environnement);
});

after(async () => { await environnement?.fermer(); });

const carte = (titre) => `[...document.querySelectorAll('.lecon')].find((c) => c.querySelector('h4').textContent === ${JSON.stringify(titre)})`;

test('Vers Acquis à 390 px : le terminus ouvre la règle, « Rejouer les questions » sert les Questions prêtes', { skip: raison, timeout: 60_000 }, async () => {
  await ouvrirAccueil(390);
  // Le terminus pas encore allumé est un bouton nommé qui ouvre la règle et l'étape du jour.
  const terminus = await cdp.evaluer(`(() => { const b = ${carte('Les volcans')}.querySelector('button.terminus'); return { nom: b.getAttribute('aria-label'), ouvert: b.closest('.lecon').querySelector('details').open }; })()`);
  assert.deepEqual(terminus, { nom: 'Comment allumer Acquis\u00a0?', ouvert: false });
  await cdp.evaluer(`${carte('Les volcans')}.querySelector('button.terminus').click(); true`);
  const chemin = await cdp.evaluer(`(() => { const c = ${carte('Les volcans')}; return { ouvert: c.querySelector('details').open, texte: c.querySelector('.vers-acquis').textContent, bouton: c.querySelector('.vers-acquis a.bouton')?.textContent }; })()`);
  assert.equal(chemin.ouvert, true);
  assert.match(chemin.texte, /des jours différents, avec du temps entre les deux/);
  assert.match(chemin.texte, /Tu peux déjà rejouer 2 questions de cette leçon/);
  assert.match(chemin.bouton, /Rejouer les questions$/);
  await jusqua(() => cdp.evaluer(`document.activeElement === ${carte('Les volcans')}.querySelector('summary')`), 'le focus va au résumé du panneau ouvert');
  assert.ok(await cdp.evaluer(`document.documentElement.scrollWidth - document.documentElement.clientWidth`) <= 0, 'sans défilement horizontal');

  // Les rivières : pas d'Objectif atteint, l'étape dit de réussir un quiz ; dans le ⋯, l'entrée dit pourquoi elle attend.
  assert.match(await cdp.evaluer(`${carte('Les rivières')}.querySelector('.vers-acquis-etape').textContent`), /réussis le quiz/);
  await cdp.evaluer(`${carte('Les rivières')}.querySelector('.menu-lecon-bouton').click(); true`);
  const attente = await cdp.evaluer(`(() => { const b = ${carte('Les rivières')}.querySelector('.menu-lecon-liste button'); return { texte: b.textContent, desactive: b.getAttribute('aria-disabled'), focus: document.activeElement === b }; })()`);
  assert.deepEqual(attente, { texte: 'Rejouer les questionsD’abord, réussis le quiz', desactive: 'true', focus: true });
  await touche('Escape');

  // Les volcans, par le ⋯ : l'écran « Réviser : Les volcans » sert ses deux Questions.
  await cdp.evaluer(`${carte('Les volcans')}.querySelector('.menu-lecon-bouton').click(); true`);
  await cdp.evaluer(`${carte('Les volcans')}.querySelector('.menu-lecon-liste button').click(); true`);
  await jusqua(async () => (await texte('h2'))?.includes('Rejouer\u00a0: Les volcans'), 'écran Rejouer les questions');
  await jusqua(() => existe('.revision-origine'), 'première Question servie');
  assert.match(await texte('.revision-origine'), /^Question 1 sur 2 · /);
  assert.deepEqual(cdp.erreursPage, []);
});
