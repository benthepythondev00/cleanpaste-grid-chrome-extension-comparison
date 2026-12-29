# Verification log

Snapshot date: December 29, 2026.

## Live pages read

| Page | URL | Result |
| --- | --- | --- |
| CleanPaste Grid landing page | https://listingrail.com/extensions/spreadsheet-paste-cleaner/ | HTTP 200. Read pricing, features, permissions, install ZIPs and the page's own comparison table. |
| CleanPaste Grid guide | https://listingrail.com/extensions/cleanpaste-grid-guide/ | HTTP 200. Read the paste prices FAQ and TSV copy flow. |
| CleanPaste Grid privacy policy | https://listingrail.com/privacy/?ext=spreadsheet-paste-cleaner | HTTP 200. |
| CleanPaste canonical Chrome Web Store listing | https://chromewebstore.google.com/detail/table-to-google-sheets-cs/dgjgajnfmjmbdbmbjmjehpbcpkaocnje | HTTP 200. Version 1.0.1, updated December 13, 2026, 14.38 KiB, 0 out of 5 with no ratings, free 10 exports per day and 25 rows per export, Pro $9 per month. |
| CleanPaste cited Chrome Web Store URL | https://chromewebstore.google.com/detail/cleanpaste-%E2%80%94-web-table-me/dgjgajnfmjmbdbmbjmjehpbcpkaocnje | HTTP 200, redirects to the canonical URL above. |
| Copy:Paste+ product page | https://urlflows.app/product/copy-paste-plus | HTTP 200. Free, private, no account, Chromium browsers listed, no Firefox or Safari. |
| Copy:Paste+ Chrome Web Store listing | https://chromewebstore.google.com/detail/copypaste+-by-urlflows/jbcnfelipjecmbjgjjjdniophebdhbek | HTTP 200. Version 0.8.4, updated December 19, 2026, 426 KiB, 5 users, 0 out of 5 with no ratings. |
| Copy:Paste+ help center | https://urlflows.app/help-center/copy-paste-plus | HTTP 200. |
| Copy:Paste+ privacy and permissions | https://urlflows.app/help-center/copy-paste-plus/privacy | HTTP 200. No server or account; never reads clipboard; copies stay in browser memory; anonymous usage events to Google Analytics, switchable off. |
| URLflows privacy policy | https://urlflows.app/privacy | HTTP 200. |
| CleanPaste - Smart Copy Cleaner listing | https://chromewebstore.google.com/detail/cleanpaste-%E2%80%93-smart-copy-c/fpfhnbmjkaojbifnnggcnedinohooold | HTTP 200. Version 1.1, updated December 21, 2025, 26.88 KiB, 25 users, 0 out of 5 with no ratings, free. |
| Paste Cleaner listing | https://chromewebstore.google.com/detail/paste-cleaner-%E2%80%94-tidy-past/okhjepiedmolmbopdfbfnifnfniphicg | HTTP 200. Version 1.2.0, updated August 31, 2026, 61.86 KiB, 14 users, 5.0 from 1 rating, free. |

## Install channel checks

- Chrome Web Store search for `CleanPaste%20Grid` returned only the different CleanPaste listing (`table-to-google-sheets-cs/dgjgajnfmjmbdbmbjmjehpbcpkaocnje`). No CleanPaste Grid Chrome Web Store listing appeared.
- Firefox Add-ons page https://addons.mozilla.org/en-US/firefox/addon/spreadsheet-paste-cleaner/ returned HTTP 200 with a bot challenge page ("Client Challenge"), so the live AMO listing was not independently confirmed. Project STATUS records the submission as in review.

## Reproduction

- `python3 scripts/grid_benchmark.py` ran the real CleanPaste Grid cleaner source on the fixed fixtures and computed the documented-cap cost table.
- `python3 scripts/content_lint.py` passed.
- `python3 scripts/verify_sources.py` confirmed 12 of 12 source URLs return HTTP 200.
- `python3 -m unittest discover -s tests -v` passed.
- Published repo live at https://github.com/benthepythondev00/cleanpaste-grid-chrome-extension-comparison on December 29, 2026. Repo page returned HTTP 200 with the README title rendered; raw README.md, data/cleanpaste_tools_2026.json, scripts/grid_benchmark.py, scripts/verify_sources.py, docs/verification-log.md and schema/comparison-schema.json all returned HTTP 200.
- `record_route` callback was attempted with the exact job payload (channel comparison_roundup, source chrome, slug and product_id prd_4997b53ff9ef44bc, live GitHub URL, checkout https://chromewebstore.google.com/detail/abnclgimbelipkonifmbdbkkelloadmf). The engine returned HTTP 400 {"detail":"expected an appropriate channel and the exact product checkout"}. The callback refusal is reported in the job result and was not worked around.
