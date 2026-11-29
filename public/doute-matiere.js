// Doute sur la matière au Point de la semaine (#269, CONTEXT.md) : un Créneau dont l'agent ne sait pas la matière,
// tranché par l'Élève. Fonctions pures, partagées par l'écran du Point et lib/point-semaine.js (tests).

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
const cle = (c) => `${c.jour}|${c.periodes}`;
const reunir = (creneaux) => [...new Map(creneaux.map((c) => [cle(c), c])).values()]
  .sort((a, b) => JOURS.indexOf(a.jour) - JOURS.indexOf(b.jour) || (a.periodes?.[0] ?? 0) - (b.periodes?.[0] ?? 0));

// Le doute tranché en `categorie` : son créneau rejoint la ligne de la Catégorie, qui garde sa notion (une ligne sans
// notion lue prend le contenu du créneau, à confirmer par l'Élève) ; sans ligne, la Catégorie en reçoit une avec le
// contenu pour notion. Toujours une ligne par Catégorie. `categorie` null (« Pas un cours ») : rien ne change.
export function trancherDoute(matieres, { creneau, contenu }, categorie) {
  if (!categorie) return matieres;
  const ajout = creneau ? [creneau] : [];
  const deja = matieres.find((m) => m.categorie === categorie);
  if (!deja) return [...matieres, { categorie, notion: contenu, ...(ajout.length && { creneaux: ajout }) }];
  return matieres.map((m) => {
    if (m !== deja) return m;
    const { doute: _lu, ...reste } = m;
    const creneaux = reunir([...(m.creneaux ?? []), ...ajout]);
    return { ...(m.notion ? m : { ...reste, notion: contenu }), ...(creneaux.length && { creneaux }) };
  });
}

// Lignes du Point une fois les doutes tranchés : `tranches[i]` est la Catégorie choisie pour `doutes[i]`, null pour
// « Pas un cours », undefined tant que l'Élève n'a pas choisi (`ouverts` : leurs indices). Recalculées à chaque geste,
// depuis les lignes lues : l'Élève peut changer d'avis.
export function lignesDuPoint(matieres, doutes = [], tranches = []) {
  const ouverts = doutes.map((_, i) => i).filter((i) => tranches[i] === undefined);
  const lignes = doutes.reduce((acc, d, i) => (tranches[i] === undefined ? acc : trancherDoute(acc, d, tranches[i])), matieres);
  return { matieres: lignes, ouverts };
}
