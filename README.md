# ATLAS TRAVEL
Desktop-first static travel atlas. The hosted version serves optimized photographs separately; the downloadable `public/offline.html` includes the full site and all its photographs, with no server required. Credit and license links are retained in the captions. Catalog, maps, budget and itinerary work offline.

## Editing and release
- `src/index.html`: editable document shell.
- `src/atlas-data.js`: curated catalog, map geometry and photo records.
- `src/atlas-router.js`: stable hash routes for hosted and offline copies.
- `src/atlas-app.js`: navigation and interface for destinations, planning, budgeting and maps.
- `src/atlas-budget.js` and `src/atlas-itinerary.js`: browser-independent budget and itinerary calculations.
- `src/atlas-base.css` and `src/atlas-desktop.css`: shared layout and desktop editorial design.
- `public/media`: credited WebP originals for guides and full-size gallery views, plus smaller images in `thumbs` for cards.
- `node scripts/build.cjs` generates the root hosted `index.html` and `public/offline.html`. Commit both with the edited sources. The existing Render build copies the root HTML into `public/` and serves this directory; the other files under `public/` are already present.
- `node scripts/build.cjs --check` checks that both bundles match the sources.

## Browser checks
Run `node --test tests/domain.test.cjs` for the domain and routing tests (no dependencies).
With Playwright and its Chromium installed, run `node tests/smoke.cjs` for the offline build. For the hosted build, set `ATLAS_URL` to its URL. Optionally set `CHROMIUM` to use an installed Chromium binary. Checks cover thumbnails, the photo gallery, catalog navigation, budget edits and persistence, route planning, comparison and both map views.
