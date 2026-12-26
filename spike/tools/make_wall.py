"""Cyberspace spike: a copy of the game's Blackwall entity whose parts are also on the Default render layer.
Usage: make_wall.py <q110_blackwall.ent json> <out json>
The game's parts are on the layer Cyberspace only, and drew nothing outside the game's cyberspace scenes."""
import sys, json

src = json.load(open(sys.argv[1], encoding="utf-8"))
root = src["Data"]["RootChunk"]
n = 0
for c in root["components"]:
    mask = c.get("renderSceneLayerMask")
    print(c["$type"], c.get("name", {}).get("$value"), "layer", mask, "mesh", (c.get("mesh") or {}).get("DepotPath", {}).get("$value"))
    if mask == "Cyberspace":
        c["renderSceneLayerMask"] = "Default, Cyberspace"
        n += 1
json.dump(src, open(sys.argv[2], "w", encoding="utf-8", newline=""))
print("changed", n, "of", len(root["components"]))
