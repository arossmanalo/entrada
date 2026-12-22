import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
BUSY = MODE == 'busy'
def paper(name, colour):
    m = material(name, colour, Roughness=.9); t, b, o = nodes(m); N = t.nodes.new; L = t.links.new
    n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 55; n.inputs['Detail'].default_value = 6; bp = N('ShaderNodeBump'); bp.inputs['Strength'].default_value = .10
    tc = N('ShaderNodeTexCoord'); L(tc.outputs['Object'], n.inputs[0]); L(n.outputs[0], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal']); return m
C = {k: paper(k, v) for k, v in dict(sky='#9fd8ea', white='#fffaf0', cream='#fff1d6', sun='#ffc62e', coral='#ff6f52', red='#e8413b', teal='#13a08e', mint='#8fd3a6', leaf='#4fb36a', deep='#1d7a50', page='#176544', navy='#23407a', pink='#ffa6b0', orange='#ff9a3c').items()}
T = .028

def sheet(y, fn, x1, mat, fold, z0=0, n=120):
    """One pop-up layer: a card folded down the middle, its halves angled so it stands."""
    for s in (-1, 1):
        xs = np.linspace(0, x1, n); top = fn(s * xs)
        pts = [(s * x / math.cos(fold), z) for x, z in zip(xs, top)] + [(s * x1 / math.cos(fold), z0 - .3), (0, z0 - .3)]
        cut('layer', pts if s > 0 else pts[::-1], T, mat, (0, y, 0), s * fold, edge=C['white'])

def cloud(x, y, z, k, mat):
    xs = np.linspace(-1.25, 1.25, 90); h = np.zeros_like(xs)
    for cx, r in ((-.75, .42), (-.2, .66), (.42, .52), (.88, .34)): h = np.maximum(h, np.sqrt(np.clip(r * r - (xs - cx) ** 2, 0, None)) * 1.05)
    pts = [(a * k, b * k) for a, b in zip(xs, h) if b > .0]
    cut('cloud', [(pts[0][0], -.10 * k)] + pts + [(pts[-1][0], -.10 * k)], T, mat, (x, y, z), random.uniform(-.12, .12), edge=C['white'])

def balloon(x, y, z, k, a, b, turn=0):
    """A paper balloon made of fins that fan out when the page opens."""
    t = np.linspace(0, 1, 40); prof = np.sin(np.pi * t ** .82) ** .72 * (1 - .10 * t)
    half = [(.0, 0)] + [(max(.10, r) if i else .0, h * 2.35) for i, (r, h) in enumerate(zip(prof[::-1], 1 - t[::-1]))] + [(0, 2.35)]
    half = [(.16, 0)] + [(max(.16 * (1 - h) ** 3, r), h * 2.35) for r, h in ((np.sin(np.pi * q ** .72) ** .8, q) for q in np.linspace(.02, 1, 40))] + [(0, 2.35), (0, 0)]
    for i in range(16): cut('fin', [(p * k, q * k) for p, q in half], T * .8, a if i % 2 else b, (x, y, z), turn + i * math.tau / 16, edge=None)
    box('basket', (.30 * k, .30 * k, .24 * k), (x, y, z - .52 * k), C['orange'], .01)
    for sx in (-1, 1):
        for sy in (-1, 1): tube('rope', [(x + sx * .13 * k, y + sy * .13 * k, z - .42 * k), (x + sx * .13 * k, y + sy * .13 * k, z + .04 * k)], .010 * k, C['white'])

def tree(x, y, z, k, mat):
    t = np.linspace(-math.pi / 2, math.pi * 1.5, 48)[1:-1]
    crown = [(math.cos(a) * .42 * k, (1.0 + math.sin(a) * .62) * k) for a in t]
    for r in (0.35, 0.35 + math.pi / 2): cut('crown', crown, T, mat, (x, y, z), r, edge=C['white']); cut('trunk', [(-.05*k, -.2), (.05*k, -.2), (.05*k, .5*k), (-.05*k, .5*k)], T, C['cream'], (x, y, z), r)

def house(x, y, z, k, wall, roof, turn):
    cut('wall', [(-.4*k, -.3), (.4*k, -.3), (.4*k, .62*k), (0, 1.0*k), (-.4*k, .62*k)], T, wall, (x, y, z), turn, edge=C['white'])
    cut('roof', [(-.52*k, .54*k), (0, 1.04*k), (.52*k, .54*k), (.52*k, .68*k), (0, 1.18*k), (-.52*k, .68*k)], T * 1.6, roof, (x, y - .03, z), turn)
    cut('door', [(-.1*k, -.3), (.1*k, -.3), (.1*k, .30*k), (-.1*k, .30*k)], T, roof, (x, y - .03, z), turn)

# The sky is the back page, and the book lies open in front of it.
bend = grid('sky', lambda u, v: (-13 + 26 * u, 6.2 - .0 * v, -1 + 13 * v), 2, 2, C['sky'], smooth=False)
for s in (-1, 1):
    grid('page', lambda u, v: (s * (.02 + 7.2 * u), -4.6 + 9.6 * v, .30 * (1 - np.exp(-u * 9)) - .16 * u), 60, 2, C['page'], smooth=True)
    for i in range(9): box('leafs', (7.2, 9.6, .018), (s * 3.66, .16 - i * .012, -.03 - i * .030), C['white' if i % 2 else 'cream'])
    box('cover', (7.7, 10, .10), (s * 3.86, .1, -.36), C['red'], .02)
f = lambda a, b, c, d, e: (lambda x: a + b * np.sin(x * c + d) + e * np.sin(x * c * 2.3 + d * 2))
cut('sun', [(math.cos(a) * (.98 + .055 * math.cos(a * 18)), math.sin(a) * (.98 + .055 * math.cos(a * 18))) for a in np.linspace(0, math.tau, 220)[:-1]], T, C['sun'], (6.2, 5.85, 6.0) if BUSY else (4.5, 5.85, 5.75), edge=C['white'])
low = -.55 if BUSY else -.1
sheet(4.6, f(1.75 + low, .42, .62, .7, .12), 9, C['mint'], .05)
sheet(3.4, f(1.30 + low, .36, .74, 2.6, .10), 8.4, C['teal'], -.07)
sheet(1.9, f(.92 + low, .30, .90, 4.4, .08), 7.6, C['leaf'], .09)
sheet(.3, f(.58 + low * .6, .20, 1.05, 1.1, .06), 6.9, C['deep'], -.10)
for x, y, z, k in ((-6.0 if BUSY else -5.4, 5.75, 5.2, 1.05), (6.1, 5.7, 3.9, .95), (-6.8, 5.6, 3.1, .75)) + (() if BUSY else ((-2.6, 5.9, 6.30, .62), (1.5, 5.9, 6.45, .5))): cloud(x, y, z, k, C['white'])
balloon(-4.75, 1.6, 2.75 + low * .4, .98, C['coral'], C['cream'], .1)
balloon(5.0, 1.9, 2.35 + low * .4, .82, C['sun'], C['teal'], .1)
balloon(-6.6, 3.6, 4.6, .46, C['navy'], C['pink'], .1)
for x, y, z, k, c in ((-3.0, 1.6, .70, .85, 'mint'), (-2.35, 1.4, .60, .62, 'deep'), (3.1, 1.6, .75, .80, 'deep'), (2.45, 3.1, .95, .6, 'mint')) + (() if BUSY else ((6.2, .1, .3, 1.0, 'leaf'), (-6.0, .1, .4, 1.05, 'mint'), (-5.2, -.2, .3, .7, 'leaf'))): tree(x, y, z + low * .7, k, C[c])
house(-1.2, 1.6, .72 + low, .92, C['cream'], C['red'], .12); house(-.15, 1.5, .70 + low, .70, C['pink'], C['navy'], -.10); house(1.35, 1.6, .74 + low, 1.0, C['white'], C['orange'], -.12)
sun((.55, 1, -.92), 4.3, '#fff0d6', .03)
area((3, -9, 5), (0, 1, 2), 7, 260, '#e4f1ff')
world('#cfe9f5', .80)
camera((0, -12.6, 4.4 if BUSY else 4.1), (0, 0, 3.25 if BUSY else 2.75), 38, fstop=4, focus=(0, .8, 2))
render(None, -.12, transform='Khronos PBR Neutral')
