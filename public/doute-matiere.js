// Doute sur la matière au Point de la semaine (#269, CONTEXT.md) : un Créneau dont l'agent ne sait pas la matière,
// tranché par l'Élève. Fonctions pures, partagées par l'écran du Point et lib/point-semaine.js (tests).

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
const cle = (c) => `${c.jour}|${c.periodes}`;
const rang = (c) => JOURS.indexOf(c.jour) * 100 + (c.periodes?.[0] ?? 0);
const reunir = (creneaux) => [...new Map(creneaux.map((c) => [cle(c), c])).values()].sort((a, b) => rang(a) - rang(b));

// Le doute tranché en `categorie` : son créneau rejoint la ligne de la Catégorie, qui garde tout le reste (sa notion,
// même vide, et son doute sur la notion) ; sans ligne, la Catégorie en reçoit une avec la notion lue par l'agent pour ce
// créneau, sinon une notion vide : l'Élève écrit ce qu'il a vu, comme pour une activité. Le contenu brut (« Film »,
// « Retour éval ») n'est jamais une notion. Toujours une ligne par Catégorie. `categorie` null (« Pas un cours ») : rien
// ne change.
export function trancherDoute(matieres, { creneau, notion = '' }, categorie) {
  if (!categorie) return matieres;
  const ajout = creneau ? [creneau] : [];
  const deja = matieres.find((m) => m.categorie === categorie);
  if (!deja) {
    // Ligne créée (#270) : rangée dans l'ordre de la semaine, avant la première ligne dont le premier créneau vient
    // après ; sans créneau, en dernier.
    const ligne = { categorie, notion, ...(ajout.length && { creneaux: ajout }) };
    const i = creneau ? matieres.findIndex((m) => m.creneaux?.[0] && rang(m.creneaux[0]) > rang(creneau)) : -1;
    return i < 0 ? [...matieres, ligne] : [...matieres.slice(0, i), ligne, ...matieres.slice(i)];
  }
  return matieres.map((m) => {
    if (m !== deja) return m;
    const creneaux = reunir([...(m.creneaux ?? []), ...ajout]);
    return { ...m, ...(creneaux.length && { creneaux }) };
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
