/* ESSMOR · Finanzas industriales. Motor determinista, sin dependencias ni acceso a red.
 * Todas las cantidades monetarias se expresan en MMCLP; las tasas son proporciones.
 * Uso navegador y Node ESM: globalThis.FinanceModel.dashboard(data, 'ytd').
 */
(function exposeFinanceModel(root) {
  'use strict';

  const VERSION = '1.0.0';
  const MONTHS_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const METRIC_KEYS = ['revenue', 'variableCosts', 'grossProfit', 'opex', 'ebitda', 'depreciation', 'ebit', 'interest', 'preTaxIncome', 'tax', 'netIncome', 'volume'];
  const CASH_FLOW_KEYS = ['operating', 'investing', 'financing', 'netChange', 'netIncome', 'depreciation', 'receivablesChange', 'inventoryChange', 'payablesChange', 'workingCapitalEffect', 'capex', 'assetDisposals', 'debtDraw', 'principalRepayment', 'dividends', 'interestPaid', 'taxPaid', 'customerReceipts', 'supplierPayments', 'opexPaid'];
  const DEFAULT_PROJECT = Object.freeze({capex: 420, savings: 162, incrementalOpex: 28, years: 6, discountRate: 0.12, taxRate: 0.25, residual: 42, workingCapital: 24, savingsGrowth: 0.01});
  const PROJECT_LIMITS = Object.freeze({
    capex: Object.freeze({min: 0, max: 1e9, exclusiveMin: true}),
    savings: Object.freeze({min: 0, max: 1e9}),
    incrementalOpex: Object.freeze({min: 0, max: 1e9}),
    years: Object.freeze({min: 1, max: 30, integer: true}),
    discountRate: Object.freeze({min: 0, max: 1}),
    taxRate: Object.freeze({min: 0, max: 1}),
    residual: Object.freeze({min: 0, max: 1e9}),
    workingCapital: Object.freeze({min: 0, max: 1e9}),
    savingsGrowth: Object.freeze({min: -0.5, max: 0.5})
  });

  function finite(value) { return typeof value === 'number' && Number.isFinite(value); }
  function sum(values) {
    // Compensated summation keeps reconciliations stable across selected periods.
    let total = 0;
    let correction = 0;
    for (const value of values) {
      const adjusted = value - correction;
      const next = total + adjusted;
      correction = (next - total) - adjusted;
      total = next;
    }
    return total;
  }
  function ratio(numerator, denominator) { return denominator === 0 ? null : numerator / denominator; }
  function monthIndex(month) { return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1; }
  function monthLabel(month, language) { return (language === 'en' ? MONTHS_EN : MONTHS_ES)[Number(month.slice(5, 7)) - 1]; }
  function assertCashflows(cashflows) {
    if (!Array.isArray(cashflows) || cashflows.length === 0 || cashflows.length > 10001 || !cashflows.every(finite)) {
      throw new RangeError('Los flujos deben ser una serie no vacía de números finitos, incluido el desembolso del período 0.');
    }
  }

  function npv(rate, cashflows) {
    assertCashflows(cashflows);
    if (!finite(rate) || rate <= -1) throw new RangeError('La tasa debe ser finita y mayor que −100 %.');
    const terms = cashflows.map((cashflow, year) => cashflow === 0 ? 0 : cashflow / Math.pow(1 + rate, year));
    const value = sum(terms);
    if (!finite(value)) throw new RangeError('La combinación de tasa y flujos excede la precisión numérica disponible.');
    return value;
  }

  function irr(cashflows) {
    assertCashflows(cashflows);
    const nonzero = cashflows.filter(value => value !== 0);
    if (!nonzero.length) return {value: null, status: 'indeterminate', signChanges: 0, message: 'Todos los flujos son cero; cualquier tasa satisface VAN = 0.'};
    let signChanges = 0;
    for (let index = 1; index < nonzero.length; index += 1) {
      if (Math.sign(nonzero[index]) !== Math.sign(nonzero[index - 1])) signChanges += 1;
    }
    if (!signChanges) return {value: null, status: 'no-root', signChanges, message: 'Se requieren al menos un flujo positivo y uno negativo para una TIR.'};
    if (signChanges > 1) return {
      value: null, status: 'non-conventional', signChanges,
      message: 'Los flujos cambian de signo más de una vez. Puede haber varias TIR o ninguna; se utiliza el VAN y no se publica una TIR potencialmente ambigua.'
    };
    // One sign change gives at most one admissible root for r > -1. Work in
    // log(1+r), scale exponents, and bisect; no Newton guess or selected root.
    const first = cashflows.findIndex(value => value !== 0);
    let last = cashflows.length - 1;
    while (cashflows[last] === 0) last -= 1;
    const trimmed = cashflows.slice(first, last + 1);
    const scale = Math.max(...trimmed.map(Math.abs));
    const coefficients = trimmed.map(value => value / scale);
    if (coefficients.some((value, index) => value === 0 && trimmed[index] !== 0)) {
      return {value: null, status: 'numerical-limit', signChanges, message: 'La magnitud relativa de los flujos supera la precisión numérica disponible.'};
    }
    function evaluate(logRate) {
      const shift = logRate < 0 ? -logRate * (coefficients.length - 1) : 0;
      return sum(coefficients.map((value, year) => value * Math.exp(-year * logRate - shift)));
    }
    let low = -36;
    let high = 36;
    let lowValue = evaluate(low);
    const highValue = evaluate(high);
    if (lowValue === 0 || highValue === 0 || Math.sign(lowValue) === Math.sign(highValue)) {
      return {value: null, status: 'numerical-limit', signChanges, message: 'No se pudo aislar una TIR dentro del rango numérico admisible.'};
    }
    for (let iteration = 0; iteration < 180; iteration += 1) {
      const mid = (low + high) / 2;
      const midValue = evaluate(mid);
      if (midValue === 0) { low = mid; high = mid; break; }
      if (Math.sign(midValue) === Math.sign(lowValue)) { low = mid; lowValue = midValue; }
      else high = mid;
      if (high - low < 1e-13 * Math.max(1, Math.abs(mid))) break;
    }
    const value = Math.expm1((low + high) / 2);
    if (!finite(value) || value <= -1) return {value: null, status: 'numerical-limit', signChanges, message: 'La TIR no se puede representar con precisión suficiente.'};
    return {value, status: 'unique', signChanges, message: 'TIR única para la serie anual de flujos convencionales.'};
  }

  function recovery(cashflows, interpolatableCashflows) {
    assertCashflows(cashflows);
    const tolerance = Math.max(...cashflows.map(Math.abs)) * Number.EPSILON * cashflows.length * 8;
    const cumulative = [];
    let running = 0;
    let correction = 0;
    for (const flow of cashflows) {
      const adjusted = flow - correction;
      const next = running + adjusted;
      correction = (next - running) - adjusted;
      running = next;
      if (!finite(running)) throw new RangeError('La serie excede la precisión numérica disponible para calcular la recuperación.');
      cumulative.push(Math.abs(running) <= tolerance ? 0 : running);
    }
    if (cumulative[0] >= 0) return {value: 0, status: 'no-initial-outlay', firstCrossing: 0};
    let firstCrossing = null;
    for (let year = 1; year < cashflows.length; year += 1) {
      if (cumulative[year] >= 0 && cumulative[year - 1] < 0 && cashflows[year] > 0) {
        const needed = -cumulative[year - 1];
        const available = interpolatableCashflows ? interpolatableCashflows[year] : cashflows[year];
        // Terminal asset proceeds and release of working capital occur only
        // at the final year-end. Never interpolate those lump sums earlier.
        const crossing = available > 0 && needed <= available + tolerance ? year - 1 + Math.min(1, needed / available) : year;
        if (firstCrossing === null) firstCrossing = crossing;
        if (cumulative.slice(year).every(value => value >= 0)) return {value: crossing, status: 'recovered', firstCrossing, transientRecovery: firstCrossing !== crossing};
      }
    }
    if (firstCrossing === null) return {value: null, status: 'not-recovered', firstCrossing: null};
    return {value: null, status: 'not-sustained', firstCrossing};
  }
  function payback(cashflows) { return recovery(cashflows).value; }

  function validateProject(input) {
    const errors = [];
    if (input !== undefined && (input === null || typeof input !== 'object' || Array.isArray(input))) {
      return {valid: false, errors: [{field: 'params', message: 'Se requiere un objeto de supuestos.'}], params: {...DEFAULT_PROJECT}};
    }
    const params = {...DEFAULT_PROJECT, ...(input || {})};
    for (const [field, limit] of Object.entries(PROJECT_LIMITS)) {
      const value = params[field];
      if (!finite(value)) errors.push({field, message: `${field}: ingrese un número finito.`});
      else if (limit.integer && !Number.isInteger(value)) errors.push({field, message: `${field}: el horizonte debe expresarse en años enteros.`});
      else if ((limit.exclusiveMin ? value <= limit.min : value < limit.min) || value > limit.max) errors.push({field, message: `${field}: fuera del rango permitido (${limit.exclusiveMin ? '>' : '≥'} ${limit.min}; ≤ ${limit.max}).`});
    }
    return {valid: errors.length === 0, errors, params};
  }

  function project(input) {
    const validation = validateProject(input);
    if (!validation.valid) throw new RangeError(validation.errors.map(error => error.message).join(' '));
    const params = validation.params;
    const depreciation = params.capex / params.years;
    const initialInvestment = params.capex + params.workingCapital;
    const rows = [{year: 0, label: 'Inicial', labelEn: 'Initial', savings: 0, incrementalOpex: 0, ebitda: 0, depreciation: 0, ebit: 0, tax: 0, operatingCashFlow: 0, capex: -params.capex, workingCapital: -params.workingCapital, residualGross: 0, residualTax: 0, terminalValue: 0, freeCashFlow: -initialInvestment, discountFactor: 1, discountedCashFlow: -initialInvestment, cumulative: -initialInvestment, cumulativeDiscounted: -initialInvestment}];
    let cumulative = -initialInvestment;
    let cumulativeDiscounted = -initialInvestment;
    for (let year = 1; year <= params.years; year += 1) {
      const savings = params.savings * Math.pow(1 + params.savingsGrowth, year - 1);
      const incrementalOpex = params.incrementalOpex;
      const ebitda = savings - incrementalOpex;
      const ebit = ebitda - depreciation;
      const tax = Math.max(0, ebit) * params.taxRate;
      const operatingCashFlow = ebit - tax + depreciation;
      const terminal = year === params.years;
      const workingCapital = terminal ? params.workingCapital : 0;
      const residualGross = terminal ? params.residual : 0;
      const residualTax = residualGross * params.taxRate;
      const terminalValue = residualGross - residualTax;
      const freeCashFlow = operatingCashFlow + terminalValue + workingCapital;
      const discountFactor = 1 / Math.pow(1 + params.discountRate, year);
      const discountedCashFlow = freeCashFlow * discountFactor;
      cumulative += freeCashFlow;
      cumulativeDiscounted += discountedCashFlow;
      rows.push({year, label: `Año ${year}`, labelEn: `Year ${year}`, savings, incrementalOpex, ebitda, depreciation, ebit, tax, operatingCashFlow, capex: 0, workingCapital, residualGross, residualTax, terminalValue, freeCashFlow, discountFactor, discountedCashFlow, cumulative, cumulativeDiscounted});
    }
    const cashflows = rows.map(row => row.freeCashFlow);
    const discountedCashflows = rows.map(row => row.discountedCashFlow);
    const npvValue = npv(params.discountRate, cashflows);
    const irrDetail = irr(cashflows);
    const paybackDetail = recovery(cashflows, rows.map(row => row.operatingCashFlow));
    const discountedPaybackDetail = recovery(discountedCashflows, rows.map(row => row.operatingCashFlow * row.discountFactor));
    const warnings = [];
    if (irrDetail.status !== 'unique') warnings.push(irrDetail.message);
    if (rows.slice(1).some(row => row.ebit < 0)) warnings.push('Las pérdidas tributarias no generan devolución ni crédito fiscal en este modelo.');
    if (paybackDetail.status === 'not-sustained' || discountedPaybackDetail.status === 'not-sustained') warnings.push('Existe una recuperación transitoria seguida de un déficit acumulado; no se presenta como recuperación sostenida.');
    if (paybackDetail.transientRecovery || discountedPaybackDetail.transientRecovery) warnings.push('Se omite un cruce transitorio previo; el período de recuperación mostrado se mantiene hasta el final del horizonte.');
    return {
      params, rows, cashflows, discountedCashflows,
      initialInvestment, npv: npvValue, irr: irrDetail.value, irrStatus: irrDetail.status, irrReason: irrDetail.message, irrDetail,
      payback: paybackDetail.value, paybackStatus: paybackDetail.status, discountedPayback: discountedPaybackDetail.value, discountedPaybackStatus: discountedPaybackDetail.status,
      profitabilityIndex: (npvValue + initialInvestment) / initialInvestment,
      totalOperatingCashFlow: sum(rows.map(row => row.operatingCashFlow)),
      averageOperatingCashFlow: sum(rows.map(row => row.operatingCashFlow)) / params.years,
      totalFreeCashFlow: sum(cashflows), terminalValue: params.residual * (1 - params.taxRate),
      cashPositiveYears: rows.slice(1).filter(row => row.freeCashFlow > 0).length,
      priceBasis: 'real', timing: 'end-of-year', warnings,
      assumptions: [
        'MMCLP en precios reales constantes; la tasa de descuento también es real.',
        'Ahorro del año 1; su crecimiento representa eficiencia o volumen real, no inflación.',
        'OPEX incremental constante en términos reales; sin deuda ni intereses del proyecto.',
        'CAPEX y capital de trabajo desembolsados en t0; flujos operativos al cierre de cada año.',
        'Depreciación lineal del CAPEX hasta valor libro cero; impuesto ilustrativo solo sobre EBIT positivo.',
        'Sin devolución, compensación ni arrastre de pérdidas; sin IVA ni efectos fiscales locales específicos.',
        'Al final se recupera todo el capital de trabajo y se vende el activo por el residual neto de impuesto.',
        'La fracción del período de recuperación interpola solo caja operativa anual. Residual y capital de trabajo se recuperan al cierre final; VAN y TIR usan flujos al cierre de año.'
      ]
    };
  }

  function sensitivity(input, options) {
    const base = project(input);
    const config = options || {};
    const rates = config.rates || [...new Set([-0.04, -0.02, 0, 0.02, 0.04].map(delta => Number(Math.max(0, Math.min(1, base.params.discountRate + delta)).toFixed(6))))];
    const savingsMultipliers = config.savingsMultipliers || [0.8, 0.9, 1, 1.1, 1.2];
    if (!Array.isArray(rates) || !rates.length || rates.length > 21 || !rates.every(value => finite(value) && value >= 0 && value <= 1)) throw new RangeError('La sensibilidad requiere entre 1 y 21 tasas válidas (0–100 %).');
    if (!Array.isArray(savingsMultipliers) || !savingsMultipliers.length || savingsMultipliers.length > 21 || !savingsMultipliers.every(value => finite(value) && value >= 0 && value <= 10)) throw new RangeError('La sensibilidad requiere entre 1 y 21 multiplicadores de ahorro válidos (0–10).');
    const cells = [];
    const matrix = savingsMultipliers.map(savingsMultiplier => rates.map(rate => {
      const scenario = project({...base.params, discountRate: rate, savings: base.params.savings * savingsMultiplier});
      const cell = {rate, savingsMultiplier, savings: scenario.params.savings, npv: scenario.npv, irr: scenario.irr, irrStatus: scenario.irrStatus, payback: scenario.payback};
      cells.push(cell);
      return scenario.npv;
    }));
    return {rates: [...rates], savingsMultipliers: [...savingsMultipliers], cells, matrix, baseNpv: base.npv};
  }

  function validateData(data) {
    const errors = [];
    function error(field, message) { errors.push({field, message}); }
    function number(value, field, allowNegative) {
      if (!finite(value) || (!allowNegative && value < 0)) error(field, `${field}: se requiere un número finito${allowNegative ? '' : ' no negativo'}.`);
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {valid: false, errors: [{field: 'data', message: 'Se requiere un objeto de datos financieros.'}]};
    if (data.schemaVersion !== 1) error('schemaVersion', 'Versión de datos no compatible.');
    if (!data.meta || data.meta.unit !== 'MMCLP' || data.meta.currency !== 'CLP') error('meta', 'La unidad esperada es MMCLP y la moneda CLP.');
    if (!finite(data.taxRate) || data.taxRate < 0 || data.taxRate > 1) error('taxRate', 'El impuesto ilustrativo debe estar entre 0 y 100 %.');
    const families = Array.isArray(data.families) ? data.families : [];
    if (!families.length) error('families', 'Falta el catálogo de familias.');
    const familyIds = new Set();
    for (const [index, family] of families.entries()) {
      if (!family || typeof family.id !== 'string' || !family.id || familyIds.has(family.id)) error(`families.${index}`, 'Las familias requieren identificadores únicos.');
      else familyIds.add(family.id);
    }
    const opening = data.openingBalances || {};
    for (const key of ['cash', 'receivables', 'inventory', 'payables', 'debt']) number(opening[key], `openingBalances.${key}`, false);
    const monthly = Array.isArray(data.monthly) ? data.monthly : [];
    if (!monthly.length || monthly.length > 120) error('monthly', 'Se requieren entre 1 y 120 meses de datos.');
    let priorMonth = null;
    let debt = finite(opening.debt) ? opening.debt : 0;
    for (const [index, row] of monthly.entries()) {
      const path = `monthly.${index}`;
      if (!row || typeof row !== 'object') { error(path, 'El mes debe ser un objeto.'); continue; }
      const validMonth = typeof row.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(row.month);
      if (!validMonth) error(`${path}.month`, 'El mes debe tener formato AAAA-MM.');
      else {
        if (priorMonth !== null && monthIndex(row.month) !== monthIndex(priorMonth) + 1) error(`${path}.month`, 'Los meses deben estar ordenados y ser consecutivos, sin duplicados.');
        priorMonth = row.month;
      }
      for (const side of ['actual', 'budget']) {
        const record = row[side] || {};
        for (const key of ['opex', 'depreciation', 'interest']) number(record[key], `${path}.${side}.${key}`, false);
        const items = Array.isArray(record.families) ? record.families : [];
        const seen = new Set();
        for (const [itemIndex, item] of items.entries()) {
          if (!item || !familyIds.has(item.id) || seen.has(item.id)) { error(`${path}.${side}.families.${itemIndex}`, 'La familia es desconocida o está duplicada.'); continue; }
          seen.add(item.id);
          for (const key of ['volume', 'unitPrice', 'unitCost']) number(item[key], `${path}.${side}.${item.id}.${key}`, false);
        }
        if (seen.size !== familyIds.size) error(`${path}.${side}.families`, 'Cada mes debe contener todas las familias, aun con volumen cero.');
      }
      const cash = row.cash || {};
      for (const key of ['receivables', 'inventory', 'payables', 'capex', 'assetDisposals', 'debtDraw', 'principalRepayment', 'dividends']) number(cash[key], `${path}.cash.${key}`, false);
      if (finite(cash.debtDraw) && finite(cash.principalRepayment)) {
        debt += cash.debtDraw - cash.principalRepayment;
        if (debt < -1e-8) error(`${path}.cash.principalRepayment`, 'La amortización de capital excede la deuda disponible.');
      }
    }
    return {valid: errors.length === 0, errors};
  }

  function addMargins(metrics) {
    return {...metrics, grossMargin: ratio(metrics.grossProfit, metrics.revenue), ebitdaMargin: ratio(metrics.ebitda, metrics.revenue), operatingMargin: ratio(metrics.ebit, metrics.revenue), netMargin: ratio(metrics.netIncome, metrics.revenue)};
  }
  function operatingMetrics(record, taxRate) {
    const revenue = sum(record.families.map(family => family.volume * family.unitPrice));
    const variableCosts = sum(record.families.map(family => family.volume * family.unitCost));
    const grossProfit = revenue - variableCosts;
    const opex = record.opex;
    const ebitda = grossProfit - opex;
    const depreciation = record.depreciation;
    const ebit = ebitda - depreciation;
    const interest = record.interest;
    const preTaxIncome = ebit - interest;
    const tax = Math.max(0, preTaxIncome) * taxRate;
    const netIncome = preTaxIncome - tax;
    return addMargins({revenue, variableCosts, grossProfit, opex, ebitda, depreciation, ebit, interest, preTaxIncome, tax, netIncome, volume: sum(record.families.map(family => family.volume))});
  }
  function aggregateMetrics(rows, side) {
    const metrics = {};
    for (const key of METRIC_KEYS) metrics[key] = sum(rows.map(row => row[side][key]));
    return addMargins(metrics);
  }
  function cashMonth(record, actual, openingBalances) {
    const receivablesChange = record.receivables - openingBalances.receivables;
    const inventoryChange = record.inventory - openingBalances.inventory;
    const payablesChange = record.payables - openingBalances.payables;
    const workingCapitalEffect = -receivablesChange - inventoryChange + payablesChange;
    const operating = actual.netIncome + actual.depreciation + workingCapitalEffect;
    const investing = -record.capex + record.assetDisposals;
    const financing = record.debtDraw - record.principalRepayment - record.dividends;
    const netChange = operating + investing + financing;
    const closing = openingBalances.cash + netChange;
    const closingBalances = {cash: closing, receivables: record.receivables, inventory: record.inventory, payables: record.payables, debt: openingBalances.debt + record.debtDraw - record.principalRepayment};
    return {
      opening: openingBalances.cash, operating, investing, financing, netChange, closing,
      netIncome: actual.netIncome, depreciation: actual.depreciation,
      receivablesChange, inventoryChange, payablesChange, workingCapitalEffect,
      capex: record.capex, assetDisposals: record.assetDisposals, debtDraw: record.debtDraw, principalRepayment: record.principalRepayment, dividends: record.dividends,
      interestPaid: actual.interest, taxPaid: actual.tax, customerReceipts: actual.revenue - receivablesChange,
      supplierPayments: actual.variableCosts + inventoryChange - payablesChange, opexPaid: actual.opex,
      openingBalances: {...openingBalances}, closingBalances
    };
  }
  function choosePeriod(monthly, choice) {
    const key = choice === undefined ? 'ytd' : choice;
    if (typeof key !== 'string') throw new RangeError('El período debe ser ytd, q1–q4 o un mes AAAA-MM.');
    let selected;
    if (key === 'ytd') selected = monthly.filter(row => row.month.startsWith(monthly[monthly.length - 1].month.slice(0, 4)));
    else if (/^q[1-4]$/.test(key)) {
      const quarter = Number(key.slice(1));
      const finalYear = monthly[monthly.length - 1].month.slice(0, 4);
      selected = monthly.filter(row => row.month.startsWith(finalYear) && Math.ceil(Number(row.month.slice(5)) / 3) === quarter);
    } else selected = monthly.filter(row => row.month === key);
    if (!selected.length) throw new RangeError('El período solicitado no contiene datos cerrados en esta demostración.');
    const start = selected[0].month;
    const end = selected[selected.length - 1].month;
    const year = end.slice(0, 4);
    const rangeEs = start === end ? `${monthLabel(start)} ${year}` : `${monthLabel(start)}–${monthLabel(end)} ${year}`;
    const rangeEn = start === end ? `${monthLabel(start, 'en')} ${year}` : `${monthLabel(start, 'en')}–${monthLabel(end, 'en')} ${year}`;
    return {key, label: key.startsWith('q') ? `T${key.slice(1)} · ${rangeEs}` : rangeEs, labelEn: key.startsWith('q') ? `Q${key.slice(1)} · ${rangeEn}` : rangeEn, months: selected.map(row => row.month), start, end};
  }

  function dashboard(data, choice) {
    const validation = validateData(data);
    if (!validation.valid) throw new RangeError(validation.errors.map(error => error.message).join(' '));
    const period = choosePeriod(data.monthly, choice);
    const selectedMonths = new Set(period.months);
    let openingBalances = {...data.openingBalances};
    const monthly = data.monthly.map(row => {
      const actual = operatingMetrics(row.actual, data.taxRate);
      const budget = operatingMetrics(row.budget, data.taxRate);
      const cash = cashMonth(row.cash, actual, openingBalances);
      openingBalances = {...cash.closingBalances};
      return {month: row.month, label: monthLabel(row.month), labelEn: monthLabel(row.month, 'en'), selected: selectedMonths.has(row.month), actual, budget, cash};
    });
    const selected = monthly.filter(row => row.selected);
    const actual = aggregateMetrics(selected, 'actual');
    const budget = aggregateMetrics(selected, 'budget');
    const delta = {};
    for (const key of Object.keys(actual)) delta[key] = {value: actual[key] === null || budget[key] === null ? null : actual[key] - budget[key], pct: actual[key] === null || budget[key] === null || budget[key] === 0 ? null : (actual[key] - budget[key]) / Math.abs(budget[key])};
    const selectedRecords = data.monthly.filter(row => selectedMonths.has(row.month));
    const products = data.families.map(family => {
      const sides = {};
      for (const side of ['actual', 'budget']) {
        const entries = selectedRecords.map(row => row[side].families.find(item => item.id === family.id));
        const volume = sum(entries.map(item => item.volume));
        const revenue = sum(entries.map(item => item.volume * item.unitPrice));
        const variableCosts = sum(entries.map(item => item.volume * item.unitCost));
        const contribution = revenue - variableCosts;
        sides[side] = {volume, revenue, variableCosts, contribution, contributionMargin: ratio(contribution, revenue), mixShare: ratio(revenue, side === 'actual' ? actual.revenue : budget.revenue), unitPrice: ratio(revenue, volume), unitCost: ratio(variableCosts, volume)};
      }
      const effects = selectedRecords.map(row => {
        const a = row.actual.families.find(item => item.id === family.id);
        const b = row.budget.families.find(item => item.id === family.id);
        return {
          revenueVolumeEffect: (a.volume - b.volume) * b.unitPrice,
          volumeEffect: (a.volume - b.volume) * (b.unitPrice - b.unitCost),
          priceEffect: (a.unitPrice - b.unitPrice) * a.volume,
          costEffect: (b.unitCost - a.unitCost) * a.volume
        };
      });
      const variance = {revenue: sides.actual.revenue - sides.budget.revenue, contribution: sides.actual.contribution - sides.budget.contribution};
      for (const key of ['revenueVolumeEffect', 'volumeEffect', 'priceEffect', 'costEffect']) variance[key] = sum(effects.map(effect => effect[key]));
      return {...family, ...sides, variance};
    });
    const bridge = [
      {id: 'budget', label: 'EBITDA presupuesto', labelEn: 'Budget EBITDA', value: budget.ebitda, kind: 'total'},
      {id: 'volume', label: 'Efecto volumen', labelEn: 'Volume effect', value: sum(products.map(product => product.variance.volumeEffect)), kind: 'delta'},
      {id: 'price', label: 'Efecto precio', labelEn: 'Price effect', value: sum(products.map(product => product.variance.priceEffect)), kind: 'delta'},
      {id: 'variableCosts', label: 'Coste variable unitario', labelEn: 'Variable unit cost', value: sum(products.map(product => product.variance.costEffect)), kind: 'delta'},
      {id: 'opex', label: 'Gasto operativo fijo', labelEn: 'Fixed operating expense', value: budget.opex - actual.opex, kind: 'delta'},
      {id: 'actual', label: 'EBITDA demo', labelEn: 'Demo EBITDA', value: actual.ebitda, kind: 'total'}
    ];
    const cash = {};
    for (const key of CASH_FLOW_KEYS) cash[key] = sum(selected.map(row => row.cash[key]));
    cash.opening = selected[0].cash.opening;
    cash.closing = selected[selected.length - 1].cash.closing;
    cash.openingBalances = {...selected[0].cash.openingBalances};
    cash.closingBalances = {...selected[selected.length - 1].cash.closingBalances};
    cash.monthly = selected.map(row => ({month: row.month, label: row.label, labelEn: row.labelEn, ...row.cash}));
    cash.reconciliationError = cash.closing - (cash.opening + cash.operating + cash.investing + cash.financing);
    cash.interestClassification = 'operating';
    const result = {period, actual, budget, delta, monthly, products, bridge, cash, assumptions: data.assumptions || [], meta: {...data.meta}};
    // Guard arithmetic overflow as well as non-finite input. Null ratios are
    // intentional missing values, never disguised as zero or infinity.
    function assertFiniteTree(value) {
      if (typeof value === 'number' && !Number.isFinite(value)) throw new RangeError('La magnitud de los datos excede la precisión numérica disponible.');
      if (Array.isArray(value)) value.forEach(assertFiniteTree);
      else if (value && typeof value === 'object') Object.values(value).forEach(assertFiniteTree);
    }
    assertFiniteTree(result);
    return result;
  }

  root.FinanceModel = Object.freeze({VERSION, DEFAULT_PROJECT, PROJECT_LIMITS, npv, irr, payback, validateProject, project, sensitivity, validateData, dashboard});
})(typeof globalThis !== 'undefined' ? globalThis : window);
