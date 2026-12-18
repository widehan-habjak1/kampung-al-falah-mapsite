"""List and cache the finest VWorld LoD4 (B_4) tiles around a point.

Usage: python3 scripts/neighborhood/find_tiles.py --name daesin --center 126.917586 37.511071 --radius 120
Writes local-data/vworld-3d-models/<name>/tiles.txt and the cached .b3dm files.
Recovered from the Fase 6 Singil run (formerly /tmp/hood.py) so the blocks are reproducible.
Only cdn.vworld.kr is contacted; no key or personal data is sent.
"""
import argparse, json, math, subprocess, time, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = "https://cdn.vworld.kr/TDServer/services/map4/TG9ENA/Seoul/Yeongdeungpo-gu/"
TILESET = BASE + "$S_1_5_from_tileset.json"

def fetch(url, dest):
    if urllib.parse.urlparse(url).hostname != "cdn.vworld.kr":
        raise RuntimeError("Unexpected host")
    if dest.exists():
        return dest.read_bytes()
    for attempt in range(3):
        r = subprocess.run(["curl", "-sS", "--fail", "--max-time", "60", url], capture_output=True)
        if not r.returncode:
            break
        if attempt == 2:
            raise RuntimeError(f"VWorld request failed: {url}")
        time.sleep(attempt + 1)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".tmp"); tmp.write_bytes(r.stdout); tmp.replace(dest)
    return r.stdout

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", required=True)
    ap.add_argument("--center", nargs=2, type=float, required=True)
    ap.add_argument("--radius", type=float, default=200)
    a = ap.parse_args()
    lon, lat = a.center
    folder = ROOT / "local-data/vworld-3d-models" / a.name
    root = json.loads(fetch(TILESET, folder / "tileset.json").decode("utf-8-sig"))["root"]
    tiles = []
    def scan(n):
        w, s, e, nn = [x * 180 / math.pi for x in n["boundingVolume"]["region"][:4]]
        dx = max(w - lon, lon - e, 0) * 111320 * math.cos(math.radians(lat))
        dy = max(s - lat, lat - nn, 0) * 111320
        if math.hypot(dx, dy) > a.radius:
            return
        uri = (n.get("content") or {}).get("uri", "")
        if uri.startswith("B_4"):
            tiles.append(uri)
        for k in n.get("children") or []:
            scan(k)
    scan(root)
    tiles = sorted(set(tiles))
    for t in tiles:
        fetch(BASE + t, folder / t)
    (folder / "tiles.txt").write_text("\n".join(tiles) + "\n")
    print(f"{a.name}: {len(tiles)} B_4 tiles cached in {folder.relative_to(ROOT)}")

if __name__ == "__main__":
    main()
