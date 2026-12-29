# Benchmark output

Snapshot date: 2026-12-29

Reproduce with `python3 scripts/grid_benchmark.py --write-doc docs/benchmark-output.md`.

## Cleaning benchmark (real CleanPaste Grid cleaner source on fixed fixtures)

- Table fixture: fixtures/messy_table.tsv
- With duplicate removal on: 5 rows x 3 columns
- Stats: currency=4, tidy=3, formula=1, removedRows=1, removedColumns=1, duplicateRows=1
- Default options: 6 rows x 3 columns, duplicateRows=0
- Prose fixture: source=text, rows=2, tidyCells=2 (one column, because this is a table cleaner)

Cleaned TSV with duplicate removal on:

```tsv
Item	Price	Note
Desk, oak	1299.00	In stock
Credit	-49.50	
Widget	2500.75	In stock
Total	'=SUM(B2:B4)	-42.5
```

## Documented free cap cost table

| Scenario | CleanPaste Grid | Table to Google Sheets & CSV Cleaner - CleanPaste |
| --- | --- | --- |
| 1 table a day, 20 rows per table | $0/year (Free) | $0/year (Free) |
| 10 tables a day, 25 rows per table | $0/year (Free) | $0/year (Free) |
| 15 tables a day, 40 rows per table | $0/year (Free) | $108/year (Pro $9/month) |

Products without table grid export (Copy:Paste+, CleanPaste - Smart Copy Cleaner, Paste Cleaner) are left out of this cost table because they do not publish table or CSV grid export features.
