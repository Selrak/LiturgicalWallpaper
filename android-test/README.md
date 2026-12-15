# Recette ADB locale (macOS, Python 3.8+)
Infrastructure extensible, premier adaptateur : Test Notification liturgique 0.3.1. Aucun questionnaire. Pas d'accès distant au Mac, pas de root, aucune modification de sécurité, pas d'accès applicatif aux notifications tierces. Le prototype signé debug contient un récepteur ADB protégé par DUMP, exclu du source set release et de Fonds liturgiques.

Depuis la copie Git locale :
    git fetch origin
    git switch experiment-notification
    git pull --ff-only
    adb devices
    python3 android-test/test_android.py notification --apk /chemin/Test-Notification-liturgique-0.3.1.apk --sleep

Si déjà installé, omettre --apk. Déverrouiller au début ; si permission notification non accordée, l'autoriser une fois. Le script ne révoque ni n'octroie de permission. Il écrase les réglages et retire les notifications du seul prototype, puis désactive ses rappels. Aucun changement de Fonds liturgiques. --sleep éteint l'écran pour le dernier essai et le laisse éteint ; ne pas utiliser pendant un autre test nocturne. --matrix facultatif : 24 combinaisons. --serial pour plusieurs appareils. Rapports report.json et report.md sous android-test-results/horodatage, à transmettre. Les tests distinguent PASS/FAIL/ERROR/SKIP/OBS. Les jobs forcés ne prouvent pas la périodicité naturelle. Balayage via UI Automator ciblé, échec de localisation = SKIP, jamais Effacer tout. Galaxy AI, teinte visuelle, pop-up et redémarrage pas certifiés automatiquement. --screenshots facultatif : capture locale avant les essais ; peut montrer des données personnelles, ne pas transmettre sans vérification. Pas de dump XML conservé. Pas de collecte de journaux privés ou de PIN.

Tests hôte : python3 -m unittest discover -s android-test -p 'test_harness.py'. Le CI lance ces tests, compile/lint puis signe. Première recette réelle à faire sur S25, les comportements One UI peuvent imposer un ajustement. Réutiliser ADB/Report et ajouter des adaptateurs séparés pour Fonds liturgiques, LockStar et autres projets, sans importer le pont debug dans la production.
