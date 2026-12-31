# LiturgicalWallpaper

**Fond liturgique** change les fonds d'écran du téléphone selon la liturgie du jour : rite romain, calendrier de l'archidiocèse de Paris. Il propose aussi une notification et des widgets avec la célébration du jour. Voir les documents du projet ci-dessous.

## Installer l'application

- **Prérequis :** Android 9 ou plus récent. L'application est développée et testée sur un Samsung Galaxy (One UI). Les autres téléphones devraient fonctionner, mais n'ont pas été testés.
- **Téléchargement :** l'APK de la dernière version se trouve sur la [page des versions](https://github.com/Selrak/LiturgicalWallpaper/releases/latest), à télécharger depuis le téléphone. À l'ouverture du fichier, Android demande d'autoriser l'installation depuis le navigateur ou le gestionnaire de fichiers.
- **Mises à jour automatiques (recommandé) :** installez [Obtainium](https://github.com/ImranR98/Obtainium), puis ajoutez l'adresse `https://github.com/Selrak/LiturgicalWallpaper`. Obtainium signale chaque nouvelle version et l'installe.
- **Authenticité :** tous les APK publiés sont signés avec le même certificat. Son empreinte SHA-256 est `14247ced438e0dba33d63dbf615d792c61f96abacb185bf4ee917b368fdf90a5`. Android refuse une mise à jour signée par un autre certificat. Chaque version indique aussi l'empreinte de son APK.
- **Premiers pas :** choisissez une célébration, un temps ou une période, puis ajoutez une image. Elle sert à la fois à l'écran de verrouillage et à l'écran d'accueil, avec un cadrage propre à chacun. Le même album peut contenir plusieurs images en rotation. Dans les Préférences, « Exporter une sauvegarde » enregistre images, albums et réglages dans un fichier.
- **À savoir :**
  - le calendrier est fourni à titre indicatif ; il ne se substitue pas au missel ni au droit canonique en vigueur ;
  - à partir de la V1.3.0, les recherches et imports Web accèdent à Internet à votre initiative. La bibliothèque et les rotations restent locales. Voir [PRIVACY.md](PRIVACY.md).
  - pour signaler un problème : [issues](https://github.com/Selrak/LiturgicalWallpaper/issues).

## Documentation du projet

| Document | Rôle |
| --- | --- |
| [SPEC.MD](SPEC.MD) | Fonctionnalités implémentées, règles, limites et état des validations. |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Architecture actuelle, choix et contrats techniques, carte des sources et couverture des tests. À maintenir avec le code et les tests. |
| [ROADMAP.md](ROADMAP.md) | Travaux futurs, décisions non implémentées et recettes encore ouvertes. |
| [CHANGELOG.md](CHANGELOG.md) | Historique des versions, changements essentiels. |
| [JOURNAL.md](JOURNAL.md) | Décisions datées, tests, recherches et archives intégrales des documents historiques. |
| [AGENTS.md](AGENTS.md) | Règles de travail et de livraison. |
| [romcal-extensions/README.md](romcal-extensions/README.md) | Sources, corrections liturgiques et contributions envisagées. |

Version publique : [V1.4.0 (60)](https://github.com/Selrak/LiturgicalWallpaper/releases/tag/v1.4.0) · [Notes de version](RELEASE-NOTES-v1.4.0.md).

## Éditions et mises à jour à partir de la prochaine publication double

Les deux APK publics d’une même livraison ont le même identifiant, le même code de version et la même clé de signature. Installer la variante choisie sur la version en place pour conserver les albums. L’édition **classique** est destinée aux installations sans service d’accessibilité. Elle contient les repères manuels et la détection sur capture. L’édition **complète** ajoute la mesure ponctuelle des repères. Si Android ou Play Protect en refuse l’installation ou l’activation, choisir l’édition classique. Une installation réussie par ADB ne prédit pas l’installation depuis un navigateur.

Pour **Obtainium**, filtrer les noms des APK selon l’édition désirée afin de conserver le même choix lors des mises à jour. La complète se termine par `-complete.apk`. La classique se termine par le numéro de version suivi de `.apk`.

Sur cette branche, les compilations habituelles produisent uniquement l’édition complète de travail, installée séparément avec le suffixe `.oneui`. Les albums d’essai sont propres à cette installation.

## Développement

Le moteur Romcal sous licence MIT est fixé par [romcal-revision.txt](romcal-revision.txt) (candidat de la PR [#1274](https://github.com/romcal/romcal/pull/1274)). Sept corrections locales sont décrites dans [audit.json](audit.json). Le calendrier est compilé et embarqué, pas interrogé sur Internet.

### Moteur liturgique seul

Prérequis : Git, Node.js, npm, réseau pour les dépendances. Depuis la racine :

    bash build.sh

Ce script lance les tests du transformateur, prépare la révision exacte de Romcal, vérifie les sources, applique les corrections, installe les dépendances, compile, contrôle les types et exécute les tests. Les relances acceptent les fichiers déjà corrigés à l'identique, mais refusent les modifications locales inattendues. Le workflow Romcal Paris utilise le même script ; aucun APK n'est produit par ce seul build.

### Compiler Android et installer en local

Prévoir Node.js 24 LTS et npm, Python 3.8 ou supérieur (bibliothèque standard), JDK 17 et Gradle 8.13. Ajouter les exécutables au PATH ou à `work/toolchain/bin/`. Définir `ANDROID_HOME` ou installer les paquets `platform-tools`, `platforms;android-36`, `build-tools;35.0.0` et `build-tools;36.0.0` dans `work/toolchain/android-sdk/`. Le répertoire `work/` est ignoré par Git.

Depuis le Mac, avec le téléphone connecté via ADB (USB ou Wi-Fi) :

    bash install-local.sh

Dans cette branche, le script cible l’application complète de travail avec le suffixe .oneui. Il lance les tests, compile, signe avec la clé stable et installe avec `adb install -r` sans désinstaller ni effacer les données. Les émulateurs connectés sont ignorés. Utiliser ANDROID_SERIAL si plusieurs téléphones sont visibles (`adb devices -l`). Après la signature, il teste l’APK sur l’émulateur ; un échec empêche l’installation sur le téléphone (`--no-emulator` pour s’en passer). Option `--no-install` pour produire l'APK signé sans l'installer. `--probe` vise la sonde de notification, si disponible dans le checkout correspondant.

Sur `essai/reperes-one-ui`, chaque installation locale complète désactive uniquement « Repères One UI » de l’édition .oneui pour reprendre le parcours d’activation. Si l’APK produit avec `--no-install` est installé manuellement par ADB, exécuter ensuite `python3 -B android/test-tools/reset_trial_accessibility.py "$ANDROID_SERIAL"` avec le numéro de série ciblé. Charles réactive le service sur le téléphone pour la première mesure.

Pour une compilation/lint interne uniquement, sans livraison :

    bash build-android.sh --compile-only

Le résultat `out/internal-build.apk` est interne, non destiné à être installé.

### Tester sur l’émulateur

    bash test-emulator.sh

Sans argument, le script prend l’APK le plus récent de `out/`. Il réutilise l’émulateur s’il tourne, sinon il le démarre et l’arrête à la fin (`--window` pour afficher celui qu’il démarre). Compter environ deux minutes, dont une d’attente réelle pour la fin de l’essai. L’application est réinstallée sur l’émulateur, donc ses données y sont effacées ; le téléphone n’est jamais touché. Journal et capture finale vont dans `work/emulator/`. Le Mac doit rester ouvert : en veille, l’émulateur se fige.

Installation, une fois par ordinateur (environ 1,3 Go à télécharger), avec le SDK dans `~/Library/Android/sdk` :

    sdkmanager --sdk_root="$HOME/Library/Android/sdk" emulator 'system-images;android-37.0;default;arm64-v8a'
    AVDMANAGER_OPTS="-Dcom.android.sdkmanager.toolsdir=$HOME/Library/Android/sdk/cmdline-tools/latest" avdmanager create avd -d pixel_8 -n s25_android17 -k 'system-images;android-37.0;default;arm64-v8a'

Dans `~/.android/avd/s25_android17.avd/config.ini`, reprendre l’écran du S25 : `hw.lcd.width=1080`, `hw.lcd.height=2340`, `hw.lcd.density=480`. `LW_AVD` permet de choisir un autre appareil virtuel. Le workflow distant ne lance pas ces tests.

### Essayer une célébration pendant une minute

Dans **Autre date** ou **Rechercher**, choisissez une célébration. Vous pouvez parcourir les résultats et préparer les cadrages sans changer les fonds du téléphone. Touchez **Essayer pendant 1 min** sous les aperçus pour voir les deux écrans, même si vous avez décoché « Utiliser ». Les fonds hérités et les cadrages propres à chaque écran sont pris en compte.

Depuis la V1.4.1, le thème de l’application suit la célébration essayée pendant la minute. La consultation seule conserve les couleurs d’aujourd’hui. **Arrêter l’essai** rétablit les fonds et le thème du jour sans quitter la liste. **Aujourd’hui** termine également l’essai. À la fin de la minute, l’application recalcule le jour liturgique et applique le réglage de chaque écran. Un écran désactivé retrouve son fond personnel. Si l’application est fermée, Android peut retarder ce retour jusqu’à 45 secondes environ (mesuré sur émulateur Android 17), et davantage en veille profonde. La notification et les widgets continuent de suivre Aujourd’hui.

### Importer une image et retrouver sa source

1. **Fichier local** : choisissez une image par Fichiers ou Galerie et validez l’import. Pour les sources locales qu’Android permet d’identifier et de revérifier, choisissez Conserver ou Corbeille Android. En cas de doute, gardez le fichier. La bibliothèque peut contenir une copie réduite et sa désinstallation l’efface.
2. **Découverte imprévue** : partagez une image ou un lien HTTPS via Android vers Fond liturgique. La fenêtre apparaît au-dessus de l’écran actif. Annuler conserve le travail en cours. L’album ouvert est proposé en premier. Pour une célébration sans album, « Les deux » permet de cadrer le verrouillage et l’accueil dès le premier import. Validez une fois pour créer l’album lié. Décochez « Conserver la provenance » pour omettre les liens.
3. **Recherche dans l’album** : Ajouter des images → Rechercher sur le Web ou coller un lien. Saisissez les mots ou une adresse HTTPS. Choisissez un site. Ouvrez la grande reproduction, faites un appui long ou utilisez Images. Vérifiez les dimensions, puis choisissez Cadrer. Les liens source sont facultatifs. Si un site bloque le navigateur intégré, essayez Partager l’image depuis le navigateur habituel.
4. **Recherche inversée** : dans l’aperçu, Plus grand… ; ou dans un album, sélectionnez une image puis Source et recherche inversée. Dans l’album, ce bouton reste visible et se grise quand aucune image ou plusieurs images sont sélectionnées. Pour un lien direct, choisissez « par adresse ». « Envoyer l’image à Google Lens » et « Envoyer l’image à TinEye » transmettent immédiatement une copie au service choisi et lancent la recherche dans le navigateur intégré. Si le site change son formulaire, suivez l’indication dans la barre du bas. Utilisez Images ou l’appui long pour choisir une reproduction dans les résultats. « Google Lens · application externe » ouvre l’application Google.
5. **Archives de téléchargements** : [outil indépendant de revue des originaux](scripts/README.md). Rapport local, validation visuelle et sélection manuelle.

### Contrôler le cadrage

Le build teste la migration sur des sauvegardes synthétiques et la détection des frontières de la mire, hors téléphone. Le [script de cadrage](android/test-tools/framing_adb.py) permet aussi ces vérifications locales depuis la racine du dépôt :

    python3 android/test-tools/framing_adb.py fixture /tmp/mire-cadrage.png
    python3 android/test-tools/framing_adb.py compare avant.zip apres.zip
    python3 android/test-tools/framing_adb.py snapshot --serial "$ANDROID_SERIAL" /tmp/fond-cadrage/01

Pour mesurer une migration, exporter juste avant et après la mise à jour, sans modifier la bibliothèque entre les deux. Examiner séparément toute différence de rotation. Pour les captures, choisir le transport en ligne avec `adb devices -l`. Conserver ZIP, captures et diagnostics en privé, hors dépôt. Voir les [résultats S25](JOURNAL.md#recette-s25-cadrage) et les [essais restants](ROADMAP.md#cadrage--évolutions-différées-et-recette).

### Compiler à distance à la demande

- Sur `main`, aucun build Android déclenché par un push.
- Hors du Mac, avancer la branche permanente `compil_auto` au commit de `main` que l'on souhaite compiler. Le push sur cette branche déclenche [Android prototype](https://github.com/Selrak/LiturgicalWallpaper/actions/workflows/android.yml). Ne pas développer directement dessus, ne pas forcer une divergence.
- Depuis un clone à jour, pour compiler précisément le dernier `main` local vérifié :

      git push origin main:compil_auto

- Le bouton Run workflow / `gh workflow run android.yml --ref main` permet également le déclenchement manuel.
- Attendre le succès des jobs de build et signature, télécharger l'artefact suffixé `stable`. La GitHub Release publique est une étape séparée, sur décision explicite de l'utilisateur.

### Préparer une double release GitHub

Après décision de livraison publique, ouvrir le workflow Android sur `main` et cocher `prepare_releases`. Le workflow commun prépare alors deux éditions sur le même commit. Le contrôle [verify-edition.sh](android/verify-edition.sh) vérifie le paquet et la présence ou l’absence du service dans le manifeste de l’APK avant la signature sur un runner isolé. Le job final crée les deux brouillons GitHub Releases sur `vX.Y.Z` pour la classique et `vX.Y.Z-complete` pour la complète. Les artefacts de CI ordinaires et ceux du Mac restent complets et isolés des installations publiques.

Comparer les deux signatures, contrôler une mise à jour croisée et compléter les notes. Vérifier la paire avant de publier manuellement, avec l’édition classique en dernière version pour le lien de téléchargement par défaut. Si un brouillon existe déjà, examiner les deux entrées avant de relancer.

### Signature et livraison

La clé stable est conservée hors dépôt, typiquement `~/.config/liturgical-wallpaper/signing-secret.json` (mode 600). Le secret Actions `LW_SIGNING_CONFIG` contient le JSON privé fourni hors dépôt. La signature est réalisée dans un job isolé après compilation. Le certificat unique doit correspondre à [android/signing-cert.sha256](android/signing-cert.sha256) ; absence du secret ou divergence d'empreinte = échec, pas de repli debug. Ne jamais partager le secret, ni changer de certificat pour contourner un échec. Conserver une copie sécurisée.

Fournir le chemin de l'APK local ou le lien de l'artefact stable, et distinguer build, installation ADB et validation physique. Ne pas annoncer une recette non réalisée. Voir [AGENTS.md](AGENTS.md).

Les anciens modes de livraison, résultats des versions précédentes et essais sont conservés dans le [journal](JOURNAL.md) ; ils ne sont plus les instructions de build.
