"""Fichiers entièrement synthétiques, aucune connexion à un téléphone."""
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import json
import unittest
import zipfile

from PIL import Image, ImageDraw
import revoir_originaux as scanner


class OriginalTests(unittest.TestCase):
    def test_large_jpeg_header_and_limit(self):
        import io
        buf = io.BytesIO()
        Image.new('RGB', (64, 64)).save(buf, 'JPEG')
        data = bytearray(buf.getvalue())
        start = data.index(b'\xff\xc0') + 5
        # Probe the header before decoding, without allocating a 93 MP test bitmap.
        from unittest.mock import patch
        data[start:start+4] = (9700).to_bytes(2, 'big') * 2
        with patch.object(Image.Image, 'thumbnail', side_effect=ValueError('draft reached')):
            with self.assertRaisesRegex(ValueError, 'draft reached'):
                scanner.describe('large', data)
        data[start:start+4] = (11000).to_bytes(2, 'big') * 2
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with self.assertRaises(Image.DecompressionBombWarning):
                scanner.describe('oversize', data)

    def test_exact_resized_negative_and_report(self):
        with TemporaryDirectory() as working:
            root = Path(working)
            folder = root / 'Download'
            folder.mkdir()
            image = Image.new('RGB', (480, 690), '#130071')
            pen = ImageDraw.Draw(image)
            pen.rectangle((150, 18, 290, 212), fill='red')
            pen.ellipse((35, 310, 417, 627), fill='gold')
            image.save(folder / 'exact.jpg', quality=98)
            image.resize((225, 325)).save(folder / '<petit>.jpg', quality=85)
            Image.new('RGB', (480, 690), 'green').save(folder / 'autre.jpg')
            (folder/'illisible.jpg').write_bytes(b'bad')
            saved = {p: p.read_bytes() for p in folder.iterdir()}
            photo = '11111111-1111-1111-1111-111111111111'
            album = {'photos': [{'id':photo}]}
            state = {'version':4,'associations':{'day:one':album,'day:two':album}}
            manifest = {'format':'fond-liturgique-sauvegarde','version':1,
                        'prefs':{'library':{'v2':{'v':json.dumps(state)}}}}
            with zipfile.ZipFile(root/'lit.zip','w') as archive:
                archive.writestr('manifest.json',json.dumps(manifest))
                archive.write(folder/'exact.jpg','images/'+photo)
                archive.writestr('images/unused',b'unused')
            cfg = SimpleNamespace(backup=root/'lit.zip',local=[folder],output=root/'report.html')
            scanner.report(cfg)
            report = cfg.output.read_text()
            self.assertEqual(report.count('<section>'),2)
            self.assertIn('exact.jpg',report)
            self.assertIn('&lt;petit&gt;',report)
            self.assertNotIn('autre.jpg',report)
            self.assertEqual(saved,{p:p.read_bytes() for p in folder.iterdir()})
            with self.assertRaises(FileExistsError):
                scanner.report(cfg)


if __name__ == '__main__':
    unittest.main()
