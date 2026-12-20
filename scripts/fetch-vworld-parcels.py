"""Fetch official cadastral parcels (연속지적도) for Singil-dong, keeping only
geometry and land category (지목). Addresses, lot numbers and land prices are
dropped. Verified HTTPS; no resident data is sent."""
import json, subprocess, urllib.parse, datetime, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# 신길동 (legal dong 11560132), Yeongdeungpo-gu.
DONG_PREFIX = "11560132"
BOX = (126.898, 37.494, 126.936, 37.521)
STEP = 0.006
SKIP = {"도"}  # roads already come from LT_L_SPRD


def key():
    env = dict(
        l.split("=", 1)
        for l in (ROOT / ".env.local").read_text().splitlines()
        if "=" in l and not l.lstrip().startswith("#")
    )
    return env.get("VITE_VWORLD_API_KEY", "").strip().strip("\"'")


def get(box, page, k):
    q = dict(service="data", request="GetFeature", version="2.0", data="LP_PA_CBND_BUBUN",
             geomFilter="BOX(" + ",".join(f"{v:.6f}" for v in box) + ")", crs="EPSG:4326",
             size=1000, page=page, geometry="true", attribute="true", format="json", key=k,
             domain="http://127.0.0.1:5422")
    r = subprocess.run(["curl", "--config", "-"], capture_output=True, text=True,
                       input="url = " + json.dumps("https://api.vworld.kr/req/data?" + urllib.parse.urlencode(q))
                       + "\nsilent\nshow-error\nmax-time = 60\n")
    if r.returncode:
        raise RuntimeError("Verified HTTPS request failed; cache unchanged")
    res = json.loads(r.stdout)["response"]
    if res["status"] == "NOT_FOUND":
        return [], 1
    if res["status"] != "OK":
        raise RuntimeError("VWorld status " + res["status"])
    return res["result"]["featureCollection"]["features"], int(res["page"]["total"])


def fetch():
    k = key()
    parcels = {}
    x = BOX[0]
    while x < BOX[2]:
        y = BOX[1]
        while y < BOX[3]:
            box = (x, y, min(x + STEP, BOX[2]), min(y + STEP, BOX[3]))
            page, total = 1, 1
            while page <= total:
                features, total = get(box, page, k)
                for f in features:
                    p = f["properties"]
                    if not p.get("pnu", "").startswith(DONG_PREFIX):
                        continue
                    m = re.search(r"([가-힣])\s*$", p.get("jibun", ""))
                    jimok = m.group(1) if m else ""
                    if jimok in SKIP:
                        continue
                    parcels[p["pnu"]] = (jimok, f["geometry"])
                page += 1
            print("tile", round(x, 3), round(y, 3), len(parcels), flush=True)
            y += STEP
        x += STEP
    r6 = lambda v: round(v, 6)
    def round_geom(g):
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        return {"type": "MultiPolygon",
                "coordinates": [[[[r6(a), r6(b)] for a, b in ring] for ring in poly] for poly in polys]}
    features = [
        {"type": "Feature", "id": i, "properties": {"jimok": jimok}, "geometry": round_geom(g)}
        for i, (jimok, g) in enumerate(parcels.values())
    ]
    data = {"type": "FeatureCollection", "features": features,
            "metadata": {"source": "국토교통부 / VWorld LP_PA_CBND_BUBUN (연속지적도)",
                         "fetchedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
                         "scope": "신길동 (11560132), roads (지목 도) excluded",
                         "fields": "jimok only; addresses, lot numbers and prices are not stored",
                         "note": "Ground finishes per land category are illustrative."}}
    target = ROOT / "public/data/singil-parcels.geojson"
    tmp = target.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    tmp.replace(target)
    print("Saved", len(features), "parcels")


if __name__ == "__main__":
    fetch()
