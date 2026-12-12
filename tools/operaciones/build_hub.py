"""Assemble the self-contained warehouse and operations demos without network access.

The delivered, deterministic payload lives in data/. The default build reproduces
it without pandas, downloads or a private source workbook. To accept a freshly
regenerated simulation, run the pipeline and then this script --generated.
"""
from pathlib import Path
import argparse
import json

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
RUN = ROOT / 'tools' / 'out' / 'run'
DATA = HERE / 'data'
PUBLIC = ROOT / 'public' / 'demos'


def read(path):
    return path.read_text(encoding='utf8')


def js_json(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))


def esc_script(text):
    """Protect a nested document/script payload in a text/plain script element."""
    return text.replace('</script', '<\\/script').replace('<!--', '<\\!--')


def assemble(template, replacements):
    for key, value in replacements.items():
        if template.count(key) != 1:
            raise ValueError(f'Expected one {key} placeholder, found {template.count(key)}')
        template = template.replace(key, value)
    return template


def shared():
    return {
        '__SUITE_INIT__': read(HERE / 'suite_init.js'),
        '__SUITE_CSS__': read(HERE / 'suite.css') + '\n' + read(ROOT / 'src/assets/brand.css'),
        '__SUITE_JS__': read(HERE / 'suite.js'),
        '__SUITE_NAV__': read(HERE / 'suite_nav.html').replace('__ESSMOR_BRAND_SYMBOL__', read(ROOT / 'public/img/essmor-symbol.svg')),
    }


def build_warehouse():
    from derive_warehouse import derive, derive_demo
    info, table = derive()
    replacements = shared() | {
        '__WAREHOUSE_CSS__': read(HERE / 'warehouse_ui.css'),
        '__ESSMOR_LOGIN_SYMBOL__': read(ROOT / 'public/img/essmor-symbol.svg'),
        '__ESSMOR_TABLET_SYMBOL__': read(ROOT / 'public/img/essmor-symbol.svg'),
        '__WAREHOUSE_JS__': read(HERE / 'warehouse_ui.js'),
        '__WAREHOUSE_BASE_INFO__': js_json(info),
        '__WAREHOUSE_BASE_TABLE__': js_json(table),
        '__WAREHOUSE_WOOD_DEMO__': js_json(derive_demo(info, table)),
    }
    html = assemble(read(HERE / 'warehouse_template.html'), replacements)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    (PUBLIC / 'almacen.html').write_text(html, encoding='utf8')
    return html


def wheels():
    # The exact openpyxl and et_xmlfile wheels from the original artifact.
    # No implicit pip execution or downloads during a site build.
    return json.loads(read(DATA / 'wheels.json'))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--generated', action='store_true', help='Use freshly generated tools/out/run JSON and update the bundled payload.')
    args = parser.parse_args()
    if args.generated:
        for name, output in [('out.json', 'demo.json'), ('bdr.json', 'bdr.json')]:
            result = json.loads(read(RUN / name))
            (DATA / output).write_text(js_json(result) + '\n', encoding='utf8')
    dataset = json.loads(read(DATA / 'demo.json'))
    bdr = json.loads(read(DATA / 'bdr.json'))
    required = ['D', 'META', 'TXT', 'PL', 'BIT', 'OTXT', 'KAN', 'PRG', 'KG']
    if any(k not in dataset for k in required):
        raise ValueError('The operations dataset is incomplete.')
    warehouse = build_warehouse()
    line_path = HERE / 'linea3d.html'
    line = read(line_path) if line_path.exists() else ''
    replacements = shared() | {
        '__DS__': '{' + ','.join(k + ':' + js_json(dataset[k]) for k in required) + '}',
        '__BDR__': js_json(bdr),
        '__ALM__': '',  # loaded on demand from almacen.html; the module is not in the menu
        '__T5__': esc_script(line),
        '__PYA__': esc_script(read(HERE / 'pipeline' / 'bit_analysis.py')),
        '__PYK__': esc_script(read(HERE / 'pipeline' / 'kanban.py')),
        '__PYG__': esc_script(read(HERE / 'pipeline' / 'programa.py')),
        '__PYB__': esc_script(read(HERE / 'pipeline' / 'build_report.py')),
        '__PYM__': esc_script(read(HERE / 'pipeline' / 'kgml.py')),
        '__PYW__': js_json(wheels()),
        '__IMPORT_WORKER__': esc_script(read(HERE / 'import_worker.js')),
        '__OPERATIONS_CSS__': read(HERE / 'operations_ui.css'),
        '__OPERATIONS_JS__': read(HERE / 'operations_ui.js'),
    }
    html = assemble(read(HERE / 'hub_template.html'), replacements)
    (PUBLIC / 'operaciones.html').write_text(html, encoding='utf8')
    from export_showcase import main as export_showcase
    export_showcase()
    print(f'almacen.html: {len(warehouse.encode()) / 1e6:.2f} MB · operaciones.html: {len(html.encode()) / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
