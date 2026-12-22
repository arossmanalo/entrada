import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rig import *
BUSY = MODE == 'busy'
def silk(name, deep, lit):
    m = material(name, deep, Roughness=.72, Sheen_Weight=.9, Sheen_Roughness=.45); t, b, o = nodes(m); N = t.nodes.new; L = t.links.new
    b.inputs['Sheen Tint'].default_value = srgb('#e0525a'); b.inputs['Specular IOR Level'].default_value = .18
    lw = N('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .45; mx = N('ShaderNodeValToRGB'); mx.color_ramp.elements[0].color = srgb(deep); mx.color_ramp.elements[1].color = srgb(lit)
    L(lw.outputs['Facing'], mx.inputs[0]); L(mx.outputs[0], b.inputs['Base Color'])
    tl = N('ShaderNodeBsdfTranslucent'); tl.inputs[0].default_value = srgb(lit); ms = N('ShaderNodeMixShader'); ms.inputs[0].default_value = .16
    tc = N('ShaderNodeTexCoord'); n = N('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 7; n.inputs['Detail'].default_value = 5; bp = N('ShaderNodeBump'); bp.inputs['Strength'].default_value = .09
    L(tc.outputs['Object'], n.inputs[0]); L(n.outputs[0], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
    L(b.outputs[0], ms.inputs[1]); L(tl.outputs[0], ms.inputs[2]); L(ms.outputs[0], o.inputs[0]); return m
red = silk('red', '#7d0a1c', '#b5172c')

def rose(scale):
    """The whorl of a real rose: one long spiral whose petals open further the lower they sit."""
    nt, nx = 3600, 150
    th = np.linspace(-20 / 9 * math.pi, 15 * math.pi, nt); x = np.linspace(0, 1, nx)
    X, TH = np.meshgrid(x, th)
    ph = math.pi / 2 * np.exp(-TH / (8 * math.pi))
    lobe = 1 - .5 * (1.25 * (1 - np.mod(3.6 * TH, math.tau) / math.pi) ** 2 - .25) ** 2
    ruffle = .035 * X ** 3 * np.sin(TH * 7.3 + 2 * np.sin(TH * 1.7)) * np.clip(TH / 20, 0, 1)
    y = 1.95653 * X ** 2 * (1.27689 * X - 1) ** 2 * np.sin(ph) + ruffle
    r = lobe * (X * np.sin(ph) + y * np.cos(ph)); z = lobe * (X * np.cos(ph) - y * np.sin(ph))
    P = np.stack([r * np.sin(TH), r * np.cos(TH), z], -1) * scale
    i = np.arange((nt - 1) * nx).reshape(nt - 1, nx)[:, :-1].reshape(-1)
    o = mesh('rose', P.reshape(-1, 3).tolist(), np.stack([i, i + 1, i + nx + 1, i + nx], -1).tolist(), red)
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .010 * scale; return o

def petal(loc, rot, k):
    def fn(u, v):
        a = (u - .5) * 2; w = np.sin(np.clip(v * .93 + .05, 0, 1) * math.pi) ** .62 * .52
        return a * w * k, (v - .5) * 1.15 * k, k * (.42 * (a * w) ** 2 * 1.6 + .30 * (v - .4) ** 2 + .035 * np.sin(v * 9 + a * 3))
    o = grid('petal', fn, 60, 60, red, loc=loc); o.rotation_euler = rot; s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .012
o = rose(2.75); o.rotation_euler = (math.radians(58), math.radians(-16), math.radians(0)); o.location = (3.15, .4, 1.75) if not BUSY else (5.6, .8, .5)
# A sweep of the same deep red, so the flower comes out of its own colour.
back = material('back', '#4d0813', Roughness=.8, Sheen_Weight=.2)
def sweep(u, v):
    s = v * 16; R = 3.0; y = np.where(s < 7, -7 + s, np.where(s < 7 + R * math.pi / 2, R * np.sin(np.clip((s - 7) / R, 0, math.pi / 2)), R)); z = np.where(s < 7, 0, np.where(s < 7 + R * math.pi / 2, R - R * np.cos(np.clip((s - 7) / R, 0, math.pi / 2)), R + s - 7 - R * math.pi / 2))
    return -16 + 32 * u, y + 2.2, z - 1.9
grid('back', sweep, 2, 160, back)
if not BUSY:
    petal((-3.9, -2.2, -1.62), (.25, .1, .6), .95); petal((-1.2, -2.9, -1.68), (.1, -.2, 2.3), .75); petal((-5.6, -1.0, -1.65), (.2, .25, -.5), .62)
area((-6.5, -5, 8), (3.2, 0, 1.8), 3.4, 1250, '#ffeade')
area((9, 1.5, 6), (4, 0, 1.5), 2.2, 700, '#ffd2c0')
area((-6, -4, 6), (-5, 3, 1), 6, 200, '#ff9a86')
area((2, -8, 3), (3.4, 0, 1.6), 3, 230, '#ffe2d6')
world('#5a141c', .7)
camera((0, -11, 2.7), (0, 0, 1.75), 42, fstop=2.8, focus=(3.0, -1.6, 2.4))
render('AgX - High Contrast', .35)
