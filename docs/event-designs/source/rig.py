"""Shared studio: blender -b --factory-startup -P <scene>.py -- out.png WxH samples [mode]"""
import bpy, sys, math, random
import numpy as np
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]
OUT, SIZE, SAMPLES = args[0], tuple(map(int, args[1].split('x'))), int(args[2])
MODE = args[3] if len(args) > 3 else 'hero'
random.seed(7); np.random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def srgb(hexa, k=1.0):
    h = hexa.lstrip('#')
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i+2], 16) / 255) * k for i in (0, 2, 4)) + (1.0,)

def material(name, colour='#ffffff', **inputs):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = srgb(colour) if isinstance(colour, str) else colour
    for key, value in inputs.items():
        b.inputs[key.replace('_', ' ')].default_value = value
    return m

def nodes(m):
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    o = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
    return t, b, o

def emission(name, colour, strength):
    m = bpy.data.materials.new(name)
    try: m.use_nodes = True
    except Exception: pass
    t, b, o = nodes(m)
    e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = srgb(colour); e.inputs[1].default_value = strength
    t.links.new(e.outputs[0], o.inputs[0]); t.nodes.remove(b)
    return m

def mesh(name, verts, faces, mat=None, smooth=True, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    if smooth: me.shade_smooth()
    ob = bpy.data.objects.new(name, me); ob.location = loc
    scene.collection.objects.link(ob)
    if mat: me.materials.append(mat)
    return ob

def grid(name, fn, nu, nv, mat, **kw):
    """A sheet from fn(u, v) -> xyz arrays, u and v in 0..1."""
    u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv))
    x, y, z = fn(u, v)
    verts = np.stack([np.broadcast_to(a, u.shape) for a in (x, y, z)], -1).reshape(-1, 3)
    i = np.arange((nv - 1) * nu).reshape(nv - 1, nu)[:, :-1].reshape(-1)
    faces = np.stack([i, i + 1, i + nu + 1, i + nu], -1).tolist()
    return mesh(name, verts.tolist(), faces, mat, **kw)

def box(name, size, loc, mat, bevel=0.0, rot=(0, 0, 0)):
    x, y, z = (s / 2 for s in size)
    v = [(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
    f = [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    ob = mesh(name, v, f, mat, smooth=False, loc=loc); ob.rotation_euler = rot
    if bevel:
        b = ob.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3
    return ob

def area(loc, target, size, power, colour='#ffffff', size_y=None, spread=None):
    d = bpy.data.lights.new('area', 'AREA'); d.energy = power; d.color = srgb(colour)[:3]; d.size = size
    if size_y: d.shape = 'RECTANGLE'; d.size_y = size_y
    if spread: d.spread = spread
    o = bpy.data.objects.new('area', d); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o); return o

def sun(direction, strength, colour='#ffffff', angle=.02):
    d = bpy.data.lights.new('sun', 'SUN'); d.energy = strength; d.color = srgb(colour)[:3]; d.angle = angle
    o = bpy.data.objects.new('sun', d); o.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o); return o

def world(colour, strength):
    w = bpy.data.worlds.new('w'); scene.world = w
    try: w.use_nodes = True
    except Exception: pass
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = srgb(colour); bg.inputs[1].default_value = strength

def camera(loc, target, lens=50, fstop=None, focus=None):
    d = bpy.data.cameras.new('cam'); d.lens = lens
    o = bpy.data.objects.new('cam', d); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if fstop:
        d.dof.use_dof = True; d.dof.aperture_fstop = fstop
        d.dof.focus_distance = (Vector(focus or target) - Vector(loc)).length
    scene.collection.objects.link(o); scene.camera = o; return o

def render(look='AgX - Medium High Contrast', exposure=0.0, bounces=8, transform='AgX'):
    r = scene.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = SIZE; r.resolution_percentage = 100
    r.image_settings.file_format = 'JPEG' if OUT.endswith('jpg') else 'PNG'; r.image_settings.quality = 95
    r.filepath = OUT
    c = scene.cycles; c.samples = SAMPLES; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
    c.use_denoising = True; c.max_bounces = bounces; c.transparent_max_bounces = 16
    c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 8
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    c.device = 'GPU'; r.use_persistent_data = False
    v = scene.view_settings; v.view_transform = transform
    if transform == 'AgX': v.look = look
    v.exposure = exposure
    bpy.ops.render.render(write_still=True)
    print('RENDERED', OUT, c.device)

def noise1(x, seed=0):
    """Smooth 1D noise, for folds that don't repeat."""
    r = np.random.RandomState(seed); a, b, c = r.rand(3) * 6.28
    return (np.sin(x + a) + .5 * np.sin(2.17 * x + b) + .3 * np.sin(4.31 * x + c)) / 1.8

def cut(name, outline, depth, mat, loc=(0, 0, 0), turn=0.0, tilt=0.0, bevel=0.0, edge=None):
    """A flat shape with thickness, standing up and facing the camera. outline: list of (x, z)."""
    n = len(outline); v = [(x, -depth / 2, z) for x, z in outline] + [(x, depth / 2, z) for x, z in outline]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    o = mesh(name, v, f, mat, smooth=False, loc=loc); o.rotation_euler = (tilt, 0, turn)
    if edge:
        o.data.materials.append(edge)
        for p in o.data.polygons[2:]: p.material_index = 1
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    return o

def tube(name, pts, radius, mat, closed=False):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = radius; c.bevel_resolution = 3
    s = c.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = closed
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    c.materials.append(mat); o = bpy.data.objects.new(name, c); scene.collection.objects.link(o); return o
