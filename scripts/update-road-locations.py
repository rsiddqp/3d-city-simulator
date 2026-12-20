#!/usr/bin/env python3
"""Join recent AIRS hourly count-line IDs to the most recent published coordinates.
The current City of Melbourne records may omit geometry. Only match stable ID AND
name; never invent locations. City of Melbourne Open Data, CC BY 4.0.
"""
import concurrent.futures, datetime as dt, json, urllib.parse, urllib.request
from pathlib import Path
BASE='https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/transport-activity-counts/records?'
OUTPUT=Path(__file__).resolve().parents[1]/'public/road-locations.json'
def read(**params):
    req=urllib.request.Request(BASE+urllib.parse.urlencode(params),headers={'User-Agent':'Unwalked Melbourne open data index'})
    with urllib.request.urlopen(req,timeout=30) as r:return json.load(r)['results']
def main():
    latest=read(select='max(datetime) as latest',where='geo_point_2d is not null',limit=1)[0]['latest']
    stamp=dt.datetime.fromisoformat(latest)
    start=(stamp-dt.timedelta(hours=23)).isoformat()
    where=f"geo_point_2d is not null AND datetime >= '{start}'"
    params=dict(where=where,select='countlineid,countlinename,geo_point_2d,datetime',order_by='datetime DESC',limit=100)
    def batch(offset):return read(**params,offset=offset)
    out={}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for rows in pool.map(batch,range(0,1200,100)):
            for r in rows:
                p=r.get('geo_point_2d');k=str(r.get('countlineid',''))
                if not p or not k or not r.get('countlinename'):continue
                if 144.93<=p['lon']<=145.01 and -37.85<=p['lat']<=-37.78:
                    out.setdefault(k,[r['countlinename'],p['lon'],p['lat'],r['datetime']])
    if len(out)<20: raise RuntimeError('Too few valid count lines; keep previous inventory')
    OUTPUT.write_text(json.dumps({'retrieved':dt.datetime.now(dt.timezone.utc).isoformat(),'geometryLatest':latest,'lines':out},separators=(',',':'))+'\n')
    print('Mapped',len(out),'count lines; geometry dated',latest)
if __name__=='__main__':main()
