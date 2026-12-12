# -*- coding: utf-8 -*-
"""Programa de producción mensual (Programa_Vn_MES.xlsx) para el informe de Operaciones (planta maderera demo).

Toma la última versión disponible (hojas 'Vn', 'RESUMEN Vn ...', 'kanban cierre Vn') y la
cruza con la producción real del año (ritmo por máquina) para evaluar factibilidad.
"""
import re, calendar, datetime as dt
import pandas as pd

MESES = {'ENERO': 1, 'FEBRERO': 2, 'MARZO': 3, 'ABRIL': 4, 'MAYO': 5, 'JUNIO': 6, 'JULIO': 7, 'AGOSTO': 8,
         'SEPTIEMBRE': 9, 'SETIEMBRE': 9, 'OCTUBRE': 10, 'NOVIEMBRE': 11, 'DICIEMBRE': 12}
# Feriados Chile (días hábiles lunes a viernes). Referencial; ajustar si cambia el calendario.
FERIADOS = {(1, 1), (5, 1), (5, 21), (6, 29), (7, 16), (8, 15), (9, 18), (9, 19), (10, 12), (10, 31), (11, 1), (12, 8), (12, 25)}


def num(v):
    try:
        f = float(str(v).replace(',', '.'))
        return f if f == f else None
    except Exception:
        return None


def ncode(v):
    if v is None or (isinstance(v, float) and v != v): return ''
    if isinstance(v, float) and v.is_integer(): return str(int(v))
    s = str(v).strip()
    return '' if s.lower() in ('(en blanco)', 'nan') else s


def dias_habiles(anio, mes):
    n = calendar.monthrange(anio, mes)[1]
    return sum(1 for d in range(1, n + 1) if dt.date(anio, mes, d).weekday() < 5 and (mes, d) not in FERIADOS)


def build(path, dfp, anio):
    x = pd.ExcelFile(path)
    vs = sorted([(int(m.group(1)), s) for s in x.sheet_names for m in [re.fullmatch(r'V(\d+)', s.strip())] if m])
    if not vs:
        return None
    vn, vsheet = vs[-1]
    res_s = next((s for s in x.sheet_names if re.match(rf'RESUMEN V{vn}\b', s.strip(), re.I)), None)
    kc_s = next((s for s in x.sheet_names if re.fullmatch(rf'kanban cierre V{vn}', s.strip(), re.I)), None)
    mes_txt = next((w for w in MESES if res_s and w in res_s.upper()), None) or next((w for w in MESES if w in str(path).upper()), None)
    mes = MESES.get(mes_txt, None)
    anio_p = anio + (1 if mes and mes < int(dfp['Mes'].max()) else 0) if mes else anio

    v = pd.read_excel(x, vsheet)
    cols = list(v.columns)
    pick = lambda *keys: next((c for c in cols if all(k.lower() in str(c).lower() for k in keys)), None)
    C = dict(m=pick('máquina') or cols[0], sec=pick('secuencia final'), grp=pick('secuencia 1'), cod=pick('código'), desc=pick('descrip'),
             kg=pick('por producir', 'kgs'), kgoc=pick('oc sin stock'), un=pick('por producir', 'unidades'), ml=pick('metros'),
             vel=pick('velocidad'), e=pick('espesor'), disp=pick('disponibilidad'), rech=pick('rechazo'), h=pick('horas necesitadas'),
             hm=pick('horas', 'montaje'), tr=pick('tasa real'), tc=pick('al cierre'))
    lines = []
    for _, r in v.iterrows():
        m = str(r[C['m']]).strip() if pd.notna(r[C['m']]) else ''
        d = str(r[C['desc']]).strip() if C['desc'] and pd.notna(r[C['desc']]) else ''
        kg = num(r[C['kg']]) if C['kg'] else None
        if not m or m.lower() == 'nan' or not d or d.lower() == 'nan' or not kg:
            continue
        g = lambda k: num(r[C[k]]) if C.get(k) else None
        sec = g('sec')
        lines.append(dict(m=m, sec=sec, grp=str(r[C['grp']]).strip() if C['grp'] and pd.notna(r[C['grp']]) else '', cod=ncode(r[C['cod']]) if C['cod'] else '',
                          d=re.sub(r'\s+', ' ', d.replace('\xa0', ' ')), kg=kg, kgoc=g('kgoc') or 0, un=g('un'), ml=g('ml'), vel=g('vel'), e=g('e'),
                          disp=g('disp'), rech=g('rech'), h=g('h'), hm=g('hm'), tr=g('tr'), tc=g('tc')))
    # resumen (horas disponibles y materia prima)
    hdisp, mp = 175.0, []
    if res_s:
        r = pd.read_excel(x, res_s, header=None)
        for i in range(min(6, len(r))):
            for j in range(r.shape[1]):
                if str(r.iat[i, j]).strip().upper().startswith('HORAS FALTANTES') and i > 0 and num(r.iat[i - 1, j]):
                    hdisp = num(r.iat[i - 1, j])
        for i in range(len(r)):
            row = [str(c).strip().upper() for c in r.iloc[i]]
            if any('RP' == c for c in row) and any('PROGRAMA' == c for c in row):
                hdr = row
                ix = {k: hdr.index(k) for k in hdr if k and k != 'NAN'}
                j = i + 1
                while j < len(r) and str(r.iat[j, 0]).strip() not in ('', 'nan') and not str(r.iat[j, 0]).lower().startswith('total'):
                    e = str(r.iat[j, 0]).strip()
                    rp, pr = num(r.iat[j, ix['RP']]), num(r.iat[j, ix['PROGRAMA']])
                    rp_mes = next((num(r.iat[j, ix[k]]) for k in ix if k.endswith(' RP') and mes_txt and k.startswith(mes_txt)), None)
                    cons = next((num(r.iat[j, ix[k]]) for k in ix if k.startswith('CONSUMO')), None)
                    prog_mes = num(r.iat[j, 1])
                    if rp is not None or pr is not None:
                        mp.append(dict(e=e, prog=prog_mes or 0, rp_mes=rp_mes or 0, cons_prev=cons or 0, rp=rp or 0, dem=pr or 0, bal=(rp or 0) - (pr or 0)))
                    j += 1
                break
    kc = []
    if kc_s:
        k = pd.read_excel(x, kc_s)
        cc = list(k.columns)
        for _, r in k.iterrows():
            m = str(r[cc[0]]).strip()
            if not m or m.lower() in ('nan', 'total general'): continue
            kc.append(dict(m=m, d=re.sub(r'\s+', ' ', str(r[cc[1]]).strip()), no=str(r[cc[2]]).strip() if pd.notna(r[cc[2]]) and str(r[cc[2]]).strip() not in ('0', 'nan') else '',
                           e=num(r[cc[3]]), tr=num(r[cc[4]]), tc=num(r[cc[5]]), kan=num(r[cc[6]]) or 0, proy=num(r[cc[7]]) or 0))
    ppto = None
    for s in x.sheet_names:
        if s.upper().startswith(mes_txt or '§') and ' RR' in s.upper():
            t = pd.read_excel(x, s, header=None, nrows=3)
            for j in range(t.shape[1]):
                if 'ppto' in str(t.iat[0, j]).lower(): ppto = num(t.iat[1, j])
    # ritmo real: últimos 3 meses cerrados y año
    q = dfp[dfp['Cód.Máq'].notna()].copy(); q['f'] = pd.to_datetime(q['Fecha'], errors='coerce')
    mx = int(q['Mes'].max()); last3 = [m for m in range(mx - 3, mx) if m >= 1]
    def rate(sub):
        g = sub.groupby('Cód.Máq').agg(kg=('Cant.Kg.Real', 'sum'), d=('f', lambda s: s.dt.normalize().nunique()))
        return {str(m): float(r.kg / r.d) for m, r in g.iterrows() if r.d}
    out = dict(version=f'V{vn}', hoja=vsheet, mes=(mes_txt or '').capitalize(), mes_n=mes, anio=anio_p, horas_disp=hdisp,
                dias_hab=dias_habiles(anio_p, mes) if mes else None, lineas=lines, mp=mp, kc=kc, ppto=ppto,
                rate3=rate(q[q['Mes'].isin(last3)]), rate_meses=[int(m) for m in last3], rate_anio=rate(q))
    out['seg'] = seguimiento(out, dfp)
    return out


def ndesc(d):
    return re.sub(r'[^0-9A-Z,]', '', str(d).upper().replace('.', ','))


def habiles(anio, mes):
    n = calendar.monthrange(anio, mes)[1]
    return [dt.date(anio, mes, d) for d in range(1, n + 1) if dt.date(anio, mes, d).weekday() < 5 and (mes, d) not in FERIADOS]


def seguimiento(P, dfp):
    """Producción real del mes del programa frente a cada línea programada.

    Asignación por código (o descripción si la línea no tiene código): primero la producción
    de la misma máquina en orden de secuencia; luego la de máquinas donde ese código no está
    programado (se informa como 'otra máquina'). Lo producido que no calza con ninguna línea
    del programa se lista como 'fuera de programa'.
    """
    mes, anio = P.get('mes_n'), P.get('anio')
    if not mes:
        return None
    L = P['lineas']
    q = dfp[dfp['Cód.Máq'].notna() & (dfp['Mes'] == mes) & (dfp['Año'] == anio)].copy()
    q = q[q['Descripción Artículo'].notna() & q['Código Artículo'].notna()]
    q['f'] = pd.to_datetime(q['Fecha'], errors='coerce')
    q = q[q['f'].notna()]
    q['c'] = q['Código Artículo'].map(ncode)
    q['nd'] = q['Descripción Artículo'].map(ndesc)
    q['m'] = q['Cód.Máq'].astype(str).str.strip()
    hab = habiles(anio, mes)
    base = dict(corte=None, dh_trans=0, dh=len(hab), habiles=[d.isoformat() for d in hab], lin=[], noprog=[], diario={}, maq={}, n=0)
    if q.empty:
        return base
    key_of_line = [('c:' + l['cod']) if l['cod'] else ('d:' + ndesc(l['d'])) for l in L]
    keys = set(key_of_line)
    codes_d = {k[2:] for k in keys if k.startswith('d:')}
    q['k'] = ['c:' + c if 'c:' + c in keys else ('d:' + nd if nd in codes_d else 'c:' + c) for c, nd in zip(q['c'], q['nd'])]
    q['inprog'] = q['k'].isin(keys)
    g = q.groupby(['k', 'm']).agg(kg=('Cant.Kg.Real', 'sum'), un=('Cant.Producida', 'sum'), f1=('f', 'min'), f2=('f', 'max'))
    pool = {i: dict(r) for i, r in g.iterrows()}
    prog_m = {}
    for k, l in zip(key_of_line, L):
        prog_m.setdefault(k, set()).add(l['m'])
    order = sorted(range(len(L)), key=lambda i: (L[i]['sec'] if L[i]['sec'] is not None else 1e9, i))
    lin = [dict(rk=0.0, ro=0.0, ru=0.0, mo=[], f1=None, f2=None) for _ in L]

    def take(i, pk, other):
        p = pool.get(pk)
        if not p or p['kg'] <= 0.5:
            return
        need = L[i]['kg'] - lin[i]['rk'] - lin[i]['ro']
        if need <= 0.5:
            return
        t = min(need, p['kg']); fr = t / p['kg'] if p['kg'] else 0
        u = p['un'] * fr
        p['kg'] -= t; p['un'] -= u
        lin[i]['ro' if other else 'rk'] += t; lin[i]['ru'] += u
        if other and pk[1] not in lin[i]['mo']: lin[i]['mo'].append(pk[1])
        f1, f2 = p['f1'].strftime('%Y-%m-%d'), p['f2'].strftime('%Y-%m-%d')
        lin[i]['f1'] = min(lin[i]['f1'] or f1, f1); lin[i]['f2'] = max(lin[i]['f2'] or f2, f2)

    for i in order:
        take(i, (key_of_line[i], L[i]['m']), False)
    for i in order:
        for (k, m) in list(pool):
            if k == key_of_line[i] and m not in prog_m[k]:
                take(i, (k, m), True)
    # sobreproducción de SKU programados (quedó en pool) y producción fuera de programa
    extra = {}
    for (k, m), p in pool.items():
        if p['kg'] > 0.5 and k in keys:
            extra.setdefault(m, 0.0); extra[m] += p['kg']
    npq = q[~q['inprog']]
    noprog = []
    if len(npq):
        a = npq.groupby(['m', 'c']).agg(d=('Descripción Artículo', 'first'), kg=('Cant.Kg.Real', 'sum'), un=('Cant.Producida', 'sum'),
                                          f1=('f', 'min'), f2=('f', 'max'), dias=('f', 'nunique'), e=('Espesor', 'first'))
        for (m, c), r in a.sort_values('kg', ascending=False).iterrows():
            e = num(r['e'])
            noprog.append(dict(m=m, c=c, d=re.sub(r'\s+', ' ', str(r['d']).strip()), kg=float(r['kg']), un=float(r['un']),
                               f1=r['f1'].strftime('%Y-%m-%d'), f2=r['f2'].strftime('%Y-%m-%d'), dias=int(r['dias']), e=e))
    corte = q['f'].max().date()
    diario = {}
    for (m, d, ip), kg in q.groupby(['m', q['f'].dt.date, 'inprog'])['Cant.Kg.Real'].sum().items():
        x = diario.setdefault(m, {}).setdefault(d.isoformat(), [0.0, 0.0])
        x[0] += float(kg)
        if ip: x[1] += float(kg)
    maq = {m: dict(kg=float(s['Cant.Kg.Real'].sum()), kg_prog=float(s.loc[s['inprog'], 'Cant.Kg.Real'].sum()), sobre=float(extra.get(m, 0.0)),
                   dias=int(s['f'].dt.normalize().nunique())) for m, s in q.groupby('m')}
    for x in lin:
        x['rk'] = round(x['rk'], 1); x['ro'] = round(x['ro'], 1); x['ru'] = round(x['ru'], 1)
    base.update(corte=corte.isoformat(), dh_trans=sum(1 for d in hab if d <= corte), lin=lin, noprog=noprog, diario=diario, maq=maq, n=int(len(q)))
    return base


def rebuild(prev, dfp):
    """Programa ya cargado (JSON del informe anterior) + nueva producción: recalcula solo el seguimiento."""
    prev['seg'] = seguimiento(prev, dfp)
    return prev


MESN = {'ENERO': 1, 'FEBRERO': 2, 'MARZO': 3, 'ABRIL': 4, 'MAYO': 5, 'JUNIO': 6, 'JULIO': 7, 'AGOSTO': 8,
        'SEPTIEMBRE': 9, 'SETIEMBRE': 9, 'OCTUBRE': 10, 'NOVIEMBRE': 11, 'DICIEMBRE': 12}


def historial(path, dfp, anio, maqs=None):
    """Programas mensuales históricos (hojas 'P. <Mes>' del libro Planta - OEE) frente a la producción real.

    Por mes y máquina: kg programados vs cumplidos, líneas completas, puntualidad contra INICIO/FIN,
    atraso de inicio, producción fuera de programa y supuestos del plan (disponibilidad, % rechazo, horas).
    """
    x = pd.ExcelFile(path)
    q0 = dfp[dfp['Cód.Máq'].notna()]
    codes = set(q0['Código Artículo'].map(ncode))
    mx = int(q0.loc[q0['Año'] == anio, 'Mes'].max())
    corte = pd.to_datetime(q0['Fecha'], errors='coerce').max()
    out = dict(meses=[], corte=corte.strftime('%Y-%m-%d') if pd.notna(corte) else None)
    for s in x.sheet_names:
        m_ = re.fullmatch(r'P\.\s*([A-Za-zÁÉÍÓÚáéíóú]+)', s.strip())
        if not m_: continue
        mes = MESN.get(m_.group(1).upper())
        if not mes or mes > mx: continue
        v = pd.read_excel(x, s)
        if v.shape[0] < 2: continue
        cols = list(v.columns)
        pick = lambda *keys: next((c for c in cols if all(k.lower() in str(c).lower() for k in keys)), None)
        C = dict(m=pick('máquina') or cols[0], sec=pick('secuencia'), cod=pick('código'), desc=pick('descrip'), kg=pick('por producir', 'kgs'),
                 disp=pick('disponibilidad'), rech=pick('rechazo'), h=pick('horas necesarias'), hm=pick('horas', 'montaje'),
                 ini=pick('inicio actividad'), fin=pick('fin actividad'), vel=pick('velocidad'))
        L = []
        for _, r in v.iterrows():
            m = str(r[C['m']]).strip() if pd.notna(r[C['m']]) else ''
            d = str(r[C['desc']]).strip() if C['desc'] and pd.notna(r[C['desc']]) else ''
            kg = num(r[C['kg']]) if C['kg'] else None
            if not m or m.lower() == 'nan' or not d or d.lower() == 'nan' or not kg or kg <= 0: continue
            if maqs and m not in maqs: continue
            g = lambda k: num(r[C[k]]) if C.get(k) else None
            cd = ncode(r[C['cod']]) if C['cod'] else ''
            dt_ = lambda k: (pd.to_datetime(r[C[k]], errors='coerce') if C.get(k) and pd.notna(r[C[k]]) else pd.NaT)
            ini, fin = dt_('ini'), dt_('fin')
            L.append(dict(m=m, sec=g('sec'), cod=cd if cd in codes else '', d=re.sub(r'\s+', ' ', d.replace('\xa0', ' ')), kg=kg,
                          h=g('h') or 0, hm=g('hm') or 0, disp=g('disp'), rech=g('rech'), vel=g('vel'),
                          ini=ini.strftime('%Y-%m-%d') if pd.notna(ini) else None, fin=fin.strftime('%Y-%m-%d') if pd.notna(fin) else None))
        if not L: continue
        sg = seguimiento(dict(lineas=L, mes_n=mes, anio=anio), dfp)
        if not sg or not sg.get('lin'): continue
        lines = []
        for l, z in zip(L, sg['lin']):
            real = (z['rk'] or 0) + (z['ro'] or 0)
            lines.append([l['m'], l['d'], round(l['kg']), round(real), l['ini'], l['fin'], z['f1'], z['f2'], round(l['h'] + l['hm'], 1),
                          l['disp'], l['rech']])
        npk = {}
        for n_ in sg['noprog']: npk[n_['m']] = npk.get(n_['m'], 0) + n_['kg']
        LL = [dict(m=l['m'], sec=l['sec'], cod=l['cod'], d=l['d'], kg=l['kg']) for l in L]
        out['meses'].append(dict(lineas=LL, seg=sg, m=mes, hoja=s, parcial=bool(mes == mx and corte.month == mes and habiles(anio, mes)[-1] > corte.date()), dh=sg['dh'], lin=lines,
                                 maq={k: dict(kg=round(v_['kg']), kg_prog=round(v_['kg_prog']), sobre=round(v_['sobre']), dias=v_['dias']) for k, v_ in sg['maq'].items()},
                                 np={k: round(v_) for k, v_ in npk.items()},
                                 nptop=[[n_['m'], n_['d'], round(n_['kg'])] for n_ in sg['noprog'][:15]]))
    out['meses'].sort(key=lambda z: z['m'])
    return out if out['meses'] else None
