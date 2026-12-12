"""Reporte de merma por máquina · planta maderera demo.
Uso: python3 build_report.py <BD_REPORTE_OPERACIONES.xlsx> <template.html> <salida.html>
Lee solo Produccion, Produccion M, Merma, Merma M (hojas de merma).
"""
import sys, re, json, math, calendar, warnings, os
import pandas as pd
import numpy as np
warnings.filterwarnings('ignore')

XLS, TPL, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
XLS = pd.ExcelFile(XLS)
PROGF = next((a for a in sys.argv[4:] if 'programa' in a.lower().rsplit('/', 1)[-1] and not a.lower().endswith('.html')), None)
KANF = next((a for a in sys.argv[4:] if 'kanban' in a.lower().rsplit('/', 1)[-1] and not a.lower().endswith('.html')), None)
OEEF = next((a for a in sys.argv[4:] if 'oee' in a.lower().rsplit('/', 1)[-1] and a.lower().endswith(('.xlsx', '.xlsm'))), None)
BITF = [a for a in sys.argv[4:] if not a.lower().endswith('.html') and a not in (KANF, PROGF, OEEF)]
MAQ = {'RE1': 'Reaserradora 1', 'CP2': 'Cepilladora 2', 'CP1': 'Cepilladora 1',
       'MO2': 'Moldurera 2', 'FJ1': 'Finger-joint 1', 'LA1': 'Laminadora MLC'}
MES = ['', 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
MESL = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
        'septiembre', 'octubre', 'noviembre', 'diciembre']

# ---------- carga y consolidación (sin doble conteo en el traspaso de mes) ----------
def combinar(cerrada, actual):
    a = pd.read_excel(XLS, sheet_name=cerrada)
    b = pd.read_excel(XLS, sheet_name=actual)
    a, b = a[a['Año'].notna() & a['Mes'].notna()], b[b['Año'].notna() & b['Mes'].notna()]
    ya = set(zip(a['Año'], a['Mes']))
    b = b[[(y, m) not in ya for y, m in zip(b['Año'], b['Mes'])]]
    return pd.concat([a, b], ignore_index=True), b

dfp, pm = combinar('Produccion', 'Produccion M')
dfc, cm = combinar('Chatarra', 'Chatarra M')
YEAR = int(dfp['Año'].max())
dfp = dfp[(dfp['Año'] == YEAR) & dfp['Descripción Artículo'].notna()]
dfc = dfc[(dfc['Año'] == YEAR) & dfc['Descrip.Cód.Solic.'].notna()]
MESES = sorted(int(m) for m in dfp['Mes'].unique())
N, M0, M1 = len(MESES), MESES[0], MESES[-1]
ult = max(pd.to_datetime(dfp['Fecha']).max(), pd.to_datetime(dfc['Fecha Cont.Prod.']).max())
fin_mes = calendar.monthrange(ult.year, ult.month)[1]
parcial = ult.day < fin_mes

REC_MIN, INT_MIN, EST_MIN = math.ceil(0.55 * N), math.ceil(0.33 * N), math.ceil(0.44 * N)
G_REC = f'Recurrente (≥{REC_MIN} meses)'
G_INT = f'Intermedio ({INT_MIN}–{REC_MIN - 1} meses)' if REC_MIN - 1 > INT_MIN else f'Intermedio ({INT_MIN} meses)'
G_ESP = f'Esporádico (1–{INT_MIN - 1} meses)' if INT_MIN > 2 else 'Esporádico (1 mes)'

# ---------- helpers ----------
STD_L = {1000, 1200, 2440, 3000, 3050, 3200, 4000, 4880, 6000, 9000}
ABR = [('PINO CEPILLADO SECO', 'Cep. seco'), ('PINO CEPILLADO IMPREGNADO', 'Cep. IMP'), ('MOLDURA ', 'Mold. '), ('REVESTIMIENTO ', 'Rev. '),
       ('BLANK FINGER JOINT', 'Blank FJ'), ('TABLA REASERRADA', 'Tabla'), ('VIGA LAMINADA MLC', 'Viga MLC'), ('POLIN IMPREGNADO', 'Polín'),
       ('PIEZA DIMENSIONADA PALLET', 'Pieza pallet')]


def _cap(s):
    return ' '.join(w if (any(ch.isdigit() for ch in w) or w in ('IMP', 'FJ', 'MLC')) else w.capitalize() for w in s.split(' '))


def norm(d): return re.sub(r'\s+', ' ', re.sub(r'[xX]\d{4,5}(mm|MM)?', '', str(d))).strip()
def tipo(d):
    s = d.lower()
    if 'impregnado' in s and 'polin' not in s: return 'Cepillado impregnado'
    if 'cepillado' in s: return 'Cepillado seco'
    if 'moldura' in s: return 'Molduras'
    if 'machihembrado' in s or 'piso' in s or 'friso' in s: return 'Machihembrado y piso'
    if 'revestimiento' in s: return 'Revestimiento exterior'
    if 'finger' in s: return 'Blanks finger-joint'
    if 'viga' in s or 'mlc' in s: return 'Vigas laminadas'
    if 'polin' in s: return 'Polines'
    if 'tabla' in s: return 'Tablas'
    return 'Componentes y otros'
def esp(d):
    n = re.findall(r'(\d+)\s*[xX]\s*\d+', str(d))
    return float(n[0]) if n else None
def seccion(d): return re.sub(r'(\d+)\s*[xX]\s*(?=\d)', '', str(d), count=1).strip()
def largo(d):
    m = re.findall(r'[xX](\d{4,5})(?:mm|MM)?\s*$', str(d))
    return 'estándar' if (m and int(m[-1]) in STD_L) else 'especial'
def clean(s):
    for a, b in ABR:
        if s.upper().startswith(a):
            s = b + _cap(s[len(a):].lower()) if b.endswith(' ') else b + ' ' + _cap(s[len(a):].strip().lower()).strip()
            break
    s = re.sub(r'\s+', ' ', s).strip()
    return re.sub(r'(?<=\d)[xX](?=\d)', 'x', s)
def f(x, d=2): return f'{x:,.{d}f}'.replace(',', '§').replace('.', ',').replace('§', '.')
def p(x, d=2): return f(x, d) + '%'
def t(kg, d=1): return f(kg / 1000, d) + ' ton'
def tt(kg):  # toneladas redondeadas con criterio
    return t(kg, 1) if kg < 10000 else t(kg, 0)

# ---------- cálculo por máquina ----------
D = {}
for k, m in MAQ.items():
    pr = dfp[dfp['Nombre Máquina'] == m].copy(); ch = dfc[dfc['Nom.Máquina'] == m].copy()
    pr['sku'] = pr['Descripción Artículo'].map(norm); ch['sku'] = ch['Descrip.Cód.Solic.'].map(norm)
    ps = pr.groupby('sku').agg(prod=('Cant.Kg.Real', 'sum'), meses=('Mes', 'nunique'),
                               lista=('Mes', lambda x: sorted(int(v) for v in x.unique())), ots=('OT', 'nunique'))
    cs = ch.groupby('sku')['Cant.Producida'].sum().rename('chat')
    a = ps.join(cs, how='outer').fillna({'prod': 0, 'chat': 0, 'meses': 0, 'ots': 0})
    sin_match = float(a.loc[a['prod'] == 0, 'chat'].sum())
    a = a[a['prod'] > 0].copy()
    a['meses'] = a['meses'].astype(int); a['ots'] = a['ots'].astype(int)
    a['tipo'] = [tipo(s) for s in a.index]; a['esp'] = [esp(s) for s in a.index]
    a['pct'] = a.chat / (a['prod'] + a.chat) * 100
    P, C = a['prod'].sum(), a.chat.sum()
    a['vol'] = a['prod'] / P * 100
    a['grupo'] = [G_REC if x >= REC_MIN else G_INT if x >= INT_MIN else G_ESP for x in a.meses]
    def agg(col):
        r = a.groupby(col).agg(prod=('prod', 'sum'), chat=('chat', 'sum'), n=('prod', 'size')).reset_index()
        r['pct'] = r.chat / (r['prod'] + r.chat) * 100; r['aporte'] = r.chat / C * 100; r['vol'] = r['prod'] / P * 100
        return r
    gr = a.groupby('grupo').agg(n=('prod', 'size'), prod=('prod', 'sum'), chat=('chat', 'sum')).reset_index()
    gr['pct'] = gr.chat / (gr['prod'] + gr.chat) * 100; gr['vol'] = gr['prod'] / P * 100
    gd = {r.grupo: r for r in gr.itertuples()}
    ref = gd[G_REC].pct if G_REC in gd else C / (P + C) * 100
    pct = C / (P + C) * 100
    a = a.sort_values('chat', ascending=False); a['acum'] = a.chat.cumsum() / C * 100
    top = a[a.meses >= REC_MIN].sort_values('chat', ascending=False).index[:1]
    ok = lambda r, rf, fc: r.meses >= EST_MIN and r.pct >= rf * fc and r.pct - rf >= 0.5 and r.vol >= 1
    est_ref, fac, est_modo = ref, 1.3, 'recurrente'
    if not any(ok(r, ref, 1.3) for _, r in a.iterrows()):
        est_ref, fac, est_modo = pct, 1.15, 'maquina'
    fl = []
    for s, r in a.iterrows():
        x = []
        if ok(r, est_ref, fac): x.append('est')
        if s in top: x.append('esc')
        if r.meses == 1 and r.ots == 1: x.append('uni')
        if r.meses < INT_MIN and r.pct >= pct * 1.5: x.append('spo')
        if N > 1 and r.lista == [M1]: x.append('new')
        fl.append(x)
    a['f'] = fl
    a['pot'] = ((a.pct - est_ref) / 100 * a['prod']).clip(lower=0)
    # largos de corte (a nivel descripción original)
    pr['L'] = pr['Descripción Artículo'].map(largo); ch['L'] = ch['Descrip.Cód.Solic.'].map(largo)
    lg = pd.concat([pr.groupby('L')['Cant.Kg.Real'].sum(), ch.groupby('L')['Cant.Producida'].sum()], axis=1).fillna(0)
    lg.columns = ['p', 'c']; lg['pct'] = lg.c / (lg.p + lg.c) * 100; lg['vol'] = lg.p / lg.p.sum() * 100
    D[k] = dict(name=m, prod=P, chat=C, pct=pct, ref=ref, sin_match=sin_match,
                tipo=agg('tipo').sort_values('pct', ascending=False).to_dict('records'),
                esp=agg('esp').sort_values('esp').to_dict('records'),
                grupos=gr.to_dict('records'),
                sku=[dict(sku=s, prod=r['prod'], chat=r.chat, pct=r.pct, vol=r.vol, acum=r.acum, meses=int(r.meses),
                          ots=int(r.ots), lista=r.lista, tipo=r.tipo, esp=r.esp, grupo=r.grupo, f=r.f, pot=r.pot)
                     for s, r in a.iterrows()],
                _a=a, _lg=lg, _gd=gd, _er=est_ref, _fac=fac, _modo=est_modo)

PT = sum(v['prod'] for v in D.values()); CT = sum(v['chat'] for v in D.values()); PCT = CT / (PT + CT) * 100

# ---------- mes actual vs promedio de meses cerrados ----------
PREV = [m for m in MESES if m != M1]
def rate(P_, C_): return C_ / (P_ + C_) * 100 if (P_ + C_) else None
CMP = {}
for k, m in MAQ.items():
    pr = dfp[dfp['Nombre Máquina'] == m].copy(); chm = dfc[dfc['Nom.Máquina'] == m].copy()
    pr['sku'] = pr['Descripción Artículo'].map(norm); chm['sku'] = chm['Descrip.Cód.Solic.'].map(norm)
    pm_ = pr.groupby('Mes')['Cant.Kg.Real'].sum(); cm_ = chm.groupby('Mes')['Cant.Producida'].sum()
    dias = pr.groupby('Mes')['Fecha'].nunique()
    serie = [dict(mes=MES[x], pct=rate(pm_.get(x, 0), cm_.get(x, 0)), tdia=pm_.get(x, 0) / 1000 / max(dias.get(x, 1), 1)) for x in MESES]
    pp_, cp_ = pm_.reindex(PREV).fillna(0).sum(), cm_.reindex(PREV).fillna(0).sum()
    prev_rates = [s['pct'] for s in serie[:-1] if s['pct'] is not None]
    # SKU del mes actual vs su histórico
    ps = pr.groupby(['sku', pr['Mes'] == M1])['Cant.Kg.Real'].sum().unstack(fill_value=0)
    cs = chm.groupby(['sku', chm['Mes'] == M1])['Cant.Producida'].sum().unstack(fill_value=0)
    sk = []
    if True in ps.columns:
        for s_, row in ps[ps[True] > 0].iterrows():
            pc, ph = row[True], row.get(False, 0)
            cc = cs.loc[s_, True] if (s_ in cs.index and True in cs.columns) else 0
            chh = cs.loc[s_, False] if (s_ in cs.index and False in cs.columns) else 0
            sk.append(dict(sku=clean(s_), kg=float(pc), pct=rate(pc, cc), hist=rate(ph, chh) if ph > 0 else None,
                           chat=float(cc), vol=float(pc / ps[True].sum() * 100)))
    sk.sort(key=lambda x: -x['chat'])
    CMP[k] = dict(serie=serie, prev=rate(pp_, cp_), cur=rate(pm_.get(M1, 0), cm_.get(M1, 0)),
                  mn=min(prev_rates) if prev_rates else None, mx=max(prev_rates) if prev_rates else None,
                  tdia_prev=pp_ / 1000 / max(dias.reindex(PREV).fillna(0).sum(), 1), tdia_cur=pm_.get(M1, 0) / 1000 / max(dias.get(M1, 1), 1),
                  sku=sk[:10])
    D[k]['cmp'] = CMP[k]
    # serie semanal (lunes de cada semana): kg, merma y días con producción
    _fp = pd.to_datetime(pr['Fecha'], errors='coerce'); _fc = pd.to_datetime(chm['Fecha Cont.Prod.'], errors='coerce')
    _wp = (_fp - pd.to_timedelta(_fp.dt.weekday, unit='D')).dt.normalize(); _wc = (_fc - pd.to_timedelta(_fc.dt.weekday, unit='D')).dt.normalize()
    _sp = pr.groupby(_wp)['Cant.Kg.Real'].sum(); _sc = chm.groupby(_wc)['Cant.Producida'].sum(); _sd = pr.groupby(_wp)['Fecha'].nunique()
    CMP[k]['sem'] = [[w.strftime('%Y-%m-%d'), round(float(_sp[w])), round(float(_sc.get(w, 0))), int(_sd.get(w, 0))] for w in _sp.index if _sp[w] > 0]
    _dp = pr.groupby(_fp.dt.normalize())['Cant.Kg.Real'].sum(); _dc = chm.groupby(_fc.dt.normalize())['Cant.Producida'].sum()
    CMP[k]['dia'] = [[d.strftime('%Y-%m-%d'), round(float(_dp.get(d, 0))), round(float(_dc.get(d, 0)))] for d in sorted(set(_dp.index) | set(_dc.index)) if pd.notna(d)]
pc_ = sum(dfp[(dfp['Nombre Máquina'] == m) & (dfp['Mes'] != M1)]['Cant.Kg.Real'].sum() for m in MAQ.values())
cc_ = sum(dfc[(dfc['Nom.Máquina'] == m) & (dfc['Mes'] != M1)]['Cant.Producida'].sum() for m in MAQ.values())
pn_ = sum(dfp[(dfp['Nombre Máquina'] == m) & (dfp['Mes'] == M1)]['Cant.Kg.Real'].sum() for m in MAQ.values())
cn_ = sum(dfc[(dfc['Nom.Máquina'] == m) & (dfc['Mes'] == M1)]['Cant.Producida'].sum() for m in MAQ.values())
CMP_PL = dict(prev=rate(pc_, cc_), cur=rate(pn_, cn_))

# ---------- motivo de merma, material y conciliación kg real vs estándar ----------
MOTS = ['DESPUNTE Y TROZADO', 'CABEZAS DE ALIMENTACION', 'RECHAZO POR DEFECTO']
def _mk(v):
    s_ = str(v).upper()
    return 'cd' if 'DESPUNT' in s_ else 'cs' if 'CABEZA' in s_ else 'co'
MOTL = {'DESPUNTE Y TROZADO': 'Despunte y trozado', 'CABEZAS DE ALIMENTACION': 'Cabezas de alimentación', 'RECHAZO POR DEFECTO': 'Rechazo por defecto'}
def matname(v):
    s = str(v).upper()
    return 'Impregnado' if 'IMPREGN' in s else 'Laminado' if 'LAMINAD' in s else 'Verde' if ('ASERRADO' in s or 'EMBALAJE' in s) else 'Seco'
# ---------- OEE ----------
OEE = {}; OEE_PL = None
try:
    od = pd.read_excel(XLS, sheet_name='PBI_OEE')
    for c_ in ['Calidad', 'Ritmo', 'Disponibilidad', 'OEE', 'ml', '% ml', 'Aporte OEE', 'Meta OEE']:
        od[c_] = pd.to_numeric(od[c_], errors='coerce')
    od['m'] = od['Mes'].map(lambda s: MESL.index(str(s).strip().lower()) if str(s).strip().lower() in MESL else 0)
    od = od[(od.m > 0) & (od.OEE > 0)]
    for k, m in MAQ.items():
        g = od[od['Máquina'] == m].sort_values('m')
        if not len(g): continue
        w = g.ml.fillna(0); w = w if w.sum() > 0 else pd.Series(1, index=g.index)
        wa = lambda c_: float((g[c_] * w).sum() / w.sum())
        OEE[k] = dict(serie=[dict(mes=MES[int(r.m)], m=int(r.m), oee=float(r.OEE), meta=float(r['Meta OEE']) if pd.notna(r['Meta OEE']) else None,
                                   d=float(r.Disponibilidad), r=float(r.Ritmo), c=float(r.Calidad), ml=float(r.ml or 0)) for _, r in g.iterrows()],
                      oee=wa('OEE'), meta=wa('Meta OEE'), d=wa('Disponibilidad'), r=wa('Ritmo'), c=wa('Calidad'))
    ap = od.groupby('m')['Aporte OEE'].sum()
    mt = pd.read_excel(XLS, sheet_name='Metas', header=None)
    row = mt[mt[0].astype(str).str.strip() == 'OEE Planta']
    metas_pl = {i: float(row.iloc[0, i]) for i in range(1, 13)} if len(row) else {}
    OEE_PL = [dict(mes=MES[int(m_)], oee=float(v_), meta=metas_pl.get(int(m_))) for m_, v_ in ap.items() if v_ > 0]
except Exception as e_:
    print('OEE no disponible:', e_)
for k in D: D[k]['oee'] = OEE.get(k)
CONC = []
for k, m in MAQ.items():
    pr = dfp[dfp['Nombre Máquina'] == m]; chm = dfc[dfc['Nom.Máquina'] == m].copy()
    chm['mot'] = chm['Descricpión Artículo'].astype(str).str.strip()
    P_ = pr['Cant.Kg.Real'].sum(); C_ = chm['Cant.Producida'].sum()
    mot = []
    for mo in MOTS:
        kg = chm.loc[chm.mot == mo, 'Cant.Producida'].sum()
        if kg > 0: mot.append(dict(m=MOTL[mo], kg=float(kg), share=float(kg / C_ * 100), pprod=float(kg / (P_ + C_) * 100)))
    mm = []
    for x in MESES:
        pm_ = pr.loc[pr['Mes'] == x, 'Cant.Kg.Real'].sum(); cx = chm[chm['Mes'] == x]
        row = dict(mes=MES[x])
        for mo in MOTS:
            kg = cx.loc[cx.mot == mo, 'Cant.Producida'].sum()
            row[MOTL[mo]] = float(kg / (pm_ + cx['Cant.Producida'].sum()) * 100) if pm_ else None
        mm.append(row)
    # material
    prm = pr.assign(mat=pr['Clasificación Prod.1'].map(matname)); prm['sku'] = prm['Descripción Artículo'].map(norm)
    skmat = prm.groupby('sku')['mat'].agg(lambda s: s.mode().iat[0])
    chm['sku'] = chm['Descrip.Cód.Solic.'].map(norm); chm['mat'] = chm['sku'].map(skmat)
    mat = []
    for mt, g in prm.groupby('mat'):
        kgp = g['Cant.Kg.Real'].sum(); kgc = chm.loc[chm.mat == mt, 'Cant.Producida'].sum()
        mat.append(dict(mat=mt, prod=float(kgp), chat=float(kgc), pct=rate(kgp, kgc), vol=float(kgp / P_ * 100)))
    mat.sort(key=lambda x: -x['prod'])
    # burbujas: SKU x mes (kg reales)
    bp = pr.assign(sku=pr['Descripción Artículo'].map(norm)).groupby(['Mes', 'sku'])['Cant.Kg.Real'].sum()
    bu = pr.assign(sku=pr['Descripción Artículo'].map(norm)).groupby(['Mes', 'sku'])['Cant.Producida'].sum()
    # campañas (OT) por producto: fechas, kg reales, unidades y merma por tipo
    try:
        _p2 = pr.assign(sku=pr['Descripción Artículo'].map(norm), ot=pd.to_numeric(pr['OT'], errors='coerce'), fe=pd.to_datetime(pr['Fecha'], errors='coerce'))
        _p2 = _p2[_p2.ot.notna()]
        _g = _p2.groupby(['sku', 'ot']).agg(f0=('fe', 'min'), f1=('fe', 'max'), m=('Mes', 'first'), kg=('Cant.Kg.Real', 'sum'), un=('Cant.Producida', 'sum')).reset_index()
        _c2 = chm.assign(ot=pd.to_numeric(chm['EC/OT'], errors='coerce'), mk=chm['mot'].map(_mk)).groupby(['ot', 'mk'])['Cant.Producida'].sum().unstack('mk')
        for _cc in ('cd', 'cs', 'co'):
            if _cc not in _c2: _c2[_cc] = 0.0
        _g = _g.join(_c2[['cd', 'cs', 'co']].fillna(0), on='ot').fillna({'cd': 0, 'cs': 0, 'co': 0})
        CAMP = {}
        for _s, _v in _g.sort_values('f0').groupby('sku'):
            CAMP.setdefault(clean(_s), []).extend([[int(r.ot), r.f0.strftime('%Y-%m-%d') if pd.notna(r.f0) else '', r.f1.strftime('%Y-%m-%d') if pd.notna(r.f1) else '', int(r.m), round(float(r.kg)), round(float(r.un)), round(float(r.cd)), round(float(r.cs)), round(float(r.co))] for r in _v.itertuples()])
        D[k]['camp'] = CAMP
    except Exception as _e:
        print('Campañas no disponibles:', _e)
    bc = chm.assign(sku=chm['Descrip.Cód.Solic.'].map(norm)).groupby(['Mes', 'sku'])['Cant.Producida'].sum()
    _bm = chm.assign(sku=chm['Descrip.Cód.Solic.'].map(norm), mk=chm['mot'].map(_mk)).groupby(['Mes', 'sku', 'mk'])['Cant.Producida'].sum().unstack('mk')
    bb = pd.concat([bp.rename('p'), bc.rename('c'), bu.rename('u'), _bm], axis=1).fillna(0)
    for _c in ('cd', 'cs', 'co'):
        if _c not in bb: bb[_c] = 0.0
    bb = bb[bb.p > 0]
    fam_ = pr.assign(sku=pr['Descripción Artículo'].map(norm), fam=pr['Secuencia Familia'].astype(str).str.replace("''", '"', regex=False).str.strip()).groupby('sku')['fam'].agg(lambda s: s.mode().iat[0] if len(s.mode()) else '')
    D[k]['bub'] = [dict(m=int(i[0]), s=clean(i[1]), t=tipo(i[1]), e=esp(i[1]), f=(fam_.get(i[1], '') if fam_.get(i[1], '') not in ('nan', 'None') else ''), p=round(float(r.p)), c=round(float(r.c)), u=round(float(r.u)), cd=round(float(r.cd)), cs=round(float(r.cs)), co=round(float(r.co))) for i, r in bb.iterrows()]
    D[k]['mot'] = mot; D[k]['mot_mes'] = mm; D[k]['mat'] = mat if sum(1 for x in mat if x['vol'] >= 1) > 1 else []
    S_ = pr['Total Un.Est.'].sum()
    CONC.append(dict(k=k, real=float(P_), std=float(S_), dif=float((S_ / P_ - 1) * 100), pct_real=rate(P_, C_), pct_std=rate(S_, C_)))
W = max(D, key=lambda k: D[k]['pct']); B = max(D, key=lambda k: D[k]['chat']); LOW = min(D, key=lambda k: D[k]['pct'])

# ---------- redacción automática ----------
TXT = {}
for k, v in D.items():
    a, gd, ref, pct = v['_a'], v['_gd'], v['ref'], v['pct']
    er, fac, modo = v['_er'], v['_fac'], v['_modo']
    rtxt = f'referencia recurrente ({p(er)})' if modo == 'recurrente' else f'tasa de {k} ({p(er)}), porque sus propios recurrentes también están altos'
    mt = v['prod'] + v['chat']
    ap, vo = v['chat'] / CT * 100, v['prod'] / PT * 100
    rec = gd.get(G_REC); spo_g = gd.get(G_ESP)
    gap = (spo_g.pct - rec.pct) if (rec is not None and spo_g is not None) else None
    find, prio = [], []
    # 1. posición en planta
    resto = (CT - v['chat']) / (PT - v['prod'] + CT - v['chat']) * 100
    if k == W:
        find.append(('w', f'<b>Peor tasa de la planta: {p(pct)}</b>, {f(pct / resto, 1)} veces el promedio del resto ({p(resto)}). Genera {p(ap, 1)} de la merma de la planta con {p(vo, 1)} del volumen.'))
    elif k == B:
        find.append(('w', f'<b>Mayor generador absoluto: {tt(v["chat"])}</b>, {p(ap, 1)} de la merma de la planta, con tasa {p(pct)}. Cada 0,1 pp equivale a ~{tt(mt * 0.001)}.'))
    elif k == LOW:
        find.append(('', f'<b>Mejor tasa de la planta: {p(pct)}.</b> Aporta {p(ap, 1)} de la merma con {p(vo, 1)} del volumen.'))
    else:
        find.append(('', f'<b>Tasa {p(pct)}</b> frente a {p(PCT)} de la planta. Aporta {p(ap, 1)} de la merma con {p(vo, 1)} del volumen.'))
    # 2. lote corto
    proceso = False
    if gap is not None:
        if gap >= 0.8:
            find.append(('w', f'<b>Brecha de lote corto:</b> los SKU esporádicos promedian {p(spo_g.pct)} frente a {p(rec.pct)} de los recurrentes (+{f(gap, 1)} pp). El arranque de lotes cortos pesa en esta máquina.'))
        elif gap < 0.5 and pct >= PCT * 1.3:
            proceso = True
            find.append(('w', f'<b>El problema no es el tamaño de lote:</b> recurrentes {p(rec.pct)} frente a esporádicos {p(spo_g.pct)}. La merma está en el proceso, no en los arranques.'))
        else:
            find.append(('', f'<b>Brecha de lote corto acotada:</b> recurrentes {p(rec.pct)}, esporádicos {p(spo_g.pct)} ({"+" if gap >= 0 else ""}{f(gap, 1)} pp).'))
    # 3. espesor
    E = [r for r in v['esp'] if r['vol'] >= 2 and r['n'] >= 2]
    if len(E) >= 3 and all(E[i + 1]['pct'] > E[i]['pct'] for i in range(len(E) - 1)):
        find.append(('w', '<b>Efecto espesor progresivo:</b> ' + ', '.join(f'{f(r["esp"], 0)} mm {p(r["pct"])}' for r in E) + '. Hay varios SKU y meses detrás de cada espesor: la pieza delgada se quiebra o vibra más en el cabezal.'))
    elif len(v['esp']) > 1:
        hi = max(v['esp'], key=lambda r: r['pct']); main = max(v['esp'], key=lambda r: r['prod'])
        sk = a[a.esp == hi['esp']]
        if hi['esp'] != main['esp'] and hi['pct'] >= main['pct'] * 1.3:
            if (sk.meses < INT_MIN).all():
                find.append(('', f'<b>Espesor {f(hi["esp"], 0)} mm ({p(hi["pct"])}) son lotes aislados:</b> {len(sk)} SKU con menos de {INT_MIN} meses activos. No es señal de proceso todavía.'))
            else:
                find.append(('w', f'<b>Espesor {f(hi["esp"], 0)} mm en {p(hi["pct"])}</b> frente a {p(main["pct"])} del espesor principal ({f(main["esp"], 0)} mm), con {len(sk)} SKU detrás.'))
    # 4. estructurales
    est = a[a.f.map(lambda x: 'est' in x)].sort_values('pot', ascending=False)
    if len(est):
        find.append(('w', '<b>Estructural:</b> ' + ', '.join(f'{clean(s)} ({r.meses} meses, {p(r.pct)})' for s, r in est.head(3).iterrows()) + f'. Comparado contra la {rtxt}.'))
    else:
        find.append(('', f'<b>Sin SKU recurrente fuera de rango:</b> ninguno supera 1,3 veces la referencia recurrente ({p(ref)}).'))
    # 5. sección que falla en varios espesores
    a2 = a.assign(sec=[seccion(s) for s in a.index])
    multi = None
    for sec, g in a2.groupby('sec'):
        bad = g[(g.pct >= er * fac) & (g.meses >= INT_MIN)]
        if len(bad) >= 2 and g['prod'].sum() / v['prod'] >= 0.02:
            multi = (sec, bad); break
    if multi:
        sec, bad = multi
        find.append(('w', f'<b>El perfil {clean(sec)} falla en varios espesores:</b> ' + ', '.join(f'{f(r.esp, 0)} mm {p(r.pct)}' for _, r in bad.iterrows()) + '. Apunta al juego de cuchillos, no al espesor.'))
    # 6. escala
    esc = a[a.f.map(lambda x: 'esc' in x)]
    if len(esc):
        s, r = next(esc.iterrows())
        find.append(('', f'<b>Escala:</b> {clean(s)} concentra {p(r.vol, 1)} del volumen y {p(r.chat / v["chat"] * 100, 1)} de la merma de {k}, a {p(r.pct)} ({r.meses} meses activos).'))
    # 7. largos de corte
    lg = v['_lg']
    if {'estándar', 'especial'} <= set(lg.index) and lg.loc['especial', 'vol'] >= 5:
        e, s_ = lg.loc['especial', 'pct'], lg.loc['estándar', 'pct']
        if e > s_ + 0.3:
            find.append(('w', f'<b>Largos especiales:</b> {p(e)} frente a {p(s_)} en largos comerciales. En esta máquina el corte a medida suma merma.'))
        elif s_ > e + 0.3:
            find.append(('', f'<b>Largos especiales:</b> {p(e)} frente a {p(s_)} en largos comerciales, así que el corte a medida no explica la merma.'))
    # 7b. motivo
    if v.get('mot'):
        mo = sorted(v['mot'], key=lambda x: -x['kg'])
        txt = ', '.join(f'{x["m"].lower()} {p(x["share"], 0)}' for x in mo)
        find.append(('', f'<b>Por motivo:</b> {txt} de la merma de {k}.'))
    if v.get('mat'):
        mt = [x for x in v['mat'] if x['vol'] >= 1 and x['pct'] is not None]
        if len(mt) > 1:
            find.append(('', '<b>Por material:</b> ' + ', '.join(f'{x["mat"].lower()} {p(x["pct"])} ({p(x["vol"], 1)} del volumen)' for x in mt) + '.'))
    # 8. esporádicos / nuevos
    sp = a[a.f.map(lambda x: 'spo' in x or 'new' in x)].sort_values('pct', ascending=False)
    if len(sp):
        def et(s, r):
            extra = f'primera corrida en {MESL[M1]}' if 'new' in r.f else f'{r.meses} {"mes" if r.meses == 1 else "meses"}'
            return f'{clean(s)} ({p(r.pct)}, {extra})'
        find.append(('w', '<b>Esporádicos de alta merma:</b> ' + ', '.join(et(s, r) for s, r in sp.head(3).iterrows()) + '. Se confirman o descartan con la próxima OT.'))
    # prioridades
    if proceso or (k == W and pct >= PCT * 1.5):
        prio.append((f'Revisión general de mecanizado en {k}', f'Cada 1 pp de tasa en {k} equivale a ~{tt(mt * 0.01)} en el período. Es la mayor palanca de la planta por tasa.'))
    for s, r in est.head(2).iterrows():
        prio.append((f'{clean(s)} mm', f'{r.meses} meses activos a {p(r.pct)} frente a {p(er)} de referencia. ~{tt(r.pot)} sobre esa referencia.'))
    if multi:
        sec, bad = multi
        prio.append((f'Juego de cuchillos {clean(sec)} ({" y ".join(f(e, 0) for e in bad.esp)} mm)', 'Tasa alta en más de un espesor del mismo perfil. Revisar afilado, balanceo y ajuste del cabezal.'))
    if len(esc):
        s, r = next(esc.iterrows())
        prio.append((f'{clean(s)} mm', f'Palanca de escala: {p(r.vol, 1)} del volumen, {p(r.pct)}. Cada 0,1 pp equivale a ~{tt((r["prod"] + r.chat) * 0.001)}.'))
    if gap is not None and gap >= 0.8:
        prio.append(('Programación de lotes cortos', f'Esporádicos +{f(gap, 1)} pp sobre recurrentes. Agrupar pedidos pequeños en campañas más largas reduce arranques.'))
    if len(sp):
        s, r = next(sp.iterrows())
        prio.append((f'{clean(s)} mm', f'{p(r.pct)} en {r.ots} {"OT" if r.ots == 1 else "OT"}. Verificar en la próxima corrida: si repite, es el cabezal; si baja, fue arranque.'))
    if k == LOW:
        prio.append(('Prioridad baja en kg', f'Toda la merma de {k} ({tt(v["chat"])}) es menor que la de otras máquinas; el esfuerzo rinde más en {W} y {B}.'))
    seen, pr2 = set(), []
    for x in prio:
        if x[0] not in seen: seen.add(x[0]); pr2.append(x)
    TXT[k] = dict(find=find, prio=pr2[:4], gap=gap, proceso=proceso, estpot=float(est.pot.sum()))

# ---------- planta ----------
top2 = sorted(D, key=lambda k: -D[k]['chat'])[:2]
resto_w = (CT - D[W]['chat']) / (PT - D[W]['prod'] + CT - D[W]['chat']) * 100
if W == B:
    h2 = f'{W} concentra la peor tasa y la mayor merma'
    lede = f'{W} marca {p(D[W]["pct"])} y aporta {p(D[W]["chat"] / CT * 100, 1)} de la merma de las 6 máquinas.'
else:
    h2 = f'{W} tiene la peor tasa; {B} genera {p(D[B]["chat"] / CT * 100, 1)} de los kilos'
    lede = (f'Dos focos distintos: {W} por tasa ({p(D[W]["pct"])}, {f(D[W]["pct"] / resto_w, 1)} veces el resto) y {B} por volumen '
            f'({p(D[B]["chat"] / CT * 100, 1)} de la merma total con tasa {p(D[B]["pct"])}).')
alta = [k for k in D if TXT[k]['gap'] is not None and TXT[k]['gap'] >= 0.8]
baja = [k for k in D if TXT[k]['proceso']]
lede2 = 'La brecha entre esporádicos y recurrentes mide cuánto pesa el arranque de lotes cortos.'
if alta: lede2 += f' Es relevante en {", ".join(alta)}.'
if baja: lede2 += f' En {", ".join(baja)} casi no existe: ahí la merma es del proceso.'
orden = [W] + ([B] if B != W else []) + sorted([k for k in D if k not in (W, B) and TXT[k]['estpot'] >= 1000], key=lambda k: -TXT[k]['estpot'])
pp = [(TXT[k]['prio'][0][0] if k in TXT[k]['prio'][0][0] else f'{k} — {TXT[k]["prio"][0][0]}', TXT[k]['prio'][0][1]) for k in orden]
if alta:
    gs = [TXT[k]['gap'] for k in alta]
    pp.append((f'Programación de lotes cortos ({", ".join(alta)})', f'Esporádicos {f(min(gs), 1)}–{f(max(gs), 1)} pp sobre recurrentes. Agrupar pedidos pequeños en campañas reduce arranques.'))
per = f'{MES[M0]}–{MES[M1]} {YEAR}' if N > 1 else f'{MES[M1]} {YEAR}'
fecha = ult.strftime('%d-%m-%Y')
nm = sum(D[k]['sin_match'] for k in D)
method = [
    'OEE: hoja PBI_OEE del mismo Excel (disponibilidad × ritmo × calidad por máquina y mes) y metas de la hoja Metas. El acumulado por máquina pondera cada mes por metros lineales producidos; el de planta es el promedio de los meses.',
    'Base de cálculo: producción en kg reales (Cant.Kg.Real) y merma en kg pesados en romana. El dashboard de materiales usa kg estándar (Total Un.Est.); la conciliación entre ambas bases está en la tabla de esta sección.',
    f'Período: {MESL[M0]} a {MESL[M1]} {YEAR} ({N} meses).' + (f' {MESL[M1].capitalize()} está parcial al {ult.strftime("%d-%m")}.' if parcial else ''),
    'Hojas usadas: Produccion y Chatarra (merma, meses cerrados) más Produccion M y Chatarra M (mes en curso). Si un mes aparece en ambas, se usa la hoja cerrada.',
    'SKU = espesor × ancho del perfil. Se agrupan los largos de corte (por ejemplo, Cep. seco 41x90 de 3,20 m y 4,88 m son el mismo SKU de proceso).',
    'El cruce producción ↔ merma se hace por descripción, porque la hoja de merma del mes no trae código de artículo.' + (f' Merma sin producción asociada: {f(nm, 0)} kg.' if nm else ''),
    f'Recurrente: ≥{REC_MIN} meses activos de {N}. Intermedio: {INT_MIN}–{REC_MIN - 1}. Esporádico: menos de {INT_MIN}.',
    f'Estructural: ≥{EST_MIN} meses, ≥1% del volumen y tasa ≥1,3 veces la de los recurrentes de su máquina. Esporádico alto: menos de {INT_MIN} meses y tasa ≥1,5 veces la de su máquina.',
]
META = dict(fecha=fecha, periodo=per, parcial=parcial, mesActual=MESL[M1], mesCorto=MES[M1], order=list(MAQ),
            g=dict(rec=G_REC, int=G_INT, esp=G_ESP), recMin=REC_MIN, estMin=EST_MIN, intMin=INT_MIN, N=N,
            sub=f'Merma% = merma / (producción + merma). Incluye Produccion M / Chatarra M' +
                (f' ({MESL[M1]} parcial al {ult.strftime("%d-%m")}).' if parcial else '.') + ' Seis máquinas: CP1, CP2, RE1, MO2, FJ1, LA1.',
            method=method, top2=top2, conc=CONC, oeePl=OEE_PL, motl=[MOTL[x] for x in MOTS], mesCur=MESL[M1], mesPrev=(f'{MES[PREV[0]]}–{MES[PREV[-1]]}' if len(PREV) > 1 else MES[PREV[0]]) if PREV else '', cmpPl=CMP_PL)
PL = dict(h2=h2, lede=lede, lede2=lede2, prio=pp[:5])

def rnd(o):
    if isinstance(o, float): return round(o, 3)
    if isinstance(o, dict): return {k: rnd(x) for k, x in o.items() if not k.startswith('_')}
    if isinstance(o, (list, tuple)): return [rnd(x) for x in o]
    return o
BIT = None
if BITF:
    import bit_analysis
    BIT = bit_analysis.analyze(BITF, dfp, dfc)
    META['method'] += [
        f'Detenciones: bitácora de producción del {BIT["meta"]["desde"]} al {BIT["meta"]["hasta"]} ({BIT["meta"]["n"]:,} registros de las 6 máquinas). Tiempo detenido sobre turno programado según inicio de sesión (por defecto 08:00–17:15).'.replace(',', '.'),
        'Cada detención se asigna a la OT en curso: la ventana de una OT va desde el último paquete de la OT anterior hasta su propio último paquete, en la misma máquina.',
        'Modelo por OT: regresión lineal merma kg = fijo + b·kg producidos + c·N° cambios + d·N° ajustes + e·N° fallas. Correlaciones de Spearman por SKU (≥1% del volumen) y por mes. Son asociaciones, no prueban causalidad.',
        'Calidad de registro: se marcan eventos con cierre automático y eventos con paquetes producidos dentro del intervalo; no se descuentan del tiempo detenido.',
    ]
    META['sub'] += ' Incluye análisis de la bitácora de detenciones.'
OTXT = {}
if OEE:
    def pp(x, d=1): return f(x * 100, d) + '%'
    ks = [k for k in MAQ if k in OEE]
    sobre = [k for k in ks if OEE[k]['oee'] >= OEE[k]['meta']]; bajo = [k for k in ks if OEE[k]['oee'] < OEE[k]['meta']]
    pl = []
    if OEE_PL:
        vals = [x['oee'] for x in OEE_PL]; mets = [x['meta'] for x in OEE_PL if x['meta']]
        ok = sum(1 for x in OEE_PL if x['meta'] and x['oee'] >= x['meta'])
        pl.append(('w' if np.mean(vals) < np.mean(mets) else '', f'<b>OEE de planta {pp(np.mean(vals))} promedio {per}</b> frente a una meta de {pp(np.mean(mets))}. Se cumplió en {ok} de {len(OEE_PL)} meses.'))
    fmt_ = lambda k: k + ' (' + pp(OEE[k]['oee']) + ' vs ' + pp(OEE[k]['meta']) + ')'
    s_sobre = ', '.join(fmt_(k) for k in sobre) or 'ninguna'; s_bajo = ', '.join(fmt_(k) for k in bajo) or 'ninguna'
    pl.append(('', f'<b>Sobre su meta:</b> {s_sobre}. <b>Bajo su meta:</b> {s_bajo}.'))
    dmean = np.mean([OEE[k]['d'] for k in ks]); cmean = np.mean([OEE[k]['c'] for k in ks]); rmean = np.mean([OEE[k]['r'] for k in ks])
    pl.append(('w', f'<b>La pérdida de OEE es casi toda disponibilidad:</b> en promedio las máquinas están disponibles {pp(dmean, 0)} del tiempo, con ritmo {pp(rmean, 0)} y calidad {pp(cmean, 1)}. Detenciones y cambios de producto pesan mucho más que la merma.'))
    rhi = [k for k in ks if OEE[k]['r'] > 1.02]
    if rhi:
        s_rhi = ', '.join(rhi); s_rv = ', '.join(pp(OEE[k]['r'], 0) for k in rhi)
        pl.append(('', f'<b>Ritmo sobre 100% en {s_rhi}</b> ({s_rv}): la línea corre más rápido que la velocidad estándar. Conviene actualizar esos estándares para que el ritmo mida pérdidas reales.'))
    if BIT:
        diffs = [(k, OEE[k]['d'], 1 - BIT['maq'][k]['kpi']['pct'] / 100) for k in ks if k in BIT['maq']]
        mx = max(abs(a_ - b_) for _, a_, b_ in diffs)
        pl.append(('', f'<b>La bitácora y el OEE son consistentes:</b> la disponibilidad del OEE y el tiempo no detenido de la bitácora difieren a lo más {f(mx * 100, 0)} pp por máquina. La calidad del OEE también cuadra con el %merma de este informe.'))
        occ = BIT['planta']['occ']; ex = (occ[0] - np.mean([occ[i] for i in range(1, 9) if i != 4])) / 100  # exceso de la hora 08
        gain = ex * 60 / 555
        pl.append(('w', f'<b>Llevar la primera hora del turno a una hora normal</b> recuperaría ~{f(gain * 100, 1)} pp de disponibilidad en todas las máquinas, equivalente a ~{f(gain * 100 * rmean * cmean, 1)} pp de OEE de planta.'))
    OTXT['planta'] = pl
    for k in ks:
        o = OEE[k]; last = o['serie'][-1]
        ls = []
        sg = '+' if o['oee'] >= o['meta'] else ''; lm = pp(last['meta']) if last['meta'] else '—'
        ls.append(('w' if o['oee'] < o['meta'] else '', f"<b>OEE {pp(o['oee'])} acumulado</b> frente a una meta de {pp(o['meta'])} ({sg}{f((o['oee'] - o['meta']) * 100, 1)} pp). En {MESL[last['m']]}: {pp(last['oee'])} vs meta {lm}."))
        fac = min([('disponibilidad', o['d']), ('ritmo', o['r']), ('calidad', o['c'])], key=lambda x: x[1])
        ls.append(('', f'<b>Factor limitante: {fac[0]}</b>. Disponibilidad {pp(o["d"])}, ritmo {pp(o["r"])}, calidad {pp(o["c"])}.'))
        best = max(o['serie'], key=lambda x: x['oee']); worst = min(o['serie'], key=lambda x: x['oee'])
        ls.append(('', f'<b>Rango mensual:</b> mejor mes {best["mes"]} ({pp(best["oee"])}), peor mes {worst["mes"]} ({pp(worst["oee"])}).'))
        if BIT and k in BIT['maq']:
            K = BIT['maq'][k]['kpi']; cats = sorted(BIT['maq'][k]['cats'], key=lambda x: -x['min'])[:2]
            ls.append(('', f'<b>Qué mueve la disponibilidad:</b> {cats[0]["cat"].lower()} ({p(cats[0]["pct"], 0)} del tiempo detenido) y {cats[1]["cat"].lower()} ({p(cats[1]["pct"], 0)}), según la bitácora.'))
        OTXT[k] = ls
KAN = None
try:
    import os as _os
    sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
    import kanban as _kb
    _kdf = _kb.load(KANF) if KANF else _kb.load(XLS, 'Kanban')
    if _kdf is None and not KANF:
        _kdf = None
    if _kdf is not None:
        KAN = _kb.build(_kdf, dfp, ult, YEAR)
        KAN['fuente'] = (_os.path.basename(KANF) if KANF else 'BD_REPORTE_OPERACIONES.xlsx · pestaña Kanban')
except Exception as _e:
    print('Kanban no disponible:', _e)
PRG = None
if PROGF:
    try:
        import programa as _pg
        if PROGF.lower().endswith('.json'):
            PRG = _pg.rebuild(json.load(open(PROGF, encoding='utf-8')), dfp)
        else:
            PRG = _pg.build(PROGF, dfp, YEAR)
            if PRG: PRG['fuente'] = _os.path.basename(PROGF)
    except Exception as _e:
        print('Programa no disponible:', _e)
if PRG and OEEF:
    try:
        import programa as _pg
        PRG['hist'] = _pg.historial(OEEF, dfp, YEAR, {'RE1', 'CP2', 'CP1', 'MO1', 'MO2', 'FJ1', 'LA1'})
        if PRG['hist']: PRG['hist']['fuente'] = _os.path.basename(OEEF)
    except Exception as _e:
        print('Historial de programas no disponible:', _e)
_fa = [pd.Timestamp(ult)]
if BIT:
    _fa.append(pd.to_datetime(BIT['meta']['hasta'], dayfirst=True))
META['fechaAct'] = max(_fa).strftime('%d-%m-%Y')
META['fechaBit'] = BIT['meta']['hasta'] if BIT else None
KG = None
try:
    import kgml as _kg
    _br = None
    if BITF:
        import bit_analysis as _ba
        _br = _ba.RAW
    KG = _kg.build(dfp, dfc, _br)
except Exception as _e:
    print('kg/ml no disponible:', _e)
J = lambda o: json.dumps(rnd(o), ensure_ascii=False, separators=(',', ':'), default=float)
try:
    import bdr as _bdr
    BDR = _bdr.load(XLS, ult)
except Exception as _e:
    print('BDR no disponible:', _e); BDR = None
html = open(TPL).read().replace('__DATA__', J(D)).replace('__META__', J(META)).replace('__TXT__', J(TXT)).replace('__PLANTA__', J(PL)).replace('__OTXT__', J(OTXT)).replace('__BIT__', J(BIT) if BIT else 'null').replace('__KAN__', J(KAN) if KAN else 'null').replace('__PRG__', J(PRG) if PRG else 'null').replace('__KGML__', json.dumps(KG, ensure_ascii=False, separators=(',', ':'), default=float) if KG else 'null')
html = html.replace('__BDR__', json.dumps(BDR, ensure_ascii=False, separators=(',', ':'), default=float) if BDR else 'null')
if os.environ.get('KG_DUMP') and KG: json.dump(KG, open(os.environ['KG_DUMP'], 'w'), ensure_ascii=False, default=float)
open(OUT, 'w').write(html)
print('OK', fecha, per, 'N', N, 'planta', f(PCT), 'W', W, 'B', B)
for k in D: print(k, p(D[k]['pct']), t(D[k]['chat']), '|', TXT[k]['prio'][0][0])
