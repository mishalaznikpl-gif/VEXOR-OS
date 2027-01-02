"""Read the public ATB online catalogue. No account, store cookies or customer data.
Run with Python 3.11+ and lxml. Only the displayed price; not a branch or stock feed.
"""
import argparse
import datetime as dt
from decimal import Decimal
from email.utils import parsedate_to_datetime
import json
from pathlib import Path
import re
import sys
import time
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser
from lxml import html

BASE = "https://www.atbmarket.com"
CITY = "novovolynsk"
CATALOG = BASE + "/" + CITY + "/catalog/"
PAGES = json.loads(Path(__file__).with_name("categories.json").read_text())
AGENT = "VexorCatalog/4.2 (public price comparison)"
UTC = dt.timezone.utc

def now():
    return dt.datetime.now(UTC).replace(microsecond=0)

def iso(t):
    return t.astimezone(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")

def space(s):
    return " ".join(s.split())

def parse_page(body, slug, at):
    page = html.fromstring(body.decode("utf-8"))
    if ("Нововолинськ" not in page.xpath("string(//h1)") or
            CATALOG + slug not in page.xpath('//link[@rel="canonical"]/@href')):
        raise ValueError("unexpected context, city or category")
    out = []
    for card in page.xpath('//article[contains(concat(" ",normalize-space(@class)," ")," catalog-item ")]'):
        if any(s in card.get("class","") for s in ("not-available", "cardsale", "sold-out")):
            continue
        links = card.xpath('.//a[starts-with(@href,"/product/") and normalize-space(.)!=""]')
        prices = card.xpath('.//data[contains(@class,"product-price__top")]')
        if not links or not prices:
            continue
        name = space(links[0].text_content())
        path = links[0].get("href")
        price = prices[0]
        raw = price.get("value", "")
        unit = space(price.xpath('string(.//abbr[1])')).replace(" ", "")
        if not (re.fullmatch(r"/product/[a-z0-9_-]+", path) and 1 < len(name) <= 180 and
                re.fullmatch(r"[0-9]{1,6}(?:\.[0-9]{1,2})?",raw) and unit in ("грн/шт","грн/кг")):
            continue
        cost = int(Decimal(raw)*100)
        if cost <= 0:
            continue
        out.append(dict(product=name, path=path, cents=cost, unit=unit[4:],
                        page=slug, observedAt=iso(at)))
    if not out:
        raise ValueError("no valid public prices")
    return out

def request(url):
    req = Request(url, headers={"User-Agent":AGENT, "Accept-Language":"uk"})
    with urlopen(req, timeout=22) as r:
        if r.status != 200 or r.geturl() != url:
            raise ValueError("unexpected response")
        raw = r.read(5_000_001)
        if len(raw)>5_000_000:
            raise ValueError("oversized response")
        at = parsedate_to_datetime(r.headers["Date"]) if r.headers.get("Date") else now()
        if not now()-dt.timedelta(hours=6) <= at <= now()+dt.timedelta(minutes=5):
            raise ValueError("invalid server date")
        return raw, min(now(),at)

def run(out, saved=None):
    if not saved:
        robots = RobotFileParser()
        robots.parse(request(BASE+"/robots.txt")[0].decode("utf8").splitlines())
        pause = max(2,robots.crawl_delay(AGENT) or 0)
    products, pages, conflicts = {}, [], set()
    for slug in PAGES:
        if not re.fullmatch(r"[a-z0-9-]+",slug):
            raise ValueError("unsafe slug")
        try:
            if saved:
                p = saved / (slug+".live")
                h = Path(str(p)+".headers")
                if not h.exists():
                    h = p.with_suffix(".headers")
                at = parsedate_to_datetime(re.findall(r"^date: (.+)$",h.read_text(),re.I|re.M)[-1])
                body = p.read_bytes()
            else:
                time.sleep(pause)
                if not robots.can_fetch(AGENT, CATALOG+slug):
                    raise PermissionError("catalog not allowed")
                body,at = request(CATALOG+slug)
            rows = parse_page(body,slug,at)
            for x in rows:
                key = x["path"]
                prev = products.get(key)
                if prev and (prev["unit"],prev["cents"])!=(x["unit"],x["cents"]):
                    conflicts.add(key)
                elif not prev or x["observedAt"] > prev["observedAt"]:
                    products[key]=x
            pages.append(slug)
            print(slug,len(rows),flush=True)
        except Exception as e:
            print(slug, type(e).__name__, str(e)[:110],file=sys.stderr)
            if getattr(e,'code',0) in (401,403,429) or isinstance(e,PermissionError):
                raise
    items=[x for k,x in sorted(products.items()) if k not in conflicts]
    if len(pages)<len(PAGES)*0.8 or len(items)<120:
        raise SystemExit("insufficient coverage; last successful file unchanged")
    report=dict(schema=1, merchant="atb", region=CITY, scope="catalog", currency="UAH",
                observedAt=max(x["observedAt"] for x in items),
                pages=len(pages), expected=len(PAGES), items=items)
    out.parent.mkdir(parents=True,exist_ok=True)
    tmp=out.with_suffix(".tmp")
    tmp.write_text(json.dumps(report,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
    tmp.replace(out)
    print("Unique offers:", len(items),"Conflicts omitted:",len(conflicts))

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--out",type=Path,default=Path(__file__).resolve().parents[1]/"data"/"atb.json")
    args=p.parse_args()
    run(args.out)
