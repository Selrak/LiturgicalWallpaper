import base64
import json
import unittest
from unittest.mock import Mock, patch
from test_android import ADB, decode_state, pick_device, locate, sleep_countdown, Skip

class HarnessTests(unittest.TestCase):
    def test_decode(self):
        data = {"protocol": 1, "active": True}
        raw = base64.b64encode(json.dumps(data).encode()).decode()
        self.assertEqual(decode_state('Broadcast completed: result=1, data="PROBE64:'+raw+'"'), data)
        with self.assertRaises(RuntimeError):
            decode_state("Broadcast completed: result=0")
    def test_devices(self):
        raw = "List of devices attached\nabc\tdevice\nxyz\tunauthorized\n"
        self.assertEqual(pick_device(raw), "abc")
        with self.assertRaises(RuntimeError):
            pick_device(raw, "xyz")
    def test_locate(self):
        xml = '<hierarchy><node package="com.android.systemui" text="Target" bounds="[10,20][200,60]"/><node package="other" text="Target" bounds="[1,1][2,2]"/></hierarchy>'
        self.assertEqual(locate(xml,"Target"), (10,20,200,60))
        with self.assertRaises(Skip):
            locate(xml,"Missing")
    def test_ambiguous(self):
        xml = '<hierarchy><node package="com.android.systemui" text="T" bounds="[10,20][200,60]"/><node package="com.android.systemui" text="T" bounds="[10,80][200,120]"/></hierarchy>'
        with self.assertRaises(Skip):
            locate(xml,"T")

    def test_initial_unlock_already_ready(self):
        adb = Mock()
        state = {"locked": False, "interactive": True}
        adb.probe.return_value = state
        self.assertEqual(ADB.wait_unlocked(adb), state)
        adb.wait.assert_not_called()

    def test_unlock_manual_resume_and_timeout(self):
        adb = Mock()
        adb.probe.return_value = {"locked": True, "interactive": False}
        adb.wait.return_value = {"locked": False, "interactive": True}
        with patch("builtins.print") as output:
            self.assertEqual(ADB.wait_unlocked(adb, seconds=3), adb.wait.return_value)
            self.assertIn("Déverrouiller", output.call_args_list[0].args[0])
            predicate = adb.wait.call_args.args[0]
            self.assertTrue(predicate(adb.wait.return_value))
            self.assertFalse(predicate({"locked": False, "interactive": False}))
            self.assertFalse(predicate({"locked": True, "interactive": True}))
            self.assertEqual(adb.wait.call_args.kwargs["seconds"], 3)
            adb.wait.return_value = {"locked": True, "interactive": True}
            with self.assertRaises(Skip):
                ADB.wait_unlocked(adb, seconds=3)
        adb.shell.assert_not_called()

    def test_xml_retry_and_cleanup(self):
        adb = Mock()
        valid = b'<hierarchy><node package="com.android.systemui" text="Target" bounds="[10,20][200,60]"/></hierarchy>'
        adb.cmd.side_effect = [b'', b'<unexpected/>', valid]
        with patch("test_android.time.sleep"), patch("builtins.print"):
            self.assertEqual(ADB.xml(adb), valid)
        self.assertEqual(adb.cmd.call_count, 3)
        self.assertTrue(all(c.kwargs["binary"] for c in adb.cmd.call_args_list))
        dumps = [c.args[2] for c in adb.shell.call_args_list if c.args[:2] == ("uiautomator", "dump")]
        removals = [c.args[2] for c in adb.shell.call_args_list if c.args[:2] == ("rm", "-f")]
        self.assertEqual(dumps, removals)
        self.assertEqual(len(set(dumps)), 3)

    def test_xml_never_swipes_after_invalid_hierarchy(self):
        adb = Mock()
        adb.cmd.return_value = b'not XML'
        adb.xml.side_effect = lambda: ADB.xml(adb)
        with patch("test_android.time.sleep"), patch("builtins.print"):
            with self.assertRaisesRegex(Skip, "3 lectures"):
                ADB.swipe_title(adb, "Target")
        self.assertEqual(adb.cmd.call_count, 3)
        self.assertFalse(any(c.args[:2] == ("input", "swipe") for c in adb.shell.call_args_list))

    def test_no_swipe_if_device_locks_after_read(self):
        adb = Mock()
        adb.xml.return_value = '<hierarchy><node package="com.android.systemui" text="Target" bounds="[10,20][200,60]"/></hierarchy>'
        adb.shell.return_value = "Physical size: 1080x2340"
        adb.probe.return_value = {"locked": True, "interactive": False}
        with self.assertRaisesRegex(Skip, "coordonnées abandonnées"):
            ADB.swipe_title(adb, "Target")
        self.assertFalse(any(c.args[:2] == ("input", "swipe") for c in adb.shell.call_args_list))

    def test_countdown_uses_only_host_clock(self):
        clock = [0.0]
        def advance(seconds):
            clock[0] += seconds
        with patch("test_android.time.monotonic", side_effect=lambda: clock[0]), \
             patch("test_android.time.sleep", side_effect=advance) as sleep, \
             patch("builtins.print") as output, patch("test_android.execute") as adb:
            sleep_countdown(seconds=25, interval=10)
        self.assertEqual(clock[0], 25)
        self.assertEqual([c.args[0] for c in sleep.call_args_list], [10, 10, 5])
        self.assertIn("25 s restantes", output.call_args_list[0].args[0])
        self.assertIn("5 s restantes", output.call_args_list[2].args[0])
        self.assertIn("vérification", output.call_args_list[3].args[0])
        adb.assert_not_called()


# Icon suite: all image fixtures are synthetic, no handset or private screenshots.
class IconCaptureTests(unittest.TestCase):
    def setUp(self):
        from icon_capture import encode_rgb
        self.raw=encode_rgb(4,3,[bytes.fromhex("724095"*2+"171717"*2) for _ in range(3)])

    def test_png_crop_and_metrics(self):
        from icon_capture import crop,metrics,decode_png,CropUnavailable
        image=crop(self.raw,(0,0,2,3))
        self.assertEqual(image[:2],(2,3))
        self.assertEqual(metrics(image,"ff724095")["exactPercent"],100)
        control=crop(self.raw,(2,0,4,3))
        self.assertGreater(metrics(image,"ff724095",control)["deltaControlMean"],0)
        self.assertEqual(metrics(image,"ff724095",image)["deltaControlMean"],0)
        with self.assertRaises(CropUnavailable):
            crop(self.raw,(0,0,5,3))
        with self.assertRaises(CropUnavailable):
            decode_png(self.raw[:-5])

    def test_rgba_with_filters(self):
        import struct,zlib
        from icon_capture import crop,PNG
        def chunk(name,data):
            return struct.pack(">I",len(data))+name+data+struct.pack(">I",zlib.crc32(name+data)&0xffffffff)
        # 2x2 RGBA: first row Sub-filtered and second row Up-filtered.
        a=bytes([114,64,149,255]);b=bytes([23,23,23,255])
        sub=bytes((r-l)&255 for r,l in zip(b,a))
        raw=PNG+chunk(b"IHDR",struct.pack(">IIBBBBB",2,2,8,6,0,0,0))+chunk(b"IDAT",zlib.compress(b"\1"+a+sub+b"\2"+bytes(8)))+chunk(b"IEND",b"")
        self.assertEqual(crop(raw,(0,0,2,2)),(2,2,[a[:3]+b[:3]]*2))

    def test_locate_explicit_icon_and_no_neighbor(self):
        from icon_capture import locate_icon,CropUnavailable
        xml='<hierarchy><node package="com.android.systemui" resource-id="com.android.systemui:id/notification_row" bounds="[10,10][380,120]"><node package="com.android.systemui" resource-id="android:id/icon" bounds="[15,30][65,80]"/><node package="com.android.systemui" text="Essai A" bounds="[75,30][300,52]"/></node><node package="com.android.systemui" resource-id="android:id/icon" bounds="[20,150][70,200]"/></hierarchy>'
        self.assertEqual(locate_icon(xml,"Essai A",160),((15,30,65,80),"nœud icône",(75,30,300,52)))
        with self.assertRaises(CropUnavailable):
            locate_icon(xml,"Absent",160)
        ambiguous=xml.replace('<node package="com.android.systemui" text="Essai A"', '<node package="com.android.systemui" resource-id="android:id/icon" bounds="[20,35][60,75]"/><node package="com.android.systemui" text="Essai A"')
        with self.assertRaises(CropUnavailable):
            locate_icon(ambiguous,"Essai A",160)

    def test_geometry_fallback_is_bounded_and_not_over_text(self):
        from icon_capture import locate_icon,CropUnavailable
        xml='<hierarchy><node package="com.android.systemui" resource-id="com.android.systemui:id/notification_row" bounds="[10,10][380,110]"><node package="com.android.systemui" text="Essai A" bounds="[75,30][300,52]"/></node></hierarchy>'
        r,method,_=locate_icon(xml,"Essai A",160)
        self.assertIn("estimée",method)
        self.assertLessEqual(r[2],75)
        with self.assertRaises(CropUnavailable):
            locate_icon(xml.replace("notification_row","random"),"Essai A",160)
        with self.assertRaises(CropUnavailable):
            locate_icon(xml.replace("</node></hierarchy>",'<node package="com.android.systemui" text="other" bounds="[22,40][65,55]"/></node></hierarchy>'),"Essai A",160)

    def test_visual_crop_moved_refuses_persist(self):
        from test_android import visual_crop
        from icon_capture import CropUnavailable
        adb=Mock()
        adb.probe.return_value={"locked":False,"interactive":True,"active":True,"title":"Essai A"}
        with patch("test_android.locate_icon",side_effect=[((1,1,3,3),"nœud",(4,1,6,3)),((1,2,3,4),"nœud",(4,2,6,4))]), patch("test_android.crop") as crop:
            with self.assertRaisesRegex(CropUnavailable,"déplacée"):
                visual_crop(adb,"Essai A",160)
            crop.assert_not_called()

    def test_icon_data_matrix(self):
        from test_android import check_icon_state,ICON_CASES,SAMPLES
        for sample,(color,letter) in SAMPLES.items():
            for case in ICON_CASES:
                trial,code,standard,samsung,colored=case
                state={"active":True,"title":"Essai "+code,"expectedTitle":"Essai "+code,"sample":sample,
                       "iconTrial":trial,"actualAccent":color,"actualStandardSmall":standard,
                       "actualSamsungSmall":samsung,"smallColor":color if colored else "ffffffff",
                       "smallType":1,"largeType":-1,"smallDigest":"some-digest","letter":letter}
                check_icon_state(state,sample,case)
                with self.assertRaises(AssertionError):
                    check_icon_state(dict(state,actualSamsungSmall=not samsung),sample,case)
                with self.assertRaises(AssertionError):
                    check_icon_state(dict(state,largeType=1),sample,case)
                with self.assertRaises(AssertionError):
                    check_icon_state(dict(state,actualAccent="ff010203"),sample,case)

class ReconnectTests(unittest.TestCase):
    def test_transport_error_classification(self):
        from test_android import TransportLost
        adb=Mock()
        adb.prefix=["adb","-s","10.0.0.8:5555"]
        with patch("test_android.execute",side_effect=RuntimeError("adb: device offline")):
            with self.assertRaises(TransportLost):
                ADB.cmd(adb,"get-state")
        with patch("test_android.execute",side_effect=RuntimeError("permission denied")):
            with self.assertRaisesRegex(RuntimeError,"permission denied") as caught:
                ADB.cmd(adb,"get-state")
            self.assertNotIsInstance(caught.exception,TransportLost)

    def test_only_selected_tcp_reconnect_and_temp_cleanup(self):
        from test_android import TransportLost
        adb=Mock()
        adb.prefix=["adb","-s","10.0.0.8:5555"]
        adb.pending_xml_cleanup={"/data/local/tmp/liturgical-test-abc.xml"}
        adb.cmd.side_effect=[TransportLost("offline"),"device"]
        with patch("test_android.execute") as host,patch("test_android.time.sleep"),patch("builtins.print"):
            ADB.recover(adb,seconds=60)
        self.assertEqual([x.args[0] for x in host.call_args_list],
                         [["adb","disconnect","10.0.0.8:5555"],["adb","connect","10.0.0.8:5555"]])
        adb.shell.assert_called_once_with("rm","-f","/data/local/tmp/liturgical-test-abc.xml",timeout=5)
        self.assertFalse(adb.pending_xml_cleanup)

    def test_retry_only_once(self):
        from test_android import TransportLost,with_reconnect
        adb,report=Mock(),Mock()
        fn=Mock(side_effect=[TransportLost("offline"),"result"])
        self.assertEqual(with_reconnect(adb,report,"case",fn),"result")
        adb.recover.assert_called_once()
        self.assertEqual(fn.call_count,2)
        fn=Mock(side_effect=TransportLost("offline"))
        with self.assertRaises(TransportLost):
            with_reconnect(adb,report,"case",fn)
        self.assertEqual(fn.call_count,2)

if __name__ == "__main__":
    unittest.main()
