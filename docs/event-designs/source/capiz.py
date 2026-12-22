import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
BUSY = MODE == 'busy'

def wood(name, colour, rough=.38):
    m = material(name, colour, Roughness=rough); t, b, o = nodes(m); N = t.nodes.new; L = t.links.new
    tc = N('ShaderNodeTexCoord'); mp = N('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (9, 9, .9)
    n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 3; n.inputs['Detail'].default_value = 8; n.inputs['Distortion'].default_value = .6
    r = N('ShaderNodeValToRGB'); c = srgb(colour); r.color_ramp.elements[0].color = tuple(x * .45 for x in c[:3]) + (1,); r.color_ramp.elements[1].color = tuple(min(1, x * 1.5) for x in c[:3]) + (1,)
    r.color_ramp.elements[0].position = .32; r.color_ramp.elements[1].position = .70
    bp = N('ShaderNodeBump'); bp.inputs['Strength'].default_value = .12
    L(tc.outputs['Object'], mp.inputs[0]); L(mp.outputs[0], n.inputs[0]); L(n.outputs[0], r.inputs[0]); L(r.outputs[0], b.inputs['Base Color'])
    L(n.outputs[0], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
    return m

def shell():
    """Windowpane oyster: pearly, cloudy, with growth lines, every pane its own piece."""
    m = material('shell', '#f4e9d6', Roughness=.22, Coat_Weight=.5, Coat_Roughness=.12); t, b, o = nodes(m); N = t.nodes.new; L = t.links.new
    tc = N('ShaderNodeTexCoord'); oi = N('ShaderNodeObjectInfo'); vm = N('ShaderNodeVectorMath'); vm.operation = 'ADD'
    sc = N('ShaderNodeVectorMath'); sc.operation = 'SCALE'; sc.inputs['Scale'].default_value = 40
    cx = N('ShaderNodeCombineXYZ'); L(oi.outputs['Random'], cx.inputs[0]); L(oi.outputs['Random'], cx.inputs[2]); L(cx.outputs[0], sc.inputs[0])
    L(tc.outputs['Object'], vm.inputs[0]); L(sc.outputs[0], vm.inputs[1])
    cloud = N('ShaderNodeTexNoise'); cloud.inputs['Scale'].default_value = 5; cloud.inputs['Detail'].default_value = 5; cloud.inputs['Distortion'].default_value = 1.2
    lines = N('ShaderNodeTexWave'); lines.wave_type = 'RINGS'; lines.inputs['Scale'].default_value = 9; lines.inputs['Distortion'].default_value = 5; lines.inputs['Detail'].default_value = 3
    L(vm.outputs[0], cloud.inputs[0]); L(vm.outputs[0], lines.inputs[0])
    mix = N('ShaderNodeMath'); mix.operation = 'MULTIPLY_ADD'; mix.inputs[1].default_value = .05; L(lines.outputs['Fac'], mix.inputs[0]); L(cloud.outputs[0], mix.inputs[2])
    r = N('ShaderNodeValToRGB'); e = r.color_ramp.elements
    e[0].position = .30; e[0].color = srgb('#c08a4e'); e[1].position = .78; e[1].color = srgb('#fff6e6')
    k = e.new(.50); k.color = srgb('#f0cf9c'); k = e.new(.62); k.color = srgb('#f3e2d6')
    L(mix.outputs[0], r.inputs[0])
    hsv = N('ShaderNodeHueSaturation'); mr = N('ShaderNodeMapRange'); mr.inputs[3].default_value = .26; mr.inputs[4].default_value = .62
    L(oi.outputs['Random'], mr.inputs[0]); L(mr.outputs[0], hsv.inputs['Value']); L(r.outputs[0], hsv.inputs['Color'])
    tl = N('ShaderNodeBsdfTranslucent'); L(hsv.outputs[0], tl.inputs[0]); L(hsv.outputs[0], b.inputs['Base Color'])
    bp = N('ShaderNodeBump'); bp.inputs['Strength'].default_value = .25; L(mix.outputs[0], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
    ms = N('ShaderNodeMixShader'); ms.inputs[0].default_value = .72; L(b.outputs[0], ms.inputs[1]); L(tl.outputs[0], ms.inputs[2]); L(ms.outputs[0], o.inputs[0])
    return m

dark, rail, capiz = wood('narra', '#9a5a30'), wood('rail', '#87491f', .3), shell()
P = .172; COLS, ROWS = 8, 14; FR = .13
W, HT = COLS * P + 2 * FR, ROWS * P + 2 * FR
def bow(u, v): return (u - .5) * (P - .016), -.010 * np.sin(u * math.pi) * np.sin(v * math.pi), (v - .5) * (P - .016)
pane = grid('pane', bow, 8, 8, capiz); pane.location = (0, 0, -50)
def panel(x, y, z0):
    for i in range(COLS):
        for j in range(ROWS):
            o = bpy.data.objects.new('p', pane.data); scene.collection.objects.link(o)
            o.location = (x + (i - (COLS - 1) / 2) * P, y, z0 + FR + (j + .5) * P); o.rotation_euler = (random.uniform(-.03, .03), random.choice((0, math.pi)), random.uniform(-.03, .03))
    for i in range(1, COLS): box('m', (.020, .042, HT - 2 * FR), (x + (i - COLS / 2) * P, y, z0 + HT / 2), dark, .004)
    for j in range(1, ROWS): box('m', (W - 2 * FR, .046, .020), (x, y, z0 + FR + j * P), dark, .004)
    for s in (-1, 1):
        box('f', (FR, .075, HT), (x + s * (W - FR) / 2, y, z0 + HT / 2), dark, .010)
        box('f', (W - 2 * FR, .075, FR), (x, y, z0 + (FR / 2 if s < 0 else HT - FR / 2)), dark, .010)
Z0 = 1.42; gap = 2.62 if BUSY else 2.35
for s in (-1, 1):
    # Panels slide one behind another; opening wider stacks them.
    for i, (off, y) in enumerate(((gap, 0), (gap + W * (.82), .10), (gap + W * (1.75), .20))):
        panel(s * (off + W / 2), y, Z0)
# Head beam, sill and the carved vents above.
box('head', (16, .34, .20), (0, .06, Z0 + HT + .10), rail, .02)
box('sill', (16, .62, .13), (0, -.10, Z0 - .065), rail, .02)
box('sill2', (16, .30, .10), (0, .0, Z0 - .18), dark, .015)
def cut(name, outline, depth, mat, bevel=.008):
    """A flat shape with thickness, facing the room. outline: list of (x, z)."""
    n = len(outline); v = [(x, -depth / 2, z) for x, z in outline] + [(x, depth / 2, z) for x, z in outline]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    o = mesh(name, v, f, mat, smooth=False); b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    return o
def hoop(name, r0, r1, depth, mat, n=48):
    ring = [(r0, -depth/2), (r1, -depth/2), (r1, depth/2), (r0, depth/2)]
    v = [(r * math.cos(a), y, r * math.sin(a)) for a in (i / n * math.tau for i in range(n)) for r, y in ring]
    f = [(i*4+j, i*4+(j+1) % 4, ((i+1) % n)*4+(j+1) % 4, ((i+1) % n)*4+j) for i in range(n) for j in range(4)]
    return mesh(name, v, f, mat, smooth=False)
# Callado: the pierced wooden screens over the windows of an old Filipino house.
petal = [(math.sin(t * math.pi) * .062 * (1 - .25 * t), .06 + t * .20) for t in np.linspace(0, 1, 12)] + [(-math.sin(t * math.pi) * .062 * (1 - .25 * t), .06 + t * .20) for t in np.linspace(1, 0, 12)[1:-1]]
kit = [cut('petal', petal, .05, dark), hoop('hoop', .275, .325, .06, dark), hoop('eye', .0, .055, .07, rail), hoop('small', .085, .115, .05, dark)]
for o in kit: o.location = (0, 0, -60)
def put(o, x, z, turn=0):
    c = bpy.data.objects.new('c', o.data); scene.collection.objects.link(c); c.location = (x, .06, z); c.rotation_euler = (0, turn, 0)
    for m in o.modifiers: b = c.modifiers.new('b', 'BEVEL'); b.width = m.width; b.segments = 2; b.limit_method = 'ANGLE'
zv = Z0 + HT + .20 + .33
for x in np.arange(-5.2, 5.21, .65):
    put(kit[1], x, zv); put(kit[2], x, zv)
    for a in range(8): put(kit[0], x, zv, a * math.pi / 4)
    for s in (-1, 1): put(kit[3], x + .325, zv + s * .22)
box('top', (16, .34, .5), (0, .06, Z0 + HT + 1.12), rail, .02)
# Ventanillas: turned balusters under the sill.
prof = [(0,.030),(.05,.050),(.09,.030),(.13,.034),(.20,.062),(.30,.072),(.40,.056),(.52,.034),(.62,.028),(.66,.044),(.70,.028),(.76,.046),(.82,.030)]
BH = .56
hs = np.linspace(0, .82, 60); rs = np.interp(hs, [p[0] for p in prof], [p[1] for p in prof]); rs = np.convolve(np.pad(rs, 2, 'edge'), np.ones(5) / 5, 'valid')
bal = grid('bal', lambda u, v: (np.interp(v, np.linspace(0, 1, 60), rs) * np.cos(u * math.tau), np.interp(v, np.linspace(0, 1, 60), rs) * np.sin(u * math.tau), v * BH), 25, 60, dark, loc=(0, 0, -60))
for x in np.arange(-5.4, 5.41, .225):
    c = bpy.data.objects.new('b', bal.data); scene.collection.objects.link(c); c.location = (x, .06, Z0 - .23 - BH)
FT = Z0 - .23 - BH; box('foot', (16, .40, .12), (0, .02, FT - .06), rail, .02); box('board', (16, .30, FT + .3), (0, .06, FT / 2 - .27), dark, .01)
for s in (-1, 1):
    box('post', (.24, .40, 5), (s * 5.6, .04, 2.5), rail, .02)
box('floor', (18, 9, .1), (0, -4.3, -.05), wood('floor', '#8a4f28', .14))
# Morning outside: a pale gold sky and soft garden shapes, far out of focus.
sky = emission('sky', '#ffe2b0', 1.0); t = sky.node_tree; em = next(n for n in t.nodes if n.type == 'EMISSION')
tc = t.nodes.new('ShaderNodeTexCoord'); sp = t.nodes.new('ShaderNodeSeparateXYZ'); r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
t.links.new(tc.outputs['Generated'], sp.inputs[0]); t.links.new(sp.outputs[2], r.inputs[0]); t.links.new(r.outputs[0], em.inputs[0])
k = e.new(.12); k.color = srgb('#7d8a3c'); k = e.new(.215); k.color = srgb('#c9b560')
e[0].position = .0; e[0].color = srgb('#4f6a34'); k = e.new(.29); k.color = srgb('#ffc572'); j = e[len(e) - 1]; j.position = .60; j.color = srgb('#fff0cc'); em.inputs[1].default_value = 1.9
bg = box('sky', (60, .05, 24), (0, 22, 6), sky); bg.visible_shadow = False
leaf = material('leaf', '#8c9a4c', Roughness=.6); t, b, o = nodes(leaf); tl = t.nodes.new('ShaderNodeBsdfTranslucent'); tl.inputs[0].default_value = srgb('#a8b03e'); ad = t.nodes.new('ShaderNodeMixShader'); ad.inputs[0].default_value = .6
t.links.new(b.outputs[0], ad.inputs[1]); t.links.new(tl.outputs[0], ad.inputs[2]); t.links.new(ad.outputs[0], o.inputs[0])
V = []; F = []
def frond(cx, cy, cz, ang, size):
    """A palm leaf: a drooping spine with narrow leaflets."""
    for i in range(34):
        q = i / 33; x = cx + math.cos(ang) * size * q; z = cz + math.sin(ang) * size * q - size * .55 * q * q
        for s in (-1, 1):
            a = ang - 1.1 * q + s * (1.15 - .5 * q); L = size * .42 * math.sin(math.pi * (.12 + .82 * q)); w = size * .012; n = len(V)
            V.extend([(x, cy, z), (x + math.cos(a)*L*.5 - math.sin(a)*w, cy, z + math.sin(a)*L*.5 - L*.08), (x + math.cos(a)*L, cy, z + math.sin(a)*L - L*.3), (x + math.cos(a)*L*.5 + math.sin(a)*w, cy, z + math.sin(a)*L*.5 - L*.08 - w)])
            F.append((n, n+1, n+2, n+3))
for cx, cz, base in ((-7.6 if BUSY else -6.3, 2.2, 0), (7.9 if BUSY else 6.6, 2.7, 1)):
    for i in range(11): frond(cx + random.uniform(-.4, .4), 9 + random.uniform(-1, 1), cz, math.pi * (.10 + .80 * i / 10) + random.uniform(-.1, .1), random.uniform(2.2, 3.2))
mesh('palms', V, F, leaf, smooth=False)
sun((.36, -1, -.50), 15, '#ffbf6a', .010)
area((-4, -7, 6), (0, 0, 2.5), 6, 330, '#ffe9cf')
world('#b9b4b0', .30)
camera((0, -8.4, 2.1), (0, 0, 2.36), 33, fstop=.7, focus=(0, 0, 2.6)) if not BUSY else camera((0, -5.75, 2.75), (0, 0, 2.88), 33, fstop=.7)
render('AgX - Medium High Contrast', .2)
