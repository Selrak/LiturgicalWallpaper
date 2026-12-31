#!/usr/bin/env python3
"""Post-install step for essai/reperes-one-ui. Revoke only the local test service."""
import re
import shlex
import subprocess
import sys
import time

# The public APK (even complete) is deliberately outside this operation.
BASE = 'fr.selrak.liturgicalwallpaper'
PACKAGE = BASE + '.oneui'
COMPONENT = PACKAGE + '/' + BASE + '.GuideExperiment'


def remove_trial(value):
    """Match an exact flattened ComponentName. Never match a package prefix."""
    items = value.split(':')
    if COMPONENT not in items:
        return value
    return ':'.join(item for item in items if item != COMPONENT)


def reset(read, write):
    original = read()
    expected = remove_trial(original)
    if expected == original:
        return False
    if not all(re.fullmatch(r'[A-Za-z0-9_.$]+/[A-Za-z0-9_.$]+', s)
               for s in original.split(':')):
        raise RuntimeError("Format des composants inattendu, réglage conservé.")
    if read() != original:
        raise RuntimeError("Un autre service vient de changer, réglage conservé.")
    write(expected)
    # A Samsung update can rebind the service asynchronously.
    for _ in range(10):
        current = read()
        if current == expected or (not expected and current == "null"):
            return True
        if current != original:
            break
        time.sleep(0.2)
    raise RuntimeError("Désactivation non confirmée. Vérifier Repères One UI.")


def main(serial):
    adb = ['adb', '-s', serial]
    def shell(*args):
        return subprocess.check_output(adb + ['shell', shlex.join(args)], text=True).strip()

    if not serial or not any(len(line.split()) >= 2 and line.split()[0] == serial and line.split()[1] == 'device'
                             for line in subprocess.check_output(['adb', 'devices', '-l'], text=True).splitlines()):
        raise RuntimeError("Appareil ADB absent.")
    identity = shell('getprop', 'ro.serialno')
    if not identity or (serial.startswith('adb-') and not serial.startswith('adb-' + identity + '-')):
        raise RuntimeError("Identité du téléphone non confirmée.")
    user = shell('am', 'get-current-user')
    if not user.isdecimal() or not shell('pm', 'path', '--user', user, PACKAGE).startswith('package:'):
        raise RuntimeError("Paquet d’essai absent pour cet utilisateur.")
    def read():
        return shell('settings', '--user', user, 'get', 'secure', 'enabled_accessibility_services')
    def write(value):
        if shell('am', 'get-current-user') != user:
            raise RuntimeError("Utilisateur Android différent.")
        shell('settings', '--user', user, 'put', 'secure', 'enabled_accessibility_services', value)
    changed = reset(read, write)
    print("Repères One UI désactivé pour la recette." if changed else "Repères One UI déjà désactivé.")


if __name__ == '__main__':
    if len(sys.argv) != 2 or not sys.argv[1]:
        raise SystemExit('Usage: python3 android/test-tools/reset_trial_accessibility.py SERIAL')
    main(sys.argv[1])
