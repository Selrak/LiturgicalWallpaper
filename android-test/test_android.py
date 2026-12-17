#!/usr/bin/env python3
"""Local physical Android recipe. Python standard library only."""
import argparse
import base64
import datetime
import json
import html
import zipfile
from pathlib import Path
import re
import shlex
import subprocess
import sys
import time
import uuid
import xml.etree.ElementTree as ET
from icon_capture import CropUnavailable, locate_icon, crop, encode_rgb, metrics

PKG = "fr.selrak.notificationprobe"
COMPONENT = PKG + "/.AdbProbeReceiver"
ACTION = PKG + ".ADB_TEST"
SAMPLES = {0: ("ff724095", "f"), 2: ("fff5f5f5", "S"), 6: ("ff287543", "D"), 8: ("ff171717", "")}


class Skip(Exception):
    pass


class TransportLost(RuntimeError):
    """The selected ADB transport disappeared; not an app/test failure."""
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
        self.pending_xml_cleanup = set()
        self.user = self.shell("am", "get-current-user")
        if not self.user.isdecimal():
            raise RuntimeError("Cannot identify active Android user")

    def cmd(self, *args, timeout=30, binary=False):
        try:
            return execute(self.prefix + list(args), timeout, binary)
        except RuntimeError as e:
            if re.search(r"device offline|device ['\"].+?['\"] not found|no devices/emulators found|device unauthorized|connection reset|transport (?:is )?closed",str(e),re.I):
                raise TransportLost(str(e)) from e
            raise

    def recover(self, seconds=60):
        """Reconnect only to the same explicitly selected transport; no daemon restart."""
        serial=self.prefix[-1]
        tcp=bool(re.fullmatch(r"(?:[0-9.]+|\[[0-9a-fA-F:]+\]):[0-9]+",serial))
        deadline=time.monotonic()+seconds
        print(f"ACTION Transport ADB interrompu ({serial}) — reconnexion pendant {seconds} s maximum",flush=True)
        last_connect=-float("inf")
        while time.monotonic()<deadline:
            try:
                if self.cmd("get-state",timeout=5)=="device":
                    # Remove only our own pending temporary UI hierarchy files.
                    for tmp in tuple(self.pending_xml_cleanup):
                        self.shell("rm","-f",tmp,timeout=5)
                        self.pending_xml_cleanup.discard(tmp)
                    print("OK     ADB reconnecté : reprise du même essai",flush=True)
                    return
            except (RuntimeError,subprocess.TimeoutExpired):
                pass
            if tcp and time.monotonic()-last_connect>=5:
                last_connect=time.monotonic()
                # TCP/IP transport may be stuck offline even though the handset is reachable.
                # Never disconnect any other serial or kill the daemon.
                for op in ("disconnect","connect"):
                    try:
                        execute([self.prefix[0],op,serial],timeout=5)
                    except (RuntimeError,subprocess.TimeoutExpired):
                        pass
            time.sleep(min(2,max(0,deadline-time.monotonic())))
        raise TransportLost(f"Transport {serial} non rétabli dans le délai ; recette interrompue")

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
            self.pending_xml_cleanup.add(tmp)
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
                self.pending_xml_cleanup.discard(tmp)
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
    

# 0 preserves the old recipe; 1..5 are R/A/B/C/D with identical card templates.
ICON_CASES = [(1,"R",False,False,False),(2,"A",True,False,False),
              (3,"B",False,True,False),(4,"C",True,True,False),(5,"D",True,True,True)]


def check_icon_state(state, sample, case):
    trial,code,standard,samsung,colored=case
    col,letter=SAMPLES[sample]
    for key in ("iconTrial","actualStandardSmall","actualSamsungSmall","actualAccent","smallColor"):
        require(key in state, "Pont V0.4.0 requis (champ "+key+" absent)")
    require(state["active"] and state["title"]==state["expectedTitle"], "Notification publiée absente ou titre incorrect")
    require(state["sample"]==sample and state["iconTrial"]==trial, "Échantillon ou essai incorrect")
    require(state["smallType"]==1 and bool(state.get("smallDigest")), "Petite icône bitmap absente")
    require(state["largeType"]==-1, "Grande icône encore présente")
    require(state["actualStandardSmall"]==standard and state["actualSamsungSmall"]==samsung, "Extras Android/Samsung reçus incorrects")
    require(state["actualAccent"]==col, "Accent transmis incorrect")
    require(state["smallColor"]==(col if colored else "ffffffff"), "Couleur du bitmap source incorrecte")
    require(state["letter"]==letter, "Lettre source incorrecte")


def visual_crop(adb, title, density):
    # UI coordinates are only accepted when the same target geometry is observed
    # on both sides of the screenshot, with the device continuously checked unlocked.
    adb.shade()
    b,method,t=locate_icon(adb.xml(),title,density)
    state=adb.probe()
    if state["locked"] or not state["interactive"]:
        raise Skip("Écran verrouillé/éteint pendant le repérage")
    raw=adb.cmd("exec-out","screencap","-p",binary=True)
    again=locate_icon(adb.xml(),title,density)
    state=adb.probe()
    if state["locked"] or not state["interactive"]:
        raise Skip("Écran verrouillé/éteint pendant la capture")
    if again!=(b,method,t) or state.get("title")!=title or not state["active"]:
        raise CropUnavailable("Carte déplacée ou notification changée pendant la capture")
    return crop(raw,b),method,b


def with_reconnect(adb, report, label, fn, seconds=60):
    """Replay only a read or a deliberately idempotent operation, at most once."""
    try:
        return fn()
    except TransportLost:
        report.add(label+" — connexion","OBS","Transport ADB interrompu ; tentative de reprise")
        adb.recover(seconds)
        return fn()


def icon_trials(adb, report, args):
    require("iconTrial" in adb.probe(), "Prototype V0.4.0 requis ; installer l’APK signé avant cette suite")
    setting=lambda: adb.shell("settings","--user",adb.user,"get","system","show_notification_app_icon")
    before=setting()
    report.meta["show_notification_app_icon_before"]=before
    if before=="0":
        report.add("Réglage Samsung", "SKIP", "Icônes d’application désactivées : recette sans modification du réglage impossible. Aucun réglage changé.")
        return
    report.add("Réglage Samsung","OBS","Activé (1)" if before=="1" else "Valeur "+before+" : réglage effectif non établi ; One UI 9 a une valeur par défaut de 1.")
    density_result=re.findall(r"(?m)^(?:Physical|Override) density:\s*(\d+)\s*$",adb.shell("wm","density"))
    density=int(density_result[-1]) if density_result else 0
    report.meta["density"]=density
    visual_available=not args.no_crops and density>0
    try:
        # Keep the former native-template experiment as a control with the same color.
        # Run by sample so every case has a comparable R screenshot before it.
        for sample,(color,letter) in SAMPLES.items():
            if getattr(args,"sample",None) and sample not in args.sample:
                continue
            reference=None
            for case in ICON_CASES:
                trial,code,_,_,_=case
                name=f"{code} — exemple {sample} / #{color[-6:]}"
                print("TEST   "+name,flush=True)
                state=None
                try:
                    def publish_case():
                        adb.probe("configure",sample=sample,mode=1,channel=1,category=1,ongoing=True,iconTrial=trial)
                        return adb.wait(lambda v: v["active"] and v.get("iconTrial")==trial and v["sample"]==sample)
                    state=with_reconnect(adb,report,name+" — publication",publish_case)
                    check_icon_state(state,sample,case)
                    report.add(name+" — publication","PASS","Extras, accent et bitmap publiés ; aucune grande icône",state)
                except AssertionError as e:
                    # Preserve the actual state even if an extra was stripped by Android.
                    report.add(name+" — publication","FAIL",e,state)
                except TransportLost:
                    raise
                except Exception as e:
                    report.add(name+" — publication","ERROR",e)
                # A failed technical check can still yield useful visual evidence,
                # but only for the unambiguously correct, active test notification.
                if not state or not state.get("active") or state.get("iconTrial")!=trial or state.get("sample")!=sample or state.get("title")!=state.get("expectedTitle"):
                    continue
                if not visual_available:
                    report.add(name+" — rendu","SKIP","Capture non demandée, densité inconnue ou écran verrouillé après attente")
                    continue
                try:
                    image,method,rect=with_reconnect(adb,report,name+" — rendu",lambda: visual_crop(adb,state["expectedTitle"],density))
                    namefile=f"icon-{sample}-{code}.png"
                    report.folder.mkdir(parents=True,exist_ok=True)
                    (report.folder/namefile).write_bytes(encode_rgb(*image))
                    m=metrics(image,color,reference)
                    if code=="R":
                        reference=image
                    detail=f"{method} ; pixels couleur exacte {m['exactPercent']} %, proches {m['nearPercent']} %"
                    if "deltaControlMean" in m:
                        detail+=f" ; distance RGB au témoin {m['deltaControlMean']}"
                    report.add(name+" — rendu","OBS",detail,{"image":namefile,"method":method,"bounds":rect,"target":color,"metrics":m})
                except (CropUnavailable,Skip) as e:
                    report.add(name+" — rendu","SKIP",e)
                    if isinstance(e,Skip):
                        status=adb.probe()
                        if status["locked"] or not status["interactive"]:
                            visual_available=False
                except TransportLost:
                    raise
                except Exception as e:
                    report.add(name+" — rendu","ERROR",e)
    except TransportLost as e:
        report.add("Matrice interrompue","ERROR",e)
        report.add("Cas restants","SKIP","Transport indisponible : pas de nouvelles commandes de test")
    finally:
        try:
            after=setting()
            report.meta["show_notification_app_icon_after"]=after
            report.add("Réglage Samsung inchangé","PASS" if before==after else "FAIL",f"{before} → {after} (lecture seule)")
        except TransportLost:
            report.add("Réglage Samsung inchangé","SKIP","Lecture finale impossible ; le script n’a effectué aucune écriture du réglage")
    report.add("Rendu écran verrouillé et barre d’état","OBS","Pas déduit du bitmap publié ni des recadrages du tiroir. Contrôle physique ciblé du meilleur candidat.")


def save_icon_bundle(report):
    """Only derived icon crops and our own report; never package full screen captures."""
    images=[]
    for row in report.rows:
        e=row.get("evidence")
        if isinstance(e,dict) and re.fullmatch(r"icon-\d+-[RABCD]\.png",e.get("image","")):
            images.append((row,e))
    page=["<!doctype html><meta charset=utf-8><title>Recette icônes liturgiques</title>",
          "<style>body{font:16px system-ui;margin:1.5rem}section{display:flex;flex-wrap:wrap;gap:12px}article{width:180px;border:1px solid #ccc;padding:12px;border-radius:8px}img{width:96px;height:96px;object-fit:contain;image-rendering:auto}small{display:block}</style>",
          "<h1>Icônes — comparaison R/A/B/C/D</h1><p>Recadrages du tiroir. Les mesures sont indicatives ; les fonds et formes One UI peuvent altérer les couleurs.</p><section>"]
    for row,e in images:
        b64=base64.b64encode((report.folder/e["image"]).read_bytes()).decode()
        page.append(f'<article><b>{html.escape(row["test"])}</b><br><img src="data:image/png;base64,{b64}"><small>{html.escape(row["detail"])}</small></article>')
    page.append("</section>")
    (report.folder/"icons.html").write_text("\n".join(page),encoding="utf-8")
    bundle=report.folder/"report-icons.zip"
    with zipfile.ZipFile(bundle,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for name in ["report.json","report.md","icons.html"]+[e["image"] for _,e in images]:
            z.write(report.folder/name,arcname=name)
    print("À transmettre après contrôle des recadrages : "+str(bundle),flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("suite", choices=["notification","icons"])
    parser.add_argument("--adb", default="adb")
    parser.add_argument("--serial")
    parser.add_argument("--apk", type=Path, help="APK stable signé local, installation -r")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--matrix", action="store_true", help="24 combinaisons de canal/catégorie/priorité")
    parser.add_argument("--sleep", action="store_true", help="Éteindre écran pour dernier test naturel")
    parser.add_argument("--screenshots", action="store_true", help="Capture locale du tiroir avant recette ; peut montrer des données privées")
    parser.add_argument("--no-crops", action="store_true", help="Suite icons : vérifier seulement les données publiées, sans capture")
    parser.add_argument("--sample",action="append",type=int,choices=list(SAMPLES),help="Suite icons : limiter à une couleur (0 violet, 2 blanc, 6 vert, 8 noir) ; répétable")
    args = parser.parse_args()
    if args.sample and args.suite!="icons":
        parser.error("--sample est réservé à icons")
    if args.suite=="icons" and (args.sleep or args.matrix or args.screenshots):
        parser.error("icons est une suite dédiée ; ne pas combiner avec --sleep, --matrix ou --screenshots")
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
        if args.suite=="icons":
            icon_trials(adb,report,args)
        else:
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
    result=report.save()
    if args.suite=="icons":
        save_icon_bundle(report)
    return result


if __name__ == "__main__":
    sys.exit(main())
