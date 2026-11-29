// Programme (CONTEXT.md, spec #276, #280) : les attendus d'un Élève pour une Catégorie, par thème dans l'ordre du
// référentiel, chacun avec son état tiré de sa Leçon d'attendu (Leçon libre portant `attendu: { id, … }`). Pur : reçoit
// les listes déjà lues (lib/bilan.js, lireAttendus) et les Leçons déjà lues ; ni disque ni agent.
import { categoriesDuNiveau } from './store.js';

// Toutes les listes indexées par id d'attendu, chaque attendu avec sa source complète (même fusion que attendusDuBilan).
export function indexAttendus(listes) {
  const index = new Map();
  for (const [niveau, parCategorie] of Object.entries(listes ?? {})) {
    for (const [categorie, liste] of Object.entries(parCategorie ?? {})) {
      const sources = new Map((liste.sources ?? []).map((s) => [s.id, s]));
      for (const a of liste.attendus ?? []) {
        if (!a.id) continue;
        const { id: _id, consulte: _c, ...src } = sources.get(a.source?.id) ?? {};
        index.set(a.id, { id: a.id, theme: a.theme, texte: a.texte, source: { ...a.source, ...src }, niveau, categorie });
      }
    }
  }
  return index;
}

export const attenduDeLId = (listes, id) => indexAttendus(listes).get(id) ?? null;

// Leçon d'attendu en cours : la plus récente non archivée. Une Leçon archivée ne compte plus pour le Programme.
export function leconDAttendu(lecons = [], id) {
  const candidates = lecons.filter((l) => l.attendu?.id === id && !l.archivee);
  if (!candidates.length) return null;
  return candidates.reduce((a, b) => ((b.derniereActivite ?? '') > (a.derniereActivite ?? '') ? b : a));
}

// État d'un attendu : celui de l'Objectif « attendu » de sa Leçon (même texte, à défaut le premier), pas des Objectifs
// ajoutés ensuite. `objectif` a la forme que `station` (public/app.js) dessine.
export function etatAttendu(lecon) {
  const objectifs = lecon?.objectifs ?? [];
  const o = objectifs.find((x) => x.texte === lecon?.attendu?.texte) ?? objectifs[0];
  if (!o) return { etat: 'pas-commence', objectif: {} };
  const objectif = { atteint: !!o.atteint, retenu: !!o.retenu, aConfirmer: !!o.aConfirmer };
  const etat = objectif.retenu ? 'retenu' : objectif.atteint ? 'atteint' : objectif.aConfirmer ? 'a-confirmer' : 'pas-commence';
  return { etat, objectif };
}

// Résumé d'une matière : `atteints` compte aussi les Retenus. Jamais de pourcentage (DESIGN.md).
export const resumeMatiere = (attendus = []) => ({
  total: attendus.length,
  atteints: attendus.filter((a) => a.etat === 'atteint' || a.etat === 'retenu').length,
  retenus: attendus.filter((a) => a.etat === 'retenu').length,
});

// Attendus d'une liste, chacun avec son état et l'id de sa Leçon d'attendu (null sinon), dans l'ordre de la liste.
function attendusAvecEtat(liste, lecons) {
  const sources = new Map((liste.sources ?? []).map((s) => [s.id, s]));
  return (liste.attendus ?? []).filter((a) => a.id).map((a) => {
    const { id: _id, consulte: _c, ...src } = sources.get(a.source?.id) ?? {};
    const lecon = leconDAttendu(lecons, a.id);
    return { id: a.id, texte: a.texte, theme: a.theme, source: { ...a.source, ...src }, ...etatAttendu(lecon), lecon: lecon?.id ?? null };
  });
}

// Matières du niveau qui ont une liste : les Matières à soutenir d'abord (dans leur ordre), puis l'ordre de la grille.
export function matieresDuProgramme({ listes, niveau, soutenir = [], lecons = [] }) {
  const parCategorie = listes?.[niveau] ?? {};
  const grille = categoriesDuNiveau(niveau);
  const categories = [...grille, ...Object.keys(parCategorie).filter((c) => !grille.includes(c))].filter((c) => parCategorie[c]);
  const ordre = [...soutenir.filter((c) => categories.includes(c)), ...categories.filter((c) => !soutenir.includes(c))];
  return ordre.map((categorie) => ({ categorie, soutenir: soutenir.includes(categorie), resume: resumeMatiere(attendusAvecEtat(parCategorie[categorie], lecons)) }));
}

// Programme d'une Catégorie : thèmes dans l'ordre de première apparition (ordre du référentiel, thèmes contigus).
// `vuEnClasse` (#283) et `choisis` (#284) restent vides ici ; un attendu y figurant reste aussi sous son thème. null sans
// liste pour cette Catégorie.
export function programmeDeMatiere({ listes, niveau, categorie, lecons = [] } = {}) {
  const liste = listes?.[niveau]?.[categorie];
  if (!liste) return null;
  const attendus = attendusAvecEtat(liste, lecons);
  const themes = new Map();
  for (const a of attendus) {
    if (!themes.has(a.theme)) themes.set(a.theme, { theme: a.theme, attendus: [] });
    themes.get(a.theme).attendus.push(a);
  }
  return { categorie, niveau, resume: resumeMatiere(attendus), vuEnClasse: [], choisis: [], themes: [...themes.values()] };
}
