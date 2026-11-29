// Emploi du temps (#267, spec #265) : rubrique de la Vue parent. Le parent dépose une photo ou un PDF de la page
// « Horaire des cours », l'agent en tire une grille en arrière-plan, le parent la relit dans un tableau jours × Périodes
// (une case touchée s'ouvre sous sa rangée pour être corrigée), puis l'enregistre. Rien n'est enregistré sans lui ; un
// relevé raté laisse remplir la grille à la main. Seule la dernière grille enregistrée est montrée.
// `outils` : { h, api, garder, choixFichiers, enBase64, styleLigne } de public/app.js (pas d'import circulaire).

export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
const NOMS_JOURS = { lundi: 'Lundi', mardi: 'Mardi', mercredi: 'Mercredi', jeudi: 'Jeudi', vendredi: 'Vendredi' };
const JOURS_COURTS = { lundi: 'Lun', mardi: 'Mar', mercredi: 'Mer', jeudi: 'Jeu', vendredi: 'Ven' };
export const PERIODES_MAX = 12;
const PERIODES_A_LA_MAIN = 8;

export const TEXTES_EDT = {
  invitation: 'Pas encore d’emploi du temps. Charge-le une fois pour l’année : il aidera le Point de la semaine à reconnaître les matières d’un journal de classe qui ne note que les numéros de Période.',
  depot: 'Photo ou PDF de la page « Horaire des cours » du journal de classe',
  choisir: '📎 Choisir la photo ou le PDF',
  choisirDabord: 'Choisis d’abord la photo ou le PDF de l’horaire.',
  lire: 'Lire l’horaire',
  aLaMain: 'Remplir à la main',
  enCours: 'Lecture de l’horaire en cours, en général moins d’une minute. Tu peux quitter cet écran : la grille t’attendra ici.',
  echec: 'L’horaire n’a pas pu être lu (photo floue, page coupée ou format inattendu). Réessaie avec une photo plus nette, ou remplis la grille à la main.',
  relire: 'Relis la grille',
  relireAide: 'Compare chaque case avec l’horaire : l’agent peut mal lire une abréviation. Touche une case pour la corriger. Rien n’est enregistré tant que tu n’as pas confirmé.',
  remplir: 'Remplis la grille',
  remplirAide: 'Touche une case pour y mettre une matière. Une Période, c’est un cours numéroté de la journée ; les récréations et le temps de midi n’en sont pas.',
  corrigerTitre: 'Corrige la grille',
  corrigerAide: 'Touche la case à changer. L’emploi du temps actuel reste gardé, daté ; celui-ci le remplacera une fois enregistré.',
  abandonner: 'Abandonner cette lecture',
  fermerEchec: 'Fermer ce message',
  enregistrer: 'Enregistrer l’emploi du temps',
  annuler: 'Annuler',
  vide: 'Remplis au moins une case avant d’enregistrer.',
  recharger: 'Recharger',
  rechargerAide: 'Nouvel horaire (nouvelle année, changement de cours) ? Recharge-le : il remplacera celui-ci.',
  corriger: 'Corriger',
  legende: 'Matières de la grille :',
};
const TITRES = { lue: [TEXTES_EDT.relire, TEXTES_EDT.relireAide], main: [TEXTES_EDT.remplir, TEXTES_EDT.remplirAide], correction: [TEXTES_EDT.corrigerTitre, TEXTES_EDT.corrigerAide] };

const dateCourte = (iso) => new Date(iso).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' });
const nomMatiere = (m) => m.intitule || m.categorie;

// Ce qu'une case dit en mots, pour son nom accessible.
export function caseEnMots(c) {
  if (c.type === 'pasUnCours') return `pas un cours${c.intitule ? ` (${c.intitule})` : ''}`;
  if (c.type !== 'cours') return 'pas cours';
  const [a, b] = c.matieres.map((m) => (m.intitule && m.intitule !== m.categorie ? `${m.intitule} (${m.categorie})` : m.categorie));
  return b ? `${a} ou ${b}, en alternance` : a;
}

// Grille vierge pour la saisie à la main : 8 Périodes sans heures, toutes vides.
const grilleVierge = () => ({ periodes: Array.from({ length: PERIODES_A_LA_MAIN }, (_, i) => periodeVide(i + 1)) });
const periodeVide = (numero) => ({ numero, cases: Object.fromEntries(JOURS.map((j) => [j, { type: 'vide' }])) });
const grilleVide = (grille) => !grille.periodes.some((p) => JOURS.some((j) => p.cases[j].type !== 'vide'));

export function emploiDuTempsParent(contexte, { h, api, garder, choixFichiers, enBase64, styleLigne }) {
  // « 8:30-9:15 » : le début, puis la fin, masquée au téléphone où la colonne n'a la place que du début (l'éditeur
  // de chaque case redonne les heures entières).
  const heuresEnMorceaux = (heures) => {
    const [debut, ...fin] = heures.split('-');
    return fin.length ? [debut, h('span', { className: 'edt-fin-heure' }, `-\u200b${fin.join('-')}`)] : [heures];
  };
  const zone = h('div', { className: 'edt-parent' });
  const url = `eleves/${contexte.slug}/parent/emploi-du-temps`;
  let etat = null;
  let brouillon = null; // grille en cours de relecture : { grille, origine } (origine : 'lue' sur l'horaire, 'main' ou 'correction')
  let ouverte = null; // case ouverte : { numero, jour }
  let depotOuvert = false; // « Recharger » : le dépôt par-dessus la grille active

  const charger = async () => {
    try { etat = await api(url); } catch (e) { zone.replaceChildren(h('p', { className: 'erreur', role: 'alert' }, e.message)); return; }
    if (etat.releve?.etat === 'pret' && !brouillon) brouillon = { grille: structuredClone(etat.releve.grille), origine: 'lue' };
    dessiner();
    if (etat.releve?.etat === 'en-cours') setTimeout(() => zone.isConnected && charger(), 3000);
  };

  // Redessine en gardant le focus sur l'élément de même clé (data-cle), pour que le clavier ne se perde pas.
  const redessiner = () => {
    const cle = document.activeElement?.dataset?.cle;
    dessiner();
    if (cle) zone.querySelector(`[data-cle="${CSS.escape(cle)}"]`)?.focus();
  };
  const avecCle = (el, cle) => { el.dataset.cle = cle; return el; };

  const depot = () => {
    const fichiers = h('input', { id: 'edt-fichiers', type: 'file', multiple: true, accept: '.pdf,image/*' });
    const erreur = h('p', { className: 'erreur', role: 'alert' });
    return h('div', { className: 'edt-depot' },
      h('p', {}, TEXTES_EDT.depot), ...choixFichiers(fichiers, TEXTES_EDT.choisir),
      h('div', { className: 'edt-actions' },
        h('button', { onclick: async (e) => {
          if (!fichiers.files.length) { erreur.textContent = TEXTES_EDT.choisirDabord; return; }
          e.target.disabled = true;
          try {
            const envoi = await Promise.all([...fichiers.files].map(async (f) => ({ nom: f.name, data: await enBase64(f) })));
            await api(url, { method: 'POST', body: { fichiers: envoi } });
            brouillon = null; depotOuvert = false;
            await charger();
          } catch (err) { erreur.textContent = err.message; e.target.disabled = false; }
        } }, TEXTES_EDT.lire),
        h('button', { className: 'secondaire', onclick: () => { brouillon = { grille: grilleVierge(), origine: 'main' }; ouverte = null; depotOuvert = false; dessiner(); } }, TEXTES_EDT.aLaMain),
        depotOuvert && h('button', { className: 'secondaire', onclick: () => { depotOuvert = false; dessiner(); } }, TEXTES_EDT.annuler)),
      erreur);
  };

  // Contenu d'une case : une puce à la couleur de chaque Catégorie, l'intitulé tel qu'écrit ; tiret pour « pas cours ».
  const contenuCase = (c) => {
    if (c.type === 'pasUnCours') return h('span', { className: 'edt-pas-cours' }, c.intitule || 'pas un cours');
    if (c.type !== 'cours') return h('span', { className: 'edt-vide', ariaHidden: 'true' }, '—');
    return c.matieres.map((m, i) => [i > 0 && h('span', { className: 'edt-ou' }, 'ou'), h('span', { className: 'edt-matiere', style: styleLigne(m.categorie) }, nomMatiere(m))]);
  };

  // Légende des puces : les Catégories de la grille, pour vérifier d'un coup d'œil qu'une abréviation est bien rangée.
  const legende = (grille) => {
    const categories = [...new Set(grille.periodes.flatMap((p) => JOURS.flatMap((j) => (p.cases[j].type === 'cours' ? p.cases[j].matieres.map((m) => m.categorie) : []))))];
    return categories.length > 0 && h('p', { className: 'edt-legende' }, h('span', { className: 'doux' }, TEXTES_EDT.legende), ' ',
      categories.map((c) => h('span', { className: 'edt-matiere', style: styleLigne(c) }, c)));
  };

  // Le tableau jours × Périodes. En relecture, chaque case est un bouton qui ouvre son éditeur sous la rangée.
  const tableau = (grille, modifiable) => h('table', { className: `edt-grille${modifiable ? ' modifiable' : ''}` },
    h('caption', { className: 'cache' }, modifiable ? 'Emploi du temps à relire : une colonne par jour, une rangée par Période' : 'Emploi du temps : une colonne par jour, une rangée par Période'),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col', className: 'edt-periode' }, h('span', { className: 'cache' }, 'Période')),
      JOURS.map((j) => h('th', { scope: 'col' }, h('abbr', { title: NOMS_JOURS[j] }, JOURS_COURTS[j]))))),
    h('tbody', {}, grille.periodes.flatMap((p) => {
      const rang = h('tr', {}, h('th', { scope: 'row', className: 'edt-periode' }, h('span', { className: 'edt-numero' }, p.numero), p.heures && h('span', { className: 'edt-heures' }, ...heuresEnMorceaux(p.heures))),
        JOURS.map((j) => {
          const c = p.cases[j];
          const classe = `edt-case ${c.type}${c.type === 'cours' && c.matieres.length > 1 ? ' alternance' : ''}`;
          if (!modifiable) return h('td', { className: classe }, contenuCase(c));
          const choisie = ouverte?.numero === p.numero && ouverte?.jour === j;
          return h('td', { className: classe }, avecCle(h('button', {
            className: 'edt-bouton-case', ariaExpanded: String(choisie),
            ariaLabel: `${NOMS_JOURS[j]}, Période ${p.numero} : ${caseEnMots(c)}. Corriger`,
            onclick: () => { ouverte = choisie ? null : { numero: p.numero, jour: j }; redessiner(); },
          }, contenuCase(c)), `case-${p.numero}-${j}`));
        }));
      return ouverte?.numero === p.numero && modifiable ? [rang, h('tr', { className: 'edt-rang-edition' }, h('td', { colSpan: 6 }, editeur(p, ouverte.jour)))] : [rang];
    })));

  // Éditeur d'une case : ce qu'il y a (un cours, pas cours, pas un cours), puis la ou les matières ; les heures de la Période.
  // Les autres matières de la grille au même intitulé (« FRges » ailleurs dans la semaine) rangées dans une autre
  // Catégorie : une correction peut valoir pour toutes d'un coup.
  const memesIntitules = (m) => {
    const cle = m.intitule.trim().toLowerCase();
    if (!cle) return [];
    return brouillon.grille.periodes.flatMap((p) => JOURS.flatMap((j) => (p.cases[j].type === 'cours' ? p.cases[j].matieres : [])))
      .filter((autre) => autre !== m && autre.intitule.trim().toLowerCase() === cle && autre.categorie !== m.categorie);
  };

  const editeur = (p, jour) => {
    const c = p.cases[jour];
    const poser = (nouvelle) => { p.cases[jour] = nouvelle; redessiner(); };
    const premiere = () => ({ categorie: etat.categories[0], intitule: '' });
    const champ = (libelle, el) => h('label', { className: 'edt-champ' }, h('span', {}, libelle), el);
    const sorte = h('fieldset', { className: 'edt-sorte' }, h('legend', {}, 'Dans cette case'),
      [['cours', 'Un cours'], ['vide', 'Rien (Période libre)'], ['pasUnCours', 'Pas une matière (gestion de classe…)']].map(([type, libelle]) => h('label', {},
        avecCle(h('input', { type: 'radio', name: `edt-sorte-${p.numero}-${jour}`, checked: c.type === type, onchange: () => poser(
          type === 'cours' ? { type, matieres: [premiere()] } : type === 'pasUnCours' ? { type, intitule: '' } : { type }) }), `sorte-${type}`), ` ${libelle}`)));
    const matieres = c.type === 'cours' && c.matieres.map((m, i) => h('div', { className: 'edt-matiere-edition' },
      c.matieres.length > 1 && h('p', { className: 'edt-sous-titre' }, `Matière ${i + 1} sur 2, en alternance`),
      champ('Matière', avecCle(h('select', { onchange: (e) => { m.categorie = e.target.value; redessiner(); } },
        etat.categories.map((cat) => h('option', { value: cat, selected: cat === m.categorie }, cat))), `categorie-${i}`)),
      memesIntitules(m).length > 0 && avecCle(h('button', { className: 'secondaire', onclick: () => {
        for (const autre of memesIntitules(m)) autre.categorie = m.categorie;
        redessiner();
      } }, `Mettre aussi en ${m.categorie} les ${memesIntitules(m).length} autres cases « ${m.intitule.trim()} »`), `appliquer-${i}`),
      champ('Comme écrit sur l’horaire', avecCle(h('input', { value: m.intitule, placeholder: 'FRges, NDLS…', maxLength: 60,
        oninput: (e) => (m.intitule = e.target.value), onchange: redessiner }), `intitule-${i}`))));
    const alternance = c.type === 'cours' && (c.matieres.length > 1
      ? h('div', { className: 'edt-reduire' },
        h('p', { className: 'doux' }, 'Deux matières en alternance (par groupe). Si tu sais laquelle suit ton enfant, garde-la seule.'),
        h('div', { className: 'edt-actions' }, c.matieres.map((m, i) => avecCle(h('button', { className: 'secondaire', onclick: () => poser({ type: 'cours', matieres: [m] }) },
          `Garder seulement ${nomMatiere(m)}`), `garder-${i}`))))
      : avecCle(h('button', { className: 'secondaire', onclick: () => poser({ type: 'cours', matieres: [...c.matieres, premiere()] }) }, 'Ajouter une matière en alternance'), 'alterner'));
    const moment = c.type === 'pasUnCours' && champ('Comme écrit sur l’horaire', avecCle(h('input', { value: c.intitule, placeholder: 'gestion de classe', maxLength: 60,
      oninput: (e) => (c.intitule = e.target.value), onchange: redessiner }), 'moment'));
    return h('div', { className: 'edt-edition', role: 'group', ariaLabel: `${NOMS_JOURS[jour]}, Période ${p.numero}` },
      h('p', { className: 'edt-edition-titre' }, h('strong', {}, `${NOMS_JOURS[jour]}, Période ${p.numero}`)),
      sorte, c.type === 'cours' && c.matieres.length > 1 ? [alternance, matieres] : [matieres, alternance], moment,
      champ(`Heures de la Période ${p.numero} (facultatif)`, avecCle(h('input', { value: p.heures ?? '', placeholder: '8:30-9:15', maxLength: 20,
        oninput: (e) => { if (e.target.value.trim()) p.heures = e.target.value; else delete p.heures; }, onchange: redessiner }), 'heures')),
      h('div', { className: 'edt-actions' }, h('button', { className: 'secondaire', onclick: () => {
        const cle = `case-${p.numero}-${jour}`;
        ouverte = null; dessiner();
        const bouton = zone.querySelector(`[data-cle="${cle}"]`);
        bouton?.focus();
        bouton?.scrollIntoView?.({ block: 'nearest' });
      } }, 'Fermer cette case')));
  };

  const relecture = () => {
    const { grille, origine } = brouillon;
    const [titre, aide] = TITRES[origine];
    const erreur = h('p', { className: 'erreur', role: 'alert' });
    const derniere = grille.periodes.at(-1);
    // Retirer une Période ne se propose que vide : rien ne se perd sans le voir.
    const derniereVide = derniere && JOURS.every((j) => derniere.cases[j].type === 'vide');
    return h('div', { className: 'edt-relecture' },
      h('h5', {}, titre),
      h('p', { className: 'doux' }, aide),
      h('div', { className: 'edt-defile' }, tableau(grille, true)),
      legende(grille),
      h('div', { className: 'edt-actions' },
        grille.periodes.length < PERIODES_MAX && avecCle(h('button', { className: 'secondaire', onclick: () => {
          grille.periodes.push(periodeVide((derniere?.numero ?? 0) + 1)); redessiner();
        } }, `Ajouter la Période ${(derniere?.numero ?? 0) + 1}`), 'ajouter-periode'),
        grille.periodes.length > 1 && derniereVide && avecCle(h('button', { className: 'secondaire', onclick: () => {
          grille.periodes.pop(); if (ouverte?.numero === derniere.numero) ouverte = null; redessiner();
        } }, `Retirer la Période ${derniere.numero}`), 'retirer-periode')),
      h('div', { className: 'edt-actions edt-fin' },
        h('button', { onclick: async (e) => {
          if (grilleVide(grille)) { erreur.textContent = TEXTES_EDT.vide; return; }
          e.target.disabled = true;
          try { await api(url, { method: 'PUT', body: { grille } }); brouillon = null; ouverte = null; await charger(); }
          catch (err) { erreur.textContent = err.message; e.target.disabled = false; }
        } }, TEXTES_EDT.enregistrer),
        h('button', { className: 'secondaire', onclick: async (e) => {
          if (origine === 'lue') {
            // La lecture abandonnée est oubliée du serveur : elle ne revient pas à la prochaine visite.
            e.target.disabled = true;
            try { await api(url, { method: 'DELETE' }); } catch (err) { erreur.textContent = err.message; e.target.disabled = false; return; }
            brouillon = null; ouverte = null; await charger(); return;
          }
          brouillon = null; ouverte = null; dessiner();
        } }, origine === 'lue' ? TEXTES_EDT.abandonner : TEXTES_EDT.annuler)),
      erreur);
  };

  const active = () => h('div', { className: 'edt-active' },
    h('p', { className: 'doux' }, `Enregistré le ${dateCourte(etat.active.date)}.`),
    h('div', { className: 'edt-defile' }, tableau(etat.active.grille, false)),
    legende(etat.active.grille),
    depotOuvert ? depot() : [
      h('p', { className: 'doux' }, TEXTES_EDT.rechargerAide),
      h('div', { className: 'edt-actions' },
        h('button', { className: 'secondaire', onclick: () => { depotOuvert = true; dessiner(); zone.querySelector('#edt-fichiers + .bouton-fichier')?.scrollIntoView?.({ block: 'nearest' }); } }, TEXTES_EDT.recharger),
        h('button', { className: 'secondaire', onclick: () => { brouillon = { grille: structuredClone(etat.active.grille), origine: 'correction' }; ouverte = null; dessiner(); } }, TEXTES_EDT.corriger))]);

  const dessiner = () => {
    const r = etat.releve?.etat;
    zone.replaceChildren(...garder([
      brouillon ? relecture()
        : r === 'en-cours' ? [h('p', { role: 'status' }, TEXTES_EDT.enCours), etat.active && active()]
          : [r === 'echec' && h('div', { className: 'edt-echec' }, h('p', { className: 'erreur', role: 'alert' }, TEXTES_EDT.echec),
            // Avec une grille active, l'échec se ferme : il ne reste pas au-dessus d'elle à chaque visite.
            etat.active && h('button', { className: 'secondaire', onclick: async (e) => {
              e.target.disabled = true;
              try { etat = await api(url, { method: 'DELETE' }); dessiner(); } catch { e.target.disabled = false; }
            } }, TEXTES_EDT.fermerEchec)),
          etat.active ? active() : [r !== 'echec' && h('p', {}, TEXTES_EDT.invitation), depot()]],
    ]));
  };
  zone.append(h('p', { className: 'doux' }, 'Chargement de l’emploi du temps…'));
  charger();
  return zone;
}
