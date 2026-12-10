// Attribution des récompenses : ce que l'Élève gagne après un score, un Retour de quiz, une réponse en révision, une
// Révision du jour terminée ou un paquet de Temps actif (Étoile de l'Objectif du jour, Étoile des 10 bonnes réponses,
// niveaux 5 et 10 franchis, Badges, Cartes de ligne, Saisons de carte). Les règles pures sont dans lib/badges.js, lib/cartes.js, lib/saisons.js,
// lib/recompenses.js et lib/rythme.js ; ce module tient l'ordre de leurs étapes et les écritures qu'elles déclenchent.
// L'état d'une Leçon (action du Retour, Défi, Leçon terminée, Étoiles et Fusées de la Leçon) n'en fait pas partie.
//
// `creerAttribution({ store, composerCartes })` : `composerCartes(slug)` est appelé quand une carte attend d'être
// composée (en arrière-plan : la réponse ne l'attend pas). Une seule attribution à la fois par Élève : deux réponses
// simultanées ne gagnent jamais deux fois la même Étoile. Chaque attribution lit l'historique de l'Élève une fois ; les
// événements qu'elle note y sont ajoutés, pour que le recalcul des Badges qui suit les compte.
import { HttpError } from './http-error.js';
import { calculerBadges, fusionnerBadges, niveauxFranchis } from './badges.js';
import { fusionnerCartes, prochaineAComposer } from './cartes.js';
import { fusionnerSaisons } from './saisons.js';
import { totauxRecompenses, etoileObjectifARecevoir, objectifAAnnoncer, totalBonnesARecevoir, sousLePlafondDeRevision } from './recompenses.js';
import { activiteParJour, objectifDuJour, reponsesDeRevision } from './rythme.js';
import { joursDeRevisionTerminee, etoileDuJour } from './revision-du-jour.js';
import { regleObjectif } from './temps-actif.js';
import { phraseBadges } from './retour.js';
import { jourLocal, jourDe } from './jour.js';

const nonVide = (cle, liste) => (liste.length ? { [cle]: liste } : {});

export function creerAttribution({ store, composerCartes = () => {} }) {
  // File par Élève : chaque attribution attend la fin de la précédente, qu'elle ait réussi ou échoué.
  const files = new Map();
  function unAUn(slug, operation) {
    const suite = (files.get(slug) ?? Promise.resolve()).catch(() => {}).then(operation);
    files.set(slug, suite);
    suite.finally(() => { if (files.get(slug) === suite) files.delete(slug); }).catch(() => {});
    return suite;
  }

  // L'historique de l'Élève à `maintenant`, lu une fois par attribution.
  async function lire(slug, maintenant) {
    const [lecons, evenements, eleve] = await Promise.all([store.leconsLues(slug, { maintenant }), store.lireEvenements(slug), store.lireEleve(slug)]);
    return { slug, maintenant, lecons, evenements, objectif: regleObjectif(eleve) };
  }

  // Un événement daté de l'Élève. Renvoie true s'il est écrit ; une écriture qui échoue est journalisée sans faire
  // échouer la requête (false), sauf avec `strict`.
  async function ecrire(slug, evenement, { strict = false } = {}) {
    try {
      await store.enregistrerEvenement(slug, evenement);
      return true;
    } catch (e) {
      if (strict) throw e;
      console.error(`Événement de ${slug} : ${e.message}`);
      return false;
    }
  }

  // Comme `ecrire`, et l'événement écrit est ajouté à la lecture, pour que le recalcul des Badges qui suit le compte.
  async function noter(lecture, evenement, options) {
    const ecrit = await ecrire(lecture.slug, evenement, options);
    if (ecrit) lecture.evenements = [...lecture.evenements, evenement];
    return ecrit;
  }

  const dateDe = (maintenant) => new Date(maintenant).toISOString();

  // Badges (#95) : recalculés depuis tout l'historique de l'Élève, puis fusionnés avec son fichier de Badges, sans
  // jamais en retirer. `nouveaux` : Paliers gagnés par ce recalcul (aucun au premier calcul, qui attribue d'office
  // l'historique) ; `nouvellesLignes` : Leçons dont la carte de ligne vient d'être enregistrée (#197).
  async function recalculerBadges({ slug, maintenant, lecons, evenements, objectif }) {
    const cartesAvant = await store.lireCartes(slug);
    const calcul = calculerBadges({ lecons, evenements, maintenant, cartes: cartesAvant, objectif }); // cartes : pour 🚉 Terminus (#220)
    const { fichier, nouveaux } = await store.modifierBadges(slug, (avant) => {
      const fusion = fusionnerBadges(avant, calcul, maintenant);
      return [fusion.fichier, fusion];
    });
    // Cartes de ligne (#183) : au même endroit, une Leçon devenue Acquise enregistre sa carte « à composer ».
    let nouvellesLignes = [];
    let nouvellesSaisons = [];
    const cartes = await store.modifierCartes(slug, (avant) => {
      const fusion = fusionnerCartes(avant, { lecons, badges: fichier, maintenant });
      nouvellesLignes = fusion.nouvelles;
      // Saisons de carte (#306) : au même endroit, une Leçon qui tient dans le temps fait grandir sa carte.
      const saisons = fusionnerSaisons(fusion.fichier, { lecons, maintenant });
      nouvellesSaisons = saisons.nouvelles;
      return [saisons.fichier, saisons.fichier];
    });
    if (prochaineAComposer(cartes)) composerCartes(slug);
    return { nouveaux, nouvellesLignes, nouvellesSaisons, fichier, calcul, cartes, totaux: totauxRecompenses({ lecons, evenements, maintenant }), lecons, evenements, objectif };
  }

  // Si l'Objectif du jour est atteint et que son Étoile n'est pas encore notée aujourd'hui, note l'événement
  // `objectif-atteint` (une Étoile par jour) et renvoie true s'il est écrit. Avant le recalcul des Badges, pour que l'Étoile compte dans
  // ⭐ Collection d'Étoiles.
  // L'Étoile déjà notée par le Temps actif (`aAnnoncer`) et pas encore annoncée est annoncée ici, une fois
  // (événement `objectif-annonce`) : renvoie alors true aussi.
  async function noterObjectifDuJour(lecture) {
    const { lecons, evenements, objectif, maintenant } = lecture;
    if (!etoileObjectifARecevoir(evenements, maintenant)) {
      if (!objectifAAnnoncer(evenements, maintenant)) return false;
      return noter(lecture, { type: 'objectif-annonce', date: dateDe(maintenant) });
    }
    if (!objectifDuJour(activiteParJour(lecons, { evenements, objectif }), maintenant, objectif).atteint) return false;
    return noter(lecture, { type: 'objectif-atteint', date: dateDe(maintenant) });
  }

  // Les nouveaux Paliers, nommés pour le Retour de quiz (`nouveauxBadges`) ou sans nom avec leur phrase préparée pour
  // les révisions (`paliers`, `annonce`, lib/retour.js), et les cartes de ligne et Saisons gagnées.
  async function annoncerBadges(lecture) {
    const { nouveaux, nouvellesLignes, nouvellesSaisons, calcul } = await recalculerBadges(lecture);
    const nouveauxBadges = nouveaux.map(({ id, palier, jour }) => ({ id, nom: calcul.find((b) => b.id === id).nom, palier, jour }));
    return {
      nouveauxBadges,
      paliers: nouveaux.map(({ id, palier, jour }) => ({ id, palier, jour })),
      annonce: phraseBadges(nouveauxBadges),
      cartes: { ...nonVide('nouvellesCartesLigne', nouvellesLignes), ...nonVide('nouvellesSaisons', nouvellesSaisons) },
    };
  }

  // Livraison des cartes (#183) : le premier calcul écarte les Leçons déjà Acquises, il doit donc précéder le score qui
  // peut en faire une ; sans effet une fois la livraison fixée. Les Badges ne sont ni écrits ni annoncés ici.
  async function fixerLivraison(slug, maintenant) {
    if ((await store.lireCartes(slug))?.livraison) return;
    const [{ lecons, evenements, objectif }, avantBadges] = await Promise.all([lire(slug, maintenant), store.lireBadges(slug)]);
    const { fichier: badges } = fusionnerBadges(avantBadges, calculerBadges({ lecons, evenements, maintenant, objectif }), maintenant);
    await store.modifierCartes(slug, (avant) => [avant?.livraison ? avant : fusionnerCartes(avant, { lecons, badges, maintenant }).fichier, null]);
  }

  // Niveaux 5 et 10 (#220) : une Leçon libre qui franchit l'un d'eux note un événement `niveau-atteint`, une seule fois
  // par Leçon et par niveau (les Objectifs ne sont pas datés : sans cet événement, rien ne dirait quand).
  async function noterNiveauxFranchis(slug, lecon, niveauAvant, maintenant) {
    if (lecon.mode !== 'libre') return;
    for (const niveau of niveauxFranchis(niveauAvant, lecon.niveauLecon, await store.lireEvenements(slug), lecon.id)) {
      await ecrire(slug, { type: 'niveau-atteint', date: dateDe(maintenant), lecon: lecon.id, niveau });
    }
  }

  return {
    // Score d'un quiz : la livraison des cartes est fixée avant (une Acquisition de ce quiz donne sa carte), les niveaux
    // franchis sont notés après. Renvoie la Leçon lue après le score.
    enregistrerScore: (slug, id, corps, maintenant) => unAUn(slug, async () => {
      await fixerLivraison(slug, maintenant);
      const niveauAvant = (await store.lireLecon(slug, id, { maintenant })).niveauLecon;
      const lecon = await store.enregistrerScore(slug, id, corps, { maintenant });
      await noterNiveauxFranchis(slug, lecon, niveauAvant, maintenant);
      return lecon;
    }),

    // Retour de quiz (fin d'une Page de leçon) : ce que le Retour annonce, champs vides omis :
    // { nouveauxBadges?, nouvellesCartesLigne?, nouvellesSaisons?, objectifDuJour? }.
    apresQuiz: (slug, maintenant) => unAUn(slug, async () => {
      const lecture = await lire(slug, maintenant);
      const objectifAtteint = await noterObjectifDuJour(lecture); // annoncé dans ce Retour seulement (#243)
      const { nouveauxBadges, cartes } = await annoncerBadges(lecture);
      return { ...nonVide('nouveauxBadges', nouveauxBadges), ...cartes, ...(objectifAtteint && { objectifDuJour: true }) };
    }),

    // Réponse en révision (Révision du jour ou Révision de la Leçon) : une Étoile toutes les 10 bonnes réponses du jour
    // (`bonnes-reponses`, sous le plafond des Étoiles de révision du jour, lib/recompenses.js), et
    // l'Étoile de l'Objectif du jour s'il vient d'être atteint. null sans nouveauté, sinon
    // { etoileBonnes?, objectifDuJour?, paliers?, annonce?, nouvellesCartesLigne?, nouvellesSaisons? }.
    apresReponseDeRevision: (slug, juste, maintenant) => unAUn(slug, async () => {
      const lecture = await lire(slug, maintenant);
      let etoileBonnes = false;
      if (juste === true) {
        const total = totalBonnesARecevoir(lecture.lecons, lecture.evenements, maintenant);
        if (total !== null) {
          etoileBonnes = await noter(lecture, { type: 'bonnes-reponses', date: dateDe(maintenant), total });
        }
      }
      const objectifAtteint = await noterObjectifDuJour(lecture);
      if (!etoileBonnes && !objectifAtteint) return null;
      const { paliers, annonce, cartes } = await annoncerBadges(lecture);
      return { ...(etoileBonnes && { etoileBonnes }), ...(objectifAtteint && { objectifDuJour: true }), ...nonVide('paliers', paliers), ...(annonce && { annonce }), ...cartes };
    }),

    // Temps actif reçu de l'écran : en minutes, l'Objectif du jour peut être atteint en lisant une page, sans réponse
    // ni quiz qui suive (l'Élève s'arrête souvent juste là). Son Étoile est notée tout de suite, avec une annonce en
    // attente (`aAnnoncer`) que la prochaine fin de page, réponse en révision ou fin de série fait (voir
    // noterObjectifDuJour). En activité, rien : seuls une réponse ou un quiz l'atteignent, et ils s'en chargent. Ni
    // Leçon lue (ce test revient à chaque paquet, une fois par minute), ni Badges recalculés : leurs nouveaux Paliers
    // restent à annoncer par le recalcul suivant. null sans nouveauté, sinon { objectifDuJour: true }.
    apresTempsActif: (slug, maintenant) => unAUn(slug, async () => {
      const [evenements, eleve] = await Promise.all([store.lireEvenements(slug), store.lireEleve(slug)]);
      const objectif = regleObjectif(eleve);
      if (objectif.mode !== 'minutes' || !etoileObjectifARecevoir(evenements, maintenant)) return null;
      if (!objectifDuJour(activiteParJour([], { evenements, objectif }), maintenant, objectif).atteint) return null;
      return (await ecrire(slug, { type: 'objectif-atteint', date: dateDe(maintenant), aAnnoncer: true })) ? { objectifDuJour: true } : null;
    }),

    // Révision du jour menée jusqu'au bout (#94) : il faut au moins une réponse de Révision du jour dans la journée (400
    // sinon). Enregistre l'événement daté ; `nbQuestions` : nombre de Questions de la série servie, que seul l'écran
    // connaît (« Série pleine », #221). Renvoie { recompenses: { etoile, plafondRevision?, paliers, objectifDuJour?, annonce?,
    // nouvellesCartesLigne?, nouvellesSaisons? }, etoilesRevisionDuJour }.
    revisionDuJourTerminee: (slug, nbQuestions, maintenant) => unAUn(slug, async () => {
      const lecture = await lire(slug, maintenant);
      const aujourdhui = jourLocal(maintenant);
      if (!lecture.lecons.some((l) => reponsesDeRevision(l).some((r) => jourDe(r.date) === aujourdhui))) throw new HttpError(400, "Aucune Révision du jour répondue aujourd'hui");
      // Première série du jour : son Étoile, sauf si les bonnes réponses du jour ont déjà rempli le plafond des Étoiles de
      // révision (`plafondRevision`, dit à l'Élève) ; la série est alors notée `etoile: false`.
      const premiere = etoileDuJour(lecture.evenements, maintenant);
      const etoile = premiere && sousLePlafondDeRevision(lecture.evenements, maintenant);
      const evenement = {
        type: 'revision-terminee', date: dateDe(maintenant), ...(Number.isInteger(nbQuestions) && nbQuestions > 0 && { questions: nbQuestions }), ...(!etoile && { etoile: false }),
      };
      await noter(lecture, evenement, { strict: true });
      const objectifAtteint = await noterObjectifDuJour(lecture); // son Étoile s'ajoute à celle de la Révision (#243)
      const { paliers, annonce, cartes } = await annoncerBadges(lecture); // même phrase que le Retour de quiz (#98)
      return {
        recompenses: { etoile, ...(premiere && !etoile && { plafondRevision: true }), paliers, ...(objectifAtteint && { objectifDuJour: true }), ...(annonce && { annonce }), ...cartes },
        etoilesRevisionDuJour: joursDeRevisionTerminee(lecture.lecons, lecture.evenements, maintenant).length,
      };
    }),

    // Mes badges : Badges, cartes et Saisons recalculés et fusionnés à `maintenant`, sans annonce. Renvoie
    // { fichier, calcul, cartes, totaux, lecons, evenements, objectif } (et les nouveautés, que l'écran n'annonce pas).
    mesBadges: (slug, maintenant) => unAUn(slug, async () => recalculerBadges(await lire(slug, maintenant))),
  };
}
