# ESSMOR · Gino Espinosa

> **Nota:** todos los datos, la planta y las cifras de las demostraciones son sintéticos.

Sitio de Gino Espinosa orientado a la implementación de IA en los procesos del negocio. Conecta ingeniería, datos y automatización con siete áreas de aplicación, un método de implementación y cuatro demostraciones analíticas funcionales sobre una planta maderera ficticia. La identidad visual y el contenido están disponibles en español e inglés.

## Qué contiene

- Sitio principal en español e inglés: procesos, casos, implementación, perfil y contacto.
- Explorador interactivo de siete áreas: operaciones, finanzas, logística, proyectos, comercial, personas y conocimiento, y gestión documental.
- Método de implementación en cinco etapas, desde diagnóstico hasta seguimiento; extensión de IA propuesta para cada caso existente.
- Plataforma de Operaciones: OEE, merma, bitácora, programación, inventario y análisis relacionados.
- Almacén virtual de madera: demo precargada, tres naves, bodega y patios de acuerdo con el modelo de Planta 3D; inventario por ubicación, conteos físicos, importación y respaldos.
- Planta 3D: navegación, selección de equipos, recorrido guiado y modo de portada.
- Inteligencia financiera: rentabilidad y presupuesto, conciliación de caja y evaluación de inversiones con VAN, TIR, recuperación y sensibilidad.
- Edición modular con `index.html` ligero, cuatro demos HTML independientes, diez rutas ES/EN y recursos separados.
- HTML integral portátil opcional con las mismas rutas, demos, imágenes y cuatro planillas XLSX de ejemplo.

Las aplicaciones de IA son propuestas de implementación: requieren preparar fuentes, conectar un modelo y validar sus resultados. Los indicadores sugeridos se acordarían en un piloto; no representan mejoras ya obtenidas. Las demos disponibles calculan y visualizan datos, sin un servicio de IA conectado.

La empresa, el inventario y los indicadores operacionales de demostración son sintéticos. Las cifras de la trayectoria profesional proceden del material suministrado y se presentan separadamente. El teléfono de contacto se publica por decisión del autor.

## Abrir y editar

La entrega principal es **`essmor-modular.zip`**. Descomprima la carpeta completa y abra `index.html` en un navegador con JavaScript habilitado. Conserve las subcarpetas: las demos, los estilos, los scripts, las imágenes y las planillas se cargan como archivos separados. Las rutas relativas permiten navegar entre inicio, casos e idiomas desde disco o desde un servidor estático.

La edición opcional `essmor-completo-pro.html` reúne la misma experiencia en un solo archivo para transportarla con facilidad. Su tamaño inicial es mayor porque incorpora todas las demos y los recursos. La edición modular evita esa carga conjunta.

Para editar el proyecto, use el código de este directorio. La compilación normal requiere Node.js 18 o posterior y no instala dependencias:

```bash
npm run build
```

El resultado se genera en `dist/`. Las rutas del sitio preparado para hosting son absolutas; para una prueba local, use el servidor incluido:

```bash
npm run dev
```

Abra la dirección local que imprime el comando. El servidor usa únicamente módulos de Node.js y escucha en el equipo local.

### Reconstrucción completa

Se necesita Python 3.10 o posterior, sin paquetes adicionales para ensamblar los datos ya incluidos:

```bash
npm run build:all
npm run modular
npm run bundle
```

El primer comando reconstruye la identidad SVG, planta, almacén/Operaciones, Finanzas y sitio, en ese orden. `npm run modular` genera `entrega/essmor-modular/`; `npm run bundle` genera la edición opcional `entrega/essmor-completo-pro.html`. El ensamblaje predeterminado no regenera la simulación ni descarga paquetes. La regeneración estadística original sigue disponible por separado y requiere sus dependencias de análisis.

### Verificación

```bash
python3 tools/validate_site.py
python3 tools/validate_site.py --bundle entrega/essmor-completo-pro.html
node tools/verify_motion.mjs
python3 tools/operaciones/verify_integrity.py
node tools/operaciones/verify_wood_layout.mjs
node tools/planta3d/verify_refinement.mjs
node tools/finanzas/verify_model.mjs
node tools/finanzas/verify_integration.mjs
node tools/verify_modular.mjs entrega/essmor-modular
```

Comprueba HTML, rutas, fragmentos, referencias ARIA, sintaxis JavaScript, correspondencia entre series visibles y fuentes y funcionamiento lógico del empaquetador mediante Node. Esta comprobación no equivale a una validación visual, táctil o de WebGL en un navegador real.

### Marca, render y procesos refinados

El símbolo es la construcción áurea: un rectángulo de proporción 1:1,618 subdividido en cuadrados (cuadrícula de ingeniería) y la espiral áurea en dorado (#d8b878, `--essmor-mark-accent`), con trazo fino (1,54; compacto 3,92), que termina en un punto focal. Precisión, crecimiento y foco. `src/brand-symbol.mjs` calcula la geometría y exporta un corte de exhibición (6 celdas, trazo fino) y uno compacto (3 celdas, trazo grueso) para cabecera, demos y favicon. Animación: la cuadrícula se arma celda a celda, la espiral se dibuja hacia adentro al llegar al centro el punto focal brilla en dorado durante 1 s y se apaga (≈2,9 s, una vez, en cabecera y perfil); al pasar el cursor sobre la marca la espiral se redibuja. Se omite con movimiento reducido o pausa.

La geometría se edita en `src/brand-symbol.mjs`; `node tools/build_brand.mjs` actualiza el SVG distribuido, el favicon y la tarjeta social vectorial. Si cambia esta última, actualice también su raster con `inkscape public/img/og.svg --export-type=png --export-filename=public/img/og.png --export-width=1200 --export-height=630` antes de compilar. El PNG final se conserva en el repositorio, por lo que la construcción habitual no necesita Inkscape.

La metodología enlaza sus cinco etapas y anima la apertura, el cierre y las inversiones de movimiento. El cambio entre experiencias incorpora fundido y ajuste progresivo de altura sin descartar datos cargados.

El visor incorpora iluminación de relleno, contraluz, sombras ajustadas al encuadre y resolución adaptativa. La cámara conserva continuidad al cambiar de destino y el flujo de madera suaviza su orientación en los cambios de tramo. Sectores, estaciones y tarjeta guiada comparten un diseño más fino. Se preservan la planta, sus materiales y los datos originales. La pausa y el movimiento reducido se aplican a estas mejoras.

Los verificadores de interacción y movimiento ejecutan el código real en Node con sustitutos del DOM y del renderer. El mapa de IA permite recorrer las áreas con ratón o teclado y retoma las transiciones interrumpidas desde su estado visible. No miden calidad visual ni rendimiento gráfico real. El detalle y los límites se encuentran en `REVISION_TECNICA.md`.

## Dónde se edita

| Archivo o carpeta | Responsabilidad |
|---|---|
| `src/content.mjs` | Perfil, trayectoria, casos y contenido principal ES/EN |
| `build.mjs` | Plantillas, microtextos de interfaz pareados ES/EN, datos de portada y metadatos |
| `src/assets/site.css` | Identidad visual, adaptación a pantallas, estados, impresión y movimiento reducido |
| `src/brand-symbol.mjs` | Geometría del símbolo áureo (cortes de exhibición y compacto), reutilizable y sin IDs compartidos |
| `src/assets/brand.css` | Tamaños, oro y animación breve de la marca en el sitio y las demos |
| `tools/build_brand.mjs` | Generación de SVG, favicon y tarjeta social a partir del mismo símbolo |
| `public/img/essmor-symbol.png` | Render dorado transparente, 1320 × 1191 px, refinado a partir de la referencia |
| `src/ai-processes.mjs` | Aplicaciones propuestas de IA ES/EN; mapa de siete áreas y contenido de ampliación para cada caso |
| `src/warehouse-preview.mjs` | Portadas SVG ES/EN calculadas con el inventario y la geometría canónicos del almacén |
| `src/finance-preview.mjs` | Vista previa y portadas SVG calculadas con el mismo modelo financiero |
| `src/assets/site.js` | Navegación, tema, pestañas, apertura integrada y ciclo de vida de demos |
| `tools/modular.mjs` | Entrega en archivos separados, enlaces relativos y resolución de demos desde disco o hosting |
| `tools/bundle.mjs` | Edición portátil, rutas, imágenes, demos Blob y descargas embebidas |
| `tools/operaciones/` | Plantillas editables, importación en Worker y ensamblaje de Operaciones/Almacén |
| `tools/finanzas/` | Datos, motor financiero, interfaz ES/EN, ensamblaje, metodología y verificación |
| `tools/planta3d/` | Modelo y motor 3D, interfaz, recorrido guiado y ensamblaje |
| `tools/operaciones/data/` | Datos sintéticos canónicos y fuentes preservadas |
| `public/data/showcase.json` | Resumen para portada con fecha, fórmulas y procedencia |
| `public/demos/datos/` | Cuatro planillas originales de ejemplo |
| `public/img/og.svg` | Imagen social vectorial editable; su PNG acompaña al sitio |

Los HTML de `public/demos/` se generan desde sus plantillas. Para futuras modificaciones, edite las plantillas y vuelva a construir.

## Datos y estado local

La base inicial del almacén se deriva del mismo KAN usado por Operaciones. Se conservan los 162 SKU y los factores de conversión. El informe registra seis máquinas en el análisis de producción, mientras el inventario abarca nueve; son alcances diferentes.

Los inventarios importados desde Excel, tablas o respaldos prevalecen, incluidos sus ceros y ubicaciones vacías. El arranque carga el escenario de madera en un espacio vacío sin fuente y actualiza únicamente una demo incluida anterior reconocible. El marcador del escenario conserva los ajustes posteriores. Un respaldo con geometría antigua mantiene sus coordenadas y clasificación exterior de 3G/AM. Al importar datos propios, no se rellenan módulos ausentes con datos sintéticos; el último reporte reemplaza stock, Kanban, categorías y fechas, sin sumarlos a datos anteriores.

El conjunto de demostración tiene corte al 9 de octubre de 2026; octubre es parcial. El OEE y sus ponderaciones conservan la metodología del informe original. La cobertura agregada está calculada en kilogramos y no garantiza disponibilidad de cada SKU. El detalle de las fórmulas está en `showcase.json` y `tools/operaciones/README_ESSMOR.md`.

## Almacén de madera: escenario de demostración

`tools/operaciones/derive_warehouse.py` conserva la API `derive()` y añade `derive_demo()`. El inventario procede de `data/demo.json` (KAN); la definición física y los supuestos están en `data/warehouse-demo-layout.json`. El ensamblador incorpora el escenario como `INCLUDED_WOOD_DEMO` tanto en el almacén independiente como en el almacén de Operaciones. El constructor de portadas lee ese mismo objeto compilado; no mantiene otra tabla de existencias.

El escenario contiene **162 SKU, 117 con stock y 45 en cero; 92.619 piezas y 817.989,43 kg**, todos asignados. Las cuotas se reparten en piezas enteras y los kilos se calculan con el factor canónico de cada artículo. Los canales de stock del reporte siguen siendo atributos del inventario y no se interpretan como coordenadas físicas.

| Sector | Huella del modelo | Uso en la demostración |
|---|---|---|
| Nave 1 | 52 × 38 m | Cepillado CP1 y CP2 |
| Nave 2 | 52 × 42 m | Molduras, revestimientos, finger-joint y reaserrado |
| Nave 3 | 42 × 44 m | Laminado LA1 y dimensionado DI1 bajo cubierta |
| Bodega AM | 42 × 36 m | Productos terminados y preparación de despacho |
| Patio Cordillera PC | 52 × 26 m | Tablas y paquetes, acopio temporal con protección prevista |
| Patio Humedal PH | 42 × 26 m | Madera impregnada y polines |
| Reserva OX | 22 × 18 m | Segregación, sin existencias inventadas |

Los centros y separaciones siguen `tools/planta3d/engine.js`: calles de 6 m y frente de patios de 7 m. El pasillo interior de 6 m es una propuesta gráfica editable. N1/N2/N3/AM se contabilizan bajo cubierta; PC/PH/OX, como patios. PC conserva la protección temporal indicada en el escenario; no se deduce humedad para RE1.

Las piezas macizas, tablas, molduras, vigas y polines se dibujan con colores de madera y longitudes acotadas por el catálogo. Sus paquetes y alturas son esquemáticos; no representan una cubicación ni una altura segura. La configuración impide huellas superpuestas, invasión de calles y pasillos interiores que no caben. Mantiene el formato de patio v1 para respaldos anteriores y utiliza v2 para los acopios PC/PH de lado a lado. Las capacidades y conteos físicos no se completan artificialmente.

El botón de demostración abre temporalmente el mismo inventario y reparto, conserva el trabajo previo y lo restituye al salir. La entrada vacía con error de recuperación no se sustituye. El formulario de traslado interpreta las toneladas como toneladas: 1,25 t representa 1.250 kg.

## Inteligencia financiera

Abra la cuarta experiencia del portafolio o `/demos/finanzas.html`. El parámetro `?lang=en` activa la interfaz en inglés. El caso aporta una base verificable de control de gestión y evaluación de proyectos; el sitio explica por separado cómo ampliarlo con asistencia de IA para interpretar variaciones y documentar escenarios.

- **Visión:** ingresos, EBITDA, margen, presupuesto y evolución mensual.
- **Rentabilidad:** estado de resultados, contribución por familia y puente de desviación de EBITDA mediante volumen, precio, coste variable y gasto fijo.
- **Caja:** conciliación entre saldo inicial y final; flujos operativos, inversión y financiación, con movimientos de cuentas por cobrar, inventario y proveedores.
- **Inversión:** supuestos editables de CAPEX, ahorro, OPEX incremental, tasa real de descuento, horizonte, impuesto ilustrativo, residual y capital de trabajo; VAN, TIR, recuperación y sensibilidad.

La base empresarial cubre **enero–septiembre de 2026**, como histórico sintético cerrado. No incluye un octubre completo ni se actualiza con el inventario importado. Se vincula conceptualmente a ESS, sin conexión a un ERP ni a una contabilidad real. Las cantidades monetarias se expresan en **MM CLP: millones de pesos chilenos**; los volúmenes de las familias se expresan en m³.

El simulador utiliza flujos de un proyecto independientes de la serie empresarial. Sus precios y su tasa de descuento son reales; el crecimiento del ahorro representa eficiencia o volumen, no inflación. Incluye el desembolso inicial, depreciación, impuesto supuesto, recuperación del capital de trabajo y venta final neta de impuesto. Las limitaciones y fórmulas se explican dentro de la demo y en `tools/finanzas/METODOLOGIA.md`.

Los controles recalculan el modelo sin descargas ni llamadas de red. Cada vista prepara sus gráficos al abrirse y conserva el resultado; cambiar período o idioma marca las demás para actualizarse cuando se visiten. La matriz de sensibilidad se calcula al usar Inversión. La impresión prepara las cuatro vistas completas antes de generar el reporte. La impresión usa el navegador y recoge el período y los supuestos vigentes. La preservación local de escenarios depende de que el navegador permita almacenamiento. Las cifras de portada y los SVG del caso se generan desde el mismo motor para evitar discrepancias entre presentación y aplicación.

## Interacción y conectividad

El portafolio y las demos consultan sus datos base desde los recursos incluidos. Las fuentes tipográficas web son opcionales y disponen de alternativas del sistema. La primera reimportación de Excel descarga el motor Pyodide y sus paquetes desde CDN; la exportación PDF conserva las bibliotecas externas originales. Esas operaciones requieren conexión cuando sus recursos no están disponibles en caché.

El visor 3D necesita un navegador y un dispositivo que admitan WebGL. La portada utiliza primero una imagen y difiere la carga del modelo hasta un momento de inactividad del navegador. Mantiene la imagen en pantallas pequeñas, con movimiento reducido o cuando el modelo no está disponible. Los motores pausan su actividad al ocultarse. Los iframes cargados se conservan al alternar demos para evitar perder las importaciones de la sesión.

Las demos operacionales principales conservan su interfaz en español. El portafolio, los casos y la navegación exterior están en ES/EN; la planta 3D incorpora controles y recorrido guiado bilingües, y Finanzas dispone de interfaz ES/EN. No se declara traducido un módulo que todavía conserve textos en español.

Las publicaciones de IA y Power BI siguen identificadas como líneas futuras. Las integraciones originales dependientes de un anfitrión compatible no se presentan como servicios activados en el sitio estático.

## Hosting

La configuración estándar conserva el dominio `https://essmor.com`. Se puede cambiar el origen durante la compilación mediante la variable de entorno `SITE_URL`. Esto actualiza canonical, Open Graph, robots y sitemap.

Para Cloudflare Pages u otro hosting estático:

- Comando de compilación: `npm run build`.
- Carpeta de salida: `dist`.
- Conservar las rutas de carpetas y todos los recursos del ZIP del sitio.

Operaciones y Planta 3D conservan imágenes del material de origen. Las portadas de Almacén y Finanzas son composiciones SVG calculadas e identificadas como vistas de sus modelos; la interacción abre las aplicaciones reconstruidas. El nuevo identificador gráfico y la imagen social se incluyen en SVG y PNG.


## Formulario de consultas

La sección Conversemos envía cada consulta a `gi.espinosa.m@gmail.com` mediante FormSubmit (`https://formsubmit.co/ajax/<correo>`), sin servidor propio. La primera consulta real dispara un correo de activación de FormSubmit que hay que confirmar una vez; desde entonces llegan todas. Incluye validación en línea, campo trampa contra spam (`_honey`), respuesta preferida (correo, WhatsApp o llamada) y, si el servicio no responde, abre el correo del visitante con el mensaje ya redactado. Para ocultar el correo en el código se puede reemplazar por el alias aleatorio que entrega FormSubmit tras la activación (`config.contact.endpoint` en `build.mjs`).

## Tipografía, imágenes sociales y cabeceras

- Fuentes alojadas en `public/fonts/` (DM Sans, Manrope y Fraunces itálica, variables, latin + latin-ext, licencia SIL OFL 1.1), declaradas en `src/assets/fonts.css` con una regla por archivo y precarga de DM Sans y Manrope. El sitio no depende de Google Fonts y el HTML integral las incrusta.
- Imágenes para redes por caso y por idioma en `public/img/og-<caso>[-en].jpg`. Se regeneran con `npm run build && npm run og` (requiere Playwright con Chromium; ruta configurable con `ESSMOR_PLAYWRIGHT`).
- Imágenes fijas de la planta en WebP (`public/img/planta-3d.webp`: póster del hero, vista con movimiento reducido y portada del caso; `planta-3d-recorrido.webp` y `planta-3d-detalle.webp`), renderizadas con el mismo motor 3D y codificadas por Chromium: `npm run still` y luego `npm run og`.
- Analítica predictiva (sección 04 de la portada): `tools/predictiva/build.py` genera ventas mensuales sintéticas de ESS, ajusta SARIMA(1,1,1)(0,1,1)12 con statsmodels (proyección a 12 meses, bandas de 80 % y 95 %, backtest de 6 meses con MAPE) y ajusta Weibull por máquina con scipy sobre fallas sintéticas. El resultado queda versionado en `src/data/predictiva.json`; el build del sitio sólo lo lee, y el navegador calcula la probabilidad condicional de falla para el horizonte elegido. Regenerar con `npm run predictiva` (requiere numpy, pandas, scipy y statsmodels).
- Motor 3D (`tools/planta3d/engine.js`): iluminación basada en imagen (cielo procedural con PMREM), sombras de contacto instanciadas, follaje con viento en el vertex shader, humo y vapor con sprites, vehículos sobre curvas suaves y, sólo en el hero de escritorio, desenfoque de miniatura (tilt-shift) en dos pasadas. El detalle visual usa un generador aleatorio propio para no alterar la ubicación de la planta.
- `public/_headers`: HTML, CSS, JS y demos se revalidan en cada visita; fuentes con caché de un año (nombre con hash); imágenes y planillas, una hora. Incluye HSTS, `X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'` y `noindex` para demos y hosts `*.pages.dev`.
- Servicios: sección `#servicios` con tres formatos (diagnóstico, piloto, implementación); cada enlace preselecciona el tema en el formulario. Duraciones referenciales, editables en `services()` de `build.mjs`.
- Modo oscuro: sigue la preferencia del sistema si el visitante no eligió uno.
- GitHub Actions (`.github/workflows/check.yml`): compila, corre el validador y la verificación de movimiento en cada push.
- Formulario: aviso de privacidad visible; `PERSON.formAlias` en `src/content.mjs` acepta el alias de FormSubmit para no exponer el correo en el código.

## CV en PDF

`npm run cv` genera `cv/gino-espinosa-cv.pdf` y `cv/gino-espinosa-cv-en.pdf` (A4, una página) a partir de `src/content.mjs`. La carpeta `cv/` está fuera de `public/` y en `.gitignore`: el CV se comparte en privado a solicitud y no se publica en el sitio. Requiere el sitio compilado y Playwright (`ESSMOR_PLAYWRIGHT` si no se resuelve). Volver a generarlo cuando cambie la trayectoria, los resultados o las herramientas.

## Capa inmersiva de la portada

- **Recorrido** (`#recorrido`): la planta 3D (`planta-3d.html?hero=1&tour=1`) queda fija mientras las paradas avanzan con el scroll; cada parada envía `essmor:focus` con su área y muestra un dato del caso. Los botones sobre la planta saltan a su parada.
- **Pregúntale a la planta**: respuestas preparadas desde `public/data/showcase.json` y el motor financiero (`src/immersive.mjs`), resueltas por palabras clave en el navegador; no hay modelo de lenguaje conectado.
- **Simuladores** (`#simulador`): OEE (disponibilidad × rendimiento × calidad, producción escalada con el OEE) e inversión con `tools/finanzas/model.js`, el mismo motor de la demo de Finanzas (copiado a `/assets/finance-model.js`).
- **Luz, inclinación y vista en vivo**: luz que sigue al puntero, inclinación de cámara (`essmor:tilt`) por puntero o giroscopio, y la Planta 3D en vivo al pasar el puntero por su caso.
- **Sonido ambiente**: botón en la cabecera, apagado por defecto, sintetizado con Web Audio.

Todo respeta movimiento reducido y la pausa del sitio; en conexiones con ahorro de datos o equipos modestos, el recorrido usa la imagen fija.

## Licencia

MIT para el código. Ver [LICENSE](LICENSE). Quedan excluidos de la licencia los logos y marcas de terceros (`public/img/clientes/`), las capturas de SONAC (`public/img/casos/`) y el contenido personal y biográfico del autor.
