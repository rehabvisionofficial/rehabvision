# =============================================================================
# build-figure.py — models and rigs the RehabVision mannequin in Blender and exports a GLB.
#   blender --background --factory-startup --python build-figure.py -- <out.glb> [<out.blend>]
#
# Original geometry. Every part is an outline table (width and depth by height, measured on the
# team's own reference sheet), lofted to a closed form, cut at the joints with rounded edges,
# meshed with OpenVDB, thinned, and given exact surface normals.
#
# Units while modelling: the figure is 368 high (as in src/body/rig.js); the GLB is in metres.
# Axes: x = the figure's left, y = up, z = forward. A limb is modelled hanging down from its
# joint: x outwards, z towards the side the joint bends to.
# =============================================================================
import bpy, sys, numpy as np, openvdb as vdb
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index('--') + 1:]
METRE = 1.8 / 368
# Joint positions. KEEP EQUAL to LEN in src/body/rig.js (body.test.js checks the exported file)
LEN = dict(upper=53.5, fore=55.5, thigh=77, shin=82, hipX=19, shoulderX=46, shoulderY=105.5, sole=26, low=33, mid=46, high=60, neck=121, head=131)
HIP = 185.0  # height of the hip joints in the outline tables

# ---------- small tools ----------
def spline(xs, ys):  # natural cubic spline, straight on beyond the ends
    xs, ys = np.array(xs, float), np.array(ys, float); o = np.argsort(xs); xs, ys = xs[o], ys[o]
    n, h = len(xs), np.diff(xs); A = np.eye(n); r = np.zeros(n)
    for i in range(1, n - 1):
        A[i, i - 1], A[i, i], A[i, i + 1] = h[i - 1], 2 * (h[i - 1] + h[i]), h[i]
        r[i] = 6 * ((ys[i + 1] - ys[i]) / h[i] - (ys[i] - ys[i - 1]) / h[i - 1])
    m = np.linalg.solve(A, r)
    def f(x):
        x = np.asarray(x, float); i = np.clip(np.searchsorted(xs, x) - 1, 0, n - 2); d, H = x - xs[i], h[i]; e = H - d
        y = m[i] * e**3 / (6 * H) + m[i + 1] * d**3 / (6 * H) + (ys[i] / H - m[i] * H / 6) * e + (ys[i + 1] / H - m[i + 1] * H / 6) * d
        s0 = (ys[1] - ys[0]) / h[0] - h[0] * m[1] / 6; s1 = (ys[-1] - ys[-2]) / h[-1] + h[-1] * m[-2] / 6
        return np.where(x < xs[0], ys[0] + (x - xs[0]) * s0, np.where(x > xs[-1], ys[-1] + (x - xs[-1]) * s1, y))
    return f
def smin(a, b, k): h = np.maximum(0, k - np.abs(a - b)) / k; return np.minimum(a, b) - h * h * k / 4
def smax(a, b, k): return -smin(-a, -b, k)
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

class Box:  # the space one part is modelled in
    def __init__(s, lo, hi, h):
        s.lo, s.h = np.array(lo, float), h
        s.n = np.ceil((np.array(hi) - s.lo) / h).astype(int) + 1
        ax = [s.lo[i] + h * np.arange(s.n[i]) for i in range(3)]
        s.y1 = ax[1]; s.x, s.y, s.z = np.meshgrid(*ax, indexing='ij', sparse=True)
    def even(s, f):  # turns any field into (nearly) a distance
        g = np.gradient(f, s.h); return f / np.maximum(1e-6, np.sqrt(g[0]**2 + g[1]**2 + g[2]**2))
    def loft(s, rows, closed=(False, False), narrow=None):
        """rows: (y, left, right, back, front, squareness). Squares are interpolated, so round ends stay round."""
        R = np.array(rows, float); R = R[np.argsort(R[:, 0])]; y = s.y1; inside = np.clip(y, R[0, 0], R[-1, 0])
        val = lambda c, yy: spline(R[:, 0], c)(yy)
        cx, cz, n = val((R[:, 1] + R[:, 2]) / 2, inside), val((R[:, 3] + R[:, 4]) / 2, inside), val(R[:, 5], inside)
        reach = np.where(((y < R[0, 0]) & closed[0]) | ((y > R[-1, 0]) & closed[1]), y, inside); near = np.clip(y, R[0, 0] + .7 * closed[0], R[-1, 0] - .7 * closed[1])
        A, B = ((R[:, 2] - R[:, 1]) / 2)**2, ((R[:, 4] - R[:, 3]) / 2)**2; w = lambda v: v[None, :, None]
        a2, ratio = val(A, reach), np.sqrt(np.maximum(val(A, near), .01) / np.maximum(val(B, near), .01))
        dx = np.abs(s.x - w(cx)); dx = dx / narrow(s.z) if narrow else dx
        return s.even((dx**w(n) + (np.abs(s.z - w(cz)) * w(ratio))**w(n))**(2 / w(n)) - w(a2))
    def ball(s, c, r):
        px, py, pz = (s.x - c[0]), (s.y - c[1]), (s.z - c[2]); r = np.broadcast_to(r, 3)
        k = np.sqrt((px / r[0])**2 + (py / r[1])**2 + (pz / r[2])**2); g = np.sqrt((px / r[0]**2)**2 + (py / r[1]**2)**2 + (pz / r[2]**2)**2)
        return k * (k - 1) / np.maximum(g, 1e-6)
    def plane(s, a, b, c, d): l = np.sqrt(a * a + b * b + c * c); return (a * s.x + b * s.y + c * s.z - d) / l  # inside where a·x + … < d
    def barrel(s, c, r, half, soft, lines=(), depth=.5, round_=.012):  # hinge around the x axis, with fine grooves
        rad = r - round_ * (s.x - c[0])**2
        d = smax(np.sqrt((s.y - c[1])**2 + (s.z - c[2])**2) - rad, np.abs(s.x - c[0]) - half, soft)
        for l in lines: d = d + depth * np.exp(-((s.x - c[0] - l) / .5)**2)
        return d
    def rod(s, pts, flat=1.):  # smooth finger: points (x, y, z, radius) joined by round cones
        d = 1e9
        for p, q in zip(pts, pts[1:]):
            p, q = np.array(p, float), np.array(q, float); v = q[:3] - p[:3]; l2 = v @ v
            X, Y, Z = s.x - p[0], s.y - p[1], s.z - p[2]
            t = np.clip((X * v[0] + Y * v[1] + Z * v[2]) / l2, 0, 1); r = p[3] + (q[3] - p[3]) * t
            e = np.sqrt((X - t * v[0])**2 + (Y - t * v[1])**2 + ((Z - t * v[2]) * flat)**2) - r
            d = e if np.isscalar(d) else np.minimum(d, e)
        return d
    def sample(s, f, P):  # value of f at points
        q = (P - s.lo) / s.h; q = np.clip(q, 0, s.n - 1.001); i = q.astype(int); t = q - i; out = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): out = out + f[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c] * np.where(a, t[:, 0], 1 - t[:, 0]) * np.where(b, t[:, 1], 1 - t[:, 1]) * np.where(c, t[:, 2], 1 - t[:, 2])
        return out
    def slope(s, f, P):
        e = s.h; g = np.stack([s.sample(f, P + np.eye(3)[i] * e) - s.sample(f, P - np.eye(3)[i] * e) for i in range(3)], 1) / (2 * e)
        l = np.linalg.norm(g, axis=1, keepdims=True); return g / np.maximum(l, 1e-9), np.maximum(l[:, 0], 1e-3)

sym = lambda rows: [(y, -w, w, b, f, n) for y, w, b, f, n in rows]

# ---------- outlines ----------
HEAD = sym([(369, 0, .8, .8, 2), (367, 8.9, -9.1, 10.7, 2), (364.5, 12.6, -13.3, 15.1, 2.03), (361, 15.5, -16.9, 18.9, 2.06), (357.2, 17.3, -19.2, 21.2, 2.1), (353, 18.3, -20.8, 23, 2.14), (347, 18.75, -21.4, 24.1, 2.18), (341, 18.55, -21.1, 24.8, 2.2), (335, 17.8, -19.9, 24.9, 2.2),
            (329, 16.6, -17.3, 24.6, 2.2), (324.5, 15.1, -14.2, 23.9, 2.2), (320, 12.9, -9.6, 22.8, 2.15), (316.5, 10.2, -3.6, 21.2, 2.1), (313.7, 6.8, 3, 18.9, 2.05), (311.6, 0, 11.5, 11.5, 2)])
CHEST = sym([(312.6, 0, -1.4, -1.4, 2), (311, 14.5, -10.6, 6, 2.1), (308.6, 24.5, -13, 8.4, 2.3), (305.6, 32.6, -15.2, 11.2, 2.5), (301.5, 36.1, -17.9, 14.8, 2.65), (296, 36.7, -20.5, 18.5, 2.75), (289, 36.4, -22.6, 21.6, 2.85), (281, 35.7, -23.8, 23.8, 2.9), (272.5, 34.9, -23.9, 24.9, 3),
             (265, 33.5, -23, 23.7, 2.85), (257.7, 31.8, -21.7, 22.3, 2.7), (250.5, 30.1, -20.5, 21.5, 2.65), (244, 28.6, -19.2, 20.9, 2.6), (238, 27.3, -18.2, 19.9, 2.6)])
WAIST = sym([(200, 26.1, -17, 18.7, 2.5), (218, 26.2, -17.1, 18.7, 2.5), (231, 26.2, -17, 18.8, 2.5), (245, 26.2, -17, 18.8, 2.5), (262, 26.1, -17, 18.8, 2.5)])
PELVIS = sym([(226, 26.6, -19.8, 20.1, 2.5), (218.4, 28.9, -21.4, 21, 2.5), (212, 31.3, -23.3, 21.5, 2.5), (205, 32.7, -25.2, 21.4, 2.5), (199, 32.5, -26, 20.7, 2.5), (193.4, 31, -25.8, 19.4, 2.45), (188, 28.4, -24.4, 17.2, 2.4), (183, 23.8, -21.4, 13.6, 2.3), (179, 16.5, -16.3, 8.6, 2.15), (176.4, 0, -4, -4, 2)])
def leg(rows, x0, lean):  # (height, inner, outer, back, front, squareness) in the standing figure -> around the joint line
    return [(y, i - x0, o - x0, b + lean(y), f + lean(y), n) for y, i, o, b, f, n in rows]
THIGH = leg([(203, 4.6, 35.8, -19.4, 18, 2.2), (186, 4.35, 36.7, -19.5, 18.6, 2.2), (177, 4.2, 37.3, -19.4, 18.8, 2.2), (168, 4.1, 37.25, -19.2, 18.8, 2.2), (157, 4.5, 36.5, -18.5, 18, 2.2), (146, 5.4, 35.3, -17.4, 16.6, 2.2), (135, 6.4, 33.8, -16.1, 14.7, 2.2), (124, 7.5, 32.3, -14.9, 12.5, 2.2), (114, 8.25, 31.1, -13.8, 10.5, 2.2), (104, 8.9, 29.9, -12.9, 8.7, 2.2)], LEN['hipX'], lambda y: 2.5 * (190 - y) / 82)
SHIN = leg([(110, 8.9, 30.4, -13.6, 9.2, 2.2), (104, 7.8, 31.6, -16.3, 9.2, 2.2), (98, 6.95, 32.5, -18.4, 9, 2.2), (91, 6.3, 32.85, -19.8, 8.5, 2.2), (84, 6.05, 32.7, -20.5, 7.6, 2.2), (75.5, 6.9, 31.7, -20, 6.4, 2.2), (65, 8.2, 29.95, -18.8, 4.8, 2.2), (54, 9.1, 28.3, -17.8, 3.5, 2.2), (43, 9.7, 27, -16.9, 2.4, 2.2), (33, 9.95, 26.2, -16.3, 1.6, 2.2), (26, 10, 26, -16.1, 1.4, 2.2)], LEN['hipX'], lambda y: 2.5 + 4.9 * (108 - y) / 82)
FOOT = [(31, -9.7, 10.1, -8.8, 9, 2.2), (26, -10.4, 11, -9.4, 9.8, 2.2), (22, -11.2, 11.9, -10.5, 14.5, 2.25), (18.3, -11.9, 12.5, -11.5, 22, 2.3), (14.7, -12.3, 13, -12.1, 33.4, 2.4), (11.2, -12.7, 13.4, -12.4, 42.4, 2.5), (7.6, -12.9, 13.6, -12.4, 45.8, 2.5), (4, -12.7, 13.4, -12.1, 46.1, 2.5), (0, -11.2, 11.9, -10.9, 44.5, 2.5), (-3, -10, 10.7, -9, 42, 2.5)]
arm = lambda rows, z=0: [(-t, -i, o, -d + z, d + z, n) for t, i, o, d, n in rows]
UPPER = arm([(-12.4, 0, 0, 0, 2), (-11.3, 5.7, 6.3, 5.9, 2), (-9, 9.7, 10.7, 9.7, 2.03), (-5.5, 11.9, 13.2, 12.1, 2.08), (-1.5, 12.7, 14.3, 13.2, 2.1), (3, 12.8, 14.4, 13.4, 2.1), (8, 12.6, 13.9, 13.1, 2.1), (13, 12, 12.9, 12.4, 2.1), (18, 11.35, 11.7, 11.6, 2.1), (24, 10.75, 10.6, 10.8, 2.1), (32, 10.3, 9.85, 10.1, 2.1), (40, 9.8, 9.2, 9.5, 2.1), (47, 9.2, 8.6, 8.95, 2.1), (55, 8.5, 8, 8.5, 2.1)])
FORE = arm([(-3, 8.1, 7.8, 8.1, 2.1), (3, 8.8, 8.4, 8.6, 2.1), (8.5, 9.5, 9, 9.1, 2.1), (14.5, 9.8, 9.25, 9.25, 2.1), (21, 9.55, 8.95, 9.05, 2.1), (29, 8.8, 8.15, 8.5, 2.1), (37, 7.85, 7.2, 7.8, 2.1), (45, 6.9, 6.4, 7.1, 2.1), (52, 6.25, 5.9, 6.5, 2.1), (60, 5.8, 5.6, 6.1, 2.1)])
PALM = [(-u, -i, o, -b, f, n) for u, i, o, b, f, n in [(-1, 5.4, 5.5, 5.3, 5.3, 2.1), (3, 6, 6.2, 5.1, 5.2, 2.15), (8, 7.6, 7.7, 4.6, 4.9, 2.3), (14, 9.2, 8.9, 4.3, 4.6, 2.4), (20, 9.8, 9.3, 3.7, 3.9, 2.5), (25, 9.5, 9, 2.9, 3, 2.5), (28, 9, 8.6, 2.3, 2.3, 2.5)]]

# ---------- parts: name -> (space, field, bone, triangles, hidden part) ----------
PARTS = {}
def part(name, box, field, bone, tris, joint=False): PARTS[name] = (box, field, bone, tris, joint); print('part', name, field.shape, flush=True)

b = Box((-22, 308, -25), (22, 372, 28), .5); part('Head', b, b.loft(HEAD, (True, True)), 'head', 2400)
b = Box((-16, 296, -14), (16, 332, 16), .5)
part('Neck', b, smax(b.loft(sym([(294, 13, -11.4, 11.6, 2.1), (305, 11.9, -10.3, 10.7, 2.1), (314, 11.5, -9.9, 10.3, 2.1), (324, 11.5, -9.8, 10.2, 2.1), (334, 11.7, -9.9, 10.4, 2.1)])), np.abs(b.y - 313.5) - 15, 3), 'neck', 700)
def waist(b): return smax(b.loft(WAIST), b.ball((0, 231.5, .9), (39, 29.5, 28.5)), 4)
b = Box((-30, 199, -21), (30, 264, 23), .5); part('Waist', b, waist(b), 'waist', 1500)

b = Box((-41, 236, -28), (41, 316, 29), .4)
d = b.loft(CHEST, (False, True))
d = smax(d, 244.2 + 1.4 * (1 - (b.x / 28)**2) - b.y, 2.2)                      # lower rim
d = smax(d, .5 - waist(b), 1.2)                                               # room for the waist
SMOOTH = np.where(b.y > 262, d, 0)
ring = np.sqrt((b.y - 290.5)**2 + b.z**2) - 13.7
d = np.where(np.abs(b.x) > 20, smax(d, -np.maximum(ring, -(d + 1)), 1.3), d)  # shallow round seats for the shoulders
part('Chest', b, d, 'chest', 9000)

b = Box((-36, 173, -30), (36, 226, 26), .4)
whole = b.loft(PELVIS, (True, False))
d = smax(whole, b.y - (216.9 + 4.3 * (b.x / 28)**2), 2.4)                      # upper rim
d = smax(d, .5 - waist(b), 1.2)
for s in (1, -1): d = smax(d, .673 * s * b.x - .74 * b.y + 127.4 + 2.4 * np.maximum(0, 1 - ((.74 * (s * b.x - 18.7) + .673 * (b.y - 190)) / 18.5)**2), 2.2)  # leg openings, slightly arched
part('Pelvis', b, d, 'pelvis', 4600)
d = np.maximum(whole + 1.7, b.y - 206)                                         # what shows between the pelvis and the thighs
d = smax(d, .569 * np.abs(b.x) - .822 * b.y + 141.7 - 2, 4)
for s in (1, -1): d = smin(d, b.ball((s * 17.5, HIP + 2, -.8), (12.8, 14, 17.2)), 3)
part('HipJoint', b, d, 'pelvis', 1800, True)
# From here on, around the joint: heights are measured from it
def limb(rows, y0): return [(y - y0, *r) for y, *r in rows]
b = Box((-20, -84, -24), (22, 20, 24), .42)
d = b.loft(limb(THIGH, HIP)); d = smax(d, -.569 * (b.x + 19) + .822 * (b.y + HIP) - 141.7, 6)
KNEE = (.7, -LEN['thigh'], .7); cut = -LEN['thigh'] + 4.8
d = smax(d, np.maximum(cut - b.y, cut - .42 * (b.z + 2.5) - b.y), 1.8); d = smax(d, .35 - b.barrel(KNEE, 10.8, 30, 2), 1.2)
part('Thigh', b, d, 'thigh', 2600)

b = Box((-13, -14, -14), (14, 14, 14), .28); part('KneeJoint', b, b.barrel((.7, 0, .7), 10.8, 10, 1.8, (-5.2, 5.2)), 'shin', 3000, True)
b = Box((-18, -84, -22), (18, 6, 18), .5)
d = b.loft(limb(SHIN, 108)); xx = (b.x - .7) / 12.5
d = smax(d, b.y - np.minimum(-1.2 - 2.1 * (1 - xx**2), -1.2 + .42 * (b.z + 2.5)), 2.2); d = smax(d, .35 - b.barrel((.7, 0, .7), 10.8, 30, 2), 1.2)
ANKLE = lambda b, y: b.ball((-.5, y, .1), (7.35, 14, 8.1))
d = smax(d, -79.2 - b.y, 1.4)
part('Shin', b, d, 'shin', 2300)
b = Box((-11, -11, -11), (11, 11, 11), .4); part('AnkleJoint', b, smax(ANKLE(b, .5), np.abs(b.y) - 9, 1), 'shin', 500, True)
b = Box((-17, -29, -16), (18, 6, 50), .5)
d = b.loft(limb(FOOT, 26), narrow=lambda z: .8 + .2 * step(-4, 27, z)); d = smax(d, -26 - b.y, 3.4); d = smax(d, b.y - .9, 1.8)
part('Foot', b, d, 'foot', 2000)

b = Box((-17, -56, -17), (18, 15, 17), .5)
E = 53.5
d = b.loft(UPPER, (False, True)); d = smax(d, np.maximum(-E + 2.1 - b.y, -E + 2.1 + .5 * (b.z - 2) - b.y), 1.5); d = smax(d, .35 - b.ball((-.2, -E, 0), (8.6, 8.4, 8.4)), 1)
part('UpperArm', b, d, 'upperArm', 2200)
b = Box((-11, -11, -11), (11, 11, 11), .35); part('ElbowJoint', b, b.barrel((-.2, 0, 0), 8.1, 7.9, 4.5, (-3.4, 3.4), .4, .03), 'forearm', 900, True)
b = Box((-13, -59, -13), (13, 4, 13), .5)
d = b.loft(FORE); d = smax(d, b.y + np.maximum(2.1, 2.1 + .5 * (b.z - 2)), 1.5); d = smax(d, .35 - b.ball((-.2, 0, 0), (8.6, 8.4, 8.4)), 1)
WRIST = lambda b, y: b.ball((0, y, 0), (5.25, 10, 5.25))
d = smax(d, -54.6 - b.y, 1.2)
part('Forearm', b, d, 'forearm', 1800)
b = Box((-8, -8, -8), (8, 8, 8), .35); part('WristJoint', b, smax(WRIST(b, 0), np.abs(b.y) - 6, 1), 'hand', 400, True)

b = Box((-14, -50, -9), (20, 2, 10), .25)
palm = smax(b.loft(PALM), -26.5 - b.y, 3)
palm = smin(palm, b.ball((5.4, -10.5, 2.3), (4.6, 8.5, 3.9)), 4)
fingers = 1e9
for x, tip, r, dx, base in ((6.95, 42.6, 2.12, .9, 22), (2.4, 46, 2.2, .3, 22.6), (-2.3, 43.8, 2.12, -.5, 22), (-6.75, 38.2, 1.9, -1.5, 20.5)):
    m = (base + tip) / 2; f = b.rod([(x, -base + 5, -.1, r * .9), (x, -base - 1, 0, r), (x + dx * .55, -m, .5, r * .97), (x + dx, -tip + r * .8, 1.5, r * .8)], 1.06)
    fingers = f if np.isscalar(fingers) else np.minimum(fingers, f)
d = smin(palm, fingers, 2.2)
thumb = b.rod([(5.6, -6.5, 2, 3.2), (9.8, -13.5, 3, 2.9), (12.9, -20.5, 3.9, 2.45), (14.7, -27.2, 4.6, 1.95)])
d = smin(d, thumb, 2.6); d = smax(d, b.y + 1.1, 1.3)
part('Hand', b, d, 'hand', 5600)

# ---------- rest position: arms out to the side, as on the reference sheet ----------
def frame(o, ax, ay, az): M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = ax, ay, az, o; return M
TORSO = frame((0, -HIP, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))
def places():  # part name -> [(suffix, matrix from the part's space to the figure, bone)]
    out = {n: [('', TORSO, PARTS[n][2])] for n in ('Head', 'Neck', 'Waist', 'Chest', 'Pelvis', 'HipJoint')}
    for side, s in (('L', 1), ('R', -1)):
        flat = lambda x: frame((s * x, LEN['shoulderY'], 0), (0, 1, 0), (-s, 0, 0), (0, 0, 1))  # outwards is up, along the arm is sideways
        low = lambda y, z=0: frame((s * LEN['hipX'], -y, z), (s, 0, 0), (0, 1, 0), (0, 0, 1))
        S = LEN['shoulderX']
        for n, m in (('UpperArm', flat(S)), ('ElbowJoint', flat(S + E)), ('Forearm', flat(S + E)), ('WristJoint', flat(S + E + 55.5)), ('Hand', flat(S + E + 55.5)), ('Thigh', low(0)), ('KneeJoint', low(LEN['thigh'])), ('Shin', low(LEN['thigh'])), ('AnkleJoint', low(LEN['thigh'] + 82)), ('Foot', low(LEN['thigh'] + 82))):
            out.setdefault(n, []).append(('.' + side, m, PARTS[n][2] + '.' + side))
    return out
PLACES = places(); ALL = [(n, suffix, M, np.linalg.inv(M), bone) for n, l in PLACES.items() for suffix, M, bone in l]
def crowd(P, N, skip):  # how closed-in a point is by the other parts: 1 = open
    out = np.ones(len(P))
    for reach, weight in ((1.4, .86), (2.8, .24)):
        Q = P + N * reach; near = np.full(len(P), reach, float)
        for n, suffix, M, I, _ in ALL:
            if {n, skip} == {'Chest', 'UpperArm'} or (skip, n) == ('HipJoint', 'Thigh'): continue  # these two part as soon as the arm moves
            box, f, *_ = PARTS[n]; q = Q @ I[:3, :3].T + I[:3, 3]; ok = np.all((q > box.lo) & (q < box.lo + (box.n - 1) * box.h), axis=1)
            if ok.any(): near[ok] = np.minimum(near[ok], box.sample(f, q[ok]))
        out *= 1 - weight * np.clip((reach - near) / reach, 0, 1)
    return out

# ---------- meshes ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
def mesh_of(name):
    box, f, bone, tris, joint = PARTS[name]
    g = vdb.FloatGrid(3.0); g.copyFromArray(np.clip(f / box.h, -3, 3).astype(np.float32)); pts, quads = g.convertToQuads(0.0)
    P = pts.astype(float) * box.h + box.lo
    me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], quads.tolist()); me.validate()
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
    mod = ob.modifiers.new('thin', 'DECIMATE'); mod.ratio = min(1, tris / (2 * len(quads))); bpy.ops.object.modifier_apply(modifier='thin')
    n = len(ob.data.vertices); P = np.empty(n * 3); ob.data.vertices.foreach_get('co', P); P = P.reshape(n, 3)
    for _ in range(3): N, l = box.slope(f, P); P -= N * np.clip(box.sample(f, P) / l, -.4, .4)[:, None]
    N, _ = box.slope(f, P); T = np.array([p.vertices[:] for p in ob.data.polygons]) if all(len(p.vertices) == 3 for p in ob.data.polygons) else None
    if T is None: ob.data.calc_loop_triangles(); T = np.array([t.vertices[:] for t in ob.data.loop_triangles])
    a, b_, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; turned = np.einsum('ij,ij->i', np.cross(b_ - a, c - a), N[T].sum(1)) < 0; T[turned] = T[turned][:, ::-1]
    # finer triangles where a seam casts its shadow, so the shading has no streaks
    M = PLACES[name][0][1]; R = M[:3, :3]
    def look(P, N):
        c = crowd(P @ R.T + M[:3, 3], N @ R.T, name)
        if name == 'Chest': c = c * (1 - .5 * step(.3, 1, -box.sample(SMOOTH, P)) * (1 - step(.8, 3, 13.7 - np.hypot(P[:, 1] - 290.5, P[:, 2]))))  # the rim of the shoulder seats
        if name == 'Waist': c = np.maximum(c, .84)  # its ends come into view when the back bends
        if name in ('KneeJoint', 'ElbowJoint'): c = np.maximum(c, .92) * (1 - .45 * np.exp(-((np.abs(P[:, 0] - (.7 if name == 'KneeJoint' else -.2)) - (5.2 if name == 'KneeJoint' else 3.4)) / .45)**2))  # hinge lines
        if name == 'Neck': c = np.maximum(c, .8)
        return c
    C = look(P, N)
    for _ in range(5):
        edges = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); p, q = P[edges[:, 0]], P[edges[:, 1]]
        long = np.linalg.norm(p - q, axis=1) > 1.2; mid = (p + q) / 2
        for _i in range(2): n, l = box.slope(f, mid); mid = mid - n * np.clip(box.sample(f, mid) / l, -.4, .4)[:, None]
        n, _l = box.slope(f, mid); cm = look(mid, n); off = np.maximum(np.abs(cm - (C[edges[:, 0]] + C[edges[:, 1]]) / 2), .35 * np.abs(C[edges[:, 0]] - C[edges[:, 1]])); cut = long & (off > .05)
        if not cut.any(): break
        num = {tuple(e): len(P) + i for i, e in enumerate(edges[cut].tolist())}
        P, N, C = np.concatenate([P, mid[cut]]), np.concatenate([N, n[cut]]), np.concatenate([C, cm[cut]]); new = []
        for a, b, c in T.tolist():
            m = [num.get((min(u, v), max(u, v))) for u, v in ((a, b), (b, c), (c, a))]; k = sum(x is not None for x in m)
            if k == 0: new.append((a, b, c)); continue
            if k == 3: new += [(a, m[0], m[2]), (m[0], b, m[1]), (m[2], m[1], c), (m[0], m[1], m[2])]; continue
            while m[0] is None or (k == 2 and m[1] is None): a, b, c, m = b, c, a, m[1:] + m[:1]
            new += [(a, m[0], c), (m[0], b, c)] if k == 1 else [(m[0], b, m[1]), (a, m[0], m[1]), (a, m[1], c)]
        T = np.array(new)
    bpy.data.objects.remove(ob); return P, N, T, C

BONES = {'pelvis': (None, (0, 0, 0)), 'waist': ('pelvis', (0, LEN['low'], 0)), 'waistTop': ('waist', (0, LEN['mid'], 0)), 'chest': ('waistTop', (0, LEN['high'], 0)), 'neck': ('chest', (0, LEN['neck'], 0)), 'head': ('neck', (0, LEN['head'], 0))}
S, W, H = LEN['shoulderX'], LEN['shoulderX'] + E + 55.5, LEN['shoulderY']
for side, s in (('L', 1), ('R', -1)):
    for n, up, at in (('upperArm', 'chest', (S, H, 0)), ('forearm', 'upperArm', (S + E, H, 0)), ('hand', 'forearm', (W, H, 0)), ('fingers', 'hand', (W + 23, H, 0)), ('fingertips', 'fingers', (W + 33.5, H, .6)), ('thumb', 'hand', (W + 8, H + 6.5, 2)),
                      ('thigh', 'pelvis', (19, 0, 0)), ('shin', 'thigh', (19, -LEN['thigh'], 0)), ('foot', 'shin', (19, -LEN['thigh'] - 82, 0))):
        BONES[f'{n}.{side}'] = (up if up in ('chest', 'pelvis') else f'{up}.{side}', (s * at[0], at[1], at[2]))
toB = lambda p: Vector((p[0] * METRE, -p[2] * METRE, p[1] * METRE))  # Blender: z up, facing -y
arm_data = bpy.data.armatures.new('Mannequin'); rig = bpy.data.objects.new('Mannequin', arm_data); scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
TAIL = {'hand': (14, 0, 0), 'fingers': (10, 0, 0), 'fingertips': (10, 0, 0), 'thumb': (12, 6, 2), 'foot': (0, -14, 30), 'head': (0, 40, 0)}
for n, (up, at) in BONES.items():
    e = arm_data.edit_bones.new(n); base, s = n.split('.')[0], -1 if n.endswith('R') else 1; e.head = toB(at)
    kids = [c for c, (u, _) in BONES.items() if u == n]; t = TAIL.get(base)
    e.tail = toB(np.array(at) + np.array(t) * (s, 1, 1)) if t else toB(BONES['neck' if n == 'chest' else 'waist' if n == 'pelvis' else kids[0]][1])
    if up: e.parent = arm_data.edit_bones[up]
bpy.ops.object.mode_set(mode='OBJECT')

mat = bpy.data.materials.new('Matte wood'); mat.use_nodes = True; p = mat.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (.70, .47, .265, 1); p.inputs['Roughness'].default_value = .78
P_, N_, T_, C_, V_, count = [], [], [], [], [], 0
for name, spots in PLACES.items():
    P, N, T, shade = mesh_of(name)
    if PARTS[name][4]: shade = np.maximum(shade, .5 if name in ('KneeJoint', 'ElbowJoint') else .92)
    for suffix, M, bone in spots:
        R = M[:3, :3]; wp, wn = P @ R.T + M[:3, 3], N @ R.T; t = T[:, ::-1] if np.linalg.det(R) < 0 else T
        w = {bone: np.ones(len(P))}
        if name == 'Hand':  # the fingers and the thumb bend softly
            u, side = -P[:, 1], suffix; d1 = PARTS['Hand'][0].sample(thumb, P)
            th = (1 - step(.3, 2.2, d1)) * step(8, 13.5, u) * step(6, 9.5, P[:, 0] + (u - 10) * .1); f1 = step(20.5, 25.5, u) * (1 - th); f2 = step(31.5, 35.5, u) * f1
            w = {'hand' + side: 1 - th - f1, 'thumb' + side: th, 'fingers' + side: f1 - f2, 'fingertips' + side: f2}
        if name == 'Waist': up = step(219, 243, P[:, 1]); w = {'waist': 1 - up, 'waistTop': up}
        P_.append(wp); N_.append(wn); T_.append(t + count); C_.append(shade); V_.append((count, w)); count += len(P)
    print('mesh', name, len(P), len(T), flush=True)
P, N, T, C = map(np.concatenate, (P_, N_, T_, C_))
me = bpy.data.meshes.new('Mannequin body'); me.from_pydata([toB(p) for p in P], [], T.tolist()); me.materials.append(mat)
me.polygons.foreach_set('use_smooth', np.ones(len(T), bool)); me.normals_split_custom_set_from_vertices([(n[0], -n[2], n[1]) for n in N])
col = me.color_attributes.new('Seams', 'FLOAT_COLOR', 'POINT')
C = np.maximum(C, .4); tone = np.ones((len(P), 4)); tone[:, 0], tone[:, 1], tone[:, 2] = C**1.35, C**1.6, C**1.85; col.data.foreach_set('color', np.clip(tone, .05, 1).ravel()); me.color_attributes.active_color = col
body = bpy.data.objects.new('Mannequin body', me); scene.collection.objects.link(body); body.parent = rig
for b_ in BONES: body.vertex_groups.new(name=b_)
for start, w in V_:
    for bone, val in w.items():
        g = body.vertex_groups[bone]
        for v in np.unique(np.round(val, 3)):
            if v > 0: g.add((np.nonzero(np.round(val, 3) == v)[0] + start).tolist(), float(v), 'REPLACE')
body.modifiers.new('Armature', 'ARMATURE').object = rig
print('TOTAL points', len(P), 'triangles', len(T))
bpy.ops.export_scene.gltf(filepath=OUT[0], export_format='GLB', export_yup=True, export_normals=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_skins=True, export_influence_nb=4, export_texcoords=False)
if len(OUT) > 1: bpy.ops.wm.save_as_mainfile(filepath=OUT[1])

# ---------- a smaller file: whole numbers instead of decimals (KHR_mesh_quantization) ----------
import json, struct
raw = open(OUT[0], 'rb').read(); size = struct.unpack_from('<I', raw, 12)[0]; doc = json.loads(raw[20:20 + size]); data = raw[28 + size:]
KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def read(i):
    a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]
    out = np.frombuffer(data, KIND[a['componentType']], a['count'] * WIDE[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1).astype(float)
    return out / np.iinfo(KIND[a['componentType']]).max if a.get('normalized') else out
blob, views, accessors = b'', [], []
def write(a, code, kind, normalized=False, target=None, **extra):
    global blob
    a = np.ascontiguousarray(a.astype(KIND[code])); wide = a.shape[1] * a.itemsize; stride = (wide + 3) // 4 * 4
    body_ = a.tobytes() if target != 34962 or stride == wide else np.pad(a.view(np.uint8).reshape(len(a), -1), ((0, 0), (0, stride - wide))).tobytes()
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(body_), **({'target': target} if target else {}), **({'byteStride': stride} if target == 34962 else {})})
    accessors.append({'bufferView': len(views) - 1, 'componentType': code, 'count': len(a), 'type': kind, **({'normalized': True} if normalized else {}), **extra}); blob += body_ + b'\0' * (-len(body_) % 4); return len(accessors) - 1
prim, skin = doc['meshes'][0]['primitives'][0], doc['skins'][0]; at = prim['attributes']
pos = read(at['POSITION']); mid, half = (pos.max(0) + pos.min(0)) / 2, np.abs(pos - (pos.max(0) + pos.min(0)) / 2).max(); q = np.round((pos - mid) / half * 32767)
bind = read(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); back = np.diag([half, half, half, 1.0]); back[:3, 3] = mid
wei = np.round(read(at['WEIGHTS_0']) * 255); wei[np.arange(len(wei)), wei.argmax(1)] += 255 - wei.sum(1)
seams = np.round(np.clip(read(at['COLOR_0'])[:, :3], 0, 1) * 255)
faces = read(prim['indices'])
new = {'POSITION': write(q, 5122, 'VEC3', True, 34962, min=q.min(0).astype(int).tolist(), max=q.max(0).astype(int).tolist()), 'NORMAL': write(np.round(read(at['NORMAL']) * 127), 5120, 'VEC3', True, 34962),
       'COLOR_0': write(seams, 5121, 'VEC3', True, 34962), 'JOINTS_0': write(read(at['JOINTS_0']), 5121, 'VEC4', False, 34962), 'WEIGHTS_0': write(wei, 5121, 'VEC4', True, 34962)}
prim['attributes'] = new; prim['indices'] = write(faces, 5123 if len(pos) < 65536 else 5125, 'SCALAR', False, 34963)
skin['inverseBindMatrices'] = write((bind @ back).transpose(0, 2, 1).reshape(-1, 16), 5126, 'MAT4')
doc.update(accessors=accessors, bufferViews=views, buffers=[{'byteLength': len(blob)}], extensionsUsed=sorted({*doc.get('extensionsUsed', []), 'KHR_mesh_quantization'}), extensionsRequired=['KHR_mesh_quantization'])
doc['asset']['copyright'] = 'RehabVision. Original model, made with scripts/figure/build-figure.py'
head = json.dumps(doc, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
open(OUT[0], 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(blob)) + struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
print('mesh file', round((28 + len(head) + len(blob)) / 1024), 'KB, points in the file', len(pos))
