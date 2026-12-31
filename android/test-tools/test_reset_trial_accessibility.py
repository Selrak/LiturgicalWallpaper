import unittest

from reset_trial_accessibility import COMPONENT, PACKAGE, remove_trial, reset


class TrialResetTest(unittest.TestCase):
    def test_only_the_requested_component_is_removed(self):
        before = 'org.example/.Reader'
        after = PACKAGE + '/.AnotherService'
        settings = [':'.join([before, COMPONENT, after])]
        self.assertTrue(reset(lambda: settings[-1], settings.append))
        self.assertEqual(settings[1], before + ':' + after)
        self.assertFalse(reset(lambda: settings[-1], settings.append))
        self.assertEqual(len(settings), 2)

    def test_unrelated_components_are_left_alone(self):
        for value in ('', 'null', COMPONENT + 'Extra', COMPONENT.replace('.oneui/', '/'),
                      COMPONENT.replace('.oneui/', '.oneui.dev/')):
            self.assertEqual(remove_trial(value), value)
            self.assertFalse(reset(lambda: value, lambda _: self.fail("unexpected write")))

    def test_only_trial_enabled(self):
        settings = [COMPONENT]
        self.assertTrue(reset(lambda: settings[-1], settings.append))
        self.assertEqual(settings[1], '')

    def test_concurrent_change_aborts(self):
        current = iter([COMPONENT, COMPONENT + ':com.example/.Reader'])
        with self.assertRaises(RuntimeError):
            reset(lambda: next(current), lambda _: self.fail('unexpected write'))

    def test_unexpected_android_output_aborts(self):
        with self.assertRaises(RuntimeError):
            reset(lambda: COMPONENT + ':invalid', lambda _: self.fail('unexpected write'))
