#!/usr/bin/env python3
"""Tests for the CleanPaste Grid comparison guide data, benchmark and lint."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = BASE_DIR / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import content_lint  # noqa: E402
import grid_benchmark  # noqa: E402


class CleanPasteGuideTests(unittest.TestCase):
    def setUp(self) -> None:
        self.data = grid_benchmark.load_data()
        self.products = {product["id"]: product for product in self.data["products"]}

    def test_dataset_shape_and_disclosure(self) -> None:
        self.assertEqual(self.data["snapshot_date"], "2026-12-29")
        self.assertEqual(len(self.data["products"]), 5)
        self.assertTrue(self.data["disclosure"].startswith("Disclosure: I built and run CleanPaste Grid"))
        ours = [p for p in self.data["products"] if p.get("is_ours")]
        self.assertEqual([p["id"] for p in ours], ["cleanpaste-grid"])
        self.assertFalse(ours[0]["cws_listing"])
        cited = self.data["cited_third_party_sources"]
        self.assertIn("https://urlflows.app/product/copy-paste-plus", cited)
        self.assertIn(
            "https://chromewebstore.google.com/detail/cleanpaste-%E2%80%94-web-table-me/dgjgajnfmjmbdbmbjmjehpbcpkaocnje",
            cited,
        )

    def test_cost_table_uses_documented_free_caps(self) -> None:
        cost_table = {row["scenario_id"]: row for row in grid_benchmark.compute_cost_table(self.data)}
        light = {entry["product_id"]: entry for entry in cost_table["light"]["products"]}
        at_cap = {entry["product_id"]: entry for entry in cost_table["at_free_cap"]["products"]}
        above = {entry["product_id"]: entry for entry in cost_table["above_free_cap"]["products"]}

        self.assertEqual(light["cleanpaste-grid"]["annual_usd"], 0.0)
        self.assertEqual(light["cleanpaste-web-table"]["annual_usd"], 0.0)
        self.assertEqual(at_cap["cleanpaste-web-table"]["annual_usd"], 0.0)
        self.assertEqual(above["cleanpaste-grid"]["annual_usd"], 0.0)
        self.assertEqual(above["cleanpaste-web-table"]["annual_usd"], 108.0)

        for pid in ("copy-paste-plus", "cleanpaste-smart-copy", "paste-cleaner"):
            self.assertFalse(light[pid]["applicable"])
            self.assertIsNone(light[pid]["annual_usd"])

    def test_exceeds_free_caps_logic(self) -> None:
        competitor = self.products["cleanpaste-web-table"]
        self.assertFalse(grid_benchmark.exceeds_free_caps(competitor, 10, 25))
        self.assertTrue(grid_benchmark.exceeds_free_caps(competitor, 11, 25))
        self.assertTrue(grid_benchmark.exceeds_free_caps(competitor, 10, 26))
        ours = self.products["cleanpaste-grid"]
        self.assertFalse(grid_benchmark.exceeds_free_caps(ours, 999, 99999))

    def test_cleaner_benchmark_runs_real_source(self) -> None:
        result = grid_benchmark.run_cleaner_benchmark()
        grid_benchmark.assert_cleaner_expectations(result)
        self.assertEqual(result["prose"]["source"], "text")
        self.assertEqual(len(result["prose"]["rows"][0]), 1)

    def test_content_lint_and_schema(self) -> None:
        readme = (BASE_DIR / "README.md").read_text(encoding="utf-8")
        log_text = (BASE_DIR / "docs" / "verification-log.md").read_text(encoding="utf-8")
        schema = json.loads((BASE_DIR / "schema" / "comparison-schema.json").read_text(encoding="utf-8"))
        problems = content_lint.lint_readme(readme, self.data, log_text, schema)
        self.assertEqual(problems, [])
        self.assertEqual(schema["numberOfItems"], 5)
        self.assertNotIn("aggregateRating", json.dumps(schema))

    def test_vendored_cleaner_matches_extension_source(self) -> None:
        extension_source = BASE_DIR.parent.parent / "lib" / "cleaner.js"
        if not extension_source.exists():
            self.skipTest("extension source not present in published repo")
        vendored = (BASE_DIR / "vendor" / "cleaner.js").read_text(encoding="utf-8")
        self.assertEqual(vendored, extension_source.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
