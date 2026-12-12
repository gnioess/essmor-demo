"""kg por metro lineal, volumen por SKU y productos problemáticos (peso estándar).
build(dfp, dfc, braw) -> {'kg': resumen por máquina/SKU, 'fi': ficha por producto}
dfp/dfc: producción y merma del año (ya consolidadas); braw: bitácora cruda (o None).
"""
import re
import numpy as np
import pandas as pd

MAQ = {'RE1': 'Reaserradora 1', 'CP2': 'Cepilladora 2', 'CP1': 'Cepilladora 1', 'MO1': 'Moldurera 1',
       'MO2': 'Moldurera 2', 'FJ1': 'Finger-joint 1', 'LA1': 'Laminadora MLC'}
ALIAS = {'CEP1': 'CP1', 'CEP2': 'CP2', 'REA1': 'RE1'}


def L(s):
    m = re.findall(r'[xX]\s*(\d{3,5})\s*(?:mm|MM)', str(s)) or re.findall(r'[xX]\s*(\d{4,5})\b', str(s))
    return float(m[-1]) if m else np.nan


ABR = [('PINO CEPILLADO SECO', 'Cep. seco'), ('PINO CEPILLADO IMPREGNADO', 'Cep. IMP'), ('MOLDURA ', 'Mold. '), ('REVESTIMIENTO ', 'Rev. '),
       ('BLANK FINGER JOINT', 'Blank FJ'), ('TABLA REASERRADA', 'Tabla'), ('VIGA LAMINADA MLC', 'Viga MLC'), ('POLIN IMPREGNADO', 'Polín'),
       ('PIEZA DIMENSIONADA PALLET', 'Pieza pallet')]


def _cap(s):
    return ' '.join(w if (any(ch.isdigit() for ch in w) or w in ('IMP', 'FJ', 'MLC')) else w.capitalize() for w in s.split(' '))


def norm(d): return re.sub(r'\s+', ' ', re.sub(r'[xX]\d{4,5}(mm|MM)?', '', str(d))).strip()
def clean(s):
    for a, b in ABR:
        if s.upper().startswith(a):
            s = b + _cap(s[len(a):].lower()) if b.endswith(' ') else b + ' ' + _cap(s[len(a):].strip().lower()).strip()
            break
    s = re.sub(r'\s+', ' ', s).strip()
    return re.sub(r'(?<=\d)[xX](?=\d)', 'x', s)


def _bit(braw, O, year):
    """Asigna cada registro de bitácora a la OT en curso (misma máquina) -> minutos por OT y registros."""
    import bit_analysis as B
    b = braw.copy()
    b['maq'] = b['Máquina'].replace(ALIAS)
    r = b[(b['Nombre Tipo registro'] == 'Registro de bitácora') & b.maq.isin(MAQ)].copy()
    r = r[r['Minutos'].notna()]
    r['fi'] = pd.to_datetime(r['Fecha inicio'], errors='coerce')
    r = r[r.fi.notna() & (r.fi.dt.year == year)]
    r['cat'] = [B.cat(a, c) for a, c in zip(r['Nombre motivo'], r['Nombre clase'])]
    r['ot'] = np.nan
    for m in MAQ:
        oo = O[O.maq == m].sort_values('t1'); rr = r[r.maq == m]
        if not len(oo) or not len(rr): continue
        i = np.searchsorted(oo.t1.values, rr.fi.values); ok = i < len(oo)
        r.loc[rr.index[ok], 'ot'] = oo.ot.values[i[ok]]
    hasta = r.fi.max()
    r = r[r.ot.notna()]
    r['det'] = np.where(r.cat != 'Colación', r.Minutos, 0)
    r['fa'] = np.where(r.cat == 'Fallas de equipo', r.Minutos, 0)
    return r, (str(hasta.date()) if pd.notna(hasta) else None)


def build(dfp, dfc, braw=None):
    p = dfp[dfp['Descripción Artículo'].notna() & dfp['Cód.Máq'].isin(MAQ)].copy()
    c = dfc[dfc['Descrip.Cód.Solic.'].notna()].copy()
    year = int(p['Año'].max())
    p['L'] = p['Descripción Artículo'].map(L)
    p['ml'] = p['Cant.Producida'] * p['L'] / 1000
    p['kg'] = p['Total Un.Est.']                     # peso estándar en todo el análisis
    p['sku'] = p['Descripción Artículo'].map(norm)
    c['sku'] = c['Descrip.Cód.Solic.'].map(norm)

    # ---- OT: ventana de tiempo, merma y bitácora ----
    p['maq'] = p['Cód.Máq']
    p['ts'] = pd.to_datetime(pd.to_datetime(p['Fecha'], errors='coerce').dt.strftime('%Y-%m-%d') + ' ' + p['Hora'].astype(str).str.slice(0, 8), errors='coerce')
    p['ot'] = pd.to_numeric(p['OT'], errors='coerce')
    q0 = p[p.ts.notna() & p.ot.notna()]
    O = q0.groupby(['maq', 'ot']).agg(sku=('sku', 'first'), kg=('kg', 'sum'), t0=('ts', 'min'), t1=('ts', 'max')).reset_index()
    c['ot'] = pd.to_numeric(c['EC/OT'], errors='coerce')
    O['chat'] = O.ot.map(c.groupby('ot')['Cant.Producida'].sum()).fillna(0)
    hasta, r = None, None
    if braw is not None and len(O):
        r, hasta = _bit(braw, O, year)
        A = r.groupby(['maq', 'ot'])[['det', 'fa']].sum().reset_index()
        O = O.merge(A, on=['maq', 'ot'], how='left')
    for k in ('det', 'fa'):
        if k not in O: O[k] = 0.0
    O[['det', 'fa']] = O[['det', 'fa']].fillna(0)
    if r is not None:
        ev = r[r.cat != 'Colación'].groupby(['maq', 'ot']).agg(n=('Minutos', 'size'), nfa=('cat', lambda s: int((s == 'Fallas de equipo').sum())))
        O = O.merge(ev.reset_index(), on=['maq', 'ot'], how='left')
    for k in ('n', 'nfa'):
        if k not in O: O[k] = 0
    O[['n', 'nfa']] = O[['n', 'nfa']].fillna(0).astype(int)

    # ---- ficha por producto ----
    FI = {}
    for (m, sk), g in O.groupby(['maq', 'sku']):
        g = g.sort_values('t0')
        d = dict(o=[[int(x.ot), x.t0.strftime('%Y-%m-%d'), x.t1.strftime('%Y-%m-%d'), round(float(x.kg)), round(float(x.chat)),
                     round(float(x.det)), round(float(x.fa)), int(x.n), int(x.nfa)] for x in g.itertuples()], m=[], f=[])
        if r is not None:
            rr = r[(r.maq == m) & r.ot.isin(g.ot) & (r.cat != 'Colación')]
            if len(rr):
                mo = rr.groupby(['cat', 'Nombre motivo'])['Minutos'].agg(['size', 'sum']).reset_index().sort_values('sum', ascending=False)
                d['m'] = [[a, str(b), int(n), round(float(mm))] for a, b, n, mm in mo.itertuples(index=False)][:12]
                fa = rr[rr.cat == 'Fallas de equipo']
                if len(fa):
                    fs = fa.groupby(fa['Nombre submotivo'].fillna(fa['Nombre motivo']))['Minutos'].agg(['size', 'sum']).reset_index().sort_values('sum', ascending=False)
                    d['f'] = [[str(a), int(n), round(float(mm))] for a, n, mm in fs.itertuples(index=False)][:8]
        FI[m + '|' + sk] = d

    # ---- resumen por máquina y SKU ----
    OUT = dict(bit=hasta, corte=str(pd.to_datetime(p.Fecha, errors='coerce').max().date()), anio=year,
               meses=sorted(int(x) for x in p.Mes.dropna().unique()), maq={})
    for k, nm in MAQ.items():
        q = p[(p.maq == k) & p.ml.notna() & (p.ml > 0)]
        if not len(q): continue
        ch = c[c['Nom.Máquina'] == nm]
        kg, ml, chat = q.kg.sum(), q.ml.sum(), ch['Cant.Producida'].sum()
        mes = q.groupby('Mes').agg(kg=('kg', 'sum'), ml=('ml', 'sum')).reset_index()
        g = q.groupby('sku').agg(kg=('kg', 'sum'), ml=('ml', 'sum'), meses=('Mes', 'nunique'))
        g = g.join(ch.groupby('sku')['Cant.Producida'].sum().rename('chat')).fillna({'chat': 0})
        # días-equivalentes de producción por SKU: cada día se reparte entre los SKU según sus kg (suma = días con producción)
        fd = pd.to_datetime(q['Fecha'], errors='coerce').dt.normalize()
        dt = q.groupby(fd)['kg'].transform('sum')
        g['deq'] = (q['kg'] / dt.where(dt > 0)).groupby(q['sku']).sum().reindex(g.index).fillna(0)
        # campañas (OT): kg y días-equivalentes de cada una -> distribución de ritmos para la simulación
        sh = q['kg'] / dt.where(dt > 0)
        otk = pd.to_numeric(q['OT'], errors='coerce').fillna(-1)
        ca = pd.DataFrame({'sku': q['sku'], 'ot': otk, 'kg': q['kg'], 'de': sh}).groupby(['sku', 'ot']).agg(kg=('kg', 'sum'), de=('de', 'sum')).reset_index()
        ca = ca[(ca.kg > 0) & (ca.de > 0.02)]
        RT = {k_: [[round(float(a_) / 1000, 2), round(float(b_), 3)] for a_, b_ in zip(v_.kg, v_.de)][-40:] for k_, v_ in ca.groupby('sku')}
        g['kgml'] = g.kg / g.ml; g['pct'] = g.chat / (g.kg + g.chat) * 100; g['vol'] = g.kg / kg * 100
        g = g.sort_values('kg', ascending=False); g['acum'] = g.vol.cumsum()
        pm = chat / (kg + chat) * 100
        g['exc_chat'] = ((g.pct - pm) / 100 * g.kg).clip(lower=0)
        g['f_chat'] = (g.pct >= pm * 1.3) & (g.pct - pm >= 0.5)
        oo = O[O.maq == k]
        mt = float(oo.det.sum() / (oo.kg.sum() / 1000)) if oo.kg.sum() else 0.0
        g['det'] = oo.groupby('sku').det.sum().reindex(g.index).fillna(0)
        g['mint'] = g.det / (g.kg / 1000)
        g['exc_det'] = ((g.mint - mt) * g.kg / 1000 / 60).clip(lower=0)
        g['f_det'] = (g.mint >= mt * 1.3) & (g.exc_det >= 2) & (g.det > 0)
        g['elig'] = (g.vol >= 1) | (g.kg >= 20000)
        E = g[g.elig]
        nz = lambda col: (g[col] / E[col].max()) if len(E) and E[col].max() > 0 else 0 * g[col]
        g['idx'] = ((nz('exc_chat') + nz('exc_det')) / 2 * 100).where(g.elig, 0)
        cols = ['kg', 'ml', 'deq', 'meses', 'chat', 'kgml', 'pct', 'vol', 'acum', 'exc_chat', 'det', 'mint', 'exc_det', 'f_chat', 'f_det', 'elig', 'idx']
        sku = []
        for s, x in g.iterrows():
            o = dict(s=clean(s), raw=s)
            for cc in cols:
                v = x[cc]
                o[cc] = bool(v) if cc.startswith('f_') or cc == 'elig' else (int(v) if cc == 'meses' else round(float(v), 4))
            o['rt'] = RT.get(s, [])
            sku.append(o)
        cm = {}
        for cod_, sk_ in zip(q['Código Artículo'], q['sku']):
            if pd.notna(cod_): cm[re.sub(r'\.0$', '', str(cod_).strip())] = sk_
        # producción y merma por SKU y mes (kg estándar, unidades)
        _pm = q.groupby(['sku', 'Mes']).agg(kg=('kg', 'sum'), un=('Cant.Producida', 'sum'), ml=('ml', 'sum'))
        _cm = ch.groupby(['sku', 'Mes'])['Cant.Producida'].sum() if 'Mes' in ch else pd.Series(dtype=float)
        skm = [[clean(sk_), int(me_), round(float(r_.kg)), round(float(r_.un)), round(float(_cm.get((sk_, me_), 0))), round(float(r_.ml))] for (sk_, me_), r_ in _pm.iterrows()]
        OUT['maq'][k] = dict(skm=skm, cod=cm, ndias=int(pd.to_datetime(q['Fecha'], errors='coerce').dt.normalize().nunique()), name=nm, kg=float(kg), ml=float(ml), kgml=float(kg / ml), chat=float(chat), pct=float(pm), mt=mt,
                             nsku=len(g), n80=int((g.acum < 80).sum() + 1),
                             mes=[dict(Mes=int(a), kg=float(b), ml=float(cc_), kgml=float(b / cc_)) for a, b, cc_ in mes[['Mes', 'kg', 'ml']].itertuples(index=False)],
                             sku=sku)
    return dict(kg=OUT, fi=FI)
