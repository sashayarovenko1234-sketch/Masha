"""Generate offline English credits from the destination photo catalogue."""
import json
from html import escape
from pathlib import Path
from urllib.parse import unquote, urlsplit

public = Path(__file__).resolve().parents[1] / "public"
places = json.loads((public / "data/destinations.json").read_text())


def link(url, label):
    return f'<a href="{escape(url, quote=True)}">{escape(label)}</a>'


def license_link(name):
    for prefix, code in (("CC BY-SA ", "by-sa"), ("CC BY ", "by")):
        if name.startswith(prefix):
            version = "/".join(name.removeprefix(prefix).split())
            return link(f"https://creativecommons.org/licenses/{code}/{version}/", name)
    if name == "CC0":
        return link("https://creativecommons.org/publicdomain/zero/1.0/", name)
    return escape(name)


rows = []
for place in places:
    # Each source is an English Wikipedia or Wikivoyage article for this place.
    article = urlsplit(place["source"]).path.rsplit("/", 1)[-1]
    name = unquote(article).replace("_", " ")
    for number, photo in enumerate([place, *place.get("gallery", [])], start=1):
        rows.append(
            f'<tr><td>{escape(name)} · {number}</td>'
            f'<td>{link(photo["photoSource"], photo["credit"])}</td>'
            f'<td>{license_link(photo["license"])}</td></tr>'
        )

page = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Photography and sources — ATLAS TRAVEL</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
body{max-width:980px;margin:5vh auto;padding:0 20px;font:16px/1.6 system-ui;color:#192e25;background:#f7f5ef}
h1{font:normal clamp(38px,6vw,72px)/1.1 Georgia,serif}h2{font:normal 30px Georgia,serif;margin-top:1.75em}
a{color:#86442f}td,th{padding:10px 6px;text-align:left;border-bottom:1px solid #ccc;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse}
</style></head><body><main>
<a href="/#home">← ATLAS TRAVEL</a><h1>Photography and sources</h1>
<p>Photos have been resized, converted to WebP and cropped for display. Adaptations of CC BY-SA originals are distributed under their respective original licences.</p>
<h2>Panoramas</h2>
<p>The view from Chureito Pagoda in Fujiyoshida comes from
<a href="https://commons.wikimedia.org/wiki/File:Chuurei-tou_Fujiyoshida_17025277650_c59733d6ba_o.jpg">reggiepen</a>
(<a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>).
The Lake Como film is an excerpt from
<a href="https://commons.wikimedia.org/wiki/File:Como_MVI_1266.webm">Como MVI 1266 by Deror avi</a>.
The resized, silent excerpt is shared under <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</p>
<h2>Maps and travel data</h2>
<ul>
<li>The Vladivostok coastline is clipped and simplified from the
<a href="https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/">Natural Earth 1:10m land polygons</a>.
The globe uses <a href="https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-2/">Natural Earth II relief</a>.
Both datasets are in the <a href="https://www.naturalearthdata.com/about/terms-of-use/">public domain</a>.</li>
<li>City names come from <a href="https://api.travelpayouts.com/data/en/cities.json">Travelpayouts</a>.
Airport locations come from the <a href="https://ourairports.com/data/">OurAirports public-domain dataset</a>.</li>
<li>Monthly climate data comes from <a href="https://power.larc.nasa.gov/">NASA POWER</a>.
Exchange rates come from the <a href="https://www.cbr.ru/currency_base/daily/">Bank of Russia</a>.</li>
<li>Entry information for Russian passport holders uses the <a href="https://en.wikipedia.org/wiki/Visa_requirements_for_Russian_citizens">visa requirements reference</a>, reviewed on 4 December 2026.
Confirm the rules for your dates with the destination’s consulate.</li>
<li>Each guide links to its destination reference. Vladivostok venue details link to the cited guide or local operator.</li>
<li>Inter and PT Serif are distributed under the SIL Open Font License.
<a href="/fonts/Inter-LICENSE.txt">Inter licence</a> · <a href="/fonts/PTSerif-LICENSE.txt">PT Serif licence</a>.</li>
</ul>
<h2>Gallery credits</h2>
<table><thead><tr><th scope="col">Destination and photo</th><th scope="col">Creator and original file</th><th scope="col">Licence</th></tr></thead><tbody>
"""
(public / "credits.html").write_text(page + "\n".join(rows) + "\n</tbody></table></main></body></html>\n")
