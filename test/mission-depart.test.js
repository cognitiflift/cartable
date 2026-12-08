import test from 'node:test';
import assert from 'node:assert/strict';
import { missionRevision, missionPoint, missionAttendu, MISSION_BILAN, missionEpreuve, consigneMission } from '../lib/mission-depart.js';

test('une formule de mission par origine', () => {
  assert.equal(missionRevision(), 'réviser ce document');
  assert.equal(missionRevision('2026-11-20'), 'réviser ce document pour ton contrôle du 2026-11-20');
  assert.equal(missionPoint('Les fractions', 'Secondaire 1'), 'maîtriser Les fractions comme attendu en classe de Secondaire 1');
  assert.equal(missionAttendu('Additionner'), 'savoir Additionner');
  assert.equal(MISSION_BILAN, 'combler les attendus ratés');
  assert.equal(missionEpreuve('CEB'), 'être prêt pour CEB');
});

test('la consigne impose la mission et borne les Objectifs', () => {
  const c = consigneMission('savoir Additionner');
  assert.match(c, /MISSION\.md : « savoir Additionner »/);
  assert.match(c, /Ne la demande pas/);
  assert.match(c, /ne choisis que les Objectifs/);
});
