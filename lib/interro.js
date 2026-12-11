// Préparer une interro (#344, spec #338 §3) : où ranger la photo de la leçon d'une matière. Calculé par l'appli, sans tour du prof.
import { rattacher, matiereDe, pointsDe, diagnosticsDuPoint } from './point-semaine.js';
import { attenduDeLId } from './programme.js';
import { competencesEvaluees } from './bulletin.js';
import { estLacune } from './suggestions.js';
import { ideesFaussesRecurrentes } from './agent.js';
import { estLeconScolaire } from './objectifs.js';
import { consigneMission, missionInterro } from './mission-depart.js';

const JOUR_MS = 86_400_000;
export const SEMAINES_DU_POINT = 4;
export const LECONS_RECENTES = 5;

const titreDe = (l) => l.titre ?? l.sujet;
const vue = (l) => ({ id: l.id, titre: titreDe(l) });

// Les matières vues au Point ces SEMAINES_DU_POINT dernières semaines, pour une matière : [{ notion, attendu (id ou absent) }].
const notionsVues = ({ categorie, fichierPoint, maintenant }) => pointsDe(fichierPoint)
  .filter((p) => Date.parse(p.date) >= maintenant - SEMAINES_DU_POINT * 7 * JOUR_MS)
  .flatMap((p) => p.matieres ?? [])
  .filter((m) => m.categorie === categorie && m.etat === 'vu' && m.notion);

// Quatre groupes, dans l'ordre où l'écran les montre : `meilleure` (la meilleure correspondance du rattachement actuel,
// pour le `titre` donné, ou null), `recentes` (Leçons scolaires non rangées de la matière, la plus récente d'abord, sans
// la meilleure), `notions` (vues au Point ces 4 dernières semaines). « C'est autre chose » s'ajoute côté écran.
export function rattachementInterro({ categorie, titre = '', lecons = [], fichierPoint, maintenant }) {
  const scolaires = lecons.filter((l) => !l.archivee && matiereDe(l) === categorie && estLeconScolaire(l));
  const vues = notionsVues({ categorie, fichierPoint, maintenant });
  // Sans titre (le parcours photo : l'appli ne lit pas la photo), les notions vues au Point, de la plus récente à la plus ancienne, font office de titre.
  const demandes = titre.trim() ? [{ categorie, notion: titre }] : [...vues].reverse().map((m) => ({ categorie, notion: m.notion, attendu: m.attendu }));
  const trouvees = demandes.map((d) => rattacher(d, scolaires)).find((r) => r.statut !== 'nouvelle');
  const id = trouvees?.statut === 'existante' ? trouvees.lecon : trouvees?.statut === 'doute' ? trouvees.lecons[0] : null;
  const meilleure = scolaires.find((l) => l.id === id);
  const recentes = scolaires.filter((l) => l !== meilleure)
    .sort((a, b) => b.derniereActivite.localeCompare(a.derniereActivite)).slice(0, LECONS_RECENTES).map(vue);
  const notions = [...new Set(vues.map((m) => m.notion))];
  return { meilleure: meilleure ? vue(meilleure) : null, recentes, notions };
}

// Interro décrite (#345, spec #338 §3) : quelques mots de l'Élève, sans photo. Le premier tour du prof reçoit la mission
// (ses mots, à recadrer sur ce qui se fait à son Niveau de scolarité) et le contexte de la matière ; l'appli ne dit rien de plus.
export const OBJECTIFS_INTERRO_MAX = 4;

// `notions` : [{ notion, attendu }] vues au Point ces 4 dernières semaines ; `competences` : intitulés du dernier Bulletin ;
// `lacunes` : notions en Lacune ; `ideesFausses` : celles de consigneIdeesFausses ; tout est facultatif.
export function consigneInterroDecrite({ mots, niveau, dateControle = null, notions = [], competences = [], lacunes = [], ideesFausses = [] }) {
  const lignes = [
    `Interro décrite : l'élève n'a pas de document, il a seulement dit en quelques mots ce qu'on lui demande : « ${mots} ».`,
    consigneMission(missionInterro(mots, niveau, dateControle)),
  ];
  if (notions.length) {
    lignes.push(`Point de la semaine (les 4 dernières semaines), notions vues en classe dans cette matière :`,
      ...notions.map((n) => `- ${n.notion}${n.attendu ? ` (attendu : ${n.attendu})` : ''}`));
  }
  if (competences.length) lignes.push(`Compétences évaluées au dernier Bulletin dans cette matière : ${competences.join(' ; ')}.`);
  if (lacunes.length) lignes.push(`Lacunes de l'élève dans cette matière : ${lacunes.join(' ; ')}.`);
  if (ideesFausses.length) {
    lignes.push(`Idées fausses récurrentes de l'élève (la même réponse fausse choisie plusieurs fois) ; si c'est utile, explique-les autrement dans la page :`,
      ...ideesFausses.map((i) => `- « ${i.enonce} »${i.page ? ` (${i.page})` : ''} : réponse fausse « ${i.choisie} » choisie ${i.fois} fois`));
  }
  lignes.push(`Recadre ses mots sur ce qui se fait à son Niveau de scolarité (${niveau}), d'après ce contexte. Fixe 3 ou ${OBJECTIFS_INTERRO_MAX} Objectifs au plus, provisoires : l'élève ajoutera peut-être la photo de sa leçon, qui les précisera.`);
  return lignes.join('\n');
}

// Le contexte de la matière pour le premier tour (#345) : notions du Point (4 dernières semaines) avec leur attendu, compétences du
// dernier Bulletin, Lacunes et Idées fausses récurrentes. `listes` : les attendus (lireAttendus) ; `bulletins` : bulletins.json ;
// `lecons` : les Leçons lues. Tout ce qui manque donne une liste vide.
export function contexteInterro({ categorie, fichierPoint, bulletins, listes, lecons = [], maintenant }) {
  const vues = new Map(notionsVues({ categorie, fichierPoint, maintenant }).map((m) => [m.notion, m]));
  const notions = [...vues.values()].map((m) => ({ notion: m.notion, attendu: (m.attendu && attenduDeLId(listes, m.attendu)?.texte) || null }));
  const matiere = bulletins?.bulletins?.at(-1)?.releve?.matieres?.find((m) => m.categorie === categorie);
  const lacunes = [...new Set(diagnosticsDuPoint(pointsDe(fichierPoint), lecons)
    .filter((d) => d.categorie === categorie && d.etat === 'resultat' && estLacune(d)).map((d) => d.notion))];
  const questions = lecons.filter((l) => matiereDe(l) === categorie).flatMap((l) => l.questions ?? []);
  return { notions, competences: competencesEvaluees(matiere).map((c) => c.intitule), lacunes, ideesFausses: ideesFaussesRecurrentes(questions) };
}
