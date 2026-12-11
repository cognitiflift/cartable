// Préparer une interro (#344, spec #338 §3) : où ranger la photo de la leçon d'une matière. Calculé par l'appli, sans tour du prof.
import { rattacher, matiereDe, pointsDe } from './point-semaine.js';
import { estLeconScolaire } from './objectifs.js';

const JOUR_MS = 86_400_000;
export const SEMAINES_DU_POINT = 4;
export const LECONS_RECENTES = 5;

const titreDe = (l) => l.titre ?? l.sujet;
const vue = (l) => ({ id: l.id, titre: titreDe(l) });

// Quatre groupes, dans l'ordre où l'écran les montre : `meilleure` (la meilleure correspondance du rattachement actuel,
// pour le `titre` donné, ou null), `recentes` (Leçons scolaires non rangées de la matière, la plus récente d'abord, sans
// la meilleure), `notions` (vues au Point ces 4 dernières semaines). « C'est autre chose » s'ajoute côté écran.
export function rattachementInterro({ categorie, titre = '', lecons = [], fichierPoint, maintenant }) {
  const scolaires = lecons.filter((l) => !l.archivee && matiereDe(l) === categorie && estLeconScolaire(l));
  const r = rattacher({ categorie, notion: titre }, scolaires);
  const id = r.statut === 'existante' ? r.lecon : r.statut === 'doute' ? r.lecons[0] : null;
  const meilleure = scolaires.find((l) => l.id === id);
  const recentes = scolaires.filter((l) => l !== meilleure)
    .sort((a, b) => b.derniereActivite.localeCompare(a.derniereActivite)).slice(0, LECONS_RECENTES).map(vue);
  const depuis = maintenant - SEMAINES_DU_POINT * 7 * JOUR_MS;
  const notions = [...new Set(pointsDe(fichierPoint)
    .filter((p) => Date.parse(p.date) >= depuis)
    .flatMap((p) => p.matieres ?? [])
    .filter((m) => m.categorie === categorie && m.etat === 'vu' && m.notion)
    .map((m) => m.notion))];
  return { meilleure: meilleure ? vue(meilleure) : null, recentes, notions };
}
