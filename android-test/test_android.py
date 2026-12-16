#!/usr/bin/env python3
"""Local physical Android recipe. Python standard library only."""
import argparse
import base64
import datetime
import json
from pathlib import Path
import re
import shlex
import subprocess
import sys
import time
import uuid
import xml.etree.ElementTree as ET

PKG = "fr.selrak.notificationprobe"
COMPONENT = PKG + "/.AdbProbeReceiver"
ACTION = PKG + ".ADB_TEST"
SAMPLES = {0: ("ff724095", "f"), 2: ("fff5f5f5", "S"), 6: ("ff287543", "D"), 8: ("ff171717", "")}


class Skip(Exception):
    pass


def execute(args, timeout=30, binary=False):
    p = subprocess.run(args, capture_output=True, timeout=timeout)
    if p.returncode:
        raise RuntimeError(f"{args[0]} returned {p.returncode}: " + p.stderr.decode(errors="replace").strip())
    return p.stdout if binary else p.stdout.decode(errors="replace").strip()


def decode_state(s):
    m = re.search(r"PROBE64:([A-Za-z0-9+/=]+)", s)
    if not m or not re.search(r"Broadcast completed: result=1\b", s):
        raise RuntimeError("ADB bridge refused or unavailable: " + s[:500])
    data = json.loads(base64.b64decode(m.group(1), validate=True))
    if data.get("protocol") != 1:
        raise RuntimeError("Unsupported bridge protocol")
    return data


def pick_device(s, requested=None):
    devices = [line.split()[0] for line in s.splitlines()[1:] if len(line.split()) >= 2 and line.split()[1] == "device"]
    if requested:
        if requested not in devices:
            raise RuntimeError("Requested ADB device unavailable or unauthorized")
        return requested
    if len(devices) != 1:
        raise RuntimeError("Connect exactly one authorized device or use --serial")
    return devices[0]


def locate(xml, title):
    """Only inspect target titles; no raw dumps of personal notifications saved."""
    result = set()
    for node in ET.fromstring(xml).iter("node"):
        if node.attrib.get("package") != "com.android.systemui":
            continue
        if title not in (node.attrib.get("text"), node.attrib.get("content-desc")):
            continue
        m = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.attrib.get("bounds", ""))
        if m:
            x1, y1, x2, y2 = map(int, m.groups())
            if x2 > x1 and y2 > y1:
                result.add((x1, y1, x2, y2))
    if len(result) != 1:
        raise Skip("Titre absent ou ambigu dans l'arbre One UI")
    return result.pop()


def sleep_countdown(seconds=100, interval=10):
    """Host-side progress only: no ADB traffic during the natural sleep test."""
    deadline = time.monotonic() + seconds
    while True:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            break
        print(f"ATTENTE Veille : {int(remaining + .999)} s restantes — ne pas toucher au téléphone", flush=True)
        time.sleep(min(interval, remaining))
    print("TEST   Veille : attente terminée, vérification du changement", flush=True)


class ADB:
    def __init__(self, path, serial):
        self.prefix = [path, "-s", serial]
        self.user = self.shell("am", "get-current-user")
        if not self.user.isdecimal():
            raise RuntimeError("Cannot identify active Android user")

    def cmd(self, *args, timeout=30, binary=False):
        return execute(self.prefix + list(args), timeout, binary)

    def shell(self, *args, timeout=30):
        return self.cmd("shell", shlex.join(str(x) for x in args), timeout=timeout)

    def probe(self, op="state", **values):
        args = ["am", "broadcast", "--user", self.user, "-n", COMPONENT, "-a", ACTION, "--es", "op", op]
        for k, v in values.items():
            args += ["--ez", k, str(v).lower()] if isinstance(v, bool) else ["--ei", k, str(v)]
        return decode_state(self.shell(*args))

    def wait(self, pred, seconds=8):
        limit = time.monotonic() + seconds
        last = self.probe()
        while not pred(last) and time.monotonic() < limit:
            time.sleep(.5)
            last = self.probe()
        return last

    def force_job(self, job):
        msg = self.shell("cmd", "jobscheduler", "run", "-f", "-u", self.user, PKG, job)
        if "Running job" not in msg:
            raise Skip("Commande JobScheduler non confirmée: " + msg[:200])

    def wait_unlocked(self, seconds=60):
        """Ask for a manual unlock if needed; never change lock settings or enter a PIN."""
        state = self.probe()
        if not state["locked"] and state["interactive"]:
            return state
        print(f"ACTION Déverrouiller le téléphone et laisser l'écran allumé (attente maximale : {seconds} s)", flush=True)
        state = self.wait(lambda s: not s["locked"] and s["interactive"], seconds=seconds)
        if state["locked"] or not state["interactive"]:
            raise Skip("Écran non déverrouillé/allumé dans le délai ; aucun contournement du PIN")
        print("OK     Téléphone déverrouillé : reprise automatique", flush=True)
        return state

    def shade(self):
        self.wait_unlocked()
        self.shell("cmd", "statusbar", "expand-notifications")
        time.sleep(1)

    def collapse(self):
        self.shell("cmd", "statusbar", "collapse")

    def xml(self):
        # One UI can momentarily return an empty or malformed hierarchy. Retry
        # only the read, never the physical swipe; never log the raw hierarchy.
        for attempt in range(1, 4):
            tmp = "/data/local/tmp/liturgical-test-" + uuid.uuid4().hex + ".xml"
            try:
                self.shell("uiautomator", "dump", tmp, timeout=25)
                raw = self.cmd("exec-out", "cat", tmp, binary=True)
                root = ET.fromstring(raw)
                if root.tag != "hierarchy":
                    raise ET.ParseError("Unexpected UI hierarchy root")
                return raw
            except ET.ParseError:
                if attempt == 3:
                    raise Skip("Arbre One UI XML invalide après 3 lectures ; aucun balayage effectué") from None
                print(f"TEST   Arbre One UI illisible ({attempt}/3), nouvelle lecture dans 1 s", flush=True)
            finally:
                self.shell("rm", "-f", tmp)
            time.sleep(1)

    def swipe_title(self, title):
        x1, y1, x2, y2 = locate(self.xml(), title)
        dimensions = re.findall(r"(\d+)x(\d+)", self.shell("wm", "size"))
        if not dimensions:
            raise Skip("Dimensions écran inconnues")
        width, height = map(int, dimensions[-1])
        if not (0 <= x1 < x2 <= width and 0 <= y1 < y2 <= height):
            raise Skip("Coordonnées incompatibles")
        x, y = (x1 + x2) // 2, (y1 + y2) // 2
        end = width - 2 if x < width // 2 else 1
        if abs(end - x) < width // 3:
            raise Skip("Balayage trop court")
        state = self.probe()
        if state["locked"] or not state["interactive"]:
            raise Skip("Téléphone verrouillé pendant la lecture ; coordonnées abandonnées")
        self.shell("input", "swipe", x, y, end, y, 350)


class Report:
    def __init__(self, folder):
        self.folder = folder
        self.rows = []
        self.meta = {}

    def add(self, name, status, detail="", evidence=None):
        self.rows.append(dict(test=name, status=status, detail=str(detail), evidence=evidence))
        print(f"{status:5} {name}: {detail}", flush=True)

    def test(self, name, fn):
        try:
            detail, evidence = fn()
            self.add(name, "PASS", detail, evidence)
        except Skip as e:
            self.add(name, "SKIP", e)
        except AssertionError as e:
            self.add(name, "FAIL", e)
        except Exception as e:
            self.add(name, "ERROR", e)

    def save(self):
        self.folder.mkdir(parents=True, exist_ok=True)
        (self.folder / "report.json").write_text(json.dumps({"device": self.meta, "tests": self.rows}, ensure_ascii=False, indent=2), encoding="utf-8")
        counts = {s: sum(r["status"] == s for r in self.rows) for s in ("PASS", "FAIL", "ERROR", "SKIP", "OBS")}
        md = ["# Recette Android", "", " — ".join(f"{n} {s}" for s, n in counts.items()), "", "| Test | État | Détail |", "|---|---|---|"]
        for r in self.rows:
            fields = [str(r[k]).replace("|", r"\|").replace("\n", " ") for k in ("test", "status", "detail")]
            md.append("| " + " | ".join(fields) + " |")
        (self.folder / "report.md").write_text("\n".join(md) + "\n", encoding="utf-8")
        print("Rapport : " + str(self.folder / "report.json"), flush=True)
        return int(bool(counts["FAIL"] or counts["ERROR"]))


def require(ok, message):
    if not ok:
        raise AssertionError(message)


def notification(adb, report, args):
    def config(**kw):
        adb.probe("configure", **kw)
        s = adb.wait(lambda v: v["active"])
        require(s["active"], "Notification absente après publication")
        require(s["title"] == s["expectedTitle"], "Titre publié incorrect")
        return s

    def sample(i):
        s = config(sample=i, mode=0)
        color, letter = SAMPLES[i]
        require(s["smallType"] == 1 and bool(s.get("smallDigest")), "Petite icône bitmap absente")
        require(s.get("largeColor") == color, f"Couleur reçue {s.get('largeColor')} attendue {color}")
        require(s["letter"] == letter, "Lettre incorrecte")
        return f"{s['expectedTitle']} / {color} / {letter or 'sans lettre'}", s

    for i in SAMPLES:
        report.test(f"Disque natif — exemple {i}", lambda i=i: sample(i))

    def dynamic():
        first = config(sample=0)
        adb.probe("publish", sample=2, change=1)
        second = adb.wait(lambda v: v.get("title") == v["expectedTitle"] and v["sample"] == 2)
        require(second.get("smallDigest") and second.get("smallDigest") != first.get("smallDigest"), "Le bitmap du rang ne change pas")
        return "Empreinte changée ; rendu SystemUI non prouvé", [first, second]
    report.test("Petite icône dynamique f → S", dynamic)

    def channel(ch, cat, legacy):
        s = config(channel=ch, category=cat, legacy=legacy)
        require(s["importance"] == ch + 2, "Importance réelle différente (réglages Android)")
        require(s.get("category") == ["", "event", "reminder", "status"][cat], "Catégorie incorrecte")
        require(not s["sound"] and not s["vibration"], "Canal sonore/vibrant dans les paramètres réels")
        return f"importance {s['importance']}, catégorie {s['category'] or 'aucune'}, priorité réelle {s['priority']} ; pop-up non mesuré", s

    matrix = [(0, 1, False), (1, 0, False), (1, 1, False), (1, 2, False), (1, 3, False), (2, 1, False), (2, 1, True)]
    if args.matrix:
        matrix = [(ch, cat, legacy) for ch in range(3) for cat in range(4) for legacy in (False, True)]
    for ch, cat, legacy in matrix:
        report.test(f"Canal/catégorie/priorité {ch}/{cat}/{int(legacy)}", lambda ch=ch, cat=cat, legacy=legacy: channel(ch, cat, legacy))

    def timestamp(action):
        first = config(sample=0)
        time.sleep(.3)
        adb.probe("publish", sample=2, change=action)
        second = adb.wait(lambda v: v.get("title") == v["expectedTitle"] and v["sample"] == 2)
        require(second["active"], "Publication absente")
        if action == 0:
            require(second["notificationWhen"] == first["notificationWhen"], "Horodatage non conservé")
        else:
            require(second["notificationWhen"] > first["notificationWhen"], "Horodatage non renouvelé")
        return "Horodatage contrôlé ; ordre visuel non déduit", [first, second]
    for action in (0, 1, 2):
        report.test(f"Mode de publication {action}", lambda action=action: timestamp(action))

    def reminder(rem):
        s = config(reminder=rem)
        require(s["reminderScheduled"] and s.get("intervalMs") == (3600000 if rem == 1 else 28800000), "Période incorrecte")
        adb.force_job(8104)
        after = adb.probe()
        require(after["reminded"] == 0 and after["notificationWhen"] == s["notificationWhen"], "Rappel a fait remonter une notification présente")
        adb.probe("remove_for_test")
        absent = adb.wait(lambda v: not v["active"])
        require(not absent["active"], "Suppression simulée non réalisée")
        adb.force_job(8104)
        restored = adb.wait(lambda v: v["active"] and v["reminded"] == 1)
        require(restored["active"] and restored["reminded"] == 1, "Rappel absent")
        return "Job forcé : restauration si absente, pas de remontée si présente. Pas une mesure de délai naturel.", restored
    for rem in (1, 2):
        report.test(f"Rappel périodique {'1 h' if rem == 1 else '8 h'}", lambda rem=rem: reminder(rem))

    def swipe(restore):
        print(f"TEST   Balayage réel ({'restauration' if restore else 'rappel'}) : lecture du tiroir One UI", flush=True)
        s = config(sample=2, ongoing=restore, restore=restore, reminder=0 if restore else 1)
        adb.shade()
        try:
            adb.swipe_title(s["expectedTitle"])
            result = adb.wait(lambda v: v["restored"] > 0 if restore else not v["active"])
            if restore:
                require(result["active"] and result["restored"] > 0, "Restauration physique non constatée")
            else:
                require(not result["active"] and result["enabled"] and result["reminderScheduled"], "Balayage ou maintien du rappel non constaté")
            return "Balayage réel du titre ciblé", result
        finally:
            adb.collapse()
    report.test("Balayage réel + rappel maintenu", lambda: swipe(False))
    report.test("Balayage réel + restauration immédiate", lambda: swipe(True))

    def scheduled():
        config(sample=0, change=1)
        s = adb.probe("schedule")
        require(s["changeScheduled"], "Job non planifié")
        if args.sleep:
            print("TEST   Veille : extinction de l'écran, attente naturelle de 100 s ; ne pas déverrouiller", flush=True)
            adb.shell("input", "keyevent", "223")
            # No polling during the 100-second natural sleep interval.
            sleep_countdown()
        else:
            adb.force_job(8103)
        after = adb.wait(lambda v: v["ran"] > 0 and v["sample"] == 1, seconds=15)
        require(after["ran"] > 0 and after["sample"] == 1 and after["active"], "Changement non observé")
        require(after["title"] == after["expectedTitle"], "Titre après changement incorrect")
        if args.sleep:
            require(not after["ranInteractive"], "Exécution écran interactif")
        return ("Job naturel écran éteint" if args.sleep else "Job forcé, pas une preuve de veille") + f" ; verrouillé={after['ranLocked']}", after
    report.test("Changement simulé en veille" if args.sleep else "Changement simulé (forcé)", scheduled)

    def stop():
        adb.probe("stop")
        s = adb.wait(lambda v: not v["active"])
        require(not s["active"] and not s["enabled"] and not s["changeScheduled"] and not s["reminderScheduled"], "Arrêt incomplet")
        return "Notifications et jobs du prototype uniquement annulés", s
    report.test("Arrêt explicite", stop)
    report.add("Rendu visuel One UI, Galaxy AI, pop-up", "OBS", "Non inférés du classement Android. Captures optionnelles ; aucune obligation de maintien en tête.")
    if not args.sleep:
        report.add("Exécution naturelle écran éteint", "SKIP", "Option --sleep, en dernier ; aucun PIN enregistré")
    report.add("Redémarrage réel", "SKIP", "Pas de redémarrage automatique du téléphone personnel")
    

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("suite", choices=["notification"])
    parser.add_argument("--adb", default="adb")
    parser.add_argument("--serial")
    parser.add_argument("--apk", type=Path, help="APK stable signé local, installation -r")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--matrix", action="store_true", help="24 combinaisons de canal/catégorie/priorité")
    parser.add_argument("--sleep", action="store_true", help="Éteindre écran pour dernier test naturel")
    parser.add_argument("--screenshots", action="store_true", help="Capture locale du tiroir avant recette ; peut montrer des données privées")
    args = parser.parse_args()
    folder = args.output or Path("android-test-results") / datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    report = Report(folder)
    adb = None
    initialized = False
    try:
        serial = pick_device(execute([args.adb, "devices"]), args.serial)
        adb = ADB(args.adb, serial)
        report.meta = {p: adb.shell("getprop", p) for p in ("ro.product.model", "ro.build.version.release", "ro.build.version.sdk", "ro.build.display.id", "ro.build.version.oneui")}
        if args.apk:
            if not args.apk.is_file():
                raise RuntimeError("APK introuvable")
            msg = adb.cmd("install", "-r", str(args.apk), timeout=180)
            require("Success" in msg, "Installation non confirmée")
        # No permission changes, clearing data, root, or unlocking.
        adb.shell("am", "start", "--user", adb.user, "-n", PKG + "/.ProbeActivity")
        try:
            state = adb.wait_unlocked()
        except Skip as e:
            raise RuntimeError(f"Précondition de recette : {e}") from None
        require(state["allowed"], "Autoriser une fois les notifications dans le prototype")
        initialized = True
        print("OK     Écran allumé et déverrouillé : tests en cours, ne pas toucher au téléphone sauf demande explicite", flush=True)
        if args.screenshots:
            try:
                adb.shade()
                folder.mkdir(parents=True, exist_ok=True)
                (folder / "shade-before.png").write_bytes(adb.cmd("exec-out", "screencap", "-p", binary=True))
            except Skip as e:
                report.add("Capture locale", "SKIP", e)
            finally:
                adb.collapse()
        notification(adb, report, args)
    except Exception as e:
        report.add("Initialisation/exécution", "ERROR", e)
    finally:
        if initialized:
            try:
                adb.probe("stop")
                if not adb.probe()["locked"]:
                    adb.collapse()
            except Exception as e:
                report.add("Nettoyage", "ERROR", e)
    return report.save()


if __name__ == "__main__":
    sys.exit(main())
