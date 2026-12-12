"""Validate generated demo structure, canonical inventory and embedded sources.

Run after build_hub.py. The optional original ZIP enables independent comparison
against the delivered baseline; it is not required to build the application.
"""
from pathlib import Path
from html.parser import HTMLParser
from collections import Counter
from datetime import date
from io import BytesIO
from zipfile import ZipFile
import argparse
import ast
import hashlib
import json
import re
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent


def sha(value):
    return hashlib.sha256(value).hexdigest()


def extract_json(text, declaration):
    return json.JSONDecoder().raw_decode(text.split(declaration, 1)[1].lstrip())[0]


def extract_dataset(text):
    remaining = text.split('let DS={', 1)[1]
    result = {}
    decoder = json.JSONDecoder()
    while remaining and remaining[0] != '}':
        match = re.match(r'\s*([A-Z]+):', remaining)
        assert match, 'Unexpected dataset wrapper'
        value, end = decoder.raw_decode(remaining[match.end():])
        result[match[1]] = value
        remaining = remaining[match.end() + end:].lstrip(',')
    return result


class InspectHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.roots = Counter()
        self.ids = Counter()
        self.scripts = []
        self.current_script = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ['html', 'head', 'body']:
            self.roots[tag] += 1
        if attrs.get('id'):
            self.ids[attrs['id']] += 1
        if tag == 'script':
            self.current_script = {'attrs': attrs, 'code': ''}

    def handle_data(self, data):
        if self.current_script is not None:
            self.current_script['code'] += data

    def handle_endtag(self, tag):
        if tag == 'script' and self.current_script is not None:
            self.scripts.append(self.current_script)
            self.current_script = None


def validate_document(name, temp):
    path = ROOT / 'public' / 'demos' / f'{name}.html'
    text = path.read_text()
    parser = InspectHTML()
    parser.feed(text)
    assert dict(parser.roots) == {'html': 1, 'head': 1, 'body': 1}
    assert not [key for key, count in parser.ids.items() if count > 1]
    active = [s for s in parser.scripts if s['attrs'].get('type', '') in ['', 'text/javascript', 'module']]
    for i, script in enumerate(active):
        script_path = temp / f'{name}-{i}.js'
        script_path.write_text(script['code'])
        subprocess.run(['node', '--check', str(script_path)], check=True, capture_output=True, text=True)
    return {'activeScriptBlocks': len(active), 'syntax': 'valid', 'documentRoots': dict(parser.roots), 'duplicateIds': [], 'sizeBytes': path.stat().st_size, 'sha256': sha(path.read_bytes())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--original-zip', type=Path)
    parser.add_argument('--report', type=Path)
    args = parser.parse_args()
    report = {}
    with tempfile.TemporaryDirectory() as temp:
        for name in ['almacen', 'operaciones']:
            report[name] = validate_document(name, Path(temp))
    for path in HERE.glob('*.js'):
        subprocess.run(['node', '--check', str(path)], check=True, capture_output=True, text=True)
    for path in HERE.rglob('*.py'):
        ast.parse(path.read_text(), filename=str(path))

    canonical = json.loads((HERE / 'data/demo.json').read_text())
    original = json.loads((HERE / 'data/warehouse-original.json').read_text())
    warehouse = (ROOT / 'public/demos/almacen.html').read_text()
    operations = (ROOT / 'public/demos/operaciones.html').read_text()
    table = extract_json(warehouse, 'const BASE_TABLE=')
    info = extract_json(warehouse, 'const INCLUDED_BASE_INFO=')
    wood_scenario = extract_json(warehouse, 'const INCLUDED_WOOD_DEMO=')
    assert extract_dataset(operations) == canonical
    report['preservedPipeline'] = []
    if args.original_zip:
        with ZipFile(args.original_zip) as bundle:
            with ZipFile(BytesIO(bundle.read('essmor-fuente.zip'))) as baseline:
                assert extract_dataset(baseline.read('public/demos/operaciones.html').decode()) == canonical
                previous_warehouse = baseline.read('public/demos/almacen.html').decode()
                assert extract_json(previous_warehouse, 'const BASE_TABLE=') == original['table']
                assert extract_json(previous_warehouse, 'const INCLUDED_BASE_INFO=') == original['info']
                for path in sorted((HERE / 'pipeline').glob('*.py')):
                    relative = str(path.relative_to(ROOT))
                    assert baseline.read(relative) == path.read_bytes(), relative
                    report['preservedPipeline'].append({'file': relative, 'sha256': sha(path.read_bytes())})

    kan = canonical['KAN']
    lookup = {str(row[0]): dict(zip(kan['cols'], row)) for row in kan['rows']}
    columns = {name: i for i, name in enumerate(table[0])}
    assert table[0] == original['table'][0]
    fields = {'Stock bod 01':'b03', 'Stock bod 05':'b66', 'Stock otras bodegas':'bot', 'Total stock':'su', 'UN KANBAN':'ku'}
    updated = set(fields) | {'KG STOCK', 'KG KANBAN', 'ULTIMA PRODUCCION'}
    changed_dates = 0
    for row, before in zip(table[1:], original['table'][1:], strict=True):
        value = lookup[str(row[columns['CODIGO']])]
        for name, index in columns.items():
            if name not in updated:
                assert row[index] == before[index], f'Unexpected catalog change: {name}'
        for name, key in fields.items():
            assert row[columns[name]] == value[key]
        assert abs(row[columns['KG STOCK']] - value['su'] * value['fx']) < 1e-6
        assert abs(row[columns['KG KANBAN']] - value['ku'] * value['fx']) < 1e-6
        expected_date = (date.fromisoformat(value['up']) - date(1899, 12, 30)).days if value.get('up') else None
        assert row[columns['ULTIMA PRODUCCION']] == expected_date
        changed_dates += row[columns['ULTIMA PRODUCCION']] != before[columns['ULTIMA PRODUCCION']]
    assert info['asOf'] == kan['corte']
    assert info['canonicalSha256'] == sha((HERE / 'data/demo.json').read_bytes())
    assert info['sha256'] == sha(json.dumps(table, ensure_ascii=False, separators=(',', ':')).encode())
    assert wood_scenario['synthetic'] is True
    assert len(wood_scenario['layout']['distributions']) == sum(row[columns['KG STOCK']] > 0 for row in table[1:])
    showcase = json.loads((ROOT / 'public/data/showcase.json').read_text())
    targeted = [row for row in lookup.values() if row['ku'] > 0]
    expected_coverage = sum(row['su'] * row['fx'] for row in targeted) / sum(row['ku'] * row['fx'] for row in targeted) * 100
    assert abs(showcase['inventory']['coveragePct'] - expected_coverage) < 1e-9
    assert showcase['metrics']['productionKg'] == sum(canonical['D'][m]['prod'] for m in canonical['META']['order'])
    assert showcase['provenance']['sha256'] == sha((HERE / 'data/demo.json').read_bytes())
    report['data'] = {
        'operationPayloadIdenticalToCanonical': True,
        'canonicalAndOriginalCatalogMatchDeliveredZip': bool(args.original_zip),
        'skuCount': len(table)-1, 'warehouseCanonicalQuantitiesAndDatesMatch': True,
        'catalogAndKgPerUnitFactorsPreserved': True,
        'updatedLastProductionDates': changed_dates, 'asOf': info['asOf'],
        'warehouseChannelMapping': info['channelMapping'],
        'showcaseMetricsReconcile': True,
    }
    assert not re.search(r'window\.(?:confirm|alert)\s*=', operations)
    assert 'DS0.KG' not in operations and 'DS0.PRG' not in operations
    report['guards'] = {'nativeConfirmPreserved': True, 'noSyntheticKgOrProgramFallback': True, 'importedBdrSeparated': 'const BDR=IMPORTED?(DS.BDR||null):BDR_DEMO;' in operations}
    runtime = subprocess.run(['node', str(HERE / 'verify_runtime.mjs')], check=True, capture_output=True, text=True)
    report['runtimeSimulation'] = json.loads(runtime.stdout)
    wood_runtime = subprocess.run(['node', str(HERE / 'verify_wood_layout.mjs')], check=True, capture_output=True, text=True)
    report['woodScenario'] = json.loads(wood_runtime.stdout)
    report['limitations'] = ['No browser or visual QA was performed.', 'Pyodide/CDN import and PDF export were not executed against a real browser/network.']
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
