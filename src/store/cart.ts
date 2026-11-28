import { create } from 'zustand';

export interface CartLine {
  productId: string;
  name: string;
  price: number; // cents, shown in the basket; the sale itself uses the price stored in the database
  qty: number;
  max: number; // stock when added, so the basket never asks for more than exists
}

interface CartState {
  lines: CartLine[];
  /** Cash given by the customer, in cents (null = not entered yet). */
  received: number | null;
  add: (p: { id: string; name: string; sell_price: number; stock: number }, qty?: number) => boolean;
  setQty: (productId: string, qty: number) => void;
  addCash: (cents: number) => void;
  setReceived: (cents: number | null) => void;
  clear: () => void;
}

export const useCart = create<CartState>((set, get) => ({
  lines: [],
  received: null,
  add: (p, qty = 1) => {
    const lines = get().lines;
    const existing = lines.find((l) => l.productId === p.id);
    const current = existing?.qty ?? 0;
    if (current + qty > p.stock) return false;
    if (existing) {
      set({ lines: lines.map((l) => (l.productId === p.id ? { ...l, qty: l.qty + qty, max: p.stock, price: p.sell_price } : l)) });
    } else {
      set({ lines: [...lines, { productId: p.id, name: p.name, price: p.sell_price, qty, max: p.stock }] });
    }
    return true;
  },
  setQty: (productId, qty) =>
    set({
      lines:
        qty <= 0
          ? get().lines.filter((l) => l.productId !== productId)
          : get().lines.map((l) => (l.productId === productId ? { ...l, qty: Math.min(qty, l.max) } : l)),
    }),
  addCash: (cents) => set({ received: (get().received ?? 0) + cents }),
  setReceived: (received) => set({ received }),
  clear: () => set({ lines: [], received: null }),
}));

export function cartTotal(lines: CartLine[]) {
  return lines.reduce((s, l) => s + l.price * l.qty, 0);
}

export function cartCount(lines: CartLine[]) {
  return lines.reduce((s, l) => s + l.qty, 0);
}
