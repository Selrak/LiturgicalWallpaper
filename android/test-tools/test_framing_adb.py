"""Exercise the backup comparator against the real JS migration, without ADB."""
import contextlib
import io
import json
from pathlib import Path
import subprocess
import unittest
import zipfile

from framing_adb import compare


def backup(state, guide=b'guide', magnet=True):
    prefs = {
        'library': {'v2': {'t': 's', 'v': json.dumps(state)}},
        'framing_guides': {},
        'liturgical_notification': {},
    }
    if magnet is not None:
        prefs['framing_guides']['magnet_enabled'] = {'t': 'b', 'v': magnet}
    manifest = {'format': 'fond-liturgique-sauvegarde', 'version': 1, 'prefs': prefs}
    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w') as archive:
        archive.writestr('manifest.json', json.dumps(manifest))
        archive.writestr('images/' + PHOTO_ID, b'photo')
        archive.writestr('guides/guide-reference-home.jpg', guide)
    return data


PHOTO_ID = '11111111-1111-1111-1111-111111111111'
SLOT = 'both|season:ADVENT'


class FramingBackupTest(unittest.TestCase):
    def setUp(self):
        photo = {'pid': 'p1', 'id': PHOTO_ID, 'skip': True,
                 'home': {'x': .1, 'y': -.2, 'z': 1.5}, 'lock': {'x': 0, 'y': 0, 'z': 1}}
        album = {'photos': [photo], 'mode': 'fixed', 'order': 'random', 'hours': 6, 'fixed': 'p1'}
        state = {'version': 4, 'associations': {SLOT: album}, 'ui': {'prefs': {}}}
        self.before = backup(state, magnet=None)
        result = subprocess.run(
            ['node', '-e', """
                const model = require('./app/src/main/assets/model.js');
                const raw = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
                process.stdout.write(JSON.stringify(model.migrate(raw)));
            """],
            cwd=Path(__file__).resolve().parents[1], input=json.dumps(state),
            capture_output=True, text=True, check=True)
        self.after = json.loads(result.stdout)

    def test_linked_migration(self):
        with contextlib.redirect_stdout(io.StringIO()) as output:
            compare(self.before, backup(self.after))
        self.assertIn('2 cadrages', output.getvalue())

    def test_missing_lock_field(self):
        del self.after['associations'][SLOT]['photos'][0]['lock']['crop']
        with self.assertRaisesRegex(ValueError, 'Missing explicit'):
            compare(self.before, backup(self.after))

    def test_changed_home_frame(self):
        self.after['associations'][SLOT]['photos'][0]['home']['x'] = .3
        with self.assertRaisesRegex(ValueError, 'Association'):
            compare(self.before, backup(self.after))

    def test_changed_reference(self):
        with self.assertRaisesRegex(ValueError, 'Images'):
            compare(self.before, backup(self.after, guide=b'changed'))

    def test_changed_magnet(self):
        with self.assertRaisesRegex(ValueError, 'settings'):
            compare(self.before, backup(self.after, magnet=False))
