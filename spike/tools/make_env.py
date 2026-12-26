"""Cyberspace spike: an environment of our own, the game's light turned off.

Usage: make_env.py <24h_cyberspace_v002.envparam json> <out json>

Starts from the game's own cyberspace environment (base\\weather\\24h_basic\\24h_cyberspace_v002.envparam),
which already has no fog, a fixed exposure (the camera is not automated) and a far plane of 600 m.
Ours: the sun, the moon, the sky's colour and its light all black at every hour, no stars, no
cirrus, and the far plane out at 20 km so a sky dome and a floor of our own are drawn.
"""
import sys, json, copy

src = json.load(open(sys.argv[1], encoding="utf-8"))
params = src["Data"]["RootChunk"]["renderAreaSettings"]["areaParameters"]
by_type = {}
for h in params:
    by_type.setdefault(h["Data"]["$type"], []).append(h["Data"])

atmo = by_type["AtmosphereAreaSettings"][0]
light = by_type["LightAreaSettings"][0]
cam = by_type["CameraAreaSettings"][0]
cloud = by_type["CloudAreaSettings"][0]

# A curve over the day with one point is a constant. The file's own curves are the pattern.
number_curve = atmo["moonGlowIntensity"]
colour_curve = atmo["skydomeColor"]


def number(v):
    c = copy.deepcopy(number_curve)
    c["Elements"] = [{"Point": 12, "Value": v}]
    return c


def black():
    c = copy.deepcopy(colour_curve)
    c["Elements"] = [{"Point": 12, "Value": {"$type": "HDRColor", "Alpha": 0, "Blue": 0, "Green": 0, "Red": 0}}]
    return c


done = []
for owner, name in ((atmo, "sunColor"), (atmo, "moonColor"), (atmo, "skydomeColor"), (atmo, "skylightColor"), (light, "sunColor"), (light, "moonColor")):
    owner[name] = black()
    done.append(name)
for owner, name in ((atmo, "moonGlowIntensity"), (atmo, "starMapIntensity"), (atmo, "galaxyIntensity"), (light, "sunSize"), (light, "moonSize"), (cloud, "cloudCirrusOpacity")):
    owner[name] = number(0)
    done.append(name)
cam["cameraFarPlane"] = 20000
done.append("cameraFarPlane 20000")
print("camera:", {k: cam[k] for k in ("ISO", "automated", "fStop", "shutterTime", "cameraNearPlane", "cameraFarPlane")})
json.dump(src, open(sys.argv[2], "w", encoding="utf-8", newline=""))
print("set:", ", ".join(done))
