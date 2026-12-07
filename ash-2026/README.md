# ASH 2026 archive

## Late-breaking abstracts

`abstract_code` holds the official label (`LBA-1` through `LBA-6` for the December 2026 import). Regular records retain a null code and display their numeric abstract number.

The legacy integer `number` primary key remains unchanged because comments, priorities and permalinks reference it. The six imported LBA records use collision-checked internal keys 90001–90006. These are **not official abstract numbers** and must never be shown as such. Always render `abstractLabel(entry)`; keep using `entry.number` for API identity and permalinks. Future imports must check both the code and source URL before inserting; never overwrite another record because an internal ID happens to match. The existing admin form continues to add regular numbered abstracts.

The additional main category `Late-Breaking` is derived from the validated code. Diseases and treatment categories remain independently applicable. Existing modern-CAR-T collection behavior is unchanged.

Apply `supabase/ash2026-late-breaking.sql` before importing LBA content. This additive change does not alter authentication, permissions, policies or existing RPCs.

## Sorting

The default is `Zuletzt hinzugefügt`, descending by the Supabase `created_at` insertion timestamp. `Zuerst hinzugefügt`, abstract number and priority remain selectable. Do not rewrite `created_at` when updating a record. Historical bulk imports share timestamps; their exact intra-batch insertion order cannot be recovered, so ties use the displayed abstract number deterministically. Missing or invalid dates sort last.

Run checks with `node --test ash-2026/core.test.mjs`.

Optional UI regression test: with Playwright and its Chromium installed, run `node ash-2026/browser.test.cjs`. All database responses and writes are mocked. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` only if using a system Chromium. This covers mobile layout, filters, sorts, official labels, permalinks and legacy integer RPC identity.
