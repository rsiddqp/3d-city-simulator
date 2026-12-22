"""Clip Transport Victoria GTFS shapes, calendars and stopping patterns to the playable city."""
import os,bisect,csv,datetime as dt,gzip,io,json,math,sys,urllib.request,zipfile
from collections import defaultdict,Counter
from pathlib import Path

def rows(z,name):
    with z.open(name+'.txt') as f:
        reader=csv.reader(io.TextIOWrapper(f,encoding='utf-8-sig'))
        next(reader)
        yield from reader

def seconds(t):
    h,m,s=map(int,t.split(':'))
    return h*3600+m*60+s

def inside(x,y,pad=0):
    return 144.934-pad<=x<=144.990+pad and -37.840-pad<=y<=-37.798+pad

def date(s):
    return dt.date.fromisoformat(s[:4]+'-'+s[4:6]+'-'+s[6:])

def pack(z,mode):
    routes={r[0]:r[2] for r in rows(z,'routes') if r[4]==('0' if mode==3 else '3')}
    stops={}
    for r in rows(z,'stops'):
        i=1 if mode==3 else 2
        if not r[i+1] or not r[i+2]:continue
        x,y=float(r[i+2]),float(r[i+1])
        if inside(x,y):stops[r[0]]=[mode,r[i],x,y]
    paths=defaultdict(list)
    for key,y,x,seq,d in rows(z,'shapes'):
        if x and y and d and inside(float(x),float(y),.009):
            paths[key].append((round(float(d)*10),round((float(x)-144.96)*1e6),round((float(y)+37.81)*1e6)))
    cal={}
    for r in rows(z,'calendar'):
        start,end=date(r[8]),date(r[9])
        cal[r[0]]={day for day in days if start<=day<=end and r[day.weekday()+1]=='1'}
    for svc,d,kind in rows(z,'calendar_dates'):
        day=date(d)
        if day in days:
            group=cal.setdefault(svc,set())
            if kind=='1':group.add(day)
            else:group.discard(day)
    trips={t:(routes[r],s,k,head) for r,s,t,k,head,*_ in rows(z,'trips') if k in paths and r in routes and cal.get(s)}
    calls=defaultdict(list)
    for r in rows(z,'stop_times'):
        if r[0] in trips and r[8] and r[1]:
            calls[r[0]].append((round(float(r[8])*10),seconds(r[1]),seconds(r[2] or r[1]),r[3]))
    labels=defaultdict(set)
    bearings=defaultdict(Counter)
    patterns={}
    for t,records in calls.items():
        route,svc,k,head=trips[t]
        points=paths[k]
        records.sort()
        valid=[i for i,r in enumerate(records) if r[3] in stops]
        if not valid or len(points)<2:continue
        first=max(0,valid[0]-1)
        subset=records[first:valid[-1]+2]
        if len(subset)<2:continue
        timing=[]
        # Limit gaps at the clipped boundary to avoid interpolating across missing suburbs.
        while len(subset)>2 and subset[1][0]-subset[0][0]>15000:subset.pop(0)
        while len(subset)>2 and subset[-1][0]-subset[-2][0]>15000:subset.pop()
        start=subset[0][1]
        for d,arr,dep,sid in subset:
            timing.extend([d,arr-start,dep-start])
            if sid in stops:
                labels[sid].add(route)
                j=min(len(points)-1,max(1,bisect.bisect_left(points,(d,))))
                a,b=points[j-1:j+1]
                bearings[sid][round(math.degrees(math.atan2((b[1]-a[1])*.79,b[2]-a[2])))]+=1
        if timing[-1]<=0:continue
        patterns.setdefault((route,k,head,tuple(timing),start),set()).update(cal[svc])
    for sid in labels:
        stopList.append(stops[sid]+[bearings[sid].most_common(1)[0][0],sorted(labels[sid])])
    indexes={}
    unique={}
    for (route,k,head,timing,start),dates in patterns.items():
        if k not in indexes:
            key=(route,tuple(paths[k]))
            if key not in unique:
                unique[key]=len(lines)
                lines.append([mode,route,[v for p in paths[k] for v in p]])
            indexes[k]=unique[key]
        mask=sum(1<<days.index(day) for day in dates)
        key=(indexes[k],head,timing,mask)
        groups[key].append(start)
    print(mode,len(labels),len(indexes),len(patterns),flush=True)

out=Path('public/transit.json.gz')

def reuse_latest():
    # Pages deploys a fresh checkout every hour. Carry forward the newest valid export.
    bundled=json.loads(gzip.decompress(out.read_bytes()))
    try:
        url='https://rsiddqp.github.io/3d-city-simulator/transit.json.gz'
        payload=urllib.request.urlopen(url,timeout=18).read()
        previous=json.loads(gzip.decompress(payload))
        if previous['first']>bundled['first'] and len(previous['stops'])>150 and previous['runs'] and previous['lines']:
            out.write_bytes(payload)
            bundled=previous
    except Exception as error:
        print('Keeping bundled timetable',error)
    age=(dt.date.today()-dt.date.fromisoformat(bundled['first'])).days
    return age<=7 or os.getenv('GITHUB_EVENT_NAME')=='push'

if __name__=='__main__':
    if '--refresh' in sys.argv and reuse_latest():sys.exit(0)
    if len(sys.argv)>1 and sys.argv[1]!='--refresh':source=sys.argv[1]
    else:
        api='https://opendata.transport.vic.gov.au/api/3/action/package_show?id=gtfs-schedule'
        url=json.load(urllib.request.urlopen(api,timeout=45))['result']['resources'][0]['url']
        source=io.BytesIO(urllib.request.urlopen(url,timeout=180).read())
    outer=zipfile.ZipFile(source)
    first=dt.date(*outer.getinfo('3/google_transit.zip').date_time[:3])-dt.timedelta(days=1)
    days=[first+dt.timedelta(days=i) for i in range(31)]
    stopList,lines,groups=[],[],defaultdict(list)
    for mode in (3,4):pack(zipfile.ZipFile(io.BytesIO(outer.read(str(mode)+'/google_transit.zip'))),mode)
    assert len(stopList)>150 and len(lines)>50
    data=dict(first=str(first),stops=stopList,lines=lines,runs=[[*key,sorted(times)] for key,times in groups.items()])
    if '--refresh' in sys.argv and data['first']<=json.loads(gzip.decompress(out.read_bytes()))['first']:sys.exit(0)
    out.write_bytes(gzip.compress(json.dumps(data,separators=(',',':')).encode(),mtime=0))
