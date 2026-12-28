#!/usr/bin/env python3
"""Non-destructive helpers for the framing acceptance test. Standard library only."""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import zipfile
import zlib

PACKAGE = 'fr.selrak.liturgicalwallpaper'
FULL = dict(left=0, top=0, right=1, bottom=1)

def require(condition, message):
    # python -O must never disable a backup integrity check.
    if not condition:
        raise ValueError(message)


def read_backup(path):
    with zipfile.ZipFile(path) as z:
        manifest = json.loads(z.read('manifest.json'))
        require(manifest['format'] == 'fond-liturgique-sauvegarde' and manifest['version'] == 1,
                'Unsupported backup format')
        prefs = manifest['prefs']
        lib = prefs['library']
        state = json.loads((lib.get('v2') or lib['v1'])['v'])
        require(state['version'] == 4, 'Expected current v4 album schema')
        files = {name: hashlib.sha256(z.read(name)).hexdigest() for name in z.namelist()
                 if name.startswith(('images/', 'guides/'))}
        settings = {key: prefs[key] for key in ('framing_guides', 'liturgical_notification')}
        settings['framing_guides'].setdefault('magnet_enabled', {'t': 'b', 'v': True})
        return state, files, prefs.get('rotation', {}), settings

def frames(state):
    for key, album in state['associations'].items():
        for photo in album['photos']:
            if key.startswith('both|'):
                yield photo['home']
                yield photo['lock']
            else:
                yield photo


def compare(before, after):
    a, af, ar, settings_a = read_backup(before)
    b, bf, br, settings_b = read_backup(after)
    count = 0
    for frame in frames(a):
        frame.setdefault('crop', FULL)
        frame.setdefault('fillColor', '#000000')
        count += 1
    for frame in frames(b):
        require('crop' in frame and 'fillColor' in frame, 'Missing explicit framing fields')

    # Navigation may change on launch. Persisted settings and image bytes may not.
    require(a['associations'] == b['associations'], 'Association / crop / identity differs')
    for key in ('prefs', 'use'):
        require(a.get('ui', {}).get(key, {}) == b.get('ui', {}).get(key, {}), f'UI {key} differs')
    require(settings_a == settings_b, 'Guide or notification settings differ')
    require(af == bf, 'Images or guide references differ')
    print(f'PASS: {len(a["associations"])} associations, {count} cadrages, {len(af)} files identical.')
    print('Rotation identical.' if ar == br else 'OBS: rotation differs; inspect natural deadlines, do not claim corruption or success.')

def fixture(path):
    w, h = 1000, 800
    rows = bytearray()
    for y in range(h):
        rows.append(0)
        for x in range(w):
            rgb = (230, 235, 240) if x < 200 else (170, 45, 80) if x < 740 else (18, 110, 75)
            if 280 <= y < 475 and 200 <= x < 740:
                rgb = (242, 197, 50)
            if 45 <= x < 73 and 65 <= y < 735:
                rgb = (0, 0, 0)
            if abs(x - y - 100) < 3:
                rgb = (255, 255, 255)
            rows.extend(rgb)
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) +
                     chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b''))
    print(path)

def adb(serial, *args, timeout=20):
    return subprocess.run(['adb', '-s', serial, *args], check=True, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, timeout=timeout).stdout

def snapshot(serial, directory):
    directory.mkdir(parents=True, exist_ok=True)
    state = adb(serial, 'get-state').decode().strip()
    if state != 'device':
        raise RuntimeError(f'ADB state: {state}')
    (directory / 'screen.png').write_bytes(adb(serial, 'exec-out', 'screencap', '-p'))
    for name, args in [('display.txt', ('shell','wm','size')), ('density.txt', ('shell','wm','density')),
                       ('app.txt', ('shell','dumpsys','package',PACKAGE)),
                       ('wallpaper.txt', ('shell','dumpsys','wallpaper'))]:
        (directory / name).write_bytes(adb(serial, *args))
    print(directory, '(local/private; inspect screenshot before sharing)')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest='command', required=True)
    p = sub.add_parser('fixture'); p.add_argument('path', type=Path)
    p = sub.add_parser('compare'); p.add_argument('before', type=Path); p.add_argument('after', type=Path)
    p = sub.add_parser('snapshot'); p.add_argument('--serial', required=True); p.add_argument('directory', type=Path)
    args = parser.parse_args()
    if args.command == 'fixture': fixture(args.path)
    elif args.command == 'compare':
        try:
            compare(args.before, args.after)
        except (ValueError, KeyError, zipfile.BadZipFile, OSError) as exc:
            parser.error(str(exc))
    else: snapshot(args.serial, args.directory)
