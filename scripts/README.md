# Originaux à examiner

L’outil [revoir_originaux.py](revoir_originaux.py) se lance une fois sur le Mac avec un **export ZIP récent** de l’application. Il fonctionne aussi avec la bibliothèque d’avant le prototype. Il lit les fichiers de l’export en mémoire, puis compare les images de chaque dossier choisi aux copies associées aux célébrations. Les fonds personnels, aperçus et repères sont exclus des références.

## Préparer le Mac

Depuis la racine du dépôt, avec Python 3.10+ et Pillow (bibliothèque de lecture des images) :

```sh
python3 -m venv work/revue-photos
work/revue-photos/bin/python -m pip install 'Pillow>=11.3'
adb devices -l
```

Dans Fond liturgique → Préférences → Sauvegarde, exporter un ZIP sur le téléphone et le copier sur le Mac. Remplacer le chemin d’exemple et le numéro de série par ceux de la sauvegarde et du téléphone en ligne.

```sh
work/revue-photos/bin/python scripts/revoir_originaux.py ~/Downloads/sauvegarde.zip \
  --serial NUMERO_ADB --folder Download --folder Pictures/Fonds \
  --output ~/Documents/revue-fonds.html
```

Pour commencer par les seuls téléchargements, omettre les deux options `--folder`. Chaque dossier est parcouru récursivement. Utiliser un chemin relatif à /sdcard, respecter la casse, entourer les espaces de guillemets. La connexion doit rester active. Les commandes ADB ciblent le numéro indiqué et lisent les fichiers avec find et cat. Le script ne modifie aucun fichier du téléphone.

Pour travailler sans téléphone sur un dossier déjà copié sur le Mac :

```sh
work/revue-photos/bin/python scripts/revoir_originaux.py ~/Downloads/sauvegarde.zip \
  --local ~/Downloads/Fonds --output ~/Documents/revue-locale.html
```

## Examiner les propositions

Ouvrir le nouveau fichier HTML dans le navigateur. Les deux vignettes montrent les fichiers entiers, avant tout cadrage. Chaque fichier examiné donne au plus une proposition. Le programme donne la priorité aux octets identiques (SHA-256), puis aux reproductions de proportions voisines avec des contours et des couleurs proches. Une réduction ou une recompression peut donner une ressemblance. Un fort recadrage, un changement de contraste ou une image animée peuvent empêcher le rapprochement. Les formats pris en charge dépendent de Pillow. Les fichiers de plus de 60 Mio ou de 100 millions de pixels sont exclus.

Vérifier la définition, les sauvegardes et les autres usages. Un fichier optimisé dans l’application peut être la seule copie restante après un nettoyage. Rien n’est présélectionné. Cocher uniquement les propositions à examiner puis cliquer sur **Exporter ma sélection**. Le JSON donne les chemins, tailles et empreintes des fichiers. Déplacer ensuite manuellement les originaux choisis dans la corbeille du téléphone. Le rapport et le JSON sont privés et restent hors du dépôt. Le HTML fonctionne hors ligne avec ses propres vignettes et refuse d’écraser un rapport existant.

Test local sur images synthétiques, sans accès ADB :

```sh
work/revue-photos/bin/python -B scripts/test_revoir_originaux.py
```
