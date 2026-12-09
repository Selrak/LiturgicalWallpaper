# LiturgicalWallpaper

Application Android de fond d'écran liturgique (Rome, France, Paris). Voir [SPEC.MD](SPEC.MD) et [AGENTS.md](AGENTS.md).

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
