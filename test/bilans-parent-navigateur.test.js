// Bilans de chaque matière dans la Vue parent (#355) à largeur de téléphone : la rubrique Programme liste, sous le titre
// de la matière, ses Bilans du plus récent au plus ancien (date, périmètre, résultat en mots), sans pourcentage ni
// défilement horizontal. Vrai Chrome/Chromium sans interface piloté par CDP. Ignoré sans navigateur (échec en CI).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua } from './aide-navigateur.js';

const raison = raisonNavigateur();
let dossier, environnement, base, cdp, slug;

async function poserBilan(store, eleves, slug, creee, bilan, rates) {
  const attendus = [{ texte: 'a' }, { texte: 'b' }, { texte: 'c' }, { texte: 'd' }];
  const l = await store.creerLecon(slug, { sujet: 'Bilan Sciences', mode: 'libre', bilan: { categorie: 'Sciences', niveau: 'Secondaire 1', attendus, repli: false, ...bilan } });
  const fichier = path.join(eleves, slug, 'lecons', l.id, 'etat.json');
  const etat = JSON.parse(await fs.readFile(fichier, 'utf8'));
  await fs.writeFile(fichier, JSON.stringify({ ...etat, creee, ...(rates && { bilan: { ...etat.bilan, rates } }) }));
}

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-bilans-parent-nav-'));
  const eleves = path.join(dossier, 'eleves');
  const store = createStore(eleves);
  slug = (await store.creerEleve({ pseudo: 'Bilans-Nav', age: 12, niveau: 'Secondaire 1' })).slug;
  await poserBilan(store, eleves, slug, '2026-11-02T10:00:00.000Z', { perimetre: 'matiere' }, [1, 3]);
  await poserBilan(store, eleves, slug, '2026-11-10T10:00:00.000Z', { perimetre: 'epreuve', epreuve: 'ceb-2027' }, [2]);
  await poserBilan(store, eleves, slug, '2026-11-20T10:00:00.000Z', { perimetre: 'theme', theme: 'Biologie' });
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, cdp } = environnement);
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
});

after(async () => { await environnement?.fermer(); });

test('Vue parent : les Bilans de la matière du plus récent au plus ancien, périmètre et résultat en mots, sans pourcentage', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); true`);
  await cdp.envoyer('Page.navigate', { url: `${base}?parent=${Date.now()}#/parent` });
  await jusqua(() => cdp.evaluer(`document.querySelectorAll('.programme-parent-matiere').length > 0`), 'rubrique Programme affichée');
  const sciences = `[...document.querySelectorAll('.programme-parent-matiere')].find((d) => d.querySelector('summary strong').textContent === 'Sciences')`;
  await cdp.evaluer(`${sciences}.querySelector('summary').click(); true`);
  await jusqua(() => cdp.evaluer(`${sciences}.open`), 'Sciences ouverte');
  const lignes = await cdp.evaluer(`[...${sciences}.querySelectorAll('.programme-bilans li')].map((li) => [...li.children].map((c) => c.textContent))`);
  assert.deepEqual(lignes.map(([, portee, resultat]) => [portee, resultat]), [['Biologie', 'en cours'], ['Épreuve externe', '1 attendu à travailler sur 4'], ['Matière', '2 attendus à travailler sur 4']]);
  assert.match(lignes[0][0], /^[a-z]+ 20\/11$/);
  const autre = await cdp.evaluer(`[...document.querySelectorAll('.programme-parent-matiere')].filter((d) => d.querySelector('summary strong').textContent !== 'Sciences').some((d) => d.querySelector('.programme-bilans'))`);
  assert.equal(autre, false, 'pas de liste sans Bilan');
  assert.equal(await cdp.evaluer(`/%/.test(${sciences}.querySelector('.programme-bilans').textContent)`), false);
  assert.equal(await cdp.evaluer(`document.documentElement.scrollWidth <= window.innerWidth`), true, 'pas de défilement horizontal');
  assert.deepEqual(cdp.erreursPage, []);
});
