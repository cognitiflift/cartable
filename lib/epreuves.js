// Épreuves externes (CONTEXT.md, #248) : épreuves certificatives communes aux dates fixées par la FWB (CEB d'abord).
// Une session par fichier daté, epreuves/<id>.json : { id, nom, niveau, jours: [AAAA-MM-JJ], disciplines: [{ nom,
// categorie, jour }], reussite: { parDiscipline, moyenne }, resultats, source: { titre, url, consulte } }. `jour` d'une
// discipline : null tant que la répartition par jour n'est pas publiée (le contrôle est alors le premier jour).
// Module pur, sauf lireEpreuves ; « maintenant » est toujours reçu.
import fs from 'node:fs/promises';
import path from 'node:path';
import { joursAvant } from './jour.js';
import { estDue } from './revisions.js';
import { estActive } from './banque.js';

// Épreuve à venir de l'Élève : la session la plus proche de son Niveau dont le dernier jour n'est pas passé, sauf si le
// parent l'a retirée (`epreuvesRetirees` du Profil). Liste vide ou d'un élément. Changer de niveau la fait disparaître.
export function epreuvesAVenir(epreuves = [], { niveau, epreuvesRetirees = [] } = {}, maintenant) {
  const proche = epreuves
    .filter((e) => e.niveau === niveau && e.jours?.length && joursAvant(e.jours.at(-1), maintenant) >= 0)
    .sort((a, b) => a.jours[0].localeCompare(b.jours[0]))[0];
  return proche && !epreuvesRetirees.includes(proche.id) ? [proche] : [];
}

// Date de contrôle de la Leçon Bilan d'une discipline : son jour s'il est connu, sinon le premier jour de l'épreuve.
export function controleDiscipline(epreuve, categorie) {
  const d = epreuve.disciplines?.find((x) => x.categorie === categorie);
  return d ? (d.jour ?? epreuve.jours[0]) : null;
}

// Disciplines dont la Leçon Bilan d'épreuve n'est pas encore ouverte.
export function bilansEpreuveAProposer(epreuve, lecons = []) {
  const faites = new Set(lecons.filter((l) => l.bilan?.epreuve === epreuve.id).map((l) => l.bilan.categorie));
  return (epreuve.disciplines ?? []).filter((d) => !faites.has(d.categorie));
}

// Règle de réussite, pour la Vue parent (pas pour l'Élève).
export const reussiteEnClair = ({ reussite }) =>
  `Pour réussir : au moins ${reussite.parDiscipline} % dans chaque discipline et ${reussite.moyenne} % de moyenne.`;

// Préparation de chaque épreuve à venir, pour la Vue parent : jours restants, règle de réussite, date des résultats et,
// par discipline, la date de son contrôle, puis la Maîtrise et les Questions dues aujourd'hui de sa Leçon Bilan, si
// elle est ouverte (comme les contrôles à venir, lib/parent.js).
export function preparationEpreuves(epreuves = [], lecons = [], maintenant) {
  return epreuves.map((e) => ({
    id: e.id, nom: e.nom, titre: e.titre ?? e.nom, jours: e.jours, joursAvant: joursAvant(e.jours[0], maintenant),
    resultats: e.resultats ?? null, reussite: reussiteEnClair(e), source: e.source ?? null,
    disciplines: e.disciplines.map((d) => {
      const l = lecons.find((x) => x.bilan?.epreuve === e.id && x.bilan.categorie === d.categorie);
      return {
        nom: d.nom, categorie: d.categorie, date: controleDiscipline(e, d.categorie),
        ...(l && { lecon: l.id, titreLecon: l.titre, maitrise: l.maitrise ?? null,
          questionsDues: l.archivee ? 0 : (l.questions ?? []).filter((q) => estActive(q) && estDue(q, maintenant)).length }),
      };
    }),
  }));
}

// Toutes les sessions du dossier epreuves/. Un fichier illisible ou incomplet est ignoré.
export async function lireEpreuves(dir) {
  const fichiers = (await fs.readdir(dir).catch(() => [])).filter((f) => f.endsWith('.json'));
  const lues = await Promise.all(fichiers.map((f) => fs.readFile(path.join(dir, f), 'utf8').then(JSON.parse, () => null)));
  return lues.filter((e) => e?.id && e.niveau && Array.isArray(e.jours) && Array.isArray(e.disciplines) && e.reussite);
}
