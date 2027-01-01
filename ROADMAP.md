# Fond liturgique — feuille de route

État au 31 décembre 2026. Cette feuille de route contient **les travaux non achevés** : décisions approuvées mais non réalisées, questions à trancher, investigations et recettes restant à effectuer. Elle ne modifie pas le comportement décrit par [SPEC.MD](SPEC.MD). L'ordre de présentation n'impose ni priorité, ni version, ni autorisation de publier une contribution externe.

L'ancienne spécification et l'ancienne feuille de route sont conservées à l'identique, indexées par [JOURNAL.md](JOURNAL.md). Dans les blocs repris ci-dessous, les numéros historiques §27, §32, §33, §34–35, §45 et §48 renvoient à [l'ancienne spec](docs/archive/SPEC-2026-12-28.md), et non à la numérotation de la spec active. Les propositions non validées y restent identifiées comme telles.

## Recettes à terminer

| Chantier | État / travail restant |
| --- | --- |
| V1.1.1 correctifs | Recette S25 à faire après installation signée : Saints Innocents sans fond, deux jours sans association (intitulé mis à jour), style, désactivation, simulation, redémarrage, fonds propres/hérités/personnels et accueil ; ajout unitaire, remplacement, cadrage d’une image existante, import groupé, optimisation/pleine résolution, album lié, annulation et nouvel essai après échec, persistance et conservation des références. Tests purs, compilation/lint et signature CI réussis ; vérifier aussi le délai d'application du lot (le code actuel réapplique à la fermeture de l'album). Ne pas assimiler à une recette physique. |
| V1.1.0 stockage (recette à poursuivre sous V1.1.1) | Code et CI signée réussis ; recette physique encore ouverte. Relever mesures avant/après, annulation d'import, remplacement, dernière référence, lot/exception pleine résolution, images transparentes, lourdes/EXIF, réserve de recadrage, déduplication sans changer rotations/pids, restauration/export et conservation des fonds personnels. Vérifier liste, Retour, cache, notification/widget et les deux fonds. |
| Automatisation | Minuit réel déjà validé ; éprouver premières vêpres réelles, reboot, changement de fuseau, longue veille, changements de règle, protection des fonds personnels et reprise idempotente. Ne pas changer l'horloge réelle du S25. |
| Albums indépendants et liés | Recette physique des modes, héritage/reprise, ordre aléatoire durable, masquage en album indépendant, simulation, édition et migration ; vérifier les deux cadrages et la rotation partagée, y compris les albums vides. Les tests ADB de V0.14.0 ne suffisent pas à couvrir tous les cas de rotation naturelle. |
| Confirmations V1.4.4 | Six dialogues validés sur le S25. Si les boutons apparaissent au fil de l’usage, vérifier la confirmation des deux fonds personnels après interruption et le retour à l’état précédent après restauration. |
| Sauvegarde V0.15+ | Vérifier export, import, erreur et retour arrière, installation/migration sur un autre appareil, fichiers personnels et référence de repères. Aucun import destructif sans confirmation. |
| Notification | Deux rendus finaux validés ; documenter le chemin d'activation et les effets du réglage Samsung des icônes à thème, vérifier l'apparence de l'icône d'accueil et le maintien du raccourci épinglé et éprouver restauration après balayage, veille, redémarrage, règle Ne pas déranger et futures versions d'Android/One UI. Ne pas recommencer les prototypes écartés sans justification. |
| Verrouillage | Vérifier l'intitulé incrusté et sa position/calibration sur différentes dispositions et d'autres téléphones ; ne pas promettre un widget LockStar généralisé. |
| Fin de l’essai d’une minute | Sur S25, vérifier le retour quand Android a fermé l’application et que le téléphone reste inactif. Sur émulateur Android 17, la tâche échue peut attendre la prochaine activité du téléphone. Une alarme Android dédiée est une piste si la gêne est réelle. |
| Tests sur émulateur | Vérifier l’enchaînement complet d’`install-local.sh` (compilation, émulateur, téléphone) à la prochaine livraison. |
| Émulateur sur GitHub | Vérifier l’enchaînement jusqu’au brouillon à la prochaine release. Surveiller l’arrêt de l’application vu une fois à l’ouverture des réglages d’accessibilité ([TESTS.md](TESTS.md#mesures-de-f-1er-janvier-2027)). |
| Recette ADB | Maintenir et renforcer les scripts non destructifs (dépôt de tests), timeouts/reconnexion, reprise sûre sur débogage Wi-Fi, distinctions publication/rendu visuel. Le protocole et résultats antérieurs sont dans le journal ; questions d'usage réelles seulement après installation d'un APK signé. |
| Audit liturgique | Obtenir propre diocésain et ordo, vérifier report de Geneviève, décret Louise, Newman à Paris, cas nouveaux et PR #1274. |

## Interface et parcours Android

### Priorité élevée · Ordre et aspect des boutons dans les fenêtres de choix

**Décision validée par Charles, priorité élevée.** Adopter la convention [Material des dialogues](https://m1.material.io/components/dialogs.html) pour les confirmations simples. Sur une ligne en français, placer l’action affirmative à droite et Annuler immédiatement à sa gauche. En colonne, placer l’action affirmative au-dessus d’Annuler. Privilégier un verbe décrivant l’effet. Réserver un traitement explicite aux suppressions et aux opérations irréversibles.

**État et recette.** Le dialogue partagé empile actuellement les boutons, place Annuler en premier, lui donne le style secondaire transparent et le focus initial. Le focus initial et l’ordre visuel sont deux décisions distinctes. Vérifier toucher, clavier, TalkBack, geste Retour, thèmes et cohérence des dialogues HTML et natifs. Examiner à part les listes de choix sans action principale évidente.

### Annuler et Retour Android dans les menus imbriqués

À chaque ajout de menu, vérifier le retour depuis chaque niveau, y compris les aperçus. Préciser quelle modification est abandonnée, quelle sélection est conservée et où revient le focus. Comparer Annuler, Retour Android et la commande qui remonte en gardant les modifications. Cas de référence pour le cadreur, le parcours Aperçu → Ajuster → Couleurs → cadrage.

### Priorité moyenne à élevée · Retour Android et navigateur

Rejouer Recherche d’image, Google Lens et TinEye, par fichier et par lien, depuis l’album et depuis le navigateur intégré. Documenter où mène le bouton système Retour après ouverture d’un résultat, changement de page, redirection, aperçu et passage éventuel par une application externe. Décider quand remonter l’historique du navigateur, fermer une fenêtre ou retrouver la sélection initiale. Vérifier la préservation du brouillon, de la position de défilement et du contexte de l’album.

### Priorité moyenne à élevée · Provenance d’une image partagée

Charles ne voit pas la case « Mémoriser l’URL ou le chemin de la source » après un partage entrant. Distinguer un lien, un fichier accompagné d’une URL et une image transmise seule par une galerie ou un navigateur. Vérifier quelles informations sont réellement fournies à la réception, la présence de la case dans la première fenêtre et la provenance retrouvée après validation. Prévoir un moyen d’ajouter une source si l’expéditeur omet le lien. Une URI de partage temporaire peut expirer.

### Autres évolutions à étudier

- **Cadrage initial des nouvelles images — décision.** Sélectionner « Ajuster » à l’import. Vérifier les imports locaux, Web, les partages et les deux écrans liés. Conserver les cadrages existants à la réouverture.
- **Album — piste de présentation.** Récupérer la place du bandeau inférieur lorsqu’aucune image n’est sélectionnée. Essayer à la fin de la collection une tuile Ajouter, avec contour pointillé et grand + centré, accessible aussi dans un album vide. Faire apparaître les actions en bas uniquement pendant une sélection simple ou multiple. Vérifier les transitions, le défilement et la place de Valider selon les parcours.
- **Marges horizontales — étude.** Relever les cumuls page, conteneur et contenu sur les vues principales. Comparer à taille et police identiques des variantes avec une marge de page commune et moins de retraits imbriqués. Évaluer la largeur gagnée, les retours à la ligne, le confort de lecture, la séparation visuelle, les cibles tactiles et les gestes de bord sur téléphone étroit. À étudier également en cas de changement de technologie d’interface.

## Cadrage — évolutions différées et recette

Les points rognage non destructif, magnétisme géométrique et détection de frontières (anciens §§48.2, 48.4, 48.5) sont implémentés en V1.2.0 ; leur comportement et contrats actuels sont dans SPEC.MD et ARCHITECTURE.md. Restent les repères automatiques à étudier, les compléments de couleur §48.3 et la recette des paramètres ci-dessous. Le cahier des charges d'origine reste dans l'archive historique §48.

- [Recette S25](JOURNAL.md#recette-s25-cadrage) à compléter :
  - Migration : comparer deux exports encadrant immédiatement la mise à jour V1.1.1 → V1.2.0 si disponibles, sans rétrograder le téléphone. Contrôler les fonds personnels locaux, le rendu historique pixel par pixel et la rotation à une échéance réelle.
  - C2–C4 : aller au-delà des limites puis revenir au cours du même geste, récupérer les poignées partiellement cachées, vérifier le zoom et contrôler visuellement le verrouillage.
  - M1–M4 : évaluer le décrochage lent, les deux axes et les deux bords opposés, le pincement et la transition à un doigt, la sortie du verrouillage d’axe, le ratio et les petits cadres sur images très hautes. Calibrer seuils, taille tactile et opacité. Plage >4 uniquement après essai explicite.
  - E1 : vérifier l’alignement de la composition sur une frontière interne, le rejet des bords masqués et des diagonales, les faux positifs sur des images et des aplats. Mesurer latence et mémoire sur corpus réel et pivots. Évaluer le raffinement à plus haute définition.
  - R1 : confirmer l’interruption pendant un geste, la notification, le titre au verrouillage et les repères après redémarrage complet.
- La persistance des captures de référence est déjà implémentée : vérifier après fermeture/annulation, relance, reboot, restauration et changement de ratio. Ne pas effacer silencieusement une référence incompatible ; ne pas la traiter comme orpheline.
- Le sélecteur manuel repose sur les dégradés CSS et le curseur natif. Le choix technique et la comparaison avec iro.js sont consignés dans le journal.

### Repères de cadrage automatiques

**Retour S25, V1.4.8.** Détection sur pixels écartée pour cet usage. Au verrouillage, l’heure et la date sont trouvées mais le tableau provoque des faux positifs et il manque les notifications et les deux raccourcis. À l’accueil, trois oublis sur vingt-cinq et des limites imprécises.

**Mesure One UI, intégrée en V1.5.0.** Charles valide les mesures One UI, leur réouverture datée et leur renouvellement. Il confirme sur S25 qu’après plus d’une minute la lecture à la demande fonctionne sans repasser par les réglages. Le raccourci ouvre une liste ou un écran intermédiaire. Poursuivre la piste d’un accès plus direct seulement si Samsung expose une destination autorisée et plus précise.

**Priorité basse · Variante de disposition des outils des repères — exploration.** Comparer la palette actuelle de boutons translucides déplaçables à une barre regroupée en bas, avec des pictogrammes standards pour les actions qui en ont un. Essayer à zoom initial puis zoomé. Mesurer la hauteur sacrifiée, les parties de l’image dégagées, le nombre de manipulations et la lisibilité des cibles tactiles. Charles garde la décision ouverte, y compris la possibilité de conserver la palette actuelle.

**Marges des icônes.** Charles valide sur le S25 à 16 % les deux rangées corrigées en V1.4.13, ainsi que Zéro et Annuler. Évaluer des marges verticales indépendantes suivant l’usage.

**Guidage dans les réglages Samsung.** Vérifier si « Applications installées » est mise en évidence sur S25 et si le rappel du chemin est lisible. Chercher à guider également le choix de « Repères One UI » si Samsung propose cette possibilité. L’accès direct à la fiche est réservé sur le S25.

**Accessibilité et diffusion.** Charles demande que l’utilisateur puisse garder son activation entre deux mesures. La lecture reste explicite. Une actualisation autonome aux affichages successifs est conditionnée à l’installabilité et reste différée. Sur le S25, l’installation depuis le navigateur et le déblocage des paramètres restreints ont réussi. Garder l’édition classique compilable et la publier seulement si un blocage d’installation est signalé. Voir le [guide Play Protect](https://developers.google.com/android/play-protect/warning-dev-guidance).

**Autres téléphones Android — à spécifier.** Charles demande des essais au-delà de Samsung et One UI. À définir : marques, versions d’Android, téléphones réels ou prêtés, services de test à distance. Points à couvrir : installation depuis le navigateur et avertissements Play Protect, chemin et libellé des paramètres restreints, mesure des repères sur d’autres lanceurs et écrans de verrouillage, application des fonds, notification, widgets, tâches en arrière-plan.

**Portabilité à explorer.** Vérifier la résolution du lanceur par défaut et les rectangles sur un second lanceur. Évaluer séparément les variantes de l’interface de verrouillage. Si le système masque la zone de notifications, envisager de tracer sa hauteur une fois, puis d’en conserver les limites relatives aux repères voisins. Pour les écrans sans structure accessible, comparer deux captures de même disposition sur des fonds distincts afin d’isoler les éléments fixes. Conserver le tracé manuel.

**Historique et sécurité.** Le [prototype V0.11.1](https://github.com/Selrak/LiturgicalWallpaper/commit/2b1b2db5b518332b649f793c0caab15d7d328993) lisait ponctuellement les coordonnées exposées par le service d’accessibilité, sans capture automatique. Play Protect a bloqué l’installation. La déclaration du service est la cause probable, sans diagnostic confirmé de Google. La [V0.11.2](https://github.com/Selrak/LiturgicalWallpaper/commit/9555940972481e699bd33efad9fff188b873fd5a) a retiré le service et conservé le tracé sur capture importée. Voir [l’historique, §§36–38](docs/archive/SPEC-2026-12-28.md). Les deux éditions doivent être essayées en conservant les protections Android.

### 48.3. Couleur de remplissage — évolutions restantes

**Priorité moyenne · Contour flouté.** Proposer une transition douce entre les bords de l’image et la couleur de fond. L’emplacement de cette option dans le cadreur reste à discuter pour limiter l’encombrement.

**Priorité basse · Irradiation.** Essayer un dégradé giratoire qui rayonne autour de l’image. Chaque rayon reprend la couleur du bord au point où il le rencontre. Juger le rendu sur plusieurs images avant de décider de son intégration aux choix de couleur.

La pipette, la couleur du contour et le raccourci Noir figurent dans [la spécification du cadreur](SPEC.MD#éditeur-de-cadrage). Charles a validé ce premier lot sur le S25 en V1.4.5. Il a validé la roue, le curseur et l’aperçu en V1.4.6. La baguette magique et le déplacement de Reprendre sont décrits dans la même spécification depuis la V1.4.7.

Charles a validé sur S25 la baguette magique, le déplacement de Reprendre et la disposition des commandes en V1.4.7.

Saisie hexadécimale directe et raccourci blanc : options encore à décider. Le code est déjà affiché et le blanc est accessible au centre de la roue à luminosité maximale.

## Albums — évolutions différées

- Fonction « Image suivante » manuelle souhaitée mais reportée ; à spécifier pour l'association réellement utilisée, sans altérer les autres rotations ou la simulation.
- Regroupements éventuels d'objets liturgiques : ne pas les introduire maintenant, mais conserver la possibilité de les représenter avec des clés stables et une rotation adaptée à leur type.
- L'import de la collection historique (33 dossiers, 285 images) a été effectué ponctuellement par ADB ; un import général d'albums depuis la Galerie au sein de l'application reste une évolution possible. Ce n'est pas une fonctionnalité générale déjà disponible.
- Maintenir les garanties de copies privées, prévention des orphelins et sauvegarde ; les fonctions existantes sont dans la spec, leurs campagnes de non-régression ci-dessus.

## Images liturgiques préinstallées — suggestions

**Décisions de Charles, à implémenter.** Fournir par défaut avec chaque version publique les images liturgiques du S25 que Charles a autorisées à diffuser, avec ses associations, les cadrages de chaque écran et les règles de rotation des albums. Partir d’un instantané pris pour la livraison. Le contenu des téléphones des destinataires ne remonte jamais vers le dépôt.

### Préparer une version

- Sur le S25 de Charles, utiliser Préférences → Exporter une sauvegarde avant de préparer la version sur le Mac. À chaque livraison, extraire de l’export privé les seules images autorisées à cette date, sous réserve de la revue de diffusion. Recalculer après filtrage les références et l’ordre des albums du catalogue. Si le choix fixe désigne une image exclue, le signaler à Charles dans le contrôle de livraison pour qu’il choisisse un autre fond. Ne rien modifier sur son S25.
- Générer un catalogue public à part. Faire valider les droits de redistribution, les crédits et les exceptions éventuelles avant publication. Une image livrée dans l’APK est récupérable. Exclure l’archive de travail, les fonds personnels Android, les captures de repérage, les métadonnées privées, les liens bruts, les préférences et la progression des rotations. Conserver les attributions et mentions de licence nécessaires.
- Viser une installation autonome hors ligne. Mesurer sur le premier export le poids réel de l’APK, la place occupée après installation et le volume d’une mise à jour. Signaler les limites éventuelles avant de décider d’une livraison séparée.

### Sur le téléphone de Charles : préparer les images à proposer

**Décisions de Charles, à implémenter.** Réserver la question de diffusion et le pictogramme privé à Charles. Les installations ordinaires ne contribuent jamais au catalogue.

- **Collection de départ.** À l’initialisation sur le S25 de référence, considérer toutes les images déjà présentes dans les albums liturgiques comme autorisées par Charles. Aucune exclusion initiale et aucun questionnaire rétroactif. Distinguer une première initialisation d’une mise à jour ou d’une restauration : ne jamais transformer un « Non » enregistré en « Oui ».
- **Nouvel ajout.** Lors de la validation, montrer la vignette et demander **« Proposer cette image dans les prochaines versions publiques ? »** avec « Oui » et « Non ». Même parcours depuis la Galerie, les fichiers, le Web ou le partage Android. Pour dix nouvelles images, poser dix questions successives, chacune avec la bonne vignette. Ne jamais reporter la réponse précédente sur le reste du lot. Une annulation ou un échec ne doit pas laisser de décision sans image associée.
- **Oui** : retenir l’image et ses associations pour le prochain catalogue. **Non** : la garder pour l’usage normal de Charles et l’exclure de toute diffusion future. Le refus vaut pour tous les albums et les deux écrans, y compris si l’image est réutilisée pour une autre fête. Un « Non » ne masque pas l’image dans la rotation de Charles. Le choix de diffusion de Charles est global pour l’image. Le choix du destinataire de conserver une suggestion reste local à l’album.
- **Recadrage** : conserver le choix sans nouvelle question. Pour « Oui », reprendre automatiquement les derniers cadrages validés, rognages et couleurs de remplissage de chaque écran dans la prochaine version. Pour « Non », les modifications restent privées. Un recadrage ne crée pas une nouvelle proposition. Remplacer l’œuvre par une autre déclenche la question pour la nouvelle image.
- **Repère privé dans l’album.** Sur les vignettes de Charles uniquement, identifier les images exclues des suggestions publiques. Garder l’image et le fond Android intacts. Libellé accessible : « Exclue des suggestions publiques ». Écarter « User Secret » de Font Awesome : silhouette trop détaillée et trop épaisse pour une petite vignette.
- **Pictogramme validé par Charles.** Utiliser [Detective Light de Phosphor](https://raw.githubusercontent.com/phosphor-icons/core/main/assets/light/detective-light.svg) : chapeau et lunettes seuls, au trait fin. Prendre 24 dp comme taille de départ. Conserver le dessin original. Vérifier la lisibilité sur les vignettes du S25, sur des reproductions claires, sombres et chargées. Conserver le crédit et la [licence MIT de Phosphor Icons](https://github.com/phosphor-icons/core/blob/main/LICENSE) avec le pictogramme retenu.

**Pistes techniques.** Distinguer l’identité de l’image, son fichier (`id`) et son entrée d’album (`pid`). Une réoptimisation peut changer les octets et un remplacement peut réutiliser le même `pid`. Conserver le choix lors d’une restauration privée. Prévoir un moyen de corriger la réponse depuis l’album et traiter séparément les imports interrompus ou indécis après l’initialisation. Le rôle d’auteur ne doit pas se transmettre en partageant une sauvegarde.

**Contrôle de diffusion.** Exclure les refus avant la copie des fichiers. Contrôler le manifeste, les deux cadrages, les doublons, les miniatures, les liens et l’APK final. Une image refusée utilisée dans deux fêtes ne doit réapparaître dans aucune des deux. Une image anciennement publiée reste récupérable dans les versions déjà distribuées.

### Tester comme un autre utilisateur

**Méthode validée par Charles, à implémenter avec le catalogue.** Installer sur le S25, à côté de la version de Charles, un APK local « Fond liturgique · Test » avec un [identifiant Android distinct](https://developer.android.com/build/build-variants) et une icône facile à distinguer. Partir d’une bibliothèque vide, avec le même catalogue filtré et le même parcours que dans l’application publique. Ne pas importer la sauvegarde de Charles ni activer son rôle. Seule l’installation de test est à réinitialiser pour recommencer.

1. Préparer un catalogue A avec plusieurs suggestions, une image témoin fictive refusée pour deux fêtes et un lot de dix nouvelles images. Vérifier les dix choix, le pictogramme privé et l’absence du témoin dans les fichiers livrés. Installer l’APK de test hors ligne. Contrôler les réglages par défaut, les bandeaux et l’absence de question de diffusion lors d’un import personnel.
2. Conserver une suggestion, en écarter une autre, recadrer une image et ajouter une image personnelle. Côté Charles, recadrer une proposition non personnalisée par le destinataire et une autre qu’il a déjà personnalisée, sans nouvelle question. Installer la version B **par-dessus A** : le nouveau cadrage doit apparaître sur la première, le cadrage personnel rester sur la seconde. Contrôler la conservation des décisions, l’absence de doublons et l’absence d’annonce.
3. Les bibliothèques sont séparées, mais les fonds d’accueil et de verrouillage Android sont communs aux deux applications dans le même profil. Prévoir un premier essai limité aux aperçus et aux albums, sans écritures automatiques de fonds. Pour vérifier le comportement public complet, utiliser de préférence un second téléphone afin d’éviter la concurrence entre les deux automatismes.

### Réglages des suggestions

Dans les préférences, présenter les deux cases cochées par défaut. Décaler légèrement la seconde vers la droite pour montrer qu’elle dépend de la première.

- **Montrer les suggestions dans les albums**
  - **Appliquer les suggestions**

Décocher « Montrer » cache les suggestions dans les albums et suspend leur application automatique. Griser la sous-option « Appliquer » ou la masquer tant que « Montrer » est décoché. Le filtre de visibilité ne modifie pas le statut « Masquée » des entrées. Les images conservées restent des images de l’utilisateur.

| Montrer | Appliquer | Résultat pour les suggestions non conservées |
| --- | --- | --- |
| Oui | Oui | Consultables et applicables selon les règles de l’album. |
| Oui | Non | Consultables et disponibles pour conservation, hors affichage automatique. |
| Non | Indisponible | Invisibles dans les albums et hors affichage automatique. |

### Choisir le fond et gérer l’album

- **Album propre vide.** À l’installation et à chaque mise à jour, proposer des suggestions uniquement si l’album de la cible ne contient aucune image personnelle ou conservée. Une image personnelle masquée compte toujours dans l’album. Les suggestions déjà présentes ne suffisent pas à le rendre personnalisé.
- **Découverte au fil du calendrier.** Aucun signalement des nouveautés du catalogue à l’utilisateur : pas de notification, de fenêtre au lancement, de liste des changements ni de pastille « Nouveau ». Les suggestions apparaissent directement sur le fond à la date liturgique concernée si les réglages le permettent. Le bandeau « Suggestion » indique uniquement que l’image reste à conserver, quelle que soit sa date d’ajout.
- **Priorité à la célébration du jour.** Si l’application automatique est active, une suggestion propre à la célébration passe avant un fond hérité choisi par l’utilisateur. Exemple : une personne a choisi une couronne pour tout l’Avent, sans image propre au troisième dimanche. Ce dimanche, la suggestion de saint Jean-Baptiste s’affiche. La couronne reprend les jours qui héritent de l’Avent. Si l’application des suggestions est désactivée ou si aucune suggestion n’est utilisable, suivre le repli habituel. Respecter les cases « Utiliser », les règles d’héritage liturgique et la protection des fonds personnels.
- **« Suggestion »** sur les vignettes dans l’album, les aperçus et les fonds Android effectivement issus du catalogue, y compris par héritage. Prévoir une option distincte pour masquer le bandeau sur les fonds Android. Masquer le bandeau ne vaut ni acceptation ni refus. Composer le bandeau au rendu, sans modifier l’image source. Éviter les zones de l’horloge et de l’intitulé.
- **« Conserver la suggestion »** intègre l’image à l’album avec son cadrage et retire son bandeau. Si les écrans sont liés, le choix vaut pour les deux avec leurs cadrages respectifs. Sinon ils sont indépendants. La même œuvre proposée pour une autre fête reste une suggestion. Actualiser le fond affiché si nécessaire, sans avancer la rotation. Sur trois suggestions, en conserver une laisse les deux autres visibles et actives si elles l’étaient. Une mise à jour respecte ces choix et n’ajoute aucune nouvelle suggestion à cet album désormais personnalisé.
- **Ajout d’une image personnelle.** Seul l’ajout validé par l’utilisateur fait passer automatiquement les suggestions restantes de cet album au statut « Masquée ». Elles restent consultables et sortent de la rotation. Si le choix fixe désignait une suggestion, afficher l’image personnelle. Les images conservées gardent leurs réglages. Le masquage concerne les deux écrans liés ou le seul écran visé s’ils sont indépendants. Annuler l’import laisse l’album intact.
- **Écarter et revoir** : mémoriser le refus dans le même périmètre. Une mise à jour ne réintroduit pas une suggestion écartée. Prévoir une liste permettant de la réexaminer et de revenir sur ce choix. Une suggestion conservée devient autonome et survit au retrait de la collection publique. Les cadrages personnels priment toujours, y compris après correction de la proposition par Charles.

### Données et mises à jour

- Séparer le catalogue livré, en lecture seule, des choix de chaque personne. La restauration actuelle du ZIP remplace la bibliothèque. Elle ne convient pas à l’installation des suggestions. Réutiliser les mécanismes de cadrage, d’héritage et de rotation de l’application.
- Donner à chaque proposition un identifiant stable par association et par image, distinct de sa révision, du fichier et de l’ordre dans la liste. Une empreinte détecte les copies déjà présentes, en particulier sur le S25 de référence. Une réoptimisation ne doit pas à elle seule réinitialiser une décision. Exemple : conserver un tableau pour l’Annonciation et l’écarter pour l’Avent doit rester possible même si les deux rendus lisent le même fichier.
- Rendre les mises à jour rejouables, sans doublons ni écrasement des choix existants. Avant de promouvoir une suggestion, vérifier que l’image est lisible et disponible dans le stockage privé. Protéger toute copie encore référencée. Retrouver dans la sauvegarde les préférences d’application et de visibilité, les décisions et les masquages. Inclure les images conservées pour les restituer même sur un autre appareil sans le catalogue. Prévoir le cas des sauvegardes antérieures au catalogue.
- Dans le modèle actuel, le champ `skip` exclut une image des rotations. Il faut aussi contrôler le choix fixe et le passage à une seule image active : une suggestion masquée automatiquement ne doit pas revenir par le choix fixe mémorisé. Vérifier la résolution identique dans l’aperçu, l’essai d’une minute et la tâche Android.

### Vérifications à prévoir

- Contrôler les trois combinaisons du tableau, la subordination visuelle des cases et la persistance des choix après mise à jour et restauration. Tester le troisième dimanche de l’Avent avec et sans application automatique.
- Dans un album de trois suggestions, en conserver une, puis importer une image personnelle. Vérifier successivement que les deux autres restent actives après conservation puis sont masquées après import, en mode fixe et en rotation. Refaire le contrôle après mise à jour.
- Installation neuve hors ligne, mise à niveau depuis la V1.4.0, S25 avec les mêmes images déjà présentes. Deux mises à jour identiques, puis catalogue enrichi, corrigé et réduit. Vérifier l’absence d’annonce et la découverte d’une suggestion le jour concerné. Interruption et espace insuffisant.
- Écrans liés et indépendants, album hérité, rotation, même image dans deux fêtes, refus puis réexamen, modification de cadrage et restauration sur un autre téléphone.
- Distinguer à l’écran une suggestion, une image conservée et un fond personnel. Vérifier la lisibilité et la disparition du bandeau sur les deux écrans. Comparer les jours où une image personnelle doit primer et ceux où une suggestion peut être appliquée.

## Recette de l’import Web

[Parcours implémentés](SPEC.MD#stockage-des-images-et-gestion-de-la-bibliothèque) et [premiers résultats S25](JOURNAL.md#prototype-dimport-web). Reste à vérifier :

- Corbeille après sélecteurs Galerie et Photos, annulation système et lot partiellement éligible. Contrôler le repli quand le sélecteur masque la référence.
- Persistance et réouverture des deux liens après validation, restauration ZIP, optimisations et fusion avec déduplication sur un vrai album de recette.
- Google Images après choix personnel des cookies, autres sites, fichiers très grands, formats rares, pages à authentification, retour exact à la position après abandon du cadrage et coupures réseau. Mesurer le taux d’obtention de grandes reproductions sur dix recherches. Tester la Vierge au voile et un tableau horizontal.
- Évaluer la précision du rapport de ressemblances hors application sur une sélection autorisée. Un moteur classant les œuvres par style reste une évolution possible.

## Vigile pascale

Décisions de produit prises ; pas de mise en œuvre dans V1.1.0. Texte historique de spécification, avec ses propositions à confirmer :

## 33. Vigile pascale — décisions fonctionnelles (14 décembre 2026)
Décisions utilisateur : associer un fond propre à la Vigile pascale, distinct de Pâques ; déterminer par défaut la transition Samedi saint → Vigile par la tombée de la nuit au lieu où se trouve l'utilisateur ; préférence indépendante, désactivée par défaut, permettant d'imposer manuellement l'heure locale de transition (par exemple horaire paroissial). Ne pas relever continuellement la position : quelques relevés espacés de plusieurs heures le Samedi saint. Aucun suivi géographique permanent. Aucun changement de code dans ce retour.
Propositions techniques à valider : définir la tombée de la nuit par la fin du crépuscule civil (centre du Soleil à -6° sous l'horizon), convention astronomique et non seuil prescrit par le Missel. Calcul local hors ligne date/latitude/longitude/fuseau ; position approximative suffisante, priorité à une position récente en cache, sinon requête ponctuelle bornée dans le temps. Par exemple 08:00, 12:00, 16:00, puis vers 19:00 si transition encore à venir, maximum quatre tentatives programmées dans la journée ; arrêter les relevés après transition, aucun relevé les autres jours ni si heure manuelle active. Recalculer l'échéance en cas de changement de fuseau, éviter les doublons et les régressions Vigile → Samedi saint. Android exige consentement explicite et ACCESS_BACKGROUND_LOCATION pour les relevés app fermée ; accès approximatif seulement, pas de réseau ni historique de déplacements, conserver uniquement dernière position utile et heure/qualité du calcul. Repli proposé : lieu de référence configurable (Paris proposé par défaut, signalé), si aucune position récente utilisable ; afficher source/heure calculée et traiter absence de crépuscule aux hautes latitudes par repli explicite à minuit ou heure manuelle. Ne pas promettre exactitude des jobs sous Doze. Réutiliser le module horaire et le JobScheduler existants seulement après validation nocturne ; ne pas modifier la résolution journalière Romcal. Association spécifique à la Vigile (clé stable distincte) disponible dans Rechercher et modes datés, rang/présentation à fixer sans inventer une nouvelle solennité ; repli proposé vers fond de Pâques si absent. Maintenir provisoirement la convention du passage au fond du dimanche de Pâques à minuit, durée propre de la Vigile à confirmer. Simulation date/heure et calendrier doivent reproduire le calcul avec une position de référence mémorisée (pas de relevé en parcourant les dates). Tester nuit, heure manuelle, absence de position, changement de fuseau, priorité liturgique et préservation de l'automatisation existante. Sources : https://liturgie.catholique.fr/celebrer-dans-le-temps/du-careme-au-temps-pascal/la-semaine-sainte/307220-le-triduum-pascal-selon-les-rubriques-de-la-nouvelle-traduction-du-missel-romain/ ; https://aa.usno.navy.mil/faq/RST_defs ; https://developer.android.com/develop/sensors-and-location/location/permissions ; https://developer.android.com/reference/android/location/LocationManager .


## Contributions Romcal

Trois contributions séparées : propre de Paris (sept corrections à confronter à l'amont et aux sources officielles), premières vêpres (module isolé, vérifier périmètre et tests), trace optionnelle des empêchements/transferts. Préparer les PR sans les publier automatiquement ; vérifier l'état de l'amont et conserver le calendrier résolu par défaut. Référence technique et sources dans [romcal-extensions/README.md](romcal-extensions/README.md).

## 45. Contributions Romcal — audit des empêchements en amont (21 décembre 2026)

Compléter la troisième contribution amont déjà prévue (« Impediments/transfer trace »), indépendamment des deux autres (propre de Paris, premières vêpres). Référence détaillée : [romcal-extensions/README.md, investigation du 21 décembre](romcal-extensions/README.md#impedimentstransfer-trace--extension-of-the-existing-contribution-2026-12-21). Rectifier le bilan du propre de Paris : sept corrections locales depuis V0.10.2, dont Louise de Marillac (suppression du 15 mars propre à Paris au profit du 9 mai français ; voir §§34–35, décret particulier non retrouvé). L'exclusion de la dédicace conditionnelle dans le contexte de l'APK est distincte.

- Fondement : Normes universelles de l'année liturgique et du calendrier, nos 16, 42, 59–60 ; *Ordo lectionum Missae*, deuxième édition typique (1981), Praenotanda n° 103, *Notitiae* 17 (1981), p. 396 ([source primaire](https://www.cultodivino.va/content/dam/cultodivino/rivista-notitiae/1980/notitiae-17-%281981%29/Notitiae-180-181-182-183-1981.pdf#page=45)) : la Trinité et le Christ-Roi sont expressément donnés en exemples de dimanches empêchés. Distinguer une célébration/son formulaire réellement empêché(e) d'une définition sans occurrence (p. ex. férie privilégiée du 20 décembre 2026, qui est un dimanche ; l'antienne O Clavis David reste celle des vêpres). Ne pas présenter cette dernière comme empêchée.
- Tests manuels signalés par l'utilisateur sur le S25 le 21/12/2026 : absences confirmées dans la liste des célébrations datées, en accord avec l'inspection de Romcal épinglé : 30/12/2022 (sixième jour de l'octave de Noël, Sainte Famille), 14/05/2026 (jeudi de la sixième semaine du temps pascal, Ascension), 31/05/2026 (IXe dimanche du TO, Trinité), 22/11/2026 (XXXIVe dimanche du TO, Christ-Roi). Les trois premiers candidats sont annulés à la construction des dates ; le dernier est remplacé dans les définitions du temporal. Cas complémentaires à auditer et tester : VIIe dimanche pascal si Ascension dominicale, IIe dimanche après Noël si Épiphanie coïncidente, Fête-Dieu, Sacré-Cœur, et contrôles négatifs des définitions réellement sans occurrence. Ne pas considérer automatiquement tout résultat null comme un empêchement.
- Périmètre envisagé de la PR : trace structurée optionnelle des célébrations omises, empêchées, transférées (motif et dates) et distinction avec la non-occurrence, y compris les exclusions en amont de resolveOccurrences et les substitutions de définition. Conserver intégralement le résultat par défaut de Romcal ; API à discuter avec les mainteneurs. Utiliser uniquement des entrées diagnostiques grisées/inactives dans l'interface de l'APK selon §27, sans modifier calendrier résolu, choix courant, héritage, rotations d'albums, notification, widget, automatisation ou associations existantes. Vérifier la révision amont actuelle avant PR, automatiser les cas positifs/négatifs et la non-régression des calendriers résolus. Aucun correctif de code, build ni publication de PR externe dans cette mise à jour documentaire.


## Couleurs liturgiques sur le téléphone — priorité très basse pour les trois pistes

**Deux options à tester et, si les essais sont concluants, à implémenter.** Vérifier d’abord sur le lanceur du S25 si les interfaces accessibles à l’application permettent ces changements. Chaque option serait indépendante et suivrait la couleur liturgique en cours. Respecter les choix manuels de l’utilisateur, y compris ceux faits pendant l’activation. Vérifier la lisibilité et la restitution des couleurs après désactivation.

1. **Fond des dossiers d’applications de l’écran d’accueil.** Teinter les dossiers restés au réglage par défaut. Garder la couleur des dossiers personnalisés. Seule exception : si cette couleur est déjà celle du temps liturgique, la nuancer légèrement pour que le dossier se distingue encore des autres. Exemple : pendant l’Avent, décaler le violet d’un dossier déjà violet, garder un dossier rouge tel quel et remettre le violet d’origine dès que la coïncidence cesse.
2. **Fond des pastilles de notification sur les icônes.** Tester la même logique sur les pastilles du lanceur. Vérifier si leur fond peut être modifié tout en conservant les réglages existants et en distinguant les couleurs identiques. Contrôler la lisibilité des chiffres et la visibilité des points sur fonds clairs et sombres. Distinguer ces pastilles du disque de la notification liturgique et des widgets.

**Thème général — simple idée, très basse priorité.** Envisager de remplacer le blanc par la couleur liturgique en cours partout où le thème du téléphone le permet. Périmètre et faisabilité à explorer, sans décision de développement. Examiner notamment les contrastes et le cas des éléments blancs qui servent à lire du texte ou à identifier une commande. Ce chantier est distinct du thème de l’application pendant l’essai d’une minute.

## Soutien, mises à jour et suivi d’usage

- **Priorité moyenne — Offrir un café** (« Buy me a coffee »). Ajouter un bouton qui ouvre un site où verser une petite somme à l’auteur pour le remercier. Le site reste à choisir.
- **Priorité basse — Journal d’utilisation.** Recueillir des données d’usage uniquement avec l’accord préalable de chaque utilisateur.
- **Priorité basse — Mises à jour automatiques.** Télécharger et installer automatiquement les nouvelles versions.
- **Priorité basse — Nouveautés de la version X.** Présenter en français les changements de la version dans un écran dédié.

## Chantiers suspendus ou facultatifs

- **Remplacement de l’interface HTML/WebView locale — facultatif, priorité minimale.** Évaluer un jour le bénéfice, le coût de migration et le maintien des interactions de cadrage avant de choisir une technologie. Aucune cible arrêtée. Le nettoyage des dialogues peut avancer indépendamment. Le navigateur intégré reste nécessaire à la recherche d’images.

- Widget LockStar sous l'horloge : A/B maintenus en test, pas de réintroduction généralisée sans décision ; l'intitulé incrusté est la solution actuelle.
- Now Bar / notification promue : essai sans intérêt retenu, retiré ; aucun développement prévu.
- [Repères de cadrage automatiques](#repères-de-cadrage-automatiques) : piste facultative détaillée dans la rubrique Cadrage. Le service optionnel est intégré. L’édition classique de secours conserve le tracé et les captures.
- Icône vraiment indépendante du lanceur et du thème global de One UI : objectif facultatif non atteint de façon universelle ; le compromis V0.12.8 est accepté, aucune nouvelle tentative automatique.
- Fond post-Épiphanie : suggestion facultative non demandée. Antiennes Ô déjà traitées dans les intitulés, pas comme subdivision.
- Diffusion et portabilité : vérifier les autres appareils et dimensions ; ne pas publier de release ni promettre une compatibilité non vérifiée.

## Règle de maintien à jour

Une idée peut être ajoutée ici avec son statut et ses questions. Après implémentation, déplacer la description applicable dans la rubrique thématique de la spec (sans l'y ajouter comme « évolution »), enregistrer la version dans le changelog et les résultats/réserves dans le journal. Ne pas supprimer un travail restant simplement parce qu'une partie du chantier est implémentée.
