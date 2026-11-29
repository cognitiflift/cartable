// Emploi du temps (CONTEXT.md, spec #265, ticket #267) : grille lundi à vendredi × Périodes de l'Élève, tirée d'une
// photo ou d'un PDF de l'horaire, relue par le parent. Fonctions pures ; le fichier `emploi-du-temps.json` de l'Élève
// est { grilles: [{ id, date, grille }], releve? } : la dernière grille est la seule active, les autres restent datées.
//
// Grille : { periodes: [{ numero (1 à 12), heures? ("8:30-9:15"), cases: { lundi…vendredi: Case } }] }, Périodes
// triées par numéro, sans doublon. Une Case est l'une de :
//   { type: 'vide' }                                     pas cours (après-midi libre) ;
//   { type: 'cours', matieres: [{ categorie, intitule }] } une matière, ou deux en alternance au plus (« FMTT/Maths G2 ») ;
//   { type: 'pasUnCours', intitule }                     un moment qui n'est pas un cours (« gestion de classe »).
import { CATEGORIES } from './store.js';

export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
export const PERIODES_MAX = 12;
export const ALTERNANCE_MAX = 2;

const texte = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const VIDE = Object.freeze({ type: 'vide' });

// Case relue ou extraite, nettoyée : Catégorie hors liste rangée en « Autre », deux matières au plus, une case de
// cours sans matière devient vide. Toute forme inconnue est vide.
export function validerCase(brut, categories = CATEGORIES) {
  const c = brut && typeof brut === 'object' ? brut : {};
  if (c.type === 'pasUnCours') return { type: 'pasUnCours', intitule: texte(c.intitule, 60) };
  if (c.type !== 'cours') return { ...VIDE };
  const matieres = (Array.isArray(c.matieres) ? c.matieres : [])
    .filter((m) => m && typeof m === 'object' && (texte(m.intitule, 60) || categories.includes(m.categorie)))
    .slice(0, ALTERNANCE_MAX)
    .map((m) => ({ categorie: categories.includes(m.categorie) ? m.categorie : 'Autre', intitule: texte(m.intitule, 60) }));
  return matieres.length ? { type: 'cours', matieres } : { ...VIDE };
}

// Grille relue ou extraite, nettoyée : Périodes numérotées de 1 à 12 (les autres écartées, un numéro en double gardé
// une fois), heures facultatives, les cinq jours toujours présents.
export function validerGrille(brut, categories = CATEGORIES) {
  const g = brut && typeof brut === 'object' ? brut : {};
  const vues = new Set();
  const periodes = (Array.isArray(g.periodes) ? g.periodes : [])
    .filter((p) => p && typeof p === 'object' && Number.isInteger(p.numero) && p.numero >= 1 && p.numero <= PERIODES_MAX)
    .filter((p) => !vues.has(p.numero) && vues.add(p.numero))
    .sort((a, b) => a.numero - b.numero)
    .map((p) => {
      const heures = texte(p.heures, 20);
      const cases = p.cases && typeof p.cases === 'object' ? p.cases : {};
      return { numero: p.numero, ...(heures && { heures }), cases: Object.fromEntries(JOURS.map((j) => [j, validerCase(cases[j], categories)])) };
    });
  return { periodes };
}

// Rien de noté : aucune case de cours ni de moment qui n'est pas un cours. Une telle grille ne s'enregistre pas.
export const grilleVide = (grille) => !(grille?.periodes ?? []).some((p) => JOURS.some((j) => p.cases?.[j] && p.cases[j].type !== 'vide'));

const normaliser = (f) => ({ grilles: [], ...(f && typeof f === 'object' ? f : {}) });

// Grille relue enregistrée, datée, à la suite des précédentes (jamais effacées) : elle devient la seule active. Le
// relevé en cours de relecture, s'il y en avait un, est consommé.
export function enregistrerGrille(fichier, { grille, date }) {
  const { releve: _relue, ...f } = normaliser(fichier);
  return { ...f, grilles: [...f.grilles, { id: `g${f.grilles.length + 1}`, date, grille }] };
}

// La grille active : la dernière enregistrée, ou null. Les anciennes ne sont ni affichées ni réactivables.
export const grilleActive = (fichier) => normaliser(fichier).grilles.at(-1)?.grille ?? null;

// Ce que la Vue parent montre : la grille active et sa date, rien des anciennes.
export function vueEmploiDuTemps(fichier) {
  const derniere = normaliser(fichier).grilles.at(-1);
  return { active: derniere ? { date: derniere.date, grille: derniere.grille } : null };
}

// Consignes du tour de relevé (tâche `emploiDuTemps`) : l'agent écrit grille.json dans son dossier de travail. Les
// abréviations sont des indices, pas une table appliquée par le code : la Catégorie reste une proposition, le parent tranche.
export function consignesEmploiDuTemps(profil, categories) {
  return [
    `Tu relèves l'horaire des cours (emploi du temps) d'un Élève belge francophone (${profil.niveau ?? 'niveau inconnu'}) pour son parent. Tu n'écris qu'un fichier : grille.json.`,
    'Format : { "periodes": [{ "numero": 1 à 12, "heures": "8:30-9:15" si l\'horaire les donne (sinon omis), "cases": { "lundi", "mardi", "mercredi", "jeudi", "vendredi" } }] }.',
    'Chaque case est l\'une de : { "type": "cours", "matieres": [{ "categorie": une de la liste, "intitule": tel qu\'écrit }] } ; { "type": "vide" } (pas cours, après-midi libre) ; { "type": "pasUnCours", "intitule": tel qu\'écrit } (un moment qui n\'est pas un cours, comme « gestion de classe »).',
    'Une Période peut porter deux matières en alternance au plus (« FMTT/Maths G2 », un groupe) : garde les deux dans "matieres", sans choisir.',
    'Numérote les Périodes comme l\'horaire. Les récréations et le temps de midi ne sont pas des Périodes : ignore-les. Ni samedi ni dimanche.',
    `Catégories : ${categories.join(', ')}. Un intitulé qui n'y correspond pas va dans « Autre ».`,
    'Indices pour les abréviations courantes (une proposition, le parent tranchera) : FRges ou FHGES → FHGES ; NDLS ou NL → Langue moderne ; ÉCA → Éducation culturelle et artistique ; FMTT → Formation manuelle, technique et technologique ; Morale, Religion ou CPC → Cours philosophiques ; Numérique → Formation numérique ; EPS → Éducation physique et à la santé. Hors de ces Catégories (primaire), prends la plus proche de la liste.',
    'N\'invente rien : une case illisible est vide. Si rien n\'est lisible, écris { "illisible": true }.',
  ].join('\n');
}
