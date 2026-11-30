"""Scores eval runs (eval/results/<platform>/<mode>.json) against the human labels and writes
eval/report.md and eval/report.json. Every number in the README comes from here.

Matching: a drafted item matches a labelled defect when its sentence starts within 6 s of the label time
and the rooms agree or the words overlap (token Jaccard >= 0.2); one-to-one by Hungarian assignment.
Items used as prompt examples (eval/labels/fewshot_exclude.txt) are left out of the field metrics.
"""

from __future__ import annotations

import argparse
import json
import re
import statistics
from pathlib import Path

import numpy as np
from scipy.optimize import linear_sum_assignment

ROOT = Path(__file__).resolve().parents[1]
STOP = {"the", "a", "an", "on", "in", "of", "is", "are", "there", "it", "and", "to", "has", "this", "that", "with", "at", "for"}
PRICES = {"gemini-3.5-flash-lite": (0.30, 2.50), "gemini-3.8-flash": (0.75, 3.75), "gemini-4-hydrogen": (1.50, 7.50)}
MODE_ORDER = ["on_device", "hybrid", "cloud", "rules"]


def tokens(s: str) -> set[str]:
    out = set()
    for w in re.findall(r"[a-z]+", (s or "").lower()):
        if w in STOP:
            continue
        out.add(w[:-1] if w.endswith("s") and len(w) > 3 else w)
    return out


def jaccard(a: str, b: str) -> float:
    ta, tb = tokens(a), tokens(b)
    return len(ta & tb) / len(ta | tb) if ta and tb else 0.0


def fewshot_excluded() -> set[tuple[str, int]]:
    out = set()
    f = ROOT / "eval" / "labels" / "fewshot_exclude.txt"
    if f.exists():
        for line in f.read_text().splitlines():
            line = line.strip()
            if line and not line.startswith("#"):
                w, n = line.split(",")
                out.add((w.strip(), int(n)))
    return out


def pct(n: int, d: int) -> dict:
    return {"num": n, "den": d, "value": round(n / d, 4) if d else None}


def fmt(m: dict | None) -> str:
    if not m or m.get("value") is None:
        return "n/a"
    return f"{m['value']:.2f} ({m['num']}/{m['den']})"


def percentile(xs: list[float], q: float) -> float | None:
    if not xs:
        return None
    xs = sorted(xs)
    k = (len(xs) - 1) * q
    lo, hi = int(np.floor(k)), int(np.ceil(k))
    return xs[lo] + (xs[hi] - xs[lo]) * (k - lo)


def score_run(run: dict, evalset: dict) -> dict:
    excl = fewshot_excluded()
    records = run["records"]
    out: dict = {"mode": run["mode"], "nano": run.get("nano"), "walks": {}}
    det_num = det_den = prec_num = prec_den = 0
    fields = {"trade": [0, 0], "room": [0, 0], "severity": [0, 0]}
    claims = {"correct": 0, "total": 0, "planted_caught_by_words": 0, "planted": 0}
    for w in evalset["walks"]:
        name = w["walk"]
        labels = w["labels"]
        if w["kind"] == "initial":
            items = [r for r in records if r["walk"] == name and r["task"] == "T2" and r["output"]]
            n, m = len(labels), len(items)
            score = np.zeros((n, m))
            for i, lab in enumerate(labels):
                for j, it in enumerate(items):
                    dt = abs(it["t"] - lab["t"])
                    o = it["output"]
                    room_ok = (o.get("room") or "").lower() == lab["room"].lower()
                    jac = jaccard(f"{o.get('title', '')} {o.get('description', '')}", lab["description"])
                    if dt <= 6 and (room_ok or jac >= 0.2):
                        score[i, j] = 0.5 * (1 - dt / 6) + 0.4 * min(1, jac / 0.5) + 0.1 * room_ok + 1e-6
            rows, cols = linear_sum_assignment(-score) if n and m else ([], [])
            matched = [(i, j) for i, j in zip(rows, cols) if score[i, j] > 0]
            det_num += len(matched)
            det_den += n
            prec_num += len(matched)
            prec_den += m
            wf = {"matched": len(matched), "labels": n, "items": m, "rows": []}
            for i, j in matched:
                lab, o = labels[i], items[j]["output"]
                skip = (name, lab["item_no"]) in excl
                row = {"label": lab["item_no"], "title": o.get("title"), "trade": [lab["trade"], o.get("trade")], "room": [lab["room"], o.get("room")], "severity": [lab["severity"], o.get("severity")], "fewshot": skip}
                wf["rows"].append(row)
                if skip:
                    continue
                for f in fields:
                    if lab.get(f):
                        fields[f][1] += 1
                        fields[f][0] += int((o.get(f) or "").lower() == lab[f].lower())
            out["walks"][name] = wf
        else:
            # Re-walk: did sentence sorting (T1) read the inspector's claim right?
            t1 = [r for r in records if r["walk"] == name and r["task"] == "T1"]
            rows = []
            for lab in labels:
                near = [r for r in t1 if abs(r["t"] - lab["t"]) <= 6]
                best = min(near, key=lambda r: abs(r["t"] - lab["t"]), default=None)
                claimed = (best or {}).get("output") or {}
                said = claimed.get("claimed")
                truth = "fixed" if lab["claimed_fixed"] else "not_fixed"
                ok = said == truth
                claims["total"] += 1
                claims["correct"] += int(ok)
                if lab["planted"]:
                    claims["planted"] += 1
                    claims["planted_caught_by_words"] += int(said == "fixed")
                rows.append({"label": lab["item_no"], "said": said, "truth": truth, "planted": lab["planted"]})
            out["walks"][name] = {"claims": rows}
    out["metrics"] = {
        "recall": pct(det_num, det_den),
        "precision": pct(prec_num, prec_den),
        "trade": pct(*fields["trade"]),
        "room": pct(*fields["room"]),
        "severity": pct(*fields["severity"]),
        "claim_reading": pct(claims["correct"], claims["total"]),
        "planted_claims_flagged_for_cloud_check": pct(claims["planted_caught_by_words"], claims["planted"]),
    }
    ai = [r for r in records if r["inference_source"] in ("on_device", "in_cloud")]
    out["calls"] = {
        "total": len(records),
        "on_device": sum(r["inference_source"] == "on_device" for r in records),
        "in_cloud": sum(r["inference_source"] == "in_cloud" for r in records),
        "rules": sum(r["inference_source"] == "rules" for r in records),
        "failed": sum(not r["ok"] for r in records),
    }
    lat = {}
    for task in ("T1", "T2"):
        for src in ("on_device", "in_cloud"):
            xs = [r["latency_ms"] for r in ai if r["task"] == task and r["inference_source"] == src]
            if xs:
                lat[f"{task}:{src}"] = {"n": len(xs), "p50_ms": round(percentile(xs, 0.5)), "p95_ms": round(percentile(xs, 0.95))}
    out["latency"] = lat
    cost = 0.0
    for r in records:
        if r["inference_source"] == "in_cloud":
            p_in, p_out = PRICES.get(r["model"], PRICES["gemini-3.8-flash"])
            tin = len(r["text"]) / 4 + 700  # prompt template + examples, estimated
            tout = len(json.dumps(r["output"] or {})) / 4
            cost += (tin * p_in + tout * p_out) / 1e6
    out["est_cloud_cost_usd_per_eval_run"] = round(cost, 5)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--results", default=str(ROOT / "eval" / "results"))
    ap.add_argument("--set", default=str(ROOT / "apps" / "web" / "public" / "eval" / "eval-set.json"))
    args = ap.parse_args()
    evalset = json.loads(Path(args.set).read_text())
    runs = []
    for f in sorted(Path(args.results).glob("*/*.json")):
        run = json.loads(f.read_text())
        s = score_run(run, evalset)
        s["platform"] = f.parent.name
        s["file"] = str(f.relative_to(ROOT))
        runs.append(s)
    runs.sort(key=lambda r: (r["platform"], MODE_ORDER.index(r["mode"]) if r["mode"] in MODE_ORDER else 9))
    (ROOT / "eval" / "report.json").write_text(json.dumps({"runs": runs}, indent=1))
    lines = [
        "# Snagproof eval report",
        "",
        "Generated by `eval/score.py` from the run files in `eval/results/`. Same 30 labelled sentences (3 walks, 26 labels) in every mode;",
        "only the routing changes. Text-only: sentence sorting (T1) and item drafting (T2) from the inspector's words.",
        "Items used as prompt examples (walk1 #2, #6, #9) are left out of the trade/room/severity numbers.",
        "The rules fallback's keyword map was written with these walks in view, so its row is in-sample.",
        "",
        "| Platform | Mode | Gemini Nano | Defects found | Precision | Trade | Room | Severity | Re-walk claims read right | Calls on device | Calls in cloud | Failed |",
        "|---|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for r in runs:
        m = r["metrics"]
        lines.append(
            f"| {r['platform']} | {r['mode']} | {r['nano']} | {fmt(m['recall'])} | {fmt(m['precision'])} | {fmt(m['trade'])} | {fmt(m['room'])} | {fmt(m['severity'])} | {fmt(m['claim_reading'])} | {r['calls']['on_device']} | {r['calls']['in_cloud']} | {r['calls']['failed']} |"
        )
    lines += ["", "## Latency (ms)", "", "| Platform | Mode | Task:where | n | p50 | p95 |", "|---|---|---|---|---|---|"]
    for r in runs:
        for k, v in r["latency"].items():
            lines.append(f"| {r['platform']} | {r['mode']} | {k} | {v['n']} | {v['p50_ms']} | {v['p95_ms']} |")
    lines += ["", "## Estimated cloud cost per run (USD)", ""]
    for r in runs:
        lines.append(f"- {r['platform']} / {r['mode']}: ${r['est_cloud_cost_usd_per_eval_run']:.5f}")
    lines += ["", "## Per-item results", ""]
    for r in runs:
        lines.append(f"### {r['platform']} / {r['mode']}")
        for walk, w in r["walks"].items():
            if "rows" in w:
                lines.append(f"- {walk}: {w['matched']} of {w['labels']} labels matched, {w['items']} items drafted")
                for row in w["rows"]:
                    flag = " (prompt example)" if row["fewshot"] else ""
                    lines.append(f"  - #{row['label']} {row['title']}: trade {row['trade'][1]} (label {row['trade'][0]}), room {row['room'][1]} (label {row['room'][0]}), severity {row['severity'][1]} (label {row['severity'][0]}){flag}")
            else:
                ok = sum(c["said"] == c["truth"] for c in w["claims"])
                lines.append(f"- {walk} (re-walk): {ok} of {len(w['claims'])} claims read right; planted false claims: " + ", ".join(f"#{c['label']} said {c['said']}" for c in w["claims"] if c["planted"]))
        lines.append("")
    (ROOT / "eval" / "report.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines[:8 + len(runs)]))


if __name__ == "__main__":
    main()
