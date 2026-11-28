import { newId } from '../utils/id';
import type { DB } from './driver';
import { AppError, type Category, type ProductInput, type ProductWithCategory } from './types';

export type ProductSort = 'name' | 'price_asc' | 'price_desc' | 'stock_asc' | 'stock_desc';

const SORT_SQL: Record<ProductSort, string> = {
  name: 'p.name COLLATE NOCASE ASC',
  price_asc: 'p.sell_price ASC, p.name COLLATE NOCASE',
  price_desc: 'p.sell_price DESC, p.name COLLATE NOCASE',
  stock_asc: 'p.stock ASC, p.name COLLATE NOCASE',
  stock_desc: 'p.stock DESC, p.name COLLATE NOCASE',
};

const SELECT = `
  SELECT p.*, c.name AS category_name, c.color AS category_color
  FROM products p LEFT JOIN categories c ON c.id = p.category_id`;

export interface ProductQuery {
  search?: string;
  categoryId?: string | null;
  sort?: ProductSort;
  lowOnly?: boolean;
}

export async function listProducts(db: DB, q: ProductQuery = {}): Promise<ProductWithCategory[]> {
  const where = ['p.is_deleted = 0'];
  const params: (string | number)[] = [];
  if (q.search?.trim()) {
    where.push('p.name LIKE ? ESCAPE \'\\\'');
    params.push(`%${q.search.trim().replace(/[\\%_]/g, (m) => '\\' + m)}%`);
  }
  if (q.categoryId) {
    where.push('p.category_id = ?');
    params.push(q.categoryId);
  }
  if (q.lowOnly) where.push('p.stock <= p.min_stock');
  const order = SORT_SQL[q.sort ?? 'name'];
  return db.all<ProductWithCategory>(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order}`, params);
}

export async function getProduct(db: DB, id: string): Promise<ProductWithCategory | null> {
  return db.first<ProductWithCategory>(`${SELECT} WHERE p.id = ?`, [id]);
}

function validate(input: ProductInput) {
  const name = input.name.trim();
  if (!name) throw new AppError('err_name_required');
  if (!Number.isInteger(input.sell_price) || input.sell_price < 0) throw new AppError('err_price_invalid');
  if (input.purchase_price !== null && (!Number.isInteger(input.purchase_price) || input.purchase_price < 0))
    throw new AppError('err_price_invalid');
  if (!Number.isInteger(input.stock) || input.stock < 0) throw new AppError('err_qty_invalid');
  if (!Number.isInteger(input.min_stock) || input.min_stock < 0) throw new AppError('err_qty_invalid');
  return name;
}

export async function createProduct(db: DB, input: ProductInput): Promise<string> {
  const name = validate(input);
  const id = newId();
  const now = Date.now();
  await db.tx(async (t) => {
    const countRow = await t.first<{ n: number }>('SELECT COUNT(*) AS n FROM products');
    await t.run(
      `INSERT INTO products (id, name, sell_price, purchase_price, stock, min_stock, category_id, image, description, color_index, is_deleted, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        id,
        name,
        input.sell_price,
        input.purchase_price,
        input.stock,
        input.min_stock,
        input.category_id,
        input.image,
        input.description?.trim() || null,
        (countRow?.n ?? 0) % 6,
        now,
        now,
      ],
    );
    if (input.stock > 0) {
      await t.run(
        `INSERT INTO inventory_movements (id, product_id, product_name, type, quantity_change, stock_before, stock_after, reason, ref_sale_id, created_at)
         VALUES (?, ?, ?, 'initial', ?, 0, ?, NULL, NULL, ?)`,
        [newId(), id, name, input.stock, input.stock, now],
      );
    }
  });
  return id;
}

/**
 * Updates product details. Stock is not edited here: quantity changes go through
 * stock adjustments so every change is recorded in the movement history.
 * Past sales keep their own price snapshots, so they are not affected.
 */
export async function updateProduct(db: DB, id: string, input: Omit<ProductInput, 'stock'>): Promise<void> {
  const name = validate({ ...input, stock: 0 });
  const res = await db.run(
    `UPDATE products SET name = ?, sell_price = ?, purchase_price = ?, min_stock = ?, category_id = ?, image = ?, description = ?, updated_at = ?
     WHERE id = ? AND is_deleted = 0`,
    [
      name,
      input.sell_price,
      input.purchase_price,
      input.min_stock,
      input.category_id,
      input.image,
      input.description?.trim() || null,
      Date.now(),
      id,
    ],
  );
  if (res.changes !== 1) throw new AppError('err_product_not_found');
}

/** Soft delete: the product disappears from lists but its sales history stays intact. */
export async function deleteProduct(db: DB, id: string): Promise<void> {
  const res = await db.run('UPDATE products SET is_deleted = 1, updated_at = ? WHERE id = ? AND is_deleted = 0', [
    Date.now(),
    id,
  ]);
  if (res.changes !== 1) throw new AppError('err_product_not_found');
}

/** Soft-deletes several products at once (sales history is kept). Returns how many were deleted. */
export async function deleteProducts(db: DB, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  return db.tx(async (t) => {
    let n = 0;
    const now = Date.now();
    for (const id of ids) {
      const r = await t.run('UPDATE products SET is_deleted = 1, updated_at = ? WHERE id = ? AND is_deleted = 0', [now, id]);
      n += r.changes;
    }
    return n;
  });
}

// ---------- Categories ----------

export const CATEGORY_COLORS = ['#22C55E', '#3B82F6', '#F97316', '#A855F7', '#EC4899', '#14B8A6', '#EAB308', '#64748B'];

export async function listCategories(db: DB): Promise<(Category & { product_count: number })[]> {
  return db.all(
    `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_deleted = 0) AS product_count
     FROM categories c ORDER BY c.name COLLATE NOCASE`,
  );
}

export async function createCategory(db: DB, name: string, color?: string): Promise<string> {
  const clean = name.trim();
  if (!clean) throw new AppError('err_name_required');
  const exists = await db.first('SELECT id FROM categories WHERE name = ? COLLATE NOCASE', [clean]);
  if (exists) throw new AppError('err_category_exists');
  const id = newId();
  const countRow = await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM categories');
  await db.run('INSERT INTO categories (id, name, color, created_at) VALUES (?, ?, ?, ?)', [
    id,
    clean,
    color ?? CATEGORY_COLORS[(countRow?.n ?? 0) % CATEGORY_COLORS.length],
    Date.now(),
  ]);
  return id;
}

export async function renameCategory(db: DB, id: string, name: string): Promise<void> {
  const clean = name.trim();
  if (!clean) throw new AppError('err_name_required');
  const exists = await db.first('SELECT id FROM categories WHERE name = ? COLLATE NOCASE AND id != ?', [clean, id]);
  if (exists) throw new AppError('err_category_exists');
  await db.run('UPDATE categories SET name = ? WHERE id = ?', [clean, id]);
}

export async function deleteCategory(db: DB, id: string): Promise<void> {
  await db.tx(async (t) => {
    await t.run('UPDATE products SET category_id = NULL WHERE category_id = ?', [id]);
    await t.run('DELETE FROM categories WHERE id = ?', [id]);
  });
}
