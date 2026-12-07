# ATLAS TRAVEL
Desktop-first static travel atlas. Open the root `index.html` in a browser; no server or runtime package is needed. The catalog, maps and budget are local. The ten credited Wikimedia Commons photos are stored locally as optimized WebP, embedded in the standalone file, and fall back to illustrations when unavailable. Source and license links are retained in the captions.

## Editing and release
- `src/index.html`: document shell.
- `src/atlas-data.js`: curated catalog, map geometry and photo records.
- `src/atlas-router.js`: stable hash routes for hosted and offline copies.
- `src/atlas-app.js`: navigation and interface for destinations, planning, budgeting and maps.
- `src/atlas-budget.js` and `src/atlas-itinerary.js`: browser-independent budget and itinerary calculations.
- `src/atlas-base.css` and `src/atlas-desktop.css`: shared layout and desktop editorial design.
- `node scripts/build.cjs` regenerates the standalone root `index.html`. Commit it together with its sources. Render publishes only the root HTML.
- `node scripts/build.cjs --check` checks that the bundle matches the sources.

## Browser checks
Run `node --test tests/domain.test.cjs` for the budget and itinerary calculation tests (no dependencies).

With Playwright and its Chromium installed, run `node tests/smoke.cjs`. Optionally set `ATLAS_URL` to test a hosted build, or `CHROMIUM` to use an installed Chromium binary. The smoke check covers local-first browsing, budget edits and persistence, comparison and both map views.
