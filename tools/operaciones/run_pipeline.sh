#!/usr/bin/env bash
# Genera los Excel sintéticos y corre el pipeline de Operaciones -> tools/out/run/out.json
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PY:-.venv/bin/python}
$PY -I -W ignore operaciones/gen_inputs.py
$PY -I -W ignore operaciones/gen_bdr.py
mkdir -p out/run
echo '{"D":__DATA__,"META":__META__,"TXT":__TXT__,"PL":__PLANTA__,"OTXT":__OTXT__,"BIT":__BIT__,"KAN":__KAN__,"PRG":__PRG__,"KG":__KGML__}' > out/run/tpl.txt
cd operaciones/pipeline
../../$PY -I -W ignore -c "
import sys,os; sys.path.insert(0,'.')
sys.argv=['build_report.py','../../out/inputs/BD_REPORTE_OPERACIONES.xlsx','../../out/run/tpl.txt','../../out/run/out.json','../../out/inputs/Bitacora_Completa.xlsx','../../out/inputs/Programa_V3_OCTUBRE.xlsx','../../out/inputs/Planta_OEE.xlsx']
exec(compile(open('build_report.py').read(),'build_report.py','exec'),{'__name__':'__main__','__file__':os.path.abspath('build_report.py')})
"
