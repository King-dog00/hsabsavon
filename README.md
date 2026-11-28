# Hanouti · حانوتي

Offline stock & sales management app for small shops (Android + iOS), built with Expo SDK 58, TypeScript, Expo Router, SQLite and Zustand.

## Run it

Requirements: Node.js 20+ and the **Expo Go** app on your phone (Play Store / App Store).

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go (Android) or the Camera app (iOS). Phone and computer must be on the same Wi‑Fi; otherwise use `npx expo start --tunnel`.

Other commands:

```bash
npm test            # business-logic tests (sales, stock, reversals, profit, backup) on a real SQLite DB
npm run typecheck   # TypeScript
npx expo start --web  # quick preview in the browser
```

To build an installable APK / App Store build: `npx eas-cli@latest build -p android --profile preview` (needs a free Expo account).

## Features

- **Dashboard**: sales today, number of products, items in stock, low-stock alerts, today's sales count, recent sales, products running low, quick Sell / Add product buttons. Updates instantly after every change.
- **Long-press multi-select** on products (edit / delete), sales (details / cancel), stock movements (edit note / undo). Deleting stays auditable: sales are cancelled, movements are undone with a correction line, products are soft-deleted.
- **Products**: colorful grid with big photos, ripple touch effect, stock status colors (green / orange / red), **SELL 1** button, multi-unit sale sheet `[ - ] 3 [ + ]  CONFIRM SALE`, search, category filter, sort by name / price / stock. Selling is blocked at zero stock.
- **Add / edit / delete products**: name, selling price, purchase price, initial stock, low-stock threshold, category, photo (gallery or camera), description. Deleting keeps the sales history (soft delete).
- **Sales history**: filters today / yesterday / week / month / all / custom date range, search, revenue for the period, sale details, **cancel a sale** with a reason (stock restored, sale kept and marked as cancelled, audit movement recorded).
- **Statistics**: revenue, gross profit, cost of goods sold, units sold, margin, best sellers, daily (7 days) and monthly (6 months) charts. Profit uses the purchase price saved at the time of each sale; sales without purchase price are flagged as incomplete instead of guessed.
- **Stock management**: add stock, remove damaged / lost stock, correct the count (reason required). Every change is stored in the inventory movement history.
- **Delete for good**: multi-select delete in sales history, recent sales and stock movements (stock is corrected automatically), plus **Reset everything** in Settings.
- **Settings**: optional account, shop name, currency (DH, MAD, د.م., €, $), language (العربية, Français, English) with right-to-left layout for Arabic, light / dark / automatic theme, CSV export (sales, products, movements), JSON backup & restore, café starter products (no duplicates), app info.

## Architecture

```
src/
  app/            Expo Router screens: (tabs)/ index, products, sales, stats, settings
                  product/form, product/[id], sale/[id], movements, categories
  db/             SQLite schema + migrations and repositories (pure TypeScript, testable)
    schema.ts     tables: categories, products, sales, sale_items, inventory_movements, settings
    sales.ts      recordSale / reverseSale (transactions, stock checks, price & cost snapshots)
    inventory.ts  stock adjustments + movement history
    stats.ts      dashboard and financial statistics
    backup.ts     JSON backup/restore and CSV export
  components/     reusable UI (cards, buttons, sheets, charts, toast, confirm dialog…)
  hooks/          useQuery (auto refresh after writes), useMutation, useSell
  i18n/           ar / fr / en translations and RTL helpers
  store/          Zustand store (settings, refresh counter, toast, confirm)
  theme/          light & dark palettes
tests/run.ts      business rule tests against an in-memory SQLite (node:sqlite)
```

Data integrity: money stored as integer cents; every sale and stock change runs in a transaction; `CHECK (stock >= 0)` plus conditional updates prevent negative stock; sale items keep the product name, unit price and unit cost at the time of sale; sales are never deleted (reversals are flagged and audited); products are soft-deleted.

## Optional: sign in with Google, Facebook or email

The app works fully offline without any account. Accounts only add an online copy of the data (to get it back on a new phone). They need a free [Supabase](https://supabase.com) project that **you** own:

1. Create a project on supabase.com, then copy **Project URL** and **anon public key** (Project Settings → API) into a `.env` file (see `.env.example`):
   ```
   EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   ```
2. In the SQL editor run:
   ```sql
   create table public.backups (
     user_id uuid primary key references auth.users on delete cascade,
     data jsonb not null,
     updated_at timestamptz not null default now()
   );
   alter table public.backups enable row level security;
   create policy "own backup" on public.backups
     for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
   ```
3. Authentication → Providers: email is on by default. For **Google**, create an OAuth client in Google Cloud Console; for **Facebook**, create an app on developers.facebook.com; paste their client id / secret in Supabase.
4. Authentication → URL Configuration → Redirect URLs: add `hanouti://auth` (and, while testing in Expo Go, the `exp://…/--/auth` address shown by `npx expo start`).
5. Restart `npx expo start`. The Account screen (Settings → Account) now shows the sign-in buttons.

## Building the final app (APK / App Store)

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview   # installable APK
npx eas-cli@latest build -p ios                          # needs an Apple developer account
```
The grey gear button you may see while testing comes from Expo Go, not from the app; it does not exist in the built app.
