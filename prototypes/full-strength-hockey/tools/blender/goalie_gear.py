# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""The goalie's mask, cages, leg pads, blocker and catching glove, modelled after photographs the
person gave, with every name and logo left off.

Each part is dict(name, v, f, W, zone) like the rest of the gear, and also carries fine(p): the same
solid with its stitches, seams, laces and embossing. The builder reads surface directions and dark
creases straight from it, once for every texel, so they stay sharp however few triangles are left.

Two paint jobs share one set of texels: zone "pgXY" is colour X in the banded design (0 ground,
1 colour, 2 slashes) and colour Y in the bladed one (0 ground, 1 blade, 2 its edge). A third digit
is the design with long stripes running in to the toe (1 and 2 are its two colours).
"""
import numpy as np
from gear import Z, OUT, HC, HR, tube, biggest
from skater_gear import glove
from shapes import *


def code(a, b, c):
    """Zone numbers from the three paint jobs' classes."""
    return np.where(c == 0, Z["pg00"] + a * 3 + b, Z["pg001"] + (np.maximum(c, 1) - 1) * 9 + a * 3 + b)


# ---------------------------------------------------------------- the painted shapes, measured off the photographs
# u: 0 at the outer edge, 1 at the inner; v: 0 at the top, 1 at the toe


def _px(P, x0, y0, w, h):
    return [((x - x0) / w, (y - y0) / h) for x, y in P]


PAD_BAND = [(-.2, -.10), (0, .047), (.23, .21), (1.0, .60), (1.2, .70), (1.2, .83), (1.0, .73), (.23, .50), (0, .40), (-.2, .32)]
PAD_CUTS = [_px(P, 187, 60, 392, 1062) for P in (
    [(188, 318), (232, 342), (277, 396), (400, 560), (527, 741), (517, 741), (395, 594), (275, 436), (215, 352)],
    [(372, 484), (394, 506), (440, 580), (482, 648), (473, 649), (425, 584), (364, 500)],
    [(260, 314), (288, 332), (299, 363), (279, 352)], [(287, 378), (308, 392), (331, 438), (308, 426)], [(337, 450), (353, 462), (368, 492), (350, 481)],
    [(267, 518), (284, 529), (294, 553), (275, 545)], [(290, 548), (314, 566), (337, 602), (312, 589)], [(340, 602), (358, 612), (373, 633), (353, 625)],
    [(374, 632), (396, 648), (466, 716), (456, 717), (366, 643)])]
PAD_BLADE = [(1.15, .40), (1.0, .455), (.80, .555), (.70, .62), (.715, .73), (.745, .905), (.84, .80), (1.0, .715), (1.15, .67)]
PAD_BLADE_IN = [(1.15, .44), (1.0, .485), (.83, .573), (.745, .63), (.752, .72), (.765, .845), (.83, .775), (1.0, .69), (1.15, .64)]
PAD_LINE = [(.33, .245), (.42, .335), (.565, .415), (.592, .475), (.60, .60), (.628, .478), (.60, .395), (.44, .315)]

BLK_BAND = [(.18, -.2), (.15, 0), (1.0, .72), (1.2, .90), (1.2, 1.2), (1.0, 1.10), (.88, 1.0), (0, .50), (-.2, .38), (-.2, .10), (.03, .15)]
BLK_CUTS = [[(.04, .13), (.13, .20), (.52, .55), (.83, .845), (.79, .85), (.44, .59), (.13, .29)], [(.33, .28), (.40, .30), (.70, .60), (.67, .61), (.36, .35)],
            [(.18, .13), (.25, .165), (.30, .235), (.22, .205)], [(.27, .22), (.32, .245), (.35, .30), (.29, .275)],
            [(.10, .33), (.17, .37), (.23, .435), (.15, .41)], [(.21, .42), (.27, .45), (.32, .51), (.25, .485)], [(.34, .51), (.42, .555), (.72, .835), (.68, .835), (.35, .56)]]
BLK_BLADE = [(.22, .97), (.42, .60), (.60, .47), (1.2, .22), (1.2, .30), (.93, .50), (.62, .74)]
BLK_BLADE_IN = [(.29, .90), (.45, .635), (.62, .51), (1.2, .28), (1.2, .265), (.90, .49), (.60, .70)]
BLK_LINE = [(.50, .10), (.55, .24), (.60, .33), (.36, .50), (.54, .345), (.50, .25)]

CUF_BAND = [(-.2, .20), (.15, .24), (1.0, .80), (1.2, .92), (1.2, 1.3), (.95, 1.04), (.10, .52), (-.2, .46)]
CUF_CUTS = [[(.03, .29), (.12, .31), (.50, .54), (.90, .83), (.86, .835), (.46, .60), (.10, .38)], [(.24, .33), (.31, .355), (.66, .60), (.63, .61), (.27, .40)],
            [(.30, .56), (.36, .575), (.72, .82), (.69, .83), (.33, .63)], [(.67, .625), (.73, .65), (.77, .70), (.71, .685)], [(.78, .71), (.83, .735), (.87, .78), (.81, .765)]]
CUF_BLADE = [(.10, .34), (.24, .44), (.58, .88), (.55, 1.0), (.36, .95), (.17, .62)]
CUF_BLADE_IN = [(.15, .41), (.25, .485), (.53, .875), (.52, .955), (.38, .91), (.205, .615)]
CUF_LINE = [(.30, .14), (.42, .28), (.58, .36), (.86, .37), (.58, .395), (.40, .32)]


# long stripes, two colours side by side: (colour, outline)
PAD_SWEEP = [(1, [(.34, -.06), (.51, -.06), (1.06, .50), (1.06, .67)]), (2, [(.61, -.06), (.77, -.06), (1.06, .235), (1.06, .40)]),
             (2, [(-.06, .09), (-.06, .26), (.72, .885), (.84, .82)]), (1, [(-.06, .36), (-.06, .57), (.50, .93), (.62, .90)])]
BLK_SWEEP = [(1, [(.34, -.2), (.52, -.2), (.74, 1.2), (.54, 1.2)]), (2, [(.60, -.2), (.74, -.2), (.97, 1.2), (.82, 1.2)])]
CUF_SWEEP = [(1, [(.18, -.2), (.40, -.2), (.62, 1.2), (.38, 1.2)]), (2, [(.49, -.2), (.66, -.2), (.90, 1.2), (.72, 1.2)])]


def painted(u, v, band, cuts, blade, blade_in, line, sweep):
    a = np.where(inside(band, u, v), 1, 0)
    for P in cuts:
        a[inside(P, u, v)] = 2
    b = np.where(inside(blade, u, v), 2, 0)
    b[inside(blade_in, u, v)] = 1
    b[inside(line, u, v)] = 1
    c = np.zeros_like(a)
    for k, P in sweep:
        c[inside(P, u, v)] = k
    return code(a, b, c)


# ---------------------------------------------------------------- leg pads

PY0, PY1, PW = -.226, .532, .146          # top and toe along the shin, half the width
SEAM = [(.026, PY0), (.052, -.178), (.069, -.120), (.077, -.050), (.080, .10), (.080, .325), (.080, PY1)]   # the outer panel's seam
PRESS = [[(.012, -.105), (-.045, .125), (-.098, -.055)], [(.030, -.052), (-.048, .185), (-.090, .085)], [(-.028, .245), (-.088, .150)], [(.050, .02), (.012, .17)]]


def leg_pad(n, cell=.0045):
    """One flat, stiff face with its outer third bent back, a break above the boot, laced top and toe."""
    b, o_ = "shin" + n, OUT[n]

    def flat(p):
        q = loc(p, b)
        x, y, z = q[:, 0] * o_, q[:, 1], q[:, 2]                                        # x > 0: the outside of the leg
        bow = .020 * bump(y + .005, .15) - np.where(y < -.12, (y + .12) ** 2 * 1.5, 0) + 1.22 * soft(y - .318, .014)
        return q, x, y, z - bow + .55 * soft(x - .082, .010) + .20 * soft(-x - .112, .008)

    def solid(p):
        q, x, y, w = flat(p)
        mid, hy = (PY0 + PY1) / 2, (PY1 - PY0) / 2
        r = np.where(x > 0, np.where(y < mid, .052, .040), np.where(y < mid, .026, .030))
        face = rrect(x, y - mid, PW, hy, r)
        d = smax(face, np.abs(w - .104) - .031, .013)
        d = smin(d, smin(rbox(q, (0, .17, .040), (.094, .20, .044), .035), rbox(q, (-.080 * o_, -.005, .020), (.034, .072, .058), .026), .02), .018)
        d = smin(d, rbox(q, (-.092 * o_, .20, .050), (.020, .16, .040), .016), .012)                # the edge it slides on
        return smax(d, -rcone(q, (0, -.05, -.020), (0, .44, -.012), .076, .058), .010), face        # room for the leg

    def fn(p):
        return solid(p)[0]

    def fine(p):
        d, face = solid(p)
        q, x, y, w = flat(p)
        front = sstep(.112, .124, w)
        s, at = polyline(SEAM, x, y)
        h = -.0030 * bump(s, .0030) + stitched(s - .0062, at)
        h += -.0062 * bump(y - .325, .0042) + stitched(np.abs(y - .325) - .0095, x)                    # the break above the boot
        h += stitched(face + .0125, np.where(np.abs(x) > .125, y, x))                                  # sewn all round
        for P in PRESS:                                                                                # lines pressed into the face
            e, _ = polyline(P, x, y)
            h += (.0011 * bump(e - .0042, .0017) - .0009 * bump(e, .0024)) * sstep(.083, .076, x)
        for k in range(4):                                                                             # and a grid by the boot
            h -= .0006 * bump((x + .45 * y) - .010 - .034 * k, .0012) * sstep(.20, .235, y) * sstep(.322, .315, y) * sstep(.076, .070, x)
        h += .0011 * np.sin((y - .325) * 220 + 9 * x) * bump(y - .318, .016) * np.sin(x * 47 + 1)      # creases where it bends
        # laces over the top and the toe
        for e, k in ((y - PY0, 1), (PY1 - y, 1)):
            t = np.abs((x / .0215) % 1 - .5)
            h = h + .0034 * bump(t * .0215, .0021) * bump(e - .006, .0075) - .0016 * bump(e - .0150, .0022) * (w > .10)
        h = h * np.where(np.abs(y - (PY0 + PY1) / 2) > .385, 1, front) + grain(p)
        return d - h

    o = [wld(V(x, y, z), b) for x in (-.18, .18) for y in (-.34, .58) for z in (-.09, .42)]
    v, f = mesh_sdf(fn, np.min(o, 0), np.max(o, 0), cell)
    v, f = biggest(v, f)

    def zone(p, nn):
        q, x, y, w = flat(p)
        m = nn @ SK[b][1]
        z = painted((PW - x) / (2 * PW), (y - PY0) / (PY1 - PY0), PAD_BAND, PAD_CUTS, PAD_BLADE, PAD_BLADE_IN, PAD_LINE, PAD_SWEEP)
        t = np.abs((x / .0215) % 1 - .5) * .0215
        z[(t < .0019) & ((y - PY0 < .012) | (PY1 - y < .012))] = Z["lace"]
        behind = (w < .071)
        z[behind] = Z["foam"]
        z[behind & (x < -.060) & (m[:, 0] * o_ < -.35)] = Z["pad"]
        return z
    return dict(name="pad" + n, v=v, f=f, W=only(len(v), b), zone=zone, fine=fine)


# ---------------------------------------------------------------- blocker

BY0, BY1, BW = -.180, .212, .103


def blocker(n="R", cell=.0040):
    """The stick hand's glove behind a flat board, bent back at the wrist, laced along the thumb side."""
    b, s = "hand" + n, (-1 if n == "R" else 1)                                                           # x * s > 0: the thumb side
    g = glove(n, .0042)

    def flat(p):
        q = loc(p, b)
        x, y, z = q[:, 0] * s, q[:, 1], q[:, 2]
        return q, x, y, z - .55 * soft(-y - .095, .012) + .30 * soft(y - .150, .012) + .50 * soft(x - .086, .006)

    def solid(p):
        q, x, y, w = flat(p)
        mid, hy = (BY0 + BY1) / 2, (BY1 - BY0) / 2
        face = rrect(x, y - mid, BW, hy, np.where(y < mid, .012, .020))
        d = smax(face, np.abs(w - .064) - .0165, .007)
        side = rbox(q, (-.084 * s, .060, .028), (.016, .078, .040), .014)                                 # keeps pucks off the fingers
        return smin(d, side, .008), face

    def fine(p):
        d, face = solid(p)
        q, x, y, w = flat(p)
        front = sstep(.066, .074, w)
        h = stitched(face + .0095, np.where(np.abs(x) > .085, y, x)) - .0014 * bump(face + .0045, .0016)
        h += stitched(np.abs(x - .080) - .0035, y) - .0026 * bump(x - .080, .0024)
        t = np.abs((y / .0235) % 1 - .5) * .0235                                                         # laces down the thumb side
        h += .0024 * bump(t, .0021) * bump(x - .0885, .0070)
        e, _ = polyline([(-.030, -.125), (.022, .030), (.060, -.105)], x, y)
        e2, _ = polyline([(.000, .045), (.052, .150)], x, y)
        h += .0010 * bump(np.minimum(e, e2) - .0036, .0016) - .0008 * bump(np.minimum(e, e2), .0021)
        return d - h * front - grain(p)

    o = SK[b][0]
    v, f = mesh_sdf(lambda p: solid(p)[0], o - .27, o + .27, cell)
    v, f = biggest(v, f)

    def zone(p, nn):
        q, x, y, w = flat(p)
        z = painted((x + BW) / (2 * BW), (y - BY0) / (BY1 - BY0), BLK_BAND, BLK_CUTS, BLK_BLADE, BLK_BLADE_IN, BLK_LINE, BLK_SWEEP)
        t = np.abs((y / .0235) % 1 - .5) * .0235
        z[(t < .0019) & (np.abs(x - .0885) < .010) & (w > .066)] = Z["lace"]
        side = (rbox(q, (-.084 * s, .060, .028), (.016, .078, .040), .014) < .002) & (w < .056)
        z[(w < .0465) & ~side] = Z["foam"]
        z[side] = Z["pad"]
        return z
    return [g, dict(name="blocker", v=v, f=f, W=only(len(v), b), zone=zone, fine=fine)]


# ---------------------------------------------------------------- catching glove

BC, BR = V(.016, .112, .004), V(.146, .166, .080)
NC, NR, NA = V(.080, .172, -.022), V(.060, .074, .098), .72                                                # the net: middle, size, lean                                                          # the glove's back, seen from inside a bowl


def catcher(n="L", cell=.0040):
    """An open bowl with a rolled, laced rim, a net between thumb and fingers, and a wide flat cuff."""
    b, t = "hand" + n, (1.0 if n == "L" else -1.0)

    def hand(p):
        return loc(p, b) * V(t, 1, 1)

    def rim(q):
        return np.hypot((q[:, 0] - BC[0]) / BR[0], (q[:, 1] - BC[1]) / BR[1])

    def hollow(q):
        """The room inside: the palm, and the pocket of the net bulging out behind it."""
        return smin(ell(q, BC + V(.008, .004, -.058), V(.126, .143, .096)), ell(q, NC, NR), .010)

    def cuff(q):
        """The flat plate over the wrist: outline and thickness apart."""
        x, y = q[:, 0] - .010, q[:, 1]
        w = -q[:, 2] - .050 - .26 * soft(-y - .035, .010)
        return smax(rrect(x, y + .062, .103 + .10 * np.clip(-y - .062, -.1, .1), .092, .012), np.abs(w) - .0125, .006), x, y, w

    def solid(p):
        q = hand(p)
        x, y, z = q.T
        d = smax(smin(ell(q, BC, BR), ell(q, NC, NR + .006), .014), -hollow(q), .010)
        d = smax(d, -(z + .050) - .16 * np.abs(y - .10), .008)
        edge = np.abs(rim(q) - .985) * .155                                                              # the roll round the opening
        d = smin(d, smax(np.hypot(edge, z + .034 + .16 * np.abs(y - .10) * .6) - .0125, -(y + .045), .006), .008)
        c = cuff(q)[0]
        d = smin(d, c, .010)
        wrist = smax(np.abs(rcone(q, (0, -.105, -.004), (0, .015, -.004), .067, .058)) - .0065, np.abs(y + .050) - .046, .005)
        d = smin(d, smax(wrist, -(z + .045), .005), .010)
        return d

    def net(q):
        """Cords of the net: how far from the nearest one, and whether we are in the net at all."""
        x, y = q[:, 0] - NC[0], q[:, 1] - NC[1]
        a = V(np.cos(NA), np.sin(NA))
        u, w = x * a[0] + y * a[1], -x * a[1] + y * a[0]                                                 # u: away from the palm
        inn = rrect(u - .008, w, .072, .058 + .10 * u, .034)
        wob = .0022 * np.sin(u * 130 + w * 70)
        c1 = np.abs(((u + .62 * w + wob) / .0205) % 1 - .5) * .0205 * .85
        c2 = np.abs(((u - .70 * w - wob) / .0205) % 1 - .5) * .0205 * .82
        return np.minimum(c1, c2), inn

    def fine(p):
        q = hand(p)
        x, y, z = q.T
        d, r = solid(p), rim(q)
        ang = np.arctan2((x - BC[0]) / BR[0], (y - BC[1]) / BR[1])
        h = np.zeros(len(p))
        lace = np.abs((ang / .135 + .35 * (z + .03) / .012) % 1 - .5) * .021                               # leather laces wound over the rim
        roll = sstep(.88, .93, r) * (y > -.035)
        h += .0026 * bump(lace, .0024) * roll - .0014 * bump(lace - .0055, .0016) * roll
        h -= .0024 * bump((r - .885) * .15, .0020) * (y > -.02)
        cord, inn = net(q)
        k = sstep(.002, -.003, inn) * (r < .90)
        h += k * (.0042 * bump(cord, .0026) - .0030)
        h += .0022 * bump(inn, .0032) * (r < .92) * (z < .02)
        c, cx, cy, w = cuff(q)
        plate = sstep(.0035, .0095, w) * (cy < .032)
        e = rrect(cx, cy + .062, .103 + .10 * np.clip(-cy - .062, -.1, .1), .092, .012)
        h += plate * (stitched(e + .0095, np.where(np.abs(cx) > .085, cy, cx)) - .0012 * bump(e + .0045, .0016))
        palm = (r < .84) & (inn > .004) & (z > -.052)                                                     # lines sewn into the palm
        a1, s1 = polyline([(-.105, .060), (-.045, .105), (.010, .070)], x, y)
        a2, s2 = polyline([(-.090, .150), (-.035, .180), (.000, .235)], x, y)
        h += palm * (stitched(a1, s1) + stitched(a2, s2))
        for i in range(4):                                                                                 # finger breaks on the back
            h -= .0020 * bump(x + .070 - i * .034 - .10 * (y - .1), .0024) * (z > .030) * (y > .02)
        return d - h - grain(p)

    o = SK[b][0] + SK[b][1] @ V(.02 * t, .07, 0)
    v, f = mesh_sdf(solid, o - .27, o + .27, cell)
    v, f = biggest(v, f)

    def zone(p, nn):
        q = hand(p)
        x, y, zz = q.T
        r, (cord, inn) = rim(q), net(q)
        z = np.full(len(p), Z["pad"])
        c, cx, cy, w = cuff(q)
        plate = (c < .003) & (cy < .034)
        z[plate] = painted((cx + .105) / .21, (cy + .155) / .185, CUF_BAND, CUF_CUTS, CUF_BLADE, CUF_BLADE_IN, CUF_LINE, CUF_SWEEP)[plate]
        bowl = (hollow(q) < .004) & (r < .90) & ~plate
        z[bowl] = Z["palm"]
        m = (inn < 0) & (r < .90) & ~plate
        z[m] = np.where(cord[m] < .0026, Z["lace"], Z["netgap"])
        z[(np.abs(inn) < .0034) & (r < .92) & ~plate] = Z["lace"]
        ang = np.arctan2((x - BC[0]) / BR[0], (y - BC[1]) / BR[1])
        lace = np.abs((ang / .135 + .35 * (zz + .03) / .012) % 1 - .5) * .021
        z[(r > .93) & (y > -.030) & (lace < .0030)] = Z["lace"]
        inn2 = rcone(q, (0, -.105, -.004), (0, .015, -.004), .0625, .0535) < 0
        z[inn2 & (y < .0) & ~plate] = Z["foam"]
        return z
    return dict(name="catcher", v=v, f=f, W=only(len(v), b), zone=zone, fine=fine)


# ---------------------------------------------------------------- mask


TOP, LOW = .090, -.080                                                                                       # the cage, brow to chin


def dome(q, grow=0.0):
    """The outside of the shell without its lines: skull, jaw and the long chin."""
    d = smin(ell(q, HC + V(0, .006, .004), HR + V(.024, .027, .029) + grow), ell(q, V(0, -.036, .050), V(.0895, .079, .0945) + grow), .040)
    return smin(d, rcone(q * V(.94, 1, 1), (0, -.085, .082), (0, -.178, .116), .058 + grow, .036 + grow), .030)


def eye_hole(x, y):
    """The face opening: wide and round-cornered, narrower towards the chin."""
    return rrect(x, y + .001, .088 - .30 * np.clip(-y - .012, 0, .06), .072, .046)


HOLES = [(.0305, .1665), (.0375, .1595), (.0445, .1520)]                                                     # three small holes in each dent of the crown


def mask(cell=.0030):
    def shell(p):
        q = loc(p, "head")
        x, y, z = q.T
        ax, out = np.abs(x), dome(q)
        # lines of the shell: a raised field whose corners stand out as two horns, a keel, a lip round the face, ribs on the chin
        side = np.interp(y, [.086, .098, .112, .128, .147, .160, .172, .184, .192], [.088, .074, .067, .067, .073, .069, .058, .043, .028])
        up = sstep(.084, .100, y) * sstep(-.030, .010, z)
        horn = bump(y - .146, .020)
        out = out - (.0040 + .0024 * horn) * sstep(.0060, -.0040, ax - side) * up - (.0014 + .0072 * horn) * bump(ax - side + .005, .0062) * up
        out = out + .0046 * bump(ax - side - .0125, .0095) * up
        keel = np.interp(y, [.110, .135, .160, .178], [.036, .026, .015, .009])
        out = out - .0060 * bump(ax, keel) * sstep(.108, .150, y) * sstep(-.09, -.02, z)
        eye = eye_hole(x, y)
        out = out - .0030 * bump(eye - .006, .0050) * (z > .02)
        tip = sstep(-.140, -.160, y) * sstep(.06, .09, z)
        out = out - .0042 * bump(ax - .013, .0055) * tip + .0050 * bump(ax - .0265, .0085) * tip                  # two ribs with a scoop on either side
        out = out - .0020 * bump(ax - .044 + .10 * (y + .12), .0060) * sstep(-.090, -.110, y) * sstep(.05, .08, z)
        inn = smin(ell(q, HC + V(0, .002, .002), HR + V(.0155, .0165, .0175)), ell(q, V(0, -.036, .047), V(.0785, .0705, .0830)), .040)
        inn = smin(inn, rcone(q * V(.94, 1, 1), (0, -.085, .073), (0, -.186, .108), .0495, .0290), .030)
        d = smax(out, -inn, .002)
        d = smax(d, np.interp(z, [-.10, .0, .05, .080, .11], [-.040, -.080, -.112, -.150, -.196]) + 20 * x * x * sstep(-.13, -.16, y) - y, .003)    # open below, the chin a rounded tongue
        d = smax(d, np.interp(y, [-.12, -.02, .05, .12, .20], [.018, -.004, -.020, -.046, -.070]) - z, .005)    # and behind
        d = smax(d, -np.where(z > .0, eye, 1), .0035)
        # the plate at the back of the head
        r = rrect(x, y - .052, .064, .066, .034)
        back = smax(smax(np.abs(dome(q, -.004)) - .0035, r, .004), z + .060, .003)
        return d, back, eye

    o = SK["head"][0]
    v1, f1 = mesh_sdf(lambda p: shell(p)[0], o + V(-.15, -.23, -.17), o + V(.15, .22, .21), cell)
    v1, f1 = biggest(v1, f1)
    v2, f2 = mesh_sdf(lambda p: shell(p)[1], o + V(-.12, -.06, -.17), o + V(.12, .16, -.02), cell)
    v2, f2 = biggest(v2, f2)
    v, f, _ = merge([(v1, f1, {}), (v2, f2, {})])

    def fine(p):
        q = loc(p, "head")
        x, y, z = q.T
        ax = np.abs(x)
        d, back, _ = shell(p)
        dent = 0
        for s in (1, -1):                                                                                     # the holes sit in an oval dent
            e, _ = polyline([(.0305 * s, .1665), (.0445 * s, .1520)], x, y)
            dent = dent + .0026 * sstep(.0092, .0050, e) * (z > 0)
        for hx, hy in HOLES:
            dent = dent + .0040 * sstep(.0042, .0026, np.hypot(ax - hx, y - hy)) * (z > 0)
        dent = dent + .0040 * sstep(.0095, .0070, np.hypot((ax - .058) * 1.8, y + .104)) * (z > 0) * (dome(q) > -.006)
        inner = dome(q) < -.006
        return np.minimum(d, back) + dent + np.where(inner, .0016 * bump(np.hypot((x / .012) % 1 - .5, (y / .012) % 1 - .5) * .012, .0022), 0)

    def zone(p, nn):
        q = loc(p, "head")
        x, y, zz = q.T
        ax = np.abs(x)
        z = np.full(len(p), Z["shell"])
        inn = dome(q) < -.0052
        z[inn] = Z["foam"]
        z[inn & (zz > .02) & (y > .046) & (y < .080)] = Z["liner"]                                           # the pale band on the forehead
        z[inn & (zz > .0) & (ax > .060) & (y < .040) & (y > -.060)] = Z["liner"]
        for hx, hy in HOLES:
            z[(np.hypot(ax - hx, y - hy) < .0040) & (zz > 0)] = Z["foam"]
        z[(np.hypot((ax - .058) * 1.8, y + .104) < .0090) & (zz > 0)] = Z["foam"]
        return z
    parts = [dict(name="mask", v=v, f=f, W=only(len(v), "head"), zone=zone, fine=fine)]

    # ---- the two cages: bent steel in front of the opening
    def at(a, y, out=0.0):
        k = 1 + .030 * (1 - min(1, (y / .08) ** 2)) + out
        return V(np.sin(a) * .1085 * k, y, .016 + np.cos(a) * .1425 * k)

    def wire(P, m=17):
        P = np.array([(*q, 0.0)[:3] for q in P], float)                                                         # angle round the head, height, how far out
        t = np.linspace(0, len(P) - 1, m)
        A, Y, O = (np.interp(t, range(len(P)), P[:, k]) for k in range(3))
        for _ in range(3 if len(P) > 2 else 0):                                                                # round the corners off
            for c in (A, Y, O):
                c[1:-1] = (c[:-2] + 2 * c[1:-1] + c[2:]) / 4
        return np.array([at(a, y, o) for a, y, o in zip(A, Y, O)])

    half = [(0, LOW), (.42, LOW + .003), (.74, LOW + .014), (1.02, LOW + .045), (1.14, .006), (1.17, .045), (1.165, TOP - .014)]
    frame_ = [(-a, y) for a, y in half[:0:-1]] + half
    top = [(-1.165, TOP - .014), (-.85, TOP - .004), (-.5, TOP), (0, TOP), (.5, TOP), (.85, TOP - .004), (1.165, TOP - .014)]
    straight = [wire(frame_, 41), wire(top, 27)]
    for y, w, rise in ((.053, 1.17, .001), (.007, 1.14, .006), (-.040, 1.02, .010)):
        straight.append(wire([(w * k, y + rise * k * k) for k in np.linspace(-1, 1, 7)], 23))
    for a0, a1 in ((-.79, -.62), (-.165, -.165), (.165, .165), (.79, .62)):
        far = abs(a0) > .5
        straight.append(wire([(a0, TOP + (.001 if far else .006), .024), (a0, .055, .024), ((a0 + a1) / 2, .006, .024), (a1, -.044, .024), (a1, LOW + (.006 if far else -.004), .024)], 15))
    cat = [wire(frame_, 41), wire(top, 27)]
    for s in (-1, 1):                                                                                          # an open eye on each side, with fewer wires in the way
        cat.append(wire([(s * 1.17, .036), (s * .98, .012), (s * .70, -.006), (s * .42, -.002), (s * .22, .022), (s * .15, .056), (s * .14, TOP + .003, .012)], 25))
        cat.append(wire([(s * .70, -.006, .022), (s * .64, -.030, .022), (s * .54, LOW + .004, .022)], 9))
        cat.append(wire([(s * .232, .0195, .006), (s * .165, -.012, .018), (s * .17, -.045, .022), (s * .21, LOW - .003, .022)], 13))
        cat.append(wire([(s * .80, TOP, .014), (s * .86, .050, .014), (s * .93, .008, .014)], 9))
    cat.append(wire([(-1.13, .004), (-.9, -.022), (-.5, -.032), (0, -.030), (.5, -.032), (.9, -.022), (1.13, .004)], 27))
    cat.append(wire([(-.96, -.046), (-.5, -.057), (0, -.058), (.5, -.057), (.96, -.046)], 21))
    for name, wires in (("cage", straight), ("cagecat", cat)):
        cv, cf, _ = merge([(*tube(w, .0026, 6), {}) for w in wires])
        parts.append(dict(name=name, v=wld(cv, "head"), f=cf, W=only(len(cv), "head"), zone=lambda p, n: np.full(len(p), Z["cage"])))

    # ---- clips that hold the cage, with their screws, and the elastic straps to the back plate
    def lift(P, h):
        """A point pushed out until it floats h above the shell."""
        P = np.asarray(P, float).copy()
        for _ in range(12):
            e = 5e-4
            g = np.stack([(dome(P + V(*(e * (k == i) for k in range(3)))) - dome(P - V(*(e * (k == i) for k in range(3))))) / (2 * e) for i in range(3)], 1)
            P -= g * (dome(P) - h)[:, None]
        return P, g

    def plate(c, up, w, l, h, t=.0016, m=10):
        """A small rounded plate lying on the shell at c, long side along up."""
        C, N = lift([c], h)
        C, N = C[0], unit(N[0])
        U = unit(np.asarray(up, float) - N * (N @ np.asarray(up, float)))
        R = np.cross(U, N)
        ring = []
        for k in range(m):
            a = 2 * np.pi * k / m
            ring.append((np.sign(np.cos(a)) * abs(np.cos(a)) ** .6 * w / 2, np.sign(np.sin(a)) * abs(np.sin(a)) ** .6 * l / 2))
        lo = [C + R * a + U * b - N * .003 for a, b in ring]
        hi = [C + R * a * .9 + U * b * .9 + N * t for a, b in ring]
        v = np.array(lo + hi + [C + N * t])
        f = [t3 for k in range(m) for t3 in ((k, (k + 1) % m, m + k), ((k + 1) % m, m + (k + 1) % m, m + k), (m + k, m + (k + 1) % m, 2 * m))]
        f = np.array(f)
        return outward(v, f, C)

    def outward(v, f, c):
        fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        return v, f[:, ::-1] if np.einsum("ij,ij->i", fn, v[f].mean(1) - c).sum() < 0 else f

    def ribbon(P, w, h=.0035, t=.0022, m=11):
        """A flat band laid over the shell through the points P."""
        P = np.asarray(P, float)
        s = np.linspace(0, len(P) - 1, m)
        C = np.stack([np.interp(s, range(len(P)), P[:, k]) for k in range(3)], 1)
        C, N = lift(C, h)
        T = np.gradient(C, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        N /= np.linalg.norm(N, axis=1, keepdims=True)
        B = np.cross(T, N)
        v = np.concatenate([np.stack([c - b * w / 2 - n * .004, c - b * w * .47 + n * t, c + b * w * .47 + n * t, c + b * w / 2 - n * .004]) for c, n, b in zip(C, N, B)])
        f = np.array([t3 for i in range(m - 1) for k in range(3) for t3 in ((i * 4 + k, i * 4 + k + 1, i * 4 + k + 4), (i * 4 + k + 1, i * 4 + k + 5, i * 4 + k + 4))])
        return outward(v, f, V(0, .04, 0))

    metal, bands, dark = [], [], []
    for s in (-1, 1):
        for y, u, h in ((TOP + .0105, 1, .0050), (LOW - .0115, -1, .0032)):
            metal.append(plate((s * .0320, y, .14), (0, 1, 0), .0195, .0310, h, .0016, 14))
            dark.append(plate((s * .0320, y + .0045 * u, .14), (1, 0, 0), .0152, .0152, h + .0012, .0010, 14))
            for d in ((1, .5, 0), (-.5, 1, 0)):
                dark.append(plate((s * .0320, y + .0045 * u, .14), d, .0022, .0088, h + .0050, .0006, 8))
            metal.append(plate((s * .0320, y + .0045 * u, .14), (1, 0, 0), .0128, .0128, h + .0022, .0030, 14))         # screw head, its ring of shade and its cross
        for y, z, l in ((TOP - .046, .030, .040), (-.052, .030, .030)):
            metal.append(plate((s * .11, y, z), (0, 1, -.1), .0070, l, .0070, .0024, 8))
        for L, w, h, k in ((bands, .0270, .0026, 0), (dark, .0325, .0010, 0)):
            L.append(ribbon([(s * .105, TOP + .004, .052), (s * .112, TOP + .002, .010), (s * .095, .086, -.055), (s * .050, .082, -.100)], w, h))
            L.append(ribbon([(s * .092, LOW + .008, .062), (s * .105, LOW + .022, .015), (s * .090, .005, -.055), (s * .050, .030, -.095)], w, h))
    bands.append(ribbon([(0, .195, .010), (0, .197, -.015), (0, .182, -.055), (0, .140, -.098), (0, .100, -.112)], .0320, .0030, .0024))
    for name, L, zn in (("clips", metal, "steel"), ("strap", bands, "elastic"), ("strapdark", dark, "foam")):
        cv, cf, _ = merge([(a, b, {}) for a, b in L])
        parts.append(dict(name=name, v=wld(cv, "head"), f=cf, W=only(len(cv), "head"), zone=lambda p, n, k=Z[zn]: np.full(len(p), k)))
    return parts
