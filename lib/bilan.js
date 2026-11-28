// Bilan (CONTEXT.md, #245) : Leçon sans document, proposée par Matière à soutenir, qui interroge l'Élève sur les attendus
// du niveau d'avant (prérequis) puis de son Niveau de scolarité. Les attendus ratés deviennent ses Objectifs.
// Attendus rangés dans le dépôt : attendus/<niveau>/<catégorie>.json, { niveau, categorie, sources: [{ id, titre, url,
// consulte }], attendus: [{ texte, source: { id, page, section? } }] }. Pas de liste écrite de mémoire : chaque attendu
// renvoie à sa source. Un niveau sans liste se rabat sur le relevé du bulletin seul (`repli`).
import fs from 'node:fs/promises';
import path from 'node:path';
import { NIVEAUX } from './store.js';

// Niveaux interrogés : celui d'avant puis celui de l'Élève (la S1 commence par la fin du primaire). Rien pour « Autre ».
export function niveauxDuBilan(niveau) {
  const i = NIVEAUX.indexOf(niveau);
  if (i < 0 || niveau === 'Autre') return [];
  return i === 0 ? [niveau] : [NIVEAUX[i - 1], niveau];
}

// Attendus du Bilan d'une Catégorie, prérequis d'abord, chacun avec sa source complète. `repli` : le niveau de l'Élève
// n'a pas de liste pour cette Catégorie, le Bilan s'appuie sur le relevé du bulletin (et la Vue parent le dit).
export function attendusDuBilan(listes, niveau, categorie) {
  const niveaux = niveauxDuBilan(niveau);
  const attendus = niveaux.flatMap((n) => {
    const liste = listes?.[n]?.[categorie];
    if (!liste) return [];
    const sources = new Map((liste.sources ?? []).map((s) => [s.id, s]));
    return (liste.attendus ?? []).map((a) => {
      const { id: _id, consulte: _c, ...src } = sources.get(a.source?.id) ?? {};
      return { texte: a.texte, niveau: n, prerequis: n !== niveau, source: { ...a.source, ...src } };
    });
  });
  return { attendus, repli: !listes?.[niveau]?.[categorie] };
}

// Numéros (à partir de 1) des attendus ratés : une question hors bonus d'id « a<n> » (ou « a<n>-… ») fausse. Un attendu
// réussi par une question et raté par une autre est raté.
export function attendusRates(nombre, questions = []) {
  const rates = new Set();
  for (const q of questions) {
    const n = Number(/^a(\d+)(?:-|$)/.exec(q.id ?? '')?.[1]);
    if (!q.bonus && !q.juste && n >= 1 && n <= nombre) rates.add(n);
  }
  return [...rates].sort((a, b) => a - b);
}

// Objectifs de la Leçon Bilan : les textes des attendus ratés, dans l'ordre de la liste.
export const objectifsDuBilan = (attendus, rates) => [...rates].sort((a, b) => a - b).map((n) => attendus[n - 1]?.texte).filter(Boolean);

// Matières à soutenir qui n'ont pas encore de Leçon Bilan.
export const bilansAProposer = (matieres = [], lecons = []) => {
  const faites = new Set(lecons.map((l) => l.bilan?.categorie).filter(Boolean));
  return matieres.filter((c) => !faites.has(c));
};

// Toutes les listes du dossier attendus/ : { [niveau]: { [catégorie]: liste } }. Un fichier illisible est ignoré.
export async function lireAttendus(dir) {
  const listes = {};
  const niveaux = await fs.readdir(dir).catch(() => []);
  for (const n of niveaux) {
    for (const f of (await fs.readdir(path.join(dir, n)).catch(() => [])).filter((x) => x.endsWith('.json'))) {
      const liste = await fs.readFile(path.join(dir, n, f), 'utf8').then(JSON.parse, () => null);
      if (liste?.niveau && liste?.categorie && Array.isArray(liste.attendus)) (listes[liste.niveau] ??= {})[liste.categorie] = liste;
    }
  }
  return listes;
}

// Consignes du premier tour d'une Leçon Bilan. `matiere` : la matière du dernier bulletin (compétences en échec,
// remarques), s'il y en a un.
export function consignesBilan({ categorie, niveau, attendus, repli, matiere }) {
  const releve = matiere
    ? [
      ...(matiere.competences ?? []).map((c) => `- ${c.intitule}${c.appreciation ? ` : ${c.appreciation}` : ''}`),
      ...(matiere.remarques ? [`Remarques du professeur : ${matiere.remarques}`] : []),
    ]
    : [];
  return [
    `[Bilan de ${categorie} (${niveau}) : la mission est déjà fixée, ne la demande pas et ne pose pas de question de cadrage. Il n'y a pas de Document source.`,
    attendus.length
      ? `Attendus à vérifier, dans cet ordre (prérequis d'abord) :\n${attendus.map((a, i) => `${i + 1}. ${a.texte}${a.prerequis ? ` (prérequis, ${a.niveau})` : ''}`).join('\n')}`
      : `Ce niveau n'a pas encore de liste d'attendus dans l'appli : appuie-toi seulement sur le relevé du bulletin ci-dessous.`,
    releve.length ? `Relevé du bulletin pour cette matière (à interroger en priorité) :\n${releve.join('\n')}` : '',
    `Écris lesson.json avec "objectifs": [] et la catégorie « ${categorie} », puis crée comme première page le Bilan : une courte page sans contenu à enseigner, qui dit à l'élève que c'est un point de départ et pas une note, et un quiz du Kit d'une question par attendu${attendus.length ? `, dont l'id est "a" suivi du numéro de l'attendu ("a1", "a2"…)` : ''}. Pas de Pré-test ni de Dépassement.`,
    `Après ce quiz, l'appli te donnera les attendus ratés : ce seront les Objectifs de la Leçon. Pour chaque notion ratée, une page commence par un exemple résolu, puis des exercices gradués.]`,
  ].filter(Boolean).join('\n');
}

// Consigne du tour qui suit le quiz du Bilan : les attendus ratés deviennent les Objectifs, que le prof écrit tels quels
// dans lesson.json. null tant que le quiz n'est pas fait (`rates` absent) ou une fois les Objectifs écrits.
export function consigneSuiteBilan(lecon = {}) {
  const { bilan, objectifs = [] } = lecon;
  if (!Array.isArray(bilan?.rates) || objectifs.length) return null;
  const textes = objectifsDuBilan(bilan.attendus ?? [], bilan.rates);
  if (!textes.length) {
    return `[Suite du Bilan : aucun attendu raté. Félicite l'élève en une phrase. Écris dans lesson.json comme "objectifs" les attendus de son niveau (pas les prérequis), puis crée une page qui va un cran plus loin, avec son quiz.]`;
  }
  return [
    `[Suite du Bilan : voici les attendus ratés au quiz du Bilan. Ce sont les Objectifs de la Leçon : écris dans lesson.json "objectifs": ${JSON.stringify(textes)}, tels quels et dans cet ordre.`,
    `Puis crée la page du premier Objectif, prérequis d'abord : un exemple résolu pas à pas, puis des exercices gradués, du plus guidé au plus autonome, et son quiz du Kit qui indique les Objectifs couverts.]`,
  ].join('\n');
}
