import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
BUSY = MODE == 'busy'
CX, CZ, R = (0, 4.45, 1.52) if not BUSY else (5.7, 3.3, 3.1)
def lit(name, colour, strength):
    """Lacquered shell with a lamp behind it: bright in the middle, falling off, with cloudy grain."""
    m = material(name, colour, Roughness=.25, Coat_Weight=.6); t, b, o = nodes(m); N = t.nodes.new; L = t.links.new
    tc = N('ShaderNodeTexCoord'); n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 5; n.inputs['Detail'].default_value = 5; n.inputs['Distortion'].default_value = 1
    r = N('ShaderNodeMapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .75; r.inputs[3].default_value = .45; r.inputs[4].default_value = 1.25
    s = N('ShaderNodeMath'); s.operation = 'MULTIPLY'; s.inputs[1].default_value = strength
    L(tc.outputs['Object'], n.inputs[0]); L(n.outputs[0], r.inputs[0]); L(r.outputs[0], s.inputs[0]); L(s.outputs[0], b.inputs['Emission Strength']); b.inputs['Emission Color'].default_value = srgb(colour); return m
red, gold, cream, green = lit('red', '#cf120c', 1.9), lit('gold', '#ffa21f', 2.0), lit('cream', '#ffe2ad', 3.4), lit('green', '#1f9a5a', 1.4)
brass = material('brass', '#c98a3a', Metallic=1.0, Roughness=.24)
bulb = emission('bulb', '#ffdf9e', 16)
def P(a, r, y=0): return (CX + math.sin(a) * r * R, y, CZ + math.cos(a) * r * R)
def lerp(p, q, t): return tuple(a + (b - a) * t for a, b in zip(p, q))
apex = (CX, -.62 * R / 2.35, CZ); bands = [(0, .30, cream), (.30, .52, gold), (.52, .80, red), (.80, 1, gold)]
for i in range(10):
    a, b = i * math.pi / 5, (i + 1) * math.pi / 5; ra, rb = (1, .42) if i % 2 == 0 else (.42, 1); A, B = P(a, ra), P(b, rb)
    for t0, t1, m in bands:
        q = [lerp(apex, A, t0), lerp(apex, B, t0), lerp(apex, B, t1), lerp(apex, A, t1)]
        mesh('f', q if t0 else [q[0], q[2], q[3]], [(0, 1, 2, 3)] if t0 else [(0, 1, 2)], m, smooth=False)
    tube('rib', [apex, A], .020 * R / 2.35, brass); tube('rim', [A, B], .026 * R / 2.35, brass)
    for t, *_ in bands[1:]: tube('band', [lerp(apex, A, t), lerp(apex, B, t)], .013 * R / 2.35, brass)
ico = grid('bulb', lambda u, v: (np.sin(v * math.pi) * np.cos(u * math.tau), np.sin(v * math.pi) * np.sin(u * math.tau), np.cos(v * math.pi)), 13, 9, bulb, loc=(0, 0, -80))
def lamp(p, r):
    c = bpy.data.objects.new('l', ico.data); scene.collection.objects.link(c); c.location = p; c.scale = (r,) * 3
# The wheel round the star: petals of shell between two brass hoops, then a line of bulbs.
for rr in (1.10, 1.36): tube('hoop', [P(i / 120 * math.tau, rr, .10) for i in range(120)], .024 * R / 2.35, brass, True)
N_ = 30
for i in range(N_):
    a = i / N_ * math.tau; w = math.tau / N_ * .44
    pts = [P(a + w * math.sin(q * math.pi) * (1 if q <= 1 else 1), 1.115 + .235 * q, .10) for q in np.linspace(0, 1, 12)] + [P(a - w * math.sin(q * math.pi), 1.115 + .235 * q, .10) for q in np.linspace(1, 0, 12)[1:-1]]
    mesh('petal', pts, [tuple(range(len(pts)))], (red, gold, green)[i % 3], smooth=False); tube('pr', pts, .009 * R / 2.35, brass, True)
for i in range(60): lamp(P(i / 60 * math.tau, 1.42, .02), .032 * R / 2.35)
for i in range(5):
    for t in np.linspace(.12, .95, 9):
        for s in (-1, 1): lamp(lerp(P(i * math.tau / 5, 1.0, -.04), P(i * math.tau / 5 + s * math.pi / 5, .42, -.04), t), .020 * R / 2.35)
# Two paper tails from the lower points, frilled.
for s in (-1, 1):
    bx, _, bz = P(s * math.tau * 2 / 5, 1.36, .1); ln = .36 * R
    for k in range(26):
        q = k / 25; w = (.10 + .16 * math.sin(q * math.pi * .9)) * R / 2.35; z = bz - .06 - q * ln
        cut('frill', [(-w, -.05), (w, -.05), (w * .75, .05), (-w * .75, .05)], .05, (cream, gold, red)[k // 3 % 3], (bx + s * .05 * q, .1 - .02 * (k % 2), z), 0)
# The night: a deep green-blue wall of dusk, with house lights far away and out of focus.
wall = emission('night', '#0b2a33', 1.0); t = wall.node_tree; e = next(n for n in t.nodes if n.type == 'EMISSION'); tc = t.nodes.new('ShaderNodeTexCoord'); sp = t.nodes.new('ShaderNodeSeparateXYZ'); r = t.nodes.new('ShaderNodeValToRGB'); c = r.color_ramp.elements
t.links.new(tc.outputs['Generated'], sp.inputs[0]); t.links.new(sp.outputs[2], r.inputs[0]); t.links.new(r.outputs[0], e.inputs[0]); c[0].position = .30; c[0].color = srgb('#1c5560'); c[1].position = .72; c[1].color = srgb('#061a24')
box('night', (90, .1, 40), (0, 26, 5), wall)
far = [emission('far%d' % i, h, 7) for i, h in enumerate(('#ffb45a', '#ffd79a', '#ff7a4a', '#7fd6b0'))]
ico2 = [mesh('far', [tuple(v.co) for v in ico.data.vertices], [tuple(p.vertices) for p in ico.data.polygons], m, loc=(0, 0, -90)) for m in far]
for row, (z, sag) in enumerate(((8.2, 2.2), (6.4, 1.6), (4.0, 1.4), (.95 if BUSY else 1.4, .8))):
    if BUSY and row < 3: continue
    for i in range(30):
        q = i / 29; o = random.choice(ico2); d = bpy.data.objects.new('x', o.data); scene.collection.objects.link(d); d.location = (-15 + 30 * q + random.uniform(-.2, .2), 17 + row, z - sag * math.sin((q * 3 + row * .37) % 1 * math.pi)); d.scale = (.075,) * 3
floor = material('floor', '#0d2229', Roughness=.16); box('floor', (60, 30, .1), (0, 10, -.05), floor)
area((CX, -3, CZ + 4), (CX, 0, CZ), 3, 90, '#ffd9a8')
world('#0c2a35', .35)
camera((0, -11.5, 2.75), (0, 0, 2.95), 38, fstop=.55, focus=(CX, -.2, CZ))
render('AgX - Medium High Contrast', .1)
