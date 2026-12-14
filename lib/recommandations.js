// « Ton prof te recommande » (spec #338, ticket #339, ADR 0008) : les actions que l'accueil propose en premier, 3 au plus,
// calculées par l'appli sur des données déjà enregistrées, sans tour du prof ni token. Module pur : il reçoit les Leçons
// lues (lireLecon), les suggestions nées d'une Lacune (point.json), les Matières à soutenir et `maintenant`.
// Seuils : lib/veille.js (aucun cadre, hypothèses à mesurer).
//
// Étapes : besoins (une source chacun) → cibles et convergence (une recommandation par cible, toutes ses raisons) →
// rangs (1 urgent, 2 fort, 3 suivi) → sélection (3 au plus, une par matière sauf au rang 1, une place pour le soutien,
// seulement ce qui est faisable aujourd'hui).
// Une raison tirée d'une Lacune, d'un Bulletin ou d'une Matière à soutenir n'est jamais dite à l'Élève : elle reste dans
// `raisons` (Vue parent), `vueEleve` ne garde que ce qui peut se dire.

import { RECO_CONTROLE_JOURS, RECO_MARGE_URGENTE, OBJECTIFS_PAR_SEANCE, SEANCES_SANS_OBJECTIFS, RAPPEL_VISE_AU_CONTROLE, RECOMMANDATIONS_MAX, RECO_LASSITUDE_JOURS, RECO_EXPIRATION_JOURS, RECO_HISTORIQUE_JOURS,
  RECO_VU_FORT_JOURS, RECO_VU_MAX_JOURS, RECO_VIEILLISSEMENT_JOURS, INTERRO_SANS_DATE_JOURS } from './veille.js';
import { estBilanDeMatiere, perimetreDuBilan, bilansDuPerimetre, bilanEnCours, cibleDeProposition, perimetreDeCible } from './bilan.js';
import { jourValide, joursAvant, minuitDu, jourLocal, jourDe, dateValide, ecartDeJours, JOUR_MS } from './jour.js';
import { estLeconScolaire, estPretest, estScoreDuPoint, QUIZ_REUSSI } from './objectifs.js';
import { estActive } from './banque.js';
import { etatMemoire, probabiliteDeRappel } from './memoire.js';
import { matiereDe, rattacher } from './point-semaine.js';
import { suggestionsAvecIssue } from './suggestions.js';
import { leconAOuvrir } from './programme.js';
import { revisionDeLaLecon } from './revisions.js';
import { controleDiscipline, bilansEpreuveAProposer } from './epreuves.js';
import { JOURS as JOURS_DE_CLASSE } from '../public/creneaux.js';

const SOURCES = ['controle', 'interro', 'lacune', 'point', 'scolaire', 'bilan', 'chapitre', 'epingle', 'bilan-parent']; // à rang égal, le besoin qui nomme la recommandation
const resteUnObjectif = (l) => (l.objectifs ?? []).some((o) => !o.atteint);

// Action d'une Leçon aujourd'hui : Continuer tant qu'un Objectif n'est pas atteint (ou pas encore fixé), sinon Révision de la
// Leçon si des Questions sont prêtes ; null quand l'action mènerait à « rien à faire » ou « reviens demain ».
export function actionDe(lecon) {
  if (!lecon.objectifs?.length || resteUnObjectif(lecon)) return 'continuer';
  return lecon.versAcquis?.etape === 'rejouer' ? 'reviser' : null;
}

// Une Question de la Leçon aura-t-elle moins de RAPPEL_VISE_AU_CONTROLE de chances de rappel le jour du contrôle ?
// Une Question jamais répondue n'a pas de mémoire à prévoir : ses Objectifs la comptent déjà.
function rappelInsuffisant(lecon) {
  const jour = minuitDu(lecon.dateControle);
  return (lecon.questions ?? []).some((q) => {
    if (q.horsRevision || !estActive(q)) return false;
    const etat = etatMemoire(q.journal ?? [], lecon.planificateur);
    return etat && probabiliteDeRappel(Math.max(0, (jour - etat.derniere) / JOUR_MS), etat.stabilite, lecon.planificateur) < RAPPEL_VISE_AU_CONTROLE;
  });
}

// Séances nécessaires avant un contrôle : OBJECTIFS_PAR_SEANCE Objectifs par séance, une de plus si une Question sera oubliée.
export function seancesNecessaires(lecon) {
  const restants = (lecon.objectifs ?? []).filter((o) => !o.atteint).length;
  const objectifs = lecon.objectifs?.length ? Math.ceil(restants / OBJECTIFS_PAR_SEANCE) : SEANCES_SANS_OBJECTIFS;
  return objectifs + (rappelInsuffisant(lecon) ? 1 : 0);
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const quand = (jours, dateControle) => (jours === 0 ? 'aujourd’hui' : jours === 1 ? 'demain' : JOURS[new Date(minuitDu(dateControle)).getDay()]);
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// « Sciences : Formuler une hypothèse » : la matière devant ce qu'on continue (le bouton dit déjà « Continuer ») ; sans matière
// connue, ou « Autre », le texte seul.
const avecMatiere = (matiere, texte) => (matiere && matiere !== 'Autre' ? `${matiere} : ${texte}` : majuscule(texte));

function besoinsDeControle(l, maintenant, epreuves = []) {
  if (!jourValide(l.dateControle)) return [];
  const jours = joursAvant(l.dateControle, maintenant);
  if (jours < 0 || jours > RECO_CONTROLE_JOURS) return [];
  const marge = jours - seancesNecessaires(l);
  const epreuve = l.bilan?.epreuve && epreuves.find((e) => e.id === l.bilan.epreuve);
  return [{ source: 'controle', cible: `lecon:${l.id}`, lecon: l, rang: marge <= RECO_MARGE_URGENTE ? 1 : 2, jours,
    libelle: epreuve ? `Bilan ${epreuve.nom}\u00a0: ${matiereDe(l)} (${quand(jours, l.dateControle)})` : `Prépare ton contrôle de ${matiereDe(l)}`, raison: { source: 'controle', signal: `controle:${l.dateControle}`, dicible: true, texte: `C’est pour ${quand(jours, l.dateControle)}` } }];
}

// « Lacune : <notion>, relevée le 7/12 (1 sur 4) » : la date où le Point l'a révélée et son score, pour le parent (jamais dit à l'Élève).
const texteDeLacune = (s) => `Lacune : ${s.notion}${dateValide(s.date) ? `, relevée le ${Number(jourDe(s.date).slice(8))}/${Number(jourDe(s.date).slice(5, 7))}` : ''}${s.repondues ? ` (${s.justes ?? 0} sur ${s.repondues})` : ''}`;
const besoinsDeLacune = (suggestions, lecons, maintenant) => suggestionsAvecIssue(suggestions, lecons, maintenant)
  .filter((s) => !s.issue).flatMap((s) => {
    const l = lecons.find((x) => x.id === s.lecon);
    return l ? [{ source: 'lacune', cible: `lecon:${l.id}`, lecon: l, rang: 2, libelle: `${majuscule(s.notion)} : on le revoit ensemble ?`, raison: { source: 'lacune', signal: `lacune:${s.notion}`, dicible: false, texte: texteDeLacune(s) } }] : [];
  });

// Interro décrite (#345) sans date de contrôle : « tu connais la date ? », faite quand la date est posée (alors c'est un
// contrôle). Au bout de INTERRO_SANS_DATE_JOURS jours sans date, la Leçon redevient une Leçon scolaire ordinaire.
const interroSansDate = (l, maintenant) => Boolean(l.interro) && !jourValide(l.dateControle)
  && maintenant - Date.parse(l.creee) < INTERRO_SANS_DATE_JOURS * JOUR_MS;
// Le titre posé par le prof, sinon les mots de l'Élève ; sans l'un ni l'autre (photo sans mots), la matière.
const nomDeLInterro = (l) => [l.titre && l.titre !== l.sujet ? l.titre : '', l.interro.mots].map((t) => String(t ?? '').trim()).find(Boolean) ?? matiereDe(l);
const besoinsDInterro = (l, maintenant) => (interroSansDate(l, maintenant)
  ? [{ source: 'interro', cible: `lecon:${l.id}`, lecon: l, rang: 2, action: 'date', libelle: `Ton interro sur ${nomDeLInterro(l)} : tu connais la date ?`,
    raison: { source: 'interro', dicible: false, texte: 'Interro décrite sans date' } }] : []);

// Un Bilan ouvert dont le quiz n'est pas fait (`rates` absent) n'a pas encore d'Objectifs : son quiz est ce qu'il reste à faire.
const bilanAFaire = (l) => Boolean(l.bilan) && !Array.isArray(l.bilan.rates) && !l.objectifs?.length;
const besoinsScolaires = (l, signal, maintenant) => (estLeconScolaire(l) && ((l.objectifs?.length && resteUnObjectif(l)) || bilanAFaire(l))
  ? [{ source: 'scolaire', cible: `lecon:${l.id}`, lecon: l, rang: signal !== undefined && maintenant - signal >= RECO_VIEILLISSEMENT_JOURS * JOUR_MS ? 4 : 3, libelle: avecMatiere(matiereDe(l), l.titre), raison: { source: 'scolaire', signal: 'scolaire', dicible: false, texte: 'Leçon scolaire en cours' } }] : []);

// ── Autres sources (#340) ────────────────────────────────────────────────────────────────────────────────────────────
// Un besoin sans Leçon porte sa `matiere`, une `action` à lui ('bilan', 'bilan-epreuve', 'attendu', 'notion') et la `creation`
// que l'accueil envoie (POST lecons) ; un besoin sur une Leçon peut aussi forcer `action`. `signalMs` : le signal de classe.
const msDe = (v) => (typeof v === 'number' ? v : dateValide(v) ? Date.parse(v) : undefined);

// Matière à soutenir sans Bilan : « Ton point de départ ». Une compétence « Non acquis » du dernier Bulletin n'est pas un besoin :
// elle s'ajoute comme raison (candidatesDe) au Bilan de sa matière. Jamais dit à l'Élève : ni « soutien », ni Bulletin.
const sansBilanDeMatiere = (lecons, categorie) => !lecons.some((l) => estBilanDeMatiere(l) && l.bilan.categorie === categorie);
const besoinsDeBilan = (soutenir, lecons) => soutenir.filter((c) => sansBilanDeMatiere(lecons, c)).map((c) => ({
  source: 'bilan', cible: `bilan:${c}`, matiere: c, action: 'bilan', creation: { bilan: c }, rang: 3, libelle: `Ton point de départ en ${c}`,
  raison: { source: 'bilan', signal: 'bilan', dicible: false, texte: 'Matière à soutenir sans Bilan' } }));

// Épreuve externe : le Bilan d'une discipline pas encore ouvert compte comme un contrôle, à la date de la discipline (Leçon à
// venir sans Objectifs : SEANCES_SANS_OBJECTIFS séances). `epreuves` : celles à venir, retirées exclues.
const besoinsDEpreuve = (epreuves, lecons, maintenant) => epreuves.flatMap((e) => bilansEpreuveAProposer(e, lecons).flatMap((d) => {
  const date = controleDiscipline(e, d.categorie);
  const jours = joursAvant(date, maintenant);
  if (jours === null || jours < 0 || jours > RECO_CONTROLE_JOURS) return [];
  return [{ source: 'controle', cible: `bilan:${d.categorie}`, matiere: d.categorie, action: 'bilan-epreuve', creation: { bilan: d.categorie, epreuve: e.id }, jours,
    rang: jours - SEANCES_SANS_OBJECTIFS <= RECO_MARGE_URGENTE ? 1 : 2, libelle: `Bilan ${e.nom} : ${d.nom} (${quand(jours, date)})`,
    raison: { source: 'controle', signal: `controle:${date}`, dicible: true, texte: `C’est pour ${quand(jours, date)}` } }];
}));

// Notions vues au Point depuis moins de RECO_VU_MAX_JOURS jours : { categorie, notion, attendu, lecon, jour, ms, ecart }, une par
// notion, la plus récente.
function notionsVues(points, maintenant) {
  const vues = new Map();
  for (const p of points ?? []) {
    if (!dateValide(p?.date)) continue;
    const jour = jourDe(p.date), ecart = ecartDeJours(jour, jourLocal(maintenant));
    if (ecart < 0 || ecart >= RECO_VU_MAX_JOURS) continue;
    for (const m of p.matieres ?? []) {
      const cle = `${m?.categorie}|${m?.notion}`;
      if (!m?.notion || (vues.has(cle) && vues.get(cle).ecart <= ecart)) continue;
      vues.set(cle, { categorie: m.categorie, notion: m.notion, attendu: m.attendu ?? null, lecon: m.lecon ?? null, jour, ms: Date.parse(p.date), ecart });
    }
  }
  return [...vues.values()];
}

// La Leçon qui porte une notion : celle où le Point l'a rangée, sinon la meilleure correspondance (`rattacher`) ; null si aucune ou si deux se valent.
function leconDeLaNotion({ categorie, notion, attendu, lecon }, lecons) {
  if (lecon && lecons.some((l) => l.id === lecon)) return lecon;
  const r = rattacher({ categorie, notion, attendu }, lecons);
  return r.statut === 'existante' ? r.lecon : null;
}

// Notion vue au Point : rang 2 jusqu'à RECO_VU_FORT_JOURS jours, rang 3 ensuite. Avec une Leçon : Continuer (la notion part au prof
// au prochain tour, `notionsDeClasse`) ; sans : Leçon d'attendu si la notion a un attendu, sinon Nouvelle leçon sur la notion.
const besoinsDeNotions = (points, lecons, maintenant) => notionsVues(points, maintenant).map((n) => {
  const rang = n.ecart <= RECO_VU_FORT_JOURS ? 2 : 3;
  const raison = { source: 'point', signal: `notion:${n.categorie}|${n.notion}|${n.jour}`, dicible: true, texte: 'Vu en classe' };
  // Notion reliée à un attendu : si une Leçon s'ouvre pour lui (Bilan en cours d'abord, #351), on continue celle-là.
  const id = leconDeLaNotion(n, lecons) ?? (n.attendu ? leconAOuvrir(lecons.filter((l) => !l.archivee), n.attendu)?.id : null);
  const commun = { source: 'point', rang, raison, signalMs: n.ms, matiere: n.categorie };
  if (id) return { ...commun, cible: `lecon:${id}`, lecon: lecons.find((l) => l.id === id), action: 'continuer', libelle: avecMatiere(n.categorie, n.notion) };
  const libelle = `${majuscule(n.notion)} : on s’y met ?`;
  return n.attendu
    ? { ...commun, cible: `attendu:${n.attendu}`, action: 'attendu', creation: { attendu: n.attendu, texte: n.notion, categorie: n.categorie }, libelle }
    : { ...commun, cible: `notion:${n.categorie}|${n.notion}`, action: 'notion', creation: { sujet: n.notion, categorie: n.categorie }, libelle };
});

const besoinsDeChapitres = (chapitres, lecons) => chapitres.flatMap((c) => {
  const l = lecons.find((x) => x.id === c.lecon);
  return l ? [{ source: 'chapitre', cible: `lecon:${l.id}`, lecon: l, rang: 3, libelle: avecMatiere(matiereDe(l), l.titre), raison: { source: 'chapitre', signal: 'chapitre', dicible: false, texte: 'Chapitre en difficulté' } }] : [];
});

// Attendu épinglé par le parent : « Choisi pour toi ». Sans Leçon à ouvrir, la Leçon d'attendu ; en cours dans un Bilan (#351), on
// continue ce Bilan (la cible reste `attendu:`) ; avec une Leçon d'attendu, plus de besoin propre. `epingles` : { catégorie: [id] },
// `attendus` : { catégorie: [{ id, texte }] }.
const besoinsDEpingles = (epingles, attendus, lecons) => Object.entries(epingles).flatMap(([categorie, ids]) => ids.flatMap((id) => {
  const texte = attendus[categorie]?.find((a) => a.id === id)?.texte;
  const ouverte = texte ? leconAOuvrir(lecons, id) : null;
  if (!texte || (ouverte && !ouverte.bilan)) return [];
  const commun = { source: 'epingle', cible: `attendu:${id}`, matiere: categorie, rang: 3, raison: { source: 'epingle', signal: 'epingle', dicible: true, texte: 'Choisi pour toi' } };
  return [ouverte
    ? { ...commun, lecon: ouverte, action: 'continuer', libelle: avecMatiere(categorie, texte) }
    : { ...commun, action: 'attendu', creation: { attendu: id, texte, categorie }, libelle: `Choisi pour toi : ${texte}` }];
}));

// Bilan proposé par le parent (#354), « Choisi pour toi » : aucune Leçon tant que l'Élève n'y touche. Masqué tant qu'un Bilan du même
// périmètre est en cours (il le continue) ; un quiz de Bilan fait aujourd'hui ne l'empêche pas (le parent passe outre « demain »).
// Une proposition de Bilan de matière pour une Matière à soutenir sans Bilan se confond avec « Ton point de départ » (le démarrer
// consomme déjà la proposition) : elle n'a pas de recommandation à part.
const besoinsDeBilanParent = (propositions, lecons, soutenir) => Object.entries(propositions).flatMap(([categorie, p]) => {
  const [dernier] = bilansDuPerimetre(lecons, { categorie, ...p });
  if (dernier && bilanEnCours(dernier)) return [];
  if (p.perimetre === 'matiere' && soutenir.includes(categorie) && sansBilanDeMatiere(lecons, categorie)) return [];
  return [{ source: 'bilan-parent', cible: cibleDeProposition({ categorie, ...p }), matiere: categorie, action: 'bilan', creation: { bilan: categorie, ...(p.perimetre === 'theme' && { theme: p.theme }) }, rang: 3,
    libelle: p.perimetre === 'theme' ? `Faire le point : ${p.theme}` : `Faire le point en ${categorie}`, raison: { source: 'bilan-parent', signal: 'bilan-parent', dicible: true, texte: 'Choisi pour toi' } }];
});

// Les Bilans nés d'une proposition (`bilan.propose`) dont le quiz n'est pas fait : leur cible reste « en besoin » (la proposition,
// consommée, n'y est plus) pour que la recommandation du jour ne disparaisse pas et se coche au premier quiz.
const ciblesDeBilansProposes = (lecons) => lecons.filter((l) => !l.archivee && l.bilan?.propose && !Array.isArray(l.bilan.rates))
  .map((l) => cibleDeProposition({ categorie: l.bilan.categorie, perimetre: perimetreDuBilan(l.bilan), theme: l.bilan.theme }));

// Dernier signal de classe de chaque Leçon : sa création, son contrôle (passé ou à venir), une notion du Point qui y est rangée.
function signauxDeClasse(lecons, points) {
  const signaux = new Map();
  const noter = (id, ms) => { if (ms !== undefined && !(signaux.get(id) >= ms)) signaux.set(id, ms); };
  for (const l of lecons) {
    noter(l.id, msDe(l.creee));
    if (jourValide(l.dateControle)) noter(l.id, minuitDu(l.dateControle));
  }
  for (const p of points ?? []) {
    for (const m of dateValide(p?.date) ? p.matieres ?? [] : []) {
      const id = m?.notion && leconDeLaNotion({ categorie: m.categorie, notion: m.notion, attendu: m.attendu ?? null, lecon: m.lecon ?? null }, lecons);
      if (id) noter(id, Date.parse(p.date));
    }
  }
  return signaux;
}

// Prochain jour de classe : le premier jour de la semaine d'école après aujourd'hui. Matières qui y ont cours (Emploi du temps).
function matieresDuProchainJour(grille, maintenant) {
  if (!grille) return new Set();
  for (let i = 1; i <= 7; i++) {
    const jour = JOURS_DE_CLASSE[(new Date(maintenant).getDay() + i + 6) % 7];
    if (jour) return new Set(grille.periodes.flatMap((p) => (p.cases?.[jour]?.type === 'cours' ? p.cases[jour].matieres.map((m) => m.categorie) : [])));
  }
  return new Set();
}

// Toutes les cibles qui ont un besoin faisable, la meilleure d'abord.
function candidatesDe({ lecons, suggestions, soutenir, surveiller = [], points = [], epreuves = [], chapitres = [], epingles = {}, propositionsBilan = {}, attendus = {}, nonAcquis = {}, grille = null, quotaEpuise = false, maintenant }) {
  const actives = lecons.filter((l) => !l.archivee);
  const controles = actives.flatMap((l) => besoinsDeControle(l, maintenant, epreuves));
  const signaux = signauxDeClasse(actives, points);
  const besoins = [
    ...controles,
    ...besoinsDEpreuve(epreuves, actives, maintenant),
    ...actives.flatMap((l) => besoinsDInterro(l, maintenant)),
    ...besoinsDeLacune(suggestions, actives, maintenant),
    ...besoinsDeNotions(points, actives, maintenant),
    // Le contrôle dit déjà « continue » ; une Interro décrite qui attend sa date n'est pas encore une Leçon ordinaire.
    ...actives.filter((l) => !controles.some((b) => b.lecon === l) && !interroSansDate(l, maintenant)).flatMap((l) => besoinsScolaires(l, signaux.get(l.id), maintenant)),
    ...besoinsDeBilan(soutenir, actives),
    ...besoinsDeChapitres(chapitres, actives),
    ...besoinsDEpingles(epingles, attendus, actives),
    ...besoinsDeBilanParent(propositionsBilan, actives, soutenir),
  ].filter((b) => b.action ?? actionDe(b.lecon));
  const demain = matieresDuProchainJour(grille, maintenant);

  // Convergence : une recommandation par cible ; libellé et action du besoin de meilleur rang.
  const parCible = Map.groupBy(besoins, (b) => b.cible);
  return [...parCible.values()].map((groupe) => {
    const [meilleur] = [...groupe].sort((a, b) => a.rang - b.rang || SOURCES.indexOf(a.source) - SOURCES.indexOf(b.source));
    const matiere = meilleur.matiere ?? matiereDe(meilleur.lecon);
    const raisons = groupe.map((b) => b.raison);
    // Une compétence « Non acquis » du dernier Bulletin : une raison de plus sur le Bilan de sa matière, jamais dite.
    if ((groupe.some((b) => b.source === 'bilan') || meilleur.lecon?.bilan) && nonAcquis[matiere]?.length) {
      raisons.push({ source: 'bulletin', signal: `bulletin:${matiere}`, dicible: false, texte: `Non acquis : ${nonAcquis[matiere].join(', ')}` });
    }
    const bonus = (raisons.length - 1) + (soutenir.includes(matiere) || surveiller.includes(matiere) ? 1 : 0) + (demain.has(matiere) ? 1 : 0);
    // Une Matière à soutenir : une raison de plus pour le parent (déjà comptée dans le bonus), sans signal (la décocher ne rouvre pas une expirée).
    if (soutenir.includes(matiere)) raisons.push({ source: 'soutien', dicible: false, texte: 'Matière à soutenir' });
    const action = meilleur.action ?? actionDe(meilleur.lecon);
    const signalMs = Math.max(0, ...groupe.map((b) => b.signalMs ?? 0), signaux.get(meilleur.lecon?.id) ?? 0);
    return { cible: meilleur.cible, lecon: meilleur.lecon?.id ?? null, matiere, rang: meilleur.rang, action, photo: meilleur.lecon?.mode === 'revision' && meilleur.lecon.sansDocument === true, libelle: meilleur.libelle, ...(meilleur.creation && { creation: meilleur.creation }),
      source: meilleur.source, signal: raisons.map((r) => r.signal).filter(Boolean).sort().join('|'), raison: raisons.find((r) => r.dicible)?.texte ?? null, raisons, bonus, signalMs,
      sansTour: action === 'reviser', jours: groupe.find((b) => b.jours !== undefined)?.jours ?? Infinity };
  }).sort((a, b) => a.rang - b.rang || (a.rang === 1 ? a.jours - b.jours : 0)
    || (quotaEpuise ? Number(b.sansTour) - Number(a.sansTour) : 0) // quota épuisé : ce qui ne demande pas de tour du prof d'abord
    || b.bonus - a.bonus || (a.jours === b.jours ? 0 : a.jours - b.jours) || b.signalMs - a.signalMs || a.cible.localeCompare(b.cible));
}

// Les cibles qui ont un besoin faisable aujourd'hui, retenues ou non : ce qui n'y est plus a disparu (journal du jour).
export const ciblesEnBesoin = ({ lecons = [], suggestions = [], soutenir = [], maintenant, ...autres }) => new Set([...candidatesDe({ lecons, suggestions, soutenir, maintenant, ...autres }).map((c) => c.cible), ...ciblesDeBilansProposes(lecons)]);

// Les recommandations du jour, la meilleure d'abord : { cible, lecon, matiere, rang, action, libelle, creation?, raison, raisons }.
// `raison` : la première raison que l'Élève peut lire (ou null) ; `raisons` : toutes, pour le parent. `ecarter(candidate)` :
// exclut une cible avant la sélection (lassitude, expiration : journal du jour). Entrées des autres sources (#340), toutes facultatives :
// `surveiller` (Matières à surveiller : un bonus), `points` (pointsDe), `epreuves` (à venir, non retirées), `chapitres` (alertesVeille),
// `epingles` + `attendus`, `nonAcquis` ({ catégorie: [intitulés] } du dernier Bulletin), `grille` (Emploi du temps actif), `quotaEpuise`.
export function recommandations({ lecons = [], suggestions = [], soutenir = [], maintenant, ecarter = () => false, ...autres }) {
  const candidates = candidatesDe({ lecons, suggestions, soutenir, maintenant, ...autres }).filter((c) => !ecarter(c));
  // Sélection : 3 au plus, une seule par matière sauf au rang 1.
  const choisies = [];
  for (const c of candidates) {
    if (choisies.length >= RECOMMANDATIONS_MAX) break;
    if (c.rang !== 1 && choisies.some((x) => x.matiere === c.matiere)) continue;
    choisies.push(c);
  }
  // Une place au moins pour une Matière à soutenir qui a un besoin faisable, sans écarter un contrôle urgent.
  if (!choisies.some((c) => soutenir.includes(c.matiere))) {
    const soutien = candidates.find((c) => soutenir.includes(c.matiere) && !choisies.includes(c) && !choisies.some((x) => x.matiere === c.matiere));
    const cede = choisies.findLastIndex((c) => c.rang !== 1);
    if (soutien && choisies.length < RECOMMANDATIONS_MAX) choisies.push(soutien);
    else if (soutien && cede >= 0) choisies[cede] = soutien;
  }
  return choisies.sort((a, b) => candidates.indexOf(a) - candidates.indexOf(b)).map(({ bonus, jours, signalMs, sansTour, ...c }) => c);
}

// Ce que l'Élève reçoit : jamais une raison de Lacune, de Bulletin ou de soutien.
export const vueEleve = (liste) => liste.map(({ cible, lecon, action, libelle, raison, creation, photo }) => ({ cible, lecon, action, libelle, raison, ...(creation && { creation }), ...(photo && { photo }) }));

// ── Journal du jour (#341, ADR 0008 volet 2) ─────────────────────────────────────────────────────────────────────────
// `recommandations.json` de l'Espace personnel : { jour, liste, suivi }.
// `liste` : la liste figée du jour, { cible, lecon, matiere, source, rang, action, libelle, raison, raisons, nouveau, faiteLe }.
// `suivi` : une fiche par apparition d'une cible, { cible, lecon, signal, depuis (ISO), jours (affichés), issue, fin } ; `issue` :
// null (en cours), 'faite', 'disparue' (le besoin n'existe plus) ou 'expiree'. Gardé RECO_HISTORIQUE_JOURS jours : la source de
// l'historique des 14 jours (#342). Fonctions pures : l'écriture un à un est celle de store.modifierRecommandations.
export const journalVide = () => ({ jour: null, liste: [], suivi: [] });

// La Leçon d'une entrée : la sienne, ou pour une cible sans Leçon au départ (#340) celle que l'Élève a ouverte depuis : le Bilan de la
// matière, la Leçon d'attendu, la Leçon qui porte la notion.
function leconDeLEntree(entree, lecons) {
  if (entree.lecon) return lecons.find((l) => l.id === entree.lecon);
  const vivantes = lecons.filter((l) => !l.archivee);
  const [type, reste = ''] = [entree.cible.slice(0, entree.cible.indexOf(':')), entree.cible.slice(entree.cible.indexOf(':') + 1)];
  if (type === 'bilan') {
    // `bilan:<matière>|matiere` et `bilan:<matière>|theme|<thème>` : un Bilan proposé par le parent (#354) ; `bilan:<matière>` : le Bilan de matière.
    return bilansDuPerimetre(vivantes, perimetreDeCible(reste))[0];
  }
  if (type === 'attendu') return leconAOuvrir(vivantes, reste);
  if (type === 'notion') {
    const [categorie, notion] = reste.split('|');
    const r = rattacher({ categorie, notion }, vivantes);
    return r.statut === 'existante' ? vivantes.find((l) => l.id === r.lecon) : undefined;
  }
  return undefined;
}

// Fait depuis `depuis` : un quiz de page réussi (80 % ou plus, hors Pré-test et Point) ; pour une Lacune ou une notion vue au Point
// sur une Leçon, une Page de leçon terminée (comme la suggestion « suivie », lib/suggestions.js) ; pour une Leçon à ouvrir (Bilan, attendu,
// notion), le premier quiz de page fait ; pour une Révision ou un contrôle, une Révision de la Leçon finie (spec #338 §1.6) :
// au moins une réponse depuis `depuis`, et plus aucune Question à rejouer aujourd'hui (lib/revisions.js `revisionDeLaLecon`).
export function estFaite(entree, depuis, lecons, evenements = []) {
  // Interro décrite sans date (#345) : faite quand la date est posée (alors c'est un contrôle, une autre recommandation).
  if (entree.source === 'interro') return jourValide(lecons.find((l) => l.id === entree.lecon)?.dateControle);
  const depuisMs = Date.parse(depuis);
  const lecon = leconDeLEntree(entree, lecons);
  const scores = (lecon?.scores ?? []).filter((s) => dateValide(s.date) && Date.parse(s.date) >= depuisMs && !estPretest(s) && !estScoreDuPoint(s));
  const surLecon = entree.cible.startsWith('lecon:');
  const suivie = entree.source === 'lacune' || entree.source === 'point';
  if (!surLecon ? scores.length > 0 : suivie ? scores.some((s) => s.page) : scores.some((s) => s.score >= QUIZ_REUSSI)) return true;
  return Boolean((entree.action === 'reviser' || entree.source === 'controle') && lecon && revisionDeLaLecon(lecons, lecon.id).questions.length === 0
    && evenements.some((e) => e.type === 'revision' && e.lecon === lecon.id && dateValide(e.date) && Date.parse(e.date) >= depuisMs));
}

// Raison d'écarter une candidate aujourd'hui : 'expiree' (14 jours depuis sa première apparition, ou expirée avec le même signal)
// ou 'lassee' (affichée 3 jours sans être faite, hors rang 1 : un jour sur deux).
function raisonDEcarter(suivi, candidate, jour) {
  const fiches = suivi.filter((f) => f.cible === candidate.cible);
  const derniere = fiches.at(-1);
  if (!derniere) return null;
  if (derniere.issue === 'expiree') return derniere.signal === candidate.signal ? 'expiree' : null;
  if (derniere.issue !== null) return null;
  if (ecartDeJours(jourLocal(Date.parse(derniere.depuis)), jour) >= RECO_EXPIRATION_JOURS) return 'expiree';
  const passes = derniere.jours.filter((j) => j < jour);
  if (candidate.rang !== 1 && passes.length >= RECO_LASSITUDE_JOURS && ecartDeJours(passes.at(-1), jour) < 2) return 'lassee';
  return null;
}

// Le filtre à donner à `recommandations({ ecarter })` : ce que la lassitude et l'expiration écartent aujourd'hui. Ce qui est déjà
// dans la liste figée d'aujourd'hui reste.
export function ecarteurDuJournal(journal, maintenant) {
  const jour = jourLocal(maintenant);
  const { suivi = [], liste = [] } = journal ?? {};
  const figees = journal?.jour === jour ? new Set(liste.map((e) => e.cible)) : new Set();
  return (c) => !figees.has(c.cible) && raisonDEcarter(suivi, c, jour) !== null;
}

const entreeDe = (c) => ({ cible: c.cible, lecon: c.lecon, matiere: c.matiere, source: c.source, rang: c.rang, action: c.action, libelle: c.libelle, ...(c.creation && { creation: c.creation }),
  raison: c.raison, raisons: c.raisons, ...(c.photo && { photo: true }), nouveau: false, faiteLe: null });
const pireNonFaite = (liste) => liste.reduce((pire, e, i) => (!e.faiteLe && (pire < 0 || e.rang >= liste[pire].rang) ? i : pire), -1);

// Met le journal à jour pour `maintenant` : `candidates` sort de recommandations() (déjà filtrée par ecarteurDuJournal),
// `lecons` (avec leurs scores) et `evenements` servent à cocher. Renvoie [journal, { affichees, faites, disparues }] : les cibles dont
// l'événement « affichée » (une fois par jour et par cible), « faite » ou « disparue » (le besoin n'existe plus : hors de la mesure) est à noter.
export function majJournal(avant, candidates, { maintenant, lecons = [], evenements = [], existent = new Set(candidates.map((c) => c.cible)) }) {
  const jour = jourLocal(maintenant);
  const iso = new Date(maintenant).toISOString();
  const base = avant?.jour ? avant : { ...journalVide(), ...(avant?.ecartees && { ecartees: avant.ecartees }) }; // `ecartees` : cibles écartées par le parent (#342)
  const suivi = base.suivi.map((f) => ({ ...f, jours: [...f.jours] }));
  const ouverte = (cible) => suivi.find((f) => f.cible === cible && f.issue === null);
  const clore = (fiche, issue) => { if (fiche) Object.assign(fiche, { issue, fin: jour }); };
  const faites = [], affichees = [], disparues = [];
  const nouveauJour = base.jour !== jour;
  let liste = base.liste.map((e) => ({ ...e }));

  // 1. Cocher (même la veille : un quiz fait après la dernière lecture compte), puis refermer ce qui a expiré.
  for (const e of liste) {
    const fiche = ouverte(e.cible);
    if (!e.faiteLe && fiche && estFaite(e, fiche.depuis, lecons, evenements)) { e.faiteLe = iso; clore(fiche, 'faite'); faites.push(e.cible); }
  }
  const parCible = new Map(candidates.map((c) => [c.cible, c]));
  for (const f of suivi) {
    if (f.issue !== null) continue;
    if (ecartDeJours(jourLocal(Date.parse(f.depuis)), jour) >= RECO_EXPIRATION_JOURS) clore(f, 'expiree');
    else if (!existent.has(f.cible) && !liste.some((e) => e.cible === f.cible && e.faiteLe)) { clore(f, 'disparue'); disparues.push(f.cible); }
  }

  // 2. Le jour passe : la liste repart de zéro (les ✓ et « Nouveau » d'hier s'effacent). Même jour : les besoins disparus
  // sans être faits partent sans bruit, les autres gardent leur place avec un libellé à jour.
  liste = nouveauJour ? [] : liste.flatMap((e) => {
    if (e.faiteLe) return [e];
    const c = parCible.get(e.cible);
    return c ? [{ ...e, ...entreeDe(c), nouveau: e.nouveau }] : existent.has(e.cible) ? [e] : [];
  });

  // 3. Entrées.
  const dejaLa = (c) => liste.some((e) => e.cible === c.cible);
  const derniere = (c) => suivi.findLast((f) => f.cible === c.cible);
  const entrer = (c, remplace = -1) => {
    const e = { ...entreeDe(c), nouveau: !nouveauJour };
    if (remplace >= 0) liste[remplace] = e; else liste.push(e);
  };
  for (const c of candidates) {
    if (dejaLa(c)) continue;
    if (nouveauJour) { entrer(c); continue; }
    const pire = pireNonFaite(liste);
    const restantes = liste.filter((e) => !e.faiteLe);
    // Une seule par matière, sauf au rang 1 ; l'entrée que `c` remplace ne compte pas.
    const memeMatiere = (remplacee) => c.rang !== 1 && liste.some((e, i) => i !== remplacee && !e.faiteLe && e.matiere === c.matiere);
    if (liste.length === 0) entrer(c);
    else if (restantes.length === 0) { if (c.rang === 1) entrer(c, liste.length >= RECOMMANDATIONS_MAX ? 0 : -1); } // 3 au plus : un rang 1 prend la place d'une ✓
    else if (liste.length < RECOMMANDATIONS_MAX) { if (!memeMatiere(-1) && (c.rang === 1 || c.rang < liste[pire].rang)) entrer(c); }
    else if (c.rang < liste[pire].rang && !memeMatiere(pire)) entrer(c, pire);
  }

  // 4. Fiches de suivi : une par apparition, avec les jours affichés.
  for (const e of liste.filter((x) => !x.faiteLe)) {
    let f = ouverte(e.cible);
    if (!f) { f = { cible: e.cible, lecon: e.lecon, signal: parCible.get(e.cible)?.signal ?? derniere(e)?.signal ?? '', depuis: iso, jours: [], issue: null, fin: null }; suivi.push(f); }
    if (!f.jours.includes(jour)) { f.jours.push(jour); affichees.push(e.cible); }
  }

  // 5. Historique : RECO_HISTORIQUE_JOURS jours ; une fiche « expirée » reste tant que sa cible reste candidate (elle bloque).
  const gardee = (f) => f.issue === null || (f.issue === 'expiree' && existent.has(f.cible)) || ecartDeJours(f.fin, jour) <= RECO_HISTORIQUE_JOURS;
  const apres = { ...base, jour, liste, suivi: suivi.filter(gardee) };
  return [JSON.stringify(apres) === JSON.stringify(avant) ? avant : apres, { affichees, faites, disparues }];
}

// Ce que l'accueil reçoit : la vue de l'Élève de chaque entrée, avec « Nouveau » et le ✓ (aucune raison cachée).
export const vueJournal = (liste) => liste.map((e) => ({ ...vueEleve([e])[0], nouveau: e.nouveau === true, faite: Boolean(e.faiteLe) }));
