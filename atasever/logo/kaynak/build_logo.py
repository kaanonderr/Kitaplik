"""Atasever logosunu temiz vektör olarak yeniden kurar.

- Görüntü önce ~0,33° eğiklikten düzeltilir.
- Büyük mavi yay, sarı yay, "t" gövdesi ve amblemdeki "a": görüntüden ölçülen
  geometriyle kesin olarak çizilir (hepsi aynı merkezli daireler/doğrular).
- Amblemdeki "s" serbest biçimdir: potrace eğri uydurmasıyla izlenir.
- Tüm köşeler aynı yarıçapla (Shapely buffer) hafifçe yuvarlatılır.
- "atasever" yazısı: orijinaldeki mavi harflerin fontu (DejaVu Sans Book).

Çıktı: paths.json (orijinal piksel koordinat uzayında SVG path verileri).
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

SRC, FONT, OUT = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
OUT.mkdir(parents=True, exist_ok=True)

raw = cv2.imread(str(SRC))
H, W, _ = raw.shape
# orijinal tarama ~0,33° eğik: düzelt
ROT = cv2.getRotationMatrix2D((W / 2, H / 2), -0.33, 1)
raw = cv2.warpAffine(raw, ROT, (W, H), flags=cv2.INTER_CUBIC, borderValue=(253, 254, 253))
im = raw[:, :, ::-1].astype(np.float32)
white = np.array([253, 254, 253], np.float32)
blue = np.array([41, 137, 230], np.float32)
d = white - blue
m_blue = np.clip(((white - im) @ d) / float(d @ d), 0, 1)
m_yel = np.clip((253 - im[:, :, 2]) / (253 - 165), 0, 1) * (im[:, :, 0] > 200)

EMB_H = 214                    # amblem bölgesi üst 214 satır


# ---- geometriyi görüntüden ölç ----
def edge_bottom(m, x, y0=180, y1=225):
    col = m[y0:y1, x]
    i = np.where(col > 0.5)[0].max()
    return y0 + i + (col[i] - 0.5) / (col[i] - col[i + 1])


BASE = float(np.median([edge_bottom(m_yel, 112), edge_bottom(m_blue, 527), edge_bottom(m_blue, 317),
                        edge_bottom(m_blue, 200), edge_bottom(m_blue, 430)]))


def contour_pts(mask):
    cs, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return np.vstack([c[:, 0, :] for c in cs]).astype(float)


def fit_concentric(cx, cy):
    K = 4
    up = lambda m, s: cv2.GaussianBlur(cv2.resize(m, (W * K, H * K), interpolation=cv2.INTER_CUBIC), (0, 0), K * s)
    B = (up(m_blue, 0.6) > 0.5).astype(np.uint8)
    B[EMB_H * K:] = 0
    Y = (up(m_yel, 1.2) > 0.5).astype(np.uint8)
    Y[EMB_H * K:] = 0
    n, lab, st, _ = cv2.connectedComponentsWithStats(B, 8)
    arc = max(range(1, n), key=lambda i: st[i][cv2.CC_STAT_WIDTH])
    A = (lab == arc).astype(np.uint8)
    A[:, 296 * K:338 * K] = 0          # t gövdesini çıkar
    pb, py = contour_pts(A) / K, contour_pts(Y) / K
    for _ in range(5):
        rows, rhs, sets = [], [], []
        for P_, lo, hi in ((pb, 40, 100), (py, 113, 147)):
            rr = np.hypot(P_[:, 0] - cx, P_[:, 1] - cy)
            ang = np.degrees(np.arctan2(-(P_[:, 1] - cy), P_[:, 0] - cx))
            k = (ang > lo) & (ang < hi)
            med = np.median(rr[k])
            sets += [P_[k & (rr >= med)]]          # yalnızca dış kenarlar: en temiz olanlar
        for j, s_ in enumerate(sets):
            for x, y in s_:
                rows.append([2 * x, 2 * y] + [1.0 if q == j else 0.0 for q in range(len(sets))])
                rhs.append(x * x + y * y)
        sol = np.linalg.lstsq(np.array(rows), np.array(rhs), rcond=None)[0]
        cx, cy = sol[0], sol[1]
    return cx, cy


CX, CY = fit_concentric(316.0, 316.0)


def radial_run(m, ang, r0=215, r1=262):
    t = np.radians(ang)
    rs = np.arange(r0, r1, 0.1)
    v = cv2.remap(m, (CX + rs * np.cos(t)).astype(np.float32)[None], (CY - rs * np.sin(t)).astype(np.float32)[None],
                  cv2.INTER_LINEAR)[0]
    idx = np.where(v > 0.5)[0]
    return rs[idx.min()], rs[idx.max()]


runs = [radial_run(m_blue, a) for a in (32, 52, 57, 62, 88, 98)] + [radial_run(m_yel, a) for a in (115, 120, 130, 140)]
R_IN = float(np.median([r[0] for r in runs]))
R_OUT = float(np.median([r[1] for r in runs]))


def end_angle(m, r, lo, hi, last):
    angs = np.arange(lo, hi, 0.02)
    t = np.radians(angs)
    v = cv2.remap(m, (CX + r * np.cos(t)).astype(np.float32)[None], (CY - r * np.sin(t)).astype(np.float32)[None],
                  cv2.INTER_LINEAR)[0]
    idx = np.where(v > 0.5)[0]
    return float(angs[idx.max()] if last else angs[idx.min()])


ri, ro = R_IN + 3, R_OUT - 3
BLUE_END = (end_angle(m_blue, ri, 100, 112, True), end_angle(m_blue, ro, 100, 112, True))
YEL_START = (end_angle(m_yel, ri, 100, 115, False), end_angle(m_yel, ro, 100, 115, False))


def stem_box():
    row = m_blue[40, 290:345]
    idx = np.where(row > 0.5)[0]
    i0, i1 = idx.min(), idx.max()
    xl = 290 + i0 - 1 + (0.5 - row[i0 - 1]) / (row[i0] - row[i0 - 1])
    xr = 290 + i1 + (row[i1] - 0.5) / (row[i1] - row[i1 + 1])
    xm = int(round((xl + xr) / 2))
    col = m_blue[2:40, xm]
    j = np.where(col > 0.5)[0].min()
    yt = 2 + j - 1 + (0.5 - col[j - 1]) / (col[j] - col[j - 1])
    return (xl, yt, xr, BASE)


STEM = stem_box()
print("geometri", dict(CX=round(CX, 2), CY=round(CY, 2), R_IN=round(R_IN, 2), R_OUT=round(R_OUT, 2), BASE=round(BASE, 2),
                       BLUE_END=BLUE_END, YEL_START=YEL_START, STEM=tuple(round(v, 2) for v in STEM)))

# ---- amblemi kesin geometriyle kur (izleme yok) ----
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

ARC_N = 1400


def ring_sector(a_in0, a_out0, a_in1, a_out1):
    """İç yarıçapta a_in0→a_in1, dış yarıçapta a_out1→a_out0: kapalı çokgen (y aşağı)."""
    t = np.linspace(0, 1, ARC_N)
    ai = np.radians(a_in0 + (a_in1 - a_in0) * t)
    ao = np.radians(a_out0 + (a_out1 - a_out0) * t)[::-1]
    pts = np.r_[np.c_[CX + R_IN * np.cos(ai), CY - R_IN * np.sin(ai)],
                np.c_[CX + R_OUT * np.cos(ao), CY - R_OUT * np.sin(ao)]]
    return Polygon(pts)


ABOVE_BASE = box(0, -50, W, BASE)
blue_arc = ring_sector(0, 0, BLUE_END[0], BLUE_END[1]).intersection(ABOVE_BASE)
yel_arc = ring_sector(YEL_START[0], YEL_START[1], 180, 180).intersection(ABOVE_BASE)
stem = box(STEM[0], STEM[1], STEM[2], STEM[3])

# amblemdeki "a": ölçülen geometri. Dış kenarı r=A_OUT, iç kenarı r=A_IN olan
# aynı merkezli yaylar; sağda dikey gövde, altta taban çubuğu.
from shapely.geometry import Point


def measure_a():
    rs_out, rs_in = [], []
    for ang in range(108, 129, 2):
        t = np.radians(ang)
        rs = np.arange(150, 222, 0.05)
        v = cv2.remap(m_blue, (CX + rs * np.cos(t)).astype(np.float32)[None],
                      (CY - rs * np.sin(t)).astype(np.float32)[None], cv2.INTER_LINEAR)[0]
        idx = np.where(v > 0.5)[0]
        rs_in.append(rs[idx.min()])
        rs_out.append(rs[idx.max()])
    xl, xr = [], []
    for y in range(145, 186, 4):
        row = m_blue[y, 255:305]
        idx = np.where(row > 0.5)[0]
        i0, i1 = idx.min(), idx.max()
        xl.append(255 + i0 - 1 + (0.5 - row[i0 - 1]) / (row[i0] - row[i0 - 1]))
        xr.append(255 + i1 + (row[i1] - 0.5) / (row[i1] - row[i1 + 1]))
    tops = []
    for x in range(200, 250, 5):
        col = m_blue[170:212, x]
        j = np.where(col > 0.5)[0].min()
        tops.append(170 + j - 1 + (0.5 - col[j - 1]) / (col[j] - col[j - 1]))
    # alt çubuğun sağ ucu (çubukla gövde arasında tabana inen boşluk var)
    ends = []
    for y in range(192, 203, 2):
        row = m_blue[y, 240:275] - 0.5
        cr = [240 + i + row[i] / (row[i] - row[i + 1]) for i in range(len(row) - 1) if row[i] > 0 >= row[i + 1]]
        ends.append(cr[0])
    return (float(np.median(rs_in)), float(np.median(rs_out)), float(np.median(xl)), float(np.median(xr)),
            float(np.median(tops)), float(np.median(ends)))


A_IN, A_OUT, A_XL, A_XR, A_BAR, A_BAR_END = measure_a()
print("a:", dict(A_IN=round(A_IN, 2), A_OUT=round(A_OUT, 2), A_XL=round(A_XL, 2), A_XR=round(A_XR, 2),
                 A_BAR=round(A_BAR, 2), A_BAR_END=round(A_BAR_END, 2)))
disk = lambda r: Point(CX, CY).buffer(r, quad_segs=2048)
a_outer = disk(A_OUT).intersection(box(0, 0, A_XR, BASE))
a_hole = unary_union([disk(A_IN).intersection(box(0, 0, A_XL, A_BAR)),
                      box(A_BAR_END, A_BAR - 1, A_XL, BASE + 5)])
a_shape = a_outer.difference(a_hole)

# amblemdeki "s": serbest biçim; potrace eğri uydurmasıyla (2x), GeoJSON çokgen olarak
SS = 2
mb = m_blue[:EMB_H]
big = cv2.GaussianBlur(cv2.resize(mb, (W * SS, EMB_H * SS), interpolation=cv2.INTER_CUBIC), (0, 0), SS * 1.0)
bw = (big > 0.5).astype(np.uint8)
bw[int(round(BASE * SS)):] = 0
n, lab, st, _ = cv2.connectedComponentsWithStats(bw, 8)
si = [k for k in range(1, n) if st[k][0] > 330 * SS and st[k][2] < 250 * SS and st[k][4] > 300 * SS * SS]
assert len(si) == 1
sm = (lab == si[0]).astype(np.uint8)
cv2.imwrite(str(OUT / "s.pbm"), (1 - sm) * 255)
subprocess.run(["potrace", str(OUT / "s.pbm"), "-s", "-o", str(OUT / "s.svg"), "--flat",
                "--alphamax", "1.2", "--opttolerance", "0.6"], check=True)


def potrace_rings(svg_text, height, unit=10.0, scale=SS, steps=48):
    """potrace SVG yolunu (M/m, c, l, z) yoğun noktalı halkalara açar; orijinal piksel koordinatı."""
    d = " ".join(re.findall(r'<path d="([^"]+)"', svg_text))
    toks = re.findall(r"[MmCcLlZz]|-?\d+(?:\.\d+)?", d)
    rings, ring, cur, start, cmd, i = [], [], np.zeros(2), np.zeros(2), None, 0
    t = np.linspace(0, 1, steps + 1)[1:, None]
    while i < len(toks):
        tk = toks[i]
        if tk in "MmCcLlZz":
            cmd = tk
            i += 1
            if cmd in "Zz":
                if ring:
                    rings.append(np.array(ring))
                ring, cur = [], start.copy()
            continue
        nums = lambda k: np.array([float(v) for v in toks[i:i + k]])
        if cmd in "Mm":
            v = nums(2)
            cur = v if cmd == "M" else cur + v
            start = cur.copy()
            ring = [cur.copy()]
            i += 2
            cmd = "l" if cmd == "m" else "L"
        elif cmd == "c":
            v = nums(6)
            p0, p1, p2, p3 = cur, cur + v[0:2], cur + v[2:4], cur + v[4:6]
            pts = ((1 - t) ** 3) * p0 + 3 * ((1 - t) ** 2) * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3
            ring.extend(pts)
            cur = p3
            i += 6
        elif cmd in "lL":
            v = nums(2)
            cur = cur + v if cmd == "l" else v
            ring.append(cur.copy())
            i += 2
        else:
            raise ValueError(cmd)
    out = []
    for r_ in rings:
        xy = np.c_[r_[:, 0] / unit / scale, (height - r_[:, 1] / unit) / scale]
        out.append(xy)
    return out


rings = potrace_rings((OUT / "s.svg").read_text(), EMB_H * SS)
s_polys = [Polygon(r_).buffer(0) for r_ in rings]
# potrace halkaları: dış halkalar ve delikler ayrı gelir; alanı büyük olanlar dış
s_polys.sort(key=lambda p_: -p_.area)
s_shape = s_polys[0]
for p_ in s_polys[1:]:
    s_shape = s_shape.difference(p_) if s_shape.contains(p_) else s_shape.union(p_)
letters = unary_union([a_shape, s_shape]).intersection(ABOVE_BASE)


def rounded(g, r=2.0, q=48):
    g = g.buffer(-r, quad_segs=q).buffer(r, quad_segs=q)       # dış köşeler
    g = g.buffer(r, quad_segs=q).buffer(-r, quad_segs=q)       # iç köşeler
    return g


def rounded2(g, r_open, r_close, q=64):
    g = g.buffer(-r_open, quad_segs=q).buffer(r_open, quad_segs=q)
    g = g.buffer(r_close, quad_segs=q).buffer(-r_close, quad_segs=q)
    return g


# orijinaldeki köşe yumuşaklığına göre: yay uçları ve t ince, "a" daha yuvarlak
arc_t = rounded2(unary_union([blue_arc, stem]), 2.4, 2.4)
a_r = rounded2(a_shape.intersection(ABOVE_BASE), 5.0, 3.5)
blue_all = unary_union([arc_t, a_r, s_shape.intersection(ABOVE_BASE)])
yel_all = rounded2(yel_arc, 2.4, 2.4)


def to_path(g, tol=0.004):
    g = g.simplify(tol, preserve_topology=True)
    polys = [g] if g.geom_type == "Polygon" else list(g.geoms)
    parts = []
    for p in polys:
        for ring in [p.exterior, *p.interiors]:
            xy = np.asarray(ring.coords)[:-1]
            parts.append("M" + " ".join(f"{x:.2f} {y:.2f}" for x, y in xy) + "Z")
    return "".join(parts)


out = {
    "emblem_blue": {"d": to_path(blue_all), "transform": ""},
    "emblem_yellow": {"d": to_path(yel_all), "transform": ""},
}

# ---- yazı: mavi harflerin fontu (DejaVu Sans Book) ile ----
# Orijinalde mavi a-t-s ile sarı a-e-v-e-r farklı fontlarda; yeni logo mavi
# harflerin fontunu baz alır. Ölçek mavi "s" harfinin yüksekliğinden, taban
# çizgisi mavi "a" harfinden alınır; harf aralığı, yazı amblemle aynı genişlikte
# olacak şekilde eşit olarak ayarlanır.
import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen

mbw = m_blue[214:300]
wb = (cv2.resize(mbw, (W * 4, 86 * 4), interpolation=cv2.INTER_CUBIC) > 0.5).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(wb, 8)
comps = sorted([i for i in range(1, n) if st[i][4] > 400], key=lambda i: st[i][0])
assert len(comps) == 3, f"{len(comps)} mavi harf bulundu"
blue_boxes = {}
for ch, i in zip("ats", comps):
    x, y, w, h, _a = st[i]
    blue_boxes[ch] = (x / 4, y / 4 + 214, (x + w) / 4, (y + h) / 4 + 214)

font = TTFont(str(FONT))
gs = font.getGlyphSet()
cmap = font.getBestCmap()
upm = font["head"].unitsPerEm
text = "atasever"
colors = ["blue", "blue", "yellow", "blue", "yellow", "yellow", "yellow", "yellow"]


def gbounds(gname):
    bp = BoundsPen(gs)
    gs[gname].draw(bp)
    return bp.bounds


sb = gbounds(cmap[ord("s")])
scale = (blue_boxes["s"][3] - blue_boxes["s"][1]) / (sb[3] - sb[1])
ab = gbounds(cmap[ord("a")])
baseline = blue_boxes["a"][3] + ab[1] * scale       # a'nın alt taşmasını hesaba kat

# HarfBuzz WOFF okuyamayabilir: geçici TTF'ye yaz
import io
buf = io.BytesIO()
f2 = TTFont(str(FONT))
f2.flavor = None
f2.save(buf)
hbfont = hb.Font(hb.Face(hb.Blob(buf.getvalue())))
hbuf = hb.Buffer()
hbuf.add_str(text)
hbuf.guess_segment_properties()
hb.shape(hbfont, hbuf, {"kern": True, "liga": False})
infos, poss = hbuf.glyph_infos, hbuf.glyph_positions
order = font.getGlyphOrder()

pen_x = 0.0
placed = []
for info, pos in zip(infos, poss):
    g = order[info.codepoint]
    placed.append((g, pen_x + pos.x_offset))
    pen_x += pos.x_advance
# yazının mürekkep genişliği (font birimi)
first_b, last_b = gbounds(placed[0][0]), gbounds(placed[-1][0])
ink_w = (placed[-1][1] + last_b[2]) - (placed[0][1] + first_b[0])
E0 = CX - R_OUT * np.sqrt(1 - ((CY - BASE) / R_OUT) ** 2)
E1 = CX + R_OUT * np.sqrt(1 - ((CY - BASE) / R_OUT) ** 2)
target = (E1 - E0) / scale
track = (target - ink_w) / (len(placed) - 1)          # harf başına ek aralık (font birimi)
x_origin = E0 - (placed[0][1] + first_b[0]) * scale

letters_out = []
for k, ((g, gx), ch, col) in enumerate(zip(placed, text, colors)):
    tx = x_origin + (gx + k * track) * scale
    pen = SVGPathPen(gs)
    gs[g].draw(TransformPen(pen, (scale, 0, 0, -scale, tx, baseline)))
    letters_out.append({"ch": ch, "color": col, "d": pen.getCommands()})

out["word"] = letters_out
asc = gbounds(cmap[ord("t")])[3]
out["word_box"] = [float(E0), float(baseline - asc * scale), float(E1), float(baseline - ab[1] * scale)]
print("yazı: ölçek", round(scale, 5), "izleme", round(track / upm * 1000), "/1000 em", "taban", round(baseline, 2))
out["emblem_box"] = [CX - R_OUT * np.sqrt(1 - ((CY - BASE) / R_OUT) ** 2), STEM[1], CX + R_OUT * np.sqrt(1 - ((CY - BASE) / R_OUT) ** 2), BASE]
out["emblem_box"] = [float(v) for v in out["emblem_box"]]
(OUT / "paths.json").write_text(json.dumps(out))
print("tamam", {k: (len(v["d"]) if isinstance(v, dict) else len(v)) for k, v in out.items() if k.startswith("emblem_") and isinstance(v, dict)})
