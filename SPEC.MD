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
- Correctif V1 écrit et tests du transformateur sur fixtures : 8/8 annoncés réussis ; compilation réelle Romcal et 23 tests liturgiques encore non validés.
- Prochaine étape : compiler le commit corrigé, exécuter les tests liturgiques et corriger les défauts constatés. Puis prototype Android de cadrage et intégration du moteur.
- Les données doivent être validées sur des conflits (Épiphanie/sainte Geneviève 2027, Annonciation reportée 2027, Croix glorieuse dimanche 2031, saint Denis dimanche 2033), les dates mobiles françaises et les nouvelles mémoires. Ajouter tests de simulation, de rendu, d'automatisation et de non-régression.

## 5. Évolution
Ce document est la référence fonctionnelle et technique vivante. Ajouter ici les nouvelles décisions explicites, les changements de choix techniques et les questions ouvertes ; ne pas transformer une suggestion en exigence sans décision de l'utilisateur. Maintenir les états de validation à jour et distinguer les tests réellement exécutés des résultats attendus.

## 6. Intégration du correctif V1 — 9 décembre 2026
Le correctif et les tests sont intégrés dans le dépôt Selrak/LiturgicalWallpaper sur main (commit cc6be95ad4cc0000b9226b9b1e683385a2ea2e1c). Commande commune : `bash build.sh`. Le transformateur accepte une relance sur des sources déjà corrigées à l'identique, refuse les changements inattendus et vérifie les empreintes des sources amont. Le workflow conserve le statut d'échec de la compilation malgré la capture des logs. Première exécution CI déclenchée : https://github.com/Selrak/LiturgicalWallpaper/actions/runs/48248530122 ; résultat non encore validé.
