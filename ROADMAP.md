# Fonds liturgiques — feuille de route (15 décembre 2026)

Référence physique : V0.11.5 validée et passage réel à minuit réussi. Depuis le 18 décembre 2026, `main` contient tout le travail de `v0.10-calendar` (V0.10 à V0.12.8) ; le développement continue sur `main`. La liste ci-dessous distingue les décisions utilisateur et les propositions d'ordre, qui restent modifiables.

| Ordre proposé | Chantier | État / travail restant |
| --- | --- | --- |
| 1 | Recette ADB | Infrastructure initiale et adaptateur notification développés sur experiment-notification, commit e42c50cbf66464ddacf5b61b4c6d94f3774b9b99 ; CI et premier passage S25 à confirmer. Ajouter ensuite adaptateur Fonds liturgiques et tests non destructifs. |
| 2 | V0.11.6–0.11.7 | Antiennes Ô et disque noir sans lettre le 2 novembre implémentés. CI V0.11.7 initiale échouée sur comparaison inter-contextes JS des couleurs identiques, correctif 79a88e7 ; recette physique encore ouverte. |
| 3 | Notification liturgique | **Terminé (18/12/2026), validé par l’utilisateur.** V0.12.8 : deux rendus exclusifs, icône fixe + disque de couleur exacte, ou icône de l’application changeante (64 alias, redémarrage automatique sur le même écran, notification republiée à neuf). Dans la notification, l’icône changeante exige le réglage Samsung `colortheme_app_icon=1`, que seul l’utilisateur peut activer. Historique des essais et pistes écartées : SPEC §V0.12.x et « Objectif ultime ». |
| 4 | Stabilisation de l'automatisation | Minuit réel validé ; premières vêpres réelles, redémarrage, protection des fonds personnels, changement de fuseau, conditions de veille prolongée et non-régression à compléter. Ne pas modifier l'horloge réelle pour tester. |
| 5 | Vigile pascale | Fond distinct, transition à la tombée de la nuit locale, option horaire manuel désactivée par défaut, rares relevés de position le Samedi saint. Détails astronomiques, permissions et replis à confirmer (SPEC §33). |
| 6 | Export/import complet | Sauvegarde/restauration images, cadrages, associations, préférences, repères et références personnelles. Format à penser avec futurs albums ; tester intégrité, migration, récupération et absence d'écrasement. |
| 7 | Albums multiples et rotation | Demandé mais suspendu. Plusieurs fonds pour une célébration ; cadence, ordre, portée, reprise et migration à spécifier (SPEC §32). |
| 8 | Import de la photothèque historique | Demandé mais différé. Analyser organisation et couples original/capture, récupérer cadrages avec contrôle avant import groupé (SPEC §32). |
| 9 | Audit liturgique et Romcal | Sept corrections locales et premières vêpres isolées. Obtenir propre diocésain et ordo, vérifier report Geneviève, décret Louise, éventuels nouveaux cas ; contrôler PR #1274 et préparer contributions séparées sans publication automatique. |
| 10 | Consolidation V1.0 | Rassembler la branche active et les fonctions validées, main, documentation, tests, signature fixe et sauvegarde ; prévoir nettoyage prudent des images orphelines. |

## Chantiers suspendus ou facultatifs
- Widget verrouillage : variante native 2×1 physiquement validée mais trop étroite ; notification privilégiée. Ne pas intégrer automatiquement, conserver les expériences ; reprise seulement si intérêt.
- Détection native de la disposition des widgets/horloge : retirée en V0.11.2 ; repères manuels validés, pas de réintroduction sans décision.
- Fond post-Épiphanie : suggestion facultative, non demandée. Antiennes Ô traitées dans les intitulés, pas comme subdivision d'Avent.
- Les chantiers d'albums, import historique et sauvegarde complète ont des dépendances de modèle ; leur ordre est à confirmer avant implémentation.

Sources internes : SPEC.MD §§28–43, audit.json, notification-probe/README.md et android-test/README.md sur experiment-notification. Ce tableau ne vaut pas validation physique ou autorisation de publier des PR externes.

## Mise à jour V0.11.8
Correctif de présentation des mémoires sur féries privilégiées (Pierre Canisius, 21 décembre) : couleur de la férie et disque m, libellé de commémoration, modèle commun réutilisable par notification ; couleurs brutes Romcal intactes. CI et validation physique à relever.

## Objectif ultime (non planifié)
Maîtrise complète de l’icône de la notification : fond uniforme de la couleur liturgique exacte, lettre, rien ou croix, indépendamment du lanceur. Atteint en essai le 18/12/2026 avec l’icône changeante (V0.12.8) et le réglage Samsung `colortheme_app_icon=1` (icônes à thème), que seul l’utilisateur peut activer ; effets sur les autres icônes à établir. Sinon, disque dans la notification. Voir SPEC « Objectif ultime » pour les pistes déjà écartées avant toute nouvelle tentative.
