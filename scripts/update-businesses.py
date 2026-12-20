"""Refresh the directory from Melbourne CLUE (CC BY; annual census, not live listings)."""
import json, urllib.request, urllib.parse, pathlib, sys
base='https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/business-establishments-with-address-and-industry-classification/'
def read(path,params):
    with urllib.request.urlopen(base+path+'?'+urllib.parse.urlencode(params),timeout=90) as r:return json.load(r)
if len(sys.argv)>1:
    data=json.load(open(sys.argv[1]))
    year=max(str(r['census_year'])[:4] for r in data)
else:
    year=read('records',{'select':'max(census_year) as latest','limit':1})['results'][0]['latest'][:4]
    data=read('exports/json',{'select':'trading_name,business_address,industry_anzsic4_code,industry_anzsic4_description,longitude,latitude,census_year','where':f"census_year = date'{year}-01-01' AND longitude >= 144.94 AND longitude <= 144.99 AND latitude >= -37.83 AND latitude <= -37.79"})
rows=[];seen=set()
for r in data:
    name=(r.get('trading_name') or '').strip(); code=r.get('industry_anzsic4_code') or ''
    if not name or name.lower() in ('vacant','unknown','not stated','not disclosed') or len(name)>150:continue
    cat='food' if code[:2]=='45' else 'shopping' if code[:2] in ('41','42') else 'culture' if code[:2] in ('44','89') or code in ('9003','9131','9113') else 'services' if code[:2]=='85' or code in ('9511','9531','9111','4000') else 'transport' if code=='4720' else None
    lng,lat=r.get('longitude'),r.get('latitude')
    if not cat or lng is None or lat is None:continue
    k=(name.lower(),round(lng,5),round(lat,5))
    if k in seen:continue
    seen.add(k);rows.append([name,r.get('business_address') or '',r.get('industry_anzsic4_description') or '',cat,round(lng,6),round(lat,6)])
out=pathlib.Path(__file__).resolve().parent.parent/'public/businesses.json'
out.write_text(json.dumps({'year':year,'places':rows},ensure_ascii=False,separators=(',',':')))
print(year,len(rows),out.stat().st_size,'bytes')
