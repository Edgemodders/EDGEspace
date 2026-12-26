"""Cyberspace spike: an entity of our own that draws the test cloud as the game's entity draws its clouds.
Usage: make_ent.py <q110_cyberspace_point_cloud.ent json> <out json>
Keeps the game's effect spawner and one cloud component (its name kept, so the reveal effects still find it),
pointed at our mesh, at scale 1, with 4096 instances (64 quads each: 262,144 points)."""
import sys, json

src = json.load(open(sys.argv[1], encoding="utf-8"))
root = src["Data"]["RootChunk"]
comps = root["components"]
spawner = comps[0]
cloud = next(c for c in comps if c.get("name", {}).get("$value") == "Cyberparticles04")
print("spawner", spawner["$type"], "cloud", cloud["$type"])
print("localTransform", json.dumps(cloud["localTransform"])[:400])
print("parentTransform", json.dumps(cloud["parentTransform"])[:400])

def find_handle(node, hid):
    """The object that defines a handle id (the first place it is written out in full)."""
    if isinstance(node, dict):
        if node.get("HandleId") == hid and "Data" in node:
            return node
        for v in node.values():
            r = find_handle(v, hid)
            if r is not None:
                return r
    elif isinstance(node, list):
        for v in node:
            r = find_handle(v, hid)
            if r is not None:
                return r
    return None

ref = cloud["parentTransform"].get("HandleRefId")
if ref is not None:
    d = find_handle(src, ref)
    print("binding", json.dumps(d)[:500])
    # The game binds each cloud to its Transform_Reset component, which this entity leaves out: bind to the entity.
    cloud["parentTransform"] = None
for axis in ("x", "y", "z"):
    cloud["localTransform"]["Position"][axis]["Bits"] = 0
root["resolvedDependencies"] = [{"DepotPath": {"$type": "ResourcePath", "$storage": "string", "$value": "mod\\cyberspike\\cloud.mesh"}, "Flags": "Soft"}]
cloud["mesh"]["DepotPath"]["$value"] = "mod\\cyberspike\\cloud.mesh"
cloud["meshAppearance"]["$value"] = "default"
cloud["visualScale"] = {"$type": "Vector3", "X": 1, "Y": 1, "Z": 1}
cloud["numInstances"] = 4096
root["components"] = [spawner, cloud]
print("resolvedDependencies", json.dumps(root.get("resolvedDependencies"))[:600])
json.dump(src, open(sys.argv[2], "w", encoding="utf-8", newline=""))
print("written", sys.argv[2])
