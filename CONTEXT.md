# Cartable

Une interface locale très simple qui permet à des élèves d'apprendre avec un agent enseignant, en français.

## Language

**Élève**:
Personne qui apprend. Identifiée par son **Pseudo** ; aucun mot de passe.
_Avoid_: utilisateur, compte (sauf pour parler de la création d'un Élève)

**Pseudo**:
Nom choisi par l'Élève pour se reconnaître au démarrage.

**Profil**:
Âge (libre), **Niveau de scolarité**, nombre de Propositions (2 à 10, 4 par défaut), **Modèle** et **Lecture à voix haute** de l'Élève, définis à sa création et modifiables ensuite, utilisés pour adapter les Propositions de l'agent. Le parent y choisit aussi comment se mesure l'**Objectif du jour** : en activité (par défaut, et pour tout Profil existant) ou en minutes de **Temps actif** (10, 15, 20 ou 30 ; 15 par défaut dans ce mode).

**Lecture à voix haute**:
Réglage du Profil, coupé par défaut : un bouton « 🔊 » lit le texte d'une Page de leçon et chaque question (du quiz ou des Révisions du jour) avec une voix de l'appareil, française si elle existe ; le même bouton arrête la lecture. Aucun texte ne sort de l'appareil.

**Modèle**:
Modèle de langage avec lequel l'agent écrit les Pages de leçon d'un Élève, choisi dans une liste fermée ; Sonnet par défaut pour un nouveau Profil (un Profil existant garde le sien). Les Propositions utilisent toujours Haiku, et un **Modèle de secours** le remplace quand il est surchargé ou indisponible (pas quand le quota est épuisé). Un changement vaut dès l'appel suivant, y compris dans une Leçon commencée.
_Avoid_: IA (trop vague : désigne aussi bien l'agent)

**Niveau de scolarité**:
Classe de l'Élève dans le système scolaire belge francophone, choisie dans une liste fermée (sauf précision contraire de l'Élève).
_Avoid_: niveau tout court (confusion avec Niveau de Leçon)

**Espace personnel**:
Dossier propre à un Élève, qui contient son Profil, toutes ses Leçons et ses Badges. Cloisonné : l'agent n'accède jamais à l'Espace personnel d'un autre Élève.

**Vue parent**:
Écran d'un Élève destiné au parent, ouvert depuis le Profil (jamais depuis l'accueil de l'Élève, sans mot de passe) : Révisions du jour et quiz faits ces 7 derniers jours, Objectifs Retenus, Objectifs fragiles (atteints mais pas encore Retenus), Questions fragiles (moins de 80 % de chances de s'en souvenir aujourd'hui), contrôles à venir avec leur préparation (Maîtrise, Questions dues), Badges récents et total d'Étoiles et de Fusées, Coût des Leçons, **Questions signalées** (avec « Rétablir »), **Questions suspectes** (avec « Signaler ») et une rubrique **Cartes** : les cartes de ligne de l'Élève, Leçon supprimée comprise, retournées ou non (face cachée, retournée, en composition, scène générique), chacune avec sa galerie de **Versions de carte** et « Utiliser celle-ci » ; puis les cartes de Badge (une par Famille et par badge surprise), montrées à chaque Palier, **y compris les badges surprise pas encore trouvés** (rien n'y reste caché au parent, l'Élève ne les voit pas). Une rubrique **Matières à soutenir : semaine par semaine** montre d'abord, pour chaque matière vue au Point, le **diagnostic** de sa notion (« 3 justes sur 4 », « en attente » ou « non testée »), puis, pour chacune, le dernier Bulletin et ses compétences en échec en tête, puis semaine par semaine la notion vue au Point de la semaine et son diagnostic, les notions encore fragiles, les interros corrigées photographiées (Leçons de révision faites à partir d'un Document source) avec leurs erreurs au premier quiz, et ses Leçons par chapitre (Maîtrise, contrôle à venir) ; un repère s'affiche quand le diagnostic de son Point est raté (sous 80 % de justes) **deux semaines de suite** ; en dessous, semaine par semaine, les absences relevées au Point, sans reproche. Une rubrique **Programme** reprend le Programme de l'Élève, matière par matière, et permet d'épingler jusqu'à trois attendus par matière (« Choisi pour toi »). Ni comparaison avec d'autres élèves, ni note inventée. Agrégée par l'appli à partir des données existantes, sans tour de l'agent.

**Bulletin**:
Photo ou PDF du bulletin scolaire d'un Élève, déposé par le parent dans la Vue parent (primaire comme secondaire). Un tour de l'agent, en arrière-plan, en tire un relevé par matière : intitulé tel qu'écrit, Catégorie, résultat sous sa forme d'origine (points, appréciation comme « Acquis », « En cours d'acquisition », « Non acquis », « Non évalué », lettre ou couleur, jamais converti), compétences en échec et remarques des professeurs. Le parent relit et corrige ce relevé avant de l'enregistrer ; s'il est illisible, il le saisit à la main. Chaque Bulletin enregistré est gardé, daté ; un nouveau ne l'efface pas.
_Avoid_: notes, carnet

**Emploi du temps**:
Grille de cours d'un Élève pour l'année, du lundi au vendredi : pour chaque jour et chaque Période, une Catégorie avec l'intitulé tel qu'écrit à l'école (« FRges », « NDLS »), deux matières en alternance au plus (« FMTT/Maths »), ou rien (pas cours, ou un moment qui n'est pas un cours, comme « gestion de classe »). Tirée d'une photo ou d'un PDF de l'horaire, relue et corrigée par le parent, qui peut réduire une alternance à une matière ; tout Niveau de scolarité. Une seule est active ; la recharger garde l'ancienne, datée. Sert au Point de la semaine à lire un journal qui ne note que les numéros de Période.
_Avoid_: horaire, grille horaire

**Période**:
Cours numéroté d'une journée de l'Emploi du temps (1 à 12), avec ses heures quand l'horaire les donne. Récréations et temps de midi n'en sont pas.
_Avoid_: heure, plage

**Créneau**:
Un jour et une ou plusieurs Périodes qui se suivent (« Mardi 5-6 ») : là où une ligne du journal de classe a été écrite.
_Avoid_: case, plage

**Matière à soutenir**:
Catégorie marquée par le parent pour un soutien en plus. Un Bulletin enregistré les met à jour : l'appli propose celles dont le résultat est sous le seuil de réussite du bulletin, ou dont une compétence est « Non acquis » (jamais « Non évalué ») ; le parent décide, et peut aussi les cocher ou décocher à la main dans la Vue parent.

**Matière à surveiller**:
Alerte de la Vue parent sur une matière qui n'est pas une Matière à soutenir : sur les 3 dernières semaines, au moins 6 réponses et moins de 60 % de réussite, toutes sources confondues (Point de la semaine, rétention, questions de veille, interros photographiées). Elle donne la raison en clair et propose « Passer en Matière à soutenir » ; rien ne bascule sans le parent. « Ignorer » la masque jusqu'à une nouvelle erreur. Seuils dans `lib/veille.js`.

**Chapitre en difficulté**:
Même règle que la Matière à surveiller, appliquée à chaque Leçon de chapitre d'une Matière à soutenir, avec un lien vers la Leçon.

**Question du Point**:
Question que l'appli prépare d'avance, en arrière-plan, dès que l'Élève confirme son Point de la semaine : pour chaque matière vue, un tour de l'agent (tâche `questionsPoint`, Modèle Opus) écrit **4 questions** du Kit sur la notion, du niveau de la classe, sans bonus ni Dépassement, et l'appli les range dans la Banque de Questions de la Leçon du chapitre, **sans Page de leçon visible** (une Leçon nouvelle est créée sans page, donc sans Objectifs). Chaque Question du Point porte un **marqueur de Point** : semaine, Catégorie, rôle (_veille_, _Matière à soutenir_ ou _rétention_) et, pour une matière non soutenue, **réserve** (2 des 4 questions ne sont posées qu'après une erreur). Quand c'est le tour de la rétention (une ou deux matières non soutenues à tour de rôle), une question de plus porte sur la notion de la semaine précédente. Une Question du Point est servie une seule fois, jamais dans la mémoire de la Leçon : comme une Question signalée, elle est hors de la Maîtrise, de Retenu, des Questions dues et des Questions fragiles. Un tour échoué est relancé une fois ; après un second échec, la matière est **non testée** pour la semaine. Le Coût du tour va au Coût de la Leçon. Le **diagnostic** d'une notion compte toutes les réponses à ses questions du Point depuis le Point (la rétention, qui porte sur une autre notion, est à part ; les questions de réserve répondues comptent), données au Point ou en Révision du jour. La Vue parent montre, pour chaque matière vue, soutenue ou non, « x justes sur y », « en attente » (aucune réponse encore) ou « non testée », sans note ni comparaison ; seul le parent fait passer une matière en Matière à soutenir. **En Révision du jour** : une Question du Point jamais répondue y est servie dès le **lendemain** de la confirmation du Point (pas le jour même), avant les autres Questions, **3 au plus par série**, les matières les moins récemment testées d'abord ; elle compte parmi les Questions dues, sans « Relire la page » (elle n'a pas de page). Une fois répondue (réponse, date, juste ou non, dans son journal), elle sort de la révision pour toujours, historique gardé. Toutes ses réponses alimentent les alertes de veille (Matière à surveiller, Chapitre en difficulté). Une réponse à une question de veille ne rend jamais un Objectif atteint ni ne monte le Niveau de Leçon (comme le Pré-test) ; les 4 réponses d'une notion d'une Matière à soutenir comptent pour les Objectifs atteints, comme un quiz réussi (sans effet tant que la Leçon n'a pas d'Objectifs), jamais pour Retenu ni la Maîtrise. Les seuils (4 questions par notion, 2 posées et 2 en réserve, 3 par série) sont des hypothèses à mesurer.

**Lacune**:
Notion du Point dont le diagnostic compte au moins **2 réponses fausses** et **moins de 60 %** de réussite (1 erreur, ou 60 % pile : pas de lacune). Elle fait enregistrer une **suggestion** (Leçon du chapitre, notion, date) après la réponse qui la révèle, une seule par semaine, matière et Leçon. L'accueil montre les suggestions actives en encart discret (« <notion> : on le revoit ensemble ? »), **2 au plus**, les plus récentes d'abord, vers la Leçon ; sans note ni reproche. Elle disparaît dès qu'une Page de leçon de cette Leçon est terminée (issue **suivie**) ou **2 semaines** après son apparition (issue **expirée**) ; l'issue se déduit à la lecture. La Vue parent montre, sous le diagnostic de la notion, « Leçon suggérée le … : suivie » ou « pas suivie, expirée ». Quand l'Élève suit la suggestion, le prochain tour du prof sur cette Leçon (si elle a déjà une page) reçoit, une seule fois, l'énoncé, la réponse choisie et la bonne réponse des questions du Point ratées, avec la demande de commencer la page par un exemple résolu et l'interdiction de conclure en général sur l'Élève. Les seuils sont des hypothèses à mesurer.

**Question de veille**:
Question du Point d'une matière non soutenue (rôle _veille_) : 2 posées au Point, 2 en réserve après une erreur, comme les autres Questions du Point. Elle entre dans la Banque de Questions de la Leçon du chapitre et revient en Révision du jour comme elles ; rien n'indique à l'Élève qu'elle sert de veille. Une question de rétention (notion de la semaine précédente, une ou deux matières à tour de rôle) s'y ajoute parfois.

**Bilan**:
Leçon libre sans Document source ni Cadrage, proposée sur l'accueil de l'Élève pour chaque Matière à soutenir qui n'en a pas encore. Son premier quiz pose une question par **attendu** : ceux du Niveau de scolarité d'avant (prérequis), sauf quand le parent a coché **Prérequis acquis**, puis ceux du sien, puis les compétences du dernier Bulletin pour cette matière (sauf « Non évalué »), numérotées comme les autres ; un Élève de S1 commence donc par la fin du primaire. Sous 6 attendus, il en pose 3 par attendu, de difficulté croissante ; hors prérequis, chaque question est au niveau de l'Élève. Les attendus ratés, compétences du Bulletin comprises, deviennent ses Objectifs ; ses Questions entrent dans les Révisions du jour comme les autres. Pour chaque notion ratée, une page part d'un exemple résolu puis d'exercices gradués. Les attendus sont rangés dans le dépôt (`attendus/<niveau>/<matière>.json`), chacun avec un `id` stable (`s1-sciences-07`), un `theme` et sa source (référentiels du tronc commun pour la primaire à la S3) ; remplis pour la 6e primaire et la S1, pour chaque matière de la grille du tronc commun (Français, Mathématiques, Langue moderne, FHGES, Sciences, Éducation physique et à la santé, Cours philosophiques, Formation numérique, Éducation culturelle et artistique, Formation manuelle, technique et technologique). Un niveau sans liste se rabat sur le relevé du Bulletin seul, et la Vue parent le dit.
_Avoid_: test de niveau, évaluation, examen

**Programme**:
Écran de l'Élève qui montre, matière par matière, les attendus de son Niveau de scolarité, regroupés par thème, chacun avec son état. En tête, « Vu en classe » : les attendus reliés à une notion d'un Point de la semaine des 14 derniers jours, avec le jour de ce Point ; puis « Choisi pour toi » : les attendus que le parent a épinglés depuis la Vue parent (trois au plus par matière ; un attendu Retenu perd son épingle).

**Prérequis acquis**:
Case du Profil, dans la Vue parent, décochée par défaut. Cochée (par exemple après un CEB réussi), les Bilans à venir n'interrogent plus le Niveau de scolarité d'avant : seulement les attendus du sien et les compétences du Bulletin. Les Bilans déjà faits gardent leurs attendus.

**Point de la semaine**:
Une fois par semaine (du lundi au dimanche), un seul point pour toutes les matières : l'Élève photographie son **journal de classe** (une ou deux pages), l'agent repère par matière le chapitre vu et l'Élève le confirme en un geste (✔️, ✏️ corriger, ✖️ rien vu). Une écriture illisible est demandée, jamais devinée (**doute sur la notion**) ; de même, un créneau dont la matière est incertaine (contenu qui ne colle pas avec l'Emploi du temps, case vide remplie, alternance) est un **doute sur la matière** : une ligne à part, « Mardi 5-6 : *Madame Doubtfire*, c'était en … ? », que l'Élève tranche (une des Catégories en jeu, deux au plus, « Une autre matière… » ou « ✖️ Pas un cours ») ; tranché, le créneau rejoint la ligne de sa Catégorie, qui garde sa notion et son doute sur la notion, ou en crée une, avec la notion lue sur ce créneau s'il y en a une, sinon sans notion (l'Élève écrit ce qu'il a vu : le contenu d'une activité, « Film », « Retour éval », n'en devient jamais une) ; « Pas un cours » ne laisse aucune trace, à la différence de « Rien vu » ; le Point ne se valide pas tant qu'un doute sur la matière reste ouvert, sauf « Pas d'école cette semaine », qui n'enregistre alors aucune absence ; sans photo, il choisit parmi des Réponses proposées tirées des attendus de son niveau. L'agent peut relier chaque notion à au plus un attendu du **Programme** de sa Catégorie (jamais forcé) ; l'Élève ne le voit pas ; le rapprochement est enregistré avec la notion du Point, et ne tient plus si l'Élève corrige la notion (une Réponse proposée garde l'attendu dont elle est le texte). Les questions d'une notion reliée vont dans sa **Leçon d'attendu**, et une Leçon ouverte par le Point pour une notion reliée devient Leçon d'attendu. Toute matière vue reçoit ses **Questions du Point**, préparées d'avance dès la confirmation et rangées dans la Leçon du chapitre (ouverte sans page pour une notion nouvelle, complétée pour un chapitre qui continue ; au moindre doute entre deux Leçons, l'Élève choisit) ; la Matière à soutenir et la matière non soutenue ne diffèrent que par le rôle de leurs questions. Une matière dont la préparation échoue deux fois est « non testée » pour la semaine. L'ancien Point (sondage d'une question par matière non soutenue, page de 3 ou 4 questions, relance par le Rebond, « C'était dur », matières reportées) n'existe plus : au démarrage, le serveur migre chaque Élève (questions des anciennes pages du Point marquées Point, page du sondage retirée, matières vues de la semaine en cours sans questions mises en préparation), sans rien lancer à la main ; les Points des semaines passées ne sont pas rattrapés. Chaque Point est enregistré par semaine et par matière, avec la Leçon liée, pour la Vue parent. Toujours une ligne par Catégorie ; quand une Catégorie a plusieurs contenus dans la semaine, sa notion est le **chapitre principal**, celui qui occupe le plus de Périodes, le plus récent à égalité. Quand l'Élève a un **Emploi du temps**, l'agent lit chaque ligne du journal par jour et numéro de Période et prend la matière de la grille ; une accolade sur plusieurs Périodes vaut pour toutes ; le nom de matière écrit dans le journal l'emporte sur la grille, pour toute l'accolade et sans doute (la matière écartée n'est ni listée ni comptée « rien vu ») ; une activité sans notion (« Éval Maths », « Fiches exercice ») ou un créneau illisible rejoint la ligne de sa Catégorie sans doute quand une notion est lue ailleurs dans la semaine, sinon la ligne reste sans notion (l'Élève écrit ce qu'il a vu) ou, pour l'illisible, avec un doute sur la notion. Le Point enregistré ne garde aucune référence à la grille : la recharger ne le change pas ; sans grille, le Point lit le journal comme avant. Quand le journal donne les numéros de Période, chaque matière garde ses **Créneaux** d'origine (« Mardi 5-6 »), affichés en petit sous elle (les 3 premiers puis « +n ») et enregistrés avec le Point. Ce qui n'est pas un cours (« Absent », gestion de classe, remise du bulletin, auto-évaluation, Communications) ne devient jamais une matière. Une **absence** notée dans le journal est relevée avec son jour et ses Périodes, enregistrée avec le Point et montrée au parent seul, sans geste de l'Élève ni reproche ; la matière manquée n'est pas comptée « rien vu ». Un Point manqué reste proposé jusqu'à la fin de la semaine, sans rappel ni reproche. La photo du journal reste dans l'espace de l'Élève, comme un Document source. L'Élève répond à ses questions du Point dans **une seule série, « Mes questions de la semaine »** (un seul bouton, qui donne le nombre de questions restantes ; l'encart d'accueil le redit) : d'abord les Matières à soutenir, puis 2 questions par matière non soutenue, les moins récemment testées d'abord, dans le budget de 10 minutes (le reste passe en Révision du jour). Une erreur sur l'une des 2 premières réponses d'une matière non soutenue ajoute ses 2 questions de réserve, décidé par l'appli. « Plus tard » arrête la série sans rien perdre. Le Retour d'une question du Point, au Point comme en Révision du jour, dit « Noté ✔️, merci ! » (jamais « Parfait » ni « Sans faute ») et montre la correction comme pour toute question ; la série menée jusqu'au bout rapporte l'Étoile de la Révision du jour et l'Objectif du jour selon les mêmes règles, une fois par jour.
_Avoid_: interro, contrôle hebdomadaire

**Épreuve externe**:
Épreuve certificative commune, aux dates fixées par la FWB (le CEB de 6e primaire d'abord ; le CE1D et les épreuves du tronc commun ensuite). Une session par fichier daté (`epreuves/<id>.json` : jours, disciplines, seuils de réussite, date des résultats, source), mis à jour chaque année sans toucher au code. Pour un Élève du bon Niveau de scolarité, l'appli la montre comme contrôle à venir et propose sur l'accueil une Leçon **Bilan** par discipline, dont la date de contrôle est le jour de l'épreuve de cette discipline (le premier jour tant que la répartition n'est pas publiée) : ses Questions passent donc en premier dans les Révisions du jour à l'approche de l'épreuve. La Vue parent montre la préparation de chaque discipline et la règle de réussite, que l'Élève ne voit pas ; le parent peut retirer l'épreuve, et la remettre. Changer de niveau la fait disparaître ; une session passée laisse la place à la suivante.
_Avoid_: examen, CEB (pour la notion générale)

**Leçon**:
Unité d'apprentissage d'un Élève sur un sujet précis : **un chapitre ou une notion par Leçon** (« Fractions », « Le présent en néerlandais »), jamais une seule Leçon pour toute une matière, pour que la Maîtrise, les contrôles et les Cartes de ligne restent par chapitre. Correspond à un workspace du skill `teach` (mission, leçons HTML, fiches, traces d'apprentissage). Appartient à une seule **Catégorie**.
_Avoid_: cours, chapitre

**Catégorie**:
Matière scolaire servant à classer les Leçons d'un Élève (français, sciences, numérique…).

**Leçon de révision**:
Leçon issue d'un **Document source** : l'agent propose à l'Élève de réviser puis évalue ses connaissances.

**Leçon libre**:
Leçon issue du souhait de l'Élève d'apprendre un sujet de son choix, ou d'une proposition de l'agent.

**Leçon d'attendu**:
Leçon libre ouverte depuis un attendu du Programme ; sa mission et son premier Objectif sont l'attendu, sans Cadrage par le prof.

**Document source**:
PDF ou image (JPEG…) d'une leçon scolaire fournie par l'Élève : scan ou photo de cahier manuscrit, ou de page imprimée.

**Continuer**:
Retourner dans une Leçon déjà commencée, même terminée. Pour une Leçon libre, l'appli affiche le titre de la page que l'agent a annoncée pour la suite.
_Avoid_: reprendre

**Leçon terminée**:
Leçon de révision dont l'Élève a réussi un Défi (quiz du Défi à 80 % ou plus). Une Leçon libre ne se termine jamais : sa mission peut toujours s'élargir. Reste ouvrable : l'Élève peut la Continuer. Une Leçon terminée le reste pour toujours, mais ce n'est pas un arrêt : ses Questions continuent de revenir dans les Révisions du jour.

**Leçon archivée**:
Leçon que l'Élève a rangée depuis le menu ⋯ de sa carte : elle quitte l'accueil et les Révisions du jour (ses Questions n'y sont ni servies ni comptées), mais tout ce qu'elle a rapporté reste acquis (Étoiles, Fusées, Badges, Cartes de ligne, Série de jours). Elle se restaure telle qu'elle était et reste ouvrable par son adresse. Seule une Leçon archivée peut être supprimée pour toujours, après confirmation ; le total d'Étoiles et de Fusées baisse alors de celles de la Leçon, les Paliers de Badge et les Cartes de ligne restent à l'Élève.
_Avoid_: supprimée, effacée (rien n'est effacé)

**Séance**:
Temps où l'Élève travaille une Leçon ouverte avec l'agent. Chaque Séance produit une Page de leçon, affichée en plein écran. L'Élève n'y écrit jamais : il répond seulement par des **Réponses proposées**, et ne peut pas interroger l'agent de lui-même.
_Avoid_: chat, conversation

**Page de leçon**:
Page HTML produite par une Séance, avec son contenu et son quiz. Une Leçon en compte plusieurs, choisies une à une par l'agent selon l'avancée de l'Élève (aucun plan fixé à l'avance).
_Avoid_: leçon (réservé à la Leçon entière)

**Objectif**:
Chose concrète que l'Élève saura faire au bout d'une Leçon. Les Objectifs sont fixés dès la première Séance (tirés du Document source pour une Leçon de révision), puis les pages s'enchaînent librement pour les atteindre. Ceux d'une Leçon libre suivent sa mission : ils s'allongent quand l'Élève choisit une des pistes d'élargissement que le prof lui propose. Chaque piste ouvre un aspect du sujet qu'aucun Objectif ne couvre encore, jamais une reformulation d'un Objectif atteint. Un Objectif est atteint quand l'Élève réussit (80 % ou plus) un quiz qui le couvre ; il fait alors monter le Niveau de Leçon. Atteint ne veut pas encore dire **Retenu**. Une Leçon créée par le Point sans Page de leçon n'a pas d'Objectifs : ses Questions du Point n'y changent rien. Un Objectif couvert par une question réussie au Pré-test est **à confirmer** : il n'est pas atteint pour autant.

**Retenu**:
Objectif réussi au moins deux fois, dans des quiz réussis (80 % ou plus, hors Pré-test) passés à au moins 24 heures d'intervalle ; les quiz faits en Révisant comptent. Mesure ce qui tient dans le temps, alors qu'un Objectif atteint peut n'être qu'une réussite du moment, juste après avoir lu la page. Calculé par l'appli, acquis pour toujours, sans effet sur le Niveau de Leçon. Quand la Leçon a des Questions, il s'appuie sur leur mémoire : un Objectif atteint est Retenu quand toutes les Questions qui le couvrent ont une stabilité d'au moins 5 jours (en pratique, deux réponses justes à au moins un jour d'écart) ; il suit alors la mémoire et se perd si l'une d'elles est oubliée. Une **Question signalée** et une **Question du Point** ne sont pas comptées parmi ces Questions. Un Objectif qu'aucune Question ne couvre garde la règle des deux succès espacés. La carte de la Leçon affiche par exemple « 3 Objectifs · 1 Retenu ».
_Avoid_: acquis (palier de Maîtrise d'une Leçon dont tous les Objectifs sont Retenus), mémorisé, atteint (un Objectif atteint n'est pas forcément Retenu)

**À confirmer**:
État d'un Objectif couvert par une question réussie au Pré-test : l'Élève semble déjà le savoir, mais ce n'est ni atteint ni Retenu tant qu'un vrai quiz ne l'a pas confirmé. Sert au prof pour ne pas réenseigner ce que l'Élève sait.
_Avoid_: acquis, déjà su

**Cadrage**:
Questions posées au tout début d'une Leçon, avant la première Page de leçon, pour situer l'Élève. En deux temps : d'abord l'appli pose elle-même deux questions fixes, à réponses fermées et sans tour de l'agent, **Pourquoi ?** (curiosité, école, exposé ou projet, contrôle, pour en parler avec quelqu'un) et **Tu en sais déjà…** (rien, je découvre ; un peu ; beaucoup ; je suis incollable) ; puis, dans la première Séance, le prof pose deux questions propres au sujet avec des Réponses proposées, **À la fin, tu voudrais pouvoir…** et **Où as-tu croisé ce sujet ?** Pour une Leçon de révision, seule « Tu en sais déjà… » reste côté appli, et la question du prof devient « Qu'est-ce qui te semble le plus dur ? ». Une Leçon d'attendu ne pose que « Tu en sais déjà… », sans question du prof : sa mission est l'attendu. Chaque question accepte « Je ne sais pas ». Les réponses sont enregistrées dans la Leçon et servent aussi aux Propositions.
_Avoid_: questionnaire, diagnostic, mission (la mission est ce que le prof écrit après le Cadrage)

**Pré-test**:
Courte page « Devine ! » de trois questions que le prof crée à la fin du Cadrage, au niveau annoncé par « Tu en sais déjà… », sans contenu à enseigner (tirée du Document source pour une Leçon de révision). Son score est hors Maîtrise, hors Objectifs atteints, hors Étoiles et hors Rebond : après lui, l'appli propose un seul Rebond, « Commencer », qui transmet ses résultats au prof pour orienter la première vraie Page de leçon. Son Retour de quiz montre, avec bienveillance, l'écart entre ce que l'Élève pensait savoir et ce qu'il a trouvé.
_Avoid_: évaluation, test de niveau, examen

**Confiance**:
Ce que l'Élève indique après chaque réponse d'un quiz, avant de voir la correction : « sûr » ou « pas sûr ». Ne change jamais le score. Les erreurs commises « sûr » sont signalées au prof, qui les retravaille en priorité.
_Avoid_: certitude, assurance, auto-évaluation (réservé à « Tu en sais déjà… » du Cadrage)

**Dépassement**:
Ce qui va un tout petit peu au-delà du contenu d'une Leçon pour éveiller la curiosité de l'Élève : un encart « Pour aller plus loin » dans la Page de leçon et 1 question bonus dans son quiz. Pour une Leçon de révision, il est signalé comme hors du Document source. Distinct du **Défi**, qui reste sur le même contenu, en plus difficile. Il est **réussi** quand l'Élève réussit sa question bonus ; les anciennes pages à 2 ou 3 questions bonus en demandent 2 réussies dans un même quiz. Il rapporte alors une Fusée.

**Réponse proposée**:
Réponse que l'agent soumet à l'Élève quand il lui pose une question (2 à 4 ; l'Élève choisit la plus proche), toujours complétée par « Je ne sais pas ». N'entre pas dans la Maîtrise.
_Avoid_: suggestion (confusion avec Proposition)

**Retour de quiz**:
Court message affiché aussitôt après un quiz de page, avec le **Rebond** : l'appli le compose elle-même à partir de phrases préparées (score, Étoiles, Fusées et Badges gagnés, ce qui est réussi), sans attendre l'agent. L'agent commente les questions ratées en tête de la Page de leçon suivante.

**Kit**:
Composants servis par l'appli elle-même à toute nouvelle Page de leçon : le quiz et le style de base (lisibilité, couleur de la Catégorie, mode sombre). L'agent n'y écrit que les questions, sous forme de données ; il garde la liberté d'ajouter à sa Leçon des composants propres au sujet.
_Avoid_: composants (seul : ambigu avec ceux de la Leçon), bibliothèque

**Composant sur mesure**:
Composant interactif (simulateur, atelier, schéma à manipuler) que le prof écrit dans le dossier `composants/` d'une Leçon pour le besoin de son sujet, en plus du quiz du Kit : au plus un par page, jamais dans le Pré-test ni dans les pages Revoir, seulement quand le sujet (méthode, phénomène, proportion, processus) se comprend mieux en manipulant. Hors score, hors Banque de Questions, hors Maîtrise et hors Étoiles ; sans saisie libre, sans réseau. Il est **promu** dans le Kit, hors séance et à la main, quand il a servi dans au moins deux Leçons ou sur décision du parent : il devient alors un composant du Kit déclaré en données.
_Avoid_: simulateur, atelier (seuls : ce ne sont que des sortes de Composants sur mesure), plugin

**Visuel**:
Ce qui, dans la figure d'une Page de leçon, porte une information du contenu (photo, schéma, frise, carte, arbre, extrait de texte), jamais seulement décoratif. Quand la page porte sur un objet, un lieu, une personne ou une œuvre réels, son premier Visuel est une photo de ce sujet, avec sa source et son copyright. Un schéma SVG suit les repères de dessin du Kit (texte assez grand, police et couleurs du Kit) ; celui qui s'en écarte est un **schéma à reprendre**, signalé une fois au prof au tour suivant, sans que la page soit modifiée.
_Avoid_: illustration (suggère le décor), image tout court (désigne aussi l'image propre à une question du quiz, hors figure)

**Coût d'un tour**:
Ce que consomme un appel à l'agent (tokens et coût indicatif), avec le type de tâche qui l'a demandé ; cumulé par Leçon et par Élève. Indicateur relatif : avec l'abonnement Pro, il se mesure en quota partagé, pas en argent dépensé.
_Avoid_: prix, facture

**Rebond**:
Ce que l'appli propose à l'Élève après un quiz, d'après le score de ce quiz (pas la Maîtrise) : pour une Leçon de révision (ou une Leçon qu'on Révise), **Revoir** sous 80 % (une page qui reprend autrement ce qui est raté), sinon **Défi** (une page plus difficile, dont la réussite termine la Leçon de révision) ; pour une Leçon libre, toujours **Étape suivante** (la page nouvelle que l'agent choisit selon la zone proximale de l'Élève, dans la même Leçon). Après le premier Pré-test d'une Leçon, seul **Commencer** est proposé : il transmet au prof les résultats du Pré-test pour la première vraie Page de leçon.
_Avoid_: suite (réservé aux Propositions), leçon suivante

**Page préparée**:
Page du Rebond le plus probable, que le prof prépare en arrière-plan pendant que l'Élève fait le quiz de la Page de leçon affichée : Étape suivante en Leçon libre, supposée réussie ; en révision, Défi si le dernier quiz est réussi, sinon Revoir. Si aucune ne s'est préparée pendant le quiz, elle se prépare après son Retour de quiz, pour le Rebond proposé, avec les résultats du quiz. Une seule à la fois, dans un dossier à part, jamais en même temps qu'un autre tour de la Leçon. Elle ne devient une Page de leçon, sans attendre, que si l'Élève choisit ce Rebond et que son quiz est réussi ou raté comme prévu ; sinon elle est écartée et le prof crée la page comme d'habitude. Son coût compte avec la Leçon, même écartée ; le taux de pages préparées inutilisées est suivi, et la préparation se suspend quand plus de la moitié des pages préparées des 14 derniers jours (6 au moins) sont restées inutilisées ; elle reprend quand elles sortent de ces 14 jours. Elle se coupe dans le Profil.

**Proposition**:
Sujet de nouvelle Leçon suggéré par l'agent, affiché dès l'écran « Nouvelle leçon ». Soit une **suite** de ce que l'Élève a déjà étudié, soit un sujet **original** adapté à son âge et son Niveau de scolarité. Indépendamment de ce type, une Proposition peut être **au programme** : rattachée au programme scolaire officiel du Niveau de scolarité de l'Élève (2 par lot). Le nombre de Propositions d'un lot (2 à 10, 4 par défaut) se règle dans le profil de l'Élève. « D'autres idées » demande un lot qui s'écarte, par la matière et par l'angle, des 10 derniers titres proposés.

**Maîtrise**:
Mesure de ce que l'Élève sait d'une Leçon entière (pas d'une seule Page de leçon), calculée en pourcentage et lue par l'Élève en quatre **paliers de Maîtrise**, des mots de mémoire : _à revoir_ (moins de 50 %, rouge doux), _à consolider_ (de 50 % à moins de 80 %, orange), _bien en tête_ (80 % ou plus, vert) et _acquis_ (« Acquis ✓ », vert marqué). « Acquis » est un mot de fin : la Leçon a au moins un Objectif, **tous** ses Objectifs sont Retenus et la Maîtrise est d'au moins 80 %. Une Leçon sans Objectifs plafonne à « bien en tête » ; des quiz réussis le jour même (Objectifs atteints, pas Retenus) aussi. Rien n'est stocké : une Leçon acquise puis oubliée, ou dont la mission s'élargit, redescend d'elle-même. Les deux modes de Leçon suivent la même règle. Affichée à côté de chaque Leçon (accueil, en-tête de la Séance) par le mot coloré, sans chiffre : le pourcentage reste en infobulle ; le prof, lui, reçoit le pourcentage et le mot. On dit « palier de Maîtrise », pour ne pas le confondre avec le Palier d'un Badge. C'est la probabilité moyenne que l'Élève se souvienne aujourd'hui des Questions de la Leçon : elle baisse avec le temps, vite au début puis de moins en moins vite à chaque révision réussie, et remonte quand il révise. Une Question dont la dernière réponse est fausse (ou « Je ne sais pas ») compte 0 jusqu'à ce qu'elle soit réussie, même en partie : juste après la correction, l'Élève s'en souviendrait sans pour autant la savoir. Une **Question signalée** sort de ce calcul, comme si la Leçon ne l'avait pas (son journal reste entier). Une ancienne Leçon sans Questions garde l'ancien calcul (moyenne des trois derniers scores, moins une pénalité après trois semaines sans quiz).
_Avoid_: score, moyenne (la Maîtrise n'est plus une moyenne de quiz), non acquis (remplacé par « à revoir »), palier tout court (réservé aux Badges)

**Question**:
Question de quiz d'une Page de leçon, dans l'un des formats du Kit : QCM (dont « choisis la meilleure explication »), où l'Élève reconnaît la bonne réponse, ou format de **rappel actif** (texte à trous, schéma à trous (les textes d'un schéma de la page à retrouver en les plaçant), remettre dans l'ordre, associer, classer, exemple à étapes, réfléchis puis dévoile), où il la retrouve lui-même. Un format à plusieurs éléments donne un **crédit partiel** : une réponse juste en partie compte pour sa part dans le score, mais n'est « juste » que si elle l'est entièrement. Gardée par l'appli dans la Banque de Questions de sa Leçon dès que son résultat arrive avec le score : énoncé, champs de son format (réponses et bonne réponse d'un QCM, phrase et mots d'un texte à trous…), explication, image éventuelle ou figure de sa page (une copie du visuel, de sa légende et de son crédit, que la Question garde même si la page change ou disparaît, et qui s'affiche dépliée en Révision du jour, sans jamais pouvoir y exécuter de code ni charger de contenu externe), Objectifs couverts et page d'origine. Identifiée de façon stable par sa Leçon, sa page et son identifiant dans la page. Porte un **état de mémoire** (stabilité, difficulté, dernière et prochaine révision, probabilité de s'en souvenir), calculé par l'appli à partir du journal de ses réponses (quiz de page et Révisions du jour), jamais fixé par le prof ; une réponse juste en partie la fait revenir vite, sans repartir de zéro. Après deux réponses, le prof écrit en arrière-plan à un QCM (y compris « choisis la meilleure explication », dont les variantes gardent le format) deux **variantes** (un seul tour à la fois par Élève, Modèle le moins cher ; un tour raté n'est retenté qu'une fois) : d'autres formulations qui testent la même chose et partagent son état de mémoire. L'appli écarte les variantes mal formées ; une Révision du jour sert au hasard la Question ou l'une de ses variantes. Une Question réécrite par le prof perd ses variantes.
_Avoid_: carte, flashcard, item

**Banque de Questions**:
Ensemble des Questions d'une Leçon. Les questions bonus du Dépassement et celles du Pré-test n'y entrent pas ; les anciennes Leçons (quiz d'avant le Kit) n'en ont pas.

**Question signalée**:
Question que l'Élève a signalée après sa correction (quiz de page ou Révision du jour) avec le bouton discret « Signaler », en choisissant une raison dans une liste fermée tenue par l'appli : « la bonne réponse me semble fausse », « la question n'est pas claire », « l'image ne correspond pas ». L'appli en garde la raison, l'auteur (l'Élève) et la date, et refuse toute autre raison. Une Question signalée n'est plus servie en Révision du jour ni comptée dans les Questions dues, et elle sort de la Maîtrise et de **Retenu** comme si la Leçon ne l'avait pas, contrairement à une Question écartée faute de visuel, qui y compte encore : une Question peut-être fausse ne doit pas peser sur ce que l'Élève sait. Son journal reste entier. Le préambule de relais du tour suivant de sa Leçon la donne au prof une seule fois (énoncé, bonne réponse, raison), avec la demande de la réécrire ou de dire qu'elle est juste ; elle perd son signalement quand son nouveau contenu arrive avec un score (une Question réécrite perd ses variantes). Un événement daté `signalement` est noté pour les indicateurs.
Le parent la voit dans la Vue parent (énoncé, bonne réponse attendue, raison, auteur, date) et peut la **rétablir** : le signalement est retiré, la Question revient en Révision du jour et dans la Maîtrise, sa mémoire recalculée depuis le journal. Le parent peut aussi signaler lui-même une Question (même liste de raisons, auteur parent). Événements datés `signalement` et `retablissement`.
_Avoid_: question refusée, question supprimée (rien n'est effacé), erreur

**Question suspecte**:
Question que l'appli juge peut-être fausse ou ambiguë et montre au parent pour vérification, sans la retirer ni la stocker : un calcul pur sur le journal. Elle l'est quand l'Élève a choisi la même réponse fausse « sûr » au moins deux fois, à des jours différents, alors qu'un **Objectif** qu'elle couvre est **Retenu**, ou quand une Variante est ratée nettement plus souvent que sa Question d'origine. Les seuils sont des hypothèses à mesurer. Le parent décide : il peut la signaler. Une Question déjà signalée n'est pas suspecte.
_Avoid_: question fausse (l'appli ne le sait pas)

**Idée fausse récurrente**:
Erreur que l'Élève refait : pour une Question non signalée, la même réponse fausse choisie au moins 2 fois, au quiz ou en Révision du jour, quel que soit le jour ; les réponses aux variantes comptent par leur texte, avec celles de la Question d'origine. Calculée par l'appli depuis le journal, jamais stockée. Le préambule du tour du prof en donne au plus 3, les plus récentes d'abord (énoncé, réponse fausse, nombre de fois), à côté des Questions les plus fragiles, pour qu'il l'explique autrement. Distincte de la **Question suspecte**, qui met en cause la Question et va au parent.
_Avoid_: misconception, erreur fréquente, learning record

**Révision du jour**:
Série courte (10 Questions au plus) de Questions dont la révision est due ou en retard, tirées de toutes les Leçons de l'Élève et mélangées, proposée sur l'accueil par la carte « Mes révisions du jour ». Servie tout de suite par l'appli, sans tour du prof ni token ; la correction et l'explication s'affichent après chaque réponse, avec la Confiance et « Je ne sais pas » comme dans un quiz de page. Les Questions d'une Leçon de révision dont le contrôle approche passent en premier. Une Question gardée avant le lien avec la figure de sa page, dont l'énoncé renvoie à un visuel (« Regarde le schéma… »), reçoit la figure de sa page si celle-ci n'en a qu'une ; sinon elle n'est plus servie, mais garde son état de mémoire et compte encore dans la Maîtrise. Une **Question signalée** n'est plus servie ni comptée dans les Questions dues ; une **Question du Point** n'est pas servie comme les autres : jamais répondue, elle passe avant, 3 au plus par série, dès le lendemain du Point, une seule fois. Menée jusqu'au bout (une réponse à chaque Question servie), elle rapporte une Étoile, quel que soit le score, au plus une par jour.
_Avoid_: Réviser (retravailler une Leçon avec le prof), séance de révision, répétition

**Révision de la Leçon**:
Série servie par l'appli seule, sans tour du prof, depuis la carte d'une Leçon (bouton du panneau « Pour allumer Acquis » ou menu ⋯, libellé « Rejouer les questions ») : seulement les Questions de cette Leçon qui peuvent la faire avancer aujourd'hui, c'est-à-dire déjà répondues un autre jour et pas encore assez stables pour Retenu (stabilité sous 5 jours), ou stables mais dues ; jamais une Question déjà répondue aujourd'hui, ni signalée, ni hors révision. Elle n'attend donc pas que la Révision du jour tire ces Questions, mais garde l'espacement : une Question revient au plus tôt le lendemain. Les réponses comptent comme celles d'une Révision du jour (mémoire, Maîtrise, Retenu, et l'activité de l'Objectif du jour, qui salue l'effort) ; la série elle-même ne rapporte pas d'Étoile et n'a pas de « Encore des questions ». Ses séries s'enchaînent jusqu'à ce qu'il n'y ait plus de Question prête ; une Leçon archivée n'en a pas. Sans Question prête, l'entrée du menu dit pourquoi elle attend : « D'abord, réussis le quiz », « Rien à rejouer avant demain » ou « Rien à rejouer pour l'instant ». En fin de série, l'écran montre la ligne de la Leçon à jour.
_Avoid_: Réviser (retravailler une Leçon avec le prof), Révision du jour (toutes Leçons mélangées), exercices

**Pour allumer Acquis**:
Explication donnée à l'Élève sur la carte d'une Leçon pas encore Acquise et qui a des Objectifs, ouverte par le terminus « Acquis » de sa ligne ou par « Voir les Objectifs » : la règle en mots d'enfant (« une station se remplit [station Retenue dessinée] quand tu réussis ses questions des jours différents, avec du temps entre les deux ») puis une seule étape, calculée par l'appli (`lib/vers-acquis.js`) : réussir le quiz des pages tant qu'un Objectif n'est pas atteint, sinon rejouer les Questions prêtes aujourd'hui (Révision de la Leçon), sinon revenir demain si une Question a été répondue aujourd'hui, sinon plus tard (sans promettre de date). On n'y dit pas « réviser », pour ne pas contredire l'accueil quand la Révision du jour n'a rien de dû. Jamais de décompte d'Objectifs ni de pourcentage.

**Objectif du jour**:
Petit but quotidien montré sur l'accueil, en jour local, mesuré selon le Profil : en activité, 5 réponses en Révision du jour ou une Page de leçon terminée (quiz fait, hors Pré-test) ; en minutes, 10, 15, 20 ou 30 minutes de **Temps actif**. Un seul Objectif du jour quel que soit le mode : Série de jours, Jokers, réparation (deux fois l'Objectif) et Badge 📅 Régulier le lisent dans le mode choisi. Atteint, il est annoncé (« Objectif du jour atteint ») à la fin d'une Page de leçon (Retour de quiz), à la fin d'une Révision du jour, ou dès la réponse en révision (Révision du jour ou Révision de Leçon) qui l'atteint, et rapporte une Étoile, au plus une par jour (événement daté `objectif-atteint`) ; rien n'est bloqué, l'Élève continue s'il le veut. Calculé par l'appli à partir de l'historique de l'Élève.

**Temps actif**:
Temps passé sur une Page de leçon, un quiz ou une Révision du jour, mesuré par l'appli d'après les gestes de l'Élève (toucher, touche, défilement, réponse) : une pause de plus de 2 minutes sans geste n'est pas comptée, un onglet laissé ouvert non plus. Enregistré dans l'Espace personnel, par jour local (événements datés `temps-actif`), une séance à cheval sur minuit étant partagée entre les deux jours.
_Avoid_: temps d'écran, temps de connexion
_Avoid_: Objectif tout court (un Objectif appartient à une Leçon), quota, devoir

**Jour travaillé**:
Jour local où l'Élève a enregistré au moins une réponse : quiz de page, Pré-test ou Révision du jour. Lire une page sans faire son quiz ne compte pas. Le calendrier de Mes badges le montre pâle, plein quand l'Objectif du jour est atteint, avec 🛡️ quand un Joker l'a couvert et 🩹 quand c'est un **jour réparé**.

**Jour réparé**:
Jour manqué, seul jour non couvert par un Joker d'une pause, que l'Élève a réparé en atteignant deux fois l'Objectif du jour à son retour. Il compte comme un jour couvert par un Joker (la **Série de jours** d'avant reprend), pas comme un jour où l'Objectif du jour est atteint ; le calendrier de Mes badges le marque de 🩹, distinct du 🛡️.
_Avoid_: jour rattrapé, jour gagné

**Prédiction**:
Composant du Kit placé avant une partie d'une Page de leçon : une question courte (2 ou 3 réponses) où l'Élève touche ce qu'il pense avant de lire. Pas de correction tout de suite : la révélation (« Tu avais pensé… ; en fait… ») s'ouvre quand il atteint la partie suivante ou le quiz. Hors score, hors Banque de Questions, hors Maîtrise et hors Étoiles, sans Confiance ni « Je ne sais pas » (on devine). Le prof la déclare en données dans la page ; il en met au plus une par partie et deux par page, jamais dans le Pré-test ni dans les pages Revoir. Le Kit envoie son résultat (juste ou non) à l'appli, qui le note comme événement daté `prediction`, pour les indicateurs seulement (Prédictions faites et justes).
_Avoid_: question, quiz, test, Question (une Prédiction n'entre pas dans la Banque de Questions)

**Moment de révision**:
Quand l'Élève dit qu'il reviendra, choisi dans une liste fermée tenue par l'appli : après l'école, après le repas du soir, le matin avant l'école, le week-end, « Je ne sais pas ». Proposé une fois par jour, quand l'Objectif du jour vient d'être atteint ; l'accueil le rappelle dans le bandeau du jour, sous l'Objectif du jour, et l'Élève peut le changer ou le retirer sans être relancé. Enregistré pour l'Élève seul, jamais envoyé hors de l'appareil. Le parent règle, dans la Vue parent, l'heure de chaque moment (valeurs proposées) et peut télécharger un fichier iCalendar (événement récurrent avec alarme) pour son propre calendrier ; le fichier est généré sur place, rien n'est hébergé, et il n'y en a pas tant que l'Élève n'a pas choisi de moment.
_Avoid_: rappel, notification, alarme

**Série de jours**:
Nombre de jours où l'Objectif du jour a été atteint, de suite. Aujourd'hui, pas encore atteint, ne la casse pas. Chaque semaine (du lundi au dimanche), l'Élève reçoit sans condition trois **Jokers**, qui ne se reportent pas sur la semaine suivante ; un Joker couvre tout seul un jour manqué. Une pause plus longue que les Jokers de la semaine fait repartir la série, sauf si un seul jour reste non couvert : le jour du retour, atteindre **deux fois** l'Objectif du jour (10 réponses en Révision du jour ou 2 Pages de leçon) la répare. Une série repartie laisse voir, à côté de la série en cours, la meilleure série et le total des Jours travaillés. Un **récapitulatif de la semaine** passée (Objectifs devenus Retenus, révisions, pages) s'affiche au premier retour de la semaine. Jamais de comparaison entre Élèves.
_Avoid_: série tout court (une Révision du jour est aussi une série de Questions), streak, classement

**Badge**:
Récompense au niveau de l'Élève (et non d'une Leçon), qui salue l'effort, les bonnes habitudes et ce qui reste en mémoire, presque jamais la performance. Chaque badge compte quelque chose dans tout l'historique de l'Élève (jours où l'Objectif du jour est atteint, Révisions du jour menées jusqu'au bout, Objectifs devenus Retenus, Questions ratées puis réussies un autre jour, Fusées, Étoiles, Leçons terminées, Catégories explorées) et monte de **Palier** en Palier ; quelques **badges surprise**, uniques, restent cachés jusqu'à leur obtention. Un badge surprise dit ce qu'il salue (`phrase`, au dos de sa carte, jamais avant qu'il soit trouvé) et a son propre dessin ; les surprises du groupe « Rythme » (Sept d'un coup, Mois complet, Semaine pleine, Reparti !, Centenaire, Rentrée) portent un jour `depuis` : elles ne se gagnent que pour un événement de ce jour ou d'après, jamais d'après l'historique d'avant (aucune rétroactivité). Le groupe « Mémoire et progression » (Terminus : une Leçon passe à Acquise ; Haut niveau et Sommet : une Leçon libre atteint le Niveau 5 puis 10, noté une fois par Leçon et par niveau comme événement daté `niveau-atteint` ; Ça tient bon : un Objectif Retenu l'est encore 30 jours plus tard ; Remis sur les rails : un Objectif oublié redevient Retenu ; Idée corrigée : une réponse fausse donnée « sûr » est réussie un autre jour ; À l'heure : une Leçon de révision terminée avant son contrôle) suit la même règle, comme le groupe « Curiosité et exploration » (Correspondance : deux Leçons de Catégories différentes travaillées le même jour ; Trois d'un coup : 3 Fusées le même jour ; Curieux de tout : des Fusées dans 3 Catégories ; Série pleine : une Révision du jour de 10 Questions menée jusqu'au bout, le nombre étant noté dans `revision-terminee` ; Cliché ! : une Leçon créée à partir d'une photo, événement daté `photo-lecon`). Une surprise nouvellement trouvée est annoncée comme un Palier. Calculé par l'appli seule, après chaque quiz et chaque Révision du jour, et enregistré dans l'Espace personnel : acquis pour toujours, même si la Leçon qui l'a déclenché est supprimée ou l'Objectif oublié.
_Avoid_: trophée, succès, médaille

**Palier**:
Seuil d'un Badge : bronze, argent, or puis diamant. Un Palier atteint ne redescend jamais, même si le compte qui l'a fait atteindre baisse (un Objectif Retenu oublié).
_Avoid_: niveau (confusion avec Niveau de Leçon et Niveau de scolarité)

**Mes badges**:
Écran de l'Élève, ouvert depuis la carte de l'Objectif du jour sur l'accueil : un calendrier des Jours travaillés (toucher un jour montre ce qui a été fait et gagné, sans les scores) et la collection des Badges (chaque Badge commencé en ligne, ses Paliers en stations et le chemin vers le prochain sans chiffre ; à découvrir avec ce qu'ils saluent, sans décompte ; surprise cachés). Un Badge reste marqué « Nouveau » tant que l'Élève n'a pas ouvert Mes badges depuis qu'il l'a gagné.

**Carte**:
Ce que l'Élève collectionne dans Mes badges, de deux sortes : la **carte de Badge** (une par Famille et par badge surprise, dessinée dans l'appli, au cadre de la couleur du Palier atteint) et la **Carte de ligne**. Définitive, comme un Palier : elle reste à l'Élève quoi qu'il arrive à la Leçon ou au compte qui l'a fait gagner. Une carte est gagnée par un acte (un Palier, une Leçon Acquise), jamais obtenue au hasard : la couleur d'un Palier n'est pas une rareté.
_Avoid_: loot, pack, tirage, rareté, butin

**Carte de ligne**:
Carte unique gagnée la première fois qu'une Leçon (libre ou de révision) devient Acquise, ou, bien en tête (80 % ou plus), compte au moins 3 Objectifs Retenus (la Leçon n'a pas à attendre sa dernière station), composée par l'agent pour son sujet (type de tâche **carte**, en arrière-plan) : trois calques de dessin, la ligne de la Leçon (ses stations sont ses Objectifs) et le terminus « ACQUIS ✓ » dessinés par l'appli. Après deux tentatives ratées, l'appli la dessine elle-même en **scène générique**. Les Leçons qui la méritaient déjà à la livraison des cartes n'en ont pas.

**Mon réseau**:
La grille des Cartes de ligne retournées de l'Élève dans Mes badges, de la plus récente à la plus ancienne, au-dessus des cartes de Badge. Sans décompte, sans jauge. Sur l'accueil, la carte de ligne d'une Leçon retournée s'affiche aussi dans l'encart de sa Leçon.

**Version de carte**:
Un des dessins (trois calques) d'une carte. La carte de ligne existante est sa **version 1**, active ; un fichier de cartes écrit avant les versions se lit tel quel, sans migration. Le parent voit toutes les versions d'une carte dans la rubrique « Cartes » de la Vue parent et choisit l'active par « Utiliser celle-ci », retour à une version précédente compris. La version active **remplace** celle de l'Élève partout (encart de Leçon, Mes badges), y compris pour une carte déjà retournée : le retournement reste tel quel, la cérémonie n'est jamais rejouée. Aucune version n'est jamais supprimée. Pour une carte de Badge, la version vaut pour la Famille entière (ou le badge surprise), donc pour tous ses Paliers : la version 1 est le dessin d'origine, dans le code ; l'appli superpose elle-même les stations et le Palier, le dessin d'une version n'en contient pas. Le choix du parent remplace ce que l'Élève voit dans Mes badges, sans changer l'état de retournement. Les versions de badge sont stockées par Famille dans le fichier de cartes (`badges`, lib/cartes-badge.js).

**Régénération**:
Le parent demande, en un clic, un nouveau dessin d'une carte de ligne dont la Leçon existe encore : bouton « Régénérer » de la rubrique « Cartes », sans confirmation, plafond ni limite de versions. Un tour `carte` part en arrière-plan avec la même consigne et le même filtre SVG que la composition d'origine, un seul à la fois par Élève (après les tâches de Séance, avant les premières compositions) ; sa réussite **ajoute** une Version de carte sans changer l'active, que le parent choisit ensuite. Tant qu'il travaille, la carte est « en composition » dans la galerie. Après deux essais ratés, la Régénération est abandonnée : la version active ne change pas, aucune scène générique n'est ajoutée et le parent en est averti jusqu'à sa demande suivante. Le Coût de chaque tour s'ajoute au Coût de la carte. Une carte dont la Leçon est supprimée reste consultable et ses versions choisissables, mais sans bouton. _À éviter_ : « recomposer » (la composition d'origine, qui a une scène générique de repli). La **Régénération d'une carte de Badge** suit les mêmes règles : même bouton, même file (un seul tour de carte à la fois par Élève, cartes de ligne et de Badge confondues, les cartes de ligne régénérées d'abord), deux essais, aucun dessin de repli. Le tour est de type **carte de badge** : la Trousse des cartes de ligne (mêmes jetons, mêmes animations, même filtre SVG) et une consigne propre (symboles de la Famille, zones calmes en haut et en bas pour le nom, l'emoji et les stations, ni station ni texte). Sa réussite ajoute une Version de carte pour la Famille entière, que l'appli rend à chaque Palier avec ses stations ; un échec laisse la version active et avertit le parent. Le Coût de chaque tour, réussi ou non, est gardé avec le badge (il n'a pas de Leçon) et compte dans le Coût de l'Élève sous le type de tâche carte de badge.

**Carte « À découvrir » d'une Leçon**:
Dans l'encart d'une Leçon sur l'accueil, la carte hachurée, statique, sans dessin ni décompte, qui tient la place d'une Leçon sans Carte de ligne (pas encore Acquise, ou Acquise avant la livraison des cartes). Même langage que les cartes « À découvrir » de Mes badges ; elle n'est pas cliquable.

**Carte à retourner**:
Carte gagnée (carte de ligne, Palier gagné depuis la livraison) que l'Élève n'a pas encore retournée : elle attend face cachée, autant de temps qu'il le veut. Elle peut être ouverte **à l'endroit du gain** (écran du Retour de quiz ou de fin de Révision du jour, à côté de l'annonce), sinon dans « Nouvelles cartes » de Mes badges ; une carte de ligne attend aussi dans l'encart de sa Leçon sur l'accueil. Une carte de ligne est proposée au gain même quand l'agent ne l'a pas fini de composer : la toucher ouvre alors une attente (l'esquisse de la carte, mouvement arrêtable, sans chiffre) qui se fond dans la cérémonie dès que la carte est prête ; le retournement n'est enregistré qu'à ce moment, et passé 60 s un texte calme renvoie à l'encart de la Leçon. Le retournement ouvre la cérémonie (depuis l'un ou l'autre endroit), enregistré une fois pour toutes ; une fois retournée, fermer la cérémonie range la carte d'office, sans étape « Ajouter ». « Plus tard » avant le retournement la laisse face cachée. « Nouveau » reste affiché, partout, tant qu'il reste une carte à retourner.

**Trousse**:
La consigne de composition donnée à l'agent pour une Carte de ligne (format, zones calmes, symboles plutôt que silhouettes exactes, animations d'une liste fermée, JSON de trois calques). L'appli filtre ce qui revient et n'en garde que le conforme.

**Niveau de Leçon**:
Avancée de l'Élève dans une Leçon libre : nombre d'Objectifs atteints plus un (on commence au niveau 1). Sans maximum : quand tous les Objectifs actuels sont atteints et le dernier quiz réussi, l'agent propose à l'Élève jusqu'à trois pistes pour élargir la mission (la suite qu'il a annoncée en tête, « Continuer : <suite> »), plus « J'ai fini pour aujourd'hui » ; la piste choisie ajoute des Objectifs. Après un quiz raté, l'Étape suivante retravaille d'abord ce qui a été raté. Ne mesure pas ce que l'Élève sait (c'est la Maîtrise) mais jusqu'où il est allé.
_Avoid_: niveau tout court (confusion avec Niveau de scolarité), étape

**Étoiles**:
Récompenses de l'effort, acquises pour toujours et indépendantes de la Maîtrise, gagnées de quatre façons. Une Leçon de révision en a trois : une pour un quiz ordinaire réussi (80 % ou plus), une pour son premier Dépassement réussi, une pour un Défi réussi (la Leçon terminée). Une Leçon libre en rapporte une par Page de leçon dont le quiz est réussi (80 % ou plus), sans maximum. Une Révision du jour menée jusqu'au bout en rapporte une, au plus une par jour ; l'**Objectif du jour** atteint en rapporte une aussi, au plus une par jour, dans ses deux modes, qui s'ajoute à celle de la Révision du jour (dépasser l'objectif ne rapporte rien de plus). Ces deux-là appartiennent à l'Élève, pas à une Leçon. Jamais pour le Pré-test, ni pour Réviser une Leçon libre. Une Étoile de plus toutes les 5 bonnes réponses données en révision (Révision du jour ou Révision de Leçon, toutes Leçons confondues, sans rétroactivité ; événement daté `cinq-bonnes`), en plus de celle de la série terminée.

**Ajustement d'Étoiles**:
Nombre d'Étoiles que le parent ajoute ou retire à un Élève depuis la Vue parent (rubrique « Ajuster les Étoiles »), avec un commentaire obligatoire : récompenser une bonne action hors de l'appli, ou « dépenser » des Étoiles dans la vraie vie (objectif de 200 Étoiles, puis le cinéma). Noté en événement daté `etoiles-ajustees` et gardé en historique. Il ne change que le **solde** d'Étoiles, celui du compteur de l'Élève : les Étoiles gagnées par l'appli, et donc ⭐ Collection d'Étoiles et les autres Badges, ne bougent pas. Le solde ne descend jamais sous zéro : un retrait plus grand que le solde est refusé.
_Avoid_: bonus, malus, supprimer des Étoiles

**Fusée**:
Récompense d'un Dépassement réussi (🚀) : sa question bonus réussie, ou 2 questions bonus sur les anciennes pages qui en ont 2 ou 3. Une au plus par Page de leçon, en Leçon libre comme en Leçon de révision, acquise pour toujours. Refaire le quiz d'une même page n'en rapporte pas une deuxième. Jamais pour le Pré-test, ni pour Réviser une Leçon libre (les nouvelles pages créées en Révisant une Leçon de révision en rapportent).
_Avoid_: rocket, bonus (désigne les questions du Dépassement)

**Réviser**:
Retravailler une Leçon comme une Leçon de révision (Revoir ou Défi selon le score), dans la même Leçon, avec le prof (à distinguer d'une Révision du jour, servie par l'appli seule). Sur une Leçon de révision terminée, c'est la seule suite proposée : elle repart du Document source et permet de gagner les Étoiles manquantes, ou de s'entraîner encore avant un contrôle. Sur une Leçon libre, elle n'est proposée que si la dernière Page de leçon date de plus d'une semaine : elle repart des pages déjà vues, ne rapporte rien et ne change ni les Objectifs ni le Niveau de Leçon (seulement la Maîtrise) ; après le Défi, l'Élève retrouve l'Étape suivante.

**Type de tâche**:
Ce que l'appli demande à l'agent à un tour donné, dans une liste fermée : **première Séance** (les tours d'une Leçon qui n'a pas encore de Page de leçon), **page** (une Séance suivante ; le Retour de quiz, composé par l'appli, n'est pas un tour de l'agent), **Rebond** (Étape suivante, Revoir, Défi, Réviser, Commencer), **Propositions** et **Variantes** (les variantes des Questions, écrites en arrière-plan), **carte** (la composition de la carte de ligne d'une Leçon Acquise, en arrière-plan, Sonnet), **carte de badge** (la Régénération du dessin d'une Famille de Badges ou d'un badge surprise, en arrière-plan, Sonnet, `carteBadge` dans le code), **Bulletin** (le relevé d'un Bulletin déposé), **Emploi du temps** (le relevé d'un horaire déposé, même Modèle que le Bulletin, `emploiDuTemps` dans le code) **Point** (le repérage du journal de classe du Point de la semaine) et **questions du Point** (l'écriture des Questions du Point d'une notion, Opus, `questionsPoint` dans le code), ces quatre derniers en arrière-plan, hors Séance. Le Coût d'un tour et le Modèle en dépendent.

**Relais**:
Fonctionnement des tours de l'agent dans une Leçon qui a déjà sa première Page de leçon : chacun démarre une **session neuve** et reçoit le **préambule de relais**, au lieu de reprendre la conversation précédente. Il allège le Coût d'un tour ; la première Séance, elle, reprend toujours sa session.
_Avoid_: reprise (c'est justement ce que le relais évite)

**Session neuve**:
Appel à l'agent qui ne reprend pas la conversation des tours précédents : l'agent n'en garde aucun souvenir et repart des fichiers de la Leçon (mission, traces d'apprentissage, notes, pages) et du préambule de relais.

**Préambule de relais**:
Texte que l'appli ajoute en tête de chaque tour en session neuve, invisible pour l'Élève : ce que l'appli sait de la Leçon (pages déjà créées, Objectifs atteints ou non, scores récents et Maîtrise, résultats du dernier quiz avec la demande d'un court encart sur ce qui a été raté, page annoncée pour la suite, question en attente). Les résultats du dernier quiz n'y figurent pas quand la consigne du Rebond les porte déjà.
