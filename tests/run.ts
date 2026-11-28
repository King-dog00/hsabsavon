// Business-logic tests running the real repository code against an in-memory SQLite database (node:sqlite).
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createLock, type DB, type Param } from '../src/db/driver';
import { exportBackup, parseBackup, resetAll, restoreBackup, salesCsv } from '../src/db/backup';
import { adjustStock, deleteMovements, listMovements, undoMovements, updateMovementReason } from '../src/db/inventory';
import { createCategory, createProduct, deleteProduct, deleteProducts, getProduct, listProducts, updateProduct } from '../src/db/products';
import { migrate } from '../src/db/schema';
import { loadSettings, saveSetting } from '../src/db/settings';
import { deleteSales, getSale, listSales, recordSale, reverseSale, reverseSales, salesSummary } from '../src/db/sales';
import { dailyRevenue, dashboardStats, dayReport, financialStats, monthlyRevenue, productPopularity } from '../src/db/stats';
import { AppError } from '../src/db/types';
import { addExpense, deleteExpenses, listExpenses } from '../src/db/expenses';
import { changeSupply, createSupply, deleteSupply, listSupplies, lowSupplies, setSupplyQuantity, supplyStatus, updateSupply } from '../src/db/supplies';

function nodeDb(): DB {
  const raw = new DatabaseSync(':memory:');
  const lock = createLock();
  const make = (inTx: boolean): DB => {
    const guard = <T>(fn: () => Promise<T>) => (inTx ? fn() : lock(fn));
    const self: DB = {
      run: (sql, params: Param[] = []) =>
        guard(async () => {
          const r = raw.prepare(sql).run(...params);
          return { changes: Number(r.changes) };
        }),
      all: <T>(sql: string, params: Param[] = []) => guard(async () => raw.prepare(sql).all(...params) as T[]),
      first: <T>(sql: string, params: Param[] = []) =>
        guard(async () => (raw.prepare(sql).get(...params) as T | undefined) ?? null),
      exec: (sql) => guard(async () => void raw.exec(sql)),
      tx: (fn) =>
        inTx
          ? fn(self)
          : lock(async () => {
              raw.exec('BEGIN');
              try {
                const r = await fn(make(true));
                raw.exec('COMMIT');
                return r;
              } catch (e) {
                raw.exec('ROLLBACK');
                throw e;
              }
            }),
    };
    return self;
  };
  return make(false);
}

async function rejects(p: Promise<unknown>, code: string) {
  try {
    await p;
  } catch (e) {
    assert.ok(e instanceof AppError, `expected AppError, got ${e}`);
    assert.equal((e as AppError).code, code);
    return;
  }
  assert.fail(`expected rejection ${code}`);
}

const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);

async function setup() {
  const db = nodeDb();
  await migrate(db);
  return db;
}

const base = { purchase_price: 700, min_stock: 5, category_id: null, image: null, description: null };

test('migration is idempotent', async () => {
  const db = await setup();
  await migrate(db);
  const v = await db.first<{ user_version: number }>('PRAGMA user_version');
  assert.equal(v?.user_version, 3);
  assert.equal((await listSupplies(db)).length, 5);
});

test('create product writes initial movement', async () => {
  const db = await setup();
  const id = await createProduct(db, { ...base, name: 'Coca-Cola', sell_price: 1000, stock: 25 });
  const p = await getProduct(db, id);
  assert.equal(p?.stock, 25);
  const mv = await listMovements(db, { productId: id });
  assert.equal(mv.length, 1);
  assert.equal(mv[0].type, 'initial');
  await rejects(createProduct(db, { ...base, name: '  ', sell_price: 100, stock: 0 }), 'err_name_required');
});

test('sell 1 decreases stock, records sale with snapshots', async () => {
  const db = await setup();
  const id = await createProduct(db, { ...base, name: 'Coca-Cola', sell_price: 1000, stock: 25 });
  const saleId = await recordSale(db, [{ productId: id, quantity: 1 }]);
  assert.equal((await getProduct(db, id))?.stock, 24);
  const s = await getSale(db, saleId);
  assert.equal(s?.sale.total, 1000);
  assert.equal(s?.sale.total_cost, 700);
  assert.equal(s?.items[0].unit_price, 1000);
  assert.equal(s?.movements[0].quantity_change, -1);
  const d = await dashboardStats(db);
  assert.equal(d.todayRevenue, 1000);
  assert.equal(d.todayCount, 1);
  assert.equal(d.totalStock, 24);
});

test('cannot sell more than stock, nothing is written', async () => {
  const db = await setup();
  const id = await createProduct(db, { ...base, name: 'Lait', sell_price: 750, stock: 2 });
  await rejects(recordSale(db, [{ productId: id, quantity: 3 }]), 'err_insufficient_stock');
  await recordSale(db, [{ productId: id, quantity: 2 }]);
  await rejects(recordSale(db, [{ productId: id, quantity: 1 }]), 'err_insufficient_stock');
  assert.equal((await getProduct(db, id))?.stock, 0);
  assert.equal((await listSales(db)).length, 1);
  await rejects(recordSale(db, [{ productId: id, quantity: 0 }]), 'err_qty_invalid');
});

test('multi-line sale is atomic', async () => {
  const db = await setup();
  const a = await createProduct(db, { ...base, name: 'A', sell_price: 100, stock: 5 });
  const b = await createProduct(db, { ...base, name: 'B', sell_price: 100, stock: 1 });
  await rejects(recordSale(db, [{ productId: a, quantity: 2 }, { productId: b, quantity: 2 }]), 'err_insufficient_stock');
  assert.equal((await getProduct(db, a))?.stock, 5);
  assert.equal((await listSales(db)).length, 0);
});

test('reverse sale restores stock and keeps audit trail', async () => {
  const db = await setup();
  const id = await createProduct(db, { ...base, name: 'Thé', sell_price: 1800, stock: 10 });
  const saleId = await recordSale(db, [{ productId: id, quantity: 3 }]);
  await rejects(reverseSale(db, saleId, ''), 'err_reason_required');
  await reverseSale(db, saleId, 'Wrong product');
  assert.equal((await getProduct(db, id))?.stock, 10);
  const s = await getSale(db, saleId);
  assert.equal(s?.sale.status, 'reversed');
  assert.equal(s?.movements.length, 2);
  assert.equal(s?.movements[1].type, 'sale_reversal');
  await rejects(reverseSale(db, saleId, 'again'), 'err_already_reversed');
  const sum = await salesSummary(db);
  assert.equal(sum.revenue, 0);
  assert.equal(sum.reversedCount, 1);
  assert.equal((await listSales(db)).length, 1, 'reversed sale is still listed');
});

test('profit uses historical cost; missing cost is flagged', async () => {
  const db = await setup();
  const id = await createProduct(db, { ...base, name: 'Huile', sell_price: 2200, purchase_price: 1900, stock: 10 });
  const noCost = await createProduct(db, { ...base, name: 'Pain', sell_price: 1200, purchase_price: null, stock: 10 });
  await recordSale(db, [{ productId: id, quantity: 2 }]);
  await updateProduct(db, id, { ...base, name: 'Huile', sell_price: 2500, purchase_price: 2100 });
  await recordSale(db, [{ productId: id, quantity: 1 }]);
  await recordSale(db, [{ productId: noCost, quantity: 1 }]);
  const f = await financialStats(db, null, null);
  assert.equal(f.revenue, 2200 * 2 + 2500 + 1200);
  assert.equal(f.cogs, 1900 * 2 + 2100);
  assert.equal(f.grossProfit, (2200 - 1900) * 2 + (2500 - 2100));
  assert.equal(f.revenueWithoutCost, 1200);
  assert.equal(f.unitsWithoutCost, 1);
  assert.equal(f.bestSellers[0].name, 'Huile');
  assert.equal(f.bestSellers[0].units, 3);
});

test('stock adjustments are validated and audited', async () => {
  const db = await setup();
  const id = await createProduct(db, { ...base, name: 'Savon', sell_price: 500, stock: 10 });
  assert.equal(await adjustStock(db, id, { type: 'restock', quantity: 5 }), 15);
  assert.equal(await adjustStock(db, id, { type: 'damage', quantity: 2, reason: 'broken' }), 13);
  await rejects(adjustStock(db, id, { type: 'loss', quantity: 99 }), 'err_insufficient_stock');
  await rejects(adjustStock(db, id, { type: 'correction', quantity: 7 }), 'err_reason_required');
  assert.equal(await adjustStock(db, id, { type: 'correction', quantity: 7, reason: 'count' }), 7);
  await rejects(adjustStock(db, id, { type: 'correction', quantity: 7, reason: 'count' }), 'err_no_change');
  const mv = await listMovements(db, { productId: id });
  assert.deepEqual(
    mv.map((m) => m.type),
    ['correction', 'damage', 'restock', 'initial'],
  );
  assert.equal(mv[0].quantity_change, -6);
});

test('deleting a product keeps its sales', async () => {
  const db = await setup();
  const id = await createProduct(db, { ...base, name: 'Sucre', sell_price: 1100, stock: 5 });
  await recordSale(db, [{ productId: id, quantity: 1 }]);
  await deleteProduct(db, id);
  assert.equal((await listProducts(db)).length, 0);
  assert.equal((await listSales(db))[0].products, 'Sucre');
  assert.equal((await financialStats(db, null, null)).revenue, 1100);
  await rejects(recordSale(db, [{ productId: id, quantity: 1 }]), 'err_product_not_found');
});

test('search, category filter and sort', async () => {
  const db = await setup();
  const c = await createCategory(db, 'Boissons');
  await rejects(createCategory(db, 'boissons'), 'err_category_exists');
  await createProduct(db, { ...base, name: 'Coca', sell_price: 1000, stock: 3, category_id: c });
  await createProduct(db, { ...base, name: 'Ais 100%', sell_price: 500, stock: 30 });
  assert.equal((await listProducts(db, { search: 'coc' })).length, 1);
  assert.equal((await listProducts(db, { search: '%' })).length, 1);
  assert.equal((await listProducts(db, { categoryId: c }))[0].category_name, 'Boissons');
  assert.equal((await listProducts(db, { sort: 'price_desc' }))[0].name, 'Coca');
  assert.equal((await listProducts(db, { sort: 'stock_desc' }))[0].name, 'Ais 100%');
  assert.equal((await listProducts(db, { lowOnly: true })).length, 1);
});

async function someProducts(db: DB) {
  for (const [name, price] of [['Espresso', 700], ['Nss Nss', 800], ['Thé', 700]] as const) {
    await createProduct(db, { ...base, name, sell_price: price, stock: 50 });
  }
}

test('backup round trip and CSV', async () => {
  const db = await setup();
  await someProducts(db);
  const ps = await listProducts(db);
  await recordSale(db, [{ productId: ps[0].id, quantity: 2 }]);
  await saveSetting(db, 'shopName', 'Hanout "Salam"');
  const backup = await exportBackup(db);
  const text = JSON.stringify(backup);
  const db2 = await setup();
  await createProduct(db2, { ...base, name: 'To be replaced', sell_price: 1, stock: 1 });
  await restoreBackup(db2, parseBackup(text));
  assert.deepEqual(await exportBackup(db2).then((b) => b.tables), backup.tables);
  assert.equal((await loadSettings(db2)).shopName, 'Hanout "Salam"');
  await rejects(Promise.resolve().then(() => parseBackup('{"app":"x"}')), 'err_backup_invalid');
  const csv = await salesCsv(db2);
  assert.ok(csv.split('\r\n').length >= 2);
  const daily = await dailyRevenue(db2, 7);
  assert.equal(daily.length, 7);
  assert.ok(daily.some((p) => p.value > 0));
  assert.equal((await monthlyRevenue(db2, 12)).length, 12);
});

test('v2 migration removes old sample products but keeps their sales', async () => {
  const db = await setup();
  const id = await createProduct(db, { ...base, name: 'Coca-Cola 1L', sell_price: 1000, stock: 5 });
  const mine = await createProduct(db, { ...base, name: 'Espresso', sell_price: 700, stock: 5 });
  await recordSale(db, [{ productId: id, quantity: 1 }]);
  // turn it back into a v1 database
  await db.exec('ALTER TABLE inventory_movements DROP COLUMN undo_of');
  await db.exec('ALTER TABLE inventory_movements DROP COLUMN undone_at');
  await db.exec('PRAGMA user_version = 1');
  await migrate(db);
  assert.equal((await db.first<{ user_version: number }>('PRAGMA user_version'))?.user_version, 3);
  const names = (await listProducts(db)).map((p) => p.name);
  assert.deepEqual(names, ['Espresso']);
  assert.ok(mine);
  assert.equal((await listSales(db))[0].products, 'Coca-Cola 1L');
});

test('bulk delete, bulk cancel and movement undo', async () => {
  const db = await setup();
  const a = await createProduct(db, { ...base, name: 'Espresso', sell_price: 700, stock: 10 });
  const b = await createProduct(db, { ...base, name: 'Latte', sell_price: 1300, stock: 10 });
  const s1 = await recordSale(db, [{ productId: a, quantity: 2 }]);
  const s2 = await recordSale(db, [{ productId: b, quantity: 3 }]);
  assert.equal(await reverseSales(db, [s1, s2, s1], 'mistake'), 2);
  assert.equal((await getProduct(db, a))?.stock, 10);
  assert.equal((await getProduct(db, b))?.stock, 10);
  assert.equal((await salesSummary(db)).revenue, 0);
  const saleMv = (await listMovements(db, { productId: a })).find((m) => m.type === 'sale');
  assert.ok(saleMv?.undone_at, 'sale movement marked as undone');

  await adjustStock(db, a, { type: 'restock', quantity: 5 });
  await adjustStock(db, a, { type: 'damage', quantity: 1 });
  const mv = await listMovements(db, { productId: a });
  const restock = mv.find((m) => m.type === 'restock')!;
  const damage = mv.find((m) => m.type === 'damage')!;
  assert.equal(await undoMovements(db, [restock.id, damage.id], 'wrong entry'), 2);
  assert.equal((await getProduct(db, a))?.stock, 10);
  assert.equal(await undoMovements(db, [restock.id], 'again'), 0, 'cannot undo twice');
  const after = await listMovements(db, { productId: a });
  assert.equal(after.filter((m) => m.undo_of).length, 2);
  await updateMovementReason(db, restock.id, 'delivery');
  assert.equal((await listMovements(db, { productId: a })).find((m) => m.id === restock.id)?.reason, 'delivery');

  // undo that would make stock negative fails and changes nothing
  const s3 = await recordSale(db, [{ productId: b, quantity: 10 }]);
  void s3;
  const init = (await listMovements(db, { productId: b })).find((m) => m.type === 'initial')!;
  await rejects(undoMovements(db, [init.id], 'x'), 'err_insufficient_stock');
  assert.equal((await getProduct(db, b))?.stock, 0);

  // undoing a sale movement cancels the sale
  const saleB = (await listMovements(db, { productId: b })).find((m) => m.type === 'sale' && !m.undone_at)!;
  assert.equal(await undoMovements(db, [saleB.id], 'returned'), 1);
  assert.equal((await getProduct(db, b))?.stock, 10);

  assert.equal(await deleteProducts(db, [a, b, a]), 2);
  assert.equal((await listProducts(db)).length, 0);
});

test('permanent delete of sales and movements keeps stock right', async () => {
  const db = await setup();
  const a = await createProduct(db, { ...base, name: 'Espresso', sell_price: 700, stock: 10 });
  const s1 = await recordSale(db, [{ productId: a, quantity: 2 }]);
  const s2 = await recordSale(db, [{ productId: a, quantity: 3 }]);
  await reverseSale(db, s2, 'x');
  assert.equal((await getProduct(db, a))?.stock, 8);
  assert.equal(await deleteSales(db, [s1, s2]), 2);
  assert.equal((await getProduct(db, a))?.stock, 10, 'completed sale gives stock back, cancelled one not twice');
  assert.equal((await listSales(db)).length, 0);
  assert.equal((await listMovements(db, { productId: a })).length, 1, 'only the initial line remains');

  await adjustStock(db, a, { type: 'restock', quantity: 5 });
  const s3 = await recordSale(db, [{ productId: a, quantity: 1 }]);
  const mv = await listMovements(db, { productId: a });
  const restock = mv.find((m) => m.type === 'restock')!;
  const saleMv = mv.find((m) => m.type === 'sale')!;
  assert.equal(await deleteMovements(db, [restock.id, saleMv.id]), 2);
  assert.equal((await getProduct(db, a))?.stock, 10);
  assert.equal(await getSale(db, s3), null, 'deleting a sale line deletes its sale');

  // undo then delete the undo line -> original becomes active again
  await adjustStock(db, a, { type: 'damage', quantity: 2 });
  const dmg = (await listMovements(db, { productId: a })).find((m) => m.type === 'damage')!;
  await undoMovements(db, [dmg.id], 'oops');
  assert.equal((await getProduct(db, a))?.stock, 10);
  const undoLine = (await listMovements(db, { productId: a })).find((m) => m.undo_of === dmg.id)!;
  await deleteMovements(db, [undoLine.id]);
  assert.equal((await getProduct(db, a))?.stock, 8);
  assert.equal((await listMovements(db, { productId: a })).find((m) => m.id === dmg.id)?.undone_at, null);

  // cannot delete a restock whose units were already sold
  await adjustStock(db, a, { type: 'restock', quantity: 2 });
  await recordSale(db, [{ productId: a, quantity: 10 }]);
  const r2 = (await listMovements(db, { productId: a })).find((m) => m.type === 'restock')!;
  await rejects(deleteMovements(db, [r2.id]), 'err_insufficient_stock');
});

test('reset erases everything', async () => {
  const db = await setup();
  await someProducts(db);
  await saveSetting(db, 'shopName', 'X');
  await resetAll(db);
  assert.equal((await listProducts(db)).length, 0);
  const b = await exportBackup(db);
  for (const [name, rows] of Object.entries(b.tables)) assert.equal(rows.length, name === 'supplies' ? 5 : 0, name);
  assert.ok((await listSupplies(db)).every((s) => s.updated_at === null && s.quantity === 0));
});

test('expenses, net profit and end-of-day report', async () => {
  const db = await setup();
  const day = new Date(2026, 10, 27, 12).getTime();
  const id = await createProduct(db, { ...base, name: 'Espresso', sell_price: 700, stock: 50 });
  const id2 = await createProduct(db, { ...base, name: 'Thé', sell_price: 800, stock: 50 });
  await recordSale(db, [{ productId: id, quantity: 3 }, { productId: id2, quantity: 1 }], day);
  await recordSale(db, [{ productId: id, quantity: 1 }], day + 1000);
  await recordSale(db, [{ productId: id, quantity: 5 }], day - 86400000); // yesterday
  await addExpense(db, { amount: 1500, category: 'gas' }, day);
  await addExpense(db, { amount: 500, category: 'supplies', note: 'sucre' }, day);
  await addExpense(db, { amount: 9900, category: 'place' }, day - 86400000);
  await rejects(addExpense(db, { amount: 0, category: 'gas' }), 'err_price_invalid');
  const r = await dayReport(db, day);
  assert.equal(r.revenue, 3600);
  assert.equal(r.salesCount, 2);
  assert.equal(r.units, 5);
  assert.equal(r.expenses, 2000);
  assert.equal(r.net, 1600);
  assert.equal(r.products[0].name, 'Espresso');
  assert.equal(r.products[0].units, 4);
  assert.deepEqual(r.expenseByCategory.map((e) => e.category), ['gas', 'supplies']);
  const f = await financialStats(db, null, null);
  assert.equal(f.expenses, 11900);
  assert.equal(f.net, 3600 + 3500 - 11900);
  const pop = await productPopularity(db, 30, day);
  assert.equal(pop[id], 9);
  assert.equal(pop[id2], 1);
  const e = await listExpenses(db);
  assert.equal(await deleteExpenses(db, [e[0].id]), 1);
  // Expenses survive a backup round trip; old backups without the new tables still restore.
  const b = await exportBackup(db);
  const db2 = await setup();
  await restoreBackup(db2, parseBackup(JSON.stringify(b)));
  assert.equal((await listExpenses(db2)).length, 2);
  const old = JSON.parse(JSON.stringify(b));
  delete old.tables.expenses;
  delete old.tables.supplies;
  old.schema = 2;
  await restoreBackup(db2, parseBackup(JSON.stringify(old)));
  assert.equal((await listExpenses(db2)).length, 0);
  assert.equal((await listSupplies(db2)).length, 5);
});

test('supplies levels and low alerts', async () => {
  const db = await setup();
  assert.equal((await lowSupplies(db)).length, 0); // never set: no alert yet
  const cups = (await listSupplies(db)).find((s) => s.key === 'cups')!;
  assert.equal(supplyStatus(cups), 'unset');
  await setSupplyQuantity(db, cups.id, 200);
  assert.equal(await changeSupply(db, cups.id, -170), 30);
  assert.equal((await lowSupplies(db))[0].id, cups.id); // 30 <= 50
  assert.equal(await changeSupply(db, cups.id, -100), 0); // never negative
  const milk = (await listSupplies(db)).find((s) => s.key === 'milk')!;
  assert.equal(await changeSupply(db, milk.id, 1.5), 1.5);
  await updateSupply(db, milk.id, { min_level: 1, name: 'ignored for built-ins' });
  const m2 = (await listSupplies(db)).find((s) => s.key === 'milk')!;
  assert.equal(m2.name, 'Lait');
  assert.equal(supplyStatus(m2), 'ok');
  await rejects(setSupplyQuantity(db, milk.id, -1), 'err_qty_invalid');
  const sugar = await createSupply(db, { name: 'Sucre', unit: 'kg', min_level: 1 });
  await deleteSupply(db, sugar);
  await rejects(deleteSupply(db, cups.id), 'err_not_found');
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`✓ ${name}`);
    } catch (e) {
      failed++;
      console.log(`✗ ${name}\n  ${(e as Error).stack}`);
    }
  }
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
