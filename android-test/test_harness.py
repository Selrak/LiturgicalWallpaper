import base64
import json
import unittest
from test_android import decode_state, pick_device, locate, Skip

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

if __name__ == "__main__":
    unittest.main()
