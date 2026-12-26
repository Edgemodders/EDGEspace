"""Cyberspace spike: an environment of our own, the game's light turned off.

Usage: make_env.py <24h_cyberspace_v002.envparam json> <out json> [--sun R,G,B [--turn degrees]]

Starts from the game's own cyberspace environment (base\\weather\\24h_basic\\24h_cyberspace_v002.envparam),
which already has no fog, a fixed exposure (the camera is not automated) and a far plane of 600 m.
Ours: the sun, the moon, the sky's colour and its light all black at every hour, no stars, no
cirrus, and the far plane out at 20 km so a sky dome and a floor of our own are drawn.

--sun (2026-12-25) keeps the game's directional light on, in that colour (0 to 1, linear), with no
disc and a black sky. The colour's Alpha is the light's strength: in the game's weather files it
follows the day (cloudy: 0 at night, 0.0115 at noon) and the weather (heavy clouds 0.004, rain 0),
and the game's cyberspace file has it at 0, so its white sun gives no light. Our camera is about 13
stops more sensitive than the game's by day (ISO 6400, f/2, 1/15 against ISO 35, f/3, 1/300), so a
cloudy noon would be about 0.0000014 here. The right strength is for the test, so the clock chooses
it: steps of 4 times, one each half hour from 10:00 (SUN_STEPS), dark at other hours.
--turn sets sunRotationOffset, which none of the game's files uses.
"""
import sys, json, copy

args = sys.argv[1:]
options = {}
while "--sun" in args or "--turn" in args:
    i = min(args.index(o) for o in ("--sun", "--turn") if o in args)
    options[args[i]] = args[i + 1]
    del args[i:i + 2]
SUN_STEPS = [2.5e-7 * 4 ** k for k in range(9)]  # 10:00, 10:30, ... 14:00: 0.00000025 to 0.0164

src = json.load(open(args[0], encoding="utf-8"))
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
if "--sun" in options:
    r, g, b = (float(x) for x in options["--sun"].split(","))
    colour = lambda a: {"$type": "HDRColor", "Alpha": a, "Blue": b, "Green": g, "Red": r}
    points = [(9.7, 0)]
    for k, a in enumerate(SUN_STEPS):
        points += [(9.8 + k / 2, a), (10.2 + k / 2, a)]
    points.append((14.3, 0))
    light["sunColor"]["Elements"] = [{"Point": round(p, 2), "Value": colour(a)} for p, a in points]
    done.append("sunlight " + options["--sun"])
if "--turn" in options:
    light["sunRotationOffset"] = number(float(options["--turn"]))
    done.append("turned " + options["--turn"])
cam["cameraFarPlane"] = 20000
done.append("cameraFarPlane 20000")
print("camera:", {k: cam[k] for k in ("ISO", "automated", "fStop", "shutterTime", "cameraNearPlane", "cameraFarPlane")})
json.dump(src, open(args[1], "w", encoding="utf-8", newline=""))
print("set:", ", ".join(done))
