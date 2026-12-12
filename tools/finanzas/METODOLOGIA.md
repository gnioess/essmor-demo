# ESSMOR · Finanzas industriales

## Propósito y alcance

Esta experiencia amplía el portafolio ESSMOR con gestión financiera y evaluación de inversiones en un contexto industrial. **ESS y todas las cifras financieras de esta experiencia son una simulación.** No representan una empresa real, estados financieros auditados, una conexión a ERP ni resultados profesionales obtenidos por el autor.

La gestión comprende enero a septiembre de 2026 como meses cerrados del caso sintético, con corte informativo al 9 de octubre de 2026. Octubre no se presenta como ejecución financiera. El vínculo con las otras experiencias de ESSMOR es conceptual: clasificación, secado, inventario y decisiones de planta. Las cifras financieras no se han inferido de forma automática del conjunto de datos operacional.

Hay dos módulos analíticos independientes:

1. **Gestión:** realizado simulado frente a presupuesto simulado; estado de resultados gerencial, contribución por familia, desviación del EBITDA y movimiento de caja conciliado.
2. **Inversión:** flujos incrementales de una mejora de clasificación y secado; supuestos editables, VAN, TIR, recuperación y sensibilidad. Cambiar un supuesto del proyecto no modifica retrospectivamente las cifras históricas simuladas.

## Unidades y convención temporal

| Elemento | Convención |
| --- | --- |
| Moneda | Peso chileno, CLP. |
| Importes monetarios de entrada y cálculo | MMCLP: millones de CLP. `420` significa CLP 420.000.000. |
| Volúmenes de las tres familias | Metros cúbicos, m³. |
| Precio y coste variable unitarios | MMCLP por m³. `0.244` significa CLP 244.000 por m³. |
| Tasas en el motor | Proporciones: `0.12` equivale a 12 %. |
| Gestión mensual | Precios nominales sintéticos de cada mes; comparación con su presupuesto del mismo mes. |
| Proyecto | Precios reales constantes y tasa de descuento real. El crecimiento de ahorro representa volumen o eficiencia reales, no inflación. |
| Flujos del proyecto | Desembolso inicial en `t0`; flujos anuales al cierre de cada año. |
| Saldos de caja y capital de trabajo | Saldos puntuales de apertura/cierre. No se suman entre meses. |

El motor conserva precisión de coma flotante durante los cálculos y redondea únicamente en la presentación. Las conciliaciones admiten una tolerancia numérica pequeña; no corrigen diferencias mediante partidas ocultas.

## Estado de resultados gerencial

Para cada familia `f` y mes `m`:

```text
Ingresos(f,m)       = volumen(f,m) × precio unitario(f,m)
Coste variable(f,m) = volumen(f,m) × coste variable unitario(f,m)
Contribución(f,m)   = ingresos(f,m) − coste variable(f,m)
```

La contribución es un indicador para decisiones de gestión. **No es utilidad neta ni un margen bruto preparado bajo una norma contable.** Los gastos fijos industriales y de administración se presentan como OPEX común, sin asignaciones arbitrarias a las familias.

```text
Contribución total          = ingresos − costes variables
EBITDA                      = contribución total − OPEX fijo
EBIT                        = EBITDA − depreciación
Resultado antes de impuesto = EBIT − gasto financiero
Impuesto ilustrativo        = máximo(resultado antes de impuesto, 0) × 25 %
Resultado neto              = resultado antes de impuesto − impuesto
```

El impuesto de 25 % es un **supuesto pedagógico**, no una tasa legal vigente ni una recomendación tributaria. Se calcula por mes sobre resultados positivos. No hay devolución por pérdidas, compensación entre meses, arrastre de pérdidas, IVA ni impuesto diferido. Los impuestos de un trimestre son la suma de los impuestos mensuales calculados; no se vuelve a aplicar la tasa sobre un agregado que podría alterar esa convención.

El campo técnico `grossProfit` conserva el nombre acordado para la interfaz, pero representa **contribución**; `grossMargin` representa **margen de contribución**. La interfaz debe utilizar esos nombres de gestión y evitar presentarlos como resultado neto por producto.

### Selección temporal y ratios

`ytd` selecciona los meses disponibles del último año del conjunto. `q1`, `q2`, `q3` y `q4` seleccionan los meses disponibles de ese trimestre del último año; un trimestre vacío se rechaza. Un valor `AAAA-MM` selecciona exactamente un mes existente. En la demostración actual no se admite el cuarto trimestre ni octubre de 2026.

Los ingresos, gastos y flujos se suman. Los márgenes se recalculan a partir de esos totales:

```text
Margen EBITDA del período = EBITDA del período / ingresos del período
```

No se calcula una media simple de porcentajes mensuales. Con ingreso cero, el margen es `null` y se presenta como `—`, no como 0 % ni infinito. Las variaciones porcentuales también son `null` cuando su presupuesto base es cero. La variación relativa usa `(realizado simulado − presupuesto) / |presupuesto|`; las diferencias de márgenes se muestran en puntos porcentuales.

### Familias y composición

La distribución comprende madera estructural, madera dimensionada y productos terminados. La participación `mixShare` corresponde a los ingresos de cada familia sobre los ingresos totales, no a su participación de volumen. Los precios y costes medios se ponderan por volumen. Una familia sin volumen tiene precio/coste medio `null`.

## Explicación de la desviación del EBITDA

Cada efecto se calcula primero por familia y mes para respetar sus precios, costes y cantidades, y después se suma al período. Sean `Qa`, `Pa` y `Ca` cantidad, precio y coste unitario realizados simulados, y `Qb`, `Pb`, `Cb` sus presupuestos:

```text
Efecto volumen       = (Qa − Qb) × (Pb − Cb)
Efecto precio        = Qa × (Pa − Pb)
Efecto coste unitario = Qa × (Cb − Ca)
Efecto OPEX fijo     = OPEX presupuesto − OPEX realizado simulado

EBITDA realizado simulado
  = EBITDA presupuesto
  + efecto volumen
  + efecto precio
  + efecto coste unitario
  + efecto OPEX fijo
```

La interacción entre precio y cantidad queda asignada al efecto precio mediante el volumen realizado. Es una convención explícita; otras descomposiciones pueden distribuir la interacción de otra forma. Este método conserva la diferencia total sin residuo.

La variación de ingresos utiliza un efecto volumen separado, `(Qa − Qb) × Pb`, más el mismo efecto precio. El campo `products[].variance.volumeEffect` es el efecto sobre **contribución**; `revenueVolumeEffect` es el efecto sobre **ingresos**. No se deben intercambiar.

## Caja, capital de trabajo y financiación

La demostración usa el método indirecto y expone también importes que permiten comprobar la identidad por método directo. Para cada mes, una variación de saldo es `cierre − apertura`:

```text
Efecto capital de trabajo = − Δcuentas por cobrar − Δinventario + Δproveedores
Caja de operación        = resultado neto + depreciación + efecto capital de trabajo
Caja de inversión        = − CAPEX pagado + cobros por venta de activos
Caja de financiación     = deuda nueva − amortización de principal − dividendos
Caja final               = caja inicial + operación + inversión + financiación
```

La comprobación por método directo es:

```text
Cobros de clientes = ingresos − Δcuentas por cobrar
Pagos a proveedores variables = coste variable + Δinventario − Δproveedores
Caja de operación = cobros de clientes − pagos a proveedores variables
                    − OPEX pagado − intereses pagados − impuesto pagado
```

Se supone que OPEX, intereses e impuesto se pagan en el mismo mes en que se reconocen. El gasto financiero **ya está restado del resultado neto** y se mantiene en operación. No se vuelve a restar dentro de financiación. El pago de principal reduce deuda y caja, pero no es gasto del estado de resultados.

Los saldos iniciales de cuentas por cobrar, inventario, proveedores y deuda están expresos en `data.json`. Cada período hereda los saldos reales del modelo al inicio de su primer mes y al cierre del último. Por ejemplo, el segundo trimestre abre con la caja final de marzo, no con enero ni con la suma de saldos mensuales.

No se realizan ventas de activos en el caso base de gestión. Si se amplía esa entrada, el esquema presupone venta por valor contable, sin ganancia/pérdida adicional ni efectos fiscales. Una extensión que modele otras ventas debe ampliar simultáneamente el resultado y la conciliación. No se presenta un balance general completo ni se declara conformidad normativa.

La organización en operación, inversión y financiación se apoya conceptualmente en [IAS 7, IFRS Foundation](https://www.ifrs.org/issued-standards/list-of-standards/ias-7-statement-of-cash-flows/). La clasificación de intereses de este caso es una convención gerencial explícita; la referencia no constituye una afirmación sobre el régimen contable aplicable a una entidad real.

## Proyecto de clasificación y secado

### Supuestos base

| Supuesto | Base |
| --- | ---: |
| CAPEX en t0 | 420 MMCLP |
| Capital de trabajo adicional en t0 | 24 MMCLP |
| Ahorro operativo del año 1 | 162 MMCLP |
| OPEX incremental anual | 28 MMCLP |
| Horizonte | 6 años |
| Crecimiento real anual del ahorro | 1 % |
| Descuento real anual | 12 % |
| Impuesto ilustrativo | 25 % |
| Venta residual bruta al final | 42 MMCLP |

La evaluación utiliza flujo libre incremental sin deuda. No hay préstamo, interés del proyecto ni un flujo al accionista. El descuento es un supuesto editable y no se presenta como WACC estimado, tasa de mercado ni costo real de financiamiento.

### Construcción de flujos

```text
Flujo0        = − CAPEX − capital de trabajo inicial
Depreciación  = CAPEX / años
Ahorrot       = ahorro año 1 × (1 + crecimiento real)^(t − 1)
EBITDAt       = ahorrot − OPEX incremental
EBITt         = EBITDAt − depreciación
Impuestot     = máximo(EBITt, 0) × tasa ilustrativa
Caja operativat = EBITt − impuestot + depreciación
```

La depreciación es lineal hasta valor libro cero al final del horizonte. Es una simplificación de evaluación, no una pauta tributaria aplicable a un activo real. Al final:

```text
Residual neto = residual bruto × (1 − tasa ilustrativa)
FlujoN        = caja operativaN + residual neto + recuperación de capital de trabajo
```

El residual se grava íntegramente porque el valor libro terminal del modelo es cero. El capital de trabajo se recupera una sola vez, por su monto inicial, sin ganancia gravada. No se generan créditos por EBIT negativo ni se arrastran pérdidas para reducir impuestos posteriores. El CAPEX no se resta de nuevo como OPEX ni la depreciación se trata como un pago.

El OPEX incremental permanece constante en precios reales. El crecimiento del ahorro no implica inflación. Si se quisiera un modelo nominal, habría que transformar coherentemente ahorro, OPEX, residual, capital de trabajo y tasa de descuento; no bastaría con cambiar el nombre de la tasa.

### VAN

```text
VAN(r) = suma de Flujo_t / (1 + r)^t, para t = 0,...,N
```

El desembolso de t0 se incluye sin descuento. En Excel, la forma equivalente es `=Flujo0 + VNA(tasa; Flujo1:FlujoN)` para flujos anuales regulares al cierre. No se coloca el desembolso inicial dentro de `VNA` como si ocurriera al final del primer año. La convención está documentada en [Microsoft Support: función VNA / NPV](https://support.microsoft.com/es-es/excel/functions/npv-function).

Un VAN positivo significa que los flujos modelados superan el desembolso al descuento seleccionado. No expresa una garantía de retorno ni evalúa por sí solo la incertidumbre de los supuestos.

### TIR y casos sin respuesta única

La TIR es la tasa que hace VAN igual a cero para los flujos anuales. Véase [Microsoft Support: función TIR / IRR](https://support.microsoft.com/es-es/excel/functions/irr-function).

El motor cuenta cambios de signo después de omitir ceros:

| Situación | Resultado |
| --- | --- |
| Todos los flujos son cero | `indeterminate`: no existe una tasa única. |
| Un solo signo | `no-root`: no se presenta una TIR. |
| Más de un cambio de signo | `non-conventional`: no se selecciona una raíz que podría resultar ambigua. |
| Un cambio de signo y raíz representable | `unique`: bisección sobre `log(1+r)` para `r > −1`. |
| Límite de precisión numérica | `numerical-limit`: se informa la limitación y no se inventa un porcentaje. |

Con varios cambios de signo **puede** haber varias TIR o ninguna; no se afirma que siempre existan varias. El VAN sigue disponible. Un ejemplo de ambigüedad es `[-100, 230, −132]`, cuyos VAN son cero tanto a 10 % como a 20 %: el motor devuelve TIR `null`, con explicación.

La TIR se calcula a partir de los flujos, por lo que no cambia al mover únicamente la tasa de descuento. El VAN y la recuperación descontada sí cambian.

### Períodos de recuperación

La recuperación simple acumula flujos sin descuento. La recuperación descontada acumula sus valores presentes. Se informa el primer cruce que permanece no negativo hasta el final del horizonte; un cruce transitorio que se revierte no se presenta como recuperación sostenida.

La fracción de año es una **aproximación por interpolación de la caja operativa anual**. El residual y la liberación del capital de trabajo solo llegan al cierre del último año. Si estos importes son necesarios para recuperar la inversión, el resultado es el año final completo. Por ejemplo, una inversión de 100 sin ahorros y una venta residual de 200 en el año 5 se recupera en el año 5, no en el año 4,5.

Esta interpolación no cambia la convención anual al cierre utilizada en VAN y TIR. Si el horizonte termina antes de recuperar, el valor es `null`: no se extrapola un plazo fuera del caso evaluado.

### Sensibilidad y escenarios

La matriz cruza tasas de descuento reales con multiplicadores del ahorro base. Cada celda vuelve a construir los flujos y calcula el VAN; no aplica un porcentaje decorativo sobre el resultado original. La celda de tasa base y 100 % del ahorro coincide con el VAN base.

Los presets **Prudente**, **Base** e **Impulso** son paquetes de supuestos, no probabilidades ni predicciones. Incluyen combinaciones distintas de CAPEX, ahorro, OPEX, descuento, residual, capital de trabajo y mejora real. El horizonte y el impuesto del paquete están expresos, sin parámetros ocultos. La sensibilidad mueve las dos variables seleccionadas y conserva las demás del escenario activo.

## Cifras de control de la demostración

Todas las cifras de la siguiente tabla son MMCLP, excepto porcentajes y años. Son controles reproducibles, no resultados de una organización real.

| Control enero–septiembre | Importe |
| --- | ---: |
| Ingresos | 5.565,8800 |
| Costes variables | 3.370,6700 |
| Contribución | 2.195,2100 |
| OPEX fijo | 1.051,0000 |
| EBITDA | 1.144,2100 |
| EBITDA presupuesto | 1.119,3950 |
| Mejora EBITDA vs. presupuesto | 24,8150 |
| Margen EBITDA | 20,5576 % |
| Depreciación | 206,5000 |
| EBIT | 937,7100 |
| Gasto financiero | 60,5000 |
| Impuesto ilustrativo | 219,3025 |
| Resultado neto | 657,9075 |
| Caja inicial | 190,0000 |
| Caja de operación | 755,4075 |
| Caja de inversión | −305,0000 |
| Caja de financiación | −158,0000 |
| Caja final | 482,4075 |

La caja operativa concilia como `657,9075 + 206,5 − 118 − 49 + 58 = 755,4075`. La caja final concilia como `190 + 755,4075 − 305 − 158 = 482,4075`.

| Proyecto base | Valor |
| --- | ---: |
| Desembolso inicial, incluido capital de trabajo | 444,0000 MMCLP |
| VAN a descuento real 12 % | 80,249956 MMCLP |
| TIR | 17,832117 % |
| Recuperación simple aproximada | 3,709580 años |
| Recuperación descontada aproximada | 5,171489 años |
| VAN prudente | −78,914262 MMCLP |
| VAN impulso | 232,439146 MMCLP |

Flujos base por año, incluido t0:

```text
[-444, 118, 119.215, 120.44215, 121.6815715, 122.933387215, 179.69772108715]
```

## API y archivos

`model.js` es una IIFE sin dependencias, red, DOM ni almacenamiento. Define `globalThis.FinanceModel` tanto al importarla por efecto lateral en Node ESM como al embeberla en HTML. `data.json` contiene el catálogo, nueve meses, saldos iniciales, supuestos, fuentes y presets; sus datos se pasan explícitamente al motor.

```js
FinanceModel.dashboard(data, 'ytd');        // ytd, q1/q2/q3, o 2026-01...09
FinanceModel.project(data.projectDefault);
FinanceModel.sensitivity(params, {
  rates: [0.08, 0.12, 0.16],
  savingsMultipliers: [0.8, 1, 1.2]
});
FinanceModel.npv(0.10, [-100, 60, 60]);     // incluye t0
FinanceModel.irr([-100, 60, 60]);           // {value, status, signChanges, message}
FinanceModel.validateProject(params);      // {valid, errors, params}
FinanceModel.validateData(data);           // {valid, errors}
```

`dashboard` devuelve `{period, actual, budget, delta, monthly, products, bridge, cash, assumptions, meta}`. `monthly` siempre conserva los nueve meses y marca `selected`; `cash.monthly` contiene solo los meses seleccionados. `cash.opening` y `cash.closing` son saldos; `operating`, `investing` y `financing` son flujos firmados. `capex`, `principalRepayment`, `dividends` e `interestPaid` son magnitudes positivas que se restan en sus identidades correspondientes.

`project` devuelve `rows` incluido t0, `cashflows`, `discountedCashflows`, `npv`, `irr`, estados explicativos y períodos de recuperación. En sus filas, `capex` y `workingCapital` son **componentes firmados del flujo**: desembolsos negativos en t0 y recuperación positiva de capital de trabajo al final. Esta convención difiere deliberadamente de las magnitudes de movimientos de gestión descritas en el párrafo anterior.

La validación rechaza entradas vacías, textos, NaN, infinitos, montos negativos donde no son admisibles, horizontes no enteros o fuera de 1–30 años, y tasas fuera de rango. La TIR pública admite tasas negativas mayores que −100 %; el control de descuento del proyecto se limita a 0–100 %. El crecimiento real anual admite −50 % a +50 %. Los límites son de la herramienta de demostración, no recomendaciones de inversión.

## Verificación reproducible

```bash
node tools/finanzas/verify_model.mjs
node tools/finanzas/verify_model.mjs --json --report docs/verificacion-finanzas-modelo.json
```

Las pruebas cubren oráculos analíticos de VAN/TIR, desembolso t0, precios reales y crecimiento, impuesto sin créditos por pérdidas, depreciación, recuperación de capital de trabajo y residual, interpolación correcta del payback, series ambiguas, ceros, datos inválidos y desbordamiento. Un caso pequeño calculado a mano verifica estado de resultados, puente EBITDA y caja por ambos métodos. Las identidades se comprueban en cada mes, trimestre y acumulado; los saldos iniciales/finales y los márgenes ponderados se contrastan por separado.

La verificación del motor es numérica y de contrato. No implica inspección visual, validación de GPU, evaluación en un navegador real ni auditoría de una compañía.
