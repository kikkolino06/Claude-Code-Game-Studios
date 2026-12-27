# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Hockey equipment as signed-distance shapes in bone frames, original designs.

Each builder returns a high-detail part: dict(name, v, f, W, zone). zone(points, normals) names
the colour area of any surface point, so colour edges stay sharp in the baked texture.
"""
import numpy as np
from shapes import *

# Colour areas. The game paints them per team.
Z = {n: i for i, n in enumerate([
    "none", "pants", "pantsStripe", "shell", "shellTrim", "glove", "gloveAccent", "palm", "sock", "sockA", "sockB",
    "boot", "bootAccent", "holder", "steel", "strap", "pad", "padA", "padB", "cage", "foam", "trouser", "tape", "lace"])}
S2 = {"L": 1.0, "R": -1.0}
OUT = {"L": -1.0, "R": 1.0}  # the outside of a leg along its bone's x (leg bones point down, so x points right)


# ---------------------------------------------------------------- body under the jersey


def torso_pads(p, bulk=1.0, slim=False):
    c, s, h = loc(p, "chest"), loc(p, "spine"), loc(p, "hips")
    b = bulk
    if slim:  # an official: no shoulder pads
        d = [ell(c, (0, .07, .01), (.178, .21, .118)), ell(s, (0, .05, .01), (.160, .20, .120)),
             ell(h, (0, .02, 0), (.172, .15, .135))]
        for q in (1, -1):
            d.append(ell(c, (q * .178, .160, 0), (.068, .066, .072)))
            d.append(rcone(c, (0, .205, -.01), (q * .15, .172, 0), .060, .062))
        return sunion(d, .07)
    d = [ell(c, (0, .045, .012), (.200 * b, .205, .138 * b)), ell(s, (0, .05, .015), (.186 * b, .21, .142 * b)),
         ell(h, (0, .02, 0), (.206, .17, .168)), rbox(c, (0, .055, -.066), (.155 * b, .145, .055), .05)]
    for q in (1, -1):
        d.append(ell(c, (q * .206 * b, .142, 0), (.100, .074, .106 * b)))
        d.append(rcone(c, (0, .182, -.022), (q * .17, .150, 0), .056, .070))
    return sunion(d, .055)


def arm_pads(p, n, bulk=1.0, slim=False):
    a, f = loc(p, "arm" + n), loc(p, "fore" + n)
    if slim:
        return sunion([rcone(a, (0, 0, 0), (0, .30, 0), .060, .048), rcone(f, (0, 0, 0), (0, .27, 0), .048, .033)], .03)
    k = bulk
    return sunion([rcone(a, (0, .0, 0), (0, .29, 0), .086 * k, .070 * k), ell(a, (0, .10, .008), (.080 * k, .11, .088 * k)),
                   ell(f, (0, -.004, -.018), (.074 * k, .082, .074 * k)),
                   rcone(f, (0, .02, 0), (0, .27, 0), .068 * k, .054 * k)], .035)


def pants_solid(p, wide=1.0):
    h = loc(p, "hips")
    d = [ell(h, (0, .005, 0), (.216 * wide, .20, .186)), rbox(h, (0, -.03, -.03), (.175 * wide, .12, .145), .09)]
    for n in "LR":
        t, q = loc(p, "thigh" + n), OUT[n]
        leg = sunion([rcone(t, (q * .008, .02, 0), (q * .004, .36, 0), .134 * wide, .122 * wide),
                      ell(t, (q * .012, .19, .036), (.108 * wide, .19, .104)),
                      ell(t, (q * .055 * wide, .13, -.01), (.085, .17, .105))], .05)
        d.append(leg)
    return sunion(d, .045)


# ---------------------------------------------------------------- jersey (start shape for the cloth)


def jersey_start(bulk=1.0, slim=False, cell=.0120, loose=.022):
    def fn(p):
        h = loc(p, "hips")
        base = torso_pads(p, bulk, slim)
        # below the chest the shirt hangs as one loose tube to the hem
        k = V(.86, 1, 1)
        top, low = loc(wld(V(0, .02, .0), "chest")[None], "hips")[0], V(0, -.27, .004)
        r = (bulk if not slim else .97)
        base = smin(base, rcone(h * k, top * k, low, .156 * r, .180 * r), .10)
        for n in "LR":
            a, f = loc(p, "arm" + n), loc(p, "fore" + n)
            arm = arm_pads(p, n, bulk, slim)
            tube = rcone(f, (0, .05, -.004), (0, .32, 0), .068 * (bulk if not slim else .82), .052 * (bulk if not slim else .72))
            base = smin(base, smin(arm, tube, .03), .055)
        return base - (loose if not slim else .018)

    v, f = mesh_sdf(fn, (-.62, .55, -.55), (.62, 1.80, .75), cell)
    keep = np.ones(len(v), bool)
    h = loc(v, "hips")
    keep &= h[:, 1] > -.205 + .018 * np.cos(np.arctan2(h[:, 0], h[:, 2]) * 2)
    nk = loc(v, "neck")
    keep &= ~((nk[:, 1] > -.09) & (np.hypot(nk[:, 0], (nk[:, 2] - .012) * .92) < .078))
    for n in "LR":
        fo = loc(v, "fore" + n)
        near = np.hypot(fo[:, 0], fo[:, 2]) < .16
        keep &= ~(near & (fo[:, 1] > .268))
    return _keep(v, f, keep)


def _keep(v, f, keep):
    f = f[keep[f].all(axis=1)]
    used = np.unique(f)
    m = -np.ones(len(v), int)
    m[used] = np.arange(len(used))
    return v[used], m[f]


def biggest(v, f):
    """Only the largest connected piece."""
    from scipy.sparse.csgraph import connected_components
    _, lab = connected_components(adjacency(len(v), f), directed=False)
    return _keep(v, f, lab == np.bincount(lab).argmax())


def jersey_weights(v, f=None):
    """Torso along the spine, arms along each sleeve, blended over the shoulder."""
    T = chain_weights(v, ["hips", "spine", "chest"], [.10, .10])
    c = loc(v, "chest")
    out = T.copy()
    for n in "LR":
        q = S2[n]
        A = chain_weights(v, ["arm" + n, "fore" + n], [.055])
        a = loc(v, "arm" + n)
        # how far out along the shoulder line, past the arm hole
        along = c[:, 0] * q
        below = np.clip((.165 - c[:, 1]) / .20, 0, 1)
        t = sstep(.120 + .060 * below, .245 + .035 * below, along + .35 * np.clip(a[:, 1] - .05, 0, .3) * (along > .12))
        t = np.where(along < .06, 0, t)
        cl = BONES.index("clav" + n)
        W = A * 1.0
        out = out * (1 - t[:, None]) + W * t[:, None]
        # the shoulder cap follows the collarbone
        k = np.exp(-((along - .15) / .07) ** 2) * sstep(.05, .16, c[:, 1]) * (along > 0) * .55
        out *= (1 - k[:, None])
        out[:, cl] += k
    if f is not None:
        out = smooth(out, f, 6, .5)
    return out / out.sum(axis=1, keepdims=True)


# ---------------------------------------------------------------- pants


def pants(wide=1.0, cell=.007, long=.350):
    def fn(p):
        d = pants_solid(p, wide)
        for n in "LR":
            t = loc(p, "thigh" + n)
            near = np.hypot(t[:, 0], t[:, 2]) - .24
            q = OUT[n]
            cut = np.maximum(plane(t, (0, long, 0), (0, 1, 0)), near)      # the leg opening
            hollow = rcone(t, (q * .004, .20, 0), (q * .004, .60, 0), .100 * wide, .108 * wide)
            d = np.where(near < 0, smax(d, plane(t, (0, long, .0), (0, 1, .06)), .012), d)
            d = smax(d, -hollow, .010)
            # quilted panel lines on the thigh guard
            g = np.minimum(np.abs(t[:, 1] - .14 - .25 * np.abs(t[:, 0])), np.abs(t[:, 1] - .255 - .15 * np.abs(t[:, 0])))
            d = d + .0045 * np.exp(-(g / .0045) ** 2) * (t[:, 2] > .02)
            seam = np.abs(np.arctan2(t[:, 0] * q, t[:, 2]) - 1.15) * .13
            d = d + .003 * np.exp(-(seam / .004) ** 2) * (t[:, 1] > .02)
        h = loc(p, "hips")
        return smax(d, plane(h, (0, .11, 0), (0, 1, 0)), .01)

    v, f = mesh_sdf(fn, (-.42, .35, -.42), (.42, 1.15, .42), cell)
    v, f = biggest(v, f)
    v = smooth(v, f, 3, .4)
    rng = np.random.default_rng(3)
    v = v + vnormals(v, f) * folds(v, rng, .0035, 5.5)[:, None]
    h = loc(v, "hips")
    W = np.zeros((len(v), len(BONES)))
    side = sstep(-.05, .05, h[:, 0])
    down = sstep(.03, .16, -(h[:, 1]) + .02)
    W[:, BONES.index("hips")] = 1 - down
    W[:, BONES.index("thighL")] = down * side
    W[:, BONES.index("thighR")] = down * (1 - side)
    W = smooth(W, f, 10, .5)

    def zone(p, n):
        z = np.full(len(p), Z["pants"])
        for s in "LR":
            t, q = loc(p, "thigh" + s), OUT[s]
            mine = (loc(p, "hips")[:, 0] * S2[s]) > 0
            ang = np.arctan2(t[:, 0] * q, t[:, 2])
            band = np.abs(ang - 1.45) * np.hypot(t[:, 0], t[:, 2])
            z[mine & (band < .026) & (t[:, 1] < .36)] = Z["pantsStripe"]
        return z
    return dict(name="pants", v=v, f=f, W=W, zone=zone)


def folds(v, rng, amp, freq):
    """Soft random creases from a few stretched waves."""
    s = np.zeros(len(v))
    for i in range(7):
        k = rng.normal(size=3) * freq * (1 + i * .55)
        w = np.sin(v @ k * 2.2 + rng.uniform(0, 6.3) + 1.6 * np.sin(v @ rng.normal(size=3) * freq * 1.3))
        s += (np.abs(w) ** 1.6 * np.sign(w)) / (1 + i * .6)
    return s * amp


# ---------------------------------------------------------------- shin pads in socks


def sock(n, cell=.0055, slim=False):
    def fn(p):
        t, s = loc(p, "thigh" + n), loc(p, "shin" + n)
        d = sunion([rcone(s, (0, .0, -.012), (0, .24, -.016), .070, .062), rcone(s, (0, .2, -.012), (0, .43, 0), .060, .046),
                    rcone(s, (0, .03, .030), (0, .35, .014), .058, .044),
                    ell(s, (0, -.012, .040), (.073, .088, .060)), ell(s, (0, .035, .052), (.060, .055, .044)),
                    rcone(t, (0, .24, 0), (0, .43, 0), .082, .072)], .032)
        for y in (.105, .335):                                    # bands of tape
            d = d + .0035 * np.exp(-((s[:, 1] - y) / .010) ** 2)
        d = smax(d, plane(s, (0, .418, 0), (0, 1, 0)), .008)
        return smax(d, plane(t, (0, .25, 0), (0, -1, 0)), .008)

    o = SK["shin" + n][0]
    v, f = mesh_sdf(fn, o - V(.16, .46, .30), o + V(.16, .26, .22), cell)
    v = smooth(v, f, 2, .4)
    v = v + vnormals(v, f) * folds(v, np.random.default_rng(8 if n == "L" else 9), .0022, 9)[:, None]
    W = chain_weights(v, ["thigh" + n, "shin" + n, "foot" + n], [.055, .02])

    def zone(p, nn):
        s = loc(p, "shin" + n)
        y = s[:, 1]
        z = np.full(len(p), Z["sock"])
        z[(y > .165) & (y < .265)] = Z["sockA"]
        z[(y > .182) & (y < .248)] = Z["sockB"]
        z[(np.abs(y - .105) < .011) | (np.abs(y - .335) < .011)] = Z["tape"]
        return z
    return dict(name="sock" + n, v=v, f=f, W=W, zone=zone)


# ---------------------------------------------------------------- skates


def _fan(poly, x, flip):
    """Ear-clipped cap of an outline at x."""
    import mathutils
    t = mathutils.geometry.tessellate_polygon([[mathutils.Vector((p[0], p[1], 0)) for p in poly]])
    v = np.column_stack([np.full(len(poly), x), poly[:, 1], poly[:, 0]])
    f = np.array(t, int)
    return v, f[:, ::-1] if flip else f


def slab(poly, thick, round_=.0012):
    """A flat (z, y) outline as a plate of a thickness along x."""
    poly = np.asarray(poly, float)
    if np.sum(poly[:, 0] * np.roll(poly[:, 1], -1) - np.roll(poly[:, 0], -1) * poly[:, 1]) < 0:
        poly = poly[::-1]
    n = len(poly)
    d = np.roll(poly, -1, 0) - np.roll(poly, 1, 0)
    nrm = np.column_stack([d[:, 1], -d[:, 0]]) / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
    small = poly - nrm * round_
    parts = []
    rings = [(small, -thick / 2), (poly, -thick / 2 + round_), (poly, thick / 2 - round_), (small, thick / 2)]
    v = np.concatenate([np.column_stack([np.full(n, x), q[:, 1], q[:, 0]]) for q, x in rings])
    f = []
    for r in range(3):
        for i in range(n):
            a, b = r * n + i, r * n + (i + 1) % n
            f += [(a, b, a + n), (b, b + n, a + n)]
    parts.append((v, np.array(f), {}))
    for x, fl in ((-thick / 2, True), (thick / 2, False)):
        cv, cf = _fan(small, x, fl)
        parts.append((cv, cf, {}))
    v, f, _ = merge(parts)
    c = v[f].mean(axis=1)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if np.einsum("ij,ij->i", c - v.mean(axis=0), fn).sum() < 0:
        f = f[:, ::-1]
    return v, f


def skate(n, goalie=False, cell=.0038):
    b = "foot" + n
    lift = .0 if not goalie else -.028

    def boot(p):
        q = loc(p, b)
        x, y, z = q[:, 0], q[:, 1], q[:, 2]
        w = 1.0
        d = sunion([ell(q, (0, -.044, .152), (.043, .040, .052)),
                    rcone(q, (0, -.040, .140), (0, -.028, .050), .037, .046),
                    rcone(q, (0, -.026, .075), (0, .055, .022), .044, .052),
                    rcone(q, (0, -.022, -.004), (0, .100, .000), .046, .059),
                    rcone(q, (0, -.046, -.040), (0, .010, -.024), .036, .042)], .030)
        d = smin(d, rbox(q, (0, .118, -.056), (.030, .052, .010), .009, rot("x", -10)), .014)    # tendon guard
        d = smin(d, rbox(q, (0, .118, .062), (.044, .056, .010), .009, rot("x", 14)), .012)      # tongue
        d = smax(d, -rcone(q, (0, .06, .002), (0, .24, .006), .046, .056), .004)                  # the opening
        d = smax(d, -(y + .084), .006)
        toe = np.exp(-((z - .140 - .30 * np.abs(x)) / .0035) ** 2) * (y < .02)
        d = d + .003 * toe
        d = d + .0022 * np.exp(-((y - .012 + .22 * z) / .0032) ** 2) * (z < .05)
        for i in range(6):                                                                        # laces
            zc, yc = .138 - i * .0165, -.004 + i * .0175
            d = np.minimum(d, rcone(q, (-.022, yc - .001, zc), (.022, yc + .004, zc + .002), .0032, .0032) + .0)
        return d

    o = SK[b][0]
    v, f = mesh_sdf(boot, o - V(.13, .10, .15), o + V(.13, .21, .27), cell)
    v = smooth(v, f, 2, .35)

    def zone(p, nn):
        q = loc(p, b)
        z = np.full(len(p), Z["boot"])
        z[(q[:, 2] > .140 + .30 * np.abs(q[:, 0])) & (q[:, 1] < .012)] = Z["bootAccent"]
        z[q[:, 1] < -.076] = Z["steel"] if goalie else Z["bootAccent"]
        lace = (np.abs(q[:, 0]) < .024) & (q[:, 2] > .03) & (q[:, 1] > -.014) & (q[:, 1] < .10)
        i = (q[:, 1] + .004) / .0175
        z[lace & (np.abs(i - np.round(i)) < .24) & (nn @ SK[b][1][:, 2] > .1)] = Z["lace"]
        return z
    parts = [dict(name="boot" + n, v=v, f=f, W=only(len(v), b), zone=zone)]

    # the holder: two towers joined by a bar, then the steel with a rocker curve
    if goalie:
        hold = [(-.085, -.082), (.170, -.082), (.196, -.100), (.186, -.118), (-.100, -.118), (-.104, -.098)]
        steel_top, steel_h = -.116, .022
    else:
        hold = [(-.090, -.078), (-.016, -.078), (-.024, -.102), (.002, -.120), (.056, -.120), (.080, -.102), (.074, -.078),
                (.182, -.078), (.192, -.092), (.196, -.116), (.190, -.140), (-.108, -.140), (-.114, -.120), (-.106, -.098)]
        steel_top, steel_h = -.137, .028
    hv, hf = slab(np.array(hold), .020 if not goalie else .030, .004)
    parts.append(dict(name="holder" + n, v=wld(hv, b), f=hf, W=only(len(hv), b), zone=lambda p, nn: np.full(len(p), Z["holder"])))
    bot = -LEN["ankle"]
    zs = np.linspace(-.126, .210, 24)
    curve = bot + .0025 * ((zs - .04) / .15) ** 2 + np.where(zs > .176, (zs - .176) ** 2 * 22, 0) + np.where(zs < -.104, (zs + .104) ** 2 * 20, 0)
    steel = [(z, y) for z, y in zip(zs, curve)] + [(.200, steel_top), (-.118, steel_top)]
    sv, sf = slab(np.array(steel), .0042, .0008)
    parts.append(dict(name="steel" + n, v=wld(sv, b), f=sf, W=only(len(sv), b), zone=lambda p, nn: np.full(len(p), Z["steel"])))
    return parts


# ---------------------------------------------------------------- gloves, closed round the stick


GRIP = V(0, .088, -.036)  # where the shaft passes through the hand, along the hand's x


def glove(n, cell=.0036):
    b, t = "hand" + n, (1.0 if n == "L" else -1.0)  # t: which way the thumb points along x

    def fn(p):
        q = loc(p, b)
        q = q * V(t, 1, 1)
        y = q[:, 1]
        d = rbox(q, (0, .045, -.004), (.045, .056, .026), .022)
        for yy, h in ((.004, .017), (.040, .017), (.075, .016)):                          # back-of-hand rolls
            d = smin(d, rbox(q, (0, yy, .026), (.050, h, .017), .0145), .004)
        for i, x in enumerate((-.0370, -.0125, .0120, .0360)):                             # fingers
            r, k = (.0150, .0160, .0160, .0150)[i], (-.004, .002, .003, 0)[i]
            a = [(x, .098, .014), (x, .134 + k, -.012), (x, .124 + k, -.052), (x * .97, .084, -.066)]
            fg = np.minimum(np.minimum(rcone(q, a[0], a[1], r * 1.13, r * 1.13), rcone(q, a[1], a[2], r * 1.08, r)), rcone(q, a[2], a[3], r, r * .92))
            d = smin(d, fg, .003)
        th = np.minimum(rcone(q, (.040, .030, -.008), (.062, .070, -.028), .019, .0185), rcone(q, (.062, .070, -.028), (.036, .104, -.060), .0180, .0155))
        d = smin(d, th, .008)
        e = q * V(1, 1, 1.12)                                                              # flared cuff
        cuff = rcone(e, (0, -.080, 0), (0, -.012, 0), .068, .050)
        cuff = smax(cuff, plane(q, (0, -.088, 0), (0, -1, 0)), .006)
        cuff = smax(cuff, -rcone(e, (0, -.16, 0), (0, -.03, 0), .066, .040), .004)
        d = smin(d, cuff, .010)
        d = d + .0030 * np.exp(-((y + .030) / .0040) ** 2) * (q[:, 2] > -.02)
        return smax(d, -rcone(q, (-.2, GRIP[1], GRIP[2]), (.2, GRIP[1], GRIP[2]), .0145, .0145), .002)

    o = SK[b][0] + SK[b][1] @ V(0, .02, 0)
    v, f = mesh_sdf(fn, o - .17, o + .17, cell)
    v, f = biggest(v, f)
    v = smooth(v, f, 2, .35)
    y = loc(v, b)[:, 1]
    W = np.zeros((len(v), len(BONES)))
    k = sstep(-.10, -.02, y)
    W[:, BONES.index(b)] = .35 + .65 * k
    W[:, BONES.index("fore" + n)] = .65 * (1 - k)

    def zone(p, nn):
        q, m = loc(p, b), nn @ SK[b][1]
        z = np.full(len(p), Z["glove"])
        z[(q[:, 1] < -.030)] = Z["gloveAccent"]
        z[(np.abs(q[:, 1] - .040) < .015) & (q[:, 2] > .012)] = Z["gloveAccent"]
        inside = (q[:, 2] < -.012) & (m[:, 2] < -.25) | ((q[:, 2] < -.03) & (q[:, 1] < .10) & (m[:, 1] < .2))
        z[inside & (q[:, 1] > -.03)] = Z["palm"]
        return z
    return dict(name="glove" + n, v=v, f=f, W=W, zone=zone)


# ---------------------------------------------------------------- helmet

HC = V(0, .060, .012)          # centre of the skull in the head frame
HR = V(.0835, .099, .1055)     # skull radii every face is fitted to under the shell


def helmet(cell=.0030):
    def fn(p):
        q = loc(p, "head")
        x, y, z = q.T
        out = ell(q, HC + V(0, .004, -.002), HR + V(.021, .024, .022))
        out = smin(out, ell(q, HC + V(0, -.016, -.050), V(.094, .088, .082)), .02)       # back of the skull
        ax, skin = np.abs(x), out
        # edge: high over the brow, down in front of and behind the ears
        a = np.arctan2(ax, z)                                                              # 0 front, pi back
        edge = np.interp(a, [0, .55, .95, 1.25, 1.55, 1.95, 2.35, np.pi], [.064, .060, .034, .000, -.004, .010, -.012, -.022])
        out = smax(out, edge - y, .006)
        out = smax(out, -ell(q, HC + V(0, -.004, 0), HR + V(.0125, .0125, .0125)), .002)  # hollow
        # sculpted lines: centre ridge, side channels, vents, the seam between the shells
        out = out - .0035 * np.exp(-(ax / .016) ** 2) * sstep(.04, .10, y)
        out = out + .0035 * np.exp(-((ax - .040 - .10 * np.clip(-z, 0, .1)) / .0045) ** 2) * sstep(.09, .115, y)
        out = out + .0030 * np.exp(-((z + .006 + .25 * (ax - .05)) / .0025) ** 2) * sstep(.03, .05, y)
        for cx, cy, cz, l in ((.024, .150, .070, .020), (.024, .164, .012, .020), (.024, .152, -.055, .022),
                              (.066, .118, .058, .015), (.070, .128, -.030, .018), (.058, .098, -.088, .014)):
            s = np.maximum(np.abs(z - cz) - l, 0) ** 2 + ((ax - cx) / .85) ** 2
            out = smax(out, -np.maximum(np.sqrt(np.maximum(s, 0)) - .0058, -(skin + .0068)), .002)
        return out

    o = SK["head"][0]
    v, f = mesh_sdf(fn, o + V(-.14, -.06, -.17), o + V(.14, .20, .17), cell)
    v, f = biggest(v, f)
    v = smooth(v, f, 2, .35)

    def zone(p, nn):
        q = loc(p, "head")
        z = np.full(len(p), Z["shell"])
        inner = ell(q, HC, HR + V(.0165, .0165, .0165)) < 0
        z[inner] = Z["foam"]
        return z
    return dict(name="helmet", v=v, f=f, W=only(len(v), "head"), zone=zone)


def visor(nu=26, nv=9):
    """A clear half shield from the brow to the tip of the nose, following the helmet's front."""
    v = []
    for j in range(nv + 1):
        for i in range(nu + 1):
            u = (i / nu * 2 - 1)
            a = u * 1.22
            top, bot = .083 - .020 * u * u, -.022 + .034 * abs(u) ** 2.2
            y = top + (bot - top) * j / nv
            r = 1 + .035 * (j / nv) - .02 * (j / nv) ** 2
            v.append([np.sin(a) * .1085 * r, y, .010 + np.cos(a) * .1330 * r])
    v = np.array(v)
    f = []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            f += [(a, a + nu + 1, a + 1), (a + 1, a + nu + 1, a + nu + 2)]
    return wld(v, "head"), np.array(f)


def strap():
    """Chin strap: a ribbon from each side of the helmet, a cup under the chin."""
    pts = np.array([[.091, .002, .010], [.083, -.034, .026], [.066, -.068, .050], [.038, -.092, .080], [0, -.099, .094]])
    pts = np.concatenate([pts, pts[-2::-1] * V(-1, 1, 1)])
    t = np.linspace(0, len(pts) - 1, 41)
    P = np.stack([np.interp(t, np.arange(len(pts)), pts[:, k]) for k in range(3)], 1)
    for _ in range(4):
        P[1:-1] = (P[:-2] + P[2:] + 2 * P[1:-1]) / 4
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    outw = P - V(0, -.02, .0)
    outw -= T * np.einsum("ij,ij->i", outw, T)[:, None]
    outw /= np.linalg.norm(outw, axis=1, keepdims=True)
    side = np.cross(T, outw)
    w = np.interp(np.abs(t - 4), [0, .8, 1.4, 4], [.0125, .0115, .0065, .0065])
    v, f = [], []
    for i in range(len(P)):
        for a, b in ((-1, 0), (-.8, 1), (.8, 1), (1, 0)):
            v.append(P[i] + side[i] * a * w[i] + outw[i] * b * .0028)
    for i in range(len(P) - 1):
        for k in range(3):
            a = i * 4 + k
            f += [(a, a + 4, a + 1), (a + 1, a + 4, a + 5)]
    v, f = np.array(v), np.array(f)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if np.einsum("ij,ij->i", fn, v[f].mean(1) - V(0, -.02, 0)).sum() < 0:
        f = f[:, ::-1]
    v = wld(v, "head")
    return dict(name="strap", v=v, f=f, W=only(len(v), "head"), zone=lambda p, n: np.full(len(p), Z["strap"]))


# ---------------------------------------------------------------- goalie equipment


def leg_pad(n, cell=.0055):
    """Goalie leg pad: rigid on the shin, its face to the front, a taller thigh rise, a boot break."""
    b, o_ = "shin" + n, OUT[n]

    def fn(p):
        q = loc(p, b)
        x, y, z = q[:, 0] * o_, q[:, 1], q[:, 2]                     # x > 0: the outside of the leg
        # the face bows: forward over the knee and again over the toe
        bow = .030 * np.exp(-((y + .02) / .10) ** 2) + np.where(y > .325, (y - .325) * 1.02, 0) + np.where(y < -.10, (y + .10) ** 2 * -1.1, 0)
        r = np.column_stack([x, y, z - bow])
        d = rbox(r, (.0, .135, .100), (.142, .395, .040), .032)
        edge = rcone(r, (.128, -.235, .126), (.128, .470, .122), .026, .024)     # outer roll
        d = smin(d, edge, .012)
        d = smin(d, rcone(r, (-.128, -.19, .118), (-.128, .30, .116), .018, .018), .014)
        for yy in (-.115, -.055, .005, .065):                                      # knee rolls
            d = d + .0065 * np.exp(-((y - yy) / .0052) ** 2) * (z > .06) * (x < .10)
        d = d + .0045 * np.exp(-((x - .098) / .0042) ** 2) * (z > .06)
        for yy, k in ((.215, .35), (.345, -.35)):                                  # stitched panels
            d = d + .0035 * np.exp(-((y - yy - k * x) / .0040) ** 2) * (z > .06) * (x < .10)
        back = np.minimum(rbox(q, (0, .17, .028), (.098, .20, .046), .035), rbox(q, (-.075 * o_, .0, .015), (.034, .075, .062), .028))
        d = smin(d, back, .020)
        d = smax(d, -rcone(q, (0, -.05, -.020), (0, .44, -.012), .078, .060), .010)  # room for the leg
        return d

    o = SK[b][0]
    f3 = SK[b][1]
    corners = np.array([wld(V(x, y, z), b) for x in (-.22, .22) for y in (-.32, .60) for z in (-.10, .36)])
    v, f = mesh_sdf(fn, corners.min(0), corners.max(0), cell)
    v, f = biggest(v, f)
    v = smooth(v, f, 2, .35)

    def zone(p, nn):
        q, m = loc(p, b), nn @ f3
        x, y = q[:, 0] * o_, q[:, 1]
        z = np.full(len(p), Z["pad"])
        z[(x > .098)] = Z["padA"]
        z[(np.abs(y - .28 - .35 * x) < .040) & (x < .098)] = Z["padA"]
        z[(np.abs(y - .28 - .35 * x) < .016) & (x < .098)] = Z["padB"]
        z[(y < -.175) & (x < .098)] = Z["padA"]
        z[(y > .455)] = Z["padA"]
        z[(m[:, 2] < -.2) | (q[:, 2] < .035)] = Z["foam"]
        return z
    return dict(name="pad" + n, v=v, f=f, W=only(len(v), b), zone=zone)


def blocker(n="R", cell=.0045):
    """Stick-hand glove behind a rectangular board on the back of the hand."""
    b = "hand" + n
    g = glove(n, cell)

    def fn(p):
        q = loc(p, b)
        x, y, z = q.T
        bow = np.where(y < -.03, (y + .03) ** 2 * 1.3, 0) + np.where(y > .11, (y - .11) ** 2 * -1.6, 0)
        d = rbox(np.column_stack([x, y, z - bow]), (0, .015, .066), (.102, .195, .017), .015)
        for yy in (-.085, .095):
            d = d + .0035 * np.exp(-((y - yy) / .004) ** 2) * (z > .06)
        side = rbox(q, (.080 * (1 if n == "R" else -1), .05, .030), (.014, .07, .036), .012)
        return smin(d, side, .01)

    o = SK[b][0]
    v, f = mesh_sdf(fn, o - .26, o + .26, cell)
    v = smooth(v, f, 2, .35)

    def zone(p, nn):
        q = loc(p, b)
        x, y = q[:, 0], q[:, 1]
        z = np.full(len(p), Z["pad"])
        z[np.abs(y - .005 - .55 * x) < .050] = Z["padA"]
        z[np.abs(y - .005 - .55 * x) < .020] = Z["padB"]
        z[(y > .165) | (y < -.145)] = Z["padA"]
        z[q[:, 2] < .046] = Z["foam"]
        return z
    return [g, dict(name="blocker", v=v, f=f, W=only(len(v), b), zone=zone)]


def catcher(n="L", cell=.0045):
    """Catching glove: an open bowl facing the palm side with a laced pocket and a cuff."""
    b, t = "hand" + n, (1.0 if n == "L" else -1.0)

    def fn(p):
        q = loc(p, b) * V(t, 1, 1)
        x, y, z = q.T
        body = ell(q, (.018, .105, -.004), (.150, .185, .082))
        bowl = ell(q, (.030, .118, -.070), (.128, .160, .100))
        d = smax(body, -bowl, .014)
        d = smax(d, -(z + .058) - .10 * np.abs(y - .1), .010)
        rim = np.abs(np.hypot((x - .018) / .150, (y - .105) / .185) - 1) * .16
        d = smin(d, np.maximum(np.hypot(rim, z + .040) - .0105, -(y + .06)), .010)
        cuff = rbox(np.column_stack([x, y, z - .010]), (.012, -.060, .018), (.090, .070, .021), .018)
        d = smin(d, cuff, .016)
        under = rbox(q, (.0, -.050, -.034), (.062, .060, .014), .012)
        d = smin(d, under, .02)
        for k in range(5):                                                       # finger breaks on the back
            d = d + .003 * np.exp(-((x + .055 - k * .030 - .15 * (y - .1)) / .0040) ** 2) * (z > .03) * (y > .05)
        lace = np.minimum(np.abs(((x + y) * 34) % 1 - .5), np.abs(((x - y) * 34) % 1 - .5))
        pocket = np.exp(-(((x - .085) / .05) ** 2 + ((y - .215) / .06) ** 2))
        return d + .004 * pocket * (lace > .3)

    o = SK[b][0] + SK[b][1] @ V(.02 * t, .08, 0)
    v, f = mesh_sdf(fn, o - .27, o + .27, cell)
    v, f = biggest(v, f)
    v = smooth(v, f, 2, .35)

    def zone(p, nn):
        q = loc(p, b) * V(t, 1, 1)
        x, y, zz = q.T
        z = np.full(len(p), Z["pad"])
        z[(y < -.005)] = Z["padA"]
        z[(np.abs(y + .035) < .014)] = Z["padB"]
        rim = np.hypot((x - .018) / .150, (y - .105) / .185)
        z[(rim > .92) & (y > .0)] = Z["padA"]
        z[(((x - .085) / .055) ** 2 + ((y - .215) / .065) ** 2 < 1)] = Z["palm"]
        z[(ell(q, (.030, .118, -.070), (.128, .160, .100)) < .006) & (rim < .90)] = Z["palm"]
        return z
    return dict(name="catcher", v=v, f=f, W=only(len(v), b), zone=zone)


def mask(cell=.0032):
    """Goalie mask: a full shell with a face opening, a wire cage and a throat guard."""
    def fn(p):
        q = loc(p, "head")
        x, y, z = q.T
        ax = np.abs(x)
        top = ell(q, HC + V(0, .006, .004), HR + V(.026, .028, .030))
        jaw = ell(q, V(0, -.050, .052), V(.092, .092, .098))
        out = smin(top, jaw, .045)
        inner = smin(ell(q, HC + V(0, .002, .002), HR + V(.016, .017, .017)), ell(q, V(0, -.050, .050), V(.080, .088, .085)), .045)
        d = smax(out, -inner, .002)
        d = smax(d, -(y + .118 - .30 * np.clip(-z, 0, .2)), .004)                        # open below
        d = smax(d, -(z + .010 + np.where(y > .050, -9, 0)) - 0 * x, .004) if False else d
        a = np.arctan2(ax, z)                                                              # behind the ears: open
        d = smax(d, np.where(y < .045, a - 1.72, a - 9), .004)
        eye = np.hypot(np.maximum(ax - .030, 0) / 1.0, np.maximum(np.abs(y + .012) - .030, 0)) - .042
        d = smax(d, -np.where(z > .04, eye, 1), .004)                                      # face opening
        d = d - .0032 * np.exp(-((eye - .010) / .0065) ** 2) * (z > .03)                   # rolled edge
        for zz in (.03, -.03):
            s = np.maximum(np.abs(z - zz) - .012, 0) ** 2 + (ax - .034) ** 2
            d = smax(d, -np.maximum(np.sqrt(s) - .006, -(out + .0070)), .002)
        d = d - .0028 * np.exp(-(ax / .010) ** 2) * sstep(.09, .13, y)
        return d

    o = SK["head"][0]
    v, f = mesh_sdf(fn, o + V(-.15, -.16, -.17), o + V(.15, .21, .20), cell)
    v, f = biggest(v, f)
    v = smooth(v, f, 2, .35)

    def zone(p, nn):
        q = loc(p, "head")
        x, y, zz = q.T
        ax = np.abs(x)
        z = np.full(len(p), Z["shell"])
        ang = np.arctan2(ax, zz)
        z[np.abs(y - .055 + .16 * (ang - 1.0)) < .020] = Z["shellTrim"]
        z[(y < -.050) & (ang > .45)] = Z["shellTrim"]
        z[(ax < .014) & (y > .09)] = Z["shellTrim"]
        inner = smin(ell(q, HC + V(0, .002, .002), HR + V(.0185, .0195, .0195)), ell(q, V(0, -.050, .050), V(.0825, .0905, .0875)), .045) < 0
        z[inner] = Z["foam"]
        return z
    parts = [dict(name="mask", v=v, f=f, W=only(len(v), "head"), zone=zone)]

    # the cage: bent wires over the opening
    def surf(a, y):
        k = 1 - .10 * max(0, -y - .02) / .05
        return V(np.sin(a) * .098 * k, y, .034 + np.cos(a) * .113 * k)
    wires = []
    for y in (.052, .022, -.010, -.034, -.058, -.080):
        w = .66 if y > -.04 else .56
        wires.append([surf(a, y - .006 * np.cos(a * 2.2)) for a in np.linspace(-w, w, 13)])
    for a0 in (-.42, -.16, .16, .42):
        wires.append([surf(a0 * (1 + .10 * np.cos(t * 1.4)), y) for t, y in zip(np.linspace(-1, 1, 11), np.linspace(.062, -.088, 11))])
    vs, fs = [], []
    for w in wires:
        tv, tf = tube(np.array(w), .0024, 6)
        vs.append(tv); fs.append(tf)
    cv, cf, _ = merge([(a, b, {}) for a, b in zip(vs, fs)])
    parts.append(dict(name="cage", v=wld(cv, "head"), f=cf, W=only(len(cv), "head"), zone=lambda p, n: np.full(len(p), Z["cage"])))
    return parts


def tube(P, r, k=6):
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    ref = V(0, 1, 0) if abs(T[0, 1]) < .9 else V(1, 0, 0)
    v, f = [], []
    for i, (p, t) in enumerate(zip(P, T)):
        a = unit(np.cross(t, ref)); b = np.cross(t, a)
        for j in range(k):
            w = 2 * np.pi * j / k
            v.append(p + r * (np.cos(w) * a + np.sin(w) * b))
    for i in range(len(P) - 1):
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k
            f += [(a, b, a + k), (b, b + k, a + k)]
    v, f = np.array(v), np.array(f)
    c, fn = v[f].mean(1), np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    near = P[np.argmin(np.linalg.norm(c[:, None] - P[None], axis=2), axis=1)]
    if np.einsum("ij,ij->i", c - near, fn).sum() < 0:
        f = f[:, ::-1]
    return v, f


# ---------------------------------------------------------------- officials


def trousers(cell=.007):
    def fn(p):
        h = loc(p, "hips")
        d = [ell(h, (0, .0, -.005), (.168, .17, .136))]
        for n in "LR":
            t, s = loc(p, "thigh" + n), loc(p, "shin" + n)
            d.append(sunion([rcone(t, (0, .02, 0), (0, .44, .004), .098, .074), rcone(s, (0, 0, .004), (0, .36, 0), .074, .070)], .03))
        d = sunion(d, .035)
        for n in "LR":
            s = loc(p, "shin" + n)
            near = np.hypot(s[:, 0], s[:, 2]) < .13
            d = np.where(near, smax(d, plane(s, (0, .375, 0), (0, 1, 0)), .006), d)
        return smax(d, plane(h, (0, .11, 0), (0, 1, 0)), .01)
    v, f = mesh_sdf(fn, (-.34, .12, -.45), (.34, 1.12, .42), cell)
    v = smooth(v, f, 3, .4)
    v = v + vnormals(v, f) * folds(v, np.random.default_rng(5), .0040, 6)[:, None]
    side = sstep(-.03, .03, loc(v, "hips")[:, 0])[:, None]
    A = chain_weights(v, ["thighL", "shinL"], [.07])
    B = chain_weights(v, ["thighR", "shinR"], [.07])
    W = A * side + B * (1 - side)
    down = sstep(.02, .15, -loc(v, "hips")[:, 1] + .02)[:, None]
    W = W * down
    W[:, 0] += (1 - down)[:, 0]
    W = smooth(W, f, 8, .5)
    return dict(name="trousers", v=v, f=f, W=W, zone=lambda p, n: np.full(len(p), Z["trouser"]))


def hand(n, cell=.0032):
    """A bare hand, half closed: officials."""
    b, t = "hand" + n, (1.0 if n == "L" else -1.0)

    def fn(p):
        q = loc(p, b) * V(t, 1, 1)
        d = smin(rbox(q, (.002, .044, .0), (.040, .046, .0145), .013), rcone(q, (0, -.05, 0), (0, .01, 0), .027, .028), .02)
        for i, x in enumerate((-.0300, -.0100, .0100, .0295)):
            r, k = (.0078, .0086, .0088, .0084)[i], (-.010, .002, .004, -.002)[i]
            a = [(x, .086, .002), (x, .122 + k, -.010), (x, .138 + k, -.036), (x, .126 + k, -.058)]
            d = smin(d, np.minimum(np.minimum(rcone(q, a[0], a[1], r * 1.1, r), rcone(q, a[1], a[2], r, r * .95)), rcone(q, a[2], a[3], r * .95, r * .85)), .006)
        th = np.minimum(rcone(q, (.030, .018, -.004), (.054, .056, -.020), .0135, .0105), rcone(q, (.054, .056, -.020), (.050, .088, -.034), .0102, .0085))
        return smin(d, th, .012)

    o = SK[b][0] + SK[b][1] @ V(0, .04, 0)
    v, f = mesh_sdf(fn, o - .14, o + .14, cell)
    v, f = biggest(v, f)
    v = smooth(v, f, 2, .35)
    return dict(name="hand" + n, v=v, f=f, W=only(len(v), b), zone=lambda p, nn: np.full(len(p), Z["none"]))
