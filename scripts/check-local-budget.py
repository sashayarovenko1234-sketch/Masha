"""Confirm migration of airfare-inclusive budgets in the built desktop site."""
import argparse
import json
import os
import shutil
from urllib.parse import urlencode

from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--url", default="http://127.0.0.1:3000")
args = parser.parse_args()
base = args.url.rstrip("/")
query = dict(origin="Москва", date="2027-07-01", nights=7, guests=2, tier="Стандарт")
old = [90000, 20000, 10000, 5000, 1000, 1000, 500, 0, 0, 0, 0, 500]
total = "18,000 ₽"

with sync_playwright() as pw:
    with pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH") or shutil.which("chromium")) as browser:
        page = browser.new_page()
        page.goto(base)
        page.get_by_role("heading", level=1).first.wait_for()
        page.evaluate("""({query,old}) => {
          localStorage.setItem('atlas:search', JSON.stringify({...query, where:'',budget:'',type:''}));
          localStorage.setItem('atlas:budget/japan/Стандарт/Москва/2027-07-01/7/2', JSON.stringify(old));
        }""", {"query": query, "old": old})
        page.goto(base + "/#budget/japan")
        page.reload()
        expect(page.locator(".budget-box h2")).to_have_text(total)
        assert page.locator(".expense input").count() == 10
        assert page.locator(".donut b").inner_text() == "10/10"
        assert total in page.locator(".barrow b").last.inner_text()
        page.get_by_label("Food", exact=True).fill("")
        assert page.locator(".donut b").inner_text() == "9/10"
        page.get_by_label("Food", exact=True).fill("0")
        assert page.locator(".donut b").inner_text() == "10/10"
        page.get_by_role("button", name="Premium", exact=True).click()
        assert page.locator(".donut b").inner_text() == "0/10"
        assert page.get_by_text("No entries", exact=True).count() > 0
        def compare_url(id_, costs):
            return base + "/#compare?" + urlencode(dict(ids=id_, cost=json.dumps({id_: costs}),
                                                         n=7, g=2, d=query["date"], t=query["tier"],
                                                         **{"from": query["origin"]}))
        page.goto(compare_url("japan", old))
        row = page.get_by_role("row", name="Total in-country budget")
        row.get_by_text(total, exact=True).wait_for()
        assert not page.get_by_text("128,000 ₽", exact=True).count()
        page.goto(compare_url("italy", [75000, None, *([0] * 10)]))
        row.get_by_text("0 ₽", exact=True).wait_for()
        page.goto(compare_url("japan", [75000, 30000, *([None] * 10)]))
        row.get_by_role("link", name="Build budget").wait_for()

print("Passed: local-only totals, ten expense fields, zero vs missing, old budgets and same-tab shared links.")
