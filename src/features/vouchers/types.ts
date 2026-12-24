export type OrderStatus =
  | 'pending_payment'
  | 'awaiting_verification'
  | 'paid'
  | 'rejected'
  | 'cancelled'
  | 'expired';

export type VoucherStatus = 'active' | 'redeemed' | 'expired' | 'void';

export interface VoucherProduct {
  id: number;
  name: string;
  description: string;
  terms: string;
  price: number;
  valueAmount: number;
  image: string;
  isActive: boolean;
  sortOrder: number;
}

export interface VoucherPublicSettings {
  merchantName: string;
  expiryDays: number;
  paymentWindowMinutes: number;
  helpWhatsapp: string;
  qrisConfigured: boolean;
}

export interface VoucherCatalog {
  settings: VoucherPublicSettings;
  products: VoucherProduct[];
}

export interface VoucherOrderInfo {
  publicId: string;
  code: string;
  productName: string;
  productValue: number;
  amount: number;
  buyerName: string;
  buyerPhone: string;
  status: OrderStatus;
  paymentMode: 'qris' | 'demo';
  createdAt: string;
  expiresAt: string;
  paidClaimedAt: string | null;
  verifiedAt: string | null;
  rejectedAt: string | null;
  rejectReason: string | null;
  cancelledAt: string | null;
  viewToken?: string;
}

export interface BuyerVoucher {
  code: string;
  productName: string;
  valueAmount: number;
  buyerName: string;
  status: VoucherStatus;
  issuedAt: string | null;
  expiresAt: string | null;
  redeemedAt: string | null;
  redeemToken?: string;
}

export interface OrderView {
  order: VoucherOrderInfo;
  qris: { payload: string; mode: 'qris' | 'demo' } | null;
  voucher: BuyerVoucher | null;
  viewToken?: string;
  serverTime?: string;
}

/* ----------------------------- Admin payloads ----------------------------- */

export interface VoucherAdminSettings {
  merchantName: string;
  qrisStaticString: string;
  expiryDays: number;
  paymentWindowMinutes: number;
  helpWhatsapp: string;
  qrisConfigured: boolean;
  updatedAt: string | null;
}

export interface AdminOrder {
  id: string;
  code: string;
  publicId: string;
  productName: string;
  productValue: number;
  amount: number;
  buyerName: string;
  buyerPhone: string;
  status: OrderStatus;
  paymentMode: 'qris' | 'demo';
  createdAt: string;
  expiresAt: string;
  paidClaimedAt: string | null;
  verifiedAt: string | null;
  rejectedAt: string | null;
  rejectReason: string | null;
  cancelledAt: string | null;
  voucher: { code: string | null; status: VoucherStatus; redeemedAt: string | null; expiresAt: string | null } | null;
}

export interface AdminOrdersResponse {
  orders: AdminOrder[];
  counts: Record<string, number>;
}

export interface AdminVoucher {
  id: string;
  code: string;
  orderId: string;
  productName: string;
  valueAmount: number;
  buyerName: string;
  buyerPhone: string;
  status: VoucherStatus;
  issuedAt: string | null;
  expiresAt: string | null;
  redeemedAt: string | null;
  redeemedNote: string | null;
}

export interface AdminValidateResponse {
  found: boolean;
  redeemable: boolean;
  voucher: AdminVoucher;
}

export interface AdminRedeemResponse {
  found: boolean;
  redeemed: boolean;
  voucher: AdminVoucher;
}
