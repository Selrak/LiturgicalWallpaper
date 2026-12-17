"""Conservative icon-only evidence from a notification shade screenshot.

No complete screenshot or UI hierarchy is written to disk by this module.
A crop is an observation, not proof of what SystemUI selected.
"""
from collections import Counter
import math
import re
import struct
import zlib
import xml.etree.ElementTree as ET

SYSTEMUI = "com.android.systemui"
PNG = b"\x89PNG\r\n\x1a\n"


class CropUnavailable(Exception):
    pass


def bounds(node):
    m = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
    if not m:
        return None
    r = tuple(map(int, m.groups()))
    return r if r[0] < r[2] and r[1] < r[3] else None


def inside(rect, outer):
    return outer and outer[0] <= rect[0] < rect[2] <= outer[2] and outer[1] <= rect[1] < rect[3] <= outer[3]


def locate_icon(xml, title, density):
    """Find an icon to the left of the unique target title, scoped to its ancestors.

    If an actual icon node is not exposed, a constrained 52dp region inside a
    named notification row is returned as *estimated* (not a verified icon).
    """
    root = ET.fromstring(xml)
    parents = {child: parent for parent in root.iter() for child in parent}
    targets = [n for n in root.iter("node") if n.get("package") == SYSTEMUI
               and title in (n.get("text"), n.get("content-desc")) and bounds(n)]
    if len(targets) != 1:
        raise CropUnavailable("Titre de test absent ou ambigu")
    target = targets[0]
    t = bounds(target)
    scale = density / 160
    if not .5 <= scale <= 5:
        raise CropUnavailable("Densité écran non exploitable")
    def dp(v):
        return max(1, round(v * scale))
    ancestors = []
    node = parents.get(target)
    while node is not None and node.tag == "node":
        if node.get("package") == SYSTEMUI and bounds(node):
            ancestors.append(node)
        node = parents.get(node)

    for row in ancestors:
        r = bounds(row)
        if not inside(t, r) or r[3] - r[1] > dp(200):
            continue
        candidates = set()
        for n in row.iter("node"):
            b = bounds(n)
            rid = n.get("resource-id", "").rsplit("/", 1)[-1]
            cls = n.get("class", "")
            if (n.get("package") != SYSTEMUI or not b or
                    not (rid in ("icon", "app_icon", "notification_icon", "notification_app_icon", "notification_header_icon")
                         or cls.endswith("NotificationRowIconView"))):
                continue
            w, h = b[2] - b[0], b[3] - b[1]
            if (inside(b, r) and dp(12) <= w <= dp(80) and dp(12) <= h <= dp(80)
                    and b[2] <= t[0] + dp(2) and 0 <= t[0] - b[0] <= dp(105)
                    and abs((b[1]+b[3])-(t[1]+t[3])) <= dp(74)):
                candidates.add(b)
        if len(candidates) == 1:
            return candidates.pop(), "nœud icône", t
        if len(candidates) > 1:
            raise CropUnavailable("Plusieurs icônes possibles dans la carte de test")

    # Fallback deliberately requires a named notification container, with ample
    # left padding and room for the entire region. Never crop arbitrary screen.
    for row in ancestors:
        rid = row.get("resource-id", "").rsplit("/", 1)[-1].lower()
        r = bounds(row)
        if not ("notification" in rid and any(k in rid for k in ("row", "content", "container", "background"))):
            continue
        if not inside(t, r) or not dp(40) <= r[3]-r[1] <= dp(180):
            continue
        if not dp(44) <= t[0]-r[0] <= dp(105):
            continue
        x2 = t[0] - dp(3)
        x1 = max(r[0], x2-dp(56))
        y1 = max(r[1], (t[1]+t[3])//2-dp(24))
        y2 = min(r[3], y1+dp(56))
        b = (x1,y1,x2,y2)
        if inside(b,r) and x2-x1 >= dp(32) and y2-y1 >= dp(32):
            # Reject if other visible text overlaps the crop.
            if any(n is not target and n.get("text") and bounds(n) and
                   intersects(b, bounds(n)) for n in row.iter("node")):
                continue
            return b, "zone estimée (icône non exposée)", t
    raise CropUnavailable("One UI n’expose pas de zone d’icône délimitée sans ambiguïté")


def intersects(a,b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def paeth(a, b, c):
    p = a+b-c
    da, db, dc = abs(p-a), abs(p-b), abs(p-c)
    return a if da <= db and da <= dc else b if db <= dc else c


def decode_png(raw):
    """Decode 8-bit RGB/RGBA non-interlaced ADB PNG, validating sizes + CRC."""
    if not raw.startswith(PNG):
        raise CropUnavailable("Capture non PNG")
    pos, header, compressed, ended = len(PNG), None, [], False
    while pos+12 <= len(raw):
        n = struct.unpack_from(">I", raw, pos)[0]
        if n > len(raw)-pos-12:
            raise CropUnavailable("PNG tronqué")
        kind = raw[pos+4:pos+8]
        data = raw[pos+8:pos+8+n]
        if zlib.crc32(kind+data) & 0xffffffff != struct.unpack_from(">I", raw, pos+8+n)[0]:
            raise CropUnavailable("CRC PNG incorrect")
        pos += n+12
        if kind == b"IHDR":
            if n != 13 or header is not None:
                raise CropUnavailable("En-tête PNG incorrect")
            header = struct.unpack(">IIBBBBB", data)
        elif kind == b"IDAT":
            compressed.append(data)
        elif kind == b"IEND":
            ended = True
            break
    if not header or not compressed or not ended:
        raise CropUnavailable("PNG incomplet")
    w,h,depth,kind,compression,filt,interlace = header
    if not (0 < w*h <= 12_000_000 and depth == 8 and kind in (2,6)
            and compression == filt == interlace == 0):
        raise CropUnavailable("Format PNG non pris en charge")
    bpp = 3 if kind == 2 else 4
    stride = w*bpp
    expected = h*(stride+1)
    stream = zlib.decompressobj()
    try:
        pixels = stream.decompress(b"".join(compressed),expected+1)
    except zlib.error as e:
        raise CropUnavailable("Données PNG invalides") from e
    if len(pixels) != expected or not stream.eof or stream.unused_data or stream.unconsumed_tail:
        raise CropUnavailable("Taille pixels PNG incorrecte")
    rows, prev = [], bytearray(stride)
    for y in range(h):
        start = y*(stride+1)
        f = pixels[start]
        row = bytearray(pixels[start+1:start+1+stride])
        if f == 1:
            for i in range(bpp,stride):
                row[i] = (row[i]+row[i-bpp])&255
        elif f == 2:
            row = bytearray((v+p)&255 for v,p in zip(row,prev))
        elif f in (3,4):
            for i in range(stride):
                a = row[i-bpp] if i>=bpp else 0
                b = prev[i]
                c = prev[i-bpp] if i>=bpp else 0
                row[i] = (row[i]+((a+b)//2 if f==3 else paeth(a,b,c)))&255
        elif f != 0:
            raise CropUnavailable("Filtre PNG inconnu")
        rows.append(row)
        prev = row
    return w,h,bpp,rows


def crop(raw, rect):
    w,h,bpp,rows = decode_png(raw)
    if not inside(rect, (0,0,w,h)):
        raise CropUnavailable("Coordonnées de la zone hors capture")
    x1,y1,x2,y2 = rect
    out=[]
    for row in rows[y1:y2]:
        section = row[x1*bpp:x2*bpp]
        if bpp==4:
            rgb=bytearray((x2-x1)*3)
            rgb[0::3],rgb[1::3],rgb[2::3]=section[0::4],section[1::4],section[2::4]
            out.append(bytes(rgb))
        else:
            out.append(bytes(section))
    return x2-x1,y2-y1,out


def encode_rgb(w,h,rows):
    def chunk(kind,data):
        return struct.pack(">I",len(data))+kind+data+struct.pack(">I",zlib.crc32(kind+data)&0xffffffff)
    return PNG+chunk(b"IHDR",struct.pack(">IIBBBBB",w,h,8,2,0,0,0))+chunk(b"IDAT",zlib.compress(b"".join(b"\0"+row for row in rows)))+chunk(b"IEND",b"")


def metrics(image, argb, reference=None):
    """Report exact/near target coverage and RGB distance vs control, no pass/fail."""
    w,h,rows=image
    target=tuple(bytes.fromhex(argb[-6:]))
    colors=Counter(tuple(row[i:i+3]) for row in rows for i in range(0,len(row),3))
    total=w*h
    near=sum(n for rgb,n in colors.items() if sum((a-b)**2 for a,b in zip(rgb,target))<=30**2)
    result={"exactPercent":round(100*colors[target]/total,2),"nearPercent":round(100*near/total,2),
            "dominantColors":[{"rgb":"#%02x%02x%02x"%rgb,"percent":round(100*n/total,2)} for rgb,n in colors.most_common(5)]}
    if reference:
        def resized(im):
            ww,hh,rr=im
            return [rr[min(hh-1,int((y+.5)*hh/24))][3*min(ww-1,int((x+.5)*ww/24)):3*min(ww-1,int((x+.5)*ww/24))+3] for y in range(24) for x in range(24)]
        a,b=resized(image),resized(reference)
        result["deltaControlMean"]=round(sum(math.sqrt(sum((x-y)**2 for x,y in zip(p,q))) for p,q in zip(a,b))/len(a),2)
    return result
