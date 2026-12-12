# ESSMOR · Revisión de la edición profesional

## Enfoque transversal: implementación de IA

ESSMOR se presenta ahora alrededor de implementar IA en los procesos del negocio. Se actualizaron portada, metadatos, navegación, metodología, perfil contextual, contacto e imagen social; la marca y la experiencia industrial permanecen como fundamento del posicionamiento.

El explorador `#procesos` cubre operaciones, finanzas, logística, proyectos, comercial, personas y conocimiento, y gestión documental. Cada área propone un objetivo, fuentes, aplicación, entregable y criterio de evaluación. Los siete paneles distinguen la base analítica disponible de la integración de IA que todavía debe construirse. Los indicadores propuestos requieren una línea base y una meta acordada; no se presentan como resultados obtenidos.

La metodología enlaza diagnóstico del proceso, preparación de datos y conocimiento, piloto medible, integración en el trabajo y seguimiento. Cada caso ES/EN incluye una propuesta de ampliación con IA a partir de la misma fuente de contenido del explorador, evitando divergencias entre páginas. Las cifras de trayectoria siguen identificadas como experiencia profesional y no se atribuyen a estos pilotos.

El selector de áreas dispone de navegación por teclado, foco controlado y transiciones cancelables de altura y opacidad. En móvil se desplaza horizontalmente; la carga inicial no fuerza un desplazamiento. Pausa, visibilidad y movimiento reducido estabilizan el panel actual. La limpieza del ciclo de vida elimina animaciones, observadores y eventos al navegar en la edición integral. Las etiquetas informativas del nuevo componente tienen un mínimo de 10 px; el texto explicativo mantiene al menos 11 px. Estos tamaños no sustituyen una auditoría de accesibilidad en navegador.


## Resultado y criterio de diseño

Se reconstruyó la presentación del portafolio y se perfeccionaron las tres demostraciones industriales y se añadió una cuarta experiencia financiera. La identidad combina navy y azul profundo para la exploración, superficies claras para el análisis y cobre para la relación con la madera. Las escenas industriales conservan sus materiales y colores propios.

La portada introduce una planta 3D con movimiento contenido y una lectura de OEE tomada del conjunto sintético. Las experiencias se abren en un contenedor común; las páginas de casos explican problema, solución y arquitectura. El perfil mantiene una vía de contacto para proyectos y otra para oportunidades laborales.

El uso de movimiento se limita a orientación, continuidad y respuesta: aparición progresiva de secciones, transición entre paneles, apertura de demos, cámara amortiguada y recorrido guiado. Se respeta la preferencia de movimiento reducido. Los contenidos estáticos principales permanecen visibles si falla el JavaScript del sitio.

## Refinamiento de marca, render y continuidad

La siguiente iteración responde a la solicitud de animar el logotipo, mejorar el render y reducir la rigidez de las etapas de proceso.

- **Marca:** trazado inicial del símbolo y un barrido de luz breve que vuelve a activarse con la interacción. Se mantienen las geometrías originales de los identificadores del portafolio y del visor. Las animaciones no se repiten indefinidamente y respetan pausa y movimiento reducido.
- **Metodología:** cinco etapas enlazadas por un recorrido gráfico sincronizado con la selección. Los desplegables animan su altura real al abrir y cerrar; una segunda acción retoma la transición desde la altura visible. Los contenidos siguen disponibles con el comportamiento nativo de `details` si no se ejecuta JavaScript.
- **Cambio de experiencia:** fundido entre paneles y ajuste gradual de altura. Durante la transición, el panel saliente queda fuera del foco y de la interacción. Se limpian las animaciones al cambiar de página, ocultar el documento o solicitar movimiento reducido.
- **Cámara:** continuidad de posición, velocidad y aceleración al cambiar de destino, llegada exacta y ligera variación de distancia en el recorrido guiado. Arrastre y zoom amortiguados, con respuesta directa al activar movimiento reducido.
- **Flujo industrial:** la orientación de las piezas se suaviza al pasar entre segmentos; su posición conserva los trazados originales de los transportadores.
- **Render:** luz de relleno y contraluz, ajuste del mapa de sombras al encuadre, menor separación artificial entre sombra y superficie, muestreo de texturas y resolución adaptativa con límites de coste. Se conservan materiales, colores y geometría de la planta; estas medidas no constituyen una medición de FPS en un dispositivo real.
- **Visor:** sectores numerados, estaciones conectadas, fichas más ligeras, transiciones de etiquetas y tarjeta guiada con límites de altura para pantallas pequeñas.

Los verificadores `tools/verify_motion.mjs` y `tools/planta3d/verify_refinement.mjs` ejecutan el código de la interfaz y el motor real en entornos Node con sustitutos de DOM, animaciones y renderer. Comprueban contratos de interacción, pausas, reanudación, cambios rápidos y estados numéricos. Los informes correspondientes se incluyen en la entrega. No reemplazan la inspección visual ni la ejecución real de WebGL.

## Cambios principales de UX/UI

- Navegación principal disponible en escritorio y móvil, con menú accesible, foco y cierre por teclado.
- Pestañas de experiencias con flechas, Inicio/Fin y paneles identificados.
- Demos conservadas al alternar o cerrar el contenedor, con pausa por visibilidad.
- Estado de carga, apertura en otra pestaña y regreso al portafolio.
- Modo claro/nocturno y controles de movimiento separados del color de los materiales.
- Tipografía, espaciado, controles, tablas y paneles refinados en Operaciones, Almacén y Planta.
- Gráfico de OEE acompañado por sus datos tabulados y método de cálculo.
- Revisión de notas pequeñas, acciones que podían desbordar y contraste de texto secundario. El token secundario sobre el fondo claro se ajustó de una relación calculada de 3,70:1 a 4,63:1; esto no constituye una certificación global de accesibilidad.
- Perfil, trayectoria, casos y mensajes principales sincronizados ES/EN.
- Identidad gráfica e imagen social renovadas.

## Correcciones de datos y estado

### Operaciones

El importador mantiene el informe vigente hasta que termina una nueva carga válida. Un Worker procesa la importación, comunica avance y admite cancelación. Sus cinco módulos de cálculo Python conservan exactamente el contenido del paquete original.

Una importación histórica ya no pierde prioridad por ser anterior al conjunto de demostración. Los datos ausentes de KG, histórico, presupuesto, aserrío y costos no se completan con información ficticia. El programa de demostración tampoco se hereda en una primera importación.

Se verificaron las ramas de éxito, cancelación, error del Worker y fallo de almacenamiento utilizando el código real en un entorno de ejecución controlado. La ejecución completa de Pyodide y la importación Excel con sus dependencias externas no se probó en un navegador real.

### Almacén

La carga inicial se deriva del KAN canónico. Se conciliaron los 162 SKU, sus cantidades, objetivos y factores de conversión, y se homologaron 131 fechas de última producción. La tabla original se conserva separadamente como referencia.

El estado local prevalece sobre la demostración: inventarios históricos, cantidades cero, ubicaciones vacías y espacios guardados vacíos no se reemplazan al iniciar. La actualización de una base anterior mantiene la confirmación explícita. Se restablecieron las confirmaciones originales de cambios e importaciones.

La correspondencia histórica entre canales/bodegas queda documentada en el código y su README. El conjunto de inventario incluye nueve máquinas; el análisis de producción abarca seis. No se presenta un alcance como si fuera el otro.

### Indicadores de portada

El resumen incluye fecha, condición sintética, corte, fórmulas y SHA-256 de su origen. No constituye una lectura en vivo del almacén ni un resultado profesional real. El corte es el 9 de octubre de 2026 y octubre permanece identificado como parcial.

La merma se calcula como merma / (producción + merma). El OEE de planta sigue el promedio mensual del modelo original; no se declara un recálculo a partir de tiempos agregados. La cobertura de inventario está expresada en kilogramos y no garantiza disponibilidad individual de cada SKU.

## Planta 3D

Se añadieron recorrido guiado de seis etapas, controles bilingües, transiciones de cámara suaves, zoom amortiguado, transición de iluminación y gestión de etiquetas. Las fichas representan valores ausentes mediante un guion y no mediante NaN.

La revisión del modelo en Node confirmó 1.966 mallas con la misma geometría y las mismas transformaciones que el original. La reutilización de recursos redujo las geometrías únicas de 1.725 a 354. Es una comprobación de estructura; no se midió una mejora de FPS en hardware real.

El modo de portada elimina controles y etiquetas, mantiene un fondo navy y muestra una deriva angular lenta. Oculta el plano exterior de césped para mejorar el encuadre, conservando el recinto y sus materiales. La ocultación del documento o del iframe cancela la animación y conserva el estado para reanudarla.

## Ampliación del perfil: inteligencia financiera

La cuarta experiencia conecta dos enfoques solicitados: gestión financiera empresarial y evaluación de proyectos. Mantiene los datos y el funcionamiento de las demos industriales y añade un caso propio de Maderas Demo, expresamente sintético y sin conexión a una contabilidad real.

### Diseño e interacción

La interfaz organiza cuatro vistas —Visión, Rentabilidad, Caja e Inversión— con jerarquía ejecutiva, superficies claras, azul tinta, acentos verde profundo y cobre. La presentación utiliza gráficos SVG calculados, tablas de respaldo, unidades explícitas y controles con estado accesible. El idioma se aplica a la interfaz y a los gráficos. Los selectores de período y los supuestos del proyecto actúan sobre el mismo motor que genera los indicadores.

Se extendieron las pestañas del portafolio, el contenedor de demos, los enlaces de casos relacionados, el sitemap y el HTML integral. En pantallas pequeñas, las cuatro perspectivas se organizan en dos columnas. La portada y las imágenes vectoriales de Finanzas se calculan desde la fuente financiera para conservar fidelidad numérica.

### Modelo empresarial

La base cubre enero–septiembre de 2026, con ingresos, costes variables y presupuesto de tres familias. El EBITDA descuenta el gasto operativo fijo; el resultado añade depreciación, gasto financiero e impuesto ilustrativo. Los márgenes de períodos agregados se calculan sobre sumas, sin promediar porcentajes mensuales.

El puente de EBITDA separa volumen, precio, coste variable unitario y OPEX fijo. La caja concilia saldo inicial, operación, inversión, financiación y saldo final. El método operativo ajusta resultado por depreciación y cambios de cuentas por cobrar, inventario y proveedores; intereses e impuesto se suponen pagados en el mes y se incluyen en operación. Es una simplificación gerencial documentada, no una declaración de cumplimiento contable integral.

### Evaluación del proyecto

Los flujos incrementales distinguen el desembolso inicial de los cierres anuales. El modelo incorpora CAPEX, ahorro, gasto incremental, depreciación lineal, impuesto supuesto sobre resultados positivos, capital de trabajo y residual neto de impuesto. Las pérdidas no originan créditos ni arrastre fiscal. Las tasas son proporciones; los importes, millones de CLP a precios reales, con tasa real de descuento.

El VAN descuenta cada flujo en su período. La TIR se publica cuando existe una raíz única para flujos con un solo cambio de signo; las series no convencionales o numéricamente indeterminadas devuelven un estado explicativo. La sensibilidad recalcula el VAN para combinaciones de ahorro y descuento. Los escenarios representan conjuntos de supuestos editables, no probabilidades ni resultados garantizados.

Las fórmulas, supuestos y referencias primarias se incluyen en `tools/finanzas/METODOLOGIA.md`. Referencias de apoyo: [Microsoft: VNA](https://support.microsoft.com/es-es/excel/functions/npv-function), [Microsoft: TIR](https://support.microsoft.com/es-es/excel/functions/irr-function) e [IFRS Foundation: IAS 7](https://www.ifrs.org/issued-standards/list-of-standards/ias-7-statement-of-cash-flows/). Se consultaron para verificar descuento, temporización y clasificación de flujos; no se adoptó ninguna tasa legal o de mercado.

## Edición portátil y mantenimiento

El HTML integral incorpora las diez páginas de contenido ES/EN, las cuatro demos, las imágenes y cuatro planillas XLSX. Sus enlaces internos, historial, apertura en otra pestaña, parámetros de las demos y descargas se resuelven dentro de la edición portátil.

Se agregaron generadores reproducibles del almacén y del archivo integral, que faltaban en el paquete original. La construcción habitual no requiere descargar paquetes. El código fuente contiene las plantillas de interfaz, los datos canónicos, los generadores y las herramientas de verificación.

La distribución web mantiene robots, sitemap, canonical, idiomas alternativos y metadatos sociales. El origen público es configurable y conserva essmor.com como valor predeterminado para el paquete exportado.

### Entrega modular y carga diferida

La solicitud de separar los HTML se resuelve con una edición principal de archivos independientes: `index.html`, cuatro demos y páginas de casos ES/EN, acompañados por estilos, scripts, imágenes y planillas. El exportador convierte los enlaces internos en relativos e incorpora un resolver de recursos por documento; no carga fragmentos mediante `fetch`, de modo que los recursos incluidos no dependen de un servidor para su resolución local.

La portada no contiene los payloads de las demos. Su escena decorativa espera el inicio diferido y las aplicaciones se abren al solicitarlas. Las aplicaciones ya abiertas conservan sus datos e importaciones y reciben señales de pausa al ocultarse.

Dentro de Finanzas, la primera vista dibuja únicamente la visión ejecutiva. Las demás preparan sus gráficos al abrirse, con invalidación de caché cuando cambian período o idioma. La matriz de sensibilidad se difiere hasta la vista Inversión. La impresión prepara las cuatro vistas completas y fija los valores objetivo de las animaciones; la exportación JSON obtiene el modelo vigente sin depender de los SVG visibles.

Separar archivos reduce el tamaño del documento de entrada y evita analizar todas las demos al inicio. No constituye por sí solo una medición de tiempo de carga, memoria o FPS: estos dependen del navegador y del dispositivo. Se conserva también el HTML integral como alternativa de transporte.

## Alcance de la verificación

La edición final completó estas verificaciones sin fallos:

| Área | Comprobaciones | Alcance |
|---|---:|---|
| Sitio y HTML integral | 2.869 | Once HTML del sitio, diez rutas archivadas, referencias, datos, propuestas IA ES/EN y runtime del empaquetado |
| Movimiento e interacción | 260 | Conserva los 145 contratos anteriores; añade 114 del mapa IA ES/EN y uno de identidad del JavaScript emitido |
| Modelo financiero | 948 | Identidades de gestión, conciliación, VAN, TIR, recuperación, validación y escenarios |
| Interfaz financiera | 170 | HTML/JS emitidos: vistas por demanda, supuestos, sensibilidad, estado, temas, idioma, pausa y preparación de impresión |
| Edición modular | 2.951 | Rutas de disco y subcarpetas, enlaces, recursos, datos, scripts y comparación de tamaño con el integral |

Las pruebas de integridad de Operaciones y Almacén también finalizaron correctamente. Se conserva el reporte de 41 comprobaciones del refinamiento anterior del motor 3D, cuyo código no se modificó en esta edición. Los recuentos describen contratos automatizados; no equivalen a sesiones independientes en navegador.

El HTML de entrada modular ocupa 75.854 bytes, frente a 12.993.966 bytes del integral. La comparación se limita a esos documentos: el modular conserva los recursos y demos como archivos separados y no implica una reducción medida de tiempo de renderizado o FPS.

Se verificaron compilación, sintaxis, estructura HTML, rutas locales, fragmentos, referencias de accesibilidad, series de gráficos, tablas, métricas, integridad de archivos y comportamiento lógico del empaquetador. Las comprobaciones de datos comparan el producto con su fuente canónica; las de importación y restauración ejecutan las ramas reales en VM.

Las portadas SVG de Finanzas ES/EN y la imagen social se rasterizaron e inspeccionaron como imágenes estáticas. La inspección visual e interacción completa en navegador no se realizaron: el flujo Sites de este entorno exige un controlador de navegador que no está disponible. Por ese motivo, no se afirma una auditoría visual final, conformidad integral WCAG, pruebas táctiles ni mediciones reales de WebGL/FPS. Los JSON de verificación incluidos describen las pruebas efectivamente ejecutadas.

## Conectividad y funciones pendientes de integración externa

La consulta base se apoya en recursos embebidos. Pyodide y sus paquetes de análisis se descargan al reimportar; PDF conserva sus bibliotecas externas. Esas funciones requieren conexión cuando sus recursos no están en caché. Los tipos de letra disponen de alternativas del sistema.

La web y sus casos son bilingües. La planta incorpora interfaz y recorrido ES/EN, y el caso financiero dispone de interfaz completa en ambos idiomas. Las demos de Operaciones y Almacén conservan su vocabulario operacional en español. IA y Power BI se presentan como capacidades o líneas futuras según corresponda, sin simular servicios que no están conectados.

Las capturas de los casos industriales proceden del material original. El caso financiero presenta una composición SVG calculada con el mismo modelo de la aplicación; no se identifica como captura del navegador. Al abrir cada experiencia se utiliza la demo reconstruida.
