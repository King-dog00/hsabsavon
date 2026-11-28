import { newId } from '../utils/id';
import type { DB } from './driver';
import { AppError } from './types';

export interface Supply {
  id: string;
  key: string | null; // built-in supplies: cups, milk, coffee, gas, water
  name: string;
  unit: string;
  quantity: number;
  min_level: number;
  sort: number;
  created_at: number;
  updated_at: number | null; // null until the quantity was set once
}

export type SupplyStatus = 'unset' | 'ok' | 'low' | 'out';

export function supplyStatus(s: Pick<Supply, 'quantity' | 'min_level' | 'updated_at'>): SupplyStatus {
  if (s.updated_at === null) return 'unset';
  if (s.quantity <= 0) return 'out';
  if (s.quantity <= s.min_level) return 'low';
  return 'ok';
}

const round = (n: number) => Math.round(n * 1000) / 1000;

function checkAmount(n: number) {
  if (!Number.isFinite(n) || n < 0) throw new AppError('err_qty_invalid');
}

export async function listSupplies(db: DB): Promise<Supply[]> {
  return db.all<Supply>('SELECT * FROM supplies ORDER BY sort, created_at');
}

/** Supplies at or under their alert level (only those whose quantity was set). */
export async function lowSupplies(db: DB): Promise<Supply[]> {
  return db.all<Supply>(
    'SELECT * FROM supplies WHERE updated_at IS NOT NULL AND quantity <= min_level ORDER BY quantity <= 0 DESC, sort',
  );
}

export async function setSupplyQuantity(db: DB, id: string, quantity: number, at: number = Date.now()): Promise<number> {
  checkAmount(quantity);
  const q = round(quantity);
  const r = await db.run('UPDATE supplies SET quantity = ?, updated_at = ? WHERE id = ?', [q, at, id]);
  if (r.changes !== 1) throw new AppError('err_not_found');
  return q;
}

/** Adds (positive) or uses (negative) an amount; the level never goes under zero. Returns the new level. */
export async function changeSupply(db: DB, id: string, delta: number, at: number = Date.now()): Promise<number> {
  if (!Number.isFinite(delta)) throw new AppError('err_qty_invalid');
  return db.tx(async (t) => {
    const s = await t.first<Supply>('SELECT * FROM supplies WHERE id = ?', [id]);
    if (!s) throw new AppError('err_not_found');
    const q = round(Math.max(0, s.quantity + delta));
    await t.run('UPDATE supplies SET quantity = ?, updated_at = ? WHERE id = ?', [q, at, id]);
    return q;
  });
}

export async function updateSupply(
  db: DB,
  id: string,
  input: { name?: string; unit?: string; min_level?: number },
): Promise<void> {
  const s = await db.first<Supply>('SELECT * FROM supplies WHERE id = ?', [id]);
  if (!s) throw new AppError('err_not_found');
  const name = input.name !== undefined && s.key === null ? input.name.trim() : s.name;
  if (!name) throw new AppError('err_name_required');
  if (input.min_level !== undefined) checkAmount(input.min_level);
  await db.run('UPDATE supplies SET name = ?, unit = ?, min_level = ? WHERE id = ?', [
    name,
    s.key === null && input.unit !== undefined ? input.unit.trim() : s.unit,
    round(input.min_level ?? s.min_level),
    id,
  ]);
}

export async function createSupply(db: DB, input: { name: string; unit: string; min_level: number }, at: number = Date.now()) {
  const name = input.name.trim();
  if (!name) throw new AppError('err_name_required');
  checkAmount(input.min_level);
  const max = await db.first<{ m: number | null }>('SELECT MAX(sort) AS m FROM supplies');
  const id = newId();
  await db.run(
    `INSERT INTO supplies (id, key, name, unit, quantity, min_level, sort, created_at, updated_at)
     VALUES (?, NULL, ?, ?, 0, ?, ?, ?, NULL)`,
    [id, name, input.unit.trim(), round(input.min_level), (max?.m ?? 0) + 1, at],
  );
  return id;
}

/** Built-in supplies cannot be deleted (only custom ones). */
export async function deleteSupply(db: DB, id: string): Promise<void> {
  const r = await db.run('DELETE FROM supplies WHERE id = ? AND key IS NULL', [id]);
  if (r.changes !== 1) throw new AppError('err_not_found');
}
