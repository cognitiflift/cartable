// Kit v1 — type `schema` (spec #287, lot A) : schéma à trous. L'Élève retrouve les textes d'un schéma de la page en
// plaçant des étiquettes sur des emplacements vides ; il y a toujours plus d'étiquettes que d'emplacements (au moins
// un intrus), pour qu'il ne trouve pas le dernier par élimination.
// Écrit par le prof : { figure: "<id d'une figure du Kit>", trous: ["cratere", "cheminee"], intrus: ["nuage", …] } ;
// chaque texte à retrouver est marqué dans le SVG de la figure par `class="kit-place-<id du trou>"` (sur le <text>, ou
// sur un <g> qui contient un <text>, voir figure.js).
// Validé par `valider` (pur, sans la page) : { trous: [id…], intrus: [texte…] } ; puis par `resoudre`, quand la page
// est connue (quiz-logique.js, examinerQuestion) : + { textes: [texte attendu de chaque trou…] }, lus dans la figure.
// Réponse de l'Élève : pour chaque trou, l'index de l'étiquette placée dans la banque avant mélange (etiquettesDe),
// chaque étiquette une fois. Crédit partiel : part des trous bien remplis. Détail transmis : { places: [étiquette…] }.
import { textes, indexDistincts } from './commun.js';
import { MOT_MAX } from './trous.js'; // même longueur d'étiquette que le texte à trous

export const TROUS_SCHEMA_MIN = 2;
export const TROUS_SCHEMA_MAX = 6;
export const INTRUS_SCHEMA_MAX = 10;
const ID_TROU_RE = /^[A-Za-z][\w-]*$/;

// Banque d'étiquettes avant mélange : les textes attendus, dans l'ordre des trous, puis les intrus.
export const etiquettesDe = (q) => [...q.textes, ...q.intrus];

// « 1 : cratère · 2 : volcan »
const enumeration = (mots) => mots.map((m, i) => `${i + 1} : ${m}`).join(' · ');

export const schema = {
  // `unique` : au plus un par quiz (le suivant est ignoré, voir lireQuiz).
  unique: true,
  valider(q) {
    if (typeof q.figure !== 'string' || !q.figure.trim()) return null;
    const ids = Array.isArray(q.trous) ? q.trous : null;
    if (!ids || ids.length < TROUS_SCHEMA_MIN || ids.length > TROUS_SCHEMA_MAX) return null;
    if (!ids.every((i) => typeof i === 'string' && ID_TROU_RE.test(i)) || new Set(ids).size !== ids.length) return null;
    const intrus = textes(q.intrus, { max: MOT_MAX, nombreMax: INTRUS_SCHEMA_MAX });
    if (!intrus?.length || new Set(intrus).size !== intrus.length) return null;
    return { trous: ids, intrus };
  },
  // Ce que la page apporte : `figure` (id), `lire(id)` → { <id de trou>: texte } de la figure ou null si elle est
  // introuvable, `pretest`. Renvoie les champs complétés des textes attendus, ou { raison }.
  resoudre(champs, { figure, lire, pretest }) {
    if (pretest) return { raison: 'le schéma à trous est refusé dans le Pré-test' };
    if (!figure) return { raison: 'schéma à trous sans figure valide' };
    const lus = lire?.(figure) ?? null;
    if (!lus) return { raison: `figure « ${figure} » introuvable dans la page` };
    const inconnu = champs.trous.find((id) => !lus[id]);
    if (inconnu) return { raison: `trou « ${inconnu} » absent de la figure « ${figure} » (ou sans texte)` };
    const attendus = champs.trous.map((id) => lus[id].slice(0, MOT_MAX));
    if (champs.intrus.some((m) => attendus.includes(m))) return { raison: 'un intrus est identique à un texte attendu' };
    return { champs: { ...champs, textes: attendus } };
  },
  reponseAttendue: (q) => q.trous.map((_, i) => i),
  corriger(q, reponse) {
    const mots = etiquettesDe(q);
    const bonne = enumeration(q.textes);
    if (!indexDistincts(reponse, q.trous.length, mots.length)) return { points: 0, bonne, choisie: null };
    const places = reponse.map((i) => mots[i]);
    const points = places.filter((m, i) => m === q.textes[i]).length / q.trous.length;
    return { points, bonne, choisie: enumeration(places), detail: { places } };
  },
  lireDetail(brut) {
    const places = textes(brut?.places, { max: MOT_MAX, nombreMax: TROUS_SCHEMA_MAX });
    return places?.length ? { places } : null;
  },
};
