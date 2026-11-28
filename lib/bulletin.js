// Bulletin (CONTEXT.md, #244) : relevé par matière tiré d'une photo ou d'un PDF du bulletin, relu par le parent, et
// Matières à soutenir (Catégories marquées). Fonctions pures ; le fichier `bulletins.json` de l'Élève est
// { bulletins: [{ id, date, releve }], matieresASoutenir: [Catégorie] }.
// Le relevé garde les intitulés et l'échelle du bulletin tels quels : une appréciation n'est jamais convertie en points.
import { CATEGORIES } from './store.js';

export const FORMES = ['points', 'appreciation', 'lettre', 'couleur'];

// Grille commune de la S1 (FAQ de la réforme S1, mars 2026 ; spec #242, « Programme »), reprise aussi en S2 et S3
// (tronc commun) ; plus l'accompagnement personnalisé, sans résultat au bulletin. « Autre » pour les intitulés hors grille.
const GRILLE_TRONC_COMMUN = ['Français', 'Mathématiques', 'Langue moderne', 'FHGES', 'Sciences', 'Éducation physique et à la santé',
  'Cours philosophiques', 'Formation numérique', 'Éducation culturelle et artistique', 'Formation manuelle, technique et technologique', 'Autre'];

// Catégories proposées au relevé selon le Niveau de scolarité : les intitulés officiels en S1 à S3, celles de base sinon.
export const categoriesDuNiveau = (niveau) => (/^Secondaire [123]$/.test(niveau ?? '') ? GRILLE_TRONC_COMMUN : CATEGORIES);

const texte = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const nombre = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const sansAccents = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();

// « Non acquis » et ses équivalents courants ; « Non évalué » n'en est jamais un (critère du ticket).
const NON_ACQUIS = ['non acquis', 'na', 'insuffisant', 'i', 'echec'];
const NON_EVALUE = ['non evalue', 'ne', 'pas evalue'];
export const estNonEvalue = (valeur) => NON_EVALUE.includes(sansAccents(String(valeur ?? '')));
export const estNonAcquis = (valeur) => !estNonEvalue(valeur) && NON_ACQUIS.includes(sansAccents(String(valeur ?? '')));

function validerResultat(brut) {
  const r = brut && typeof brut === 'object' ? brut : {};
  const forme = FORMES.includes(r.forme) ? r.forme : 'appreciation';
  if (forme === 'points') {
    const valeur = nombre(r.valeur);
    return { forme, valeur: valeur ?? null, ...(nombre(r.sur) > 0 && { sur: r.sur }), ...(nombre(r.seuil) !== undefined && { seuil: r.seuil }) };
  }
  return { forme, valeur: texte(r.valeur, 80) };
}

// Relevé relu ou extrait, nettoyé : matières sans intitulé écartées, Catégorie hors liste rangée en « Autre ».
// `seuil` (en %) : seuil de réussite indiqué par le bulletin pour les points, s'il y figure.
export function validerReleve(brut, categories = CATEGORIES) {
  const r = brut && typeof brut === 'object' ? brut : {};
  const matieres = (Array.isArray(r.matieres) ? r.matieres : [])
    .filter((m) => m && typeof m === 'object' && texte(m.intitule))
    .slice(0, 40)
    .map((m) => ({
      intitule: texte(m.intitule, 120),
      categorie: categories.includes(m.categorie) ? m.categorie : 'Autre',
      resultat: validerResultat(m.resultat),
      competences: (Array.isArray(m.competences) ? m.competences : [])
        .filter((c) => c && typeof c === 'object' && texte(c.intitule))
        .slice(0, 20)
        .map((c) => ({ intitule: texte(c.intitule, 200), appreciation: texte(c.appreciation, 80) })),
      remarques: texte(m.remarques, 1000),
    }));
  const seuil = nombre(r.seuil);
  return { echelle: texte(r.echelle, 500), ...(seuil !== undefined && seuil > 0 && seuil <= 100 && { seuil }), matieres };
}

// Une matière est en difficulté quand ses points sont sous le seuil du bulletin (le sien, sinon le seuil général), ou
// quand son appréciation ou une de ses compétences est « Non acquis ». Sans seuil indiqué, des points ne disent rien.
export function enDifficulte(matiere, seuilGeneral) {
  const { resultat, competences } = matiere;
  if (resultat.forme === 'points' && resultat.valeur !== null) {
    // Le seuil d'une matière est dans l'unité de ses points (10 sur 20) ; le seuil général, en %.
    if (resultat.seuil !== undefined) { if (resultat.valeur < resultat.seuil) return true; }
    else if (seuilGeneral !== undefined && (resultat.valeur / (resultat.sur ?? 100)) * 100 < seuilGeneral) return true;
  } else if (estNonAcquis(resultat.valeur)) return true;
  return competences.some((c) => estNonAcquis(c.appreciation));
}

// Catégories proposées comme Matières à soutenir, dans l'ordre du bulletin, sans doublon. Le parent décide.
export const matieresProposees = (releve) =>
  [...new Set(releve.matieres.filter((m) => enDifficulte(m, releve.seuil)).map((m) => m.categorie))];

const fichierVide = () => ({ bulletins: [], matieresASoutenir: [] });
const normaliser = (f) => ({ ...fichierVide(), ...(f && typeof f === 'object' ? f : {}) });

// Bulletin relu enregistré, daté, à la suite des précédents (jamais effacés) ; `soutenir` remplace les Matières à soutenir.
export function enregistrerBulletin(fichier, { releve, soutenir = [], date }) {
  const f = normaliser(fichier);
  const id = `b${f.bulletins.length + 1}`;
  return { ...f, bulletins: [...f.bulletins, { id, date, releve }], matieresASoutenir: [...new Set(soutenir.filter((c) => typeof c === 'string' && c))] };
}

// Coche ou décoche une Matière à soutenir à la main.
export function basculerMatiere(fichier, categorie, soutenir) {
  const f = normaliser(fichier);
  const reste = f.matieresASoutenir.filter((c) => c !== categorie);
  return { ...f, matieresASoutenir: soutenir ? [...reste, categorie] : reste };
}

// Ce que la Vue parent montre : les bulletins du plus récent au plus ancien, et les Matières à soutenir.
export function vueBulletins(fichier) {
  const f = normaliser(fichier);
  return { bulletins: [...f.bulletins].reverse(), matieresASoutenir: f.matieresASoutenir };
}

// Consignes du tour d'extraction (tâche `bulletin`) : l'agent écrit releve.json dans son dossier de travail.
export function consignesBulletin(profil, categories) {
  return [
    `Tu relèves un bulletin scolaire belge francophone (${profil.niveau ?? 'niveau inconnu'}) pour le parent d'un Élève. Tu n'écris qu'un fichier : releve.json.`,
    'Format : { "echelle": légende du bulletin telle quelle, "seuil": seuil de réussite en % s\'il est indiqué (sinon omis), "matieres": [{ "intitule": tel qu\'écrit, "categorie": une de la liste, "resultat": { "forme": "points" | "appreciation" | "lettre" | "couleur", "valeur", "sur" (points), "seuil" (points, si indiqué) }, "competences": [{ "intitule", "appreciation" }] (seulement celles en échec ou non évaluées), "remarques": remarques du professeur }] }.',
    `Catégories : ${categories.join(', ')}. Un intitulé qui n'y correspond pas va dans « Autre ».`,
    'Relève les résultats tels quels, sans jamais convertir une appréciation en points. N\'invente rien : un passage illisible est omis. Si rien n\'est lisible, écris { "illisible": true }.',
  ].join('\n');
}
