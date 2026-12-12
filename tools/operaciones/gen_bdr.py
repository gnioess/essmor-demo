"""BDR sintético: presupuesto, aserrío de trozos y costo de consumo de la planta maderera demo.

Lee la producción simulada (tools/out/inputs/BD_REPORTE_OPERACIONES.xlsx) y escribe tools/out/run/bdr.json
con el mismo esquema que consume el módulo Tablero gerencial del informe de Operaciones.
"""
import calendar, datetime as dt, json, os
import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
IN = os.path.join(HERE, '..', 'out', 'inputs', 'BD_REPORTE_OPERACIONES.xlsx')
OUT = os.path.join(HERE, '..', 'out', 'run', 'bdr.json')
rng = np.random.default_rng(7)
YEAR, CUT = 2026, dt.date(2026, 10, 9)
FERIADOS = {(1, 1), (5, 1), (5, 21), (6, 29), (7, 16), (8, 15), (9, 18), (9, 19), (10, 12), (10, 31), (11, 1), (12, 8), (12, 25)}
NAMES = {'CP1': 'Cepilladora 1', 'CP2': 'Cepilladora 2', 'RE1': 'Reaserradora 1', 'MO1': 'Moldurera 1', 'MO2': 'Moldurera 2',
         'FJ1': 'Finger-joint 1', 'LA1': 'Laminadora MLC', 'PO1': 'Polinera', 'DI1': 'Dimensionadora'}


def habiles(m, upto=None):
    n = calendar.monthrange(YEAR, m)[1]
    return [dt.date(YEAR, m, d) for d in range(1, n + 1) if dt.date(YEAR, m, d).weekday() < 5 and (m, d) not in FERIADOS and (upto is None or dt.date(YEAR, m, d) <= upto)]


def main():
    P = pd.concat([pd.read_excel(IN, sheet_name='Produccion'), pd.read_excel(IN, sheet_name='Produccion M')])
    MA = CUT.month
    dh = [len(habiles(m)) for m in range(1, 13)]
    dtw = [len(habiles(m, CUT)) if m <= MA else 0 for m in range(1, 13)]
    real = {k: [0.0] * 12 for k in NAMES}
    ue = {k: [0.0] * 12 for k in NAMES}
    for (k, m), g in P.groupby(['Cód.Máq', 'Mes']):
        real[k][m - 1] = float(g['Cant.Kg.Real'].sum()); ue[k][m - 1] = float(g['Total Un.Est.'].sum())
    # Polinera y dimensionadora no están en el análisis de merma: producción sintética simple
    for k, base in (('PO1', 210000), ('DI1', 160000)):
        for m in range(1, MA + 1):
            f = dtw[m - 1] / dh[m - 1] if m == MA else 1
            real[k][m - 1] = round(base * float(rng.uniform(.82, 1.12)) * f); ue[k][m - 1] = round(real[k][m - 1] * float(rng.uniform(.97, 1.03)))
    ppto = []
    for k in NAMES:
        avg = np.mean([x for x in ue[k][:MA - 1] if x]) if any(ue[k][:MA - 1]) else 100000
        p = [round(avg * float(rng.uniform(.98, 1.12)) * (1 + .01 * i) * dh[i] / 21, -2) for i in range(12)]
        ppto.append(dict(k=k, n=NAMES[k], p=p, r=[round(x) for x in real[k]], u=[round(x) for x in ue[k]]))
    # Aserradero aguas arriba (trozos -> bruto): no suma a la planta
    ase_r = []
    # ---------- aserrío de trozos ----------
    mes, p2, dia, mat, esp, anc, fle = [], [], [], {}, {}, {}, []
    clases = {'Trozo podado': (.17, 1.1), 'Aserrable 1ª': (.19, 1.0), 'Aserrable 2ª': (.22, 1.0), 'Trozo delgado': (.26, .9)}
    espesores = {25: 1.15, 32: 1.05, 45: 1.0, 50: .97, 75: .93, 100: .9}
    diams = {18: 1.25, 22: 1.08, 26: 1.0, 30: .94, 34: .9}
    tot_by_fle = {}
    for m in range(1, MA + 1):
        days = habiles(m, CUT)
        mk = mkd = mrol = mlin = 0
        for d in days:
            rol = int(rng.normal(1650, 140)); peso = float(rng.normal(285, 18))
            kg = rol * peso
            pct = float(np.clip(rng.normal(.205 - .002 * m, .012), .16, .26))
            kd = kg * pct; lin = int(rol * rng.uniform(5.5, 7))
            dia.append([d.isoformat(), round(kg), round(kd), rol])
            mk += kg; mkd += kd; mrol += rol; mlin += lin
            # reparto por dimensiones
            for dim, D, mults in (('mat', mat, clases), ('esp', esp, espesores), ('anc', anc, diams)):
                ks = list(mults); w = rng.dirichlet(np.ones(len(ks)) * 6)
                for kk, wi in zip(ks, w):
                    f = mults[kk][1] if dim == 'mat' else mults[kk]
                    D.setdefault(str(kk), {}).setdefault(m, [m, 0.0, 0.0, 0])
                    D[str(kk)][m][1] += kg * wi; D[str(kk)][m][2] += kd * wi * f; D[str(kk)][m][3] += rol * wi
            for e in espesores:
                for a in (100, 125, 150, 200, 250):
                    tot_by_fle[(a, e)] = tot_by_fle.get((a, e), 0) + (kg - kd) * float(rng.uniform(0, 1)) / 15
        mes.append([m, round(mk), round(mkd), mrol, len(days), mlin])
        if m >= 3:
            k2 = mk * float(rng.uniform(.015, .03)); p2.append([m, round(k2), round(k2 * float(rng.uniform(.08, .16))), int(k2 / 900)])
        ase_r.append(mk)
    fix = lambda D: {k: [[v[0], round(v[1]), round(v[2]), round(v[3])] for v in mm.values()] for k, mm in D.items()}
    fle = sorted([[a, e, round(v), int(v / (a * e * 3.2e-6 * 480)), int(v / 160)] for (a, e), v in tot_by_fle.items()], key=lambda x: -x[2])[:20]
    of_keys = ['Kg Trozos Aserrados', 'Cantidad Trozos Aserrados', 'Promedio Kg Trozo', 'Trozos por Día',
               '% Kg Madera Aserrada por Trozos', '% Kg Lampazo y Canto por Trozos', 'Kg Reaserrío 2ª Pasada', '% Kg Lampazo y Canto Reaserrío 2ª Pasada']
    of = {k: [0] * 12 for k in of_keys}
    for (m, kg, kd, rol, d_, lin) in mes:
        i = m - 1
        of['Kg Trozos Aserrados'][i] = kg; of['Cantidad Trozos Aserrados'][i] = rol; of['Promedio Kg Trozo'][i] = round(kg / rol)
        of['Trozos por Día'][i] = round(rol / d_, 1); of['% Kg Madera Aserrada por Trozos'][i] = round(float(rng.uniform(51, 56)), 2)
        of['% Kg Lampazo y Canto por Trozos'][i] = round(kd / kg * 100, 2)
        q = next((x for x in p2 if x[0] == m), None)
        if q: of['Kg Reaserrío 2ª Pasada'][i] = q[1]; of['% Kg Lampazo y Canto Reaserrío 2ª Pasada'][i] = round(q[2] / q[1] * 100, 1)
    pa = [round(x * float(rng.uniform(.95, 1.1)), -3) for x in ase_r] + [round(np.mean(ase_r) * 1.03, -3)] * (12 - MA)
    ppto.append(dict(k='ASE', n='Aserradero · trozos aserrados', p=pa, r=[round(x) for x in ase_r] + [0] * (12 - MA), u=[round(x) for x in ase_r] + [0] * (12 - MA)))
    # ---------- costo de consumo (vales de bodega) ----------
    cc = ['Sin centro de costo', 'Cepilladora 1', 'Cepilladora 2', 'Reaserradora 1', 'Moldurera 1', 'Moldurera 2', 'Finger-joint 1', 'Laminadora MLC',
          'Polinera', 'Dimensionadora', 'Aserradero principal', 'Afilado y taller de cuchillos', 'Cámaras de secado', 'Planta de impregnación',
          'Gastos generales despacho', 'Grúas horquilla', 'Mantención general', 'Caldera de biomasa', 'Bodega de productos terminados', 'Administración planta']
    mq = [None, 'CP1', 'CP2', 'RE1', 'MO1', 'MO2', 'FJ1', 'LA1', 'PO1', 'DI1'] + [None] * 10
    grp = ['Sin centro de costo'] + ['Máquinas de producción'] * 9 + ['Aserrío', 'Mantención', 'Secado', 'Impregnación', 'Despacho', 'Equipos auxiliares', 'Mantención', 'Energía', 'Despacho', 'Administración']
    cu = ['Mantención Maquinaria Fabrica', 'Herramientas de corte', 'Adhesivos y preservantes', 'Embalajes', 'Aceite y Lubricante', 'Insumos de Fábrica',
          'Elementos de Protección Personal', 'Combustible', 'Herramientas Pequeñas', 'Mantención Operaciones', 'Mermas y Castigos', 'Energía biomasa']
    items = {  # artículo, cuenta, unidad, precio
        'CP1': [('Cuchillo HSS cepilladora 410 mm', 1, 'UN', 38000), ('Rodamiento cabezal 6312 2RS', 0, 'UN', 96000), ('Correa en V B-68', 0, 'UN', 21000), ('Aceite hidráulico ISO 68', 4, 'LT', 3900)],
        'CP2': [('Cuchillo HSS cepilladora 310 mm', 1, 'UN', 31000), ('Rodillo de arrastre engomado', 0, 'UN', 420000), ('Grasa EP2', 4, 'KG', 6800)],
        'RE1': [('Sierra huincha 6" estelitada', 1, 'UN', 265000), ('Servicio estelitado sierras', 1, 'UN', 58000), ('Rodamiento volante 22220', 0, 'UN', 310000)],
        'MO1': [('Juego cuchillos perfil moldura', 1, 'JG', 410000), ('Cabezal portacuchillos 125 mm', 0, 'UN', 980000), ('Correa plana cabezal', 0, 'UN', 87000)],
        'MO2': [('Juego cuchillos machihembrado', 1, 'JG', 520000), ('Cabezal hidráulico', 0, 'UN', 2400000), ('Sensor de presencia de pieza', 0, 'UN', 145000)],
        'FJ1': [('Fresa finger-joint widia', 1, 'UN', 690000), ('Adhesivo PVAc D3', 2, 'KG', 3100), ('Sierra circular widia 450 mm', 1, 'UN', 175000)],
        'LA1': [('Adhesivo MUF', 2, 'KG', 2900), ('Endurecedor MUF', 2, 'KG', 4100), ('Cilindro prensa (reparación)', 0, 'UN', 1850000)],
        'PO1': [('Preservante CCA tipo C', 2, 'KG', 4600), ('Bomba de vacío (repuesto)', 0, 'UN', 1250000)],
        'DI1': [('Sierra circular 350 mm', 1, 'UN', 98000), ('Zuncho plástico 16 mm', 3, 'RL', 24000)],
        None: [('Film stretch 500 mm', 3, 'RL', 16500), ('Separadores de secado', 5, 'UN', 420), ('Guante anticorte', 6, 'PAR', 5200), ('Protector auditivo', 6, 'UN', 3900),
               ('Petróleo diésel', 7, 'LT', 1150), ('Gas licuado grúa 15 kg', 7, 'UN', 28000), ('Disco de desbaste', 8, 'UN', 4200), ('Astilla para caldera', 11, 'M3', 9500)],
    }
    r, top, big = [], {}, []
    for i, c in enumerate(cc):
        k = mq[i]
        its = items.get(k) if k else items[None]
        if not its: continue
        acc = {}
        for m in range(1, MA + 1):
            f = dtw[m - 1] / dh[m - 1] if m == MA else 1
            for (name, u, unit, price) in its:
                q = max(0, rng.poisson((6 if price < 50000 else 1.2) * (2.5 if k is None else 1)) * (1 if unit in ('UN', 'JG') else 40)) * f
                if not q: continue
                monto = round(q * price * float(rng.uniform(.95, 1.05)))
                nv = max(1, int(rng.poisson(2)))
                r.append([m, i, u, monto, nv])
                a = acc.setdefault(name, [name, 0, unit, 0, 0, m, u]); a[1] += round(q, 2); a[3] += monto; a[4] += nv; a[5] = m
                if price >= 900000 and rng.random() < .5:
                    big.append([name, m, dt.date(YEAR, m, int(rng.integers(2, 27))).isoformat(), i, u, 1, monto, ''])
        top[str(i)] = sorted(acc.values(), key=lambda x: -x[3])[:15]
    big = sorted(big, key=lambda x: -x[6])[:25]
    prod = {k: [round(x) for x in real[k]] for k in NAMES}
    bdr = dict(anio=YEAR, ult=CUT.isoformat(), mesAct=MA, dh=dh, dt=dtw, ppto=ppto,
               bob=dict(mes=mes, p2=p2, dia=dia, mat=fix(mat), esp=fix(esp), anc=fix(anc), fle=fle, of=of),
               val=dict(cc=cc, cu=cu, grp=grp, mq=mq, r=r, top=top, big=big, ult=CUT.isoformat(), prod=prod))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(bdr, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('bdr.json', len(json.dumps(bdr)), 'bytes · vales', len(r), '· trozos días', len(dia))


if __name__ == '__main__':
    main()
