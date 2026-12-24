"""Ingest tldr-pages (CC-BY 4.0) into CMDUS knowledge packs.

Usage:
    git clone --depth 1 https://github.com/tldr-pages/tldr ../tldr-src
    python scripts/ingest_tldr.py [path/to/tldr-src]

Outputs (all regenerated, deterministic):
    public/packs/tldr/index.json        compact index: name, platform, description, category
    public/packs/tldr/shard-<x>.json    full records grouped by first character
    public/packs/tldr/manifest.json     source commit, checksums, counts, license
    data/reports/ingest-report.json     failures and duplicate report
"""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "tldr-src"
OUT = ROOT / "public" / "packs" / "tldr"
REPORT = ROOT / "data" / "reports"
CATEGORIES = json.loads((ROOT / "data" / "categories.json").read_text(encoding="utf-8"))

PLATFORM_MAP = {
    "common": "common", "linux": "linux", "osx": "macos", "windows": "windows",
    "android": "android", "freebsd": "bsd", "openbsd": "bsd", "netbsd": "bsd",
    "sunos": "sunos", "cisco-ios": "cisco-ios", "dos": "dos",
}
EXAMPLE_RE = re.compile(r"^- (.+?)\n\n`(.+)`$", re.M)


def parse_page(text: str) -> dict:
    lines = text.splitlines()
    if not lines or not lines[0].startswith("# "):
        raise ValueError("missing '# name' header")
    name = lines[0][2:].strip()
    desc, more = [], None
    for ln in lines[1:]:
        if ln.startswith("> "):
            body = ln[2:].strip()
            m = re.search(r"More information: <([^>]+)>", body)
            if m:
                more = m.group(1)
            elif not body.startswith("See also") and not body.startswith("Note:"):
                desc.append(body)
    examples = [{"description": d.strip().rstrip(":"), "command": c.strip()} for d, c in EXAMPLE_RE.findall(text)]
    if not examples:
        raise ValueError("no examples found")
    see_also = re.findall(r"`([a-z0-9][\w.+-]*)`", " ".join(l for l in lines if l.startswith("> See also")))
    return {"name": name, "description": " ".join(desc), "url": more, "examples": examples, "related": see_also}


def categorize(name: str, platform: str) -> str | None:
    base = name.split()[0]
    # A category with platforms takes only pages of these, and comes first for them.
    own = [c for c in CATEGORIES if platform in c.get("platforms", [])]
    order = own + [c for c in CATEGORIES if "platforms" not in c]
    for cat in order:
        if base in cat.get("commands", []):
            return cat["id"]
    for cat in order:
        for prefix in cat.get("prefixes", []):
            if base.startswith(prefix):
                return cat["id"]
    return None


def main() -> None:
    if not (SRC / "pages").is_dir():
        sys.exit(f"tldr source not found at {SRC}")
    commit = subprocess.run(["git", "-C", str(SRC), "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
    records, failures, seen = [], [], defaultdict(list)
    for folder in sorted((SRC / "pages").iterdir()):
        platform = PLATFORM_MAP.get(folder.name)
        if not platform:
            continue
        for f in sorted(folder.glob("*.md")):
            raw = f.read_text(encoding="utf-8")
            try:
                rec = parse_page(raw)
            except ValueError as e:
                failures.append({"file": f"{folder.name}/{f.name}", "error": str(e)})
                continue
            rec["id"] = f"{platform}/{f.stem}"
            rec["platform"] = platform
            rec["category"] = categorize(f.stem, platform)
            rec["source"] = {"repo": "tldr-pages/tldr", "path": f"pages/{folder.name}/{f.name}", "commit": commit,
                             "sha256": hashlib.sha256(raw.encode()).hexdigest()[:16], "license": "CC-BY-4.0"}
            seen[rec["id"]].append(rec["source"]["path"])
            records.append(rec)

    dupes = {k: v for k, v in seen.items() if len(v) > 1}
    records = list({r["id"]: r for r in records}.values())  # keep last on duplicate id
    OUT.mkdir(parents=True, exist_ok=True)
    REPORT.mkdir(parents=True, exist_ok=True)
    shards: dict[str, list] = defaultdict(list)
    for r in records:
        key = r["id"].split("/", 1)[1][0].lower()
        shards[key if key.isalnum() else "_"].append(r)
    checksums = {}
    for key, items in shards.items():
        data = json.dumps(sorted(items, key=lambda r: r["id"]), ensure_ascii=False, separators=(",", ":"))
        (OUT / f"shard-{key}.json").write_text(data, encoding="utf-8")
        checksums[key] = hashlib.sha256(data.encode()).hexdigest()
    index = [[r["id"], r["description"][:160], r["category"] or ""] for r in sorted(records, key=lambda r: r["id"])]
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    counts = {
        "commands": len(records),
        "uniqueNames": len({r["id"].split("/", 1)[1] for r in records}),
        "examples": sum(len(r["examples"]) for r in records),
        "categorized": sum(1 for r in records if r["category"]),
        "byPlatform": {p: sum(1 for r in records if r["platform"] == p) for p in sorted({r["platform"] for r in records})},
    }
    manifest = {"id": "tldr", "title": "tldr-pages", "version": commit[:12], "license": "CC-BY-4.0",
                "attribution": "tldr-pages team and contributors, https://github.com/tldr-pages/tldr",
                "counts": counts, "shards": checksums}
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (REPORT / "ingest-report.json").write_text(json.dumps({"failures": failures, "duplicates": dupes, "counts": counts}, indent=2), encoding="utf-8")
    print(json.dumps(counts, indent=2), f"\nfailures: {len(failures)}")


if __name__ == "__main__":
    main()
