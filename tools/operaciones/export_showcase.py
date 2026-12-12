"""Exporta un resumen trazable del payload sintético, sin modificar su metodología."""
from pathlib import Path
from statistics import mean
import hashlib
import json

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
SOURCE = HERE / 'data' / 'demo.json'
OUT = ROOT / 'public' / 'data' / 'showcase.json'


def summary(data):
    meta, machines = data['META'], data['D']
    kan = data.get('KAN') or {}
    rows = [dict(zip(kan['cols'], r)) for r in kan.get('rows', [])]
    targeted = [r for r in rows if r['ku'] > 0]
    production = sum(m['prod'] for m in machines.values())
    scrap = sum(m['chat'] for m in machines.values())
    target_kg = sum(r['ku'] * r['fx'] for r in targeted)
    stock_kg = sum(r['su'] * r['fx'] for r in targeted)
    monthly = meta.get('oeePl') or []
    inventory = {
        'asOf': kan.get('corte'),
        'skuCount': len(rows),
        'targetedSkuCount': len(targeted),
        'belowTargetSkuCount': sum(r['su'] < r['ku'] for r in targeted),
        'zeroStockSkuCount': sum(r['su'] <= 0 for r in targeted),
        'coveragePct': stock_kg / target_kg * 100 if target_kg else None,
        'targetKg': target_kg,
        'stockWithTargetKg': stock_kg,
        'allStockKg': sum(r['su'] * r['fx'] for r in rows),
        'deficitKg': sum(max(0, r['ku'] - r['su']) * r['fx'] for r in targeted),
    }
    return {
        'schemaVersion': 1,
        'synthetic': True,
        'plantName': 'ESS',
        'period': meta['periodo'],
        'asOf': meta['fecha'],
        'partialLastMonth': bool(meta.get('parcial')),
        'metrics': {
            'productionKg': production,
            'scrapKg': scrap,
            'scrapPct': scrap / (production + scrap) * 100 if production + scrap else None,
            'oeePct': mean(m['oee'] for m in monthly) * 100 if monthly else None,
            'lastMonthOeePct': monthly[-1]['oee'] * 100 if monthly else None,
            'machineCount': len(machines),
        },
        'machines': [
            {
                'code': code, 'name': m['name'],
                'productionKg': m['prod'], 'scrapKg': m['chat'], 'scrapPct': m['pct'],
                'oeePct': (m.get('oee') or {}).get('oee') * 100 if (m.get('oee') or {}).get('oee') is not None else None,
                'oeeTargetPct': (m.get('oee') or {}).get('meta') * 100 if (m.get('oee') or {}).get('meta') is not None else None,
            }
            for code, m in machines.items()
        ],
        'monthlyOee': [{'month': r['mes'], 'oeePct': r['oee'] * 100, 'targetPct': r['meta'] * 100} for r in monthly],
        'inventory': inventory,
        'provenance': {
            'file': 'tools/operaciones/data/demo.json',
            'sha256': hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
            'production': 'Suma de D[maquina].prod. Kilogramos de producción del conjunto sintético, para las seis máquinas incluidas en el análisis de merma.',
            'scrapPct': '100 × suma(D.chat) / (suma(D.prod) + suma(D.chat)).',
            'oeePct': '100 × media aritmética de META.oeePl[].oee, según la metodología original. El OEE de cada máquina está ponderado por metros lineales producidos.',
            'coveragePct': '100 × suma(su × fx) / suma(ku × fx), incluyendo solo SKU con ku > 0. Corresponde a cobertura en kilogramos.',
            'warehouseDemo': 'La base sintética inicial del almacén se deriva del mismo KAN: cantidades, objetivos y última producción. KAN.b03/b66/bot conservan las etiquetas históricas 01/05/otras del almacén. Los datos locales existentes solo cambian al aceptar una actualización; este JSON no los consulta.',
            'scope': 'Seis máquinas de análisis de producción; el inventario incluye nueve máquinas. Son alcances distintos.',
            'caution': 'Octubre es parcial al corte. No comparar totales de octubre contra meses completos sin normalizar. Cobertura agregada no implica disponibilidad de cada SKU.',
        },
    }


def main():
    result = summary(json.loads(SOURCE.read_text()))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(f'{OUT.relative_to(ROOT)}: {result["period"]}, {result["metrics"]["machineCount"]} máquinas, {result["inventory"]["skuCount"]} SKU')


if __name__ == '__main__':
    main()
