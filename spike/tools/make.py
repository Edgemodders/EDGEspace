"""Cyberspace spike: write a test point cloud (position and colour textures) and a mesh that shows it.
Usage: make.py <position xbm json template> <triangle soup mesh json> <out dir for json>
Points are in metres, local to the spawned mesh, Z up; alpha 1 (as the game's own)."""
import sys, json, math, random, struct, base64, copy, os

N = 512 * 512
random.seed(2077)
pts = []  # (x, y, z, r, g, b)

def add(x, y, z, c):
    if len(pts) < N:
        pts.append((x, y, z, c[0], c[1], c[2]))

CYAN = (0.05, 0.55, 0.9)
WHITE = (0.9, 0.9, 0.9)
RED = (0.9, 0.08, 0.05)
ORANGE = (1.0, 0.45, 0.05)
GREEN = (0.1, 0.9, 0.3)
VIOLET = (0.6, 0.2, 0.95)

# floor: grid lines every 1 m inside a 25 m circle, a point every 6 cm
R = 25.0
for i in range(-25, 26):
    half = math.sqrt(max(R * R - i * i, 0))
    n = int(2 * half / 0.06)
    for k in range(n):
        t = -half + 2 * half * k / max(n - 1, 1)
        add(i, t, 0.0, CYAN)
        add(t, i, 0.0, CYAN)
# 8 pillars at 10 m, 6 m tall, 0.5 m radius; the north one (+Y) red, the east one (+X) green
for p in range(8):
    a = p * math.pi / 4
    cx, cy = 10 * math.sin(a), 10 * math.cos(a)
    col = RED if p == 0 else GREEN if p == 2 else WHITE
    for k in range(5000):
        b = random.random() * 2 * math.pi
        add(cx + 0.5 * math.cos(b), cy + 0.5 * math.sin(b), random.random() * 6, col)
# sphere, 2 m radius, centre 15 m north, 3 m up
for k in range(30000):
    u = random.uniform(-1, 1); b = random.random() * 2 * math.pi; s = math.sqrt(1 - u * u)
    add(2 * s * math.cos(b), 15 + 2 * s * math.sin(b), 3 + 2 * u, ORANGE)
# doorway 10 m south: 2 m wide, 3 m tall frame
for k in range(15000):
    t = random.random()
    side = random.randrange(3)
    j = random.uniform(-0.05, 0.05)
    if side == 0: add(-1 + j, -10, 3 * t, VIOLET)
    elif side == 1: add(1 + j, -10, 3 * t, VIOLET)
    else: add(-1 + 2 * t, -10, 3 + j, VIOLET)
# helix round V: 5 m radius, 0 to 8 m up, 4 turns
for k in range(20000):
    t = k / 20000
    a = t * 8 * math.pi
    add(5 * math.cos(a) + random.uniform(-0.03, 0.03), 5 * math.sin(a) + random.uniform(-0.03, 0.03), 8 * t, ORANGE)
# the rest: a dome of faint points at 30 m
while len(pts) < N:
    u = random.random(); b = random.random() * 2 * math.pi; s = math.sqrt(1 - u * u)
    add(30 * s * math.cos(b), 30 * s * math.sin(b), 30 * u, (0.25, 0.3, 0.45))

pos = b"".join(struct.pack("<4f", p[0], p[1], p[2], 1.0) for p in pts)
col = b"".join(struct.pack("<4f", p[3], p[4], p[5], 1.0) for p in pts)
out = sys.argv[3]
os.makedirs(out, exist_ok=True)
tpl = json.load(open(sys.argv[1], encoding="utf-8"))
for name, data in (("cloud_position", pos), ("cloud_color", col)):
    j = copy.deepcopy(tpl)
    j["Data"]["RootChunk"]["renderTextureResource"]["renderResourceBlobPC"]["Data"]["textureData"]["Bytes"] = base64.b64encode(data).decode("ascii")
    json.dump(j, open(os.path.join(out, name + ".xbm.json"), "w", encoding="utf-8", newline=""))

mesh = json.load(open(sys.argv[2], encoding="utf-8"))
m0 = mesh["Data"]["RootChunk"]["localMaterialBuffer"]["materials"][0]
done = []
for kv in m0["values"]:
    for k, v in kv.items():
        if k == "WorldPosTex":
            v["DepotPath"]["$value"] = "mod\\cyberspike\\cloud_position.xbm"; done.append(k)
        if k == "WorldColorTex":
            v["DepotPath"]["$value"] = "mod\\cyberspike\\cloud_color.xbm"; done.append(k)
json.dump(mesh, open(os.path.join(out, "cloud.mesh.json"), "w", encoding="utf-8", newline=""))
print("points", len(pts), "patched", done, "material 0 base", m0["baseMaterial"]["DepotPath"]["$value"])
