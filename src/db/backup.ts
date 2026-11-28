import type { DB, Param } from './driver';
import { SCHEMA_VERSION, seedSupplies } from './schema';
import { AppError } from './types';

// Column allowlists: only these columns are exported and restored.
const COLUMNS = {
  categories: ['id', 'name', 'color', 'created_at'],
  products: [
    'id', 'name', 'sell_price', 'purchase_price', 'stock', 'min_stock', 'category_id', 'image',
    'description', 'color_index', 'is_deleted', 'created_at', 'updated_at',
  ],
  sales: ['id', 'created_at', 'total', 'total_cost', 'item_count', 'status', 'reversed_at', 'reversal_reason'],
  sale_items: ['id', 'sale_id', 'product_id', 'product_name', 'quantity', 'unit_price', 'unit_cost', 'line_total'],
  inventory_movements: [
    'id', 'product_id', 'product_name', 'type', 'quantity_change', 'stock_before', 'stock_after', 'reason',
    'ref_sale_id', 'created_at', 'undo_of', 'undone_at',
  ],
  settings: ['key', 'value'],
  expenses: ['id', 'amount', 'category', 'note', 'created_at'],
  supplies: ['id', 'key', 'name', 'unit', 'quantity', 'min_level', 'sort', 'created_at', 'updated_at'],
} as const;

type TableName = keyof typeof COLUMNS;
// Insert order respects foreign keys; deletion uses the reverse order.
const ORDER: TableName[] = [
  'categories', 'products', 'sales', 'sale_items', 'inventory_movements', 'settings', 'expenses', 'supplies',
];
// Tables added later: backups made by older versions do not have them.
const OPTIONAL: TableName[] = ['expenses', 'supplies'];

export interface BackupFile {
  app: 'hanouti';
  schema: number;
  exported_at: number;
  tables: Record<TableName, Record<string, Param>[]>;
}

export async function exportBackup(db: DB): Promise<BackupFile> {
  const tables = {} as BackupFile['tables'];
  for (const name of ORDER) {
    tables[name] = await db.all<Record<string, Param>>(`SELECT ${COLUMNS[name].join(', ')} FROM ${name} ORDER BY rowid`);
  }
  return { app: 'hanouti', schema: SCHEMA_VERSION, exported_at: Date.now(), tables };
}

export function parseBackup(text: string): BackupFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new AppError('err_backup_invalid');
  }
  const b = data as Partial<BackupFile>;
  if (!b || b.app !== 'hanouti' || typeof b.schema !== 'number' || !b.tables) throw new AppError('err_backup_invalid');
  if (b.schema > SCHEMA_VERSION) throw new AppError('err_backup_newer');
  for (const name of ORDER) {
    if (b.tables[name] === undefined && OPTIONAL.includes(name)) b.tables[name] = [];
    if (!Array.isArray(b.tables[name])) throw new AppError('err_backup_invalid');
  }
  return b as BackupFile;
}

/** Replaces all data with the backup content in one transaction (all or nothing). */
export async function restoreBackup(db: DB, backup: BackupFile): Promise<void> {
  await db.tx(async (t) => {
    for (const name of [...ORDER].reverse()) await t.run(`DELETE FROM ${name}`);
    for (const name of ORDER) {
      const cols = COLUMNS[name];
      const sql = `INSERT INTO ${name} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
      for (const row of backup.tables[name]) {
        await t.run(
          sql,
          cols.map((c) => {
            const v = row[c];
            return v === undefined ? null : v;
          }),
        );
      }
    }
    await seedSupplies(t);
  });
}

/** Erases every product, sale, movement, expense, category and setting: the app starts again from zero. */
export async function resetAll(db: DB): Promise<void> {
  await db.tx(async (t) => {
    for (const name of [...ORDER].reverse()) await t.run(`DELETE FROM ${name}`);
    await seedSupplies(t); // built-in supplies come back empty (not set yet)
  });
}

// ---------- CSV ----------

function csvCell(v: Param | undefined): string {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (Param | undefined)[][]): string {
  // BOM so Excel opens Arabic text correctly.
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

const money = (cents: number | null) => (cents === null ? null : (cents / 100).toFixed(2));
const iso = (ts: number | null) => (ts === null ? null : new Date(ts).toISOString());

export async function salesCsv(db: DB): Promise<string> {
  const rows = await db.all<{
    created_at: number; sale_id: string; status: string; reversal_reason: string | null; product_name: string;
    quantity: number; unit_price: number; unit_cost: number | null; line_total: number;
  }>(
    `SELECT s.created_at, s.id AS sale_id, s.status, s.reversal_reason, si.product_name, si.quantity, si.unit_price, si.unit_cost, si.line_total
     FROM sale_items si JOIN sales s ON s.id = si.sale_id ORDER BY s.created_at`,
  );
  return toCsv(
    ['date', 'sale_id', 'status', 'product', 'quantity', 'unit_price', 'unit_cost', 'total', 'gross_profit', 'reversal_reason'],
    rows.map((r) => [
      iso(r.created_at), r.sale_id, r.status, r.product_name, r.quantity, money(r.unit_price), money(r.unit_cost),
      money(r.line_total), r.unit_cost === null ? null : money((r.unit_price - r.unit_cost) * r.quantity), r.reversal_reason,
    ]),
  );
}

export async function productsCsv(db: DB): Promise<string> {
  const rows = await db.all<{
    name: string; category: string | null; sell_price: number; purchase_price: number | null; stock: number;
    min_stock: number; description: string | null;
  }>(
    `SELECT p.name, c.name AS category, p.sell_price, p.purchase_price, p.stock, p.min_stock, p.description
     FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.is_deleted = 0 ORDER BY p.name`,
  );
  return toCsv(
    ['name', 'category', 'selling_price', 'purchase_price', 'stock', 'min_stock', 'description'],
    rows.map((r) => [r.name, r.category, money(r.sell_price), money(r.purchase_price), r.stock, r.min_stock, r.description]),
  );
}

export async function movementsCsv(db: DB): Promise<string> {
  const rows = await db.all<{
    created_at: number; product_name: string; type: string; quantity_change: number; stock_before: number;
    stock_after: number; reason: string | null; ref_sale_id: string | null;
  }>('SELECT * FROM inventory_movements ORDER BY created_at, rowid');
  return toCsv(
    ['date', 'product', 'type', 'change', 'stock_before', 'stock_after', 'reason', 'sale_id'],
    rows.map((r) => [iso(r.created_at), r.product_name, r.type, r.quantity_change, r.stock_before, r.stock_after, r.reason, r.ref_sale_id]),
  );
}

export async function expensesCsv(db: DB): Promise<string> {
  const rows = await db.all<{ created_at: number; amount: number; category: string; note: string | null }>(
    'SELECT created_at, amount, category, note FROM expenses ORDER BY created_at',
  );
  return toCsv(['date', 'category', 'amount', 'note'], rows.map((r) => [iso(r.created_at), r.category, money(r.amount), r.note]));
}
