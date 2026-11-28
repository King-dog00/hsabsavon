import { newId } from '../utils/id';
import type { DB, Param } from './driver';
import { AppError } from './types';

export const EXPENSE_CATEGORIES = ['supplies', 'gas', 'water', 'place', 'transport', 'other'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense {
  id: string;
  amount: number; // cents
  category: ExpenseCategory;
  note: string | null;
  created_at: number;
}

export async function addExpense(
  db: DB,
  input: { amount: number; category: ExpenseCategory; note?: string | null },
  at: number = Date.now(),
): Promise<string> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new AppError('err_price_invalid');
  if (!EXPENSE_CATEGORIES.includes(input.category)) throw new AppError('err_db');
  const id = newId();
  await db.run('INSERT INTO expenses (id, amount, category, note, created_at) VALUES (?, ?, ?, ?, ?)', [
    id,
    input.amount,
    input.category,
    input.note?.trim() || null,
    at,
  ]);
  return id;
}

function rangeWhere(from: number | null, to: number | null) {
  const where: string[] = [];
  const params: Param[] = [];
  if (from != null) {
    where.push('created_at >= ?');
    params.push(from);
  }
  if (to != null) {
    where.push('created_at < ?');
    params.push(to);
  }
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

export async function listExpenses(db: DB, from: number | null = null, to: number | null = null): Promise<Expense[]> {
  const w = rangeWhere(from, to);
  return db.all<Expense>(`SELECT * FROM expenses ${w.sql} ORDER BY created_at DESC`, w.params);
}

export async function expensesTotal(db: DB, from: number | null, to: number | null): Promise<number> {
  const w = rangeWhere(from, to);
  const r = await db.first<{ total: number }>(`SELECT COALESCE(SUM(amount), 0) AS total FROM expenses ${w.sql}`, w.params);
  return r?.total ?? 0;
}

export async function deleteExpenses(db: DB, ids: string[]): Promise<number> {
  return db.tx(async (t) => {
    let n = 0;
    for (const id of [...new Set(ids)]) n += (await t.run('DELETE FROM expenses WHERE id = ?', [id])).changes;
    return n;
  });
}
