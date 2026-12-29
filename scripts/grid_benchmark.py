#!/usr/bin/env python3
"""Reproducible cost and cleaning benchmark for the CleanPaste Grid comparison guide."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
REPO_DIR = BASE_DIR.parent
DATA_PATH = REPO_DIR / "data" / "cleanpaste_tools_2026.json"


def load_data(path: Path = DATA_PATH) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def exceeds_free_caps(product: dict[str, Any], exports_per_day: int, rows_per_export: int) -> bool:
    caps = product.get("free_caps") or {}
    daily = caps.get("exports_per_day")
    rows = caps.get("rows_per_export")
    if daily is not None and exports_per_day > daily:
        return True
    if rows is not None and rows_per_export > rows:
        return True
    return False


def annual_cost_for_product(product: dict[str, Any], scenario: dict[str, Any]) -> dict[str, Any]:
    if not product.get("table_grid"):
        return {
            "product_id": product["id"],
            "name": product["name"],
            "applicable": False,
            "plan": "Not a table grid exporter",
            "annual_usd": None,
        }
    exports = int(scenario["exports_per_day"])
    rows = int(scenario["rows_per_export"])
    if not exceeds_free_caps(product, exports, rows):
        return {
            "product_id": product["id"],
            "name": product["name"],
            "applicable": True,
            "plan": "Free",
            "annual_usd": 0.0,
        }
    paid = product.get("paid_price") or {}
    monthly = paid.get("monthly_usd")
    if monthly is None:
        return {
            "product_id": product["id"],
            "name": product["name"],
            "applicable": True,
            "plan": "Not documented",
            "annual_usd": None,
        }
    monthly = float(monthly)
    if monthly <= 0:
        return {
            "product_id": product["id"],
            "name": product["name"],
            "applicable": True,
            "plan": "Free",
            "annual_usd": 0.0,
        }
    return {
        "product_id": product["id"],
        "name": product["name"],
        "applicable": True,
        "plan": f"Pro ${monthly:g}/month",
        "annual_usd": round(monthly * 12, 2),
    }


def compute_cost_table(data: dict[str, Any]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for scenario in data["cost_scenarios"]:
        entries = [
            annual_cost_for_product(product, scenario)
            for product in data["products"]
        ]
        rows.append({
            "scenario_id": scenario["id"],
            "label": scenario["label"],
            "exports_per_day": int(scenario["exports_per_day"]),
            "rows_per_export": int(scenario["rows_per_export"]),
            "products": entries,
        })
    return rows


def run_cleaner_benchmark() -> dict[str, Any]:
    completed = subprocess.run(
        ["node", str(BASE_DIR / "run_cleaner.mjs"), "--json"],
        check=True,
        capture_output=True,
        text=True,
        cwd=REPO_DIR,
    )
    return json.loads(completed.stdout)


def assert_cleaner_expectations(result: dict[str, Any]) -> None:
    dedupe = result["dedupe"]
    stats = dedupe["stats"]
    assert dedupe["source"] == "tsv", dedupe["source"]
    assert stats == {
        "currencyCells": 4,
        "tidyCells": 3,
        "formulaCells": 1,
        "removedRows": 1,
        "removedColumns": 1,
        "duplicateRows": 1,
    }, stats
    assert len(dedupe["rows"]) == 5, len(dedupe["rows"])
    assert all(len(row) == 3 for row in dedupe["rows"]), dedupe["rows"]
    assert dedupe["rows"][1] == ["Desk, oak", "1299.00", "In stock"], dedupe["rows"][1]
    assert dedupe["rows"][2] == ["Credit", "-49.50", ""], dedupe["rows"][2]
    assert dedupe["rows"][3] == ["Widget", "2500.75", "In stock"], dedupe["rows"][3]
    assert dedupe["rows"][4] == ["Total", "'=SUM(B2:B4)", "-42.5"], dedupe["rows"][4]
    assert result["defaults"]["stats"]["duplicateRows"] == 0
    assert len(result["defaults"]["rows"]) == 6
    prose = result["prose"]
    assert prose["source"] == "text", prose["source"]
    assert prose["rows"] == [["Hello world"], ["Second line with a stray footnote"]], prose["rows"]
    assert prose["stats"]["tidyCells"] == 2, prose["stats"]


def build_markdown(data: dict[str, Any], cost_table: list[dict[str, Any]], bench: dict[str, Any]) -> str:
    lines = [
        "# Benchmark output",
        "",
        f"Snapshot date: {data['snapshot_date']}",
        "",
        "Reproduce with `python3 scripts/grid_benchmark.py --write-doc docs/benchmark-output.md`.",
        "",
        "## Cleaning benchmark (real CleanPaste Grid cleaner source on fixed fixtures)",
        "",
        f"- Table fixture: {bench['fixture_table']}",
        f"- With duplicate removal on: {len(bench['dedupe']['rows'])} rows x {len(bench['dedupe']['rows'][0])} columns",
        f"- Stats: currency={bench['dedupe']['stats']['currencyCells']}, tidy={bench['dedupe']['stats']['tidyCells']}, formula={bench['dedupe']['stats']['formulaCells']}, removedRows={bench['dedupe']['stats']['removedRows']}, removedColumns={bench['dedupe']['stats']['removedColumns']}, duplicateRows={bench['dedupe']['stats']['duplicateRows']}",
        f"- Default options: {len(bench['defaults']['rows'])} rows x {len(bench['defaults']['rows'][0])} columns, duplicateRows={bench['defaults']['stats']['duplicateRows']}",
        f"- Prose fixture: source={bench['prose']['source']}, rows={len(bench['prose']['rows'])}, tidyCells={bench['prose']['stats']['tidyCells']} (one column, because this is a table cleaner)",
        "",
        "Cleaned TSV with duplicate removal on:",
        "",
        "```tsv",
        bench["dedupe"]["formatted"]["tsv"],
        "```",
        "",
        "## Documented free cap cost table",
        "",
        "| Scenario | " + " | ".join(product["name"].split(" (")[0] for product in data["products"] if product.get("table_grid")) + " |",
        "| --- | " + " | ".join("---" for product in data["products"] if product.get("table_grid")) + " |",
    ]
    table_products = [p["id"] for p in data["products"] if p.get("table_grid")]
    for scenario in cost_table:
        by_id = {entry["product_id"]: entry for entry in scenario["products"]}
        cells = []
        for pid in table_products:
            entry = by_id[pid]
            if entry["annual_usd"] is None:
                cells.append(entry["plan"])
            elif entry["annual_usd"] == 0:
                cells.append("$0/year (Free)")
            else:
                cells.append(f"${entry['annual_usd']:.0f}/year ({entry['plan']})")
        lines.append(f"| {scenario['label']} | " + " | ".join(cells) + " |")
    lines.extend([
        "",
        "Products without table grid export (Copy:Paste+, CleanPaste - Smart Copy Cleaner, Paste Cleaner) are left out of this cost table because they do not publish table or CSV grid export features.",
        "",
    ])
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", action="store_true", help="Print JSON output")
    parser.add_argument("--write-doc", type=Path, help="Write the Markdown benchmark output to a file")
    parser.add_argument("--data", type=Path, default=DATA_PATH)
    args = parser.parse_args()

    data = load_data(args.data)
    cost_table = compute_cost_table(data)
    bench = run_cleaner_benchmark()
    assert_cleaner_expectations(bench)

    payload = {
        "snapshot_date": data["snapshot_date"],
        "cost_table": cost_table,
        "cleaner": bench,
    }
    if args.write_doc:
        args.write_doc.write_text(build_markdown(data, cost_table, bench), encoding="utf-8")
        print(f"Wrote {args.write_doc}")
    elif args.json:
        print(json.dumps(payload, indent=2))
    else:
        markdown = build_markdown(data, cost_table, bench)
        print(markdown)
    return 0


if __name__ == "__main__":
    sys.exit(main())
