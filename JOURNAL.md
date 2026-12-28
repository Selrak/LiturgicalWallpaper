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

## Convention d'ajout au journal

Ajouter les résultats avec date, version/commit, appareil/OS, méthode (code, test pur, CI, ADB, observation physique), résultat et limites. Inclure les liens/source et distinguer observations de suppositions. Un choix remplacé reste dans le journal, mais la spec active est corrigée ; un choix non réalisé reste dans la roadmap.
