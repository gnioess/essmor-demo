#!/usr/bin/env node
/** Independent numerical oracles and conservation checks for the financial demo.
 * Usage: node tools/finanzas/verify_model.mjs [--json] [--report path]
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import './model.js';

const F = globalThis.FinanceModel;
const data = JSON.parse(fs.readFileSync(new URL('./data.json', import.meta.url), 'utf8'));
const originalData = JSON.stringify(data);
const results = [];
let checks = 0;
function check(condition, message) { checks += 1; assert.ok(condition, message); }
function same(actual, expected, message) { checks += 1; assert.deepEqual(actual, expected, message); }
function near(actual, expected, message, tolerance = 1e-9) {
  checks += 1;
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${message}: expected ${expected}; received ${actual}`);
}
function rejects(callback, message) { checks += 1; assert.throws(callback, RangeError, message); }
function test(name, callback) {
  const before = checks;
  try { callback(); results.push({name, ok: true, checks: checks - before}); }
  catch (error) { results.push({name, ok: false, checks: checks - before, error: error.message}); }
}
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function withoutProjectGrowth(overrides = {}) { return {capex: 100, savings: 0, incrementalOpex: 0, years: 2, discountRate: 0.1, taxRate: 0, residual: 0, workingCapital: 0, savingsGrowth: 0, ...overrides}; }
function assertFiniteTree(value, trail = 'result') {
  if (typeof value === 'number') check(Number.isFinite(value), `${trail} must be finite`);
  else if (Array.isArray(value)) value.forEach((item, index) => assertFiniteTree(item, `${trail}[${index}]`));
  else if (value && typeof value === 'object') Object.entries(value).forEach(([key, item]) => assertFiniteTree(item, `${trail}.${key}`));
}

test('NPV: closed-form cash-flow oracles, period zero, timing and zero rate', () => {
  near(F.npv(0.1, [-100, 60, 60]), 4.13223140495867, 'Two-year oracle');
  near(F.npv(0.1, [-100, 0, 121]), 0, 'Year-two timing');
  near(F.npv(0, [-100, 20, 30, 40]), -10, 'Zero discount rate');
  near(F.npv(0.8, [-100]), -100, 'Initial outlay is not discounted');
  near(F.npv(-0.1, [-100, 81]), -10, 'Admissible negative rate');
  near(F.npv(0.2, [0, -100, 144]), F.npv(0.2, [-100, 144]) / 1.2, 'Moving flows shifts present value');
  near(F.npv(-0.99999, Array(100).fill(0)), 0, 'All-zero flows stay zero at a numerically extreme rate');
  rejects(() => F.npv(-1, [-100, 110]), 'Rate of -100% is undefined');
  rejects(() => F.npv(NaN, [-100, 110]), 'NaN discount rate');
  rejects(() => F.npv(0.1, [-100, Infinity]), 'Infinite cash flow');
  rejects(() => F.npv(0.1, []), 'Empty cash-flow series');
  rejects(() => F.npv(-0.999, [-1, ...Array(1000).fill(1)]), 'Arithmetic overflow must not escape');
});

test('IRR: known roots, negative returns, zeros and ambiguity', () => {
  const expectedQuadraticRoot = (60 + Math.sqrt(60 * 60 + 4 * 100 * 60)) / 200 - 1;
  near(F.irr([-100, 60, 60]).value, expectedQuadraticRoot, 'Quadratic analytical root', 1e-10);
  near(F.irr([-100, 0, 121]).value, 0.1, 'Known +10% root', 1e-10);
  near(F.irr([-100, 0, 81]).value, -0.1, 'Known -10% root', 1e-10);
  near(F.irr([-100, 50, 50]).value, 0, 'Zero IRR', 1e-10);
  near(F.irr([0, -100, 110, 0]).value, 0.1, 'Leading and trailing zeros do not change root', 1e-10);
  near(F.irr([100, -110]).value, 0.1, 'Reversed conventional sign pattern', 1e-10);
  same(F.irr([-100, 0, 121]).status, 'unique', 'Unique root status');
  same(F.irr([0, 0, 0]).status, 'indeterminate', 'All-zero series has no unique IRR');
  same(F.irr([-100, -20]).status, 'no-root', 'All-negative series has no root');
  same(F.irr([100, 20]).status, 'no-root', 'All-positive series has no root');
  const ambiguous = F.irr([-100, 230, -132]);
  near(F.npv(0.1, [-100, 230, -132]), 0, 'First of two actual roots');
  near(F.npv(0.2, [-100, 230, -132]), 0, 'Second of two actual roots');
  same(ambiguous.value, null, 'Do not silently choose one of two roots');
  same(ambiguous.status, 'non-conventional', 'Ambiguous cash-flow warning');
  same(ambiguous.signChanges, 2, 'Zero-aware sign count');
  same(F.irr([-100, 10, -100]).value, null, 'Nonconventional series without a selected IRR');
  near(F.irr([-100e6, 60e6, 60e6]).value, expectedQuadraticRoot, 'Scale invariance', 1e-10);
  same(F.irr([-1e-308, 1e308]).status, 'numerical-limit', 'Numerical spread is reported, not fabricated');
  rejects(() => F.irr([-100, '110']), 'String cash flow rejected');
});

test('Project: explicit cash-flow oracle, no loss credit and terminal taxes', () => {
  const p = F.project(withoutProjectGrowth({savings: 50, incrementalOpex: 10, taxRate: 0.25, residual: 20, workingCapital: 20}));
  same(p.cashflows, [-120, 40, 75], 'Hand-calculated cash-flow series');
  near(p.npv, -120 + 40 / 1.1 + 75 / 1.21, 'Independent present value');
  near(p.rows[1].ebit, -10, 'Depreciation can create an accounting loss');
  near(p.rows[1].tax, 0, 'No tax refund is invented for that loss');
  near(p.rows[1].operatingCashFlow, 40, 'Depreciation is not a payment');
  near(p.rows[2].residualGross, 20, 'Final gross sale value');
  near(p.rows[2].residualTax, 5, 'Zero book value means residual gain is taxed');
  near(p.rows[2].terminalValue, 15, 'Net terminal asset value');
  near(p.rows[2].workingCapital, 20, 'Working capital recovered once');
  near(p.rows.reduce((total, row) => total + row.depreciation, 0), 100, 'Full CAPEX is depreciated once');
  near(p.rows.reduce((total, row) => total + row.capex, 0), -100, 'CAPEX is paid once at t0');
  near(p.rows.reduce((total, row) => total + row.workingCapital, 0), 0, 'Working-capital investment and recovery cancel undiscounted');
  near(p.rows.filter(row => row.year < p.params.years).reduce((total, row) => total + row.terminalValue, 0), 0, 'No premature residual');
  const profitable = F.project(withoutProjectGrowth({savings: 100, incrementalOpex: 20, taxRate: 0.25, residual: 20, workingCapital: 20}));
  same(profitable.cashflows, [-120, 72.5, 107.5], 'Profitable project oracle with tax shield');
  near(profitable.rows[1].tax, 7.5, 'Tax on positive EBIT');
  const zeroRate = F.project({...profitable.params, discountRate: 0});
  near(zeroRate.npv, 60, 'Zero-rate project NPV equals total cash surplus');
});

test('Payback: fractional operating recovery, no recovery and final lump sums', () => {
  near(F.payback([-100, 40, 40, 40]), 2.5, 'Conventional interpolation');
  same(F.payback([-100, 20, 20]), null, 'No recovery within horizon');
  same(F.payback([-100, 120, -40]), null, 'Transient recovery is not sustained');
  near(F.payback([-100, 120, -40, 40]), 2.5, 'A later durable recovery replaces a transient earlier crossing');
  near(F.payback([-0.3, 0.1, 0.2]), 2, 'Floating-point exact recovery');
  const residualOnly = F.project(withoutProjectGrowth({years: 5, discountRate: 0, residual: 200}));
  near(residualOnly.npv, 100, 'Terminal-only NPV oracle');
  near(residualOnly.payback, 5, 'A residual received at year five cannot repay at year 4.5');
  near(residualOnly.discountedPayback, 5, 'Same rule for discounted recovery at zero rate');
  const terminalNeeded = F.project(withoutProjectGrowth({savings: 40, residual: 100, discountRate: 0}));
  near(terminalNeeded.payback, 2, 'Final residual needed, so recovery is at final year-end');
  const operatingEnough = F.project(withoutProjectGrowth({savings: 60, residual: 100, discountRate: 0}));
  near(operatingEnough.payback, 1 + 40 / 60, 'Interpolate only operating cash, not final residual');
  const workingCapitalNeeded = F.project(withoutProjectGrowth({savings: 60, workingCapital: 100, discountRate: 0}));
  near(workingCapitalNeeded.payback, 2, 'Working-capital release cannot be received early');
  const base = F.project(data.projectDefault);
  check(base.discountedPayback > base.payback, 'Positive discount delays base-case recovery');
  near(base.discountedPayback, 5.171488953498196, 'Corrected operating-only interpolation baseline');
});

test('Project assumptions: real growth, independent tax and invalid inputs', () => {
  const p = F.project(withoutProjectGrowth({savings: 100, incrementalOpex: 20, savingsGrowth: 0.1, years: 3}));
  near(p.rows[1].savings, 100, 'Year-one savings');
  near(p.rows[2].savings, 110, 'Year-two real savings growth');
  near(p.rows[3].savings, 121, 'Year-three real savings growth');
  near(p.rows[3].incrementalOpex, 20, 'OPEX stays constant in real prices');
  same(p.priceBasis, 'real', 'Real price basis');
  same(p.timing, 'end-of-year', 'End-period discount timing');
  for (const invalid of [{capex: 0}, {capex: -1}, {savings: ''}, {savings: null}, {savings: NaN}, {incrementalOpex: Infinity}, {years: 5.5}, {years: 0}, {years: 31}, {discountRate: -0.01}, {discountRate: 1.01}, {taxRate: 1.01}, {workingCapital: -1}, {residual: -1}, {savingsGrowth: -0.51}, null, []]) {
    same(F.validateProject(invalid).valid, false, `Reject invalid params ${JSON.stringify(invalid)}`);
    rejects(() => F.project(invalid), 'Invalid project cannot emit stale or non-finite calculation');
  }
  same(F.validateProject({}).valid, true, 'Defaults can be used intentionally');
  same(F.validateProject({years: 1, discountRate: 0, taxRate: 1}).valid, true, 'Valid boundary inputs');
  const loss = F.project(withoutProjectGrowth({savings: 0, incrementalOpex: 10, years: 3}));
  same(loss.irr, null, 'A project with only outflows has no IRR');
  same(loss.irrStatus, 'no-root', 'No-root reason survives project API');
  same(loss.payback, null, 'Loss project never recovers');
  check(loss.rows.every(row => row.tax === 0), 'Operating losses never create automatic refunds');
});

test('Management: independent one-family profit, cash and EBITDA bridge oracle', () => {
  const fixture = {
    schemaVersion: 1, meta: {currency: 'CLP', unit: 'MMCLP'}, taxRate: 0.25,
    openingBalances: {cash: 100, receivables: 20, inventory: 30, payables: 15, debt: 50},
    families: [{id: 'sample', name: 'Sample'}],
    monthly: [{month: '2026-01', actual: {families: [{id: 'sample', volume: 12, unitPrice: 11, unitCost: 5}], opex: 22, depreciation: 5, interest: 1}, budget: {families: [{id: 'sample', volume: 10, unitPrice: 10, unitCost: 6}], opex: 20, depreciation: 5, interest: 1}, cash: {receivables: 25, inventory: 28, payables: 18, capex: 10, assetDisposals: 0, debtDraw: 3, principalRepayment: 5, dividends: 2}}]
  };
  const d = F.dashboard(fixture);
  near(d.actual.revenue, 132, 'Realised synthetic sales');
  near(d.actual.variableCosts, 60, 'Variable expense');
  near(d.actual.ebitda, 50, 'EBITDA hand calculation');
  near(d.budget.ebitda, 20, 'Budget EBITDA hand calculation');
  near(d.actual.netIncome, 33, 'Net result hand calculation');
  same(d.bridge.map(item => item.value), [20, 8, 12, 12, -2, 50], 'Exact volume / price / variable cost / fixed OPEX bridge');
  near(d.cash.workingCapitalEffect, 0, 'Offsetting working-capital changes');
  near(d.cash.operating, 38, 'Operating cash hand calculation');
  near(d.cash.investing, -10, 'Investing cash hand calculation');
  near(d.cash.financing, -4, 'Financing cash hand calculation');
  near(d.cash.closing, 124, 'Cash closing hand calculation');
  near(d.cash.customerReceipts, 127, 'Revenue less receivables growth');
  near(d.cash.supplierPayments, 55, 'Purchases less payable growth');
  near(d.cash.customerReceipts - d.cash.supplierPayments - d.cash.opexPaid - d.cash.interestPaid - d.cash.taxPaid, 38, 'Independent direct-method CFO');
  near(d.cash.closingBalances.debt, 48, 'Loan principal roll-forward');
  near(d.products[0].variance.revenueVolumeEffect + d.products[0].variance.priceEffect, 32, 'Revenue variance decomposition');
});

test('Management: temporal aggregation, stock balances, weighted margins and totals', () => {
  same(F.validateData(data).valid, true, 'Canonical data validates');
  const ytd = F.dashboard(data, 'ytd');
  const quarters = ['q1', 'q2', 'q3'].map(period => F.dashboard(data, period));
  same(ytd.period.months.length, 9, 'Only nine closed demo months');
  near(ytd.actual.revenue, 5565.88, 'Fixed canonical revenue control total');
  near(ytd.actual.ebitda, 1144.21, 'Fixed canonical EBITDA control total');
  near(ytd.cash.opening, 190, 'Canonical opening cash');
  near(ytd.cash.closing, 482.4075, 'Canonical closing cash control total');
  near(ytd.cash.operating, 755.4075, 'Canonical CFO control total');
  near(ytd.cash.investing, -305, 'Canonical investing control total');
  near(ytd.cash.financing, -158, 'Canonical financing control total');
  for (const key of ['revenue', 'variableCosts', 'grossProfit', 'opex', 'ebitda', 'depreciation', 'ebit', 'interest', 'tax', 'netIncome', 'volume']) {
    near(quarters.reduce((total, quarter) => total + quarter.actual[key], 0), ytd.actual[key], `Quarter additive metric ${key}`);
    near(ytd.monthly.reduce((total, month) => total + month.actual[key], 0), ytd.actual[key], `Month additive metric ${key}`);
  }
  near(quarters[1].cash.opening, quarters[0].cash.closing, 'Q2 opens with Q1 closing cash');
  near(quarters[2].cash.opening, quarters[1].cash.closing, 'Q3 opens with Q2 closing cash');
  near(quarters[2].cash.closing, ytd.cash.closing, 'Q3 closing balance is YTD closing balance');
  near(ytd.actual.ebitdaMargin, ytd.actual.ebitda / ytd.actual.revenue, 'Margin is recomputed from totals');
  const averageMonthlyMargin = ytd.monthly.reduce((total, month) => total + month.actual.ebitdaMargin, 0) / 9;
  check(Math.abs(averageMonthlyMargin - ytd.actual.ebitdaMargin) > 0.0001, 'Weighted margin is not a naive mean');
  for (const month of ytd.monthly) {
    const selected = F.dashboard(data, month.month);
    near(selected.cash.opening, month.cash.opening, `${month.month} opening stock is not summed`);
    near(selected.cash.closing, month.cash.closing, `${month.month} closing stock is not summed`);
    near(selected.actual.revenue, month.actual.revenue, `${month.month} income filter`);
    near(selected.actual.ebitdaMargin, month.actual.ebitdaMargin, `${month.month} margin filter`);
    same(selected.monthly.filter(row => row.selected).length, 1, 'Only selected month is marked');
  }
  rejects(() => F.dashboard(data, '2026-10'), 'No October actuals invented');
  rejects(() => F.dashboard(data, 'q4'), 'No fourth quarter actuals invented');
  rejects(() => F.dashboard(data, ''), 'An empty period is not silently a full-year view');
  rejects(() => F.dashboard(data, 0), 'A numeric period is not silently accepted');
});

test('Management: all period statements, cash classes and bridge reconciliations', () => {
  for (const period of ['ytd', 'q1', 'q2', 'q3', ...data.monthly.map(row => row.month)]) {
    const d = F.dashboard(data, period);
    for (const side of ['actual', 'budget']) {
      const m = d[side];
      near(m.revenue - m.variableCosts - m.opex, m.ebitda, `${period} ${side} EBITDA`);
      near(m.ebitda - m.depreciation - m.interest - m.tax, m.netIncome, `${period} ${side} net profit`);
      near(d.products.reduce((total, item) => total + item[side].revenue, 0), m.revenue, `${period} ${side} product revenues`);
      near(d.products.reduce((total, item) => total + item[side].contribution, 0), m.grossProfit, `${period} ${side} product contribution`);
    }
    const c = d.cash;
    near(c.opening + c.operating + c.investing + c.financing, c.closing, `${period} cash reconciliation`);
    near(c.netIncome + c.depreciation - c.receivablesChange - c.inventoryChange + c.payablesChange, c.operating, `${period} indirect CFO`);
    near(c.customerReceipts - c.supplierPayments - c.opexPaid - c.interestPaid - c.taxPaid, c.operating, `${period} direct CFO`);
    near(c.interestPaid, d.actual.interest, `${period} interest paid once in operations`);
    near(-c.capex + c.assetDisposals, c.investing, `${period} investing classification`);
    near(c.debtDraw - c.principalRepayment - c.dividends, c.financing, `${period} financing excludes interest already in CFO`);
    near(c.closingBalances.receivables - c.openingBalances.receivables, c.receivablesChange, `${period} receivables roll-forward`);
    near(c.closingBalances.inventory - c.openingBalances.inventory, c.inventoryChange, `${period} inventory roll-forward`);
    near(c.closingBalances.payables - c.openingBalances.payables, c.payablesChange, `${period} payables roll-forward`);
    near(c.closingBalances.debt - c.openingBalances.debt, c.debtDraw - c.principalRepayment, `${period} debt roll-forward`);
    near(d.bridge[0].value + d.bridge.filter(item => item.kind === 'delta').reduce((total, item) => total + item.value, 0), d.actual.ebitda, `${period} EBITDA bridge`);
    for (const product of d.products) {
      near(product.variance.volumeEffect + product.variance.priceEffect + product.variance.costEffect, product.variance.contribution, `${period} ${product.id} contribution variance`);
      near(product.variance.revenueVolumeEffect + product.variance.priceEffect, product.variance.revenue, `${period} ${product.id} revenue variance`);
    }
  }
});

test('Management: zero denominators, losses, data defects and no non-finite values', () => {
  const zero = clone(data);
  for (const month of zero.monthly) {
    for (const side of ['actual', 'budget']) for (const family of month[side].families) family.volume = 0;
  }
  const d = F.dashboard(zero);
  near(d.actual.revenue, 0, 'Zero sales preserved');
  same(d.actual.ebitdaMargin, null, 'Undefined margin shown as missing');
  same(d.delta.revenue.pct, null, 'Zero base does not create an infinite percentage');
  near(d.actual.tax, 0, 'Losses have no invented income-tax benefit');
  check(d.actual.netIncome < 0, 'Expenses still exist with zero sales');
  check(d.products.every(product => product.actual.contributionMargin === null && product.actual.mixShare === null), 'Zero family ratios remain undefined');
  assertFiniteTree(d.actual, 'zero.actual');
  assertFiniteTree(d.budget, 'zero.budget');
  assertFiniteTree(d.cash, 'zero.cash');
  const badCases = [];
  const missing = clone(data); missing.monthly.splice(1, 1); badCases.push(missing);
  const duplicate = clone(data); duplicate.monthly[0].actual.families.push({...duplicate.monthly[0].actual.families[0]}); badCases.push(duplicate);
  const invalidNumber = clone(data); invalidNumber.monthly[0].actual.opex = Infinity; badCases.push(invalidNumber);
  const invalidVolume = clone(data); invalidVolume.monthly[0].actual.families[0].volume = -1; badCases.push(invalidVolume);
  const overpaidDebt = clone(data); overpaidDebt.monthly[0].cash.principalRepayment = 1e6; badCases.push(overpaidDebt);
  const wrongUnits = clone(data); wrongUnits.meta.unit = 'CLP'; badCases.push(wrongUnits);
  for (const defective of badCases) {
    same(F.validateData(defective).valid, false, 'Defective data rejected before calculations');
    rejects(() => F.dashboard(defective), 'Invalid data cannot emit a misleading dashboard');
  }
  const overflow = clone(data); overflow.monthly[0].actual.families[0].volume = 1e308; overflow.monthly[0].actual.families[0].unitPrice = 1e308;
  rejects(() => F.dashboard(overflow), 'Derived overflow cannot leak NaN or infinity');
});

test('Sensitivity: true recalculation, financial directions and base cell', () => {
  const grid = F.sensitivity(data.projectDefault, {rates: [0.08, 0.12, 0.16], savingsMultipliers: [0.8, 1, 1.2]});
  same(grid.cells.length, 9, 'Requested scenario count');
  near(grid.matrix[1][1], F.project(data.projectDefault).npv, 'Central cell is the exact base case');
  for (const cell of grid.cells) {
    const independent = F.project({...data.projectDefault, discountRate: cell.rate, savings: data.projectDefault.savings * cell.savingsMultiplier});
    near(cell.npv, independent.npv, 'Every cell recalculates the project');
    near(cell.irr, independent.irr, 'Every cell uses scenario cash flows for IRR');
  }
  check(grid.matrix.every(row => row[0] > row[1] && row[1] > row[2]), 'Higher real discount reduces NPV for this positive-future-flow case');
  check(grid.matrix[0].every((value, index) => value < grid.matrix[1][index] && grid.matrix[1][index] < grid.matrix[2][index]), 'Higher savings increase NPV');
  near(grid.cells[0].irr, grid.cells[1].irr, 'IRR is independent of the chosen discount rate');
  rejects(() => F.sensitivity(data.projectDefault, {rates: [NaN]}), 'Invalid sensitivity rates');
  rejects(() => F.sensitivity(data.projectDefault, {savingsMultipliers: [-1]}), 'Negative savings multiplier');
  rejects(() => F.sensitivity(data.projectDefault, {rates: []}), 'Empty rate matrix');
});

test('Presets: material downside/upside, bounded horizons and immutability', () => {
  const presets = data.projectPresets.map(preset => ({id: preset.id, result: F.project(preset.params)}));
  check(presets.find(preset => preset.id === 'prudente').result.npv < 0, 'Cautious case reveals an unattractive investment under its assumptions');
  check(presets.find(preset => preset.id === 'base').result.npv > 0, 'Base case positive NPV');
  check(presets.find(preset => preset.id === 'impulso').result.npv > presets.find(preset => preset.id === 'base').result.npv, 'Upside case has higher NPV');
  same(data.projectDefault, {...F.DEFAULT_PROJECT}, 'Data and engine share defaults');
  for (const years of [1, 5, 8, 30]) {
    const p = F.project({...data.projectDefault, years});
    same(p.rows.length, years + 1, 'One initial row plus all operating years');
    near(F.npv(p.irr, p.cashflows), 0, 'Published unique IRR clears NPV', 1e-7);
    near(p.rows.reduce((total, row) => total + row.depreciation, 0), p.params.capex, 'Depreciation independent of horizon');
    near(p.rows.reduce((total, row) => total + row.workingCapital, 0), 0, 'Working capital recovered exactly once at any horizon');
  }
  const params = {...data.projectDefault}; const before = JSON.stringify(params);
  F.project(params); F.sensitivity(params); F.dashboard(data);
  same(JSON.stringify(params), before, 'Project inputs are not mutated');
  same(JSON.stringify(data), originalData, 'Canonical data are not mutated');
});

test('Deployment runtime: browser-global IIFE without DOM, modules or network', () => {
  const source = fs.readFileSync(new URL('./model.js', import.meta.url), 'utf8');
  const context = vm.createContext({});
  vm.runInContext(source, context, {timeout: 2000});
  same(typeof context.FinanceModel.dashboard, 'function', 'Global IIFE API exists in a fresh browser-like realm');
  near(context.FinanceModel.project(data.projectDefault).npv, 80.24995611816453, 'Embedded realm matches engine result');
  near(context.FinanceModel.dashboard(data, 'q3').cash.closing, 482.4075, 'Embedded dashboard matches closing cash');
  check(!/\b(?:fetch|XMLHttpRequest|document|localStorage)\s*[.(]/.test(source), 'Financial engine has no external or browser state dependency');
});

const baseline = F.dashboard(data);
const investment = F.project(data.projectDefault);
const report = {
  ok: results.every(result => result.ok), checks, groups: results.length,
  engine: F.VERSION, data: {synthetic: data.meta.synthetic, currency: data.meta.currency, unit: data.meta.unit, cutoff: data.meta.cutoff, months: data.monthly.length},
  baseline: {
    revenue: baseline.actual.revenue, ebitda: baseline.actual.ebitda, ebitdaMargin: baseline.actual.ebitdaMargin,
    netIncome: baseline.actual.netIncome, openingCash: baseline.cash.opening, operatingCashFlow: baseline.cash.operating, investingCashFlow: baseline.cash.investing, financingCashFlow: baseline.cash.financing, closingCash: baseline.cash.closing,
    project: {initialInvestment: investment.initialInvestment, npv: investment.npv, irr: investment.irr, payback: investment.payback, discountedPayback: investment.discountedPayback}
  },
  results,
  limitations: ['Pruebas numéricas y de contrato en Node; no sustituyen revisión visual del navegador.', 'Datos y supuestos sintéticos; no verificación de estados financieros reales ni conformidad tributaria.']
};
const args = process.argv.slice(2);
const reportIndex = args.indexOf('--report');
if (reportIndex >= 0) {
  const filename = args[reportIndex + 1];
  if (!filename) throw new Error('--report requires a path');
  fs.mkdirSync(path.dirname(path.resolve(filename)), {recursive: true});
  fs.writeFileSync(filename, JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify(report, null, args.includes('--json') ? 0 : 2));
if (!report.ok) process.exitCode = 1;
