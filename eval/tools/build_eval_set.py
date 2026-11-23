"""Builds the browser eval set from the labelled walks: transcripts (timed sentences) + labels.

Output: apps/web/public/eval/eval-set.json, read by the /eval page in the web app.
Label times are relative to the clip part; they are turned into walk times with each clip's offset.
"""

from __future__ import annotations

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WALKS = ["walk1", "walk2", "walk3"]
ROOMS = json.loads((ROOT / "eval" / "project.json").read_text())["rooms"]


def clip_offsets(walk: str) -> dict[str, float]:
    meta = json.loads((ROOT / "fixtures" / "pipeline" / walk / "meta.json").read_text())
    letters = "abcdefghij"
    return {letters[c["order"]]: float(c["offset_s"]) for c in meta["clips"]}


def mmss(s: str) -> float:
    m, sec = s.split(":")
    return int(m) * 60 + float(sec)


def build() -> dict:
    walks = []
    for walk in WALKS:
        transcript = json.loads((ROOT / "eval" / "data" / "transcripts" / f"{walk}.json").read_text())
        offsets = clip_offsets(walk)
        labels = []
        with open(ROOT / "eval" / "labels" / f"{walk}.csv", newline="") as fh:
            for row in csv.DictReader(fh):
                clip = (row.get("clip") or "a").strip() or "a"
                labels.append(
                    {
                        "item_no": int(row["item_no"]),
                        "room": row["room"],
                        "description": row["description"],
                        "trade": row["trade"].strip().lower(),
                        "severity": (row.get("severity") or "").strip().lower() or None,
                        "t": round(offsets.get(clip, 0.0) + mmss(row["time_mmss"]), 1),
                        "claimed_fixed": row.get("claimed_fixed_in_rewalk") == "1" if row.get("claimed_fixed_in_rewalk") else None,
                        "fixed": row.get("fixed_in_rewalk") == "1" if row.get("fixed_in_rewalk") else None,
                        "planted": row.get("planted") == "1",
                        "split": row.get("split") or None,
                    }
                )
        kind = "rewalk" if any(l["claimed_fixed"] is not None for l in labels) else "initial"
        turns = [
            {"idx": t["idx"], "start_s": round(t["start_ms"] / 1000, 2), "end_s": round(t["end_ms"] / 1000, 2), "text": t["text"]}
            for t in transcript["turns"]
        ]
        walks.append({"walk": walk, "kind": kind, "rooms": ROOMS + (["Laundry room"] if walk == "walk3" else []), "turns": turns, "labels": labels})
    return {"version": 1, "walks": walks}


if __name__ == "__main__":
    out = ROOT / "apps" / "web" / "public" / "eval" / "eval-set.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    data = build()
    out.write_text(json.dumps(data, indent=1))
    print(f"wrote {out} ({sum(len(w['turns']) for w in data['walks'])} sentences, {sum(len(w['labels']) for w in data['walks'])} labels)")
