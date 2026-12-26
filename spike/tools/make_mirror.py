"""Cyberspace spike: a polished metal floor.
Usage: make_mirror.py <mikoshi_cs_prison_archi_floor_a.mesh json> <out json>
The game's floor mesh carries metal_base.remt with no values, which is matte grey (metalness 0, roughness 1).
This copy sets full metalness and a low roughness, to see points and the sun reflected."""
import sys, json

src = json.load(open(sys.argv[1], encoding="utf-8"))
root = src["Data"]["RootChunk"]
mats = root["preloadLocalMaterialInstances"]
print("local materials", len(mats), "base", mats[0]["Data"]["baseMaterial"]["DepotPath"]["$value"])
mats[0]["Data"]["values"] = [
    {"$type": "Float", "MetalnessBias": 1},
    {"$type": "rRef:ITexture", "Roughness": {"DepotPath": {"$type": "ResourcePath", "$storage": "string", "$value": "engine\\textures\\editor\\black.xbm"}, "Flags": "Default"}},
    {"$type": "Float", "RoughnessBias": 0.08},
    {"$type": "Vector4", "BaseColorScale": {"$type": "Vector4", "W": 0, "X": 1.6, "Y": 1.6, "Z": 1.6}},
]
json.dump(src, open(sys.argv[2], "w", encoding="utf-8", newline=""))
print("written")
