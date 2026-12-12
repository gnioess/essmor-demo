/* ESSMOR Finance · exact model values, accessible views and interruptible motion. */
(() => {
  'use strict';
  const root = document.documentElement;
  const $ = id => document.getElementById(id);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  const DATA = JSON.parse($('finance-data').textContent);
  const Model = window.FinanceModel;
  const STORE_KEY = 'essmor-finance-v1';
  const VERSION = 1;
  const TABS = ['vision', 'rentabilidad', 'caja', 'inversion'];
  const PERIODS = ['ytd', 'q1', 'q2', 'q3', ...Array.from({length: 9}, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)];
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const query = new URLSearchParams(window.ESSMOR_QUERY || location.search);
  const mediaMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const mediaDark = matchMedia('(prefers-color-scheme: dark)');
  const smallScreen = matchMedia('(max-width: 760px)');
  const state = {lang: query.get('lang') === 'en' ? 'en' : 'es', tab: 'vision', period: 'ytd', metric: 'revenue', params: {...DATA.projectDefault}, preset: 'base', paused: false, visible: !document.hidden};
  let dashboard;
  let project;
  let sensitivityAnchor = state.params.savings;
  let sensitivityRateAnchor = state.params.discountRate;
  let projectFrame = 0;
  let announcementTimer = 0;
  let toastTimer = 0;
  let storageUnavailable = false;
  let storageAnnounced = false;
  let tabAnimation = null;
  let panelAnimation = null;
  let transitionToken = 0;
  let parentVisible = true;
  let printDetailsState = null;
  let inputsDirty = true;
  const dirtyPanels = {vision: true, rentabilidad: true, caja: true, inversion: true};
  const numberAnimations = new Map();
  const numberFormatters = new Map();
  const EN = {
    skip: 'Skip to the analysis', tabVision: 'Overview', tabProfit: 'Profitability', tabCash: 'Cash flow', tabInvest: 'Investment', appearance: 'Appearance', portfolio: 'Portfolio', workspace: 'Finance laboratory', print: 'Print report', eyebrow: 'INDUSTRIAL FINANCE / CASE 04', headingVision: 'The value behind<br>the operation.', leadVision: 'Profitability, liquidity and capital decisions in one connected view.', headingProfit: 'Understand the margin.<br>Explain the result.', leadProfit: 'From the budget to the simulated result, with every driver visible.', headingCash: 'Profit is one story.<br>Cash is another.', leadCash: 'Follow the flow from operating performance to the closing balance.', headingInvest: 'Give the next<br>decision a number.', leadInvest: 'Explore an investment through its incremental cash flows, timing and assumptions.', period: 'Analysis period', demoShort: 'Demonstration · synthetic data', revenue: 'Sales revenue', ebitda: 'EBITDA', ebitdaMargin: 'EBITDA margin', closingCash: 'Closing cash', performanceKicker: 'TRACE THE RESULT', performance: 'The year, month by month.', chartMetric: 'Chart metric', demoActual: 'Demo result', budget: 'Budget', trendNote: 'Closed months from January to September. The selected period is highlighted on the chart.', viewChartData: 'View chart data', readingKicker: 'EXECUTIVE READING', biggestContributor: 'Largest contribution in the period', contributionNote: 'Revenue less variable costs. Shared operating expenses are shown separately.', exploreProfit: 'Explore profitability', decisionTitle: 'Which investment improves this operation?', decisionCopy: 'Explore drying automation and see how value and recovery change when you adjust the assumptions.', openSimulator: 'Open simulator', statementKicker: 'FROM REVENUE TO THE RESULT', statementTitle: 'Income statement.', statementNote: 'Variance compares the demo amount with the budget. Favourable means more revenue or lower costs; every subtotal is calculated before rounding.', mixKicker: 'READING BY PRODUCT FAMILY', mixTitle: 'Where value is created.', contribution: 'Contribution', contributionMargin: 'Contribution margin', allocationNote: 'Contribution margin deducts variable costs. Shared operating expenses are not allocated to product families.', bridgeKicker: 'EXPLAIN THE VARIANCE', bridgeTitle: 'From the plan to demo EBITDA.', bridgeNote: 'Volume uses budgeted unit contribution; price and variable cost effects use demo volume. The bridge reconciles exactly with EBITDA.', viewReconciliation: 'View reconciliation and data', productDetailKicker: 'PERIOD COMPOSITION', productDetailTitle: 'A closer look by product.', openingCash: 'Opening cash', cashChange: 'Change in cash', cashBridgeKicker: 'FOLLOW THE MONEY', cashBridgeTitle: 'Cash has its own journey.', inflow: 'Inflow / balance', outflow: 'Outflow', cashProfitKicker: 'PROFIT ≠ CASH', cashProfitTitle: 'From profit to operating cash.', cashOperatingNote: 'Indirect method: profit is adjusted for depreciation and working capital movements. Interest paid is already included in profit and is not deducted twice.', workingKicker: 'WORKING CAPITAL', workingTitle: 'What the business needs.', workingNote: 'Changes between opening and closing balances. An increase in receivables or inventory uses cash; an increase in payables releases cash.', cashMonthly: 'View monthly cash movements', projectKicker: 'ILLUSTRATIVE CASE / INCREMENTAL INVESTMENT', projectTitle: 'Sorting and drying optimisation.', projectIntro: 'An independent model for exploring savings, outlay and time. Change the assumptions and see their effect on value.', assumptionsKicker: 'YOU DEFINE THE SCENARIO', assumptionsTitle: 'The assumptions.', moreAssumptions: 'More model assumptions', parameterNote: 'Amounts in millions of Chilean pesos, at constant prices. Illustrative rates; annual horizon. Scenarios do not modify the business results.', downloadScenario: 'Download scenario', npvKicker: 'NET PRESENT VALUE', irr: 'IRR', payback: 'Simple payback', discountedPayback: 'Discounted payback', paybackCaption: 'Includes working capital', projectCashKicker: 'A COST TODAY. CASH FLOWS OVER TIME.', projectCashTitle: 'The investment journey.', annualFlow: 'Annual free cash flow', accumulatedDiscounted: 'Cumulative discounted cash flow', timingNote: 'The outlay occurs at t₀. Annual cash flows arrive at each year end; the final year includes after-tax residual value and recovery of working capital.', sensitivityKicker: 'THE DECISION CHANGES WITH ITS ASSUMPTIONS', sensitivityTitle: 'Explore the range of value.', sensitivityAction: 'Select a cell to apply its scenario', npvNegative: 'Negative NPV', npvPositive: 'Positive NPV', sensitivityNote: 'Every cell recalculates the complete model. The other assumptions remain fixed.', projectFlowsTitle: 'Annual incremental cash flows and reconciliation', methodology: 'Data, model criteria and limitations', dataScopeTitle: 'A case created to learn and demonstrate.', dataScope: 'ESS is a fictional company. The financial data is synthetic, covering January to September 2026, with an illustrative cut-off of 9 October 2026. It complements the portfolio’s industrial context and represents neither a real company’s financial statements nor an ERP connection.', businessCriteriaTitle: 'Business management', businessCriteria: 'Amounts in MM CLP: one million Chilean pesos. EBITDA is revenue less variable costs and operating expenses; it excludes depreciation, interest and tax. Cash flow separates operating, investing and financing activities. Both the budget and execution are demonstrations. Profitability after shared expenses is not inferred for product families.', investmentCriteriaTitle: 'Investment appraisal', investmentCriteria: 'Unfinanced incremental cash flows are modelled at constant prices with illustrative real rates. NPV is the sum of every discounted cash flow, including t₀. IRR is the rate that makes NPV zero; it is shown only when an interpretable solution exists. Payback approximates operating cash within the year; residual value and working capital are recovered at the final year end. It does not replace NPV. Tax credits from losses are not assumed.', limitsTitle: 'Scope and methodological sources', limits: 'Tax, depreciation, savings and residual-value assumptions are editable and illustrative. They are not a forecast, a statutory rate or an investment recommendation. Calculations retain full precision; tables round for presentation only.', footer: 'Analysis that connects operations with value.', cutoff: 'Illustrative cut-off: 09 OCT 2026 · CLP', quarter1: 'First quarter', quarter2: 'Second quarter', quarter3: 'Third quarter', ytd: 'January — September', january: 'January', february: 'February', march: 'March', april: 'April', may: 'May', june: 'June', july: 'July', august: 'August', september: 'September', netIncome: 'Net income', variableCosts: 'Variable costs', grossProfit: 'Contribution', opex: 'Operating expenses', depreciation: 'Depreciation', ebit: 'Operating result · EBIT', interest: 'Interest', preTaxIncome: 'Profit before tax', tax: 'Income tax', volume: 'Volume', actualShort: 'Demo', budgetShort: 'Budget', variance: 'Variance', favorable: 'favourable', unfavorable: 'unfavourable', unchanged: 'unchanged', versusBudget: 'vs budget', comparedBudget: 'compared with budget', noBase: 'no comparison base', pp: 'pp', mm: 'MM CLP', selected: 'Selected period', periodLabel: 'Period', concept: 'Line item', month: 'Month', netMargin: 'Net margin', noData: 'No data', contributionAmount: 'Contribution · MM CLP', mix: 'Revenue share', family: 'Family', unitVolume: 'Volume · m³', revenueShort: 'Revenue', variableShort: 'Variable costs', closing: 'Closing', opening: 'Opening', operating: 'Operating activities', investing: 'Investing activities', financing: 'Financing activities', closingBalance: 'Closing balance', openingBalance: 'Opening balance', debtDraw: 'New borrowing', principalRepayment: 'Loan principal repaid', dividends: 'Dividends paid', capex: 'Capital expenditure', assetDisposals: 'Proceeds from asset disposals', cashOperation: 'Operating cash flow', cashInvestment: 'Investing cash flow', cashFinancing: 'Financing cash flow', incomeCollected: 'Cash from customers', suppliersPaid: 'Payments to suppliers', operatingExpensesPaid: 'Operating expenses paid', interestPaid: 'Interest paid', taxesPaid: 'Income tax paid', workingCapitalEffect: 'Working capital effect', receivables: 'Trade receivables', inventory: 'Inventories', payables: 'Trade payables', receivablesChange: 'Change in receivables', inventoryChange: 'Change in inventories', payablesChange: 'Change in payables', cashUse: 'uses cash', cashRelease: 'releases cash', zeroCashEffect: 'no cash effect', fullCashTrace: 'Opening cash + operating + investing + financing = closing cash', year: 'Year', initial: 'Initial · t₀', annual: 'per year', years: 'years', noRecovery: 'Not recovered', noIRR: 'Not interpretable', irrUnique: 'Annual rate · unique solution', irrNonConventional: 'Multiple sign changes; use NPV', irrNoRoot: 'No positive/negative cash-flow pair', irrNumerical: 'Numerical limit', discountCaption: 'At the selected discount rate', prudent: 'Prudent', base: 'Base', momentum: 'Momentum', custom: 'Custom', savings: 'Annual savings · year 1', incrementalOpex: 'Additional annual OPEX', discountRate: 'Real discount rate', projectYears: 'Horizon', taxRate: 'Illustrative tax rate', residual: 'Gross residual value', workingCapital: 'Initial working capital', savingsGrowth: 'Annual savings growth', capexInput: 'Initial CAPEX', residualHelp: 'Taxed at the selected rate on disposal; book value is zero at the end.', taxHelp: 'Illustrative scenario rate. No tax refund is assumed for losses.', workingCapitalHelp: 'Outflow at t₀, fully recovered in the final year.', growthHelp: 'Real growth in savings; additional OPEX stays constant.', yearsHelp: 'Straight-line depreciation of CAPEX over the selected horizon.', outOfRange: 'Enter a valid number within the indicated range.', invalidParams: 'Review the highlighted assumptions. The last valid result remains visible.', scenarioSaved: 'Scenario downloaded with assumptions and complete cash flows.', scenarioRestored: 'Base scenario restored.', storageWarning: 'This browser cannot store the scenario. The simulation remains available for this session.', scenarioChanged: 'Investment scenario updated.', viewChanged: 'View opened:', periodChanged: 'Period updated:', language: 'Language', analysisViews: 'Financial analysis views', scenarioPresets: 'Demonstration scenarios', toggleDark: 'Use dark theme', toggleLight: 'Use light theme', reduceMotion: 'Reduce animations', enableMotion: 'Enable animations', motionReduced: 'Reduced-motion preference is active', reset: 'Restore base scenario', npv: 'NPV', freeCashFlow: 'Free cash flow', discountedFlow: 'Discounted flow', accumulated: 'Cumulative', savingsTable: 'Savings', opexTable: 'Extra OPEX', ebitdaTable: 'EBITDA', taxTable: 'Tax', depreciationTable: 'Deprec.', workingTable: 'Working cap.', residualTable: 'Residual net', invested: 'Initial outlay', inflowsPresentValue: 'Present value of subsequent flows', terminal: 'Terminal recovery', printTitle: 'ESSMOR · Industrial finance report', printMeta: 'Synthetic demonstration · millions of Chilean pesos · cut-off 9 October 2026', printedAt: 'Report prepared:', exactModelNote: 'The complete model is included in the scenario JSON; displayed values are rounded.', chartTrend: 'Monthly trend in', chartWaterfall: 'Reconciliation in millions of Chilean pesos', chartProject: 'Investment cash flows and cumulative discounted value', chartSelected: 'Selected', heatAxis: 'Discount rate → · NPV in MM CLP', heatRow: 'Annual savings ↓', activeCell: 'Active', apply: 'Apply', sensitivityLabel: 'Savings and discount rate sensitivity', reportData: 'Demonstration business data', noBudgetData: 'The budget has no comparison base for this metric.', closingVersusOpening: 'from opening cash', revenueUpTitle: 'EBITDA is ahead of its plan.', revenueDownTitle: 'The margin calls for a closer look.', onPlanTitle: 'The result is in line with the plan.', readingSummary: 'EBITDA is {amount} MM CLP {direction} budget, on revenue of {revenue} MM CLP. The contribution bridge makes the drivers visible.', above: 'above', below: 'below', at: 'in line with', npvPositiveVerdict: 'The project adds value at a {rate} real discount rate under these assumptions.', npvNegativeVerdict: 'The project does not cover the required {rate} real return under these assumptions.', npvZeroVerdict: 'The project is at its value break-even point under these assumptions.', projectModel: 'Independent illustrative investment model', savingsAnchor: 'Savings are tested around {amount} MM CLP in year 1; discount rates vary by column.', recoveryHorizon: 'Within a {years}-year horizon', impactIncome: 'Cash effect', budgetEBITDA: 'Budget EBITDA', volumeEffect: 'Volume', priceEffect: 'Price', costEffect: 'Variable cost', opexEffect: 'OPEX', demoEBITDA: 'Demo EBITDA', dataSourceFoot: 'Closed synthetic period · no ERP connection', perYear: 'per year', loadFailed: 'The financial data could not be validated. Reload the experience.', loadError: 'Financial model unavailable', printOnly: 'Report includes all four analysis views and the current investment assumptions.'
  };
  const ES = {
    headingProfit: 'Entender el margen.<br>Explicar el resultado.', leadProfit: 'Del presupuesto al resultado simulado, con cada efecto a la vista.', headingCash: 'El resultado es una historia.<br>La caja, otra.', leadCash: 'Siga el flujo desde el desempeño operativo hasta el saldo de cierre.', headingInvest: 'Póngale números<br>a la próxima decisión.', leadInvest: 'Explore una inversión desde sus flujos incrementales, sus tiempos y sus supuestos.', quarter1: 'Primer trimestre', quarter2: 'Segundo trimestre', quarter3: 'Tercer trimestre', ytd: 'Enero — septiembre', january: 'Enero', february: 'Febrero', march: 'Marzo', april: 'Abril', may: 'Mayo', june: 'Junio', july: 'Julio', august: 'Agosto', september: 'Septiembre', netIncome: 'Resultado neto', variableCosts: 'Costes variables', grossProfit: 'Contribución', opex: 'Gastos operativos', depreciation: 'Depreciación', ebit: 'Resultado operativo · EBIT', interest: 'Intereses', preTaxIncome: 'Resultado antes de impuesto', tax: 'Impuesto a la renta', volume: 'Volumen', actualShort: 'Demo', budgetShort: 'Presupuesto', variance: 'Variación', favorable: 'favorable', unfavorable: 'desfavorable', unchanged: 'sin variación', versusBudget: 'vs. presupuesto', comparedBudget: 'frente al presupuesto', noBase: 'sin base comparable', pp: 'pp', mm: 'MM CLP', selected: 'Período seleccionado', periodLabel: 'Período', concept: 'Concepto', month: 'Mes', netMargin: 'Margen neto', noData: 'Sin datos', contributionAmount: 'Contribución · MM CLP', mix: 'Participación en ingresos', family: 'Familia', unitVolume: 'Volumen · m³', revenueShort: 'Ingresos', variableShort: 'Coste variable', closing: 'Cierre', opening: 'Apertura', operating: 'Operación', investing: 'Inversión', financing: 'Financiación', closingBalance: 'Saldo de cierre', openingBalance: 'Saldo de apertura', debtDraw: 'Nueva deuda', principalRepayment: 'Amortización de deuda', dividends: 'Dividendos pagados', capex: 'Inversión en activos', assetDisposals: 'Venta de activos', cashOperation: 'Flujo de operación', cashInvestment: 'Flujo de inversión', cashFinancing: 'Flujo de financiación', incomeCollected: 'Cobros a clientes', suppliersPaid: 'Pagos a proveedores', operatingExpensesPaid: 'Gastos operativos pagados', interestPaid: 'Intereses pagados', taxesPaid: 'Impuesto pagado', workingCapitalEffect: 'Efecto del capital de trabajo', receivables: 'Cuentas por cobrar', inventory: 'Inventarios', payables: 'Cuentas por pagar', receivablesChange: 'Cambio en cuentas por cobrar', inventoryChange: 'Cambio en inventarios', payablesChange: 'Cambio en cuentas por pagar', cashUse: 'consume caja', cashRelease: 'libera caja', zeroCashEffect: 'sin efecto en caja', fullCashTrace: 'Caja inicial + operación + inversión + financiación = caja final', year: 'Año', initial: 'Inicial · t₀', annual: 'por año', years: 'años', noRecovery: 'No recupera', noIRR: 'No interpretable', irrUnique: 'Tasa anual · solución única', irrNonConventional: 'Varios cambios de signo; use VAN', irrNoRoot: 'Sin flujos positivos y negativos', irrNumerical: 'Límite numérico', discountCaption: 'A la tasa de descuento elegida', prudent: 'Prudente', base: 'Base', momentum: 'Impulso', custom: 'Personalizado', savings: 'Ahorro anual · año 1', incrementalOpex: 'OPEX adicional anual', discountRate: 'Tasa real de descuento', projectYears: 'Horizonte', taxRate: 'Tasa de impuesto ilustrativa', residual: 'Valor residual bruto', workingCapital: 'Capital de trabajo inicial', savingsGrowth: 'Crecimiento anual del ahorro', capexInput: 'CAPEX inicial', residualHelp: 'Tributa a la tasa elegida al venderse; el valor contable final es cero.', taxHelp: 'Tasa ilustrativa del escenario. Las pérdidas no generan devolución.', workingCapitalHelp: 'Salida en t₀; recuperación completa en el último año.', growthHelp: 'Crecimiento real del ahorro; el OPEX adicional permanece constante.', yearsHelp: 'Depreciación lineal del CAPEX durante el horizonte elegido.', outOfRange: 'Ingrese un número válido dentro del rango indicado.', invalidParams: 'Revise los supuestos marcados. Se mantiene a la vista el último resultado válido.', scenarioSaved: 'Escenario descargado con supuestos y flujos completos.', scenarioRestored: 'Escenario base restaurado.', storageWarning: 'Este navegador no permite guardar el escenario. La simulación sigue disponible en esta sesión.', scenarioChanged: 'Escenario de inversión actualizado.', viewChanged: 'Vista abierta:', periodChanged: 'Período actualizado:', language: 'Idioma', analysisViews: 'Vistas del análisis financiero', scenarioPresets: 'Escenarios de demostración', toggleDark: 'Usar tema oscuro', toggleLight: 'Usar tema claro', reduceMotion: 'Reducir animaciones', enableMotion: 'Activar animaciones', motionReduced: 'La preferencia de movimiento reducido está activa', reset: 'Restaurar escenario base', npv: 'VAN', freeCashFlow: 'Flujo libre', discountedFlow: 'Flujo descontado', accumulated: 'Acumulado', savingsTable: 'Ahorro', opexTable: 'OPEX adicional', ebitdaTable: 'EBITDA', taxTable: 'Impuesto', depreciationTable: 'Deprec.', workingTable: 'Capital trabajo', residualTable: 'Residual neto', invested: 'Desembolso inicial', inflowsPresentValue: 'Valor presente de flujos posteriores', terminal: 'Recuperación terminal', printTitle: 'ESSMOR · Informe de finanzas industriales', printMeta: 'Demostración sintética · millones de pesos chilenos · corte 9 de octubre de 2026', printedAt: 'Informe preparado:', exactModelNote: 'El modelo completo está incluido en el JSON del escenario; las cifras visibles se redondean.', chartTrend: 'Evolución mensual de', chartWaterfall: 'Reconciliación en millones de pesos chilenos', chartProject: 'Flujos de inversión y valor descontado acumulado', chartSelected: 'Seleccionado', heatAxis: 'Tasa de descuento → · VAN en MM CLP', heatRow: 'Ahorro anual ↓', activeCell: 'Activo', apply: 'Aplicar', sensitivityLabel: 'Sensibilidad del ahorro y la tasa de descuento', reportData: 'Datos empresariales de demostración', noBudgetData: 'El presupuesto no tiene base comparable para este indicador.', closingVersusOpening: 'respecto de la apertura', revenueUpTitle: 'El EBITDA supera su plan.', revenueDownTitle: 'El margen merece una mirada más fina.', onPlanTitle: 'El resultado acompaña al plan.', readingSummary: 'El EBITDA está {amount} MM CLP {direction} del presupuesto, con ingresos de {revenue} MM CLP. El puente de contribución permite entender las causas.', above: 'por encima', below: 'por debajo', at: 'al nivel', npvPositiveVerdict: 'La inversión crea valor a una tasa real de descuento de {rate}, bajo estos supuestos.', npvNegativeVerdict: 'La inversión no cubre el retorno real exigido de {rate}, bajo estos supuestos.', npvZeroVerdict: 'La inversión se encuentra en su punto de equilibrio de valor, bajo estos supuestos.', projectModel: 'Modelo ilustrativo de inversión independiente', savingsAnchor: 'Se prueban ahorros alrededor de {amount} MM CLP en el año 1; las tasas varían por columna.', recoveryHorizon: 'Dentro de un horizonte de {years} años', impactIncome: 'Efecto en caja', budgetEBITDA: 'EBITDA presupuesto', volumeEffect: 'Volumen', priceEffect: 'Precio', costEffect: 'Coste variable', opexEffect: 'OPEX', demoEBITDA: 'EBITDA demo', dataSourceFoot: 'Período sintético cerrado · sin conexión a ERP', perYear: 'por año', loadFailed: 'No se pudieron validar los datos financieros. Recargue la experiencia.', loadError: 'Modelo financiero no disponible', printOnly: 'El informe incluye las cuatro vistas del análisis y los supuestos de inversión actuales.'
  };
  const initialES = {};
  $$('[data-i18n]').forEach(element => { initialES[element.dataset.i18n] = element.innerHTML; });
  Object.assign(ES, initialES);
  // The model keeps full precision; visual tables intentionally round the display.
  ES.projectTitle = 'Optimización de clasificación y secado.';
  ES.investmentCriteria = 'Se modelan flujos incrementales sin financiación, a precios constantes y con tasas reales ilustrativas. VAN = suma de cada flujo descontado, incluido t₀. TIR es la tasa que lleva el VAN a cero; se muestra solo cuando existe una solución interpretable. La recuperación aproxima caja operativa dentro del año; el valor residual y el capital de trabajo se reciben al cierre final. No reemplaza al VAN. No se anticipan créditos fiscales por pérdidas.';
  ES.limits = 'Los supuestos de impuestos, depreciación, ahorro y valor residual son editables e ilustrativos. No constituyen una previsión, una tasa normativa ni una recomendación de inversión. Los cálculos conservan precisión completa; las tablas redondean solo la presentación.';
  const monthsKeys = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september'];
  const monthsShort = {es: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep'], en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep']};
  const FIELD_DEFS = [
    {key: 'capex', label: 'capexInput', min: 10, max: 2000, step: 10, unit: 'MM CLP', primary: true},
    {key: 'savings', label: 'savings', min: 0, max: 800, step: 1, unit: 'MM CLP', primary: true},
    {key: 'discountRate', label: 'discountRate', min: 0, max: 40, step: .5, unit: '%', rate: true, primary: true},
    {key: 'years', label: 'projectYears', min: 1, max: 15, step: 1, unit: 'years', primary: true, help: 'yearsHelp'},
    {key: 'incrementalOpex', label: 'incrementalOpex', min: 0, max: 500, step: 1, unit: 'MM CLP'},
    {key: 'taxRate', label: 'taxRate', min: 0, max: 50, step: .5, unit: '%', rate: true, help: 'taxHelp'},
    {key: 'residual', label: 'residual', min: 0, max: 1000, step: 1, unit: 'MM CLP', help: 'residualHelp'},
    {key: 'workingCapital', label: 'workingCapital', min: 0, max: 500, step: 1, unit: 'MM CLP', help: 'workingCapitalHelp'},
    {key: 'savingsGrowth', label: 'savingsGrowth', min: -20, max: 20, step: .5, unit: '%', rate: true, help: 'growthHelp'}
  ];
  const text = key => (state.lang === 'en' ? EN[key] : ES[key]) ?? ES[key] ?? EN[key] ?? key;
  const phrase = (key, replacements = {}) => Object.entries(replacements).reduce((result, [name, value]) => result.replaceAll(`{${name}}`, String(value)), text(key));
  const loc = () => state.lang === 'en' ? 'en-GB' : 'es-CL';
  function number(value, decimals = 1) { return finite(value) ? new Intl.NumberFormat(loc(), {minimumFractionDigits: decimals, maximumFractionDigits: decimals}).format(Math.abs(value) < 0.5 * 10 ** -decimals ? 0 : value) : '—'; }
  function signed(value, decimals = 1) { return finite(value) ? `${value > .5 * 10 ** -decimals ? '+' : ''}${number(value, decimals)}` : '—'; }
  function percent(value, decimals = 1) { return finite(value) ? `${number(value * 100, decimals)} %` : '—'; }
  function label(object, key = 'label') { return state.lang === 'en' ? object[`${key}En`] || object[key] : object[key]; }
  const plainText = value => String(value).replace(/<[^>]*>/g, ' ');
  function setText(id, value) { const element = $(id); if (element) element.textContent = value; }
  function setHTML(id, value) { const element = $(id); if (element) element.innerHTML = value; }
  const canAnimate = () => !state.paused && !mediaMotion.matches && state.visible;
  function announce(message, delay = 350) { clearTimeout(announcementTimer); announcementTimer = setTimeout(() => { $('finance-live').textContent = message; }, delay); }
  function toast(message) { clearTimeout(toastTimer); const node = $('finance-toast'); node.textContent = message; node.hidden = false; toastTimer = setTimeout(() => { node.hidden = true; }, 3600); }
  function persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({version: VERSION, dataVersion: DATA.schemaVersion, period: state.period, tab: state.tab, metric: state.metric, params: state.params, preset: state.preset, paused: state.paused})); }
    catch (_) { storageUnavailable = true; if (!storageAnnounced) { storageAnnounced = true; setText('storage-note', text('storageWarning')); $('storage-note').hidden = false; } }
  }
  function inFieldRange(params) { return FIELD_DEFS.every(field => { const value = params[field.key] * (field.rate ? 100 : 1); return finite(value) && value >= field.min && value <= field.max && (field.key !== 'years' || Number.isInteger(value)); }); }
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (saved && saved.version === VERSION && saved.dataVersion === DATA.schemaVersion) {
      if (PERIODS.includes(saved.period)) state.period = saved.period;
      if (TABS.includes(saved.tab)) state.tab = saved.tab;
      if (['revenue', 'ebitda', 'netIncome'].includes(saved.metric)) state.metric = saved.metric;
      const validation = Model.validateProject(saved.params);
      if (saved.params && validation.valid && inFieldRange(validation.params)) { state.params = validation.params; state.preset = typeof saved.preset === 'string' ? saved.preset : 'custom'; }
      state.paused = saved.paused === true;
    }
  } catch (_) { storageUnavailable = true; }
  if (query.get('view') && TABS.includes(query.get('view'))) state.tab = query.get('view');
  sensitivityAnchor = state.params.savings;
  sensitivityRateAnchor = state.params.discountRate;
  function animateValue(id, value, formatter = number) {
    const node = $(id); if (!node) return;
    const previous = Number(node.dataset.currentValue);
    const prior = numberAnimations.get(id); if (prior) cancelAnimationFrame(prior);
    const hadValue = node.dataset.currentValue !== undefined && node.dataset.currentValue !== '';
    node.dataset.value = finite(value) ? String(value) : '';
    numberFormatters.set(id, formatter);
    if (!finite(value) || !hadValue || !finite(previous) || !canAnimate() || node.closest('[hidden]') || Math.abs(previous - value) < 1e-9) { node.textContent = formatter(value); node.dataset.currentValue = node.dataset.value; numberAnimations.delete(id); return; }
    const start = performance.now();
    function tick(now) {
      const progress = Math.min(1, (now - start) / 360);
      const eased = 1 - Math.pow(1 - progress, 3);
      const displayed = previous + (value - previous) * eased;
      node.dataset.currentValue = String(displayed);
      node.textContent = formatter(displayed);
      if (progress < 1 && canAnimate()) numberAnimations.set(id, requestAnimationFrame(tick));
      else { node.textContent = formatter(value); node.dataset.currentValue = node.dataset.value; numberAnimations.delete(id); }
    }
    numberAnimations.set(id, requestAnimationFrame(tick));
  }
  function comparison(id, delta, rate = false) {
    const element = $(id);
    const value = delta?.value;
    const positive = finite(value) && value > 1e-9;
    const negative = finite(value) && value < -1e-9;
    element.classList.toggle('is-positive', positive); element.classList.toggle('is-negative', negative);
    const amount = rate ? `${signed(value * 100, 1)} ${text('pp')}` : finite(delta?.pct) ? `${signed(delta.pct * 100, 1)} %` : text('noBase');
    element.innerHTML = `<span class="delta-pill">${escape(amount)}</span> ${escape(text('versusBudget'))}`;
  }
  function table(headers, rows, caption = '', cls = '') {
    return `<table class="data-table ${cls}">${caption ? `<caption>${escape(caption)}</caption>` : ''}<thead><tr>${headers.map((header, index) => `<th scope="col"${index === 0 ? ' class="first-column"' : ''}>${escape(header)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr${row.className ? ` class="${row.className}"` : ''}>${row.cells.map((cell, index) => `<${index === 0 ? 'th scope="row"' : 'td'}>${typeof cell === 'object' && cell !== null && 'html' in cell ? cell.html : escape(cell)}</${index === 0 ? 'th' : 'td'}>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function metricName(key) { return text(key === 'revenue' ? 'revenueShort' : key); }
  function computeDomain(values, includeZero = true) {
    const clean = values.filter(finite); let min = clean.length ? Math.min(...clean) : 0; let max = clean.length ? Math.max(...clean) : 1;
    if (includeZero) { min = Math.min(min, 0); max = Math.max(max, 0); }
    if (max === min) { max += 1; if (min < 0) min -= 1; }
    const span = max - min; const raw = span / 4; const magnitude = 10 ** Math.floor(Math.log10(raw)); const factor = raw / magnitude; const step = (factor <= 1 ? 1 : factor <= 2 ? 2 : factor <= 2.5 ? 2.5 : factor <= 5 ? 5 : 10) * magnitude;
    min = Math.floor((min < 0 ? min - span * .04 : min) / step) * step;
    max = Math.ceil((max > 0 ? max + span * .09 : max) / step) * step;
    if (max === min) max = min + step;
    const ticks = []; for (let value = min; value <= max + step * .01; value += step) ticks.push(Math.abs(value) < step * .001 ? 0 : value);
    return {min, max, ticks, step};
  }
  function smoothPath(points) {
    if (!points.length) return ''; if (points.length === 1) return `M${points[0].join(',')}`;
    // Monotone cubic interpolation: curves stay within adjacent point values.
    const slopes = points.slice(1).map((point, i) => (point[1] - points[i][1]) / (point[0] - points[i][0]));
    const tangent = points.map((_, i) => i === 0 ? slopes[0] : i === points.length - 1 ? slopes[slopes.length - 1] : slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2);
    slopes.forEach((slope, i) => { if (Math.abs(slope) < 1e-12) { tangent[i] = 0; tangent[i + 1] = 0; return; } const a = tangent[i] / slope; const b = tangent[i + 1] / slope; const sum = a * a + b * b; if (sum > 9) { const tau = 3 / Math.sqrt(sum); tangent[i] = tau * a * slope; tangent[i + 1] = tau * b * slope; } });
    return points.slice(1).reduce((path, point, index) => { const previous = points[index]; const third = (point[0] - previous[0]) / 3; return `${path}C${previous[0] + third},${previous[1] + third * tangent[index]} ${point[0] - third},${point[1] - third * tangent[index + 1]} ${point.join(',')}`; }, `M${points[0].join(',')}`);
  }
  function trendChart() {
    const rows = dashboard.monthly; const key = state.metric; const W = 720, H = 290, left = 53, right = 19, top = 17, bottom = 40;
    const domain = computeDomain(rows.flatMap(row => [row.actual[key], row.budget[key]])); const x = index => left + index * (W - left - right) / Math.max(1, rows.length - 1); const y = value => top + (domain.max - value) / (domain.max - domain.min) * (H - top - bottom);
    const actual = rows.map((row, index) => [x(index), y(row.actual[key])]); const budget = rows.map((row, index) => [x(index), y(row.budget[key])]);
    const selectedIndexes = rows.map((row, i) => row.selected ? i : -1).filter(i => i >= 0); const step = (W - left - right) / Math.max(1, rows.length - 1); const selectLeft = Math.max(left, x(selectedIndexes[0] ?? 0) - step / 2); const selectRight = Math.min(W - right, x(selectedIndexes.at(-1) ?? 8) + step / 2);
    const summary = `${text('chartTrend')} ${metricName(key)}. ${rows.map(row => `${label(row)}: ${number(row.actual[key])} / ${number(row.budget[key])}`).join('; ')}. MM CLP.`;
    const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="trend-title trend-desc"><title id="trend-title">${escape(text('chartTrend'))} ${escape(metricName(key))}</title><desc id="trend-desc">${escape(summary)}</desc><defs><linearGradient id="finance-trend-fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#4b9b85" stop-opacity=".18"/><stop offset="1" stop-color="#4b9b85" stop-opacity="0"/></linearGradient></defs>${state.period !== 'ytd' ? `<rect x="${selectLeft}" y="${top}" width="${selectRight - selectLeft}" height="${H - top - bottom}" rx="7" fill="var(--teal-soft)" opacity=".75"/>` : ''}${domain.ticks.map(value => `<line class="${value === 0 ? 'chart-zero' : 'chart-grid'}" x1="${left}" x2="${W - right}" y1="${y(value)}" y2="${y(value)}"/><text class="chart-label" x="${left - 9}" y="${y(value) + 3}" text-anchor="end">${escape(number(value, domain.step < 1 ? 1 : 0))}</text>`).join('')}<path d="${smoothPath(actual)}L${actual.at(-1)[0]},${y(0)}L${actual[0][0]},${y(0)}Z" fill="url(#finance-trend-fill)"/><path class="budget-line" d="${smoothPath(budget)}"/><path class="actual-line" d="${smoothPath(actual)}"/>${rows.map((row, i) => `<circle class="chart-dot" cx="${actual[i][0]}" cy="${actual[i][1]}" r="${row.selected ? 3.4 : 2.2}" opacity="${row.selected ? 1 : .5}"><title>${escape(label(row))}: ${escape(number(row.actual[key]))} MM CLP</title></circle><text class="chart-label" x="${x(i)}" y="${H - 13}" text-anchor="middle"${row.selected ? ' style="fill:var(--ink);font-weight:600"' : ''}>${monthsShort[state.lang][Number(row.month.slice(5, 7)) - 1]}</text>`).join('')}</svg>`;
    setHTML('trend-chart', svg);
    setHTML('trend-table', table([text('month'), text('demoActual'), text('budget'), text('variance')], rows.map(row => ({className: row.selected ? 'subtotal' : '', cells: [`${label(row)}${row.selected && state.period !== 'ytd' ? ` · ${text('chartSelected')}` : ''}`, number(row.actual[key], 2), number(row.budget[key], 2), signed(row.actual[key] - row.budget[key], 2)]})), `${metricName(key)} · MM CLP`));
  }
  function waterfallChart(steps, id, height = 285) {
    const W = 930, H = height, left = 52, right = 17, top = 32, bottom = 60; let cumulative = 0;
    const bars = steps.map(step => { const start = step.kind === 'total' ? 0 : cumulative; const end = step.kind === 'total' ? step.value : cumulative + step.value; cumulative = end; return {...step, start, end}; });
    const domain = computeDomain(bars.flatMap(bar => [bar.start, bar.end])); const y = value => top + (domain.max - value) / (domain.max - domain.min) * (H - top - bottom); const stride = (W - left - right) / Math.max(1, bars.length); const width = Math.min(100, stride * .54);
    const shortLabels = item => { const words = item.label.split(' '); if (words.length <= 2) return [item.label]; const mid = Math.ceil(words.length / 2); return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')]; };
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="${id}-title ${id}-desc"><title id="${id}-title">${escape(text('chartWaterfall'))}</title><desc id="${id}-desc">${escape(steps.map(step => `${step.label}: ${number(step.value, 2)} MM CLP`).join('; '))}</desc>${domain.ticks.map(value => `<line class="${value === 0 ? 'chart-zero' : 'chart-grid'}" x1="${left}" x2="${W - right}" y1="${y(value)}" y2="${y(value)}"/><text class="chart-label" x="${left - 9}" y="${y(value) + 3}" text-anchor="end">${escape(number(value, domain.step < 1 ? 1 : 0))}</text>`).join('')}${bars.map((bar, index) => { const center = left + stride * (index + .5); const topY = Math.min(y(bar.start), y(bar.end)); const boxHeight = Math.max(1, Math.abs(y(bar.end) - y(bar.start))); const color = bar.kind === 'total' ? 'var(--chart-total)' : bar.value >= 0 ? 'var(--teal)' : 'var(--negative)'; const labelY = topY - 10; return `${index < bars.length - 1 ? `<line class="waterfall-connector" x1="${center + width / 2}" x2="${center + stride - width / 2}" y1="${y(bar.end)}" y2="${y(bar.end)}"/>` : ''}<rect x="${center - width / 2}" y="${topY}" width="${width}" height="${boxHeight}" rx="4" fill="${color}"><title>${escape(bar.label)}: ${escape(number(bar.value, 2))} MM CLP</title></rect><text class="chart-value" x="${center}" y="${labelY}" text-anchor="middle">${escape(bar.kind === 'delta' ? signed(bar.value, 1) : number(bar.value, 1))}</text><text class="chart-label" x="${center}" y="${H - bottom + 24}" text-anchor="middle">${shortLabels(bar).map((part, line) => `<tspan x="${center}" dy="${line ? 14 : 0}">${escape(part)}</tspan>`).join('')}</text>`; }).join('')}</svg>`;
  }
  function renderOverview() {
    const {actual, delta, cash} = dashboard;
    animateValue('overview-revenue', actual.revenue, value => number(value, 1)); animateValue('overview-ebitda', actual.ebitda, value => number(value, 1)); animateValue('overview-margin', actual.ebitdaMargin, value => percent(value)); animateValue('overview-cash', cash.closing, value => number(value, 1));
    comparison('overview-revenue-delta', delta.revenue); comparison('overview-ebitda-delta', delta.ebitda); comparison('overview-margin-delta', delta.ebitdaMargin, true);
    setText('overview-cash-delta', `${signed(cash.netChange)} MM CLP ${text('closingVersusOpening')}`);
    setText('overview-period', `${label(dashboard.period)} · ${text('dataSourceFoot')}`);
    const gap = delta.ebitda.value; setText('reading-title', text(Math.abs(gap) < 1e-6 ? 'onPlanTitle' : gap > 0 ? 'revenueUpTitle' : 'revenueDownTitle'));
    setText('reading-copy', phrase('readingSummary', {amount: number(Math.abs(gap), 1), direction: text(gap >= 0 ? 'above' : 'below'), revenue: number(actual.revenue, 1)}));
    const largest = [...dashboard.products].sort((a, b) => b.actual.contribution - a.actual.contribution)[0];
    setText('reading-product', largest ? label(largest, 'name') : text('noData')); setText('reading-contribution', largest ? number(largest.actual.contribution, 1) : '—');
    trendChart();
  }
  function renderProfit() {
    const {actual, budget, products} = dashboard;
    const metricRows = [
      ['revenue', 'subtotal'], ['variableCosts', ''], ['grossProfit', 'subtotal'], ['opex', ''], ['ebitda', 'total'], ['depreciation', ''], ['ebit', 'subtotal'], ['interest', ''], ['preTaxIncome', 'subtotal'], ['tax', ''], ['netIncome', 'total']
    ];
    const costs = new Set(['variableCosts', 'opex', 'depreciation', 'interest', 'tax']);
    setHTML('statement-table', table([text('concept'), text('actualShort'), text('budgetShort'), text('variance')], metricRows.map(([key, className]) => {
      const difference = actual[key] - budget[key]; const effect = costs.has(key) ? -difference : difference; const assessment = Math.abs(effect) < 1e-9 ? text('unchanged') : text(effect > 0 ? 'favorable' : 'unfavorable');
      return {className, cells: [metricName(key), number(actual[key], 1), number(budget[key], 1), {html: `<span class="variance ${Math.abs(effect) < 1e-9 ? '' : effect > 0 ? 'positive' : 'negative'}" title="${escape(assessment)}">${escape(signed(difference, 1))}<span class="sr-only"> · ${escape(assessment)}</span></span>`}]};
    }), `${label(dashboard.period)} · MM CLP`));
    const maxContribution = Math.max(1, ...products.map(product => Math.abs(product.actual.contribution)));
    setHTML('product-bars', products.map(product => `<div class="product-bar"><div class="product-bar-head"><span class="product-name">${escape(label(product, 'name'))}</span><strong>${escape(percent(product.actual.contributionMargin))}</strong></div><div class="product-bar-track" aria-hidden="true"><span style="width:${Math.abs(product.actual.contribution) / maxContribution * 100}%;background:${product.actual.contribution < 0 ? 'var(--negative)' : escape(product.color || 'var(--teal)')}"></span></div><div class="product-bar-foot"><span>${escape(number(product.actual.contribution, 1))} MM CLP</span><span>${escape(percent(product.actual.mixShare))} ${escape(text('mix').toLowerCase())}</span></div></div>`).join(''));
    const bridgeLabels = ['budgetEBITDA', 'volumeEffect', 'priceEffect', 'costEffect', 'opexEffect', 'demoEBITDA'];
    const bridge = dashboard.bridge.map((step, index) => ({...step, label: text(bridgeLabels[index])}));
    setHTML('profit-bridge', waterfallChart(bridge, 'profit-waterfall'));
    setHTML('bridge-table', table([text('concept'), 'MM CLP'], bridge.map(step => ({className: step.kind === 'total' ? 'subtotal' : '', cells: [step.label, step.kind === 'total' ? number(step.value, 2) : signed(step.value, 2)]})), `${text('bridgeTitle')} ${label(dashboard.period)}`));
    setHTML('product-table', table([text('family'), text('unitVolume'), text('revenueShort'), text('variableShort'), text('contribution'), text('contributionMargin')], products.map(product => ({cells: [label(product, 'name'), number(product.actual.volume, 0), number(product.actual.revenue, 1), number(product.actual.variableCosts, 1), number(product.actual.contribution, 1), percent(product.actual.contributionMargin)]})), `${label(dashboard.period)} · ${text('demoShort')}`));
  }
  function cashItems(rows) { return rows.map(([key, value]) => `<div class="cash-item"><span>${escape(text(key))}</span><b>${escape(signed(value, 1))}</b></div>`).join(''); }
  function renderCash() {
    const cash = dashboard.cash;
    animateValue('cash-opening', cash.opening, value => number(value, 1)); animateValue('cash-change', cash.netChange, value => signed(value, 1)); animateValue('cash-closing', cash.closing, value => number(value, 1));
    const bridge = [{label: text('openingCash'), value: cash.opening, kind: 'total'}, {label: text('operating'), value: cash.operating, kind: 'delta'}, {label: text('investing'), value: cash.investing, kind: 'delta'}, {label: text('financing'), value: cash.financing, kind: 'delta'}, {label: text('closingCash'), value: cash.closing, kind: 'total'}];
    setHTML('cash-bridge', waterfallChart(bridge, 'cash-waterfall', 285));
    const categories = [
      {key: 'operating', amount: cash.operating, rows: [['incomeCollected', cash.customerReceipts], ['suppliersPaid', -cash.supplierPayments], ['operatingExpensesPaid', -cash.opexPaid], ['interestPaid', -cash.interestPaid], ['taxesPaid', -cash.taxPaid]]},
      {key: 'investing', amount: cash.investing, rows: [['capex', -cash.capex], ['assetDisposals', cash.assetDisposals]]},
      {key: 'financing', amount: cash.financing, rows: [['debtDraw', cash.debtDraw], ['principalRepayment', -cash.principalRepayment], ['dividends', -cash.dividends]]}
    ];
    setHTML('cash-categories', categories.map(category => `<div><div class="cash-category-head"><span>${escape(text(category.key))}</span><strong>${escape(signed(category.amount, 1))}</strong></div>${cashItems(category.rows)}</div>`).join(''));
    const operatingRows = [['netIncome', cash.netIncome], ['depreciation', cash.depreciation], ['receivablesChange', -cash.receivablesChange], ['inventoryChange', -cash.inventoryChange], ['payablesChange', cash.payablesChange], ['cashOperation', cash.operating]];
    setHTML('cash-operating-table', table([text('concept'), text('impactIncome')], operatingRows.map(([key, value], index) => ({className: index === operatingRows.length - 1 ? 'total' : '', cells: [text(key), signed(value, 1)]})), `${label(dashboard.period)} · MM CLP`));
    setHTML('working-capital', [['receivables', cash.receivablesChange, -cash.receivablesChange], ['inventory', cash.inventoryChange, -cash.inventoryChange], ['payables', cash.payablesChange, cash.payablesChange]].map(([key, change, effect]) => `<div class="working-row"><span>${escape(text(key))}</span><strong>${escape(signed(change, 1))}</strong><p>${escape(number(cash.openingBalances[key], 1))} → ${escape(number(cash.closingBalances[key], 1))} MM CLP</p><small>${escape(text(Math.abs(effect) < 1e-8 ? 'zeroCashEffect' : effect > 0 ? 'cashRelease' : 'cashUse'))}</small></div>`).join(''));
    const monthly = dashboard.monthly.filter(row => row.selected);
    setHTML('cash-monthly-table', table([text('month'), text('openingCash'), text('operating'), text('investing'), text('financing'), text('closingCash')], monthly.map(row => ({cells: [label(row), number(row.cash.opening, 1), signed(row.cash.operating, 1), signed(row.cash.investing, 1), signed(row.cash.financing, 1), number(row.cash.closing, 1)]})), `${text('fullCashTrace')} · MM CLP`));
  }
  function renderDashboard() {
    dashboard = Model.dashboard(DATA, state.period);
    dirtyPanels.vision = true;
    dirtyPanels.rentabilidad = true;
    dirtyPanels.caja = true;
    $('period-select').value = state.period;
    $('metric-select').value = state.metric;
    renderVisiblePanel();
  }
  function renderVisiblePanel() {
    if (!dirtyPanels[state.tab]) return;
    if (state.tab === 'vision') renderOverview();
    else if (state.tab === 'rentabilidad') renderProfit();
    else if (state.tab === 'caja') renderCash();
    else if (state.tab === 'inversion') renderProject({force: true});
    dirtyPanels[state.tab] = false;
  }
  function fieldValue(field) { return state.params[field.key] * (field.rate ? 100 : 1); }
  function inputMarkup(field) {
    const value = fieldValue(field); const progress = (value - field.min) / (field.max - field.min) * 100; const unit = field.unit === 'years' ? text('years') : field.unit;
    const step = field.key === 'years' ? '1' : 'any';
    return `<div class="parameter" data-parameter="${field.key}"><div class="parameter-topline"><label for="param-${field.key}">${escape(text(field.label))}</label><span class="parameter-input"><input id="param-${field.key}" data-param="${field.key}" type="number" inputmode="${field.key === 'years' ? 'numeric' : 'decimal'}" value="${value}" min="${field.min}" max="${field.max}" step="${step}"${field.help ? ` aria-describedby="help-${field.key}"` : ''}><span>${escape(unit)}</span></span></div><input type="range" id="range-${field.key}" data-range="${field.key}" min="${field.min}" max="${field.max}" step="${field.step}" value="${value}" style="--progress:${progress}%" aria-label="${escape(text(field.label))}" aria-valuetext="${escape(number(value, field.key === 'years' ? 0 : 1))} ${escape(unit)}"><div class="parameter-range" aria-hidden="true"><span>${escape(number(field.min, 0))} ${escape(unit)}</span><span>${escape(number(field.max, 0))} ${escape(unit)}</span></div>${field.help ? `<p class="parameter-help" id="help-${field.key}">${escape(text(field.help))}</p>` : ''}</div>`;
  }
  function presetName(preset) { return preset === 'prudente' || preset === 'prudent' ? text('prudent') : preset === 'impulso' || preset === 'momentum' ? text('momentum') : preset === 'base' ? text('base') : text('custom'); }
  function renderInputs() {
    setHTML('primary-inputs', FIELD_DEFS.filter(field => field.primary).map(inputMarkup).join(''));
    setHTML('secondary-inputs', FIELD_DEFS.filter(field => !field.primary).map(inputMarkup).join(''));
    setHTML('project-presets', DATA.projectPresets.map(preset => `<button type="button" data-preset="${escape(preset.id)}" aria-pressed="${state.preset === preset.id}" title="${escape(label(preset, 'description') || '')}">${escape(label(preset) || presetName(preset.id))}</button>`).join(''));
    $('project-presets').setAttribute('aria-label', text('scenarioPresets'));
    $('project-errors').hidden = true;
    inputsDirty = false;
  }
  function syncInputValues() {
    if (inputsDirty) renderInputs();
    FIELD_DEFS.forEach(field => {
      const value = fieldValue(field); const unit = field.unit === 'years' ? text('years') : field.unit; const input = $(`param-${field.key}`); const range = $(`range-${field.key}`);
      input.value = String(Number(value.toFixed(8))); input.removeAttribute('aria-invalid');
      range.value = String(value); range.style.setProperty('--progress', `${Math.max(0, Math.min(100, (value - field.min) / (field.max - field.min) * 100))}%`); range.setAttribute('aria-valuetext', `${number(value, field.key === 'years' ? 0 : 1)} ${unit}`);
    });
  }
  function projectChart() {
    const rows = project.rows; const W = 790, H = 302, left = 58, right = 18, top = 24, bottom = 43; const domain = computeDomain(rows.flatMap(row => [row.freeCashFlow, row.cumulativeDiscounted])); const x = index => left + (index + .5) * (W - left - right) / rows.length; const y = value => top + (domain.max - value) / (domain.max - domain.min) * (H - top - bottom); const width = Math.min(44, (W - left - right) / rows.length * .41); const points = rows.map((row, i) => [x(i), y(row.cumulativeDiscounted)]);
    const desc = rows.map(row => `${row.year === 0 ? text('initial') : `${text('year')} ${row.year}`}: ${number(row.freeCashFlow, 2)}, ${text('accumulatedDiscounted')}: ${number(row.cumulativeDiscounted, 2)}`).join('; ');
    setHTML('project-cash-chart', `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="investment-chart-title investment-chart-desc"><title id="investment-chart-title">${escape(text('chartProject'))}</title><desc id="investment-chart-desc">${escape(desc)}. MM CLP.</desc>${domain.ticks.map(value => `<line class="${value === 0 ? 'chart-zero' : 'chart-grid'}" x1="${left}" x2="${W - right}" y1="${y(value)}" y2="${y(value)}"/><text class="chart-label" x="${left - 9}" y="${y(value) + 3}" text-anchor="end">${escape(number(value, domain.step < 1 ? 1 : 0))}</text>`).join('')}${rows.map((row, index) => `<rect x="${x(index) - width / 2}" y="${Math.min(y(0), y(row.freeCashFlow))}" width="${width}" height="${Math.max(.6, Math.abs(y(row.freeCashFlow) - y(0)))}" rx="3" fill="${row.freeCashFlow >= 0 ? 'var(--teal)' : 'var(--negative)'}" opacity=".88"><title>${escape(row.year === 0 ? text('initial') : `${text('year')} ${row.year}`)}: ${escape(number(row.freeCashFlow, 2))} MM CLP</title></rect><text class="chart-label" x="${x(index)}" y="${H - 14}" text-anchor="middle">${row.year === 0 ? 't₀' : row.year}</text>`).join('')}<path d="${smoothPath(points)}" fill="none" stroke="var(--copper)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>${points.map((point, index) => `<circle cx="${point[0]}" cy="${point[1]}" r="3" fill="var(--surface)" stroke="var(--copper)" stroke-width="1.8"><title>${escape(text('accumulatedDiscounted'))}: ${escape(number(rows[index].cumulativeDiscounted, 2))} MM CLP</title></circle>`).join('')}<text class="chart-label" x="${W - right}" y="${H - 1}" text-anchor="end">${escape(text('year'))}</text></svg>`);
  }
  function heatColor(value, maxAbs) {
    const strength = Math.min(1, Math.abs(value) / Math.max(1, maxAbs));
    const dark = root.dataset.theme === 'dark';
    if (dark) return value < 0 ? {bg: `hsl(12 23% ${20 + 10 * strength}%)`, ink: '#f2c6b9'} : {bg: `hsl(160 25% ${18 + 10 * strength}%)`, ink: '#c6efdb'};
    return value < 0 ? {bg: `hsl(17 43% ${95 - 18 * strength}%)`, ink: '#713b2e'} : {bg: `hsl(151 32% ${95 - 27 * strength}%)`, ink: '#1d5445'};
  }
  function sensitivityRates() {
    const base = sensitivityRateAnchor; const start = Math.max(0, Math.min(.32, base - .04));
    return Array.from({length: 5}, (_, index) => Number((start + index * .02).toFixed(8)));
  }
  function renderSensitivity() {
    // An anchor makes successive heatmap selections stable instead of moving the grid.
    const rates = sensitivityRates(); const anchor = sensitivityAnchor;
    const testParams = {...state.params, savings: anchor}; const multipliers = [.7, .85, 1, 1.15, 1.3];
    const values = Model.sensitivity(testParams, {rates, savingsMultipliers: multipliers});
    const maxAbs = Math.max(1, ...values.cells.map(cell => Math.abs(cell.npv)));
    setText('sensitivity-description', phrase('savingsAnchor', {amount: number(anchor, 1)}));
    setHTML('sensitivity-table', `<table class="sensitivity-table" aria-label="${escape(text('sensitivityLabel'))}"><caption>${escape(text('heatAxis'))}</caption><thead><tr><th scope="col">${escape(text('heatRow'))}</th>${rates.map(rate => `<th scope="col">${escape(percent(rate, 1))}</th>`).join('')}</tr></thead><tbody>${multipliers.map(multiplier => `<tr><th scope="row">${escape(number(anchor * multiplier, 1))} MM CLP<span>${escape(number(multiplier * 100, 0))} % ${escape(text('base').toLowerCase())}</span></th>${rates.map(rate => { const cell = values.cells.find(item => Math.abs(item.rate - rate) < 1e-9 && Math.abs(item.savingsMultiplier - multiplier) < 1e-9); const active = Math.abs(state.params.savings - anchor * multiplier) < 1e-7 && Math.abs(state.params.discountRate - rate) < 1e-9; const color = heatColor(cell.npv, maxAbs); const legal = anchor * multiplier <= FIELD_DEFS.find(field => field.key === 'savings').max; const aria = `${text('apply')}: ${text('savings')} ${number(anchor * multiplier, 1)} MM CLP, ${text('discountRate')} ${percent(rate, 1)}, ${text('npv')} ${number(cell.npv, 2)} MM CLP`; return `<td><button type="button" class="sensitivity-cell" data-sensitive-rate="${rate}" data-sensitive-savings="${anchor * multiplier}" aria-pressed="${active}" aria-label="${escape(aria)}" style="--cell-bg:${color.bg};--cell-ink:${color.ink}"${legal ? '' : ' disabled'}>${escape(number(cell.npv, 1))}${active ? `<small>${escape(text('activeCell'))}</small>` : ''}</button></td>`; }).join('')}</tr>`).join('')}</tbody></table>`);
  }
  function renderProjectTable() {
    const headers = [text('year'), text('savingsTable'), text('opexTable'), text('depreciationTable'), text('taxTable'), 'CAPEX', text('workingTable'), text('residualTable'), text('freeCashFlow'), text('discountedFlow')];
    setHTML('project-flows-table', table(headers, project.rows.map(row => ({className: row.year === 0 ? 'subtotal' : '', cells: [row.year === 0 ? 't₀' : `${text('year')} ${row.year}`, number(row.savings, 1), number(-row.incrementalOpex, 1), number(row.depreciation, 1), number(-row.tax, 1), number(row.capex, 1), number(row.workingCapital, 1), number(row.terminalValue, 1), number(row.freeCashFlow, 1), number(row.discountedCashFlow, 1)]})), `${text('projectModel')} · MM CLP`));
    const laterPresentValue = project.rows.slice(1).reduce((sum, row) => sum + row.discountedCashFlow, 0);
    setHTML('project-table-foot', `<span>${escape(text('npv'))} = ${escape(number(laterPresentValue, 2))} − ${escape(number(project.initialInvestment, 2))} = <strong>${escape(number(project.npv, 2))} MM CLP</strong></span><span>${escape(text('exactModelNote'))}</span>`);
    setHTML('print-assumptions', `<h3>${escape(text('assumptionsTitle'))} · ${escape(presetName(state.preset))}</h3><dl>${FIELD_DEFS.map(field => `<div><dt>${escape(text(field.label))}</dt><dd>${escape(number(fieldValue(field), field.key === 'years' ? 0 : 2))} ${escape(field.unit === 'years' ? text('years') : field.unit)}</dd></div>`).join('')}</dl>`);
  }
  function renderProject({force = false} = {}) {
    project = Model.project(state.params);
    dirtyPanels.inversion = true;
    if (!force && state.tab !== 'inversion') return;
    if (inputsDirty) renderInputs();
    animateValue('project-npv', project.npv, value => number(value, 1));
    animateValue('project-irr', project.irr, value => finite(value) ? percent(value, 1) : '—');
    animateValue('project-payback', project.payback, value => finite(value) ? `${number(value, 1)} ${text('years')}` : text('noRecovery'));
    animateValue('project-discounted-payback', project.discountedPayback, value => finite(value) ? `${number(value, 1)} ${text('years')}` : text('noRecovery'));
    $('project-npv').closest('.project-value-card').classList.toggle('is-negative', project.npv < 0);
    const statusKey = project.irrStatus === 'unique' ? 'irrUnique' : project.irrStatus === 'non-conventional' ? 'irrNonConventional' : project.irrStatus === 'no-root' ? 'irrNoRoot' : 'irrNumerical';
    setText('project-irr-caption', text(statusKey));
    setText('project-discount-caption', `${percent(state.params.discountRate)} · ${phrase('recoveryHorizon', {years: state.params.years})}`);
    setText('scenario-badge', presetName(state.preset));
    setText('project-verdict', phrase(Math.abs(project.npv) < .005 ? 'npvZeroVerdict' : project.npv > 0 ? 'npvPositiveVerdict' : 'npvNegativeVerdict', {rate: percent(state.params.discountRate)}));
    $$('[data-preset]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.preset === state.preset)));
    projectChart(); renderSensitivity(); renderProjectTable();
    dirtyPanels.inversion = false;
  }
  function queueProject() {
    if (projectFrame) cancelAnimationFrame(projectFrame);
    projectFrame = requestAnimationFrame(() => { projectFrame = 0; renderProject(); persist(); announce(`${text('scenarioChanged')} ${text('npv')}: ${number(project.npv, 1)} MM CLP.`, 550); });
  }
  function applyParameters(params, preset = 'custom', changeAnchor = true) {
    const validation = Model.validateProject(params);
    if (!validation.valid || !inFieldRange(validation.params)) return false;
    state.params = validation.params; state.preset = preset;
    if (changeAnchor) { sensitivityAnchor = state.params.savings; sensitivityRateAnchor = state.params.discountRate; }
    syncInputValues(); $('project-errors').hidden = true; queueProject(); return true;
  }
  function onNumberInput(event) {
    const element = event.target; const key = element.dataset.param || element.dataset.range; if (!key) return;
    const field = FIELD_DEFS.find(item => item.key === key); if (!field) return;
    const value = element.value.trim() === '' ? NaN : Number(element.value);
    const legal = finite(value) && value >= field.min && value <= field.max && (key !== 'years' || Number.isInteger(value));
    if (!legal) { $(`param-${key}`).setAttribute('aria-invalid', 'true'); setText('project-errors', `${text(field.label)}: ${text('outOfRange')} ${text('invalidParams')}`); $('project-errors').hidden = false; return; }
    $(`param-${key}`).removeAttribute('aria-invalid');
    if (element.dataset.range) $(`param-${key}`).value = String(value);
    else $(`range-${key}`).value = String(value);
    const range = $(`range-${key}`); range.style.setProperty('--progress', `${(value - field.min) / (field.max - field.min) * 100}%`); range.setAttribute('aria-valuetext', `${number(value, key === 'years' ? 0 : 1)} ${field.unit === 'years' ? text('years') : field.unit}`);
    // Any invalid sibling keeps the last complete, valid scenario visible.
    const current = {...state.params}; let allValid = true;
    FIELD_DEFS.forEach(item => { const input = $(`param-${item.key}`); const raw = input.value.trim() === '' ? NaN : Number(input.value); if (!finite(raw) || raw < item.min || raw > item.max || (item.key === 'years' && !Number.isInteger(raw))) { allValid = false; return; } current[item.key] = raw / (item.rate ? 100 : 1); });
    if (!allValid) return;
    const validation = Model.validateProject(current); if (!validation.valid) { setText('project-errors', text('invalidParams')); $('project-errors').hidden = false; return; }
    state.params = validation.params; state.preset = 'custom'; sensitivityAnchor = state.params.savings; sensitivityRateAnchor = state.params.discountRate;
    $('project-errors').hidden = true; queueProject();
  }
  function updateHeading() {
    const suffix = {vision: 'Vision', rentabilidad: 'Profit', caja: 'Cash', inversion: 'Invest'}[state.tab];
    $('page-title').innerHTML = text(`heading${suffix}`); $('page-lead').textContent = text(`lead${suffix}`);
    setText('mobile-view-name', text({vision: 'tabVision', rentabilidad: 'tabProfit', caja: 'tabCash', inversion: 'tabInvest'}[state.tab]));
    // Period affects business results only; investment explicitly has its own horizon.
    $('period-select').disabled = state.tab === 'inversion';
    $('period-select').title = state.tab === 'inversion' ? text('projectModel') : '';
    const all = {vision: 'tabVision', rentabilidad: 'tabProfit', caja: 'tabCash', inversion: 'tabInvest'};
    TABS.forEach(key => { $(`panel-${key}`).dataset.printTitle = text(all[key]); });
  }
  function finishAnimations() {
    for (const [id, frame] of numberAnimations) {
      cancelAnimationFrame(frame);
      const node = $(id);
      if (node) {
        const target = node.dataset.value === '' ? null : Number(node.dataset.value);
        node.textContent = (numberFormatters.get(id) || number)(target);
        node.dataset.currentValue = node.dataset.value;
      }
    }
    numberAnimations.clear();
    transitionToken += 1;
    if (tabAnimation) { tabAnimation.cancel(); tabAnimation = null; }
    if (panelAnimation) { panelAnimation.cancel(); panelAnimation = null; }
    $('analysis-panels').style.height = '';
    $('analysis-panels').style.overflow = '';
  }
  function setTab(key, {focus = false, animate = true, report = true} = {}) {
    if (!TABS.includes(key)) return;
    const panels = $('analysis-panels'); const height = panels.getBoundingClientRect().height;
    transitionToken += 1; const token = transitionToken;
    if (tabAnimation) { tabAnimation.cancel(); tabAnimation = null; }
    if (panelAnimation) { panelAnimation.cancel(); panelAnimation = null; }
    panels.style.height = ''; panels.style.overflow = '';
    state.tab = key;
    TABS.forEach(tab => { const active = tab === key; const button = $(`tab-${tab}`); button.classList.toggle('is-active', active); button.setAttribute('aria-selected', String(active)); button.tabIndex = active ? 0 : -1; $(`panel-${tab}`).hidden = !active; });
    updateHeading(); renderVisiblePanel(); const activePanel = $(`panel-${key}`);
    if (animate && canAnimate() && typeof activePanel.animate === 'function') {
      const nextHeight = panels.getBoundingClientRect().height;
      panelAnimation = activePanel.animate([{opacity: .2, transform: 'translateY(9px)'}, {opacity: 1, transform: 'translateY(0)'}], {duration: 420, easing: 'cubic-bezier(.22,1,.36,1)'});
      if (height > 0 && nextHeight > 0 && Math.abs(nextHeight - height) > 1 && typeof panels.animate === 'function') {
        panels.style.overflow = 'clip';
        tabAnimation = panels.animate([{height: `${height}px`}, {height: `${nextHeight}px`}], {duration: 430, easing: 'cubic-bezier(.22,1,.36,1)'});
        tabAnimation.onfinish = () => { if (token === transitionToken) { panels.style.overflow = ''; tabAnimation = null; } };
      }
    }
    if (focus) $(`tab-${key}`).focus();
    if (report) { persist(); announce(`${text('viewChanged')} ${plainText(text({vision: 'tabVision', rentabilidad: 'tabProfit', caja: 'tabCash', inversion: 'tabInvest'}[key]))}`); }
  }
  function updateMotion() {
    root.dataset.motion = state.paused || mediaMotion.matches ? 'paused' : 'active';
    const button = $('motion-toggle'); button.setAttribute('aria-pressed', String(state.paused || mediaMotion.matches)); button.setAttribute('aria-label', text(mediaMotion.matches ? 'motionReduced' : state.paused ? 'enableMotion' : 'reduceMotion')); button.title = button.getAttribute('aria-label'); button.disabled = mediaMotion.matches;
    button.innerHTML = state.paused || mediaMotion.matches ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 4 12 8-12 8z"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';
    if (!canAnimate()) finishAnimations();
  }
  function setTheme(theme, remember = false) {
    if (!['light', 'dark'].includes(theme)) return;
    root.dataset.theme = theme;
    $('theme-toggle').setAttribute('aria-pressed', String(theme === 'dark'));
    $('theme-toggle').setAttribute('aria-label', text(theme === 'dark' ? 'toggleLight' : 'toggleDark'));
    if (remember) try { localStorage.setItem('essmor-theme', theme); } catch (_) {}
    if (project && state.tab === 'inversion' && !dirtyPanels.inversion) renderSensitivity();
    else dirtyPanels.inversion = true;
  }
  function translate() {
    root.lang = state.lang;
    document.title = state.lang === 'en' ? 'ESSMOR · Industrial finance' : 'ESSMOR · Finanzas industriales';
    $$('[data-i18n]').forEach(element => { element.innerHTML = text(element.dataset.i18n); });
    $$('[data-lang]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.lang === state.lang)));
    const periodOptions = [text('ytd'), text('quarter1'), text('quarter2'), text('quarter3'), ...monthsKeys.map(text)];
    Array.from($('period-select').options).forEach((option, index) => { option.textContent = periodOptions[index]; });
    Array.from($('metric-select').options).forEach(option => { option.textContent = metricName(option.value); });
    $('finance-tabs').setAttribute('aria-label', text('analysisViews')); $('finance-tabs').setAttribute('aria-orientation', smallScreen.matches ? 'horizontal' : 'vertical');
    document.querySelector('.language-switch').setAttribute('aria-label', text('language'));
    $('reset-scenario').setAttribute('aria-label', text('reset')); $('reset-scenario').title = text('reset');
    $('print-report').setAttribute('aria-label', text('print')); $('print-report').title = `${text('print')} · ${text('printOnly')}`;
    $$('[data-home-link]').forEach(link => { link.setAttribute('href', state.lang === 'en' ? '../en/index.html#trabajo' : '../index.html#trabajo'); link.setAttribute('aria-label', `ESSMOR · ${text('portfolio')}`); });
    if (storageUnavailable) { setText('storage-note', text('storageWarning')); $('storage-note').hidden = false; }
    TABS.forEach(key => { dirtyPanels[key] = true; });
    inputsDirty = true;
    project = Model.project(state.params);
    setTheme(root.dataset.theme || (mediaDark.matches ? 'dark' : 'light'));
    renderDashboard(); updateHeading(); updateMotion();
  }
  function updatePrintStamp() {
    if (projectFrame) { cancelAnimationFrame(projectFrame); projectFrame = 0; }
    // Keep printed values at their targets, even if the user prints during a tween.
    const wasVisible = state.visible; state.visible = false; finishAnimations();
    // Printing is the one explicit action that prepares every view. Ordinary
    // navigation draws only the selected view and keeps other views cached.
    dashboard = Model.dashboard(DATA, state.period);
    renderOverview(); renderProfit(); renderCash(); renderProject({force: true});
    TABS.forEach(key => { dirtyPanels[key] = false; });
    state.visible = wasVisible;
    if (!printDetailsState) printDetailsState = $$('details').map(element => ({element, open: element.open}));
    printDetailsState.forEach(({element}) => { element.open = true; });
    setHTML('print-stamp', `<strong>${escape(text('printTitle'))}</strong><br>${escape(text('printMeta'))}<br>${escape(text('periodLabel'))}: ${escape(label(dashboard.period))}. ${escape(text('printedAt'))} ${escape(new Intl.DateTimeFormat(loc(), {dateStyle: 'medium', timeStyle: 'short'}).format(new Date()))}`);
  }
  function downloadScenario() {
    // Export reads the model directly, independently of which charts are drawn.
    project = Model.project(state.params);
    dashboard = Model.dashboard(DATA, state.period);
    const report = {schemaVersion: 1, title: 'ESSMOR · Finanzas industriales', generatedAt: new Date().toISOString(), synthetic: true, currency: 'CLP', unit: 'MMCLP', unitDefinition: '1 MMCLP = 1000000 CLP', cutOff: DATA.meta.cutoff, scope: {es: DATA.meta.source, en: DATA.meta.sourceEn}, managementPeriod: dashboard.period, management: {actual: dashboard.actual, budget: dashboard.budget, products: dashboard.products, cash: dashboard.cash, bridge: dashboard.bridge}, investment: {title: DATA.meta.projectTitle, independentOfManagementResults: true, preset: state.preset, params: state.params, npv: project.npv, irr: project.irr, irrStatus: project.irrStatus, payback: project.payback, paybackStatus: project.paybackStatus, discountedPayback: project.discountedPayback, discountedPaybackStatus: project.discountedPaybackStatus, cashflows: project.cashflows, rows: project.rows, assumptions: project.assumptions, warnings: project.warnings}, assumptions: DATA.assumptions, sources: DATA.sources};
    const blob = new Blob([JSON.stringify(report, null, 2)], {type: 'application/json;charset=utf-8'}); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `essmor-escenario-financiero-${state.period}.json`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); toast(text('scenarioSaved'));
  }
  $('finance-tabs').addEventListener('click', event => { const button = event.target.closest('[data-tab]'); if (button) setTab(button.dataset.tab); });
  $('finance-tabs').addEventListener('keydown', event => { const button = event.target.closest('[data-tab]'); if (!button) return; let index = TABS.indexOf(button.dataset.tab); if (['ArrowRight', 'ArrowDown'].includes(event.key)) index = (index + 1) % TABS.length; else if (['ArrowLeft', 'ArrowUp'].includes(event.key)) index = (index + TABS.length - 1) % TABS.length; else if (event.key === 'Home') index = 0; else if (event.key === 'End') index = TABS.length - 1; else return; event.preventDefault(); setTab(TABS[index], {focus: true}); });
  $$('[data-go]').forEach(button => button.addEventListener('click', () => { setTab(button.dataset.go, {focus: true}); $('page-title').scrollIntoView({behavior: canAnimate() ? 'smooth' : 'auto', block: 'start'}); }));
  $('period-select').addEventListener('change', event => { if (!PERIODS.includes(event.target.value)) return; state.period = event.target.value; renderDashboard(); persist(); announce(`${text('periodChanged')} ${label(dashboard.period)}`); });
  $('metric-select').addEventListener('change', event => { if (!['revenue', 'ebitda', 'netIncome'].includes(event.target.value)) return; state.metric = event.target.value; trendChart(); persist(); announce(`${text('chartTrend')} ${metricName(state.metric)}`); });
  $('primary-inputs').addEventListener('input', onNumberInput); $('secondary-inputs').addEventListener('input', onNumberInput);
  $('project-presets').addEventListener('click', event => { const button = event.target.closest('[data-preset]'); if (!button) return; const preset = DATA.projectPresets.find(item => item.id === button.dataset.preset); if (preset) applyParameters({...DATA.projectDefault, ...preset.params}, preset.id); });
  $('reset-scenario').addEventListener('click', () => { applyParameters({...DATA.projectDefault}, 'base'); toast(text('scenarioRestored')); });
  $('sensitivity-table').addEventListener('click', event => { const button = event.target.closest('[data-sensitive-rate]'); if (!button || button.disabled) return; const rate = Number(button.dataset.sensitiveRate); const savings = Number(button.dataset.sensitiveSavings); const scroll = $('sensitivity-table').scrollLeft; if (applyParameters({...state.params, discountRate: rate, savings}, 'custom', false)) { requestAnimationFrame(() => { const replacement = Array.from($('sensitivity-table').querySelectorAll('[data-sensitive-rate]')).find(node => Math.abs(Number(node.dataset.sensitiveRate) - rate) < 1e-9 && Math.abs(Number(node.dataset.sensitiveSavings) - savings) < 1e-7); if (replacement) replacement.focus({preventScroll: true}); $('sensitivity-table').scrollLeft = scroll; }); } });
  $$('[data-lang]').forEach(button => button.addEventListener('click', () => { if (!['es', 'en'].includes(button.dataset.lang)) return; state.lang = button.dataset.lang; translate(); try { if (location.protocol !== 'blob:' && location.protocol !== 'file:') { const url = new URL(location.href); url.searchParams.set('lang', state.lang); history.replaceState(null, '', url.href); } } catch (_) {} }));
  $('theme-toggle').addEventListener('click', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true));
  $('motion-toggle').addEventListener('click', () => { if (mediaMotion.matches) return; state.paused = !state.paused; updateMotion(); persist(); });
  $('print-report').addEventListener('click', () => { updatePrintStamp(); window.print(); });
  $('download-scenario').addEventListener('click', downloadScenario);
  addEventListener('beforeprint', updatePrintStamp);
  addEventListener('afterprint', () => { if (printDetailsState) { printDetailsState.forEach(({element, open}) => { element.open = open; }); printDetailsState = null; } });
  $$('[data-home-link]').forEach(link => link.addEventListener('click', event => {
    if (window.parent === window || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === '_blank') return;
    event.preventDefault(); event.stopPropagation();
    window.parent.postMessage({type: 'essmor:close'}, location.origin === 'null' || location.protocol === 'blob:' || location.protocol === 'file:' ? '*' : location.origin);
  }));
  document.addEventListener('keydown', event => { if (event.key !== 'Escape') return; const details = document.activeElement?.closest('details[open]'); if (details && (details.id === 'methodology' || details.classList.contains('assumption-details'))) { details.open = false; details.querySelector('summary')?.focus(); event.preventDefault(); } const toastNode = $('finance-toast'); if (!toastNode.hidden) toastNode.hidden = true; });
  function visibility(visible, fromParent = false) { if (fromParent) parentVisible = visible; state.visible = parentVisible && visible && !document.hidden; root.classList.toggle('is-suspended', !state.visible); if (!state.visible) finishAnimations(); }
  document.addEventListener('visibilitychange', () => visibility(!document.hidden));
  addEventListener('message', event => { if (event.source !== window.parent || !event.data || typeof event.data !== 'object') return; if (event.data.type === 'essmor:theme') setTheme(event.data.theme); if (event.data.type === 'essmor:visibility') visibility(event.data.visible !== false, true); if (event.data.type === 'essmor:motion' && typeof event.data.paused === 'boolean') { state.paused = event.data.paused; updateMotion(); } });
  mediaMotion.addEventListener?.('change', updateMotion); smallScreen.addEventListener?.('change', () => $('finance-tabs').setAttribute('aria-orientation', smallScreen.matches ? 'horizontal' : 'vertical'));
  mediaDark.addEventListener?.('change', event => { let saved; try { saved = localStorage.getItem('essmor-theme'); } catch (_) {} if (saved !== 'light' && saved !== 'dark') setTheme(event.matches ? 'dark' : 'light'); });
  try {
    if (!Model || !Model.validateData(DATA).valid) throw new Error('Invalid financial dataset');
    translate(); setTab(state.tab, {animate: false, report: false});
    // Read-only observability for reproducible model/UI contract tests and exports.
    window.ESSMOR_FINANCE = Object.freeze({version: VERSION, getState: () => JSON.parse(JSON.stringify(state)), getDashboard: () => Model.dashboard(DATA, state.period), getProject: () => Model.project(state.params)});
  } catch (error) {
    $('analysis-panels').innerHTML = `<div class="surface" role="alert"><h2>${escape(text('loadError'))}</h2><p>${escape(text('loadFailed'))}</p></div>`;
    console.error('ESSMOR Finance initialization:', error);
  }
})();
