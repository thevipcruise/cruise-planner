# -*- coding: utf-8 -*-
"""지도(mapdata.js) 만들기 — 해안선 = Natural Earth 1:50m(퍼블릭 도메인), 뱃길 = searoute-py(Apache-2.0, github.com/genthalili/searoute-py)
  python tools/make_map.py ports.json ne_50m_land.geojson mapdata.js
좌표는 메르카토르 도 단위 ×100 정수. 뱃길은 처음 점 + 차이값. 거리는 해리."""
import sys, json, math, itertools, warnings
warnings.filterwarnings("ignore")
import searoute as sr
from shapely.geometry import shape, box, LineString
from shapely.ops import unary_union
D = json.load(open(sys.argv[1], encoding="utf8")); P = D["ports"]
def my(lat): return math.degrees(math.log(math.tan(math.pi/4+math.radians(lat)/2)))
def xy(lon, lat): return round(lon*100), round(-my(lat)*100)
def nm(a, b):
    la, lb = math.radians(a[1]), math.radians(b[1]); dl = math.radians(b[0]-a[0])
    h = math.sin((lb-la)/2)**2+math.cos(la)*math.cos(lb)*math.sin(dl/2)**2
    return 3440.065*2*math.asin(math.sqrt(h))
BOX = {"A": (92, -14, 152, 48), "M": (-8, 30, 36, 48), "L": (-142, 45, -118, 62), "C": (-92, 9, -58, 32), "N": (-4, 51, 32, 65)}
TOL = {"A": .07, "M": .04, "L": .03, "C": .04, "N": .035}
land = [shape(f["geometry"]).buffer(0) for f in json.load(open(sys.argv[2], encoding="utf8"))["features"]]
out = {}
for g, b in BOX.items():
    m = unary_union([x.intersection(box(*b)) for x in land if x.intersects(box(*b))]).simplify(TOL[g])
    s = []
    for poly in (m.geoms if hasattr(m, "geoms") else [m]):
        if poly.is_empty or poly.geom_type != "Polygon" or poly.area < TOL[g]**2*3: continue
        for ring in [poly.exterior]+[r for r in poly.interiors]:
            pts = [xy(*c) for c in ring.coords]; d = "M%d %d" % pts[0]; px, py = pts[0]
            for x, y in pts[1:-1]:
                if (x, y) != (px, py): d += "l%d %d" % (x-px, y-py); px, py = x, y
            s.append(d+"z")
    out[g] = "".join(s)
pairs = set()
for v in D["regions"].values(): pairs |= {tuple(sorted(p)) for p in itertools.combinations(v, 2)}
for r in D["routes"]:
    q = [c for c in r if c != "-"]; pairs |= {tuple(sorted(p)) for p in zip(q, q[1:]) if p[0] != p[1]}
legs = {}
for a, b in sorted(pairs):
    A, B = P[a], P[b]
    f = sr.searoute([A[1], A[0]], [B[1], B[0]], units="naut")
    c = [tuple(x) for x in f["geometry"]["coordinates"]]
    c = [(A[1], A[0])]+c+[(B[1], B[0])]
    dist = sum(nm(p, q) for p, q in zip(c, c[1:])); direct = nm(c[0], c[-1])
    ls = LineString(c).simplify(.06)
    pts = [xy(*p) for p in ls.coords]; e = [pts[0][0], pts[0][1]]; px, py = pts[0]
    for x, y in pts[1:]: e += [x-px, y-py]; px, py = x, y
    legs[a+"-"+b] = [round(dist)]+e
    if dist > direct*3 and dist > 150: print("돌아감", a, b, round(dist), round(direct))
json.dump({"land": out, "legs": legs}, open(sys.argv[3]+".json", "w"))
open(sys.argv[3], "w", encoding="utf8").write(
 "/* 자동 생성(tools/make_map.py) — 해안선: Natural Earth(퍼블릭 도메인) · 뱃길: searoute-py(Apache-2.0) */\nconst LAND="+json.dumps(out, separators=(",", ":"))+";\nconst LEGS="+json.dumps(legs, separators=(",", ":"))+";\n")
print({k: len(v) for k, v in out.items()}, "뱃길", len(legs))
