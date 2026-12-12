"""Simulador de la planta maderera ficticia: genera los Excel de entrada del informe de Operaciones.

Salida (tools/out/inputs/):
  BD_REPORTE_OPERACIONES.xlsx  Produccion, Produccion M, Chatarra, Chatarra M, PBI_OEE, Metas, Kanban
  Bitacora_Completa.xlsx       registros de bitácora e inicios de sesión
  Programa_V3_OCTUBRE.xlsx     programa del mes en curso (V3, RESUMEN, kanban cierre, RR)
  Planta_OEE.xlsx              programas mensuales históricos (hojas 'P. <Mes>')

Todo es sintético y determinístico (semilla fija). El modelo de merma y detenciones está
pensado para que el análisis encuentre patrones plausibles: primera hora del turno más
detenida, cuota fija de merma por OT, ajustes que generan despunte, cambios de paquete que
generan cabezas, SKU estructurales y efecto espesor en la moldurera.
"""
import calendar, datetime as dt, json, math, os, sys
import numpy as np
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'out', 'inputs')
CAT = os.path.join(HERE, '..', 'out', 'catalog.json')
rng = np.random.default_rng(20261011)

YEAR = 2026
CUT = dt.date(2026, 10, 9)
FERIADOS = {(1, 1), (5, 1), (5, 21), (6, 29), (7, 16), (8, 15), (9, 18), (9, 19), (10, 12), (10, 31), (11, 1), (12, 8), (12, 25)}
MESL = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
SHIFT = 555  # 08:00-17:15

# Parámetros por máquina
#  rate: kg/h corriendo · var: merma variable · fix: kg fijos por OT · ot: kg medianos por OT
#  setup: min de montaje · beta/eta: Weibull entre fallas (h de operación) · aj: ajustes por hora
#  pkg: kg por paquete producido · feed: kg de bruto por cambio de paquete · meta: OEE meta
M = {
    'CP1': dict(name='Cepilladora 1', rate=5600, var=.0085, fix=140, ot=26000, setup=32, beta=1.25, eta=18, aj=.22, pkg=1300, feed=6500, meta=.63, ml_kg=.29),
    'CP2': dict(name='Cepilladora 2', rate=3300, var=.0120, fix=95, ot=14000, setup=30, beta=1.10, eta=15, aj=.24, pkg=1000, feed=4500, meta=.61, ml_kg=.30),
    'RE1': dict(name='Reaserradora 1', rate=2400, var=.0230, fix=55, ot=7000, setup=24, beta=.95, eta=12, aj=.26, pkg=700, feed=3200, meta=.57, ml_kg=.35),
    'MO2': dict(name='Moldurera 2', rate=1900, var=.0175, fix=85, ot=9500, setup=75, beta=1.30, eta=16, aj=.30, pkg=500, feed=2600, meta=.53, ml_kg=.62),
    'FJ1': dict(name='Finger-joint 1', rate=1250, var=.0290, fix=45, ot=4200, setup=36, beta=.90, eta=10, aj=.28, pkg=420, feed=1900, meta=.55, ml_kg=.58),
    'LA1': dict(name='Laminadora MLC', rate=2700, var=.0145, fix=160, ot=11000, setup=55, beta=1.40, eta=22, aj=.16, pkg=1500, feed=6000, meta=.60, ml_kg=.05),
    'MO1': dict(name='Moldurera 1', rate=850, var=.0240, fix=30, ot=2600, setup=60, beta=1.20, eta=14, aj=.34, pkg=260, feed=1500, meta=.54, ml_kg=2.4),
}
SETUP_MOT = ['Cambio familia', 'Cambio espesor', 'Cambio de perfil', 'Montaje de cuchillos']
AJ_MOT = ['Ajuste de cuchillos', 'Ajuste de rodillos de arrastre', 'Control dimensional', 'Calidad de superficie']
FA_SUB = {
    'mecanica': ['Falla mecánica en cabezal superior', 'Falla mecánica en cadena de alimentación', 'Rodamiento de cabezal', 'Correa de transmisión cortada', 'Falla mecánica en mesa de salida'],
    'electrica': ['Falla eléctrica en motor de avance', 'Falla eléctrica en variador', 'Sensor de presencia de pieza', 'Falla eléctrica en tablero'],
    'neumatica': ['Falla neumática en prensas', 'Fuga de aire en cilindro'],
}
LOG_MOT = ['Enzunchado de paquete', 'Espera grúa horquilla', 'Evacuación de mesa de salida', 'Falta de espacio en cancha']
PER_MOT = ['Ejecucion ART', 'Reunión de turno', 'Capacitación', 'Falta de operador', 'Cierre procesos / pesado de merma']
FEED_MOT = ['Cambio de paquete', 'Espera de bruto seco', 'Paquete con humedad alta']
MOT_CD, MOT_CS, MOT_CO = 'DESPUNTE Y TROZADO', 'CABEZAS DE ALIMENTACION', 'RECHAZO POR DEFECTO'
SPECIAL_L = [2750, 3600, 4200, 5400]


def workdays():
    d, out = dt.date(YEAR, 1, 2), []
    while d <= CUT:
        if d.weekday() < 5 and (d.month, d.day) not in FERIADOS:
            out.append(d)
        d += dt.timedelta(days=1)
    return out


def load_catalog():
    cat = json.load(open(CAT, encoding='utf8'))
    by = {}
    for s in cat['skus']:
        by.setdefault(s['maq'], []).append(s)
    return cat, by


def sku_profile(skus, k):
    """Popularidad, multiplicador de merma y lote típico por SKU."""
    n = len(skus)
    order = rng.permutation(n)
    w = 1 / (np.arange(1, n + 1) ** 1.05)
    prof = {}
    for rank, i in enumerate(order):
        s = skus[i]
        mult = float(np.exp(rng.normal(0, .22)))
        if k == 'MO2' and s['esp'] <= 14: mult *= 1.45          # machihembrado delgado: más quiebre
        if k == 'FJ1' and s['ancho'] >= 138: mult *= 1.35        # blanks anchos: más rechazo de uniones
        if k == 'CP2' and s['esp'] >= 65: mult *= 1.25           # escuadrías impregnadas: rajaduras
        frac = rank / max(1, n - 1)
        if frac < .4: months = set(range(1, 13))
        elif frac < .7: months = set(int(x) for x in rng.choice(range(1, 11), size=int(rng.integers(4, 7)), replace=False))
        else: months = set(int(x) for x in rng.choice(range(1, 11), size=int(rng.integers(1, 3)), replace=False))
        spor = frac >= .7
        prof[s['code']] = dict(w=w[rank] * (8 if spor else 1), mult=mult * (1.35 if spor else 1), rank=rank, months=months)
    # dos SKU "estructurales" por máquina: recurrentes con merma alta
    top = sorted(prof, key=lambda c: prof[c]['rank'])[:8]
    for c in rng.choice(top, size=min(2, len(top)), replace=False):
        prof[c]['mult'] *= 1.75
    return prof


def weib_draw(beta, eta):
    return eta * rng.weibull(beta)


def hhmm(minutes, day):
    t = dt.datetime.combine(day, dt.time(8, 0)) + dt.timedelta(minutes=float(minutes))
    return t


def simulate():
    cat, by = load_catalog()
    days = workdays()
    prod, scrap, bit, sess = [], [], [], []
    ot_seq = 410000
    eid = 1
    progress_month_gain = {m: .0 for m in range(1, 11)}
    # mejora gradual: desde mayo se estandariza el arranque de turno
    first_hour_k = {m: (4.2 if m < 5 else 4.2 - .45 * (m - 4)) for m in range(1, 11)}
    first_hour_k = {m: max(1.9, v) for m, v in first_hour_k.items()}
    ots = []
    for k, P in M.items():
        skus = by[{'MO1': 'MO1'}.get(k, k)]
        prof = sku_profile(skus, k)
        codes = [s['code'] for s in skus]
        wts = np.array([prof[c]['w'] for c in codes]); wts /= wts.sum()
        smap = {s['code']: s for s in skus}
        cur = None  # OT en curso
        fail_clock = weib_draw(P['beta'], P['eta']) * 60  # minutos de operación hasta la próxima falla
        for day in days:
            mo = day.month
            if rng.random() < .025:   # día sin programa (mantención planificada)
                continue
            sched = SHIFT if rng.random() > .04 else int(rng.choice([480, 600]))
            sess.append(dict(maq=k, day=day, dur=sched))
            t = 0.0
            events = []
            # ART al inicio de turno
            if rng.random() < .92:
                d_ = max(4, rng.normal(11 if mo < 5 else 8, 3))
                events.append((t, t + d_, 'Ejecucion ART', 'personal', None)); t += d_
            if rng.random() < .22:
                d_ = max(5, rng.normal(14, 4))
                events.append((t, t + d_, 'Reunión de turno', 'personal', None)); t += d_
            col0, col1 = 255, 300  # 12:15-13:00
            col_done = False
            feed_acc = 0.0
            pk_acc = 0.0
            day_ot_kg = {}
            while t < sched - 1:
                if not col_done and t >= col0:
                    events.append((t, t + 45, 'Colacion', 'personal', None)); t += 45; col_done = True; continue
                if cur is None or cur['left'] <= 0:
                    # nueva OT
                    act = [i for i, c_ in enumerate(codes) if mo in prof[c_]['months']]
                    ww = wts[act] / wts[act].sum()
                    c = str(codes[int(rng.choice(act, p=ww))])
                    s = smap[c]
                    pr_ = prof[c]
                    size = float(np.exp(rng.normal(math.log(P['ot'] * (1.0 if pr_['rank'] < 10 else .55)), .45)))
                    L = s['largo']
                    if k in ('CP2', 'RE1', 'CP1', 'MO2') and rng.random() < .10:
                        L = int(rng.choice(SPECIAL_L))
                    ot_seq += int(rng.integers(1, 4))
                    cur = dict(ot=ot_seq, code=c, sku=s, L=L, left=size, kg=0.0, mult=pr_['mult'], machine=k, start=None, aj=0, chg=0, defect_kg=0.0)
                    ots.append(cur)
                    d_ = max(8, rng.lognormal(math.log(P['setup']), .45))
                    mot = str(rng.choice(SETUP_MOT, p=[.35, .25, .2, .2]))
                    events.append((t, t + d_, mot, 'operacional', None)); t += d_
                    cur['fix_pending'] = True
                    continue
                # paso de 1 minuto
                hr = t / 60
                fh = first_hour_k.get(mo, 1.5) if hr < 1 else (1.25 if 8 <= hr + 8 < 9.5 else 1.0)
                # ajuste
                if rng.random() < P['aj'] / 60 * fh * (1.3 if cur['mult'] > 1.3 else 1):
                    d_ = max(3, rng.lognormal(math.log(11), .5))
                    events.append((t, t + d_, str(rng.choice(AJ_MOT, p=[.45, .2, .2, .15])), 'operacional', None)); t += d_
                    cur['aj'] += 1
                    continue
                # falla (reloj de operación)
                fail_clock -= 1 * (fh if hr < 1 else 1)
                if fail_clock <= 0:
                    cls = str(rng.choice(['mecanica', 'electrica', 'neumatica'], p=[.55, .33, .12]))
                    d_ = max(4, rng.lognormal(math.log(22), .8))
                    sub = str(rng.choice(FA_SUB[cls]))
                    events.append((t, t + d_, 'Falla mecanica' if cls == 'mecanica' else 'Falla electrica' if cls == 'electrica' else 'Falla neumatica', cls, sub)); t += d_
                    fail_clock = weib_draw(P['beta'], P['eta'] * (1 + .03 * (mo - 1))) * 60
                    continue
                # microdetención por atasco (moldureras)
                if rng.random() < (.018 if k in ('MO1', 'MO2') else .006):
                    d_ = float(rng.uniform(1, 4.5))
                    events.append((t, t + d_, 'Atasco de piezas', 'operacional', None)); t += d_
                    continue
                # logística
                if rng.random() < .0035:
                    d_ = max(4, rng.lognormal(math.log(14), .5))
                    events.append((t, t + d_, str(rng.choice(LOG_MOT)), 'operacional', None)); t += d_
                    continue
                if rng.random() < .0012:
                    d_ = max(10, rng.lognormal(math.log(35), .5))
                    events.append((t, t + d_, str(rng.choice(['Falta de operador', 'Capacitación', 'Cierre procesos / pesado de merma'])), 'personal', None)); t += d_
                    continue
                # producción
                ritmo = min(1.08, max(.75, rng.normal(.93 + .004 * (mo - 1), .05)))
                kg = P['rate'] / 60 * ritmo * (.92 if cur['sku']['esp'] <= 19 and k.startswith('MO') else 1)
                kg = min(kg, max(cur['left'], 1))
                cur['left'] -= kg; cur['kg'] += kg
                pk_acc += kg; feed_acc += kg
                day_ot_kg[cur['ot']] = day_ot_kg.get(cur['ot'], 0) + kg
                if cur['start'] is None: cur['start'] = (day, t)
                if pk_acc >= P['pkg'] or cur['left'] <= 0:
                    prod.append(dict(day=day, t=t, ot=cur['ot'], sku=cur['sku'], L=cur['L'], kg=pk_acc, k=k))
                    pk_acc = 0.0
                if feed_acc >= P['feed']:
                    feed_acc = 0.0
                    d_ = float(rng.uniform(1.5, 4.5)) if rng.random() < .8 else max(5, rng.lognormal(math.log(12), .5))
                    mot = 'Cambio de paquete' if d_ < 5 else str(rng.choice(FEED_MOT, p=[.5, .35, .15]))
                    events.append((t, t + d_, mot, 'operacional', None)); t += d_
                    cur['chg'] += 1
                    continue
                t += 1
            if pk_acc > 1 and cur is not None:
                prod.append(dict(day=day, t=min(t, sched - 2), ot=cur['ot'], sku=cur['sku'], L=cur['L'], kg=pk_acc, k=k))
            # recortar eventos al turno y marcar cierre automático
            n_ev = len(events)
            for j_, (a, b, mot, cls, sub) in enumerate(events):
                auto = False
                if b > sched:
                    b = sched; auto = True
                if not auto and j_ == n_ev - 1 and mot not in ('Colacion', 'Ejecucion ART') and sched - b < 90 and rng.random() < .35:
                    b = sched; auto = True    # quedó abierto hasta fin de turno
                if b - a < .5: continue
                bit.append(dict(id=eid, maq=k, day=day, a=a, b=b, mot=mot, cls=cls, sub=sub, auto=auto))
                eid += 1
            # merma del día por OT (por motivo)
            for ot_id, kgp in day_ot_kg.items():
                o = next(x for x in reversed(ots) if x['ot'] == ot_id)
                base = kgp * P['var'] * o['mult'] * (1.35 if o['L'] in SPECIAL_L and k in ('RE1', 'CP2') else 1) * (1 - .012 * (mo - 1))
                cd = base * .35 + o.get('aj_today', 0)
                cs = base * .2
                co = base * .45
                if o.pop('fix_pending', False):
                    cs += P['fix'] * float(rng.uniform(.6, 1.4))
                    cd += P['fix'] * .3 * float(rng.uniform(.5, 1.5))
                # kilos por evento del día (ajustes -> despunte, cambios de paquete -> cabezas)
                n_aj = o['aj'] - o.get('aj_seen', 0); o['aj_seen'] = o['aj']
                n_ch = o['chg'] - o.get('chg_seen', 0); o['chg_seen'] = o['chg']
                cd += n_aj * float(rng.uniform(18, 45)) * (1.4 if k in ('MO2', 'FJ1') else 1)
                cs += n_ch * float(rng.uniform(5, 13))
                for mot, v in ((MOT_CD, cd), (MOT_CS, cs), (MOT_CO, co)):
                    v *= float(rng.lognormal(0, .18))
                    if v >= 1:
                        scrap.append(dict(day=day, ot=ot_id, sku=o['sku'], L=o['L'], kg=v, k=k, mot=mot))
    return cat, days, prod, scrap, bit, sess, ots


def sku_desc(s, L):
    if s['maq'] == 'PO1':
        return f"{s['fam']} {s['esp']}\" X{L}MM"
    return f"{s['fam']} {s['esp']}X{s['ancho']}X{L}MM"


def fam_seq(s):
    return s['nominal'] or (f"{s['esp']}x{s['ancho']}" if s['maq'] != 'PO1' else f"{s['esp']}\"")


def build_frames(cat, prod, scrap, bit, sess):
    rows = []
    for p in prod:
        s = p['sku']; ts = hhmm(p['t'], p['day'])
        un = max(1, round(p['kg'] / s['factor']))
        std = un * s['factor'] * (p['L'] / s['largo']) * (1 + (int(s['code']) % 7 - 3) / 100)
        rows.append({
            'Año': YEAR, 'Mes': p['day'].month, 'Fecha': pd.Timestamp(p['day']), 'Hora': ts.strftime('%H:%M:%S'),
            'OT': p['ot'], 'Código Artículo': int(s['code']), 'Descripción Artículo': sku_desc(s, p['L']),
            'Nombre Máquina': M[p['k']]['name'], 'Cód.Máq': p['k'], 'Cant.Producida': un, 'Cant.Kg.Real': round(p['kg'], 1),
            'Total Un.Est.': round(std, 1), 'Clasificación Prod.1': s['c1'], 'Clasificación Prod.2': s['c2'],
            'Secuencia Familia': fam_seq(s), 'Espesor': s['esp'],
        })
    P = pd.DataFrame(rows)
    rows = []
    for c in scrap:
        s = c['sku']
        rows.append({'Año': YEAR, 'Mes': c['day'].month, 'Fecha Cont.Prod.': pd.Timestamp(c['day']), 'EC/OT': c['ot'],
                     'Descrip.Cód.Solic.': sku_desc(s, c['L']), 'Nom.Máquina': M[c['k']]['name'],
                     'Cant.Producida': round(c['kg'], 1), 'Descricpión Artículo': c['mot']})
    # merma sin producción asociada (registro mal digitado): pocos kilos
    for _ in range(6):
        k = str(rng.choice(list(M)))
        s = rng.choice([x for x in cat['skus'] if x['maq'] == k])
        d = pd.Timestamp(dt.date(YEAR, int(rng.integers(1, 10)), int(rng.integers(1, 28))))
        rows.append({'Año': YEAR, 'Mes': d.month, 'Fecha Cont.Prod.': d, 'EC/OT': None, 'Descrip.Cód.Solic.': f"{s['fam']} {s['esp'] + 3}X{s['ancho']}X{s['largo']}MM",
                     'Nom.Máquina': M[k]['name'], 'Cant.Producida': round(float(rng.uniform(20, 120)), 1), 'Descricpión Artículo': MOT_CO})
    C = pd.DataFrame(rows)
    rows = []
    for e in bit:
        fi, ff = hhmm(e['a'], e['day']), hhmm(e['b'], e['day'])
        cat_ = 'Colacion' if e['mot'] == 'Colacion' else e['mot']
        rows.append({'id': e['id'], 'Nombre Tipo registro': 'Registro de bitácora', 'Máquina': e['maq'],
                     'Fecha inicio': fi, 'Fecha fin': ff, 'Minutos': round((ff - fi).total_seconds() / 60, 1),
                     'Nombre motivo': cat_, 'Nombre submotivo': e['sub'],
                     'Nombre clase': {'mecanica': 'Mecanica', 'electrica': 'Electrica', 'neumatica': 'Mecanica'}.get(e['cls'], 'Operacional' if e['cls'] == 'operacional' else 'Personal'),
                     'Observación': 'Cerrado Auto fin de turno' if e['auto'] else '', 'Fecha inicio turno': None, 'Fecha fin turno': None})
    i0 = len(rows) + 1_000_000
    for j, s in enumerate(sess):
        a = dt.datetime.combine(s['day'], dt.time(8, 0)); b = a + dt.timedelta(minutes=s['dur'])
        rows.append({'id': i0 + j, 'Nombre Tipo registro': 'Inicio de sesión', 'Máquina': s['maq'], 'Fecha inicio': a, 'Fecha fin': b,
                     'Minutos': None, 'Nombre motivo': None, 'Nombre submotivo': None, 'Nombre clase': None, 'Observación': '',
                     'Fecha inicio turno': a, 'Fecha fin turno': b})
    B = pd.DataFrame(rows)
    return P, C, B


def oee_frame(P, C, B, sess):
    rows = []
    det = B[B['Nombre Tipo registro'] == 'Registro de bitácora'].copy()
    det['m'] = pd.to_datetime(det['Fecha inicio']).dt.month
    S = pd.DataFrame([dict(maq=s['maq'], m=s['day'].month, dur=s['dur']) for s in sess])
    P = P.copy(); P['L'] = P['Descripción Artículo'].str.extract(r'X(\d{4,5})MM$').astype(float)[0]
    P['ml'] = P['Cant.Producida'] * P['L'] / 1000
    for m in range(1, CUT.month + 1):
        tot_ml = P.loc[P.Mes == m, 'ml'].sum()
        for k, Pm in M.items():
            if k == 'MO1': continue
            sch = S[(S.maq == k) & (S.m == m)].dur.sum()
            if not sch: continue
            d_ = det[(det['Máquina'] == k) & (det.m == m)].Minutos.sum()
            disp = max(.3, 1 - d_ / sch + float(rng.normal(0, .012)))
            pk = P[(P['Cód.Máq'] == k) & (P.Mes == m)]
            run_h = sch * disp / 60
            ritmo = pk['Cant.Kg.Real'].sum() / (run_h * Pm['rate']) if run_h else 0
            ch = C[(C['Nom.Máquina'] == Pm['name']) & (C.Mes == m)]['Cant.Producida'].sum()
            cal = 1 - ch / (pk['Cant.Kg.Real'].sum() + ch) if len(pk) else 1
            oee = disp * ritmo * cal
            ml = pk.ml.sum()
            rows.append({'Mes': MESL[m].capitalize(), 'Máquina': Pm['name'], 'Disponibilidad': round(disp, 4), 'Ritmo': round(ritmo, 4),
                         'Calidad': round(cal, 4), 'OEE': round(oee, 4), 'ml': round(ml, 1), '% ml': round(ml / tot_ml, 4) if tot_ml else 0,
                         'Aporte OEE': round(oee * ml / tot_ml, 5) if tot_ml else 0, 'Meta OEE': Pm['meta']})
    O = pd.DataFrame(rows)
    # Aporte OEE se normaliza por las máquinas del OEE (sin MO1)
    for m in O['Mes'].unique():
        g = O['Mes'] == m; tot = O.loc[g, 'ml'].sum()
        O.loc[g, '% ml'] = (O.loc[g, 'ml'] / tot).round(4); O.loc[g, 'Aporte OEE'] = (O.loc[g, 'OEE'] * O.loc[g, 'ml'] / tot).round(5)
    metas = pd.DataFrame([['OEE Planta'] + [round(.565 + .003 * i, 3) for i in range(12)]])
    return O, metas


def kanban_frame(cat, P):
    last = P.groupby('Código Artículo')['Fecha'].max()
    rows = []
    for i, s in enumerate(cat['skus'], 1):
        lp = last.get(int(s['code']))
        ult = (lp - pd.Timestamp('1899-12-30')).days if lp is not None and pd.notna(lp) else s['last']
        rows.append({'#': i, 'CODIGO': int(s['code']), 'DESCRIPCION': s['desc'], 'Clasificación Prod.1': s['c1'], 'Clasificación Prod.2': s['c2'],
                     'Clasificación Prod.3': s['c3'], 'FACTOR': s['factor'], 'CALIDAD': s['cal'], 'ESPESOR': s['esp'], 'MAQUINA': s['maq'],
                     'NEVER OUT': s['never'], 'Stock bod 01': s['b03'], 'Stock bod 05': s['b66'], 'Stock otras bodegas': s['bot'],
                     'Total stock': s['stock'], 'KG STOCK': round(s['stock'] * s['factor'], 2), 'UN KANBAN': s['kan'],
                     'KG KANBAN': round(s['kan'] * s['factor'], 2), 'Maquina Primaria': s['maq'], 'Maquina Alternativa': s['alt'],
                     'ULTIMA PRODUCCION': pd.Timestamp('1899-12-30') + pd.Timedelta(days=int(ult))})
    return pd.DataFrame(rows)


def programa(cat, P, ots, path):
    """Programa V3 de octubre: lo que falta producir del mes por máquina."""
    by = {}
    for s in cat['skus']: by.setdefault(s['maq'], []).append(s)
    lines = []
    seq = 0
    rate = P[P.Mes.isin([7, 8, 9])].groupby('Cód.Máq').apply(lambda g: g['Cant.Kg.Real'].sum() / g['Fecha'].nunique())
    oct_done = P[P.Mes == 10].groupby(['Cód.Máq', 'Código Artículo'])['Cant.Kg.Real'].sum()
    for k, Pm in M.items():
        skus = by[k]
        hist = P[(P['Cód.Máq'] == k) & (P.Mes >= 7)].groupby('Código Artículo')['Cant.Kg.Real'].sum().sort_values(ascending=False)
        pick = [c for c in hist.index[:9]] + [int(s['code']) for s in rng.choice(skus, size=2, replace=False)]
        tot = rate.get(k, 10000) * 21 * .92
        w = rng.dirichlet(np.ones(len(pick)) * 1.4)
        for c, wi in zip(pick, w):
            s = next(x for x in skus if int(x['code']) == c)
            kg = round(float(tot * wi), -1)
            if kg < 300: continue
            seq += 1
            vel = round(Pm['rate'] / 60 / (s['factor'] / (s['largo'] / 1000)), 1)  # m/min aprox
            disp = round(float(rng.uniform(.62, .74)), 2); rech = round(Pm['var'] * 100 * float(rng.uniform(.8, 1.3)), 2)
            h = round(kg / Pm['rate'] / disp, 1)
            lines.append({'Máquina': k, 'Secuencia final': seq, 'Secuencia 1': f"{s['c3']} {k} E{s['esp']} {s['ancho']}",
                          'Código': c, 'Descripción': s['desc'], 'Kgs por producir': kg, 'Kgs OC sin stock': round(kg * float(rng.uniform(0, .35)), -1),
                          'Unidades por producir': round(kg / s['factor']), 'Metros': round(kg / s['factor'] * s['largo'] / 1000),
                          'Velocidad (m/min)': vel, 'Espesor': s['esp'], 'Disponibilidad': disp, '% Rechazo': rech,
                          'Horas necesitadas': h, 'Horas montaje': round(Pm['setup'] / 60 * float(rng.uniform(.8, 1.4)), 1),
                          'Tasa real': round(float(rng.uniform(.4, 1.6)), 2), 'Tasa al cierre': round(float(rng.uniform(.9, 1.5)), 2)})
    V = pd.DataFrame(lines)
    # Resumen: horas y materia prima (bruto seco por espesor)
    esp_mp = {}
    for l in lines:
        e = {12: 25, 14: 25, 19: 25, 22: 32, 25: 32, 32: 38, 41: 50, 45: 50, 65: 75, 70: 75, 90: 100}.get(l['Espesor'], 50)
        esp_mp[e] = esp_mp.get(e, 0) + l['Kgs por producir'] * 1.18
    res = [['', '', '', '', '', ''], ['', 175, '', '', '', ''], ['', 'HORAS FALTANTES', '', '', '', ''], ['', '', '', '', '', ''],
           ['ESPESOR BRUTO', 'PROGRAMA', 'OCTUBRE RP', 'CONSUMO SEPTIEMBRE', 'RP', 'PROGRAMA']]
    for e, kg in sorted(esp_mp.items()):
        rp_m = round(kg * float(rng.uniform(.55, 1.05)), -2)
        res.append([f'BRUTO SECO {e} MM', round(kg, -2), rp_m, round(kg * float(rng.uniform(.8, 1.2)), -2), round(rp_m + kg * float(rng.uniform(.1, .5)), -2), round(kg, -2)])
    res.append(['TOTAL', '', '', '', '', ''])
    R = pd.DataFrame(res)
    kc = []
    for s in cat['skus']:
        if s['kan'] and s['maq'] in M and rng.random() < .55:
            kc.append([s['maq'], s['desc'], s['never'] or 0, s['esp'], round(float(rng.uniform(.2, 1.8)), 2), round(float(rng.uniform(.6, 1.7)), 2),
                       round(s['kan'] * s['factor']), round(s['kan'] * s['factor'] * float(rng.uniform(.5, 1.6)))])
    KC = pd.DataFrame(kc, columns=['Máquina', 'Descripción', 'Never Out', 'Espesor', 'Tasa real', 'Tasa al cierre', 'Kanban kg', 'Proyección kg'])
    RR = pd.DataFrame([['Ppto kg octubre'], [round(float(V['Kgs por producir'].sum() * 1.04), -3)], ['']])
    with pd.ExcelWriter(path) as w:
        V.to_excel(w, sheet_name='V1', index=False)
        V.sample(frac=.9, random_state=1).to_excel(w, sheet_name='V2', index=False)
        V.to_excel(w, sheet_name='V3', index=False)
        R.to_excel(w, sheet_name='RESUMEN V3 OCTUBRE', index=False, header=False)
        KC.to_excel(w, sheet_name='kanban cierre V3', index=False)
        RR.to_excel(w, sheet_name='OCTUBRE RR', index=False, header=False)


def historial(P, path):
    """Programas mensuales históricos: lo producido con desvíos de plan, líneas no ejecutadas y atrasos."""
    with pd.ExcelWriter(path) as w:
        for m in range(1, CUT.month):
            q = P[P.Mes == m]
            g = q.groupby(['Cód.Máq', 'Código Artículo', 'Descripción Artículo']).agg(kg=('Cant.Kg.Real', 'sum'), f0=('Fecha', 'min'), f1=('Fecha', 'max')).reset_index()
            g = g[g['Cód.Máq'] != 'MO1']
            rows = []
            for i, r in enumerate(g.sort_values(['Cód.Máq', 'f0']).itertuples(), 1):
                if rng.random() < .12: continue  # producido fuera de programa
                kgp = r.kg * float(rng.uniform(.82, 1.28))
                sh = int(rng.choice([0, 0, 0, 1, 2, 3, -1]))
                ini = r.f0 - pd.Timedelta(days=int(sh)); fin = r.f1 - pd.Timedelta(days=int(rng.choice([0, 0, 1, 2, 4])))
                rows.append({'Máquina': r[1], 'Secuencia': i, 'Código': r[2], 'Descripción': r[3], 'Kgs por producir': round(kgp, -1),
                             'Disponibilidad': round(float(rng.uniform(.6, .75)), 2), '% Rechazo': round(float(rng.uniform(1, 3.5)), 2),
                             'Horas necesarias': round(kgp / M[r[1]]['rate'] / .68, 1), 'Horas montaje': round(M[r[1]]['setup'] / 60, 1),
                             'Inicio actividad': ini, 'Fin actividad': max(ini, fin), 'Velocidad (m/min)': round(float(rng.uniform(20, 120)), 0)})
            # líneas programadas que no se produjeron
            for k in M:
                if k == 'MO1': continue
                for _ in range(int(rng.integers(0, 3))):
                    s = q[q['Cód.Máq'] == k]
                    if not len(s): continue
                    r = s.sample(1, random_state=int(rng.integers(0, 1e6))).iloc[0]
                    rows.append({'Máquina': k, 'Secuencia': 900, 'Código': 99000000 + int(rng.integers(0, 9999)), 'Descripción': str(r['Descripción Artículo']).replace('X', ' X ', 1).replace(' X ', 'X', 1) + ' ESP',
                                 'Kgs por producir': round(float(rng.uniform(1500, 9000)), -1), 'Disponibilidad': .7, '% Rechazo': 2.0, 'Horas necesarias': 6, 'Horas montaje': 1,
                                 'Inicio actividad': pd.Timestamp(dt.date(YEAR, m, 20)), 'Fin actividad': pd.Timestamp(dt.date(YEAR, m, 24)), 'Velocidad (m/min)': 60})
            pd.DataFrame(rows).to_excel(w, sheet_name=f'P. {MESL[m].capitalize()}', index=False)


def main():
    os.makedirs(OUT, exist_ok=True)
    cat, days, prod, scrap, bit, sess, ots = simulate()
    P, C, B = build_frames(cat, prod, scrap, bit, sess)
    O, metas = oee_frame(P, C, B, sess)
    K = kanban_frame(cat, P)
    cur = CUT.month
    with pd.ExcelWriter(os.path.join(OUT, 'BD_REPORTE_OPERACIONES.xlsx')) as w:
        P[P.Mes < cur].to_excel(w, sheet_name='Produccion', index=False)
        P[P.Mes == cur].to_excel(w, sheet_name='Produccion M', index=False)
        C[C.Mes < cur].to_excel(w, sheet_name='Chatarra', index=False)
        C[C.Mes == cur].to_excel(w, sheet_name='Chatarra M', index=False)
        O.to_excel(w, sheet_name='PBI_OEE', index=False)
        metas.to_excel(w, sheet_name='Metas', index=False, header=False)
        K.to_excel(w, sheet_name='Kanban', index=False)
    B.to_excel(os.path.join(OUT, 'Bitacora_Completa.xlsx'), sheet_name='Bitacora', index=False)
    programa(cat, P, ots, os.path.join(OUT, 'Programa_V3_OCTUBRE.xlsx'))
    historial(P, os.path.join(OUT, 'Planta_OEE.xlsx'))
    print(f'producción {len(P)} filas · merma {len(C)} · bitácora {len(B)} · OEE {len(O)}')
    g = P.groupby('Cód.Máq')['Cant.Kg.Real'].sum() / 1000
    cm = C.groupby('Nom.Máquina')['Cant.Producida'].sum() / 1000
    print((g.round(0)).to_dict())
    print(O.groupby('Máquina')[['Disponibilidad', 'Ritmo', 'Calidad', 'OEE']].mean().round(3))


if __name__ == '__main__':
    main()
