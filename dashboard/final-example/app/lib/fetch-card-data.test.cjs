// Run with node --test from the final-example directory.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const source = readFileSync(join(__dirname, 'data.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    esModuleInterop: true,
  },
});

function loadFetchCardData(invoices, customers) {
  // Postgres.js returns one row for COUNT(*), even when the table is empty.
  const countRows = (count) =>
    Object.assign([{ count: String(count) }], { count: 1 });
  const sql = async ([query]) => {
    if (query === 'SELECT COUNT(*) FROM invoices') return countRows(invoices);
    if (query === 'SELECT COUNT(*) FROM customers') return countRows(customers);
    assert.match(query, /SUM\(CASE WHEN status = 'paid'/);
    return [{ paid: null, pending: null }];
  };
  const exports = {};
  runInNewContext(outputText, {
    exports,
    process: { env: {} },
    console,
    require(id) {
      if (id === 'postgres') return () => sql;
      if (id === './utils') return { formatCurrency: Number };
      throw new Error('Unexpected import: ' + id);
    },
  });
  return exports.fetchCardData;
}

test('fetchCardData reports zero invoices and customers for empty tables', async () => {
  const { numberOfInvoices, numberOfCustomers } = await loadFetchCardData(
    0,
    0,
  )();
  assert.deepEqual([numberOfInvoices, numberOfCustomers], [0, 0]);
});

test('fetchCardData reads the aggregates instead of the result length', async () => {
  const { numberOfInvoices, numberOfCustomers } = await loadFetchCardData(
    13,
    6,
  )();
  assert.deepEqual([numberOfInvoices, numberOfCustomers], [13, 6]);
});
