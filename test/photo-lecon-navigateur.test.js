// Ajouter la photo de sa leçon (#343) : l'entrée du menu ⋯ d'une Leçon envoie le fichier choisi à la Leçon existante,
// dans un vrai Chrome piloté par CDP (harnais de l'archivage, #203). Pas de vrai `claude` : le tour du prof échoue
// (carte d'erreur), mais le document est déjà rangé dans sources/ de la Leçon, sans nouvelle Leçon.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStore } from '../lib/store.js';
import { raison as raisonNavigateur, ouvrirEnvironnement, jusqua } from './aide-navigateur.js';

const raison = raisonNavigateur();
let dossier, environnement, base, cdp, slug, leconId;

before(async () => {
  if (raison) return;
  dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-photo-'));
  const store = createStore(path.join(dossier, 'eleves'));
  slug = (await store.creerEleve({ pseudo: 'Photo-Nav', age: 11, niveau: 'Primaire 6' })).slug;
  const l = await store.creerLecon(slug, { sujet: 'Les volcans', mode: 'libre' });
  leconId = l.id;
  await fs.writeFile(path.join(dossier, 'eleves', slug, 'lecons', l.id, 'lesson.json'), JSON.stringify({ titre: 'Les volcans', categorie: 'Sciences', objectifs: ['Dire où sort la lave'] }));
  environnement = await ouvrirEnvironnement({ dossier });
  ({ base, cdp } = environnement);
});

after(async () => { await environnement?.fermer(); });

test('le menu ⋯ de la Leçon ajoute une photo à la Leçon existante', { skip: raison, timeout: 60_000 }, async () => {
  await cdp.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 1, mobile: true });
  await cdp.envoyer('Page.navigate', { url: base });
  await jusqua(() => cdp.evaluer(`document.readyState === 'complete' && !!document.getElementById('app')`), 'page chargée');
  await cdp.evaluer(`localStorage.setItem('pseudo', ${JSON.stringify(slug)}); location.hash = '#/'; location.reload(); true`);
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.lecon')`), 'accueil affiché');

  await cdp.evaluer(`document.querySelector('.lecon .menu-lecon-bouton').click(); true`);
  assert.equal(await cdp.evaluer(`document.querySelector('.ajouter-photo')?.textContent`), '📷 Ajouter la photo de ma leçon');
  // Le fichier choisi : une image injectée dans le champ du menu, comme le ferait le sélecteur du navigateur.
  await cdp.evaluer(`(() => {
    const champ = document.querySelector('.photo-lecon-champ');
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([255, 216, 255, 217])], 'ma-lecon.jpg', { type: 'image/jpeg' }));
    champ.files = dt.files;
    champ.dispatchEvent(new Event('change'));
    return true;
  })()`);
  const sources = path.join(dossier, 'eleves', slug, 'lecons', leconId, 'sources');
  await jusqua(async () => (await fs.readdir(sources).catch(() => [])).includes('01.jpg'), 'photo rangée dans sources/');
  await jusqua(() => cdp.evaluer(`!!document.querySelector('.nouvelle-voile:not([hidden])')`), 'carte posée par-dessus l’écran');
  assert.equal((await fs.readdir(path.join(dossier, 'eleves', slug, 'lecons'))).length, 1, 'aucune nouvelle Leçon');
});
