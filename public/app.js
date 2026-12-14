import { rendreQuestion } from '/kit/v1/question.js';
import { construireFigure } from '/kit/v1/figure-logique.js';
import { arreterLecture } from '/kit/v1/lecture.js';
import { avecEmoji, nommer } from '/kit/v1/dom.js';
import { nomEtPalier, morceauxRecompensesLecon, ANNONCE_ETOILE_BONNES, ANNONCE_PLAFOND_REVISION } from '/recompenses-texte.js';
import { rangerCollection, rangDeCarte, crans, aFeuilleHolo, libelleCarteBadge, libelleADecouvrir, dosCarteBadge } from '/carte-badge-texte.js';
import { artDeBadge } from '/carte-badge-art.js';
import { esquisseCarte } from '/carte-attente-art.js';
import { saisonMontree, ajoutsDeSaison, particulesDeLumiere, urlMotifGrave, ASTRE, TEXTES_SAISONS } from '/carte-saisons.js';
import { badgeAuPalier, collectionRangee, nouvellesCartes, cartesLigneRangees, contientNouveau, cleCarte, emplacementCarte, cartesDuGain, aUnGain, ATTENTE, TEXTES_CEREMONIE } from '/nouvelles-cartes.js';
import { jouerCarillon, jouerNote, jouerAccord } from '/carillon.js';
import { etapesCoupDEnvoi, SECOUSSE, ECLAIR } from '/coup-d-envoi.js';
import { gainsDuJour } from '/gains-du-jour.js';
import { libelleRegenererBadge, notesRegenerationBadge, badgeRegenerationAbandonnee, NOTE_ABANDON_BADGE, INTRO_BADGES, reperesBadge, noteBadge, titreVersionsBadge, libelleVersionBadge, origineVersion, libellePalierApercu, libelleChoisirBadge, libelleBadgeParent } from '/carte-parent-badge-texte.js';
import { INTRO_CARTES, VIDE_CARTES, reperesCarte, noteCarte, titreVersions, libelleVersion, noteStyleVersion, OPTIONS_STYLE, libelleChoixStyle, libelleChoisir, libelleRegenerer, libelleRegenerationEnCours, libelleRegenererCarte, VERSION_EN_COMPOSITION, notesRegeneration, regenerationAbandonnee, notesSaisons } from '/carte-parent-texte.js';
import { recommandationsParent, texteRecommandationsFaites } from '/recommandations-parent-texte.js';
import { cleCategorieCarte, objectifsDeCarte, libelleCarteLigne, dosCarteLigne, calquesDeCarte, profondeursDuFond, profondeurDeLAjout } from '/carte-ligne-texte.js';
import { TEXTES_CARTE_GRANDE } from '/carte-grande-texte.js';
import { DUREE_RESPIRATION, respiration, inclinaisonGyro, versLaCible, gyroscope } from '/carte-inclinaison.js';
import { conclusionDesIndicateurs } from '/conclusion-parent.js';
import {
  sectionIdees, ECHEC_LECTURE, cartoucheProposition, colonnesPropositions, questionCadrage, carteAttente, carteErreur, texteBilan,
  confirmationFichiers, PHOTO_LECON, messageSujet, TITRE_RELECTURE, titreAttente,
} from '/nouvelle-lecon-texte.js';
import { RAISONS_SIGNALEMENT } from '/kit/v1/quiz-logique.js';
import { ErreurApi, chargerProfil, avecAttente, lireEnParallele, suivreEtape } from '/chargement.js';
import { pastilleRevisions } from '/pastille-revisions.js';
import { svgProf } from '/prof-pixel.js';
import { JOURS_CONTROLE_PROCHE } from '/controle-proche-texte.js';
import { encadreRecommandations } from '/recommandations-texte.js';
import { J_AI_FINI } from '/libelle-continuer.js';
import { annonceEpreuve, texteBilanEpreuve, introEpreuveParent, resultatsEpreuve, lignesDisciplines, dateCommune, NOTE_JOURS_EPREUVE, NOTE_ANCIENNES_EPREUVES, RETIRER_EPREUVE, REMETTRE_EPREUVE, EPREUVE_RETIREE, AUCUNE_EPREUVE } from '/epreuve-texte.js';
import { libelleObjectif, libelleReparation, REGLAGE_OBJECTIF, MINUTES_PROPOSEES, MINUTES_DEFAUT, ANNONCE_OBJECTIF } from '/objectif-texte.js';
import { suiviTempsActif } from '/temps-actif-ecran.js';
import { ecranPoint, encartPoint, TITRE_SERIE_POINT, TEXTE_RETOUR_POINT, TEXTE_FIN_SERIE_POINT, texteCreneau, creneauxLus, dansLOrdre } from '/point-semaine-ecran.js';
import { emploiDuTempsParent } from '/emploi-du-temps-ecran.js';
import { ecranProgramme, lienProgramme, programmeParent } from '/programme-ecran.js';
import { TEXTES_PROGRAMME, sujetPoint } from '/programme-texte.js';
import { ecranReglages } from '/reglages-ecran.js';
import { TEXTES_REGLAGES } from '/reglages-texte.js';
import { VERS_ACQUIS, REJOUER } from '/vers-acquis-texte.js';
import { PREREQUIS_ACQUIS } from '/bulletin-texte.js';
import { nomDuJour } from '/jours.js';
import { joursProposes, SANS_DATE, TEXTES_INTERRO, PHRASE_INTERRO_DECRITE } from '/interro-texte.js';
import { plusDActions, ARCHIVER, SUPPRIMER, SECTION_ARCHIVEES, restaurerNom, supprimerNom, ECHEC_ARCHIVAGE } from '/archivage-texte.js';

const app = document.getElementById('app');
const nav = document.getElementById('nav');
let config;
let quitterEcran = () => {}; // nettoyage de l'écran précédent (écouteurs)

const api = async (url, options = {}) => {
  let res;
  try {
    res = await fetch(`/api/${url}`, {
      ...options,
      headers: { 'Content-Type': 'application/json' },
      body: options.body && JSON.stringify(options.body),
    });
  } catch {
    throw new ErreurApi('Pas de réponse du serveur', 0); // réseau coupé ou serveur arrêté
  }
  // Une panne peut répondre autre chose que du JSON : le statut compte plus que le corps.
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ErreurApi(data?.erreur || 'Erreur', res.status);
  return data;
};

// Petit constructeur DOM : h('button', {onclick}, 'texte', enfant…)
const h = (tag, attrs = {}, ...enfants) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el[k] = v;
  }
  el.append(...garder(enfants).flatMap((e) => [avecEmoji(e)].flat())); // emoji décoratifs masqués aux lecteurs d'écran (#168)
  return el;
};
// Le prof au travail en pixel art (public/prof-pixel.js), décoratif : pendant qu'il prépare une Leçon.
const profAuTravail = (options) => {
  const boite = document.createElement('span');
  boite.innerHTML = svgProf(options);
  return boite.firstChild;
};
const garder = (enfants) => enfants.flat(Infinity).filter((e) => e != null && e !== false);
let dessins = 0; // nombre d'appels à montrer : l'indicateur d'attente ne recouvre pas un écran déjà dessiné
const montrer = (...enfants) => { dessins++; app.replaceChildren(...garder(enfants)); };
const pseudoCourant = () => localStorage.getItem('pseudo');

// En-tête : le total d'Étoiles de l'Élève, qui ouvre Mes badges, puis son Profil. Le total vient de GET …/badges, lu une
// fois par Élève puis mis à jour par l'accueil et Mes badges (retenirRecompenses), pour ne pas le relire à chaque écran.
let recompensesConnues = null; // { slug, etoiles, nouveau }
const retenirRecompenses = (profil, { totaux, aRetourner }) => {
  recompensesConnues = { slug: profil.slug, etoiles: totaux?.solde ?? totaux?.etoiles ?? 0, nouveau: contientNouveau(aRetourner) }; // « Nouveau » : tant qu'une carte attend (#187)
};
function barreNav(profil) {
  if (!profil) return nav.replaceChildren();
  const connues = recompensesConnues?.slug === profil.slug ? recompensesConnues : null;
  const compteur = h('a', { className: 'compteur-etoiles', href: '#/badges', title: 'Mes badges' },
    h('span', { ariaHidden: 'true' }, '⭐'),
    h('span', { className: 'nombre' }, connues ? String(connues.etoiles) : '…'),
    h('span', { className: 'cache' }, connues?.nouveau ? ' Étoiles, voir mes badges : une nouvelle carte attend' : ' Étoiles, voir mes badges'),
    connues?.nouveau && h('span', { className: 'nouveau', ariaHidden: 'true' }, 'Nouveau'));
  nav.replaceChildren(compteur,
    h('span', { className: 'qui' }, `${profil.pseudo} · ${profil.niveau}`, h('span', { className: 'age' }, ` · ${profil.age} ans`)),
    h('button', { className: 'secondaire', onclick: () => (location.hash = '#/profil') }, 'Mon profil'),
    h('button', { className: 'secondaire', onclick: () => { localStorage.removeItem('pseudo'); location.hash = '#/'; route(); } }, 'Changer'));
  if (!connues) {
    api(`eleves/${profil.slug}/badges`).then((badges) => {
      retenirRecompenses(profil, badges);
      if (nav.contains(compteur)) barreNav(profil);
    }).catch(() => {});
  }
}

// Bouton de thème de l'en-tête (public/theme.js) : à tous les écrans, choix de l'Élève compris, hors de la nav.
const boutonTheme = document.getElementById('bouton-theme');
const afficherBoutonTheme = () => {
  const { courant, libelle, icone } = globalThis.cartableTheme;
  boutonTheme.replaceChildren(h('span', { ariaHidden: 'true' }, icone(courant())));
  boutonTheme.ariaLabel = boutonTheme.title = libelle(courant());
};
boutonTheme.addEventListener('click', () => { globalThis.cartableTheme.basculer(); afficherBoutonTheme(); });
afficherBoutonTheme();

async function ecranChoix() {
  barreNav(null);
  const eleves = await api('eleves');
  montrer(
    h('h2', {}, 'Qui es-tu ?'),
    h('div', { className: 'grille' },
      eleves.map((e) => h('button', { className: 'carte', onclick: () => { localStorage.setItem('pseudo', e.slug); location.hash = '#/'; route(); } }, e.pseudo, h('small', {}, e.niveau))),
      h('button', { className: 'carte secondaire', onclick: () => (location.hash = '#/nouvel-eleve') }, '➕ Nouvel élève')),
    h('button', { type: 'button', className: 'secondaire bouton-reglages', onclick: () => (location.hash = '#/reglages') }, TEXTES_REGLAGES.bouton), // Réglages du parent (#327)
  );
}

function formulaireProfil({ profil, titre, envoyer }) {
  const erreur = h('p', { className: 'erreur' });
  const pseudo = h('input', { name: 'pseudo', required: true, minLength: 2, maxLength: 20, disabled: !!profil, value: profil?.pseudo ?? '' });
  const age = h('input', { name: 'age', type: 'number', min: 3, max: 99, required: true, value: profil?.age ?? '' });
  const niveau = h('select', { name: 'niveau' }, config.niveaux.map((n) => h('option', { value: n, selected: n === profil?.niveau }, n)));
  const nombrePropositions = h('input', { name: 'nombrePropositions', type: 'number', min: 2, max: 10, required: true, value: profil?.nombrePropositions ?? config.nombrePropositionsDefaut });
  // Page suivante préparée pendant le quiz (#74) : active par défaut, à couper si elle coûte trop.
  const preparerPages = h('input', { name: 'preparerPages', type: 'checkbox', checked: profil?.preparerPages ?? true });
  const lectureVoixHaute = h('input', { name: 'lectureVoixHaute', type: 'checkbox', checked: profil?.lectureVoixHaute ?? false });
  const espacementLettres = h('input', { name: 'espacementLettres', type: 'checkbox', checked: profil?.espacementLettres ?? false });
  // Objectif du jour (#243) : en activité (défaut, et Profils existants) ou en minutes de temps actif.
  const enMinutes = (profil?.objectifMode ?? 'activite') === 'minutes';
  const modeActivite = h('input', { name: 'objectifMode', type: 'radio', value: 'activite', checked: !enMinutes });
  const modeMinutes = h('input', { name: 'objectifMode', type: 'radio', value: 'minutes', checked: enMinutes });
  const objectifMinutes = h('select', { name: 'objectifMinutes', ariaLabel: 'Minutes de travail par jour', disabled: !enMinutes },
    MINUTES_PROPOSEES.map((n) => h('option', { value: n, selected: n === (profil?.objectifMinutes ?? MINUTES_DEFAUT) }, `${n} minutes`)));
  const suivreMode = () => { objectifMinutes.disabled = !modeMinutes.checked; };
  modeActivite.addEventListener('change', suivreMode);
  modeMinutes.addEventListener('change', suivreMode);
  const form = h('form', { className: 'colonne', onsubmit: async (ev) => {
    ev.preventDefault();
    try { await envoyer({ pseudo: pseudo.value, age: age.value, niveau: niveau.value, nombrePropositions: nombrePropositions.value, lectureVoixHaute: lectureVoixHaute.checked, espacementLettres: espacementLettres.checked, preparerPages: preparerPages.checked, objectifMode: modeMinutes.checked ? 'minutes' : 'activite', objectifMinutes: Number(objectifMinutes.value) }); } catch (e) { erreur.textContent = e.message; }
  } },
    !profil && h('label', {}, 'Pseudo', h('br'), pseudo),
    h('label', {}, 'Âge', h('br'), age),
    h('label', {}, 'Classe', h('br'), niveau),
    h('label', {}, "Nombre d'idées de leçons proposées (2 à 10)", h('br'), nombrePropositions),
    h('fieldset', { className: 'reglage-objectif' },
      h('legend', {}, REGLAGE_OBJECTIF.titre),
      h('label', {}, modeActivite, ` ${REGLAGE_OBJECTIF.activite}`),
      h('label', {}, modeMinutes, ` ${REGLAGE_OBJECTIF.minutes} : `, objectifMinutes),
      h('small', { className: 'doux' }, REGLAGE_OBJECTIF.aide)),
    h('label', {}, lectureVoixHaute, ' 🔊 Lecture à voix haute des pages et des questions (avec la voix de cet appareil)'),
    h('label', {}, espacementLettres, ' Espacement des lettres et des mots agrandi (pour lire plus facilement)'),
    h('label', {}, preparerPages, ' Préparer la page suivante pendant le quiz (plus rapide, coûte parfois un tour de plus)'),
    h('button', {}, profil ? 'Enregistrer' : 'Créer'),
    erreur);
  return [h('h2', {}, titre), form];
}

async function ecranNouvelEleve() {
  barreNav(null);
  montrer(...formulaireProfil({ titre: 'Nouvel élève', envoyer: async (champs) => {
    const profil = await api('eleves', { method: 'POST', body: champs });
    localStorage.setItem('pseudo', profil.slug);
    location.hash = '#/';
  } }));
}

// Carillon du retournement (#187) : éteint par défaut, réglé ici une fois pour toutes. Il s'enregistre à part du reste du
// Profil, tout de suite, et le dit.
function reglageCarillon(profil) {
  const etat = h('p', { className: 'doux', role: 'status' });
  const case_ = h('input', { type: 'checkbox', name: 'carillon', disabled: true, onchange: async () => {
    const voulu = case_.checked;
    try {
      const { son } = await api(`eleves/${profil.slug}/cartes/son`, { method: 'PUT', body: { son: voulu } });
      case_.checked = son;
      etat.textContent = son ? 'Le carillon est allumé.' : 'Le carillon est éteint.';
    } catch {
      case_.checked = !voulu;
      etat.textContent = 'Le réglage n’a pas pu être enregistré. Réessaie.';
    }
  } });
  api(`eleves/${profil.slug}/cartes/son`).then(({ son }) => { case_.checked = son; case_.disabled = false; }).catch(() => { etat.textContent = 'Le réglage du carillon n’a pas pu être lu.'; });
  return h('div', { className: 'reglage-carillon' }, h('label', {}, case_, TEXTES_CEREMONIE.reglageSon), etat);
}

// Temps actif de l'Élève sur l'écran en cours (#243) : chaque paquet de gestes part au serveur, même à la fermeture de
// l'onglet (keepalive) ; un envoi raté est perdu sans gêner l'Élève.
function suivreTempsActif(profil) {
  return suiviTempsActif({
    envoyer: (instants) => fetch(`/api/eleves/${profil.slug}/temps-actif`, {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ instants }),
    }).catch(() => {}),
  });
}

async function ecranProfil(profil) {
  // Pour le parent : Coût d'un tour cumulé (CONTEXT.md), un indicateur relatif du quota partagé de l'abonnement, pas de
  // l'argent dépensé : affiché en tokens, avec son équivalent indicatif au tarif de l'API. Jamais pendant la Séance.
  const cout = h('p', { className: 'cout' });
  montrer(...formulaireProfil({ profil, titre: 'Mon profil', envoyer: async (champs) => {
    await api(`eleves/${profil.slug}`, { method: 'PUT', body: champs });
    location.hash = '#/';
  } }), reglageCarillon(profil), cout,
  // Vue parent (#77) : accessible d'ici seulement, jamais depuis l'accueil de l'Élève.
  h('p', {}, h('button', { className: 'secondaire', onclick: () => (location.hash = '#/parent') }, '👪 Vue parent')));
  // Le Quota se lit après coup, sans faire attendre l'écran : sa lecture parcourt tous les tours et peut traîner.
  api(`eleves/${profil.slug}/couts`).then((couts) => {
    const { coutUsd, tours, entree, sortie, cacheLu, cacheEcrit } = couts.total;
    const tokens = (entree + sortie + cacheLu + cacheEcrit).toLocaleString('fr-BE', { notation: 'compact', maximumFractionDigits: 1 });
    const equivalent = coutUsd.toLocaleString('fr-BE', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
    cout.textContent = `Quota utilisé (indicatif) : ${tokens} tokens en ${tours} appel${tours > 1 ? 's' : ''} au prof, l'équivalent de ${equivalent} au tarif de l'API. Ce n'est pas une dépense : l'abonnement se mesure en quota partagé.`;
  }).catch(() => {});
}

// Chaque palier de Maîtrise (spec #84) : sa couleur et le mot affiché, le même pour l'Élève (carte d'accueil, en-tête de
// la Séance) et pour la Vue parent. « Acquis » (#88), mot de fin, en vert marqué avec une coche : distinct de
// « Bien en tête » et des Paliers des Badges.
const PALIERS_DE_MAITRISE = {
  'à revoir': { classe: 'rouge', mot: 'À revoir' },
  'à consolider': { classe: 'orange', mot: 'À consolider' },
  'bien en tête': { classe: 'vert', mot: 'Bien en tête' },
  acquis: { classe: 'acquis', mot: 'Acquis ✓' },
};

// Vue parent (#77) : un écran par Élève, pour le parent, agrégé par le serveur (GET …/parent). Une section par clé
// des agrégats : SECTIONS_PARENT en ajoute une sans toucher aux autres (indicateurs, #78).
// Montant en dollars, dit en toutes lettres (« 1,23 dollars ») plutôt que par un sigle de devise.
const equivalentUsd = (usd) => `${usd.toLocaleString('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} dollars`;
const foisProf = (n) => `${n} fois`;
const listeOuVide = (elements, vide) => (elements.length ? h('ul', {}, elements) : h('p', { className: 'doux' }, vide));
// Le parent ouvre la Leçon en aperçu (#/apercu/…) : ce n'est pas un retour de l'Élève pour les indicateurs (#78).
const lienLecon = (lecon, titre) => h('a', { href: `#/apercu/${lecon}`, className: 'lien-lecon' }, `(${titre})`);
const avecLecon = (texte, item) => h('li', {}, texte, ' ', lienLecon(item.lecon, item.titreLecon));
const SECTIONS_PARENT = [
  { titre: '🧠 Objectifs Retenus', bloc: 'retient', rendu: ({ objectifs }) => listeOuVide(objectifs.retenus.map((o) => avecLecon(o.texte, o)), 'Aucun Objectif Retenu pour l’instant.') },
  // Soutien à l'autonomie (#158) : des questions ouvertes à poser, tirées des Objectifs Retenus récents, sans tour du prof.
  { titre: '🔭 À surveiller', bloc: 'aide', rendu: ({ alertes }, contexte) => alertesParent(alertes, contexte) },
  // Recommandations du prof (#342) : celles du jour avec toutes leurs raisons, l'historique, les cibles écartées.
  { titre: '🎯 Recommandations', bloc: 'aide', rendu: ({ recommandations }, contexte) => recommandationsParent(recommandations, contexte, { h, api, styleLigne }) },
  { titre: '📈 Matières à soutenir : semaine par semaine', bloc: 'aide', rendu: ({ tendance, absences, diagnostics }) => [tendanceParent(tendance ?? []), diagnosticsParent(diagnostics ?? []), absencesParent(absences ?? [])] },
  { titre: '📒 Bulletin et Matières à soutenir', bloc: 'aide', rendu: (_agregats, contexte) => bulletinParent(contexte) },
  // Programme de l'Élève par matière, et les épingles « Choisi pour toi » (#284) : proposer sans imposer.
  { titre: '🗺️ Programme', bloc: 'aide', rendu: (_agregats, contexte) => programmeParent(contexte, { h, api, station, styleLigne, insecables }) },
  { titre: '🕘 Emploi du temps', bloc: 'aide', rendu: (_agregats, contexte) => emploiDuTempsParent(contexte, { h, api, garder, choixFichiers, enBase64, styleLigne }) },
  { titre: '💬 Pour en parler avec lui', bloc: 'aide', rendu: ({ pourEnParler: { invitations, autonomie } }) => [
    listeOuVide(invitations.map((i) => avecLecon(i.texte, i)), 'Pas d’activité ces 7 derniers jours : rien à proposer pour l’instant.'),
    h('p', { className: 'doux' }, autonomie)] },
  { titre: '🌱 Ce qui se consolide', bloc: 'retient', rendu: ({ objectifs }) => [
    h('p', { className: 'doux' }, 'Objectifs atteints, pas encore Retenus : ils se consolident au fil des Révisions du jour.'),
    listeOuVide(objectifs.fragiles.map((o) => avecLecon(o.texte, o)), 'Aucun.')] },
  // La Leçon et le pourcentage se disent une fois : une Leçon, puis ses Questions avec leur pourcentage compact (#164).
  { titre: '🔁 Ce qu’il revoit en ce moment', bloc: 'aide', rendu: ({ questionsFragiles }) => {
    const parLecon = new Map();
    for (const q of questionsFragiles) {
      if (!parLecon.has(q.lecon)) parLecon.set(q.lecon, { lecon: q.lecon, titreLecon: q.titreLecon, questions: [] });
      parLecon.get(q.lecon).questions.push(q);
    }
    return [
      questionsFragiles.length > 0 && h('p', { className: 'doux' }, 'Pour chaque Question : ses chances de s’en souvenir aujourd’hui.'),
      listeOuVide([...parLecon.values()].map((l) => h('li', {}, h('a', { href: `#/apercu/${l.lecon}`, className: 'lien-lecon' }, l.titreLecon),
        h('ul', {}, l.questions.map((q) => h('li', {}, `${q.enonce} (${q.pourcentage} %)`))))), 'Aucune : tout tient bien.')];
  } },
  // Questions signalées et suspectes (#148) : le parent juge. Rétablir retire le signalement sans perte ; Signaler porte l'auteur parent.
  { titre: '🚩 Questions signalées', bloc: 'aide', rendu: ({ questionsSignalees }, contexte) => [
    h('p', { className: 'doux' }, 'Ces Questions ne sont plus posées ni comptées. Rétablir les remet en Révision du jour et dans la Maîtrise, sans rien perdre.'),
    listeOuVide(questionsSignalees.map((q) => h('li', { className: 'question-signalee' },
      h('strong', {}, insecables(q.enonce)), ' ', lienLecon(q.lecon, q.titreLecon),
      h('br'), `Bonne réponse attendue : ${q.bonne}`,
      h('br'), `${q.libelleRaison}, signalée par ${q.auteur === 'parent' ? 'toi' : 'l’Élève'} le ${new Date(q.date).toLocaleDateString('fr-BE')}.`,
      ' ', actionParent(contexte, 'Rétablir', `eleves/${contexte.slug}/parent/retablissements`, q))), 'Aucune Question signalée.')] },
  { titre: '🔎 Questions à vérifier', bloc: 'aide', rendu: ({ questionsSuspectes, questionsSignalables }, contexte) => [
    h('p', { className: 'doux' }, 'L’appli les juge suspectes mais n’en retire aucune : c’est à toi de décider.'),
    listeOuVide(questionsSuspectes.map((q) => h('li', { className: 'question-suspecte' },
      h('strong', {}, insecables(q.enonce)), ' ', lienLecon(q.lecon, q.titreLecon),
      h('br'), `Bonne réponse attendue : ${q.bonne}`,
      q.motifs.map((m) => [h('br'), motifSuspect(m)]),
      h('br'), signalerParent(contexte, q))), 'Aucune Question suspecte.'),
    questionsSignalables.length > 0 && h('details', { className: 'signaler-parent' }, h('summary', {}, 'Signaler une autre Question'),
      questionsSignalables.map((l) => h('details', {}, h('summary', {}, l.titreLecon),
        h('ul', {}, l.questions.map((q) => h('li', {}, insecables(q.enonce), h('br'), signalerParent(contexte, { ...q, lecon: l.lecon })))))))] },
  // Badges (#100) : ceux des 7 derniers jours et les totaux, en lecture seule (rien n'y change « Nouveau » dans Mes badges).
  { titre: '🏅 Badges', bloc: 'retient', rendu: ({ badges: { recents, etoiles, solde } }) => [
    h('p', {}, `⭐ ${pluriel(etoiles, 'Étoile')} en tout.`),
    solde !== etoiles && h('p', { className: 'doux' }, `Solde d’Étoiles de l’Élève, ajustements compris : ${solde}.`),
    listeOuVide(recents.map((b) => h('li', {}, `${b.emoji} ${nomEtPalier(b)} · ${dateBadge(b.jour)}`)),
      'Aucun Badge ces 7 derniers jours.')] },
  // Ajustements d'Étoiles (#291) : le parent en ajoute ou en retire, avec un commentaire ; le solde de l'Élève change, pas
  // ses Étoiles gagnées ni ses Badges.
  { titre: '⭐ Ajuster les Étoiles', bloc: 'aide', rendu: ({ badges: { solde }, ajustementsEtoiles = [] }, contexte) => [
    h('p', { className: 'doux' }, `Pour récompenser hors de l’appli, ou « dépenser » des Étoiles dans la vraie vie. Solde actuel : ${solde}. Les Étoiles gagnées dans l’appli et les Badges ne changent pas.`),
    formulaireEtoiles(contexte),
    ajustementsEtoiles.length > 0 && h('ul', { className: 'ajustements-etoiles' }, ajustementsEtoiles.map((a) => h('li', {},
      h('strong', {}, `${a.delta > 0 ? '+' : '−'}${Math.abs(a.delta)} ⭐`), ` · ${new Date(a.date).toLocaleDateString('fr-BE')} · ${a.commentaire}`)))] },
  { titre: '📆 Ces derniers jours', bloc: 'retient', rendu: ({ jours }) => !jours.some((j) => j.revisions || j.quiz)
    ? h('p', { className: 'doux' }, 'Aucune Révision du jour ni quiz de page ces 7 derniers jours.')
    : h('table', { className: 'vue-parent-jours' },
    h('tr', {}, h('th', {}, 'Jour'), h('th', {}, 'Révisions du jour'), h('th', {}, 'Quiz de page')),
    jours.map((j) => h('tr', {},
      h('td', {}, new Date(`${j.jour}T12:00`).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' })),
      h('td', {}, j.revisions ? `${j.revisions} (${j.justes} juste${j.justes > 1 ? 's' : ''})` : '–'),
      h('td', {}, j.quiz || '–')))) },
  // Épreuves externes (#248) : préparation par discipline et règle de réussite (dite au parent seulement) ; le parent
  // peut retirer l'épreuve de l'accueil, et la remettre.
  { titre: '🎓 Épreuve externe', bloc: 'aide', rendu: ({ epreuves = [] }, contexte) => (epreuves.length ? epreuves.map((e) => epreuveParent(e, contexte)) : h('p', { className: 'doux' }, AUCUNE_EPREUVE)) },
  { titre: '📅 Contrôles à venir', bloc: 'aide', rendu: ({ controles }) => listeOuVide(controles.map((c) =>
    avecLecon(`${new Date(`${c.dateControle}T12:00`).toLocaleDateString('fr-BE')} (${texteControle(c.joursAvant)}) : Maîtrise : ${c.maitrise ? `${PALIERS_DE_MAITRISE[c.maitrise.palier].mot} (${c.maitrise.pourcentage} %)` : 'pas encore évaluée'}, ${pluriel(c.questionsDues, 'question')} à revoir aujourd’hui`, c)), 'Aucun contrôle prévu.') },
  { titre: '💶 Coût des Leçons', bloc: 'reglages', replie: true, rendu: ({ cout }) => [
    h('p', {}, `Total (indicatif) : ${equivalentUsd(cout.total.coutUsd)} pour ${foisProf(cout.total.tours)} où le prof a répondu, Propositions comprises. L'abonnement se mesure en quota partagé, pas en argent dépensé.`),
    listeOuVide(cout.lecons.map((l) => h('li', {}, `${l.titre} : ${equivalentUsd(l.coutUsd)} (${foisProf(l.tours)})`)), 'Aucune Leçon.')] },
// Indicateurs (#78) : sur les 4 dernières semaines, pour juger si l'appli aide à retenir et donne envie de revenir.
  { titre: '📈 Indicateurs', bloc: 'reglages', replie: true, rendu: ({ indicateurs: { periode, planificateur, souvenir, retour, attente, retenu30, calibration, jeNeSaisPas, reussiteParRebond, revisionsDesJoursDus, predictions, questionsSignalees: qs, cartes, visitesSansSuite: visites, revisionsAvantControles: avantControles, bonneEnPremier: enPremier, recommandationsFaites } }) => [
    h('p', { className: 'doux' }, `Du ${new Date(`${periode.du}T12:00`).toLocaleDateString('fr-BE')} au ${new Date(`${periode.au}T12:00`).toLocaleDateString('fr-BE')}.`),
    h('p', {}, conclusionDesIndicateurs({ souvenir, retour, calibration })),
    h('details', { className: 'pour-les-curieux' }, h('summary', {}, 'Pour les curieux'),
    h('ul', {},
      h('li', {}, 'Souvenir aux Révisions du jour : ', souvenir.reponses
        ? `${souvenir.pourcentage} % (${souvenir.justes} sur ${pluriel(souvenir.reponses, 'réponse')})` : 'pas encore de Révision du jour.'),
      h('li', {}, 'Retour la semaine d’après une nouvelle Leçon : ', retour.lecons
        ? `${retour.pourcentage} % (${retour.revenus} sur ${pluriel(retour.lecons, 'Leçon')})` : 'pas encore mesurable.',
        retour.enAttente ? ` ${pluriel(retour.enAttente, 'Leçon')} trop récente${retour.enAttente > 1 ? 's' : ''} pour le dire.` : ''),
      h('li', {}, 'Attente du prof : ', attente.tours
        ? `${attente.medianeSecondes} s d’habitude, ${attente.maxSecondes} s au plus (sur ${attente.tours} fois où le prof a répondu)` : 'le prof n’a pas encore répondu.'),
      h('li', {}, 'Objectifs Retenus il y a au moins 30 jours, encore Retenus : ', retenu30.objectifs
        ? `${retenu30.pourcentage} % (${retenu30.encoreRetenus} sur ${pluriel(retenu30.objectifs, 'Objectif')})` : 'pas encore mesurable.'),
      h('li', {}, '« Je ne sais pas » : ', partJeNeSaisPas(jeNeSaisPas.quiz, 'dans les quiz de page', 'aucun quiz de page'), ' ',
        partJeNeSaisPas(jeNeSaisPas.revision, 'aux Révisions du jour', 'aucune Révision du jour')),
      h('li', {}, 'Réussite des quiz selon la page : ', MESURES_REBOND.some(([cle]) => reussiteParRebond[cle].quiz)
        ? MESURES_REBOND.filter(([cle]) => reussiteParRebond[cle].quiz).map(([cle, mot]) =>
          `${mot} ${reussiteParRebond[cle].pourcentage} % (${pluriel(reussiteParRebond[cle].quiz, 'quiz')})`).join(' ; ') + '.'
        : 'pas encore de quiz.'),
      h('li', {}, 'Méthode de calcul des rappels : ', texteDuPlanificateur(planificateur)),
      h('li', {}, 'Révisions les jours où des Questions étaient dues : ', revisionsDesJoursDus.jours
        ? `${revisionsDesJoursDus.pourcentage} % des jours (${revisionsDesJoursDus.faites} sur ${pluriel(revisionsDesJoursDus.jours, 'jour')})` : 'aucun jour de Questions dues.'),
      h('li', {}, 'Prédictions avant une partie de la page : ', predictions.faites
        ? `${pluriel(predictions.faites, 'faite')}, ${predictions.justes} juste${predictions.justes > 1 ? 's' : ''} (${predictions.pourcentage} %).` : 'aucune pour l’instant.'),
      h('li', {}, 'Recommandations faites : ', texteRecommandationsFaites(recommandationsFaites)),
      h('li', {}, 'Cartes de ligne : ', texteDesCartes(cartes)),
      h('li', {}, 'Questions : ', `${pluriel(qs.signalees, 'signalée')}, ${pluriel(qs.retablies, 'rétablie')} sur la période ; ${pluriel(qs.suspectes, 'suspecte')} en ce moment.`),
      // #261 : vient-il sans réviser ? Révise-t-il avant ses contrôles ? Le prof écrit-il la bonne réponse en premier ?
      h('li', {}, 'Accueil ouvert sans rien faire : ', visites.joursAvecVisite
        ? `${pluriel(visites.sansSuite, 'jour')} sur ${visites.joursAvecVisite} (${visites.pourcentage} %), sans réponse ni page.` : 'aucune visite sur la période.'),
      h('li', {}, `Révisions dans les ${JOURS_CONTROLE_PROCHE} jours avant un contrôle : `, avantControles.length
        ? h('ul', {}, avantControles.map((c) => h('li', {}, `${c.titre} (${new Date(`${c.dateControle}T12:00`).toLocaleDateString('fr-BE')}) : ${pluriel(c.seriesTerminees, 'série finie')}, ${pluriel(c.joursAvecRevision, 'jour')} avec des réponses.`)))
        : 'aucun contrôle passé sur la période.'),
      h('li', {}, 'QCM dont la bonne réponse est écrite en premier : ', enPremier.qcm
        ? `${enPremier.pourcentage} % (${enPremier.enPremier} sur ${enPremier.qcm} QCM ; au hasard, entre 20 et 50 % selon le nombre de réponses).` : 'aucun QCM nouveau sur la période.'),
    ),
    h('p', {}, h('strong', {}, 'Les rappels tombent-ils au bon moment ?')),
    h('p', { className: 'doux' }, 'Pour chaque tranche de chances de s’en souvenir annoncées par l’appli avant la réponse, la part de réponses justes aux Révisions du jour.'),
    h('ul', {}, calibration.map((t) => h('li', {}, `Quand l’appli pensait qu’il s’en souviendrait à ${t.de}–${t.a} % : `, t.reponses
      ? `${t.pourcentage} % de réponses justes (${t.justes} sur ${pluriel(t.reponses, 'réponse')}, ${t.predit} % annoncé en moyenne)` : 'aucune réponse.'))))] },
  { titre: '🃏 Cartes de ligne', bloc: 'cartes', rendu: ({ cartes }, contexte) => cartesParent(cartes.lignes, contexte) },
  { titre: '🎴 Cartes de Badge', bloc: 'cartes', rendu: ({ cartes }, contexte) => cartesBadgeParent(cartes.badges, contexte) },
  { titre: '🔔 Rappel dans ton calendrier', bloc: 'reglages', replie: true, rendu: (_agregats, { profil, moment }) => rappelCalendrier(profil, moment) },
];
// Les trois blocs de la Vue parent (#164), dans l'ordre de la page ; chaque section de SECTIONS_PARENT dit le sien (`bloc`).
// Une section `replie` s'ouvre à la demande (<details>) ; les autres restent ouvertes.
const BLOCS_PARENT = [
  { id: 'retient', titre: 'Ce qu’il retient' },
  { id: 'aide', titre: 'Ce qui demande de l’aide' },
  { id: 'cartes', titre: 'Cartes' },
  { id: 'reglages', titre: 'Réglages et coûts' },
];
// Sections repliées que le parent a ouvertes : gardées quand un geste (Rétablir, Signaler) recharge l'écran.
const sectionsParentOuvertes = new Set();
const sectionParent = ({ titre, replie, rendu }, agregats, contexte) => {
  if (!replie) return h('section', { className: 'vue-parent' }, h('h4', {}, titre), rendu(agregats, contexte));
  return h('details', { className: 'vue-parent section-repliable', open: sectionsParentOuvertes.has(`${contexte.slug}/${titre}`),
    ontoggle: (e) => { if (!e.target.isConnected) return; const cle = `${contexte.slug}/${titre}`; if (e.target.open) sectionsParentOuvertes.add(cle); else sectionsParentOuvertes.delete(cle); } },
  h('summary', {}, h('h4', {}, titre)), rendu(agregats, contexte));
};
// Rubrique « Cartes » (#236) : toutes les cartes de ligne, la version active à gauche, la galerie des versions dépliable.
// « Utiliser celle-ci » change la carte vue par l'Élève (la version remplace la sienne partout) sans toucher à son
// retournement ; aucune version ne se supprime. Une galerie ouverte le reste quand l'écran se recharge.
const galeriesOuvertes = new Set();
// « Régénérer » (#237) : un clic, sans confirmation. Le tour part en arrière-plan ; tant qu'un tour travaille, la rubrique
// regarde de temps en temps si l'état a changé (version arrivée, abandon) et s'affiche alors à jour.
const SONDE_REGENERATION_MS = 4000;
// `sorte` : « lignes » (cartes de ligne, identifiées par leur Leçon) ou « badges » (cartes de Badge, #239, par leur id).
const regenerations = (liste) => liste.filter((c) => c.regeneration).map((c) => c.lecon ?? c.id).join();
function surveillerRegenerations(liste, contexte, ancre, sorte = 'lignes') {
  if (!regenerations(liste)) return;
  const attendre = async () => {
    if (!ancre.isConnected) return;
    try {
      const { cartes } = await api(`eleves/${contexte.slug}/parent`);
      if (regenerations(cartes[sorte]) !== regenerations(liste)) return await contexte.recharger();
    } catch { /* réseau coupé : on réessaie */ }
    setTimeout(attendre, SONDE_REGENERATION_MS);
  };
  setTimeout(attendre, SONDE_REGENERATION_MS);
}
function cartesParent(lignes, contexte) {
  if (!lignes.length) return h('p', { className: 'doux' }, VIDE_CARTES);
  const regenerer = (c) => {
    if (c.leconSupprimee) return null;
    const erreur = h('span', { className: 'erreur', role: 'alert' });
    // Style imposé (#303) : « Au choix de l'agent » par défaut.
    const choixStyle = h('select', { className: 'regenerer-style', ariaLabel: libelleChoixStyle(c), disabled: c.regeneration },
      OPTIONS_STYLE.map(({ valeur, libelle }) => h('option', { value: valeur }, libelle)));
    const bouton = h('button', { className: 'secondaire regenerer', type: 'button', disabled: c.regeneration, ariaBusy: String(c.regeneration), ariaLabel: libelleRegenererCarte(c), onclick: async () => {
      bouton.disabled = true;
      try { await api(`eleves/${contexte.slug}/parent/cartes/regeneration`, { method: 'POST', body: { id: c.lecon, ...(choixStyle.value && { style: choixStyle.value }) } }); await contexte.recharger(); }
      catch (e) { erreur.textContent = e.message; bouton.disabled = false; }
    } }, c.regeneration ? libelleRegenerationEnCours : libelleRegenerer);
    return [choixStyle, bouton, erreur];
  };
  const choisir = (c, v) => {
    const erreur = h('span', { className: 'erreur', role: 'alert' });
    const bouton = h('button', { className: 'secondaire', type: 'button', ariaLabel: libelleChoisir(c, v), onclick: async () => {
      bouton.disabled = true;
      try { await api(`eleves/${contexte.slug}/parent/cartes/version`, { method: 'POST', body: { id: c.lecon, version: v.numero } }); await contexte.recharger(); }
      catch (e) { erreur.textContent = e.message; bouton.disabled = false; }
    } }, 'Utiliser celle-ci');
    return [bouton, erreur];
  };
  const galerie = (c) => {
    const cle = `${contexte.slug}/${c.lecon}`;
    return h('details', { className: 'galerie-versions', open: galeriesOuvertes.has(cle),
      ontoggle: (e) => { if (!e.target.isConnected) return; if (e.target.open) galeriesOuvertes.add(cle); else galeriesOuvertes.delete(cle); } },
    h('summary', {}, titreVersions(c)),
    h('ul', { className: 'versions-carte' }, c.versions.map((v) => h('li', { className: v.active ? 'active' : '' },
      carteLigne({ ...c, calques: v.calques, ajout: v.ajout }, { mode: 'retourner', saison: c.saison }),
      h('strong', {}, libelleVersion(v)),
      noteStyleVersion(v) && h('span', { className: 'doux version-style' }, noteStyleVersion(v)),
      v.active ? h('span', { className: 'doux' }, 'Active') : choisir(c, v))),
    c.regeneration && h('li', { className: 'version-en-composition', role: 'status' },
      h('div', { className: 'carte-parent-vide', ariaHidden: 'true' }), h('strong', {}, VERSION_EN_COMPOSITION), h('span', { className: 'doux' }, libelleRegenerationEnCours))));
  };
  const rubrique = h('div', { className: 'cartes-rubrique' });
  rubrique.append(h('p', { className: 'doux' }, INTRO_CARTES),
    h('ul', { className: 'cartes-parent' }, lignes.map((c) => {
      const active = c.versions.find((v) => v.active);
      const note = noteCarte(c);
      return h('li', { className: 'carte-parent' },
        active ? carteLigne({ ...c, calques: active.calques, ajout: active.ajout }, { mode: 'retourner', saison: c.saison }) : h('div', { className: 'carte-parent-vide', ariaHidden: 'true' }),
        h('strong', { className: 'carte-parent-titre' }, c.titre),
        h('p', { className: 'carte-parent-reperes' }, reperesCarte(c).join(' · ')),
        note && h('p', { className: 'doux carte-parent-note' }, note),
        notesSaisons(c, jourEnMots) && h('p', { className: 'doux carte-parent-saisons' }, notesSaisons(c, jourEnMots)),
        notesRegeneration(c).map((t) => h('p', { className: regenerationAbandonnee(c) && t.includes('abandonnée') ? 'erreur carte-parent-note' : 'doux carte-parent-note', role: regenerationAbandonnee(c) && t.includes('abandonnée') ? 'alert' : null }, t)),
        regenerer(c),
        c.versions.length > 0 && galerie(c));
    })));
  surveillerRegenerations(lignes, contexte, rubrique);
  return rubrique;
}

// Cartes de Badge (#238) : une par Famille et par badge surprise (les surprises pas encore trouvées aussi), la version active
// montrée à chaque Palier, la galerie des versions dépliable. Le choix vaut pour tous les Paliers de la Famille ; l'appli
// superpose elle-même les stations et le Palier (carteBadge, apercu), le dessin d'une version n'en contient pas.
const galeriesBadgeOuvertes = new Set();
// Le badge tel que l'Élève le verrait au Palier `i` : crans allumés jusqu'à lui, sans jour.
const apercuDuBadge = (b, i) => ({ id: b.id, emoji: b.emoji, nom: b.nom, phrase: b.phrase, surprise: b.surprise, palier: b.paliers[i].palier,
  paliers: b.paliers.map((p, j) => ({ palier: p.palier, jour: j <= i ? 'apercu' : null })) });
const paliersDeVersion = (b, v) => h('ul', { className: 'paliers-badge' }, b.paliers.map((p, i) => h('li', {},
  carteBadge(apercuDuBadge(b, i), false, { calques: v.calques, apercu: true }), h('span', { className: 'doux' }, libellePalierApercu(p.palier)))));
function cartesBadgeParent(badges, contexte) {
  const choisir = (b, v) => {
    const erreur = h('span', { className: 'erreur', role: 'alert' });
    const bouton = h('button', { className: 'secondaire', type: 'button', ariaLabel: libelleChoisirBadge(b, v), onclick: async () => {
      bouton.disabled = true;
      try { await api(`eleves/${contexte.slug}/parent/cartes/badge-version`, { method: 'POST', body: { id: b.id, version: v.numero } }); await contexte.recharger(); }
      catch (e) { erreur.textContent = e.message; bouton.disabled = false; }
    } }, 'Utiliser celle-ci');
    return [bouton, erreur];
  };
  // « Régénérer » (#239) : même geste et mêmes mots que pour une carte de ligne ; la version vaut pour tous les Paliers.
  const regenerer = (b) => {
    const erreur = h('span', { className: 'erreur', role: 'alert' });
    const bouton = h('button', { className: 'secondaire regenerer', type: 'button', disabled: b.regeneration, ariaBusy: String(b.regeneration), ariaLabel: libelleRegenererBadge(b), onclick: async () => {
      bouton.disabled = true;
      try { await api(`eleves/${contexte.slug}/parent/cartes/badge-regeneration`, { method: 'POST', body: { id: b.id } }); await contexte.recharger(); }
      catch (e) { erreur.textContent = e.message; bouton.disabled = false; }
    } }, b.regeneration ? libelleRegenerationEnCours : libelleRegenerer);
    return [bouton, erreur];
  };
  const galerie = (b) => {
    const cle = `${contexte.slug}/${b.id}`;
    return h('details', { className: 'galerie-versions', open: galeriesBadgeOuvertes.has(cle),
      ontoggle: (e) => { if (!e.target.isConnected) return; if (e.target.open) galeriesBadgeOuvertes.add(cle); else galeriesBadgeOuvertes.delete(cle); } },
    h('summary', {}, titreVersionsBadge(b)),
    h('ul', { className: 'versions-badge' }, b.versions.map((v) => h('li', { className: v.active ? 'active' : '' },
      h('strong', {}, libelleVersionBadge(v)), h('span', { className: 'doux' }, origineVersion(v)),
      // La version active est déjà montrée à chaque Palier au-dessus de la galerie : on ne la redessine pas ici.
      v.active ? h('span', { className: 'doux' }, 'Active, montrée ci-dessus') : [paliersDeVersion(b, v), choisir(b, v)])),
    b.regeneration && h('li', { className: 'version-en-composition', role: 'status' },
      h('strong', {}, VERSION_EN_COMPOSITION), h('span', { className: 'doux' }, libelleRegenerationEnCours),
      h('ul', { className: 'paliers-badge', ariaHidden: 'true' }, b.paliers.map(() => h('li', {}, h('div', { className: 'carte-parent-vide' })))))));
  };
  const rubrique = h('div', { className: 'cartes-rubrique' });
  rubrique.append(h('p', { className: 'doux' }, INTRO_BADGES),
    h('ul', { className: 'badges-parent' }, badges.map((b) => {
      const note = noteBadge(b);
      return h('li', { className: 'badge-parent', role: 'group', ariaLabel: libelleBadgeParent(b) },
        h('strong', { className: 'carte-parent-titre' }, `${b.emoji} ${b.nom}`),
        h('p', { className: 'carte-parent-reperes' }, reperesBadge(b).join(' · ')),
        note && h('p', { className: 'doux carte-parent-note' }, note),
        notesRegenerationBadge(b).map((t) => h('p', { className: badgeRegenerationAbandonnee(b) && t === NOTE_ABANDON_BADGE ? 'erreur carte-parent-note' : 'doux carte-parent-note', role: badgeRegenerationAbandonnee(b) && t === NOTE_ABANDON_BADGE ? 'alert' : null }, t)),
        paliersDeVersion(b, b.versions.find((v) => v.active)),
        regenerer(b),
        galerie(b));
    })));
  surveillerRegenerations(badges, contexte, rubrique, 'badges');
  return rubrique;
}

// Le sommaire mène à un bloc sans toucher au hash (c'est celui du routeur) ; une cible repliée s'ouvre.
const allerAuBloc = (id) => (e) => {
  e.preventDefault();
  const cible = document.getElementById(`bloc-${id}`);
  cible.closest('details')?.setAttribute('open', '');
  cible.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  cible.focus({ preventScroll: true });
};

// Planificateur de mémoire (#161), en mots : celui qui sert et pourquoi, avec la perte de prédiction de chacun (plus basse = mieux).
const texteDuPlanificateur = ({ utilise, reponses, seuil, fsrs5, fsrs6 }) => {
  const base = `${utilise === 'fsrs6' ? 'FSRS-6, la plus récente' : 'FSRS-5, l’ancienne'}.`;
  if (reponses < seuil) return `${base} Il faut ${pluriel(seuil, 'réponse')} aux Révisions du jour pour la comparer à l’autre, ${reponses} jusqu’ici.`;
  const erreur = (m) => String(m.perte).replace('.', ',');
  return `${base} Elle est choisie parce qu’elle devine le mieux ce que l’Élève retient : erreur de prédiction (plus basse = mieux) ${erreur(fsrs5)} pour FSRS-5, ${erreur(fsrs6)} pour FSRS-6, sur ${pluriel(reponses, 'réponse')}.`;
};

// Part de « Je ne sais pas » d'un indicateur (#147), en mots et en chiffres : « 12 % dans les quiz de page (3 sur 25 réponses). »
  // Cartes de ligne (#190) dans « Pour les curieux » : retournement, composition, échecs et coût, en mots simples.
const texteDesCartes = ({ pretes, nonRetourneesA7Jours: n7, delaiMedianHeures, composees, echecs, coutMoyenUsd }) => {
  if (!pretes) return 'aucune carte prête pour l’instant.';
  const delai = delaiMedianHeures === null ? 'aucune retournée' : delaiMedianHeures < 48 ? `retournées au bout de ${delaiMedianHeures} h d’habitude` : `retournées au bout de ${Math.round(delaiMedianHeures / 24)} jours d’habitude`;
  return [`${pluriel(pretes, 'prête')}, ${delai}`,
    n7.cartes ? `${n7.pourcentage} % pas encore retournées sept jours après (${n7.jamais} sur ${pluriel(n7.cartes, 'carte')})` : null,
    composees.pourcentage === null ? null : `${composees.pourcentage} % dessinées sur mesure, le reste en scène de repli`,
    echecs ? `${pluriel(echecs, 'dessin raté')}` : 'aucun dessin raté',
    coutMoyenUsd === null ? null : `environ ${equivalentUsd(coutMoyenUsd)} par carte (indicatif)`].filter(Boolean).join(' ; ') + '.';
};
const partJeNeSaisPas = ({ reponses, jeNeSaisPas, pourcentage }, ou, vide) =>
  reponses ? `${pourcentage} % ${ou} (${jeNeSaisPas} sur ${pluriel(reponses, 'réponse')}).` : `${vide}.`;
const MESURES_REBOND = [['nouvelle', 'page nouvelle'], ['revoir', 'Revoir'], ['defi', 'Défi'], ['reviser', 'Réviser']];

// Bouton d'action du parent sur une Question (Rétablir, Signaler) : envoie { lecon, page, id, …corps() } puis recharge l'écran.
function epreuveParent(e, contexte) {
  const erreur = h('span', { className: 'erreur', role: 'alert' });
  const bouton = h('button', { className: 'secondaire', type: 'button', onclick: async () => {
    bouton.disabled = true;
    try {
      const { epreuvesRetirees } = await api(`eleves/${contexte.slug}`);
      const apres = e.retiree ? epreuvesRetirees.filter((id) => id !== e.id) : [...epreuvesRetirees, e.id];
      await api(`eleves/${contexte.slug}`, { method: 'PUT', body: { epreuvesRetirees: apres } });
      await contexte.recharger();
    } catch (err) { erreur.textContent = err.message; bouton.disabled = false; }
  } }, e.retiree ? REMETTRE_EPREUVE : RETIRER_EPREUVE);
  const jourInconnu = e.disciplines.every((d) => d.date === e.jours[0]);
  return h('div', { className: 'epreuve-parent' },
    h('p', {}, introEpreuveParent(e)),
    e.retiree ? h('p', { className: 'doux' }, EPREUVE_RETIREE) : [
      dateCommune(e) && h('p', {}, dateCommune(e)),
      h('ul', {}, lignesDisciplines(e, PALIERS_DE_MAITRISE).map(({ texte, d }) => (d ? avecLecon(texte, d) : h('li', {}, texte)))),
      jourInconnu && h('p', { className: 'doux' }, NOTE_JOURS_EPREUVE),
      h('p', {}, h('strong', {}, e.reussite), ' ', resultatsEpreuve(e)),
      h('p', { className: 'doux' }, NOTE_ANCIENNES_EPREUVES)],
    h('p', {}, h('span', { className: 'actions-parent' }, bouton, erreur)));
}

// Formulaire d'ajustement d'Étoiles (#291) : un nombre, un commentaire obligatoire, « Ajouter » ou « Retirer ».
function formulaireEtoiles(contexte) {
  const nombre = h('input', { type: 'number', min: '1', max: '1000', step: '1', value: '1', ariaLabel: 'Nombre d’Étoiles' });
  const commentaire = h('input', { type: 'text', maxLength: 200, placeholder: 'Pourquoi ? (obligatoire)', ariaLabel: 'Commentaire', size: 28 });
  const erreur = h('span', { className: 'erreur', role: 'alert' });
  const envoyer = (signe) => async (e) => {
    const bouton = e.currentTarget;
    bouton.disabled = true;
    erreur.textContent = '';
    try { await api(`eleves/${contexte.slug}/parent/etoiles`, { method: 'POST', body: { delta: signe * Number(nombre.value), commentaire: commentaire.value } }); await contexte.recharger(); }
    catch (err) { erreur.textContent = err.message; bouton.disabled = false; }
  };
  return h('p', { className: 'actions-parent' }, nombre, commentaire,
    h('button', { className: 'secondaire', type: 'button', onclick: envoyer(1) }, 'Ajouter'),
    h('button', { className: 'secondaire', type: 'button', onclick: envoyer(-1) }, 'Retirer'), erreur);
}

function actionParent(contexte, libelle, url, q, corps = () => ({})) {
  const erreur = h('span', { className: 'erreur', role: 'alert' });
  const bouton = h('button', { className: 'secondaire', type: 'button', onclick: async () => {
    bouton.disabled = true;
    try { await api(url, { method: 'POST', body: { lecon: q.lecon, page: q.page, id: q.id, ...corps() } }); await contexte.recharger(); }
    catch (e) { erreur.textContent = e.message; bouton.disabled = false; }
  } }, libelle);
  return h('span', { className: 'actions-parent' }, bouton, erreur);
}
// « Signaler » côté parent : une raison de la liste fermée du Kit (comme pour l'Élève), auteur parent.
function signalerParent(contexte, q) {
  const raison = h('select', { ariaLabel: 'Raison du signalement' }, RAISONS_SIGNALEMENT.map((r) => h('option', { value: r.id }, r.libelle)));
  return h('span', { className: 'actions-parent' }, raison, ' ',
    actionParent(contexte, 'Signaler', `eleves/${contexte.slug}/parent/signalements`, q, () => ({ raison: raison.value })));
}
// Motif d'une Question suspecte, en mots.
const motifSuspect = (m) => (m.type === 'reponse-fausse-sure'
  ? `Même réponse fausse « ${m.choisie} » choisie « sûr » à ${m.jours} jours différents, alors qu’un Objectif qu’elle couvre est Retenu.`
  : `La Variante ${m.variante + 1} est ratée ${m.ratees} fois sur ${m.reponses}, la Question d’origine ${m.origine.ratees} sur ${m.origine.reponses}.`);

// Tendance des Matières à soutenir (#247) : pour chacune, le dernier bulletin en tête, puis semaine par semaine la notion
// vue au Point et son diagnostic, les notions fragiles, les interros photographiées et leurs erreurs, et ses Leçons par
// chapitre. Un repère quand le Point est raté (sous 80 %) deux semaines de suite. Jamais de comparaison ni de note inventée.
const semaineLisible = (semaine) => `Semaine ${Number(semaine.split('-W')[1])}`;
// Le diagnostic d'une notion du Point (#296), en mots : « 3 justes sur 4 », « en attente » ou « non testée ». Aucune note.
const texteDiagnostic = ({ etat, justes, repondues }) => (etat === 'resultat' ? `${pluriel(justes, 'juste')} sur ${repondues}` : etat === 'non-testee' ? 'non testée' : 'en attente');
function tendanceParent(tendance) {
  if (!tendance.length) return h('p', { className: 'doux' }, 'Aucune Matière à soutenir : coche-en dans « Bulletin et Matières à soutenir » pour suivre leur tendance ici.');
  return h('div', { className: 'tendance-parent' }, tendance.map((m) => h('article', { className: 'tendance-matiere', style: styleLigne(m.categorie) },
    h('h5', {}, m.categorie),
    m.deuxSemainesRatees && h('p', { className: 'repere-deux-semaines', role: 'note' }, h('strong', {}, '⚠️ Point raté deux semaines de suite'), ' (moins de 80 %). C’est le moment d’en parler avec lui, ou avec son école.'),
    !m.bulletin && !m.semaines.length
      ? h('p', { className: 'doux' }, 'Pas encore de bulletin ni de Point de la semaine pour cette matière.')
      : [m.bulletin
        ? h('p', { className: 'tendance-bulletin' }, h('strong', {}, 'Dernier bulletin'), ' ', h('span', { className: 'doux' }, `(${new Date(m.bulletin.date).toLocaleDateString('fr-BE')})`), ' : ',
          h('span', { className: 'resultat' }, m.bulletin.resultat || '—'),
          m.bulletin.competences.length > 0 && [h('br'), `Compétences en échec : ${m.bulletin.competences.join(' ; ')}`])
        : h('p', { className: 'doux' }, 'Pas de bulletin enregistré pour cette matière.'),
      m.semaines.length
        ? h('dl', { className: 'tendance-semaines' }, m.semaines.map((w) => [h('dt', {}, semaineLisible(w.semaine)), h('dd', {}, w.notion, h('br'),
          h('span', { className: w.diagnostic.etat === 'resultat' ? '' : 'doux' }, texteDiagnostic(w.diagnostic)))]))
        : h('p', { className: 'doux' }, 'Pas encore de Point de la semaine pour cette matière.')],
    m.fragiles.length > 0 && [h('p', {}, h('strong', {}, 'Encore fragile en révision :')), h('ul', {}, m.fragiles.map((o) => avecLecon(o.texte, o)))],
    m.interros.length > 0 && [h('p', {}, h('strong', {}, 'Interros photographiées :')), h('ul', {}, m.interros.map((i) => h('li', {},
      h('a', { href: `#/apercu/${i.lecon}`, className: 'lien-lecon' }, i.titre), ` (${semaineLisible(i.semaine)}) : `,
      i.ratees === null ? 'pas encore de quiz' : i.ratees ? `${pluriel(i.ratees, 'erreur')} au premier quiz` : 'aucune erreur au premier quiz')))],
    m.lecons.length > 0 && h('details', { className: 'tendance-lecons' }, h('summary', {}, `Ses Leçons par chapitre (${m.lecons.length})`),
      h('ul', {}, m.lecons.map((l) => h('li', {}, h('a', { href: `#/apercu/${l.id}`, className: 'lien-lecon' }, l.titre), ' : Maîtrise ',
        l.palier ? PALIERS_DE_MAITRISE[l.palier].mot : 'pas encore évaluée',
        l.dateControle && `, contrôle le ${new Date(`${l.dateControle}T12:00`).toLocaleDateString('fr-BE')}`)))))));
}

// La Leçon suggérée après une lacune (#297) et son issue, sans reproche : « suivie » ou « pas suivie, expirée ».
const texteSuggestion = ({ date, issue }) => `Leçon suggérée le ${new Date(date).toLocaleDateString('fr-BE')} : ${issue === 'suivie' ? 'suivie' : issue === 'expiree' ? 'pas suivie, expirée' : 'en cours'}`;

// Diagnostic des questions du Point (#292, #296) de chaque matière vue, soutenue ou non, semaine par semaine : « x justes
// sur y », « en attente » ou « non testée ». Ni note ni comparaison. Rien quand aucun Point n'a de questions préparées.
function diagnosticsParent(diagnostics) {
  if (!diagnostics.length) return null;
  return h('section', { className: 'diagnostics-point' },
    h('h5', {}, 'Questions du Point, matière par matière'),
    h('dl', { className: 'tendance-semaines' }, diagnostics.map((d) => [h('dt', {}, semaineLisible(d.semaine)),
      h('dd', { style: styleLigne(d.categorie) }, `${d.categorie} : ${d.notion}`, h('br'), h('span', { className: d.etat === 'resultat' ? '' : 'doux' }, texteDiagnostic(d)),
        d.suggestion && [h('br'), h('span', { className: 'doux' }, texteSuggestion(d.suggestion))])])));
}

// Absences relevées au Point de la semaine (#268) : ce que le journal en dit, semaine par semaine, sans reproche ni
// geste demandé à l'Élève. Rien quand le journal n'en note aucune.
function absencesParent(semaines) {
  if (!semaines.length) return null;
  return h('section', { className: 'absences-point' },
    h('h5', {}, 'Absences notées dans son journal de classe'),
    h('p', { className: 'doux' }, 'Recopiées de son journal. Rien à rattraper pour lui : ces cours ne comptent pas comme non vus.'),
    h('dl', { className: 'tendance-semaines' }, semaines.map((w) => [h('dt', {}, semaineLisible(w.semaine)), h('dd', {},
      h('span', { ariaHidden: 'true' }, dansLOrdre(w.absences).map(texteCreneau).join(', ')), h('span', { className: 'lecteur-seul' }, creneauxLus(w.absences)))])));
}

// Veille des matières (#250) : Matière à surveiller (non soutenue) et Chapitre en difficulté (Leçon d'une Matière à
// soutenir), sur 3 semaines, toutes sources. La raison en clair ; rien ne bascule sans le parent. « Ignorer » masque
// l'alerte jusqu'à une nouvelle erreur.
function alertesParent(alertes = { matieres: [], chapitres: [] }, contexte) {
  const { matieres = [], chapitres = [] } = alertes ?? {};
  if (!matieres.length && !chapitres.length) return h('p', { className: 'doux' }, 'Rien à signaler sur les 3 dernières semaines : les réponses aux questions du Point et des Révisions du jour sont assez bonnes, ou trop peu nombreuses pour juger.');
  const erreur = h('p', { className: 'erreur', role: 'alert' });
  const agir = (fn) => async (e) => {
    e.target.disabled = true;
    try { await fn(); await contexte.recharger(); } catch (err) { erreur.textContent = err.message; e.target.disabled = false; }
  };
  const ignorer = (a) => h('button', { className: 'secondaire', onclick: agir(() => api(`eleves/${contexte.slug}/parent/alertes`, { method: 'POST', body: { cle: a.cle } })) }, 'Ignorer');
  return h('div', { className: 'alertes-parent' },
    matieres.map((a) => h('article', { className: 'alerte-veille', style: styleLigne(a.categorie) },
      h('h5', {}, `Matière à surveiller : ${a.categorie}`),
      h('p', {}, a.raison, '. Moins de 60 % de bonnes réponses : un signal, pas une note.'),
      h('div', { className: 'alerte-actions' },
        h('button', { onclick: agir(() => api(`eleves/${contexte.slug}/parent/matieres-a-soutenir`, { method: 'PUT', body: { categorie: a.categorie, soutenir: true } })) }, 'Passer en Matière à soutenir'),
        ignorer(a)))),
    chapitres.map((a) => h('article', { className: 'alerte-veille', style: styleLigne(a.categorie) },
      h('h5', {}, `Chapitre en difficulté en ${a.categorie}`),
      h('p', {}, a.raison, '. ', h('a', { href: `#/apercu/${a.lecon}`, className: 'lien-lecon' }, 'Voir la Leçon')),
      h('div', { className: 'alerte-actions' }, ignorer(a)))),
    erreur);
}

// Bulletin et Matières à soutenir (#244) : le parent dépose une photo ou un PDF, l'agent en tire un relevé par matière
// en arrière-plan, le parent le relit et le corrige, puis l'enregistre. Rien n'est enregistré sans lui ; un relevé raté
// laisse tout saisir à la main. Les résultats restent tels qu'écrits sur le bulletin (jamais convertis).
const FORMES_RESULTAT = [['points', 'Points'], ['appreciation', 'Appréciation'], ['lettre', 'Lettre'], ['couleur', 'Couleur']];
const matiereVide = (categories) => ({ intitule: '', categorie: categories.at(-1), resultat: { forme: 'appreciation', valeur: '' }, competences: [], remarques: '' });
const texteResultat = ({ forme, valeur, sur }) => (forme === 'points' ? `${valeur ?? '?'}${sur ? ` / ${sur}` : ''}` : valeur || '—');
const lignesCompetences = (competences) => competences.map((c) => `${c.intitule}${c.appreciation ? ` : ${c.appreciation}` : ''}`).join('\n');
const competencesDesLignes = (texte) => texte.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const i = l.lastIndexOf(' : ');
  return i > 0 ? { intitule: l.slice(0, i).trim(), appreciation: l.slice(i + 3).trim() } : { intitule: l, appreciation: '' };
});

// Champ fichier (#242) : le champ natif, visuellement caché mais atteignable au clavier, et son étiquette en bouton
// secondaire ; les noms des fichiers choisis s'affichent dessous.
function choixFichiers(champ, libelle) {
  champ.className = 'champ-fichier';
  const noms = h('span', { className: 'doux noms-fichiers', ariaLive: 'polite' });
  champ.addEventListener('change', () => { noms.textContent = [...champ.files].map((f) => f.name).join(', '); });
  return [champ, h('label', { htmlFor: champ.id, className: 'bouton-fichier' }, libelle), noms];
}
function bulletinParent(contexte) {
  const zone = h('div', { className: 'bulletin-parent' });
  const url = `eleves/${contexte.slug}/parent/bulletins`;
  let etat = null;
  let brouillon = null; // relevé en cours de relecture : { releve, soutenir }
  const charger = async () => {
    try { etat = await api(url); } catch (e) { zone.replaceChildren(h('p', { className: 'erreur', role: 'alert' }, e.message)); return; }
    if (etat.releve?.etat === 'pret' && !brouillon) brouillon = { releve: structuredClone(etat.releve.releve), soutenir: new Set(etat.proposees) };
    dessiner();
    if (etat.releve?.etat === 'en-cours') setTimeout(() => zone.isConnected && charger(), 3000);
  };

  const soutien = () => h('fieldset', { className: 'matieres-soutenir' },
    h('legend', {}, 'Matières à soutenir'),
    h('p', { className: 'doux' }, 'Coche les matières où l’aider en plus. Un bulletin enregistré les met à jour ; tu peux toujours changer.'),
    h('div', { className: 'cases-matieres' }, etat.categories.filter((c) => c !== 'Autre').map((c) => h('label', {},
      h('input', { type: 'checkbox', checked: etat.matieresASoutenir.includes(c), onchange: async (e) => {
        try { etat = { ...etat, ...await api(`eleves/${contexte.slug}/parent/matieres-a-soutenir`, { method: 'PUT', body: { categorie: c, soutenir: e.target.checked } }) }; }
        catch (err) { e.target.checked = !e.target.checked; zone.querySelector('.erreur')?.replaceChildren(err.message); }
      } }), ` ${c}`))));

  // Prérequis acquis (#279) : cochés, les Bilans à venir sautent le niveau d'avant ; les Bilans déjà faits ne changent pas.
  const prerequis = () => h('fieldset', { className: 'prerequis-acquis' },
    h('legend', {}, PREREQUIS_ACQUIS.titre),
    h('p', { className: 'doux' }, insecables(PREREQUIS_ACQUIS.explication)),
    h('label', {},
      h('input', { type: 'checkbox', checked: Boolean(contexte.profil.prerequisAcquis), onchange: async (e) => {
        try {
          const profil = await api(`eleves/${contexte.slug}`, { method: 'PUT', body: { prerequisAcquis: e.target.checked } });
          contexte.profil.prerequisAcquis = profil.prerequisAcquis;
        } catch (err) { e.target.checked = !e.target.checked; zone.querySelector('.erreur')?.replaceChildren(err.message); }
      } }), ` ${PREREQUIS_ACQUIS.caseACocher}`));

  const depot = () => {
    const fichiers = h('input', { id: 'bulletin-fichiers', type: 'file', multiple: true, accept: '.pdf,image/*' });
    const erreur = h('p', { className: 'erreur', role: 'alert' });
    return h('div', { className: 'bulletin-depot' },
      h('p', {}, 'Photo ou PDF du bulletin (une ou plusieurs pages)'), ...choixFichiers(fichiers, '📎 Choisir la photo ou le PDF'),
      h('p', {}, h('button', { onclick: async (e) => {
        if (!fichiers.files.length) { erreur.textContent = 'Choisis d’abord la photo ou le PDF du bulletin.'; return; }
        e.target.disabled = true;
        try {
          const envoi = await encoderFichiers(fichiers.files);
          await api(url, { method: 'POST', body: { fichiers: envoi } });
          brouillon = null;
          await charger();
        } catch (err) { erreur.textContent = err.message; e.target.disabled = false; }
      } }, 'Lire le bulletin'), ' ',
      h('button', { className: 'secondaire', onclick: () => { brouillon = { releve: { echelle: '', matieres: [matiereVide(etat.categories)] }, soutenir: new Set() }; dessiner(); } }, 'Saisir à la main')),
      erreur);
  };

  const relecture = () => {
    const { releve, soutenir } = brouillon;
    const erreur = h('p', { className: 'erreur', role: 'alert' });
    const champ = (libelle, el) => h('label', { className: 'champ-bulletin' }, h('span', {}, libelle), el);
    const lignes = releve.matieres.map((m, i) => h('li', { className: 'matiere-releve' },
      h('div', { className: 'matiere-releve-tete' },
        champ('Matière (comme sur le bulletin)', h('input', { value: m.intitule, required: true, oninput: (e) => (m.intitule = e.target.value) })),
        champ('Catégorie', h('select', { onchange: (e) => (m.categorie = e.target.value) }, etat.categories.map((c) => h('option', { value: c, selected: c === m.categorie }, c))))),
      h('div', { className: 'matiere-releve-tete' },
        champ('Forme du résultat', h('select', { onchange: (e) => { m.resultat = { forme: e.target.value, valeur: e.target.value === 'points' ? null : '' }; dessiner(); } },
          FORMES_RESULTAT.map(([v, l]) => h('option', { value: v, selected: v === m.resultat.forme }, l)))),
        m.resultat.forme === 'points'
          ? [champ('Points', h('input', { type: 'number', step: 'any', value: m.resultat.valeur ?? '', oninput: (e) => (m.resultat.valeur = e.target.value === '' ? null : Number(e.target.value)) })),
            champ('Sur', h('input', { type: 'number', step: 'any', min: 1, value: m.resultat.sur ?? '', oninput: (e) => (m.resultat.sur = e.target.value === '' ? undefined : Number(e.target.value)) })),
            champ('Seuil de réussite', h('input', { type: 'number', step: 'any', value: m.resultat.seuil ?? '', oninput: (e) => (m.resultat.seuil = e.target.value === '' ? undefined : Number(e.target.value)) }))]
          : champ('Résultat (tel qu’écrit)', h('input', { value: m.resultat.valeur, placeholder: 'Acquis, En cours d’acquisition…', oninput: (e) => (m.resultat.valeur = e.target.value) }))),
      champ('Compétences en échec (une par ligne : compétence : appréciation)', h('textarea', { rows: 2, value: lignesCompetences(m.competences), oninput: (e) => (m.competences = competencesDesLignes(e.target.value)) })),
      champ('Remarques du professeur', h('textarea', { rows: 2, value: m.remarques, oninput: (e) => (m.remarques = e.target.value) })),
      h('button', { className: 'secondaire', onclick: () => { releve.matieres.splice(i, 1); dessiner(); } }, `Retirer ${m.intitule || 'cette matière'}`)));
    return h('div', { className: 'bulletin-relecture' },
      h('h5', {}, 'Relis et corrige le relevé'),
      h('p', { className: 'doux' }, 'Vérifie chaque matière avec le bulletin sous les yeux : l’agent peut mal lire. Rien n’est enregistré tant que tu n’as pas confirmé.'),
      releve.echelle && h('p', {}, h('strong', {}, 'Échelle du bulletin : '), releve.echelle),
      h('ol', { className: 'releve-matieres' }, lignes),
      h('p', {}, h('button', { className: 'secondaire', onclick: () => { releve.matieres.push(matiereVide(etat.categories)); dessiner(); } }, 'Ajouter une matière')),
      h('fieldset', { className: 'matieres-soutenir' }, h('legend', {}, 'Matières à soutenir après ce bulletin'),
        h('p', { className: 'doux' }, 'Pré-cochées : un résultat sous le seuil du bulletin ou une compétence « Non acquis ». « Non évalué » ne compte jamais comme un échec. C’est toi qui décides.'),
        h('div', { className: 'cases-matieres' }, etat.categories.filter((c) => c !== 'Autre').map((c) => h('label', {},
          h('input', { type: 'checkbox', checked: soutenir.has(c), onchange: (e) => (e.target.checked ? soutenir.add(c) : soutenir.delete(c)) }), ` ${c}`)))),
      h('p', {}, h('button', { onclick: async (e) => {
        if (releve.matieres.some((m) => !m.intitule.trim())) { erreur.textContent = 'Chaque matière a besoin de son nom.'; return; }
        e.target.disabled = true;
        try { await api(url, { method: 'PUT', body: { releve, soutenir: [...soutenir] } }); brouillon = null; await charger(); }
        catch (err) { erreur.textContent = err.message; e.target.disabled = false; }
      } }, 'Enregistrer le bulletin'), ' ',
      h('button', { className: 'secondaire', onclick: () => { brouillon = null; dessiner(); } }, 'Annuler')),
      erreur);
  };

  const historique = () => (etat.bulletins.length
    ? h('div', { className: 'bulletins-precedents' }, h('h5', {}, 'Bulletins enregistrés'), etat.bulletins.map((b) => h('details', {},
      h('summary', {}, `Bulletin du ${new Date(b.date).toLocaleDateString('fr-BE')} · ${pluriel(b.releve.matieres.length, 'matière')}`),
      b.releve.echelle && h('p', { className: 'doux' }, `Échelle : ${b.releve.echelle}`),
      h('ul', {}, b.releve.matieres.map((m) => h('li', {}, h('strong', {}, m.intitule), ` (${m.categorie}) : ${texteResultat(m.resultat)}`,
        m.competences.length > 0 && [h('br'), `Compétences : ${m.competences.map((c) => `${c.intitule}${c.appreciation ? ` (${c.appreciation})` : ''}`).join(' ; ')}`],
        m.remarques && [h('br'), h('span', { className: 'doux' }, `« ${m.remarques} »`)]))))))
    : h('p', { className: 'doux' }, 'Aucun bulletin enregistré pour l’instant.'));

  // Bilans (#245) : un par Matière à soutenir ; un niveau sans liste d'attendus se rabat sur le bulletin, et on le dit.
  // Les Bilans au même état sont regroupés sur une ligne ; ceux sans liste d'attendus aussi.
  const bilans = () => {
    if (!(etat.bilans?.length > 0)) return null;
    const groupes = [
      ['Bilan proposé sur son accueil', etat.bilans.filter((b) => !b.lecon)],
      ['Bilan commencé', etat.bilans.filter((b) => b.lecon && !b.fait)],
      ['Bilan fait, les notions ratées sont devenues ses Objectifs', etat.bilans.filter((b) => b.lecon && b.fait)],
    ].filter(([, liste]) => liste.length);
    const replis = etat.bilans.filter((b) => b.repli).map((b) => b.categorie);
    return h('div', { className: 'bilans-parent' },
      h('h5', {}, '🧭 Bilans'),
      h('ul', {}, groupes.map(([texte, liste]) => h('li', {}, h('strong', {}, liste.map((b) => b.categorie).join(', ')), ` : ${texte}.`))),
      replis.length > 0 && h('p', { className: 'doux' }, `Pas encore de liste d’attendus pour son niveau en ${replis.join(', ')} : le Bilan s’appuie seulement sur le bulletin.`));
  };

  const dessiner = () => {
    const r = etat.releve?.etat;
    zone.replaceChildren(...garder([
      soutien(),
      prerequis(),
      h('p', { className: 'erreur', role: 'alert' }),
      brouillon ? relecture()
        : r === 'en-cours' ? h('p', { role: 'status' }, 'Lecture du bulletin en cours, en général moins d’une minute. Tu peux quitter cet écran : le relevé t’attendra ici.')
          : [r === 'echec' && h('p', { className: 'erreur', role: 'alert' }, 'Le bulletin n’a pas pu être lu (photo floue, page coupée ou format inattendu). Réessaie avec une photo plus nette, ou saisis le relevé à la main.'), depot()],
      historique(),
      bilans()]));
  };
  zone.append(h('p', { className: 'doux' }, 'Chargement du bulletin…'));
  charger();
  return zone;
}

// Rappel dans le calendrier du parent (#155) : le parent règle l'heure de chaque moment, puis télécharge un fichier
// iCalendar généré par le serveur, à importer dans son propre calendrier. Sans moment choisi par l'Élève, on l'explique.
function rappelCalendrier(profil, etat) {
  const zone = h('div', {});
  const libelle = (id) => etat.choix.find((c) => c.id === id).libelle;
  const dessiner = () => {
    const avecHeure = etat.moment && etat.moment in etat.heures;
    zone.replaceChildren(...garder([
      h('p', { className: 'doux' }, 'Le fichier se génère ici, sur cet appareil : rien n’est envoyé ni hébergé. Tu l’ouvres dans ton calendrier, qui te préviendra à l’heure choisie.'),
      h('div', { className: 'rappel-heures' }, Object.entries(etat.heures).map(([id, heure]) => h('label', {},
        `${libelle(id)} `,
        h('input', { type: 'time', value: heure, required: true, onchange: async (e) => {
          if (!e.target.value) { e.target.value = etat.heures[id]; return; }
          Object.assign(etat, await api(`eleves/${profil.slug}/moment/heures`, { method: 'PUT', body: { heures: { [id]: e.target.value } } }));
          dessiner();
        } })))),
      avecHeure
        ? [h('p', {}, `${profil.pseudo} a choisi : ${libelle(etat.moment).toLowerCase()}, à ${etat.heures[etat.moment].replace(':', ' h ')}.`),
          h('a', { className: 'bouton', href: `/api/eleves/${profil.slug}/moment/calendrier.ics`, download: `rappel-${profil.slug}.ics` }, 'Télécharger le fichier calendrier')]
        : h('p', {}, `${profil.pseudo} n’a pas encore choisi son moment de révision (l’appli le lui propose après l’Objectif du jour). Il n’y a donc pas de fichier à télécharger pour l’instant.`)]));
  };
  dessiner();
  return zone;
}

async function ecranParent(profil) {
  const agregats = await api(`eleves/${profil.slug}/parent`);
  const moment = await api(`eleves/${profil.slug}/moment/heures`);
  const contexte = { slug: profil.slug, profil, moment, recharger: () => ecranParent(profil) };
  montrer(
    h('h2', { className: 'vue-parent-titre' }, `👪 Vue parent : ${profil.pseudo}`),
    h('p', {}, h('button', { className: 'secondaire', onclick: () => (location.hash = '#/profil') }, '← Profil')),
    h('nav', { className: 'sommaire-parent', 'aria-label': 'Sommaire de la Vue parent' },
      BLOCS_PARENT.map(({ id, titre }) => h('a', { href: '#/parent', onclick: allerAuBloc(id) }, titre))),
    BLOCS_PARENT.map(({ id, titre }) => h('section', { className: 'bloc-parent', id: `bloc-${id}`, tabIndex: -1 },
      h('h3', {}, titre),
      SECTIONS_PARENT.filter((section) => section.bloc === id).map((section) => sectionParent(section, agregats, contexte)))));
}

// Étoiles d'une Leçon : « ⭐ n » en Leçon libre, « ☆☆☆ » en Leçon de révision (voir morceauxRecompensesLecon).
const recompensesLecon = (l) => h('span', { className: 'etoiles' },
  morceauxRecompensesLecon(l).map(({ texte, titre, classe }) => h('span', { className: classe, title: titre },
    // Un emoji qui porte un sens garde un nom textuel : « Pages réussies : 3 », « Quiz réussi : obtenue »
    titre ? nommer(texte, `${titre} : ${texte.replace(/\D+/g, '') || (classe === 'pleine' ? 'obtenue' : 'pas encore')}`) : texte)));

// Lien « ← Mes leçons » des en-têtes d'écran et de la carte d'attente.
const retourAccueil = () => h('a', { className: 'retour-accueil', href: '#/' }, '← Mes leçons');

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
// Espaces insécables du français autour des guillemets et devant : ; ? !, pour qu'un retour à la ligne n'en isole
// jamais un (« Dire « stop » calmement », « Troie : mythe ou réalité ? »). Le texte vient du prof ou de l'Élève.
const insecables = (texte) => texte.replace(/« /g, '«\u00a0').replace(/ ([»:;?!])/g, '\u00a0$1');

// Accueil : chaque Leçon est une ligne du réseau, à la couleur de sa Catégorie (celle du Kit), et ses Objectifs
// en sont les stations. L'état d'un Objectif se lit à la forme de sa station : vide (pas encore évalué), hachurée
// (à confirmer), blanche (atteint), verte (Retenu). Le terminus « Acquis » s'allume au palier de Maîtrise Acquis.
// La couleur de ligne d'une Catégorie, en style à poser sur ce qui la porte (carte, section, en-tête de Séance).
const styleLigne = (categorie) => `--ligne: var(--ligne-${cleCategorieCarte(categorie)})`;
const ETATS_STATION = [
  { cle: 'retenu', classe: 'retenue', libelle: 'Retenu' },
  { cle: 'atteint', classe: 'atteinte', libelle: 'atteint' },
  { cle: 'aConfirmer', classe: 'a-confirmer', libelle: 'à confirmer' },
];
const PAS_EVALUE = { classe: 'pas-encore', libelle: 'pas encore évalué' };
const etatStation = (objectif) => ETATS_STATION.find((e) => objectif[e.cle]) ?? PAS_EVALUE;
const station = (objectif, attrs = {}, ...enfants) => h('span', { className: `station ${etatStation(objectif).classe}`, ...attrs }, ...enfants);

function resumeObjectifs(objectifs) {
  const compte = (cle) => objectifs.filter((o) => o[cle]).length;
  const aConfirmer = compte('aConfirmer');
  return [`${compte('atteint')} sur ${pluriel(objectifs.length, 'Objectif')} atteints`, pluriel(compte('retenu'), 'Retenu'),
    aConfirmer && `${aConfirmer} à confirmer`].filter(Boolean).join(', ');
}

// Le trait est à la couleur de la Catégorie jusqu'à la dernière station atteinte, gris ensuite. La prochaine station
// (la première pas encore atteinte) est marquée sur la ligne quand l'Élève a une page à faire.
// `expliquer` : sur la carte de l'accueil, le terminus pas encore allumé devient un bouton qui ouvre « Pour allumer Acquis ».
function ligneLecon(l, { ici = false, expliquer = null } = {}) {
  const objectifs = l.objectifs ?? [];
  const acquis = l.maitrise?.palier === 'acquis';
  const terminus = !acquis && expliquer
    ? h('button', { type: 'button', className: 'terminus', ariaLabel: VERS_ACQUIS.terminus, title: VERS_ACQUIS.terminus, onclick: expliquer }, 'Acquis')
    : h('span', { className: `terminus${acquis ? ' allume' : ''}`, title: acquis ? `Maîtrise : ${l.maitrise.pourcentage} %` : undefined }, acquis ? 'Acquis ✓' : 'Acquis');
  if (!objectifs.length) return h('div', { className: 'ligne en-travaux' }, h('span', { className: 'travaux' }, 'Objectifs à venir'), terminus);
  const dernier = objectifs.findLastIndex((o) => o.atteint);
  const prochaine = ici ? objectifs.findIndex((o) => !o.atteint) : -1;
  return h('div', { className: 'ligne', role: 'img', ariaLabel: `${resumeObjectifs(objectifs)}${acquis ? ', Leçon acquise' : ''}` },
    objectifs.map((o, i) => [
      i > 0 && h('span', { className: `troncon${i <= dernier ? ' fait' : ''}` }),
      station(o, { title: `${o.texte} (${etatStation(o).libelle})`, className: `station ${etatStation(o).classe}${i === prochaine ? ' ici' : ''}` })]),
    h('span', { className: `troncon${acquis ? ' fait' : ''}` }), terminus);
}

// Leçon ouverte par le Point (#298) et jamais commencée : sans page, elle ne dit ni Niveau ni mot de Maîtrise, et son
// bouton est « Commencer ».
const pasCommencee = (l) => Boolean(l.point) && !l.pages?.length;
// Niveau et mot de Maîtrise d'une Leçon : rien tant qu'elle n'est pas commencée ; Acquis est dit par le terminus allumé, pas deux fois.
const niveauDeLecon = (l) => !pasCommencee(l) && l.niveauLecon && h('span', { className: 'niveau', title: 'Niveau de Leçon' }, `Niveau ${l.niveauLecon}`);
const motDeMaitrise = (l) => !pasCommencee(l) && l.maitrise?.palier !== 'acquis' && badgeMaitrise(l.maitrise);

function badgeMaitrise(maitrise) {
  if (!maitrise) return h('span', { className: 'maitrise' }, 'Pas encore évalué');
  const { classe, mot } = PALIERS_DE_MAITRISE[maitrise.palier];
  return h('span', { className: `maitrise ${classe}`, title: `Maîtrise : ${maitrise.pourcentage} %` }, mot);
}

// Ce que l'Élève trouvera en touchant Continuer : la page annoncée par le prof (Leçon libre), le quiz de la dernière
// page s'il n'est pas fait, ou rien de plus.
function prochaineStation(l) {
  const texte = !l.pages?.length ? 'Ta première page'
    : l.quizEnAttente ? 'Le quiz de ta page'
      : l.mode === 'libre' && l.ensuite ? l.ensuite : null;
  return texte && h('p', { className: 'prochaine' }, h('span', { className: 'libelle' }, 'Prochaine station\u00a0: '), insecables(texte));
}

const texteControle = (jours) => (jours === 0 ? "aujourd'hui" : jours === 1 ? 'demain' : `dans ${jours} jours`);
const controleAVenir = (l) => Number.isInteger(l.joursAvantControle) && l.joursAvantControle >= 0;

// enTete : la Leçon où l'Élève en était, posée en tête de l'accueil ; seul son Continuer est un bouton plein, les
// autres sont en contour à la couleur de leur ligne.
// `cartes` (#196) : { cartesLigne, son, slug, retourner } ; l'encart porte l'emplacement de la carte de la Leçon, sans
// quitter l'accueil. Sans `cartes` (badges illisibles), l'encart n'a pas d'emplacement.
function carteLecon(l, { enTete = false, cartes, archiver } = {}) {
  const objectifs = l.objectifs ?? [];
  const adresse = `#/lecon/${l.id}`;
  const details = objectifs.length > 0 ? h('details', { className: 'objectifs' },
    h('summary', {}, h('span', { className: 'voir' }, 'Voir les Objectifs'), h('span', { className: 'cacher' }, 'Cacher les Objectifs')),
    encartVersAcquis(l),
    h('ul', {}, objectifs.map((o) => h('li', {}, station(o), h('span', {}, o.texte, h('small', {}, etatStation(o).libelle)))))) : null;
  const corps = h('div', { className: 'lecon-corps' },
    h('div', { className: 'lecon-tete' },
      niveauDeLecon(l),
      h('h4', {}, h('a', { href: adresse }, insecables(l.titre))),
      motDeMaitrise(l),
      archiver && menuLecon(l, archiver)),
    ligneLecon(l, { ici: !!prochaineStation(l), expliquer: l.versAcquis && (() => montrerCheminVersAcquis(details)) }),
    h('div', { className: 'lecon-bas' },
      prochaineStation(l) ?? h('span', { className: 'prochaine' }),
      controleAVenir(l) && h('span', { className: 'controle' }, `📅 Contrôle ${texteControle(l.joursAvantControle)}`),
      l.terminee && h('span', { className: 'terminee' }, '🏁 Terminée'),
      recompensesLecon(l),
      h('a', { className: `bouton${enTete ? ' plein' : ''}`, href: adresse }, pasCommencee(l) ? 'Commencer' : 'Continuer')),
    details);
  return h('article', { className: `lecon${enTete ? ' en-tete' : ''}${cartes ? ' avec-carte' : ''}`, style: styleLigne(l.categorie) },
    corps, cartes && emplacementCarteLecon(l, cartes));
}

// Le terminus ouvre « Pour allumer Acquis ». Le contenu du panneau n'est focalisable qu'après son dépliage animé : le
// focus va à son résumé, juste au-dessus ; l'encart est ensuite amené dans la vue (sur mobile, il commence sous la carte
// de ligne), sans animation si l'Élève a demandé moins de mouvement.
function montrerCheminVersAcquis(details) {
  details.open = true;
  details.querySelector('summary').focus({ preventScroll: true });
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let attente;
  const amener = () => {
    details.removeEventListener('transitionend', finDepliage);
    clearTimeout(attente);
    details.querySelector('.vers-acquis')?.scrollIntoView({ block: 'nearest', behavior: calme ? 'auto' : 'smooth' });
  };
  // À la fin du dépliage (transition de hauteur de ::details-content), ou au plus tard après 0,7 s s'il n'y en a pas.
  const finDepliage = (e) => { if (e.propertyName === 'height') amener(); };
  details.addEventListener('transitionend', finDepliage);
  attente = setTimeout(amener, 700);
}

// Pour allumer Acquis : la règle en mots de l'Élève, puis ce qu'il peut faire aujourd'hui (lib/vers-acquis.js) ;
// à l'étape « rejouer », de quoi rejouer tout de suite les Questions prêtes (une seule consigne à la fois : à l'étape
// « quiz », le quiz passe d'abord, le menu ⋯ garde l'entrée). Rien pour une Leçon déjà Acquise ou sans Objectifs.
function encartVersAcquis(l) {
  const chemin = l.versAcquis;
  if (!chemin) return null;
  const etape = chemin.etape === 'rejouer' ? VERS_ACQUIS.etapes.rejouer(chemin.pretes) : VERS_ACQUIS.etapes[chemin.etape];
  // La règle montre la station pleine qu'elle décrit, dessinée comme sur la ligne (station Retenue).
  return h('div', { className: 'vers-acquis' },
    h('p', { className: 'vers-acquis-titre' }, VERS_ACQUIS.titre),
    h('p', {}, `${VERS_ACQUIS.regle.avant}\u00a0`, station({ atteint: true, retenu: true }, { ariaHidden: 'true' }), ` ${VERS_ACQUIS.regle.apres}`),
    h('p', { className: 'vers-acquis-etape' }, etape),
    chemin.etape === 'rejouer' && h('a', { className: 'bouton', href: `#/revisions/${encodeURIComponent(l.id)}` }, REJOUER.bouton));
}

// Menu ⋯ de la carte (#203) : un bouton de 44 px, nommé pour les lecteurs d'écran, qui ouvre un petit menu (« Archiver »).
// Il se ferme avec Échap (le focus revient au bouton), au toucher hors du menu et quand le focus en sort.
function menuLecon(l, archiver) {
  const bouton = h('button', { type: 'button', className: 'secondaire menu-lecon-bouton', ariaLabel: plusDActions(l.titre), title: 'Plus d’actions', onclick: () => (liste.hidden ? ouvrir() : fermer()) }, '⋯');
  bouton.setAttribute('aria-haspopup', 'menu');
  bouton.setAttribute('aria-expanded', 'false');
  const archive = h('button', { type: 'button', role: 'menuitem', className: 'secondaire archiver-lecon', onclick: () => { fermer(); archiver(l); } }, ARCHIVER.menu);
  // Rejouer les questions : celles qui peuvent faire avancer la Leçon aujourd'hui ; sans Question prête, l'entrée dit
  // pourquoi elle attend, selon l'étape (un quiz à réussir d'abord, demain, ou plus tard).
  const pretes = l.versAcquis?.pretes ?? 0;
  const rejouer = l.versAcquis && h('button', { type: 'button', role: 'menuitem', className: 'secondaire', ariaDisabled: pretes ? undefined : 'true',
    onclick: () => { if (!pretes) return; fermer(); location.hash = `#/revisions/${encodeURIComponent(l.id)}`; } },
  REJOUER.menu, !pretes && h('small', {}, REJOUER.attente[l.versAcquis.etape] ?? REJOUER.attente.bientot));
  // Ajouter la photo de sa leçon (#343) : le sélecteur de fichiers s'ouvre, puis le prof lit le document.
  const photos = champPhotos((fichiers) => ajouterPhotoALecon(l, fichiers), { className: 'photo-lecon-champ' });
  const photo = h('button', { type: 'button', role: 'menuitem', className: 'secondaire ajouter-photo', onclick: () => { fermer(); photos.click(); } }, PHOTO_LECON.menu);
  const liste = h('div', { className: 'menu-lecon-liste', role: 'menu', ariaLabel: plusDActions(l.titre), hidden: true }, rejouer, photo, archive);
  const boite = h('div', { className: 'menu-lecon' }, bouton, photos, liste);
  const dehors = (e) => { if (!boite.isConnected) return retirer(); if (!boite.contains(e.target)) fermer(); };
  const touche = (e) => { if (e.key === 'Escape') { fermer(); bouton.focus(); } };
  const sorti = (e) => { if (e.relatedTarget && !boite.contains(e.relatedTarget)) fermer(); };
  const retirer = () => { document.removeEventListener('pointerdown', dehors); boite.removeEventListener('keydown', touche); boite.removeEventListener('focusout', sorti); };
  function ouvrir() {
    liste.hidden = false;
    bouton.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', dehors);
    boite.addEventListener('keydown', touche);
    boite.addEventListener('focusout', sorti);
    (rejouer || archive).focus();
  }
  function fermer() {
    liste.hidden = true;
    bouton.setAttribute('aria-expanded', 'false');
    retirer();
  }
  return boite;
}

// Document source ajouté à une Leçon existante (#343) : le voile d'attente pendant le tour du prof, puis la Leçon.
// Un échec (format refusé, prof déjà au travail) se dit dans la carte, avec de quoi revenir.
async function ajouterPhotoALecon(l, fichiers) {
  const slug = pseudoCourant();
  const ecran = voileDeLEcran();
  const { voile } = ecran;
  voile.attendre({ sujet: l.titre, categorie: l.categorie, mode: l.mode, slug });
  try {
    await api(`eleves/${slug}/lecons/${l.id}/sources`, { method: 'POST', body: { fichiers: await encoderFichiers(fichiers) } });
    if (ecran.actif) location.hash = `#/lecon/${l.id}`;
  } catch (e) {
    if (!ecran.actif) return;
    voile.echouer({
      message: messageDEchec(e),
      reessayer: () => ajouterPhotoALecon(l, fichiers),
      revenir: () => voile.element.remove(),
      libelleRetour: 'Retour aux leçons',
    });
  }
}

// Confirmation en boîte de dialogue modale (#203), sur le modèle du Cadrage. Résout `true` (confirmer) ou `false`
// (refuser, ✕ ou Échap). `defaut` : le bouton qui a le focus à l'ouverture (« refuser » pour ce qui ne se défait pas).
function confirmerAction({ titre, texte, confirmer, refuser, defaut = 'confirmer', danger = false }) {
  return new Promise((resoudre) => {
    const fermer = (valeur) => { boite.close(); boite.remove(); resoudre(valeur); };
    const boite = h('dialog', { className: 'carte cadrage confirmation', oncancel: (e) => { e.preventDefault(); fermer(false); } },
      h('h2', { id: 'confirmation-titre' }, insecables(titre)),
      h('p', { id: 'confirmation-texte', className: 'confirmation-texte' }, texte),
      h('div', { className: 'cadrage-choix' },
        h('button', { className: 'secondaire', autofocus: defaut === 'refuser', onclick: () => fermer(false) }, refuser),
        h('button', { className: `secondaire${danger ? ' danger' : ''}`, autofocus: defaut === 'confirmer', onclick: () => fermer(true) }, confirmer)),
      h('button', { className: 'secondaire annuler', ariaLabel: 'Fermer', title: 'Fermer', onclick: () => fermer(false) }, '✕'));
    boite.setAttribute('aria-labelledby', 'confirmation-titre');
    boite.setAttribute('aria-describedby', 'confirmation-texte');
    app.append(boite);
    boite.showModal();
  });
}

// Message posé sur l'écran après un geste sur une Leçon (#203) : « Leçon rangée · Annuler » reste là le temps de s'en
// servir (jusqu'à ✕, à un autre écran ou au geste suivant) ; une erreur est une alerte, sans reproche.
let messageLecon = null;
const retirerMessageLecon = () => { messageLecon?.remove(); messageLecon = null; };
function afficherMessageLecon(texte, { action, alerte = false } = {}) {
  retirerMessageLecon();
  messageLecon = h('div', { className: 'message-lecon', role: alerte ? 'alert' : 'status' },
    h('span', { className: 'message-texte' }, texte),
    action && h('button', { type: 'button', className: 'secondaire', onclick: action.onclick }, action.libelle),
    h('button', { type: 'button', className: 'secondaire fermer', ariaLabel: 'Fermer ce message', title: 'Fermer', onclick: retirerMessageLecon }, '✕'));
  document.body.append(messageLecon);
}

// Archiver (#203) : confirmation, puis la carte quitte l'accueil et « Annuler » reste à portée. Rien n'est effacé.
async function rangerLecon(profil, l) {
  if (!(await confirmerAction({ titre: ARCHIVER.titre(l.titre), texte: ARCHIVER.texte, confirmer: ARCHIVER.confirmer, refuser: ARCHIVER.annuler }))) return;
  const url = `eleves/${profil.slug}/lecons/${l.id}`;
  try {
    await api(`${url}/archivage`, { method: 'POST' });
  } catch {
    return afficherMessageLecon(ECHEC_ARCHIVAGE, { alerte: true });
  }
  await route();
  afficherMessageLecon(ARCHIVER.rangee, { action: { libelle: ARCHIVER.defaire, onclick: () => restaurerLecon(profil, l) } });
}

async function restaurerLecon(profil, l) {
  try {
    await api(`eleves/${profil.slug}/lecons/${l.id}/restauration`, { method: 'POST' });
  } catch {
    return afficherMessageLecon(ECHEC_ARCHIVAGE, { alerte: true });
  }
  await route();
}

// Suppression définitive (#203), depuis la section « Archivées » seulement : la confirmation dit ce qui disparaît et
// « Garder » a le focus. Pas d'annulation ensuite.
async function supprimerLecon(profil, l) {
  if (!(await confirmerAction({ titre: SUPPRIMER.titre(l.titre), texte: SUPPRIMER.texte, confirmer: SUPPRIMER.confirmer, refuser: SUPPRIMER.garder, defaut: 'refuser', danger: true }))) return;
  try {
    await api(`eleves/${profil.slug}/lecons/${l.id}`, { method: 'DELETE' });
  } catch {
    return afficherMessageLecon(ECHEC_ARCHIVAGE, { alerte: true });
  }
  await route();
}

// Section « Archivées » (#203), repliée, sous « Mes leçons » et seulement s'il y en a : titre et Catégorie, « Restaurer »,
// et une suppression en retrait. Une Leçon archivée reste ouvrable par son titre.
let archiveesOuvertes = false;
function sectionArchivees(profil, archivees) {
  if (!archivees.length) return null;
  return h('details', { className: 'archivees', open: archiveesOuvertes, ontoggle: (e) => { archiveesOuvertes = e.target.open; } },
    h('summary', {}, h('span', {}, SECTION_ARCHIVEES.titre), h('span', { className: 'archivees-compte' }, `(${archivees.length})`)),
    h('ul', { className: 'archivees-liste' }, archivees.map((l) => h('li', {},
      h('div', { className: 'archivee-titre' }, h('a', { href: `#/lecon/${l.id}` }, insecables(l.titre)), h('small', {}, l.categorie)),
      h('div', { className: 'archivee-actions' },
        h('button', { type: 'button', className: 'secondaire', ariaLabel: restaurerNom(l.titre), onclick: () => restaurerLecon(profil, l) }, SECTION_ARCHIVEES.restaurer),
        h('button', { type: 'button', className: 'supprimer-lecon', ariaLabel: supprimerNom(l.titre), onclick: () => supprimerLecon(profil, l) }, SECTION_ARCHIVEES.supprimer))))));
}

// L'emplacement de carte de l'encart (#196), à trois états : le template « À découvrir » (aucune carte de ligne), le dos
// « Nouveau » (carte gagnée : la toucher ouvre la cérémonie ici ; pas cliquable tant qu'elle n'est pas composée), la
// carte de ligne retournable (retournée, rangée d'office). Redessiné sur place quand la cérémonie retourne la carte.
function emplacementCarteLecon(l, { cartesLigne, son, slug, retourner }) {
  const zone = h('div', { className: 'lecon-carte' });
  const dessiner = () => {
    const e = emplacementCarte(cartesLigne, l.id);
    if (e.etat === 'a-decouvrir') return zone.replaceChildren(carteLeconADecouvrir());
    const carte = { type: 'ligne', id: l.id };
    zone.dataset.cle = cleCarte(carte);
    if (e.etat === 'rangee') return zone.replaceChildren(carteLigne(e.carte, { surOuvrir: (el) => ceremonieSaisonARetourner(el, e.carte, { slug, retourner, apres: dessiner }) }));
    const c = { ...carte, cle: cleCarte(carte), medaillon: e.medaillon, ligne: e.carte, libelle: e.libelle };
    const dos = carteFaceCachee(c, () => ceremonie(c, { son, slug, retourner: (x) => { retourner(x); dessiner(); } }));
    zone.replaceChildren(dos);
  };
  dessiner();
  return zone;
}

// Une erreur à la place d'un bloc, annoncée comme une alerte, avec de quoi repartir (#169).
const blocErreur = (texte) => h('div', { className: 'bloc-erreur', role: 'alert' },
  h('p', { className: 'erreur' }, texte), h('button', { className: 'secondaire', onclick: () => route() }, 'Réessayer'));

// L'accueil lit cinq choses, chacune pour son compte. Les Leçons et les Révisions sont l'essentiel : en échec, une erreur
// avec « Réessayer » prend la place du bloc. Rythme, badges et moment sont accessoires : le bloc est omis ou dit en une phrase
// qu'il n'a pas pu s'afficher, sans bloquer l'Élève.
async function ecranAccueil(profil) {
  const lire = (chemin) => api(`eleves/${profil.slug}/${chemin}`);
  const lectures = await lireEnParallele({ lecons: lire('lecons'), revisions: lire('revisions'), rythme: lire('rythme'), badges: lire('badges'), moment: lire('moment'), archivees: lire('lecons?archivees=1'), point: lire('point'), programme: lire('programme'), recommandations: lire('recommandations') });
  const lecons = lectures.lecons.valeur ?? [];
  const archivees = lectures.archivees.valeur ?? []; // accessoire : en échec, la section est omise
  const { revisions: { valeur: revisions }, rythme: { valeur: rythme }, badges: { valeur: badges }, moment: { valeur: moment } } = lectures;
  if (badges) retenirRecompenses(profil, badges);
  barreNav(profil);
  // La cérémonie des cartes se joue ici, dans l'encart de la Leçon (#196) : le retournement met à jour les données déjà
  // lues et la pastille « Nouveau » de la navigation, sans nouvel appel.
  const cartes = badges && { cartesLigne: badges.cartesLigne ?? [], son: badges.son === true, slug: profil.slug, retourner: (c) => {
    carteRetournee(badges, c);
    retenirRecompenses(profil, badges);
    barreNav(profil);
  } };
  // « Où j'en étais ? » : la Leçon à la dernière activité la plus récente passe en tête, hors de sa Catégorie (#141).
  const enTete = lecons.reduce((recente, l) => (l.derniereActivite > recente.derniereActivite ? l : recente), lecons[0]);
  const parCategorie = Object.groupBy(lecons.filter((l) => l !== enTete), (l) => l.categorie);
  montrer(
    encadreRecommandations(lectures.recommandations.valeur?.recommandations, {
      h,
      ouvrir: (r) => ouvrirRecommandation(profil, r),
      jours: joursProposes(enJour(new Date())),
      // « Tu connais la date ? » (#345) : la date posée, sans tour du prof, et l'accueil se recalcule.
      poserDate: async (id, jour) => { await api(`eleves/${profil.slug}/lecons/${id}/controle`, { method: 'POST', body: { dateControle: jour } }); ecranAccueil(profil); }, // un échec remonte à l'encadré, qui le dit
      // « 📷 Ajoute la photo de ta leçon » : le sélecteur de fichiers, puis le même envoi que le menu de la Leçon (#343).
      ajouterPhoto: (id) => {
        const l = lecons.find((x) => x.id === id);
        if (!l) return;
        champPhotos((fichiers) => ajouterPhotoALecon(l, fichiers)).click();
      },
    }), // en tête : ton prof te recommande (#339), accessoire, omis en échec
    h('a', { className: 'bouton-interro', href: '#/interro' }, TEXTES_INTERRO.bouton), // toujours là, même encadré caché (#344)
    recapitulatifSemaine(profil, rythme?.recapitulatif),
    bandeauDuJour(profil, { calendrier: badges?.calendrier, rythme, revisions, moment }),
    encartPoint(lectures.point.valeur, { h }), // Point de la semaine (#246) : accessoire, omis en échec
    h('div', { className: 'lecons-tete' },
      h('h2', {}, 'Mes leçons'),
      // Une action en retrait, sauf quand le réseau est vide : c'est alors la seule chose à faire, et le seul bouton plein.
      h('button', { className: lectures.lecons.erreur || lecons.length ? 'bouton-nouvelle' : 'bouton-nouvelle plein', onclick: () => (location.hash = '#/nouvelle-lecon') }, '✨ Apprendre quelque chose de nouveau')),
    lectures.lecons.erreur && blocErreur('Tes leçons n’ont pas pu s’afficher. Ce n’est pas de ta faute : réessaie dans un instant.'),
    !lectures.lecons.erreur && lecons.length === 0 && h('div', { className: 'reseau-vide' },
      h('div', { className: 'ligne en-travaux' }, h('span', { className: 'travaux' }, 'Ton réseau est encore vide'), h('span', { className: 'terminus' }, 'Acquis')),
      h('p', {}, "Tu n'as pas encore de leçon. Touche « Apprendre quelque chose de nouveau » pour ouvrir ta première ligne.")),
    enTete && h('section', { className: 'categorie reprise', style: styleLigne(enTete.categorie) },
      h('h3', {}, 'Tu en étais là', h('span', { className: 'reprise-categorie' }, `· ${enTete.categorie}`)),
      carteLecon(enTete, { enTete: true, cartes, archiver: (x) => rangerLecon(profil, x) })),
    h('div', { className: 'reseau' }, [...new Set([...config.categories, ...Object.keys(parCategorie)])].filter((c) => parCategorie[c]).map((c) => h('section', {
      className: `categorie${parCategorie[c].length > 1 ? ' etendue' : ''}`, style: styleLigne(c) },
    h('h3', {}, c),
    h('div', { className: 'lecons-grille' }, parCategorie[c].map((l) => carteLecon(l, { cartes, archiver: (x) => rangerLecon(profil, x) })))))),
    // Programme (#280) : sous les Leçons, seulement si le niveau a une liste d'attendus ; accessoire, omis en échec.
    lectures.programme.valeur?.matieres?.length && h('a', { className: 'bouton-programme', href: lienProgramme() }, TEXTES_PROGRAMME.bouton),
    sectionArchivees(profil, archivees));
}

// Le bandeau du jour (#192) : le salut et le lien vers Mes badges, la Série de jours (#75), l'Objectif du jour avec
// ce qui a été gagné aujourd'hui (Étoiles, Paliers de Badge) et le Moment de révision, et les Révisions du
// jour (#66). Les sept jours d'avant sont dans le calendrier de Mes badges, les contrôles sur les cartes de Leçon. Aucun score.
const JOURS_ABREGES = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
const enJour = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const jourPlus = (jour, n) => { const d = new Date(`${jour}T12:00:00`); d.setDate(d.getDate() + n); return enJour(d); };
const ETATS_JOUR = { vide: '', pale: 'travaillé', plein: 'Objectif du jour atteint' };

// Un jour en tampon, seule façon de dessiner un jour : le calendrier de Mes badges.
// Une journée : { jour, etat, joker, gains… }, celle du calendrier du serveur ou jourSansRien. classeJour porte l'état
// (vide, pâle, plein), aujourd'hui et futur ; lectureJour le dit en mots, le tampon étant muet.
// `debut` (calendrier de Mes badges) : le premier Jour de l'Élève ; un jour d'avant est neutre (« avant »), sans le
// contour en tirets d'un jour vide, pour ne pas se lire comme un jour manqué.
const classeJour = ({ jour, etat }, aujourdhui, debut = '') => `jour ${etat}${jour === aujourdhui ? ' aujourdhui' : ''}${jour > aujourdhui ? ' futur' : ''}${jour < debut ? ' avant' : ''}`;
const lectureJour = (nom, { jour, etat, joker, repare }, aujourdhui, debut = '') => [nom, jour === aujourdhui && "aujourd'hui", jour < debut ? 'avant ton premier jour' : ETATS_JOUR[etat], joker && 'protégé par un joker', repare && 'jour réparé'].filter(Boolean).join(', ');
// Sans `jour`, un tampon muet : la légende du calendrier.
const tamponJour = ({ jour, joker, repare }) => h('span', { className: 'tampon', ariaHidden: 'true' }, jour ? String(Number(jour.slice(8))) : '', joker && h('span', { className: 'joker' }, '🛡️'), repare && h('span', { className: 'joker' }, '🩹'));

// Mon moment de révision (#154) : une liste fermée de moments, proposée une fois par jour après l'Objectif du jour
// atteint (`aProposer`), puis rappelée dans le bandeau ; l'Élève peut le changer ou le retirer, sans être relancé.
function momentDeRevision(profil, etat) {
  const libelle = (id) => etat.choix.find((c) => c.id === id)?.libelle;
  const zone = h('div', { className: 'moment-revision' });
  const enregistrer = async (moment) => {
    Object.assign(etat, await api(`eleves/${profil.slug}/moment`, { method: 'PUT', body: { moment } }));
    dessiner(false);
  };
  const choix = (question) => h('div', { className: 'moment-choix', role: 'group', ariaLabel: question },
    h('strong', {}, question),
    h('div', { className: 'moment-boutons' }, etat.choix.map((c) =>
      h('button', { className: 'secondaire', ariaPressed: String(etat.moment === c.id), onclick: () => enregistrer(c.id) }, c.libelle))));
  const dessiner = (ouvert) => {
    zone.replaceChildren(ouvert
      ? h('div', {}, choix('Quand reviendras-tu ?'),
        h('button', { className: 'moment-lien', onclick: () => (etat.moment ? enregistrer(null) : dessiner(false)) }, etat.moment ? 'Ne plus en choisir' : 'Plus tard'))
      : etat.moment
        ? h('small', {}, `🕐 Je reviens : ${libelle(etat.moment).toLowerCase()} `, h('button', { className: 'moment-lien', onclick: () => dessiner(true) }, 'Changer'))
        : h('button', { className: 'moment-lien', onclick: () => dessiner(true) }, 'Choisir mon moment de révision'));
  };
  dessiner(etat.aProposer);
  return zone;
}

// Le détail que le bandeau ne montre plus, gardé en infobulle sur la série.
const serieInfobulle = ({ serieDeJours: s, meilleureSerie, joursTravailles }) => [
  `Ta meilleure série : ${pluriel(meilleureSerie, 'jour')}`,
  `${pluriel(joursTravailles, 'jour')} travaillé${joursTravailles > 1 ? 's' : ''} en tout`,
  `${pluriel(s.jokers, 'joker')} cette semaine (3 chaque lundi, un joker protège un jour manqué)`].join(' · ');

function bandeauDuJour(profil, { calendrier, rythme, revisions, moment }) {
  const pastille = revisions && pastilleRevisions(revisions, rythme?.objectifDuJour.revisions);
  const boutonRevisions = revisions
    ? h('button', { className: `bouton-revisions${revisions.dues ? '' : ' secondaire'}`, onclick: () => (location.hash = '#/revisions') },
      h('strong', {}, 'Mes révisions du jour',
        pastille.compte > 0 && h('span', { className: 'compte' }, String(pastille.compte), h('span', { className: 'cache' }, pastille.cache))),
      h('small', {}, pastille.sousTitre))
    : blocErreur('Tes révisions du jour n’ont pas pu s’afficher.');
  if (!rythme) {
    return h('section', { className: 'bandeau-jour' },
      h('div', { className: 'bandeau-gauche' }, h('h2', {}, `Salut ${profil.pseudo} !`), h('p', { className: 'doux' }, 'Ton objectif du jour n’a pas pu s’afficher pour le moment.')),
      h('div', { className: 'bandeau-cote' }, boutonRevisions));
  }
  const { objectifDuJour: o, serieDeJours, reparation, meilleureSerie, joursTravailles } = rythme;
  const gains = gainsDuJour(calendrier);
  const gainsAujourdhui = gains && h('div', { className: 'gains' },
    gains.etoiles > 0 && h('span', { className: 'gains-nombres' },
      h('span', { title: pluriel(gains.etoiles, 'Étoile') }, nommer(`⭐${gains.etoiles > 1 ? gains.etoiles : ''}`, pluriel(gains.etoiles, 'Étoile')))),
    gains.paliers.length > 0 && h('span', { className: 'gains-badges' },
      gains.paliers.map((p) => h('span', { className: 'gain-badge', title: `Badge : ${nomEtPalier(p)}` }, pastilleBadge(p)))));
  const objectif = h('strong', {}, libelleObjectif(o)); // en activité ou en minutes (#243)
  return h('section', { className: 'bandeau-jour' },
    h('div', { className: 'bandeau-gauche' },
      h('div', { className: 'bandeau-titre' },
        h('h2', {}, `Salut ${profil.pseudo} !`)),
      // La série (#166, épurée) : un chiffre et « de suite », rien d'autre. Le stock de Jokers, la meilleure série et les Jours
      // travaillés n'y sont plus : un Joker n'apparaît que le jour où il a protégé la série ; le reste est en infobulle.
      h('div', { className: 'serie-de-jours' },
        serieDeJours.jours > 0
          ? h('p', { className: 'serie-ligne', title: serieInfobulle(rythme) },
            h('span', { className: 'serie-nombre' }, String(serieDeJours.jours)),
            h('span', {}, serieDeJours.jours > 1 ? 'jours de suite' : 'jour de suite'),
            !serieDeJours.aujourdhui && h('small', {}, 'encore un petit effort aujourd’hui'))
          : h('p', { className: 'serie-ligne vide' }, 'Chaque jour un peu, c’est comme ça qu’on retient'),
        serieDeJours.jokersUtilises > 0 && h('p', { className: 'serie-joker' }, `🛡️ ${serieDeJours.jokersUtilises > 1 ? 'Des jokers ont' : 'Un joker a'} protégé ta série pendant ta pause.`),
        // Réparation proposée le jour du retour, sans reproche : deux fois l'Objectif du jour, et la série d'avant reprend.
        reparation && h('p', { className: 'reparation' }, libelleReparation(reparation))),
      h('a', { className: 'bandeau-lien', href: '#/badges' }, 'Mon calendrier et mes badges')),
    h('div', { className: 'bandeau-cote' },
      h('div', { className: `objectif-du-jour${o.atteint ? ' atteint' : ''}` }, objectif, gainsAujourdhui,
        moment && momentDeRevision(profil, moment)),
      // Des Questions dues : un contour accent et une pastille de compte, jamais un bouton plein (#141).
      boutonRevisions));
}

// Badges (#95) : un emoji dans une pastille à la couleur de son Palier ; grisé tant qu'il n'est pas obtenu.
const pastilleBadge = ({ emoji, palier }, attrs = {}) => h('span', { className: `pastille-badge ${palier ?? 'pas-encore'}`, title: palier ?? 'pas encore', ...attrs }, emoji);
// L'année n'est écrite que quand ce n'est pas celle d'aujourd'hui.
// Le premier du mois s'écrit « 1er ».
const premierDuMois = (texte) => texte.replace(/^1 /, '1er ');
const dateBadge = (jour) => premierDuMois(new Date(`${jour}T12:00:00`).toLocaleDateString('fr-BE',
  { day: 'numeric', month: 'long', ...(jour.slice(0, 4) !== String(new Date().getFullYear()) && { year: 'numeric' }) }));
const dateCourte = (jour) => premierDuMois(new Date(`${jour}T12:00:00`).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' }));

// La ligne d'un Badge : ses Paliers en sont les stations (`station`), cerclées de la couleur de leur Palier une fois
// atteintes, le prochain en « vous êtes ici ». Le trait est parcouru jusqu'au dernier Palier obtenu, puis rempli en
// partie vers le prochain selon `avance`, sans chiffre ; le texte alternatif dit ce chemin en mots.
const cheminVers = (avance) => (avance < 1 / 3 ? 'au début du chemin vers le Palier' : avance < 2 / 3 ? 'à mi-chemin du Palier' : 'presque au Palier');
function ligneBadge(b, estNouveau) {
  const dernier = b.paliers.findLastIndex((p) => p.jour);
  const prochaine = b.prochain ? dernier + 1 : -1;
  const obtenus = b.paliers.filter((p) => p.jour).map((p) => `${p.palier} le ${dateBadge(p.jour)}${estNouveau(p.palier) ? ' (nouveau)' : ''}`).join(', ');
  const suite = b.prochain ? `${cheminVers(b.avance)} ${b.prochain.palier}` : 'tous les Paliers obtenus';
  return h('div', { className: 'ligne ligne-badge', role: 'img', ariaLabel: `${b.nom} : ${obtenus} ; ${suite}` },
    b.paliers.map((p, i) => [
      i > 0 && h('span', i === prochaine
        ? { className: 'troncon en-cours', style: `--avance: ${Math.round(b.avance * 100)}%` }
        : { className: `troncon${i <= dernier ? ' fait' : ''}` }),
      station({ atteint: !!p.jour }, { className: `station ${p.jour ? 'atteinte' : 'pas-encore'} ${p.palier}${i === prochaine ? ' ici' : ''}` },
        h('span', { className: 'station-nom' }, p.palier,
          p.jour && h('small', {}, dateCourte(p.jour)),
          estNouveau(p.palier) && h('span', { className: 'nouveau' }, 'Nouveau')))]));
}

// Mes badges (#95) : en tête, le total d'Étoiles de l'Élève (#96) ; puis le calendrier des Jours
// travaillés (#99) dans une carte comme le bandeau du jour, et à côté la collection : chaque Badge commencé en
// ligne (`ligneBadge`), le dernier Palier gagné en premier ; les badges surprise trouvés ; puis, à découvrir, les
// Badges sans Palier avec ce qu'ils saluent, sans ligne ni décompte. Les Paliers à retourner attendent dans « Nouvelles cartes » ; le mot d'accueil
// s'affiche à la première ouverture.
// Une carte retournée est rangée d'office (#196) : elle quitte « Nouvelles cartes » pour « Mon réseau » ou la grille des
// Badges dès le retournement, sans étape « Ajouter ». Partagé par Mes badges et l'accueil : met à jour les données lues
// (la carte n'est plus à retourner, la carte de ligne l'est) sans nouvel appel.
function carteRetournee(donnees, c) {
  donnees.aRetourner = (donnees.aRetourner ?? []).filter((x) => cleCarte(x) !== c.cle);
  if (c.type === 'saison') { // la Saison est vue : la carte la montre, et la suivante à découvrir, s'il y en a une, attend
    const l = donnees.cartesLigne?.find((x) => x.lecon === c.id);
    if (l) Object.assign(l, { saisonVue: Math.max(l.saisonVue ?? 1, c.saison), saisonADecouvrir: donnees.aRetourner.filter((x) => x.type === 'saison' && x.id === c.id).map((x) => x.saison).sort((x, y) => x - y)[0] ?? null });
    return;
  }
  const l = c.type === 'ligne' && donnees.cartesLigne?.find((x) => x.lecon === c.id);
  if (l) Object.assign(l, { retourne: new Date().toISOString(), ...(c.ligne?.calques && { calques: c.ligne.calques, etat: c.ligne.etat, prete: c.ligne.prete }) }); // carte composée pendant l'attente (#197)
}

async function ecranBadges(profil) {
  const donnees = await api(`eleves/${profil.slug}/badges?ouverture=1`);
  retenirCalquesBadge(donnees);
  const { nouveaux, accueil, totaux, calendrier, cartesLigne = [] } = donnees;
  donnees.aRetourner ??= [];
  const estNouveau = (b, palier) => nouveaux.some((n) => n.id === b.id && n.palier === palier);
  const collection = h('section', { className: 'collection', ariaLabel: 'Ma collection' });
  const afficherCollection = () => {
    const { aRetourner } = donnees;
    retenirRecompenses(profil, { totaux, aRetourner }); // « Nouveau » reste tant qu'une carte attend ; ouvrir Mes badges ne l'efface pas
    barreNav(profil);
    const { obtenues, aDecouvrir } = rangerCollection(collectionRangee(donnees.collection, aRetourner));
    const attente = nouvellesCartes({ aRetourner, collection: donnees.collection, cartesLigne });
    collection.replaceChildren(...garder([
      h('h3', {}, 'Ma collection'),
      attente.length > 0 && nouvellesCartesGroupe(attente, { son: donnees.son === true, slug: profil.slug, retourner: (c) => { carteRetournee(donnees, c); afficherCollection(); } }),
      monReseau(cartesLigneRangees(cartesLigne), { slug: profil.slug, retourner: (c) => { carteRetournee(donnees, c); afficherCollection(); } }),
      h('h4', {}, 'Mes badges'),
      obtenues.length
        ? h('ul', { className: 'cartes-reseau cartes-badges', ariaLabel: 'Mes badges' }, obtenues.map((b) => h('li', {}, carteBadge(b, estNouveau(b, b.palier)))))
        : h('p', { className: 'doux' }, 'Ton premier Palier donnera ici sa carte.'),
      aDecouvrir.length > 0 && [
        h('h4', {}, 'À découvrir'),
        h('ul', { className: 'cartes-reseau cartes-badges a-decouvrir', ariaLabel: 'À découvrir' }, aDecouvrir.map((b) => h('li', {}, carteADecouvrir(b))))]]));
  };
  afficherCollection();
  const { obtenues } = rangerCollection(donnees.collection);
  montrer(
    h('p', {}, retourAccueil()),
    h('div', { className: 'badges-tete' },
      h('h2', {}, 'Mes badges'),
      totaux && h('p', { className: 'totaux-recompenses', title: 'Toutes tes Leçons et Révisions du jour, avec les Étoiles ajoutées ou utilisées par ton parent' },
        `⭐ ${pluriel(totaux.solde ?? totaux.etoiles, 'Étoile')}`)),
    accueil && obtenues.length > 0 && h('p', { className: 'accueil-badges' }, 'Voici les badges que tu as déjà gagnés !'), // l'appli parle, pas le prof
    h('div', { className: 'badges-corps' }, calendrierJours(calendrier), collection));
}

// « Nouvelles cartes » : chaque Palier gagné et chaque carte de ligne attend face cachée (médaillon du Badge, ou 🚉, sans
// dire le Palier) jusqu'au geste de l'Élève, même des jours plus tard, dans l'ordre qu'il veut. Toucher une carte ouvre
// la cérémonie ; retournée, la carte est rangée d'office.
function nouvellesCartesGroupe(cartes, { son, slug, retourner }) {
  return h('div', { className: 'cl-nouvelles' },
    h('h4', { className: 'cl-groupe' }, TEXTES_CEREMONIE.titreGroupe),
    h('ul', { className: 'cartes-reseau cartes-attente', ariaLabel: TEXTES_CEREMONIE.titreGroupe }, cartes.map((c) => {
      const li = h('li', {}, carteFaceCachee(c, () => ceremonie(c, { son, slug, retourner })));
      li.dataset.cle = c.cle; // retrouver la carte quand la cérémonie se ferme (le groupe a été redessiné)
      return li;
    })));
}

// Les cartes gagnées, proposées face cachée à l'endroit du gain (#197) : sur le Retour de quiz et l'écran de fin de
// Révision du jour, à côté de l'annonce. `gain` : { paliers: [{ id, palier }], lignes: [identifiants de Leçon] }, tel que
// le serveur les annonce. L'état des cartes est lu à l'affichage : une carte déjà retournée n'est plus proposée. Toucher
// une carte ouvre la même cérémonie, sur la page courante ; jamais d'ouverture d'elle-même. Rien à proposer, ou lecture
// impossible : rien n'est dessiné, le Retour reste tel quel (la carte attend dans Mes badges ou l'encart de la Leçon).
function cartesDuGainEcran(profil, gain) {
  const zone = h('div', { className: 'cartes-gain', hidden: true });
  if (!gain.paliers?.length && !gain.lignes?.length && !gain.saisons?.length) return zone;
  api(`eleves/${profil.slug}/badges`).then((donnees) => {
    retenirCalquesBadge(donnees);
    donnees.aRetourner ??= [];
    const retourner = (c) => { carteRetournee(donnees, c); retenirRecompenses(profil, donnees); barreNav(profil); dessiner(); };
    const dessiner = () => {
      const cartes = cartesDuGain({ ...gain, aRetourner: donnees.aRetourner, collection: donnees.collection ?? [], cartesLigne: donnees.cartesLigne ?? [] });
      zone.hidden = cartes.length === 0;
      zone.replaceChildren(...(cartes.length ? [h('p', { className: 'cg-mot' }, TEXTES_CEREMONIE.propose(cartes.length)),
        h('ul', { className: 'cartes-attente', ariaLabel: TEXTES_CEREMONIE.titreGroupe }, cartes.map((c) => {
          const li = h('li', {}, carteFaceCachee(c, (e) => (c.type === 'saison' ? ceremonieSaison(e.currentTarget, c.ligne, { slug: profil.slug, saison: c.saison, retourner: () => retourner(c) }) : ceremonie(c, { son: donnees.son === true, slug: profil.slug, retourner }))));
          li.dataset.cle = c.cle; // retrouver la carte quand la cérémonie se ferme
          return li;
        }))] : []));
    };
    dessiner();
  }).catch(() => {});
  return zone;
}

function carteFaceCachee(c, ouvrir) {
  return h('button', { type: 'button', className: `carte-ligne-carte carte-cachee ${c.type === 'ligne' || c.type === 'saison' ? 'ligne' : c.badge.surprise ? 'palier-unique' : 'palier-neutre'}`, ariaLabel: c.libelle, onclick: ouvrir },
    h('span', { className: 'cl-cachee-face' },
      h('span', { className: 'cl-medaillon', ariaHidden: 'true' }, c.medaillon),
      h('span', { className: 'nouveau', ariaHidden: 'true' }, 'Nouveau')));
}

// La cérémonie (spec #182, #187) : un dialogue plein écran sur le voile. La carte attend face cachée ; au geste, elle se
// retourne (enregistré côté serveur, idempotent), ses couches entrent l'une après l'autre (ciel, décor, ligne, puis le
// héros qui tombe), les stations s'allument une à une, une gerbe d'éclats part une seule fois, puis le nom, ce que la
// carte salue et le bouton « Fermer ». Fermer (bouton, Échap) après le retournement range la carte d'office ; « Plus tard »
// avant le retournement la laisse face cachée. Partagée : Mes badges et l'accueil (#196). Les animations
// sont bornées (moins de 3 s, aucun clignotement) et coupées sous prefers-reduced-motion : tout apparaît d'emblée.
// Une carte de ligne joue le « coup d'envoi » (#305) : la ligne de la Leçon attend sous la carte ; au geste, un point
// parcourt les stations (0,4 s chacune, intitulé et note), la carte se charge de lumière, puis au terminus elle tremble,
// un seul éclair passe et elle se retourne. « Passer » (une fois la carte prête) saute à l'état final.
const DUREE_CEREMONIE = 2400;
function ceremonie(c, { son, slug, retourner }) {
  const ligne = c.type === 'ligne';
  const badge = ligne ? null : badgeAuPalier(c.badge, c.palier);
  const nom = ligne ? c.ligne.titre : `${c.badge.nom} · ${c.badge.surprise ? 'badge surprise' : `Palier ${c.palier}`}`;
  const salue = ligne ? dosCarteLigne(c.ligne, jourEnMots).salue : (c.badge.phrase ?? 'Trouvé sans le chercher.');
  const ouvreur = document.activeElement; // la carte qui a ouvert : le focus lui revient à la fermeture
  const dlg = h('dialog', { className: 'cartes-ceremonie', ariaLabel: TEXTES_CEREMONIE.dialogue(ligne ? c.ligne.titre : c.badge.nom) });
  const texte = h('div', { className: 'cer-texte', ariaLive: 'polite' }, h('p', {}, TEXTES_CEREMONIE.aide));
  const scene = h('div', { className: 'cer-carte' });
  const ok = h('button', { type: 'button', className: 'cer-ok', hidden: true, onclick: () => dlg.close() }, TEXTES_CEREMONIE.fermerRetournee);
  const plusTard = h('button', { type: 'button', className: 'secondaire cer-plus-tard', onclick: () => dlg.close() }, TEXTES_CEREMONIE.fermer);
  const passer = h('button', { type: 'button', className: 'secondaire cer-passer', hidden: true }, TEXTES_CEREMONIE.passer);
  // La ligne de la Leçon sous la carte de ligne : une station par Objectif, plus le terminus, éteints jusqu'au coup d'envoi.
  const stationsSous = ligne ? objectifsDeCarte(c.ligne.objectifs).map((o) => ({ ...o, atteint: false, retenu: false })) : [];
  const ligneSous = ligne ? h('div', { className: 'cer-ligne', ariaHidden: 'true', style: styleLigne(c.ligne.categorie) }, ligneLecon({ objectifs: stationsSous })) : null;
  const allumer = (n) => { // les n premières stations (n > nombre : le terminus aussi), la dernière allumée porte le point
    ligneSous.querySelectorAll('.station').forEach((st, i) => { st.classList.toggle('retenue', i < n); st.classList.toggle('pas-encore', i >= n); st.classList.toggle('ici', i === n - 1 && n <= stationsSous.length); });
    ligneSous.querySelectorAll('.troncon').forEach((t, i) => t.classList.toggle('fait', i < n));
    const terminus = ligneSous.querySelector('.terminus');
    terminus.classList.toggle('allume', n > stationsSous.length);
  };
  let retournee = false, passe = false;
  const minuteurs = [];
  const apres = (ms, f) => minuteurs.push(setTimeout(() => { if (dlg.isConnected) f(); }, ms));
  const reveler = ({ direct = false } = {}) => {
    if (retournee) return;
    retournee = true;
    pause.hidden = true;
    passer.hidden = true;
    direct ||= moinsDeMouvement();
    api(`eleves/${slug}/cartes/retournement`, { method: 'POST', body: ligne ? { type: 'ligne', id: c.id } : { type: 'palier', id: c.id, palier: c.palier } }).catch(() => {});
    if (!ligne) jouerCarillon(rangDeCarte(badge), { actif: son }); // une carte de ligne joue ses notes de coup d'envoi, pas le carillon
    const vraie = ligne ? carteLigne(c.ligne, { mode: 'retourner', respire: true }) : carteBadge(badge, false, { mode: 'retourner', respire: true });
    vraie.classList.add('entree');
    scene.replaceChildren(...garder([vraie, !direct && h('div', { className: 'cer-eclats', ariaHidden: 'true' }, Array.from({ length: 18 }, (_, i) => {
      const a = (i / 18) * Math.PI * 2, d = 90 + (i % 3) * 30;
      return h('i', { style: `--dx:${(Math.cos(a) * d).toFixed(0)}px; --dy:${(Math.sin(a) * d).toFixed(0)}px; animation-delay:${(1.5 + (i % 4) * 0.03).toFixed(2)}s` });
    }))]));
    vraie.focus(); // le dos retourné est retiré de la scène : le focus suit la vraie carte (ses boucles tournent, bornées)
    plusTard.hidden = true; // retournée : un seul bouton, « Fermer », qui range la carte
    retourner(c); // rangée d'office : l'écran derrière la cérémonie la montre déjà à sa place
    setTimeout(() => {
      if (!dlg.isConnected) return;
      texte.replaceChildren(h('h3', {}, nom), h('p', {}, salue));
      ok.hidden = false;
      ok.focus();
    }, direct ? 0 : DUREE_CEREMONIE);
  };
  // Le coup d'envoi (#305), carte de ligne prête : stations, charge de lumière, secousse, éclair, retournement. Un seul
  // éclair adouci, jamais de clignotement (WCAG 2.3.1) ; les notes suivent le réglage du carillon (`son`).
  const sauter = () => { passe = true; allumer(stationsSous.length + 1); reveler({ direct: true }); };
  passer.onclick = sauter;
  let coupEnCours = false;
  const coupDEnvoi = () => {
    if (retournee || coupEnCours) return;
    coupEnCours = true;
    dos.disabled = true;
    const { stations, terminus } = etapesCoupDEnvoi(c.ligne);
    if (moinsDeMouvement()) { allumer(stations.length + 1); return reveler({ direct: true }); }
    const eclair = h('div', { className: 'cer-eclair', ariaHidden: 'true' });
    scene.replaceChildren(h('div', { className: 'cer-rayons', ariaHidden: 'true' }), dos);
    scene.classList.add('charge');
    dlg.append(eclair);
    passer.hidden = false;
    passer.focus();
    const etape = (ms, f) => apres(ms, () => { if (!passe && !retournee) f(); });
    stations.forEach((st, i) => etape(st.debut, () => {
      allumer(i + 1);
      scene.style.setProperty('--charge', ((i + 1) / (stations.length + 1)).toFixed(2));
      texte.replaceChildren(h('p', { className: 'cer-legende' }, st.intitule));
      jouerNote(i, { actif: son });
    }));
    etape(terminus.debut, () => {
      allumer(stations.length + 1);
      scene.style.setProperty('--charge', '1');
      scene.classList.add('tremble');
      texte.replaceChildren(h('p', { className: 'cer-legende' }, TEXTES_CEREMONIE.terminus));
      jouerAccord({ actif: son });
    });
    etape(terminus.debut + SECOUSSE, () => eclair.classList.add('passe'));
    etape(terminus.debut + SECOUSSE + Math.round(ECLAIR * 0.4), () => reveler());
  };
  // Carte de ligne pas encore composée (#197) : l'esquisse se dessine en boucle jusqu'à ce que la carte soit prête, puis
  // la cérémonie prend le relais sans second geste. Le retournement n'est enregistré qu'à ce moment (le serveur refuse
  // celui d'une carte pas prête). L'état de la carte est relu sans relancer de composition.
  const pause = h('button', { type: 'button', className: 'secondaire att-pause', hidden: true }, TEXTES_CEREMONIE.pause);
  const attendre = () => {
    if (retournee || attenteEnCours) return;
    attenteEnCours = true;
    const reduit = moinsDeMouvement();
    const carte = h('div', { className: `att-carte ${cleCategorieCarte(c.ligne.categorie)}`, style: `--ligne: var(--ligne-${cleCategorieCarte(c.ligne.categorie)}, var(--ligne-autre))` }, h('div', { className: 'att-in' }));
    const dessin = () => { carte.firstChild.innerHTML = esquisseCarte(c.ligne.categorie); };
    dessin();
    scene.replaceChildren(carte);
    texte.replaceChildren(h('p', {}, TEXTES_CEREMONIE.attente));
    (reduit ? plusTard : pause).focus(); // le dos a quitté la scène : le focus reste dans le dialogue
    let repli = false, prete = false;
    const accelerer = () => carte.getAnimations({ subtree: true }).forEach((a) => { a.playbackRate = ATTENTE.vitesse; });
    apres(0, accelerer); // la carte n'est dans le document qu'après ce code : le premier passage est accéléré comme les autres
    // La boucle (pilotée ici : le CSS global seul laisserait la carte se vider brusquement à chaque tour sous mouvement
    // réduit) : l'esquisse en entier, un fondu, puis elle repart de zéro. Pas de boucle sous mouvement réduit.
    const tour = () => apres(ATTENTE.tour, () => {
      if (retournee || repli || prete) return;
      if (carte.classList.contains('pause')) return tour();
      carte.classList.add('rejoue-sortie');
      apres(ATTENTE.fondu, () => {
        if (repli || prete) return;
        dessin(); carte.classList.remove('rejoue-sortie'); accelerer(); tour();
      });
    });
    if (!reduit) tour();
    pause.hidden = reduit; // WCAG 2.2.2 : visible dès le départ, libellé seul (pas d'aria-pressed)
    pause.onclick = () => { const p = carte.classList.toggle('pause'); pause.textContent = p ? TEXTES_CEREMONIE.reprendre : TEXTES_CEREMONIE.pause; };
    const finir = (nouvelle) => { // l'esquisse se met de profil, la vraie carte revient du même angle (cer-retourne)
      prete = true;
      c.ligne = nouvelle;
      carte.classList.remove('pause', 'rejoue-sortie');
      carte.classList.add('fin');
      texte.replaceChildren(h('p', {}, ''));
      apres(reduit ? 0 : ATTENTE.profil, coupDEnvoi);
    };
    const relire = async () => {
      let nouvelle = null;
      try { nouvelle = (await api(`eleves/${slug}/cartes/ligne/${c.id}`)).carte; } catch { /* la relecture suivante réessaie */ }
      if (!dlg.isConnected || retournee || prete || repli) return;
      if (nouvelle?.calques) return finir(nouvelle);
      apres(ATTENTE.relecture, relire);
    };
    apres(ATTENTE.relecture, relire);
    // Délai maximal : texte calme, le dessin complet figé, le dialogue reste ouvert (pas de fermeture automatique, WCAG
    // 2.2.1). La carte reste à retourner dans l'encart de la Leçon.
    apres(ATTENTE.repli, () => {
      if (retournee || prete) return;
      repli = true;
      pause.hidden = true;
      carte.classList.remove('rejoue-sortie', 'pause');
      dessin(); // jamais une carte vide figée en plein fondu
      carte.getAnimations({ subtree: true }).forEach((a) => { try { a.finish(); } catch { /* rotation sans fin : ignorée */ } });
      carte.classList.add('pose');
      texte.replaceChildren(h('p', {}, TEXTES_CEREMONIE.repli));
      plusTard.textContent = TEXTES_CEREMONIE.fermerRetournee;
    });
  };
  let attenteEnCours = false;
  const dos = carteFaceCachee(c, () => (!ligne ? reveler() : c.ligne.calques ? coupDEnvoi() : attendre()));
  scene.append(dos);
  if (ligne && c.ligne.calques && !moinsDeMouvement()) passer.hidden = false; // « Passer » dès que la carte est prête, même avant le geste
  dlg.append(h('div', { className: 'cer-scene' }, scene, ligneSous, texte, ok, pause, passer, plusTard));
  // À la fermeture, le focus revient à l'Élève là où il était. L'écran derrière a été redessiné au retournement et l'ancien
  // bouton n'existe plus : le focus va à la carte rangée au même endroit (encart de la Leçon, Mon réseau), sinon au titre.
  dlg.addEventListener('close', () => {
    dlg.remove();
    minuteurs.forEach(clearTimeout);
    const cible = ouvreur.isConnected ? ouvreur : document.querySelector(`[data-cle="${CSS.escape(c.cle)}"] .carte-ligne-carte`) ?? document.querySelector('.cl-groupe') ?? document.querySelector('.apres-quiz button, .revisions button') ?? document.querySelector('.collection h3, .lecons-tete h2');
    if (cible) { if (!cible.matches('button, a')) cible.tabIndex = -1; cible.focus(); }
  });
  document.body.append(dlg);
  dlg.showModal();
  dos.focus();
}

// La carte de Badge (spec #182, #186) : la même carte que celle de ligne (5 sur 7, trois calques et un héros en
// parallaxe, reflet, retournement), dessinée à la main (`artDeBadge`), au cadre de la couleur du Palier atteint, avec
// autant de crans que la Famille a de Paliers (allumés jusqu'au Palier atteint). L'or et le diamant ont une feuille
// holographique qui suit le pointeur. Le dos dit ce que le Badge salue, la date, le prochain Palier en mots, puis la
// ligne de Badge (`ligneBadge`), seule jauge du système, sans chiffre ; ses noms de Palier sont dits par le texte
// alternatif. Une surprise est violette (`palier-unique`).
// `calques` : ceux de la version choisie par le parent (#238), sinon le dessin du code. `apercu` : la face seule, sans geste,
// pour la Vue parent.
let calquesBadgeChoisis = {}; // { id: calques }, de GET …/badges (calquesBadge)
const retenirCalquesBadge = (donnees) => { calquesBadgeChoisis = donnees.calquesBadge ?? {}; };
function carteBadge(b, nouveau, { calques, apercu = false, mode = 'ouvrir', respire = false } = {}) {
  // Un aperçu montre la version donnée (null : le dessin du code) ; la carte de l'Élève, celle que le parent a choisie.
  const palier = b.surprise ? 'unique' : b.palier, art = (apercu ? calques : calquesBadgeChoisis[b.id]) ?? artDeBadge(b, rangDeCarte(b)), dos = dosCarteBadge(b, jourEnMots);
  const calque = (classe, svg) => h('div', { className: `cl-calque ${classe}`, ariaHidden: 'true', innerHTML: svg });
  const { fond, heros } = diorama([art.l1, art.l2, art.heros], calque); // le dessin du code d'un Badge reste à trois calques
  const grande = mode === 'grande', label = `${libelleCarteBadge(b, jourEnMots, nouveau)} ${dos.prochain}`;
  const el = h(apercu || grande ? 'div' : 'button', { ...(apercu ? { ariaHidden: 'true' } : grande ? { role: 'group', ariaLabel: label } : { type: 'button', ariaPressed: 'false', ariaLabel: label }), className: `carte-ligne-carte carte-badge-carte ${palier}${apercu ? ' apercu' : ''}${grande ? ' grande' : ''}`, style: `--ligne: var(--palier-${palier}); --sur-ligne: var(--sur-accent)` },
  h('div', { className: 'cl-sol', ariaHidden: 'true' }),
  h('div', { className: 'cl-incl' },
    h('div', { className: 'cl-face cl-avant' },
      h('div', { className: 'cl-cadre', ariaHidden: 'true' }, fond),
      h('div', { className: 'cl-bord', ariaHidden: 'true' }),
      heros,
      h('div', { className: 'cl-texte', ariaHidden: 'true' }, h('span', { className: 'cl-titre' }, b.nom),
        h('span', { className: 'cl-bas' }, h('span', { className: b.surprise ? 'cl-etiquette mot' : 'cl-etiquette' }, b.surprise ? 'Surprise' : b.emoji),
          h('span', { className: 'cl-crans' }, crans(b).map((allume) => h('i', { className: allume ? '' : 'vide' }))))),
      h('div', { className: 'cl-reflet', ariaHidden: 'true' }),
      aFeuilleHolo(b) && h('div', { className: 'cl-holo', ariaHidden: 'true' }),
      nouveau && h('span', { className: 'nouveau', ariaHidden: 'true' }, 'Nouveau')),
    !apercu && h('div', { className: 'cl-face cl-dos', ariaHidden: 'true' },
      h('span', { className: 'cl-cartouche' }, dos.cartouche), h('strong', {}, dos.nom), h('p', {}, dos.salue),
      !b.surprise && ligneBadge(b, () => false),
      h('small', {}, dos.date, b.surprise ? '' : ` ${dos.prochain}`))));  // le cartouche « Unique » dit déjà « surprise »
  if (!apercu) animerCarte(el, { mode, respire, ouvrir: () => ouvrirEnGrand(el, () => carteBadge(b, nouveau, { mode: 'grande' }), b.nom) });
  return el;
}

// « À découvrir » : une carte hachurée, sans dessin ni décompte, qui dit ce que le Badge salue.
// Dans l'encart d'une Leçon sans carte de ligne (#196) : le même gabarit hachuré, sans dessin ni décompte.
const carteLeconADecouvrir = () => h('div', { className: 'carte-badge-carte verrou', role: 'group', ariaLabel: 'Carte de ligne de cette Leçon, à découvrir' },
  h('div', { className: 'cl-face', ariaHidden: 'true' }, h('span', { className: 'cl-emoji' }, '🚉'), h('strong', {}, 'À découvrir')));

const carteADecouvrir = (b) => h('div', { className: 'carte-badge-carte verrou', role: 'group', ariaLabel: libelleADecouvrir(b) },
  h('div', { className: 'cl-face', ariaHidden: 'true' }, h('span', { className: 'cl-emoji' }, b.emoji), h('strong', {}, b.nom), h('p', {}, b.phrase)));

// La carte de ligne (spec #182, #185) : une Leçon Acquise, gardée pour toujours. 5 sur 7, cadre à la couleur de la
// Catégorie, trois calques (l1 fond, l2 décor, héros qui peut déborder) en parallaxe. Rien ne traverse le dessin : les stations (une par Objectif,
// toutes Retenues) et le ✓ d'Acquisition sont de petits crans dans une pastille en bas à droite, comme sur la carte de Badge (#232).
// Face : titre en haut, Catégorie en bas, sur un voile. Dos : cartouche, nom, ce que la carte salue, date. Un bouton :
// toucher ou Entrée la retourne. Les calques sont déjà filtrés par le serveur ; la scène générique vient du code.
const jourEnMots = (jour) => `le ${new Date(`${jour}T12:00:00`).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ')}`;
const moinsDeMouvement = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const DUREE_BOUCLES = 6000; // les boucles du décor s'arrêtent d'elles-mêmes

// Le diorama (#304) : de 3 à 5 calques, du fond vers le héros. Les calques du fond glissent dans le cadre, chacun à sa
// profondeur fixe selon sa place (`--k` : glissement, `--e` : agrandissement) ; le héros (le dernier) sort du cadre, en 3D CSS.
// `calque(classe, svg)` : le constructeur de calque du gabarit appelant. Le premier du fond garde `cl-l1`, les autres `cl-l2`
// (les entrées de la cérémonie s'y accrochent).
function diorama(calques, calque) {
  const profondeurs = profondeursDuFond(calques.length);
  const fond = calques.slice(0, -1).map((svg, i) => {
    const el = calque(`cl-fond ${i === 0 ? 'cl-l1' : 'cl-l2'}`, svg);
    el.style.cssText = `--k:${profondeurs[i].k}; --e:${profondeurs[i].e}; --r:${i}`; // --r : le rang, qui échelonne l'entrée en cérémonie
    return el;
  });
  return { fond, heros: calque('cl-heros', calques.at(-1)) };
}

// Le gyroscope (#304) : on écoute l'orientation de l'appareil, sauf hors HTTPS (rien ne s'affiche, l'inclinaison reste au
// doigt). Sur iOS la permission se demande au premier geste (le toucher qui ouvre la carte) ; si ce geste n'a pas suffi,
// un bouton la redemande dans le dialogue.
// Hors HTTPS, Chrome ne définit même pas `DeviceOrientationEvent` : on le lit sur `window`, jamais par son nom nu (une
// ReferenceError empêchait alors d'ouvrir la carte en grand).
let etatGyro = 'inconnu'; // 'inconnu' | 'actif' | 'refuse' | 'a-demander'
const profilGyro = () => gyroscope({ securise: window.isSecureContext === true, capteur: typeof window.DeviceOrientationEvent !== 'undefined', permission: typeof window.DeviceOrientationEvent?.requestPermission === 'function' });
function demanderPermissionGyro() { // pose `etatGyro` selon la réponse ; ne rejette jamais
  const fin = (r) => { etatGyro = r === 'granted' ? 'actif' : 'refuse'; };
  const rate = () => { etatGyro = 'a-demander'; };
  try { return window.DeviceOrientationEvent.requestPermission().then(fin, rate); } catch { rate(); return Promise.resolve(); }
}
const demanderGyro = () => (profilGyro() !== 'permission' || etatGyro === 'actif' || etatGyro === 'refuse' ? Promise.resolve() : demanderPermissionGyro());

// La carte ouverte en grand : inclinaison au pointeur, au toucher et au gyroscope, lissée image par image ; au repos elle
// respire (un va-et-vient lent) pendant `DUREE_RESPIRATION`, puis se pose (WCAG 2.2.2) ; un geste la relance. Sous mouvement
// réduit : rien, la carte reste à plat. S'arrête quand la carte quitte le document.
const ATTENTE_REPOS = 1800;
function inclinerEnGrand(el) {
  if (moinsDeMouvement()) return;
  let cible = { x: 0, y: 0 }, courant = { x: 0, y: 0 }, dernierGeste = performance.now() - ATTENTE_REPOS; // elle respire dès l'ouverture
  const viser = (p) => { cible = { x: Math.max(-1, Math.min(1, p.x)), y: Math.max(-1, Math.min(1, p.y)) }; dernierGeste = performance.now(); };
  const pointeur = (e) => { const r = el.getBoundingClientRect(); viser({ x: ((e.clientX - r.left) / r.width - .5) * 2, y: ((e.clientY - r.top) / r.height - .5) * 2 }); el.classList.add('actif'); };
  const repos = () => { viser({ x: 0, y: 0 }); el.classList.remove('actif'); };
  el.addEventListener('pointermove', pointeur);
  el.addEventListener('pointerdown', pointeur);
  el.addEventListener('pointerleave', repos);
  el.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') repos(); });
  el.addEventListener('pointercancel', repos);
  const gyro = (e) => { const p = inclinaisonGyro(e); if (p) viser(p); };
  if (profilGyro() !== 'aucun') window.addEventListener('deviceorientation', gyro);
  const image = (t) => {
    if (!el.isConnected) return window.removeEventListener('deviceorientation', gyro);
    const sansGeste = t - dernierGeste;
    if (sansGeste > ATTENTE_REPOS && sansGeste < ATTENTE_REPOS + DUREE_RESPIRATION) cible = respiration(t);
    else if (sansGeste >= ATTENTE_REPOS + DUREE_RESPIRATION) cible = { x: 0, y: 0 };
    courant = versLaCible(courant, cible, sansGeste < ATTENTE_REPOS ? .25 : .05);
    el.style.setProperty('--px', courant.x.toFixed(3)); el.style.setProperty('--py', courant.y.toFixed(3));
    requestAnimationFrame(image);
  };
  requestAnimationFrame(image);
}

// Le dialogue de la carte en grand (#304) : la carte à sa taille, « Retourner » et « Fermer ». `fabrique()` dessine la carte
// en mode `grande`. Échap ferme aussi ; le focus revient à la petite carte (ou, si l'écran a été redessiné, à la carte du même
// emplacement). `ouvreur` : la petite carte touchée.
function ouvrirEnGrand(ouvreur, fabrique, nom, { apres } = {}) {
  const attenteGyro = demanderGyro(); // le toucher qui ouvre est le premier geste
  const cle = ouvreur.closest('[data-cle]')?.dataset.cle;
  const carte = fabrique();
  const dlg = h('dialog', { className: 'carte-grande', ariaLabel: TEXTES_CARTE_GRANDE.dialogue(nom) });
  const retourner = h('button', { type: 'button', className: 'cg-retourner', onclick: () => carte.classList.toggle('retournee') }, TEXTES_CARTE_GRANDE.retourner);
  const fermer = h('button', { type: 'button', className: 'secondaire cg-fermer', onclick: () => dlg.close() }, TEXTES_CARTE_GRANDE.fermer);
  // Le bouton gyroscope n'existe que s'il sert : HTTPS, un appareil qui demande la permission, et le premier geste n'a pas suffi.
  const zoneGyro = h('div', { className: 'cg-gyro-zone' });
  const proposerGyro = () => {
    if (!dlg.isConnected || profilGyro() !== 'permission' || etatGyro !== 'a-demander') return zoneGyro.replaceChildren();
    zoneGyro.replaceChildren(h('button', { type: 'button', className: 'secondaire cg-gyro', onclick: async () => { await demanderPermissionGyro(); proposerGyro(); } }, TEXTES_CARTE_GRANDE.gyroscope));
  };
  attenteGyro.then(proposerGyro);
  dlg.append(h('div', { className: 'cg-scene' }, carte, h('div', { className: 'cg-actions' }, retourner, fermer), zoneGyro));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => {
    dlg.remove();
    apres?.(); // la cérémonie d'une Saison redessine ce que son retournement change
    const cible = ouvreur.isConnected ? ouvreur : cle && document.querySelector(`[data-cle="${CSS.escape(cle)}"] .carte-ligne-carte`);
    if (cible) cible.focus();
  });
  document.body.append(dlg);
  dlg.showModal();
}

// L'inclinaison au pointeur et au toucher, le retournement et les boucles du décor, qui ne tournent que quand on regarde la
// carte : partagés par la carte de ligne et la carte de Badge. `mode` : 'ouvrir' (toucher ouvre la carte en grand, `ouvrir()` ;
// les petites cartes suivent le doigt puis reviennent à plat, sans bouger seules), 'retourner' (toucher ou Entrée la retourne :
// cérémonie, Vue parent) ou 'grande' (la carte du dialogue : respire, gyroscope, retourne au toucher).
function animerCarte(el, { mode = 'ouvrir', ouvrir, respire = false } = {}) {
  let arret;
  const bouger = (x, y) => { el.style.setProperty('--px', x.toFixed(3)); el.style.setProperty('--py', y.toFixed(3)); };
  const regarder = () => { el.classList.add('regarde'); clearTimeout(arret); arret = setTimeout(() => el.classList.remove('regarde'), DUREE_BOUCLES); };
  const retourner = () => { const retournee = el.classList.toggle('retournee'); if (el.localName === 'button') el.ariaPressed = String(retournee); regarder(); };
  if (mode === 'grande') { inclinerEnGrand(el); regarder(); el.addEventListener('click', retourner); return; }
  if (respire) { // la carte d'une cérémonie : la respiration du dialogue en grand, mais le toucher la retourne toujours
    inclinerEnGrand(el); regarder();
    el.addEventListener('pointerenter', regarder); el.addEventListener('focus', regarder);
    el.addEventListener('click', retourner);
    return;
  }
  const pointeur = (e) => { // inclinaison au pointeur et au toucher, de -1 à 1 depuis le centre
    if (moinsDeMouvement()) return;
    const r = el.getBoundingClientRect();
    bouger(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - .5) * 2)), Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - .5) * 2)));
    el.classList.add('actif');
  };
  const repos = () => { bouger(0, 0); el.classList.remove('actif'); };
  el.addEventListener('pointermove', pointeur);
  el.addEventListener('pointerdown', pointeur);
  el.addEventListener('pointerenter', regarder);
  el.addEventListener('focus', regarder);
  el.addEventListener('pointerleave', repos);
  el.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') repos(); });
  el.addEventListener('pointercancel', repos);
  el.addEventListener('click', mode === 'ouvrir' ? () => { regarder(); ouvrir(); } : retourner);
}

const CRANS_MAX = 8; // la pastille d'une carte de ligne (#232) ; DESIGN.md « Les stations »
// Les couches des Saisons de carte (#306), posées sur le diorama : l'ajout (ou les particules) sous le héros, dans le cadre ;
// la feuille gravée, le liseré et l'astre devant, enfants de `.cl-avant`. `pousse` : la Saison dont les ajouts poussent sous
// les yeux de l'Élève (cérémonie) ; les autres sont déjà là. Rien de tout cela n'est dans le dessin du calque.
function couchesDeSaison(c, saison, pousse) {
  const classe = (a, base) => `${base}${a.saison === pousse ? ' pousse' : ''}`;
  const sous = [], devant = [];
  for (const a of ajoutsDeSaison(c, saison)) {
    if (a.type === 'ajout') { const el = h('div', { className: classe(a, 'cl-calque cl-fond cl-ajout'), ariaHidden: 'true', innerHTML: c.ajout }); const { k, e } = profondeurDeLAjout(calquesDeCarte(c).length); el.style.cssText = `--k:${k}; --e:${e}`; sous.push(el); }
    else if (a.type === 'particules') sous.push(h('div', { className: classe(a, 'cl-poussiere'), ariaHidden: 'true' }, particulesDeLumiere(c.lecon ?? c.titre).map((p) => h('i', { style: `left:${p.gauche}%; bottom:${p.bas}%; width:${p.taille}rem; height:${p.taille}rem; animation-delay:${p.delai}s; --o:${p.opacite}` }))));
    else if (a.type === 'grave') { const el = h('div', { className: classe(a, 'cl-grave'), ariaHidden: 'true' }); el.style.setProperty('--motif', urlMotifGrave(c.objectifs)); devant.push(el); }
    else if (a.type === 'lisere') devant.push(h('div', { className: classe(a, 'cl-lisere'), ariaHidden: 'true' }));
    else devant.push(h('div', { className: classe(a, 'cl-astre'), ariaHidden: 'true', innerHTML: ASTRE }));
  }
  return { sous, devant };
}

// `saison` : la Saison montrée (par défaut, la dernière dont l'Élève a vu la cérémonie) ; `pousse` : voir couchesDeSaison ;
// `surOuvrir` : remplace l'ouverture en grand (la cérémonie d'une Saison à découvrir). Une Saison à découvrir porte « Nouveau ».
function carteLigne(c, { mode = 'ouvrir', saison, pousse, surOuvrir, respire = false } = {}) {
  const cle = cleCategorieCarte(c.categorie), calques = calquesDeCarte(c), dos = dosCarteLigne(c, jourEnMots);
  const montree = saisonMontree(c, saison), couches = couchesDeSaison(c, montree, pousse);
  const nouveau = !!c.saisonADecouvrir && mode !== 'grande';
  // Une station par Objectif (tous Retenus), en petits crans comme ceux d'une carte de Badge, puis le ✓ de l'Acquisition.
  const nCrans = Math.min(objectifsDeCarte(c.objectifs).length, CRANS_MAX); // au-delà, la pastille ne grossit plus : le texte alternatif dit le compte exact
  const crans = Array.from({ length: nCrans }, (_, i) => h('i', { style: `--i:${i}` }));
  const calque = (classe, svg) => h('div', { className: `cl-calque ${classe}`, ariaHidden: 'true', innerHTML: svg });
  const { fond, heros } = diorama(calques, calque);
  const grande = mode === 'grande';
  const el = h(grande ? 'div' : 'button', { ...(grande ? { role: 'group' } : { type: 'button', ariaPressed: 'false' }), className: `carte-ligne-carte ${cle}${grande ? ' grande' : ''}${montree > 1 ? ` saison-${montree}` : ''}`, ariaLabel: libelleCarteLigne(c, jourEnMots, montree),
    style: `--ligne: var(--ligne-${cle})` },
  h('div', { className: 'cl-sol', ariaHidden: 'true' }),
  h('div', { className: 'cl-incl' },
    h('div', { className: 'cl-face cl-avant' },
      // Le fond dans le cadre (chaque calque à sa profondeur), l'ajout de la Saison 2 sous le héros, le héros devant, puis la
      // feuille gravée, le titre et la pastille, plus en avant encore ; le liseré et l'astre de la Saison 4 par-dessus.
      h('div', { className: 'cl-cadre', ariaHidden: 'true' }, fond, couches.sous),
      h('div', { className: 'cl-bord', ariaHidden: 'true' }),
      heros,
      couches.devant.filter((e) => e.classList.contains('cl-grave')),
      h('div', { className: 'cl-texte', ariaHidden: 'true' }, h('span', { className: 'cl-titre' }, c.titre),
        h('span', { className: 'cl-bas' }, h('span', { className: 'cl-etiquette' }, c.categorie),
          h('span', { className: 'cl-crans cl-stations', style: `--nc:${nCrans}` }, crans, h('b', { className: 'cl-acquis' }, '✓'),
            // Les Saisons gagnées, en petits crans dorés à côté du ✓ (le nombre, jamais une date).
            montree > 1 && h('span', { className: 'cl-saisons' }, Array.from({ length: montree - 1 }, () => h('em', {})))))),
      couches.devant.filter((e) => !e.classList.contains('cl-grave')),
      h('div', { className: 'cl-reflet', ariaHidden: 'true' }),
      nouveau && h('span', { className: 'nouveau', ariaHidden: 'true' }, TEXTES_SAISONS.nouveau)),
    h('div', { className: 'cl-face cl-dos', ariaHidden: 'true' },
      h('span', { className: 'cl-cartouche' }, dos.cartouche), h('strong', {}, dos.nom), h('p', {}, dos.salue), h('small', {}, dos.date))));
  animerCarte(el, { mode, respire, ouvrir: nouveau && surOuvrir ? () => surOuvrir(el) : () => ouvrirEnGrand(el, () => carteLigne(c, { mode: 'grande', saison: montree }), c.titre) });
  return el;
}

// La cérémonie d'une Saison (#306) : une courte ouverture de la carte en grand, sans retournement ni attente, où les ajouts de
// la Saison poussent sous les yeux de l'Élève (sous mouvement réduit, la carte apparaît d'emblée avec ses ajouts). Le moment
// où il l'a vue est enregistré une fois pour toutes (le serveur ne le pose qu'une fois) ; fermer redessine la carte, qui
// montre la Saison et plus de « Nouveau » (ou la Saison suivante, s'il y en a une). `saison` : celle à découvrir.
function ceremonieSaison(ouvreur, c, { slug, retourner, saison = c.saisonADecouvrir }) {
  if (!saison) return;
  const enregistre = api(`eleves/${slug}/cartes/retournement`, { method: 'POST', body: { type: 'saison', id: c.lecon, saison } }).then(() => true, () => false);
  ouvrirEnGrand(ouvreur, () => carteLigne(c, { mode: 'grande', saison, pousse: saison }), TEXTES_SAISONS.dialogue(c.titre, saison), { apres: () => enregistre.then((ok) => ok && retourner()) });
}

// La cérémonie de la Saison qu'une carte de ligne attend (`saisonADecouvrir`) : une fois retournée, `retourner` reçoit la carte
// à ranger (même forme que celles de `cartesDuGain`), puis `apres` redessine.
const ceremonieSaisonARetourner = (ouvreur, c, { slug, retourner, apres }) => ceremonieSaison(ouvreur, c, { slug, retourner: () => {
  retourner({ type: 'saison', id: c.lecon, saison: c.saisonADecouvrir, cle: `saison/${c.lecon}/${c.saisonADecouvrir}` });
  apres?.();
} });

// « Mon réseau » : les cartes de ligne retournées, de la plus récente à la plus ancienne (le serveur les range ainsi).
// Une carte prête mais pas encore retournée attend dans « Nouvelles cartes ». Vide : une phrase, sans pression.
// `saisons` : { slug, retourner } pour la cérémonie d'une Saison à découvrir (« Nouveau » sur la carte, #306) ; `retourner(c)` met
// les données à jour et redessine.
function monReseau(cartesLigne, saisons) {
  const visibles = cartesLigne.filter((c) => c.retourne);
  return [
    h('h4', { className: 'cl-groupe' }, 'Mon réseau'),
    visibles.length
      ? h('ul', { className: 'cartes-reseau', ariaLabel: 'Mon réseau' }, visibles.map((c) => { const li = h('li', {}, carteLigne(c, saisons && { surOuvrir: (el) => ceremonieSaisonARetourner(el, c, { slug: saisons.slug, retourner: saisons.retourner }) })); li.dataset.cle = `ligne/${c.lecon}`; return li; }))
      : h('p', { className: 'doux' }, 'Chaque Leçon Acquise ajoutera ici sa carte.')];
}

// Calendrier des Jours travaillés (#99), mois par mois, en tampons de jour : pâle quand
// l'Élève a travaillé, plein quand l'Objectif du jour est atteint, 🛡️ quand un Joker a couvert le jour. Toucher un jour
// montre à côté ce qui a été fait et gagné, sans score ; aujourd'hui est montré à l'ouverture.
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const moisSuivant = (mois, n) => { const [a, m] = mois.split('-').map(Number); const d = new Date(a, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const jourSansRien = (jour) => ({ jour, etat: 'vide', joker: false, repare: false, lecons: [], quiz: 0, revisions: 0, gains: { etoiles: 0, paliers: [] } });
function calendrierJours({ aujourdhui, jours }) {
  const parJour = new Map(jours.map((journee) => [journee.jour, journee]));
  const duJour = (jour) => parJour.get(jour) ?? jourSansRien(jour);
  const debut = jours[0]?.jour ?? aujourdhui; // premier jour de l'Élève dans le calendrier
  const premier = debut.slice(0, 7);
  const dernier = aujourdhui.slice(0, 7);
  let mois = dernier;
  const bloc = h('section', { className: 'mon-calendrier', ariaLabel: 'Mon calendrier' });
  const detail = (journee) => {
    const faits = [journee.quiz && `${journee.quiz} quiz`, journee.revisions && pluriel(journee.revisions, 'Révision') + ' du jour'].filter(Boolean).join(' · ');
    const gains = journee.gains.etoiles ? `⭐ ${pluriel(journee.gains.etoiles, 'Étoile')}` : '';
    // Plusieurs Leçons : une liste plutôt qu'une phrase à virgules ; les gains en pastilles qui reviennent à la ligne.
    const lecons = journee.lecons.map((l) => l.titre);
    return [
      h('strong', {}, dateBadge(journee.jour)),
      lecons.length === 1 && h('p', {}, `📚 ${lecons[0]}`),
      lecons.length > 1 && h('ul', { className: 'lecons-du-jour', ariaLabel: 'Leçons' }, lecons.map((titre) => h('li', {}, `📚 ${titre}`))),
      faits && h('p', {}, faits),
      journee.joker && h('p', {}, '🛡️ Un joker a protégé ta série de jours ce jour-là.'),
      journee.repare && h('p', {}, '🩹 Tu as réparé ta série de jours ce jour-là.'),
      (gains || journee.gains.paliers.length > 0) && h('div', { className: 'gains-du-jour' }, gains && h('span', {}, `Gagné : ${gains}`),
        journee.gains.paliers.map((p) => h('span', { className: 'gain-badge' }, pastilleBadge(p, { ariaHidden: 'true', title: undefined }), nomEtPalier(p)))),
      !faits && !journee.lecons.length && !journee.joker && !journee.repare && !gains && !journee.gains.paliers.length && h('p', { className: 'doux' }, journee.jour === aujourdhui ? 'Pas encore aujourd’hui.' : 'Rien ce jour-là.')];
  };
  const afficher = (choisi, focaliser = true) => {
    const [a, m] = mois.split('-').map(Number);
    const decalage = (new Date(a, m - 1, 1).getDay() + 6) % 7; // lundi en premier
    const nombre = new Date(a, m, 0).getDate();
    const cases = [...Array(decalage).fill(null), ...Array.from({ length: nombre }, (_, i) => `${mois}-${String(i + 1).padStart(2, '0')}`)];
    let aFocaliser = null;
    // Un seul arrêt de tabulation dans la grille : le jour choisi, sinon aujourd'hui, sinon le premier jour touchable
    // du mois ; les flèches passent d'un jour à l'autre (et d'un mois à l'autre), comme un calendrier natif.
    const touchable = (jour) => jour && jour >= debut && jour <= aujourdhui;
    const arret = [choisi, aujourdhui].find((j) => cases.includes(j) && touchable(j)) ?? cases.find(touchable);
    const deplacer = (e) => {
      const pas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (!pas || !e.target.value) return;
      e.preventDefault();
      const cible = jourPlus(e.target.value, pas);
      if (!touchable(cible)) return;
      mois = cible.slice(0, 7);
      afficher(cible);
    };
    bloc.replaceChildren(
      h('div', { className: 'calendrier-jours' },
        h('div', { className: 'calendrier-mois' },
          h('button', { className: 'secondaire', name: 'precedent', ariaLabel: 'Mois précédent', title: 'Mois précédent', disabled: mois <= premier, onclick: () => { mois = moisSuivant(mois, -1); afficher(undefined, 'precedent'); } }, '‹'),
          h('h3', {}, `${MOIS[m - 1]} ${a}`),
          h('button', { className: 'secondaire', name: 'suivant', ariaLabel: 'Mois suivant', title: 'Mois suivant', disabled: mois >= dernier, onclick: () => { mois = moisSuivant(mois, 1); afficher(undefined, 'suivant'); } }, '›')),
        h('div', { className: 'calendrier-grille', role: 'group', ariaLabel: `${MOIS[m - 1]} ${a}`, onkeydown: deplacer },
          JOURS_ABREGES.map((d) => h('span', { className: 'nom', ariaHidden: 'true' }, d)),
          cases.map((jour) => {
            if (!jour) return h('span', {});
            const journee = duJour(jour);
            const nom = `${nomDuJour(jour)} ${Number(jour.slice(8))} ${MOIS[m - 1]}`;
            const bouton = h('button', {
              className: `${classeJour(journee, aujourdhui, debut)} calendrier-jour${jour === choisi ? ' choisi' : ''}`,
              ariaLabel: lectureJour(nom, journee, aujourdhui, debut),
              ariaPressed: String(jour === choisi),
              ariaCurrent: jour === aujourdhui ? 'date' : undefined,
              disabled: !touchable(jour),
              tabIndex: jour === arret ? 0 : -1,
              value: jour,
              onclick: () => afficher(jour),
            }, tamponJour(journee));
            if (jour === choisi) aFocaliser = bouton;
            return bouton;
          })),
        h('p', { className: 'calendrier-legende' },
          [['pale', 'travaillé'], ['plein', 'Objectif du jour atteint'], ['vide', 'joker', true], ['vide', 'jour réparé', false, true]].map(([etat, mot, joker, repare]) =>
            h('span', { className: `jour ${etat}` }, tamponJour({ joker, repare }), mot)))),
      h('div', { className: 'calendrier-detail', ariaLive: 'polite' },
        choisi ? detail(duJour(choisi)) : h('p', { className: 'doux' }, 'Touche un jour pour voir ce que tu as fait et gagné.')));
    // Après ‹ ou ›, le focus reste sur le même bouton (ou, désactivé au bout de l'historique, va à la grille) ; après un
    // jour touché, sur ce jour.
    const cible = typeof focaliser === 'string'
      ? bloc.querySelector(`button[name="${focaliser}"]:not(:disabled)`) ?? bloc.querySelector('.calendrier-grille button[tabindex="0"]')
      : aFocaliser;
    if (focaliser) cible?.focus();
  };
  afficher(aujourdhui, false); // le détail d'aujourd'hui d'abord, sans prendre le focus
  return bloc;
}

// Récapitulatif de la semaine passée (#75) : le serveur ne l'envoie qu'au premier retour de la semaine (le lundi, ou le
// premier jour où l'Élève revient). Ce jour-là, l'Élève peut le fermer (mémorisé dans ce navigateur : simple confort).
const cleRecapitulatif = (profil, recap) => `recapitulatif-${profil.slug}-${recap.du}`;
function recapitulatifSemaine(profil, recap) {
  if (!recap) return null;
  try { if (localStorage.getItem(cleRecapitulatif(profil, recap))) return null; } catch { /* stockage indisponible */ }
  const retenus = recap.objectifsRetenus;
  const titre = retenus
    ? `Cette semaine, tu as retenu ${retenus} ${retenus > 1 ? 'nouveaux Objectifs' : 'nouvel Objectif'} 🌟`
    : 'Ta semaine, en résumé';
  const faits = [recap.revisions && pluriel(recap.revisions, 'révision'), recap.pages && pluriel(recap.pages, 'page') + ' de leçon',
    recap.joursAtteints && `Objectif du jour atteint ${recap.joursAtteints === 1 ? 'un jour' : `${recap.joursAtteints} jours`}`].filter(Boolean).join(' · ');
  const carte = h('div', { className: 'carte recapitulatif' },
    h('button', { className: 'secondaire fermer', title: 'Fermer', ariaLabel: 'Fermer le retour', onclick: () => {
      try { localStorage.setItem(cleRecapitulatif(profil, recap), '1'); } catch { /* stockage indisponible */ }
      carte.remove();
    } }, '✕'),
    h('strong', {}, `📅 ${titre}`),
    faits && h('small', {}, `Tes efforts : ${faits}. C’est la régularité qui fait retenir.`));
  return carte;
}

// Révisions du jour (#66) : des séries courtes de Questions dues, toutes Leçons mélangées, affichées tout de suite avec
// le rendu du quiz du Kit, sans le prof. Chaque réponse part au serveur, qui la corrige lui-même et la journalise.
// À la fin des Questions dues, un message le dit, et l'Élève peut continuer avec des Questions pas encore dues.
// `lecon` (id) : Rejouer les questions, depuis sa carte : seulement ses Questions qui peuvent la faire avancer aujourd'hui.
async function ecranRevisions(profil, lecon = null) {
  const suivi = suivreTempsActif(profil);
  quitterEcran = () => suivi.arreter();
  const titre = lecon ? insecables(REJOUER.titre((await api(`eleves/${profil.slug}/lecons/${encodeURIComponent(lecon)}`)).titre)) : '🧠 Mes révisions du jour';
  montrer(h('p', {}, retourAccueil()), h('h2', {}, titre),
    revisionsDuJour(profil, { lecon, fin: h('button', { className: 'secondaire', onclick: () => (location.hash = '#/') }, '← Mes leçons') }));
}

// Série « Mes questions de la semaine » (#295) : les questions du Point, une série d'environ 10 minutes, par la même zone
// que les Révisions du jour. « Plus tard » rend l'accueil : chaque réponse est déjà enregistrée, le reste attend.
async function ecranSeriePoint(profil) {
  const suivi = suivreTempsActif(profil);
  quitterEcran = () => suivi.arreter();
  montrer(h('p', {}, retourAccueil()), h('h2', {}, TITRE_SERIE_POINT),
    revisionsDuJour(profil, { point: true, fin: h('button', { className: 'secondaire', onclick: () => (location.hash = '#/') }, '← Mes leçons') }));
}

// Zone des Révisions du jour, sur leur écran ou pendant que le prof prépare une page (#49, US4). `fin` : bouton
// ajouté au message de fin. `lecon` (id) : Révision de la Leçon (« Rejouer les questions ») : ses séries s'enchaînent
// jusqu'à épuisement des Questions prêtes, sans Étoile ni « Encore des questions », puis sa ligne à jour.
// `point` : la série du Point (#295) : questions de GET …/point/serie relue après chaque série (la relance s'y ajoute),
// Retour « Noté ✔️, merci ! » avec correction, mêmes Étoiles que la Révision du jour, « Plus tard » au lieu de « Relire la page ».
function revisionsDuJour(profil, { fin: boutonFin = null, lecon = null, point = false } = {}) {
  const url = `eleves/${profil.slug}/revisions`;
  const zone = h('section', { className: 'kit-quiz revisions' });
  const erreur = h('p', { className: 'erreur' });

  // Récompenses de la série menée jusqu'au bout (#94), annoncées en tête de l'écran qui suit : l'Étoile du jour, puis
  // les nouveaux Paliers de Badge dans la phrase préparée par le serveur (#98).
  // Les cartes gagnées (Paliers, carte de ligne) sont proposées face cachée à côté, sans s'ouvrir d'elles-mêmes (#197).
  const annonces = (recompenses) => [
    ...[
      recompenses?.etoile && '⭐ Nouvelle Étoile : Révision du jour terminée !',
      recompenses?.plafondRevision && ANNONCE_PLAFOND_REVISION,
      recompenses?.etoileBonnes && ANNONCE_ETOILE_BONNES,
      recompenses?.objectifDuJour && ANNONCE_OBJECTIF, // en fin de série ou dès la réponse qui l'atteint (#243)
      recompenses?.annonce,
    ].filter(Boolean).map((texte) => h('p', { className: 'bulle-prof' }, texte)),
    recompenses && aUnGain({ paliers: recompenses.paliers, lignes: recompenses.nouvellesCartesLigne, saisons: recompenses.nouvellesSaisons })
      ? cartesDuGainEcran(profil, { paliers: recompenses.paliers, lignes: recompenses.nouvellesCartesLigne, saisons: recompenses.nouvellesSaisons }) : null,
  ].filter(Boolean);
  const fin = (suite, recompenses, l = null) => point ? [
    ...annonces(recompenses),
    h('p', { className: 'bulle-prof' }, TEXTE_FIN_SERIE_POINT), h('p', {}, boutonFin)] : lecon ? [
    l && h('div', { className: 'revision-ligne', style: styleLigne(l.categorie) }, ligneLecon(l)),
    h('p', { className: 'bulle-prof' }, l?.maitrise?.palier === 'acquis' ? REJOUER.acquise : REJOUER.fin), h('p', {}, boutonFin)] : [
    ...annonces(recompenses),
    h('p', { className: 'bulle-prof' }, suite ? '🎉 Tu as tout revu, même en plus. Bravo !' : '🎉 Tu as fini tes révisions du jour ! Tu es libre.'),
    h('p', {}, !suite && h('button', { onclick: () => serie(true) }, '💪 Encore des questions'), ' ', boutonFin),
  ];
  // Une série : les Questions l'une après l'autre ; à la fin, la série suivante ou le message de fin.
  // `recompenses` : celles de la série précédente, à annoncer.
  const serie = async (suite = false, recompenses = null) => {
    erreur.textContent = '';
    let questions;
    try { ({ questions } = await api(point ? `eleves/${profil.slug}/point/serie` : `${url}${lecon ? `?lecon=${encodeURIComponent(lecon)}` : suite ? '?suite=1' : ''}`)); } catch (e) { return (erreur.textContent = e.message); }
    if (!questions.length && lecon) { // Révision de la Leçon finie : la ligne relue montre où l'Élève en est.
      const l = await api(`eleves/${profil.slug}/lecons/${encodeURIComponent(lecon)}`).catch(() => null);
      return zone.replaceChildren(...garder(fin(suite, null, l)));
    }
    if (!questions.length) return zone.replaceChildren(...fin(suite, recompenses));
    let i = 0;
    let repondues = 0; // réponses bien reçues par le serveur
    const suivante = async () => {
      arreterLecture();
      if (i >= questions.length) {
        // Chaque Question de la série a sa réponse : la Révision du jour est menée jusqu'au bout.
        let nouvelles = null;
        if (lecon) return serie(); // Révision de la Leçon : la série suivante, sans Étoile
        // Série du Point : mêmes règles que la Révision du jour (une Étoile par jour, jamais deux), puis relue : la relance s'y ajoute.
        if (repondues === questions.length) {
          try { ({ recompenses: nouvelles } = await api(`${url}/terminee`, { method: 'POST', body: { questions: questions.length } })); } catch (e) { erreur.textContent = e.message; }
        }
        return serie(suite, nouvelles);
      }
      const q = questions[i++];
      const lien = q.point ? null : h('a', { href: `#/lecon/${q.lecon}/${encodeURIComponent(q.page)}`, target: '_blank' }, '📖 Relire la page'); // une question du Point n'a pas de page (#294)
      const ensuite = h('p', { hidden: true }, h('button', { onclick: suivante }, i < questions.length ? 'Question suivante ▶️' : 'Continuer ▶️'));
      zone.replaceChildren(
        ...(i === 1 ? annonces(recompenses) : []),
        h('p', { className: 'revision-origine' }, h('small', {}, point ? `${q.categorie} · question ${i} sur ${questions.length}` : lecon ? `${REJOUER.compteur(i, questions.length)} · ` : `${q.titreLecon} · question ${i} sur ${questions.length}${lien ? ' · ' : ''}`, lien)),
        rendreQuestion(q, {
          lecture: profil.lectureVoixHaute,
          // Copie de la figure de sa page (#126), dépliée d'office : reconstruite élément par élément, sans balisage.
          figure: construireFigure(document, q.figure),
          figureDepliee: true,
          ...(q.point && { messageRetour: TEXTE_RETOUR_POINT }),
          // Signaler (#146) : une raison de la liste fermée du Kit, enregistrée par le serveur.
          signaler: (raison) => api(`eleves/${profil.slug}/signalements`, { method: 'POST', body: { lecon: q.lecon, page: q.page, id: q.id, raison } }),
          quandCorrigee: async ({ choisie, sur }) => {
            try {
              const { recompenses: gagnees } = await api(url, { method: 'POST', body: { lecon: q.lecon, page: q.page, id: q.id, choisie, sur, variante: q.variante } });
              repondues++;
              // Étoile des 10 bonnes réponses, Objectif du jour atteint : annoncés tout de suite, sous la correction.
              ensuite.before(...annonces(gagnees));
              ensuite.hidden = false;
            } catch (e) { erreur.textContent = e.message; }
          },
        }),
        ensuite,
        point && h('p', {}, h('a', { className: 'bouton-lien secondaire', href: '#/' }, 'Plus tard'))); // chaque réponse est déjà gardée
    };
    suivante();
  };
  serie();
  return [zone, erreur];
}

const enBase64 = (fichier) => new Promise((resolve, reject) => {
  const lecteur = new FileReader();
  lecteur.onload = () => resolve(lecteur.result.split(',')[1]);
  lecteur.onerror = () => reject(new Error(`Lecture impossible : ${fichier.name}`));
  lecteur.readAsDataURL(fichier);
});
// Des fichiers prêts pour l'envoi : [{ nom, data }].
const encoderFichiers = (fichiers) => Promise.all([...fichiers].map(async (f) => ({ nom: f.name, data: await enBase64(f) })));
// Une coupure du réseau ou une réponse illisible n'a pas de message en français : le module des textes en donne un.
const messageDEchec = (e) => (e instanceof TypeError || e instanceof SyntaxError ? undefined : e.message);
// Le sélecteur de photos ou de PDF (caché ; on l'ouvre par `.click()`) ; `surChoix` reçoit les fichiers choisis.
const champPhotos = (surChoix, attrs = {}) => {
  const champ = h('input', { type: 'file', accept: '.pdf,image/*', multiple: true, hidden: true, ...attrs, onchange: () => { if (champ.files.length) surChoix([...champ.files]); } });
  return champ;
};
// Le voile d'attente d'un écran, posé sur lui ; il se lève quand l'Élève quitte l'écran, et `actif` dit s'il y est encore.
function voileDeLEcran() {
  const voile = voileAttente();
  app.append(voile.element);
  const etat = { voile, actif: true };
  const precedent = quitterEcran;
  quitterEcran = () => { etat.actif = false; voile.lever(); precedent(); };
  return etat;
}

// Cadrage posé par l'appli (ADR 0002), avant tout tour du prof : questions fixes, une à la fois, dans une carte en
// boîte de dialogue modale (le reste de l'écran est inerte sous le voile). L'Élève touche une réponse (« Je ne sais
// pas » compris) ; on renvoie les valeurs, jamais les libellés. Les questions posées selon le mode viennent de la
// configuration. « ✕ » ou Échap annule : on renvoie null, sans rien démarrer. Avec un `sujet` connu (sujet tapé
// ou titre d'une Proposition), la question le nomme (#118) ; en révision, il n'est pas encore connu.
async function cadrer(mode, sujet) {
  const cadrage = {};
  const cles = config.questionsCadrage[mode];
  for (const [i, cle] of cles.entries()) {
    const { question, reponses } = config.cadrage[cle];
    const posee = questionCadrage({ question, avecSujet: config.cadrageAvecSujet?.[cle], sujet });
    cadrage[cle] = await new Promise((choisir) => {
      const fermer = (valeur) => { boite.close(); boite.remove(); choisir(valeur); };
      const boite = h('dialog', { className: 'carte cadrage', oncancel: (e) => { e.preventDefault(); fermer(null); } },
        cles.length > 1 && h('p', { className: 'cadrage-etape' }, `Question ${i + 1} sur ${cles.length}`),
        h('h2', { id: 'cadrage-question' }, posee),
        h('div', { className: 'cadrage-choix' }, Object.entries(reponses).map(([valeur, libelle], j) =>
          h('button', { className: 'secondaire', autofocus: j === 0, onclick: () => fermer(valeur) }, libelle))),
        h('button', { className: 'secondaire annuler', ariaLabel: 'Annuler', title: 'Annuler', onclick: () => fermer(null) }, '✕'));
      boite.setAttribute('aria-labelledby', 'cadrage-question');
      app.append(boite);
      boite.showModal();
    });
    if (cadrage[cle] === null) return null;
  }
  return cadrage;
}

// Colonnes de la grille des Propositions pour chaque largeur (2, 3 ou 4 colonnes au plus, choisies par style.css) :
// aucune carte seule sur la dernière rangée.
const colonnesGrille = (nombre) => [2, 3, 4].map((maximum) => `--colonnes-${maximum}: ${colonnesPropositions(nombre, maximum)}`).join('; ');

// Voile d'attente de l'écran Nouvelle leçon : une carte posée au centre, le reste de l'écran inerte dessous, barre de
// navigation comprise. Pendant que le prof prépare la Leçon, la carte d'attente ; si la préparation échoue, une carte
// d'erreur prend sa place, avec « Réessayer » et « Retour aux idées ». `lever` retire la carte et rend l'écran actif ;
// l'écran l'appelle aussi en le quittant, pour ne pas laisser la barre de navigation inerte.
function voileAttente() {
  const element = h('div', { className: 'nouvelle-voile', hidden: true });
  const dessous = () => [...app.children, nav].filter((el) => el !== element);
  const poser = (carte) => {
    for (const el of dessous()) el.inert = true;
    element.replaceChildren(carte);
    element.hidden = false;
  };
  const lever = () => {
    arreterSuivi();
    element.hidden = true;
    element.replaceChildren();
    for (const el of dessous()) el.inert = false;
  };
  // L'attente est un état (jamais rouge) : la carte, région d'état, est remplie après sa pose pour être annoncée.
  // La nouvelle ligne y est « en travaux », dessinée par `ligneLecon`, à la couleur de sa Catégorie quand elle est connue.
  // Le titre suit l'étape du tour (#330), sondée tant que la carte d'attente est posée : `lever` arrête le sondage.
  let suiviEtape = null;
  const arreterSuivi = () => { suiviEtape?.arreter(); suiviEtape = null; };
  const attendre = ({ sujet, categorie, mode, slug }) => {
    const { titre, duree, ensuite } = carteAttente({ sujet, mode });
    const carte = h('section', { className: 'carte carte-attente', role: 'status', tabIndex: -1, style: categorie ? styleLigne(categorie) : '--ligne: var(--ligne-autre)' });
    const titreCarte = h('h2', {}, titre);
    poser(carte);
    arreterSuivi();
    suiviEtape = slug ? suivreEtape(() => api(`eleves/${slug}/tour`), (etape) => { titreCarte.textContent = titreAttente(etape, titre); }) : null;
    requestAnimationFrame(() => {
      carte.replaceChildren(
        titreCarte,
        profAuTravail(),
        ligneLecon({ objectifs: [] }),
        h('p', { className: 'doux' }, duree),
        h('p', { className: 'attente-ensuite' }, ensuite),
        h('div', { className: 'attente-actions' }, retourAccueil()));
      carte.focus();
    });
  };
  // L'erreur est une alerte, à la place de la carte d'attente : le message du serveur, puis de quoi repartir.
  // `reessayer` et `revenir` sont appelés une fois la carte levée.
  const echouer = ({ message, reessayer, revenir, libelleRetour = 'Retour aux idées' }) => {
    arreterSuivi();
    const { titre, message: texte } = carteErreur({ message });
    const bouton = h('button', { onclick: () => { lever(); reessayer(); } }, 'Réessayer');
    poser(h('section', { className: 'carte carte-attente echec', role: 'alert' },
      h('h2', {}, titre),
      h('p', {}, texte),
      h('div', { className: 'attente-actions' },
        bouton,
        h('button', { className: 'secondaire', onclick: () => { lever(); revenir(); } }, libelleRetour),
        retourAccueil())));
    bouton.focus();
  };
  return { element, attendre, echouer, lever };
}

// Toucher un attendu du Programme sans Leçon d'attendu (#281) : la seule question « Tu en sais déjà… », puis le voile
// d'attente pendant que le serveur crée la Leçon (ou renvoie celle qui existe) et que le prof prépare le Pré-test.
// Se résout quand l'Élève annule, revient au Programme après une erreur, ou part vers sa Leçon.
async function ouvrirAttendu(profil, a) {
  const cadrage = await cadrer('attendu', a.texte);
  if (!cadrage) return; // annulé : rien n'est envoyé
  await ouvrirCreation(profil, { corps: { attendu: a.id, cadrage }, sujet: a.texte, categorie: a.categorie, libelleRetour: 'Retour au programme' });
}

// « Faire le point » sur une matière depuis le Programme (#352) : le Bilan de matière, le même que celui de l'accueil,
// sans question de Cadrage ; le serveur refuse (409) un Bilan en cours ou avant le lendemain de son quiz. Avec `theme` (#353),
// le Bilan de ce thème seulement.
const ouvrirPoint = (profil, categorie, theme = null) => ouvrirCreation(profil, { corps: { bilan: categorie, ...(theme && { theme }) }, sujet: sujetPoint(categorie, theme), categorie, libelleRetour: 'Retour au programme' });

// Une recommandation de l'accueil qui ouvre une Leçon (#340) : le Bilan d'une matière ou d'une Épreuve externe (sans Cadrage),
// une Leçon d'attendu ou une Nouvelle leçon sur une notion (avec « Tu en sais déjà… »).
async function ouvrirRecommandation(profil, { action, creation }) {
  if (action === 'attendu') return ouvrirAttendu(profil, { id: creation.attendu, texte: creation.texte, categorie: creation.categorie });
  const cadrage = action === 'notion' ? await cadrer('libre', creation.sujet) : null;
  if (action === 'notion' && !cadrage) return;
  const corps = action === 'notion' ? { sujet: creation.sujet, cadrage } : creation.epreuve ? { bilan: creation.bilan, epreuve: creation.epreuve } : { bilan: creation.bilan, ...(creation.theme && { theme: creation.theme }) };
  const sujet = action === 'notion' ? creation.sujet : sujetPoint(creation.bilan, creation.theme);
  return ouvrirCreation(profil, { corps, sujet, categorie: creation.categorie ?? creation.bilan, libelleRetour: 'Retour à l’accueil' });
}

// Le voile d'attente pendant que le serveur crée une Leçon (POST lecons) puis l'ouverture de la Leçon.
async function ouvrirCreation(profil, { corps, sujet, categorie, libelleRetour }) {
  const ecran = voileDeLEcran();
  const { voile } = ecran;
  await new Promise((fini) => {
    const envoyer = async () => {
      voile.attendre({ sujet, categorie, mode: 'libre', slug: profil.slug });
      try {
        const lecon = await api(`eleves/${profil.slug}/lecons`, { method: 'POST', body: corps });
        if (ecran.actif) location.hash = `#/lecon/${lecon.id}`;
        fini();
      } catch (e) {
        if (!ecran.actif) return fini();
        voile.echouer({
          message: messageDEchec(e),
          reessayer: envoyer,
          revenir: () => { voile.element.remove(); fini(); },
          libelleRetour,
        });
      }
    };
    envoyer();
  });
}

function ecranNouvelleLecon(profil) {
  const boutons = [];
  let boutonsIdees = []; // cartes de Propositions et « D'autres idées », remplacés à chaque affichage
  const activer = (actifs) => [...boutons, ...boutonsIdees].forEach((b) => (b.disabled = !actifs));
  // Réponses du Cadrage par démarrage (`cle`) : après une erreur du serveur, réessayer les garde sans le reposer.
  const cadrages = new Map();
  // Ce que l'Élève a touché en dernier, pour lui rendre le focus après un Cadrage annulé ou « Retour aux idées ».
  // Mémorisé au toucher : sur iPad Safari, toucher un bouton ne lui donne pas le focus et l'élément actif du document
  // vaut le corps de la page.
  let touche = null;
  const memoriser = (e) => { touche = e.target.closest?.('button, input, select, textarea, a') ?? touche; };
  app.addEventListener('pointerdown', memoriser, true);
  app.addEventListener('focusin', memoriser, true);
  // Les cartes de Propositions sont redessinées par la relecture des idées pendant le Cadrage ou l'attente : on retrouve
  // la carte touchée par sa clé de démarrage (`data-cle`), et à défaut le titre de la section d'idées.
  const rendreFocus = (element) => {
    const cle = element?.dataset?.cle;
    const cible = cle ? idees.querySelector(`[data-cle="${CSS.escape(cle)}"]`) : element;
    (cible?.isConnected ? cible : idees.querySelector('h2'))?.focus();
  };

  // Un démarrage : `cle`, ce que l'Élève démarre (`proposition:<titre>`, `sujet:<texte>` ou `revision`) ; `mode`,
  // 'libre' ou 'revision', pour les questions du Cadrage ; `envoi()`, le corps de la requête sans le Cadrage ;
  // `sujet` et `categorie`, connus avant la préparation (sujet tapé, ou titre et Catégorie d'une Proposition), que la
  // question du Cadrage et la carte d'attente nomment, absents en révision.
  const demarrer = async (demarrage) => {
    const retour = touche;
    const revenir = () => { activer(true); rendreFocus(retour); };
    activer(false);
    if (!demarrage.sansCadrage && !cadrages.has(demarrage.cle)) { // un Bilan (#245) n'a pas de Cadrage
      const reponses = await cadrer(demarrage.mode, demarrage.sujet);
      if (!reponses) return revenir(); // Cadrage annulé : l'Élève revient où il était, rien n'est envoyé
      cadrages.set(demarrage.cle, reponses);
    }
    preparer(demarrage, revenir);
  };

  const voile = voileAttente();
  const preparer = async (demarrage, revenir) => {
    voile.attendre({ ...demarrage, slug: profil.slug });
    try {
      const lecon = await api(`eleves/${profil.slug}/lecons`, { method: 'POST', body: { ...(await demarrage.envoi()), cadrage: cadrages.get(demarrage.cle) } });
      // L'Élève a pu revenir à « Mes leçons » : la Leçon y est déjà et finit de se préparer, on ne l'y ramène pas de force.
      if (actif) location.hash = `#/lecon/${lecon.id}`;
    } catch (e) {
      if (!actif) return;
      voile.echouer({
        message: messageDEchec(e),
        reessayer: () => preparer(demarrage, revenir),
        revenir,
      });
    }
  };

  // Pas de validation native (bulle du navigateur, pas forcément en français) : l'appli dit ses messages, à côté du formulaire.
  const sujet = h('input', { id: 'sujet', placeholder: 'Ex. : les volcans, la conjugaison du futur…' });
  const erreurSujet = h('p', { className: 'erreur', role: 'alert' });
  boutons.push(h('button', {}, "C'est parti"));

  // Propositions préparées en arrière-plan : on les lit sans attendre l'agent, et on revient voir tant qu'elles se préparent.
  const idees = h('div', {});
  // Un seul texte d'état, gardé d'un affichage à l'autre : il n'est annoncé que quand il change, pas à chaque relecture.
  const etatIdees = h('p', { className: 'doux', role: 'status' });
  let minuteur, actif = true;
  // Les anciennes Propositions restent affichées et cliquables pendant qu'on en prépare de nouvelles.
  const afficherPropositions = async () => {
    clearTimeout(minuteur);
    let etat, propositions, bilans, epreuves;
    try { ({ etat, propositions } = await api(`eleves/${profil.slug}/propositions`)); } catch { etat = ECHEC_LECTURE; propositions = []; }
    try { bilans = (await api(`eleves/${profil.slug}/bilans`)).filter((b) => b.proposer); } catch { bilans = []; }
    try { epreuves = (await api(`eleves/${profil.slug}/epreuves`)).filter((e) => !e.retiree); } catch { epreuves = []; }
    if (!actif) return;
    if (etat === 'en préparation') minuteur = setTimeout(afficherPropositions, 3000);
    // Chaque Proposition porte la puce de sa Catégorie et dit son type en mots, dans une cartouche de signalétique :
    // pleine à la couleur de la ligne pour une suite (elle prolonge une ligne déjà ouverte), en filet pour un sujet original.
    // Le nom accessible se limite au titre et au type ; l'accroche complète (coupée à 2 lignes à l'écran) en est la
    // description. La Catégorie et « Au programme » restent visibles sur la carte.
    const cartes = propositions.map((p, i) => {
      const id = (partie) => `proposition-${i}-${partie}`;
      const cle = `proposition:${p.titre}`;
      const carte = h('button', { className: `carte proposition ${p.type}`, style: styleLigne(p.categorie), disabled: boutons[0].disabled,
        onclick: () => demarrer({ cle, mode: 'libre', envoi: async () => ({ proposition: p.titre }), sujet: p.titre, categorie: p.categorie }) },
        h('span', { className: 'proposition-tete' },
          h('span', { className: 'cartouche-type', id: id('type') }, cartoucheProposition(p.type)),
          p.auProgramme && h('span', { className: 'au-programme' }, '🎒 Au programme')),
        h('strong', { className: 'proposition-titre', id: id('titre') }, p.titre),
        h('span', { className: 'proposition-categorie' }, p.categorie),
        p.accroche && h('span', { className: 'accroche', id: id('accroche') }, p.accroche));
      carte.setAttribute('aria-labelledby', `${id('titre')} ${id('type')}`);
      carte.dataset.cle = cle;
      if (p.accroche) carte.setAttribute('aria-describedby', id('accroche'));
      return carte;
    });
    // Bilans proposés (#245) : un par Matière à soutenir qui n'en a pas encore, sans Cadrage, avant les idées.
    const cartesBilan = bilans.map(({ categorie }, i) => {
      const t = { ...texteBilan(categorie), categorie };
      const id = (partie) => `bilan-${i}-${partie}`;
      const cle = `bilan:${categorie}`;
      const carte = h('button', { className: 'carte proposition bilan', style: styleLigne(categorie), disabled: boutons[0].disabled,
        onclick: () => demarrer({ cle, mode: 'libre', sansCadrage: true, envoi: async () => ({ bilan: categorie }), sujet: t.titre, categorie }) },
        h('span', { className: 'proposition-tete' }, h('span', { className: 'cartouche-type', id: id('type') }, t.cartouche)),
        h('strong', { className: 'proposition-titre', id: id('titre') }, t.titre),
        h('span', { className: 'proposition-categorie' }, t.categorie),
        h('span', { className: 'accroche', id: id('accroche') }, t.accroche));
      carte.setAttribute('aria-labelledby', `${id('titre')} ${id('type')}`);
      carte.setAttribute('aria-describedby', id('accroche'));
      carte.dataset.cle = cle;
      return carte;
    });
    // Bilans d'Épreuve externe (#248) : un par discipline dont la Leçon n'est pas encore ouverte ; sa date de contrôle
    // est celle de l'épreuve de la discipline.
    const cartesEpreuve = epreuves.flatMap((e) => e.disciplines.filter((d) => d.proposer).map((d, i) => {
      const t = { ...texteBilanEpreuve(e, d), categorie: d.categorie };
      const id = (partie) => `epreuve-${e.id}-${i}-${partie}`;
      const cle = `epreuve:${e.id}:${d.categorie}`;
      const carte = h('button', { className: 'carte proposition bilan', style: styleLigne(d.categorie), disabled: boutons[0].disabled,
        onclick: () => demarrer({ cle, mode: 'libre', sansCadrage: true, envoi: async () => ({ bilan: d.categorie, epreuve: e.id }), sujet: t.titre, categorie: d.categorie }) },
        h('span', { className: 'proposition-tete' }, h('span', { className: 'cartouche-type', id: id('type') }, t.cartouche)),
        h('strong', { className: 'proposition-titre', id: id('titre') }, t.titre),
        h('span', { className: 'proposition-categorie' }, t.categorie),
        h('span', { className: 'accroche', id: id('accroche') }, t.accroche));
      carte.setAttribute('aria-labelledby', `${id('titre')} ${id('type')}`);
      carte.setAttribute('aria-describedby', id('accroche'));
      carte.dataset.cle = cle;
      return carte;
    }));
    const autresIdees = h('button', { className: 'secondaire', disabled: boutons[0].disabled, onclick: async () => {
      autresIdees.disabled = true;
      // Un refus (génération déjà en cours) revient au même : on attend les Propositions qui se préparent.
      await api(`eleves/${profil.slug}/propositions`, { method: 'POST' }).catch(() => {});
      afficherPropositions();
    } }, "🔄 D'autres idées");
    // Ce que la section dit vient du module des textes ; tous ses enfants passent par `garder`, jamais de « false ».
    const section = sectionIdees({ etat, nombreCartes: cartes.length });
    if (etatIdees.textContent !== (section.texte ?? '')) etatIdees.textContent = section.texte ?? '';
    etatIdees.hidden = !section.texte;
    boutonsIdees = [...cartesEpreuve, ...cartesBilan, ...(section.autresIdees ? [...cartes, autresIdees] : cartes)];
    idees.replaceChildren(...garder([
      ...epreuves.flatMap((e) => [h('h2', { tabIndex: -1 }, `🎓 ${e.nom}`), h('p', { className: 'annonce-epreuve' }, annonceEpreuve(e))]),
      cartesEpreuve.length > 0 && h('div', { className: 'propositions', style: colonnesGrille(cartesEpreuve.length) }, cartesEpreuve),
      cartesBilan.length > 0 && h('h2', { tabIndex: -1 }, '🧭 Ton point de départ'),
      cartesBilan.length > 0 && h('div', { className: 'propositions', style: colonnesGrille(cartesBilan.length) }, cartesBilan),
      h('h2', { tabIndex: -1 }, '🎲 Des idées pour toi'),
      cartes.length > 0 && h('div', { className: 'propositions', style: colonnesGrille(cartes.length) }, cartes),
      etatIdees,
      section.autresIdees && autresIdees]));
  };
  afficherPropositions();
  quitterEcran = () => {
    actif = false; clearTimeout(minuteur);
    voile.lever(); // la barre de navigation, hors de l'écran, ne reste pas inerte
    app.removeEventListener('pointerdown', memoriser, true);
    app.removeEventListener('focusin', memoriser, true);
  };

  // Les deux autres voies sont repliées sous les Propositions : un bouton secondaire déplie son formulaire,
  // un seul à la fois, et le même bouton le replie.
  const voies = [
    { id: 'voie-sujet', libelle: '💡 Un sujet à moi', champ: sujet,
      formulaire: h('form', { className: 'colonne', noValidate: true, onsubmit: (ev) => {
        ev.preventDefault();
        // Sujet vérifié avant le Cadrage, comme le fera le serveur : pas de questions pour un sujet refusé.
        const message = messageSujet(sujet.value, config.sujetMax);
        erreurSujet.textContent = message ?? '';
        if (message) return sujet.focus();
        const texte = sujet.value.trim();
        demarrer({ cle: `sujet:${texte}`, mode: 'libre', envoi: async () => ({ sujet: texte }), sujet: texte });
      } }, h('label', { htmlFor: 'sujet' }, 'Ce que tu veux apprendre'), sujet, boutons[0], erreurSujet) },
  ];
  for (const voie of voies) {
    voie.bouton = h('button', { className: 'secondaire', ariaExpanded: 'false', onclick: () => deplier(voie) }, voie.libelle);
    voie.bouton.setAttribute('aria-controls', voie.id);
    voie.panneau = h('section', { id: voie.id, className: 'carte voie', hidden: true, ariaLabel: voie.libelle }, voie.formulaire);
  }
  const deplier = (choisie) => {
    for (const voie of voies) {
      const ouverte = voie === choisie && voie.panneau.hidden;
      voie.panneau.hidden = !ouverte;
      voie.bouton.ariaExpanded = String(ouverte);
      if (ouverte) voie.champ.focus();
    }
  };

  document.title = 'Une nouvelle ligne · Cartable';
  montrer(
    h('div', { className: 'nouvelle-tete' },
      retourAccueil(),
      h('h2', {}, 'Une nouvelle ligne')),
    idees,
    h('div', { className: 'nouvelle-voies' },
      h('div', { className: 'voies-boutons' }, voies.map((v) => v.bouton), h('a', { className: 'bouton-lien secondaire', href: '#/interro' }, TEXTES_INTERRO.bouton)),
      voies.map((v) => v.panneau)),
    voile.element);
}

// Préparer une interro (#344) : la matière, le jour et la photo de la leçon, puis où la ranger. Une Leçon existante
// reçoit la date de contrôle et la photo ; une notion du Point ou « C'est autre chose » ouvre une Leçon de révision.
function ecranPreparerInterro(profil) {
  const T = TEXTES_INTERRO;
  const choix = { categorie: null, jour: undefined }; // jour : undefined (pas choisi), null (« Je ne sais pas encore »), AAAA-MM-JJ
  const fichiers = h('input', { id: 'interro-fichiers', type: 'file', multiple: true, accept: '.pdf,image/*' });
  const pagesChoisies = h('p', { className: 'doux', role: 'status' });
  // Quelques mots à la place de la photo (#345) : une Interro décrite. S'il y a une photo, elle seule compte.
  const mots = h('input', { id: 'interro-mots', type: 'text', maxLength: config.sujetMax, autocomplete: 'off', placeholder: T.motsExemple });
  const motsDites = () => (fichiers.files.length ? '' : mots.value.trim());
  const erreur = h('p', { className: 'erreur', role: 'alert' });
  const voile = voileAttente();
  let actif = true;
  quitterEcran = () => { actif = false; voile.lever(); };

  // Une rangée de choix à un toucher : un seul est pressé.
  const rangee = (options, pressee, choisir) => {
    const boutons = options.map(({ libelle, valeur, style }) => h('button', { type: 'button', className: 'secondaire', ariaPressed: String(pressee(valeur)), style,
      onclick: () => { choisir(valeur); erreur.textContent = ''; boutons.forEach((b, i) => b.setAttribute('aria-pressed', String(pressee(options[i].valeur)))); } }, libelle));
    return h('div', { className: 'interro-choix' }, boutons);
  };
  const matieres = rangee((config.categoriesParNiveau[profil.niveau] ?? config.categories).map((c) => ({ libelle: c, valeur: c, style: styleLigne(c) })), (v) => choix.categorie === v, (v) => { choix.categorie = v; });
  const jours = rangee([...joursProposes(enJour(new Date())).map((j) => ({ libelle: j.libelle, valeur: j.jour })), { libelle: SANS_DATE, valeur: null }],
    (v) => choix.jour === v, (v) => { choix.jour = v; });
  fichiers.onchange = () => {
    pagesChoisies.textContent = fichiers.files.length ? confirmationFichiers([...fichiers.files].map((f) => f.name)) : '';
    erreur.textContent = '';
  };

  const lire = () => encoderFichiers(fichiers.files);
  // Un envoi sous le voile d'attente : la carte d'attente, puis la Leçon ; en cas d'erreur, réessayer ou revenir à l'écran.
  const lancer = (envoyer, retour) => {
    const essayer = async () => {
      voile.attendre({ mode: 'revision', categorie: choix.categorie, slug: profil.slug });
      try {
        const lecon = await envoyer();
        if (actif) location.hash = `#/lecon/${lecon.id}`;
      } catch (e) {
        if (!actif) return;
        voile.echouer({ message: messageDEchec(e), reessayer: essayer, revenir: retour });
      }
    };
    return essayer();
  };
  const dansUneLecon = (id) => lancer(async () => {
    const base = `eleves/${profil.slug}/lecons/${id}`;
    if (choix.jour) await api(`${base}/controle`, { method: 'POST', body: { dateControle: choix.jour } });
    return motsDites() ? api(base) : api(`${base}/sources`, { method: 'POST', body: { fichiers: await lire() } }); // des mots : la date seule, sans tour du prof
  }, () => {});
  // `notion` : la notion du Point choisie au rattachement ; la Leçon la porte dans ses mots (avec ceux de l'Élève, s'il y en a).
  const nouvelleLecon = async (notion) => {
    const cadrage = await cadrer('revision');
    if (!cadrage) return; // annulé : rien n'est envoyé
    lancer(async () => {
      const decrite = motsDites();
      const mots = [notion, decrite].filter(Boolean).join(' : ').slice(0, config.sujetMax);
      // Avec une photo, la Leçon garde quand même la matière choisie (et la notion) ; sans photo, c'est une Interro décrite.
      const corps = decrite ? { interro: { categorie: choix.categorie, mots } } : { interro: { categorie: choix.categorie, mots }, fichiers: await lire() };
      return api(`eleves/${profil.slug}/lecons`, { method: 'POST', body: { dateControle: choix.jour ?? undefined, ...corps, cadrage } });
    }, () => {});
  };

  const rattachement = h('section', { className: 'carte interro-rattachement', hidden: true, ariaLabel: T.rattachement });
  const groupe = (titre, boutons) => boutons.length > 0 ? h('div', { className: 'interro-groupe' }, h('h3', {}, titre), h('div', { className: 'cadrage-choix' }, boutons)) : null;
  const bouton = (libelle, onclick) => h('button', { type: 'button', className: 'secondaire', onclick }, libelle);
  const proposerRattachement = async () => {
    const q = new URLSearchParams({ categorie: choix.categorie, ...(motsDites() && { titre: motsDites() }) });
    const r = await api(`eleves/${profil.slug}/interro/rattachement?${q}`);
    const lecon = (l) => bouton(l.titre, () => dansUneLecon(l.id));
    rattachement.replaceChildren(...garder([
      h('h2', {}, T.rattachement), h('p', { className: 'doux' }, T.rattachementAide),
      groupe(T.groupes.meilleure, r.meilleure ? [lecon(r.meilleure)] : []),
      groupe(T.groupes.recentes, r.recentes.map(lecon)),
      groupe(T.groupes.notions, r.notions.map((n) => bouton(n, () => nouvelleLecon(n)))),
      h('div', { className: 'interro-groupe' }, h('div', { className: 'cadrage-choix' }, bouton(T.autreChose, () => nouvelleLecon())))]));
    rattachement.hidden = false;
    rattachement.querySelector('h2').tabIndex = -1;
    rattachement.querySelector('h2').focus();
  };

  const formulaire = h('form', { className: 'carte colonne interro-formulaire', noValidate: true, onsubmit: async (ev) => {
    ev.preventDefault();
    const manque = !choix.categorie ? T.manqueMatiere : choix.jour === undefined ? T.manqueJour : !fichiers.files.length && !mots.value.trim() ? T.manquePhotoOuMots : null;
    erreur.textContent = manque ?? '';
    if (manque) return;
    try { await proposerRattachement(); } catch { erreur.textContent = T.echec; }
  } },
  h('h3', {}, `1. ${T.matiere}`), matieres,
  h('h3', {}, `2. ${T.jour}`), jours,
  h('h3', {}, `3. ${T.photo}`), h('label', { htmlFor: 'interro-fichiers' }, T.photoAide), fichiers, pagesChoisies,
  h('label', { htmlFor: 'interro-mots' }, T.mots), mots,
  h('button', {}, T.continuer), erreur);

  document.title = `${T.titre} · Cartable`;
  montrer(
    h('div', { className: 'nouvelle-tete' }, retourAccueil(), h('h2', {}, T.titre)),
    formulaire, rattachement, voile.element);
}

// Libellé du bouton de chaque Rebond ; le serveur ne reçoit que l'action.
// L'Étape suivante montre le titre de la page annoncée par le prof, s'il est connu.
const LIBELLES_REBOND = { revoir: '🔁 Revoir', defi: '🏆 Défi', suivante: '➡️ Étape suivante', reviser: '📚 Réviser', commencer: '🚀 Commencer' };
const libelleRebond = (action, ensuite) => (action === 'suivante' && ensuite ? `${LIBELLES_REBOND.suivante} : ${ensuite}` : LIBELLES_REBOND[action]);

// Pendant que le prof prépare une page, l'Élève le voit se mettre au travail avant de passer aux Révisions du jour.
const DELAI_BASCULE_MS = 2500;

// Séance sans saisie libre : la page de leçon en plein écran. Une question du prof s'affiche au centre avec ses
// Réponses proposées ; après un quiz, son retour s'affiche au-dessus du bouton de la suite recommandée.
// Tout se déduit du dernier message du prof.
// `pageDemandee` : Page de leçon à ouvrir d'abord (lien d'une Révision du jour), sinon la dernière. `apercu` : ouverte
// depuis la vue parent, elle n'est pas notée comme une ouverture par l'Élève (indicateurs, #78).
async function ecranSession(profil, id, pageDemandee = null, { apercu = false } = {}) {
  let lecon = await api(`eleves/${profil.slug}/lecons/${id}${apercu ? '' : '?ouverture=1'}`);
  let attente = null; // { texte, centre } pendant que le prof travaille
  let retourFerme = false;
  const erreur = h('span', { className: 'erreur', role: 'alert' });
  const entete = h('div', { className: 'seance-tete' });
  const panneau = h('div', { className: 'panneau' });
  const calque = h('div', { ariaLive: 'polite' }); // question, attente ou retour de quiz, par-dessus la leçon, annoncés
  const fiche = h('div', { className: 'fiche', style: 'display:none' }); // Ma fiche, par-dessus tout le reste
  // Révisions du jour faites pendant que le prof prépare la suite (#49, US4), dans leur propre calque, comme Ma fiche :
  // elles ne bougent pas quand la page arrive, une barre le signale et ramène à la Leçon.
  const revisions = h('div', { className: 'fiche revisions-en-attente', style: 'display:none' });
  const barreRevisions = h('div', { className: 'fiche-barre' });
  const fermerRevisions = () => {
    arreterLecture();
    revisions.style.display = 'none';
    revisions.replaceChildren();
  };
  const afficherBarreRevisions = () => barreRevisions.replaceChildren(attente
    ? h('strong', {}, attente.prepare ? [profAuTravail({ petit: true }), ' 🧠 Mes révisions du jour · ton prof prépare ta page…'] : '🧠 Mes révisions du jour · ⏳ ton prof prépare la suite…')
    : h('strong', {}, erreur.textContent ? `⚠️ ${erreur.textContent}` : '✅ Ta page est prête !'),
  h('button', { className: attente ? 'secondaire' : '', onclick: fermerRevisions }, attente ? '↩️ Retour à la leçon' : '▶️ Retourner à la leçon'));
  const ouvrirRevisions = () => {
    afficherBarreRevisions();
    revisions.replaceChildren(barreRevisions, h('div', { className: 'revisions-defilement' }, revisionsDuJour(profil)));
    revisions.style.display = '';
  };
  let pagesAffichees, iframe;
  // Temps actif (#243) : pas pour le parent qui ouvre la Leçon en aperçu.
  const suivi = apercu ? null : suivreTempsActif(profil);

  // Ma fiche : les documents de référence de la Leçon, dans leur propre calque. La Page de leçon n'est jamais
  // rechargée : son iframe reste en place dessous, avec son quiz en cours.
  const ouvrirFiche = () => {
    const url = (r) => `/fichiers/${profil.slug}/${id}/reference/${r}`;
    const cadre = h('iframe', { src: url(lecon.references[0]), title: 'Ma fiche' });
    const choix = lecon.references.length > 1
      && h('select', { onchange: () => (cadre.src = url(choix.value)) }, lecon.references.map((r) => h('option', { value: r }, r.replace(/\.html$/, ''))));
    fiche.replaceChildren(
      h('div', { className: 'fiche-barre' }, h('strong', {}, '📋 Ma fiche'), choix,
        h('button', { className: 'secondaire', onclick: () => { fiche.style.display = 'none'; fiche.replaceChildren(); } }, '✕ Fermer')),
      cadre);
    fiche.style.display = '';
  };
  const LIBELLE_FICHE = 'Ma fiche'; // en icône à 390 px : le libellé reste dit au lecteur d'écran
  const boutonFiche = h('button', { className: 'secondaire fiche-ouvrir', ariaLabel: LIBELLE_FICHE, onclick: ouvrirFiche }, '📋', h('span', { className: 'fiche-libelle' }, ` ${LIBELLE_FICHE}`));

  // En-tête de Séance : l'Élève est sur la ligne de sa Leçon, à la couleur de sa Catégorie, comme sur sa carte
  // d'accueil : Niveau, nom, mot de Maîtrise (Acquis : dit par le terminus allumé), puis la ligne et sa prochaine station.
  const afficherEntete = () => {
    entete.style.cssText = styleLigne(lecon.categorie);
    entete.replaceChildren(...garder([
      retourAccueil(),
      h('div', { className: 'seance-titre' },
        niveauDeLecon(lecon),
        h('h2', { title: lecon.titre }, lecon.titre),
        motDeMaitrise(lecon)),
      ligneLecon(lecon, { ici: true }),
      lecon.references.length > 0 && boutonFiche,
      erreur]));
  };
  // Le panneau n'est reconstruit que si les pages changent : l'iframe garde sinon sa position (et son quiz).
  const afficherPanneau = () => {
    panneau.style.display = lecon.pages.length ? '' : 'none';
    if (!lecon.pages.length || pagesAffichees === lecon.pages.join()) return;
    pagesAffichees = lecon.pages.join();
    // Le réglage de lecture à voix haute du Profil est transmis à la page dans son adresse (Kit, lecture.js).
    const reglages = new URLSearchParams();
    if (profil.lectureVoixHaute) reglages.set('lecture', '1');
    if (profil.espacementLettres) reglages.set('espacement', '1'); // espacement des lettres du Profil (#160)
    const url = (p) => `/fichiers/${profil.slug}/${id}/lessons/${p}${reglages.size ? `?${reglages}` : ''}`;
    const choix = h('select', { onchange: () => (iframe.src = url(choix.value)) }, lecon.pages.map((p, i) => h('option', { value: p }, `Page ${i + 1} sur ${lecon.pages.length}`)));
    choix.value = lecon.pages.includes(pageDemandee) ? pageDemandee : lecon.pages.at(-1);
    pageDemandee = null; // seulement à l'ouverture : une nouvelle page du prof s'affiche ensuite comme d'habitude
    iframe = h('iframe', { src: url(choix.value), title: 'Leçon' });
    suivi?.suivreCadre(iframe); // les gestes dans la page et son quiz comptent comme temps actif (#243)
    panneau.replaceChildren(choix, iframe);
  };

  // Les cartes gagnées par ce quiz (#197) : lues une fois par Retour, la zone survit aux redessins de l'écran.
  const zonesCartes = new WeakMap();
  const cartesDuRetour = (retour) => {
    if (!aUnGain({ paliers: retour.nouveauxBadges, lignes: retour.nouvellesCartesLigne, saisons: retour.nouvellesSaisons })) return null;
    if (!zonesCartes.has(retour)) zonesCartes.set(retour, cartesDuGainEcran(profil, { paliers: retour.nouveauxBadges, lignes: retour.nouvellesCartesLigne, saisons: retour.nouvellesSaisons }));
    return zonesCartes.get(retour);
  };
  const afficher = () => {
    afficherPanneau();
    const prof = lecon.messages.findLast((m) => m.role === 'agent');
    const voile = lecon.pages.length ? 'voile' : '';
    const bulle = (...enfants) => h('div', { className: 'bulle-prof' }, ...enfants);
    let contenu = null;
    if (attente?.centre) {
      contenu = h('div', { className: `seance-centre ${voile}` }, attente.prepare && profAuTravail(), bulle(attente.texte),
        h('button', { className: 'secondaire', onclick: ouvrirRevisions }, '🧠 Faire mes révisions du jour en attendant'));
    }
    else if (attente) contenu = h('div', { className: 'apres-quiz' }, h('div', { className: 'retour' }, attente.texte));
    else if (prof?.retourQuiz) {
      const { action, score } = prof.retourQuiz;
      const { ensuite } = lecon; // titre prévu par le prof (lesson.json), ou annoncé par un ancien Retour de quiz
      contenu = h('div', { className: 'apres-quiz' },
        !retourFerme && h('div', { className: 'retour' },
          h('button', { className: 'secondaire fermer', title: 'Fermer', ariaLabel: 'Fermer', onclick: () => { retourFerme = true; afficher(); } }, '✕'),
          prof.texte),
        cartesDuRetour(prof.retourQuiz),
        action === 'terminee'
          ? [h('div', { className: 'lecon-terminee' }, h('strong', {}, '🏆 Leçon terminée'), h('small', {}, `Défi : ${score} %`), recompensesLecon(lecon)),
             ...lecon.rebondsProposes.map((r) => h('button', { className: 'secondaire', onclick: () => choisirRebond(r) }, libelleRebond(r, ensuite)))]
          : lecon.rebondsProposes.map((r) => h('button', { className: 'action-suivante', onclick: () => choisirRebond(r) }, libelleRebond(r, ensuite), h('small', {}, prof.retourQuiz.pretest ? 'Pré-test : hors score' : `Quiz : ${score} %`))));
    } else if (prof && (prof.choix || !lecon.pages.length)) {
      // Sans Réponses proposées ni page à montrer, l'élève doit quand même pouvoir continuer.
      // Fin de Leçon libre (#262) : les pistes pour la suite (« Continuer : <suite> » en tête) en principal, puis
      // « J'ai fini pour aujourd'hui » en secondaire, sans « Je ne sais pas ».
      const suite = prof.choix?.length > 1 && prof.choix.at(-1) === J_AI_FINI;
      const choix = suite ? prof.choix : [...(prof.choix ?? ["D'accord 👍"]), 'Je ne sais pas 🤷'];
      contenu = h('div', { className: `seance-centre ${voile}` },
        bulle(prof.texte),
        h('div', { className: 'choix' }, choix.map((c, i) => h('button', { className: suite && i === choix.length - 1 ? 'secondaire' : '', onclick: () => repondre(c) }, c))));
    }
    else if (pasCommencee(lecon) && !lecon.messages.length) {
      // Leçon ouverte par le Point (#298) : première Séance sans Cadrage ni Pré-test.
      contenu = h('div', { className: 'seance-centre' },
        bulle(`En classe, tu as vu « ${lecon.point.notion} ». On commence par là ?`),
        h('div', { className: 'choix' }, h('button', { onclick: demarrer }, 'Commencer')));
    }
    calque.replaceChildren(...garder([contenu]));
  };

  // Un tour de parole : on montre que le prof travaille, puis l'écran suit son nouveau message.
  // L'attente centrée d'un tour de page (#330) suit l'étape du tour : le prof qui corrige son quiz « relit sa copie ».
  let suiviEtape = null;
  const arreterSuivi = () => { suiviEtape?.arreter(); suiviEtape = null; };
  // Quand le prof prépare une page (`prepare`), l'écran passe tout seul aux Révisions du jour après un court instant,
  // s'il y en a à faire : l'Élève voit d'abord le prof se mettre au travail. Une seule fois par tour ; s'il revient
  // à la Leçon, on ne le renvoie pas aux révisions.
  let bascule = null;
  let numeroTour = 0;
  const basculerVersRevisions = (pour) => {
    clearTimeout(bascule);
    const n = ++numeroTour;
    if (apercu || !pour.prepare) return;
    const dues = api(`eleves/${profil.slug}/revisions`).then((r) => r.dues > 0, () => false);
    const toujours = () => n === numeroTour && attente && revisions.isConnected && revisions.style.display === 'none';
    bascule = setTimeout(async () => { if (toujours() && await dues && toujours()) ouvrirRevisions(); }, DELAI_BASCULE_MS);
  };
  const tour = async (nouvelleAttente, requete) => {
    attente = nouvelleAttente;
    erreur.textContent = '';
    afficher();
    basculerVersRevisions(nouvelleAttente);
    arreterSuivi();
    suiviEtape = !nouvelleAttente.centre ? null : suivreEtape(() => api(`eleves/${profil.slug}/tour`), (etape) => {
      if (etape !== 'relit' || attente?.texte !== nouvelleAttente.texte) return;
      attente = { ...nouvelleAttente, texte: `⏳ ${TITRE_RELECTURE}` };
      afficher();
    });
    try {
      lecon = await requete();
      retourFerme = false;
    } catch (e) { erreur.textContent = e.message; }
    arreterSuivi();
    clearTimeout(bascule);
    attente = null;
    afficherEntete();
    afficher();
    afficherBarreRevisions();
  };
  const demarrer = () => tour({ texte: '⏳ Ton prof prépare ta première page…', centre: true, prepare: true },
    () => api(`eleves/${profil.slug}/lecons/${id}/demarrage`, { method: 'POST', body: {} }));
  const repondre = (texte) => tour({ texte: '⏳ Ton prof prépare la suite…', centre: true },
    () => api(`eleves/${profil.slug}/lecons/${id}/messages`, { method: 'POST', body: { texte } }));
  const choisirRebond = (action) => tour({ texte: '⏳ Ton prof prépare la suite…', centre: true, prepare: true },
    () => api(`eleves/${profil.slug}/lecons/${id}/rebonds`, { method: 'POST', body: { action } }));

  // Les quiz des pages de leçon envoient leur score par postMessage (voir les consignes de l'agent) :
  // on l'enregistre, puis le prof le commente.
  const recevoirScore = async (ev) => {
    if (!iframe || ev.source !== iframe.contentWindow || ev.data?.type !== 'cartable-score' || attente) return;
    const { type, ...corps } = ev.data; // score, page, Objectifs couverts… : le serveur valide
    try {
      lecon = await api(`eleves/${profil.slug}/lecons/${id}/scores`, { method: 'POST', body: corps });
      afficherEntete();
    } catch (e) { return (erreur.textContent = e.message); }
    pagesScorees.add(corps.page);
    for (const s of signalementsEnAttente.filter((x) => x.page === corps.page)) {
      signalementsEnAttente.splice(signalementsEnAttente.indexOf(s), 1);
      envoyerSignalement(s);
    }
    tour({ texte: '⏳ Un instant…' }, () => api(`eleves/${profil.slug}/lecons/${id}/retours`, { method: 'POST', body: corps }));
  };
  // Signalements de Questions du quiz de la page (#146), envoyés par le Kit : la Question n'est dans la Banque qu'une fois
  // le score enregistré, donc ceux qui arrivent avant attendent. Le Kit confirme tout de suite à l'Élève.
  const pagesScorees = new Set();
  const signalementsEnAttente = [];
  const envoyerSignalement = ({ page, id: question, raison }) =>
    api(`eleves/${profil.slug}/signalements`, { method: 'POST', body: { lecon: id, page, id: question, raison } }).catch((e) => { erreur.textContent = e.message; });
  const recevoirSignalement = (ev) => {
    if (!iframe || ev.source !== iframe.contentWindow || ev.data?.type !== 'cartable-signalement') return;
    const { page, id: question, raison } = ev.data;
    if (pagesScorees.has(page)) envoyerSignalement({ page, id: question, raison });
    else signalementsEnAttente.push({ page, id: question, raison });
  };
  // Prédictions de la page (#157), envoyées par le Kit : seulement un événement daté pour les indicateurs, jamais un score ;
  // le parent qui ouvre la Leçon en aperçu n'en fait pas (il n'y a pas d'Élève qui répond).
  const recevoirPrediction = (ev) => {
    if (apercu || !iframe || ev.source !== iframe.contentWindow || ev.data?.type !== 'cartable-prediction') return;
    const { page, id: prediction, juste } = ev.data;
    api(`eleves/${profil.slug}/predictions`, { method: 'POST', body: { lecon: id, page, id: prediction, juste } }).catch(() => {});
  };
  window.addEventListener('message', recevoirSignalement);
  window.addEventListener('message', recevoirPrediction);
  window.addEventListener('message', recevoirScore);
  quitterEcran = () => { suivi?.arreter(); suiviEtape?.arreter(); window.removeEventListener('message', recevoirScore); window.removeEventListener('message', recevoirSignalement); window.removeEventListener('message', recevoirPrediction); };

  afficherEntete();
  afficher();
  montrer(
    entete,
    // Interro décrite sans photo (#345) : phrase fixe de l'appli, pas du prof.
    lecon.interro && lecon.sansDocument && h('p', { className: 'doux interro-sans-photo', role: 'note' }, PHRASE_INTERRO_DECRITE),
    h('div', { className: 'seance' }, panneau, calque, fiche, revisions));
}

let chargements = 0; // numéro de la navigation en cours : une plus ancienne ne dessine plus rien
async function route() {
  retirerMessageLecon(); // « Leçon rangée · Annuler » ne suit pas l'Élève sur un autre écran
  quitterEcran();
  arreterLecture(); // une lecture à voix haute des Révisions du jour s'arrête en changeant d'écran
  quitterEcran = () => {};
  document.title = 'Cartable'; // un écran qui a son propre titre le pose lui-même
  const moi = ++chargements;
  app.ariaBusy = 'true';
  const dessinsAvant = dessins;
  try {
    await avecAttente(() => afficherEcran(), {
      // Un écran déjà dessiné qui attend encore une lecture secondaire garde sa place (Mon profil effacé, sinon).
      afficher: () => { if (moi === chargements && dessins === dessinsAvant) indicateurAttente(); },
      masquer: () => { if (moi === chargements) retirerAttente(); },
    });
  } catch (e) {
    if (moi !== chargements) return; // une navigation plus récente a pris la main
    montrer(blocErreur('Impossible de charger cet écran pour le moment. Vérifie que l’appli tourne encore, puis réessaie.'));
  } finally {
    if (moi === chargements) app.ariaBusy = 'false';
  }
}

// Indicateur d'attente, posé seulement si le chargement traîne (DELAI_ATTENTE_MS) : une carte avec la ligne « en travaux »
// (ses pointillés s'arrêtent sous prefers-reduced-motion) et une phrase ; la zone d'état #etat l'annonce sans prendre le focus.
const zoneEtat = document.getElementById('etat');
function indicateurAttente() {
  montrer(h('section', { className: 'carte attente-chargement', style: '--ligne: var(--ligne-autre)' },
    h('div', { ariaHidden: 'true' }, ligneLecon({ objectifs: [] })),
    h('p', { className: 'doux' }, 'Chargement en cours…')));
  zoneEtat.textContent = 'Chargement en cours…';
}
function retirerAttente() {
  zoneEtat.textContent = '';
  app.querySelector('.attente-chargement:not(.attente-point)')?.remove();
}

async function afficherEcran() {
  config ??= await api('config');
  const [, page, id, sousPage] = location.hash.split('/');
  if (page === 'nouvel-eleve') return await ecranNouvelEleve();
  if (page === 'reglages') { barreNav(null); return await ecranReglages({ h, api, montrer }); } // communs à tous les Élèves, sans Profil
  // 404 : Profil introuvable, on choisit l'Élève. Toute autre erreur (500, réseau) remonte au message d'erreur du
  // routeur, qui garde le pseudo choisi pour que « Réessayer » reprenne au même endroit.
  const { profil } = await chargerProfil((slug) => api(`eleves/${slug}`), pseudoCourant());
  document.documentElement.classList.toggle('espacement-lettres', !!profil?.espacementLettres); // réglage du Profil (#160)
  if (!profil) return await ecranChoix();
  barreNav(profil);
  if (page === 'profil') return await ecranProfil(profil);
  if (page === 'parent') return await ecranParent(profil);
  if (page === 'nouvelle-lecon') return ecranNouvelleLecon(profil);
  if (page === 'interro') return ecranPreparerInterro(profil);
  if (page === 'lecon') return await ecranSession(profil, id, sousPage && decodeURIComponent(sousPage));
  if (page === 'apercu') return await ecranSession(profil, id, null, { apercu: true });
  if (page === 'revisions') return await ecranRevisions(profil, id && decodeURIComponent(id));
  if (page === 'badges') return await ecranBadges(profil);
  if (page === 'point' && id === 'serie') return await ecranSeriePoint(profil);
  if (page === 'point') return await ecranPoint(profil, { h, api, montrer, styleLigne, ligneLecon });
  if (page === 'programme') return await ecranProgramme(profil, id && decodeURIComponent(id), { h, api, montrer, styleLigne, station, insecables, retourAccueil, ouvrirAttendu: (a) => ouvrirAttendu(profil, a), ouvrirPoint: (categorie, theme) => ouvrirPoint(profil, categorie, theme) });
  return await ecranAccueil(profil);
}

window.addEventListener('hashchange', route);
route();
