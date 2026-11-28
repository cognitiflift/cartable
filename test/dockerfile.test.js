import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const racine = path.join(import.meta.dirname, '..');

test("l'image Docker installe poppler-utils, pour que le prof lise les PDF (pdftoppm)", () => {
  const dockerfile = fs.readFileSync(path.join(racine, 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /apt-get install[^\n]*\bpoppler-utils\b/);
});

test('la liste de contrôle du NAS vérifie pdftoppm dans le conteneur', () => {
  const doc = fs.readFileSync(path.join(racine, 'docs/agents/nas-synology.md'), 'utf8');
  const liste = doc.split('## Liste de contrôle à la main')[1] || '';
  assert.match(liste, /- \[ \][^\n]*pdftoppm -v/);
});
