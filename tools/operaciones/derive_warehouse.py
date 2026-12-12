"""Derive warehouse data and its declared physical demo from canonical KAN.

``derive()`` retains the original two-value inventory API. ``derive_demo()``
adds a complete, deterministic timber-storage scenario without changing that
inventory or touching any browser state.
"""
from pathlib import Path
from datetime import date, datetime
import copy
import hashlib
import json

HERE = Path(__file__).resolve().parent
DATA = HERE / 'data'


def derive():
    original = json.loads((DATA / 'warehouse-original.json').read_text())
    operations = json.loads((DATA / 'demo.json').read_text())
    kan = operations['KAN']
    canonical = {str(row[0]): dict(zip(kan['cols'], row)) for row in kan['rows']}
    table = copy.deepcopy(original['table'])
    col = {name: i for i, name in enumerate(table[0])}
    if len(canonical) != len(table) - 1:
        raise ValueError('Warehouse catalog and canonical KAN have different SKU counts.')
    for row in table[1:]:
        key = str(row[col['CODIGO']])
        if key not in canonical:
            raise ValueError(f'SKU {key} is missing from canonical KAN.')
        value = canonical[key]
        if abs(float(row[col['FACTOR']]) - value['fx']) > 1e-9:
            raise ValueError(f'The kg/unit factor changed for SKU {key}; review its semantics before syncing.')
        if row[col['Maquina Primaria']] != value['m']:
            raise ValueError(f'The catalog machine changed for SKU {key}.')
        # b03/b66 are the canonical schema keys. The original warehouse labels
        # for those same physical stock channels are 01/05; keep its data schema.
        for label, field in [('Stock bod 01', 'b03'), ('Stock bod 05', 'b66'), ('Stock otras bodegas', 'bot'), ('Total stock', 'su'), ('UN KANBAN', 'ku')]:
            row[col[label]] = value[field]
        if abs(value['b03'] + value['b66'] + value['bot'] - value['su']) > 1e-7:
            raise ValueError(f'Stock channels do not reconcile for SKU {key}.')
        row[col['KG STOCK']] = round(value['su'] * value['fx'], 6)
        row[col['KG KANBAN']] = round(value['ku'] * value['fx'], 6)
        row[col['ULTIMA PRODUCCION']] = (date.fromisoformat(value['up']) - date(1899, 12, 30)).days if value.get('up') else None
    iso_date = datetime.strptime(kan['corte'], '%d-%m-%Y').date().isoformat()
    serialized = json.dumps(table, ensure_ascii=False, separators=(',', ':')).encode()
    info = {
        **original['info'],
        'version': '20.0',
        'file': 'Inventario sintético de ESS',
        'sheet': 'KAN de Operaciones',
        'modifiedAt': iso_date + 'T00:00:00-03:00',
        'sha256': hashlib.sha256(serialized).hexdigest(),
        'sourceRows': len(table) - 1,
        'synthetic': True,
        'asOf': kan['corte'],
        'timestampMeaning': 'Fecha de corte representada a medianoche de Chile; no es una hora de observación.',
        'canonicalSource': 'tools/operaciones/data/demo.json#KAN',
        'canonicalSha256': hashlib.sha256((DATA / 'demo.json').read_bytes()).hexdigest(),
        'channelMapping': {'Stock bod 01': 'KAN.b03', 'Stock bod 05': 'KAN.b66', 'Stock otras bodegas': 'KAN.bot'},
        'preserves': 'Catálogo y factores originales. El estado local del usuario solo cambia si este confirma cargar la base actualizada.',
    }
    return info, table


def derive_demo(info=None, table=None):
    """Return an embeddable demo with rows, layout, ledger and provenance.

    Use ``info, table = derive(); demo = derive_demo(info, table)`` when both
    outputs are embedded by the same build. Calling without arguments reads
    the canonical inventory once. Partial inputs are rejected.
    """
    if (info is None) != (table is None):
        raise ValueError('info y table deben entregarse juntos o dejarse ambos sin argumentos.')
    if info is None:
        info, table = derive()
    from warehouse_demo_model import build_demo_scenario
    return build_demo_scenario(info, table)


if __name__ == '__main__':
    info, table = derive()
    demo = derive_demo(info, table)
    print(f'{len(table)-1} SKU sincronizados con KAN · corte {info["asOf"]} · {info["sha256"]}')
    print(f'Demo madera: {demo["summary"]["stockSkuCount"]} SKU ubicados, {demo["summary"]["zeroSkuCount"]} sin stock, {demo["summary"]["totalKg"]} kg y {demo["summary"]["totalUnits"]} piezas. Sin saldo pendiente.')
