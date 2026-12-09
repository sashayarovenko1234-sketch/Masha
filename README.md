# ATLAS TRAVEL
Desktop-first static travel atlas. The hosted version serves optimized photographs separately; the download assembles one HTML file with the full site and all its photographs. Once saved, this file needs no server. Credit and license links are retained in the captions. Catalog, maps, budget and itinerary work offline.

## Editing and release
- `src/index.html`: editable document shell.
- `src/atlas-data.js`: curated catalog, map geometry and photo records.
- `src/atlas-router.js`: stable hash routes for hosted and offline copies.
- `src/atlas-app.js`: navigation and interface for destinations, planning, budgeting and maps.
- `src/atlas-budget.js` and `src/atlas-itinerary.js`: browser-independent budget and itinerary calculations.
- `src/atlas-base.css` and `src/atlas-desktop.css`: shared layout and desktop editorial design.
- `public/media`: credited WebP originals for guides and full-size gallery views, plus smaller images in `thumbs` for cards.
- `node scripts/build.cjs` generates the root hosted `index.html` and `public/offline.html`. Commit both, the generated `public/offline-parts/` changes, and the edited sources. The existing Render build copies the root HTML into `public/` and serves this directory; the other files under `public/` are already present.
- `node scripts/build.cjs --check` checks that both bundles match the sources.
- Above 16 MB, `public/offline.html` is the online download page. It verifies the SHA-256 of each part and saves one standalone `ATLAS-TRAVEL.html`. Use `node scripts/build.cjs --standalone=/tmp/ATLAS-TRAVEL.html` to create the same file locally. Parts for the photo library have independent boundaries, so edits to the page and styles can reuse them. The 4 MiB part limit and 40-part download limit are unchanged.
- The build validates each photograph’s ID, credit and link metadata, all referenced WebP filenames, and their file headers. The hosted build keeps separate photo assets. The offline file packs the exact same full photo bytes in compact ASCII; it creates a local browser URL only when an image is needed. No picture is recompressed. The one-file copy does not fetch photos or other site assets from the network.
- Run `CHROMIUM=/path/to/chromium node --test tests/offline-photographs.cjs` to check the codec, the catalogue/asset inventory and every photograph’s complete bytes in a browser with networking disabled (omit `CHROMIUM` to use Playwright’s default).

## Browser checks
Run `node --test tests/domain.test.cjs tests/offline-parts.test.cjs` for routing, budget and offline part tests (no dependencies).
With Playwright and its Chromium installed, run `node tests/smoke.cjs` for the offline build. For the hosted build, set `ATLAS_URL` to its URL. Optionally set `CHROMIUM` to use an installed Chromium binary. Checks cover thumbnails, the photo gallery, catalog navigation, budget edits and persistence, route planning, comparison and both map views.


## New photographs in 3.16
Resized for web without changing the source aspect ratio; covers and thumbnails may crop visually. The uncropped viewer shows each full composition. Both WebP sizes for each work retain the license listed here.
- `atlas-3-3.webp`: [Hạ Long Bay, Vietnam](https://commons.wikimedia.org/wiki/File:H%E1%BA%A1_Long_Bay_Panorama%2C_Vietnam.jpg), Mustang Joe, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
- `atlas-4-3.webp`: [Cliffs at Uluwatu Temple, Bali](https://commons.wikimedia.org/wiki/File:Cliff_at_Uluwatu_temple%2C_Bali.jpg), Emma THERY, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- `atlas-37-0.webp`: [Dubrovnik Old Town and City Walls, Croatia](https://commons.wikimedia.org/wiki/File:Dubrovnik_Old_Town_1.jpg), kallerna, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Photo loading in 3.17

The hosted home page requests postcard thumbnails only as the gallery rail approaches the viewport and each card comes into view. Offscreen cards keep their illustrated placeholders until needed. Photo quality, full-size viewing and the self-contained offline edition are unchanged. Browsers without intersection observation use native image lazy-loading.

## Itinerary journal in 3.18

The planner shows a count of hubs, visits and transfer days. Day cards distinguish visits from transfers and free days, and show credited photo previews only when that specific place is on the day's route. Previews open the existing full-photo viewer. Going back from a place guide restores the itinerary controls for that history entry.

## Destination comparison covers in 3.19

Comparison cards show credited destination photographs where available, with an illustration otherwise. The selected month highlights seasonal guidance, while editorial crowd scores use a separate ten-part scale and do not change with the month. Opening a guide and going back restores the comparison inputs.

## China and Egypt photographs in 3.20

- [Great Wall at Mutianyu, China](https://commons.wikimedia.org/wiki/File:The_Mutianyu_section_of_the_Great_Wall_of_China.jpg) by Lloyd Tudor, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [Pyramids of Giza, Egypt](https://commons.wikimedia.org/wiki/File:The_Great_Pyramids_of_Giza_in_Egypt.jpg) by 3del s3d, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Both photographs were resized and converted to WebP under the same licenses; the gallery can crop on display, but its full viewer shows the original framing.

## Browse photo postcards by region in 3.21

The home gallery groups postcards by atlas region, shows counts, and keeps the selected group in sync with the full-size viewer. Keyboard controls and the thumbnail rail work within the selected group; returning to all regions restores the full collection.

## World map postcards in 3.22

Click a pin or use the keyboard-accessible Locate button in the country directory to open its postcard below the map. Where available, the card includes a credited photograph and direct access to the pictured place. The same selection works in the globe and flat map, and Reset view clears it.

## ATLAS TRAVEL 5.0

- English world atlas: city guides, seven category filters shared by the place list and map, detailed place profiles, and country-level editorial collections.
- Country and place scales distinguish estimates, editorial assessments and unavailable data. The city map distinguishes verified site coordinates from approximate regional hubs; it does not provide street or trail navigation.
- Ready-to-use itineraries show seasonal guidance, planned stops and flexible days against a domestic budget in rubles, without airfare. Verified rail corridors link to operators; prices, schedules and seat availability are not live.
- Place and route guides open a saved, activity-specific packing checklist and official references where available.
- Run `node tests/release-5.cjs` for the integrated Vladivostok and Barcelona paths. Use `ATLAS_URL` to test the hosted build instead of the standalone file.

## Tokyo–Kyoto field guide expansion

- [Shibuya Crossing at night](https://commons.wikimedia.org/wiki/File:2025_Shibuya_Crossing_at_night.jpg), Kakidai, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- [Arashiyama Bamboo Grove](https://commons.wikimedia.org/wiki/File:Bamboo_Grove,_Arashiyama,_Kyoto,_Japan.jpg), Basile Morin, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The photos are resized WebP derivatives under the same licenses. Map markers for Sensō-ji, Shibuya Crossing, Fushimi Inari and Arashiyama reference published geotagged viewpoints on or by the site. They are not street or trail navigation. The packing and visit notes are separate from the photographic sources.

## City editions in 5.1

The city lead pairs a real cover with a direct place-guide link. In the unfiltered city list, a small contact sheet highlights other credited photographs from the same city. Exact pin counts reflect the same filter as the list and map. Starting an itinerary from the cover carries the selected city and category into the planner, and back navigation returns to that cover action.

## Itinerary studio

The trip brief groups timing, route, budget and estimate assumptions. The live quote uses the same calculated total as the selected itinerary (domestic expenses only). Its comparison and day-plan buttons focus their destination headings without changing the saved route or page URL.

The travel journal includes a keyboardable day index for trips up to 60 days. Each photographed spread only uses a location scheduled for that day; transfer and flexible days have separate labels. The active day survives reload, and returning from a stop guide restores focus to that stop.

In 5.2, the budget ledger breaks down the estimate and separates the already-included intercity allowance from other expenses. The style controls change the price assumptions without changing the route, and the budget can be opened directly from the trip brief.

### Local coastline layer

The city and place maps for Vladivostok, Lisbon and Barcelona can show simplified offline land outlines. Source: [Natural Earth 1:10m Land, v5.1.1](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/), [public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/). The input is [the tagged GeoJSON](https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.1/geojson/ne_10m_land.geojson). Run `python3 scripts/local-coastlines.py ne_10m_land.geojson` with Shapely and replace the generated constant in `src/atlas-data.js` before rebuilding. Maps outside the extract use the grid or world overview. Outlines are for orientation only, not for routes, streets, trails or navigation.

### Growing the photographic catalog

`node scripts/photo-coverage.cjs --json` lists the countries, regions and exact places that still need their own photos. Check each candidate against the place name and attribution source before adding it. Keep the 1280px-or-larger WebP and a small thumbnail where a source permits them; the downloadable atlas uses the original WebP bytes.

When the standalone HTML reaches 16 MB, the build publishes a small download page at the same `/offline.html` address, plus content-addressed, checked parts in `public/offline-parts/`. The user prepares and saves one self-contained HTML file. The online site loads none of the parts during normal browsing. Commit the generated download page and current parts together; `--check` verifies every byte and rejects stale parts. To create the standalone HTML directly from a checkout, use `node scripts/build.cjs --standalone=/path/to/ATLAS-TRAVEL.html`. Neither the saved file nor the offline planner accesses the network to show photos.
