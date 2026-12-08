import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { trouverNavigateur, raison, ouvrirEnvironnement } from './aide-navigateur.js';

const MAC = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const tout = () => true;
const rien = () => false;

test('CARTABLE_CHROME l\'emporte sur le PATH', () => {
  assert.equal(trouverNavigateur({ env: { CARTABLE_CHROME: '/x/chrome', PATH: '/bin' }, plateforme: 'linux', executable: tout }), '/x/chrome');
});

test('un nom du PATH est trouvé, dans l\'ordre des noms', () => {
  const executable = (f) => f === path.join('/opt', 'google-chrome') || f === path.join('/opt', 'chromium');
  assert.equal(trouverNavigateur({ env: { PATH: '/opt' }, plateforme: 'linux', executable }), path.join('/opt', 'chromium'));
});

test('sur macOS, sans PATH, le binaire de l\'application est trouvé', () => {
  assert.equal(trouverNavigateur({ env: { PATH: '' }, plateforme: 'darwin', executable: (f) => f === MAC }), MAC);
});

test('rien de trouvé : undefined, et pas d\'application macOS hors macOS', () => {
  assert.equal(trouverNavigateur({ env: { PATH: '/bin' }, plateforme: 'darwin', executable: rien }), undefined);
  assert.equal(trouverNavigateur({ env: {}, plateforme: 'linux', executable: (f) => f === MAC }), undefined);
});

test('CARTABLE_CHROME non exécutable n\'est pas renvoyé : on cherche ailleurs, et le message nomme ce chemin', () => {
  const executable = (f) => f === path.join('/opt', 'chromium');
  assert.equal(trouverNavigateur({ env: { CARTABLE_CHROME: '/x/chrome', PATH: '/opt' }, plateforme: 'linux', executable }), path.join('/opt', 'chromium'));
  const absent = { env: { CARTABLE_CHROME: '/x/chrome', PATH: '' }, plateforme: 'linux', executable: rien };
  assert.equal(trouverNavigateur(absent), undefined);
  assert.match(raison(absent), /\/x\/chrome/);
  assert.throws(() => raison({ ...absent, env: { ...absent.env, CI: 'true' } }), /\/x\/chrome/);
});

test('sans navigateur, la CI échoue en disant quoi installer ; ailleurs le test est ignoré avec une raison', () => {
  const absent = { env: { PATH: '' }, plateforme: 'linux', executable: rien };
  assert.throws(() => raison({ ...absent, env: { PATH: '', CI: 'true' } }), /Chrome.*Chromium.*CARTABLE_CHROME/s);
  assert.match(raison(absent), /CARTABLE_CHROME/);
  assert.equal(raison({ ...absent, env: { PATH: '', CARTABLE_CHROME: '/x/chrome' }, executable: tout }), false);
});

test('un vrai navigateur ouvre l\'appli sur cartable.test, hors contexte sécurisé, et remonte les erreurs de la page', { skip: raison(), timeout: 60_000 }, async () => {
  const dossier = await fs.mkdtemp(path.join(os.tmpdir(), 'cartable-aide-'));
  await fs.mkdir(path.join(dossier, 'eleves'));
  const env = await ouvrirEnvironnement({ dossier });
  const { chrome, serveur } = env.pids;
  const vivant = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { if (e.code === 'ESRCH') return false; throw e; } };
  assert.ok(vivant(chrome) && vivant(serveur));
  try {
    await env.cdp.envoyer('Page.navigate', { url: env.base });
    assert.match(env.base, /^http:\/\/cartable\.test:\d+\/$/);
    assert.equal(env.hote, env.base.replace('cartable.test', '127.0.0.1'));
    assert.equal((await fetch(`${env.hote}api/eleves`)).status, 200);
    assert.equal(await env.cdp.evaluer(`location.hostname`), 'cartable.test');
    assert.equal(await env.cdp.evaluer(`window.isSecureContext`), false);
    assert.equal(await env.cdp.evaluer(`fetch('/api/eleves').then((r) => r.status)`), 200);
    await env.cdp.evaluer(`setTimeout(() => { throw new Error('boum') }); true`);
    await env.jusqua(() => env.cdp.erreursPage.length > 0, 'erreur de page remontée');
    assert.match(env.cdp.erreursPage[0], /boum/);
  } finally {
    await env.fermer();
  }
  await assert.rejects(fs.access(dossier));
  assert.equal(vivant(chrome), false);
  assert.equal(vivant(serveur), false);
});
