"""Build a historical seven-day car-count profile from CoM AIRS, CC BY."""
import json,sys,urllib.parse,urllib.request,pathlib,collections,datetime
base='https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/transport-activity-counts-copy/'
def read(path,params):
    with urllib.request.urlopen(base+path+'?'+urllib.parse.urlencode(params),timeout=90) as r:return json.load(r)
if len(sys.argv)>1:
    rows=json.load(open(sys.argv[1]));start='2026-04-29';end='2026-05-06'
else:
    from zoneinfo import ZoneInfo
    latest=read('records',{'select':'max(from) as latest','where':"class = 'car'",'limit':1})['results'][0]['latest']
    tz=ZoneInfo('Australia/Melbourne');end_dt=datetime.datetime.fromisoformat(latest).astimezone(tz).replace(hour=0,minute=0,second=0,microsecond=0);start_dt=end_dt-datetime.timedelta(days=7)
    start=start_dt.date().isoformat();end=end_dt.date().isoformat()
    g='countlocationid,countlinename,countlocationlat,countlocationlong'
    rows=read('exports/json',{'select':g+',sum(count) as vehicles','where':"class = 'car' AND from >= '"+start_dt.isoformat()+"' AND from < '"+end_dt.isoformat()+"'",'group_by':g})
totals={}
for r in rows:
    if 'road' not in (r.get('countlinename') or '').lower():continue
    key=r['countlocationid'];lng=float(r['countlocationlong']);lat=float(r['countlocationlat'])
    if not 144.94<lng<144.99 or not -37.83<lat<-37.79:continue
    if key not in totals:totals[key]=[r['countlinename'],round(lng,6),round(lat,6),0]
    totals[key][3]+=r['vehicles'] or 0
out=pathlib.Path(__file__).resolve().parent.parent/'public/traffic-profile.json'
out.write_text(json.dumps({'start':start,'end':end,'days':7,'sensors':list(totals.values())},separators=(',',':')))
print(len(totals),'road count lines',start,end)
