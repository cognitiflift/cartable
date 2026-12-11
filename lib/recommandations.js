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

import { RECO_CONTROLE_JOURS, RECO_MARGE_URGENTE, OBJECTIFS_PAR_SEANCE, SEANCES_SANS_OBJECTIFS, RAPPEL_VISE_AU_CONTROLE, RECOMMANDATIONS_MAX, INTERRO_SANS_DATE_JOURS } from './veille.js';
import { jourValide, joursAvant, minuitDu, JOUR_MS } from './jour.js';
import { estLeconScolaire } from './objectifs.js';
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
    libelle: `Prépare ton contrôle de ${matiereDe(l)}`, raison: { source: 'controle', dicible: true, texte: `C’est pour ${quand(jours, l.dateControle)}` } }];
}

const besoinsDeLacune = (suggestions, lecons, maintenant) => suggestionsAvecIssue(suggestions, lecons, maintenant)
  .filter((s) => !s.issue).flatMap((s) => {
    const l = lecons.find((x) => x.id === s.lecon);
    return l ? [{ source: 'lacune', cible: `lecon:${l.id}`, lecon: l, rang: 2, libelle: `${majuscule(s.notion)} : on le revoit ensemble ?`, raison: { source: 'lacune', dicible: false, texte: `Lacune : ${s.notion}` } }] : [];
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
  ? [{ source: 'scolaire', cible: `lecon:${l.id}`, lecon: l, rang: 3, libelle: `Continue ${l.titre}`, raison: { source: 'scolaire', dicible: false, texte: 'Leçon scolaire en cours' } }] : []);

// Les recommandations du jour, la meilleure d'abord : { cible, lecon, matiere, rang, action, libelle, raison, raisons }.
// `raison` : la première raison que l'Élève peut lire (ou null) ; `raisons` : toutes, pour le parent.
export function recommandations({ lecons = [], suggestions = [], soutenir = [], maintenant }) {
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
      raison: raisons.find((r) => r.dicible)?.texte ?? null, raisons, bonus, jours: meilleur.jours ?? Infinity };
  }).sort((a, b) => a.rang - b.rang || (a.rang === 1 ? a.jours - b.jours : 0) || b.bonus - a.bonus || a.jours - b.jours || a.cible.localeCompare(b.cible));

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
