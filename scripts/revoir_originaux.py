#!/usr/bin/env python3
"""Compare a LiturgicalWallpaper ZIP with selected folders. No deletion commands."""
import argparse
import base64
import hashlib
import html
import io
import json
import math
import os
from pathlib import Path, PurePosixPath
import re
import shlex
import subprocess
import sys
import warnings
import zipfile
from dataclasses import dataclass

from PIL import Image, ImageOps

LIMIT = 60 * 1024 * 1024
EXT = {'.png', '.jpg', '.jpeg', '.bmp', '.webp', '.avif', '.heic', '.gif'}
warnings.simplefilter('error', Image.DecompressionBombWarning)


@dataclass
class Picture:
    name: str
    size: tuple
    weight: int
    sha: str
    edges: int
    colors: bytes
    thumb: str


def describe(name, data):
    if not data or len(data) > LIMIT:
        raise ValueError('Taille non prise en charge')
    with Image.open(io.BytesIO(data)) as original:
        original.draft('RGB', (480, 480))
        # Get dimensions from the header before JPEG draft decoding.
        with Image.open(io.BytesIO(data)) as header:
            w, h = header.size
            if header.getexif().get(274, 1) in (5, 6, 7, 8):
                w, h = h, w
        if getattr(original, 'is_animated', False):
            raise ValueError('Animation')
        original.thumbnail((480, 480))
        small = ImageOps.exif_transpose(original).convert('RGBA')
        rgb = Image.new('RGB', small.size, 'black')
        rgb.paste(small, mask=small.getchannel('A'))
        colors = rgb.resize((12, 12), Image.Resampling.LANCZOS).tobytes()
        gray = list(rgb.convert('L').resize((17, 16), Image.Resampling.LANCZOS).tobytes())
        bits = 0
        for row in range(0, len(gray), 17):
            for x in range(row, row + 16):
                bits = (bits << 1) | (gray[x] > gray[x + 1])
        out = io.BytesIO()
        rgb.save(out, 'JPEG', quality=82)
        thumb = base64.b64encode(out.getvalue()).decode('ascii')
        return Picture(name, (w, h), len(data), hashlib.sha256(data).hexdigest(), bits, colors, thumb)


def match(source, library):
    """High precision for resized/recompressed files, never classify a crop as exact."""
    best = None
    for target in library:
        if source.sha == target.sha:
            return 'Identique octet par octet', target
        w, h = source.size
        x, y = target.size
        if abs(w * y / (h * x) - 1) > .035:
            continue
        distance = (source.edges ^ target.edges).bit_count()
        if distance > 34:
            continue
        error = math.sqrt(sum((a-b)**2 for a, b in zip(source.colors, target.colors)) / len(source.colors))
        if error <= 15 and (best is None or distance + error < best[0]):
            best = (distance + error, target)
    if best:
        return 'Ressemblance à vérifier', best[1]
    return None


def reference_images(backup):
    with zipfile.ZipFile(backup) as z:
        if z.getinfo('manifest.json').file_size > 32*1024*1024:
            raise ValueError('Manifeste trop grand')
        manifest = json.loads(z.read('manifest.json'))
        if manifest['format'] != 'fond-liturgique-sauvegarde' or manifest['version'] != 1:
            raise ValueError('Format de sauvegarde inconnu')
        library = manifest['prefs']['library']
        state = json.loads((library.get('v2') or library['v1'])['v'])
        targets = {}
        for key, album in state['associations'].items():
            for photo in album['photos']:
                targets.setdefault(photo['id'], set()).add(key)
        for identifier, albums in targets.items():
            entry = 'images/' + identifier
            if not re.fullmatch('[a-f0-9-]{36}', identifier) or z.getinfo(entry).file_size > LIMIT:
                raise ValueError('Référence de sauvegarde invalide')
            yield describe(' · '.join(sorted(albums)), z.read(entry))


def candidates(opts):
    if opts.local:
        for directory in opts.local:
            if not directory.is_dir():
                raise ValueError('Dossier local invalide')
            for path in directory.rglob('*'):
                if not path.is_symlink() and path.is_file() and path.suffix.lower() in EXT:
                    yield str(path), lambda f=path: f.read_bytes() if f.stat().st_size <= LIMIT else b''
        return

    def adb(*args, timeout=30):
        return subprocess.check_output(['adb', '-s', opts.serial, *args], timeout=timeout)

    if adb('get-state').strip() != b'device':
        raise ValueError('Téléphone indisponible')
    for folder in opts.folder or ['Download']:
        path = PurePosixPath(folder)
        if path.is_absolute() or '..' in path.parts or not path.parts or path.parts[0].lower() == 'android':
            raise ValueError('Choisir un sous-dossier public relatif à /sdcard')
        command = 'find ' + shlex.quote('/sdcard/' + str(path)) + ' -type f -size -62914561c -print0'
        names = adb('exec-out', command, timeout=60).split(b'\0')
        for raw in names:
            name = raw.decode('utf-8')
            if name.startswith('/sdcard/') and PurePosixPath(name).suffix.lower() in EXT:
                yield name, lambda f=name: adb('exec-out', 'cat ' + shlex.quote(f))


def figure(pic, label):
    return (f'<figure><strong>{label}</strong><img alt="{label}" src="data:image/jpeg;base64,{pic.thumb}">'
            f'<figcaption>{pic.size[0]} × {pic.size[1]} · {pic.weight/1e6:.2f} Mo<br>'
            f'{html.escape(pic.name)}</figcaption></figure>')


def report(opts):
    library = list(reference_images(opts.backup))
    if not library:
        raise ValueError('Sauvegarde sans photo liturgique')
    count = errors = found = 0
    seen = set()
    with opts.output.open('x', encoding='utf-8') as out:
        os.chmod(opts.output, 0o600)
        out.write("""<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Originaux à examiner</title><style>
body{font:16px system-ui;max-width:900px;margin:2em auto;padding:0 12px;color:#392324;background:#faf5eb}
section{margin:2em 0;padding:16px;border:1px solid #d5c6b7;border-radius:12px;background:white}
article{display:flex;gap:12px}figure{margin:0;width:50%;overflow-wrap:anywhere}img{width:100%;height:34vh;display:block;object-fit:contain;background:#251c20;margin:10px 0}
button{font:inherit;padding:12px;background:#662e31;color:white;border:0;border-radius:8px}label{display:block;margin:10px 0}input{width:21px;height:21px;vertical-align:middle}
</style><h1>Originaux à examiner</h1><p>Rapport local et privé. Les cases créent une liste de vérification. Aucun fichier ne sera effacé.
Les fonds sont comparés à votre export, qui peut différer de la bibliothèque actuelle. Vérifiez la qualité, les autres usages et les sauvegardes avant de déplacer un original dans la corbeille du téléphone.</p>
<button id="save">Exporter ma sélection</button> <output>0 sélection</output>""")
        for path, read in candidates(opts):
            if path in seen:
                continue
            seen.add(path)
            count += 1
            try:
                source = describe(path, read())
            except (OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
                errors += 1
                continue
            pair = match(source, library)
            if not pair:
                continue
            found += 1
            reason, target = pair
            out.write(f'<section><h2>{reason}</h2><article>'+figure(source, 'Fichier à examiner')+
                      figure(target, 'Copie dans le fond')+'</article>')
            if any(a>b for a, b in zip(source.size, target.size)):
                out.write('<p><b>Le fichier à examiner est plus défini sur au moins un axe.</b></p>')
            out.write(f'<label><input type="checkbox" value="{html.escape(path, quote=True)}" data-bytes="{source.weight}" data-sha="{source.sha}"> Ajouter à ma liste de nettoyage manuel</label></section>')
        out.write(f'<p>{len(library)} fonds · {count} fichiers examinés · {found} propositions · {errors} illisibles ou non pris en charge.</p>')
        out.write("""<script>
function checked(){return [...document.querySelectorAll('input:checked')].map(e=>({path:e.value,sha256:e.dataset.sha,bytes:+e.dataset.bytes}));}
document.onchange=()=>{const a=checked();document.querySelector('output').textContent=a.length+' fichier(s) · '+(a.reduce((s,p)=>s+p.bytes,0)/1e6).toFixed(2)+' Mo';};
document.getElementById('save').onclick=()=>{
 const link=document.createElement('a');link.download='originaux-a-verifier.json';
 link.href=URL.createObjectURL(new Blob([JSON.stringify(checked(),null,2)],{type:'application/json'}));
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
</script></html>""")
    print(f'{len(library)} fonds, {count} fichiers, {found} propositions, {errors} ignorés. Rapport privé : {opts.output}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('backup', type=Path, help='Sauvegarde ZIP de Fond liturgique')
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--serial', help='Numéro du téléphone dans adb devices -l')
    group.add_argument('--local', type=Path, action='append', help='Dossier sur le Mac, répétable')
    parser.add_argument('--folder', action='append', help='Dossier relatif à /sdcard, répétable (par défaut Download)')
    parser.add_argument('--output', type=Path, required=True, help='Nouveau rapport HTML privé')
    args = parser.parse_args()
    if args.local and args.folder:
        parser.error('--folder nécessite --serial')
    try:
        report(args)
    except (ValueError, KeyError, zipfile.BadZipFile, OSError, subprocess.SubprocessError) as error:
        sys.exit(f'Analyse interrompue : {error}')
