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

if __name__ == "__main__":
    unittest.main()
