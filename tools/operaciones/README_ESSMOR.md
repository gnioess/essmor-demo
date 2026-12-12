# Operaciones y Almacén · ESSMOR

## Compilación reproducible

```bash
python3 tools/operaciones/build_hub.py
node build.mjs
```

El primer comando genera `public/demos/almacen.html`, `public/demos/operaciones.html` y `public/data/showcase.json`. No instala paquetes ni realiza descargas. Los dos HTML incluyen sus estilos, scripts y datos de demostración.

La base inicial del almacén se deriva del KAN canónico mediante `derive_warehouse.py`: sincroniza cantidades, unidades, objetivos y fechas de última producción al corte. `data/warehouse-original.json` conserva la tabla y metadata originales sin transformar. Se conserva el catálogo y los factores kg/unidad; discrepancias de SKU, máquina o factor detienen la compilación para revisión. Los canales `KAN.b03/b66/bot` mantienen las etiquetas históricas 01/05/otras del esquema del almacén. La fecha de corte se representa a medianoche local como ancla de fecha, sin atribuirle una hora observada.

El primer ingreso sin un espacio de trabajo local usa esta demostración sincronizada. Una sesión con inventario, ubicaciones o un reporte local conserva su estado, incluso cuando se guardó intencionalmente vacía. Las actualizaciones de una antigua base sintética se ofrecen mediante el botón existente «Actualizar base» y requieren confirmación; ya no se aplican durante el inicio. Tampoco se recrean ubicaciones que el usuario dejó intencionalmente vacías, ni se sobrescribe automáticamente un respaldo que no pudo recuperarse.

Los datos precalculados entregados se conservan en `data/demo.json` y `data/bdr.json`. Las ruedas de openpyxl y et_xmlfile incluidas en el informe original se conservan en `data/wheels.json`. El compilador usa estos archivos de forma determinística.

Para adoptar una nueva simulación generada por el pipeline original:

```bash
python3 tools/catalog.py
tools/operaciones/run_pipeline.sh
python3 tools/operaciones/build_hub.py --generated
```

`--generated` actualiza los JSON de `data/` desde `tools/out/run`. No ejecutar esta variante para un simple cambio visual.

## Fuentes de interfaz

| Archivo | Propósito |
|---|---|
| `hub_template.html` | Estructura y lógica original del tablero, con entrada directa y procedencia de datos |
| `warehouse_template.html` | Fuente editable del almacén; conserva sus cálculos y reglas de inventario |
| `suite.css`, `suite_init.js`, `suite.js`, `suite_nav.html` | Identidad compartida, navegación entre experiencias, tema y protocolo del contenedor |
| `operations_ui.css`, `operations_ui.js` | Presentación y accesibilidad del tablero |
| `warehouse_ui.css`, `warehouse_ui.js` | Presentación y accesibilidad del almacén |
| `import_worker.js` | Procesamiento de Excel con Pyodide en segundo plano |
| `export_showcase.py` | Resumen verificable para la portada |
| `derive_warehouse.py` | Base sintética inicial del almacén desde KAN, preservando catálogo y estado local |

El almacén se ensambla primero y se incorpora dentro de Operaciones. Su fuente ya no requiere parches manuales sobre el HTML publicado. Las confirmaciones nativas se conservan: el ensamblador no intercepta `window.confirm` ni `window.alert`.

## Importación y procedencia

El procesamiento de Excel utiliza un Web Worker, con avance por etapas y cancelación. Las fórmulas del pipeline Python no se alteraron. Los archivos se leen y calculan en el navegador. El motor Pyodide, NumPy y pandas se descargan desde CDN al importar; esta función requiere conexión en su primera carga. La exportación PDF también conserva sus dependencias CDN originales.

La última importación válida se conserva incluso cuando corresponde a un período anterior al caso de demostración. Su fecha no provoca volver a datos sintéticos al recargar.

Un conjunto importado no se completa con KG, histórico de programa, presupuesto, aserrío o costos sintéticos. Un programa previo solo se conserva cuando proviene de una importación anterior. Las vistas complementarias sin datos importados se omiten. El presupuesto/aserrío/costos precalculados permanecen disponibles en la demostración original.

El almacenamiento y JSON de inventario mantienen la lógica del almacén original, incluidas ubicaciones, fuentes vigentes, conteos, faltantes/sobrantes, revisiones y autoría.

## Resumen para portada

`public/data/showcase.json` se regenera con:

```bash
python3 tools/operaciones/export_showcase.py
```

Esquema `schemaVersion: 1`:

- `synthetic`, `plantName`, `period`, `asOf`, `partialLastMonth`: identidad y alcance temporal.
- `metrics`: `productionKg`, `scrapKg`, `scrapPct`, `oeePct`, `lastMonthOeePct`, `machineCount`.
- `machines[]`: `code`, `name`, `productionKg`, `scrapKg`, `scrapPct`, `oeePct`, `oeeTargetPct`.
- `monthlyOee[]`: `month`, `oeePct`, `targetPct`.
- `inventory`: número de SKU, SKU con objetivo, quiebres, cobertura, déficit, stock y objetivo en kg.
- `provenance`: ruta, SHA-256 del JSON origen, fórmulas, alcance y notas de interpretación.

El OEE de planta sigue la metodología del informe original: promedio de los meses. El OEE acumulado de cada máquina ya está ponderado por metros lineales en el payload. La cobertura agregada se calcula en kg y excluye los SKU sin objetivo positivo. La producción corresponde a seis máquinas del análisis de merma; el catálogo de inventario incluye nueve máquinas. Octubre es parcial al 09-10-2026. No presentar estos resultados sintéticos como logros profesionales reales.

## Integración con el portafolio

Si una demo está dentro de un iframe, oculta su barra de navegación ESSMOR. Conserva los controles de la propia aplicación. Los mensajes aceptados del contenedor padre son:

```js
{ type: 'essmor:theme', theme: 'light' /* o 'dark' */ }
{ type: 'essmor:visibility', visible: true /* o false */ }
```

El hub propaga ambos mensajes a sus iframes. El almacén pausa render e inercia mientras está oculto y se redimensiona al reaparecer. No se reinician los datos al cambiar de vista. Las integraciones opcionales con IA y Google Drive originales requieren el entorno compatible que expone `window.claude`; no se anuncian como servicios activos de la web estática.

## Verificación técnica

```bash
python3 tools/operaciones/verify_integrity.py
```

La verificación analiza todos los scripts activos de ambos documentos con Node, comprueba estructura HTML y unicidad de IDs, compara el payload incrustado y las 162 filas de inventario con las fuentes canónicas y reconcilia los indicadores de la portada. El argumento opcional `--original-zip /ruta/essmor-paquete.zip` también compara los datos originales y los cinco módulos del pipeline con el ZIP entregado; `--report /ruta/reporte.json` guarda el resultado.

Se ejecuta además `verify_runtime.mjs`: comprueba ramas reales extraídas de los scripts con adaptadores de navegador controlados. Incluye prioridad de una importación histórica, aislamiento de fuentes sintéticas, reemplazo correcto en éxito, conservación ante cancelación/fallo/cuota y restauración de inventario local con ceros, ubicaciones vacías o una base antigua. Los módulos Python, worker y documentos anidados deben coincidir byte por byte con sus fuentes.

Estas verificaciones no equivalen a una revisión visual en navegador. La ejecución real de Pyodide/CDN, lectura Excel y exportación PDF requiere una comprobación integrada en el navegador de destino.
