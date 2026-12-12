import { BRAND_SYMBOL_PATHS } from './brand-symbol.mjs';
/**
 * A static editorial view of the warehouse's declared synthetic scenario.
 * Geometry and quantities come from derive_demo(); bundle counts are schematic.
 * This is a model illustration, never a screenshot or a capacity calculation.
 */

const escapeXml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
}[char]));

const COPY = {
  es: {
    title: 'Cada paquete, en su lugar.',
    subtitle: 'Un inventario de madera conectado con el proceso de la planta.',
    category: 'ALMACÉN VIRTUAL',
    mapTitle: 'ACOPIOS Y DESPACHO',
    mapType: 'PLANO ISOMÉTRICO',
    total: 'EXISTENCIAS DE DEMOSTRACIÓN',
    sku: 'SKU en catálogo',
    stockSku: 'con stock',
    distribution: 'DISTRIBUCIÓN POR ÁREA',
    reserve: 'RESERVA',
    empty: 'Sin lote asignado',
    units: 'piezas',
    north: 'N',
    legendPC: 'PC · Paquetes de madera',
    legendPH: 'PH · Impregnados y polines',
    legendOX: 'OX · Segregación disponible',
    note: 'Vista del modelo logístico · Datos sintéticos',
    scaleNote: 'Paquetes esquemáticos. Dimensiones del modelo de planta.',
    zeroNote: 'OX se conserva sin existencias:',
    zeroNote2: 'el inventario no identifica lotes con mancha azul.',
    source: 'Inventario canónico ·',
    areaNames: {
      n1: 'Cepillado', n2: 'Moldurado y FJ', n3: 'Laminado y corte',
      am: 'Bodega y despacho', pc: 'Patio Cordillera', ph: 'Patio Humedal', ox: 'Segregación'
    },
    mapNames: {
      n1: 'N1 · CEPILLADO', n2: 'N2 · MOLDURADO', n3: 'N3 · LAMINADO',
      am: 'BODEGA / DESPACHO', pc: 'PC · MADERA', ph: 'PH · IMPREGNADOS', ox: 'OX'
    }
  },
  en: {
    title: 'Every bundle, in its place.',
    subtitle: 'A timber inventory connected to the plant production flow.',
    category: 'VIRTUAL WAREHOUSE',
    mapTitle: 'STORAGE AND DISPATCH',
    mapType: 'ISOMETRIC PLAN',
    total: 'DEMONSTRATION INVENTORY',
    sku: 'catalog SKUs',
    stockSku: 'in stock',
    distribution: 'INVENTORY BY AREA',
    reserve: 'RESERVED',
    empty: 'No lot assigned',
    units: 'pieces',
    north: 'N',
    legendPC: 'PC · Timber bundles',
    legendPH: 'PH · Treated timber and posts',
    legendOX: 'OX · Available segregation area',
    note: 'Logistics model view · Synthetic data',
    scaleNote: 'Schematic bundles. Dimensions from the plant model.',
    zeroNote: 'OX remains empty:',
    zeroNote2: 'the inventory identifies no blue-stained lots.',
    source: 'Canonical inventory ·',
    areaNames: {
      n1: 'Planing', n2: 'Moulding and FJ', n3: 'Glulam and cutting',
      am: 'Warehouse and dispatch', pc: 'Cordillera yard', ph: 'Humedal yard', ox: 'Segregation'
    },
    mapNames: {
      n1: 'N1 · PLANING', n2: 'N2 · MOULDING', n3: 'N3 · GLULAM',
      am: 'WAREHOUSE / DISPATCH', pc: 'PC · TIMBER', ph: 'PH · TREATED TIMBER', ox: 'OX'
    }
  }
};

const COLORS = {
  n1: { floor: '#e3e9e1', edge: '#89a091', dot: '#72927c', wood: '#d5b585', side: '#99754c' },
  n2: { floor: '#e3e8e2', edge: '#94a89c', dot: '#4c897d', wood: '#c9a16e', side: '#8d6741' },
  n3: { floor: '#e9e5dc', edge: '#aaa08d', dot: '#bc915f', wood: '#cea26a', side: '#956b3d' },
  am: { floor: '#dce6de', edge: '#92a59a', dot: '#416c66', wood: '#dfd9c7', side: '#929b8c' },
  pc: { floor: '#e5dac0', edge: '#b1a384', dot: '#b69a67', wood: '#d1b17d', side: '#9b7a4b' },
  ph: { floor: '#dae2ca', edge: '#9baa88', dot: '#85995e', wood: '#a1ae80', side: '#70825c' },
  ox: { floor: '#ece2d9', edge: '#b99c87', dot: '#b18a70', wood: '#cbb69c', side: '#9c8165' }
};

function readScenario(scenario) {
  if (!scenario?.synthetic || !scenario.summary || !scenario.layout) {
    throw new TypeError('renderWarehouseCover requiere el escenario sintético completo de derive_demo().');
  }
  const { summary, layout } = scenario;
  for (const key of ['totalKg', 'totalUnits', 'skuCount', 'stockSkuCount']) {
    if (!Number.isFinite(summary[key]) || summary[key] < 0) throw new TypeError(`Resumen de almacén inválido: ${key}.`);
  }
  const zones = new Map((summary.zones || []).map(zone => [zone.key, zone]));
  for (const key of ['n1', 'n2', 'n3', 'am', 'pc', 'ph', 'ox']) {
    if (!zones.has(key) || !Number.isFinite(zones.get(key).kg) || zones.get(key).kg < 0) {
      throw new TypeError(`Falta un total válido para el área ${key}.`);
    }
  }
  const footprints = {};
  for (const key of ['n1', 'n2', 'n3', 'am', 'patio', 'ox']) {
    const dim = layout.dimensions?.[key];
    const center = layout.plantModel?.positions?.[key];
    if (!dim || !center || ![dim.largo, dim.ancho, center.x, center.z].every(Number.isFinite) || dim.largo <= 0 || dim.ancho <= 0) {
      throw new TypeError(`Falta la geometría del área ${key}.`);
    }
    footprints[key] = { x: center.x - dim.largo / 2, z: center.z - dim.ancho / 2, l: dim.largo, d: dim.ancho };
  }
  const patio = layout.patioPlan;
  if (patio?.version !== 2 || (patio.splitAxis || patio.axis) !== 'x') {
    throw new TypeError('La portada requiere el plano lateral PC/PH de versión 2.');
  }
  for (const [key, source] of [['pc', patio.upper], ['ph', patio.lower]]) {
    if (!source || ![source.x, source.z, source.largo, source.fondo].every(Number.isFinite)) {
      throw new TypeError(`Falta la geometría del patio ${key}.`);
    }
    footprints[key] = {
      x: footprints.patio.x + source.x, z: footprints.patio.z + source.z,
      l: source.largo, d: source.fondo
    };
  }
  return { summary, layout, zones, footprints };
}

/**
 * SVG coordinates are one affine projection of the source model in metres.
 * Fit derives from those coordinates; no area is enlarged to carry its label.
 */
function createProjector(footprints) {
  const raw = (x, z, height = 0) => [x * 1.60 - z * .52, x * .095 + z * .97 - height * 1.30];
  const points = Object.entries(footprints).filter(([key]) => key !== 'patio').flatMap(([, a]) => [
    raw(a.x, a.z), raw(a.x + a.l, a.z), raw(a.x + a.l, a.z + a.d), raw(a.x, a.z + a.d)
  ]);
  const minX = Math.min(...points.map(p => p[0])), maxX = Math.max(...points.map(p => p[0]));
  const minY = Math.min(...points.map(p => p[1])), maxY = Math.max(...points.map(p => p[1]));
  const bounds = { x: 142, y: 361, width: 860, height: 438 };
  const scale = Math.min(bounds.width / (maxX - minX), bounds.height / (maxY - minY));
  const dx = bounds.x + (bounds.width - (maxX - minX) * scale) / 2 - minX * scale;
  const dy = bounds.y + (bounds.height - (maxY - minY) * scale) / 2 - minY * scale;
  const project = (x, z, height = 0) => {
    const [px, py] = raw(x, z, height);
    return [px * scale + dx, py * scale + dy];
  };
  return project;
}

function mapIllustration(lang, scenarioData, format) {
  const copy = COPY[lang], { layout, zones, footprints } = scenarioData;
  const p = createProjector(footprints);
  const point = value => value.map(n => n.toFixed(2)).join(',');
  const polygon = (points, attrs) => `<polygon points="${points.map(point).join(' ')}" ${attrs}/>`;
  const line = (from, to, attrs) => `<path d="M${point(from)}L${point(to)}" ${attrs}/>`;
  const face = (x, z, l, d, y = 0) => [p(x, z, y), p(x + l, z, y), p(x + l, z + d, y), p(x, z + d, y)];
  const text = (x, z, y, content, attrs = '') => {
    const [px, py] = p(x, z, y);
    return `<text x="${px.toFixed(2)}" y="${py.toFixed(2)}" text-anchor="middle" ${attrs}>${escapeXml(content)}</text>`;
  };
  const prism = (x, z, l, d, height, top, side, stroke = '#7d8c80') => {
    const base = face(x, z, l, d), upper = face(x, z, l, d, height);
    return polygon([base[1], base[2], upper[2], upper[1]], `fill="${side}" stroke="${stroke}" stroke-width=".45"`)
      + polygon([base[2], base[3], upper[3], upper[2]], `fill="${side}" stroke="${stroke}" stroke-width=".45"`)
      + polygon(upper, `fill="${top}" stroke="${stroke}" stroke-width=".5"`);
  };

  function bundle(x, z, l, d, height, color, style) {
    let svg = prism(x, z, l, d, height, color.wood, color.side, '#807557');
    for (const fraction of [.22, .45, .69]) {
      svg += line(p(x + .1, z + d * fraction, height + .02), p(x + l - .1, z + d * fraction, height + .02),
        'fill="none" stroke="#6e613e" stroke-opacity=".36" stroke-width=".6"');
    }
    for (const fraction of [.26, .74]) {
      svg += line(p(x + l * fraction, z, height + .04), p(x + l * fraction, z + d, height + .04),
        `fill="none" stroke="${style === 'wrapped' ? '#668674' : '#647363'}" stroke-width="1.4"`);
      svg += line(p(x + l * fraction, z + d, height), p(x + l * fraction, z + d, 0),
        'fill="none" stroke="#66715b" stroke-width="1"');
    }
    if (style === 'beam') {
      for (const fraction of [.3, .6]) svg += line(p(x, z + d, height * fraction), p(x + l, z + d, height * fraction),
        'fill="none" stroke="#e9c78f" stroke-opacity=".6" stroke-width=".6"');
    }
    if (style === 'round') {
      for (let row = 0; row < 2; row++) for (let col = 0; col < 4; col++) {
        const [cx, cy] = p(x + l + .03, z + d * (.13 + col * .24), height * (.26 + row * .45));
        svg += `<ellipse cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" rx="1.7" ry="1.4" transform="rotate(-14 ${cx.toFixed(2)} ${cy.toFixed(2)})" fill="#cfca9a" stroke="#647556" stroke-width=".5"/>`;
      }
    }
    return `<g class="warehouse-schematic-bundle">${svg}</g>`;
  }

  const order = ['n1', 'n3', 'n2', 'am', 'pc', 'ph', 'ox'];
  let floor = '', contents = '';

  // The explicit shared circulation is drawn before all storage footprints.
  for (const aisle of layout.plantModel.aisles || []) {
    if (![aisle.x, aisle.z, aisle.l, aisle.d].every(Number.isFinite)) continue;
    floor += polygon(face(aisle.x - aisle.l / 2, aisle.z - aisle.d / 2, aisle.l, aisle.d), 'fill="#d8e0d9"');
    const horizontal = aisle.l > aisle.d;
    floor += line(
      p(aisle.x - (horizontal ? aisle.l * .43 : 0), aisle.z - (horizontal ? 0 : aisle.d * .43)),
      p(aisle.x + (horizontal ? aisle.l * .43 : 0), aisle.z + (horizontal ? 0 : aisle.d * .43)),
      'fill="none" stroke="#fbfcf8" stroke-width="1.3" stroke-dasharray="6 6"'
    );
  }
  const configurations = {
    n1: { cols: 5, rows: 3, l: 4.88, d: 1.7, h: 1.6, style: 'boards' },
    n2: { cols: 5, rows: 3, l: 4.00, d: 1.6, h: 1.5, style: 'boards' },
    n3: { cols: 3, rows: 3, l: 9.00, d: 1.8, h: 1.7, style: 'beam' },
    am: { cols: 4, rows: 3, l: 4.88, d: 1.8, h: 1.7, style: 'wrapped' },
    pc: { cols: 5, rows: 2, l: 4.88, d: 1.7, h: 1.5, style: 'boards' },
    ph: { cols: 4, rows: 2, l: 4.00, d: 2.0, h: 1.5, style: 'round' }
  };

  for (const key of order) {
    const a = footprints[key], color = COLORS[key], value = zones.get(key);
    let sector = `<title>${escapeXml(copy.areaNames[key])}: ${format(value.kg, 2)} kg; ${format(a.l, 0)} × ${format(a.d, 0)} m.</title>`;
    const bottom = face(a.x, a.z, a.l, a.d, -.72), upper = face(a.x, a.z, a.l, a.d);
    sector += polygon([bottom[1], bottom[2], upper[2], upper[1]], `fill="${color.edge}" fill-opacity=".66"`);
    sector += polygon([bottom[2], bottom[3], upper[3], upper[2]], `fill="${color.edge}" fill-opacity=".85"`);
    sector += polygon(upper, `fill="${color.floor}" stroke="${color.edge}" stroke-width="1"`);
    if (key === 'ox') {
      sector += polygon(face(a.x + .5, a.z + .5, a.l - 1, a.d - 1), 'fill="url(#warehouse-reserve-hatch)"');
      sector += text(a.x + a.l / 2, a.z + a.d * .34, 0, 'OX', 'font-size="19" font-weight="600" fill="#84684e"');
      sector += text(a.x + a.l / 2, a.z + a.d * .61, 0, value.kg === 0 ? copy.reserve : copy.areaNames.ox.toUpperCase(), 'font-size="10" letter-spacing="1" fill="#7d6c59"');
      sector += text(a.x + a.l / 2, a.z + a.d * .84, 0, `${format(a.l, 0)} × ${format(a.d, 0)} m`, 'font-size="10" fill="#826e5e"');
    } else {
      const titleY = a.z + a.d * .20;
      sector += text(a.x + a.l / 2, titleY, 0, copy.mapNames[key], `font-size="${key === 'am' && lang === 'en' ? 10.6 : 12}" font-weight="600" letter-spacing=".7" fill="#334e49"`);
      sector += text(a.x + a.l / 2, titleY + 4.0, 0, `${format(a.l, 0)} × ${format(a.d, 0)} m`, 'font-size="11" fill="#64746a"');
      if (value.kg > 0) {
        const cfg = configurations[key];
        const inset = 3.0, availableW = a.l - inset * 2;
        const startZ = a.z + a.d * .49, availableD = a.d * .38;
        for (let row = 0; row < cfg.rows; row++) for (let col = 0; col < cfg.cols; col++) {
          const l = Math.min(cfg.l, availableW / cfg.cols * .77), d = Math.min(cfg.d, availableD / cfg.rows * .58);
          const x = a.x + inset + (col + .5) * availableW / cfg.cols - l / 2;
          const z = startZ + (row + .5) * availableD / cfg.rows - d / 2;
          sector += bundle(x, z, l, d, cfg.h + ((col + row) % 2) * .35, color, cfg.style);
        }
      }
    }
    contents += `<g data-warehouse-area="${key}" data-kg="${value.kg}" data-model-x="${a.x}" data-model-z="${a.z}" data-model-length="${a.l}" data-model-depth="${a.d}">${sector}</g>`;
  }

  const north = `<g transform="translate(998 326)" fill="none" stroke="#718178" stroke-width="1.1"><path d="M-8 20L3-1m-6 2 6-2v7"/><text x="10" y="4" stroke="none" fill="#637a70" font-size="10">${copy.north}</text></g>`;
  return `<g aria-label="${escapeXml(copy.mapTitle)}">${floor}${contents}${north}</g>`;
}

export function renderWarehouseCover(lang = 'es', scenario) {
  lang = lang === 'en' ? 'en' : 'es';
  const copy = COPY[lang], data = readScenario(scenario), { summary, zones } = data;
  const format = (value, digits = 0) => Number(value).toLocaleString(lang === 'en' ? 'en-US' : 'es-CL', {
    minimumFractionDigits: digits, maximumFractionDigits: digits
  });
  const order = ['n1', 'n2', 'n3', 'am', 'pc', 'ph', 'ox'];
  const maximum = Math.max(...order.map(key => zones.get(key).kg), 1);
  const rows = order.map((key, index) => {
    const value = zones.get(key), top = 475 + index * 39, color = COLORS[key];
    return `<g data-warehouse-total="${key}" data-kg="${value.kg}"><circle cx="1128" cy="${top - 3}" r="4" fill="${color.dot}"/><text x="1143" y="${top}" fill="#38544e" font-size="12.5">${escapeXml(copy.areaNames[key])}</text><text x="1496" y="${top}" fill="#25483e" font-size="14" font-weight="500" text-anchor="end">${format(value.kg / 1000, 2)} t</text><rect x="1143" y="${top + 10}" width="353" height="3" rx="1.5" fill="#d8dfd5"/>${value.kg > 0 ? `<rect x="1143" y="${top + 10}" width="${(353 * value.kg / maximum).toFixed(2)}" height="3" rx="1.5" fill="${color.dot}"/>` : ''}</g>`;
  }).join('');
  const date = escapeXml(scenario.source?.asOf || '');
  const description = lang === 'es'
    ? `Modelo logístico de ESS: ${format(summary.totalKg, 2)} kg, ${format(summary.skuCount)} SKU y ${format(summary.stockSkuCount)} con stock. La geometría procede del modelo de planta. Paquetes y asignaciones sintéticos.`
    : `ESS logistics model: ${format(summary.totalKg, 2)} kg, ${format(summary.skuCount)} SKUs and ${format(summary.stockSkuCount)} in stock. Geometry comes from the plant model. Bundles and allocations are synthetic.`;
  const legend = [
    ['pc', copy.legendPC, 81], ['ph', copy.legendPH, 423], ['ox', copy.legendOX, 829]
  ].map(([key, label, x]) => `<circle cx="${x}" cy="866" r="4.5" fill="${COLORS[key].dot}"/><text x="${x + 15}" y="870" font-size="12" fill="#b6c9c8">${escapeXml(label)}</text>`).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000" role="img" aria-labelledby="warehouse-cover-title warehouse-cover-desc">
<title id="warehouse-cover-title">${escapeXml(copy.title)}</title><desc id="warehouse-cover-desc">${escapeXml(description)}</desc>
<defs><linearGradient id="warehouse-bg" x2="1" y2="1"><stop stop-color="#102b37"/><stop offset="1" stop-color="#0c1928"/></linearGradient><radialGradient id="warehouse-glow"><stop stop-color="#3e655e" stop-opacity=".36"/><stop offset="1" stop-color="#3e655e" stop-opacity="0"/></radialGradient><linearGradient id="warehouse-paper" x2=".2" y2="1"><stop stop-color="#f6f4eb"/><stop offset="1" stop-color="#e9eae0"/></linearGradient><pattern id="warehouse-reserve-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><path d="M0 0V9" stroke="#b79a7a" stroke-width="1" stroke-opacity=".35"/></pattern></defs>
<rect width="1600" height="1000" fill="url(#warehouse-bg)"/><ellipse cx="1200" cy="70" rx="760" ry="500" fill="url(#warehouse-glow)"/>
<g font-family="Arial,Helvetica,sans-serif">
<g transform="translate(70 52) scale(.45)" color="#d4b77f">${BRAND_SYMBOL_PATHS}</g>
<text x="133" y="88" font-size="31" fill="#f2efe7" letter-spacing="-1">ESS</text><text x="302" y="85" font-size="12" fill="#9eb9c0" letter-spacing="2.4">${copy.category}</text>
<rect x="1158" y="61" width="365" height="40" rx="20" fill="#f5ead80d" stroke="#c9d4cb35"/><circle cx="1181" cy="81" r="4" fill="#b1c590"/><text x="1198" y="86" fill="#c2d2cf" font-size="12" letter-spacing="1">ESS · ${date}</text>
<text x="76" y="193" font-size="54" letter-spacing="-1.7" fill="#f3f0e8">${escapeXml(copy.title)}</text><text x="79" y="234" font-size="18" fill="#a9bfc4">${escapeXml(copy.subtitle)}</text>
<rect x="75" y="277" width="994" height="553" rx="23" fill="url(#warehouse-paper)"/>
<text x="102" y="316" font-size="12" fill="#536b60" letter-spacing="1.8">${copy.mapTitle}</text><text x="1034" y="316" font-size="10" fill="#78897f" letter-spacing="1.3" text-anchor="end">${copy.mapType}</text>
${mapIllustration(lang, data, format)}
<rect x="1090" y="277" width="434" height="553" rx="23" fill="#ecf0e6"/>
<text x="1120" y="315" font-size="11" letter-spacing="1.6" fill="#617669">${copy.total}</text>
<text x="1118" y="374" font-size="51" fill="#245346" letter-spacing="-1.4">${format(summary.totalKg / 1000, 2)}<tspan dx="10" font-size="23" letter-spacing="0">t</tspan></text>
<text x="1122" y="401" font-size="12" fill="#61766a">${format(summary.totalKg, 2)} kg · ${format(summary.totalUnits)} ${copy.units}</text>
<text x="1122" y="425" font-size="12" fill="#3c5c4d"><tspan font-weight="600">${format(summary.skuCount)}</tspan> ${copy.sku} <tspan fill="#a0aea1"> / </tspan><tspan font-weight="600">${format(summary.stockSkuCount)}</tspan> ${copy.stockSku}</text>
<line x1="1121" y1="443" x2="1497" y2="443" stroke="#cbd6c8"/>
${rows}
<text x="1122" y="775" font-size="11" fill="#708170">${escapeXml(copy.zeroNote)}</text><text x="1122" y="794" font-size="11" fill="#708170">${escapeXml(copy.zeroNote2)}</text>
${legend}
<line x1="77" y1="903" x2="1524" y2="903" stroke="#33504f"/>
<text x="80" y="940" font-size="12" fill="#bacbc8" letter-spacing=".7">${escapeXml(copy.note)}</text><text x="80" y="963" font-size="11" fill="#88a4a9">${escapeXml(copy.scaleNote)}</text>
<text x="1521" y="940" font-size="11" fill="#8ca8ab" text-anchor="end">${escapeXml(copy.source)} ${date}</text><text x="1521" y="963" font-size="11" fill="#8ca8ab" text-anchor="end" letter-spacing="1.5">ESSMOR / 02</text>
</g></svg>`;
}
