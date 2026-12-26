"""Cyberspace spike: floors from the game's 1 m plane.

Usage: make_floor.py <fx_plane_1x1 mesh json> <float xbm json template> <out dir>

The game's plane (base\\fx\\_meshes\\primitives\\fx_plane_1x1_vertex_color_1_alpha_1.mesh) is 1 m
square, flat, with its origin at its middle, and its first material is metal_base with no values.
Stretched at its spawn it is a floor of any size whose origin stays at the level's middle (the
Mikoshi floor's origin is at a corner, so stretched to 12 km its entity sat 9 km away from V, and
nothing of it was seen).

Three floors, each the plane with other values:
  plane_grid    polished and dark, with glowing cyan grid lines (grid_fine.xbm, 64 cells across)
  plane_mirror  polished metal, plain
  plane_glow    a faint even glow and nothing else: a floor that shows whatever the others do
"""
import sys, json, struct, base64, copy, os

SIZE = 512
plane_file, tpl_file, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)


def ref(path):
    return {"DepotPath": {"$type": "ResourcePath", "$storage": "string", "$value": path}, "Flags": "Default"}


def color(r, g, b):
    return {"$type": "Color", "Alpha": 255, "Blue": b, "Green": g, "Red": r}


# The fine grid: a one pixel line every 8 pixels, on black.
tpl = json.load(open(tpl_file, encoding="utf-8"))
data = bytearray()
for row in range(SIZE):
    for col in range(SIZE):
        v = 1.0 if col % 8 == 0 or row % 8 == 0 else 0.0
        data += struct.pack("<4f", v, v, v, 1.0)
tpl["Data"]["RootChunk"]["renderTextureResource"]["renderResourceBlobPC"]["Data"]["textureData"]["Bytes"] = base64.b64encode(bytes(data)).decode("ascii")
json.dump(tpl, open(os.path.join(out, "grid_fine.xbm.json"), "w", encoding="utf-8", newline=""))

# One cell of a grid, to be repeated: a line 3 pixels wide along two edges, on black. metal_base's
# LayerTile repeats the textures across the mesh, so the plane shows LayerTile cells a side
# whatever size it is stretched to (found 2026-12-18: one texture stretched over 12 km gave lines
# 23 m wide and 190 m apart).
data = bytearray()
for row in range(SIZE):
    for col in range(SIZE):
        v = 1.0 if col < 3 or row < 3 else 0.0
        data += struct.pack("<4f", v, v, v, 1.0)
tpl["Data"]["RootChunk"]["renderTextureResource"]["renderResourceBlobPC"]["Data"]["textureData"]["Bytes"] = base64.b64encode(bytes(data)).decode("ascii")
json.dump(tpl, open(os.path.join(out, "grid_cell.xbm.json"), "w", encoding="utf-8", newline=""))


def tiled(cells, ev):
    """Flat black, the grid its only light: `cells` cells a side, the glow at `ev`."""
    return [
        {"$type": "Vector4", "BaseColorScale": {"$type": "Vector4", "W": 0, "X": 0, "Y": 0, "Z": 0}},
        {"$type": "Color", "EmissiveColor": color(40, 200, 255)},
        {"$type": "Float", "EmissiveEV": ev},
        {"$type": "rRef:ITexture", "Emissive": ref("mod\\cyberspike\\grid_cell.xbm")},
        {"$type": "Float", "LayerTile": cells},
    ]


POLISH = [
    {"$type": "Float", "MetalnessBias": 1},
    {"$type": "rRef:ITexture", "Roughness": ref("engine\\textures\\editor\\black.xbm")},
    {"$type": "Float", "RoughnessBias": 0.08},
]
FLOORS = {
    "plane_grid": POLISH + [
        {"$type": "Vector4", "BaseColorScale": {"$type": "Vector4", "W": 0, "X": 0.4, "Y": 0.4, "Z": 0.4}},
        {"$type": "Color", "EmissiveColor": color(40, 200, 255)},
        {"$type": "Float", "EmissiveEV": 3},
        {"$type": "rRef:ITexture", "Emissive": ref("mod\\cyberspike\\grid_fine.xbm")},
    ],
    "plane_mirror": POLISH + [
        {"$type": "Vector4", "BaseColorScale": {"$type": "Vector4", "W": 0, "X": 1.6, "Y": 1.6, "Z": 1.6}},
    ],
    # Flat black with no shine (metal_base as it is: metalness 0, roughness 1), the grid its only light.
    "plane_black_grid": [
        {"$type": "Vector4", "BaseColorScale": {"$type": "Vector4", "W": 0, "X": 0, "Y": 0, "Z": 0}},
        {"$type": "Color", "EmissiveColor": color(40, 200, 255)},
        {"$type": "Float", "EmissiveEV": 3},
        {"$type": "rRef:ITexture", "Emissive": ref("mod\\cyberspike\\grid_fine.xbm")},
    ],
    "plane_black": [
        {"$type": "Vector4", "BaseColorScale": {"$type": "Vector4", "W": 0, "X": 0, "Y": 0, "Z": 0}},
    ],
    # At 12 km across: cells of 10, 50 and 100 m; the last a 10 m grid four times dimmer.
    "plane_tile1200": tiled(1200, 0),
    "plane_tile240": tiled(240, 0),
    "plane_tile120": tiled(120, 0),
    "plane_tile1200dim": tiled(1200, -2),
    "plane_glow": [
        {"$type": "Color", "EmissiveColor": color(20, 60, 110)},
        {"$type": "Float", "EmissiveEV": 1},
        {"$type": "rRef:ITexture", "Emissive": ref("engine\\textures\\editor\\white.xbm")},
    ],
}
src = json.load(open(plane_file, encoding="utf-8"))
first = src["Data"]["RootChunk"]["localMaterialBuffer"]["materials"][0]
first = first.get("Data", first)
print("the plane's first material:", first["baseMaterial"]["DepotPath"]["$value"], "values", len(first["values"]))
for name, values in FLOORS.items():
    mesh = copy.deepcopy(src)
    m = mesh["Data"]["RootChunk"]["localMaterialBuffer"]["materials"][0]
    m = m.get("Data", m)
    m["values"] = values
    json.dump(mesh, open(os.path.join(out, name + ".mesh.json"), "w", encoding="utf-8", newline=""))
print("written:", ", ".join(FLOORS), "and grid_fine")
