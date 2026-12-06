// Migration du Point de la semaine à son nouveau fonctionnement (#292, #299). Le serveur la passe au démarrage, pour chaque
// Élève : tout est idempotent, un second passage ne change rien. Module pur : il reçoit ce que lib/store.js a lu
// (point.json, Leçons avec leurs messages, pages et Banque) et rend ce qu'il faut écrire ; les écritures sont dans le store.
//
// Un Point de l'ancien format se reconnaît à la clé `questions` de ses matières, que la migration retire : les matières
// déjà migrées, et celles du nouveau Point, ne l'ont pas. Hors périmètre : les Points des semaines passées n'ont pas
// leurs questions rattrapées (rien n'est préparé, aucun diagnostic).

// Message de l'Élève que l'ancien Point écrivait dans la Leçon avant la page du Point (« 🗓️ Point de la semaine : <notion> »).
export const DEBUT_MESSAGE_POINT = '🗓️ Point de la semaine : ';

const ancienFormat = (m) => Object.hasOwn(m, 'questions');
const SANS_ANCIEN = ['questions', 'sondage'];
const sansAncien = (m) => Object.fromEntries(Object.entries(m).filter(([c]) => !SANS_ANCIEN.includes(c)));

// La page qu'un ancien Point a écrite dans une Leçon : pour chaque message du Point de la Leçon, l'entrée du Point de même
// notion (dans l'ordre des dates quand la notion revient), puis la première page de la Leçon, par son nom, écrite à
// partir de la confirmation de cette entrée. `pages` : [{ nom, mtime (ms), ids }] ; `ids` : les questions non bonus de son
// quiz, dans l'ordre. Renvoie [{ page, ids, semaine, categorie, notion, date, role, retention, sondage }].
export function pagesDuPoint({ id, messages = [], pages = [], points = [] }) {
  const entrees = points.flatMap((p) => p.matieres.filter((m) => m.lecon === id && ancienFormat(m) && m.questions && m.notion)
    .map((m) => ({ p, m }))).sort((a, b) => a.p.date.localeCompare(b.p.date));
  const prises = new Set();
  const vus = {};
  const trouvees = [];
  for (const message of messages) {
    if (message.role !== 'eleve' || typeof message.texte !== 'string' || !message.texte.startsWith(DEBUT_MESSAGE_POINT)) continue;
    const notion = message.texte.slice(DEBUT_MESSAGE_POINT.length);
    const rang = vus[notion] = (vus[notion] ?? -1) + 1;
    const entree = entrees.filter((e) => e.m.notion === notion)[rang];
    if (!entree) continue;
    // Garde-fou : le rattachement par les dates ne vaut que pour une page de la forme attendue (un sondage, ou plusieurs
    // questions pour une Matière à soutenir) ; une page ordinaire de la Leçon n'est jamais prise pour celle du Point.
    const forme = (x) => (entree.m.veille ? x.ids.length >= 1 && x.ids.length <= (entree.m.retention ? 2 : 1) : x.ids.length >= 2);
    const page = [...pages].sort((a, b) => a.nom.localeCompare(b.nom)).find((x) => !prises.has(x.nom) && forme(x) && x.mtime >= Date.parse(entree.p.date) - 2000);
    if (!page) continue;
    prises.add(page.nom);
    const { p, m } = entree;
    trouvees.push({ page: page.nom, ids: page.ids, semaine: p.semaine, categorie: m.categorie, notion: m.notion, date: p.date,
      role: m.veille ? 'veille' : 'soutenir', retention: Boolean(m.retention), sondage: Boolean(m.veille) });
  }
  return trouvees;
}

// Banque d'une Leçon dont les questions des pages du Point portent le marqueur de Point (comme ajouterQuestionsDuPoint) et
// `lienFigure` ; la question de rétention, la dernière de la page, a le rôle `retention`. Répondue, une question sort de la
// révision avec son journal ; jamais répondue, elle suit la règle des Questions du Point. Même objet si rien ne change.
export function marquerBanque(banque = {}, trouvees = []) {
  let suivante = banque;
  for (const t of trouvees) {
    const nRetention = t.retention && t.ids.length >= 2 ? 1 : 0;
    t.ids.forEach((id, i) => {
      const cle = Object.keys(suivante).find((c) => suivante[c]?.page === t.page && suivante[c].id === id);
      if (!cle || suivante[cle].point) return;
      const retention = i >= t.ids.length - nRetention;
      suivante = { ...suivante, [cle]: { ...suivante[cle], lienFigure: true,
        point: { semaine: t.semaine, categorie: t.categorie, role: retention ? 'retention' : t.role, date: t.date } } };
    });
  }
  return suivante;
}

// Pages à retirer de leur Leçon : celles que l'ancien sondage écrivait (une question, plus une de rétention). La page de
// 3 ou 4 questions d'une Matière à soutenir reste.
export const pagesDeSondage = (trouvees = []) => trouvees
  .filter((t) => t.sondage && t.ids.length <= (t.retention ? 2 : 1)).map((t) => t.page);

// Messages d'une Leçon revenue à « Commencer » (#298 refuse de commencer une Leçon qui a des messages) : sans ceux de
// l'ancien Point, le message de l'Élève et la réponse du prof qui le suit. Même tableau si rien n'est à retirer.
export function sansMessagesDuPoint(messages = []) {
  const reste = messages.filter((m, i) => !(m.role === 'eleve' && typeof m.texte === 'string' && m.texte.startsWith(DEBUT_MESSAGE_POINT))
    && !(m.role === 'agent' && i > 0 && messages[i - 1].role === 'eleve' && String(messages[i - 1].texte).startsWith(DEBUT_MESSAGE_POINT)));
  return reste.length === messages.length ? messages : reste;
}

// Scores d'une Leçon sans ceux des pages retirées (sinon un Objectif resterait atteint, la Maîtrise et le Niveau gonflés
// par un quiz dont la page n'existe plus) ; `scoresCommentes` recule du nombre de scores retirés qu'il avait déjà comptés.
// Même objet si rien n'est à retirer.
export function sansScoresDesPages(etat, pages = []) {
  const scores = etat?.scores ?? [];
  const reste = scores.filter((s) => !pages.includes(s.page));
  if (reste.length === scores.length) return etat;
  const retiresComptes = scores.slice(0, etat.scoresCommentes ?? 0).filter((s) => pages.includes(s.page)).length;
  return { ...etat, scores: reste, ...(etat.scoresCommentes !== undefined && { scoresCommentes: etat.scoresCommentes - retiresComptes }) };
}

// Le fichier du Point après migration : les clés de l'ancien format retirées (`questions`, `sondage` par matière ; `dur`,
// `reportees` par Point), et, pour la semaine en cours seulement, chaque matière vue sans `preparation` : « prete » si ses
// questions sont déjà dans la Banque de sa Leçon, sinon « en-cours » (la tâche de préparation se met en file). `lecons` :
// { id: banque } après marquage ; `soutenir` : les Matières à soutenir. Même objet si rien ne change.
export function migrerPoint(fichier, { semaine, lecons = {}, soutenir = [] }) {
  if (!Array.isArray(fichier?.points)) return { fichier, aPreparer: false };
  let change = false;
  let aPreparer = false;
  const points = fichier.points.map((p) => {
    const { dur, reportees, ...reste } = p;
    const matieres = p.matieres.map((m) => {
      let n = m;
      if (SANS_ANCIEN.some((c) => Object.hasOwn(m, c))) n = sansAncien(n);
      if (p.semaine === semaine && n.notion && !n.preparation && n.lecon) {
        const deja = Object.values(lecons[n.lecon] ?? {}).some((q) => q.point?.semaine === semaine && q.point.categorie === n.categorie);
        n = { ...n, ...(!soutenir.includes(n.categorie) && { veille: true }), preparation: deja ? 'prete' : 'en-cours' };
        if (!deja) aPreparer = true;
      }
      if (n !== m) change = true;
      return n;
    });
    if (dur === undefined && reportees === undefined && matieres.every((m, i) => m === p.matieres[i])) return p;
    change = true;
    return { ...reste, matieres };
  });
  return { fichier: change ? { ...fichier, points } : fichier, aPreparer };
}
