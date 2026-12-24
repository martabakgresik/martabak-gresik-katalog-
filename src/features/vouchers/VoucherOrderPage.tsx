import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import useSWR from 'swr';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  MessageCircle,
  RefreshCw,
  Share2,
  ShieldCheck,
  TimerOff,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import { VoucherShell } from './VoucherShell';
import { VoucherTicket } from './VoucherTicket';
import { apiGet, apiSend, errorMessage } from './api';
import {
  buildWhatsappLink,
  formatDateTime,
  formatDuration,
  formatPhoneDisplay,
  formatRupiah,
  orderStatusLabel,
} from './format';
import { useCountdown } from './useCountdown';
import type { BuyerVoucher, OrderView, VoucherCatalog, VoucherPublicSettings } from './types';
import { STORE_PHONE } from '../../data/storeRules';

const DEFAULT_MERCHANT = 'Martabak Gresik';

function InfoTile({ label, value, mono = false }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="bg-brand-black/5 rounded-2xl px-4 py-3">
      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-black/45">{label}</p>
      <p className={`font-black mt-1 break-words ${mono ? 'font-mono tracking-wider' : ''}`}>{value}</p>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-white/45 shrink-0">{label}</dt>
      <dd className="font-bold text-right break-words">{value}</dd>
    </div>
  );
}

function buildTimeline(order: OrderView['order'], voucher: BuyerVoucher | null) {
  const verified = Boolean(order.verifiedAt) || Boolean(voucher);
  const dead = order.status === 'rejected' || order.status === 'expired' || order.status === 'cancelled';
  const voucherDead = voucher?.status === 'expired' || voucher?.status === 'void';

  return [
    { label: 'Pesanan dibuat', hint: formatDateTime(order.createdAt), state: 'done' as const },
    {
      label: 'Pembayaran dicek toko',
      hint: verified
        ? `Terverifikasi ${formatDateTime(order.verifiedAt)}`
        : dead
          ? orderStatusLabel(order.status)
          : order.status === 'awaiting_verification'
            ? 'Sedang diverifikasi'
            : 'Menunggu kamu membayar',
      state: verified ? ('done' as const) : dead ? ('failed' as const) : ('current' as const),
    },
    {
      label: 'Voucher aktif',
      hint: voucher?.status === 'active'
        ? `Berlaku sampai ${formatDateTime(voucher.expiresAt)}`
        : voucher?.status === 'redeemed'
          ? 'Sudah pernah ditukar'
          : voucherDead
            ? voucher?.status === 'expired'
              ? 'Masa berlaku habis'
              : 'Dibatalkan toko'
            : 'Terbit setelah pembayaran dicek',
      state: voucher && (voucher.status === 'active' || voucher.status === 'redeemed')
        ? ('done' as const)
        : voucherDead
          ? ('failed' as const)
          : ('todo' as const),
    },
    {
      label: 'Ditukar di toko',
      hint: voucher?.status === 'redeemed'
        ? `Ditukar ${formatDateTime(voucher.redeemedAt)}`
        : voucherDead
          ? 'Tidak jadi ditukar'
          : voucher?.status === 'active'
            ? 'Scan QR di kasir'
            : 'Belum ditukar',
      state: voucher?.status === 'redeemed' ? ('done' as const) : voucherDead ? ('failed' as const) : ('todo' as const),
    },
  ];
}

function OrderSummary({ view }: { view: OrderView }) {
  const steps = buildTimeline(view.order, view.voucher);
  return (
    <aside className="bg-white/5 border border-white/10 rounded-3xl p-6">
      <p className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-orange">Ringkasan Pesanan</p>
      <div className="mt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-display font-black uppercase text-lg leading-tight text-balance">{view.order.productName}</p>
          <p className="text-xs text-white/45 mt-1 font-mono tracking-wider">{view.order.code}</p>
        </div>
        <p className="font-display font-black text-2xl text-brand-yellow whitespace-nowrap leading-none">{formatRupiah(view.order.amount)}</p>
      </div>

      <dl className="mt-5 space-y-2.5 text-sm border-t border-white/10 pt-5">
        <SummaryRow label="Pembeli" value={view.order.buyerName} />
        <SummaryRow label="WhatsApp" value={formatPhoneDisplay(view.order.buyerPhone)} />
        <SummaryRow label="Status" value={orderStatusLabel(view.order.status)} />
      </dl>

      <ol className="mt-6 space-y-4">
        {steps.map((step) => (
          <li key={step.label} className="flex items-start gap-3">
            <span className="mt-0.5 shrink-0">
              {step.state === 'done' && <CheckCircle2 className="w-5 h-5 text-brand-yellow" />}
              {step.state === 'current' && <Loader2 className="w-5 h-5 text-brand-orange animate-spin" />}
              {step.state === 'todo' && <Circle className="w-5 h-5 text-white/20" />}
              {step.state === 'failed' && <XCircle className="w-5 h-5 text-red-400" />}
            </span>
            <div className="min-w-0">
              <p className={`text-sm font-bold leading-tight ${step.state === 'todo' ? 'text-white/40' : 'text-white'}`}>{step.label}</p>
              <p className="text-xs text-white/45 mt-0.5 leading-snug">{step.hint}</p>
            </div>
          </li>
        ))}
      </ol>
    </aside>
  );
}

function PaymentPanel({
  view,
  token,
  settings,
  onUpdated,
}: {
  view: OrderView;
  token: string;
  settings?: VoucherPublicSettings;
  onUpdated: (next: OrderView) => void;
}) {
  const [busyAction, setBusyAction] = useState<'pay' | 'cancel' | null>(null);
  const [error, setError] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const remaining = useCountdown(view.order.expiresAt);
  const qris = view.qris;
  const merchantName = settings?.merchantName || DEFAULT_MERCHANT;

  useEffect(() => {
    if (remaining <= 0) {
      const timer = window.setTimeout(() => {
        apiGet<OrderView>(`/api/vouchers/orders/${view.order.publicId}?t=${encodeURIComponent(token)}`)
          .then(onUpdated)
          .catch(() => undefined);
      }, 800);
      return () => window.clearTimeout(timer);
    }
  }, [remaining, token, view.order.publicId, onUpdated]);

  const handlePay = async () => {
    if (busyAction) return;
    setError('');
    setBusyAction('pay');
    try {
      const updated = await apiSend<OrderView>(`/api/vouchers/orders/${view.order.publicId}/pay`, 'POST', { t: token });
      onUpdated(updated);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancel = async () => {
    if (busyAction) return;
    setError('');
    setBusyAction('cancel');
    try {
      const updated = await apiSend<OrderView>(`/api/vouchers/orders/${view.order.publicId}/cancel`, 'POST', { t: token });
      onUpdated(updated);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  if (!qris) {
    return (
      <section className="bg-white text-brand-black rounded-3xl p-6 md:p-8">
        <p className="text-sm font-bold">QRIS pembayaran tidak tersedia untuk pesanan ini.</p>
      </section>
    );
  }

  return (
    <section className="bg-white text-brand-black rounded-3xl p-6 md:p-8 shadow-2xl shadow-black/30">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-orange">Langkah 1 dari 2</p>
          <h1 className="font-display font-black uppercase text-3xl md:text-4xl leading-none tracking-tight mt-2 text-balance">
            Bayar pakai QRIS
          </h1>
          <p className="text-sm text-brand-black/60 mt-2 leading-relaxed">
            Scan QR di samping pakai e-wallet atau m-banking. Nominal sudah terkunci, tidak perlu ketik manual.
          </p>
        </div>
        <div
          className={`rounded-2xl px-4 py-3 text-center shrink-0 ${remaining > 0 ? 'bg-brand-black text-brand-yellow' : 'bg-red-100 text-red-700'}`}
          aria-live="polite"
        >
          <p className="text-[10px] font-black uppercase tracking-[0.2em] opacity-70">Bayar sebelum</p>
          <p className="font-display font-black text-2xl leading-none mt-1 tabular-nums">{formatDuration(remaining)}</p>
        </div>
      </div>

      <div className="mt-7 grid md:grid-cols-[260px_minmax(0,1fr)] gap-7 items-start">
        <div className="w-full max-w-[260px] mx-auto md:mx-0">
          <div className="bg-white border-4 border-brand-black rounded-2xl p-3">
            <QRCodeSVG value={qris.payload} size={260} level="M" marginSize={0} className="w-full h-auto" title="QRIS pembayaran" />
          </div>
          <p className="text-center md:text-left text-[10px] font-black uppercase tracking-[0.2em] text-brand-black/45 mt-2">
            {qris.mode === 'qris' ? `QRIS ${merchantName}` : 'QRIS mode demo'}
          </p>
        </div>

        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.25em] text-brand-black/45">Total bayar</p>
          <p className="font-display font-black text-4xl md:text-5xl leading-none mt-1">{formatRupiah(view.order.amount)}</p>
          <p className="text-sm font-bold text-brand-black/60 mt-2">
            a.n. {view.order.buyerName} • {view.order.code}
          </p>

          {qris.mode === 'demo' && (
            <div className="mt-4 flex items-start gap-2.5 bg-brand-yellow/40 border-2 border-brand-yellow rounded-2xl px-4 py-3 text-xs leading-relaxed">
              <TriangleAlert className="w-4 h-4 mt-0.5 shrink-0" />
              <span>
                Toko belum memasang QRIS asli, jadi QR ini <strong>belum bisa dibayar</strong> dengan e-wallet sungguhan. Pemilik toko dapat menempelkan QRIS statis miliknya di Admin → Voucher → Pengaturan.
              </span>
            </div>
          )}

          <ol className="mt-5 space-y-2 text-sm text-brand-black/75 leading-relaxed">
            <li>1. Buka aplikasi e-wallet / m-banking, pilih menu Scan QRIS.</li>
            <li>2. Scan QR, lalu pastikan nama merchant dan nominalnya sudah sesuai.</li>
            <li>3. Selesaikan pembayaran, lalu tekan &ldquo;Saya sudah bayar&rdquo; di bawah.</li>
          </ol>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-5 text-sm font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          {error}
        </p>
      )}

      <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-3">
        <button
          type="button"
          onClick={handlePay}
          disabled={busyAction !== null || remaining <= 0}
          className="flex-1 bg-brand-black text-white hover:bg-brand-orange disabled:opacity-60 disabled:hover:bg-brand-black transition-colors rounded-full px-6 py-4 font-black uppercase tracking-wider flex items-center justify-center gap-2"
        >
          {busyAction === 'pay' ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
          Saya sudah bayar
        </button>

        {confirmCancel ? (
          <div className="flex items-center justify-center gap-2">
            <span className="text-xs font-bold text-brand-black/60">Yakin batalkan?</span>
            <button
              type="button"
              onClick={handleCancel}
              disabled={busyAction !== null}
              className="px-4 py-2.5 rounded-full bg-red-600 text-white text-xs font-black uppercase tracking-wider disabled:opacity-60"
            >
              {busyAction === 'cancel' ? 'Membatalkan...' : 'Ya, batalkan'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmCancel(false)}
              disabled={busyAction !== null}
              className="px-4 py-2.5 rounded-full bg-brand-black/5 text-brand-black text-xs font-black uppercase tracking-wider"
            >
              Tidak
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmCancel(true)}
            disabled={busyAction !== null}
            className="px-6 py-4 rounded-full border-2 border-brand-black/10 hover:border-brand-black/40 transition-colors font-black uppercase tracking-wider text-xs"
          >
            Batalkan
          </button>
        )}
      </div>

      <p className="text-xs text-brand-black/50 mt-4 leading-relaxed">
        Setelah menekan &ldquo;Saya sudah bayar&rdquo;, toko mengecek mutasi QRIS dan voucher terbit otomatis di halaman ini. Jangan tutup halaman sebelum QRIS selesai dibayar.
      </p>
    </section>
  );
}

function WaitingPanel({
  view,
  settings,
  onRefresh,
}: {
  view: OrderView;
  settings?: VoucherPublicSettings;
  onRefresh: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const helpNumber = settings?.helpWhatsapp || STORE_PHONE;
  const waLink = buildWhatsappLink(
    helpNumber,
    `Halo, saya sudah bayar voucher ${view.order.code} (${view.order.productName}, ${formatRupiah(view.order.amount)}). Mohon dicek ya.`,
  );

  const handleRefresh = async () => {
    setBusy(true);
    try {
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white text-brand-black rounded-3xl p-6 md:p-8 shadow-2xl shadow-black/30">
      <div className="flex flex-col sm:flex-row sm:items-start gap-5">
        <div className="w-14 h-14 rounded-2xl bg-brand-yellow flex items-center justify-center shrink-0">
          <Clock className="w-7 h-7" />
        </div>
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-orange">Langkah 2 dari 2</p>
          <h1 className="font-display font-black uppercase text-3xl md:text-4xl leading-none tracking-tight mt-2 text-balance">
            Pembayaran sedang dicek toko
          </h1>
          <p className="text-sm text-brand-black/65 mt-3 leading-relaxed max-w-xl">
            Konfirmasi kamu sudah masuk. Toko sedang mencocokkan dana <strong>{formatRupiah(view.order.amount)}</strong> di mutasi QRIS. Halaman ini diperbarui otomatis, QR voucher akan muncul begitu pembayaran terverifikasi.
          </p>
        </div>
      </div>

      <div className="mt-6 grid sm:grid-cols-2 gap-3">
        <InfoTile label="Kode pesanan" value={view.order.code} mono />
        <InfoTile label="Total bayar" value={formatRupiah(view.order.amount)} />
        <InfoTile label="Dikonfirmasi" value={formatDateTime(view.order.paidClaimedAt)} />
        <InfoTile label="Pembeli" value={view.order.buyerName} />
      </div>

      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={handleRefresh}
          disabled={busy}
          className="flex-1 bg-brand-black text-white hover:bg-brand-orange disabled:opacity-60 transition-colors rounded-full px-6 py-4 font-black uppercase tracking-wider flex items-center justify-center gap-2"
        >
          {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <RefreshCw className="w-5 h-5" />}
          Cek status sekarang
        </button>
        {waLink && (
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="px-6 py-4 rounded-full border-2 border-brand-black/10 hover:border-brand-black/40 transition-colors font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-4 h-4" />
            Chat toko
          </a>
        )}
      </div>

      <p className="text-xs text-brand-black/50 mt-4 leading-relaxed">
        Biasanya verifikasi selesai dalam beberapa menit saat toko buka. Simpan kode pesanan <span className="font-mono font-bold">{view.order.code}</span> untuk menghubungi toko bila perlu.
      </p>
    </section>
  );
}

function PaidPanel({ view, settings }: { view: OrderView; settings?: VoucherPublicSettings }) {
  const merchantName = settings?.merchantName || DEFAULT_MERCHANT;
  const voucher = view.voucher;
  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';

  if (!voucher) {
    return (
      <section className="bg-white text-brand-black rounded-3xl p-6 md:p-8">
        <p className="text-sm font-bold">Pembayaran sudah diterima. Voucher sedang diterbitkan, muat ulang halaman sebentar lagi.</p>
      </section>
    );
  }

  const shareText = `Ini voucher ${voucher.productName} senilai ${formatRupiah(voucher.valueAmount)} buat kamu di ${merchantName}. Tunjukkan QR-nya ke kasir ya: ${shareUrl}`;

  return (
    <div className="space-y-4">
      {voucher.status === 'redeemed' && (
        <div className="flex items-start gap-3 bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white/75">
          <ShieldCheck className="w-5 h-5 text-brand-yellow shrink-0 mt-0.5" />
          <span>Voucher ini sudah ditukarkan pada {formatDateTime(voucher.redeemedAt)}. Terima kasih sudah mampir!</span>
        </div>
      )}
      {voucher.status === 'expired' && (
        <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 rounded-2xl px-4 py-3 text-sm text-red-200">
          <TimerOff className="w-5 h-5 shrink-0 mt-0.5" />
          <span>Masa berlaku voucher sudah habis pada {formatDateTime(voucher.expiresAt)}.</span>
        </div>
      )}
      {voucher.status === 'void' && (
        <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 rounded-2xl px-4 py-3 text-sm text-red-200">
          <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>Voucher ini dibatalkan oleh toko. Hubungi toko bila menurutmu ini keliru.</span>
        </div>
      )}

      <VoucherTicket voucher={voucher} merchantName={merchantName} />

      {voucher.status === 'active' && (
        <div className="flex flex-col sm:flex-row gap-3">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 bg-brand-yellow text-brand-black hover:bg-brand-orange transition-colors rounded-full px-6 py-3.5 font-black uppercase tracking-wider text-sm flex items-center justify-center gap-2"
          >
            <Share2 className="w-4 h-4" />
            Bagikan voucher via WhatsApp
          </a>
          <Link
            to="/voucher"
            className="px-6 py-3.5 rounded-full border border-white/20 hover:border-brand-yellow hover:text-brand-yellow transition-colors font-black uppercase tracking-wider text-sm text-center"
          >
            Beli voucher lain
          </Link>
        </div>
      )}

      {voucher.status === 'active' && (
        <p className="text-xs text-white/40 leading-relaxed text-center">
          Simpan halaman ini (atau unduh QR-nya). Voucher ditandai terpakai begitu kasir memindai QR kamu.
        </p>
      )}
    </div>
  );
}

function FinalPanel({ view, settings }: { view: OrderView; settings?: VoucherPublicSettings }) {
  const helpNumber = settings?.helpWhatsapp || STORE_PHONE;
  const order = view.order;
  const isRejected = order.status === 'rejected';
  const isExpired = order.status === 'expired';
  const Icon = isRejected ? XCircle : isExpired ? TimerOff : XCircle;
  const title = isRejected ? 'Pembayaran belum terverifikasi' : isExpired ? 'Waktu pembayaran habis' : 'Pesanan dibatalkan';
  const description = isRejected
    ? order.rejectReason || 'Toko belum menemukan pembayaran yang sesuai di mutasi QRIS.'
    : isExpired
      ? 'Batas waktu pembayaran sudah lewat, jadi QRIS pesanan ini sudah tidak berlaku.'
      : 'Pesanan ini sudah dibatalkan dan tidak ada pembayaran yang ditagihkan.';
  const waLink = buildWhatsappLink(
    helpNumber,
    isRejected
      ? `Halo, saya sudah bayar voucher ${order.code} (${order.productName}, ${formatRupiah(order.amount)}) tapi statusnya belum terverifikasi. Mohon dibantu cek ya.`
      : `Halo, saya mau tanya soal pesanan voucher ${order.code}.`,
  );

  return (
    <section className="bg-white text-brand-black rounded-3xl p-6 md:p-8 shadow-2xl shadow-black/30">
      <div className="flex items-start gap-4">
        <div className="w-14 h-14 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
          <Icon className="w-7 h-7" />
        </div>
        <div>
          <h1 className="font-display font-black uppercase text-3xl md:text-4xl leading-none tracking-tight text-balance">{title}</h1>
          <p className="text-sm text-brand-black/65 mt-3 leading-relaxed max-w-xl">{description}</p>
        </div>
      </div>

      <div className="mt-6 grid sm:grid-cols-2 gap-3">
        <InfoTile label="Kode pesanan" value={order.code} mono />
        <InfoTile label="Total" value={formatRupiah(order.amount)} />
      </div>

      {isRejected && (
        <p className="text-sm text-brand-black/65 mt-4 leading-relaxed">
          Kalau kamu <strong>sudah terlanjur membayar</strong>, kirim bukti pembayaran ke toko dengan menyebut kode pesanan <span className="font-mono font-bold">{order.code}</span>. Toko akan mengecek ulang mutasi QRIS.
        </p>
      )}

      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        <Link
          to="/voucher"
          className="flex-1 bg-brand-black text-white hover:bg-brand-orange transition-colors rounded-full px-6 py-4 font-black uppercase tracking-wider text-sm text-center"
        >
          Buat pesanan baru
        </Link>
        {waLink && (
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="px-6 py-4 rounded-full border-2 border-brand-black/10 hover:border-brand-black/40 transition-colors font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-4 h-4" />
            Hubungi toko
          </a>
        )}
      </div>
    </section>
  );
}

export function VoucherOrderPage() {
  const { publicId = '' } = useParams<{ publicId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('t') || '';
  const orderKey = publicId && token ? `/api/vouchers/orders/${encodeURIComponent(publicId)}?t=${encodeURIComponent(token)}` : null;

  const { data, error, isLoading, mutate } = useSWR<OrderView>(
    orderKey,
    (url: string) => apiGet<OrderView>(url),
    {
      refreshInterval: (latest) => {
        if (!latest) return 0;
        const status = latest.order.status;
        if (status === 'pending_payment' || status === 'awaiting_verification') return 3000;
        if (status === 'paid' && latest.voucher?.status === 'active') return 5000;
        return 0;
      },
      revalidateOnFocus: true,
    },
  );
  const { data: catalog } = useSWR<VoucherCatalog>('/api/vouchers/products', apiGet);
  const settings = catalog?.settings;

  if (!orderKey) {
    return (
      <VoucherShell>
        <div className="max-w-xl mx-auto bg-white/5 border border-white/10 rounded-3xl p-8 text-center">
          <TriangleAlert className="w-8 h-8 text-brand-orange mx-auto" />
          <h1 className="font-display font-black uppercase text-2xl mt-3">Link pesanan tidak lengkap</h1>
          <p className="text-sm text-white/60 mt-2 leading-relaxed">
            Buka pesanan lewat kode pesanan dan nomor WhatsApp yang dipakai saat membeli.
          </p>
          <Link
            to="/voucher#cek-voucher"
            className="inline-flex mt-5 bg-brand-yellow text-brand-black px-6 py-3 rounded-full font-black uppercase tracking-wider text-xs hover:bg-brand-orange transition-colors"
          >
            Cek voucher saya
          </Link>
        </div>
      </VoucherShell>
    );
  }

  return (
    <VoucherShell helpWhatsapp={settings?.helpWhatsapp}>
      <div className="mb-6 flex items-center justify-between gap-4">
        <Link
          to="/voucher"
          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-white/60 hover:text-brand-yellow transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Halaman voucher
        </Link>
        {data && <span className="font-mono text-xs font-bold text-white/45">{data.order.code}</span>}
      </div>

      {isLoading && !data && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start" aria-hidden="true">
          <div className="h-[520px] rounded-3xl bg-white/5 animate-pulse" />
          <div className="h-[420px] rounded-3xl bg-white/5 animate-pulse" />
        </div>
      )}

      {!isLoading && error && !data && (
        <div className="max-w-xl mx-auto bg-white/5 border border-white/10 rounded-3xl p-8 text-center">
          <TriangleAlert className="w-8 h-8 text-brand-orange mx-auto" />
          <h1 className="font-display font-black uppercase text-2xl mt-3">Pesanan tidak bisa dibuka</h1>
          <p className="text-sm text-white/60 mt-2 leading-relaxed">{errorMessage(error)}</p>
          <Link
            to="/voucher#cek-voucher"
            className="inline-flex mt-5 bg-brand-yellow text-brand-black px-6 py-3 rounded-full font-black uppercase tracking-wider text-xs hover:bg-brand-orange transition-colors"
          >
            Cek lewat kode pesanan
          </Link>
        </div>
      )}

      {data && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
          <div className="min-w-0">
            {data.order.status === 'pending_payment' && (
              <PaymentPanel
                view={data}
                token={token}
                settings={settings}
                onUpdated={(next) => {
                  void mutate(next, { revalidate: false });
                }}
              />
            )}
            {data.order.status === 'awaiting_verification' && (
              <WaitingPanel view={data} settings={settings} onRefresh={() => mutate()} />
            )}
            {data.order.status === 'paid' && <PaidPanel view={data} settings={settings} />}
            {(data.order.status === 'rejected' || data.order.status === 'cancelled' || data.order.status === 'expired') && (
              <FinalPanel view={data} settings={settings} />
            )}
          </div>
          <OrderSummary view={data} />
        </div>
      )}
    </VoucherShell>
  );
}
