---
title: Tests
---

# Tests

Every test of EDGEspace, with its steps for running again and each run's result. Hand tests are numbered steps the owner runs; automated checks run with `npm test` and in the **Check** workflow.

## Automated

| Check | What |
|---|---|
| `npm run typecheck` | The extension's types |
| `npm run build` | The bundle |
| `npm test` | Unit tests in `test/` (2 at S0: the docs link, and every pack's `pack.json`) |

## Hand tests

None yet in this repo. S0 has nothing to run by hand beyond the extension starting (F5, **Run EDGEspace**: the EDGEspace icon shows in the activity bar, and its Levels view links to the docs); not run.

The spike's in-game steps (a point cloud of our own, a metal piece and a stand-in sun beside it, and the jack-in chair) are in the README of its project on the dev PC, `E:\Modding\Cyberpunk 2077\Projects\CyberspaceSpike`, outside this repo; not run. Their results go into the [design](design.html).
