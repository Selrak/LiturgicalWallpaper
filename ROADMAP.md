# Fonds liturgiques — feuille de route (15 décembre 2026)

Référence physique : V0.11.5 validée et passage réel à minuit réussi. Depuis le 18 décembre 2026, `main` contient tout le travail de `v0.10-calendar` (V0.10 à V0.12.8) ; le développement continue sur `main`. La liste ci-dessous distingue les décisions utilisateur et les propositions d'ordre, qui restent modifiables.

| Ordre proposé | Chantier | État / travail restant |
| --- | --- | --- |
| 1 | Recette ADB | Infrastructure initiale et adaptateur notification développés sur experiment-notification, commit e42c50cbf66464ddacf5b61b4c6d94f3774b9b99 ; CI et premier passage S25 à confirmer. Ajouter ensuite adaptateur Fonds liturgiques et tests non destructifs. |
| 2 | V0.11.6–0.11.7 | Antiennes Ô et disque noir sans lettre le 2 novembre implémentés. CI V0.11.7 initiale échouée sur comparaison inter-contextes JS des couleurs identiques, correctif 79a88e7 ; recette physique encore ouverte. |
| 3 | Notification liturgique | **Terminé (18/12/2026), validé par l’utilisateur.** V0.12.8 : deux rendus exclusifs, icône fixe + disque de couleur exacte, ou icône de l’application changeante (64 alias, redémarrage automatique sur le même écran, notification republiée à neuf). Dans la notification, l’icône changeante exige le réglage Samsung `colortheme_app_icon=1`, que seul l’utilisateur peut activer. Historique des essais et pistes écartées : SPEC §V0.12.x et « Objectif ultime ». |
| 4 | Stabilisation de l'automatisation | Minuit réel validé ; premières vêpres réelles, redémarrage, protection des fonds personnels, changement de fuseau, conditions de veille prolongée et non-régression à compléter. Ne pas modifier l'horloge réelle pour tester. |
| 5 | Vigile pascale | Fond distinct, transition à la tombée de la nuit locale, option horaire manuel désactivée par défaut, rares relevés de position le Samedi saint. Détails astronomiques, permissions et replis à confirmer (SPEC §33). |
| 6 | Export/import complet | **Fait en V0.15.0** (SPEC §44.1) ; références personnelles et widgets volontairement exclus. Historique : sauvegarde/restauration images, cadrages, associations, préférences, repères et références personnelles. Format à penser avec futurs albums ; tester intégrité, migration, récupération et absence d'écrasement. |
| 7 | Albums multiples et rotation | **V0.13.0 implémentée (18/12/2026)** : albums par écran et cible, modes fixe / occurrence / quotidien / N heures, ordre séquentiel ou aléatoire durable, état de rotation réel séparé et idempotent, écran d'album. Recette physique à faire ; exclusion d'une photo (« Masquer ») ajoutée ; « Image suivante » reportée (SPEC §32.1–32.2). |
| 7 bis | Albums liés verrouillage/accueil | **V0.14.0 implémentée le 18/12/2026** (SPEC §32.3), vérifiée par ADB, recette physique à faire : un album unique pour les deux écrans, cadrage par écran, lien par défaut, migration des albums identiques, renommage de « Retirer » en « Supprimer ». |
| 7 ter | Diffusion (bêta GitHub Releases) | **V1.0.0 préparée le 18/12/2026** (SPEC §44–44.3) : première version publique sur GitHub Releases. V0.15.0 : sauvegarde testée par ADB. Décisions : mode développeur (diagnostic, widgets A/B), sauvegarde et restauration qui remplace tout, écran « À propos » avec mentions, politique de confidentialité, icône changeante masquée hors One UI, carte « Pour commencer ». Clé de signature à sauvegarder par l'utilisateur. |
| 8 | Import de la photothèque historique | **Fait par import ponctuel ADB (18/12/2026)** : 33 dossiers Galerie, 285 photos, captures remplacées par leurs originaux avec le cadrage repris (SPEC §32.2). Un outil d'import dans l'app reste possible plus tard. |
| 9 | Audit liturgique et Romcal | Sept corrections locales et premières vêpres isolées. Obtenir propre diocésain et ordo, vérifier report Geneviève, décret Louise, éventuels nouveaux cas ; contrôler PR #1274 et préparer contributions séparées sans publication automatique. |
| 10 | Consolidation V1.0 | Rassembler la branche active et les fonctions validées, main, documentation, tests, signature fixe et sauvegarde ; prévoir nettoyage prudent des images orphelines. |

## Chantiers suspendus ou facultatifs
- Widget verrouillage : le firmware One UI 9 limite tout widget tiers sous l'horloge à 1×1 ou 2×1 (analyse du 18/12/2026, SPEC §43.8). Remplacé par l'**intitulé incrusté** dans le fond de verrouillage, entre le verrou et l'horloge (validé dans son principe, écran de réglages dédié). Les widgets de test « Liturgie A/B » restent dans l'APK par décision de l'utilisateur (18/12/2026), sans être mis en avant ; l'intitulé incrusté est la solution retenue.
- Widgets accueil : « disque » et « bandeau », redimensionnables, avec réglages par widget (disque, opacité 0–100 %, couleur liturgique ou neutre). **Validés par l'utilisateur le 18/12/2026.**
- Now Bar (notification promue) : essayée, sans intérêt pour l'utilisateur, retirée ; suggestion seulement.
- Détection native de la disposition des widgets/horloge : retirée en V0.11.2 ; repères manuels validés, pas de réintroduction sans décision.
- Fond post-Épiphanie : suggestion facultative, non demandée. Antiennes Ô traitées dans les intitulés, pas comme subdivision d'Avent.
- Les chantiers d'albums, import historique et sauvegarde complète ont des dépendances de modèle ; leur ordre est à confirmer avant implémentation.

Sources internes : SPEC.MD §§28–43, audit.json, notification-probe/README.md et android-test/README.md sur experiment-notification. Ce tableau ne vaut pas validation physique ou autorisation de publier des PR externes.

## Mise à jour V0.11.8
Correctif de présentation des mémoires sur féries privilégiées (Pierre Canisius, 21 décembre) : couleur de la férie et disque m, libellé de commémoration, modèle commun réutilisable par notification ; couleurs brutes Romcal intactes. CI et validation physique à relever.

## Objectif ultime (non planifié)
Maîtrise complète de l’icône de la notification : fond uniforme de la couleur liturgique exacte, lettre, rien ou croix, indépendamment du lanceur. Atteint en essai le 18/12/2026 avec l’icône changeante (V0.12.8) et le réglage Samsung `colortheme_app_icon=1` (icônes à thème), que seul l’utilisateur peut activer ; effets sur les autres icônes à établir. Sinon, disque dans la notification. Voir SPEC « Objectif ultime » pour les pistes déjà écartées avant toute nouvelle tentative.
