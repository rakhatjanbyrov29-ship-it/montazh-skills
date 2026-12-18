"""Шаг 2 (Blender). Объёмный логотип, вращение 360° за 8 с, прозрачный фон.
blender -b -P logo_blender.py -- <prepdir> <framesdir> [start end] [samples]
Все параметры сцены ФИКСИРОВАНЫ шаблоном — меняется только логотип.
"""
import bpy, json, math, os, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
prep, out = argv[0], argv[1]
start = int(argv[2]) if len(argv) > 2 else 1
end = int(argv[3]) if len(argv) > 3 else 0
samples = int(argv[4]) if len(argv) > 4 else 16

# ---------------- fixed template parameters ----------------
FPS = int(os.environ.get('LOGO3D_FPS', 60)); FRAMES = FPS * 8   # 8 s
RES = tuple(int(v) for v in os.environ.get('LOGO3D_RES', '3840x2160').split('x'))
ENGINE = os.environ.get('LOGO3D_ENGINE', 'CYCLES')   # CYCLES (4K master) or EEVEE (fast Full HD)
FRAME_W = 7.2                     # orthographic camera: world width of the frame
MAX_W, MAX_H = 0.45, 0.50         # logo fits into 45% of frame width / 50% of frame height, proportions kept
BOX_W, BOX_H = FRAME_W * MAX_W, FRAME_W * 9 / 16 * MAX_H
DEPTH = 0.06                      # extrude (half thickness)
BEVEL = 0.0115
CAM_DIST = 17.0
FRONT_SHADE = 0.28                # how much the face darkens when turned (3D read); 0 when facing camera

if end <= 0: end = FRAMES
C = json.load(open(os.path.join(prep, 'contours.json')))
meta = json.load(open(os.path.join(prep, 'meta.json')))
W, H = C['w'], C['h']
s = min(BOX_W / W, BOX_H / H)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# ---------------- logo geometry ----------------
cu = bpy.data.curves.new('logo', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
cu.extrude = DEPTH; cu.bevel_depth = BEVEL; cu.bevel_resolution = 4; cu.resolution_u = 1
for loop in C['loops']:
    sp = cu.splines.new('POLY'); sp.points.add(len(loop) - 1)
    for i, (px, py) in enumerate(loop):
        sp.points[i].co = ((px - W / 2) * s, -(py - H / 2) * s, 0, 1)
    sp.use_cyclic_u = True; sp.use_smooth = True
tmp = bpy.data.objects.new('logo_curve', cu); sc.collection.objects.link(tmp)
cu.materials.append(None)
dg = bpy.context.evaluated_depsgraph_get()
me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
sc.collection.objects.unlink(tmp)
for pl in me.polygons: pl.use_smooth = abs(pl.normal.z) < 0.995   # caps flat, bevel/sides smooth
try:
    me.use_auto_smooth = True; me.auto_smooth_angle = math.radians(30)
except AttributeError:
    pass
logo = bpy.data.objects.new('logo', me); sc.collection.objects.link(logo)
logo.rotation_euler = (math.pi / 2, 0, 0)          # stand up, face -Y (camera)
pivot = bpy.data.objects.new('pivot', None); sc.collection.objects.link(pivot)
logo.parent = pivot

# ---------------- material ----------------
img = bpy.data.images.load(os.path.join(prep, 'texture.png')); img.colorspace_settings.name = 'sRGB'
mat = bpy.data.materials.new('logo'); mat.use_nodes = True
nt = mat.node_tree; N = nt.nodes; Lk = nt.links; N.clear()
o = N.new('ShaderNodeOutputMaterial')
tc = N.new('ShaderNodeTexCoord')
mp = N.new('ShaderNodeMapping'); mp.vector_type = 'POINT'
mp.inputs['Scale'].default_value = (1 / (W * s), 1 / (H * s), 1); mp.inputs['Location'].default_value = (0.5, 0.5, 0)
# mapping applies scale then translation
Lk.new(tc.outputs['Object'], mp.inputs['Vector'])
tex = N.new('ShaderNodeTexImage'); tex.image = img; tex.extension = 'EXTEND'; tex.interpolation = 'Cubic'
Lk.new(mp.outputs['Vector'], tex.inputs['Vector'])
# face (front/back): exact original colours via emission, gently darker when turned away
lw = N.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.5
fm = N.new('ShaderNodeMath'); fm.operation = 'MULTIPLY_ADD'
fm.inputs[1].default_value = -FRONT_SHADE; fm.inputs[2].default_value = 1.0
Lk.new(lw.outputs['Facing'], fm.inputs[0])
em = N.new('ShaderNodeEmission'); Lk.new(tex.outputs['Color'], em.inputs['Color']); Lk.new(fm.outputs[0], em.inputs['Strength'])
# sides: noise-free soft shading computed from the world normal (fixed virtual light, no speculars)
sc_col = [c * 0.78 for c in meta['side']]
geo = N.new('ShaderNodeNewGeometry')
def lam(vec, w):
    d = N.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; d.inputs[1].default_value = Vector(vec).normalized()
    Lk.new(geo.outputs['Normal'], d.inputs[0])
    m = N.new('ShaderNodeMath'); m.operation = 'MULTIPLY_ADD'; m.use_clamp = False
    Lk.new(d.outputs['Value'], m.inputs[0]); m.inputs[1].default_value = w; m.inputs[2].default_value = 0
    c = N.new('ShaderNodeMath'); c.operation = 'MAXIMUM'; Lk.new(m.outputs[0], c.inputs[0]); c.inputs[1].default_value = 0
    return c
k1 = lam((-0.55, -0.75, 0.45), 0.42); k2 = lam((0.7, -0.4, -0.25), 0.16)
ad = N.new('ShaderNodeMath'); ad.operation = 'ADD'; Lk.new(k1.outputs[0], ad.inputs[0]); Lk.new(k2.outputs[0], ad.inputs[1])
ad2 = N.new('ShaderNodeMath'); ad2.operation = 'ADD'; Lk.new(ad.outputs[0], ad2.inputs[0]); ad2.inputs[1].default_value = 0.46
SIDE_K = 0.78   # sides = colour of the adjacent logo edge, darker
sk = N.new('ShaderNodeMath'); sk.operation = 'MULTIPLY'; Lk.new(ad2.outputs[0], sk.inputs[0]); sk.inputs[1].default_value = SIDE_K
side = N.new('ShaderNodeEmission'); Lk.new(tex.outputs['Color'], side.inputs['Color']); Lk.new(sk.outputs[0], side.inputs['Strength'])
# blend by object-space normal: caps have |n.z| ~ 1
sep = N.new('ShaderNodeSeparateXYZ'); Lk.new(tc.outputs['Normal'], sep.inputs['Vector'])
ab = N.new('ShaderNodeMath'); ab.operation = 'ABSOLUTE'; Lk.new(sep.outputs['Z'], ab.inputs[0])
mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.6; mr.inputs['From Max'].default_value = 0.95
Lk.new(ab.outputs[0], mr.inputs['Value'])
mix = N.new('ShaderNodeMixShader')
Lk.new(mr.outputs['Result'], mix.inputs['Fac']); Lk.new(side.outputs['Emission'], mix.inputs[1]); Lk.new(em.outputs['Emission'], mix.inputs[2])
Lk.new(mix.outputs['Shader'], o.inputs['Surface'])
me.materials.clear(); me.materials.append(mat)

# ---------------- lighting: all shading is emissive/analytic (clean, no noise, no harsh highlights) ----------------
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True
wd.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0

# ---------------- static camera ----------------
cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'; cd.ortho_scale = FRAME_W   # no perspective -> no zoom while rotating
cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam)
cam.location = (0, -CAM_DIST, 0); cam.rotation_euler = (math.pi / 2, 0, 0); sc.camera = cam

# ---------------- 360° linear, seamless (frame 481 == frame 1) ----------------
sc.render.fps = FPS; sc.frame_start = 1; sc.frame_end = FRAMES
pivot.rotation_euler = (0, 0, 0); pivot.keyframe_insert('rotation_euler', index=2, frame=1)
pivot.rotation_euler = (0, 0, 2 * math.pi); pivot.keyframe_insert('rotation_euler', index=2, frame=FRAMES + 1)
for fc in pivot.animation_data.action.fcurves:
    for k in fc.keyframe_points: k.interpolation = 'LINEAR'

# ---------------- render ----------------
r = sc.render
if ENGINE == 'EEVEE':
    r.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = samples
    sc.eevee.use_bloom = False; sc.eevee.use_ssr = False; sc.eevee.use_gtao = False
    r.filter_size = 1.5
r.engine = r.engine if ENGINE == 'EEVEE' else 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
sc.cycles.use_adaptive_sampling = False
sc.cycles.use_denoising = False
sc.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'; sc.cycles.filter_width = 1.5
sc.cycles.max_bounces = 4
r.resolution_x, r.resolution_y = RES; r.resolution_percentage = 100
r.film_transparent = True
r.use_border = True; r.use_crop_to_border = False
r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = 0.24, 0.76, 0.22, 0.78
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.image_settings.compression = 15
r.threads_mode = 'AUTO'
r.use_persistent_data = True   # keep scene in memory between frames (faster batch)
os.makedirs(out, exist_ok=True)
for f in range(start, end + 1):
    sc.frame_set(f)
    r.filepath = os.path.join(out, f'{f:04d}.png')
    bpy.ops.render.render(write_still=True)
