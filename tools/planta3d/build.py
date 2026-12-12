"""Construye los visores 3D autocontenidos de ESSMOR.

python3 tools/planta3d/build.py --plant-only
  Actualiza únicamente public/demos/planta-3d.html.
Sin --plant-only también reconstruye la línea embebida del informe.
Usa resultados del pipeline cuando existen; en el paquete distribuido utiliza
los mismos datasets sintéticos conservados en tools/operaciones/data.
"""
import re
import argparse, json, os, statistics

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
RUN = os.path.join(ROOT, 'tools', 'out', 'run')
PACKAGED_DATA = os.path.join(ROOT, 'tools', 'operaciones', 'data')
BRAND = 'ESSMOR'
# Empresa ficticia de las demos: se lee de src/content.mjs (BRAND.plant) para no duplicar el nombre.
COMPANY = re.search(r"plant:\s*'([^']+)'", open(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'src', 'content.mjs'), encoding='utf8').read()).group(1)


def kpis():
    pipeline_ready = all(os.path.isfile(os.path.join(RUN, name)) for name in ('out.json', 'bdr.json'))
    data_dir = RUN if pipeline_ready else PACKAGED_DATA
    with open(os.path.join(data_dir, 'out.json' if pipeline_ready else 'demo.json'), encoding='utf8') as source:
        d = json.load(source)
    with open(os.path.join(data_dir, 'bdr.json'), encoding='utf8') as source:
        bdr = json.load(source)
    D, BIT, KG, META = d['D'], d.get('BIT') or {}, (d.get('KG') or {}).get('kg', {}).get('maq', {}), d['META']
    maq = {}
    for k, v in D.items():
        o = v.get('oee') or {}
        b = (BIT.get('maq') or {}).get(k, {})
        cats = sorted(b.get('cats', []), key=lambda x: -x['min'])
        cats = [c for c in cats if c['cat'] != 'Colación']
        maq[k] = dict(prod=v['prod'], merma=v['pct'], oee=o.get('oee'), meta=o.get('meta'),
                      serie=[dict(mes=x['mes'], oee=x['oee']) for x in o.get('serie', [])],
                      det=(b.get('kpi') or {}).get('pct'), mtbf=(b.get('kpi') or {}).get('mtbf'),
                      cause=(f"{cats[0]['cat'].lower()} ({cats[0]['pct']:.0f}% del tiempo detenido)".replace('.', ',') if cats else None))
    for k, v in KG.items():
        if k not in maq:
            maq[k] = dict(prod=v['kg'], merma=v['pct'], kgml=v['kgml'])
    for r in bdr['ppto']:
        if r['k'] in ('PO1', 'DI1'):
            maq[r['k']] = dict(prod=sum(r['r']))
    P = sum(v['prod'] for v in D.values()); C = sum(v['chat'] for v in D.values())
    oeepl = [x['oee'] for x in (META.get('oeePl') or [])]
    mes = bdr['bob']['mes']; kg = sum(x[1] for x in mes); kd = sum(x[2] for x in mes); rol = sum(x[3] for x in mes); dias = sum(x[4] for x in mes)
    rend = [x for x in bdr['bob']['of']['% Kg Madera Aserrada por Trozos'] if x]
    return dict(periodo=META['periodo'], fecha=META['fecha'], maq=maq,
                plant=dict(oee=statistics.mean(oeepl) if oeepl else None, merma=C / (P + C) * 100, prod=P, det=(BIT.get('planta') or {}).get('pct')),
                ase=dict(tonDia=kg / dias / 1000, trozosDia=rol / dias, lamp=kd / kg * 100, rend=statistics.mean(rend)))


def build(mode, kpi):
    t = open(os.path.join(HERE, 'template.html'), encoding='utf8').read()
    rep = {'__CSS__': open(os.path.join(HERE, 'viewer.css'), encoding='utf8').read() + '\n' + open(os.path.join(ROOT, 'src/assets/brand.css'), encoding='utf8').read(),
           '__ESSMOR_BRAND_SYMBOL__': open(os.path.join(ROOT, 'public/img/essmor-symbol.svg'), encoding='utf8').read(),
           '__THREE__': open(os.path.join(ROOT, 'tools', 'vendor', 'three.min.js'), encoding='utf8').read(),
           '__ENGINE__': open(os.path.join(HERE, 'engine.js'), encoding='utf8').read(),
           '__KPI__': json.dumps(kpi, ensure_ascii=False, separators=(',', ':'), allow_nan=False).replace('<', '\\u003c'), '__MODE__': mode,
           '__BRAND_UP__': BRAND.upper(), '__BRAND__': BRAND, '__COMPANY__': COMPANY}
    for k, v in rep.items():
        t = t.replace(k, v)
    return t


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--plant-only', action='store_true', help='No modifica la línea 3D embebida en Operaciones.')
    args = parser.parse_args()
    k = kpis()
    out = os.path.join(ROOT, 'public', 'demos', 'planta-3d.html')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w', encoding='utf8').write(build('plant', k))
    if not args.plant_only:
        open(os.path.join(ROOT, 'tools', 'operaciones', 'linea3d.html'), 'w', encoding='utf8').write(build('line', {}))
    print('planta-3d.html', round(os.path.getsize(out) / 1e6, 2), 'MB' + (' · sólo planta' if args.plant_only else ' · línea 3D lista'))
