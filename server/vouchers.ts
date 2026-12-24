import {
  getTokenSecret,
  hmacBase64Url,
  randomToken,
  timingSafeEqual,
  verifyAdminToken,
} from './adminToken';
import { buildDemoQris, buildDynamicQris, validateStaticQris } from './qris';

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta: { changes: number; last_row_id?: number } }>;
}

export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

export interface VoucherEnv {
  [key: string]: unknown;
  MARTABAK_D1?: D1Database;
  ADMIN_PASSWORD?: string;
  JWT_SECRET?: string;
  VOUCHER_TOKEN_SECRET?: string;
}

interface VoucherSettingsRow {
  id: number;
  merchant_name: string;
  qris_static_string: string;
  expiry_days: number;
  payment_window_minutes: number;
  help_whatsapp: string;
  updated_at: number | null;
}

interface VoucherProductRow {
  id: number;
  name: string;
  description: string;
  terms: string;
  price: number;
  value_amount: number;
  image: string;
  is_active: number;
  sort_order: number;
  created_at: number | null;
  updated_at: number | null;
}

interface VoucherOrderRow {
  id: string;
  code: string;
  public_id: string;
  product_id: number | null;
  product_name: string;
  product_value: number;
  amount: number;
  buyer_name: string;
  buyer_phone: string;
  status: string;
  qris_payload: string | null;
  payment_mode: string;
  created_at: number;
  expires_at: number;
  paid_claimed_at: number | null;
  verified_at: number | null;
  rejected_at: number | null;
  reject_reason: string | null;
  cancelled_at: number | null;
  voucher_code: string | null;
  voucher_id: string | null;
}

interface VoucherRow {
  id: string;
  order_id: string;
  code: string;
  product_name: string;
  value_amount: number;
  buyer_name: string;
  buyer_phone: string;
  status: string;
  issued_at: number;
  expires_at: number;
  redeemed_at: number | null;
  redeemed_note: string | null;
  created_at: number;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const ORDER_STATUSES = ['pending_payment', 'awaiting_verification', 'paid', 'rejected', 'cancelled', 'expired'];
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_PENDING_ORDERS_PER_HOUR = 5;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function iso(ms: number | null | undefined): string | null {
  return typeof ms === 'number' && Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function randomCode(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let result = '';
  for (const byte of bytes) result += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  return result;
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, maxLength) : '';
}

function cleanMultiline(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim().slice(0, maxLength) : '';
}

function normalizePhone(value: unknown): string {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith('8')) digits = `62${digits}`;
  return digits;
}

function toInt(value: unknown, fallback = NaN): number {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : fallback;
  if (typeof value !== 'string' || value.trim() === '') return fallback;
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? Math.round(parsed) : fallback;
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function getDb(env: VoucherEnv): D1Database {
  const db = env.MARTABAK_D1;
  if (!db) throw new ApiError(503, 'Database belum terhubung.');
  return db;
}

function requireSecret(env: VoucherEnv): string {
  const secret = getTokenSecret(env);
  if (!secret) {
    throw new ApiError(503, 'Server belum dikonfigurasi: atur ADMIN_PASSWORD atau JWT_SECRET.');
  }
  return secret;
}

/* -------------------------------------------------------------------------- */
/*                                  Settings                                  */
/* -------------------------------------------------------------------------- */

async function getSettingsRow(db: D1Database): Promise<VoucherSettingsRow> {
  await db.prepare("INSERT OR IGNORE INTO voucher_settings (id, merchant_name) VALUES (1, 'Martabak Gresik')").run();
  const row = await db.prepare('SELECT * FROM voucher_settings WHERE id = 1').first<VoucherSettingsRow>();
  if (!row) throw new ApiError(500, 'Pengaturan voucher tidak ditemukan.');
  return row;
}

/* -------------------------------------------------------------------------- */
/*                                  Products                                  */
/* -------------------------------------------------------------------------- */

function serializeProduct(row: VoucherProductRow, includeInactive = false) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    terms: row.terms,
    price: row.price,
    valueAmount: row.value_amount,
    image: row.image,
    isActive: Boolean(row.is_active),
    sortOrder: row.sort_order,
    ...(includeInactive ? { createdAt: iso(row.created_at), updatedAt: iso(row.updated_at) } : {}),
  };
}

/* -------------------------------------------------------------------------- */
/*                                   Orders                                   */
/* -------------------------------------------------------------------------- */

function deriveOrderViewToken(secret: string, orderId: string): Promise<string> {
  return hmacBase64Url(secret, `order-view:${orderId}`).then((signature) => signature.slice(0, 32));
}

async function verifyOrderViewToken(secret: string, order: VoucherOrderRow, token: string): Promise<boolean> {
  if (!token) return false;
  const expected = await deriveOrderViewToken(secret, order.id);
  return timingSafeEqual(expected, token);
}

function effectiveVoucherStatus(row: VoucherRow, now: number): string {
  if (row.status === 'active' && row.expires_at <= now) return 'expired';
  return row.status;
}

function serializeOrder(row: VoucherOrderRow, viewToken = '') {
  return {
    publicId: row.public_id,
    code: row.code,
    productName: row.product_name,
    productValue: row.product_value,
    amount: row.amount,
    buyerName: row.buyer_name,
    buyerPhone: row.buyer_phone,
    status: row.status,
    paymentMode: row.payment_mode,
    createdAt: iso(row.created_at),
    expiresAt: iso(row.expires_at),
    paidClaimedAt: iso(row.paid_claimed_at),
    verifiedAt: iso(row.verified_at),
    rejectedAt: iso(row.rejected_at),
    rejectReason: row.reject_reason,
    cancelledAt: iso(row.cancelled_at),
    viewToken: viewToken || undefined,
  };
}

function serializeVoucherForBuyer(row: VoucherRow, status: string, redeemToken?: string) {
  return {
    code: row.code,
    productName: row.product_name,
    valueAmount: row.value_amount,
    buyerName: row.buyer_name,
    status,
    issuedAt: iso(row.issued_at),
    expiresAt: iso(row.expires_at),
    redeemedAt: iso(row.redeemed_at),
    redeemToken: status === 'active' ? redeemToken : undefined,
  };
}

function serializeVoucherForAdmin(row: VoucherRow, status: string) {
  return {
    id: row.id,
    code: row.code,
    orderId: row.order_id,
    productName: row.product_name,
    valueAmount: row.value_amount,
    buyerName: row.buyer_name,
    buyerPhone: row.buyer_phone,
    status,
    issuedAt: iso(row.issued_at),
    expiresAt: iso(row.expires_at),
    redeemedAt: iso(row.redeemed_at),
    redeemedNote: row.redeemed_note,
  };
}

async function logEvent(db: D1Database, orderId: string | null, voucherCode: string | null, type: string, detail?: string) {
  await db
    .prepare('INSERT INTO voucher_events (order_id, voucher_code, type, detail, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(orderId, voucherCode, type, detail ?? null, Date.now())
    .run();
}

async function findOrderByPublicId(db: D1Database, publicId: string): Promise<VoucherOrderRow | null> {
  return db.prepare('SELECT * FROM voucher_orders WHERE public_id = ?').bind(publicId).first<VoucherOrderRow>();
}

async function expireOrderIfNeeded(db: D1Database, order: VoucherOrderRow): Promise<VoucherOrderRow> {
  if (order.status !== 'pending_payment' || order.expires_at > Date.now()) return order;
  const result = await db
    .prepare("UPDATE voucher_orders SET status = 'expired' WHERE id = ? AND status = 'pending_payment'")
    .bind(order.id)
    .run();
  if (result.meta.changes > 0) await logEvent(db, order.id, null, 'order_expired');
  return { ...order, status: 'expired' };
}

async function findVoucherByOrderId(db: D1Database, orderId: string): Promise<VoucherRow | null> {
  return db.prepare('SELECT * FROM vouchers WHERE order_id = ?').bind(orderId).first<VoucherRow>();
}

async function expireVoucherIfNeeded(db: D1Database, voucher: VoucherRow): Promise<VoucherRow> {
  if (voucher.status !== 'active' || voucher.expires_at > Date.now()) return voucher;
  const result = await db
    .prepare("UPDATE vouchers SET status = 'expired' WHERE id = ? AND status = 'active'")
    .bind(voucher.id)
    .run();
  if (result.meta.changes > 0) await logEvent(db, voucher.order_id, voucher.code, 'voucher_expired');
  return { ...voucher, status: 'expired' };
}

async function buildOrderView(env: VoucherEnv, db: D1Database, order: VoucherOrderRow) {
  const secret = requireSecret(env);
  const viewToken = await deriveOrderViewToken(secret, order.id);
  const now = Date.now();
  let voucherPayload: ReturnType<typeof serializeVoucherForBuyer> | undefined;

  if (order.status === 'paid') {
    const row = await findVoucherByOrderId(db, order.id);
    if (row) {
      const effective = await expireVoucherIfNeeded(db, row);
      const status = effectiveVoucherStatus(effective, now);
      let redeemToken: string | undefined;
      if (status === 'active') {
        const signature = await hmacBase64Url(secret, `voucher:${effective.id}:${effective.code}`);
        redeemToken = `MGV1.${effective.code}.${signature.slice(0, 32)}`;
      }
      voucherPayload = serializeVoucherForBuyer(effective, status, redeemToken);
    }
  }

  return {
    order: serializeOrder(order, viewToken),
    qris: order.status === 'pending_payment' && order.qris_payload
      ? { payload: order.qris_payload, mode: order.payment_mode }
      : null,
    voucher: voucherPayload ?? null,
    serverTime: new Date(now).toISOString(),
  };
}

async function requireOrderAccess(env: VoucherEnv, db: D1Database, publicId: string, token: unknown) {
  const secret = requireSecret(env);
  const order = await findOrderByPublicId(db, publicId);
  if (!order) throw new ApiError(404, 'Pesanan tidak ditemukan.');
  const valid = await verifyOrderViewToken(secret, order, String(token ?? ''));
  if (!valid) throw new ApiError(404, 'Pesanan tidak ditemukan.');
  return expireOrderIfNeeded(db, order);
}

async function createOrder(env: VoucherEnv, db: D1Database, body: Record<string, unknown>) {
  const secret = requireSecret(env);
  const productId = toInt(body.productId);
  const buyerName = cleanText(body.buyerName, 60);
  const buyerPhone = normalizePhone(body.buyerPhone);

  if (!Number.isFinite(productId)) throw new ApiError(400, 'Produk voucher tidak valid.');
  if (buyerName.length < 2) throw new ApiError(400, 'Nama pembeli minimal 2 karakter.');
  if (buyerPhone.length < 10 || buyerPhone.length > 15) throw new ApiError(400, 'Nomor WhatsApp tidak valid. Gunakan nomor Indonesia, contoh 0812xxxxxxx.');

  const product = await db
    .prepare('SELECT * FROM voucher_products WHERE id = ? AND is_active = 1')
    .bind(productId)
    .first<VoucherProductRow>();
  if (!product) throw new ApiError(404, 'Produk voucher tidak tersedia.');

  const now = Date.now();
  const pending = await db
    .prepare("SELECT COUNT(*) AS total FROM voucher_orders WHERE buyer_phone = ? AND created_at > ? AND status IN ('pending_payment', 'awaiting_verification')")
    .bind(buyerPhone, now - 60 * 60 * 1000)
    .first<{ total: number }>();
  if ((pending?.total ?? 0) >= MAX_PENDING_ORDERS_PER_HOUR) {
    throw new ApiError(429, 'Terlalu banyak pesanan yang belum selesai untuk nomor ini. Selesaikan atau batalkan dulu pesanan sebelumnya.');
  }

  const settings = await getSettingsRow(db);
  const amount = product.price;
  const qrisStatic = (settings.qris_static_string || '').trim();
  let paymentMode = 'demo';
  let qrisPayload: string;
  if (qrisStatic && !validateStaticQris(qrisStatic)) {
    paymentMode = 'qris';
    qrisPayload = buildDynamicQris(qrisStatic, amount);
  } else {
    qrisPayload = buildDemoQris(settings.merchant_name, amount);
  }

  const orderId = crypto.randomUUID();
  const code = `VCH-${randomCode(6)}`;
  const publicId = randomToken(9);
  const expiresAt = now + Math.max(5, settings.payment_window_minutes || 30) * 60 * 1000;

  await db
    .prepare(
      `INSERT INTO voucher_orders
        (id, code, public_id, product_id, product_name, product_value, amount, buyer_name, buyer_phone,
         status, qris_payload, payment_mode, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment', ?, ?, ?, ?)`,
    )
    .bind(orderId, code, publicId, product.id, product.name, product.value_amount, amount, buyerName, buyerPhone, qrisPayload, paymentMode, now, expiresAt)
    .run();
  await logEvent(db, orderId, null, 'order_created', `${product.name} • Rp ${amount}`);

  const order: VoucherOrderRow = {
    id: orderId,
    code,
    public_id: publicId,
    product_id: product.id,
    product_name: product.name,
    product_value: product.value_amount,
    amount,
    buyer_name: buyerName,
    buyer_phone: buyerPhone,
    status: 'pending_payment',
    qris_payload: qrisPayload,
    payment_mode: paymentMode,
    created_at: now,
    expires_at: expiresAt,
    paid_claimed_at: null,
    verified_at: null,
    rejected_at: null,
    reject_reason: null,
    cancelled_at: null,
    voucher_code: null,
    voucher_id: null,
  };

  const view = await buildOrderView(env, db, order);
  return json({ ...view, viewToken: await deriveOrderViewToken(secret, orderId) }, 201);
}

async function markPaymentClaimed(env: VoucherEnv, db: D1Database, publicId: string, token: unknown) {
  const order = await requireOrderAccess(env, db, publicId, token);
  if (order.status === 'awaiting_verification') {
    return json(await buildOrderView(env, db, order));
  }
  if (order.status !== 'pending_payment') {
    throw new ApiError(409, order.status === 'expired' ? 'Pesanan sudah kedaluwarsa. Silakan buat pesanan baru.' : 'Pesanan ini tidak menunggu pembayaran.');
  }
  const now = Date.now();
  const result = await db
    .prepare("UPDATE voucher_orders SET status = 'awaiting_verification', paid_claimed_at = ? WHERE id = ? AND status = 'pending_payment' AND expires_at > ?")
    .bind(now, order.id, now)
    .run();
  if (result.meta.changes === 0) throw new ApiError(409, 'Waktu pembayaran habis. Silakan buat pesanan baru.');
  await logEvent(db, order.id, null, 'payment_claimed');
  const updated = await findOrderByPublicId(db, publicId);
  return json(await buildOrderView(env, db, updated ?? { ...order, status: 'awaiting_verification', paid_claimed_at: now }));
}

async function cancelOrder(env: VoucherEnv, db: D1Database, publicId: string, token: unknown) {
  const order = await requireOrderAccess(env, db, publicId, token);
  const now = Date.now();
  const result = await db
    .prepare("UPDATE voucher_orders SET status = 'cancelled', cancelled_at = ? WHERE id = ? AND status IN ('pending_payment', 'awaiting_verification')")
    .bind(now, order.id)
    .run();
  if (result.meta.changes === 0) throw new ApiError(409, 'Pesanan tidak bisa dibatalkan lagi.');
  await logEvent(db, order.id, null, 'order_cancelled');
  const updated = await findOrderByPublicId(db, publicId);
  return json(await buildOrderView(env, db, updated ?? { ...order, status: 'cancelled', cancelled_at: now }));
}

function normalizeOrderCodeInput(value: unknown): string {
  const raw = String(value ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!raw) return '';
  if (raw.startsWith('VCH-')) return raw;
  if (/^[A-Z0-9]{6}$/.test(raw)) return `VCH-${raw}`;
  return raw;
}

async function lookupOrder(env: VoucherEnv, db: D1Database, body: Record<string, unknown>) {
  const code = normalizeOrderCodeInput(body.code);
  const phone = normalizePhone(body.phone);
  if (!code || phone.length < 10) throw new ApiError(400, 'Masukkan kode pesanan dan nomor WhatsApp yang dipakai saat membeli.');
  const order = await db
    .prepare('SELECT * FROM voucher_orders WHERE code = ? AND buyer_phone = ?')
    .bind(code, phone)
    .first<VoucherOrderRow>();
  if (!order) throw new ApiError(404, 'Pesanan tidak ditemukan. Periksa kembali kode pesanan dan nomor WhatsApp.');
  const current = await expireOrderIfNeeded(db, order);
  return json(await buildOrderView(env, db, current));
}

/* -------------------------------------------------------------------------- */
/*                               Admin: orders                                */
/* -------------------------------------------------------------------------- */

function normalizeManualVoucherCode(value: unknown): string {
  const raw = String(value ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!raw) return '';
  if (raw.startsWith('MG-')) return raw;
  if (/^[A-Z0-9]{8}$/.test(raw)) return `MG-${raw.slice(0, 4)}-${raw.slice(4)}`;
  if (/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(raw)) return `MG-${raw}`;
  return raw;
}

async function issueVoucherForOrder(db: D1Database, order: VoucherOrderRow, expiryDays: number): Promise<VoucherRow> {
  const existing = await findVoucherByOrderId(db, order.id);
  if (existing) return existing;

  const now = Date.now();
  for (let attempt = 0; attempt < 4; attempt++) {
    const voucher: VoucherRow = {
      id: crypto.randomUUID(),
      order_id: order.id,
      code: `MG-${randomCode(4)}-${randomCode(4)}`,
      product_name: order.product_name,
      value_amount: order.product_value,
      buyer_name: order.buyer_name,
      buyer_phone: order.buyer_phone,
      status: 'active',
      issued_at: now,
      expires_at: now + Math.max(1, expiryDays) * 24 * 60 * 60 * 1000,
      redeemed_at: null,
      redeemed_note: null,
      created_at: now,
    };
    try {
      await db
        .prepare(
          `INSERT INTO vouchers (id, order_id, code, product_name, value_amount, buyer_name, buyer_phone, status, issued_at, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        )
        .bind(voucher.id, voucher.order_id, voucher.code, voucher.product_name, voucher.value_amount, voucher.buyer_name, voucher.buyer_phone, voucher.issued_at, voucher.expires_at, voucher.created_at)
        .run();
      await logEvent(db, order.id, voucher.code, 'voucher_issued');
      return voucher;
    } catch (error) {
      const raced = await findVoucherByOrderId(db, order.id);
      if (raced) return raced;
      if (attempt === 3) throw error;
    }
  }
  throw new ApiError(500, 'Gagal membuat voucher.');
}

async function verifyOrder(db: D1Database, orderId: string) {
  let order = await db.prepare('SELECT * FROM voucher_orders WHERE id = ?').bind(orderId).first<VoucherOrderRow>();
  if (!order) throw new ApiError(404, 'Pesanan tidak ditemukan.');
  order = await expireOrderIfNeeded(db, order);

  if (order.status === 'paid') {
    const settings = await getSettingsRow(db);
    const voucher = await issueVoucherForOrder(db, order, settings.expiry_days);
    return json({ success: true, alreadyVerified: true, voucher: serializeVoucherForAdmin(voucher, effectiveVoucherStatus(voucher, Date.now())) });
  }
  if (order.status !== 'pending_payment' && order.status !== 'awaiting_verification') {
    throw new ApiError(409, 'Pesanan ini tidak bisa diverifikasi (sudah dibatalkan, ditolak, atau kedaluwarsa).');
  }

  const settings = await getSettingsRow(db);
  const voucher = await issueVoucherForOrder(db, order, settings.expiry_days);
  const now = Date.now();
  await db
    .prepare("UPDATE voucher_orders SET status = 'paid', verified_at = ?, voucher_id = ?, voucher_code = ?, reject_reason = NULL WHERE id = ?")
    .bind(now, voucher.id, voucher.code, order.id)
    .run();
  await logEvent(db, order.id, voucher.code, 'payment_verified', `Rp ${order.amount}`);
  return json({ success: true, voucher: serializeVoucherForAdmin(voucher, effectiveVoucherStatus(voucher, now)) });
}

async function rejectOrder(db: D1Database, orderId: string, body: Record<string, unknown>) {
  const order = await db.prepare('SELECT * FROM voucher_orders WHERE id = ?').bind(orderId).first<VoucherOrderRow>();
  if (!order) throw new ApiError(404, 'Pesanan tidak ditemukan.');
  if (!['pending_payment', 'awaiting_verification', 'paid'].includes(order.status)) {
    throw new ApiError(409, 'Pesanan ini sudah final dan tidak bisa ditolak.');
  }
  const reason = cleanText(body.reason, 200) || 'Pembayaran tidak ditemukan di mutasi QRIS.';
  const now = Date.now();
  await db.prepare("UPDATE voucher_orders SET status = 'rejected', rejected_at = ?, reject_reason = ? WHERE id = ?").bind(now, reason, order.id).run();

  const voucher = await findVoucherByOrderId(db, order.id);
  if (voucher && voucher.status === 'active') {
    await db.prepare("UPDATE vouchers SET status = 'void' WHERE id = ? AND status = 'active'").bind(voucher.id).run();
    await logEvent(db, order.id, voucher.code, 'voucher_voided', reason);
  }
  await logEvent(db, order.id, voucher?.code ?? null, 'payment_rejected', reason);
  return json({ success: true });
}

async function listAdminOrders(db: D1Database, statusFilter: string | null) {
  const params: unknown[] = [];
  let where = '';
  if (statusFilter && ORDER_STATUSES.includes(statusFilter)) {
    where = 'WHERE o.status = ?';
    params.push(statusFilter);
  }
  const query = `SELECT o.*, v.status AS voucher_status, v.redeemed_at AS voucher_redeemed_at, v.expires_at AS voucher_expires_at
    FROM voucher_orders o LEFT JOIN vouchers v ON v.order_id = o.id
    ${where} ORDER BY o.created_at DESC LIMIT 150`;
  const { results } = await db.prepare(query).bind(...params).all<VoucherOrderRow & {
    voucher_status: string | null;
    voucher_redeemed_at: number | null;
    voucher_expires_at: number | null;
  }>();
  const now = Date.now();
  const counts: Record<string, number> = {};
  const countRows = await db.prepare('SELECT status, COUNT(*) AS total FROM voucher_orders GROUP BY status').all<{ status: string; total: number }>();
  for (const row of countRows.results) counts[row.status] = row.total;

  return json({
    orders: results.map((row) => ({
      id: row.id,
      code: row.code,
      publicId: row.public_id,
      productName: row.product_name,
      productValue: row.product_value,
      amount: row.amount,
      buyerName: row.buyer_name,
      buyerPhone: row.buyer_phone,
      status: row.status,
      paymentMode: row.payment_mode,
      createdAt: iso(row.created_at),
      expiresAt: iso(row.expires_at),
      paidClaimedAt: iso(row.paid_claimed_at),
      verifiedAt: iso(row.verified_at),
      rejectedAt: iso(row.rejected_at),
      rejectReason: row.reject_reason,
      cancelledAt: iso(row.cancelled_at),
      voucher: row.voucher_status
        ? {
            code: row.voucher_code,
            status: row.voucher_status === 'active' && (row.voucher_expires_at ?? 0) <= now ? 'expired' : row.voucher_status,
            redeemedAt: iso(row.voucher_redeemed_at),
            expiresAt: iso(row.voucher_expires_at),
          }
        : null,
    })),
    counts,
  });
}

/* -------------------------------------------------------------------------- */
/*                             Admin: validate/redeem                         */
/* -------------------------------------------------------------------------- */

async function resolveVoucherForAdmin(env: VoucherEnv, db: D1Database, codeInput: unknown): Promise<VoucherRow> {
  const raw = String(codeInput ?? '').trim();
  if (!raw) throw new ApiError(400, 'Kode voucher kosong.');
  let voucher: VoucherRow | null = null;

  if (raw.toUpperCase().startsWith('MGV1.')) {
    const parts = raw.split('.');
    if (parts.length !== 3) throw new ApiError(400, 'Format QR voucher tidak dikenali.');
    const secret = requireSecret(env);
    voucher = await db.prepare('SELECT * FROM vouchers WHERE code = ?').bind(parts[1].toUpperCase()).first<VoucherRow>();
    if (!voucher) throw new ApiError(404, 'Voucher tidak ditemukan.');
    const expected = (await hmacBase64Url(secret, `voucher:${voucher.id}:${voucher.code}`)).slice(0, 32);
    if (!timingSafeEqual(expected, parts[2])) throw new ApiError(400, 'QR voucher tidak valid atau sudah diubah.');
  } else {
    voucher = await db.prepare('SELECT * FROM vouchers WHERE code = ?').bind(normalizeManualVoucherCode(raw)).first<VoucherRow>();
    if (!voucher) throw new ApiError(404, 'Voucher tidak ditemukan.');
  }
  return expireVoucherIfNeeded(db, voucher);
}

async function validateVoucher(env: VoucherEnv, db: D1Database, body: Record<string, unknown>) {
  const voucher = await resolveVoucherForAdmin(env, db, body.code);
  const status = effectiveVoucherStatus(voucher, Date.now());
  return json({
    found: true,
    redeemable: status === 'active',
    voucher: serializeVoucherForAdmin(voucher, status),
  });
}

async function redeemVoucher(env: VoucherEnv, db: D1Database, body: Record<string, unknown>) {
  const voucher = await resolveVoucherForAdmin(env, db, body.code);
  const now = Date.now();
  const status = effectiveVoucherStatus(voucher, now);
  if (status !== 'active') {
    return json(
      { found: true, redeemed: false, voucher: serializeVoucherForAdmin(voucher, status) },
      409,
    );
  }
  const note = cleanText(body.note, 200) || null;
  const result = await db
    .prepare("UPDATE vouchers SET status = 'redeemed', redeemed_at = ?, redeemed_note = ? WHERE id = ? AND status = 'active' AND expires_at > ?")
    .bind(now, note, voucher.id, now)
    .run();

  const latest = (await db.prepare('SELECT * FROM vouchers WHERE id = ?').bind(voucher.id).first<VoucherRow>()) ?? voucher;
  const latestStatus = effectiveVoucherStatus(latest, Date.now());
  if (result.meta.changes !== 1) {
    return json({ found: true, redeemed: false, voucher: serializeVoucherForAdmin(latest, latestStatus) }, 409);
  }
  await logEvent(db, voucher.order_id, voucher.code, 'voucher_redeemed', note ?? undefined);
  return json({ found: true, redeemed: true, voucher: serializeVoucherForAdmin(latest, latestStatus) });
}

async function listAdminVouchers(db: D1Database, statusFilter: string | null) {
  const allowed = ['active', 'redeemed', 'expired', 'void'];
  let rows: VoucherRow[];
  if (statusFilter && allowed.includes(statusFilter)) {
    rows = (await db.prepare('SELECT * FROM vouchers WHERE status = ? ORDER BY issued_at DESC LIMIT 150').bind(statusFilter).all<VoucherRow>()).results;
  } else {
    rows = (await db.prepare('SELECT * FROM vouchers ORDER BY issued_at DESC LIMIT 150').all<VoucherRow>()).results;
  }
  const now = Date.now();
  return json({ vouchers: rows.map((row) => serializeVoucherForAdmin(row, effectiveVoucherStatus(row, now))) });
}

/* -------------------------------------------------------------------------- */
/*                             Admin: products/settings                       */
/* -------------------------------------------------------------------------- */

async function listAdminProducts(db: D1Database) {
  const { results } = await db.prepare('SELECT * FROM voucher_products ORDER BY sort_order ASC, id ASC').all<VoucherProductRow>();
  return json({ products: results.map((row) => serializeProduct(row, true)) });
}

function validateProductInput(body: Record<string, unknown>) {
  const name = cleanText(body.name, 80);
  const description = cleanMultiline(body.description, 500);
  const terms = cleanMultiline(body.terms, 1000);
  const price = toInt(body.price);
  const valueAmount = toInt(body.valueAmount);
  const image = typeof body.image === 'string' ? body.image.trim().slice(0, 500) : '';
  const sortOrder = Number.isFinite(toInt(body.sortOrder)) ? Math.min(999, Math.max(0, toInt(body.sortOrder))) : 0;
  const isActive = body.isActive === false || body.isActive === 0 ? 0 : 1;

  if (name.length < 2) throw new ApiError(400, 'Nama voucher minimal 2 karakter.');
  if (!Number.isFinite(price) || price < 1000 || price > 10_000_000) throw new ApiError(400, 'Harga jual harus antara Rp 1.000 dan Rp 10.000.000.');
  if (!Number.isFinite(valueAmount) || valueAmount < 1000 || valueAmount > 10_000_000) throw new ApiError(400, 'Nilai voucher harus antara Rp 1.000 dan Rp 10.000.000.');
  if (valueAmount < price) throw new ApiError(400, 'Nilai voucher tidak boleh lebih kecil dari harga jual.');
  if (image && !/^(\/|https?:\/\/)/.test(image)) throw new ApiError(400, 'URL gambar harus diawali "/" atau "http(s)://".');
  return { name, description, terms, price, valueAmount, image, isActive, sortOrder };
}

async function saveAdminProduct(db: D1Database, body: Record<string, unknown>) {
  const input = validateProductInput(body);
  const now = Date.now();
  const id = toInt(body.id);
  if (Number.isFinite(id)) {
    const existing = await db.prepare('SELECT * FROM voucher_products WHERE id = ?').bind(id).first<VoucherProductRow>();
    if (!existing) throw new ApiError(404, 'Produk voucher tidak ditemukan.');
    await db
      .prepare('UPDATE voucher_products SET name = ?, description = ?, terms = ?, price = ?, value_amount = ?, image = ?, is_active = ?, sort_order = ?, updated_at = ? WHERE id = ?')
      .bind(input.name, input.description, input.terms, input.price, input.valueAmount, input.image, input.isActive, input.sortOrder, now, id)
      .run();
    const updated = await db.prepare('SELECT * FROM voucher_products WHERE id = ?').bind(id).first<VoucherProductRow>();
    return json({ success: true, product: serializeProduct(updated as VoucherProductRow, true) });
  }
  const result = await db
    .prepare('INSERT INTO voucher_products (name, description, terms, price, value_amount, image, is_active, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(input.name, input.description, input.terms, input.price, input.valueAmount, input.image, input.isActive, input.sortOrder, now, now)
    .run();
  const created = await db.prepare('SELECT * FROM voucher_products WHERE id = ?').bind(result.meta.last_row_id).first<VoucherProductRow>();
  return json({ success: true, product: created ? serializeProduct(created, true) : null }, 201);
}

async function deleteAdminProduct(db: D1Database, id: number) {
  const product = await db.prepare('SELECT * FROM voucher_products WHERE id = ?').bind(id).first<VoucherProductRow>();
  if (!product) throw new ApiError(404, 'Produk voucher tidak ditemukan.');
  const used = await db.prepare('SELECT COUNT(*) AS total FROM voucher_orders WHERE product_id = ?').bind(id).first<{ total: number }>();
  if ((used?.total ?? 0) > 0) {
    await db.prepare('UPDATE voucher_products SET is_active = 0, updated_at = ? WHERE id = ?').bind(Date.now(), id).run();
    return json({ success: true, deactivated: true });
  }
  await db.prepare('DELETE FROM voucher_products WHERE id = ?').bind(id).run();
  return json({ success: true, deactivated: false });
}

async function getAdminSettings(db: D1Database) {
  const row = await getSettingsRow(db);
  return json({
    settings: {
      merchantName: row.merchant_name,
      qrisStaticString: row.qris_static_string,
      expiryDays: row.expiry_days,
      paymentWindowMinutes: row.payment_window_minutes,
      helpWhatsapp: row.help_whatsapp,
      qrisConfigured: Boolean(row.qris_static_string && !validateStaticQris(row.qris_static_string)),
      updatedAt: iso(row.updated_at),
    },
  });
}

async function saveAdminSettings(db: D1Database, body: Record<string, unknown>) {
  const merchantName = cleanText(body.merchantName, 40);
  const qrisStaticString = typeof body.qrisStaticString === 'string' ? body.qrisStaticString.replace(/[\r\n\t]+/g, '').trim() : '';
  const expiryDays = toInt(body.expiryDays);
  const paymentWindowMinutes = toInt(body.paymentWindowMinutes);
  const helpWhatsapp = String(body.helpWhatsapp ?? '').replace(/[^\d+\-\s()]/g, '').trim().slice(0, 20);

  if (merchantName.length < 2) throw new ApiError(400, 'Nama merchant minimal 2 karakter.');
  if (!Number.isFinite(expiryDays) || expiryDays < 1 || expiryDays > 365) throw new ApiError(400, 'Masa berlaku voucher harus 1–365 hari.');
  if (!Number.isFinite(paymentWindowMinutes) || paymentWindowMinutes < 5 || paymentWindowMinutes > 240) throw new ApiError(400, 'Batas waktu pembayaran harus 5–240 menit.');
  if (qrisStaticString) {
    const error = validateStaticQris(qrisStaticString);
    if (error) throw new ApiError(400, error);
  }
  await db
    .prepare('UPDATE voucher_settings SET merchant_name = ?, qris_static_string = ?, expiry_days = ?, payment_window_minutes = ?, help_whatsapp = ?, updated_at = ? WHERE id = 1')
    .bind(merchantName, qrisStaticString, expiryDays, paymentWindowMinutes, helpWhatsapp, Date.now())
    .run();
  return await getAdminSettings(db);
}

/* -------------------------------------------------------------------------- */
/*                                   Router                                   */
/* -------------------------------------------------------------------------- */

async function requireAdmin(request: Request, env: VoucherEnv): Promise<void> {
  const secret = requireSecret(env);
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || !(await verifyAdminToken(secret, token))) {
    throw new ApiError(401, 'Sesi admin tidak valid atau sudah habis. Silakan login ulang.');
  }
}

export async function handleVoucherApi(request: Request, env: VoucherEnv, segments: string[]): Promise<Response> {
  try {
    const db = getDb(env);
    const method = request.method.toUpperCase();
    const path = segments.map((segment) => decodeURIComponent(segment)).filter(Boolean);

    // Public routes
    if ((path.length === 0 || (path.length === 1 && path[0] === 'products')) && method === 'GET') {
      const settings = await getSettingsRow(db);
      const { results } = await db.prepare('SELECT * FROM voucher_products WHERE is_active = 1 ORDER BY sort_order ASC, id ASC').all<VoucherProductRow>();
      return json({
        settings: {
          merchantName: settings.merchant_name,
          expiryDays: settings.expiry_days,
          paymentWindowMinutes: settings.payment_window_minutes,
          helpWhatsapp: settings.help_whatsapp,
          qrisConfigured: Boolean(settings.qris_static_string && !validateStaticQris(settings.qris_static_string)),
        },
        products: results.map((row) => serializeProduct(row)),
      });
    }

    if (path[0] === 'orders') {
      if (path.length === 1 && method === 'POST') {
        return await createOrder(env, db, await readJson(request));
      }
      if (path.length === 2 && path[1] === 'lookup' && method === 'POST') {
        return await lookupOrder(env, db, await readJson(request));
      }
      if (path.length === 2 && method === 'GET') {
        const viewToken = new URL(request.url).searchParams.get('t') ?? '';
        const order = await requireOrderAccess(env, db, path[1], viewToken);
        return json(await buildOrderView(env, db, order));
      }
      if (path.length === 3 && path[2] === 'pay' && method === 'POST') {
        const body = await readJson(request);
        return await markPaymentClaimed(env, db, path[1], body.t);
      }
      if (path.length === 3 && path[2] === 'cancel' && method === 'POST') {
        const body = await readJson(request);
        return await cancelOrder(env, db, path[1], body.t);
      }
    }

    if (path[0] === 'admin') {
      await requireAdmin(request, env);
      const rest = path.slice(1);

      if (rest[0] === 'orders' && method === 'GET' && rest.length === 1) {
        return await listAdminOrders(db, new URL(request.url).searchParams.get('status'));
      }
      if (rest[0] === 'orders' && method === 'POST' && rest.length === 3) {
        const body = await readJson(request);
        if (rest[2] === 'verify') return await verifyOrder(db, rest[1]);
        if (rest[2] === 'reject') return await rejectOrder(db, rest[1], body);
      }
      if (rest[0] === 'vouchers' && method === 'GET' && rest.length === 1) {
        return await listAdminVouchers(db, new URL(request.url).searchParams.get('status'));
      }
      if (rest[0] === 'products' && method === 'GET' && rest.length === 1) {
        return await listAdminProducts(db);
      }
      if (rest[0] === 'products' && method === 'POST' && rest.length === 1) {
        return await saveAdminProduct(db, await readJson(request));
      }
      if (rest[0] === 'products' && method === 'DELETE' && rest.length === 2) {
        const id = toInt(rest[1]);
        if (!Number.isFinite(id)) throw new ApiError(400, 'ID produk tidak valid.');
        return await deleteAdminProduct(db, id);
      }
      if (rest[0] === 'settings' && rest.length === 1) {
        if (method === 'GET') return await getAdminSettings(db);
        if (method === 'POST') return await saveAdminSettings(db, await readJson(request));
      }
      if (rest[0] === 'validate' && method === 'POST') {
        return await validateVoucher(env, db, await readJson(request));
      }
      if (rest[0] === 'redeem' && method === 'POST') {
        return await redeemVoucher(env, db, await readJson(request));
      }
    }

    return json({ error: 'Endpoint tidak ditemukan.' }, 404);
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    console.error('[voucher-api] unexpected error', error);
    return json({ error: 'Terjadi kesalahan pada server. Coba lagi.' }, 500);
  }
}
