// Kit v1 — rendu d'une question de quiz (DOM seulement), partagé par le quiz de la Page de leçon (quiz.js) et par
// les Révisions du jour de l'appli (#66) : la même question s'affiche et se corrige de la même façon partout.
// L'Élève répond (selon le format de la question, voir rendus/ ; un QCM se change jusqu'à la Confiance), dit s'il est
// sûr (Confiance), puis voit la correction et l'explication ; « Je ne sais pas » est corrigé tout de suite, sans Confiance. Ce fichier ne contient que ce qui
// est commun à tous les formats ; ce qui est propre à chacun est dans rendus/<type>.js (registre : rendus/index.js).
import { corriger, estPartiel, typeDe, libelleRevoir, JE_NE_SAIS_PAS, TYPES, RAISONS_SIGNALEMENT, MESSAGE_SIGNALEMENT, INVITATION_A_DEVINER } from './quiz-logique.js';
import { el } from './dom.js';
import { descriptionFigure, revoirFigure } from './figure.js';
import { RENDUS } from './rendus/index.js';
import { boutonLecture } from './lecture.js';
import { texteDeQuestion } from './lecture-logique.js';

export { el };

// Message de correction : juste, juste en partie (crédit partiel, spec #48) ou faux.
const messageCorrection = (correction) => {
  const { juste, bonne } = correction;
  if (juste) return '✅ Bravo !';
  if (estPartiel(correction)) return `🟡 Juste en partie. La bonne réponse : ${bonne}`;
  return `❌ La bonne réponse : ${bonne}`;
};

// Question `q` (validée par lireQuiz : type, enonce, champs du type, explication, bonus?, image?) dans un fieldset. Son
// image (US25) s'affiche sous l'énoncé ; une image qui ne se charge pas est retirée, la question reste. `legende` :
// ce qui précède l'énoncé (numéro, « 🚀 Bonus · »…). `quandCorrigee({ choisie, sur })` est appelé une fois, à la
// correction : `choisie` = réponse de l'Élève propre au type (index de la réponse avant mélange pour un QCM), ou
// JE_NE_SAIS_PAS ; `sur` = Confiance (absente après « Je ne sais pas »). `lecture` : bouton « 🔊 » qui lit la question
// (lecture à voix haute du Profil, #76), puis aussi sa correction une fois corrigée. `figure` (spec #123) : la copie de
// la figure que désigne la question (figure.js), repliée sous l'énoncé derrière un bouton « 👁 Revoir… », ou montrée
// d'office avec `figureDepliee` ; elle prend la place de l'image de la question, qui ne s'affiche que sans figure.
// `signaler(raison)` (ticket #146) : promesse appelée quand l'Élève signale la question après sa correction, avec l'id
// d'une raison de RAISONS_SIGNALEMENT ; sans elle, pas de bouton « Signaler ».
// `inviterADeviner` (ticket #153) : quiz de page hors Pré-test, une invitation à deviner avant les réponses et « Je ne
// sais pas » en bouton secondaire ; sans lui (Révisions du jour, Pré-test), présentation d'avant.
// `messageRetour` (texte, ticket #295) : question du Point, un diagnostic et non un exercice : la correction se montre
// comme pour toute question (bonne réponse, explication), mais ce texte fixe remplace le message « Bravo » / « Raté ».
export function rendreQuestion(q, { legende = '', quandCorrigee = () => {}, lecture = false, figure = null, figureDepliee = false, signaler = null, inviterADeviner = false, messageRetour = null } = {}) {
  let correction = null;
  const zoneSignaler = signaler ? el('div', { className: 'kit-signaler', hidden: true }) : null;
  const retour = el('div', { className: 'kit-quiz-retour', hidden: true });
  // Confiance : après la réponse et avant la correction, l'Élève dit s'il est sûr ou pas.
  const demande = el('div', { className: 'kit-quiz-confiance', hidden: true }, el('span', {}, 'Tu es sûr ?'));
  // Format où l'Élève dit lui-même s'il avait la réponse (« réfléchis puis dévoile ») : ni Confiance ni « Je ne sais pas ».
  const souvenirDeclare = TYPES[typeDe(q)]?.souvenirDeclare === true;
  let reponse = null;
  let corrigee = false;
  // Le format donne la réponse quand l'Élève a fini. Un format qui a annulerChoix (QCM) la laisse modifiable jusqu'à
  // la Confiance : chaque nouveau choix remplace le précédent. Les autres sont figés dès la réponse donnée.
  const modifiable = () => typeof rendu.annulerChoix === 'function';
  const rendu = (RENDUS[typeDe(q)] ?? RENDUS.qcm)(q, {
    figure,
    quandPrete: (r) => {
      if (corrigee) return;
      reponse = r;
      if (souvenirDeclare) return corrigerQuestion();
      if (!modifiable()) {
        rendu.figer();
        neSaisPas.disabled = true;
      }
      demande.hidden = false;
    },
  });
  // Une seule correction : tout est figé.
  const corrigerQuestion = (sur) => {
    if (corrigee) return;
    corrigee = true;
    rendu.figer();
    neSaisPas.disabled = true;
    demande.remove();
    correction = corriger(q, reponse);
    retour.hidden = false;
    rendu.montrerCorrection(correction);
    if (correction.jeNeSaisPas) neSaisPas.classList.add('kit-fausse');
    const partiel = estPartiel(correction);
    // Un Retour neutre (question du Point) ne colore pas le verdict : la correction reste sur les réponses.
    if (!messageRetour) retour.classList.add(correction.juste ? 'kit-juste' : partiel ? 'kit-partiel' : 'kit-faux');
    // `append` écrit « null » pour un null : on n'ajoute que ce qui existe.
    retour.append(
      el('strong', {}, messageRetour ?? messageCorrection(correction)),
      ...(correction.raison ? [el('p', { className: 'kit-quiz-raison' }, correction.raison)] : []),
      ...(correction.explication ? [el('p', {}, correction.explication)] : []),
    );
    if (zoneSignaler) {
      zoneSignaler.hidden = false;
      zoneSignaler.append(boutonSignaler(signaler));
    }
    quandCorrigee({ choisie: reponse, ...(typeof sur === 'boolean' && { sur }) });
  };
  for (const [libelle, sur] of [['👍 Sûr', true], ['🤔 Pas sûr', false]]) {
    const bouton = el('button', { type: 'button', className: 'kit-quiz-sur' }, libelle);
    bouton.addEventListener('click', () => corrigerQuestion(sur), { once: true });
    demande.append(bouton);
  }
  // « Je ne sais pas » : plutôt que deviner, l'Élève le dit ; la question compte comme fausse (voir messageScore).
  const neSaisPas = el('button', { type: 'button', className: `kit-quiz-reponse kit-quiz-je-ne-sais-pas${inviterADeviner ? ' kit-secondaire' : ''}` }, '🤷 Je ne sais pas');
  // Il reste possible tant que la réponse est modifiable : il remplace alors le choix en cours.
  neSaisPas.addEventListener('click', () => {
    if (corrigee) return;
    if (modifiable()) rendu.annulerChoix();
    reponse = JE_NE_SAIS_PAS;
    neSaisPas.classList.add('kit-choisie');
    corrigerQuestion();
  });
  if (!souvenirDeclare) rendu.zone.append(neSaisPas);
  const integree = figure && rendu.figureIntegree;
  const revoir = figure && !integree && revoirFigure(figure, { libelle: libelleRevoir(descriptionFigure(figure)), deplie: figureDepliee });
  const image = !revoir && !integree && q.image && el('img', { className: 'kit-quiz-image', src: q.image.src, alt: q.image.alt });
  if (image) image.addEventListener('error', () => image.remove(), { once: true });
  return el('fieldset', { className: `kit-quiz-question kit-quiz-${typeDe(q)}${q.bonus ? ' kit-bonus' : ''}` },
    el('legend', {}, legende, q.enonce),
    lecture ? boutonLecture(() => texteDeQuestion(q, correction), { titre: 'Lire la question à voix haute' }) : null,
    revoir || image || null,
    inviterADeviner && !souvenirDeclare ? el('p', { className: 'kit-quiz-invitation' }, INVITATION_A_DEVINER) : null,
    rendu.zone,
    demande,
    retour,
    zoneSignaler);
}

// « Signaler » : un bouton discret qui déplie les raisons fermées ; le choix d'une raison l'envoie, puis un message
// bref et bienveillant remplace les boutons. Si l'envoi échoue, les raisons restent pour réessayer.
function boutonSignaler(signaler) {
  const raisons = el('div', { className: 'kit-signaler-raisons', role: 'group', ariaLabel: 'Pourquoi signaler cette question ?', hidden: true });
  const message = el('p', { className: 'kit-signaler-message', role: 'status' });
  const bouton = el('button', { type: 'button', className: 'kit-signaler-bouton', ariaExpanded: 'false' }, 'Signaler');
  bouton.addEventListener('click', () => {
    raisons.hidden = !raisons.hidden;
    bouton.setAttribute('aria-expanded', String(!raisons.hidden));
  });
  for (const { id, libelle } of RAISONS_SIGNALEMENT) {
    const choix = el('button', { type: 'button', className: 'kit-signaler-raison' }, libelle);
    choix.addEventListener('click', async () => {
      raisons.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      try {
        await signaler(id);
        bouton.hidden = true;
        raisons.hidden = true;
        message.textContent = MESSAGE_SIGNALEMENT;
      } catch {
        raisons.querySelectorAll('button').forEach((b) => { b.disabled = false; });
        message.textContent = 'Je n’ai pas pu envoyer ton signalement. Réessaie.';
      }
    });
    raisons.append(choix);
  }
  return el('div', {}, bouton, raisons, message);
}
