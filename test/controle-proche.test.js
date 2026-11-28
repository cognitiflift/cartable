// Contrôle proche sur l'accueil (#261) : les Leçons de révision dont le contrôle tombe dans les 3 jours, aujourd'hui compris.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { controlesProches } from '../lib/revisions.js';

const iso = (jour, heure = 12) => { const [an, mois, j] = jour.split('-').map(Number); return new Date(an, mois - 1, j, heure).toISOString(); };
const MAINTENANT = Date.parse(iso('2026-11-18', 9));
const due = (id) => ({ id, page: 'p.html', prochaineRevision: iso('2026-11-17'), journal: [], contenu: {} });
const pasDue = (id) => ({ id, page: 'p.html', prochaineRevision: iso('2026-11-25'), journal: [], contenu: {} });
const lecon = (id, dateControle, questions = [], extra = {}) => ({ id, titre: `Titre ${id}`, mode: 'revision', dateControle, questions, ...extra });

test('J-3 à J : le contrôle le plus proche d’abord, avec ses questions dues', () => {
  const r = controlesProches([
    lecon('loin', '2026-11-21', [due('a')]),
    lecon('proche', '2026-11-19', [due('a'), due('b'), pasDue('c')]),
    lecon('jour', '2026-11-18', []),
  ], MAINTENANT);
  assert.deepEqual(r, [
    { lecon: 'jour', titre: 'Titre jour', dateControle: '2026-11-18', joursAvant: 0, questionsDues: 0 },
    { lecon: 'proche', titre: 'Titre proche', dateControle: '2026-11-19', joursAvant: 1, questionsDues: 2 },
    { lecon: 'loin', titre: 'Titre loin', dateControle: '2026-11-21', joursAvant: 3, questionsDues: 1 },
  ]);
});

test('ni à J-4, ni après la date, ni archivée, ni sans date', () => {
  const r = controlesProches([
    lecon('j4', '2026-11-22', [due('a')]),
    lecon('passe', '2026-11-17', [due('a')]),
    lecon('rangee', '2026-11-19', [due('a')], { archivee: iso('2026-11-10') }),
    lecon('sans', null, [due('a')]),
  ], MAINTENANT);
  assert.deepEqual(r, []);
});

test('une Question hors révision ne compte pas', () => {
  const r = controlesProches([lecon('x', '2026-11-19', [{ ...due('a'), horsRevision: true }, due('c')])], MAINTENANT);
  assert.equal(r[0].questionsDues, 1);
});
