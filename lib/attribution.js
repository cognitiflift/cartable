// Attribution des récompenses : ce que l'Élève gagne après un score, un Retour de quiz, une réponse en révision ou une
// Révision du jour terminée (Étoile de l'Objectif du jour, Étoile des 5 bonnes réponses, niveaux 5 et 10 franchis,
// Badges, Cartes de ligne, Saisons de carte). Les règles pures sont dans lib/badges.js, lib/cartes.js, lib/saisons.js,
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
import { totauxRecompenses, etoileObjectifARecevoir, totalCinqBonnesARecevoir } from './recompenses.js';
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

  // Un événement daté de l'Élève, ajouté à la lecture une fois écrit. Une écriture qui échoue est journalisée sans faire
  // échouer la requête ; `strict` la laisse échouer.
  async function noter(lecture, evenement, { strict = false } = {}) {
    try {
      await store.enregistrerEvenement(lecture.slug, evenement);
      lecture.evenements = [...lecture.evenements, evenement];
    } catch (e) {
      if (strict) throw e;
      console.error(`Événement de ${lecture.slug} : ${e.message}`);
    }
  }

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
  // `objectif-atteint` (une Étoile par jour) et renvoie true. Avant le recalcul des Badges, pour que l'Étoile compte dans
  // ⭐ Collection d'Étoiles.
  async function noterObjectifDuJour(lecture) {
    const { lecons, evenements, objectif, maintenant } = lecture;
    if (!etoileObjectifARecevoir(evenements, maintenant)) return false;
    if (!objectifDuJour(activiteParJour(lecons, { evenements, objectif }), maintenant, objectif).atteint) return false;
    await noter(lecture, { type: 'objectif-atteint', date: new Date(maintenant).toISOString() });
    return true;
  }

  // Les nouveaux Paliers, nommés pour leur annonce (lib/retour.js), et les cartes de ligne et Saisons gagnées.
  async function annoncerBadges(lecture) {
    const { nouveaux, nouvellesLignes, nouvellesSaisons, calcul } = await recalculerBadges(lecture);
    return {
      nouveauxBadges: nouveaux.map(({ id, palier, jour }) => ({ id, nom: calcul.find((b) => b.id === id).nom, palier, jour })),
      nouvellesCartesLigne: nouvellesLignes,
      nouvellesSaisons,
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
    const lecture = { slug, evenements: await store.lireEvenements(slug) };
    for (const niveau of niveauxFranchis(niveauAvant, lecon.niveauLecon, lecture.evenements, lecon.id)) {
      await noter(lecture, { type: 'niveau-atteint', date: new Date(maintenant).toISOString(), lecon: lecon.id, niveau });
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
      const { nouveauxBadges, nouvellesCartesLigne, nouvellesSaisons } = await annoncerBadges(lecture);
      return { ...nonVide('nouveauxBadges', nouveauxBadges), ...nonVide('nouvellesCartesLigne', nouvellesCartesLigne), ...nonVide('nouvellesSaisons', nouvellesSaisons), ...(objectifAtteint && { objectifDuJour: true }) };
    }),

    // Réponse en révision (Révision du jour ou de Leçon) : une Étoile toutes les 5 bonnes réponses (`cinq-bonnes`), et
    // l'Étoile de l'Objectif du jour s'il vient d'être atteint. null sans nouveauté, sinon
    // { etoileBonnes?, objectifDuJour?, paliers?, annonce?, nouvellesCartesLigne?, nouvellesSaisons? }.
    apresReponseDeRevision: (slug, juste, maintenant) => unAUn(slug, async () => {
      const lecture = await lire(slug, maintenant);
      let etoileBonnes = false;
      if (juste === true) {
        const total = totalCinqBonnesARecevoir(lecture.lecons, lecture.evenements);
        if (total !== null) {
          await noter(lecture, { type: 'cinq-bonnes', date: new Date(maintenant).toISOString(), total });
          etoileBonnes = true;
        }
      }
      const objectifAtteint = await noterObjectifDuJour(lecture);
      if (!etoileBonnes && !objectifAtteint) return null;
      const { nouveauxBadges, nouvellesCartesLigne, nouvellesSaisons } = await annoncerBadges(lecture);
      const paliers = nouveauxBadges.map(({ id, palier, jour }) => ({ id, palier, jour }));
      const annonce = phraseBadges(nouveauxBadges);
      return { ...(etoileBonnes && { etoileBonnes }), ...(objectifAtteint && { objectifDuJour: true }), ...nonVide('paliers', paliers), ...(annonce && { annonce }), ...nonVide('nouvellesCartesLigne', nouvellesCartesLigne), ...nonVide('nouvellesSaisons', nouvellesSaisons) };
    }),

    // Révision du jour menée jusqu'au bout (#94) : il faut au moins une réponse de Révision du jour dans la journée (400
    // sinon). Enregistre l'événement daté ; `nbQuestions` : nombre de Questions de la série servie, que seul l'écran
    // connaît (« Série pleine », #221). Renvoie { recompenses: { etoile, paliers, objectifDuJour?, annonce?,
    // nouvellesCartesLigne?, nouvellesSaisons? }, etoilesRevisionDuJour }.
    revisionTerminee: (slug, nbQuestions, maintenant) => unAUn(slug, async () => {
      const lecture = await lire(slug, maintenant);
      const aujourdhui = jourLocal(maintenant);
      if (!lecture.lecons.some((l) => reponsesDeRevision(l).some((r) => jourDe(r.date) === aujourdhui))) throw new HttpError(400, "Aucune Révision du jour répondue aujourd'hui");
      const etoile = etoileDuJour(lecture.evenements, maintenant);
      const evenement = { type: 'revision-terminee', date: new Date(maintenant).toISOString(), ...(Number.isInteger(nbQuestions) && nbQuestions > 0 && { questions: nbQuestions }) };
      await noter(lecture, evenement, { strict: true });
      const objectifAtteint = await noterObjectifDuJour(lecture); // son Étoile s'ajoute à celle de la Révision (#243)
      const { nouveauxBadges, nouvellesCartesLigne, nouvellesSaisons } = await annoncerBadges(lecture);
      const paliers = nouveauxBadges.map(({ id, palier, jour }) => ({ id, palier, jour }));
      const annonce = phraseBadges(nouveauxBadges); // même phrase que le Retour de quiz (#98)
      return {
        recompenses: { etoile, paliers, ...(objectifAtteint && { objectifDuJour: true }), ...(annonce && { annonce }), ...nonVide('nouvellesCartesLigne', nouvellesCartesLigne), ...nonVide('nouvellesSaisons', nouvellesSaisons) },
        etoilesRevisionDuJour: joursDeRevisionTerminee(lecture.lecons, lecture.evenements, maintenant).length,
      };
    }),

    // Mes badges : Badges, cartes et Saisons recalculés et fusionnés à `maintenant`, sans annonce.
    // Renvoie { fichier, calcul, cartes, totaux, lecons, evenements, objectif }.
    etat: (slug, maintenant) => unAUn(slug, async () => {
      const { fichier, calcul, cartes, totaux, lecons, evenements, objectif } = await recalculerBadges(await lire(slug, maintenant));
      return { fichier, calcul, cartes, totaux, lecons, evenements, objectif };
    }),
  };
}
