# Journal du projet Fond liturgique

Historique des décisions, investigations, mesures, essais et résultats, y compris les pistes abandonnées. Ce document et ses archives **ne sont pas normatifs** : l'état actuel est dans [SPEC.MD](SPEC.MD), les travaux ouverts dans [ROADMAP.md](ROADMAP.md), les versions dans [CHANGELOG.md](CHANGELOG.md).

## 28 décembre 2026 — réorganisation documentaire

Décision utilisateur : la spec ne contient que le comportement implémenté, organisé par thème. Les décisions préparatoires non implémentées (notamment ancien §48) sont dans la feuille de route ; le changelog distingue les versions ; les résultats datés et justifications sont conservés dans le journal. Aucun fichier de code, test, ressource, système de build ou paramètre de signature n'est modifié. Pas de compilation ni de publication déclenchée pour cette réorganisation.

Le texte historique était additif ; certaines décisions se contredisent parce qu'elles ont été remplacées (p. ex. stratégie de notification, phases de test, signature debug initiale, livraison manuelle puis branche de compilation). Elles sont préservées à l'identique, mais ne doivent pas être suivies comme des instructions actuelles. Les numéros §§1–48 sont les numéros d'archive, pas ceux de la nouvelle spec.

### Archives immuables

Copie intégrale, octet pour octet, des documents de `main` au commit [`8009c2fc`](https://github.com/Selrak/LiturgicalWallpaper/tree/8009c2fc0d412d09c2e8774e0b7a5f26eeff1953) :

- [Ancienne spec, 48 sections](docs/archive/SPEC-2026-12-28.md) — totalité des spécifications successives, mesures et retours utilisateur d'origine.
- [Ancienne roadmap](docs/archive/ROADMAP-2026-12-28.md).
- [Ancien README](docs/archive/README-2026-12-28.md).
- [Anciennes instructions agents](docs/archive/AGENTS-2026-12-28.md).

Les liens relatifs inclus dans ces copies ont été conservés à l'identique pour ne pas altérer les preuves historiques ; si nécessaire les suivre depuis le commit d'origine ci-dessus. Ne pas mettre à jour ces archives. Les résultats d'anciennes versions ne prouvent pas automatiquement une recette récente.

### Index de l'ancienne spec

| Sections archivées | Contenu historique |
| --- | --- |
| §§1–10 | Périmètre initial, correctifs moteur et transfert, premiers builds Romcal/Android, choix techniques et tests. |
| §§11–21 | Retours V0.1–0.4 ; héritage, fonds personnels, cadrage, livraison et signature permanente. |
| §§22–31 | Thèmes, couleurs, gestes, présentation des célébrations empêchées, premières vêpres, automatisation, calendrier. |
| §32 | Décisions albums/rotation, import ponctuel des 285 images, lien des deux écrans, étapes et tests. |
| §33 | Décisions et propositions pour la Vigile pascale (non implémentée). |
| §§34–35 | Audit complémentaire du propre de Paris, Louise de Marillac et V0.10.2. |
| §§36–41 | Éditeur de repères, retrait de la détection native, référence persistante, gestes. |
| §42 | Grandes antiennes Ô. |
| §43 | Investigations LockStar / SystemUI One UI, prototypes, scripts ADB, rendus et mesures de notification V0.12.0–0.12.8, tests physiques, solutions abandonnées, widgets et consolidation. |
| §44 | Diffusion, export/restauration, mode développeur, V1.0.0. |
| §45 | Audit Romcal : féries, dimanches empêchés et non-occurrences ; retours du S25. |
| §46 | Mesures du stockage et estimation de bibliothèque, politiques de copie, validation initiale V1.1.0. |
| §47 | Décision compilation distante sélective. |
| §48 | Cahier des charges intégral du futur éditeur de cadrage ; aussi transféré dans la roadmap avec les décisions confirmées. |

### V1.1.0 — actualisation de l'état de livraison

- Le bilan initial (§46.5) indiquait tests JS (106) et JVM StoragePolicy/BackupFormat réussis, SDK/Gradle non disponibles dans ce conteneur. Depuis, les deux runs CI V1.1.0 ont réussi. [Run 52080201780](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/52080201780), `compil_auto`, commit `db095b85ee5ad8dc10154a56947c8d8f4ac23014` : compilation et signature réussies d'après les jobs, [artefact stable](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/52080201780/artifacts/17964012172) ZIP 704 939 octets, SHA-256 du ZIP `08313429bbb46e81bf87fa1f43053595a162a7412c6d52df13d27a23b20bdc8b` publié par Actions.
- Dernière GitHub Release constatée : [V1.0.0](https://github.com/Selrak/LiturgicalWallpaper/releases/tag/v1.0.0), 18 décembre. Aucune nouvelle publication demandée pour la V1.1.0.
- Aucune nouvelle mesure sur le téléphone lors de cette réorganisation, ni vérification indépendante des octets de l'APK ; ne pas assimiler succès CI à validation visuelle, gain réalisé ou fiabilité des jobs réels. Recette à suivre dans la feuille de route.
- Les investigations de décompilation Samsung et les tests ADB restent consultables dans §43 de l'archive et, pour les sondes/scripts, dans leur dépôt/branche de travail d'origine. Les références et résultats Romcal détaillés sont également maintenus dans [romcal-extensions/README.md](romcal-extensions/README.md).

## 28 décembre 2026 — correctifs V1.1.1

- Signalements S25 : le 28 décembre, Saints Innocents absent du fond « ? » malgré préférence d'intitulé active ; échec de sauvegarde en validant le cadrage d'une image nouvellement choisie. Analyse de `main` au commit `c68d7a0657e8804a4b20b66c46c94ca2a42084c9` : exclusion du PIP dans `withCaption` et dans le rendu natif, empreinte PIP constante ; passage du cadrage frais par `Native.save` alors que le code refuse les références de staging. Les deux chemins reproduits hors téléphone par JS (refus simulé du staging pour le second).
- Décision : élargir l'intitulé au PIP de verrouillage uniquement, réutiliser le dessin existant avec restauration du Canvas et faire correspondre l'empreinte et le contenu ; préférences et fonds personnels inchangés. Pour l'import frais, utiliser `saveImport` et son retour d'identifiant définitif, verrouiller l'édition pendant la sauvegarde puis conserver le brouillon en cas d'erreur. L'import personnel a déjà son mécanisme séparé, inchangé.
- Tests ajoutés avant correction : six échecs de reproduction (deux PIP et quatre validation/échec/remplacement), les autres tests nouveaux contrôlent les parcours inchangés. Après correction et mise à jour de l'ancienne assertion excluant le PIP : suite JS complète **114/114 OK** (8 tests nouveaux). JVM : WallpaperRulePolicy 22/22, StoragePolicy 11/11, BackupFormatTest OK ; compilateur du runtime JDK 21 invoqué en cible source/target 17 (avertissement de chemin des modules, `--release 17` indisponible sur ce runtime). Contrôles de syntaxe JS et shell OK. Contrôles JVM locaux AutomationTiming (7 contrôles) et NotificationPolicy également réussis. Pas d'Android SDK ni de Gradle ou d'ADB local ici ; recette sur téléphone à relever.
- VersionName 1.1.1 / versionCode 42 ; mêmes signature, package, modèle d'album et données. Pas de release publique automatique. Voir la recette restante dans [ROADMAP.md](ROADMAP.md).
- CI [run 52242402550](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/52242402550), `compil_auto`, commit `bbaf2c606a9f2372ce4676c882ef8d615fbc61e5` : 9/9 tests transformateur, 63/63 tests Romcal (4 suites), 114/114 JS, AutomationTiming 7/7, NotificationPolicy, BackupFormat, StoragePolicy 11/11, WallpaperRulePolicy 22/22 ; assembleDebug et lintDebug réussis. Job compilation 169 s, signature 31 s. Signature v3 vérifiée, un signataire, SHA-256 du certificat `14247ced438e0dba33d63dbf615d792c61f96abacb185bf4ee917b368fdf90a5` (job apksigner).
- [Artefact stable LiturgicalWallpaper-v1.1.1](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/52242402550/artifacts/18029655480), ZIP 705781 octets ; SHA-256 du ZIP publié par Actions `c514d9339c209365fe4984358c75103d3491479b137b9a48a2379c2843d53910`. Ne pas confondre avec l'artefact interne. Octets de l'APK non téléchargés ni contrôlés indépendamment ici ; aucune installation ni validation physique revendiquée.
- Relecture du parcours groupé : sa callback de réussite réactualise l'album, puis l'application du fond intervient quand on quitte l'écran d'album. Comportement antérieur, non modifié dans ce correctif ; vérifier en recette. Le cadrage unitaire corrigé applique le fond dès la réussite.

- Retour utilisateur sur V1.1.1, 28 décembre 2026 : « Yep ça marche on dirait. » Retour informel positif après livraison des deux correctifs ; aucun détail sur le scénario testé ni résultat individualisé. Ne pas considérer la recette physique exhaustive de la ROADMAP comme terminée.

## 28 décembre 2026 — documentation de l'architecture

- Décision utilisateur : créer [ARCHITECTURE.md](ARCHITECTURE.md) et le maintenir au fil des développements, obligation inscrite dans AGENTS.md et rappelée dans le README. Le document technique reste thématique, complémentaire de la spec et de la roadmap ; les résultats datés restent dans ce journal.
- Base de rédaction : code V1.1.1, modèle et ponts JS/Java, moteur et scripts de build, formats persistés et lecture des 14 fichiers de tests (transformateur, Romcal, vêpres, JS Android et JVM), plus vérifications du bundle dans `build-engine.mjs`. La couverture décrite distingue tests purs/avec stubs, intégration CI et validations physiques. Aucun nouveau résultat d'exécution n'est revendiqué pour cette tâche documentaire.
- Aucun code, test, ressource ou workflow modifié ; aucune compilation requise et `compil_auto` inchangée.

## 28 décembre 2026 — cadrage V1.2.0

- Charles confirme la réalisation des points 1, 3 et 5 : rognage, magnétisme géométrique, détection de frontières. Les estimations initiales de complexité sont conservées ; les sélecteurs de couleur, la pipette et la baguette sont reportés.
- Modèle v4 additif, fill noir et crop entier pour le patrimoine ; empreinte inchangée pour cas historiques ; migration exhaustive avant utilisation et restauration, sans nettoyage de fichiers. Détection native OKLab, valeurs initiales et limites documentées dans l'architecture. Tests Node 126/126 (114 antérieurs, 12 nouveaux). Mire synthétique produite localement, pas de test sur téléphone. JDK compilateur/SDK/ADB non présents ici ; CI Android lancée ensuite (résultat ci-dessous). Manuel et helper ADB : [protocole initial au commit de référence](https://github.com/Selrak/LiturgicalWallpaper/blob/ef81deb0852500de1a4a1809202de72f20cfea97/android/TEST-CADRAGE-ADB.md).
- Recettes restantes : comparaison avant/après de la bibliothèque réelle, test physique des gestes et des pixels, profils de performance et seuils ; aucune nouvelle observation physique. VersionName 1.2.0 / versionCode 43 ; même package et certificat, pas de release publique automatique.

- CI [run 52266290470](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/52266290470), `compil_auto`, commit `2cb7807d676ac5b1c458a53b6dbc2c4cd9194ca5` : 9/9 transformateur, 63/63 Romcal (4 suites), 126/126 JS, AutomationTiming 7/7, NotificationPolicy, BackupFormatTest, StoragePolicy 11/11, WallpaperRulePolicy 22/22, FramingEdges 6/6, 18 cas de référence des vêpres ; assembleDebug et lintDebug réussis. Job compilation 170 s, signature 18 s. Signature v3 vérifiée, un signataire, SHA-256 du certificat `14247ced438e0dba33d63dbf615d792c61f96abacb185bf4ee917b368fdf90a5`.
- [Artefact stable LiturgicalWallpaper-v1.2.0](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/52266290470/artifacts/18038047571), ZIP 721204 octets ; SHA-256 publié par Actions `88a7d3a593158405308be1584135f3cc246dbf1133a79c83a0a19d8ed324e8ee`. Pas de vérification indépendante des octets téléchargés ni d'installation physique. Comparateur ADB vérifié localement sur ZIP synthétiques (1 association liée, 2 cadrages) : ne pas assimiler à une vérification réelle du patrimoine.
- Détail de rendu : l'aperçu d'un bitmap avec alpha est désormais servi en PNG pour conserver la transparence, plutôt qu'en JPEG ; avec remplissage noir, le cadrage historique doit être conservé, mais l'égalité pixel à pixel des aperçus anciens n'a pas été mesurée. Vérifier les images transparentes et la latence sur le S25.

## Recette S25 cadrage

28 décembre 2026 • V1.2.0 (43) • Galaxy S25, Android 17 / One UI 9, 1080 × 2340. ADB Wi-Fi, captures locales et gestes mono-pointeur. L’APK installé avant la séance porte le certificat unique épinglé, vérifié avec apksigner. Les ressources embarquées concordent avec la compilation locale de référence. Les APK diffèrent sur classes2.dex. Essai sur la version déjà installée, sans réinstallation. L’en-tête du menu principal affiche encore V1.1.0, inscrit dans index.html.

| Cas | Résultat et observations |
| --- | --- |
| Migration V1.1.1 → V1.2.0 | **Non testée directement.** Faute d’export juste avant mise à jour, comparaison historique V1.0.0 du 26/12 et V1.2.0 du 28/12. Après ajout des valeurs par défaut, 45 associations communes sur 47, 153 entrées, 287 cadrages et 150 fichiers identiques dont les deux références. Deux associations de Noël ont disparu et deux célébrations ont reçu une association liée. Les exports seuls ne permettent pas d’en attribuer la cause. |
| C1 | **OK.** Sainte Agnès, sans image sur les deux écrans. Mire 1000 × 800 sélectionnée dans Fichiers. Vue entière, cadre écran en tirets et quatre poignées de coin et quatre de côté visibles. |
| C2 | **Partiel.** Grille et voile pendant le geste, côté opposé stable, déplacement par le centre et coin poussé au-delà des limites sans inversion. Retour continu au cours du même geste à contrôler. |
| C3 | **Partiel.** Retour à la composition précédente, noir hors cadre, bord entièrement masqué sans poignée, commande flottante indépendante et reprise dans la vue dédiée. Milieu du segment visible à mesurer. |
| C4 | **Partiel.** Recentrer, Ajuster, Remplir, réinitialisation du rognage, annulation et rétablissement utilisés. Abandon de l’import puis nouvelle sélection. Abandon d’une modification puis relecture du rognage enregistré. Après validation, aperçu et fond d’accueil concordants sans grille ni repères incrustés. Décalage de l’accueil seul dans l’album lié, reprise du verrouillage, deux miniatures concordantes après fermeture et relance de l’activité. Les deux cases Utiliser ont retrouvé leur état initial. Fonds personnels hors export, état interne non vérifié. |
| M1 | **Partiel.** Centrage vertical et horizontal, retour sur deux bords dorés en translation. Ressenti du relâchement à contrôler. |
| M2 | **Non testé sur téléphone.** Pincement, maintien des bords et retour à un doigt nécessitent deux doigts humains. |
| M3 | **Partiel.** Déplacement oblique libre et limites actives aimant coupé. Préférence désactivée retrouvée après réouverture. Sortie progressive du verrouillage à confirmer. |
| M4 | **Partiel.** Rapport écran doré, déplacement de la zone à dimensions constantes et message « Limite de zoom atteinte » sur cadre minuscule. Source horizontale uniquement. |
| E1 | **Partiel.** Sur la mire, bords du rognage alignés avec les transitions verticales à 20 % et 74 % et horizontales à 35 % et 59,4 % aux incertitudes de lecture près. Aucun guide permanent sur le fond réel. Reste à quantifier la précision, les faux positifs et la latence. |
| R1 | **Partiel.** Accueil Android pendant un glissement, puis retour dans l’éditeur avec composition visuellement recentrée. Simulation, widget Sainte Agnès, relance et retour à Aujourd’hui (Saints Innocents) observés. Intitulé sur verrouillage et notification à contrôler visuellement. |

**Contrôle après retrait de la mire.** Les deux exports V1.2.0 encadrant la séance ont les mêmes préférences exportées, y compris le JSON de bibliothèque et la rotation. Le comparateur confirme 47 associations, 155 entrées, 291 cadrages, 150 images et 2 références de repères identiques par SHA-256. Délai de veille vérifié à 60 s au terme de la séance. Les archives et captures privées restent hors du dépôt.

**Tests locaux.** Le workflow commun a réussi sur Mac avec les cinq tests du comparateur confronté à la migration JS et dix contrôles JVM de frontières. Le premier essai JVM rejetait la mire entière au-delà de 768 px. Après sous-échantillonnage à 500 × 400 dans le test, les quatre frontières attendues sont détectées. 9 tests du transformateur, 63 Romcal, 126 JS, autres contrôles JVM, compilation, lint et signature vérifiée. Le build fonctionne hors téléphone. Voir les [commandes du script](README.md#contrôler-le-cadrage).

## 28 décembre 2026 — version affichée

Après la recette S25, correction sur main de l’en-tête figé à V1.1.0. Il lit désormais la version du paquet Android comme Préférences → À propos. Règle de contrôle inscrite dans AGENTS.md. Avec une version simulée, le test vérifie les deux textes et le passage en mode développeur. Workflow local réussi (127 tests JS, compilation, lint, signature stable vérifiée). APK V1.2.0 (43) recompilé sans installation sur le téléphone. À vérifier sur le S25 lors de la prochaine mise à jour.

## 28 décembre 2026 — V1.2.1, guides de cadrage

- Reproduction sur Galaxy S25, Android 17 / One UI 9, 1080 × 2340. Saints Innocents, accueil, aimant actif. Pendant un glissement horizontal de 202 px à hauteur inchangée, les deux bords coïncidaient avec l’écran. La V1.2.0 filtrait la médiane parmi les solutions exactes. Même défaut sur un pincement ajustant les deux bords. Deux tests JS en échec avant correction, réussis après.
- Après mise à jour ADB, le même geste produit des tirets or à y=1170 et deux traits haut/bas lumineux. Vérification sur capture pendant le geste et disparition au relâchement. Annulation, sortie sans valider et réouverture : pixels de la zone centrale identiques à la capture initiale. En-tête principal et Préférences → À propos concordent avec Android (1.2.1, code 44). Délai de veille restauré à 60 secondes. Appréciation personnelle du contraste à recueillir.
- Workflow local : 9 tests du transformateur, 63 Romcal, 128 JS, 5 Python et contrôles JVM réussis. Assemblage, lint, certificat unique conforme et installation réussis. Le nom de sortie initial V1.2.0 était codé en dur. Le build lit maintenant le manifeste compilé et produit `out/LiturgicalWallpaper-v1.2.1.apk`. Empreinte SHA-256 du fichier signé identique à celle du paquet installé. Workflow distant adapté, exécution locale uniquement.

## 28 décembre 2026 — V1.2.2, priorité des lignes d’aimantation

- Le canevas des repères recouvrait les traits peints sur celui de l’image en V1.2.1. Les traits passent désormais en dernier sur le calque transparent commun. Test de régression sur l’ordre de dessin, l’effacement et les cas repères masqués et rognage dédié.
- Contrôle Canvas synthétique (1080 × 2340). Médiane or, cœur de bord jaune clair et frontière interne au-dessus des rectangles. Après relâchement, les pixels des repères sont identiques avec rastérisation stable. Lors du premier essai, les lectures successives du canevas ont donné des différences d’anticrénelage. Les comparaisons après préchauffage et en rendu logiciel ont chacune donné zéro différence.
- Workflow local V1.2.2 (45) réussi : 9 tests du transformateur, 63 Romcal, 129 JS, 5 Python et contrôles JVM, assemblage, lint et signature vérifiée avec le certificat épinglé. Mise à jour ADB du Galaxy S25 (Android 17, One UI 9) après abandon du brouillon autorisé. SHA-256 de l’APK installé identique au fichier local. En-tête et Préférences → À propos vérifiés à 1.2.2.
- Saints Innocents, accueil, aimant et repères activés, glissements horizontal et vertical. Sur les captures ADB, des pixels blancs du contour deviennent or (#ffdf00) pendant l’aimantation aux croisements des deux médianes avec les repères (14 pixels contrôlés à y=1170 et 11 à x=540). Bords lumineux haut et bas visibles. Disparition des lignes au relâchement. Après annulation des essais, fermeture et réouverture, les pixels de l’éditeur sont identiques à ceux du départ. Délai de veille rétabli et vérifié à 60 s.

## 28 décembre 2026 — V1.2.3, bouton de fin de rognage

- Cause : la classe `iconBtn` imposait un remplissage nul avec `!important`, ce qui annulait la règle propre au bouton. Les libellés de la barre inférieure partagent désormais un espacement interne de 10 px en hauteur et 12 px sur les côtés, avec une hauteur minimale de 46 px. Suppression des exceptions de taille et de visibilité de `cropDone`. Test de régression sur les boutons SVG et le libellé de fin de rognage.
- Vérification locale du HTML et du CSS sous Chrome de 240 à 600 px, six largeurs. Deux lignes à 240 et 280 px, une ligne aux quatre autres largeurs, texte entièrement visible dans les six cas. Workflow local réussi : 9 tests du transformateur, 63 Romcal, 130 JS, 5 Python et contrôles JVM, compilation, lint, certificat unique conforme et installation ADB.
- Galaxy S25, Android 17, One UI 9. Abandon du brouillon autorisé avant la mise à jour. Version 1.2.3 (46) confirmée par Android, en-tête et Préférences → À propos. SHA-256 du paquet installé identique au fichier signé local. Sur l’album de verrouillage Notre-Dame de Lorette, marge visible des deux côtés et retour au cadrage par appui sur la partie gauche du bouton. Aucune validation d’image durant l’essai. Délai de veille vérifié à 60 secondes. Retour de Charles sur l’espacement : **OK**, aucune remarque.

## Prototype d’import Web

28 décembre 2026, branche locale `proto/import-web`, base V1.2.3. Les recherches, le partage de découverte imprévue et la récupération d’une meilleure reproduction font partie du même essai. Charles accepte la permission Internet pour ce chantier et retient les deux adresses quand elles existent. Proposition à la fin de l’import local et rapprochement historique traités séparément. L’utilisateur a autorisé une entrée temporaire sur une cible vide avec la seule mire, original conservé.

| Parcours | Observation sur Galaxy S25 |
| --- | --- |
| Album → Web | V1.3.0-web.1, accueil. Choix de la destination conservé. Recherche « Raphael » dans Commons. Appui long sur la vignette du portrait, 250 × 341, alerte ×6,86. Retour au site, lien de la page, ouverture du fichier original 3 898 × 5 315. Bouton Images puis éditeur, zone utile 2 453 × 5 315. Annulation. |
| Partage | Intent ADB ACTION_SEND texte HTTPS, choix de l’album et de l’écran, ouverture de la page. ACTION_SEND image avec droit de lecture sur la mire générée : cadrage 960 × 1 380 et avertissement ×1,70. Annulation. Les applications émettrices peuvent varier. |
| Pages tierces | Google Images et Louvre affichent une demande de consentement. Aucun choix de consentement effectué. Pour le Louvre, Images a donné Le Massacre des Innocents en 640 × 480 avec alerte ×4,88. |
| Sources et recherche inversée | La première boîte Android masquait la liste des services quand le texte était affiché et perdait la page en ouvrant le fichier direct. Corrigé. V1.3.0-web.3 : sur le S25 les deux services sont visibles, aucune adresse envoyée pendant l’essai. Lien partagé depuis Android, page Commons puis fichier original. Les deux adresses figurent dans la confirmation, cadrage contrôlé et annulé. Tests de conservation des liens côté modèle. Envoi à un fournisseur et sauvegarde physique des liens à vérifier. |
| Corbeille | V1.3.0-web.1, import local de la mire seule dans Saint Blaise, vide aux deux écrans. Enregistrement réussi mais aucune question de corbeille dans ce parcours Fichiers. Extension de la reconnaissance des URI locales aux lignes de fichiers/téléchargements et documents du stockage principal. En V1.3.0-web.3, mire sélectionnée à nouveau et annulation avant enregistrement. La seconde validation a été bloquée par le contrôle automatique du geste. Saint Blaise vérifié vide, retour à Notre-Dame de Lorette, fichier original de mire intact dans Download. Aucune mise à la corbeille exécutée. |
| Publication locale | V1.3.0-web.3 (49) : workflow local réussi, 9 tests du transformateur, 63 Romcal, 135 JS, 5 Python et contrôles JVM, assemblage, lint, signature unique conforme. Mise à jour ADB S25 réussie. Empreinte du fichier signé identique à celle du paquet installé. En-tête et Préférences → À propos concordants. Délai de veille initial de 60 s rétabli. |
| Outil indépendant | Export et dossier synthétiques sur Mac. Quatre fichiers, deux propositions (identique et recompression réduite), une autre image écartée, un fichier illisible compté. Échappement HTML et intégrité des fichiers contrôlés. Aucun inventaire des images privées du S25. |

Les contrôles restant à faire figurent dans la [feuille de route](ROADMAP.md#recette-de-limport-web). Aucun résultat de recherche n’est attribué à un service qui n’a pas été interrogé.

### Recette des imports et du partage du 28 décembre 2026

- Dry-run sur les deux dossiers publics demandés et le dernier export trouvé, daté du 26 décembre. Un original de 93 185 391 pixels dans le ZIP dépassait le plafond Pillow. Plafond explicite de 100 millions de pixels et lecture des dimensions avant sous-échantillonnage JPEG. Test de limite ajouté. Deuxième essai complet, rapport HTML privé hors dépôt, aucune commande de suppression. La comparaison porte sur cet export, qui peut différer de la bibliothèque active.
- V1.3.0-web.4 (50) sur le S25 : compilation, signature et installation vérifiées, en-tête et À propos concordants. Recherche conservée lors de la bascule Commons → Gallica → Louvre → Google Images. Chaque bouton change les résultats en un appui. L’ancien champ recevait l’URL de la page et la resoumettait ou rechargeait l’intitulé de la fête. Le partage a montré le filtre et la provenance, mais une seconde activité se superposait à l’album lors de l’essai par intention Android.
- Corbeille sur le S25, V1.3.0-web.4. Saint Blaise contrôlé vide avant et après. Mire jetable identifiée par son nom et son empreinte dans Download, importée avec Fichiers. La boîte de l’application a proposé le fichier après enregistrement. Sur ce téléphone, la commande Corbeille Android a suffi. MediaStore indiquait is_trashed=1, la copie privée restait visible aux deux écrans. Suppression de la seule entrée de test dans l’album lié. La première mire est restée en place.
- V1.3.0-web.5 (51) : choix « Les deux » et cadrages indépendants avant validation. Mise à jour du périmètre du test de transaction de l’éditeur pour inclure la fonction extraite. Vérifications de l’URL de recherche inversée avec deux services, paramètres encodés et liens invalides, de la présélection d’album, de la case de provenance et des deux cadrages en mémoire.
- V1.3.0-web.5 : workflow complet local, 9 tests du transformateur, 63 Romcal, 138 JavaScript, 5 Python et contrôles JVM, lint, certificat unique conforme, installation S25 et SHA-256 du paquet identique à l’APK livré. En-tête et À propos concordants. Deux tests de l’outil de revue passés séparément. Avec la même activité visible dans la pile, une intention de lien et une intention de flux ont ouvert le dialogue par-dessus l’album. Annulation du dialogue et retour direct dans l’album. Filtrage d’une autre cible vide, « Les deux », case cochée, entrée directe dans le cadreur, décalages sur chaque écran, retour au premier et abandon du brouillon. Aucune sauvegarde de ce partage. Réglage initial de veille rétabli et relu.
- Recherche inversée sur adresse publique du logo W3C : depuis l’aperçu du lien partagé, transmission de l’URL complète après confirmation. TinEye a montré la vignette et 18 résultats, Google Lens le logo et les correspondances. Aucun fond privé transmis. Les deux services peuvent changer leurs routes ou demander une vérification. Vérifier la réimportation d’un résultat en usage réel.

### Originaux de la Galerie et partage du 29 décembre 2026

Le groupe « Fonds liturgiques » de la Galerie Samsung correspond à 33 dossiers publics sous DCIM, indépendants du dossier homonyme écarté le 18 décembre. Voir la [recette historique](docs/archive/SPEC-2026-12-28.md#L359). Le manifeste de l’import et les sources de travail privées permettent de comparer les empreintes des fichiers présents au moment de la revue. Les 182 fichiers contrôlés par SHA-256 sur le téléphone en lecture seule correspondent au même emplacement et au même contenu que les sources du Mac. Comparaison avec la sauvegarde du 26 décembre, distincte de l’état courant. 132 copies identiques (130 empreintes distinctes), 46 captures de référence identifiées par le manifeste, 4 ressemblances à contrôler. Les sept résultats de Download sont distincts. Rapport privé, aucune commande de nettoyage.

V1.3.0-web.6 (52), 29 décembre. Vérification sur S25 de la déclaration d’une activité Lens dans les cibles de partage JPEG. Partage sur tous les panneaux locaux avec priorité de retour pour le cadreur, protection du brouillon et choix de provenance. 140 tests JS, contrôles JVM, 5 tests Python, 9 tests du transformateur, 63 Romcal, lint, compilation, signature conforme et mise à jour ADB sur S25. Le SHA-256 de l’APK installé correspond au fichier livré. Les deux mentions de version utilisent Native.appVersion. Aucune image de la collection n’a été envoyée à un service externe.


### Cadrage Web et recherche par fichier

29 décembre 2026. Charles confirme les essais V1.3.0-web.6 sur S25 pour Lens externe, le partage depuis des écrans ouverts et les deux mentions de version. Revue des originaux close sur demande. Le script, son mode d’emploi et ses tests restent dans Git. Nouvelle demande de feuille de route pour la terminologie française, les invites de page Web et l’éventuel remplacement très peu prioritaire de l’interface.

Sur la V1.3.0-web.6, reproduction physique sous Aujourd’hui, saint Thomas Becket, aperçu de verrouillage vide, recherche Google Images et appui long sur la première vignette, 387 × 516. « Cadrer » renvoie à la page des deux fonds absents. Le rappel Android arrive à l’activité principale. La reprise en mode réel relance la vérification des fonds, laquelle activait busy au moment où onWebImage écartait le fichier. Les précédents essais directs et partagés n’exerçaient pas cette concurrence. La page de cadrage s’ouvre sur appui dans la nouvelle version. Le bouton principal de validation reste le seul qui enregistre.

V1.3.0-web.7 (53) sur S25. Même parcours et même vignette, éditeur de verrouillage ouvert. Abandon avant enregistrement, deux emplacements laissés vides. Compilation locale, 9 tests du transformateur, 63 Romcal, tests JVM, 5 Python et 141 JavaScript réussis, dont le retour avant et pendant la vérification. Lint et signature conformes. Mise à jour locale ADB réussie, empreinte SHA-256 du paquet identique à l’APK livré, version de l’en-tête et de la fiche À propos contrôlées. Sélection initiale rétablie. Mise en veille rétablie à 60 s et relue.

Recette Web sur le S25 avec le logo public du W3C (72 × 48), depuis « Plus grand… ». TinEye a reçu le JPEG après confirmation et renvoyé 14 résultats. Google Lens dans la WebView a reçu le JPEG et proposé des correspondances. Le bouton Images a permis d’ouvrir l’aperçu du premier résultat de 425 × 425. Aucun enregistrement de test, aucune image privée envoyée.


### Recherche par fichier et préchargement

29 décembre 2026. Charles observe que sur la V1.3.0-web.7 « Avec le fichier » s’arrête à l’accueil du moteur. La recette précédente a inclus un appui sur Upload ou l’appareil photo du site, puis le bouton d’import. Ces gestes supplémentaires n’étaient pas attendus. La recette physique de la recherche par adresse reste positive. Conserver le consentement avant de remettre la copie.

Sources des formulaires : [TinEye](https://help.tineye.com/article/265-how-does-tineye-work), [Google Images](https://support.google.com/websearch/answer/1325808?hl=fr) et [page de recherche française](https://www.google.com/imghp?hl=fr). Sur Chrome Mac, observation du bouton « Rechercher par image » puis du champ encoded_image. Vérification du déclenchement de la navigation vers Lens avec le profil de test hors connexion avant toute insertion. TinEye a affiché une page de contrôle du navigateur sur le Mac. La recette locale sur deux formulaires synthétiques dans Chrome vérifie que le JPEG sélectionné est transmis intact au champ FileList et que les événements sont reçus dans l’ordre.

V1.3.0-web.8 de développement (54), essai intermédiaire sur le Galaxy S25 avec le logo public du W3C. TinEye a renvoyé 14 résultats directement après accord. Sur la page de Google, la commande de l’appareil photo était visible sans que le champ d’import apparaisse. Sur le Mac, le même bouton peut être rendu avant que l’action soit prête. Le développement web.9 prévoit des tentatives espacées et bornées tant que la fenêtre Lens et le champ d’image sont absents. Aucune répétition de l’envoi. Validation finale du S25 réservée à Charles.

V1.3.0-web.9 (55), 29 décembre. Tests locaux réussis (9 transformations, 63 Romcal, 143 JavaScript, 5 Python et contrôles JVM dont WebSourceTest), contrôle du paquet et lint terminés. Vérification du certificat de signature unique selon l’empreinte du projet. Mise à jour locale sur le S25, empreinte SHA-256 du paquet installé identique à l’APK signé. En-tête et Préférences → À propos contrôlés. Les essais physiques de la recherche sur cette version reviennent à Charles. Les 14 réponses TinEye concernent uniquement l’essai intermédiaire de web.8. Les contrôles de formulaire locaux ne préjugent pas de la réponse des services sur le téléphone. Délai de veille initial de 60 secondes relu après fermeture de la session.


### Confirmation de la recherche depuis un album

29 décembre 2026, V1.3.0-web.9. Charles signale un retour à l’écran principal ou un arrêt de Fond liturgique depuis Aujourd’hui → saint Thomas Becket → aperçu de verrouillage → sélection de l’unique entrée → Source et recherche inversée → Lens ou TinEye avec le fichier. Le journal Android du S25 contient trois arrêts du processus privé :browser. Même pile dans WebImportActivity.onCreate, ligne 220, puis prepareSearch, ligne 419 : ArithmeticException lors de la division par inSampleSize. La valeur initiale était nulle. L’exception survenait avant l’accord et avant toute requête de recherche. Le conseil de vider le cache ne corrige pas ce défaut.

Le premier essai intermédiaire de web.8 avait utilisé une vignette 72 × 48, sous le seuil de réduction. Le calcul du rééchantillonnage ajouté en web.9 s’appliquait aussi aux grandes copies. L’essai du transfert et les tests de formulaires ne couvraient pas la construction de ce dialogue Android depuis une association existante. Charles souhaite juger la vignette après correction. Conservation de cette vignette pour la recette et précision du message de confirmation.

V1.3.0-web.10 (56). Le chemin album décode la copie temporaire sur le worker. Le chemin Web réutilise son bitmap courant. La fenêtre reçoit un aperçu déjà prêt. Vérifications du facteur strictement positif, de la taille des vignettes et des deux points d’entrée, y compris les petites images, les grandes copies portrait et paysage et les valeurs invalides. Aucun envoi à un moteur nécessaire pour cette correction.
Livraison du 29 décembre. Workflow local : 9 tests du transformateur, 63 Romcal, 144 JavaScript, 5 Python et tests JVM réussis dont 19 contrôles de StoragePolicy. Compilation, lint et signature réussis avec la clé et le certificat épinglés du projet. Mise à jour ADB du Galaxy S25 réussie. Android indique 1.3.0-web.10, code 56. Empreinte SHA-256 du paquet installé identique à l’APK signé. Contrôle du code d’affichage de l’APK avec la version lue via ADB : en-tête et À propos concordants. Téléphone verrouillé après la mise à jour : pas de vérification visuelle de ces deux mentions ni d’essai de recherche par fichier sur cette version. Délai de veille initial de 60 s rétabli et relu. Validation finale des moteurs confiée à Charles.


### Lens depuis un fichier

29 décembre 2026, Galaxy S25. Charles valide TinEye sur web.10 et signale une page vide avec Lens. Il juge la vignette redondante et le texte de confirmation obscur. Reproduction depuis l’aperçu Web avec le [logo public du W3C](https://www.w3.org/Icons/w3c_home.png). Google Images affiche l’appareil photo mais le formulaire reste fermé après dix secondes. Le code pouvait bloquer le clic en présence d’un dialogue masqué ou viser une commande invisible.

V1.3.0-web.11 (57). La sonde ignore les panneaux masqués et attend la première commande visible. Depuis l’album et l’aperçu Web, le choix explicite du service déclenche l’envoi de la copie. Retrait du second aperçu et du dialogue de confirmation. Tests de régression sur les commandes masquées, les chargements tardifs, l’envoi unique et les deux points d’entrée.

Workflow local réussi, dont 144 tests JavaScript, 9 tests du transformateur, 63 tests Romcal, tests JVM et Python, compilation et lint. Signature vérifiée avec le certificat épinglé du projet. Mise à jour ADB et comparaison des empreintes SHA-256 du paquet installé et signé réussies. Version vérifiée dans l’en-tête et dans À propos. Sur ce S25, depuis l’aperçu Web, un seul appui sur « Envoyer l’image à Google Lens » a produit des résultats correspondant au logo dans le navigateur intégré, avec le bouton Images. Seul le logo public a servi à la recherche. Validation finale depuis l’album confiée à Charles. Délai de veille restauré et relu à 60 s.

## 29 décembre 2026 — V1.3.0

### Recherche inversée et actions de l’album

Charles valide sur le Galaxy S25 en V1.3.0-web.11 tous les modes depuis « Plus grand… » et « Source et recherche inversée ». La recette Lens depuis l’album est terminée. Il demande que la commande reste en place au changement de sélection.

La V1.3.0 (58) reprend les changements de la branche Web depuis la V1.2.0 de main. Le bouton de recherche inversée reprend la règle de « Cadrer ». Un test vérifie l’état initial et la transition entre zéro, une, deux, une puis zéro image sélectionnée.

Compilation locale, lint et tests réussis, dont 145 tests JavaScript Android, 9 tests de transformation, 63 tests Romcal, tests JVM et 5 tests Python. Signature vérifiée avec le certificat unique épinglé. Mise à jour du S25 par ADB depuis web.11. Le gestionnaire de paquets indique 1.3.0 (58) et l’empreinte SHA-256 du paquet installé correspond à l’APK signé. Le code de l’en-tête et de la fenêtre À propos extrait de l’APK a été exécuté avec la version du paquet. Le contrôle a donné « V1.3.0 » et « Version 1.3.0 ». Le téléphone était verrouillé, le rendu du bouton sur cette version reste à observer lors de l’usage.

## 29 décembre 2026 — V1.3.1, vocabulaire des images

« Image » couvre les œuvres, les reproductions et les images personnelles. Harmonisation des libellés, messages natifs et Web, textes accessibles, outil de revue et documentation active. Les noms des sélecteurs, la clé de liste des albums, les contrats d’import et les archives sont conservés. Le test d’album vérifie la relecture du format existant et les erreurs de sélection.

Compilation locale, lint et signature vérifiée avec le certificat épinglé, 146 tests JavaScript Android, 63 tests Romcal et contrôles JVM et Python réussis. APK intermédiaire conservé sur le Mac. Charles souhaite intégrer l’essai d’une minute dans la même livraison publique et effectuer lui-même tous les essais sur le téléphone. La V1.3.1 reste une étape de développement.

## 29 décembre 2026 — V1.4.0, essai des fonds pendant une minute

Charles souhaite pouvoir consulter une autre date ou rechercher sans appliquer automatiquement le fond. Le bouton d’essai remplace les cases dans ces deux vues. Le retour recalcule le jour à l’échéance et lit les préférences persistantes des deux écrans. La notification et les widgets restent sur le vrai jour, tandis que le titre incrusté fait partie du rendu essayé. Charles effectue lui-même tous les essais sur le téléphone. La V1.3.1 et cette fonctionnalité font l’objet d’une seule préparation de release GitHub.

Le workflow local de la V1.4.0 (60) a réussi, avec lint Android, 148 tests JavaScript Android, 9 tests du transformateur, 63 tests Romcal, tests Python et contrôles JVM dont 13 sur la planification. Cas automatisés ajoutés : consultation par date ou recherche, deux écrans et quatre combinaisons d’usage, cadrage et héritage, rotation, fin à la minute, arrêt manuel, premières vêpres, reprise tardive et redémarrage simulé. Le certificat unique de l’APK signé correspond à l’empreinte du projet. Les ressources embarquées ont été comparées aux sources. Exécution du JavaScript extrait de l’APK avec son nom de version, en-tête V1.4.0 et À propos Version 1.4.0 vérifiés sur le Mac.

Mise à jour ADB du Galaxy S25 réussie. Android indique 1.4.0 (60). L’empreinte SHA-256 du paquet installé et celle de l’APK signé correspondent : fceb81f671ae2f2b2835ede9380eac14629320e24ec815248df3135dd5a548e8. Aucun lancement automatique après installation. Charles se charge des essais fonctionnels sur le téléphone. Notes préparées pour une release unique depuis la V1.0.0, incluant la nouvelle permission Internet pour les fonctions Web facultatives.

Charles a validé la V1.4.0 sur le S25 et demandé sa publication, sans détailler les résultats par scénario. Le 29 décembre 2026 à 20 h 57 UTC, le [brouillon V1.4.0](https://github.com/Selrak/LiturgicalWallpaper/releases/tag/v1.4.0) a été publié comme dernière version stable. Le tag v1.4.0 désigne le commit 3e0d619. Le téléchargement public a renvoyé un APK identique à celui installé sur le S25 (SHA-256 ci-dessus). Le certificat de signature a été revérifié avant publication.

## 30 décembre 2026 — V1.4.1, couleur de l’essai

Charles demande de réserver le thème de la sélection à l’essai d’une minute et de supprimer le réglage de suivi de la sélection. Après avoir repéré la commande existante, il confirme le libellé « Arrêter l’essai ». Prévoir également à très basse priorité trois pistes de couleur sur le téléphone, documentées dans la feuille de route.

V1.4.1 (61), contrôles sur le Mac du 30 décembre 2026. Tests du thème du jour malgré la consultation, application et maintien de la couleur choisie pendant un essai, reprise dans une nouvelle WebView, passage des premières vêpres, retour anticipé et échéance. Migration de l’ancienne préférence dans les deux états sans perte des autres options. Workflow local réussi : 148 tests JavaScript Android, 63 tests Romcal, 9 tests du transformateur, 5 tests Python, contrôles JVM, compilation, lint et signature avec le certificat épinglé. Nom de l’APK vérifié et code embarqué exécuté avec le versionName lu dans le paquet : en-tête V1.4.1 et À propos Version 1.4.1. Recette sur téléphone réservée à Charles.

Le 30 décembre 2026, mise à jour ADB de la V1.4.0 vers la V1.4.1 (61) sur le Galaxy S25. Le gestionnaire de paquets confirme la version et le code. L’empreinte SHA-256 du paquet installé est identique à celle de l’APK signé (db236d1fe62ef4be565ddd0bd50745aeeb117dd86e12c2593a0638e9122f5e6c). Aucune interaction avec l’interface du téléphone. Charles effectue les essais physiques.

**Recette physique du 30 décembre 2026 — Galaxy S25, V1.4.1 (61).** Charles confirme « Tout bon ! » après les trois parcours proposés. La préférence de suivi du thème a disparu. La consultation par date ou recherche garde la couleur du jour. Pendant l’essai, la couleur de la célébration essayée reste affichée malgré un autre choix et la réouverture de l’application. « Arrêter l’essai » et l’expiration de la minute rétablissent le thème du jour. Validation globale de Charles, sans réserve signalée. Le passage des premières vêpres pendant l’essai reste couvert par les tests automatisés.

## 30 décembre 2026 — V1.4.2, dernière image active de la rotation

Sur le Galaxy S25 en V1.4.1, Charles a choisi A en mode fixe puis est passé en rotation quotidienne et a masqué A dans un album lié de deux images. A cumulait l’œil barré et « En cours ». Les deux aperçus et les deux fonds pendant l’essai montraient A. Au retour, A restait masquée et en cours.

Reproduction sur le Mac dans `android/album.test.cjs` avant correction. Quand une seule entrée restait active, `currentPhoto` consultait le choix fixe mémorisé car la rotation n’avait plus à avancer. La V1.4.2 réserve ce choix au mode fixe et lit la séquence filtrée pour tous les modes de rotation. Les albums existants bénéficient de la correction sans migration des données.

Les 22 tests d’album passent, dont la relecture de l’album lié, les deux écrans, l’héritage, l’essai, les ordres séquentiel et aléatoire et le retour au mode fixe. Workflow local réussi, dont 149 tests JS Android et le contrôle de version dans l’en-tête et À propos. APK signé vérifié avec le certificat épinglé, puis installé via ADB sur le S25. Android confirme la V1.4.2 (62) et l’empreinte SHA-256 de l’APK installé correspond au fichier du Mac.

Le 30 décembre 2026, Charles confirme sur le Galaxy S25 en V1.4.2 que le défaut de sélection de l’image masquée est corrigé (« Oui c'est réparé »).

**Masquage de la dernière image et réactivation — Galaxy S25, 30 décembre 2026, V1.4.2 (62).** Charles valide les cinq étapes dans l’album lié en rotation quotidienne. Après masquage de B, A et B portent l’œil barré, aucune image ne porte « En cours » et l’album signale son inactivité. Les deux aperçus affichent l’avertissement. Pendant l’essai d’une minute, Charles observe le PIP. Après l’arrêt de l’essai et la réactivation de B seule, l’avertissement disparaît, A reste masquée et B retrouve la mention « En cours ». Les deux grands aperçus montrent B.

## 30 décembre 2026 — V1.4.3, confirmations des albums et du cadrage

Charles a choisi de passer des recettes aux dialogues intégrés à l’application. La vérification des deux cadrages indépendants d’un album lié reste ouverte. La V1.4.3 (63) utilise une fenêtre modale HTML pour lier ou délier les albums, en retirer des images, effacer les repères et quitter un cadrage modifié. Elle couvre aussi le remplacement d’un brouillon par un partage, le retrait des liens et la transmission d’une copie ou d’une adresse depuis un album. Les fichiers d’origine sont conservés au retrait. Le bouton de poursuite du cadrage reçoit le focus. Retour annule la question au premier plan.

Sur le Mac, le workflow local a réussi, dont 154 tests JS Android et les contrôles de version dans l’en-tête et À propos. Dans Chrome avec une fenêtre de 360 × 720, vérification du dialogue réel isolé avec sa feuille de style : focus sur « Continuer le cadrage », isolation du contenu sous-jacent, annulation et retour du focus, lien long et validation explicite. Signature vérifiée avec le certificat épinglé, puis comparaison des quatre ressources d’interface avec celles de l’APK. Mise à jour ADB du Galaxy S25 de la V1.4.2 (62) vers la V1.4.3 (63) réussie. Android confirme la version et le SHA-256 du paquet est identique à celui du Mac.

Le 30 décembre 2026, Charles valide sur le Galaxy S25 les dialogues intégrés des albums et du cadrage en V1.4.3, y compris l’annulation par Retour (« Oui validé »).

## 30 décembre 2026 — V1.4.4, confirmations des préférences et des fonds personnels

Charles a validé sur le Galaxy S25 le premier lot de confirmations. Les huit appels restants à `confirm` ont été remplacés dans l’interface locale : choix d’un fond personnel, reconnaissance des deux fonds après interruption, restauration et retour à l’état précédent, nettoyage, réunion des doublons, optimisation et programmation du test des fonds. L’écran de retour indique la date de la sauvegarde de sécurité. L’optimisation conserve le verrouillage du stockage pendant la décision. Un refus ou un plan vide entraîne l’abandon du calcul et la suppression des fichiers préparés par Android.

Les tests ciblés couvrent les effets de validation et d’annulation, la disparition de la sauvegarde, le changement de statut des fonds personnels pendant la question, les plans d’optimisation vides et le gain mesuré. Les opérations natives sont simulées dans ces tests. Sur le Mac, les 165 tests JavaScript de l’application passent, ainsi que le workflow Android et le suivi de la version dans l’en-tête et À propos. Dans une fenêtre Chrome de 360 × 720, vérification des dialogues sur les neuf parcours avec les ressources réelles et un pont Android simulé : focus initial sur « Annuler », absence de débordement horizontal et fermeture par le gestionnaire Retour.

Certificat de l’APK conforme à l’empreinte épinglée. Ressources app.js, index.html et style.css identiques à celles du projet. Mise à jour ADB de la V1.4.3 (63) vers la V1.4.4 (64) sur le Galaxy S25. Android confirme la version et l’empreinte SHA-256 du paquet installé correspond à l’APK signé sur le Mac.

Le 30 décembre 2026, Charles valide sur le Galaxy S25 les six confirmations accessibles en V1.4.4 (64) : choix du fond personnel, restauration d’une sauvegarde, nettoyage des orphelins, réunion des doublons, optimisation des copies et programmation du test des fonds. Deux boutons étaient absents : confirmation des deux fonds personnels après interruption (nº 2) et retour à l’état précédent après restauration (nº 4). Ces deux dialogues restent à observer si le cas se présente. Cette validation porte sur les confirmations.

## 30 décembre 2026 — V1.4.5, couleur des marges du cadreur

Charles a retenu la pipette et la couleur du contour, avec aperçu immédiat, historique et raccourci Noir. Le cadreur enregistre le résultat dans la couleur opaque existante de chaque cadrage. « Voir tout » donne accès à la zone retenue hors écran. La proposition du contour privilégie les jonctions visibles et offre des variantes en cas de contraste. La roue manuelle et la baguette magique restent dans la feuille de route.

Sur le Mac, les dix tests de android/fill.test.cjs couvrent entre autres le rognage, le déplacement au cinquième, les pixels transparents, les bords antagonistes, le repli sur le périmètre, la réponse tardive, l’annulation et les deux cadrages liés. En Chrome sur une mire synthétique, les scripts et le style de l’éditeur avec des données locales simulées ont permis de vérifier l’aperçu, le rejet des bords éliminés, le prélèvement, la reprise du geste, la vue complète, Retour, Appliquer, Annuler/Rétablir et la bascule des écrans. Contrôles de largeur des commandes à 320, 360 et 412 px CSS. Les outils restent à apprécier sur les œuvres et au toucher sur le S25.

Workflow local réussi, dont 175 tests JS Android, contrôle de version dans l’en-tête et À propos, compilation et vérification du certificat épinglé. Les quatre ressources index.html, style.css, app.js et fill-model.js correspondent à celles de l’APK signé. Mise à jour ADB du Galaxy S25 de la V1.4.4 (64) vers la V1.4.5 (65). Identité SHA-256 du paquet installé vérifiée. Installation sans ouverture de l’application. Essais fonctionnels sur téléphone laissés à Charles.

Le 30 décembre 2026, Charles confirme sur le Galaxy S25 la validation des outils de remplissage de la V1.4.5 (65) : « testé, Validé ». Retour global pour la pipette et la couleur du contour.

## 30 décembre 2026 — V1.4.6, ajustement manuel et aperçu du remplissage

À la demande de Charles, la palette peut s’effacer pendant la recherche d’une teinte. Le bouton Aperçu laisse uniquement Reprendre sur le fond, avec le même point à la pipette et la même nuance en reprenant. Un appui sur le fond dans la roue permet aussi de voir le résultat. Pendant un prélèvement, ce geste continue de prélever. Le bouton Avant restaure la teinte proposée au départ de la roue. L’historique garde une action par couleur appliquée.

**Choix de la roue.** Après une première implémentation avec les dégradés CSS et un curseur HTML, Charles a demandé quelles parties avaient été réécrites. Examen de la [documentation de iro.js](https://iro.js.org/guide.html), de son [API](https://iro.js.org/colorPicker_api.html) et du [dépôt](https://github.com/jaames/iro.js). La bibliothèque propose des outils HSV et une distribution locale (MPL-2.0, environ 9 Ko minifiée et compressée selon le projet). Choix retenu pour cette livraison : garder le rendu CSS, le curseur natif et la gestion locale des coordonnées et conversions. Le cadreur gère lui-même les états Avant/Après, le pointeur interrompu, la reprise de la pipette et les historiques. Aucun module tiers ajouté.

**Mac.** Les 179 tests JavaScript Android passent, dont 14 tests du remplissage. Les nouveaux cas couvrent notamment 4 096 valeurs de la grille RVB, les tons très sombres, le noir, les gris, les couleurs pures, l’annulation du geste et la reprise avant application unique. Sur une mire locale dans Chrome, avec les fonctions du cadreur et des données Android simulées, contrôle du glissement, de la luminosité, de la comparaison, de l’inspection et de la reprise depuis la pipette en vue complète. Lors d’un redimensionnement simulé pendant l’aperçu, le marqueur a été recentré de moins d’un pixel CSS sur le même pixel source. Contrôle du panneau aux largeurs de 320, 360 et 412 pixels CSS.

**Livraison locale.** Workflow commun réussi. Les tests de version contrôlent l’en-tête et À propos avec la même valeur Android. Signature vérifiée par le certificat épinglé, puis comparaison des quatre ressources app.js, fill-model.js, style.css et index.html avec le paquet. Sur le Galaxy S25, ADB confirme la mise à jour de la V1.4.5 (65) vers la V1.4.6 (66). SHA-256 installé identique à l’APK signé sur le Mac. Contrôle visuel sur l’appareil laissé à Charles.

Le 30 décembre 2026, Charles valide la V1.4.6 sur son Galaxy S25 (« testé validé »). La recette de l’ajustement manuel et de l’aperçu est close.

## 30 décembre 2026 — V1.4.7, baguette magique et commandes du cadreur

À la demande de Charles, la baguette magique reprend les critères de la feuille de route et réutilise l’échantillonnage local et le classement perceptuel du contour. Elle analyse la composition entière visible. L’aperçu conserve un bouton Reprendre à opacité réduite (62 % au repos), déplaçable. Couleurs passe juste après l’aimant. Verrouillage et Accueil se trouvent dans la rangée basse des cadrages liés.

**Contrôles sur le Mac.** Les tests de non-régression couvrent les surfaces dominantes, les bords, le rognage et la translation, l’opacité, les couleurs neutres, l’ambiguïté, la correction dans la roue, la capture du doigt, les bornes, le clic après glissement et l’ordre des commandes. Deux cas ont conduit à écarter davantage les couleurs presque invisibles et à conserver une teinte qui occupe une forte proportion de la surface même si elle est éloignée du bord. Chrome sur mire a révélé que le bouton Reprendre s’étirait après glissement vers la gauche. Correction par largeur intrinsèque. Nouvelle mesure de taille et de position, reprise de la teinte, affichage des menus et des commandes en cadrage et rognage. Les essais ont aussi mis en évidence une différence de largeur de deux pixels pour l’aimant sur les écrans de 240 et 260 pixels CSS, corrigée. Répartition égale et sélecteur centré vérifiés sur douze largeurs de 240 à 820 px CSS. Contrôle du parcours couleur de 280 à 820 px CSS. Sur JavaScript, 186 tests Android réussis.

**Livraison locale.** Le workflow commun contrôle l’en-tête et À propos, compile puis vérifie la signature avec le certificat épinglé. Les quatre ressources index.html, style.css, app.js et fill-model.js correspondent aux sources. Mise à jour ADB du Galaxy S25 de la V1.4.6 (66) à la V1.4.7 (67). Android confirme la version et le SHA-256 de l’APK installé correspond au fichier du Mac. Charles conserve la vérification physique et l’appréciation des teintes sur ses images.

Charles valide la V1.4.7 sur le Galaxy S25 le 30 décembre 2026 (« Validé »). La recette des nouveautés du cadreur est close. Le bouton de soutien volontaire est ensuite inscrit à la feuille de route avec une priorité moyenne. La journalisation d’usage sur accord préalable, les mises à jour automatiques et les nouveautés de chaque version en français sont de priorité basse.

## 31 décembre 2026 — V1.4.8, détection des repères sur capture

Charles souhaite reprendre l’extraction automatique et autorise une installation d’essai par ADB. Le prototype V0.11.1 utilisait un service d’accessibilité. La cause exacte du refus de Play Protect reste inconnue. Cette version exploite la capture de référence déjà gérée par l’éditeur et conserve le tracé manuel. Aucune permission supplémentaire.

**Contrôles sur Mac.** Workflow commun réussi, 193 tests du lot applicatif passés. Deux mires JPEG synthétiques de 1080 × 2340 dans Chrome donnent quatre propositions au verrouillage et cinq à l’accueil. Annuler conserve le rectangle manuel dans les deux cas. Contrôle du pictogramme à 26 px et agrandi.

**Livraison locale.** APK signé avec le certificat épinglé, installé par ADB sur le S25 en mise à jour de la V1.4.7. Version 1.4.8, code 68 et empreinte SHA-256 identique sur Mac et téléphone. Charles effectue les essais fonctionnels sur son téléphone.

## 31 décembre 2026 — essai V1.4.9-oneui.1 sur la branche essai/reperes-one-ui

Retour de Charles sur V1.4.8. Accueil peu utilisable, trois oublis sur vingt-cinq et des rectangles approximatifs. Sur le verrouillage, seuls l’horloge et la date sont probantes, avec des faux positifs dus au tableau. Notifications et raccourcis téléphone et appareil photo absents. Une seule zone pour les notifications suffit.

Reprise à sa demande de la piste native en application d’essai distincte. L’activation d’accessibilité reste manuelle. L’API LauncherApps énumère des activités lançables, les positions dépendent de ce que le lanceur et le système publient dans l’arbre. Le lanceur est résolu via CATEGORY_HOME. La reconnaissance des notifications par identifiant de vue nécessite une validation One UI.

Contrôles sur Mac. Une comparaison dans Chrome a détecté 6 px de différence de largeur entre les commandes des deux éditeurs. Après correction, les dimensions mesurées à 360 px sont de 52 × 46 px pour les quatre boutons. Même géométrie des flèches, même opacité, déplacement d’une commande inactive simulé avec enregistrement de l’emplacement. Tests sur rectangles synthétiques, regroupement des notifications et annulation. Workflow complet, lint et signature réussis. APK 1.4.9-oneui.1 installé par ADB à côté de la V1.4.8, code 69 et empreinte SHA-256 vérifiés sur le S25. La compilation et le lint de la variante standard ont ensuite réussi. Contrôle croisé des deux APK sur le manifeste, les classes DEX et la ressource XML du service. Seule la variante .oneui embarque le service et sa déclaration. Charles garde la main sur les réglages d’accessibilité et les essais physiques.

## 31 décembre 2026 — V1.4.10-oneui.2, retour des réglages

Charles confirme que le bouton de la première variante permettait d’activer l’accessibilité. Après cette étape, l’application ignorait les appuis. Échec sur les deux écrans, aucun résultat géométrique à interpréter. Les flèches et leur déplacement sont validés.

Cause établie dans l’éditeur : le chargement bloquait Lire One UI avec les autres commandes et le message s’effaçait au bout de 3,5 secondes. L’origine d’une éventuelle absence de réponse de One UI reste à établir. La deuxième variante attend une commande de mesure explicite après activation, réinterroge le service au retour des réglages et offre un arrêt immédiat.

Tests Node sur le code de l’éditeur et le pont simulé. Accueil et verrouillage, confirmation, résultat, annulation pendant la mesure, expiration sans réponse et rejet d’une ancienne requête. Contrôle complémentaire avec Chrome à 360 px sur Mac, clics sur le vrai bouton de l’éditeur et pont simulé. Activation… → Mesurer → Arrêter → Lire One UI. Compilation locale, lint, 199 tests applicatifs réussis et certificat unique vérifié. Mise à jour ADB du seul paquet .oneui sur S25, code 70 et empreinte SHA-256 contrôlés. La version principale installée reste la V1.4.8. Charles assure les essais physiques.

## 31 décembre 2026 — V1.4.11-oneui.3, réutilisation des mesures validées

Charles valide la V1.4.10-oneui.2. La mesure One UI donne satisfaction. Il signale les rectangles contigus sur les icônes de l’accueil. Les dimensions proviennent de getBoundsInScreen et la sélection privilégie la cellule cliquable. Les marges visuelles restent à étudier en gardant la géométrie d’origine disponible.

Charles souhaite retrouver la dernière géométrie et sa date sans quitter l’éditeur, ou afficher l’écran pendant trois secondes à défaut. Il conditionne une activité persistante aux conséquences de diffusion hors Play Store. La déclaration d’accessibilité est un critère de risque documenté par Google pour les installations depuis Internet. Conservation locale du dernier relevé ponctuel par écran. L’activation et la recette physique sont réservées à Charles.

Tests sur Mac avec données synthétiques : réouverture sans nouvelle demande, séparation accueil et verrouillage, annulation de la proposition, oubli indépendant des repères édités, format incompatible et échec de renouvellement. Chrome à 360 px avec le code de l’éditeur et un pont simulé a réaffiché le rectangle daté avec un seul appel de mesure sur les deux ouvertures. 201 tests applicatifs réussis, build et lint réussis. APK signé et vérifié, mise à jour ADB du seul essai, versionCode 71 et SHA-256 relus sur le S25.

Feuille de route mise à jour sur les fenêtres de choix, Retour Android et la navigation Web, la source des partages entrants, Ajuster pour les nouveaux cadrages, les actions de l’album et les retraits horizontaux.

## 31 décembre 2026 — V1.4.12-oneui.4, marges des icônes et diffusion en deux éditions

Charles valide la V1.4.11-oneui.3 sur les trois points de mesure. Il souhaite une seule activation, une lecture sur demande et des marges pour les interstices entre les icônes. Il retient un identifiant public commun aux deux APK et un essai local indépendant. L’installation hors Play Store prime sur l’option d’actualisation automatique. Chaque nouvelle demande cesse après 60 s ou à la fin de la lecture. Le masque des événements passe à zéro au repos. L’activation d’accessibilité reste sous le contrôle de Charles.

Le S25 annonce une activité pour la fiche individuelle et les réglages généraux lors des résolutions d’intentions ADB. Le comportement effectif du raccourci reste à valider par Charles. Les repères du lanceur privilégient les cases accessibles cliquables. Les limites des dessins peuvent être plus étroites. Les marges s’appliquent après la mesure. L’autre présentation proposée par Charles, icônes conventionnelles en bandeau inférieur, reste une étude de priorité basse. La convention Material pour les confirmations simples passe en décision de priorité élevée.

Contrôles Mac. 205 tests applicatifs, compilation, lint, certificat unique et contenu APK vérifiés. Dans Chrome, une grille de quatre cellules sur mire et un pont simulé permettent de prévisualiser puis appliquer les marges à 12 %. Les tests protègent l’annulation, le retour à zéro et les cellules retouchées manuellement. La mise à jour locale ADB de la seule variante .oneui est vérifiée sur le S25 en code 72 avec SHA-256 identique. Aucune modification de l’activation par ADB.

Pour les futures releases, compilation Java et inspection des manifestes fusionnés des deux éditions publiques sur Mac, même identifiant et même code. Le service est absent dans la classique et présent dans la complète. Le script de création des deux brouillons a été testé hors ligne avec une commande gh factice sur cinq jeux de fichiers. Préparation et publication réelles sur GitHub à effectuer lors d’une livraison publique décidée par Charles.

## 31 décembre 2026 — V1.4.13-oneui.5, marges en haut et en bas de l’accueil

Recette utilisateur de V1.4.12-oneui.4 sur S25. L’entrée d’accessibilité mène à une liste ou une autre page. La seconde lecture fonctionne après une minute sans repasser par les réglages. Charles valide le curseur, le retour à zéro et l’annulation. Le réglage à 16 % lui convient. Deux cellules du premier rang et quatre raccourcis de la dernière ligne ont été ignorés. Adoption du libellé « Marges des icônes » pour toutes les mentions de ce réglage.

Le détecteur demandait un triplet consécutif à pas régulier. Un binôme seul échouait donc systématiquement. Des cases de favoris plus petites ou plus espacées pouvaient également être exclues. Les mesures d’origine et les choix du profil restent distincts. Reprise des cellules brutes et du groupe déjà réglé en une action réversible. L’absence d’un rectangle dans les données d’Android ne peut être compensée par les marges.

Tests sur Mac. 209 tests applicatifs réussis, dont 41 pour les repères. Tests de paires, rangées discontinues, anciennes cases à zéro et mesures déjà à 16 %, widgets, protection d’une retouche individuelle et libellé visible et accessible. Chrome à 360 × 780 px sur mire synthétique et pont simulé propose onze cases sur douze, incluant la rangée de deux et les quatre favoris à pas variable. Le widget conserve sa largeur. Retour à zéro, réapplication à 16 % sans cumul puis application contrôlés. Les coordonnées de la page personnelle restent à vérifier par Charles.

APK local complet signé et vérifié avec le certificat épinglé, version 1.4.13-oneui.5, code 73. Mise à jour ADB de la seule installation .oneui sur le S25 identifié, contrôle SHA-256 commun entre le Mac et le téléphone. La version principale du S25 reste en V1.4.8.

## 31 décembre 2026 — V1.4.14-oneui.6, Accueil et annulation de la couleur

Charles valide à 16 % les marges de la V1.4.13 sur le Galaxy S25. Il signale un retour à Toutes les applis lors d’une mesure et la fermeture du panneau des couleurs depuis Ajuster.

Le lancement du paquet d’accueil par MAIN et CATEGORY_HOME pouvait retrouver le tiroir. Passage à [la commande système Accueil](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService#GLOBAL_ACTION_HOME), une fois sur confirmation. Vérification de l’identité de la fenêtre pendant la stabilisation. La distinction des vues du lanceur reste à vérifier sur One UI. Annuler et Retour remontent d’un niveau en restaurant la couleur d’entrée dans la roue.

Contrôles locaux réussis sur Mac avec 215 tests Node de l’application, 9 tests de transformation, 63 tests Jest, 10 tests Python, compilation et lint. Dans Chrome, Annuler et le gestionnaire de Retour depuis le noir rétablissent successivement #B03070 dans les outils puis #102030 dans le cadreur, avec retour du focus sur Ajuster puis Couleurs.

APK complet signé avec la clé stable, code 74, installé par ADB sur le S25. Empreinte SHA-256 vérifiée. Désactivation ciblée du service .oneui et contrôle des autres services à la demande de Charles. Le paquet principal reste en V1.4.8. Essais fonctionnels sur téléphone confiés à Charles.

## 31 décembre 2026 — V1.4.15-oneui.7, orientation dans les réglages Samsung

Sur V1.4.14, Charles confirme sur S25 l’activation manuelle, la sortie du tiroir vers Accueil, les rectangles de la bonne page et tout le parcours Annuler et Retour depuis Ajuster. L’entrée dans les réglages s’arrête sur Accessibilité.

Vérifications ADB en lecture seule sur le S25. Le gestionnaire de paquets indique que la fiche de détail exige OPEN_ACCESSIBILITY_DETAILS_SETTINGS (signature ou installateur, voir [Android](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android17-release/core/res/AndroidManifest.xml)). Le menu Samsung utilise la clé accessibility_installed_services dans sec_accessibility_settings.xml. La nouvelle version transmet cette clé aux réglages et rappelle le chemin par un message bref. L’effet visuel de cette indication facultative et le passage au second menu restent à apprécier sur le S25.

Contrôles réussis, 215 tests Node de l’application, 9 tests de transformation, 63 tests Jest, 10 tests Python, compilation et lint. APK complet signé avec le certificat stable, code 75. Installation ADB sur S25, empreinte SHA-256 identique, service d’essai désactivé pour la prochaine activation manuelle.

## 31 décembre 2026 — tests automatiques sur émulateur

Décision de Charles : tester d’abord et automatiquement sur émulateur, et rendre l’émulateur disponible pour tous les projets du Mac. Elle remplace la règle « sans émulateur Android pour l’instant ». Image AOSP Android 17 (API 37.0, arm64), retenue plutôt que l’image Google APIs parce que la licence du SDK déjà acceptée la couvre. Aucun changement de l’application, pas de nouvelle version.

Essais sur l’APK V1.4.15-oneui.7 :

- Exécution avec l’émulateur déjà démarré : 9 tests sur 10 réussis, dont les pixels des deux écrans, l’essai et son arrêt, la tâche du jour et la notification. Dans le dixième, le fond personnel est bien revenu à la fin de l’essai, mais par l’interface restée en mémoire et non par la tâche Android attendue. Le test ferme désormais le processus.
- Exécutions suivantes à froid, processus fermé : retour non observé dans le délai du test. Cause établie avec `dumpsys alarm` : Android 17 accorde à l’alarme de cette tâche une fenêtre de 45 s. L’essai peut donc durer jusqu’à environ 105 s quand l’application est fermée. Une mesure directe a donné un retour 2 à 3 s après l’échéance. L’état du planificateur relevé lors d’un échec montrait la tâche encore en attente 38 s après. Le délai du test tient compte de cette fenêtre.
- Plusieurs exécutions ont été interrompues par la veille du Mac, capot fermé, qui fige l’émulateur.
- **Exécution finale, à froid, Mac ouvert : 10 tests sur 10 réussis** en 2 min 13 s.

Limites : l’enchaînement complet d’`install-local.sh` n’a pas été exécuté ; seul le choix du téléphone a été vérifié sur des listes ADB simulées. La fenêtre de 45 s n’a pas été mesurée sur le S25.

## 1er janvier 2027 — V1.5.0, deux éditions sur émulateur

Charles demande la préparation de la V1.5.0 et sa fusion locale sur `main`, sans envoi sur GitHub ni installation sur le S25. L’édition complète devient le build habituel, sous l’identifiant public. L’identifiant d’essai `.oneui` et le script de remise à zéro de son service sont retirés. Les albums de l’application d’essai n’étaient que des tests, sans reprise à prévoir.

Compilation locale des deux éditions (versionCode 76) avec les tests, le lint, le contrôle d’édition et la signature épinglée. Installations successives sur l’émulateur Android 17 : V1.4.0 publique, V1.5.0 classique, complète, puis classique. Albums, cadrages, repères, préférences, notification et octets des images sont restés identiques.

**Correction de l’explication du 31 décembre sur la fin d’essai.** La fenêtre de 45 s de l’alarme n’explique pas les retours manqués. Relevé toutes les 12 s : l’alarme part peu après l’échéance, mais JobScheduler laisse la tâche en attente. Le retour n’était pas fait après 5 minutes.

- Application laissée à l’accueil : retour en 61 à 62 s, effectué par l’interface encore en mémoire.
- Processus fermé par `am kill`, émulateur inactif : retour bloqué, puis exécuté 2 s après l’ouverture des Réglages.
- Une variante sans échéance maximale reste bloquée trois fois sur trois. Elle est abandonnée.

La planification est la même qu’en V1.4.0. L’application n’est pas modifiée : Charles accepte une durée imprécise. Le test distingue maintenant les deux cas. Sur le S25, le journal de l’application V1.4.8 montre les passages de minuit et des vêpres exécutés avec 0 à 4 minutes de retard. Il ne contient aucun retour d’essai application fermée.

**Partage pendant un changement de palette.** Android 17 retarde la nouvelle palette jusqu’à la transition suivante et recrée alors l’interface. Un partage reçu à cet instant perd sa fenêtre. Le test passe d’abord par l’accueil. Le cas n’a pas été cherché sur le S25.

Résultat final sur les deux APK signés : 11 tests sur 11 pour la classique, 11 sur 11 pour la complète, 4 sur 4 pour les mises à jour. Non fait : installation sur le S25, essai de Play Protect, workflow GitHub de préparation des brouillons, enchaînement complet d’`install-local.sh`.

## 1er janvier 2027 — Sauvegarde, rotation et widgets sur émulateur

Charles retient la répartition durable : règles et cas particuliers dans les tests unitaires rapides, peu de tests complets sur émulateur. Il demande d’y ajouter la sauvegarde, la rotation des albums et les widgets de l’accueil.

**Perte d’albums à la restauration, trouvée par le nouveau test.** Après effacement des données puis restauration du ZIP, les repères, la rotation et les réglages de notification revenaient, mais la bibliothèque était vide. L’archive contenait bien l’album et ses deux images. Au retour du sélecteur de fichiers, l’interface se rafraîchit et enregistre la bibliothèque qu’elle a en mémoire. Cet enregistrement attend la fin de la restauration sous le verrou commun, puis la remplace et supprime les images devenues inutilisées. Le même parcours existe dans le code des V1.0.0 et V1.4.0. Il n’a pas été reproduit sur ces versions ni sur le S25.

Correction : une page chargée avant la restauration ne peut plus enregistrer bibliothèque ni rotation. Le test de restauration réussit ensuite trois fois sur trois sur l’édition complète.

La V1.5.0 (76) n’avait été ni installée sur le S25 ni publiée. Elle est recompilée sous le même numéro. Les APK précédents de `out/` sont remplacés.

Résultat sur les deux APK signés, Mac ouvert : 14 tests sur 14 pour la classique, 14 sur 14 pour la complète, 4 sur 4 pour les mises à jour depuis la V1.4.0 et entre éditions. Un passage précédent, faussé par la mise en veille du Mac capot fermé, a été interrompu et n’est pas retenu. Non fait : installation sur le S25, essai de Play Protect, brouillons GitHub.

## 1er janvier 2027 — Brouillons GitHub de la V1.5.0

À la demande de Charles, `main` est poussé au commit `c50239f`, puis le workflow prépare les deux brouillons ([exécution 53183579683](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/53183579683), cinq tâches réussies). Les deux APK téléchargés depuis les brouillons ont l’édition, la version 1.5.0 (76) et le certificat attendus. Ils ne diffèrent des APK locaux testés sur émulateur que par les fichiers de signature et `classes2.dex`, dont le code désassemblé est identique. Les APK des brouillons n’ont pas eux-mêmes été lancés sur émulateur. SHA-256 : classique `75f5d82cb7894e76c46c04acbb71fe08327ddf7b1727957080b945a8f90c7f66`, complète `8f557069a3f183a027a7e6205017df2b50373e30b5fdc7cf1a8d8c1d59876c50`. Les notes complètes remplacent le texte court du workflow. Rien n’est publié. Restent l’installation sur le S25, Play Protect et la décision de publication.

## 1er janvier 2027 — V1.5.1 : édition unique et déblocage guidé

**Recette de la V1.5.0 complète sur S25 (Android 17, One UI 9).** Sauvegarde exportée par Charles et contrôlée : 52 albums et 165 photos. Mise à jour depuis la V1.4.8 par ADB avec l’APK du brouillon, puis nouvelle installation par Charles depuis Chrome. Albums et images conservés. Play Protect analyse l’APK et laisse l’installation se faire sans avertissement. Android refuse ensuite « Repères One UI » : « L’accès a été refusé à cette appli ». Après **Autoriser les paramètres restreints** dans la fiche de l’application, le service s’active. Charles confirme que Mesurer fonctionne à l’accueil et au verrouillage. L’application d’essai « Essai One UI » est désinstallée.

**Décisions de Charles.** Une seule release publique, avec la mesure facultative. L’édition classique reste compilable et ne sera publiée que si un blocage est signalé. Déblocage guidé depuis l’application. Essais sur des téléphones autres que Samsung à spécifier (feuille de route). Les deux brouillons V1.5.0 sont à remplacer ; leur suppression attend son accord.

**Limites constatées.** L’application ne peut ni lever la restriction ni lire son état sur Android 17. Elle s’appuie sur la source d’installation et se souvient d’une première connexion du service. L’émulateur reproduit le refus réel quand l’APK est installé avec la source « fichier téléchargé ».

**Tests.** 217 tests JavaScript, 63 Romcal, 9 du transformateur, Python, JVM et lint réussis. Sur émulateur, APK signé V1.5.1 (77) : 14 tests sur 15 au passage complet. Le test des widgets a échoué à cause du test lui-même, puis a réussi trois fois sur trois après correction, sur le même APK. Le passage complet n’a pas été rejoué. Classique : 14 sur 14, le déblocage ne la concernant pas. Mises à jour depuis la V1.4.0 et entre éditions : 4 sur 4. Non fait : installation sur le S25, préparation du brouillon unique sur GitHub.

**Stratégie de test.** Charles trouve longues les 20 minutes de tests, qui couvraient deux éditions dont une non publiée. Il demande un document dédié, tenu à jour, et plusieurs stratégies comparées : [TESTS.md](TESTS.md). Ce contenu est retiré d’ARCHITECTURE.md et d’AGENTS.md. Le choix de la stratégie reste ouvert.

## 1er et 2 janvier 2027 — Règle de test adoptée et émulateur sur GitHub

**Décisions de Charles.** Tests choisis selon l’évènement, comme décrit dans [TESTS.md](TESTS.md#règle-en-vigueur). GitHub deviendrait le choix par défaut s’il était plus rapide que le Mac ; sinon, il sert pour les releases et à la demande.

**Essais, APK V1.5.1 (77), émulateur Android 17 AOSP x86_64, branche `essai/emulateur-github`.**

| Exécution | Organisation | Résultat |
| --- | --- | --- |
| [53209824765](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/53209824765) | 1 suite complète, 3 lots | Complète réussie en 12 min 51 ; un échec dans chacun des 3 lots |
| [53211811607](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/53211811607) | 2 suites complètes, 2 lots | 14 et 13 tests sur 15 ; les 2 lots réussis en 9 min 39 |
| [53214202844](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/53214202844) | 3 passages en 2 lots | 5 lots sur 6, 10 min 44 |
| [53215804245](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/53215804245) | 3 passages en 2 lots | 6 lots sur 6, 10 min 27 |
| [53217138624](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/53217138624) | Workflow commun, APK signé | 2 lots et mise à jour depuis la V1.4.0 réussis, 10 min 58, aucune release créée |

**Causes établies, toutes dans les tests.** Application rouverte pendant qu’Android retirait son ancienne tâche ; demande de fermeture, appui long et choix d’un fichier envoyés une seule fois et ignorés ; test de sauvegarde dépendant d’un autre test. Corrigées et rejouées sur le Mac par zone.

**Non établi.** Au premier essai, Android a fermé l’application, sans réponse depuis 5 secondes à l’ouverture des réglages d’accessibilité. Une fin d’essai a aussi dépassé son délai. Lenteur de la machine supposée. Les délais ont été allongés ensuite ; aucun des deux n’est réapparu.

**Conclusion.** Environ 9 min sur le Mac : il reste le choix par défaut. Non fait : enchaînement jusqu’au brouillon.

## 2 janvier 2027 — Brouillon V1.5.1 et recette du déblocage guidé sur S25

**Brouillon.** [Exécution 53286824159](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/53286824159) au commit `84f9aa7`, 10 min 41 : compilation, signature, 2 lots sur émulateur, mise à jour depuis la V1.4.0, puis création du brouillon. Premier enchaînement complet réussi. APK 1.5.1 (77), certificat attendu, SHA-256 `750ca894c4ee9658288432064ee8c63aeb5730d0a22fe6c72fc974255d9d8ec0`.

**S25, Android 17.** Charles désactive « Repères One UI », puis installe l’APK du brouillon depuis Chrome par-dessus la V1.5.0. ADB confirme le même APK et des données identiques : 53 albums, 166 photos, repères, rotations, notification. Android conserve l’autorisation « paramètres restreints » lors de cette mise à jour. Elle est retirée par ADB (`appops set … ACCESS_RESTRICTED_SETTINGS deny`) pour reproduire une première installation.

**Résultat.** Charles confirme que le guide le mène jusqu’à la mesure. ADB relève ensuite un refus d’Android, puis l’autorisation accordée, le service actif et un nouveau relevé. Limite : le blocage a été remis par commande ; une première installation sur un téléphone vierge n’a pas été essayée.

**Captures de repères.** Charles pense qu’elles ne sont enregistrées qu’à « Valider » et qu’une seule sert aux deux écrans. Sa sauvegarde du 1er janvier contient deux captures différentes. Le 2 janvier à 12 h 06, celle de l’accueil a été remplacée par l’image du verrouillage. Sur émulateur, avec l’APK V1.5.1 inchangé, chaque capture est écrite dès son choix, pour son seul écran, et reste après « Abandonner » et un redémarrage. Nouveau test ajouté. Constats dans le code : l’éditeur n’indique pas l’écran concerné et son message d’enregistrement est masqué. Cause la plus probable du remplacement : capture choisie dans l’éditeur de l’autre écran ; non prouvé.

**V1.5.2 (78).** Charles retient : écran affiché en permanence, message d’enregistrement, capture précédente rétablie par Annuler. 219 tests JavaScript, 63 Romcal, 9 du transformateur et lint réussis. Émulateur, APK signé, socle et zone `mesure` : 10 sur 10. Un premier passage a échoué parce qu’une bulle d’aide d’Android couvrait le sélecteur ; elle est désactivée dans les tests. 
**Brouillon et S25.** [Exécution 53293236204](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/53293236204) au commit `58ba255`, 11 min 15 : 2 lots et mise à jour depuis la V1.4.0 réussis, brouillon créé. APK 1.5.2 (78), certificat attendu, SHA-256 `675af255c567fe10c715cdb4354ee5be14b5149b54785957b2bb0d57a629f539`. Installé par ADB sur le S25 par-dessus la V1.5.1 : 53 albums, 166 photos et réglages identiques, service toujours actif. Questionnaire de Charles : nom de l’écran et image propre à chacun, message d’enregistrement, Annuler et Rétablir, trois OK.

**Publication.** Sur décision de Charles, [V1.5.2](https://github.com/Selrak/LiturgicalWallpaper/releases/tag/v1.5.2) publiée le 2 janvier 2027 à 13 h 27, heure de Paris, tag au commit `58ba255`. APK retéléchargé sans compte depuis l’adresse publique : même SHA-256. Elle remplace la V1.4.0 comme dernière version. Les trois brouillons devenus inutiles, V1.5.0 classique, V1.5.0 complète et V1.5.1, sont supprimés avec son accord.

## Convention d'ajout au journal

Ajouter les résultats avec date, version/commit, appareil/OS, méthode (code, test pur, CI, ADB, observation physique), résultat et limites. Inclure les liens/source et distinguer observations de suppositions. Un choix remplacé reste dans le journal, mais la spec active est corrigée ; un choix non réalisé reste dans la roadmap.
