#!/usr/bin/env python3
"""Refresh a small factual event index from City of Melbourne's public What's On listings.
Only event name, date range, venue, address, published map coordinates and source URL.
No descriptions, images or credentials are copied. Retain last good snapshot on failure.
"""
import concurrent.futures
import datetime as dt
import html
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import urllib.request
from urllib.parse import urljoin, urlparse
from zoneinfo import ZoneInfo

BASE = "https://whatson.melbourne.vic.gov.au"
PAGES = [BASE + "/", BASE + "/things-to-do/whats-on-today", BASE + "/things-to-do/whats-on-this-week-in-melbourne"]
OUTPUT = Path(__file__).resolve().parents[1] / "public/events.json"

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Unwalked Melbourne event index (public listings; github.com/rsiddqp/3d-city-simulator)"})
    with urllib.request.urlopen(req, timeout=15) as response:
        return response.read().decode("utf-8")

class ListingLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "a" and a.get("data-gtm-trigger") == "listing-tile-link":
            url = urljoin(BASE, a.get("href", ""))
            if urlparse(url).netloc == urlparse(BASE).netloc and urlparse(url).path.startswith("/things-to-do/"):
                self.links.append(url)

def read_event(url):
    try:
        data = fetch(url)
        for match in re.finditer(r'<script[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', data, re.S):
            event = json.loads(match.group(1))
            if event.get("@type") != "Event" or event.get("eventStatus", "").endswith(("Cancelled", "Postponed")):
                continue
            loc = event.get("location", {})
            geo = loc.get("geo", {})
            if not geo:
                m = re.search(r'data-listing-map-location-value\s*=\s*([\'"])(.*?)\1', data, re.S)
                if not m:
                    continue
                geo = json.loads(html.unescape(m.group(2)))
            lat = float(geo.get("lat", geo.get("latitude")))
            lng = float(geo.get("lng", geo.get("longitude")))
            if not (144.945 <= lng <= 144.99 and -37.83 <= lat <= -37.798):
                continue
            start = event["startDate"][:10]
            end = (event.get("endDate") or start)[:10]
            today = dt.datetime.now(ZoneInfo("Australia/Melbourne")).date()
            if dt.date.fromisoformat(end) < today or dt.date.fromisoformat(start) > today + dt.timedelta(days=45):
                continue
            addr = loc.get("address", {})
            address = ", ".join(str(x) for x in [addr.get("streetAddress"), addr.get("addressLocality"), addr.get("postalCode")] if x)
            return {"title": event["name"], "venue": loc.get("name", ""), "address": address, "start": start, "end": end, "location": {"lat": lat, "lng": lng}, "url": url}
    except Exception as exc:
        print(f"Skipped {url}: {exc}", file=sys.stderr)
    return None

def main():
    links = []
    for page in PAGES:
        try:
            parser = ListingLinks()
            parser.feed(fetch(page))
            links.extend(parser.links)
        except Exception as exc:
            print(f"Listing unavailable: {page}: {exc}", file=sys.stderr)
    urls = list(dict.fromkeys(links))[:36]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        events = [e for e in pool.map(read_event, urls) if e]
    if not events:
        print("No dated geocoded events fetched; retaining previous snapshot.", file=sys.stderr)
        return 1
    stamp = dt.datetime.now(dt.timezone.utc).isoformat()
    OUTPUT.write_text(json.dumps({"retrieved": stamp, "events": events}, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Indexed {len(events)} CBD events from {len(urls)} listings as of {stamp}")
    return 0

if __name__ == "__main__":
    sys.exit(main())
