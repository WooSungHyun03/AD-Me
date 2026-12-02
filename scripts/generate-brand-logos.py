"""Generates public/brand-logos/<slug>.svg (square avatar) and <slug>-wordmark.svg (lockup) for the 20 example
advertisers. Emblems are Tabler Icons (MIT, scripts/brand-logo-sources/); text is converted to outlines from
Pretendard Bold (SIL OFL 1.1) so no font is needed at runtime. Ledger: docs/licenses/brand-logo-icons.json.

Run: PRETENDARD_BOLD=/path/to/Pretendard-Bold.otf python3 -I scripts/generate-brand-logos.py
"""
import os
import re
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "scripts" / "brand-logo-sources"
OUT = ROOT / "public" / "brand-logos"
font = TTFont(os.environ.get("PRETENDARD_BOLD", str(Path.home() / ".local/share/fonts/m4ml-pretendard/Pretendard-Bold.otf")))
cmap, glyphs, hmtx, upm = font.getBestCmap(), font.getGlyphSet(), font["hmtx"], font["head"].unitsPerEm

# slug: (korean display name, english name, tabler icon, brand colour)
LOGOS = {
    "daon-cosmetic": ("다온코스메틱", "DAON COSMETIC", "flower", "#8e4a6b"),
    "sodam-fabric": ("소담패브릭", "SODAM FABRIC", "needle-thread", "#2f6f62"),
    "hangyeol-food": ("한결푸드", "HANGYEOL FOOD", "wheat", "#b8741a"),
    "h1-tech": ("에이치원테크", "H1 TECH", "cpu", "#1f4e9c"),
    "barunfit-health": ("바른핏헬스", "BARUNFIT HEALTH", "barbell", "#c0392b"),
    "gaon-travel": ("가온트래블", "GAON TRAVEL", "compass", "#137c95"),
    "lumino-living": ("루미노리빙", "LUMINO LIVING", "lamp-2", "#b8860b"),
    "studyon": ("스터디온", "STUDYON", "book", "#2e4a9e"),
    "darin-coffee": ("다린커피로스터스", "DARIN COFFEE ROASTERS", "coffee", "#5c3a28"),
    "pogeun-petcare": ("포근펫케어", "POGEUN PETCARE", "paw", "#b84a6e"),
    "solsup-outdoor": ("솔숲아웃도어", "SOLSUP OUTDOOR", "tent", "#2f6b3a"),
    "dodam-kitchenware": ("도담키친웨어", "DODAM KITCHENWARE", "tools-kitchen-2", "#a5442e"),
    "hyangon-perfume": ("향온퍼퓸", "HYANGON PERFUME", "bottle", "#7a4a95"),
    "lucen-eyewear": ("루센아이웨어", "LUCEN EYEWEAR", "eyeglass", "#1b6770"),
    "stepup-sports": ("스텝업스포츠", "STEPUP SPORTS", "run", "#d45a1e"),
    "moment-games": ("모먼트게임즈", "MOMENT GAMES", "device-gamepad-2", "#5640b0"),
    "milon-bakery": ("밀온베이커리", "MILON BAKERY", "bread", "#a8742a"),
    "pedallink": ("페달링크모빌리티", "PEDALLINK MOBILITY", "bike", "#23804f"),
    "modernrobe": ("모던로브어패럴", "MODERN ROBE APPAREL", "hanger", "#3f4559"),
    "cheonggwadam-farm": ("청과담농원", "CHEONGGWADAM FARM", "apple", "#b53a2a"),
}


def icon_inner(name, stroke_width):
    svg = (SRC / f"tabler-{name}.svg").read_text(encoding="utf-8")
    inner = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1)
    return inner.replace("currentColor", "#fff").replace('stroke-width="2"', f'stroke-width="{stroke_width}"')


def num(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


def text_path(text, size, x, y, spacing=0.0):
    """Outline path of text with its baseline at (x, y); returns (d, width)."""
    scale, pen_x, parts = size / upm, x, []
    for ch in text:
        g = cmap.get(ord(ch))
        if g is None:
            raise SystemExit(f"missing glyph {ch!r}")
        pen = SVGPathPen(glyphs, ntos=num)
        glyphs[g].draw(TransformPen(pen, (scale, 0, 0, -scale, pen_x, y)))
        parts.append(pen.getCommands())
        pen_x += hmtx[g][0] * scale + spacing
    return "".join(parts), pen_x - x - spacing


OUT.mkdir(parents=True, exist_ok=True)
for slug, (ko, en, icon, colour) in LOGOS.items():
    # Square avatar: emblem-dominant, readable at 56px.
    square = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96" role="img" aria-label="{ko}">'
        f'<rect width="96" height="96" fill="{colour}"/>'
        f'<g transform="translate(12 12) scale(3)">{icon_inner(icon, 1.7)}</g></svg>\n'
    )
    (OUT / f"{slug}.svg").write_text(square, encoding="utf-8")

    # Wordmark lockup: badge + Korean name + English line.
    pad, badge, gap = 12, 64, 16
    tx = pad + badge + gap
    ko_d, ko_w = text_path(ko, 28, tx, 46)
    en_d, en_w = text_path(en, 11, tx, 68, spacing=1.6)
    width = round(tx + max(ko_w, en_w) + pad)
    s, off = badge * 0.6 / 24, badge * 0.2
    wordmark = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 88" width="{width}" height="88" role="img" aria-label="{ko}">'
        f'<g transform="translate({pad} 12)"><rect width="{badge}" height="{badge}" rx="16" fill="{colour}"/>'
        f'<g transform="translate({off:g} {off:g}) scale({s:.4f})">{icon_inner(icon, 1.75)}</g></g>'
        f'<path d="{ko_d}" fill="#14171a"/><path d="{en_d}" fill="#6b7280"/></svg>\n'
    )
    (OUT / f"{slug}-wordmark.svg").write_text(wordmark, encoding="utf-8")
print(len(LOGOS), "logos")
