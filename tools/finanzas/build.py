"""Build the self-contained, deterministic ESSMOR financial demo."""
from pathlib import Path
import json

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent


def main():
    data = json.loads((HERE / 'data.json').read_text(encoding='utf-8'))
    replacements = {
        '__FINANCE_CSS__': (HERE / 'ui.css').read_text(encoding='utf-8'),
        '__ESSMOR_BRAND_CSS__': (ROOT / 'src/assets/brand.css').read_text(encoding='utf-8'),
        '__ESSMOR_BRAND_SYMBOL__': (ROOT / 'public/img/essmor-symbol.svg').read_text(encoding='utf-8'),
        '__FINANCE_DATA__': json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c'),
        '__FINANCE_MODEL__': (HERE / 'model.js').read_text(encoding='utf-8').replace('</script', '<\\/script'),
        '__FINANCE_UI__': (HERE / 'ui.js').read_text(encoding='utf-8').replace('</script', '<\\/script'),
    }
    html = (HERE / 'template.html').read_text(encoding='utf-8')
    for key, value in replacements.items():
        if html.count(key) != 1:
            raise ValueError(f'Expected exactly one {key} placeholder')
        html = html.replace(key, value)
    if '__FINANCE_' in html:
        raise ValueError('Unresolved financial template placeholder')
    target = ROOT / 'public' / 'demos' / 'finanzas.html'
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(html, encoding='utf-8')
    print(f'finanzas.html: {target.stat().st_size:,} bytes · self-contained financial model')


if __name__ == '__main__':
    main()
