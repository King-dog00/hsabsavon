import type { DB } from './driver';

export const SCHEMA_VERSION = 3;

const V1 = `
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  color TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  sell_price INTEGER NOT NULL CHECK (sell_price >= 0),
  purchase_price INTEGER CHECK (purchase_price IS NULL OR purchase_price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock INTEGER NOT NULL DEFAULT 5 CHECK (min_stock >= 0),
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  image TEXT,
  description TEXT,
  color_index INTEGER NOT NULL DEFAULT 0,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_deleted, name);

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY NOT NULL,
  created_at INTEGER NOT NULL,
  total INTEGER NOT NULL CHECK (total >= 0),
  total_cost INTEGER,
  item_count INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'reversed')),
  reversed_at INTEGER,
  reversal_reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_sales_created ON sales(created_at);

CREATE TABLE IF NOT EXISTS sale_items (
  id TEXT PRIMARY KEY NOT NULL,
  sale_id TEXT NOT NULL REFERENCES sales(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price INTEGER NOT NULL,
  unit_cost INTEGER,
  line_total INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product ON sale_items(product_id);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id TEXT PRIMARY KEY NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id),
  product_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('initial','sale','sale_reversal','restock','damage','loss','correction')),
  quantity_change INTEGER NOT NULL,
  stock_before INTEGER NOT NULL,
  stock_after INTEGER NOT NULL CHECK (stock_after >= 0),
  reason TEXT,
  ref_sale_id TEXT REFERENCES sales(id),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_movements_product ON inventory_movements(product_id, created_at);
CREATE INDEX IF NOT EXISTS idx_movements_created ON inventory_movements(created_at);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`;

// v2: undo support for stock movements, and removal of the old sample products.
const OLD_DEMO = [
  'Coca-Cola 1L', 'Sidi Ali 1.5L', 'Thé Sultan 200g', 'Lait Centrale 1L',
  'Pain de mie', 'Huile Lesieur 1L', 'Sucre 1kg', 'Savon Taous',
].map((n) => `'${n.replace(/'/g, "''")}'`).join(', ');

const V2 = `
ALTER TABLE inventory_movements ADD COLUMN undo_of TEXT;
ALTER TABLE inventory_movements ADD COLUMN undone_at INTEGER;
UPDATE products SET is_deleted = 1, updated_at = CAST(strftime('%s','now') AS INTEGER) * 1000
  WHERE is_deleted = 0 AND name IN (${OLD_DEMO});
DELETE FROM categories WHERE name IN ('Hygiène', 'Alimentation')
  AND NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id = categories.id AND p.is_deleted = 0);
UPDATE products SET category_id = NULL WHERE category_id IS NOT NULL
  AND category_id NOT IN (SELECT id FROM categories);
`;

// v3: expenses (for net profit) and café supplies (cups, milk, coffee, gas, water) with low-level alerts.
// Built-in supplies have a key so their name and unit follow the app language.
export const V3 = `
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_expenses_created ON expenses(created_at);

CREATE TABLE IF NOT EXISTS supplies (
  id TEXT PRIMARY KEY NOT NULL,
  key TEXT UNIQUE,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  quantity REAL NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  min_level REAL NOT NULL DEFAULT 0 CHECK (min_level >= 0),
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER
);
`;

export const BUILTIN_SUPPLIES: { key: string; name: string; unit: string; min: number }[] = [
  { key: 'cups', name: 'Gobelets', unit: 'pcs', min: 50 },
  { key: 'milk', name: 'Lait', unit: 'L', min: 2 },
  { key: 'coffee', name: 'Café', unit: 'kg', min: 0.5 },
  { key: 'gas', name: 'Gaz', unit: 'bouteille', min: 1 },
  { key: 'water', name: 'Eau', unit: 'L', min: 5 },
];

/** Inserts the built-in supplies that are missing (never touches existing rows). */
export async function seedSupplies(db: DB, at: number = Date.now()): Promise<void> {
  let i = 0;
  for (const s of BUILTIN_SUPPLIES) {
    await db.run(
      `INSERT OR IGNORE INTO supplies (id, key, name, unit, quantity, min_level, sort, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?, NULL)`,
      [`sup_${s.key}`, s.key, s.name, s.unit, s.min, i++, at],
    );
  }
}

export async function migrate(db: DB): Promise<void> {
  await db.exec('PRAGMA foreign_keys = ON;');
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version > SCHEMA_VERSION) {
    throw new Error('Database schema is newer than this app version.');
  }
  if (version === SCHEMA_VERSION) return;
  await db.tx(async (t) => {
    if (version < 1) await t.exec(V1);
    if (version < 2) await t.exec(V2);
    if (version < 3) {
      await t.exec(V3);
      await seedSupplies(t);
    }
    await t.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

export const TABLES = [
  'categories',
  'products',
  'sales',
  'sale_items',
  'inventory_movements',
  'settings',
  'expenses',
  'supplies',
] as const;
