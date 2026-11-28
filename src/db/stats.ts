import { addDays, addMonths, startOfDay, startOfMonth } from '../utils/dates';
import type { DB, Param } from './driver';
import { listProducts } from './products';
import { listSales, salesSummary } from './sales';
import type { ProductWithCategory, SaleListRow } from './types';
import { expensesTotal, listExpenses, type Expense, type ExpenseCategory } from './expenses';
import { lowSupplies, type Supply } from './supplies';

export interface DashboardStats {
  todayRevenue: number;
  todayCount: number;
  todayUnits: number;
  productCount: number;
  totalStock: number;
  lowStockCount: number;
  outOfStockCount: number;
  recent: SaleListRow[];
  lowProducts: ProductWithCategory[];
  todayExpenses: number;
  lowSupplies: Supply[];
}

export async function dashboardStats(db: DB, now: number = Date.now()): Promise<DashboardStats> {
  const from = startOfDay(now);
  const to = addDays(from, 1);
  const today = await salesSummary(db, { from, to });
  const inv = await db.first<{ n: number; stock: number; low: number; out: number }>(
    `SELECT COUNT(*) AS n, COALESCE(SUM(stock), 0) AS stock,
       COALESCE(SUM(CASE WHEN stock <= min_stock THEN 1 ELSE 0 END), 0) AS low,
       COALESCE(SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END), 0) AS out
     FROM products WHERE is_deleted = 0`,
  );
  const recent = await listSales(db, { limit: 6 });
  const lowProducts = (await listProducts(db, { lowOnly: true, sort: 'stock_asc' })).slice(0, 8);
  return {
    todayRevenue: today.revenue,
    todayCount: today.count,
    todayUnits: today.units,
    productCount: inv?.n ?? 0,
    totalStock: inv?.stock ?? 0,
    lowStockCount: inv?.low ?? 0,
    outOfStockCount: inv?.out ?? 0,
    recent,
    lowProducts,
    todayExpenses: await expensesTotal(db, from, to),
    lowSupplies: await lowSupplies(db),
  };
}

export interface BestSeller {
  product_id: string;
  name: string;
  units: number;
  revenue: number;
}

export interface FinancialStats {
  revenue: number;
  salesCount: number;
  units: number;
  cogs: number; // cost of goods sold, only for items with a known purchase price
  grossProfit: number; // only for items with a known purchase price
  revenueWithoutCost: number; // revenue from items sold without purchase price
  unitsWithoutCost: number;
  bestSellers: BestSeller[];
  expenses: number;
  net: number; // revenue - expenses
}

/** Financial overview for [from, to). Uses the price and cost snapshots stored with each sale. */
export async function financialStats(db: DB, from: number | null, to: number | null): Promise<FinancialStats> {
  const where: string[] = ["s.status = 'completed'"];
  const params: Param[] = [];
  if (from != null) {
    where.push('s.created_at >= ?');
    params.push(from);
  }
  if (to != null) {
    where.push('s.created_at < ?');
    params.push(to);
  }
  const w = where.join(' AND ');
  const totals = await db.first<{
    revenue: number;
    units: number;
    cogs: number;
    rev_cost: number;
    rev_nocost: number;
    units_nocost: number;
    sales: number;
  }>(
    `SELECT
       COALESCE(SUM(si.line_total), 0) AS revenue,
       COALESCE(SUM(si.quantity), 0) AS units,
       COALESCE(SUM(CASE WHEN si.unit_cost IS NOT NULL THEN si.unit_cost * si.quantity END), 0) AS cogs,
       COALESCE(SUM(CASE WHEN si.unit_cost IS NOT NULL THEN si.line_total END), 0) AS rev_cost,
       COALESCE(SUM(CASE WHEN si.unit_cost IS NULL THEN si.line_total END), 0) AS rev_nocost,
       COALESCE(SUM(CASE WHEN si.unit_cost IS NULL THEN si.quantity END), 0) AS units_nocost,
       COUNT(DISTINCT s.id) AS sales
     FROM sale_items si JOIN sales s ON s.id = si.sale_id
     WHERE ${w}`,
    params,
  );
  const bestSellers = await db.all<BestSeller>(
    `SELECT si.product_id, COALESCE(p.name, MAX(si.product_name)) AS name,
       SUM(si.quantity) AS units, SUM(si.line_total) AS revenue
     FROM sale_items si JOIN sales s ON s.id = si.sale_id
     LEFT JOIN products p ON p.id = si.product_id
     WHERE ${w}
     GROUP BY si.product_id
     ORDER BY units DESC, revenue DESC
     LIMIT 5`,
    params,
  );
  const expenses = await expensesTotal(db, from, to);
  const t = totals ?? { revenue: 0, units: 0, cogs: 0, rev_cost: 0, rev_nocost: 0, units_nocost: 0, sales: 0 };
  return {
    revenue: t.revenue,
    salesCount: t.sales,
    units: t.units,
    cogs: t.cogs,
    grossProfit: t.rev_cost - t.cogs,
    revenueWithoutCost: t.rev_nocost,
    unitsWithoutCost: t.units_nocost,
    bestSellers,
    expenses,
    net: t.revenue - expenses,
  };
}

export interface SeriesPoint {
  start: number;
  value: number;
}

async function completedSalesSince(db: DB, from: number) {
  return db.all<{ created_at: number; total: number }>(
    `SELECT created_at, total FROM sales WHERE status = 'completed' AND created_at >= ? ORDER BY created_at`,
    [from],
  );
}

/** Revenue per local day for the last `days` days (oldest first). */
export async function dailyRevenue(db: DB, days: number, now: number = Date.now()): Promise<SeriesPoint[]> {
  const first = addDays(startOfDay(now), -(days - 1));
  const points: SeriesPoint[] = [];
  for (let i = 0; i < days; i++) points.push({ start: addDays(first, i), value: 0 });
  for (const s of await completedSalesSince(db, first)) {
    const day = startOfDay(s.created_at);
    const p = points.find((x) => x.start === day);
    if (p) p.value += s.total;
  }
  return points;
}

/** Revenue per month for the last `months` months (oldest first). */
export async function monthlyRevenue(db: DB, months: number, now: number = Date.now()): Promise<SeriesPoint[]> {
  const first = addMonths(startOfMonth(now), -(months - 1));
  const points: SeriesPoint[] = [];
  for (let i = 0; i < months; i++) points.push({ start: addMonths(first, i), value: 0 });
  for (const s of await completedSalesSince(db, first)) {
    const m = startOfMonth(s.created_at);
    const p = points.find((x) => x.start === m);
    if (p) p.value += s.total;
  }
  return points;
}

// ---------- Café additions: popularity, end-of-day report ----------

/** Units sold per product over the last `days` days (completed sales only). */
export async function productPopularity(db: DB, days = 30, now: number = Date.now()): Promise<Record<string, number>> {
  const rows = await db.all<{ product_id: string; units: number }>(
    `SELECT si.product_id, SUM(si.quantity) AS units FROM sale_items si JOIN sales s ON s.id = si.sale_id
     WHERE s.status = 'completed' AND s.created_at >= ? GROUP BY si.product_id`,
    [addDays(startOfDay(now), -days)],
  );
  const out: Record<string, number> = {};
  for (const r of rows) out[r.product_id] = r.units;
  return out;
}

export interface DayReport {
  from: number;
  to: number;
  revenue: number;
  salesCount: number;
  units: number;
  expenses: number;
  net: number; // revenue - expenses
  firstSale: number | null;
  lastSale: number | null;
  products: { name: string; units: number; revenue: number }[];
  expenseLines: Expense[];
  expenseByCategory: { category: ExpenseCategory; total: number }[];
}

/** Everything the seller needs to close the day: money in, money out, net, and what sold. */
export async function dayReport(db: DB, day: number = Date.now()): Promise<DayReport> {
  const from = startOfDay(day);
  const to = addDays(from, 1);
  const totals = await db.first<{ revenue: number; units: number; n: number; first: number | null; last: number | null }>(
    `SELECT COALESCE(SUM(total), 0) AS revenue, COALESCE(SUM(item_count), 0) AS units, COUNT(*) AS n,
       MIN(created_at) AS first, MAX(created_at) AS last
     FROM sales WHERE status = 'completed' AND created_at >= ? AND created_at < ?`,
    [from, to],
  );
  const products = await db.all<{ name: string; units: number; revenue: number }>(
    `SELECT COALESCE(p.name, MAX(si.product_name)) AS name, SUM(si.quantity) AS units, SUM(si.line_total) AS revenue
     FROM sale_items si JOIN sales s ON s.id = si.sale_id LEFT JOIN products p ON p.id = si.product_id
     WHERE s.status = 'completed' AND s.created_at >= ? AND s.created_at < ?
     GROUP BY si.product_id ORDER BY units DESC, revenue DESC`,
    [from, to],
  );
  const expenseLines = await listExpenses(db, from, to);
  const byCat = new Map<ExpenseCategory, number>();
  for (const e of expenseLines) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount);
  const expenses = expenseLines.reduce((a, e) => a + e.amount, 0);
  const revenue = totals?.revenue ?? 0;
  return {
    from,
    to,
    revenue,
    salesCount: totals?.n ?? 0,
    units: totals?.units ?? 0,
    expenses,
    net: revenue - expenses,
    firstSale: totals?.first ?? null,
    lastSale: totals?.last ?? null,
    products,
    expenseLines,
    expenseByCategory: [...byCat.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total),
  };
}
