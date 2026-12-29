#!/usr/bin/env python3
"""Verify live HTTP status of every source cited in the CleanPaste Grid dataset."""

from __future__ import annotations

import argparse
import json
import urllib.error
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR.parent / "data" / "cleanpaste_tools_2026.json"
USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/122.0 Safari/537.36"
)


def fetch_status(url: str, timeout: float = 20.0) -> int:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "X-IE-Probe": "1"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return int(response.status)
    except urllib.error.HTTPError as exc:
        return int(exc.code)


def verify(urls: list[str]) -> tuple[list[dict], list[str]]:
    rows: list[dict] = []
    failures: list[str] = []
    for url in urls:
        try:
            status = fetch_status(url)
        except Exception as exc:  # network failure counts as a failure
            status = None
            rows.append({"url": url, "status": None, "ok": False, "error": str(exc)})
            failures.append(f"{url}: {exc}")
            continue
        ok = status == 200
        rows.append({"url": url, "status": status, "ok": ok})
        if not ok:
            failures.append(f"{url}: HTTP {status}")
    return rows, failures


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=DATA_PATH)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    data = json.loads(args.data.read_text(encoding="utf-8"))
    urls: list[str] = []
    for url in data.get("sources", []) + data.get("cited_third_party_sources", []):
        if url not in urls:
            urls.append(url)
    rows, failures = verify(urls)
    if args.json:
        print(json.dumps({"ok": not failures, "rows": rows, "failures": failures}, indent=2))
    else:
        for row in rows:
            print(f"{row['status']} {row['url']}")
        print(f"{len(rows) - len(failures)} of {len(rows)} source URLs returned HTTP 200")
    return 0 if not failures else 1


if __name__ == "__main__":
    raise SystemExit(main())
