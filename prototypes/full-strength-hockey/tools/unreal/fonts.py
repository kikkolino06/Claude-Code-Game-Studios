# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Letters for the Unreal version: the outlines of open fonts (SIL Open Font License) as plain text,
so that the game can draw its own screens, names, numbers and mask lettering without the engine.

    python fonts.py <folder with the unpacked @fontsource packages> <out: Content/Data/letters.txt>

Every font starts with a line `F name ascent descent capital`, in thousandths of its size; every letter is a
line `G code width path`, y pointing down from the baseline.
"""
import glob
import sys

from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

FONTS = [
    ("text", "barlow-condensed", "barlow-condensed-latin-500-normal"),
    ("bold", "barlow-condensed", "barlow-condensed-latin-700-normal"),
    ("heavy", "barlow-condensed", "barlow-condensed-latin-800-normal"),
    ("slant", "barlow-condensed", "barlow-condensed-latin-800-italic"),
    ("serif", "gelasio", "gelasio-latin-700-normal"),
    ("script", "kaushan-script", "kaushan-script-latin-400-normal"),
    ("mono", "stardos-stencil", "stardos-stencil-latin-700-normal"),
]
LETTERS = [*range(32, 127), 0xB0, 0xB7, 0x2013, 0x2018, 0x2019, 0x201C, 0x201D, 0x2039, 0x203A]


class Pen(BasePen):
    def __init__(self, glyphs, k):
        super().__init__(glyphs)
        self.k, self.out = k, []

    def at(self, *points):
        return " ".join(f"{round(x * self.k)} {round(-y * self.k)}" for x, y in points)

    def _moveTo(self, p):
        self.out.append("M" + self.at(p))

    def _lineTo(self, p):
        self.out.append("L" + self.at(p))

    def _curveToOne(self, a, b, c):
        self.out.append("C" + self.at(a, b, c))

    def _qCurveToOne(self, a, b):
        self.out.append("Q" + self.at(a, b))

    def _closePath(self):
        self.out.append("Z")


def main(folder, out):
    lines = ["# PROTOTYPE - NOT FOR PRODUCTION. Letter outlines of Barlow Condensed, Gelasio, Kaushan Script and Stardos Stencil (SIL OFL 1.1), made by tools/unreal/fonts.py"]
    for name, package, file in FONTS:
        font = TTFont(glob.glob(f"{folder}/x_fontsource-{package}*/package/files/{file}.woff2")[0])
        k, names, glyphs = 1000 / font["head"].unitsPerEm, font.getBestCmap(), font.getGlyphSet()
        pen = Pen(glyphs, k)
        glyphs[names[ord("H")]].draw(pen)
        capital = -min(int(v) for c in pen.out if c != "Z" for v in c[1:].split()[1::2])
        lines.append(f"F {name} {round(font['hhea'].ascent * k)} {round(-font['hhea'].descent * k)} {capital}")
        for code in LETTERS:
            if code not in names:
                continue
            pen = Pen(glyphs, k)
            glyphs[names[code]].draw(pen)
            lines.append(f"G {code} {round(glyphs[names[code]].width * k)} {''.join(pen.out)}")
    with open(out, "w", encoding="ascii", newline="\n") as f:
        f.write("\n".join(lines) + "\n")
    print(len(lines), "lines")


main(*sys.argv[1:3])
