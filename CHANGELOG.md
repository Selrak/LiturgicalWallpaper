# Fond liturgique — changelog

Historique synthétique des versions de développement et de la première release publique. Ce document ne constitue pas un relevé de recettes exhaustif : voir [JOURNAL.md](JOURNAL.md) et ses archives pour les builds, tests, dates, réserves et retours. La spécification actuelle est dans [SPEC.MD](SPEC.MD), les travaux ouverts dans [ROADMAP.md](ROADMAP.md).

## V1.5.2 — 2 janvier 2027 (publiée)

- L’éditeur de repères affiche en permanence l’écran modifié, Accueil ou Verrouillage.
- Un message confirme l’enregistrement de la capture d’écran choisie et nomme l’écran concerné. L’enregistrement était déjà immédiat, mais rien ne le montrait.
- Annuler et Rétablir s’appliquent aussi au remplacement de cette capture.
- [Notes de mise à jour depuis la V1.4.0](RELEASE-NOTES-v1.5.2.md).

## V1.5.1 — 1er janvier 2027 (non publiée)

- Quand Android refuse « Repères One UI » après un téléchargement, l’application montre comment lever le blocage et ouvre la fiche à modifier, puis ramène à l’activation.
- Une seule édition publiée, avec la mesure facultative. Le nom de version n’a plus de suffixe.

## V1.5.0 — 1er janvier 2027 (non publiée)

- Repères One UI rejoint l’application principale. « Mesurer » place les repères d’après la position réelle des éléments de l’accueil ou du verrouillage. Dernier relevé daté pour chaque écran et réglage des marges des icônes.
- Deux éditions, complète et classique. La classique ne contient aucun service d’accessibilité. Elles s’installent l’une sur l’autre sans perdre les albums.
- L’application d’essai séparée « Essai One UI » n’est plus mise à jour. Les étapes V1.4.9 à V1.4.15 ci-dessous en faisaient partie.
- Correction : une restauration de sauvegarde pouvait laisser les albums vides, l’interface réenregistrant son état précédent. Le code en cause existait déjà dans les versions antérieures.
- Politique de confidentialité complétée pour le service facultatif.
- Tests automatiques de l’application réelle et des mises à jour sur émulateur Android 17.

## V1.4.15-oneui.7 — 31 décembre 2026 (branche des repères)

- À l’ouverture des réglages Samsung, l’application rappelle « Applications installées → Repères One UI » et demande à One UI de surligner « Applications installées ». Le téléphone décide de l’affichage du surlignage.

## V1.4.14-oneui.6 — 31 décembre 2026 (branche des repères)

- Une nouvelle mesure de l’accueil déclenche la commande système Accueil. En cas de refus, un message indique le geste à faire.
- Dans Ajuster, Annuler et Retour Android reviennent au menu des couleurs avec la teinte d’entrée dans la roue. Outils conserve la teinte en cours.
- Le script d’installation locale désactive le service d’essai après chaque mise à jour sur cette branche. L’activation reste valable entre deux mesures.

## V1.4.13-oneui.5 — 31 décembre 2026 (branche des repères)

- **Actualiser → Marges des icônes** reconnaît les rangées incomplètes et le bandeau des favoris avec des intervalles irréguliers. Le libellé est commun au menu et au curseur.
- Les cases encore à zéro rejoignent le pourcentage commun lors du prochain réglage, à partir du relevé déjà disponible. Les repères déplacés à la main gardent leur position.

## V1.4.12-oneui.4 — 31 décembre 2026 (branche des repères)

- Dans une grille d’accueil reconnue, « Actualiser → Marges des icônes » donne un aperçu en direct avant application en une seule action annulable.
- Une fois activé, Repères One UI reste disponible pour la prochaine demande. Une mesure dispose de 60 secondes. Le système peut ouvrir directement les détails du service.
- Les builds de travail sont complets. La préparation explicite des futures releases GitHub produit deux brouillons publics interchangeables, classique et complet.

## V1.4.11-oneui.3 — 31 décembre 2026 (branche expérimentale)

- « Mesurer » réaffiche directement les repères du dernier relevé, avec sa date et son heure. L’accueil et le verrouillage conservent chacun leur relevé.
- Lors de la première mesure, une invitation explique quel écran afficher pendant trois secondes. « Actualiser » permet de remplacer ou d’oublier la mesure locale.

## V1.4.10-oneui.2 — 31 décembre 2026 (branche expérimentale)

- « Lire One UI » signale l’attente de l’autorisation. Au retour, « Mesurer » lance la lecture et « Arrêter » peut l’interrompre. Le délai et les erreurs laissent un message dans l’éditeur.
- Pour l’accueil, la confirmation ouvre la page d’accueil. Pour le verrouillage, l’utilisateur verrouille puis réveille lui-même le téléphone.

## V1.4.9-oneui.1 — 31 décembre 2026 (branche expérimentale)

- Annuler et Rétablir reprennent les boutons du cadreur et restent déplaçables à tout moment.
- L’application d’essai distincte demande à Android les positions des éléments de l’écran choisi. Elle propose une seule zone pour les notifications exposées au verrouillage. Le résultat est modifiable et annulable en bloc.

## V1.4.8 — 31 décembre 2026 (développement)

- Dans **Modifier les repères**, **Détecter** propose des rectangles à partir de la capture choisie. L’accueil et le verrouillage utilisent des critères différents. On peut retoucher les propositions ou les annuler en bloc avant validation.
- L’icône **Repères** du cadreur présente deux zones avec des tirets plus fins et plus courts.

## V1.4.7 — 30 décembre 2026 (développement)

- Dans le cadreur, **Couleurs** suit l’aimant en haut. Les cinq commandes ont le même espacement. En bas, le sélecteur Verrouillage/Accueil des albums liés se centre entre Annuler/Rétablir et Valider.
- **Baguette magique** propose jusqu’à trois teintes tirées de la composition visible. Choisir une teinte, l’affiner dans Ajuster et appliquer une seule fois.
- Pendant l’aperçu, **Reprendre** est translucide et peut se déplacer au doigt sans refermer l’aperçu.

## V1.4.6 — 30 décembre 2026 (développement)

- **Ajuster** ouvre une roue de teinte et de saturation avec curseur de luminosité et comparaison Avant / Après. Toucher Avant reprend la teinte de départ.
- **Aperçu** masque les outils pour examiner le résultat. Toucher le fond ou Reprendre permet de poursuivre au même point, y compris avec la pipette.
- Appliquer conserve les ajustements en une seule étape annulable.

## V1.4.5 — 30 décembre 2026 (développement)

- Dans le cadreur, la pastille près de la coche ouvre la couleur des marges. Pipette avec loupe et vue d’ensemble, proposition d’après le contour rogné et retour au noir.
- Aperçu pendant le choix, application en une étape annulable, couleur propre à chaque écran même pour une image liée.

## V1.4.4 — 30 décembre 2026 (développement)

- Les huit dernières confirmations de l’interface locale utilisent les dialogues de l’application. Le bouton Annuler reçoit le focus et Retour ferme la question.
- La restauration explique comment revenir en arrière. Le retour à l’état précédent indique la date de la sauvegarde de sécurité.
- Avant optimisation définitive, le dialogue affiche le nombre d’images, la taille avant et après traitement et l’espace récupérable.

## V1.4.3 — 30 décembre 2026 (développement)

- Les confirmations des albums et du cadrage reprennent le thème de l’application. Les boutons nomment l’action. Retour annule la décision et préserve la sélection ou le cadrage en cours.
- Les suppressions indiquent le nombre d’images et les écrans concernés. Les demandes de recherche externe précisent si elles transmettent une adresse ou une copie de l’image.

## V1.4.2 — 30 décembre 2026 (développement)

- Quand une seule image reste active dans la rotation, l’album, les aperçus et les fonds utilisent cette image, même si l’ancien choix fixe est masqué.

## V1.4.1 — 30 décembre 2026 (développement)

- L’application garde les couleurs du jour pendant la consultation. Le thème prend la couleur de la célébration essayée pendant la minute et retrouve celle du jour à l’arrêt ou à l’échéance. Suppression de la préférence qui faisait suivre le thème à chaque sélection.

## [V1.4.0](https://github.com/Selrak/LiturgicalWallpaper/releases/tag/v1.4.0) — 29 décembre 2026

- « Autre date » et « Rechercher » permettent de consulter les images sans remplacer les fonds. « Essayer pendant 1 min » applique la sélection aux deux écrans et propose un arrêt immédiat.
- À la fin de l’essai, recalcul du jour, des premières vêpres et des rotations. Chaque écran retrouve son réglage « Utiliser ». La notification et les widgets suivent Aujourd’hui.
- [Notes de mise à jour depuis la V1.0.0](RELEASE-NOTES-v1.4.0.md).

## V1.3.1 — 29 décembre 2026 (développement)

- « Ajouter des images », « Source de l’image » et vocabulaire harmonisé dans les albums, les confirmations, les indications d’accessibilité, les erreurs Android et la documentation.
- Les sauvegardes gardent leur format et restent compatibles avec les anciennes bibliothèques.

## V1.3.0 — 29 décembre 2026

- Import depuis le navigateur intégré, un lien ou le partage Android. Conservation facultative des sources et recherche inversée avec Google Lens et TinEye.
- « Source et recherche inversée » reste visible dans l’album et s’active pour une seule image sélectionnée.
- Proposition de mise à la corbeille après un import local vérifiable et outil indépendant de revue des originaux.
- Intégration des améliorations de cadrage des versions 1.2.1 à 1.2.3.

## V1.3.0-web.11 — 29 décembre 2026 (prototype local)

- Google Lens utilise le bouton de recherche par image visible et ignore les panneaux masqués qui pouvaient bloquer l’import.
- Depuis un album ou l’aperçu Web, « Envoyer l’image à Google Lens » et « Envoyer l’image à TinEye » lancent directement la recherche. Suppression de la seconde vignette et du dialogue technique.

## V1.3.0-web.10 — 29 décembre 2026 (prototype local)

- Correction de l’arrêt du navigateur lors de l’ouverture de « Google Lens · avec le fichier » ou « TinEye · avec le fichier » depuis un album.
- La confirmation précise si l’envoi concerne l’image de l’album avant cadrage ou l’aperçu Web. Le traitement de la vignette est indépendant du fichier envoyé.

## V1.3.0-web.9 — 29 décembre 2026 (prototype local)

- Google Lens attend la mise en service de la commande de recherche par image si le bouton apparaît avant son gestionnaire de clic. L’aperçu de confirmation préserve la netteté des petites vignettes.

## V1.3.0-web.8 — 29 décembre 2026 (prototype local)

- Google Lens et TinEye « avec le fichier » présentent la copie choisie avant envoi. Après accord, le navigateur intégré remplit le formulaire et lance la recherche directement depuis l’aperçu Web ou une image de l’album, même sans lien d’origine.
- Si le service tarde à proposer son formulaire, une indication de secours permet de reprendre l’import manuel.

## V1.3.0-web.7 — 29 décembre 2026 (prototype local)

- Correction du retour de « Cadrer » en mode Aujourd’hui. La vérification des fonds pouvait écarter la sélection Web et rendre une page vide.
- TinEye et Google Lens par fichier depuis l’album et « Plus grand… », avec confirmation de la copie et résultats dans le navigateur intégré. Les recherches par adresse depuis l’album s’y ouvrent également.

## V1.3.0-web.6 — 29 décembre 2026 (prototype local)

- Recherche visuelle avec une copie de l’image depuis l’album ou l’aperçu Web, y compris quand aucune adresse n’existe. Envoi à Google Lens après confirmation sur les appareils compatibles.
- Le partage peut recouvrir les écrans de réglage et de cadrage. La fermeture du dialogue rend l’écran initial. Le remplacement d’un cadrage attend une confirmation après décodage de l’image reçue.

## V1.3.0-web.5 — prototype local

- Partage vers l’album actif et choix « Les deux » à la création. Deux cadrages dès la première édition et validation commune.

## V1.3.0-web.4 — prototype local

- Bascule de site en un appui, recherche inversée par adresse, provenance intégrée à la destination du partage et suppression de l’indication de définition dans l’éditeur.
- Revue locale des originaux jusqu’à 100 millions de pixels.

## V1.3.0-web.3 — prototype local

- Recherche et import HTTPS dans l’album, partage Android d’un lien ou d’une image, dimensions utiles et sources facultatives.
- Recherche inversée assistée depuis l’aperçu et les albums. Proposition de corbeille pour les originaux locaux vérifiables. Rapport de rapprochement indépendant sur ordinateur.

## V1.2.3 — 28 décembre 2026 (développement)

- « Terminer le rognage » reprend les marges intérieures communes de la barre d’édition. Le bouton s’adapte aux libellés sur plusieurs lignes.

## V1.2.2 — 28 décembre 2026 (développement)

- Les lignes d’aimantation passent au premier plan pendant le geste, par-dessus les rectangles de repérage et leurs contours en pointillés.

## V1.2.1 — 28 décembre 2026 (développement)

- Les tirets dorés du centre restent visibles quand les deux bords opposés sont aimantés, en déplacement comme au pincement. Les traits de bord renforcés ont un cœur jaune clair et un contour sombre.
- L’en-tête principal suit la version Android affichée dans Préférences → À propos.

## V1.2.0 — 28 décembre 2026 (développement)

- Rognage réversible, remplissage noir, poignées flottantes et vue d'ensemble dédiée ; migration additive de tous les cadrages.
- Aimantation géométrique avec hystérésis, zoom uniforme, détection locale de frontières chromatiques axées ; aucun changement liturgique.
- CI Android signée réussie (126 tests JS, 63 Romcal, 6 contrôles FramingEdges et autres contrôles JVM), [recette ADB partielle sur S25](JOURNAL.md#recette-s25-cadrage). Pas de sélecteur de couleur, pipette ni baguette dans cette version.

## V1.1.1 — 28 décembre 2026 (développement)

- L'intitulé liturgique incrusté activé reste visible sur le fond noir « ? » de verrouillage, avec le même style et une empreinte mise à jour ; accueil et fonds personnels inchangés.
- Correctif de sauvegarde après cadrage initial d'une nouvelle image liturgique : promotion/déduplication transactionnelles, option pleine résolution, blocage temporaire de l'éditeur et nouvel essai possible après échec. Aucun changement de modèle ni de rotation.
- Tests de non-régression du modèle, du parcours de validation et de la politique native d'empreinte. CI Android signée réussie (114 tests JS, 63 Romcal et contrôles JVM) ; recette physique à faire.

## V1.1.0 — 26–27 décembre 2026 (développement)

- Optimisation des copies d'images selon l'écran et le cadrage initial, avec marge de zoom ; exception pleine résolution et protection des originaux.
- Import temporaire, promotion et nettoyage des références, déduplication sans perte, traitement des orphelins historiques.
- Écran de gestion du stockage : mesures détaillées, liste des images, actions d'optimisation, cache et nettoyage.
- Tests purs puis CI Android signée réussis. Pas de nouvelle release publique ni de recette physique confirmée pour cette version.
- Branche `compil_auto` pour les builds à distance volontaires, sans compilation Android automatique de `main` ; aucun changement de signature.

## V1.0.0 — 18 décembre 2026 (première release publique)

- Consolidation des fonctions de fonds, calendrier, albums, notification, intitulé, widgets, sauvegarde et restauration.
- Préférences et À propos, confidentialité, mode développeur, carte de démarrage et limitations Samsung explicitées.
- [Notes de la release](RELEASE-NOTES-v1.0.0.md) et [APK public](https://github.com/Selrak/LiturgicalWallpaper/releases/tag/v1.0.0).

## V0.15.0 — 18 décembre

- Export/restauration de la bibliothèque, cadrages, associations, rotation et préférences ; sauvegarde de sécurité avant import ; données strictement liées à l'appareil exclues. Tests ADB.

## V0.14.0 — 18 décembre

- Albums liés verrouillage/accueil, liste commune, cadrages distincts, lien initial et migration des albums identiques ; liaison/déliaison et suppression contrôlée. Tests ADB.

## V0.13.0 — 18 décembre

- Albums multiples, rotation fixe / occurrence / quotidienne / horaire ; état durable réel et simulation isolée, ordre séquentiel ou permutation persistante.
- Éditeur d'album : sélection, réorganisation, masquage, aperçu courant, gestion d'album inactif ; retouches issues de l'usage.
- Import ponctuel ADB de la collection historique (33 dossiers, 285 images), non une fonction d'import général.
- Antiennes Ô en italique ; glissements du calendrier ; widgets accueil disque et bandeau acceptés. Expérimentation LockStar et intitulé incrusté.

## V0.12.0–0.12.8 — 16–18 décembre

Les versions intermédiaires sont des essais successifs, pas des modes tous encore disponibles :

| Version | Changement |
| --- | --- |
| 0.12.0 | Notification persistante intégrée, activation, importance, rappel et synchronisation. |
| 0.12.1 | Icône colorée native / lettre, premières vérifications visuelles du S25. |
| 0.12.2 | Essais blanc/noir et signe absent/croix ; échec de la fidélité des neutres. |
| 0.12.3 | Variantes chromatiques de diagnostic, analyse de classification SystemUI. |
| 0.12.4 | Essais blanc/noir purs selon type d'icône. |
| 0.12.5 | Accès aux exceptions de Ne pas déranger. |
| 0.12.6 | Bande liturgique de couleur exacte pour blanc/noir, recette ADB. |
| 0.12.7 | Disque dans la notification. |
| 0.12.8 | Deux rendus exclusifs retenus : disque + icône fixe ou alias changeant sur Samsung ; correction de republication et redémarrage sûr au changement d'alias. Validés physiquement. |

## V0.11.0–0.11.8 — 15–16 décembre

- 0.11.0 : repères de cadrage indépendants par écran.
- 0.11.1 : édition complète et détection Android expérimentale.
- 0.11.2 : retrait de la détection native, éditeur manuel conservé.
- 0.11.3 : zoom, sélection et références de cadrage persistantes.
- 0.11.4 : éditeur de repères plein écran.
- 0.11.5 : grille affinée et protection des gestes système ; passage réel à minuit confirmé.
- 0.11.6 : antiennes Ô dans les intitulés.
- 0.11.7 : commémoration des défunts sans lettre, disque noir.
- 0.11.8 : mémoires sur féries privilégiées, couleur et rang de commémoration.

## V0.10.0–0.10.2 — 15 décembre

- Calendrier de consultation, simulation date/heure, navigation et listes.
- 0.10.2 : suppression de la surcharge de date de Louise de Marillac (héritage France), exclusion de la dédicace conditionnelle pour l'APK, comparaison exhaustive et validation manuelle des cas corrigés.

## V0.9.0–0.9.1 — 14 décembre

- Automatisation durable par JobScheduler, passage aux échéances y compris hors activité, diagnostic et tests différés. Observations de changement réel de jour.

## V0.8.0–0.8.1 — 14 décembre

- Premières vêpres réglables, comparaison canonique et cas particuliers ; corrections de rang et de présentation.

## V0.7.0–0.7.2 — 13 décembre

- Repli réservé au temporal, gestes et sélection.
- Correction du geste interrompu, aperçus hérités, signalement des célébrations empêchées reconnues, ascenseur.

## V0.6.0–0.6.1 — 12 décembre

- Thèmes et choix de l'or pour cinq grandes solennités.
- Palette dorée, motif, sélection sans coche, thème suivant la fête active y compris simulation.

## V0.5.0 — 11–12 décembre

- Thème liturgique, présentation propre des boutons, retouches de sélection et préférences.

## V0.4.0 — 11 décembre

- Trois parcours Aujourd'hui / Autre date / Rechercher, liste unifiée, dates génériques et occurrences, préférences des subdivisions.

## V0.3.0–0.3.1 — 10 décembre

- Utiliser indépendant pour chaque écran, actions Recentrer/Ajuster/Remplir, présentation/rangs, icône adaptative croix et couleurs liturgiques ; livraison stable.

## V0.2.0 — 9–10 décembre

- Associations, Galerie, cadrage/aperçu, fonds personnels évolutifs et héritage. Retour physique et corrections ergonomiques.

## V0.1.0 — 9 décembre

- Prototype Android, moteur Romcal embarqué, premières compilations et correctifs du calendrier amont.

## Documentation (28 décembre 2026)

Réorganisation sans modification du code ni incrément de version : spec actuelle thématique, roadmap des chantiers non achevés, journal et archives historiques, changelog, instructions de build ajustées. Cahier des charges du futur éditeur (§48 historique) transféré à la roadmap ; il n'est pas implémenté par ce commit.
