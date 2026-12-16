"""paths.json'dan logo varyantlarını (SVG) üretir."""
import json
import sys
from pathlib import Path

P = json.loads(Path(sys.argv[1]).read_text())
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)

BLUE = "#2A89E6"
YELLOW = "#F4E55A"
RED = "#D52B2F"
WHITE = "#FFFFFF"

E = P["emblem_box"]      # x0 y0 x1 y1
WB = P["word_box"]


def f(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


def emblem(cb, cy):
    return (f'<path fill="{cy}" d="{P["emblem_yellow"]["d"]}"/>'
            f'<path fill="{cb}" fill-rule="evenodd" d="{P["emblem_blue"]["d"]}"/>')


def word(cb, cy):
    out = []
    for L in P["word"]:
        out.append(f'<path fill="{cb if L["color"] == "blue" else cy}" d="{L["d"]}"/>')
    return "".join(out)


def svg(x, y, w, h, body, title="atasever"):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{f(x)} {f(y)} {f(w)} {f(h)}" role="img" '
            f'aria-label="{title}"><title>{title}</title>{body}</svg>\n')


def stacked(cb, cy, pad=8):
    x0, y0 = min(E[0], WB[0]) - pad, E[1] - pad
    x1, y1 = max(E[2], WB[2]) + pad, WB[3] + pad
    return svg(x0, y0, x1 - x0, y1 - y0, emblem(cb, cy) + word(cb, cy))


def horizontal(cb, cy, pad=4):
    """Tabeladaki gibi: amblem solda, yazı sağda; amblem yüksekliği yazı yüksekliğine yakın."""
    wh = WB[3] - WB[1]
    eh, ew = E[3] - E[1], E[2] - E[0]
    s = (wh * 1.08) / eh
    gap = wh * 0.30
    ew_s = ew * s
    # amblemin taban çizgisi yazının taban çizgisiyle aynı
    base = WB[3] - (WB[3] - (WB[1] + wh))  # = WB[3]
    eg = (f'<g transform="translate({f(-E[0] * s)} {f(base - E[3] * s)}) scale({s:.5f})">'
          f'{emblem(cb, cy)}</g>')
    wg = f'<g transform="translate({f(ew_s + gap - WB[0])} 0)">{word(cb, cy)}</g>'
    top = min(base - eh * s, WB[1])
    total_w = ew_s + gap + (WB[2] - WB[0])
    return svg(-pad, top - pad, total_w + 2 * pad, (WB[3] - top) + 2 * pad, eg + wg)


def emblem_only(cb, cy, pad=10):
    w, h = E[2] - E[0], E[3] - E[1]
    side = max(w, h) + 2 * pad
    x0 = E[0] - (side - w) / 2
    y0 = E[1] - (side - h) / 2
    return svg(x0, y0, side, side, emblem(cb, cy), "atasever amblem")


def app_icon(fg, bg, radius=0.22):
    w, h = E[2] - E[0], E[3] - E[1]
    side = 512
    s = side * 0.76 / w
    tx = (side - w * s) / 2 - E[0] * s
    ty = (side - h * s) / 2 - E[1] * s
    body = (f'<rect width="{side}" height="{side}" rx="{f(side * radius)}" fill="{bg}"/>'
            f'<g transform="translate({f(tx)} {f(ty)}) scale({s:.5f})">{emblem(fg, fg)}</g>')
    return svg(0, 0, side, side, body)


variants = {
    "atasever-logo-renkli.svg": stacked(BLUE, YELLOW),
    "atasever-logo-beyaz.svg": stacked(WHITE, WHITE),
    "atasever-logo-kirmizi.svg": stacked(RED, RED),
    "atasever-logo-yatay-renkli.svg": horizontal(BLUE, YELLOW),
    "atasever-logo-yatay-beyaz.svg": horizontal(WHITE, WHITE),
    "atasever-logo-yatay-kirmizi.svg": horizontal(RED, RED),
    "atasever-amblem-renkli.svg": emblem_only(BLUE, YELLOW),
    "atasever-amblem-beyaz.svg": emblem_only(WHITE, WHITE),
    "atasever-amblem-kirmizi.svg": emblem_only(RED, RED),
    "favicon.svg": app_icon(WHITE, RED),
}
for name, txt in variants.items():
    (OUT / name).write_text(txt)
print("\n".join(f"{k}: {len(v)} B" for k, v in variants.items()))
