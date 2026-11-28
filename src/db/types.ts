// Domain types. All money values are stored as integer cents to avoid floating point drift.

export type MovementType =
  | 'initial'
  | 'sale'
  | 'sale_reversal'
  | 'restock'
  | 'damage'
  | 'loss'
  | 'correction';

export interface Category {
  id: string;
  name: string;
  color: string;
  created_at: number;
}

export interface Product {
  id: string;
  name: string;
  sell_price: number; // cents
  purchase_price: number | null; // cents, optional
  stock: number;
  min_stock: number;
  category_id: string | null;
  image: string | null;
  description: string | null;
  color_index: number;
  is_deleted: number;
  created_at: number;
  updated_at: number;
}

export interface ProductWithCategory extends Product {
  category_name: string | null;
  category_color: string | null;
}

export type SaleStatus = 'completed' | 'reversed';

export interface Sale {
  id: string;
  created_at: number;
  total: number; // cents
  total_cost: number | null; // cents, null when any item lacks a purchase price
  item_count: number;
  status: SaleStatus;
  reversed_at: number | null;
  reversal_reason: string | null;
}

export interface SaleItem {
  id: string;
  sale_id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number; // cents, snapshot at time of sale
  unit_cost: number | null; // cents, snapshot of purchase price at time of sale
  line_total: number; // cents
}

export interface SaleListRow extends Sale {
  products: string; // comma separated product names
  units: number;
  first_unit_price: number;
}

export interface InventoryMovement {
  id: string;
  product_id: string;
  product_name: string;
  type: MovementType;
  quantity_change: number;
  stock_before: number;
  stock_after: number;
  reason: string | null;
  ref_sale_id: string | null;
  created_at: number;
  undo_of: string | null; // id of the movement this one cancels
  undone_at: number | null; // set when this movement was cancelled by an undo movement
}

export interface ProductInput {
  name: string;
  sell_price: number; // cents
  purchase_price: number | null;
  stock: number;
  min_stock: number;
  category_id: string | null;
  image: string | null;
  description: string | null;
}

export type StockStatus = 'ok' | 'low' | 'out';

export function stockStatus(p: Pick<Product, 'stock' | 'min_stock'>): StockStatus {
  if (p.stock <= 0) return 'out';
  if (p.stock <= p.min_stock) return 'low';
  return 'ok';
}

/** Error carrying a translation key so the UI can show a localized message. */
export class AppError extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? code);
    this.name = 'AppError';
  }
}
