-- Migration number: 0003
-- Voucher hadiah: katalog, pesanan QRIS, voucher dengan QR sekali pakai.

CREATE TABLE IF NOT EXISTS voucher_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  merchant_name TEXT NOT NULL DEFAULT 'Martabak Gresik',
  qris_static_string TEXT NOT NULL DEFAULT '',
  expiry_days INTEGER NOT NULL DEFAULT 30,
  payment_window_minutes INTEGER NOT NULL DEFAULT 30,
  help_whatsapp TEXT NOT NULL DEFAULT '',
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS voucher_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  terms TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL,
  value_amount INTEGER NOT NULL,
  image TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER,
  updated_at INTEGER
);

CREATE TABLE IF NOT EXISTS voucher_orders (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  public_id TEXT NOT NULL UNIQUE,
  product_id INTEGER,
  product_name TEXT NOT NULL,
  product_value INTEGER NOT NULL DEFAULT 0,
  amount INTEGER NOT NULL,
  buyer_name TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_payment',
  qris_payload TEXT,
  payment_mode TEXT NOT NULL DEFAULT 'qris',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  paid_claimed_at INTEGER,
  verified_at INTEGER,
  rejected_at INTEGER,
  reject_reason TEXT,
  cancelled_at INTEGER,
  voucher_code TEXT,
  voucher_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_voucher_orders_status ON voucher_orders(status);
CREATE INDEX IF NOT EXISTS idx_voucher_orders_phone ON voucher_orders(buyer_phone);
CREATE INDEX IF NOT EXISTS idx_voucher_orders_created ON voucher_orders(created_at);

CREATE TABLE IF NOT EXISTS vouchers (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE,
  code TEXT NOT NULL UNIQUE,
  product_name TEXT NOT NULL,
  value_amount INTEGER NOT NULL DEFAULT 0,
  buyer_name TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  issued_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  redeemed_at INTEGER,
  redeemed_note TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vouchers_status ON vouchers(status);
CREATE INDEX IF NOT EXISTS idx_vouchers_issued ON vouchers(issued_at);

CREATE TABLE IF NOT EXISTS voucher_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT,
  voucher_code TEXT,
  type TEXT NOT NULL,
  detail TEXT,
  created_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO voucher_settings (id, merchant_name, expiry_days, payment_window_minutes, updated_at)
VALUES (1, 'Martabak Gresik', 30, 30, CAST(strftime('%s', 'now') AS INTEGER) * 1000);

INSERT OR IGNORE INTO voucher_products
  (id, name, description, terms, price, value_amount, image, is_active, sort_order, created_at, updated_at)
VALUES
  (1,
   'Voucher Terang Bulan',
   'Ditukar dengan martabak manis apa saja senilai Rp 50.000 di toko.',
   'Berlaku 30 hari sejak voucher terbit. Tidak bisa diuangkan. Topping tambahan dibayar selisihnya di toko.',
   45000, 50000, '/images/sweet/blackforest-kacang-coklat-keju.webp', 1, 1,
   CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  (2,
   'Voucher Martabak Telor',
   'Ditukar dengan martabak telor apa saja senilai Rp 50.000 di toko.',
   'Berlaku 30 hari sejak voucher terbit. Tidak bisa diuangkan. Berlaku untuk semua varian martabak telor.',
   45000, 50000, '/images/savory/martabak.webp', 1, 2,
   CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000),
  (3,
   'Voucher Hemat Keluarga',
   'Nilai Rp 100.000 untuk belanja martabak manis atau telor di toko.',
   'Berlaku 30 hari sejak voucher terbit. Tidak bisa diuangkan. Bisa dipakai sekaligus dalam satu transaksi.',
   90000, 100000, '/images/sweet/keju-coklat.webp', 1, 3,
   CAST(strftime('%s', 'now') AS INTEGER) * 1000, CAST(strftime('%s', 'now') AS INTEGER) * 1000);
