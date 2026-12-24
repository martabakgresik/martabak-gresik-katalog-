import React, { useMemo, useState } from 'react';
import useSWR from 'swr';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  Wallet,
  XCircle,
} from 'lucide-react';
import { apiSend, errorMessage } from '../api';
import { buildWhatsappLink, formatDateTime, formatPhoneDisplay, formatRupiah, orderStatusLabel } from '../format';
import type { AdminOrder, AdminOrdersResponse } from '../types';
import { adminFetcher, adminKey, ORDERS_PATH } from './adminApi';

interface VoucherOrdersPanelProps {
  token: string;
  onNotify: (message: { type: 'success' | 'error'; text: string }) => void;
}

const FILTERS: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'awaiting_verification', label: 'Perlu dicek' },
  { value: 'pending_payment', label: 'Belum bayar' },
  { value: 'paid', label: 'Lunas' },
  { value: 'rejected', label: 'Ditolak' },
  { value: 'cancelled', label: 'Dibatalkan' },
  { value: 'expired', label: 'Kedaluwarsa' },
];

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'pending_payment':
      return 'bg-brand-yellow/25 text-brand-black dark:text-brand-yellow border-brand-yellow/60';
    case 'awaiting_verification':
      return 'bg-brand-orange/15 text-brand-orange border-brand-orange/40';
    case 'paid':
      return 'bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30';
    default:
      return 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30';
  }
}

export function VoucherOrdersPanel({ token, onNotify }: VoucherOrdersPanelProps) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<AdminOrdersResponse>(
    adminKey(ORDERS_PATH, token),
    adminFetcher<AdminOrdersResponse>,
    { refreshInterval: 8000 },
  );
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const orders = data?.orders ?? [];
  const counts = data?.counts ?? {};
  const filtered = useMemo(
    () => (filter === 'all' ? orders : orders.filter((order) => order.status === filter)),
    [orders, filter],
  );

  const handleVerify = async (order: AdminOrder) => {
    if (busyId) return;
    setBusyId(order.id);
    try {
      const response = await apiSend<{ success: boolean; voucher: { code: string } }>(
        `/api/vouchers/admin/orders/${order.id}/verify`,
        'POST',
        {},
        token,
      );
      onNotify({ type: 'success', text: `Pembayaran ${order.code} terverifikasi. Voucher ${response.voucher?.code ?? ''} sudah terbit untuk ${order.buyerName}.` });
      await mutate();
    } catch (err) {
      onNotify({ type: 'error', text: errorMessage(err) });
      await mutate();
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (order: AdminOrder) => {
    if (busyId) return;
    setBusyId(order.id);
    try {
      await apiSend(`/api/vouchers/admin/orders/${order.id}/reject`, 'POST', { reason: rejectReason.trim() || undefined }, token);
      onNotify({ type: 'success', text: `Pesanan ${order.code} ditolak. Pembeli bisa menghubungi toko lewat halaman pesanannya.` });
      setRejectingId(null);
      setRejectReason('');
      await mutate();
    } catch (err) {
      onNotify({ type: 'error', text: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black uppercase flex items-center gap-3">
            <span className="w-2 h-8 bg-brand-orange rounded-full" />
            Pembayaran Voucher
          </h2>
          <p className="opacity-60 font-medium mt-2 max-w-2xl">
            Cocokkan nominal dengan mutasi QRIS di aplikasi merchant, lalu terima atau tolak pembayaran. Voucher terbit otomatis begitu pembayaran diterima.
          </p>
        </div>
        <button
          type="button"
          onClick={() => mutate()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 font-bold text-xs uppercase tracking-wider transition-colors shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${isValidating ? 'animate-spin' : ''}`} />
          Muat ulang
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => {
          const count = item.value === 'all'
            ? orders.length
            : counts[item.value] ?? 0;
          const active = filter === item.value;
          const highlight = item.value === 'awaiting_verification' && (counts.awaiting_verification ?? 0) > 0 && !active;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setFilter(item.value)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-colors ${
                active
                  ? 'bg-brand-black text-brand-yellow dark:bg-brand-yellow dark:text-brand-black'
                  : 'bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10'
              } ${highlight ? 'ring-2 ring-brand-orange/60' : ''}`}
            >
              {item.label}
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${active ? 'bg-white/15 dark:bg-black/10' : 'bg-black/10 dark:bg-white/10'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {isLoading && !data && (
        <div className="space-y-3" aria-hidden="true">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-32 rounded-2xl bg-black/5 dark:bg-white/5 animate-pulse" />
          ))}
        </div>
      )}

      {error && !data && (
        <div className="rounded-2xl border-2 border-red-500/30 bg-red-500/10 p-5 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Daftar pesanan gagal dimuat</p>
            <p className="text-sm opacity-70 mt-1">{errorMessage(error)}</p>
          </div>
        </div>
      )}

      {data && filtered.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-black/10 dark:border-white/10 p-10 text-center">
          <Wallet className="w-8 h-8 mx-auto opacity-30" />
          <p className="font-bold mt-3 opacity-60">
            {filter === 'awaiting_verification' ? 'Tidak ada pembayaran yang menunggu verifikasi.' : 'Belum ada pesanan di kategori ini.'}
          </p>
        </div>
      )}

      {data && filtered.length > 0 && (
        <ul className="space-y-3">
          {filtered.map((order) => {
            const waLink = buildWhatsappLink(
              order.buyerPhone,
              `Halo ${order.buyerName}, ini soal pesanan voucher ${order.code} (${order.productName}, ${formatRupiah(order.amount)}) di Martabak Gresik.`,
            );
            const busy = busyId === order.id;
            const canDecide = order.status === 'awaiting_verification' || order.status === 'pending_payment';
            return (
              <li key={order.id} className="rounded-2xl border border-black/5 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-5">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-lg leading-none">{order.buyerName}</span>
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${statusBadgeClass(order.status)}`}>
                        {order.status === 'awaiting_verification' && <Clock className="w-3 h-3" />}
                        {order.status === 'paid' && <CheckCircle2 className="w-3 h-3" />}
                        {orderStatusLabel(order.status)}
                      </span>
                      {order.paymentMode === 'demo' && (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-brand-yellow/60 bg-brand-yellow/20 text-brand-black dark:text-brand-yellow">
                          QRIS demo
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold mt-1.5">{order.productName}</p>
                    <p className="text-xs opacity-60 mt-1 font-mono tracking-wider">{order.code}</p>

                    <dl className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-xs">
                      <div>
                        <dt className="opacity-50 font-bold uppercase tracking-widest text-[10px]">Dibuat</dt>
                        <dd className="font-bold mt-0.5">{formatDateTime(order.createdAt)}</dd>
                      </div>
                      <div>
                        <dt className="opacity-50 font-bold uppercase tracking-widest text-[10px]">Konfirmasi bayar</dt>
                        <dd className="font-bold mt-0.5">{order.paidClaimedAt ? formatDateTime(order.paidClaimedAt) : '-'}</dd>
                      </div>
                      <div>
                        <dt className="opacity-50 font-bold uppercase tracking-widest text-[10px]">WhatsApp</dt>
                        <dd className="font-bold mt-0.5">{formatPhoneDisplay(order.buyerPhone)}</dd>
                      </div>
                      <div>
                        <dt className="opacity-50 font-bold uppercase tracking-widest text-[10px]">Voucher</dt>
                        <dd className="font-bold mt-0.5 font-mono">{order.voucher?.code || order.voucher?.status || '-'}</dd>
                      </div>
                    </dl>

                    {order.voucher?.status === 'redeemed' && order.voucher.redeemedAt && (
                      <p className="text-xs font-bold text-green-700 dark:text-green-400 mt-2">
                        Sudah ditukar di toko pada {formatDateTime(order.voucher.redeemedAt)}.
                      </p>
                    )}
                    {order.status === 'rejected' && order.rejectReason && (
                      <p className="text-xs font-bold text-red-600 dark:text-red-400 mt-2">Alasan ditolak: {order.rejectReason}</p>
                    )}
                  </div>

                  <div className="flex md:flex-col items-end gap-2 shrink-0">
                    <p className="font-black text-xl whitespace-nowrap">{formatRupiah(order.amount)}</p>
                    {waLink && (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-bold opacity-60 hover:opacity-100 hover:text-brand-orange transition-all"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Chat pembeli
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                {canDecide && rejectingId !== order.id && (
                  <div className="mt-4 pt-4 border-t border-black/5 dark:border-white/10 flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={() => handleVerify(order)}
                      disabled={busy}
                      className="flex-1 inline-flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white px-5 py-3 rounded-xl font-black uppercase tracking-wider text-xs disabled:opacity-60 transition-colors"
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      Terima Pembayaran &amp; Terbitkan Voucher
                    </button>
                    <button
                      type="button"
                      onClick={() => { setRejectingId(order.id); setRejectReason(''); }}
                      disabled={busy}
                      className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-black uppercase tracking-wider text-xs border-2 border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-60 transition-colors"
                    >
                      <XCircle className="w-4 h-4" /> Tolak
                    </button>
                  </div>
                )}

                {rejectingId === order.id && (
                  <div className="mt-4 pt-4 border-t border-black/5 dark:border-white/10 space-y-2">
                    <label htmlFor={`reject-reason-${order.id}`} className="block text-[10px] font-black uppercase tracking-widest opacity-60">
                      Alasan penolakan (opsional, tampil ke pembeli)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id={`reject-reason-${order.id}`}
                        type="text"
                        value={rejectReason}
                        onChange={(event) => setRejectReason(event.target.value)}
                        placeholder="Pembayaran tidak ditemukan di mutasi QRIS."
                        maxLength={200}
                        className="flex-1 min-w-0 bg-black/5 dark:bg-white/5 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 ring-red-400"
                      />
                      <button
                        type="button"
                        onClick={() => handleReject(order)}
                        disabled={busy}
                        className="px-5 py-3 rounded-xl font-black uppercase tracking-wider text-xs bg-red-600 text-white hover:bg-red-700 disabled:opacity-60 transition-colors shrink-0"
                      >
                        {busy ? 'Menolak...' : 'Tolak Pembayaran'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setRejectingId(null); setRejectReason(''); }}
                        disabled={busy}
                        className="px-5 py-3 rounded-xl font-bold text-xs bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 transition-colors shrink-0"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
