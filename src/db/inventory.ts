import { newId } from '../utils/id';
import type { DB, Param } from './driver';
import { deleteSales, reverseSale } from './sales';
import { AppError, type InventoryMovement, type Product } from './types';

export type AdjustmentType = 'restock' | 'damage' | 'loss' | 'correction';

export interface AdjustmentInput {
  type: AdjustmentType;
  /** For restock/damage/loss: the number of units added or removed. For correction: the new counted quantity. */
  quantity: number;
  reason?: string;
}

/** Manual stock change. Every change is written to the movement history. */
export async function adjustStock(db: DB, productId: string, input: AdjustmentInput, at: number = Date.now()) {
  if (!Number.isInteger(input.quantity) || input.quantity < 0) throw new AppError('err_qty_invalid');
  const reason = input.reason?.trim() || null;
  if (input.type === 'correction' && !reason) throw new AppError('err_reason_required');
  if (input.type !== 'correction' && input.quantity === 0) throw new AppError('err_qty_invalid');

  return db.tx(async (t) => {
    const p = await t.first<Product>('SELECT * FROM products WHERE id = ? AND is_deleted = 0', [productId]);
    if (!p) throw new AppError('err_product_not_found');

    let change: number;
    if (input.type === 'restock') change = input.quantity;
    else if (input.type === 'correction') change = input.quantity - p.stock;
    else change = -input.quantity;

    if (change === 0) throw new AppError('err_no_change');
    const after = p.stock + change;
    if (after < 0) throw new AppError('err_insufficient_stock');

    const res = await t.run('UPDATE products SET stock = ?, updated_at = ? WHERE id = ? AND stock = ?', [
      after,
      at,
      p.id,
      p.stock,
    ]);
    if (res.changes !== 1) throw new AppError('err_db');
    await t.run(
      `INSERT INTO inventory_movements (id, product_id, product_name, type, quantity_change, stock_before, stock_after, reason, ref_sale_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
      [newId(), p.id, p.name, input.type, change, p.stock, after, reason, at],
    );
    return after;
  });
}

export async function listMovements(
  db: DB,
  q: { productId?: string; limit?: number } = {},
): Promise<InventoryMovement[]> {
  const params: Param[] = [];
  let where = '1 = 1';
  if (q.productId) {
    where = 'product_id = ?';
    params.push(q.productId);
  }
  params.push(q.limit ?? 300);
  return db.all<InventoryMovement>(
    `SELECT * FROM inventory_movements WHERE ${where} ORDER BY created_at DESC, rowid DESC LIMIT ?`,
    params,
  );
}

/**
 * Cancels movements without deleting them. Manual changes get an opposite "correction"
 * movement linked with undo_of; sale movements cancel their sale (stock restored).
 * Cancellations and already cancelled movements are skipped.
 * Everything runs in one transaction: if one undo would make stock negative, nothing changes.
 */
export async function undoMovements(db: DB, ids: string[], reason: string, at: number = Date.now()): Promise<number> {
  const clean = reason.trim();
  if (!clean) throw new AppError('err_reason_required');
  return db.tx(async (t) => {
    let n = 0;
    for (const id of ids) {
      const m = await t.first<InventoryMovement>('SELECT * FROM inventory_movements WHERE id = ?', [id]);
      if (!m || m.undone_at !== null || m.undo_of !== null || m.type === 'sale_reversal') continue;
      if (m.type === 'sale') {
        const s = await t.first<{ status: string }>('SELECT status FROM sales WHERE id = ?', [m.ref_sale_id]);
        if (!s || s.status !== 'completed') continue;
        await reverseSale(t, m.ref_sale_id!, clean, at);
        await t.run('UPDATE inventory_movements SET undone_at = ? WHERE id = ?', [at, m.id]);
        n++;
        continue;
      }
      const p = await t.first<Product>('SELECT * FROM products WHERE id = ?', [m.product_id]);
      if (!p) continue;
      const change = -m.quantity_change;
      const after = p.stock + change;
      if (after < 0) throw new AppError('err_insufficient_stock');
      await t.run('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?', [after, at, p.id]);
      await t.run(
        `INSERT INTO inventory_movements (id, product_id, product_name, type, quantity_change, stock_before, stock_after, reason, ref_sale_id, created_at, undo_of, undone_at)
         VALUES (?, ?, ?, 'correction', ?, ?, ?, ?, NULL, ?, ?, NULL)`,
        [newId(), p.id, p.name, change, p.stock, after, clean, at, m.id],
      );
      await t.run('UPDATE inventory_movements SET undone_at = ? WHERE id = ?', [at, m.id]);
      n++;
    }
    return n;
  });
}

/** Edits only the note of a movement; quantities stay untouched so the history remains accurate. */
export async function updateMovementReason(db: DB, id: string, reason: string): Promise<void> {
  await db.run('UPDATE inventory_movements SET reason = ? WHERE id = ?', [reason.trim() || null, id]);
}

/**
 * Permanently deletes movement lines and takes back their effect on stock:
 * - a sale line (or its cancellation) deletes the whole sale, see deleteSales;
 * - a line already cancelled by an undo is just removed (its effect was already reversed);
 * - any other line is removed and its quantity is taken back from the stock.
 * All or nothing: if stock would become negative, nothing is deleted.
 */
export async function deleteMovements(db: DB, ids: string[]): Promise<number> {
  return db.tx(async (t) => {
    let n = 0;
    const saleIds: string[] = [];
    for (const id of [...new Set(ids)]) {
      const m = await t.first<InventoryMovement>('SELECT * FROM inventory_movements WHERE id = ?', [id]);
      if (!m) continue;
      if ((m.type === 'sale' || m.type === 'sale_reversal') && m.ref_sale_id) {
        if (!saleIds.includes(m.ref_sale_id)) saleIds.push(m.ref_sale_id);
        n++;
        continue;
      }
      if (m.undone_at === null) {
        const p = await t.first<Product>('SELECT * FROM products WHERE id = ?', [m.product_id]);
        if (p) {
          const after = p.stock - m.quantity_change;
          if (after < 0) throw new AppError('err_insufficient_stock');
          await t.run('UPDATE products SET stock = ?, updated_at = ? WHERE id = ?', [after, Date.now(), p.id]);
        }
        // Deleting an undo line makes the original line active again.
        if (m.undo_of) await t.run('UPDATE inventory_movements SET undone_at = NULL WHERE id = ?', [m.undo_of]);
      }
      await t.run('UPDATE inventory_movements SET undo_of = NULL WHERE undo_of = ?', [m.id]);
      await t.run('DELETE FROM inventory_movements WHERE id = ?', [m.id]);
      n++;
    }
    if (saleIds.length) await deleteSales(t, saleIds);
    return n;
  });
}
