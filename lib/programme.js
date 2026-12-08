// Programme (CONTEXT.md, spec #276, #280) : les attendus d'un Élève pour une Catégorie, par thème dans l'ordre du
// référentiel, chacun avec son état tiré de sa Leçon d'attendu (Leçon libre portant `attendu: { id, … }`). Pur : reçoit
// les listes déjà lues (lib/bilan.js, lireAttendus) et les Leçons déjà lues ; ni disque ni agent.
import { categoriesDuNiveau, EPINGLES_MAX } from './store.js';
import { niveauAnnonce } from './agent.js';
import { consigneMission, missionAttendu, REGLE_SUITE_SCOLAIRE } from './mission-depart.js';
import { dateValide, debutDuJour, jourDe, minuitDu, JOUR_MS } from './jour.js';
import { attendusAvecSource } from './bilan.js';

// Toutes les listes indexées par id d'attendu, chaque attendu avec sa source complète (même fusion que attendusDuBilan).
export function indexAttendus(listes) {
  const index = new Map();
  for (const [niveau, parCategorie] of Object.entries(listes ?? {})) {
    for (const [categorie, liste] of Object.entries(parCategorie ?? {})) {
      for (const a of attendusAvecSource(liste)) {
        if (a.id) index.set(a.id, { id: a.id, theme: a.theme, texte: a.texte, source: a.source, niveau, categorie });
      }
    }
  }
  return index;
}

export const attenduDeLId = (listes, id) => indexAttendus(listes).get(id) ?? null;

// Ce qu'une Leçon d'attendu garde de son attendu (champ `attendu` de etat.json) : `attendu` est une entrée de indexAttendus.
export const attenduDeLaLecon = ({ id, categorie, niveau, texte }) => ({ id, categorie, niveau, texte });

// Attendus montrés au repérage du Point (#282) : { [categorie]: [{ id, texte }] } pour les Catégories du Point qui ont
// une liste à ce niveau. Sert à la consigne de l'agent et à la validation de ses rapprochements.
export function attendusDuReperage(listes, niveau, categories = []) {
  const parCategorie = listes?.[niveau] ?? {};
  return Object.fromEntries(categories
    .map((categorie) => [categorie, (parCategorie[categorie]?.attendus ?? []).filter((a) => a.id).map(({ id, texte }) => ({ id, texte }))])
    .filter(([, attendus]) => attendus.length));
}

// Leçon d'attendu en cours : la plus récente non archivée. Une Leçon archivée ne compte plus pour le Programme.
export function leconDAttendu(lecons = [], id) {
  const candidates = lecons.filter((l) => l.attendu?.id === id && !l.archivee);
  if (!candidates.length) return null;
  return candidates.reduce((a, b) => ((b.derniereActivite ?? '') > (a.derniereActivite ?? '') ? b : a));
}

// État d'un attendu : celui de l'Objectif « attendu » de sa Leçon (même texte), pas des Objectifs ajoutés ensuite. Sans
// lui (lesson.json pas encore écrit, ou Leçon dont l'agent a nommé autrement l'Objectif) : pas commencé, jamais l'état d'un
// autre Objectif. `objectif` a la forme que `station` (public/app.js) dessine.
export function etatAttendu(lecon) {
  const o = (lecon?.objectifs ?? []).find((x) => x.texte === lecon?.attendu?.texte);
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
  return attendusAvecSource(liste).filter((a) => a.id).map((a) => {
    const lecon = leconDAttendu(lecons, a.id);
    return { id: a.id, texte: a.texte, theme: a.theme, source: a.source, ...etatAttendu(lecon), lecon: lecon?.id ?? null };
  });
}

// Attendus d'une Catégorie au niveau de l'Élève, avec leur état (vide sans liste) : ce dont basculerEpingle a besoin.
export const attendusDeMatiere = ({ listes, niveau, categorie, lecons = [] }) => attendusAvecEtat(listes?.[niveau]?.[categorie], lecons);

// Matières du niveau qui ont une liste : les Matières à soutenir d'abord (dans leur ordre), puis l'ordre de la grille.
export function matieresDuProgramme({ listes, niveau, soutenir = [], lecons = [] }) {
  const parCategorie = listes?.[niveau] ?? {};
  const grille = categoriesDuNiveau(niveau);
  const categories = [...grille, ...Object.keys(parCategorie).filter((c) => !grille.includes(c))].filter((c) => parCategorie[c]);
  const ordre = [...soutenir.filter((c) => categories.includes(c)), ...categories.filter((c) => !soutenir.includes(c))];
  return ordre.map((categorie) => ({ categorie, soutenir: soutenir.includes(categorie), resume: resumeMatiere(attendusAvecEtat(parCategorie[categorie], lecons)) }));
}

// Épingles du parent (#284) : au plus EPINGLES_MAX (lib/store.js) attendus par Catégorie, sous « Choisi pour toi ».
export { EPINGLES_MAX };

// Épingles qui comptent : dans l'ordre d'épinglage, seulement les attendus de la liste (`attendus`, avec leur état), et
// pas les Retenus : un attendu Retenu perd son épingle.
export function epinglesActives(ids = [], attendus = []) {
  const etats = new Map(attendus.map((a) => [a.id, a.etat]));
  return ids.filter((id, i) => etats.has(id) && etats.get(id) !== 'retenu' && ids.indexOf(id) === i);
}

// Épingles sans les attendus devenus Retenus : un attendu Retenu perd vraiment son épingle (elle ne revient pas si sa
// Maîtrise baisse). Les autres ids restent tels quels ; Catégorie vidée supprimée. Rien à retirer : le même objet, pour que
// l'appelant sache s'il doit écrire le Profil.
export function epinglesSansRetenus({ epingles, listes, niveau, lecons = [] }) {
  const avant = epingles ?? {};
  let change = false;
  const apres = {};
  for (const [categorie, ids] of Object.entries(avant)) {
    const retenus = new Set(attendusDeMatiere({ listes, niveau, categorie, lecons }).filter((a) => a.etat === 'retenu').map((a) => a.id));
    const restants = ids.filter((id) => !retenus.has(id));
    if (restants.length !== ids.length) change = true;
    if (restants.length) apres[categorie] = restants;
  }
  return change ? apres : avant;
}

// Épingle ou retire `id` dans `categorie` → `{ epingles }` (nouvel objet, liste nettoyée, Catégorie vide supprimée), ou
// `{ refus: 'max' }` pour une épingle de plus que EPINGLES_MAX, `{ refus: 'retenu' }` pour épingler un attendu Retenu.
// Ré-épingler un attendu déjà épinglé ne change rien. `attendus` : ceux de la Catégorie (attendusDeMatiere).
export function basculerEpingle({ epingles = {}, categorie, id, epingle, attendus = [] }) {
  const actives = epinglesActives(epingles[categorie], attendus);
  let liste = actives.filter((x) => x !== id);
  if (epingle) {
    if (attendus.find((a) => a.id === id)?.etat === 'retenu') return { refus: 'retenu' };
    if (!actives.includes(id) && actives.length >= EPINGLES_MAX) return { refus: 'max' };
    liste = actives.includes(id) ? actives : [...actives, id];
  }
  const { [categorie]: _ancienne, ...autres } = epingles;
  return { epingles: liste.length ? { ...autres, [categorie]: liste } : autres };
}

// « Vu en classe » (#283) : les attendus de `categorie` reliés à une notion d'un Point des JOURS_VU_EN_CLASSE derniers
// jours locaux (aujourd'hui compris : il y a 13 jours oui, 14 non). Le jour est celui du Point (sa date de
// confirmation, jour local). → [{ id, jour: 'AAAA-MM-JJ' }], un par id au jour le plus récent, du plus récent au plus ancien.
export const JOURS_VU_EN_CLASSE = 14;

export function vuEnClasse(points = [], categorie, maintenant) {
  const aujourdhui = debutDuJour(maintenant);
  const jours = new Map();
  for (const p of points ?? []) {
    if (!dateValide(p?.date)) continue;
    const jour = jourDe(p.date);
    const ecart = aujourdhui - minuitDu(jour);
    if (ecart < 0 || ecart >= JOURS_VU_EN_CLASSE * JOUR_MS) continue;
    for (const e of p.matieres ?? []) {
      if (e?.categorie !== categorie || !e.notion || typeof e.attendu !== 'string') continue;
      if (!jours.has(e.attendu) || jours.get(e.attendu) < jour) jours.set(e.attendu, jour);
    }
  }
  return [...jours].map(([id, jour]) => ({ id, jour })).sort((a, b) => b.jour.localeCompare(a.jour));
}

// Programme d'une Catégorie : thèmes dans l'ordre de première apparition (ordre du référentiel, thèmes contigus).
// `vuEnClasse` (#283) : les attendus vus en classe ces derniers jours, chacun avec son `jour` ; `choisis` (#284) : les
// attendus épinglés par le parent, dans l'ordre d'épinglage. Un attendu y figurant reste aussi sous son thème. null sans
// liste pour cette Catégorie.
export function programmeDeMatiere({ listes, niveau, categorie, lecons = [], epingles = {}, points = [], maintenant = Date.now() } = {}) {
  const liste = listes?.[niveau]?.[categorie];
  if (!liste) return null;
  const tous = attendusAvecEtat(liste, lecons);
  const choisisIds = epinglesActives(epingles?.[categorie], tous);
  const attendus = tous.map((a) => ({ ...a, epingle: choisisIds.includes(a.id) }));
  const choisis = choisisIds.map((id) => attendus.find((a) => a.id === id));
  const parId = new Map(attendus.map((a) => [a.id, a]));
  const vus = vuEnClasse(points, categorie, maintenant).filter(({ id }) => parId.has(id)).map(({ id, jour }) => ({ ...parId.get(id), jour }));
  const themes = new Map();
  for (const a of attendus) {
    if (!themes.has(a.theme)) themes.set(a.theme, { theme: a.theme, attendus: [] });
    themes.get(a.theme).attendus.push(a);
  }
  return { categorie, niveau, resume: resumeMatiere(attendus), vuEnClasse: vus, choisis, themes: [...themes.values()] };
}

// Consignes du premier tour d'une Leçon d'attendu (#281) : la mission est l'attendu, tel qu'écrit dans le référentiel ;
// le seul Cadrage est « Tu en sais déjà… », qui règle le niveau du Pré-test. `attendu` : entrée de indexAttendus.
// `competences` : intitulés en échec au dernier bulletin, donnés seulement pour une Matière à soutenir.
export function consignesAttendu({ attendu, cadrage = null, competences = [] }) {
  const { texte, niveau, categorie, source = {} } = attendu;
  const ref = [source.titre, source.page != null && `page ${source.page}`, source.section && `section « ${source.section} »`, source.url].filter(Boolean).join(', ');
  return [
    `[Leçon d'attendu : l'élève a choisi dans son Programme cet attendu de ${categorie} (${niveau}), tel qu'écrit dans le référentiel : « ${texte} ».`,
    ref ? `Source : ${ref}.` : '',
    `Pas de Cadrage du prof : ne pose pas de question de cadrage.`,
    consigneMission(missionAttendu(texte)),
    `Écris lesson.json avec "titre" = l'attendu, "categorie" = « ${categorie} » et "objectifs" dont le premier est l'attendu, tel quel ; d'autres Objectifs peuvent suivre s'il le faut pour y arriver.`,
    REGLE_SUITE_SCOLAIRE,
    competences.length ? `Contexte (pas des Objectifs) : au dernier bulletin, en ${categorie}, compétences en échec : ${competences.join(' ; ')}. Choisis tes exemples en pensant à elles.` : '',
    `Puis crée comme première page le Pré-test : une courte page « Devine ! » de trois questions, ${niveauAnnonce(cadrage)}, sur l'attendu, sans contenu à enseigner ni Dépassement, qui dit à l'élève que ça ne compte pas et qu'il peut deviner. Pas de question "ordre" dans le Pré-test : pour trois questions à deviner, prends un QCM ou "classer". Son quiz est celui du Kit en mode Pré-test : ajoute "pretest": true dans le JSON du quiz, et indique pour chaque question les numéros des Objectifs qu'elle couvre.`,
    `L'appli ne compte pas le Pré-test dans le score : après lui, elle propose à l'élève de « Commencer » et te transmet ses résultats. La première vraie page vient alors : un exemple résolu, puis des exercices gradués, et le quiz du Kit.]`,
  ].filter(Boolean).join('\n');
}
