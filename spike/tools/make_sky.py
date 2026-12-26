"""Cyberspace spike: a baked sky for the game's sky hemisphere, and a floor with grid lines.

Usage: make_sky.py <float xbm json template> <hemisphere.mesh json> <mikoshi floor mesh json> <out dir>

The game's sky hemisphere (base\\fx\\meshes\\sky\\hemisphere.mesh) carries base\\materials\\skybox.mt,
whose textures are DiffuseDayTime and DiffuseNightTime. Both are set to one baked sky of ours: dark,
a glow along the horizon, a brighter patch where a sun has just set, and stars. How the dome's
texture lies on it is not read, so the sky is written twice: sky_a with the horizon in the
texture's last rows, sky_b with it in the first rows. One of the two will be the right way up.

The floor is the polished floor of the first spike with an emissive grid texture (metal_base's
Emissive, EmissiveColor and EmissiveEV, as the game's glowing sphere uses them).
"""
import sys, json, math, random, struct, base64, copy, os

SIZE = 512
random.seed(5150)
tpl_file, dome_file, floor_file, out = sys.argv[1:5]
os.makedirs(out, exist_ok=True)


def texture(name, pixel):
    """pixel(col, row) -> (r, g, b); row 0 is the texture's first row."""
    data = bytearray()
    for row in range(SIZE):
        for col in range(SIZE):
            r, g, b = pixel(col, row)
            data += struct.pack("<4f", r, g, b, 1.0)
    j = copy.deepcopy(TPL)
    j["Data"]["RootChunk"]["renderTextureResource"]["renderResourceBlobPC"]["Data"]["textureData"]["Bytes"] = base64.b64encode(bytes(data)).decode("ascii")
    json.dump(j, open(os.path.join(out, name + ".xbm.json"), "w", encoding="utf-8", newline=""))


TPL = json.load(open(tpl_file, encoding="utf-8"))

# The sky, by height h (0 at the horizon, 1 at the top) and turn u (0 to 1 around).
STARS = {}
for _ in range(2200):
    STARS[(random.randrange(SIZE), random.randrange(SIZE))] = random.uniform(0.25, 1.6)
SUN_AT = 0.25  # the turn where the sun went down


def sky(u, h, star):
    base = (0.004, 0.006, 0.016)
    glow = math.exp(-h / 0.07)  # the band along the horizon
    du = min(abs(u - SUN_AT), 1 - abs(u - SUN_AT))
    sun = math.exp(-(du / 0.09) ** 2) * math.exp(-h / 0.16)  # the afterglow where the sun set
    r = base[0] + 0.55 * glow + 1.6 * sun
    g = base[1] + 0.10 * glow + 0.55 * sun
    b = base[2] + 0.42 * glow + 0.18 * sun
    if star and h > 0.12:
        r += star; g += star; b += star * 1.1
    return r, g, b


texture("sky_a", lambda c, row: sky(c / SIZE, 1 - row / (SIZE - 1), STARS.get((c, row))))
texture("sky_b", lambda c, row: sky(c / SIZE, row / (SIZE - 1), STARS.get((c, row))))

# The grid: a line every 16 pixels, two pixels wide, on black.
texture("grid", lambda c, row: (1.0, 1.0, 1.0) if c % 16 < 2 or row % 16 < 2 else (0.0, 0.0, 0.0))


def ref(path):
    return {"DepotPath": {"$type": "ResourcePath", "$storage": "string", "$value": path}, "Flags": "Default"}


# The same skies dimmer: the sky material has no brightness of its own, and by day the game's
# exposure makes the full ones blinding. 30%, 8% and 2% of each.
DIM = {"30": 0.30, "8": 0.08, "2": 0.02}
for tag, k in DIM.items():
    texture("sky_a" + tag, lambda c, row, k=k: tuple(v * k for v in sky(c / SIZE, 1 - row / (SIZE - 1), STARS.get((c, row)))))
    texture("sky_b" + tag, lambda c, row, k=k: tuple(v * k for v in sky(c / SIZE, row / (SIZE - 1), STARS.get((c, row)))))

for name in ["sky_a", "sky_b"] + ["sky_" + s + t for s in "ab" for t in DIM]:
    dome = json.load(open(dome_file, encoding="utf-8"))
    mats = dome["Data"]["RootChunk"]["preloadLocalMaterialInstances"]
    assert len(mats) == 1, len(mats)
    tex = "mod\\cyberspike\\" + name + ".xbm"
    mats[0]["Data"]["values"] = [
        {"$type": "rRef:ITexture", "DiffuseDayTime": ref(tex)},
        {"$type": "rRef:ITexture", "DiffuseNightTime": ref(tex)},
        {"$type": "Float", "AdditiveAlphaBlend": 0},
    ]
    json.dump(dome, open(os.path.join(out, name + ".mesh.json"), "w", encoding="utf-8", newline=""))

# The sky on a material whose brightness is known (2026-12-18): under the dark environment's
# hand-set camera skybox.mt came out white above the horizon band at 8% and at 2% alike. Here
# the same dome carries metal_base, black but for its Emissive texture (sky B, the right way up),
# at three strengths.
for tag, ev in (("m3", -3), ("0", 0), ("3", 3)):
    dome = json.load(open(dome_file, encoding="utf-8"))
    mat = dome["Data"]["RootChunk"]["preloadLocalMaterialInstances"][0]["Data"]
    mat["baseMaterial"]["DepotPath"]["$value"] = "engine\\materials\\metal_base.remt"
    mat["values"] = [
        {"$type": "Vector4", "BaseColorScale": {"$type": "Vector4", "W": 0, "X": 0, "Y": 0, "Z": 0}},
        {"$type": "Color", "EmissiveColor": {"$type": "Color", "Alpha": 255, "Blue": 255, "Green": 255, "Red": 255}},
        {"$type": "Float", "EmissiveEV": ev},
        {"$type": "rRef:ITexture", "Emissive": ref("mod\\cyberspike\\sky_b.xbm")},
    ]
    json.dump(dome, open(os.path.join(out, "sky_e" + tag + ".mesh.json"), "w", encoding="utf-8", newline=""))

floor = json.load(open(floor_file, encoding="utf-8"))
mats = floor["Data"]["RootChunk"]["preloadLocalMaterialInstances"]
print("floor: local materials", len(mats), "base", mats[0]["Data"]["baseMaterial"]["DepotPath"]["$value"])
mats[0]["Data"]["values"] = [
    {"$type": "Float", "MetalnessBias": 1},
    {"$type": "rRef:ITexture", "Roughness": ref("engine\\textures\\editor\\black.xbm")},
    {"$type": "Float", "RoughnessBias": 0.08},
    {"$type": "Vector4", "BaseColorScale": {"$type": "Vector4", "W": 0, "X": 0.4, "Y": 0.4, "Z": 0.4}},
    {"$type": "Color", "EmissiveColor": {"$type": "Color", "Alpha": 255, "Blue": 255, "Green": 200, "Red": 40}},
    {"$type": "Float", "EmissiveEV": 3},
    {"$type": "rRef:ITexture", "Emissive": ref("mod\\cyberspike\\grid.xbm")},
]
json.dump(floor, open(os.path.join(out, "floor_grid.mesh.json"), "w", encoding="utf-8", newline=""))
print("written: sky_a, sky_b and grid textures, sky_a and sky_b domes, floor_grid")
