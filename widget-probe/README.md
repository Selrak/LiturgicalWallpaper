# Test LockStar 0.1.0
Standalone application fr.selrak.lockstarprobe; never changes the wallpaper or the main application. Standard AppWidgetProvider with RemoteViews, transparent single TextView, resizable, home_screen|keyguard, no periodic widget update or runtime permissions. User adds it via LockStar. Style: 11–20 sp, sans-serif normal/medium/bold, white/black; default 14 sp medium white. The fixed sample title is deliberately NOT a calendar computation. A one-shot non-persisted JobScheduler job changes it after a minimum of 60 seconds with 90-second deadline (Android may defer beyond this, notably Doze). Diagnostic records the execution timestamp, whether device was locked, whether screen was interactive and the number of widget IDs targeted; does not certify rendering by the host. Cancel the job on widget removal; no polling, wake lock, exact alarm, accessibility, network, boot receiver or exemption from battery optimization. No click action on widget.
 
## Physical test
1. Add widget from LockStar, place under the date, resize and save. Compare font and baseline to native date.
2. Set LockStar transparency so text remains fully opaque; background comes from the widget and is transparent. Check actual lock screen, not just editor.
3. Compare 12/14/16 sp, normal/medium/bold. Try the long title.
4. Launch test from app with widget already bound, lock immediately, observe after roughly two minutes without unlocking/opening app. If unchanged, observe again after five minutes. Screenshot and then open app for diagnostic. Delay is not exact. A job that ran while locked but text does not change points to host caching; a job that did not run points to scheduling.
5. Remove experimental widget and uninstall only Test LockStar when done.

Build: bash widget-probe/build.sh (requires project signing config). CI uses same compile-only step and isolated pinned signature. Main app unchanged. Sources: https://developer.android.com/reference/android/appwidget/AppWidgetProviderInfo ; https://developer.android.com/reference/android/app/job/JobInfo.Builder .

## 0.2.0 — expérience native Samsung
Le premier widget flottant reste inchangé. Un second fournisseur, « Intitulé natif (test 2×1) », déclare les métadonnées complication et attributs constructeur décrits par Tim Jang (28/11/2026, https://zenn.dev/lalatap/articles/72e03639a7d3d6). API Samsung non publique, confirmée par cet auteur sous One UI 8.5 uniquement. Le texte utilise le même modèle et la même actualisation ponctuelle. Rechercher le nouveau widget dans l'éditeur Samsung natif sous l'horloge (pas App Widgets dans LockStar). Rétablir les notifications habituelles. Retirer provisoirement le widget flottant pour distinguer les deux. Vérifier apparition, ajout, notifications réelles et texte court/long. Les dimensions 2×1, fond en capsule et rendu monochrome peuvent limiter le résultat. Aucun changement de permission, aucune modification de SystemUI. Pas de garantie que One UI 9 accepte ce fournisseur.

## 0.3.0 — comparaison native One UI 9
Conserver le fournisseur natif 2×1 monotone sans changer son XML ni son composant. Ajouter trois fournisseurs séparés : 3×1 wideSmall monotone, 4×1 medium monotone, 2×1 small colorful. Même texte, taille, graisse, couleur et fond applicatif transparent ; aucun ajout de permission. L'hôte Samsung décide de la taille et de la capsule ; les dimensions déclarées ne garantissent pas la présence au catalogue. 3×1 et 4×1 ne sont pas apparus lors de l'essai One UI 8.5 de Tim Jang. Tester sous One UI 9 / Android 17. Comparer un widget à la fois, sans déplacer ni masquer les notifications, avec le titre long à 14 sp Medium puis 12 sp si nécessaire. Noter la présence, la largeur réelle (diagnostic), le fond et la lisibilité. Test ponctuel 1 min (deadline 90 s) puis 30 min (deadline 32 min), observer à 2/5 et 35 min respectivement sans déverrouiller ; relever diagnostic après observation. JobScheduler peut différer. Redémarrer après exécution et vérifier le maintien du widget et du dernier texte, non la persistance du job en attente. Ne pas modifier les réglages de batterie. Aucune modification de l'application principale.

## 0.4.0 — deuxième contrat Samsung
Référence 2×1 et fournisseurs de 0.3.0 inchangés. Neuf nouveaux fournisseurs (A–I), même texte, fond transparent, aucune permission nouvelle. Sources : https://github.com/thatjoshguy67/blur-widget-demo/wiki/Lock-Screen-Widgets et https://github.com/manaratalmuslim/OneUI-LockScreen-Widgets . C reproduit les déclarations de taille/catégorie/monotone du premier exemple (sans polling, ServiceBox, configuration ou métadonnée complication) ; ce n'est pas une reproduction complète du projet. G transpose le second exemple à small et conserve complication ; H extrapole medium, E et I extrapolent les noms de layouts WideSmall. Toutes les valeurs supérieures à small pour lockWidgetSize/monotoneWidgetSize restent hypothétiques.

| Variante | Déclaration |
|---|---|
| A | Catégorie 0x2000 · 2×1 |
| B | Monotone info · 2×1 |
| C | Blur demo · small/medium |
| D | Monotone info · 4×1 |
| E | Monotone info · 3×1 |
| F | 2×1 redimensionnable |
| G | Keyguard · small |
| H | Keyguard · small/medium |
| I | Monotone multi · 2/3/4 |

Recette : photo du catalogue après mise à jour ; noter A–I visibles. Ajouter un à la fois, enregistrer l'écran, vérifier notifications et titre long avec taille 14 sp Medium, comparer largeur et capsule à la référence. Pour F/H/I tenter redimensionnement si l'hôte le permet. Copier le diagnostic après ajout (taille offerte par l'hôte, catégorie, cellules déclarées, mode resize). La présence au catalogue ne prouve pas la taille réelle. Si seul 2×1 reste disponible, inspecter via ADB les APK du firmware plutôt que multiplier les déclarations. Aucun ServiceBox, root, LSPosed, accès aux notifications ou modification de SystemUI.
