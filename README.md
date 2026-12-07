# ATLAS TRAVEL
Desktop-first static travel atlas. Open the root `index.html` in a browser; no server or runtime package is needed. The catalog, maps and budget are local. Destination photos still use credited external URLs and fall back to illustrations when unavailable.

## Editing and release
- `src/index.html`: document shell.
- `src/atlas-data.js`: curated catalog, map geometry and photo records.
- `src/atlas-app.js`: navigation, destinations, planner, budget and maps.
- `src/atlas-base.css` and `src/atlas-desktop.css`: shared layout and desktop editorial design.
- `node scripts/build.cjs` regenerates the standalone root `index.html`. Commit it together with its sources. Render publishes only the root HTML.
- `node scripts/build.cjs --check` checks that the bundle matches the sources.

## Browser checks
With Playwright and its Chromium installed, run `node tests/smoke.cjs`. Optionally set `ATLAS_URL` to test a hosted build, or `CHROMIUM` to use an installed Chromium binary. The smoke check covers local-first browsing, budget edits and persistence, comparison and both map views.
