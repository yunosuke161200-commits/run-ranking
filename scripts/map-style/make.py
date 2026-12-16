import json, sys, copy
s = json.load(open(sys.argv[1]))  # OpenFreeMap の liberty スタイル
DROP = {'natural_earth','building-3d','poi_r20','poi_r7','poi_r1','highway-shield-non-us','highway-shield-us-interstate',
 'road_shield_us','road_one_way_arrow','road_one_way_arrow_opposite','boundary_3','boundary_2','boundary_disputed',
 'highway-name-path','highway-name-minor','road_area_pattern','label_country_1','label_country_2','label_country_3','label_state',
 'aeroway_taxiway','park_outline','landuse_hospital','landuse_school','airport'}
BR = '#6B3E1E'
C = dict(bg='#92D46B', res='#9DD874', park='#84C95E', grass='#A7DE80', wood='#6DB84F', water='#5BC0E6', shore='#EADFAE',
 road='#F6E7BC', roadc='#C9A86A', major='#FBEFC9', majorc='#B8925A', mw='#FFD98A', mwc='#A9783E', rail='#8A6A48',
 bld='#F4ECD2', bldo='#B89568', pitch='#B7E38E', cem='#7FBF5C', sand='#F1E3A6')
def scale(e, k):
    if isinstance(e,(int,float)): return e*k
    if isinstance(e,list) and e and e[0]=='interpolate':
        return e[:3]+[v if i%2==0 else scale(v,k) for i,v in enumerate(e[3:])]
    return e
out = []
for l in s['layers']:
    i = l['id']
    if i in DROP: continue
    p = l.setdefault('paint', {}); lay = l.setdefault('layout', {}); t = l['type']
    if i == 'background': p['background-color'] = C['bg']
    elif i == 'landuse_residential': p.clear(); p['fill-color'] = C['res']
    elif i == 'park': p.clear(); p['fill-color'] = C['park']
    elif i == 'landcover_grass': p.clear(); p['fill-color'] = C['grass']
    elif i == 'landcover_wood': p.clear(); p['fill-color'] = C['wood']
    elif i == 'landcover_wetland': p.clear(); p['fill-color'] = C['grass']
    elif i == 'landcover_sand': p.clear(); p['fill-color'] = C['sand']
    elif i == 'landuse_pitch': p.clear(); p['fill-color'] = C['pitch']; p['fill-outline-color'] = '#FFFFFF'
    elif i == 'landuse_track': p.clear(); p['fill-color'] = '#E9A36A'
    elif i == 'landuse_cemetery': p.clear(); p['fill-color'] = C['cem']
    elif i == 'water':
        out.append({'id':'water_shore','type':'line','source':'openmaptiles','source-layer':'water',
          'filter':l.get('filter',True) if l.get('filter') else ['all'],
          'paint':{'line-color':C['shore'],'line-width':['interpolate',['linear'],['zoom'],10,1,14,5,17,10]}})
        p.clear(); p['fill-color'] = C['water']
    elif i.startswith('waterway') and t=='line': p['line-color'] = C['water']; p['line-width'] = scale(p.get('line-width',1),1.4)
    elif i.startswith('aeroway'): p[('fill-color' if t=='fill' else 'line-color')] = '#D9E7B8'
    elif i == 'building':
        p.clear(); p['fill-color'] = C['bld']; p['fill-outline-color'] = C['bldo']
        p['fill-opacity'] = ['interpolate',['linear'],['zoom'],14,0,15.5,1]
    elif t == 'line' and l.get('source-layer') == 'transportation':
        if 'rail' in i:
            if 'hatching' in i: p['line-color'] = C['shore']
            else: p['line-color'] = C['rail']; p['line-width'] = scale(p.get('line-width',1),2.2)
            if 'hatching' in i: p['line-width'] = scale(p.get('line-width',1),1.0)
        elif 'path' in i:
            p['line-color'] = '#F3E3B0'
        else:
            cas = i.endswith('_casing')
            kind = 'mw' if 'motorway' in i else 'major' if ('trunk' in i or 'secondary' in i) else 'road'
            p['line-color'] = C[kind+'c'] if cas else C[kind]
            p['line-width'] = scale(p.get('line-width',1),1.35)
        if i.startswith('tunnel'): p['line-opacity'] = .45
    elif t == 'symbol':
        if 'text-field' in lay:
            lay['text-field'] = ['coalesce', ['get','name:ja'], ['get','name']]
        lay['text-font'] = ['Noto Sans Bold']
        lay.pop('text-transform', None)
        water = 'water' in i
        p.clear()
        p['text-color'] = '#FFFFFF'
        p['text-halo-color'] = '#2D7FA8' if water else BR
        p['text-halo-width'] = 2.2
        if i == 'poi_transit':
            l['filter'] = ['==',['get','class'],'railway']
            lay['icon-size'] = .9; lay['text-size'] = 13
        if i == 'label_other':
            lay['text-size'] = 11; p['text-halo-width'] = 1.6; p['text-opacity'] = .85
        if i in ('label_city','label_city_capital','label_town','label_village'):
            lay['icon-image'] = ''
    out.append(l)
    if i == 'park':
        out.append({'id':'park_trees','type':'fill','source':'openmaptiles','source-layer':'park','minzoom':13,
          'paint':{'fill-pattern':'pat-park','fill-opacity':['interpolate',['linear'],['zoom'],13,0,14,1]}})
    if i == 'landcover_wood':
        out.append({'id':'wood_trees','type':'fill','source':'openmaptiles','source-layer':'landcover','filter':l['filter'],'minzoom':12,
          'paint':{'fill-pattern':'pat-forest','fill-opacity':['interpolate',['linear'],['zoom'],12,0,13,1]}})
    if i == 'landuse_residential':
        out.append({'id':'residential_houses','type':'fill','source':'openmaptiles','source-layer':'landuse','filter':l.get('filter',['all']),'minzoom':14,
          'paint':{'fill-pattern':'pat-houses','fill-opacity':['interpolate',['linear'],['zoom'],14,0,15,.9,16,0]}})
HOUSE_A=['shop','clothing_store','grocery','bakery','butcher','alcohol_shop','pharmacy','laundry','hairdresser']
HOUSE_B=['restaurant','fast_food','cafe','bar','beer','ice_cream']
HOUSE_C=['office','bank','post','dentist','doctors','lodging','car','bicycle']
TREE=['park','playground','garden']
deco=[{'id':'deco_trees','type':'symbol','source':'openmaptiles','source-layer':'poi','minzoom':14,
  'filter':['match',['get','class'],TREE,True,False],
  'layout':{'icon-image':'tree','icon-size':['interpolate',['linear'],['zoom'],14,1,17,1.6],'icon-padding':4}},
 {'id':'deco_houses','type':'symbol','source':'openmaptiles','source-layer':'poi','minzoom':14.5,
  'filter':['match',['get','class'],HOUSE_A+HOUSE_B+HOUSE_C,True,False],
  'layout':{'icon-image':['match',['get','class'],HOUSE_A,'house-red',HOUSE_B,'house-yellow','house-blue'],
    'icon-size':['interpolate',['linear'],['zoom'],14.5,1.3,17,2],'icon-padding':6}}]
k=[x['id'] for x in out].index('waterway_line_label'); out[k:k]=deco
s['layers'] = out
s['name'] = 'Boss Run Field'
s['sources'] = {k:v for k,v in s['sources'].items() if k == 'openmaptiles'}
json.dump(s, open(sys.argv[2],'w'), ensure_ascii=False, separators=(',',':'))
print(len(out), 'layers', len(json.dumps(s))//1024, 'KB')
