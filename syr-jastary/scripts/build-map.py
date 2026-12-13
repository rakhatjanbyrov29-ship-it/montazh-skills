# Картаның деректерін (src/data/kyzylorda-map.json) жасайды.
# Деректер: geoBoundaries gbOpen KAZ ADM2 (OSM, ODbL) және Natural Earth 10m rivers.
# Қолдану: geoBoundaries-KAZ-ADM2_simplified.geojson -> adm2.geojson, ne_10m_rivers_lake_centerlines.* бар папкада:
#   python3 build-map.py ../src/data/kyzylorda-map.json
import json, math, shapefile, sys
from shapely.geometry import shape, LineString, mapping
from shapely.ops import unary_union, polylabel
from shapely.geometry import MultiLineString
d=json.load(open('adm2.geojson'))
ids={'Qyzylorda':'qyzylorda','Aral`skiy':'aral','Kazalinskiy':'kazaly','Karmakchinskiy':'karmakshy','Zhalagashskiy':'zhalagash','Terenozekskiy':'syrdarya','Shieliyskiy':'shieli','Zhanakorganskiy':'zhanakorgan'}
geoms={}
for f in d['features']:
    n=f['properties']['shapeName']
    if n in ids: geoms[ids[n]]=shape(f['geometry']).buffer(0)
# city sits inside syrdarya polygon in OSM 2017 data? subtract overlaps so areas don't double-paint
city=geoms['qyzylorda']
for k in list(geoms):
    if k!='qyzylorda': geoms[k]=geoms[k].difference(city)
region=unary_union(list(geoms.values()))
minx,miny,maxx,maxy=region.bounds
lat0=(miny+maxy)/2; kx=math.cos(math.radians(lat0))
W=1000; scale=W/((maxx-minx)*kx); H=(maxy-miny)*scale
def P(x,y): return ((x-minx)*kx*scale, (maxy-y)*scale)
def ring(coords):
    pts=[P(*c) for c in coords]
    return 'M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in pts)+'Z'
def path(g):
    polys=[g] if g.geom_type=='Polygon' else list(g.geoms)
    out=''
    for p in polys:
        p=p.simplify(0.004)
        if p.is_empty or p.area<1e-4: continue
        out+=ring(p.exterior.coords)
        for i in p.interiors: out+=ring(i.coords)
    return out
r=shapefile.Reader('ne_10m_rivers_lake_centerlines.shp')
fn=[x[0] for x in r.fields[1:]]
river=None
for sr in r.iterShapeRecords():
    rec=dict(zip(fn,sr.record))
    if rec['name']=='Syr Darya' and len(sr.shape.points)>100:
        pts=sr.shape.points; parts=list(sr.shape.parts)+[len(pts)]
        river=MultiLineString([pts[parts[i]:parts[i+1]] for i in range(len(parts)-1) if parts[i+1]-parts[i]>1])
rv=river.intersection(region.buffer(0.02))
lines=[rv] if rv.geom_type=='LineString' else [g for g in rv.geoms if g.geom_type=='LineString']
rpath=''
for l in lines:
    l=l.simplify(0.003)
    rpath+='M'+'L'.join(f'{P(*c)[0]:.1f} {P(*c)[1]:.1f}' for c in l.coords)
out={'viewBox':f'0 0 {W} {H:.0f}','districts':{},'river':rpath,
     'source':'geoBoundaries gbOpen KAZ ADM2 (OpenStreetMap, ODbL 1.0); Natural Earth 10m rivers (public domain)'}
for k,g in geoms.items():
    c=polylabel(g if g.geom_type=='Polygon' else max(g.geoms,key=lambda x:x.area), tolerance=0.01)
    out['districts'][k]={'d':path(g),'label':[round(P(c.x,c.y)[0],1),round(P(c.x,c.y)[1],1)]}
json.dump(out,open(sys.argv[1],'w'),ensure_ascii=False)
print(out['viewBox'], {k:len(v['d']) for k,v in out['districts'].items()}, len(rpath))
