# tools/

Generadores de la planta maderera ficticia que alimenta las demos.

| Archivo | Qué hace |
|---|---|
| `catalog.py` | Catálogo maestro: 9 máquinas y 162 SKU de madera (`out/catalog.json`) |
| `operaciones/gen_inputs.py` | Simulador de planta: turnos, OT, paquetes, bitácora y merma → Excel de entrada |
| `operaciones/gen_bdr.py` | Presupuesto, aserrío de trozos y costo de consumo (`out/run/bdr.json`) |
| `operaciones/pipeline/` | Pipeline de análisis (pandas): merma, OEE, bitácora, Kanban, programa, kg/ml |
| `operaciones/run_pipeline.sh` | Corre todo y deja `out/run/out.json` |

```bash
python3 -m venv tools/.venv && tools/.venv/bin/pip install pandas==2.2.3 openpyxl==3.1.5
python3 tools/catalog.py
tools/operaciones/run_pipeline.sh
```

Todo es sintético y determinístico (semillas fijas).

## Caso financiero

`finanzas/build.py` ensambla una demo autocontenida desde `template.html`, `ui.css`, `ui.js`, `model.js` y `data.json`. No regenera datos operacionales ni modifica sus cálculos. La fuente sintética conserva nueve meses cerrados y tres familias. `model.js` expone `globalThis.FinanceModel` en navegador y Node; el portafolio usa este mismo motor para sus gráficos de finanzas.

```bash
python3 tools/finanzas/build.py
node tools/finanzas/verify_model.mjs
```

Consulte `finanzas/METODOLOGIA.md` para supuestos, fórmulas, límites y fuentes primarias. El proyecto evaluado es una simulación de inversión independiente del histórico empresarial.
