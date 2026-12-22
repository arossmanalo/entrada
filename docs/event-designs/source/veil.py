import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
BUSY = MODE == 'busy'

def cloth(name, tint, see, glow):
    m = material(name, tint, Roughness=.6, Sheen_Weight=.4, Sheen_Roughness=.4)
    t, b, o = nodes(m); N = t.nodes.new
    tl = N('ShaderNodeBsdfTranslucent'); tl.inputs[0].default_value = srgb(tint)
    tr = N('ShaderNodeBsdfTransparent'); a = N('ShaderNodeMixShader'); a.inputs[0].default_value = glow
    c = N('ShaderNodeMixShader'); lw = N('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .3
    mr = N('ShaderNodeMapRange'); mr.inputs[3].default_value = see; mr.inputs[4].default_value = 0
    L = t.links.new
    L(lw.outputs['Facing'], mr.inputs[0]); L(mr.outputs[0], c.inputs[0]); L(b.outputs[0], a.inputs[1]); L(tl.outputs[0], a.inputs[2])
    L(a.outputs[0], c.inputs[1]); L(tr.outputs[0], c.inputs[2]); L(c.outputs[0], o.inputs[0])
    return m

tulle = cloth('tulle', '#ffffff', .50, .55)
fine = cloth('fine', '#fffefb', .22, .45)
satin = material('satin', '#fffaf2', Roughness=.28, Sheen_Weight=.5)
H = 7.6

def soft(p, seed): return .6 * noise1(p, seed) * (.7 + .5 * noise1(p * .21, seed + 4)) + .22 * noise1(p * 2.3, seed + 1)

def fall(px, pz, y, a0, a1, reach, n, seed, amp, mat, bend, hem=True):
    """Net gathered at one point and falling from it: folds fan out, soften and bend as they drop."""
    def fn(u, v):
        r = .25 + v * reach
        a = a0 + (a1 - a0) * u + bend * v ** 1.6 * (.4 + u) + .035 * np.sin(v * 5 + u * 4 + seed) * v
        ph = u * n + .55 * noise1(v * 2.2 + seed, seed) * v + .22 * np.sin(v * 7 + u * 13)
        d = amp * r ** .62 * (soft(ph * 1.6, seed) + .30 * (1 - v) ** 1.5 * noise1(u * n * 5.2, seed + 7))
        slack = .10 * np.sin(v * 9 + 6 * noise1(u * 5, seed + 2)) * v * np.sin(u * math.pi)
        return px + r * np.cos(a), y + d + slack * .6, pz + r * np.sin(a)
    o = grid('fall', fn, 1300, 420, mat)
    if hem:
        for edge in (0., 1.):
            v = np.linspace(0, 1, 420); x, yy, z = fn(np.full_like(v, edge), v)
            c = bpy.data.curves.new('hem', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .013; sp = c.splines.new('POLY'); sp.points.add(419)
            sp.points.foreach_set('co', np.stack([x, yy - .006, z, np.ones_like(v)], -1).astype('f4').ravel())
            c.materials.append(satin); scene.collection.objects.link(bpy.data.objects.new('hem', c))
    return o

def drop(y, mat, n, seed, depth):
    def fn(u, v): return -8 + 16 * u, y + depth * soft(u * n + .5 * np.sin(v * 2.2 + u * 7), seed), H * (1 - v)
    grid('drop', fn, 1400, 60, mat)

D = math.radians
o = 13 if BUSY else 5
fall(-4.0, 8.6, .9, D(-108), D(-66 - o * .7), 11.5, 30, 6, .17, tulle, .05)
fall(4.6, 8.8, .8, D(-116 + o * .7), D(-74), 11.5, 30, 8, .17, tulle, -.05)
fall(-5.0, 8.4, 0, D(-100), D(-70 - o * .7), 11, 24, 3, .21, fine, .06)
fall(5.7, 8.5, .1, D(-111 + o * .7), D(-80), 11, 22, 14, .21, fine, -.06)

def garden():
    """Daylight through trees, so far out of focus that only its colours are left."""
    m = emission('garden', '#ffffff', 1.0); t = m.node_tree; e = next(n for n in t.nodes if n.type == 'EMISSION'); N = t.nodes.new; L = t.links.new
    tc = N('ShaderNodeTexCoord'); n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = .16; n.inputs['Detail'].default_value = 1.2
    sp = N('ShaderNodeSeparateXYZ'); mx = N('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = .035
    L(tc.outputs['Object'], n.inputs[0]); L(tc.outputs['Object'], sp.inputs[0]); L(sp.outputs[2], mx.inputs[0]); L(n.outputs[0], mx.inputs[2])
    r = N('ShaderNodeValToRGB'); c = r.color_ramp; c.interpolation = 'EASE'; k = c.elements
    k[0].position = .30; k[0].color = srgb('#7f9168'); k[1].position = .74; k[1].color = srgb('#fbe6c0'); j = k.new(.48); j.color = srgb('#c0c69c')
    L(mx.outputs[0], r.inputs[0]); L(r.outputs[0], e.inputs[0]); e.inputs[1].default_value = 1.0; return m
sky = box('sky', (40, .05, 14), (0, 9, 5), garden()); sky.visible_shadow = False
# The window and the olive branches are never seen, only the light they shape on the cloth.
bar = material('bar', '#6d6253', Roughness=.8); hidden = []
for x in (): hidden.append(box('post', (.17, .1, 14), (x, 4.6, 6), bar))
for z in (): hidden.append(box('rail', (30, .1, .10), (0, 4.6, z), bar))
leaf = material('leaf', '#5f7050', Roughness=.7); V = []; F = []
for s in range(46):
    cx, cz, ang = random.choice((random.uniform(-11, -4.6), random.uniform(.6, 4))), random.uniform(4, 11), random.uniform(-.9, .9)
    for i in range(24):
        t = i / 24 * 2.7; a = ang + (.8 if i % 2 else -.8); L, W = .46, .085
        px, pz, dx, dz = cx + math.sin(ang) * t, cz - t * math.cos(ang), math.sin(a), -math.cos(a); n = len(V)
        V += [(px, 4, pz), (px + dx*L/2 - dz*W, 4, pz + dz*L/2 + dx*W), (px + dx*L, 4, pz + dz*L), (px + dx*L/2 + dz*W, 4, pz + dz*L/2 - dx*W)]
        F.append((n, n+1, n+2, n+3))
hidden.append(mesh('leaves', V, F, leaf, smooth=False))
for o in hidden: o.visible_camera = False
sun((.62, -1, -.62), 7.5, '#ffdcae', .04)
# A raking window at the left, so every fold has a light side and a shaded side.
area((-9, -3.5, 4.5), (1, .3, 2.6), 2.0, 760, '#fff6ea')
world('#dcd9d6', .40)
camera((0, -9.6, 2.5), (0, 0, 3.0), 36)
render('AgX - High Contrast', .42)
