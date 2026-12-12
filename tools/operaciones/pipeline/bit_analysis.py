"""Análisis de bitácora de detenciones (planta maderera demo), cruzado con producción y merma.
analyze(bit_files, dfp, dfc) -> dict serializable (BIT) con resultados y textos.
dfp: producción ya filtrada (año, con descripción). dfc: merma ya filtrada.
"""
import re, math
import numpy as np, pandas as pd
from collections import namedtuple


# ---- estadística sin scipy (mismo resultado que scipy.stats; permite correr en el navegador sin 47 MB extra) ----
def _betacf(a, b, x, it=300, eps=3e-16):
    qab, qap, qam = a + b, a + 1.0, a - 1.0
    c, d = 1.0, 1.0 - qab * x / qap
    d = 1.0 / (d if abs(d) > 1e-300 else 1e-300); h = d
    for m in range(1, it + 1):
        m2 = 2 * m
        aa = m * (b - m) * x / ((qam + m2) * (a + m2))
        d = 1.0 + aa * d; d = 1e-300 if abs(d) < 1e-300 else d
        c = 1.0 + aa / c; c = 1e-300 if abs(c) < 1e-300 else c
        d = 1.0 / d; h *= d * c
        aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2))
        d = 1.0 + aa * d; d = 1e-300 if abs(d) < 1e-300 else d
        c = 1.0 + aa / c; c = 1e-300 if abs(c) < 1e-300 else c
        d = 1.0 / d; de = d * c; h *= de
        if abs(de - 1.0) < eps: break
    return h


def _betainc(a, b, x):
    if x <= 0: return 0.0
    if x >= 1: return 1.0
    lbt = math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b) + a * math.log(x) + b * math.log(1 - x)
    if x < (a + 1) / (a + b + 2): return math.exp(lbt) * _betacf(a, b, x) / a
    return 1.0 - math.exp(lbt) * _betacf(b, a, 1 - x) / b


def _t_sf(t, df):
    if t != t or df <= 0: return float('nan')
    p = 0.5 * _betainc(df / 2.0, 0.5, df / (df + t * t))
    return p if t >= 0 else 1.0 - p


_SR = namedtuple('SignificanceResult', ['statistic', 'pvalue'])


def weib(x):
    """MLE Weibull 2 parámetros (loc=0) por bisección sobre la ecuación de perfil de beta."""
    x = np.asarray(x, float); lx = np.log(x); ml = lx.mean()
    f = lambda b: (np.sum(x ** b * lx) / np.sum(x ** b)) - 1 / b - ml
    lo, hi = 0.05, 20.0
    for _ in range(80):
        md = (lo + hi) / 2
        if f(md) > 0: hi = md
        else: lo = md
    b = (lo + hi) / 2
    return b, float(np.mean(x ** b) ** (1 / b))


class stats:
    class t:
        @staticmethod
        def sf(x, df):
            return np.vectorize(lambda v: _t_sf(float(v), float(df)))(np.asarray(x, dtype=float))

    @staticmethod
    def spearmanr(a, b):
        a = pd.Series(np.asarray(a, dtype=float)).rank().to_numpy(); b = pd.Series(np.asarray(b, dtype=float)).rank().to_numpy()
        n = len(a)
        if n < 2 or np.isnan(a).any() or np.isnan(b).any() or a.std() == 0 or b.std() == 0: return _SR(float('nan'), float('nan'))
        r = float(np.corrcoef(a, b)[0, 1]); r = max(-1.0, min(1.0, r))
        if abs(r) >= 1.0: return _SR(r, 0.0)
        t = r * math.sqrt((n - 2) / ((1.0 - r) * (1.0 + r)))
        return _SR(r, 2 * _t_sf(abs(t), n - 2))

M6 = {'RE1': 'Reaserradora 1', 'CP2': 'Cepilladora 2', 'CP1': 'Cepilladora 1',
      'MO2': 'Moldurera 2', 'FJ1': 'Finger-joint 1', 'LA1': 'Laminadora MLC'}
RAW = None
ALIAS = {'CEP1': 'CP1', 'CEP2': 'CP2', 'REA1': 'RE1'}
CATS = ['Cambio de producto', 'Alimentación de bruto', 'Embalaje y logística', 'Ajustes de proceso',
        'Fallas de equipo', 'Personal y gestión', 'Colación']
HORAS = list(range(8, 18))
MESL = ['', 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie']
SETUP = ['Cambio familia', 'Cambio espesor', 'Cambio de perfil', 'Montaje de cuchillos']


def cat(motivo, clase):
    m = str(motivo).lower(); c = str(clase).lower()
    if any(k in m for k in ['cambio familia', 'cambio espesor', 'cambio de perfil', 'montaje de cuchillos', 'atraso montaje', 'cambio sierra']): return 'Cambio de producto'
    if any(k in m for k in ['paquete', 'bruto', 'humedad', 'alimentacion de mesa', 'relleno de mesa']): return 'Alimentación de bruto'
    if any(k in m for k in ['enzunchado', 'grúa', 'grua', 'evacuacion', 'evacuación', 'espacio', 'cancha']): return 'Embalaje y logística'
    if any(k in m for k in ['ajuste', 'atasco', 'control dimensional', 'calidad']): return 'Ajustes de proceso'
    if any(k in m for k in ['falla', 'energía', 'energia']) or c in ('mecanica', 'electrica', 'energía'): return 'Fallas de equipo'
    if 'colacion' in m or 'colación' in m: return 'Colación'
    return 'Personal y gestión'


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
def f(x, d=1): return f'{x:,.{d}f}'.replace(',', '§').replace('.', ',').replace('§', '.')
def p(x, d=1): return f(x, d) + '%'


def ols(y, cols, names):
    X = np.column_stack([np.ones(len(y))] + cols)
    b = np.linalg.lstsq(X, y, rcond=None)[0]
    e = y - X @ b; n, k = X.shape
    s2 = e @ e / (n - k); se = np.sqrt(np.diag(s2 * np.linalg.pinv(X.T @ X)))
    t = b / np.where(se == 0, np.nan, se); pv = 2 * stats.t.sf(np.abs(t), n - k)
    r2 = 1 - (e @ e) / ((y - y.mean()) @ (y - y.mean()))
    return {nm: dict(coef=float(b[i]), p=float(pv[i])) for i, nm in enumerate(['const'] + names)}, float(r2), int(n)


def analyze(bit_files, dfp, dfc):
    hojas = []
    for fn in bit_files:  # todas las pestañas con formato bitácora (acumulado + 'Bitacora M')
        for nm, dfh in pd.read_excel(fn, sheet_name=None).items():
            if {'id', 'Nombre Tipo registro', 'Máquina'} <= set(dfh.columns):
                hojas.append(dfh)
    b = pd.concat(hojas, ignore_index=True).drop_duplicates('id')
    global RAW; RAW = b  # reutilizado por kgml.py (evita leer la bitácora dos veces)
    b['maq'] = b['Máquina'].replace(ALIAS)
    r = b[(b['Nombre Tipo registro'] == 'Registro de bitácora') & b.maq.isin(M6)].copy()
    r = r[r['Minutos'].notna()]
    r['fi'] = pd.to_datetime(r['Fecha inicio']); r['ff'] = pd.to_datetime(r['Fecha fin'])
    r['cat'] = [cat(a, c) for a, c in zip(r['Nombre motivo'], r['Nombre clase'])]
    r['auto'] = r['Observación'].astype(str).str.contains('Cerrado Auto', case=False)
    r['hora'] = r.fi.dt.hour; r['dow'] = r.fi.dt.dayofweek; r['d'] = r.fi.dt.normalize(); r['mes'] = r.fi.dt.month
    desde, hasta = r.fi.min(), r.fi.max()

    # turno programado por máquina-día (sesiones); fallback 555 min (08:00–17:15)
    s = b[(b['Nombre Tipo registro'] == 'Inicio de sesión') & b.maq.isin(M6)].copy()
    s['d'] = pd.to_datetime(s['Fecha inicio turno']).dt.normalize()
    s['dur'] = (pd.to_datetime(s['Fecha fin turno']) - pd.to_datetime(s['Fecha inicio turno'])).dt.total_seconds() / 60
    s['durc'] = s.dur.where(s.dur.between(300, 660), 555)
    sch = s.groupby(['maq', 'd'])['durc'].max()
    idx = sch.index.union(r.groupby(['maq', 'd']).size().index)
    sch = sch.reindex(idx).fillna(555)

    # producción con timestamp por paquete
    inv = {v: k for k, v in M6.items()}
    pr = dfp[dfp['Nombre Máquina'].isin(M6.values())].copy(); pr['maq'] = pr['Nombre Máquina'].map(inv)
    pr['ts'] = pd.to_datetime(pd.to_datetime(pr['Fecha']).dt.strftime('%Y-%m-%d') + ' ' + pr['Hora'].astype(str), errors='coerce')
    pr = pr[pr.ts.notna()]
    pr['ot'] = pd.to_numeric(pr['OT'], errors='coerce')
    ch = dfc.copy(); ch['ot'] = pd.to_numeric(ch['EC/OT'], errors='coerce')
    chot = ch.groupby('ot')['Cant.Producida'].sum()

    # calidad: paquetes registrados dentro de una detención
    r['conf'] = False
    for m in M6:
        ts = np.sort(pr.loc[pr.maq == m, 'ts'].values); rr = r[r.maq == m]
        if not len(ts) or not len(rr): continue
        lo = np.searchsorted(ts, rr.fi.values + np.timedelta64(2, 'm')); hi = np.searchsorted(ts, rr.ff.values - np.timedelta64(2, 'm'), side='right')
        r.loc[rr.index, 'conf'] = (hi - lo) > 0

    # OT: ventana = desde fin de OT previa hasta último paquete propio
    O = pr.groupby(['maq', 'ot']).agg(sku=('Descripción Artículo', 'first'), kg=('Cant.Kg.Real', 'sum'), t0=('ts', 'min'), t1=('ts', 'max')).reset_index()
    O['chat'] = O.ot.map(chot).fillna(0); O['pct'] = O.chat / (O.kg + O.chat) * 100
    r['ot'] = np.nan
    for m in M6:
        oo = O[O.maq == m].sort_values('t1'); rr = r[r.maq == m]
        if not len(oo): continue
        i = np.searchsorted(oo.t1.values, rr.fi.values); ok = i < len(oo)
        r.loc[rr.index[ok], 'ot'] = oo.ot.values[i[ok]]
    r['is_setup'] = r['Nombre motivo'].isin(SETUP); r['is_aj'] = r.cat == 'Ajustes de proceso'; r['is_fa'] = r.cat == 'Fallas de equipo'
    r['is_fl'] = r['Nombre motivo'].astype(str).str.contains('Cambio de paquete|Espera de bruto|Relleno de mesa', case=False, regex=True)
    r['m_setup'] = r.Minutos * r.is_setup; r['m_aj'] = r.Minutos * r.is_aj
    A = r.groupby('ot').agg(n_setup=('is_setup', 'sum'), n_aj=('is_aj', 'sum'), n_fa=('is_fa', 'sum'), n_fl=('is_fl', 'sum'),
                            m_setup=('m_setup', 'sum'), m_aj=('m_aj', 'sum'), m_tot=('Minutos', 'sum'))
    O = O.merge(A, left_on='ot', right_index=True, how='left').fillna({c: 0 for c in A.columns})
    ch['mot'] = ch['Descricpión Artículo'].astype(str).str.upper()
    cm_ = ch.assign(desp=np.where(ch.mot.str.contains('DESPUNTE'), ch['Cant.Producida'], 0), cab=np.where(ch.mot.str.contains('CABEZA'), ch['Cant.Producida'], 0)).groupby('ot')[['desp', 'cab']].sum()
    O = O.merge(cm_, left_on='ot', right_index=True, how='left').fillna({'desp': 0, 'cab': 0})
    O['s'] = O.sku.map(norm); O['mes'] = O.t1.dt.month

    # ocupación por hora: minutos detenidos / minutos de turno en esa hora
    rows = []
    for e in r[['maq', 'cat', 'fi', 'ff']].itertuples(index=False):
        t = e.fi
        while t < e.ff:
            nh = t.floor('h') + pd.Timedelta(hours=1); seg = min(nh, e.ff)
            rows.append((e.maq, e.cat, t.hour, (seg - t).total_seconds() / 60)); t = seg
    H = pd.DataFrame(rows, columns=['maq', 'cat', 'h', 'min'])
    av = []
    for (m, d), dur in sch.items():
        st = pd.Timestamp(d) + pd.Timedelta(hours=8); en = st + pd.Timedelta(minutes=float(dur))
        for h in HORAS:
            a0 = pd.Timestamp(d) + pd.Timedelta(hours=h); a1 = a0 + pd.Timedelta(hours=1)
            ov = (min(a1, en) - max(a0, st)).total_seconds() / 60
            if ov > 0: av.append((m, h, ov))
    AV = pd.DataFrame(av, columns=['maq', 'h', 'min']).groupby(['maq', 'h'])['min'].sum()
    Hm = H.groupby(['maq', 'h'])['min'].sum()
    occ = (Hm.reindex(AV.index).fillna(0) / AV * 100).clip(upper=100)
    occP = (H.groupby('h')['min'].sum().reindex(HORAS).fillna(0) / AV.groupby(level=1).sum().reindex(HORAS) * 100)
    catH = H.groupby(['h', 'cat'])['min'].sum().unstack().reindex(HORAS).fillna(0).div(AV.groupby(level=1).sum().reindex(HORAS), axis=0) * 100
    starts = r.groupby(['cat', 'hora']).size().unstack().reindex(columns=HORAS).fillna(0)
    ndays = sch.groupby(level=0).size()

    # día de semana
    sd = sch.reset_index(); sd.columns = ['maq', 'd', 'min']; sd['dow'] = pd.to_datetime(sd.d).dt.dayofweek; sd['mes'] = pd.to_datetime(sd.d).dt.month
    dowP = r.groupby('dow')['Minutos'].sum().reindex(range(5)) / sd.groupby('dow')['min'].sum().reindex(range(5)) * 100

    out = dict(meta=dict(desde=desde.strftime('%d-%m-%Y'), hasta=hasta.strftime('%d-%m-%Y'), n=int(len(r)),
                         auto_min=float(r.loc[r.auto, 'Minutos'].sum() / r.Minutos.sum() * 100),
                         conf_ev=float(r.conf.mean() * 100), conf_min=float(r.loc[r.conf, 'Minutos'].sum() / r.Minutos.sum() * 100),
                         horas=HORAS, cats=CATS, dias=DIAS),
               planta=dict(), maq={})
    # ---- por máquina ----
    tot_turno = sch.sum()
    for k in M6:
        rr = r[r.maq == k]; ts = sch.loc[k].sum() if k in sch.index.get_level_values(0) else 0
        if not len(rr) or ts == 0: continue
        dias = int(ndays.get(k, 0)); mdet = rr.Minutos.sum()
        cm = rr.groupby('cat')['Minutos'].agg(['sum', 'size']).reindex(CATS).fillna(0)
        mot = rr.groupby('Nombre motivo')['Minutos'].agg(['sum', 'size', 'median']).sort_values('sum', ascending=False).head(8)
        mot_np = rr[rr.cat != 'Colación'].groupby('Nombre motivo')['Minutos'].agg(['sum', 'size', 'median']).sort_values('sum', ascending=False).head(1)
        micro = rr[rr.Minutos <= 5]
        fa = rr[rr.is_fa]
        fsub = fa.groupby(fa['Nombre submotivo'].fillna(fa['Nombre motivo']))['Minutos'].agg(['sum', 'size']).sort_values('sum', ascending=False).head(5)
        mtbf = (ts - mdet) / 60 / max(len(fa), 1)
        # mensual
        mm = rr.groupby('mes')['Minutos'].sum() / sd[sd.maq == k].groupby('mes')['min'].sum() * 100
        oo = O[O.maq == k]
        mc = oo.groupby('mes').agg(kg=('kg', 'sum'), chat=('chat', 'sum')); mc['pct'] = mc.chat / (mc.kg + mc.chat) * 100
        MM = pd.concat([mm.rename('det'), mc.pct.rename('chat')], axis=1).dropna()
        rho_m = stats.spearmanr(MM.det, MM.chat) if len(MM) >= 5 else None
        # OT
        otd = {}
        if len(oo) >= 15:
            q = pd.qcut(oo.kg.rank(method='first'), 3, labels=['Chicas', 'Medianas', 'Grandes'])
            tq = oo.groupby(q).agg(n=('kg', 'size'), kgmed=('kg', 'median'), kg=('kg', 'sum'), chat=('chat', 'sum'))
            tq['pct'] = tq.chat / (tq.kg + tq.chat) * 100
            rho = stats.spearmanr(oo.kg, oo.pct)
            coefs, r2, n = ols(oo.chat.values.astype(float), [oo[c].values.astype(float) for c in ['kg', 'n_setup', 'n_aj', 'n_fa']], ['kg', 'n_setup', 'n_aj', 'n_fa'])
            fijo = coefs['const']
            motd = {}
            for col in ['desp', 'cab']:
                if oo[col].sum() > 0:
                    cf, r2m, _ = ols(oo[col].values.astype(float), [oo[c].values.astype(float) for c in ['kg', 'n_setup', 'n_aj', 'n_fl']], ['kg', 'n_setup', 'n_aj', 'n_fl'])
                    motd[col] = dict(fijo=cf['const']['coef'], fijo_p=cf['const']['p'], aj=cf['n_aj']['coef'], aj_p=cf['n_aj']['p'], fl=cf['n_fl']['coef'], fl_p=cf['n_fl']['p'], r2=r2m)
            otd = dict(terc=[dict(q=str(i), n=int(x.n), kgmed=float(x.kgmed), pct=float(x.pct)) for i, x in tq.iterrows()],
                       rho=float(rho.statistic), rho_p=float(rho.pvalue), fijo=fijo['coef'], fijo_p=fijo['p'],
                       fijo_share=float(max(fijo['coef'], 0) * len(oo) / max(oo.chat.sum(), 1) * 100),
                       var=coefs['kg']['coef'] * 100, aj=coefs['n_aj']['coef'], aj_p=coefs['n_aj']['p'],
                       fa=coefs['n_fa']['coef'], fa_p=coefs['n_fa']['p'], r2=r2, n=n,
                       setup_min_ot=float(oo.m_setup.mean()), n_ot=int(len(oo)), mot=motd)
        # SKU
        S = oo.groupby('s').agg(kg=('kg', 'sum'), chat=('chat', 'sum'), n_ot=('ot', 'size'), m_aj=('m_aj', 'sum'), m_tot=('m_tot', 'sum'), m_setup=('m_setup', 'sum')).reset_index()
        S['pct'] = S.chat / (S.kg + S.chat) * 100; S['aj_t'] = S.m_aj / (S.kg / 1000); S['det_t'] = S.m_tot / (S.kg / 1000); S['setup_ot'] = S.m_setup / S.n_ot
        Sg = S[S.kg >= S.kg.sum() * 0.01]
        rs = stats.spearmanr(Sg.aj_t, Sg.pct) if len(Sg) >= 6 else None
        rd = stats.spearmanr(Sg.det_t, Sg.pct) if len(Sg) >= 6 else None
        sk = Sg.sort_values('pct', ascending=False).head(8)
        # ---- confiabilidad: reloj de turno (min programados acumulados) ----
        rel = {}
        try:
            sk_ = sch.loc[k].sort_index(); base_ = sk_.cumsum() - sk_
            dd_ = sk_.index.values
            def clk(t):
                d = t.normalize(); i = dd_.searchsorted(np.datetime64(d))
                if i < len(dd_) and dd_[i] == np.datetime64(d):
                    off = (t - d).total_seconds() / 60 - 480
                    return float(base_.iloc[i] + min(max(off, 0), sk_.iloc[i]))
                return float(base_.iloc[i - 1] + sk_.iloc[i - 1]) if i > 0 else 0.0
            fs_ = fa.sort_values('fi')
            ck = np.array([clk(t) for t in fs_.fi])
            tbf = np.diff(ck) / 60; tbf = tbf[tbf > 0.05]
            wb = None
            if len(tbf) >= 10:
                beta, eta = weib(tbf)
                wb = dict(beta=float(beta), eta=float(eta), r8=float(np.exp(-(8 / eta) ** beta)), r40=float(np.exp(-(40 / eta) ** beta)))
            skm = sd[sd.maq == k].groupby('mes')['min'].sum()
            mrel = []
            for mm_, g_ in rr.groupby('mes'):
                f_ = g_[g_.is_fa]; sm_ = float(skm.get(mm_, 0))
                if sm_ <= 0: continue
                mrel.append(dict(m=int(mm_), dias=int(((sd.maq == k) & (sd.mes == mm_)).sum()), n=int(len(f_)), fmin=float(f_.Minutos.sum()), det=float(g_.Minutos.sum()), sch=sm_,
                                 mtbf=float((sm_ - g_.Minutos.sum()) / 60 / len(f_)) if len(f_) else None,
                                 mttr=float(f_.Minutos.mean()) if len(f_) else None,
                                 cat={c: float(v) for c, v in g_.groupby('cat')['Minutos'].sum().items()}))
            fsub_ = fa.groupby(fa['Nombre submotivo'].fillna(fa['Nombre motivo']).astype(str))['Minutos'].agg(['sum', 'size', 'mean']).sort_values('sum', ascending=False)
            last_ = fa.fi.max(); rec_ = fa[fa.fi > last_ - pd.Timedelta(days=60)]; prv_ = fa[(fa.fi <= last_ - pd.Timedelta(days=60)) & (fa.fi > last_ - pd.Timedelta(days=120))]
            rel = dict(wb=wb, tbf=[round(float(x), 2) for x in tbf], mes=mrel,
                       sub=[dict(s=str(i), min=float(x['sum']), n=int(x['size']), mean=float(x['mean'])) for i, x in fsub_.head(12).iterrows()],
                       subrec=[[str(i), int(n_)] for i, n_ in rec_.groupby(rec_['Nombre submotivo'].fillna(rec_['Nombre motivo']).astype(str)).size().sort_values(ascending=False).head(12).items()],
                       subprv=[[str(i), int(n_)] for i, n_ in prv_.groupby(prv_['Nombre submotivo'].fillna(prv_['Nombre motivo']).astype(str)).size().items()],
                       last=str(last_.date()) if pd.notna(last_) else None)
        except Exception as ex_:
            rel = dict(err=str(ex_))
        out['maq'][k] = dict(
            kpi=dict(dias=dias, pct=float(mdet / ts * 100), min_dia=float(mdet / dias), ev_dia=float(len(rr) / dias), mtbf=float(mtbf),
                     mttr=float(fa.Minutos.median()) if len(fa) else 0, n_fa=int(len(fa)), kg_h=float(oo.kg.sum() / ((ts - mdet) / 60)),
                     auto=float(rr.loc[rr.auto, 'Minutos'].sum() / mdet * 100), conf=float(rr.conf.mean() * 100),
                     micro_dia=float(len(micro) / dias), micro_min=float(micro.Minutos.sum() / mdet * 100), micro_n=float(len(micro) / len(rr) * 100),
                     setup_min_ot=float(oo.m_setup.mean()) if len(oo) else 0),
            top_np=[dict(m=str(i), min=float(x['sum']), n=int(x['size']), med=float(x['median'])) for i, x in mot_np.iterrows()],
            cats=[dict(cat=c, min=float(x['sum']), n=int(x['size']), min_dia=float(x['sum'] / dias), pct=float(x['sum'] / mdet * 100)) for c, x in cm.iterrows()],
            motivos=[dict(m=str(i), min=float(x['sum']), n=int(x['size']), med=float(x['median']), pct=float(x['sum'] / mdet * 100)) for i, x in mot.iterrows()],
            fallas=[dict(m=str(i), min=float(x['sum']), n=int(x['size'])) for i, x in fsub.iterrows()],
            occ=[float(occ.get((k, h), 0)) for h in HORAS],
            mensual=[dict(mes=MESL[int(i)], det=float(x.det), chat=float(x.chat)) for i, x in MM.iterrows()],
            rho_m=(float(rho_m.statistic), float(rho_m.pvalue)) if rho_m else None,
            ot=otd,
            sku=[dict(s=clean(x.s), pct=float(x.pct), aj_t=float(x.aj_t), det_t=float(x.det_t), setup_ot=float(x.setup_ot), n_ot=int(x.n_ot)) for x in sk.itertuples()],
            rho_aj=(float(rs.statistic), float(rs.pvalue)) if rs else None,
            rho_det=(float(rd.statistic), float(rd.pvalue)) if rd else None, rel=rel)
    out['planta'] = dict(occ=[float(x) for x in occP], catH={c: [float(x) for x in catH.get(c, pd.Series(0, index=HORAS))] for c in CATS},
                         starts={c: [int(x) for x in starts.loc[c]] if c in starts.index else [0] * len(HORAS) for c in CATS},
                         dow=[float(x) for x in dowP], pct=float(r.Minutos.sum() / tot_turno * 100))
    out['txt'] = textos(out)
    return out


def sig(pv): return pv < 0.05


def textos(B):
    T = {}
    P = B['planta']; mq = B['maq']
    occ = P['occ']; h8 = occ[0]; mid = np.mean([occ[i] for i in range(len(HORAS)) if HORAS[i] not in (8, 12, 17)])
    st = B['planta']['starts']
    aj8 = st['Ajustes de proceso'][0]; ajm = np.mean(st['Ajustes de proceso'][1:9])
    fa8 = st['Fallas de equipo'][0]; fam = np.mean(st['Fallas de equipo'][1:9])
    worst = max(mq, key=lambda k: mq[k]['kpi']['pct']); best = min(mq, key=lambda k: mq[k]['kpi']['pct'])
    fijos = [k for k in mq if mq[k]['ot'] and mq[k]['ot']['fijo'] > 0 and sig(mq[k]['ot']['fijo_p'])]
    ajs = [k for k in mq if mq[k]['ot'] and mq[k]['ot']['aj'] > 0 and sig(mq[k]['ot']['aj_p'])]
    mens = [k for k in mq if mq[k]['rho_m'] and mq[k]['rho_m'][0] > 0 and sig(mq[k]['rho_m'][1])]
    pf = []
    pf.append(('w', f'<b>{p(P["pct"])} del turno programado se registra como detención</b> en las 6 máquinas. {worst} es la más afectada ({p(mq[worst]["kpi"]["pct"])}) y {best} la menos ({p(mq[best]["kpi"]["pct"])}).'))
    pf.append(('w', f'<b>La primera hora del turno es la peor:</b> entre 08:00 y 09:00 la línea está detenida {p(h8, 0)} del tiempo, frente a {p(mid, 0)} en horas normales. En esa hora parten {f(aj8 / ajm, 1)} veces más ajustes de proceso y {f(fa8 / fam, 1)} veces más fallas que en el promedio del resto del día.'))
    if fijos:
        pf.append(('w', '<b>Cada OT trae una cuota fija de merma:</b> ' + ', '.join(f'{k} ~{f(mq[k]["ot"]["fijo"], 0)} kg por OT' for k in fijos) + '. Es el costo de arranque que explica por qué las OT chicas tienen mayor %merma.'))
    if ajs:
        pf.append(('w', '<b>Los ajustes de proceso anticipan merma:</b> cada ajuste registrado en una OT se asocia a ' + ', '.join(f'+{f(mq[k]["ot"]["aj"], 0)} kg en {k}' for k in ajs) + '.'))
    scs = [k for k in mq if mq[k]['ot'] and mq[k]['ot'].get('mot', {}).get('cab') and mq[k]['ot']['mot']['cab']['fl'] > 0 and sig(mq[k]['ot']['mot']['cab']['fl_p'])]
    des = [k for k in mq if mq[k]['ot'] and mq[k]['ot'].get('mot', {}).get('desp') and mq[k]['ot']['mot']['desp']['aj'] > 0 and sig(mq[k]['ot']['mot']['desp']['aj_p'])]
    if scs or des:
        partes = []
        if scs: partes.append('los cambios de paquete generan cabezas de alimentación en ' + ', '.join(f'{k} (+{f(mq[k]["ot"]["mot"]["cab"]["fl"], 0)} kg por cambio)' for k in scs))
        if des: partes.append('los ajustes generan despunte en ' + ', '.join(f'{k} (+{f(mq[k]["ot"]["mot"]["desp"]["aj"], 0)} kg por ajuste)' for k in des))
        pf.append(('w', '<b>El motivo de merma confirma el mecanismo:</b> ' + '; '.join(partes) + '.'))
    if mens:
        pf.append(('', '<b>Meses con más detención tienen más merma</b> en ' + ', '.join(f'{k} (ρ={f(mq[k]["rho_m"][0], 2)})' for k in mens) + '. La inestabilidad de la línea se traduce en merma.'))
    dw = P['dow']
    if max(dw) - min(dw) < 4:
        pf.append(('', f'<b>Sin efecto de día de semana:</b> la detención se mueve entre {p(min(dw), 0)} y {p(max(dw), 0)} de lunes a viernes. El patrón es horario, no semanal.'))
    pf.append(('', f'<b>Calidad del registro:</b> {p(B["meta"]["auto_min"], 0)} de los minutos viene de eventos con cierre automático y {p(B["meta"]["conf_ev"], 0)} de los eventos tiene paquetes producidos dentro del intervalo. Los tiempos de detención están probablemente sobrestimados.'))
    T['planta'] = pf
    acc = []
    acc.append(('Arranque de turno estandarizado', f'La hora 08:00–09:00 concentra detención ({p(h8, 0)}), ajustes y fallas. Un protocolo de puesta en marcha (checklist, ART en paralelo, cuchillos afilados y medidos el turno anterior) ataca la hora más ineficiente del día en todas las máquinas.'))
    if fijos:
        acc.append(('Campañas más largas en ' + ', '.join(fijos), 'La cuota fija de merma por OT hace que cada OT adicional cueste kilos. Agrupar pedidos del mismo SKU reduce el número de arranques.'))
    lg = [k for k in mq if mq[k]['kpi']['setup_min_ot'] >= 2 * np.median([mq[x]['kpi']['setup_min_ot'] for x in mq if x != k])]
    for k in lg:
        acc.append((f'Reducción de tiempo de cambio en {k} (SMED)', f'{f(mq[k]["kpi"]["setup_min_ot"] / 60, 1)} h de cambio por OT. Separar tareas externas (preparar cabezales y cuchillos en banco con la línea andando) es la palanca de disponibilidad más grande de la planta.'))
    if ajs:
        acc.append(('Tratar cada ajuste como alerta de calidad', 'En ' + ', '.join(ajs) + ' los ajustes predicen merma en la OT. Registrar causa del ajuste y revisar el juego de cuchillos cuando se repite en el mismo SKU.'))
    acc.append(('Mejorar el registro de bitácora', f'Cerrar eventos al retomar producción. Hoy {p(B["meta"]["auto_min"], 0)} de los minutos se cierra automáticamente y {p(B["meta"]["conf_ev"], 0)} de los eventos se superpone con producción registrada.'))
    T['acc'] = acc
    for k, v in mq.items():
        K = v['kpi']; c = sorted(v['cats'], key=lambda x: -x['min'])
        fd = []
        fd.append(('w' if K['pct'] >= 50 else '', f'<b>{p(K["pct"])} del turno detenido</b> ({f(K["min_dia"], 0)} min por día, {f(K["ev_dia"], 1)} eventos por día). Principal causa: {c[0]["cat"].lower()} con {p(c[0]["pct"], 0)} de los minutos.'))
        top = v['top_np'][0]
        fd.append(('', f'<b>Motivo principal (sin colación): {top["m"]}</b>, {f(top["min"] / 60, 0)} h en {top["n"]} eventos (mediana {f(top["med"], 0)} min).'))
        o = v['ot']
        if o:
            t = o['terc']
            if sig(o['rho_p']) and o['rho'] < 0:
                fd.append(('w', f'<b>OT chicas generan más merma:</b> {p(t[0]["pct"], 2)} en OT chicas (mediana {f(t[0]["kgmed"] / 1000, 1)} ton) frente a {p(t[-1]["pct"], 2)} en OT grandes ({f(t[-1]["kgmed"] / 1000, 1)} ton).' + (f' El modelo estima ~{f(o["fijo"], 0)} kg fijos por OT, {p(o["fijo_share"], 0)} de la merma de {k}.' if sig(o['fijo_p']) and o['fijo'] > 0 else '')))
            elif o['rho'] > 0 and sig(o['rho_p']):
                fd.append(('w', f'<b>El tamaño de OT no reduce la merma:</b> OT chicas {p(t[0]["pct"], 2)}, grandes {p(t[-1]["pct"], 2)}. La merma es proporcional al kilo producido ({p(o["var"], 1)} marginal), lo que confirma un problema de proceso y no de arranque.'))
            if not (sig(o['rho_p']) and o['rho'] < 0) and o['fijo'] > 0 and sig(o['fijo_p']):
                fd.append(('', f'<b>Cuota fija por OT:</b> ~{f(o["fijo"], 0)} kg de merma por OT, {p(o["fijo_share"], 0)} de la merma de {k}.'))
            if o['aj'] > 0 and sig(o['aj_p']):
                fd.append(('w', f'<b>Cada ajuste de proceso se asocia a +{f(o["aj"], 0)} kg de merma</b> en la OT (p={f(o["aj_p"], 3)}).'))
        mo = (o or {}).get('mot', {})
        sc, de = mo.get('cab'), mo.get('desp')
        if sc and sc['fl'] > 0 and sig(sc['fl_p']):
            fd.append(('w', f'<b>Cada cambio de paquete deja +{f(sc["fl"], 0)} kg de cabezas de alimentación</b> (p={f(sc["fl_p"], 3)}). Las primeras piezas de cada paquete se despuntan como merma.'))
        if de and de['aj'] > 0 and sig(de['aj_p']):
            fd.append(('w', f'<b>Cada ajuste de proceso deja +{f(de["aj"], 0)} kg de despunte</b> (p={f(de["aj_p"], 3)}). Las piezas fuera de medida durante el ajuste se trozan como merma.'))
        if v['rho_aj'] and v['rho_aj'][0] > 0 and sig(v['rho_aj'][1]):
            q75 = np.percentile([x['aj_t'] for x in v['sku']], 60)
            s0 = max([x for x in v['sku'] if x['aj_t'] >= q75], key=lambda x: x['pct'])
            fd.append(('w', f'<b>Los SKU con más minutos de ajuste por tonelada son los de más merma</b> (ρ={f(v["rho_aj"][0], 2)}). Ejemplo: {s0["s"]}, {f(s0["aj_t"], 1)} min de ajuste por t y {p(s0["pct"], 2)} de merma.'))
        elif v['rho_det'] and v['rho_det'][0] > 0 and sig(v['rho_det'][1]):
            q75 = np.percentile([x['det_t'] for x in v['sku']], 60)
            s0 = max([x for x in v['sku'] if x['det_t'] >= q75], key=lambda x: x['pct'])
            fd.append(('w', f'<b>Los SKU con más detención por tonelada son los de más merma</b> (ρ={f(v["rho_det"][0], 2)}). Ejemplo: {s0["s"]}, {f(s0["det_t"], 0)} min detenidos por t y {p(s0["pct"], 2)} de merma.'))
        if any('kg de despunte' in x[1] for x in fd):
            fd = [x for x in fd if 'se asocia a +' not in x[1]]
        if v['rho_m'] and v['rho_m'][0] > 0 and sig(v['rho_m'][1]):
            fd.append(('', f'<b>Meses con más detención, más merma</b> (ρ={f(v["rho_m"][0], 2)}, {len(v["mensual"])} meses).'))
        oth = [mq[x]['kpi']['setup_min_ot'] for x in mq if x != k]
        if oth and K['setup_min_ot'] >= 2 * np.median(oth):
            fd.append(('w', f'<b>Cambios de producto muy largos:</b> {f(K["setup_min_ot"] / 60, 1)} h de cambio por OT, frente a {f(np.median(oth) / 60, 1)} h en las demás máquinas.'))
        if K['micro_dia'] >= 10:
            fd.append(('', f'<b>Microdetenciones:</b> {f(K["micro_dia"], 0)} eventos de 5 min o menos por día ({p(K["micro_n"], 0)} de los eventos, {p(K["micro_min"], 0)} del tiempo). Pesan más por frecuencia que por duración.'))
        if v['fallas'] and K['n_fa']:
            f0 = v['fallas'][0]
            fd.append(('', f'<b>Fallas:</b> {K["n_fa"]} eventos, una cada {f(K["mtbf"], 1)} h de operación (mediana {f(K["mttr"], 0)} min). La principal es {f0["m"].lower()} ({f0["n"]} eventos, {f(f0["min"] / 60, 0)} h).'))
        if K['auto'] >= 15:
            fd.append(('', f'<b>Registro a revisar:</b> {p(K["auto"], 0)} de los minutos de {k} viene de eventos con cierre automático al fin de turno.'))
        T[k] = fd
    return T
