# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Helmet, gloves, socks and skates in the build of today's game, without any maker's marks.

Every part is dict(name, v, f, W, zone, fine); fine(p) is the same solid with its seams, laces, ribs
and vents, read by the builder once per texel .
"""
import numpy as np
from gear import Z, HC, HR, GRIP, biggest, slab, tube
from shapes import *

# ---------------------------------------------------------------- helmet

SLOTS = [((.030, .125), (.034, .070)), ((.032, .020), (.036, -.030)), ((.064, .088), (.070, .048)), ((.074, .000), (.074, -.036)), ((.026, -.075), (.030, -.108))]   # x and z of the vents' ends


def helmet(cell=.0030):
    def forms(p):
        q = loc(p, "head")
        x, y, z = q.T
        ax = np.abs(x)
        front = ell(q, HC + V(0, .004, .001), HR + V(.0205, .0235, .0215))
        back = smin(ell(q, HC + V(0, .003, -.004), HR + V(.0190, .0220, .0200)), ell(q, HC + V(0, -.014, -.050), V(.0935, .0880, .0830)), .02)
        cut = z + .012 + .30 * (ax - .05)                                                          # where the front shell lies over the back one
        skin = smin(smax(front, -cut, .001), back, .001)
        high = sstep(.075, .120, y)
        spine = .021 + .010 * np.clip(-z, 0, .1) / .1
        ridge = .0060 * sstep(.0050, -.0030, ax - spine) * high
        flank = np.interp(z, [-.12, -.06, .0, .06, .10], [.060, .078, .086, .080, .070])            # a sharp line from the temple to the back
        shoulder = .0052 * sstep(-.005, .004, y - flank - .30 * np.clip(.09 - ax, -.02, .05)) * sstep(.030, .055, ax)
        brow = .0040 * bump(y - .092 + .16 * ax, .0065) * sstep(.02, .06, z) * sstep(.012, .030, ax)               # a crease over each eye
        out = skin - ridge - shoulder + .0032 * bump(ax - spine - .011, .0070) * high - brow
        a = np.arctan2(ax, z)                                                                      # 0 front, pi back
        edge = np.interp(a, [0, .35, .62, .90, 1.16, 1.36, 1.62, 1.84, 2.10, 2.45, np.pi], [.071, .068, .058, .034, -.004, -.018, -.012, .012, .004, -.020, -.030])
        return q, x, y, z, ax, out, edge, cut

    def solid(p):
        q, x, y, z, ax, out, edge, cut = forms(p)
        d = smax(out - .0022 * bump(y - edge - .004, .0045), edge - y, .0045)                        # the rim is rolled
        return smax(d, -ell(q, HC + V(0, -.004, 0), HR + V(.0115, .0115, .0115)), .002)

    def slot(ax, z):
        d = np.full(len(ax), 9.0)
        for a, b in SLOTS:
            d = np.minimum(d, polyline([a, b], ax, z)[0])
        return d - .0050

    def fine(p):
        q, x, y, z, ax, out, edge, cut = forms(p)
        up = sstep(.070, .085, y)
        s = slot(ax, z)
        h = -.0048 * sstep(.0012, -.0016, s) * up + .0011 * bump(s - .0024, .0020) * up
        h -= .0020 * bump(cut, .0016) * sstep(.01, .03, y)                                            # the seam between the shells
        h -= .0009 * bump(ax - .050 - .04 * z, .0018) * up * (z < -.02)
        for sx, sy, sz in ((.0, .058, .052), (0, .030, -.030)):                                        # screws at the temple and behind the ear
            r = np.hypot(y - sy, z - sz)
            h += (.0016 * sstep(.0052, .0040, r) - .0018 * sstep(.0015, .0006, np.minimum(np.abs(y - sy), np.abs(z - sz))) * sstep(.0036, .0030, r)) * (ax > .06)
        return solid(p) - h

    o = SK["head"][0]
    v, f = mesh_sdf(solid, o + V(-.14, -.06, -.17), o + V(.14, .20, .17), cell)
    v, f = biggest(v, f)

    def zone(p, nn):
        q, x, y, z, ax, out, edge, cut = forms(p)
        k = np.full(len(p), Z["shell"])
        k[(slot(ax, z) < -.0004) & (y > .076)] = Z["foam"]
        for sy, sz in ((.058, .052), (.030, -.030)):
            k[(np.hypot(y - sy, z - sz) < .0046) & (ax > .06)] = Z["steel"]
        k[ell(q, HC, HR + V(.0150, .0150, .0150)) < 0] = Z["foam"]
        return k
    return dict(name="helmet", v=v, f=f, W=only(len(v), "head"), zone=zone, fine=fine)


def ear_loops():
    """The clear guards round the ears."""
    L = []
    for s in (1, -1):
        P = np.array([[.0990, .010, .030], [.0990, -.012, .031], [.0975, -.030, .022], [.0960, -.036, .004], [.0950, -.028, -.013], [.0960, -.010, -.020], [.0975, .008, -.020]]) * V(s, 1, 1)
        t = np.linspace(0, len(P) - 1, 19)
        C = np.stack([np.interp(t, range(len(P)), P[:, k]) for k in range(3)], 1)
        for _ in range(3):
            C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
        L.append((*tube(C, .0026, 6), {}))
    v, f, _ = merge(L)
    return dict(name="earloop", v=wld(v, "head"), f=f, W=only(len(v), "head"), zone=lambda p, n: np.full(len(p), Z["liner"]))


# ---------------------------------------------------------------- gloves

ROLLS = ((-.004, .0185), (.036, .0185), (.074, .0170))


def glove(n, cell=.0036):
    b, t = "hand" + n, (1.0 if n == "L" else -1.0)                                                       # t: which way the thumb points along x

    def solid(p):
        q = loc(p, b) * V(t, 1, 1)
        d = rbox(q, (0, .042, -.003), (.050, .058, .028), .024)
        for yy, h in ROLLS:                                                                               # rolls on the back of the hand
            d = smin(d, rbox(q, (0, yy, .0300), (.0560, h, .0195), .0165), .0025)
        for i, x in enumerate((-.0400, -.0135, .0130, .0390)):                                             # fingers, two padded joints each
            r, k = (.0165, .0175, .0175, .0165)[i], (-.004, .002, .003, 0)[i]
            a = [(x, .100, .0150), (x, .137 + k, -.012), (x, .126 + k, -.052), (x * .97, .084, -.067)]
            fg = np.minimum(np.minimum(rcone(q, a[0], a[1], r * 1.14, r * 1.12), rcone(q, a[1], a[2], r * 1.10, r)), rcone(q, a[2], a[3], r * .96, r * .86))
            d = smin(d, fg, .0025)
        th = np.minimum(rcone(q, (.044, .026, -.004), (.067, .070, -.026), .0215, .0210), rcone(q, (.067, .070, -.026), (.038, .106, -.060), .0200, .0165))
        d = smin(d, th, .006)
        e = q * V(.90, 1, 1.06)                                                                            # a long flared cuff
        cuff = smax(rcone(e, (0, -.112, .004), (0, -.010, .002), .0760, .0560), plane(q, (0, -.112, 0), (0, -1, 0)), .008)
        cuff = smin(cuff, smax(rcone(e, (0, -.104, .012), (0, -.030, .012), .0740, .0590), -(q[:, 2] - .004), .012), .008)
        cuff = smax(cuff, -rcone(e, (0, -.190, .003), (0, -.030, 0), .0760, .0500), .005)
        d = smin(d, cuff, .008)
        return smax(d, -rcone(q, (-.2, GRIP[1], GRIP[2]), (.2, GRIP[1], GRIP[2]), .0145, .0145), .002)

    def fine(p):
        q = loc(p, b) * V(t, 1, 1)
        x, y, z = q.T
        back = sstep(.004, .020, z)
        h = np.zeros(len(p))
        for yy in (.0160, .0555):                                                                           # deep breaks between the rolls, bent to a V
            h -= .0042 * bump(y - yy - .16 * np.abs(x), .0030) * back
        h -= .0045 * bump(y + .0265, .0032) + .0036 * bump(y + .0660 - .10 * np.abs(x), .0028) * back          # the cuff's own breaks
        h += stitched(y + .1010, x) * sstep(-.05, -.09, y)
        for xx in (-.0268, 0, .0262):
            h -= .0030 * bump(x - xx, .0022) * sstep(.090, .100, y) * (z > -.03)
            h -= .0016 * bump(x - xx, .0020) * sstep(-.020, -.010, y) * sstep(.098, .090, y) * back
        h -= .0034 * bump(y - .1235 + .30 * np.clip(-z, 0, .05), .0026) * sstep(-.02, .0, z)                    # finger joints
        h -= .0030 * bump(z + .030, .0026) * (y > .10)
        h += stitched(np.abs(x) - .0470, y) * back * sstep(-.022, -.012, y)
        return solid(p) - h - grain(p, .0026, .00008)

    o = SK[b][0] + SK[b][1] @ V(0, .02, 0)
    v, f = mesh_sdf(solid, o - .185, o + .185, cell)
    v, f = biggest(v, f)
    y = loc(v, b)[:, 1]
    W = np.zeros((len(v), len(BONES)))
    k = np.clip((y + .106) / .118, 0, 1)                   # the cuff stays with the forearm and the sleeve in it; an even bend never folds
    W[:, BONES.index(b)] = k
    W[:, BONES.index("fore" + n)] = 1 - k

    def zone(p, nn):
        q, m = loc(p, b) * V(t, 1, 1), nn @ SK[b][1]
        x, y, zz = q.T
        z = np.full(len(p), Z["glove"])
        z[(y < -.0265) & (y > -.0660 + .10 * np.abs(x))] = Z["gloveAccent"]                                     # the wide band round the cuff
        inside = (zz < -.012) & (m[:, 2] < -.25) | ((zz < -.03) & (y < .10) & (m[:, 1] < .2))
        z[inside & (y > -.03)] = Z["palm"]
        z[(rcone(q * V(.90, 1, 1.06), (0, -.190, .003), (0, -.030, 0), .0772, .0512) < 0) & (y < -.02)] = Z["foam"]
        return z
    return dict(name="glove" + n, v=v, f=f, W=W, zone=zone, fine=fine)


# ---------------------------------------------------------------- shin pads in socks


def sock(n, cell=.0055, fat=1.0):
    def shape(p):
        t, s = loc(p, "thigh" + n), loc(p, "shin" + n)
        d = sunion([rcone(s, (0, .0, -.012), (0, .24, -.014), .071 * fat, .067 * fat), rcone(s, (0, .2, -.012), (0, .43, 0), .064 * fat, .051),
                    rcone(s, (0, .03, .034), (0, .36, .016), .062 * fat, .049 * fat),
                    ell(s, (0, -.010, .036), (.073 * fat, .088, .056 * fat)), ell(s, (0, .042, .048), (.060 * fat, .066, .044 * fat)),
                    rcone(t, (0, .24, 0), (0, .43, 0), .082 * fat, .075 * fat)], .034)
        d = smax(d, plane(s, (0, .418, 0), (0, 1, 0)), .008)
        return smax(d, plane(t, (0, .25, 0), (0, -1, 0)), .008), s, t

    seed = np.random.default_rng(8 if n == "L" else 9)
    K = [(seed.normal(size=3) * 9 * (1 + i * .55), seed.normal(size=3) * 12, seed.uniform(0, 6.3)) for i in range(7)]

    def creases(p):
        """Slack knit: soft pulls round the calf and behind the knee."""
        c = np.zeros(len(p))
        for i, (k, m, u) in enumerate(K):
            w = np.sin(p @ k * 2.2 + u + 1.6 * np.sin(p @ m))
            c += np.abs(w) ** 1.6 * np.sign(w) / (1 + i * .6)
        return c * .0017

    def solid(p):
        return shape(p)[0] - creases(p)

    def fine(p):
        d, s, t = shape(p)
        y, a = s[:, 1], np.arctan2(s[:, 0], s[:, 2] + .012)
        h = .00042 * np.sin(a * 62) * (np.abs(y - .062) > .013)                                              # ribs of the knit
        h += .0016 * sstep(.0145, .0125, np.abs(y - .062)) + .0004 * np.sin(y * 900 + 3 * np.sin(a * 5)) * (np.abs(y - .062) < .013)       # clear tape under the knee
        for y0 in (.165, .185, .245, .265):                                                                   # the stripes are knitted in: a tiny step
            h -= .0005 * bump(y - y0, .0016)
        return d - creases(p) - h

    o = SK["shin" + n][0]
    v, f = mesh_sdf(solid, o - V(.18, .46, .30), o + V(.18, .26, .24), cell)
    v, f = biggest(v, f)
    W = chain_weights(v, ["thigh" + n, "shin" + n, "foot" + n], [.055, .02])

    def zone(p, nn):
        y = loc(p, "shin" + n)[:, 1]
        z = np.full(len(p), Z["sock"])
        z[(y > .160) & (y < .270)] = Z["sockA"]
        z[(y > .180) & (y < .250)] = Z["sockB"]
        z[np.abs(y - .062) < .0130] = Z["tape"]
        return z
    return dict(name="sock" + n, v=v, f=f, W=W, zone=zone, fine=fine)


# ---------------------------------------------------------------- skates

LACE = [(.1560, -.0100), (.0620, .0760), (.0580, .1420)]                                                       # z and y of the lacing, toe to top


def skate(n, goalie=False, cell=.0036):
    b = "foot" + n

    def boot(p):
        q = loc(p, b)
        x, y, z = q.T
        d = sunion([ell(q, (0, -.0470, .150), (.0440, .0330, .0590)),                                             # toe cap
                    rcone(q, (0, -.046, .140), (0, -.028, .050), .0330, .0465),
                    rcone(q, (0, -.024, .078), (0, .062, .026), .0450, .0540),
                    rcone(q, (0, -.022, -.004), (0, .104, .000), .0465, .0600),
                    rcone(q, (0, -.046, -.040), (0, .010, -.024), .0370, .0430)], .028)
        d = smin(d, rbox(q, (0, .108, -.058), (.027, .042, .0090), .009, rot("x", -4)), .018)                       # tendon guard
        d = smin(d, rbox(q, (0, .124, .064), (.046, .060, .0100), .009, rot("x", 12)), .010)                          # tongue, standing up in front
        d = smax(d, -rcone(q, (0, .06, .002), (0, .24, .006), .0475, .0580), .004)                                     # the opening
        return smax(d, -(y + .084), .006), q

    def laces(q):
        """How far a point is from the nearest lace, and how far along the lacing it lies."""
        x, y, z = q.T
        off, s = polyline(LACE, z, y)
        step = .0168
        i = np.floor(s / step)
        u = s / step - i                                                                                               # crossing over: one lace up to the left, one up to the right
        k = np.clip(x / .052 + .5, 0, 1)
        d1, d2 = np.abs(u - k), np.abs(u - 1 + k)
        d = np.minimum(np.minimum(d1, 1 - d1), np.minimum(d2, 1 - d2)) * step * .88
        return np.where((np.abs(x) < .0270) & (s > .003) & (s < .160), d, .02), s, off

    def solid(p):
        return boot(p)[0]

    def fine(p):
        d, q = boot(p)
        x, y, z = q.T
        ax = np.abs(x)
        lace, s, off = laces(q)
        on = sstep(.030, .018, off) * (z > .02)
        h = .0030 * sstep(.0052, .0022, lace) * on
        h -= .0024 * bump(ax - .0300, .0022) * on * (s < .155)                                                          # the two facings the laces pull together
        for k in range(9):                                                                                              # eyelets
            r = np.hypot(ax - .0365, s - .0100 - k * .0168)
            h += (.0012 * bump(r - .0036, .0014) - .0016 * sstep(.0024, .0014, r)) * on
        toe = z - .1560 - .32 * ax + .18 * np.clip(y + .02, -.05, .05)
        h -= .0022 * bump(toe, .0018) * (y < .02)
        h += stitched(toe + .0060, y * 1.0) * (y < .01) * (z > .08)
        side = y - .010 + .24 * z - .5 * np.clip(-z, 0, .1)                                                               # panels of the quarter
        h -= .0016 * bump(side, .0016) * (z < .09) + .0014 * bump(y - .070 - .35 * z, .0016) * (z < .05)
        h -= .0020 * bump(y + .0700, .0020)
        return d - h - grain(p, .0020, .00005) * (toe < 0)

    o = SK[b][0]
    v, f = mesh_sdf(solid, o - V(.13, .10, .15), o + V(.13, .22, .27), cell)
    v, f = biggest(v, f)

    def zone(p, nn):
        d, q = boot(p)
        x, y, z = q.T
        ax = np.abs(x)
        m = nn @ SK[b][1]
        lace, s, off = laces(q)
        k = np.full(len(p), Z["boot"])
        k[(y < -.0705)] = Z["bootAccent"]
        front = (off < .022) & (z > .02) & (m[:, 2] + .6 * m[:, 1] > .1)
        k[front & (lace < .0040)] = Z["lace"]
        for i in range(9):
            r = np.hypot(ax - .0365, s - .0100 - i * .0168)
            k[front & (r < .0044) & (r > .0020)] = Z["steel"]
        k[rcone(q, (0, .06, .002), (0, .24, .006), .0487, .0592) < 0] = Z["foam"]
        return k
    parts = [dict(name="boot" + n, v=v, f=f, W=only(len(v), b), zone=zone, fine=fine)]

    if goalie:
        hold = [(-.085, -.082), (.170, -.082), (.196, -.100), (.186, -.118), (-.100, -.118), (-.104, -.098)]
        steel_top = -.116
    else:                                                                                                                  # two towers joined by a bar
        hold = [(-.092, -.076), (-.010, -.076), (-.022, -.100), (-.004, -.117), (.050, -.117), (.078, -.100), (.070, -.076),
                (.186, -.076), (.200, -.092), (.206, -.116), (.198, -.141), (-.112, -.141), (-.120, -.120), (-.110, -.096)]
        steel_top = -.138
    hv, hf = slab(np.array(hold), .021 if not goalie else .030, .0045)
    parts.append(dict(name="holder" + n, v=wld(hv, b), f=hf, W=only(len(hv), b), zone=lambda p, nn: np.full(len(p), Z["holder"])))
    bot = -LEN["ankle"]
    zs = np.linspace(-.130, .214, 24)
    curve = bot + .0025 * ((zs - .04) / .15) ** 2 + np.where(zs > .178, (zs - .178) ** 2 * 22, 0) + np.where(zs < -.106, (zs + .106) ** 2 * 20, 0)
    sv, sf = slab(np.array([(z, y) for z, y in zip(zs, curve)] + [(.204, steel_top), (-.120, steel_top)]), .0044, .0008)
    parts.append(dict(name="steel" + n, v=wld(sv, b), f=sf, W=only(len(sv), b), zone=lambda p, nn: np.full(len(p), Z["steel"])))
    return parts
