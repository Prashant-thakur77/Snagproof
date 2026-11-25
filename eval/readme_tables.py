"""Writes the eval tables from eval/report.json into README.md between <!-- eval:start --> and <!-- eval:end -->."""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def fmt(m: dict | None) -> str:
    if not m or m.get("value") is None:
        return "n/a"
    return f"{m['num']}/{m['den']}"


def main() -> None:
    runs = json.loads((ROOT / "eval" / "report.json").read_text())["runs"]
    lines = [
        "| Platform | Routing | Where the calls ran | Defects found | Trade right | Room right | Severity right | Re-walk \"it's fixed\" read right | T2 draft p50 | Cloud cost per run |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for r in runs:
        m, c = r["metrics"], r["calls"]
        where = f"{c['on_device']} on device, {c['in_cloud']} cloud" + (f", {c['rules']} rules" if c["rules"] else "")
        t2 = next((v for k, v in r["latency"].items() if k.startswith("T2:")), None)
        lines.append(
            f"| {r['platform']} | {r['mode']} | {where} | {fmt(m['recall'])} | {fmt(m['trade'])} | {fmt(m['room'])} | {fmt(m['severity'])} | {fmt(m['claim_reading'])} | {str(t2['p50_ms']) + ' ms' if t2 else 'n/a'} | ${r['est_cloud_cost_usd_per_eval_run']:.4f} |"
        )
    lines.append("")
    lines.append(
        "Text-only runs over 3 labelled walks (14 defects, 12 re-walk statements). Prompt-example items are left out of the field "
        "columns. The rules row is the no-AI fallback the router uses with no signal and no on-device model; its keyword map was "
        "written with these same walks in view, so it is in-sample and overstates how rules do on new walks (it also writes no "
        "description or action, just the inspector's words). Runs record whether Gemini Nano was available; a mode whose calls "
        "all show \"cloud\" ran where Nano wasn't available. Held-out walks and on-device runs are next."
    )
    block = "\n".join(lines)
    readme = ROOT / "README.md"
    text = readme.read_text()
    text = re.sub(r"<!-- eval:start -->.*?<!-- eval:end -->", f"<!-- eval:start -->\n{block}\n<!-- eval:end -->", text, flags=re.S)
    readme.write_text(text)
    print(block)


if __name__ == "__main__":
    main()
