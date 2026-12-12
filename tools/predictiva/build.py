"""Analítica predictiva de ESS (empresa ficticia, datos sintéticos y determinísticos).

python3 tools/predictiva/build.py   ->  src/data/predictiva.json

Ventas: serie mensual sintética (tendencia + estacionalidad de temporada de construcción + ruido),
ajustada con SARIMA(1,1,1)(0,1,1)12 de statsmodels. Se publica la proyección a 12 meses con
intervalos de 80 % y 95 % y un backtest de 6 meses (modelo ajustado sin esos meses) con su MAPE.

Mantención: historial sintético de fallas mayores por máquina (horas de operación entre fallas,
Weibull), ajustado por máxima verosimilitud con scipy. El sitio usa beta y eta ajustados para
calcular, en el navegador, la probabilidad condicional de falla en el horizonte que elija el visitante.
Requiere numpy, pandas, scipy y statsmodels; el build del sitio sólo lee el JSON resultante.
"""
import json, math, os, warnings
import numpy as np
import pandas as pd
from scipy import stats
from statsmodels.tsa.statespace.sarimax import SARIMAX

warnings.filterwarnings('ignore')
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'src', 'data', 'predictiva.json')
rng = np.random.default_rng(20261014)
ORDER, SEASONAL = (1, 1, 1), (0, 1, 1, 12)

# ---------------------------------------------------------------- ventas (t/mes)
months = pd.period_range('2022-01', '2026-09', freq='M')
t = np.arange(len(months))
season = np.array([1.10, 1.06, 1.02, .96, .90, .84, .82, .88, .97, 1.06, 1.12, 1.16])  # verano alto, invierno bajo
level = 1780 * (1.045 ** (t / 12))
sales = level * season[months.month - 1] * (1 + rng.normal(0, .035, len(t)))
y = pd.Series(np.round(sales), index=months.to_timestamp())

def fit(series):
    return SARIMAX(series, order=ORDER, seasonal_order=SEASONAL).fit(disp=False)

model = fit(y)
fc = model.get_forecast(12)
m95, m80 = fc.conf_int(alpha=.05), fc.conf_int(alpha=.20)
fidx = pd.period_range('2026-10', periods=12, freq='M')
back_n = 6
back = fit(y.iloc[:-back_n]).get_forecast(back_n).predicted_mean
actual = y.iloc[-back_n:]
mape = float(np.mean(np.abs((actual.values - back.values) / actual.values)) * 100)

ventas = {
    'unit': 't', 'model': 'SARIMA(1,1,1)(0,1,1)12', 'aic': round(float(model.aic), 1),
    'history': [[str(p), int(v)] for p, v in zip(months, y.values)],
    'forecast': [[str(p), round(float(mu)), round(float(l80)), round(float(h80)), round(float(l95)), round(float(h95))]
                 for p, mu, l80, h80, l95, h95 in zip(fidx, fc.predicted_mean, m80.iloc[:, 0], m80.iloc[:, 1], m95.iloc[:, 0], m95.iloc[:, 1])],
    'backtest': {'months': back_n, 'mape': round(mape, 1), 'points': [[str(p), round(float(v))] for p, v in zip(months[-back_n:], back.values)]},
}

# ---------------------------------------------------------- mantención (Weibull)
# beta > 1: desgaste (la preventiva por tiempo reduce el riesgo); beta <= 1: fallas aleatorias.
MACHINES = [
    ('CP1', 'Cepilladora 1', 2.2, 520, 455), ('CP2', 'Cepilladora 2', 1.6, 430, 140),
    ('MO1', 'Moldurera 1', 1.9, 300, 210), ('MO2', 'Moldurera 2', 2.6, 380, 300),
    ('RE1', 'Reaserradora 1', .95, 350, 260), ('FJ1', 'Finger-joint 1', 1.25, 410, 95),
    ('LA1', 'Laminadora MLC', 3.0, 610, 520),
]
mant = []
for code, name, beta, eta, since in MACHINES:
    tbf = stats.weibull_min.rvs(beta, scale=eta, size=48, random_state=rng)
    b, _, e = stats.weibull_min.fit(tbf, floc=0)
    mant.append({'code': code, 'name': name, 'beta': round(float(b), 2), 'eta': round(float(e)), 'since': since,
                 'mtbf': round(float(e) * math.gamma(1 + 1 / b)), 'failures': len(tbf)})

json.dump({'generated': 'sintético · ESS', 'ventas': ventas, 'mantencion': {'unit': 'h', 'shift': 8, 'machines': mant}},
          open(OUT, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('predictiva.json', ventas['model'], 'MAPE', ventas['backtest']['mape'], '%', '·', ', '.join(f"{m['code']} β{m['beta']}" for m in mant))
