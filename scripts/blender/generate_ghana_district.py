# Blender 4.x+ | RAP LIFE — Ghana street district generator
# Run: blender --background --python scripts/blender/generate_ghana_district.py
# Or open Blender > Scripting > Open this file > Run Script.
#
# Creates a reusable, modular Accra-inspired commercial street test district.
# Scale: 1 Blender unit = 1 metre. Forward street axis = +Y.
# Output: public/assets/world/ghana/accra_street_district.glb
#         public/assets/world/ghana/accra_street_district.blend

import bpy
import math
import os
from mathutils import Vector

# ---------- paths / scene ----------
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "public", "assets", "world", "ghana")
os.makedirs(OUT_DIR, exist_ok=True)
GLB_PATH = os.path.join(OUT_DIR, "accra_street_district.glb")
BLEND_PATH = os.path.join(OUT_DIR, "accra_street_district.blend")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials):
    for block in list(datablocks):
        if block.users == 0:
            datablocks.remove(block)

scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1.0
scene.render.engine = "BLENDER_EEVEE_NEXT"
scene.render.resolution_x = 1280
scene.render.resolution_y = 720
scene.render.resolution_percentage = 70

# ---------- collections ----------
def collection(name):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c

COL = {
    "ground": collection("01_Ground_Roads"),
    "buildings": collection("02_Buildings"),
    "shops": collection("03_Shopfronts_Signs"),
    "street": collection("04_Street_Furniture"),
    "vegetation": collection("05_Vegetation"),
    "lighting": collection("06_Lighting_Cameras"),
}

def move_to(obj, group):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    COL[group].objects.link(obj)
    return obj

# ---------- materials ----------
def mat(name, color, roughness=0.82, metallic=0.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    bs = m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*color, 1.0)
    bs.inputs["Roughness"].default_value = roughness
    bs.inputs["Metallic"].default_value = metallic
    return m

M = {
    "asphalt": mat("Road | weathered charcoal", (0.105, 0.115, 0.12)),
    "concrete": mat("Pavement | warm concrete", (0.43, 0.42, 0.38)),
    "kerb": mat("Kerb | pale concrete", (0.63, 0.60, 0.53)),
    "sand": mat("Dust | red laterite", (0.42, 0.22, 0.12)),
    "cream": mat("Wall | sun-faded cream", (0.72, 0.62, 0.47)),
    "ochre": mat("Wall | ochre", (0.62, 0.34, 0.16)),
    "mint": mat("Wall | faded mint", (0.40, 0.55, 0.45)),
    "blue": mat("Wall | coastal blue", (0.28, 0.43, 0.53)),
    "white": mat("Wall | chalk white", (0.78, 0.75, 0.67)),
    "roof": mat("Roof | aged corrugated metal", (0.20, 0.22, 0.22), 0.68, 0.28),
    "dark": mat("Metal | dark", (0.075, 0.085, 0.09), 0.55, 0.55),
    "glass": mat("Glass | deep blue", (0.035, 0.12, 0.17), 0.24, 0.25),
    "wood": mat("Timber | dark brown", (0.22, 0.12, 0.065)),
    "sign_red": mat("Sign | faded red", (0.52, 0.075, 0.045)),
    "sign_green": mat("Sign | Ghana green", (0.035, 0.29, 0.12)),
    "sign_yellow": mat("Sign | warm yellow", (0.92, 0.58, 0.08)),
    "white_paint": mat("Road marking | off white", (0.78, 0.76, 0.68)),
    "leaf": mat("Leaves | tropical green", (0.12, 0.27, 0.12)),
    "trunk": mat("Tree trunk", (0.22, 0.12, 0.06)),
    "water": mat("Water tank | black plastic", (0.035, 0.045, 0.05)),
}

def cube(name, loc, scale, material, group="street", bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if material:
        o.data.materials.append(material)
    if bevel:
        mod = o.modifiers.new("Small softened edges", "BEVEL")
        mod.width = bevel
        mod.segments = 1
        mod.affect = "EDGES"
        o.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    return move_to(o, group)

def cylinder(name, loc, radius, depth, material, group="street", vertices=8):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(material)
    return move_to(o, group)

def text_obj(body, loc, size, material, rotation=(math.pi/2, 0, 0), group="shops"):
    cu = bpy.data.curves.new("Sign lettering", "FONT")
    cu.body = body
    cu.size = size
    cu.extrude = 0.006
    ob = bpy.data.objects.new("Lettering | " + body, cu)
    COL[group].objects.link(ob)
    ob.location = loc
    ob.rotation_euler = rotation
    ob.data.materials.append(material)
    return ob

# ---------- street shell: 60 m x 60 m test tile ----------
cube("District base", (0, 0, -0.35), (60, 60, 0.7), M["sand"], "ground")
cube("Main asphalt carriageway", (0, 0, 0.02), (12, 60, 0.12), M["asphalt"], "ground")
for side in (-1, 1):
    x = side * 7.5
    cube("Raised pavement", (x, 0, 0.12), (3, 60, 0.24), M["concrete"], "ground")
    cube("Kerb edge", (side * 6.08, 0, 0.18), (0.22, 60, 0.34), M["kerb"], "ground")
    # narrow open drain, common along older roadside stretches
    cube("Open roadside drain", (side * 9.25, 0, 0.025), (0.65, 60, 0.09), M["dark"], "ground")
    for y in range(-27, 30, 6):
        cube("Drain cover slab", (side * 9.25, y, 0.10), (0.72, 1.0, 0.12), M["kerb"], "ground")

# Dashed centre line and faded edge markings
for y in range(-27, 30, 6):
    cube("Faded centre dash", (0, y, 0.095), (0.12, 2.8, 0.025), M["white_paint"], "ground")
for side in (-1, 1):
    cube("Road edge marking", (side * 5.65, 0, 0.095), (0.09, 60, 0.02), M["white_paint"], "ground")

# ---------- buildings ----------
def building(label, x, y, width, depth, height, wall, floors=2, roof_kind="sheet"):
    # Rear mass and simple parapet. Street-facing facade is toward x=0.
    cube(label + " main shell", (x, y, 0.22 + height/2), (width, depth, height), wall, "buildings", 0.06)
    # Ground-floor plinth
    cube(label + " plinth", (x, y, 0.55), (width + 0.04, depth + 0.04, 0.55), M["ochre"], "buildings", 0.025)
    # Roof slab / corrugated sheet cap
    cube(label + " roof cap", (x, y, 0.22 + height + 0.16), (width + 0.3, depth + 0.3, 0.32), M["roof"], "buildings")
    # Front awning on shop buildings
    front_x = x - (width/2 + 0.45) if x > 0 else x + (width/2 + 0.45)
    cube(label + " shop awning", (front_x, y, 3.25), (0.95, depth * 0.72, 0.16), M["sign_red"], "shops")
    # Windows, facing road; each is a small framed dark inset
    face_x = x - width/2 - 0.025 if x > 0 else x + width/2 + 0.025
    for floor in range(max(1, floors - 1)):
        z = 2.0 + floor * 2.7
        for yy in (y - depth*0.26, y + depth*0.26):
            cube(label + " window frame", (face_x, yy, z), (0.09, 1.15, 1.25), M["dark"], "buildings")
            cube(label + " glass", (face_x - (0.055 if x > 0 else -0.055), yy, z), (0.035, 0.92, 0.98), M["glass"], "buildings")
    # Entrance / shutter
    cube(label + " roller shutter", (face_x, y, 1.55), (0.12, 2.0, 2.15), M["dark"], "shops")
    for k in range(7):
        cube(label + " shutter rib", (face_x - (0.07 if x > 0 else -0.07), y, 0.62 + k*0.27),
             (0.035, 1.92, 0.035), M["roof"], "shops")
    # Water tank and service box on roof
    cylinder(label + " rooftop water tank", (x + width*0.22, y + depth*0.18, 0.22 + height + 1.0),
             0.75, 1.35, M["water"], "buildings", 10)
    cube(label + " rooftop service unit", (x - width*0.2, y - depth*0.18, 0.22 + height + 0.55),
         (1.0, 0.8, 0.65), M["dark"], "buildings")

# Four buildings on each side, varying scale and wall colour
shops = [
    ("MAMA ESI CHOP BAR", -1, -1, 8.0, 8.0, 6.8, "ochre", "MAMA ESI'S", "CHOP BAR"),
    ("MOBILE MONEY", 1, -1, 7.5, 8.0, 7.2, "mint", "MOBILE MONEY", "CASH IN • CASH OUT"),
    ("PROVISION STORE", -1, 1, 8.5, 8.5, 8.0, "cream", "PROVISIONS", "COLD DRINKS"),
    ("BARBER SHOP", 1, 1, 7.5, 8.0, 6.5, "blue", "BARBERING", "CUTS • FADE • STYLE"),
    ("PHONE ACCESSORIES", -1, 3, 7.0, 8.0, 7.0, "white", "PHONE ACCESSORIES", "CASES • CHARGERS"),
    ("FASHION BOUTIQUE", 1, 3, 8.0, 8.0, 7.5, "ochre", "KENTE & STREET", "FASHION"),
    ("COLD STORE", -1, 5, 7.5, 8.0, 6.5, "mint", "COLD STORE", "FROZEN FOODS"),
    ("RECORDING STUDIO", 1, 5, 9.0, 9.0, 8.5, "blue", "BASEMENT SOUND", "RECORDING STUDIO"),
]
wall_by_key = {k: M[k] for k in ("ochre", "mint", "cream", "blue", "white")}
for label, side, row, width, depth, height, wall_key, sign, sub in shops:
    # Place storefronts beyond pavement and drains, facing the road.
    x = side * 14.0
    y = -23 + row * 9.2
    building(label, x, y, width, depth, height, wall_by_key[wall_key], 2 if height < 7.5 else 3)
    # fascia board at the road-facing front
    fx = x - (width/2 + 0.08) if side > 0 else x + (width/2 + 0.08)
    board = cube(sign + " fascia", (fx, y, 3.45), (0.16, depth*0.8, 0.85), M["sign_green"] if "MONEY" in sign else M["sign_red"], "shops")
    # Text faces toward the road. Rotation gives lettering an outward-facing plane.
    rot = (math.pi/2, 0, math.pi/2 if side > 0 else -math.pi/2)
    text_obj(sign, (fx - (0.10 if side > 0 else -0.10), y - 1.8, 3.28), 0.48, M["white_paint"], rot)
    text_obj(sub, (fx - (0.11 if side > 0 else -0.11), y - 1.65, 2.88), 0.19, M["white_paint"], rot)

# ---------- street details ----------
# Utility poles and overhead wires: simple geometry, sparse to control draw calls.
for side in (-1, 1):
    for y in (-24, -6, 12, 27):
        x = side * 10.6
        cylinder("Concrete utility pole", (x, y, 5.1), 0.13, 10.0, M["concrete"], "street", 8)
        cube("Pole cross arm", (x, y, 9.0), (0.25, 1.5, 0.12), M["dark"], "street")
        # transformer box on selected poles
        if y in (-6, 27):
            cube("Pole transformer", (x, y, 7.4), (0.75, 0.65, 0.9), M["roof"], "street")
# Streetlight poles on alternating sides
for side, y in ((-1, -15), (1, 15)):
    x = side * 8.9
    cylinder("Streetlight pole", (x, y, 4.0), 0.075, 8.0, M["dark"], "street", 8)
    cube("Streetlight head", (x - side*0.55, y, 8.0), (1.2, 0.22, 0.18), M["sign_yellow"], "street")

# Low market stall and timber counter
cube("Roadside vendor stall counter", (-8.3, 5.0, 0.75), (1.4, 2.4, 1.2), M["wood"], "street")
cube("Vendor stall canopy", (-8.3, 5.0, 2.05), (2.2, 3.0, 0.16), M["sign_yellow"], "street")
for dx in (-0.9, 0.9):
    for dy in (-1.2, 1.2):
        cylinder("Stall canopy support", (-8.3+dx, 5.0+dy, 1.35), 0.045, 1.4, M["dark"], "street", 6)
# Plastic water drums and bins
for x, y in ((-9.7, -3.0), (9.8, 8.0), (8.8, -19.0)):
    cylinder("Plastic water barrel", (x, y, 0.75), 0.42, 1.25, M["water"], "street", 12)
# Concrete benches
for x, y in ((-8.2, -12.0), (8.2, 22.0)):
    cube("Concrete bench seat", (x, y, 0.62), (0.55, 1.8, 0.18), M["kerb"], "street")
    for yy in (y-0.65, y+0.65):
        cube("Bench support", (x, yy, 0.35), (0.45, 0.25, 0.55), M["concrete"], "street")

# ---------- tropical roadside trees ----------
for x, y in ((-10.7, -20), (10.7, -1), (-10.7, 17), (10.7, 26)):
    cylinder("Tree trunk", (x, y, 2.0), 0.22, 4.0, M["trunk"], "vegetation", 7)
    # Layered low-poly crowns
    for z, radius in ((3.8, 1.65), (4.8, 1.35), (5.6, 0.95)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=radius, location=(x, y, z))
        crown = move_to(bpy.context.object, "vegetation")
        crown.name = "Tropical tree crown"
        crown.data.materials.append(M["leaf"])

# ---------- scene presentation (not exported) ----------
world = bpy.data.worlds.new("Warm Accra daylight") if not bpy.data.worlds else bpy.data.worlds[0]
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.42, 0.53, 0.65, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
sun_data = bpy.data.lights.new("Soft Ghana afternoon sun", type="SUN")
sun = bpy.data.objects.new("Soft Ghana afternoon sun", sun_data)
COL["lighting"].objects.link(sun)
sun.rotation_euler = (math.radians(28), math.radians(-18), math.radians(-28))
sun_data.energy = 2.0
cam_data = bpy.data.cameras.new("District overview camera")
cam = bpy.data.objects.new("District overview camera", cam_data)
COL["lighting"].objects.link(cam)
cam.location = (47, -48, 38)
target = Vector((0, 0, 2))
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
cam_data.lens = 42
scene.camera = cam

# Viewport defaults
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type == "VIEW_3D":
        area.spaces.active.region_3d.view_distance = 75
        area.spaces.active.region_3d.view_location = (0, 0, 2)

# Export only the asset collections; omit camera and sun from the game GLB.
export_objects = []
for key in ("ground", "buildings", "shops", "street", "vegetation"):
    export_objects.extend(list(COL[key].objects))
bpy.ops.object.select_all(action="DESELECT")
for obj in export_objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = export_objects[0]
bpy.ops.export_scene.gltf(
    filepath=GLB_PATH,
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
    export_cameras=False,
    export_lights=False,
)
# Save editable authoring project with presentation camera / light.
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
print("RAP LIFE Ghana district generated:")
print("GLB:", GLB_PATH)
print("BLEND:", BLEND_PATH)
