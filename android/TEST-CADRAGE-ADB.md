# Recette V1.2.0 — cadrage (Codex / S25)

À faire sur Android 17 / One UI 9 avec l'APK stable signé. Ne pas exécuter ce protocole en aveugle sur une autre cible. Aucune commande ne doit effacer les données, désinstaller, modifier l'heure, contourner le PIN ou changer les préférences globales Samsung. Préparer une célébration/association de test désignée par Charles ; ne pas écraser une photo existante sans accord. Les captures et sauvegardes contiennent potentiellement des données privées : garder localement et ne transmettre que des extraits nécessaires.

## Migration, avant installation

1. Depuis V1.1.1, exporter une sauvegarde par Préférences. Garder le fichier **avant.zip**. Faire cette étape avant de changer d'APK ; si indisponible, noter « non testé » pour la comparaison réelle. Noter la célébration, les images réellement affichées, et éviter un intervalle de rotation pendant la comparaison.
2. Sur Mac, choisir le transport en ligne avec `adb devices -l`. Ne pas sélectionner un ancien transport hors ligne. Affecter par exemple `export ANDROID_SERIAL=10.97.22.142:5555` (remplacer par le serial réel).
3. Vérifier certificat et version : `apksigner verify --print-certs /chemin/LiturgicalWallpaper-v1.2.0.apk`. Empreinte attendue : celle de `android/signing-cert.sha256`. Puis `adb -s "$ANDROID_SERIAL" install -r /chemin/LiturgicalWallpaper-v1.2.0.apk`. Attendre la fin de l'analyse de sécurité, ouvrir l'application, relever toute erreur. Pas de `-d`, ni réinstallation destructive.
4. Sans changer les cadrages, exporter **apres.zip**. Depuis la racine du dépôt :

   ```sh
   python3 android/test-tools/framing_adb.py compare avant.zip apres.zip
   ```

   Le script contrôle tous les albums et entrées, y compris les deux cadrages liés, masques, pids, préférences et hash des copies/références de repères. Une éventuelle rotation naturelle différente est une observation à expliquer, pas une réussite ou un échec automatique. L'export n'inclut pas les fonds personnels locaux : vérifier séparément que leurs références et leur état demeurent utilisables. Ne pas committer les archives. Une erreur de migration doit arrêter les changements, ne jamais réinitialiser la bibliothèque.

## Mire et captures

```sh
python3 android/test-tools/framing_adb.py fixture /tmp/mire-cadrage.png
adb -s "$ANDROID_SERIAL" push /tmp/mire-cadrage.png /sdcard/Download/mire-cadrage.png
adb -s "$ANDROID_SERIAL" shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/mire-cadrage.png
python3 android/test-tools/framing_adb.py snapshot --serial "$ANDROID_SERIAL" /tmp/fond-cadrage/01
```

Si le scanner ne rend pas la mire visible, la sélectionner via Fichiers/Downloads. La mire comprend des aplats séparés par des frontières verticales x=200 et 740, horizontales y=280 et 475, une bande fine et une diagonale qui ne devrait pas être aimantée. Le helper ne contrôle pas les pixels automatiquement : il capture l'écran courant, dimensions/densité, version et état WallpaperManager. Répéter avec des dossiers numérotés. Tous les appels ADB du helper ont un délai maximal et un serial explicite ; en cas de perte du Wi-Fi, arrêter et reconnecter avant de reprendre.

## Scénarios

- **C1** choisir/importer la mire sur une cible de test en simulation, ouvrir le cadrage. Ouvrir Cadrage > Modifier le rognage, vérifier la vue entière, le cadre écran en tirets et les huit poignées accessibles. Capturer.
- **C2** déplacer un côté puis un coin : grille de tiers tant que le doigt est posé, voile hors zone ; le côté/coin opposé reste fixe hors correction de ratio. Prolonger le geste au-delà de l'image puis revenir sans lever le doigt : pas d'inversion, pas de sortie du rectangle ni de saut. Déplacer ensuite la zone par son intérieur, sans changer l'image.
- **C3** revenir au cadrage normal : mêmes translation et zoom qu'avant le mode dédié, remplissage noir hors rectangle. Déplacer/zoomer jusqu'à faire disparaître un bord puis ne laisser visible qu'une partie d'un autre : poignée au milieu du segment visible, aucun faux bouton pour le bord totalement masqué ; récupérer le bord en mode dédié. Vérifier que les boutons au-dessus de l'image ne déclenchent aucun geste.
- **C4** vérifier Recentrer/Ajuster/Remplir sur le rectangle retenu, Réinitialiser le rognage indépendant, annuler/rétablir ; quitter sans valider et rouvrir : aucune modification persistée. Valider ensuite un rognage, vérifier miniature, fond réellement appliqué et relecture après fermeture/redémarrage. Les repères, poignées, traits, voile et grille ne sont jamais incrustés. Comparer les deux cadrages d'un album lié, puis reprendre explicitement le cadrage de l'autre écran. Vérifier également l'activation du fond personnel sans modification de celui-ci.
- **M1** aimant activé : déplacer près du centre vertical, puis horizontal : guides en tirets, un seul axe ne bloque pas l'autre. Approcher un bord du cadre écran : trait doré sur le bord ; s'en éloigner lentement : hystérésis sans collage permanent. Tester deux bords orthogonaux.
- **M2** pince à deux doigts : maintenir un bord, puis deux orthogonaux ; approche d'une échelle exactement adaptée à deux bords opposés, relâchement en dépassant le seuil. Aucun étirement ni saut au passage à un doigt. Ce test requiert des doigts humains (ADB `input swipe` est mono-pointeur).
- **M3** déplacer intentionnellement horizontalement/verticalement, sortir de la contrainte par mouvement perpendiculaire ; vérifier un déplacement oblique libre. Aimant désactivé : pas de contrainte ni guide temporaire, mais les limites du rognage restent obligatoires ; réouvrir l'application, préférence conservée.
- **M4** rognage au format de l'écran : rectangle doré, sans changement involontaire de zoom ; s'écarter puis revenir. Tester aussi des images horizontales, très hautes, cadre minuscule. Un cadre minuscule peut atteindre la limite z=4 : message prévu.
- **E1** mire : aimanter une poignée à une frontière colorée x=200/740 ou y=280/475 ; déplacer/zoomer ensuite la composition pour que cette frontière interne atteigne un bord du cadre écran. Les bords internes masqués par le rognage ne doivent pas attirer. Pas de ligne permanente, pas de magnétisme sur la diagonale. Répéter sur une peinture/photo réelle et un aplat uniforme. Les frontières sont estimées, pas garanties au pixel source ; noter fausses détections, latence, qualité du relâchement.
- **R1** annuler un geste par navigation système / interruption d'Android (sans contournement du verrouillage) : retour visuel au cadrage précédent sans écriture ; vérifier réouverture et maintien du vrai choix/rotation. Vérifier les repères persistants, la notification et le titre de verrouillage, et une simulation appliquée puis retour Aujourd'hui.

### Automatisation raisonnable

Codex sur le Mac peut mesurer le téléphone, capturer avant/après, comparer les sauvegardes, analyser les images de la mire, relever les IDs système et simuler les tapes/glissements simples avec `adb -s "$ANDROID_SERIAL" shell input tap X Y` et `input swipe X1 Y1 X2 Y2 DUREE_MS`. Les coordonnées doivent être obtenues sur la capture actuelle, jamais déduites d'une résolution supposée. Ne pas multiplier les commandes en cas de timeout. Il ne faut pas utiliser `run-as`/root, instrumentation système intrusive, modification de l'horloge ni injection de données privées. Les gestes multi-touch, la perception de l'hystérésis et le rendu sur l'écran verrouillé exigent une recette humaine ; les vérifications d'état/contours ne prouvent pas à elles seules la qualité visuelle. Résultats par scénario : OK / KO / non testé, remarque, capture si utile et version/serial (anonymiser avant partage). Consigner dans JOURNAL.md et enlever uniquement les recettes réellement achevées de ROADMAP.md.
