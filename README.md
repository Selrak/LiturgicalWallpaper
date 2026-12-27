# LiturgicalWallpaper

**Fond liturgique** change les fonds d'écran du téléphone selon la liturgie du jour : rite romain, calendrier de l'archidiocèse de Paris. Il propose aussi une notification et des widgets avec la célébration du jour. Spécification et notes de développement : [SPEC.MD](SPEC.MD) et [AGENTS.md](AGENTS.md).

## Installer l'application

- **Prérequis :** Android 9 ou plus récent. L'application est développée et testée sur un Samsung Galaxy (One UI). Les autres téléphones devraient fonctionner, mais n'ont pas été testés.
- **Téléchargement :** l'APK de la dernière version se trouve sur la [page des versions](https://github.com/Selrak/LiturgicalWallpaper/releases/latest), à télécharger depuis le téléphone. À l'ouverture du fichier, Android demande d'autoriser l'installation depuis le navigateur ou le gestionnaire de fichiers.
- **Mises à jour automatiques (recommandé) :** installez [Obtainium](https://github.com/ImranR98/Obtainium), puis ajoutez l'adresse `https://github.com/Selrak/LiturgicalWallpaper`. Obtainium signale chaque nouvelle version et l'installe.
- **Authenticité :** tous les APK publiés sont signés avec le même certificat. Son empreinte SHA-256 est `14247ced438e0dba33d63dbf615d792c61f96abacb185bf4ee917b368fdf90a5`. Android refuse une mise à jour signée par un autre certificat. Chaque version indique aussi l'empreinte de son APK.
- **Premiers pas :** choisissez une célébration, un temps ou une période, puis ajoutez une image. Elle sert à la fois à l'écran de verrouillage et à l'écran d'accueil, avec un cadrage propre à chacun. Le même album peut contenir plusieurs images en rotation. Dans les Préférences, « Exporter une sauvegarde » enregistre images, albums et réglages dans un fichier.
- **À savoir :**
  - le calendrier est fourni à titre indicatif ; il ne se substitue pas au missel ni au droit canonique en vigueur ;
  - l'application ne collecte aucune donnée et n'a pas accès à Internet (voir [PRIVACY.md](PRIVACY.md)) ;
  - pour signaler un problème : [issues](https://github.com/Selrak/LiturgicalWallpaper/issues).

## Développement

## Première étape : Romcal Paris V1
Le correctif candidat utilise Romcal sous licence MIT, commit e41d89b4946e6f73ef927cc4a1c9ec084e9400a5 (3.0.0-dev.146). Les six corrections et leurs sources figurent dans [audit.json](audit.json).

### Build local
Prérequis : Git, Node.js (version de la .nvmrc de Romcal recommandée), npm et réseau. Depuis la racine :

    bash build.sh

Ce script lance les tests du transformateur, clone la révision exacte si nécessaire, vérifie les empreintes des fichiers amont, applique le correctif, installe les dépendances, compile, contrôle les types et exécute les 23 tests liturgiques. Les relances acceptent les fichiers déjà corrigés à l'identique, mais refusent les modifications locales inattendues.

### Build distant
Le workflow GitHub Actions Romcal Paris - build and tests appelle la même commande. Les journaux et les fichiers compilés, si disponibles, sont téléchargeables comme artefact. Aucun APK à ce stade.

### Validation
Les 8 tests du transformateur sur fixtures de la V1 initiale ont réussi. La version intégrée ajoute la relance sûre et la vérification des sources Git ; ces modifications restent à valider sur un clone réel. Compilation Romcal, contrôle des types et tests liturgiques : non validés avant la première exécution CI. Les nouvelles entrées sont contemporaines, pas un calendrier historique. Les identifiants proposés seront à stabiliser. Ne pas publier de secrets ni d'images personnelles.

### Correctif candidat pour les transferts
Le premier build a compilé et réussi 8/8 tests du transformateur et 22/23 tests liturgiques. Le défaut de transfert de Geneviève est traité par la PR amont [#1274](https://github.com/romcal/romcal/pull/1274), encore ouverte. La révision active est dans `romcal-revision.txt` ; elle pointe provisoirement sur le commit candidat fdc7c0543f1f3c6e38bf1f8788595e6402a9af39. Ce n'est pas une release validée. Le script utilise par défaut un répertoire par révision pour éviter d'écraser les sources corrigées de l'ancien build. La CI lance le même script en mode checkout puis build, et exécute aussi les tests amont sur les transferts. Le nouveau résultat est encore à vérifier.

### Résultat du build nº 2
Build nº 2 (commit 424c5894459408f08e260ebbb922970cc31e2392) : succès confirmé le 9 décembre 2026. 8/8 tests du transformateur, 59/59 tests Jest (4 suites, dont 28 tests parisiens), compilation et contrôle TypeScript réussis. Avertissement non bloquant concernant tslib pendant la génération ; vérifier lors de l'intégration Android. La PR amont #1274 reste un candidat non fusionné selon le dernier contrôle ; ce succès ne constitue pas un audit liturgique exhaustif. Prochaine étape : prototype Android du moteur hors ligne et du cadrage, selon SPEC.MD.
[GitHub Actions](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/48250221373)

## Compilation Android locale
Prévoir Node.js 24 LTS (Krypton) et npm, comme dans la CI, ainsi que le JDK 17 et Gradle 8.13. Ajouter leurs exécutables au `PATH` ou à `work/toolchain/bin/`, qui est prioritaire s’il existe. Définir `ANDROID_HOME` pour un SDK partagé ou installer les paquets `platform-tools`, `platforms;android-36`, `build-tools;35.0.0` (compilation) et `build-tools;36.0.0` (signature) dans `work/toolchain/android-sdk/`. Le répertoire `work/` est ignoré par Git.

Depuis la racine du dépôt, la commande suivante lance les tests, la compilation et le lint Android. Elle produit `out/internal-build.apk` pour les contrôles de build.

    bash build-android.sh --compile-only

Voir « Signature obligatoire » ci-dessous pour produire un APK installable.


## Compilation Android distante à la demande

- Sur `main` : aucune compilation Android déclenchée par un push ; depuis le Mac, `bash install-local.sh` compile, signe et installe.
- Hors du Mac : avancer la branche permanente `compil_auto` jusqu'au commit de `main` correspondant à la version à compiler. Le push sur cette seule branche déclenche automatiquement le workflow [Android prototype](https://github.com/Selrak/LiturgicalWallpaper/actions/workflows/android.yml). Les deux branches utilisent exactement le même workflow, les mêmes sources et la même clé de signature. Ne pas développer directement sur `compil_auto`, ne pas la forcer en cas de divergence.
- Depuis un clone à jour : `git push origin main:compil_auto` (fast-forward uniquement). Le bouton Run workflow / `gh workflow run android.yml --ref main` reste également possible.
- Télécharger l'artefact suffixé `stable` après succès ; la publication d'une GitHub Release reste une décision distincte.

## Prototype Android V0.1 (historique)
Commande utilisée pour ce prototype :

    bash build-android.sh

APK debug dans out/. La CI [Android prototype](https://github.com/Selrak/LiturgicalWallpaper/actions/workflows/android.yml) produit l'APK dans un artefact ZIP si compilation et lint réussissent. Dézipper et installer l'APK sur le S25. Les APK debug signés par des runners distincts peuvent exiger une désinstallation, qui efface les données ; ne pas constituer une bibliothèque définitive avant signature stable et export/import. Voir SPEC.MD §9 pour les limites.

## V0.2
Build identique : `bash build-android.sh`. Artefact LiturgicalWallpaper-v0.2.0. Configurer **Settings → Secrets and variables → Actions → New repository secret** : nom `LW_SIGNING_CONFIG`, valeur JSON de signature fourni hors dépôt (PKCS12 en base64, mot de passe ; alias liturgicalwallpaper). En local : `LW_SIGNING_CONFIG="$(cat /chemin/prive/signing-secret.json)" bash build-android.sh`. Ne jamais committer ce fichier ni partager sa valeur. Sans secret, l'APK reste temporairement signé debug. Conserver une copie privée du secret : perdre la clé empêcherait les mises à jour signées. Désinstallation V0.1 éventuellement nécessaire avant V0.2 ; perte des données de l'application. Voir SPEC.MD §13 pour les exigences et réserves.

La CI signe l'APK dans un job isolé après compilation, sans exposer la clé aux dépendances du moteur. Télécharger l'artefact suffixé `stable` après configuration du secret. Avant la première lecture des fonds personnels, rétablir manuellement les fonds habituels si V0.1 a modifié les écrans.

V0.2 : [CI réussie](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/48263362756), [artefact](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/48263362756/artifacts/16264935221) de signature temporaire. Livrer l'APK extrait, sans ZIP si possible, conformément à SPEC.MD §14.

## Signature obligatoire (remplace le repli debug ci-dessus)
Signature et installation locales via ADB (même clé que la CI, conservée hors dépôt dans `~/.config/liturgical-wallpaper/signing-secret.json`, mode 600) :

    bash install-local.sh

Le script lance les mêmes tests et la même compilation que `build-android.sh`, signe, puis exécute `adb install -r` (données conservées). `--probe` vise la sonde de notification et `--no-install` signe seulement. Avec plusieurs appareils, définir `ANDROID_SERIAL`.

Créer une seule fois le [secret Actions LW_SIGNING_CONFIG](https://github.com/Selrak/LiturgicalWallpaper/settings/secrets/actions/new) contenant le JSON privé fourni hors dépôt. Conserver une copie sécurisée. Le job de signature échoue si le secret est absent ou si le certificat ne correspond pas à android/signing-cert.sha256. Seul l'artefact final suffixé stable est destiné à l'installation. L'artefact internal-build-not-for-install est temporaire, non destiné à l'utilisateur. En local, définir LW_SIGNING_CONFIG puis lancer bash build-android.sh ; --compile-only permet uniquement de compiler/tester. Aucun changement de clé ni de package entre les mises à jour.

## V0.3
Signature permanente identique à V0.2, versionCode 3. Installer par-dessus la V0.2 signée stable, sans désinstaller. Vérifier les associations existantes, les deux cases Utiliser, l'ordre verrouillage/accueil, les trois commandes de cadrage, les aperçus personnels et la restauration après changement manuel. Voir SPEC.MD §18.

## V0.3.1
Icône adaptative vectorielle : smartphone et croix, sept secteurs des couleurs Romcal. Installer sans désinstaller V0.2 stable ou V0.3.0. Questionnaire de validation physique fourni à chaque livraison ; voir SPEC.MD §19.

## V0.4
Liste unique en mode Liturgie, recherche par nom et identifiant Romcal, dates génériques et prochaines occurrences calculées. L’application du fond affiche un indicateur Android natif. La version signée s’installe par-dessus V0.3.1 en conservant la bibliothèque. Voir SPEC.MD §20–21.
