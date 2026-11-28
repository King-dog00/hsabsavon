import { newId } from '../utils/id';
import type { DB, Param } from './driver';
import { AppError, type InventoryMovement, type Product, type Sale, type SaleItem, type SaleListRow } from './types';

export interface SaleLineInput {
  productId: string;
  quantity: number;
}

/**
 * Records a sale atomically: checks stock, decrements it, stores the sale with
 * price and cost snapshots and writes an inventory movement per line.
 * If anything fails (for example insufficient stock) nothing is written.
 */
export async function recordSale(db: DB, lines: SaleLineInput[], at: number = Date.now()): Promise<string> {
  if (lines.length === 0) throw new AppError('err_qty_invalid');
  for (const l of lines) {
    if (!Number.isInteger(l.quantity) || l.quantity <= 0) throw new AppError('err_qty_invalid');
  }
  const saleId = newId();
  await db.tx(async (t) => {
    let total = 0;
    let totalCost: number | null = 0;
    let units = 0;
    const rows: { item: SaleItem; before: number }[] = [];

    for (const line of lines) {
      const p = await t.first<Product>('SELECT * FROM products WHERE id = ? AND is_deleted = 0', [line.productId]);
      if (!p) throw new AppError('err_product_not_found');
      if (p.stock < line.quantity) throw new AppError('err_insufficient_stock');
      // Conditional update guarantees stock never goes negative even under concurrency.
      const res = await t.run('UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ? AND stock >= ?', [
        line.quantity,
        at,
        p.id,
        line.quantity,
      ]);
      if (res.changes !== 1) throw new AppError('err_insufficient_stock');

      const lineTotal = p.sell_price * line.quantity;
      total += lineTotal;
      units += line.quantity;
      if (p.purchase_price === null) totalCost = null;
      else if (totalCost !== null) totalCost += p.purchase_price * line.quantity;
      rows.push({
        before: p.stock,
        item: {
          id: newId(),
          sale_id: saleId,
          product_id: p.id,
          product_name: p.name,
          quantity: line.quantity,
          unit_price: p.sell_price,
          unit_cost: p.purchase_price,
          line_total: lineTotal,
        },
      });
    }

    await t.run(
      `INSERT INTO sales (id, created_at, total, total_cost, item_count, status, reversed_at, reversal_reason)
       VALUES (?, ?, ?, ?, ?, 'completed', NULL, NULL)`,
      [saleId, at, total, totalCost, units],
    );
    for (const { item, before } of rows) {
      await t.run(
        `INSERT INTO sale_items (id, sale_id, product_id, product_name, quantity, unit_price, unit_cost, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [item.id, saleId, item.product_id, item.product_name, item.quantity, item.unit_price, item.unit_cost, item.line_total],
      );
      await t.run(
        `INSERT INTO inventory_movements (id, product_id, product_name, type, quantity_change, stock_before, stock_after, reason, ref_sale_id, created_at)
         VALUES (?, ?, ?, 'sale', ?, ?, ?, NULL, ?, ?)`,
        [newId(), item.product_id, item.product_name, -item.quantity, before, before - item.quantity, saleId, at],
      );
    }
  });
  return saleId;
}

/**
 * Reverses a sale without deleting it: the sale is flagged as reversed (kept for audit),
 * stock is restored and a correction movement is written for each line.
 */
export async function reverseSale(db: DB, saleId: string, reason: string, at: number = Date.now()): Promise<void> {
  const cleanReason = reason.trim();
  if (!cleanReason) throw new AppError('err_reason_required');
  await db.tx(async (t) => {
    const res = await t.run(
      `UPDATE sales SET status = 'reversed', reversed_at = ?, reversal_reason = ? WHERE id = ? AND status = 'completed'`,
      [at, cleanReason, saleId],
    );
    if (res.changes !== 1) throw new AppError('err_already_reversed');
    await t.run(`UPDATE inventory_movements SET undone_at = ? WHERE ref_sale_id = ? AND type = 'sale'`, [at, saleId]);
    const items = await t.all<SaleItem>('SELECT * FROM sale_items WHERE sale_id = ?', [saleId]);
    for (const item of items) {
      const p = await t.first<Product>('SELECT * FROM products WHERE id = ?', [item.product_id]);
      if (!p) continue;
      await t.run('UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?', [item.quantity, at, p.id]);
      await t.run(
        `INSERT INTO inventory_movements (id, product_id, product_name, type, quantity_change, stock_before, stock_after, reason, ref_sale_id, created_at)
         VALUES (?, ?, ?, 'sale_reversal', ?, ?, ?, ?, ?, ?)`,
        [newId(), p.id, p.name, item.quantity, p.stock, p.stock + item.quantity, cleanReason, saleId, at],
      );
    }
  });
}

/** Cancels several sales in one transaction; already cancelled ones are skipped. Returns the number cancelled. */
export async function reverseSales(db: DB, ids: string[], reason: string, at: number = Date.now()): Promise<number> {
  if (!reason.trim()) throw new AppError('err_reason_required');
  return db.tx(async (t) => {
    let n = 0;
    for (const id of ids) {
      const s = await t.first<{ status: string }>('SELECT status FROM sales WHERE id = ?', [id]);
      if (!s || s.status !== 'completed') continue;
      await reverseSale(t, id, reason, at);
      n++;
    }
    return n;
  });
}

export interface SaleQuery {
  from?: number | null;
  to?: number | null; // exclusive
  search?: string;
  limit?: number;
}

function saleWhere(q: SaleQuery) {
  const where: string[] = ['1 = 1'];
  const params: Param[] = [];
  if (q.from != null) {
    where.push('s.created_at >= ?');
    params.push(q.from);
  }
  if (q.to != null) {
    where.push('s.created_at < ?');
    params.push(q.to);
  }
  if (q.search?.trim()) {
    where.push(`EXISTS (SELECT 1 FROM sale_items si2 WHERE si2.sale_id = s.id AND si2.product_name LIKE ? ESCAPE '\\')`);
    params.push(`%${q.search.trim().replace(/[\\%_]/g, (m) => '\\' + m)}%`);
  }
  return { where: where.join(' AND '), params };
}

export async function listSales(db: DB, q: SaleQuery = {}): Promise<SaleListRow[]> {
  const { where, params } = saleWhere(q);
  return db.all<SaleListRow>(
    `SELECT s.*,
       (SELECT GROUP_CONCAT(product_name, ', ') FROM sale_items si WHERE si.sale_id = s.id) AS products,
       (SELECT COALESCE(SUM(quantity), 0) FROM sale_items si WHERE si.sale_id = s.id) AS units,
       (SELECT unit_price FROM sale_items si WHERE si.sale_id = s.id LIMIT 1) AS first_unit_price
     FROM sales s WHERE ${where}
     ORDER BY s.created_at DESC, s.id DESC
     LIMIT ?`,
    [...params, q.limit ?? 500],
  );
}

export interface SalesSummary {
  revenue: number;
  count: number;
  units: number;
  reversedCount: number;
}

/** Totals for a period. Reversed sales are excluded from revenue but counted separately. */
export async function salesSummary(db: DB, q: SaleQuery = {}): Promise<SalesSummary> {
  const { where, params } = saleWhere(q);
  const row = await db.first<{ revenue: number; count: number; units: number; reversed: number }>(
    `SELECT
       COALESCE(SUM(CASE WHEN s.status = 'completed' THEN s.total END), 0) AS revenue,
       COALESCE(SUM(CASE WHEN s.status = 'completed' THEN 1 END), 0) AS count,
       COALESCE(SUM(CASE WHEN s.status = 'completed' THEN s.item_count END), 0) AS units,
       COALESCE(SUM(CASE WHEN s.status = 'reversed' THEN 1 END), 0) AS reversed
     FROM sales s WHERE ${where}`,
    params,
  );
  return {
    revenue: row?.revenue ?? 0,
    count: row?.count ?? 0,
    units: row?.units ?? 0,
    reversedCount: row?.reversed ?? 0,
  };
}

export async function getSale(
  db: DB,
  id: string,
): Promise<{ sale: Sale; items: SaleItem[]; movements: InventoryMovement[] } | null> {
  const sale = await db.first<Sale>('SELECT * FROM sales WHERE id = ?', [id]);
  if (!sale) return null;
  const items = await db.all<SaleItem>('SELECT * FROM sale_items WHERE sale_id = ? ORDER BY rowid', [id]);
  const movements = await db.all<InventoryMovement>(
    'SELECT * FROM inventory_movements WHERE ref_sale_id = ? ORDER BY created_at, rowid',
    [id],
  );
  return { sale, items, movements };
}

/**
 * Permanently deletes sales (the user asked for real deletion).
 * A completed sale gives its units back to stock first; a cancelled sale already did.
 * The sale, its lines and its stock movements are removed. Returns the number deleted.
 */
export async function deleteSales(db: DB, ids: string[]): Promise<number> {
  return db.tx(async (t) => {
    let n = 0;
    for (const id of [...new Set(ids)]) {
      const sale = await t.first<Sale>('SELECT * FROM sales WHERE id = ?', [id]);
      if (!sale) continue;
      if (sale.status === 'completed') {
        const items = await t.all<SaleItem>('SELECT * FROM sale_items WHERE sale_id = ?', [id]);
        for (const it of items) {
          await t.run('UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?', [it.quantity, Date.now(), it.product_id]);
        }
      }
      await t.run('DELETE FROM inventory_movements WHERE ref_sale_id = ?', [id]);
      await t.run('DELETE FROM sale_items WHERE sale_id = ?', [id]);
      await t.run('DELETE FROM sales WHERE id = ?', [id]);
      n++;
    }
    return n;
  });
}
