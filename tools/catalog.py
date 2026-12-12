"""Catálogo maestro de la planta maderera ficticia.

Genera tools/out/catalog.json: máquinas y SKU compartidos por todas las demos
(almacén, operaciones, planta 3D). Determinístico (semilla fija).
"""
import json, os, random

random.seed(20261011)
OUT = os.path.join(os.path.dirname(__file__), 'out')

# Código, nombre, nave, área de proceso, color de identificación
MACHINES = [
    ('CP1', 'Cepilladora 1', 'NAVE 1', 'Cepillado', '#6c9f98'),
    ('CP2', 'Cepilladora 2', 'NAVE 1', 'Cepillado', '#68835b'),
    ('MO1', 'Moldurera 1', 'NAVE 2', 'Moldurado', '#a99fc4'),
    ('MO2', 'Moldurera 2', 'NAVE 2', 'Moldurado', '#7fa4a1'),
    ('FJ1', 'Finger-joint 1', 'NAVE 2', 'Finger-joint', '#c4a274'),
    ('RE1', 'Reaserradora 1', 'NAVE 2', 'Reaserrío', '#b28691'),
    ('LA1', 'Laminadora MLC', 'NAVE 3', 'Laminado', '#b1846c'),
    ('PO1', 'Polinera', 'NAVE 2', 'Impregnado', '#7c90b0'),
    ('DI1', 'Dimensionadora', 'NAVE 3', 'Dimensionado', '#a0ad6e'),
]

DENS = {'seco': 470, 'verde': 820, 'imp': 640, 'mlc': 480}  # kg/m³ (pino radiata)


def pulg(mm):
    return {19: '1', 25: '1', 32: '1 1/4', 41: '2', 45: '2', 65: '3', 70: '3', 90: '4', 115: '5', 138: '6', 185: '8', 235: '10'}.get(mm, '')


def items():
    out = []
    # (máquina, familia, línea, clasificación, espesor, ancho, largos, densidad, calidad)
    for t, w in [(41, 65), (41, 90), (41, 115), (41, 138), (41, 185), (41, 235), (19, 90), (19, 138), (65, 65), (90, 90)]:
        for L in (3200, 4000, 4880):
            out.append(('CP1', 'PINO CEPILLADO SECO', '01 - PINO SECO', 'ESTRUCTURAL', 'DIMENSIONADO', t, w, L, 'seco', 'G2'))
    for t, w in [(41, 90), (41, 138), (45, 45), (32, 90), (19, 65), (41, 65), (70, 70), (90, 90)]:
        for L in (2440, 3200):
            out.append(('CP2', 'PINO CEPILLADO IMPREGNADO', '02 - PINO IMPREGNADO', 'EXTERIOR', 'IMPREGNADO', t, w, L, 'imp', 'IPV'))
    for name, t, w in [('JUNQUILLO', 12, 19), ('CUARTO RODON', 19, 19), ('GUARDAPOLVO', 14, 70), ('GUARDAPOLVO', 14, 90), ('PILASTRA', 14, 45), ('PILASTRA', 14, 70), ('CORNISA', 19, 45), ('CORNISA', 19, 70), ('TAPAJUNTA', 9, 32), ('ESQUINERO', 19, 19), ('MEDIACANA', 14, 32), ('BOTAGUA', 32, 45)]:
        for L in (2440, 3050):
            out.append(('MO1', 'MOLDURA ' + name, '03 - MOLDURAS', 'INTERIOR', 'MOLDURAS', t, w, L, 'seco', 'CLEAR'))
    for name, t, w in [('MACHIHEMBRADO', 19, 90), ('MACHIHEMBRADO', 19, 115), ('MACHIHEMBRADO', 14, 90), ('TINGLADO', 19, 138), ('TINGLADO', 19, 185), ('SIDING', 19, 138), ('PISO', 22, 115), ('PISO', 22, 138), ('FRISO', 12, 90), ('DECK', 32, 138)]:
        for L in (3200, 4000):
            out.append(('MO2', 'REVESTIMIENTO ' + name, '04 - REVESTIMIENTOS', 'TERMINACION', 'REVESTIMIENTOS', t, w, L, 'seco' if name != 'DECK' else 'imp', 'APP'))
    for t, w in [(19, 45), (19, 70), (19, 90), (32, 90), (41, 90), (41, 138), (19, 185)]:
        for L in (3050, 4880):
            out.append(('FJ1', 'BLANK FINGER JOINT', '05 - FINGER JOINT', 'REMANUFACTURA', 'BLANKS FJ', t, w, L, 'seco', 'FJ'))
    for t, w in [(19, 100), (25, 100), (25, 150), (19, 75), (32, 150), (45, 45), (25, 75)]:
        for L in (2440, 3200):
            out.append(('RE1', 'TABLA REASERRADA', '06 - ASERRADO', 'INDUSTRIAL', 'TABLAS', t, w, L, 'verde', 'IND'))
    for t, w in [(90, 180), (90, 225), (90, 270), (115, 270), (115, 315), (140, 360), (140, 405), (90, 135)]:
        for L in (6000, 9000):
            out.append(('LA1', 'VIGA LAMINADA MLC', '07 - MADERA LAMINADA', 'ESTRUCTURAL', 'VIGAS MLC', t, w, L, 'mlc', 'GL24'))
    for d in (3, 4, 5, 6, 7, 8):
        for L in (2440, 3000, 4000):
            out.append(('PO1', 'POLIN IMPREGNADO', '08 - POLINES', 'AGRICOLA', 'POLINES', d, d, L, 'imp', 'IPV'))
    for t, w in [(19, 90), (22, 100), (25, 100), (41, 90), (19, 145)]:
        for L in (1000, 1200):
            out.append(('DI1', 'PIEZA DIMENSIONADA PALLET', '09 - EMBALAJE', 'INDUSTRIAL', 'COMPONENTES', t, w, L, 'verde', 'IND'))
    return out


def desc(m, fam, t, w, L):
    if m == 'PO1':
        return f'{fam} {t}" X{L}MM'
    return f'{fam} {t}X{w}X{L}MM'


def build():
    rows = []
    alt = {'CP1': 'CP2', 'CP2': 'CP1', 'MO1': 'MO2', 'MO2': 'MO1', 'FJ1': None, 'RE1': 'DI1', 'LA1': None, 'PO1': None, 'DI1': 'RE1'}
    pref = {'CP1': 61, 'CP2': 62, 'MO1': 63, 'MO2': 64, 'FJ1': 65, 'RE1': 66, 'LA1': 67, 'PO1': 68, 'DI1': 69}
    fams = {}
    for (m, fam, c1, c2, c3, t, w, L, dens, cal) in items():
        fi = fams.setdefault(m, [])
        if fam not in fi: fi.append(fam)
        if m == 'PO1':
            r = t * 25.4 / 2 / 1000
            vol = 3.14159 * r * r * L / 1000
        else:
            vol = t * w * L / 1e9
        factor = round(vol * DENS[dens], 2)
        code = f'{pref[m]}{fi.index(fam) + 1:02d}{t:03d}{w:03d}{L // 10:03d}'
        demand = random.choice([0, 0, 1, 1, 1, 2, 3])
        kan_un = 0 if demand == 0 else int(random.choice([200, 300, 400, 600, 800, 1200, 1600]) * (1.6 if factor < 3 else 1) * (0.25 if m == 'LA1' else 1))
        cover = random.choice([0, .2, .45, .7, .9, 1.05, 1.2, 1.4, 1.8, 2.4]) if kan_un else random.choice([0, 0, .3])
        stock = int(kan_un * cover) if kan_un else int(random.choice([0, 0, 40, 120, 300]) * cover * 3)
        b03 = int(stock * random.choice([1, 1, .85, .7]))
        b66 = int((stock - b03) * random.choice([1, .6]))
        bot = stock - b03 - b66
        never = random.choice(['A', 'A', 'B1', 'B2', None]) if kan_un else None
        last = 45658 + random.randint(0, 640)  # serial Excel 2025-01-01 .. 2026-10
        rows.append({
            'code': code, 'desc': desc(m, fam, t, w, L), 'fam': fam, 'c1': c1, 'c2': c2, 'c3': c3 if m != 'PO1' else f'POLIN {t}"',
            'factor': factor, 'cal': cal, 'esp': t, 'ancho': w, 'largo': L, 'maq': m, 'alt': alt[m], 'never': never,
            'b03': b03, 'b66': b66, 'bot': bot, 'stock': stock, 'kan': kan_un, 'last': last, 'nominal': pulg(t) + 'x' + pulg(w) if m in ('CP1', 'CP2') else '',
        })
    return rows


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    rows = build()
    with open(os.path.join(OUT, 'catalog.json'), 'w', encoding='utf8') as f:
        json.dump({'machines': [dict(zip(['code', 'name', 'nave', 'area', 'color'], m)) for m in MACHINES], 'skus': rows}, f, ensure_ascii=False, indent=1)
    by = {}
    for r in rows: by[r['maq']] = by.get(r['maq'], 0) + 1
    print(len(rows), 'SKU', by)
