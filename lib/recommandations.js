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

import { RECO_CONTROLE_JOURS, RECO_MARGE_URGENTE, OBJECTIFS_PAR_SEANCE, SEANCES_SANS_OBJECTIFS, RAPPEL_VISE_AU_CONTROLE, RECOMMANDATIONS_MAX, RECO_LASSITUDE_JOURS, RECO_EXPIRATION_JOURS, RECO_HISTORIQUE_JOURS, INTERRO_SANS_DATE_JOURS } from './veille.js';
import { jourValide, joursAvant, minuitDu, jourLocal, dateValide, JOUR_MS } from './jour.js';
import { estLeconScolaire, estPretest, estScoreDuPoint, QUIZ_REUSSI } from './objectifs.js';
import { estActive } from './banque.js';
import { etatMemoire, probabiliteDeRappel } from './memoire.js';
import { matiereDe } from './point-semaine.js';
import { suggestionsAvecIssue } from './suggestions.js';

const SOURCES = ['controle', 'interro', 'lacune', 'scolaire']; // à rang égal, le besoin qui nomme la recommandation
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

function besoinsDeControle(l, maintenant) {
  if (!jourValide(l.dateControle)) return [];
  const jours = joursAvant(l.dateControle, maintenant);
  if (jours < 0 || jours > RECO_CONTROLE_JOURS) return [];
  const marge = jours - seancesNecessaires(l);
  return [{ source: 'controle', cible: `lecon:${l.id}`, lecon: l, rang: marge <= RECO_MARGE_URGENTE ? 1 : 2, jours,
    libelle: `Prépare ton contrôle de ${matiereDe(l)}`, raison: { source: 'controle', signal: `controle:${l.dateControle}`, dicible: true, texte: `C’est pour ${quand(jours, l.dateControle)}` } }];
}

const besoinsDeLacune = (suggestions, lecons, maintenant) => suggestionsAvecIssue(suggestions, lecons, maintenant)
  .filter((s) => !s.issue).flatMap((s) => {
    const l = lecons.find((x) => x.id === s.lecon);
    return l ? [{ source: 'lacune', cible: `lecon:${l.id}`, lecon: l, rang: 2, libelle: `${majuscule(s.notion)} : on le revoit ensemble ?`, raison: { source: 'lacune', signal: `lacune:${s.notion}`, dicible: false, texte: `Lacune : ${s.notion}` } }] : [];
  });

// Interro décrite (#345) sans date de contrôle : « tu connais la date ? », faite quand la date est posée (alors c'est un
// contrôle). Au bout de INTERRO_SANS_DATE_JOURS jours sans date, la Leçon redevient une Leçon scolaire ordinaire.
const interroSansDate = (l, maintenant) => Boolean(l.interro) && !jourValide(l.dateControle)
  && maintenant - Date.parse(l.creee) < INTERRO_SANS_DATE_JOURS * JOUR_MS;
const nomDeLInterro = (l) => (l.titre && l.titre !== l.sujet ? l.titre : l.interro.mots);
const besoinsDInterro = (l, maintenant) => (interroSansDate(l, maintenant)
  ? [{ source: 'interro', cible: `lecon:${l.id}`, lecon: l, rang: 2, action: 'date', libelle: `Ton interro sur ${nomDeLInterro(l)} : tu connais la date ?`,
    raison: { source: 'interro', dicible: false, texte: 'Interro décrite sans date' } }] : []);

const besoinsScolaires = (l) => (estLeconScolaire(l) && l.objectifs?.length && resteUnObjectif(l)
  ? [{ source: 'scolaire', cible: `lecon:${l.id}`, lecon: l, rang: 3, libelle: `Continue ${l.titre}`, raison: { source: 'scolaire', signal: 'scolaire', dicible: false, texte: 'Leçon scolaire en cours' } }] : []);

// Toutes les cibles qui ont un besoin faisable, la meilleure d'abord.
function candidatesDe({ lecons, suggestions, soutenir, maintenant }) {
  const actives = lecons.filter((l) => !l.archivee);
  const controles = actives.flatMap((l) => besoinsDeControle(l, maintenant));
  const besoins = [
    ...controles,
    ...actives.flatMap((l) => besoinsDInterro(l, maintenant)),
    ...besoinsDeLacune(suggestions, actives, maintenant),
    // Le contrôle dit déjà « continue » ; une Interro décrite qui attend sa date n'est pas encore une Leçon ordinaire.
    ...actives.filter((l) => !controles.some((b) => b.lecon === l) && !interroSansDate(l, maintenant)).flatMap(besoinsScolaires),
  ].filter((b) => b.action ?? actionDe(b.lecon));

  // Convergence : une recommandation par cible ; libellé et action du besoin de meilleur rang.
  const parCible = Map.groupBy(besoins, (b) => b.cible);
  const candidates = [...parCible.values()].map((groupe) => {
    const [meilleur] = [...groupe].sort((a, b) => a.rang - b.rang || SOURCES.indexOf(a.source) - SOURCES.indexOf(b.source));
    const raisons = groupe.map((b) => b.raison);
    const matiere = matiereDe(meilleur.lecon);
    const bonus = (groupe.length - 1) + (soutenir.includes(matiere) ? 1 : 0);
    return { cible: meilleur.cible, lecon: meilleur.lecon.id, matiere, rang: meilleur.rang, action: meilleur.action ?? actionDe(meilleur.lecon), photo: meilleur.lecon.mode === 'revision' && meilleur.lecon.sansDocument === true, libelle: meilleur.libelle,
      source: meilleur.source, signal: raisons.map((r) => r.signal).sort().join('|'), raison: raisons.find((r) => r.dicible)?.texte ?? null, raisons, bonus,
      jours: meilleur.jours ?? Infinity };
  }).sort((a, b) => a.rang - b.rang || (a.rang === 1 ? a.jours - b.jours : 0) || b.bonus - a.bonus || a.jours - b.jours || a.cible.localeCompare(b.cible));

  return candidates;
}

// Les cibles qui ont un besoin faisable aujourd'hui, retenues ou non : ce qui n'y est plus a disparu (journal du jour).
export const ciblesEnBesoin = ({ lecons = [], suggestions = [], soutenir = [], maintenant }) => new Set(candidatesDe({ lecons, suggestions, soutenir, maintenant }).map((c) => c.cible));

// Les recommandations du jour, la meilleure d'abord : { cible, lecon, matiere, rang, action, libelle, raison, raisons }.
// `raison` : la première raison que l'Élève peut lire (ou null) ; `raisons` : toutes, pour le parent. `ecarter(candidate)` :
// exclut une cible avant la sélection (lassitude, expiration : journal du jour).
export function recommandations({ lecons = [], suggestions = [], soutenir = [], maintenant, ecarter = () => false }) {
  const candidates = candidatesDe({ lecons, suggestions, soutenir, maintenant }).filter((c) => !ecarter(c));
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
  return choisies.sort((a, b) => candidates.indexOf(a) - candidates.indexOf(b)).map(({ bonus, jours, ...c }) => c);
}

// Ce que l'Élève reçoit : jamais une raison de Lacune, de Bulletin ou de soutien.
export const vueEleve = (liste) => liste.map(({ cible, lecon, action, libelle, raison, photo }) => ({ cible, lecon, action, libelle, raison, ...(photo && { photo }) }));

// ── Journal du jour (#341, ADR 0008 volet 2) ─────────────────────────────────────────────────────────────────────────
// `recommandations.json` de l'Espace personnel : { jour, liste, suivi }.
// `liste` : la liste figée du jour, { cible, lecon, matiere, source, rang, action, libelle, raison, raisons, nouveau, faiteLe }.
// `suivi` : une fiche par apparition d'une cible, { cible, lecon, signal, depuis (ISO), jours (affichés), issue, fin } ; `issue` :
// null (en cours), 'faite', 'disparue' (le besoin n'existe plus) ou 'expiree'. Gardé RECO_HISTORIQUE_JOURS jours : la source de
// l'historique des 14 jours (#342). Fonctions pures : l'écriture un à un est celle de store.modifierRecommandations.
export const journalVide = () => ({ jour: null, liste: [], suivi: [] });

const ecartDeJours = (a, b) => Math.round((minuitDu(b) - minuitDu(a)) / JOUR_MS);

// Fait depuis `depuis` : un quiz de page réussi (80 % ou plus, hors Pré-test et Point) ; pour une Lacune, une Page de leçon
// terminée suffit ; pour une Révision ou un contrôle, une Question de la Révision de la Leçon répondue compte aussi.
export function estFaite(entree, depuis, lecons, evenements = []) {
  // Interro décrite sans date (#345) : faite quand la date est posée (alors c'est un contrôle, une autre recommandation).
  if (entree.source === 'interro') return jourValide(lecons.find((l) => l.id === entree.lecon)?.dateControle);
  const depuisMs = Date.parse(depuis);
  const scores = (lecons.find((l) => l.id === entree.lecon)?.scores ?? []).filter((s) => dateValide(s.date) && Date.parse(s.date) >= depuisMs && !estPretest(s) && !estScoreDuPoint(s));
  if (entree.source === 'lacune' ? scores.length > 0 : scores.some((s) => s.score >= QUIZ_REUSSI)) return true;
  return (entree.action === 'reviser' || entree.source === 'controle')
    && evenements.some((e) => e.type === 'revision' && e.lecon === entree.lecon && dateValide(e.date) && Date.parse(e.date) >= depuisMs);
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

const entreeDe = (c) => ({ cible: c.cible, lecon: c.lecon, matiere: c.matiere, source: c.source, rang: c.rang, action: c.action, libelle: c.libelle,
  raison: c.raison, raisons: c.raisons, ...(c.photo && { photo: true }), nouveau: false, faiteLe: null });
const pireNonFaite = (liste) => liste.reduce((pire, e, i) => (!e.faiteLe && (pire < 0 || e.rang >= liste[pire].rang) ? i : pire), -1);

// Met le journal à jour pour `maintenant` : `candidates` sort de recommandations() (déjà filtrée par ecarteurDuJournal),
// `lecons` (avec leurs scores) et `evenements` servent à cocher. Renvoie [journal, { affichees, faites }] : les cibles dont
// l'événement « affichée » (une fois par jour et par cible) ou « faite » est à noter.
export function majJournal(avant, candidates, { maintenant, lecons = [], evenements = [], existent = new Set(candidates.map((c) => c.cible)) }) {
  const jour = jourLocal(maintenant);
  const iso = new Date(maintenant).toISOString();
  const base = avant?.jour ? avant : { ...journalVide(), ...(avant?.ecartees && { ecartees: avant.ecartees }) }; // `ecartees` : cibles écartées par le parent (#342)
  const suivi = base.suivi.map((f) => ({ ...f, jours: [...f.jours] }));
  const ouverte = (cible) => suivi.find((f) => f.cible === cible && f.issue === null);
  const clore = (fiche, issue) => { if (fiche) Object.assign(fiche, { issue, fin: jour }); };
  const faites = [], affichees = [];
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
    else if (!existent.has(f.cible) && !liste.some((e) => e.cible === f.cible && e.faiteLe)) clore(f, 'disparue');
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
    const memeMatiere = c.rang !== 1 && liste.some((e, i) => i !== pire && !e.faiteLe && e.matiere === c.matiere);
    if (memeMatiere) continue;
    if (liste.length === 0) entrer(c);
    else if (restantes.length === 0) { if (c.rang === 1) entrer(c); }
    else if (liste.length < RECOMMANDATIONS_MAX) { if (c.rang === 1 || c.rang < liste[pire].rang) entrer(c); }
    else if (c.rang < liste[pire].rang) entrer(c, pire);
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
  return [JSON.stringify(apres) === JSON.stringify(avant) ? avant : apres, { affichees, faites }];
}

// Ce que l'accueil reçoit : la vue de l'Élève de chaque entrée, avec « Nouveau » et le ✓ (aucune raison cachée).
export const vueJournal = (liste) => liste.map((e) => ({ ...vueEleve([e])[0], nouveau: e.nouveau === true, faite: Boolean(e.faiteLe) }));
