# Les recommandations de l'accueil sont calculées par l'appli, sans tour du prof

L'accueil empilait des encarts indépendants (contrôle proche, Leçons suggérées après une Lacune, Bilans), chacun avec sa règle, et aucun ne disait quoi faire en premier. L'Élève triait seul entre son contrôle, ses Leçons en cours et ses matières en difficulté. Un seul encadré, « Ton prof te recommande », montre maintenant 3 recommandations au plus, choisies et rangées.

Qui les choisit : **l'appli**, pas le prof, dans l'esprit des ADR 0002, 0003 et 0006.

- Les recommandations sortent de règles fixes sur des données déjà enregistrées (Leçons lues, suggestions nées d'une Lacune, Matières à soutenir, date du jour) : cibles, convergence, rangs, marge, sélection (`lib/recommandations.js`, fonctions pures).
- **Aucun tour du prof, aucun token.** L'affichage est instantané, prêt sans attente, et le calcul est refait à chaque affichage de l'accueil. L'action recommandée ouvre ensuite la Leçon (Continuer) ou sa Révision, qui ont leur propre coût.
- Chaque règle se teste : un test par source, par rang, par règle de sélection et pour la convergence.
- Les seuils (fenêtre de contrôle de 10 jours, marge d'1 jour, 2 Objectifs par séance, rappel visé de 80 % au contrôle, 3 recommandations au plus) vivent avec les seuils de veille (`lib/veille.js`) comme hypothèses à mesurer, sans cadre scientifique.
- **Sans note ni reproche.** Une raison tirée d'une évaluation (Lacune, Bulletin, Matière à soutenir) n'est jamais dite à l'Élève. Le calcul garde toutes les raisons à part (pour la Vue parent) ; la route de l'Élève n'envoie que celles qui viennent de la classe ou de lui (« C'est pour mercredi »).
- Les Questions jamais répondues n'entrent pas dans la prévision de rappel au jour du contrôle : sans journal il n'y a rien à prévoir, et leurs Objectifs pas atteints comptent déjà en séances.

Raison : un tour du prof pour trier des données que l'appli a déjà serait lent, coûteux (quota) et non reproductible, alors que le tri est une affaire de règles : comme les Révisions du jour et « Pour allumer Acquis », il doit être déterministe et testable. Le prof garde l'enseignement.

Options écartées : demander au prof de choisir et de formuler les recommandations (attente, tokens, résultat qui varie d'un affichage à l'autre) ; garder un encart par source, chacun avec sa règle (l'Élève continue de trier seul) ; une note de priorité montrée à l'Élève (contraire à « sans note ni reproche »).

Premier volet. Le second (liste figée dans la journée, entrée d'une nouvelle recommandation par un rang strictement meilleur) complète cet ADR avec le journal du jour.
