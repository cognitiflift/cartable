// Point de la semaine (#246) : l'écran de l'Élève et son encart d'accueil. Une photo du journal de classe (une ou deux
// pages), ou les Réponses proposées si l'Élève ne l'a pas ; une ligne par matière à confirmer en un geste ; puis les
// 3 ou 4 questions des seules Matières à soutenir, dans la Leçon du chapitre. Aucun rappel insistant, aucun reproche.
// `outils` : { h, api, montrer, styleLigne, ligneLecon } de public/app.js (pas d'import circulaire).

import { lignesDuPoint } from './doute-matiere.js';

export const TITRE_POINT = '🗓️ Point de la semaine';
export const C_ETAIT_DUR = 'C’était dur 😓';
const SONDE_MS = 2000;

const lireFichier = (f) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve({ nom: f.name, data: String(r.result).split(',')[1] });
  r.onerror = () => reject(new Error('Photo illisible'));
  r.readAsDataURL(f);
});

// Créneau d'origine en mots (#268, CONTEXT.md « Créneau ») : « Mardi 5-6 » ; des Périodes qui ne se suivent pas,
// « Lundi 1-3 et 7-8 » ; sans Période notée (une absence), « Lundi (sans période notée) ».
const SANS_PERIODE = ' (sans période notée)';
export function texteCreneau({ jour, periodes = [] }) {
  const suites = [];
  for (const p of periodes) {
    const derniere = suites.at(-1);
    if (derniere && p === derniere[1] + 1) derniere[1] = p; else suites.push([p, p]);
  }
  const jourEnMots = jour.charAt(0).toUpperCase() + jour.slice(1);
  return suites.length ? `${jourEnMots} ${suites.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(' et ')}` : `${jourEnMots}${SANS_PERIODE}`;
}
// Dans l'ordre de la semaine, même pour un Point enregistré dans le désordre : la ligne se lit comme le journal.
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
export const dansLOrdre = (creneaux = []) => [...(creneaux ?? [])]
  .sort((a, b) => JOURS.indexOf(a.jour) - JOURS.indexOf(b.jour) || (a.periodes?.[0] ?? 0) - (b.periodes?.[0] ?? 0));
// Les mêmes, pour un lecteur d'écran : en toutes lettres et tous (« 3-4 » se lirait « 3 tiret 4 »).
export const creneauxLus = (creneaux = []) => dansLOrdre(creneaux).map(({ jour, periodes = [] }) => (periodes.length
  ? `${jour}, période${periodes.length > 1 ? 's' : ''} ${periodes.length > 1 ? `${periodes.slice(0, -1).join(', ')} et ${periodes.at(-1)}` : periodes[0]}`
  : `${jour}${SANS_PERIODE}`)).join(' ; ');
// Créneaux d'une ligne du Point : les 3 premiers puis « +n autre(s) » ; aucun créneau, rien.
export function creneauxCourts(creneaux = [], max = 3) {
  const tries = dansLOrdre(creneaux);
  const reste = tries.length - max;
  return tries.length ? `${tries.slice(0, max).map(texteCreneau).join(', ')}${reste > 0 ? ` +${reste} autre${reste > 1 ? 's' : ''}` : ''}` : '';
}

// Ce qui reste à faire cette semaine : le Point lui-même, ou les questions d'une Matière à soutenir pas encore faites.
export const questionsAFaire = (etat) => (etat?.cetteSemaine?.matieres ?? []).filter((m) => m.questions && m.lecon && !m.resultat);
export const pointEnAttente = (etat) => Boolean(etat && (etat.aProposer || questionsAFaire(etat).length));

// Encart de l'accueil : une carte simple, en retrait, jamais un bouton plein ni un compte à rebours.
export function encartPoint(etat, { h }) {
  if (!pointEnAttente(etat)) return null;
  const reste = questionsAFaire(etat);
  const detail = etat.aProposer
    ? 'Ce que tu as vu en classe cette semaine, en 5 à 10 minutes.'
    : `Il te reste les questions en ${reste.map((m) => m.categorie).join(', ')}.`;
  return h('a', { className: 'carte encart-point', href: '#/point' }, h('span', { className: 'cartouche-type' }, 'Cette semaine'), h('strong', {}, TITRE_POINT), h('span', { className: 'doux' }, detail));
}

export async function ecranPoint(profil, { h, api, montrer, styleLigne, ligneLecon }) {
  const url = `eleves/${profil.slug}/point`;
  let etat = await api(url);
  let sansPhoto = false;
  let minuteur = null;
  // Choix de l'Élève par matière : { etat: 'vu' | 'rien', notion, corriger, lecon }.
  const choix = new Map();
  const statut = h('p', { className: 'doux', role: 'status' });
  const erreur = h('p', { className: 'erreur', role: 'alert' });

  const envoyer = async (corps, methode = 'PUT', chemin = url) => {
    erreur.textContent = '';
    try { return await api(chemin, { method: methode, body: corps }); } catch (e) { erreur.textContent = e.message; return null; }
  };

  // 1. La photo du journal, ou « Je n'ai pas mon journal ».
  const depot = () => {
    const fichiers = h('input', { id: 'journal-fichiers', className: 'champ-fichier', type: 'file', multiple: true, accept: 'image/*,.pdf' });
    // Champ natif visuellement caché, étiquette en bouton secondaire, noms des photos choisies dessous (#242).
    const noms = h('span', { className: 'doux noms-fichiers', ariaLive: 'polite' });
    fichiers.addEventListener('change', () => { noms.textContent = [...fichiers.files].map((f) => f.name).join(', '); });
    const lire = h('button', { onclick: async () => {
      if (!fichiers.files.length) { erreur.textContent = 'Choisis d’abord la photo de ton journal.'; return; }
      lire.disabled = true;
      const corps = { fichiers: await Promise.all([...fichiers.files].map(lireFichier)) };
      const r = await envoyer(corps, 'POST', `${url}/journal`);
      lire.disabled = false;
      if (r) { etat = r; afficher(); }
    } }, 'Lire mon journal');
    return h('div', { className: 'point-depot carte' },
      h('p', {}, 'Photo de ton journal de classe, toute la semaine (deux photos si elle tient sur deux pages)'),
      fichiers, h('label', { htmlFor: 'journal-fichiers', className: 'bouton-fichier' }, '📷 Choisir la photo'), noms,
      h('div', { className: 'point-actions' }, lire,
        h('button', { className: 'secondaire', onclick: () => { sansPhoto = true; afficher(); } }, 'Je n’ai pas mon journal')));
  };

  // 2. Une ligne par matière : « Maths : les fractions ? » ✔️ / ✏️ / ✖️. Un doute : l'appli demande, sans deviner.
  const proposeesDe = (categorie) => etat.proposees.find((p) => p.categorie === categorie)?.notions ?? [];
  const ligneMatiere = ({ categorie, notion = '', doute, creneaux = [] }) => {
    const c = choix.get(categorie) ?? { notion };
    choix.set(categorie, c);
    const soutenue = etat.soutenir.includes(categorie);
    const question = notion && !doute ? `${notion} ?` : doute ? `${doute}. Qu’as-tu vu ?` : 'Qu’as-tu vu cette semaine ?';
    const zone = h('li', { className: `point-matiere${c.etat ? ` ${c.etat}` : ''}`, style: styleLigne(categorie) });
    const redessiner = () => zone.replaceWith(ligneMatiere({ categorie, notion, doute, creneaux }));
    const geste = (libelle, quoi, attrs = {}) => h('button', { className: 'secondaire', ariaPressed: String(c.etat === quoi && !c.corriger), ...attrs }, libelle);
    const corriger = c.corriger || (!notion || doute);
    // append natif : un enfant absent (false, undefined) s'écrirait en texte, on l'écarte.
    zone.append(...[
      h('div', { className: 'point-matiere-tete' }, h('strong', {}, categorie), soutenue && h('span', { className: 'doux' }, ' · à soutenir : 3 ou 4 questions')),
      // Créneaux d'origine (#268), en petit sous la matière : un indice pour se souvenir du cours ; la liste entière à l'oreille.
      creneaux.length > 0 && h('small', { className: 'point-creneaux doux' },
        h('span', { ariaHidden: 'true' }, creneauxCourts(creneaux)), h('span', { className: 'lecteur-seul' }, `En classe : ${creneauxLus(creneaux)}`)),
      h('p', {}, question),
      h('div', { className: 'point-gestes' },
        notion && !doute && geste('✔️ Oui', 'vu', { onclick: () => { Object.assign(c, { etat: 'vu', notion, corriger: false }); redessiner(); } }),
        notion && !doute && geste('✏️ Corriger', 'corriger', { ariaPressed: String(Boolean(c.corriger)), onclick: () => { Object.assign(c, { corriger: true, etat: undefined }); redessiner(); } }),
        geste('✖️ Rien vu', 'rien', { onclick: () => { Object.assign(c, { etat: 'rien', corriger: false }); redessiner(); } })),
      corriger && c.etat !== 'rien' && h('div', { className: 'point-corriger' },
        proposeesDe(categorie).length > 0 && h('div', { className: 'point-proposees' }, proposeesDe(categorie).slice(0, 8).map((n) =>
          h('button', { className: 'secondaire', ariaPressed: String(c.etat === 'vu' && c.notion === n), onclick: () => { Object.assign(c, { etat: 'vu', notion: n }); redessiner(); } }, n))),
        h('label', { className: 'champ-point' }, h('span', { className: 'doux' }, 'Ou écris le chapitre en quelques mots'),
          h('input', { value: c.etat === 'vu' ? c.notion : '', maxLength: 160, onchange: (e) => { const v = e.target.value.trim(); Object.assign(c, v ? { etat: 'vu', notion: v } : { etat: undefined }); redessiner(); } })))]
      .filter((e) => e != null && e !== false));
    return zone;
  };

  // Doute sur la matière (#269) : un créneau que l'agent n'a pas su ranger, une ligne à part, tranchée par l'Élève
  // (Catégorie en jeu, « Une autre matière… » ou « Pas un cours »). Tranché, il rejoint la ligne de sa Catégorie
  // (public/doute-matiere.js) ; « ↩️ Changer » le rouvre. `tranches[i]` : Catégorie, null (pas un cours) ou undefined.
  const tranches = [];
  const autresOuvertes = new Set();
  let confirmation = null;
  let bloque = false; // « C'est bon » refusé : chaque doute encore ouvert le dit sur place, pas seulement en bas.
  const DOUTE_OUVERT = 'Dis-moi d’abord';
  // Redessine la confirmation (les lignes changent avec les doutes) et rend le focus au geste suivant.
  const rafraichir = (...focus) => {
    const ancienne = confirmation;
    const nouvelle = lignes();
    ancienne.replaceWith(nouvelle);
    if (erreur.textContent.startsWith(DOUTE_OUVERT)) erreur.textContent = '';
    focus.map((f) => nouvelle.querySelector(f)).find(Boolean)?.focus();
  };
  const ligneDoute = (d, i) => {
    const t = tranches[i];
    const quand = d.creneau && [h('span', { ariaHidden: 'true' }, `${texteCreneau(d.creneau)} : `), h('span', { className: 'lecteur-seul' }, `${creneauxLus([d.creneau])} : `)];
    // Tranché : le focus passe au doute ouvert suivant, sinon à « Changer » de celui-ci.
    const choisir = (categorie) => () => {
      tranches[i] = categorie;
      autresOuvertes.delete(i);
      rafraichir('.point-doute:not(.tranche) button', `#point-doute-${i} .point-doute-changer`);
    };
    if (t !== undefined) {
      return h('li', { className: 'point-doute tranche', id: `point-doute-${i}`, ...(t && { style: styleLigne(t) }) },
        h('p', {}, quand, h('em', {}, d.contenu), t ? [' → en ', h('strong', { className: 'point-doute-matiere' }, t)] : ' → pas un cours'),
        h('div', { className: 'point-gestes' }, h('button', { className: 'secondaire point-doute-changer', ariaLabel: `Changer la matière de ${d.contenu}`,
          onclick: () => { tranches[i] = undefined; rafraichir(`#point-doute-${i} button`); } }, '↩️ Changer')));
    }
    // Aucune Catégorie en jeu (toutes écartées) : la liste entière d'emblée, sans bouton pour la déplier.
    const enJeu = d.categories ?? [];
    const ouverte = autresOuvertes.has(i) || !enJeu.length;
    const autres = etat.categories.filter((c) => !enJeu.includes(c));
    // Toujours dans le même ordre : les matières (en jeu, puis toutes), et « Pas un cours » en dernier.
    return h('li', { className: 'point-doute', id: `point-doute-${i}` },
      h('p', {}, quand, h('em', {}, d.contenu), ', c’était en … ?'),
      bloque && h('p', { className: 'erreur' }, 'Choisis d’abord la matière de ce cours.'),
      enJeu.length > 0 && h('div', { className: 'point-gestes' },
        enJeu.map((c) => h('button', { className: 'secondaire', style: styleLigne(c), onclick: choisir(c) }, c)),
        h('button', { className: 'secondaire', ariaExpanded: String(ouverte), onclick: () => {
          if (ouverte) autresOuvertes.delete(i); else autresOuvertes.add(i);
          rafraichir(`#point-doute-${i} [aria-expanded]`);
        } }, 'Une autre matière…')),
      ouverte && h('div', { className: 'point-autres-matieres' },
        h('p', { className: 'doux' }, enJeu.length ? 'Toutes les matières :' : 'Choisis la matière :'),
        h('div', { className: 'point-proposees', role: 'group', ariaLabel: `Matières pour ${d.contenu}` },
          autres.map((c) => h('button', { className: 'secondaire', style: styleLigne(c), onclick: choisir(c) }, c)))),
      h('div', { className: 'point-gestes' }, h('button', { className: 'secondaire', onclick: choisir(null) }, '✖️ Pas un cours')));
  };

  const lignes = () => {
    const doutes = etat.reperage?.etat === 'pret' ? etat.reperage.doutesMatiere ?? [] : [];
    // Un journal où seule une absence est lisible (#268) n'a aucune ligne : l'Élève choisit comme sans photo.
    const lues = etat.reperage?.etat === 'pret' && (etat.reperage.matieres.length || doutes.length)
      ? lignesDuPoint(etat.reperage.matieres, doutes, tranches) : null;
    // Sans photo : les Matières à soutenir d'abord, puis les autres matières de la grille (« Autre » écarté).
    const liste = lues?.matieres ?? [...etat.soutenir, ...etat.categories.filter((c) => c !== 'Autre' && !etat.soutenir.includes(c))].map((categorie) => ({ categorie }));
    const valider = h('button', { onclick: () => confirmer(liste, lues ? lues.ouverts.map((i) => doutes[i]) : []) }, 'C’est bon');
    confirmation = h('div', { className: 'point-confirmation' },
      doutes.length > 0 && h('div', { className: 'point-doutes-bloc' },
        h('p', {}, doutes.length > 1 ? 'Ces cours, je ne sais pas dans quelle matière les ranger. Dis-le-moi :' : 'Ce cours, je ne sais pas dans quelle matière le ranger. Dis-le-moi :'),
        h('ol', { className: 'point-matieres point-doutes' }, doutes.map(ligneDoute))),
      h('p', {}, lues ? 'Voici ce que j’ai lu dans ton journal. Vérifie chaque matière :' : 'Pour chaque matière, choisis ce que tu as vu en classe cette semaine.'),
      liste.length > 0 && h('ol', { className: 'point-matieres' }, liste.map(ligneMatiere)),
      h('div', { className: 'point-actions' }, valider,
        h('button', { className: 'secondaire', onclick: () => conge() }, 'Pas d’école cette semaine')));
    return confirmation;
  };

  const corpsDe = (liste) => liste.map(({ categorie, creneaux }) => ({ categorie, ...choix.get(categorie), ...(creneaux && { creneaux }) })).filter((m) => m.etat);
  const confirmer = async (liste, ouverts = []) => {
    // Pas de Point tant qu'un doute sur la matière reste ouvert : l'appli ne range jamais un cours à la place de l'Élève.
    if (ouverts.length) {
      const lesquels = ouverts.map((d) => (d.creneau ? texteCreneau(d.creneau) : `« ${d.contenu} »`)).join(', ');
      // Le message est en bas, le doute en haut : chaque doute ouvert le redit sur place, le focus va au premier.
      bloque = true;
      rafraichir('.point-doute:not(.tranche) button');
      erreur.textContent = `${DOUTE_OUVERT} dans quelle matière ranger ${lesquels} (ou « Pas un cours »).`;
      return;
    }
    const matieres = corpsDe(liste);
    const manque = liste.filter(({ categorie }) => etat.soutenir.includes(categorie) && !choix.get(categorie)?.etat);
    if (!matieres.length || manque.length) {
      erreur.textContent = manque.length ? `Dis-moi encore ce que tu as vu en ${manque.map((m) => m.categorie).join(', ')} (ou « Rien vu »).` : 'Confirme au moins une matière.';
      return;
    }
    const r = await envoyer({ matieres });
    if (!r) return;
    etat = r;
    if (r.aChoisir) return afficherChoix(r.aChoisir, matieres);
    afficher();
  };
  const conge = async () => {
    const categories = etat.soutenir.length ? etat.soutenir : etat.categories.slice(0, 1);
    const r = await envoyer({ matieres: categories.map((categorie) => ({ categorie, etat: 'rien' })) });
    if (r) { etat = r; afficher(); }
  };

  // Notion qui hésite entre deux Leçons : l'Élève choisit le chapitre, ou en ouvre un nouveau.
  const afficherChoix = (aChoisir, matieres) => {
    const faits = new Map();
    const bloc = h('div', { className: 'point-choix' }, h('p', {}, 'Ça continue quel chapitre ?'),
      aChoisir.map(({ categorie, notion, lecons }) => h('fieldset', { className: 'carte', style: styleLigne(categorie) },
        h('legend', {}, `${categorie} : ${notion}`),
        h('div', { className: 'point-gestes' }, [...lecons.map((l) => ({ id: l.id, titre: l.titre })), { id: 'nouvelle', titre: '🆕 Un nouveau chapitre' }].map((l) =>
          h('button', { className: 'secondaire', onclick: async (e) => {
            faits.set(categorie, l.id);
            e.target.parentElement.querySelectorAll('button').forEach((b) => (b.ariaPressed = String(b === e.target)));
            if (faits.size < aChoisir.length) return;
            const r = await envoyer({ matieres: matieres.map((m) => (faits.has(m.categorie) ? { ...m, lecon: faits.get(m.categorie) } : m)) });
            if (r) { etat = r; afficher(); }
          } }, l.titre))))));
    montrer(entete(), bloc, erreur);
  };

  // 3. Cette semaine : ce qui est noté, et les questions des Matières à soutenir.
  const recap = () => h('div', { className: 'point-recap' },
    h('p', {}, 'C’est noté pour cette semaine, merci !'),
    h('ul', { className: 'point-matieres' }, etat.cetteSemaine.matieres.map((m) => h('li', { className: 'point-matiere', style: styleLigne(m.categorie) },
      h('strong', {}, m.categorie), ' : ', m.notion ?? 'rien vu',
      m.questions && m.lecon && (m.resultat
        ? h('span', { className: 'doux' }, ' · questions faites ✔️')
        : h('div', { className: 'point-actions' }, h('button', { onclick: (e) => questions(m, e.target) }, `Mes 3 ou 4 questions en ${m.categorie}`))),
      m.veille && h('div', { className: 'point-gestes' }, h('button', { className: 'secondaire', ariaPressed: String((etat.cetteSemaine.dur ?? []).includes(m.categorie)),
        onclick: () => dur(m.categorie, !(etat.cetteSemaine.dur ?? []).includes(m.categorie)) }, C_ETAIT_DUR))))),
    h('p', {}, 'Bravo, ta semaine est rangée. Rendez-vous la semaine prochaine pour le prochain Point.'),
    h('p', {}, h('a', { className: 'bouton', href: '#/' }, '← Mes leçons')));
  // « C'était dur » (#250, facultatif) : la matière sera sondée d'abord au prochain Point.
  const dur = async (categorie, valeur) => {
    const r = await envoyer({ categorie, dur: valeur }, 'PUT', `${url}/dur`);
    if (r) { etat = r; afficher(); }
  };
  const questions = async (m, bouton) => {
    bouton.disabled = true;
    statut.textContent = 'Le prof prépare tes questions…';
    const lecon = await envoyer({ categorie: m.categorie }, 'POST', `${url}/questions`);
    statut.textContent = '';
    bouton.disabled = false;
    if (lecon) location.hash = `#/lecon/${lecon.id}`;
  };

  const entete = () => [h('h2', { tabIndex: -1 }, TITRE_POINT), h('p', { className: 'doux' }, 'Un seul point pour toutes tes matières, 5 à 10 minutes. Ce n’est pas une note.')];
  function afficher() {
    clearTimeout(minuteur);
    const r = etat.reperage?.etat;
    let corps;
    if (etat.cetteSemaine && !etat.aProposer) corps = recap();
    else if (r === 'en-cours') {
      // L'attente habituelle de l'appli : la ligne « en travaux » et le retour à l'accueil, le relevé attendra.
      corps = h('section', { className: 'carte attente-chargement attente-point', style: '--ligne: var(--ligne-autre)' },
        ligneLecon && h('div', { ariaHidden: 'true' }, ligneLecon({ objectifs: [] })),
        h('p', { role: 'status' }, 'Je lis ton journal… en général moins d’une minute. Tu peux partir : je garde la lecture.'),
        h('p', {}, h('a', { className: 'retour-accueil', href: '#/' }, '← Mes leçons')));
      minuteur = setTimeout(async () => {
        if (!location.hash.startsWith('#/point')) return;
        try { etat = await api(url); } catch { /* on réessaie */ }
        afficher();
      }, SONDE_MS);
    } else if (r === 'pret' || sansPhoto) corps = lignes();
    else {
      corps = [r === 'echec' && h('p', { className: 'erreur', role: 'alert' }, 'Je n’ai pas réussi à lire ton journal (photo floue ou coupée). Réessaie avec une photo plus nette, ou choisis toi-même.'),
        r === 'echec' ? [depot(), lignes()] : depot()];
    }
    montrer(entete(), corps, statut, erreur);
  }
  afficher();
}
