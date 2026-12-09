# LiturgicalWallpaper — spécification vivante

## 1. Objet
Application Android qui applique automatiquement un fond d'écran correspondant à la liturgie du jour, selon le rite romain actuel, le calendrier général, le propre de France et le propre de l'archidiocèse de Paris. Le calendrier parisien ne comprend pas par défaut les propres d'une église, d'une paroisse ou d'une communauté particulière.

## 2. Exigences fonctionnelles
- Prendre en charge tous les temps liturgiques et toutes les solennités effectivement célébrées (y compris les solennités propres à Paris, notamment sainte Geneviève et saint Denis).
- Permettre de choisir individuellement les fêtes, mémoires et jours particuliers à illustrer, notamment la Croix glorieuse.
- Permettre d'associer librement des images locales aux temps et célébrations, indépendamment de la date civile ou de la traduction du nom.
- Utiliser la célébration réellement célébrable, avec ses préséances, reports et omissions. Ne pas confondre une date nominale avec la date effective.
- Éditeur de cadrage par image : déplacement au doigt, zoom/dézoom, aperçu, conservation non destructive de l'original et mémorisation du cadrage. Les images peuvent avoir un ratio différent de l'écran.
- Changement automatique du fond d'écran. Prévoir un fonctionnement hors ligne et une faible consommation de batterie.

### Modes de fonctionnement et de test (exigences)
1. Réel : date et heure du système.
2. Date simulée : choisir une date ET une heure, sans modifier l'horloge système.
3. Liturgie simulée : sélectionner directement un temps, une période, une solennité, une fête ou un autre jour liturgique, indépendamment de toute date.
Les deux simulations doivent permettre de vérifier la sélection et le rendu de l'image, pas seulement le calendrier. Prévoir une sortie explicite de la simulation pour revenir au mode réel.

### Propositions à confirmer / détailler
- Choix accueil, verrouillage ou les deux ; cadrages indépendants si nécessaire.
- Hiérarchie de repli : image spécifique de la célébration, puis période/temps liturgique, éventuellement couleur liturgique.
- Sélection des mémoires facultatives parmi les célébrations possibles, sans modifier le rang liturgique officiel ; arbitrage si plusieurs images sont éligibles.
- Traitement du Triduum et des octaves ; images des dimanches particuliers.
- Premières vêpres optionnelles, avec heure conventionnelle configurable et préséances (Normes universelles de l'année liturgique et du calendrier, notamment nos 3, 19, 59–61). Ne pas assimiler toute solennité à un changement la veille à 18 h.
- Comportement des simulations, import/export de la configuration, choix du remplissage hors image et éventuelles images multiples : à préciser.

## 3. Choix techniques
### Moteur liturgique
Retenir Romcal (TypeScript, MIT) plutôt que réécrire les règles. Rite romain réformé (roman1969), bundle France_Paris_Fr, héritage Europe/France. Référence amont figée : https://github.com/romcal/romcal/tree/e41d89b4946e6f73ef927cc4a1c9ec084e9400a5 (3.0.0-dev.146). Maintenir des corrections séparées et sourcées, proposer si pertinent leur intégration en amont. Utiliser les identifiants stables, le rang, la préséance, les temps et périodes. generateCalendar pour la date effective, getAllDefinitions pour le catalogue et les simulations directes. Ne pas supposer que getOneLiturgicalDay sans calcul annuel résout les préséances.
Sources prioritaires : diocèse de Paris (https://dioceseparis.fr/-Saints-parisiens-.html), CEF, Missel romain et décrets du dicastère. Liturgical Calendar API comme comparaison indépendante pour le calendrier général, pas comme autorité du propre de Paris.

### Corrections initiales
Trois mémoires facultatives à ajouter : Jean Batiffol, Jean Mestre et compagnons (5 mai), Vladimir Ghika (16 mai), Henri Planchat et compagnons (27 mai). Dédicace de Notre-Dame : fête diocésaine le 1er juin au lieu du 16 juin. Déplacements permanents : Jean Léonardi au 10 octobre, Martin de Porrès au 5 novembre. Voir audit.json pour sources et cas attendus. Questions ouvertes : Louise de Marillac (15 mars/9 mai), conflit Newman/saint Denis, dédicace des églises dont la date est inconnue. Les corrections contemporaines ne garantissent pas l'exactitude historique des simulations.

### Application Android
Cible de validation initiale : Galaxy S25 SM-S931B, Android 17 / One UI 9.0. Le changement de fond d'écran d'accueil a été testé avec succès via MacroDroid. Préférer une application native utilisant WallpaperManager, sans root ni service d'accessibilité. Tester séparément l'écran de verrouillage, le comportement Samsung et le rendu réel (zoom/cadrage additionnel éventuel). Rendre l'image recadrée à partir de l'original et des paramètres mémorisés ; ne pas détruire l'original.
Séparer moteur, horloge injectable/simulations, choix de l'image, persistance, rendu et application du fond. Envisager JS embarqué hors ligne (préféré sous réserve d'un prototype) ou calendrier précalculé si nécessaire. Kotlin/native est une orientation, pas une décision irrévocable. Pas de service permanent si évitable ; stratégie de planification et exactitude horaire à valider.

### Production
Même commande de build local et distant, GitHub Actions pour validation et à terme APK téléchargeable depuis le téléphone. Figer les versions/dépendances ; ne pas publier de secrets ni d'images personnelles. Aucun APK produit pour l'instant.

## 4. Validation et état
- Test manuel MacroDroid accueil : réussi.
- Correctif V1 écrit et tests du transformateur sur fixtures : 8/8 annoncés réussis ; compilation réelle et tests validés au build nº 2 (voir §8).
- Prochaine étape : compiler le commit corrigé, exécuter les tests liturgiques et corriger les défauts constatés. Puis prototype Android de cadrage et intégration du moteur.
- Les données doivent être validées sur des conflits (Épiphanie/sainte Geneviève 2027, Annonciation reportée 2027, Croix glorieuse dimanche 2031, saint Denis dimanche 2033), les dates mobiles françaises et les nouvelles mémoires. Ajouter tests de simulation, de rendu, d'automatisation et de non-régression.

## 5. Évolution
Ce document est la référence fonctionnelle et technique vivante. Ajouter ici les nouvelles décisions explicites, les changements de choix techniques et les questions ouvertes ; ne pas transformer une suggestion en exigence sans décision de l'utilisateur. Maintenir les états de validation à jour et distinguer les tests réellement exécutés des résultats attendus.

## 6. Intégration du correctif V1 — 9 décembre 2026
Le correctif et les tests sont intégrés dans le dépôt Selrak/LiturgicalWallpaper sur main (commit cc6be95ad4cc0000b9226b9b1e683385a2ea2e1c). Commande commune : `bash build.sh`. Le transformateur accepte une relance sur des sources déjà corrigées à l'identique, refuse les changements inattendus et vérifie les empreintes des sources amont. Le workflow conserve le statut d'échec de la compilation malgré la capture des logs. Première exécution CI déclenchée : https://github.com/Selrak/LiturgicalWallpaper/actions/runs/48248530122 ; résultat non encore validé.

## 7. Correctif du moteur pour les solennités empêchées — candidat (9 décembre 2026)
La [première CI](https://github.com/Selrak/LiturgicalWallpaper/actions/runs/48248530122) a compilé Romcal, validé le contrôle des types et réussi 8/8 tests du transformateur, 22/23 tests liturgiques, dont les six corrections locales. Échec : le moteur omet sainte Geneviève le 3 janvier 2027 sans la transférer. Le calendrier parisien de GCatholic la place le 4 janvier (https://mail.gcatholic.org/calendar/2027/FR-pari0-fr) ; confirmation par un ordo diocésain annuel encore à rechercher.
Fondement : Normes universelles de l'année liturgique et du calendrier, nos 59 et 60 (note du dicastère du 23 janvier 2025, Prot. 51/25, §3 : https://www.cultodivino.va/content/dam/cultodivino/pdf/nota-ptrcetto/2025-01-23-Nota-Precetto-FRA.pdf). Épiphanie : préséance 2 ; Geneviève, patronne principale de Paris : 4a (https://dioceseparis.fr/sainte-genevieve-652.html) ; férie post-Épiphanie : 13. Une solennité empêchée est transférée au jour le plus proche non occupé par une célébration des nos 1–8, sous réserve du n°5. Le 2 et le 4 janvier sont équidistants et admissibles ; la préférence pour le jour suivant est la convention de Romcal et concorde avec GCatholic, non une règle universelle explicite. Le Saint Nom de Jésus (mémoire facultative du 4 janvier à Paris) est alors omis. Les jours après l'Épiphanie appartiennent au temps de Noël jusqu'au Baptême du Seigneur inclus, pas à un temps autonome.
Décision technique provisoire : tester le correctif général proposé dans la PR amont ouverte https://github.com/romcal/romcal/pull/1274, commit fdc7c0543f1f3c6e38bf1f8788595e6402a9af39, au lieu d'une exception codée en dur pour Geneviève. Cette révision n'est pas fusionnée en amont et diverge de l'ancien commit e41d89b4946e6f73ef927cc4a1c9ec084e9400a5 (43 commits d'avance et 6 de retard lors de la comparaison). Les quatre fichiers de données modifiés localement ont les mêmes empreintes Git aux deux révisions. Conserver l'ancien commit comme point de référence et ne pas considérer la migration comme validée avant compilation et tests. Source unique de la révision active : romcal-revision.txt. Ajout de 5 tests parisiens (transferts 2021, 2027, 2038, 2044 et Fête-Dieu 2027), et exécution des suites amont relatives aux transferts. Revenir à une révision amont fusionnée quand disponible et validée. La date de janvier 2021 est un test de la règle actuelle, pas une affirmation de la pratique historique locale. Envisager un fond propre à la période post-Épiphanie ; fonctionnalité facultative à confirmer, non exigence.

## 8. Validation du build nº 2
Build nº 2 (commit 424c5894459408f08e260ebbb922970cc31e2392) : succès confirmé le 9 décembre 2026. 8/8 tests du transformateur, 59/59 tests Jest (4 suites, dont 28 tests parisiens), compilation et contrôle TypeScript réussis. Avertissement non bloquant concernant tslib pendant la génération ; vérifier lors de l'intégration Android. La PR amont #1274 reste un candidat non fusionné selon le dernier contrôle ; ce succès ne constitue pas un audit liturgique exhaustif. Prochaine étape : prototype Android du moteur hors ligne et du cadrage, selon SPEC.MD.
- Journaux : https://github.com/Selrak/LiturgicalWallpaper/actions/runs/48250221373
- Artefact : https://github.com/Selrak/LiturgicalWallpaper/actions/runs/48250221373/artifacts/16258543332

## 9. Prototype Android V0.1 — décisions d'implémentation
Validé comme périmètre de prototype : moteur hors ligne, liturgie réelle et deux simulations, import d'une image, cadrage et application manuelle, APK distant. Java natif pour la passerelle système et WebView locale pour l'interface et Romcal (bundle esbuild IIFE, pas d'accès Internet ni d'origine externe ; permission SET_WALLPAPER seulement). AGP 8.13.2, Gradle 8.13, JDK 17, compile/target SDK 36, min SDK 28 ; cible physique Android 17 / One UI 9 à tester. Choix Java/WebView réversible ; API de WallpaperManager : https://developer.android.com/reference/android/app/WallpaperManager. Les images originales sont copiées dans le stockage privé, sans réencodage ; aperçu canvas, cadrage normalisé et rendu natif avec le même calcul. Zoom 0,1–4 fois le remplissage, déplacement libre borné, fond noir si dézoom. Cadrage associé à une image et une cible liturgique (identifiant) et écran (accueil/verrouillage/les deux). Repli provisoire jour > période > saison dans l'écran choisi, aucune application automatique. Sélection explicite des mémoires possibles ; en mode direct catalogue des définitions et temps/périodes du moteur, sans préséances d'une année donnée. Date et heure simulées éditables ; en V0.1 seul le jour civil détermine la liturgie, premières vêpres et planification reportées. Les modes sont temporaires et l'application revient au réel au redémarrage ; aucune modification du fond sans clic. Formats à vérifier (JPEG/PNG recommandés), taille import maximum 60 Mo, décodeur plafonné à 8192 px pour le rendu. Samsung peut appliquer un cadrage additionnel ; vérifier accueil/verrouillage sur S25. Ne pas supprimer l'original quand une association est retirée. Export/import, nettoyage des images orphelines, sauvegarde automatique lors d'interruption et signature stable à traiter avant usage durable. APK debug signé par la clé du runner, non stable entre runners ; une nouvelle version peut exiger une désinstallation et perdre les données. Ne jamais publier de clé privée. La compilation commune `bash build-android.sh` appelle `build.sh`, compile le bundle browser et exécute ses tests de fumée, puis Gradle assembleDebug et lintDebug ; CI utilise la même commande. Validation : code candidat, compilation et test sur téléphone non encore constatés.

Première CI Android : échec infrastructurel avant compilation (`sdkmanager: command not found`, https://github.com/Selrak/LiturgicalWallpaper/actions/runs/48252092764). Le workflow installe désormais explicitement les outils Android avec android-actions/setup-android v4 figé au commit be39fa834029ff78f1a44aa3bb0819b8fc2bd8fd (commit local 56bf05dac66c8a397d12554498636c7255bf1ce2). Validation de l'APK encore à constater.

## 10. Première compilation Android réussie
Build Android nº 2, commit 56bf05dac66c8a397d12554498636c7255bf1ce2 : succès. 8/8 tests du transformateur, 59/59 tests Jest, tests de fumée du bundle navigateur réussis (651 définitions), assembleDebug et lintDebug réussis. APK debug : https://github.com/Selrak/LiturgicalWallpaper/actions/runs/48252232773/artifacts/16257954843 ; journaux : https://github.com/Selrak/LiturgicalWallpaper/actions/runs/48252232773. Installation et validation du rendu sur Galaxy S25 non encore effectuées. Vérifier les trois modes, persistance, cadrage et cibles WallpaperManager avant poursuite. Signature debug provisoire.
