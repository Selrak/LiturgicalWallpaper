# Fond liturgique — tests

Ce document dit ce que les tests couvrent, ce qu’ils coûtent et quand les lancer. Le mettre à jour dans le même changement que le code ou les tests. Les résultats datés restent dans [JOURNAL.md](JOURNAL.md).

## Les trois étages

| Étage | Ce qu’il vérifie | Coût mesuré le 1er janvier 2027 |
| --- | --- | --- |
| Tests rapides | Règles, calculs, calendrier, parcours d’interface simulés | Compris dans la compilation, environ 1 min par APK. Les 219 tests JavaScript seuls : moins d’une seconde |
| Émulateur | Effets réels d’Android avec l’APK signé | 7 min 30 pour l’APK publié, environ 40 s pour les mises à jour |
| S25 | Ce que l’émulateur ne reproduit pas : One UI, veille prolongée, gestes, rendu physique, Play Protect | Quelques minutes de Charles, limitées aux nouveautés |

**Répartition retenue par Charles, à maintenir sur le long terme.** Les règles et cas particuliers vont dans les tests rapides. L’émulateur garde peu de tests, chacun traversant toute la chaîne pour vérifier un effet réel d’Android. Le S25 est réservé à ce que l’émulateur ne reproduit pas : One UI, Repères One UI, SystemUI Samsung, LockStar, veille prolongée, gestes, rendu physique.

Chaque correction reçoit un test de non-régression proportionné. Compléter [emulator.test.mjs](android/test-tools/emulator.test.mjs) quand un effet Android change.

## Commandes

- `bash test-emulator.sh [APK]` : toute la suite émulateur. Sans argument, l’APK le plus récent de `out/`.
- `bash test-emulator.sh --zone NOM [APK]` : socle et zone modifiée. Zones : `socle` (seul), `essai`, `rotation`, `sauvegarde`, `widgets`, `mesure`. L’option se répète. Mesuré pour `mesure` : 1 min 30.
- `bash test-emulator.sh --upgrade ANCIEN.apk NOUVEAU.apk…` : mises à jour successives.
- `bash install-local.sh [--zone NOM]…` : compile, signe, teste sur émulateur, puis installe sur le téléphone. Sans zone, toute la suite. `--zone sauvegarde` rejoue aussi la mise à jour depuis l’APK présent sur le téléphone.
- Sur GitHub : workflow « Android prototype », case « Lancer toute la suite sur l’émulateur », ou `gh workflow run android.yml --ref BRANCHE -f emulator=true`. Le code doit être poussé. Trois machines en parallèle, dont une pour la mise à jour depuis la dernière version publique.
- [emulator-zones.test.cjs](android/emulator-zones.test.cjs) refuse un test émulateur qui n’appartient à aucune zone.

## Émulateur : contenu et durée

| Test | Durée | Concerné par un changement de |
| --- | --- | --- |
| Version affichée | 11 s | tout APK |
| Calendrier dans la WebView | moins de 1 s | calendrier, moteur |
| Image partagée, cadrée, conservée | 8 s | import, cadrage, stockage |
| Fond affiché à l’accueil et au verrouillage | 12 s | rendu, écriture des fonds |
| Retour au fond personnel | 14 s | fonds personnels |
| Essai puis arrêt | 20 s | essai, rendu |
| Fin d’essai, application à l’accueil | 70 s | essai, planification |
| Fin d’essai, application fermée par Android | 75 s | essai, planification |
| Tâche du jour en arrière-plan | 8 s | planification |
| Notification du jour | 3 s | notification |
| Rotation d’album à l’heure prévue | 72 s | rotation, planification |
| Sauvegarde, effacement, restauration | 38 s | sauvegarde, stockage, format des données |
| Widgets de l’accueil | 60 à 110 s | widgets, calendrier, planification |
| Déblocage guidé du service de mesure | 40 s | mesure, accessibilité, origine d’installation |
| Capture de repères propre à chaque écran, gardée dès son choix, rétablie par Annuler | 18 s | repères, mesure |
| Aucun plantage | moins de 1 s | tout APK |
| Mises à jour successives (suite séparée) | 38 s | format des données, éditions, signature |

Six tests prennent plus de 80 % du temps : les deux fins d’essai, la rotation, les widgets, le déblocage et la sauvegarde. Plusieurs attendent une vraie minute, parce que l’attente est l’effet vérifié.

Ce que l’émulateur a déjà trouvé : la perte des albums à la restauration (V1.5.0) et le retour d’essai retardé quand Android a fermé l’application. Les tests rapides passaient dans les deux cas.

**Limites.** Un succès sur émulateur n’est pas une validation physique. Un Mac fermé fige l’émulateur et fausse le passage. La pose des widgets passe par le lanceur d’Android : c’est le test le plus fragile. Il échouait au hasard quand la barre du catalogue couvrait le bouton ; corrigé, il réussit trois fois sur trois, dont une juste après le démarrage.

## Règle en vigueur

Adoptée par Charles le 1er janvier 2027. Plus le public est large, plus la vérification est complète.

| Évènement | Qui est exposé | Tests | Attente |
| --- | --- | --- | --- |
| Commit de code | Personne | Tous les tests JavaScript, et les tests Java, Python ou Romcal de la zone modifiée. Pas d’émulateur | Quelques secondes |
| Commit de documentation | Personne | Aucun | Aucune |
| Push sur `main` | Personne : aucun APK n’est distribué | Rien de plus. Suite complète sur GitHub à la demande, par exemple après un gros changement | Aucune |
| Installation sur le S25 de Charles | Charles et ses vrais albums | Compilation complète, socle, tests de la zone modifiée. Si le stockage, la sauvegarde ou le format des données change : toujours y ajouter sauvegarde et mise à jour depuis la version installée | 1 à 4 min après la compilation |
| Release publique | Tous les utilisateurs | Toute la suite sur l’APK du brouillon lui-même, mise à jour depuis la dernière version publique, puis essai des nouveautés sur le S25 | Une dizaine de minutes sur GitHub, Mac libre |

Dans tous les cas :

- En cas de doute sur la zone modifiée, lancer toute la suite.
- Après un échec, chercher la cause et rejouer ce test seul. Ne pas relancer toute la suite pour une correction qui ne touche que le test.
- L’édition classique est compilée et vérifiée seulement. Suite complète si on décide de la publier.

C’est la stratégie D, rattachée aux évènements.

**Mac ou GitHub.** Critère fixé par Charles : GitHub devient le choix par défaut s’il donne son résultat plus vite que le Mac, compilation et démarrage compris. Mesuré, il ne l’est pas. Le Mac reste donc le choix par défaut. GitHub sert pour les releases, où le brouillon n’est créé que si la suite réussit sur l’APK signé, et à la demande, par exemple pour fermer le Mac. Le soir après 22 h 30, proposer GitHub plutôt que le Mac, même pour une zone : Charles peut alors fermer le Mac. Aucun lancement automatique à chaque push.

## Stratégies comparées

D est retenue, avec F pour les releases et à la demande.

| Stratégie | Temps d’attente | Avantages | Inconvénients |
| --- | --- | --- | --- |
| **A. Tout, à chaque APK.** Règle précédente | 7 min 30, et 15 min avec la classique | Aucun tri à faire, aucun oubli possible | Long pour un petit changement. Plus de tests fragiles rejoués pour rien |
| **B. Ciblée.** Seulement les tests de la zone modifiée, d’après le tableau ci-dessus | 30 s à 3 min | Rapide et proportionnée | Un effet de bord dans une autre zone peut passer. Le tableau doit rester juste |
| **C. Socle, puis tout avant publication.** Le socle regroupe les huit tests courts : version, calendrier, partage, fonds, fond personnel, tâche du jour, notification, plantage | Environ 1 min, puis 8 min par publication | Simple et prévisible | Un défaut d’une fonction longue se découvre tard, juste avant de publier |
| **D. Socle et zone modifiée, puis tout avant publication.** Combine B et C | 1 à 4 min, puis 8 min par publication | Rapide au quotidien, filet complet avant le public | Deux niveaux à connaître. Demande un petit ajout au script pour choisir les tests |
| **E. Suite complète automatique**, chaque nuit ou après une série de changements | Aucun | Ne fait attendre personne | Le Mac doit rester ouvert et branché. Le défaut est connu le lendemain |
| **F. Émulateur sur GitHub** | Aucun sur le Mac | Mac libre et même fermé, environnement neuf, tests répartis sur plusieurs machines en parallèle | Un peu plus lent que le Mac (voir ci-dessous). Workflow de plus à maintenir |

### Mesures de F, 1er janvier 2027

Temps du lancement au résultat, compilation comprise, sur les machines gratuites de GitHub :

| Organisation | Durée |
| --- | --- |
| Suite complète sur une machine | 12 min 51 à 15 min 13 |
| Suite répartie sur deux machines | 9 min 30 à 10 min 45 |
| Sur le Mac, pour comparer | environ 9 min |

- Chaque machine passe environ 1 min à installer l’émulateur. Les tests y sont plus lents que sur le Mac, car l’affichage est calculé sans carte graphique. `LW_PATIENCE` allonge les délais d’attente sans changer ce qui est vérifié.
- **Stabilité.** Les premiers passages ont échoué sur des gestes envoyés une seule fois, qu’Android ignorait : appui long, fermeture de l’application, choix d’un fichier. Les tests les répètent jusqu’à leur effet. Ensuite, trois passages répartis sur trois ont réussi.
- **À surveiller.** Lors du tout premier essai, Android a fermé l’application, sans réponse depuis 5 secondes à l’ouverture des réglages d’accessibilité. Cause non établie, non revu depuis.
- Les journaux d’un dépôt public sont publics. Les tests n’utilisent que des images fabriquées.

**Accélérations possibles, non mesurées.** Fusionner les deux fins d’essai en gardant celle où Android a fermé l’application : environ 70 s de moins. Répartir la suite sur deux émulateurs : peut-être deux fois moins de temps, avec une charge plus forte pour le Mac.

## Couverture détaillée

Le découpage en petits modèles purs est volontaire : la logique fragile doit être vérifiable hors téléphone, avec tests de non-régression rapides en Node, Jest et JVM. Les tests ci-dessous ont été lus pour établir ce document. Certains tests DOM exécutent les vrais handlers de `app.js` dans un environnement VM, avec DOM et Native simulés : ils testent l'orchestration réelle de l'interface, pas Android.

| Tests | Contrat couvert |
| --- | --- |
| [apply.test.mjs](apply.test.mjs), [paris-local-corrections.test.ts](paris-local-corrections.test.ts) | Transformations contrôlées, refus des entrées inattendues, calendrier réel corrigé de France/Paris, dates, rangs, transferts/omissions, isolation du propre de Paris. Les tests Jest amont tournent également sur la révision patchée. |
| [vespers.test.mjs](romcal-extensions/vespers.test.mjs), [build-engine.mjs](android/build-engine.mjs) | Concordance des groupes canoniques, concurrence et heures, cas particuliers, non-mutation ; vérifications du bundle réellement embarqué (provenance, occurrences, reports/empêchements, couleurs, contexte et marqueurs), comparaison historique du calendrier. |
| [model.test.cjs](android/model.test.cjs) | Migration, héritage, usage et individualité des écrans, préséance/sélection, préférences, décoration, plan réel et notification, calcul de cadrage, PIP et empreintes d'intitulé ; routage de gestes et alias/configuration notification via code et stubs. |
| [album.test.cjs](android/album.test.cjs) | Échéances réelle/liturgique/horaire, rattrapage unique, interruption/reprise et héritage, simulation non destructive, permutation figée, suppression/masque, album en erreur et plan d'intitulé. |
| [linked.test.cjs](android/linked.test.cjs) | Migration et liaison/déliaison, union sans perte, conservation des pids, cadrages séparés et rotation commune. |
| [calendar.test.cjs](android/calendar.test.cjs) | Jour local et marqueurs, consultation/annulation sans commit ni effet, validation et refus lorsque la sauvegarde échoue, antiennes Ô en italique sans changement du moteur. |
| [guide.test.cjs](android/guide.test.cjs) | Géométrie normalisée, bornes, poignées, identité et historique, zoom de vue, annulation et disposition des outils ; isolation des éditions, lecture ponctuelle et réglage des cellules de la grille. |
| [framing.test.cjs](android/framing.test.cjs), [FramingEdgesTest.java](android/FramingEdgesTest.java) | Migration v4 exhaustive, géométrie, poignées, bornes, ratio, hystérésis, ancres, zoom, frontières significatives et rejet des diagonales/transparence. La JVM vérifie les quatre frontières colorées de la [mire PNG](android/test-tools/framing_adb.py) utilisée sur téléphone, après sous-échantillonnage. |
| [test_framing_adb.py](android/test-tools/test_framing_adb.py) | Le comparateur confronte deux ZIP synthétiques avant et après migration par le modèle JS. Il contrôle les valeurs explicites des deux écrans, les réglages et les empreintes des fichiers. Les prises de vue ADB restent manuelles. |
| [storage.test.cjs](android/storage.test.cjs) | Choix unitaire, groupé, remplacement, import personnel, refus/échec de sauvegarde et retry : handlers JS avec pont simulé, conservation de brouillon et cadrages, remappage et confirmation du gain. |
| [StoragePolicyTest.java](android/StoragePolicyTest.java), [BackupFormatTest.java](android/BackupFormatTest.java) | Échantillonnage des vignettes de recherche inversée (portrait, paysage, seuils et limites invalides), calcul de résolution et seuil de gain, protection de toutes les références, liste d'entrées ZIP et de clés autorisées. |
| [WallpaperRulePolicyTest.java](android/WallpaperRulePolicyTest.java) | Validité structurelle et bornes du descripteur d'effet, PIP et suffixe d'intitulé autorisés sur le verrouillage ; ne teste pas le Canvas Android ni la validation de contenu dans WallpaperStore. |
| [AutomationTimingTest.java](android/AutomationTimingTest.java), [NotificationPolicyTest.java](android/NotificationPolicyTest.java) | Calcul des marges et échéances, logique de republication/rappel et correspondances de palette/alias. |
| [upgrade.test.mjs](android/test-tools/upgrade.test.mjs) | Installations successives d’APK signés sur émulateur : albums, cadrages, repères, préférences, notification et octets des images inchangés, service d’accessibilité absent de la seule édition classique. |
| [emulator.test.mjs](android/test-tools/emulator.test.mjs) | APK réel sur émulateur Android 17 AOSP : version affichée, calendrier dans la WebView, import partagé et album lié, pixels affichés à l’accueil et au verrouillage, retour aux fonds personnels, essai et arrêt, fin d’essai application à l’accueil, puis par JobScheduler processus fermé, tâche du jour, publication de la notification, rotation horaire à l’échéance sur les deux écrans, export puis restauration après effacement des données par le sélecteur d’Android, widgets disque et bandeau posés depuis le lanceur et mis à jour au changement de date, refus du service d’accessibilité après une installation marquée comme téléchargée, puis déblocage guidé jusqu’à l’activation, captures de repères choisies par le sélecteur d’Android, distinctes par écran et conservées après abandon et redémarrage, rétablies par Annuler, absence de plantage. L’horloge de l’émulateur est fixée à 10 h 20 et rétablie à la fin. Ne couvre ni One UI, ni les widgets de verrouillage Samsung, ni la mesure des repères, ni la veille prolongée, ni les gestes. |

[test-emulator.sh](test-emulator.sh) lance ces deux suites (`--upgrade` pour la première), qui partagent [emulator-app.mjs](android/test-tools/emulator-app.mjs), hors de `build-android.sh` ; le workflow Android les lance avant une release et à la demande ; [install-local.sh](install-local.sh) exige la seconde entre signature et installation. Elles pilotent l’interface par le protocole d’inspection de la WebView (APK débogable) et contrôlent les effets côté Android. Elles refusent tout appareil qui n’est pas un émulateur. Les références personnelles sont fournies avant l’accès aux fichiers, pour un point de départ indépendant du fond déjà présent. Une écriture de fond peut changer la palette système et recréer l’activité : le test se reconnecte à la nouvelle WebView.

`build-android.sh` rassemble contrôles de syntaxe, tests Node, Python 3 (bibliothèque standard) et JVM, build Romcal (transformateur + Jest), tests du bundle, compilation Android et lint. Le même pipeline est utilisé localement et à distance ; la signature stable est une étape contrôlée distincte. La branche `main` n'entraîne pas automatiquement une compilation Android ; `compil_auto` est la branche de déploiement de la compilation à la demande (voir README).

Référence factuelle de la V1.1.1 : [run CI 52242402550](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/52242402550) : 114 tests JS, 9 tests transformateur, 63 tests Romcal, tests JVM, assemble/lint et vérification du certificat réussis (voir journal). **Cette référence est historique, pas une nouvelle exécution des tests pour la rédaction du présent document.** Les tests purs ne couvrent pas les permissions/effets réels de WallpaperManager, la transaction native d'import/restauration sur stockage Android, les pixels de Canvas ou de SystemUI, les jobs en veille ni les gestes sur matériel. Le retour physique V1.1.1 est positif mais informel ; les recettes restent suivies dans la roadmap.
