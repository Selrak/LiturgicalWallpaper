# Fond liturgique — architecture et choix techniques

Ce document décrit l'architecture **effectivement implémentée** de Fond liturgique et les invariants à conserver lorsqu'on la fait évoluer. État de référence : développement V1.4.6 (versionCode 66). Il n'est ni un catalogue d'API ni un historique des versions.

- [SPEC.MD](SPEC.MD) : comportement attendu, règles liturgiques et fonctionnalités actuelles.
- [ROADMAP.md](ROADMAP.md) : décisions non réalisées, questions et recettes ouvertes.
- [JOURNAL.md](JOURNAL.md) : raisons historiques, investigations Android/Samsung, résultats datés et pistes abandonnées.
- [README.md](README.md) et [AGENTS.md](AGENTS.md) : procédures de développement, de livraison et de maintenance.

Les choix techniques ci-dessous explicitent notamment ce qui est couplé entre plusieurs composants. Les tests cités sont ceux du dépôt ; une propriété vérifiée en test pur n'implique pas que le rendu ou la planification Android aient été vérifiés physiquement.

## 1. Vue d'ensemble et responsabilités

Application Android autonome (Java 17, minSdk 28, compileSdk/targetSdk 36), sans serveur propre, avec permission Internet pour les imports Web. L'interface est HTML/CSS/JavaScript dans une WebView locale ; le calendrier, le modèle et la résolution du fond sont réutilisés dans une seconde WebView, sans interface, pour les tâches de fond. Android gère les fichiers, permissions, sauvegardes, tâches programmées, fonds et présentations système.

```mermaid
flowchart TD
    R["Romcal figé + corrections locales"] --> E["engine.js embarqué : calendrier, précédence, vêpres"]
    E --> M["Modèle JS commun : sélection, héritage, rotation, présentation"]
    S["Bibliothèque et rotation persistées"] --> M
    M --> UI["app.js : interface et simulation"]
    M --> BG["automation.js : calcul en arrière-plan"]
    UI --> A["AppActivity / pont Native"]
    BG --> J["AutomationJob / pont Native restreint"]
    A --> W["WallpaperStore"]
    J --> W
    A --> N["LiturgicalNotification / LiturgicalWidget"]
    J --> N
    W --> OS["API Android : accueil et verrouillage"]
    N --> OS2["Notification, lanceur et widgets"]
    A --> F["ImageStorage / Backup"]
    F --> S
    T["AutomationSchedule / JobScheduler"] --> J
```

**Principe : une seule logique de résolution.** Ne pas porter en Java la logique du calendrier ou des albums pour les jobs de fond. Le modèle produit un plan ; le code natif vérifie la faisabilité et exécute les effets réels, avec des contrôles de conservation des données. Les modes réel, date simulée et sélection directe ne sont pas trois moteurs liturgiques différents.

**Version affichée.** L’en-tête et Préférences → À propos partagent la valeur de `Native.appVersion()`, qui lit le `versionName` du paquet installé. [version.test.cjs](android/version.test.cjs) vérifie les deux libellés, y compris au changement de mode développeur. Le build local et la CI utilisent [apk-name.sh](android/apk-name.sh) pour nommer le fichier d’après le manifeste compilé via aapt.

**Frontière WebView / Android.** Les deux WebViews locales interceptent l'origine locale `https://liturgical.local`, refusent les navigations externes, bloquent les chargements réseau et ne permettent pas les accès directs aux fichiers/contenus. Le pont `Native` de l'activité expose une API ciblée (lecture, commits JSON, import, cadrage, effet système, etc.) ; il est distinct du pont du job (`input`, `complete`, `failure`). Les opérations longues passent par un worker natif et restituent des callbacks JS ; les écritures synchrones retournent un résultat que l'interface doit respecter. Ne pas introduire de contenu Web tiers dans cette origine ou exposer un pont de manipulation arbitraire des fichiers.

**Frontière réseau et import.** `WebImportActivity` est une activité privée dans le processus `:browser` avec son propre répertoire WebView, sans pont JavaScript natif ni accès général aux fichiers ou aux fournisseurs de contenu Android. Elle charge des adresses HTTPS. `WebSource` filtre les schémas et hôtes ; le téléchargement natif revalide chaque redirection et résout les adresses avant connexion. Ce contrôle du téléchargement ne constitue pas un pare-feu pour les sites ouverts. Les requêtes d’images indépendantes ne reprennent pas la session authentifiée du site. L’aperçu échantillonné est produit sur un worker. Une réponse positive rend un nom de cache aléatoire que l’activité vérifie, lit via la transaction de staging existante puis efface. L’annulation du navigateur abandonne le candidat et l’éditeur peut encore annuler avant validation.

**Retour au cadreur.** `webRequest` conserve le sélecteur d’origine pendant la navigation et la remise de la copie de staging. Les actualisations du retour au premier plan et de l’horloge laissent cet import se terminer. En cas de chevauchement avec une application de fonds, `webImage` tient le résultat jusqu’au premier passage disponible. La microtâche de reprise vérifie à nouveau la disponibilité, consomme demande et fichier une fois puis ouvre l’éditeur. L’annulation libère une éventuelle copie et l’absence de destination déclenche une erreur visible.

**Recherche intégrée par fichier.** LookupProvider.copy produit un JPEG temporaire sans métadonnées dans le cache privé. Depuis l’album, l’activité principale passe uniquement son nom aléatoire au processus du navigateur. Depuis l’aperçu Web, la source est le bitmap échantillonné. Le choix « Envoyer l’image à Google Lens » ou « Envoyer l’image à TinEye » autorise l’envoi de cette seule copie au service nommé. Les deux parcours appellent directement WebImportActivity.beginSearch. Le navigateur n’a plus à décoder une seconde vignette.

WebImportActivity attend le formulaire du service. WebSource.isUploadForm limite le préchargement aux pages d’entrée HTTPS exactes et le contrôle est répété dans le document principal. La sonde visual-search.js, exécutée sans image, tente l’ouverture du volet Lens et attend la présence du champ fichier pendant environ dix secondes. Sur Lens, si la page affiche le bouton avant que les gestionnaires soient prêts, la sonde peut relancer l’ouverture aux tours 4, 10 et 20. La sonde cible le premier bouton visible et suspend les clics pendant qu’un dialogue est visible. Elle continue à guetter le champ fichier. Les éléments masqués ne bloquent pas l’ouverture de Lens. La navigation et l’identité de la copie sont revérifiées à chaque retour asynchrone. Une seule tentative peut réserver cette copie. L’encodage Base64 est effectué hors du fil principal et le fichier temporaire retiré avant la remise à la page. Le formulaire reçoit un seul File JPEG au nom neutre via DataTransfer, suivi des événements input et change. Le statut d’envoi signifie que le formulaire a reçu les événements. Seul l’affichage des résultats établit la réponse du service. Le processus externe reste privé, sans pont JavaScript natif, accès aux originaux ni ouverture générale d’un sélecteur. En cas d’indisponibilité du formulaire, le repli onShowFileChooser exige une confirmation supplémentaire et reste limité à la copie présélectionnée et au service prévu. Toute sortie du service annule le transfert en attente. Tests des pages autorisées sur JVM et de la remise de fichier dans android/web-import.test.cjs.


**Confirmations de l’interface locale.** `choose` dans `app.js` ouvre un `<dialog>` modal avec `showModal()`. Le navigateur isole les commandes en arrière-plan. Les textes passent par `textContent`, y compris les adresses. L’annulation reçoit le focus. `askAction` attend une réponse explicite avant toute écriture. `onSystemBack` renvoie immédiatement un booléen à Android et annule le dialogue au premier plan avant de traiter le cadreur, y compris pour un partage. Une image prête pendant une décision attend la fermeture du dialogue. Les tests de `android/dialog.test.cjs` couvrent Retour, annulation et validation.

Les actions des fonds personnels, de la restauration et de son annulation, du stockage et de la programmation des tests attendent aussi `askAction`. La réponse d’Android à la demande de calcul `plan` laisse les commandes de stockage verrouillées. `onStoragePlan` termine l’opération en envoyant exactement une décision à Android : `optimize` sur validation explicite, `cancel` sur refus, Retour ou plan vide. Le traitement natif élimine les fichiers préparés. Le résultat des mesures ou le signalement d’une erreur déverrouille l’interface. Les tests isolent les appels natifs pour vérifier les deux issues sans modifier la bibliothèque.

**Partage et recherche.** L’activité relais a une affinité vide afin de laisser l’instance au premier plan recevoir le partage par onNewIntent. Le dialogue HTML modal est au-dessus des panneaux locaux. web-import.js attend la fin des opérations concurrentes de staging et de stockage, sans attendre la fermeture d’un panneau. Une image partagée décodée et disponible peut remplacer un brouillon seulement après confirmation. Le refus écarte uniquement le nouvel identifiant temporaire. Le cadreur de partage est prioritaire au retour système devant les panneaux recouverts. Pour le choix « Les deux » d’une destination vierge, le brouillon mémorise les deux cadrages avant toute écriture. À la validation, saveEditorPhoto vérifie la destination, crée l’album lié puis applique le cadrage alternatif au nouvel identifiant dans la même transaction. Le choix explicite d’un seul écran écrit directement sur cet écran. La case de provenance est traitée avant l’ouverture de l’éditeur. Le navigateur conserve la requête indépendamment de la navigation. WebSource.reverse encode le lien du fichier comme un seul paramètre HTTPS après confirmation (test JVM WebSourceTest). `ShareActivity` reçoit ACTION_SEND, construit une nouvelle intention bornée (lien HTTPS ou flux content avec droit de lecture) et laisse choisir la destination dans `web-import.js`. Les sources optionnelles sont attachées aux entrées, jamais aux octets dédupliqués. Au plus huit liens typés (page, recherche, image) par image. Liaison et déliaison propagent les références. Le format ZIP conserve le JSON v4. `LookupProvider` privé sert une copie JPEG échantillonnée uniquement sur délégation de lecture, limitée dans le temps. Les deux processus utilisent LookupProvider.sendCopy avec une image décodée en mémoire. Après confirmation, un intent SEND explicite vise le récepteur JPEG de Lens s’il est disponible et exporté. L’autre action ouvre le sélecteur système. L’aperçu d’import Web reste disponible au retour. La WebView externe ne reçoit aucun identifiant de bibliothèque.

**Originaux.** `OriginalTrash` associe temporairement les URI du sélecteur aux identifiants du brouillon. Une entrée MediaStore image locale et active doit correspondre en taille et SHA-256 aux octets privés avant promotion. Après commit, la boîte propose de conserver ou de vérifier à nouveau les octets puis lancer la demande Android de corbeille. La réussite de l’import reste indépendante de cette demande. Aucun chemin arbitraire de suppression fourni par JavaScript.

### Carte des sources

Les chemins suivants constituent les points d'entrée à consulter avant de modifier un domaine.

| Domaine | Sources et responsabilité |
| --- | --- |
| Moteur liturgique | [romcal-revision.txt](romcal-revision.txt), [apply.mjs](apply.mjs), [audit.json](audit.json), [romcal-extensions](romcal-extensions) : révision amont, transformations et règles ajoutées. [engine-entry.mjs](android/engine-entry.mjs), [build-engine.mjs](android/build-engine.mjs) : adaptateur, bundle et vérification. |
| Modèle métier partagé | [model.js](android/app/src/main/assets/model.js) (`LibraryModel`), [calendar-model.js](android/app/src/main/assets/calendar-model.js) : fonctions de résolution et de présentation, dates locales ; pas d'API Android ni de DOM dans ces modèles. |
| Interface | [assets](android/app/src/main/assets), notamment [app.js](android/app/src/main/assets/app.js) : DOM, éditeurs, brouillons, événements, coordination des effets, appels natifs. |
| Repères | [guide-model.js](android/app/src/main/assets/guide-model.js) : rectangles, coordonnées, manipulations, historique et positions des outils de repères. |
| Point d'entrée natif | [AppActivity.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/AppActivity.java) : WebView, bridge, sélecteurs Android, callbacks et cycle de vie. |
| Exécution en fond | [automation.js](android/app/src/main/assets/automation.js), [AutomationJob.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/AutomationJob.java), [AutomationSchedule.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/AutomationSchedule.java), [AutomationTiming.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/AutomationTiming.java). |
| Fonds | [WallpaperStore.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/WallpaperStore.java) : conservation des fonds personnels, réconciliation des identifiants système, validation du plan, rendu Canvas ; [WallpaperRulePolicy.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/WallpaperRulePolicy.java) : règles de validité de l'empreinte d'effet. |
| Images et export | [ImageStorage.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/ImageStorage.java), [StoragePolicy.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/StoragePolicy.java), [Backup.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/Backup.java), [BackupFormat.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/BackupFormat.java). |
| Présentation Android | [LiturgicalNotification.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/LiturgicalNotification.java), [NotificationPolicy.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/NotificationPolicy.java), [LauncherIcon.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/LauncherIcon.java), [LiturgicalWidget.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/LiturgicalWidget.java), [WidgetSettingsActivity.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/WidgetSettingsActivity.java), [LiturgicalText.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/LiturgicalText.java). |
| Ressources, intégration et livraison | [AndroidManifest.xml](android/app/src/main/AndroidManifest.xml), [res](android/app/src/main/res), [build.gradle](android/app/build.gradle), [generate-launcher-icons.py](android/generate-launcher-icons.py), [build-android.sh](build-android.sh), [install-local.sh](install-local.sh), [workflow Android](.github/workflows/android.yml). |

## 2. Moteur, calendrier et décision commune

### Provenance et précédence

Romcal est épinglé à une révision exacte. `build.sh` prépare cette source et vérifie l'identité des fichiers auxquels `apply.mjs` applique les corrections ; une source inattendue est refusée au lieu d'être patchée approximativement. Les corrections restent isolées de l'amont et traçables aux sources citées dans `audit.json` et [romcal-extensions/README.md](romcal-extensions/README.md). Le bundle généré `engine.js` s'exécute hors ligne. Une montée de version est un changement de dépendance et de comportement à auditer, pas un simple remplacement de fichier.

`engine-entry.mjs` expose le catalogue (`definitions`), le jour civil (`day`), la résolution à une heure donnée (`at`), les célébrations empêchées/reports détectables (`impeded`), les occurrences à venir (`upcoming`), les temps et périodes. Les résultats annuels sont indexés et mis en cache (quatre années) ; la recherche d'occurrences futures est bornée et peut être annulée. Les données d'origine du moteur ne doivent pas être mutées pour les besoins de présentation.

[vespers.mjs](romcal-extensions/vespers.mjs) est l'adaptateur de concurrence des premières vêpres : distinction jour civil/jour liturgique effectif, phase et clé de contexte, groupes de précédence et préférences. La phase du Jeudi saint est traitée explicitement. La préséance ne se déduit ni de la couleur ni de la lettre de rang graphique. Une date sans occurrence ou une férie non exposée par Romcal n'est pas automatiquement la preuve d'une célébration empêchée : ne pas inventer d'entrée ou de transfert pour compléter artificiellement une liste.

### Sélection, héritage et présentation

`LibraryModel` transforme le jour résolu en choix admissibles, avec l'identité stable de célébration/temps/période. `contextKeys`, `fallbackSlots`, `realPlan`, `plan` et `notificationDetails` centralisent les règles plutôt que de les disperser dans les boutons ou dans Java. L'héritage tient compte de la nature temporelle/sanctorale, des préférences de subdivisions et des empêchements. Le fond hérité appartient au **slot source**, pas à la célébration qui le montre. Désactiver l'usage des fonds liturgiques d'un écran ne change pas la célébration commune.

Le contexte réel mémorise son choix admissible par clé de contexte (jour/phase), indépendamment des choix simulés. Le calendrier de navigation est un brouillon jusqu'à validation ; le consulter, le fermer ou l'annuler ne sélectionne pas une nouvelle célébration réelle. `CalendarModel` manipule les dates locales et construit les marqueurs à partir du même moteur et des mêmes préférences.

`decoration` / `colorFor` codent la représentation (palette, lettre, rang affiché, commémoration, Triduum, défunts, option or) ; ces exceptions d'affichage ne réécrivent pas les données canoniques ni le moteur de vêpres. `notificationDetails` fournit la présentation à la notification, aux widgets et au titre du verrouillage. La notification et les widgets suivent Aujourd’hui. Lors d’un essai, le titre incrusté suit la sélection. Aucun de ces textes ne se déduit de l’image héritée.

## 3. Données persistées et identités

La clé JSON `photos` désigne la liste des images d’un album. Elle est commune au modèle JavaScript, au lecteur Android, aux sauvegardes et aux scripts de revue.

Le JSON de la bibliothèque constitue un format de données durable, pas un simple état DOM. Toute évolution de structure doit vérifier les anciennes versions, l'export/restauration et l'utilisateur qui met à jour sans réinstaller.

| Stockage privé | Contenu / propriétaire |
| --- | --- |
| SharedPreferences `library/v2` (repli lecture `v1`) | Bibliothèque JSON, schéma `version:4` : `associations` et `ui`. Migration additive exhaustive du cadrage par `FramingData.migrateStored` au premier chargement et au calcul de fond ; `LibraryModel.migrate` traite les formes antérieures et valide v4 sans supprimer d’entrée invalide. Préférences liturgiques, usage par écran et choix réel/simulé dans `ui`. Le nom de la clé native n'est pas la version JSON. |
| `rotation/real` et `rotation/due` | État de rotation par association réelle et prochaine échéance horaire (instant en ms ; 0 si absente). Contrat distinct de la navigation et du brouillon d'édition. |
| `filesDir/images/<UUID>` | Copies privées des images liturgiques et personnelles ; UUID en minuscules. Une même image peut être référencée de plusieurs endroits ; ne pas assimiler un identifiant de fichier à un identifiant d'entrée d'album. |
| `filesDir/pending-images` | Imports en attente dans une session de travail ; distincts des images définitives. Les brouillons ne sont pas des associations sauvegardées. |
| `image_storage` et `app` | Métadonnées de hachage pour les copies optimisées ; préférences locales (optimisation, mode développeur, etc.). |
| `wallpaper/state` | État local de protection/attribution des fonds personnels : références, identifiants système, sécurité, règle appliquée, opération interrompue. |
| `framing_guides/v1` et `tool_positions_v2`, `guide-reference-home.jpg` / `guide-reference-lock.jpg` | Repères, disposition des outils, préférence `magnet_enabled` et captures de référence persistantes. Les captures n'ont pas d'association liturgique et ne constituent pas des images d'album. |
| `liturgical_notification`, `launcher_icon`, `widget` | Choix de notification, publication/présentation et alias du lanceur ; réglages liés aux instances de widgets. |
| `automation` | Informations locales de taille d'écran et journal de planification ; pas la source de vérité liturgique. |

### Albums, cadrages et rotation

Une clé d'association est `<screen>|<slot>` ; `screen` vaut `home`, `lock` ou `both` (album lié) ; les slots sont `day:<id>`, `period:<id>` et `season:<id>`. Un album indépendant contient des entrées `{pid,id,x,y,z,crop,fillColor,skip?}` et des réglages `mode,order,hours`, éventuellement `fixed`. Dans un album lié, une entrée partage `pid`, `id` et le masque, mais conserve les géométries `lock:{x,y,z,crop,fillColor}` et `home:{x,y,z,crop,fillColor}`. `album` et `withAlbum` présentent et éditent une vue par écran sans écraser l'autre cadrage.

- `pid` identifie l’image en tant qu'entrée d'un album, `id` le fichier ; rotation, sélection fixe, ordre et édition sont liés au `pid`. Dédupliquer les fichiers ne doit donc pas dédupliquer les entrées d'album.
- Les nouveaux albums sont liés initialement lorsque ni l'un ni l'autre écran ne possédait d'album propre au slot ; les albums indépendants et les opérations de liaison/déliaison restent possibles. La migration des anciennes associations mono-image/`both` et des anciens albums identiques conserve les cadrages des deux écrans ; la liaison automatique des deux anciens albums identiques reprend les réglages et la rotation de verrouillage.
- L'état de rotation utilise notamment `cur` (pid), `idx`, `mark` (échéance déjà traitée) et `perm` (permutation persistée). `rotate` ne travaille que sur les albums réellement utilisés ; déduplique le traitement d'un album commun ; l'héritage ne crée pas de deuxième curseur.
- Les marques sont `d:<jour effectif>` en quotidien, `o:<jour effectif>` pour une occurrence de slot de jour ou `o:<année liturgique>` pour un slot de temps/période, `hN:<jour civil>#<tranche>` pour N heures (alignées sur minuit local, N parmi 1, 2, 3, 4, 6, 8, 12). Le mode par défaut est fixe pour un slot de jour, quotidien pour un slot de temps/période. Le premier passage et un changement de famille/intervalle ne consomment pas d’image ; plusieurs échéances manquées rattrapent un seul pas. L'aléatoire répète sa permutation, au lieu de reconstruire un ordre à chaque affichage.
- Seul le mode fixe consulte le choix `fixed`. En rotation, `currentPhoto` lit la séquence filtrée même avec une seule entrée active. `rotates` décide uniquement de l’avancement et de la planification. Avec zéro entrée active, un album tournant entièrement masqué est en erreur, non un album acceptable à appliquer. L'aperçu peut signaler cet album hérité alors que le plan effectif le saute. Ne pas confondre aperçu, association sauvegardée et image effectivement appliquée.

`app.js` orchestre ces fonctions ; les opérations de brouillon doivent rester sans mutation des données validées. La simulation lit la position réelle sans l'avancer. Les tests de migration, de liaison et de rotation portent sur ces contrats, notamment quand les cadrages ou la composition changent.

## 4. Cadrage, rendu et repères

La géométrie du fond est un contrat commun JS/Java, indépendant de la résolution du fichier. Pour une image de dimensions `w,h` et une surface de dimensions `W,H` :

```text
s = max(W/w, H/h) * z
centre = (W*(0.5+x), H*(0.5+y))
rectangle image = centre ± (w*s/2, h*s/2)
```

`z=1` est le remplissage ; un zoom inférieur permet de montrer toute l'image. Le Canvas est rempli avec `fillColor` opaque (noir par défaut), puis l’image est dessinée dans un clip défini par la projection du rectangle `crop` normalisé sur la source orientée. Rectangle entier : aucun clip supplémentaire ; l’ancienne formule et l’ancienne empreinte sont préservées. Les pixels exclus ne sont pas supprimés du fichier. Le même calcul existe dans `app.js:paint` pour les aperçus et dans `WallpaperStore:setRendered` pour l'application au téléphone. La conservation de la géométrie normalisée permet de réduire la résolution de la copie sans changer la composition. Ne pas utiliser le facteur de zoom d'interface de l'éditeur de repères ou du mode rognage comme facteur de cadrage sauvegardé.

[framing-model.js](android/app/src/main/assets/framing-model.js) projette les rectangles, intersecte les côtés avec la vue, résout les poignées/ratio/centre/bords et les contraintes de zoom. Le contrôleur dans app.js garde l'intention brute hors aimantation, les verrous temporaires par axe, l'état de vue dédié et l'instantané du geste. Distance d'entrée/sortie 2/4 % du petit côté, limites strictes indépendantes ; priorité aux cibles retenues compatibles et aux géométries simples. Le Canvas d'éditeur ajoute grille/voile/poignées séparément des aperçus et du rendu Java. Annuler restaure l'instantané, un geste validé produit une seule entrée. Après aimantation, le solveur recalcule les alignements exacts sur chaque axe et émet un seul guide par position, y compris la médiane si les deux bords coïncident. Le rendu décale le trait des bords vers l’intérieur d’une demi-épaisseur pour éviter sa découpe par le Canvas. Cette compensation est uniquement graphique.

**Couleur des marges.** Le cadreur demande à la première utilisation de la pipette ou du contour la ressource privée locale `/image/<id>?pixels=1`. Le même décodeur Android oriente la copie et borne son grand côté à 2 048 px. La réponse PNG évite une nouvelle perte JPEG. Le Canvas de lecture est séparé du rendu, des repères et des marges. Son tampon RGBA est utilisé le temps du panneau. Une réponse tardive est ignorée après fermeture ou changement d’outil. Aucun accès réseau, capture d’écran ou droit nouveau.

[fill-model.js](android/app/src/main/assets/fill-model.js) projette le point sur la source à partir des dimensions CSS, des coordonnées de sortie et du rectangle de rognage. Les déplacements successifs sont relatifs. La vue d’ensemble ajuste la partie conservée à l’espace au-dessus des commandes. Pour le contour, le module intersecte les jointures avec la sortie, prélève des bandes intérieures étroites, pondère par longueur visible et opacité et réduit le poids des ruptures locales. Sur les pixels convertis de sRGB vers OKLab, un histogramme déterministe repère le groupe dominant. Le représentant est un pixel réel proche de la médiane pondérée de ce groupe. Si le groupe pèse moins de 60 % du total, jusqu’à deux autres groupes pesant chacun au moins 12 % peuvent fournir une alternative.

`fillSession` garde l’aperçu séparé du cadrage. L’application d’une couleur différente crée un nouvel objet de cadrage et passe par l’historique existant de l’écran actif. Le modèle et le rendu Android continuent d’utiliser `fillColor` opaque. Les tests de [fill.test.cjs](android/fill.test.cjs) couvrent les projections, la sélection, la conservation de la géométrie et les deux historiques liés.

**Ajustement et aperçu du remplissage.** La roue combine deux dégradés CSS natifs : teinte conique, rouge à droite et sens horaire, et blanc radial jusqu’à transparence. La distance normalisée au centre donne la saturation, nulle dans les 2 % centraux et bornée à 1. Le curseur HTML règle la valeur HSV sur 256 niveaux. `fill-model.js` utilise le maximum des trois octets pour la valeur et conserve les fractions de teinte et de saturation entre gestes. Arrondir seulement lors de l’encodage final du RVB et pour les libellés. Un geste sur le noir démarre à valeur maximale. La capture du pointeur maintient le geste hors de la roue. L’interruption du geste restaure le HSV de départ. Le bouton Avant utilise le point d’entrée de l’ajustement, distinct de la valeur initiale du brouillon.

L’inspection est un état visuel de la session : masquer les outils garde le même panneau et la même sélection en mémoire. Si la taille change pendant l’inspection, la projection de la pipette et la vue complète sont recalculées à la reprise à partir des coordonnées de la source. Ni l’inspection ni le passage par Outils ne créent d’objet dans l’historique. Retour consomme d’abord l’inspection. Le même contrat de persistance et de rendu s’applique aux deux écrans.

[FramingEdges.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/FramingEdges.java) calcule sur une copie décodée orientée (768 px côté long), hors thread UI : conversion sRGB linéarisé → OKLab, différences de bandes de deux pixels par côté, rejet des gradients tangentiels et des directions incohérentes, longueur continue d'au moins 18 %, suppression des doubles réponses proches, cinq candidats par axe au maximum. Seuil initial de contraste .045 OKLab, marge de deux pixels dans les segments. Les coordonnées retournées sont normalisées, bornées et filtrées selon le rognage visible ; pas de détection par événement tactile. Cache de huit révisions (id/taille/mtime) et jeton de requête empêchant le résultat d'une ancienne image d'être repris. Les contrôles d'exactitude et de performance réelles restent dans la roadmap.

[FramingData.java](android/app/src/main/java/fr/selrak/liturgicalwallpaper/FramingData.java) valide et complète tous les cadrages (association simple/liée, images masquées, références personnelles éditables), sous le verrou commun ; prévalidation des deux JSON avant commit, commits additifs indépendants et idempotents, aucune purge. Staging de sauvegarde : validation/migration avant remplacement. Les champs sont compatibles avec les anciennes archives, mais un APK ancien ignore les champs nouveaux et pourrait les perdre en réécrivant la bibliothèque : ne pas downgrader. Aucun changement de format ZIP, schéma v4 additif ; le rendu brut personnel ne passe pas par le clipping.


Les **repères** sont, eux, des zones écran normalisées (`x,y,w,h` dans [0,1]), indépendantes du fichier source et distinctes pour accueil/verrouillage ; ils aident à positionner le contenu en présence de l'horloge, des widgets ou icônes réels. `guide-model.js` traite la géométrie, l'historique et la vue de travail ; `AppActivity` stocke les profils et fichiers de référence. Une capture de référence est gardée entre les sessions, avec validation du rapport d'aspect (tolérance 3 %). Les overlays graphiques sont distincts de l'image finale ; l'application ne déduit pas automatiquement les positions One UI via un service d'accessibilité. Dans l’éditeur de cadrage, `drawEditorOverlay` efface le canevas transparent `guideOverlay`, dessine les zones visibles puis les lignes d’aimantation (médianes, bords, frontières internes). Pendant le rognage dédié, il affiche seulement les lignes d’aimantation. Après le dernier trait, un rafraîchissement retire les lignes et rétablit les zones. Le canevas de l’image reste indépendant de cette superposition.

Dans la barre inférieure de l’éditeur, les boutons à libellé partagent l’espacement interne et une hauteur minimale. Le navigateur calcule leur largeur et peut répartir le texte sur plusieurs lignes. La classe `iconBtn` est réservée aux commandes à pictogramme SVG carré. Le test [framing.test.cjs](android/framing.test.cjs) protège cette distinction.

L'intitulé liturgique de verrouillage appartient en revanche au **rendu final**. Le modèle enrichit le plan avec `withCaption`, puis le natif valide et dessine le texte ; il n'est pas ajouté aux fonds personnels ni à l'accueil. Depuis V1.1.1 la même voie s'applique également à l'image de substitution « ? » (PIP), avec restauration des coordonnées Canvas après son propre dessin. Éviter de créer un deuxième chemin de dessin d'intitulé pour le PIP.

## 5. Cycle d'importation et stockage

**Conserver une copie plutôt qu'un URI de Galerie** permet l'application différée, y compris si la source est supprimée, déplacée ou n'est plus accessible ; la contrepartie est le stockage supplémentaire. Les originaux ne sont ni modifiés ni supprimés. Une copie « optimisée » reste une image entière (pas seulement le crop affiché), afin de permettre les recadrages ultérieurs.

Cycle d'importation unitaire, y compris remplacement :

1. Le sélecteur Android remet le contenu à `AppActivity`/`ImageStorage`. L'image est copiée en staging ; l'éditeur peut l'afficher et ajuster son cadrage mais la bibliothèque persistée n'accepte pas encore cet identifiant.
2. À la validation du brouillon, l'interface appelle `Native.saveImport` avec la bibliothèque candidate et le choix de conservation de résolution. Pour un ajout groupé le même mécanisme sert de transaction de l'album. Un cadrage d'image **déjà définitive** passe par `Native.save` ; les fonds personnels ont leur chemin dédié `savePersonalImport`, conservant la copie intégrale.
3. `ImageStorage` calcule les besoins de résolution pour les références, promeut les fichiers et éventuellement les déduplique par hachage, remappe les `id` (et non les `pid` ou cadrages), puis commit le JSON. Ce n'est qu'après ce commit réussi que l'ancien staging et les références libérées peuvent être supprimés. Un échec conserve le brouillon et permet de réessayer ; les fichiers promus non référencés peuvent être nettoyés. L'interface doit attendre le résultat avant de libérer l'éditeur ou d'appliquer ce plan.
4. Si l'utilisateur annule, les images de staging non retenues sont abandonnées. Un `Native.save` générique refuse toute référence de staging, même si son aperçu fonctionne. La régression d'import corrigée en V1.1.1 illustre pourquoi l'éditeur ne peut pas employer indifféremment ces deux chemins.

La politique de résolution (`StoragePolicy.scale`) utilise `min(1, 2*z*max(W/w,H/h))`, avec le plus grand zoom requis par les références à cette image. Elle vise une marge ×2 par rapport au cadrage, sans agrandir artificiellement un fichier. JPEG qualité 94 ou PNG si transparence ; le gain minimal accepté est 10 %, avec limites de décodage/mémoire et repli sur la copie originale si nécessaire. Une optimisation existante présente le gain effectivement calculé avant confirmation et revalide ses candidats ; elle n'est pas une transaction atomique globale sur toute la bibliothèque.

La suppression est une opération de **références**, pas d'appartenance exclusive : `ImageStorage.refs` parcourt la bibliothèque persistée et l'état personnel ; les images partagées, héritées, masquées ou désactivées restent protégées. Ne supprimer un fichier qu'après vérification de l'absence de toute référence et commit réussi. Un JSON illisible interdit de déduire que des fichiers sont orphelins. L'écran de stockage mesure les fichiers par catégories, offre nettoyage/optimisation/déduplication ; ces opérations doivent utiliser le même modèle de références et non des compteurs ou heuristiques d'interface. Les aperçus/miniatures ont des chemins séparés (`/image/`, `/thumb/`), réponses sans cache persistant, miniatures bornées et cache JS limité à 32 images.

## 6. Application réelle, sécurité et idempotence

Le plan par écran est un objet `{record,rule}`. S'il existe un fond liturgique résolu, `record` contient les coordonnées et le fichier et `rule` sérialise `[slotSource,id,x,y,z]` pour le rectangle entier et le noir, sinon ajoute les quatre coordonnées de rognage et la couleur. Le natif vérifie la cohérence de ces valeurs avec le record avant le no-op. Le PIP comporte `{pip:true}` et la règle `pip:v1` ; le fond personnel correspond à `record:null` et `rule:"personal"`. Si nécessaire `withCaption` ajoute à la règle le suffixe `|caption:` suivi de la description d'intitulé. Il faut tenir ensemble le **contenu à rendre et l'empreinte d'effet** : une modification visible de titre ou de cadrage doit se refléter dans la règle, tandis que deux jours héritant du même rendu ne nécessitent pas deux écritures.

`WallpaperStore`, utilisé par l'activité et les tâches de fond sous le même verrou process-wide `WallpaperStore.LOCK` :

- rapproche les identifiants réels de WallpaperManager avec son état local avant d'agir ; préserve une modification personnelle externe, y compris lorsqu'une même règle liturgique reste applicable ;
- refuse une écriture dans une configuration risquée tant que les deux références personnelles ne sont pas sauvegardées et utilisables ; gère aussi le cas du fond initial partagé entre les deux écrans ;
- valide la règle et le record, notamment la cohérence sémantique du suffixe d'intitulé avec le record et l'interdiction de l'intitulé sur l'accueil ou un fond personnel ; recontrôle les identifiants système avant un effet ou une attribution sans écriture ;
- applique l'accueil avant le verrouillage (le système peut séparer un fond partagé), mémorise un marqueur `pending` avant chaque écriture et les nouveaux identifiants ensuite. Une interruption détectée interdit de poursuivre à l'aveugle. Deux écritures WallpaperManager ne forment pas une transaction atomique Android ;
- restaure un fond personnel capturé en tant que flux brut lorsqu'il est disponible, autrement selon la référence importée. Les limitations d'accès aux fonds d'origine sur Android récent sont traitées avec permission et parcours de référence manuelle, pas en supposant qu'une lecture réussira partout.

La règle n'est pas un hash du bitmap : les tests d'idempotence portent sur le descripteur du rendu (et pas sur toutes les modifications possibles des octets). Toute nouvelle caractéristique visuelle persistée doit être analysée en tenant compte de ce mécanisme et des validations natives.

## 7. Temps réel, simulation et planification Android

L’activité distingue le contexte consulté du plan des fonds réels. Seul le mode réel applique automatiquement la sélection courante. Pendant la consultation, le moteur résout le vrai jour indépendamment pour les échéances, la notification et les widgets. L’essai explicite utilise la chaîne de repli de la sélection, la rotation en lecture seule et un état temporaire qui active les deux écrans. Cet état ne passe jamais dans le JSON enregistré. L’intitulé incrusté prend la célébration essayée.

Le thème de la WebView et des barres Android suit le jour réel hors essai. Au clic, le moteur résout la couleur liturgique de la sélection et la transmet dans le plan temporaire (`trialColor`). Android mémorise cette couleur avec l’échéance, même pour un rendu identique sans écriture de fond. À la reprise, `refreshTrial` vérifie le temps restant avant de réutiliser cette couleur. L’interface recalcule le jour réel à la sortie. La fin de l’essai efface la couleur temporaire. L’état d’essai reste local. La migration JS écarte l’ancienne préférence `themeSelection` sans modifier les autres réglages.

L’essai est borné par une échéance monotone Android (elapsedRealtime et compteur de démarrages dans les préférences locales automation). Un redémarrage invalide le délai restant. Les sauvegardes excluent cet état transitoire. Avant toute écriture temporaire, Android doit accepter la programmation persistante du retour (job 904). Les plans passent sous le verrou commun des fonds. Une actualisation ordinaire ne peut pas écraser un essai en cours. Au terme, le job de retour utilise le calcul réel d’automation.js, même si l’interface est ouverte. L’interface dispose aussi de son propre rappel et vérifie le temps restant à la reprise. La restauration résout les règles courantes, sans réutiliser un ancien bitmap ni les coordonnées de la date simulée. La fin de l’essai est idempotente et les tâches périmées ne doivent pas interrompre un nouvel essai.

En arrière-plan :

- `AutomationSchedule` programme via JobScheduler le job réel (901) et distingue le job de test (902) et le retour d’essai (904). La prochaine échéance est le minimum entre prochain minuit local, heure des premières vêpres si activées et prochaine rotation horaire. Les jobs sont persistés ; les récepteurs de changement d'heure, redémarrage ou mise à jour réévaluent les échéances. Conserver un job réel déjà dû évite de repousser indéfiniment son exécution.
- `AutomationJob` prend un instantané de la bibliothèque, rotation et date/heure, démarre la WebView restreinte et appelle `automation.js`. Le résultat comprend plan, présentation, rotation et échéance ; le job de test simule la date/heure prévue sans enregistrer la rotation réelle ni réutiliser le choix réel de cette date.
- Avant les écritures, l'instantané est revalidé sous `WallpaperStore.LOCK` : si bibliothèque/rotation ont changé, nouvelle tentative ; si le premier plan a repris (job 901), pas d'écrasement. Le job libère sa WebView et reprogramme la suite, avec journal local. Les calculs ont un délai de 30 secondes ; ce n'est pas un service WebView permanent.
- La publication du widget et de la notification opt-in utilise la même célébration ; elle reste indépendante de la réussite de la modification du fond (un refus de sécurité des images ne doit pas empêcher l'information liturgique).

`AutomationTiming` donne les marges de planification (15 minutes réel, 5 secondes test). Ce sont des paramètres passés à JobScheduler, non une garantie de délai en présence de Doze, restrictions de batterie, arrêt forcé ou politique OEM. Les échéances et déduplications peuvent être testées sans appareil ; la fiabilité en veille nécessite une observation réelle. Le diagnostic de job et les recettes historiques restent dans le journal.

## 8. Notification, widgets et particularités Samsung

`LiturgicalNotification` utilise les API de notification Android, avec préférences d'activation, importance, rappel et présentation. `NotificationPolicy` isole trois décisions vérifiables : en réel, ne republier que si changement de contenu ou apparence d'une notification présente ; au rappel, restaurer uniquement si absente ; en manuel, permettre une publication explicite. L'importance, le canal et le mode Ne pas déranger sont des contraintes système, pas des garanties d'ordre ou de visibilité.

Deux modes exclusifs de présentation :

- `disc` : icône fixe de l'application et disque de couleur liturgique ;
- `dynamic` : icône du lanceur de couleur liturgique avec lettre/signe, sans superposition du disque. Cette solution change l'alias d'activité actif ; elle n'est proposée que si le lanceur Samsung One UI est détecté. Hors de celui-ci, repli sur le disque. Les alias et ressources générés (8 couleurs × 8 signes, plus alias fixe) partagent les mêmes codes que le modèle ; la modification peut nécessiter un redémarrage contrôlé de l'activité. `LauncherIcon` et `AppActivity` traitent la différenciation et le report jusqu'à un état UI approprié.

Les modifications de palette ou de signes doivent mettre en cohérence le modèle, `NotificationPolicy`, le générateur et les ressources/manifest. Un test de présence des alias ne démontre pas le rendu SystemUI réel (teinte, contraste, traitement de l'icône, barre d'état, écran verrouillé). Les investigations de décompilation et les essais de prototypes sont référencés dans le journal, pas intégrés comme dépendances SystemUI privées dans l'application. Privilégier les API Android publiques ; isoler les hypothèses spécifiques au constructeur.

`LiturgicalWidget` et `WidgetSettingsActivity` gèrent les instances de widgets et leur habillage natif ; la charge utile provient de la même présentation que la notification, même si celle-ci est désactivée. Les variantes LockStar sont expérimentales (mode développeur) : leur présence dans le code ne signifie pas que le widget verrouillé soit retenu comme solution normale.

## 9. Sauvegarde, restauration et durabilité

`Backup` transporte les données liturgiques via ZIP et manifeste typé de format `fond-liturgique-sauvegarde`, version 1 (`BackupFormat`). L'export inclut les préférences `library`, `rotation`, `framing_guides`, les choix utilisateur de `liturgical_notification`, les images référencées de bibliothèque et les références de repères. Les états liés au téléphone (fonds personnels, identifiants système, widgets, planification, publication de notification, métadonnées locales d'optimisation) ne sont pas restaurés comme préférences portables.

Le staging valide les entrées de l'archive (chemins et identités autorisés, tailles bornées à 60 Mio par fichier et 4 Gio au total). Avant remplacement, une sauvegarde de sécurité est produite. La restauration remplace les réglages portables, conserve les références personnelles locales, refuse une collision destructive avec leur contenu, puis supprime les anciennes images libérées après commit. Ce n'est ni une fusion des deux bibliothèques ni une transaction atomique sur tous les fichiers/préférences : la sauvegarde de sécurité et le parcours d'annulation sont essentiels.

Les changements de format doivent être compatibles en lecture avec les sauvegardes antérieures, ou fournir une migration explicitement testée. Une évolution du schéma JS exige une revue des lecteurs natifs qui parcourent le JSON (références, zooms, remappages), du format ZIP et de la restauration de l'état réel.

## 10. Stratégie de test et portée des garanties

Le découpage en petits modèles purs est volontaire : la logique fragile doit être vérifiable hors téléphone, avec tests de non-régression rapides en Node, Jest et JVM. Les tests ci-dessous ont été lus pour établir ce document. Certains tests DOM exécutent les vrais handlers de `app.js` dans un environnement VM, avec DOM et Native simulés : ils testent l'orchestration réelle de l'interface, pas Android.

| Tests | Contrat couvert |
| --- | --- |
| [apply.test.mjs](apply.test.mjs), [paris-local-corrections.test.ts](paris-local-corrections.test.ts) | Transformations contrôlées, refus des entrées inattendues, calendrier réel corrigé de France/Paris, dates, rangs, transferts/omissions, isolation du propre de Paris. Les tests Jest amont tournent également sur la révision patchée. |
| [vespers.test.mjs](romcal-extensions/vespers.test.mjs), [build-engine.mjs](android/build-engine.mjs) | Concordance des groupes canoniques, concurrence et heures, cas particuliers, non-mutation ; vérifications du bundle réellement embarqué (provenance, occurrences, reports/empêchements, couleurs, contexte et marqueurs), comparaison historique du calendrier. |
| [model.test.cjs](android/model.test.cjs) | Migration, héritage, usage et individualité des écrans, préséance/sélection, préférences, décoration, plan réel et notification, calcul de cadrage, PIP et empreintes d'intitulé ; routage de gestes et alias/configuration notification via code et stubs. |
| [album.test.cjs](android/album.test.cjs) | Échéances réelle/liturgique/horaire, rattrapage unique, interruption/reprise et héritage, simulation non destructive, permutation figée, suppression/masque, album en erreur et plan d'intitulé. |
| [linked.test.cjs](android/linked.test.cjs) | Migration et liaison/déliaison, union sans perte, conservation des pids, cadrages séparés et rotation commune. |
| [calendar.test.cjs](android/calendar.test.cjs) | Jour local et marqueurs, consultation/annulation sans commit ni effet, validation et refus lorsque la sauvegarde échoue, antiennes Ô en italique sans changement du moteur. |
| [guide.test.cjs](android/guide.test.cjs) | Géométrie normalisée, bornes, poignées, identité et historique, zoom de vue, annulation et disposition des outils ; vérification d'absence de service d'accessibilité dans le build. |
| [framing.test.cjs](android/framing.test.cjs), [FramingEdgesTest.java](android/FramingEdgesTest.java) | Migration v4 exhaustive, géométrie, poignées, bornes, ratio, hystérésis, ancres, zoom, frontières significatives et rejet des diagonales/transparence. La JVM vérifie les quatre frontières colorées de la [mire PNG](android/test-tools/framing_adb.py) utilisée sur téléphone, après sous-échantillonnage. |
| [test_framing_adb.py](android/test-tools/test_framing_adb.py) | Le comparateur confronte deux ZIP synthétiques avant et après migration par le modèle JS. Il contrôle les valeurs explicites des deux écrans, les réglages et les empreintes des fichiers. Les prises de vue ADB restent manuelles. |
| [storage.test.cjs](android/storage.test.cjs) | Choix unitaire, groupé, remplacement, import personnel, refus/échec de sauvegarde et retry : handlers JS avec pont simulé, conservation de brouillon et cadrages, remappage et confirmation du gain. |
| [StoragePolicyTest.java](android/StoragePolicyTest.java), [BackupFormatTest.java](android/BackupFormatTest.java) | Échantillonnage des vignettes de recherche inversée (portrait, paysage, seuils et limites invalides), calcul de résolution et seuil de gain, protection de toutes les références, liste d'entrées ZIP et de clés autorisées. |
| [WallpaperRulePolicyTest.java](android/WallpaperRulePolicyTest.java) | Validité structurelle et bornes du descripteur d'effet, PIP et suffixe d'intitulé autorisés sur le verrouillage ; ne teste pas le Canvas Android ni la validation de contenu dans WallpaperStore. |
| [AutomationTimingTest.java](android/AutomationTimingTest.java), [NotificationPolicyTest.java](android/NotificationPolicyTest.java) | Calcul des marges et échéances, logique de republication/rappel et correspondances de palette/alias. |

`build-android.sh` rassemble contrôles de syntaxe, tests Node, Python 3 (bibliothèque standard) et JVM, build Romcal (transformateur + Jest), tests du bundle, compilation Android et lint. Le même pipeline est utilisé localement et à distance ; la signature stable est une étape contrôlée distincte. La branche `main` n'entraîne pas automatiquement une compilation Android ; `compil_auto` est la branche de déploiement de la compilation à la demande (voir README).

Référence factuelle de la V1.1.1 : [run CI 52242402550](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/52242402550) : 114 tests JS, 9 tests transformateur, 63 tests Romcal, tests JVM, assemble/lint et vérification du certificat réussis (voir journal). **Cette référence est historique, pas une nouvelle exécution des tests pour la rédaction du présent document.** Les tests purs ne couvrent pas les permissions/effets réels de WallpaperManager, la transaction native d'import/restauration sur stockage Android, les pixels de Canvas ou de SystemUI, les jobs en veille ni les gestes sur matériel. Le retour physique V1.1.1 est positif mais informel ; les recettes restent suivies dans la roadmap.

## 11. Maintenance de ce document et méthode de modification

L'architecture n'est pas un second changelog. À chaque changement, identifier quels contrats de données, responsabilités, frontières JS/Java, chemins d'effet et tests sont concernés. Mettre à jour ici, dans les sections pertinentes, ce qui a réellement changé ; actualiser la spec au même moment pour les changements fonctionnels. Une nouvelle idée ou une proposition technique non implémentée appartient à la roadmap ; la justification historique et le résultat des tests appartiennent au journal.

Points de vigilance de revue :

- **Liturgie** : source et provenance, même résolution en premier plan/arrière-plan, date effective et identité, distinction entre présentation et précédence.
- **Bibliothèque** : migrations, séparation `pid/id`, indépendance des cadrages, réutilisation des albums sources, rotation non perturbée, références masquées/inactives.
- **Éditeur et rendu** : vérifier les deux implémentations du calcul de géométrie, aperçu/application, empreinte de règle et contrôle natif, stockage/optimisation et sauvegarde ; distinguer toute transformation de vue d'une transformation persistée. Par exemple, un nouveau champ géométrique ne doit pas disparaître dans `strip`, la migration, la vue liée, le remappage ou le lecteur natif.
- **Persistance** : conserver le brouillon après un refus, valider avant promotion/écriture et ne pas supprimer une référence encore utilisée. Vérifier upgrade et restauration, pas seulement la création depuis une installation vierge.
- **Android** : vérifier les permissions et la préservation des fonds personnels, l'arbitrage réel/simulation/premier plan, la publication de la notification et des widgets, les cas où Android diffère de la logique pure.
- **Tests/livraison** : ajouter les tests de non-régression proportionnés dans les suites existantes, puis documenter leurs résultats et limites. Ne pas transformer un test avec stubs, une réussite CI ou une décompilation en affirmation de validation physique.

Les futurs sélecteurs de couleur et outils d'analyse colorimétrique (roadmap) doivent réutiliser le champ fillColor existant et laisser intactes la géométrie, la rotation et les images d'origine.

Voir les obligations de maintenance dans [AGENTS.md](AGENTS.md).
