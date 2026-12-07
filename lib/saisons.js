// Saisons de carte (spec #302, ticket #306) : ce que la carte de ligne gagne quand la Leçon tient dans le temps. La Saison 1
// est l'Acquisition ; les Saisons 2, 3 et 4 se gagnent le premier jour où trois conditions sont réunies :
//   1. au moins 30, 90 puis 365 jours se sont écoulés depuis le jour d'Acquisition ;
//   2. la Leçon est encore Acquise ce jour-là ;
//   3. l'Élève a répondu juste à une Question de la Leçon en Révision (du jour ou de Leçon) depuis la fin du délai.
// Une Saison gagnée l'est pour toujours ; on ne saute pas de Saison (la suivante attend la précédente). Le calcul vaut aussi
// pour les cartes d'avant la livraison, comptées depuis leur jour d'Acquisition. Module pur : rien n'est lu ni écrit ici.
//
// État, sur la carte du fichier de cartes, sans migration (absent : rien de gagné) :
// `saisons: [{ saison, jour, vue }]`, par Saison croissante : `jour` où elle a été gagnée, `vue` : date ISO de la cérémonie
// (null tant que l'Élève ne l'a pas découverte ; posée une seule fois).

import { jourLocal, jourDe } from './jour.js';
import { SAISON_MAX } from '../public/carte-saisons.js';
import { reponsesDeRevision } from './rythme.js';

export const DELAIS_SAISON = { 2: 30, 3: 90, 4: 365 };
export { SAISON_MAX }; // une seule source : celle de l'écran (public/carte-saisons.js)

// Saisons gagnées d'une carte (les Saisons 2 à 4, par numéro croissant).
export const saisonsDeCarte = (carte) => (Array.isArray(carte?.saisons) ? carte.saisons : []);
// Numéro de la dernière Saison gagnée (1 : l'Acquisition seule).
export const saisonDeCarte = (carte) => saisonsDeCarte(carte).reduce((m, s) => Math.max(m, s.saison), 1);
// Dernière Saison que l'Élève a vue (1 : l'Acquisition ; la 1 n'a pas de cérémonie).
export const saisonVue = (carte) => saisonsDeCarte(carte).filter((s) => s.vue).reduce((m, s) => Math.max(m, s.saison), 1);
// La première Saison gagnée que l'Élève n'a pas encore découverte, ou null.
export const saisonADecouvrir = (carte) => saisonsDeCarte(carte).find((s) => !s.vue)?.saison ?? null;

// Jour (AAAA-MM-JJ) `n` jours après `jour`.
const apres = (jour, n) => {
  const [a, m, j] = jour.split('-').map(Number);
  return jourLocal(new Date(a, m - 1, j + n));
};
// Premier jour où la Saison `saison` est possible : jour d'Acquisition + délai.
export const jourDeSaison = (carte, saison) => apres(carte.jourAcquisition, DELAIS_SAISON[saison]);
// Date à partir de laquelle la prochaine Saison est possible (Vue parent seulement), ou null après la Saison 4.
export const prochaineSaisonLe = (carte) => {
  const suivante = saisonDeCarte(carte) + 1;
  return suivante > SAISON_MAX ? null : jourDeSaison(carte, suivante);
};

// Saisons gagnées à `maintenant` : { fichier, nouvelles }. `nouvelles` : [{ id, saison }]. `lecons` : Leçons lues (Maîtrise
// et journal des Questions). Une Leçon supprimée ne gagne rien de plus. Rien de nouveau : le même fichier, à ne pas réécrire.
export function fusionnerSaisons(fichier, { lecons, maintenant }) {
  if (!fichier?.cartes) return { fichier, nouvelles: [] };
  const aujourdhui = jourLocal(maintenant);
  const nouvelles = [];
  const cartes = { ...fichier.cartes };
  for (const carte of Object.values(fichier.cartes)) {
    const lecon = lecons.find((l) => l.id === carte.lecon);
    if (lecon?.maitrise?.palier !== 'acquis') continue;
    const justes = reponsesDeRevision(lecon).filter((r) => r.juste === true).map((r) => jourDe(r.date));
    const gagnees = [...saisonsDeCarte(carte)];
    for (let saison = saisonDeCarte(carte) + 1; saison <= SAISON_MAX; saison++) {
      const depuis = jourDeSaison(carte, saison);
      if (aujourdhui < depuis || !justes.some((j) => j >= depuis)) break;
      gagnees.push({ saison, jour: aujourdhui, vue: null });
      nouvelles.push({ id: carte.lecon, saison });
    }
    if (gagnees.length !== saisonsDeCarte(carte).length) cartes[carte.lecon] = { ...carte, saisons: gagnees };
  }
  return nouvelles.length ? { fichier: { ...fichier, cartes }, nouvelles } : { fichier, nouvelles };
}
