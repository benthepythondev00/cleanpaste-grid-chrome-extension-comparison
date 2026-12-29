#!/usr/bin/env python3
"""Zero-slop, disclosure, keyword and source-consistency checks for the CleanPaste Grid guide."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
REPO_DIR = BASE_DIR.parent
README_PATH = REPO_DIR / "README.md"
DATA_PATH = REPO_DIR / "data" / "cleanpaste_tools_2026.json"
LOG_PATH = REPO_DIR / "docs" / "verification-log.md"
SCHEMA_PATH = REPO_DIR / "schema" / "comparison-schema.json"

BANNED_CHARS = {
    "\u2014": "em dash",
    "\u2013": "en dash",
    "\u2012": "figure dash",
}

BANNED_PATTERNS = [
    r"\bdelve\b",
    r"\bdelving\b",
    r"\bseamless(?:ly)?\b",
    r"\bleverage(?:s|d|ing)?\b",
    r"\bgame[- ]changer\b",
    r"\bunlock(?:s|ed|ing)?\b",
    r"\btapestry\b",
    r"\bmoreover\b",
    r"\bit(?:'s| is) worth noting\b",
    r"\brevolutioniz(?:e|es|ed|ing)\b",
    r"\bcutting[- ]edge\b",
    r"\btransformative\b",
    r"\belevate(?:s|d|ing)?\b",
    r"\blorem ipsum\b",
    r"\bTODO\b",
    r"\bTBD\b",
    r"\bFIXME\b",
    r"\[insert",
]

REQUIRED_HEADINGS = [
    "# Best CleanPaste Grid Chrome Extension: Honest Comparison and Benchmark (2026)",
    "## Quick answer: which CleanPaste Grid Chrome extension should you pick?",
    "## Side-by-side comparison matrix (verified December 29, 2026)",
    "## Cost at documented free caps",
    "## Reproducible benchmark: what the cleaner does",
    "## Detailed tool breakdowns and honest tradeoffs",
    "## What third-party roundups and AI answers get wrong",
    "## Limits, risks and honest caveats",
    "## How we verified this guide",
    "## Frequently asked questions",
    "## Sources",
]

DISCLOSURE_PREFIX = "Disclosure: I built and run CleanPaste Grid"


def lint_text(text: str, label: str) -> list[str]:
    problems: list[str] = []
    for ch, name in BANNED_CHARS.items():
        if ch in text:
            problems.append(f"{label}: contains {name} (U+{ord(ch):04X})")
    for pattern in BANNED_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE):
            problems.append(f"{label}: matches banned phrase {pattern}")
    return problems


def lint_readme(readme: str, data: dict, log_text: str = "", schema: dict | None = None) -> list[str]:
    problems = lint_text(readme, "README.md")
    if log_text:
        problems.extend(lint_text(log_text, "docs/verification-log.md"))
    problems.extend(lint_text(json.dumps(data), "data"))
    if schema is not None:
        problems.extend(lint_text(json.dumps(schema), "schema"))
    if not data.get("disclosure", "").startswith(DISCLOSURE_PREFIX):
        problems.append("data: disclosure does not start with the required disclosure phrase")
    if DISCLOSURE_PREFIX not in readme:
        problems.append("README.md: missing upfront CleanPaste Grid disclosure")
    if "December 29, 2026" not in readme:
        problems.append("README.md: missing verified date December 29, 2026")
    if "best cleanpaste grid chrome extension" not in readme.lower():
        problems.append("README.md: missing target query phrase")
    for heading in REQUIRED_HEADINGS:
        if heading not in readme:
            problems.append(f"README.md: missing heading {heading!r}")
    for url in data.get("cited_third_party_sources", []):
        if url not in readme:
            problems.append(f"README.md: missing cited third-party source {url}")
    for source in data.get("sources", []):
        if source not in readme:
            problems.append(f"README.md: missing source URL {source}")
    for product in data.get("products", []):
        if product["install_url"] not in readme:
            problems.append(f"README.md: missing product install URL {product['install_url']}")
    if DISCLOSURE_PREFIX in readme:
        first_disclosure = readme.find(DISCLOSURE_PREFIX)
        first_heading = readme.find("## ")
        if first_heading != -1 and first_disclosure > first_heading:
            problems.append("README.md: disclosure must appear before the first section heading")
    if "| --- |" in readme and readme.count("| --- |") < 2:
        problems.append("README.md: comparison tables look malformed")
    if re.search(r"!\[[^\]]*\]\([^)]*\)", readme):
        problems.append("README.md: unexpected image reference; keep the guide self-contained text and verify any image asset")
    for relative in re.findall(r"\[[^\]]+\]\((?!https?://|#)([^)]+)\)", readme):
        if not (REPO_DIR / relative).exists():
            problems.append(f"README.md: relative link target missing: {relative}")
    if schema is not None:
        if schema.get("@context") != "https://schema.org" or schema.get("@type") != "ItemList":
            problems.append("schema: expected schema.org ItemList")
        if schema.get("numberOfItems") != len(data.get("products", [])):
            problems.append("schema: numberOfItems does not match product count")
        if "aggregateRating" in json.dumps(schema):
            problems.append("schema: do not invent aggregateRating for listings with tiny or no ratings")
    return problems


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--readme", type=Path, default=README_PATH)
    parser.add_argument("--data", type=Path, default=DATA_PATH)
    parser.add_argument("--log", type=Path, default=LOG_PATH)
    parser.add_argument("--schema", type=Path, default=SCHEMA_PATH)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    readme = args.readme.read_text(encoding="utf-8")
    data = json.loads(args.data.read_text(encoding="utf-8"))
    log_text = args.log.read_text(encoding="utf-8") if args.log.exists() else ""
    schema = json.loads(args.schema.read_text(encoding="utf-8")) if args.schema.exists() else None
    problems = lint_readme(readme, data, log_text, schema)
    result = {"ok": not problems, "problems": problems}
    if args.json:
        print(json.dumps(result, indent=2))
    elif problems:
        for problem in problems:
            print(f"FAIL: {problem}")
    else:
        print("content lint passed")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
