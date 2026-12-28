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
| §32 | Décisions albums/rotation, import ponctuel des 285 photos, lien des deux écrans, étapes et tests. |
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
- Modèle v4 additif, fill noir et crop entier pour le patrimoine ; empreinte inchangée pour cas historiques ; migration exhaustive avant utilisation et restauration, sans nettoyage de fichiers. Détection native OKLab, valeurs initiales et limites documentées dans l'architecture. Tests Node 126/126 (114 antérieurs, 12 nouveaux). Mire synthétique produite localement, pas de test sur téléphone. JDK compilateur/SDK/ADB non présents ici ; CI Android lancée ensuite (résultat ci-dessous). Manuel et helper ADB : [TEST-CADRAGE-ADB.md](android/TEST-CADRAGE-ADB.md).
- Recettes restantes : comparaison avant/après de la bibliothèque réelle, test physique des gestes et des pixels, profils de performance et seuils ; aucune nouvelle observation physique. VersionName 1.2.0 / versionCode 43 ; même package et certificat, pas de release publique automatique.

- CI [run 52266290470](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/52266290470), `compil_auto`, commit `2cb7807d676ac5b1c458a53b6dbc2c4cd9194ca5` : 9/9 transformateur, 63/63 Romcal (4 suites), 126/126 JS, AutomationTiming 7/7, NotificationPolicy, BackupFormatTest, StoragePolicy 11/11, WallpaperRulePolicy 22/22, FramingEdges 6/6, 18 cas de référence des vêpres ; assembleDebug et lintDebug réussis. Job compilation 170 s, signature 18 s. Signature v3 vérifiée, un signataire, SHA-256 du certificat `14247ced438e0dba33d63dbf615d792c61f96abacb185bf4ee917b368fdf90a5`.
- [Artefact stable LiturgicalWallpaper-v1.2.0](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/52266290470/artifacts/18038047571), ZIP 721204 octets ; SHA-256 publié par Actions `88a7d3a593158405308be1584135f3cc246dbf1133a79c83a0a19d8ed324e8ee`. Pas de vérification indépendante des octets téléchargés ni d'installation physique. Comparateur ADB vérifié localement sur ZIP synthétiques (1 association liée, 2 cadrages) : ne pas assimiler à une vérification réelle du patrimoine.
- Détail de rendu : l'aperçu d'un bitmap avec alpha est désormais servi en PNG pour conserver la transparence, plutôt qu'en JPEG ; avec remplissage noir, le cadrage historique doit être conservé, mais l'égalité pixel à pixel des aperçus anciens n'a pas été mesurée. Vérifier les images transparentes et la latence sur le S25.

## Convention d'ajout au journal

Ajouter les résultats avec date, version/commit, appareil/OS, méthode (code, test pur, CI, ADB, observation physique), résultat et limites. Inclure les liens/source et distinguer observations de suppositions. Un choix remplacé reste dans le journal, mais la spec active est corrigée ; un choix non réalisé reste dans la roadmap.
