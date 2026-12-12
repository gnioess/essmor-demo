# -*- coding: utf-8 -*-
"""Base de datos Kanban / Never Out para el informe de Operaciones (planta maderera demo).

Lee la pestaña Kanban (BD_REPORTE_OPERACIONES.xlsx o archivo aparte) y la cruza con la
producción del año por código de artículo. El análisis (cobertura, estados, déficit,
prioridades) se calcula en el HTML para poder filtrar y cambiar kg/unidades en vivo.
"""
import re
import pandas as pd

ALIAS = {
    'code': ['CODIGO', 'Código', 'Codigo'], 'desc': ['DESCRIPCION', 'Descripción'],
    'f1': ['Clasificación Prod.1'], 'f2': ['Clasificación Prod.2'], 'f3': ['Clasificación Prod.3'],
    'factor': ['FACTOR'], 'cal': ['CALIDAD'], 'esp': ['ESPESOR'],
    'maq': ['Maquina Primaria', 'MAQUINA'], 'alt': ['Maquina Alternativa'], 'no': ['NEVER OUT'],
    'b03': ['Stock bod 01', 'Stock bod 03'], 'b66': ['Stock bod 05', 'Stock bod 66'], 'bot': ['Stock otras bodegas'],
    'stock': ['Total stock', 'UN STOCK'], 'kan': ['UN KANBAN'], 'ult': ['ULTIMA PRODUCCION'],
}


def _col(df, key):
    for c in ALIAS[key]:
        if c in df.columns:
            return df[c]
    return pd.Series([None] * len(df), index=df.index)


def ncode(v):
    if v is None or (isinstance(v, float) and v != v):
        return ''
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v).strip()


def esp_desc(d):
    """Espesor desde la descripción cuando la columna viene en 0: primer número de la sección (mm)."""
    m = re.findall(r'(\d+)\s*[xX]\s*\d+', str(d))
    return float(m[0]) if m else None


def is_kanban_sheet(df):
    cols = {str(c).strip() for c in df.columns}
    return 'UN KANBAN' in cols and any(c in cols for c in ALIAS['stock'])


def load(path_or_xls, sheet=None):
    x = path_or_xls if isinstance(path_or_xls, pd.ExcelFile) else pd.ExcelFile(path_or_xls)
    names = [sheet] if sheet else x.sheet_names
    for s in names:
        if s not in x.sheet_names:
            continue
        df = pd.read_excel(x, sheet_name=s)
        df.columns = [str(c).strip() for c in df.columns]
        if is_kanban_sheet(df):
            return df
    return None


def build(k, dfp, ult, year):
    k = k[_col(k, 'code').notna()].copy()
    fx = pd.to_numeric(_col(k, 'factor'), errors='coerce').fillna(0)
    e = pd.to_numeric(_col(k, 'esp'), errors='coerce')
    desc = _col(k, 'desc').astype(str).str.replace('\xa0', ' ').str.replace(r'\s+', ' ', regex=True).str.strip()
    e = [ev if ev and ev > 0 else esp_desc(dv) for ev, dv in zip(e, desc)]
    num = lambda key: pd.to_numeric(_col(k, key), errors='coerce').fillna(0).astype(float)
    b03, b66, bot, stock, kan = num('b03'), num('b66'), num('bot'), num('stock'), num('kan')
    ultp = pd.to_datetime(_col(k, 'ult'), errors='coerce')
    txt = lambda key: _col(k, key).fillna('').astype(str).str.strip()
    maq, alt, no = txt('maq'), txt('alt'), txt('no').str.upper()

    # producción del año por código (filas de detalle: con máquina)
    q = dfp[dfp['Cód.Máq'].notna()].copy() if 'Cód.Máq' in dfp.columns else dfp.iloc[0:0].copy()
    q['c'] = q['Código Artículo'].map(ncode)
    q['f'] = pd.to_datetime(q['Fecha'], errors='coerce')
    g = q.groupby('c').agg(kg=('Cant.Kg.Real', 'sum'), un=('Cant.Producida', 'sum'), meses=('Mes', 'nunique'), last=('f', 'max'))
    q90 = q[q['f'] > ult - pd.Timedelta(days=90)].groupby('c')['Cant.Kg.Real'].sum()
    dias = (ult - pd.Timestamp(year=year, month=1, day=1)).days + 1
    rate = q.groupby('Cód.Máq').agg(kg=('Cant.Kg.Real', 'sum'), d=('f', lambda s: s.dt.normalize().nunique()))
    maq_rate = {str(m): dict(kg_dia=float(r.kg / r.d) if r.d else None, dias=int(r.d)) for m, r in rate.iterrows()}

    codes = _col(k, 'code').map(ncode).tolist()
    rows = []
    for i in range(len(k)):
        c = codes[i]
        gp = g.loc[c] if c in g.index else None
        up = ultp.iloc[i]
        if gp is not None and pd.notna(gp['last']) and (pd.isna(up) or gp['last'] > up):
            up = gp['last']
        rows.append([
            c, desc.iloc[i], txt('f3').iloc[i] or txt('f2').iloc[i], txt('f1').iloc[i], txt('cal').iloc[i],
            (round(float(e[i]), 2) if e[i] else None), maq.iloc[i], alt.iloc[i],
            no.iloc[i] if no.iloc[i] in ('A', 'B1', 'B2') else '',
            float(stock.iloc[i]), float(kan.iloc[i]), round(float(fx.iloc[i]), 4),
            float(b03.iloc[i]), float(b66.iloc[i]), float(bot.iloc[i]),
            up.strftime('%Y-%m-%d') if pd.notna(up) else '',
            round(float(gp['kg']), 1) if gp is not None else 0.0,
            round(float(gp['un']), 1) if gp is not None else 0.0,
            int(gp['meses']) if gp is not None else 0,
            round(float(q90.get(c, 0.0)), 1),
        ])
    cols = ['c', 'd', 'fam', 'lin', 'cal', 'e', 'm', 'alt', 'no', 'su', 'ku', 'fx', 'b03', 'b66', 'bot', 'up', 'pk', 'pu', 'pm', 'p90']
    kf = ultp.max()
    return dict(fecha=kf.strftime('%d-%m-%Y') if pd.notna(kf) else None, cols=cols, rows=rows, dias=int(dias), meses=int(dfp['Mes'].nunique()), corte=ult.strftime('%d-%m-%Y'),
                rate=maq_rate, n=len(rows), anio=int(year))
