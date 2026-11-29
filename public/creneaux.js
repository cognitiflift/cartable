// Créneaux et grille de l'Emploi du temps (CONTEXT.md « Créneau », « Période », spec #265) : ce que l'appli et le serveur
// partagent, en un seul endroit. Fonctions pures, importées par lib/point-semaine.js, lib/emploi-du-temps.js et les
// écrans du Point et de l'Emploi du temps.

export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
export const PERIODES_MAX = 12;
export const periodeValide = (p) => Number.isInteger(p) && p >= 1 && p <= PERIODES_MAX;

// Un créneau : { jour, periodes }. Sa clé (deux créneaux égaux ont la même) et son rang dans la semaine (jour, puis
// première Période ; sans Période, en tête du jour).
export const cleCreneau = (c) => `${c.jour}|${c.periodes ?? []}`;
export const rangCreneau = (c) => JOURS.indexOf(c.jour) * 100 + (c.periodes?.[0] ?? 0);
// Dans l'ordre de la semaine, même pour un Point enregistré dans le désordre : la ligne se lit comme le journal.
export const dansLOrdre = (creneaux = []) => [...(creneaux ?? [])].sort((a, b) => rangCreneau(a) - rangCreneau(b));

// Créneau en mots : « Mardi 5-6 » ; des Périodes qui ne se suivent pas, « Lundi 1-3 et 7-8 » ; sans Période notée (une
// absence), « Lundi (sans période notée) ».
const SANS_PERIODE = ' (sans période notée)';
export function texteCreneau({ jour, periodes = [] }) {
  const suites = [];
  for (const p of periodes) {
    const derniere = suites.at(-1);
    if (derniere && p === derniere[1] + 1) derniere[1] = p; else suites.push([p, p]);
  }
  const jourEnMots = jour.charAt(0).toUpperCase() + jour.slice(1);
  return suites.length ? `${jourEnMots} ${suites.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(' et ')}` : `${jourEnMots}${SANS_PERIODE}`;
}
// Les mêmes, pour un lecteur d'écran : en toutes lettres et tous (« 3-4 » se lirait « 3 tiret 4 »).
export const creneauxLus = (creneaux = []) => dansLOrdre(creneaux).map(({ jour, periodes = [] }) => (periodes.length
  ? `${jour}, période${periodes.length > 1 ? 's' : ''} ${periodes.length > 1 ? `${periodes.slice(0, -1).join(', ')} et ${periodes.at(-1)}` : periodes[0]}`
  : `${jour}${SANS_PERIODE}`)).join(' ; ');
// Créneaux d'une ligne du Point : les 3 premiers puis « +n » (spec #265) ; aucun créneau, rien. La liste entière
// passe par creneauxLus, pour le lecteur d'écran.
export function creneauxCourts(creneaux = [], max = 3) {
  const tries = dansLOrdre(creneaux);
  const reste = tries.length - max;
  return tries.length ? `${tries.slice(0, max).map(texteCreneau).join(', ')}${reste > 0 ? ` +${reste}` : ''}` : '';
}

// Grille sans rien de noté : aucune case de cours ni de moment qui n'est pas un cours.
export const grilleVide = (grille) => !(grille?.periodes ?? []).some((p) => JOURS.some((j) => p.cases?.[j] && p.cases[j].type !== 'vide'));

// Une case de la grille en mots : « Français », « pas cours », « pas un cours (gestion de classe) », deux matières « en
// alternance ». `categorieDabord` : « Mathématiques (Maths G2) » pour l'agent, qui range par Catégorie ; sinon
// « Maths G2 (Mathématiques) » pour le parent, qui lit l'intitulé de l'horaire.
export function caseEnMots(c, { categorieDabord = false } = {}) {
  if (c?.type === 'pasUnCours') return `pas un cours${c.intitule ? ` (${c.intitule})` : ''}`;
  if (c?.type !== 'cours') return 'pas cours';
  const matiere = ({ categorie, intitule }) => {
    if (!intitule || intitule === categorie) return categorie;
    return categorieDabord ? `${categorie} (${intitule})` : `${intitule} (${categorie})`;
  };
  const [a, b] = c.matieres.map(matiere);
  return b ? `${a} ou ${b}${categorieDabord ? '' : ','} en alternance` : a;
}
