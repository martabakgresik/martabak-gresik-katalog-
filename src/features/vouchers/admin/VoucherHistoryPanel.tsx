import React, { useMemo, useState } from 'react';
import useSWR from 'swr';
import { AlertCircle, History, Search } from 'lucide-react';
import { errorMessage } from '../api';
import { formatDateTime, formatPhoneDisplay, formatRupiah, voucherStatusLabel } from '../format';
import type { AdminVoucher } from '../types';
import { adminFetcher, adminKey, VOUCHERS_PATH } from './adminApi';

interface VoucherHistoryPanelProps {
  token: string;
}

const STATUS_FILTERS = [
  { value: 'all', label: 'Semua' },
  { value: 'active', label: 'Aktif' },
  { value: 'redeemed', label: 'Sudah dipakai' },
  { value: 'expired', label: 'Kedaluwarsa' },
  { value: 'void', label: 'Dibatalkan' },
];

const BADGE: Record<string, string> = {
  active: 'bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30',
  redeemed: 'bg-brand-orange/15 text-brand-orange border-brand-orange/40',
  expired: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30',
  void: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30',
};

export function VoucherHistoryPanel({ token }: VoucherHistoryPanelProps) {
  const { data, error, isLoading } = useSWR<{ vouchers: AdminVoucher[] }>(
    adminKey(VOUCHERS_PATH, token),
    adminFetcher<{ vouchers: AdminVoucher[] }>,
    { refreshInterval: 15000 },
  );
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');

  const vouchers = data?.vouchers ?? [];
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return vouchers.filter((voucher) => {
      if (statusFilter !== 'all' && voucher.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        voucher.code.toLowerCase().includes(needle) ||
        voucher.buyerName.toLowerCase().includes(needle) ||
        voucher.buyerPhone.includes(needle.replace(/\D/g, '')) ||
        voucher.productName.toLowerCase().includes(needle)
      );
    });
  }, [vouchers, statusFilter, query]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-black uppercase flex items-center gap-3">
          <span className="w-2 h-8 bg-brand-orange rounded-full" />
          Riwayat Voucher
        </h2>
        <p className="opacity-60 font-medium mt-2 max-w-2xl">
          Semua voucher yang pernah terbit beserta statusnya. Voucher yang sudah ditukar tercatat lengkap dengan waktu pemakaian.
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setStatusFilter(item.value)}
              className={`px-4 py-2 rounded-full text-xs font-bold transition-colors ${
                statusFilter === item.value
                  ? 'bg-brand-black text-brand-yellow dark:bg-brand-yellow dark:text-brand-black'
                  : 'bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="relative md:w-64">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-40" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari kode, nama, atau nomor"
            aria-label="Cari voucher"
            className="w-full bg-black/5 dark:bg-white/5 rounded-full pl-10 pr-4 py-2.5 text-sm font-bold outline-none focus:ring-2 ring-brand-orange placeholder:opacity-40"
          />
        </div>
      </div>

      {isLoading && !data && (
        <div className="space-y-3" aria-hidden="true">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="h-20 rounded-2xl bg-black/5 dark:bg-white/5 animate-pulse" />
          ))}
        </div>
      )}

      {error && !data && (
        <div className="rounded-2xl border-2 border-red-500/30 bg-red-500/10 p-5 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Riwayat voucher gagal dimuat</p>
            <p className="text-sm opacity-70 mt-1">{errorMessage(error)}</p>
          </div>
        </div>
      )}

      {data && filtered.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-black/10 dark:border-white/10 p-10 text-center">
          <History className="w-8 h-8 mx-auto opacity-30" />
          <p className="font-bold mt-3 opacity-60">Belum ada voucher yang cocok.</p>
        </div>
      )}

      {data && filtered.length > 0 && (
        <ul className="space-y-2.5">
          {filtered.map((voucher) => (
            <li
              key={voucher.id}
              className="rounded-2xl border border-black/5 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] px-5 py-4 flex flex-col md:flex-row md:items-center gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-black tracking-wider">{voucher.code}</span>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${BADGE[voucher.status] ?? BADGE.void}`}>
                    {voucherStatusLabel(voucher.status)}
                  </span>
                </div>
                <p className="text-sm font-bold mt-1">
                  {voucher.productName} <span className="opacity-40 mx-1">•</span>{' '}
                  <span className="text-brand-orange">{formatRupiah(voucher.valueAmount)}</span>
                </p>
                <p className="text-xs opacity-60 mt-1">
                  {voucher.buyerName} • {formatPhoneDisplay(voucher.buyerPhone)}
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs md:text-right shrink-0">
                <div>
                  <dt className="opacity-50 font-bold uppercase tracking-widest text-[10px]">Terbit</dt>
                  <dd className="font-bold">{formatDateTime(voucher.issuedAt)}</dd>
                </div>
                <div>
                  <dt className="opacity-50 font-bold uppercase tracking-widest text-[10px]">
                    {voucher.status === 'redeemed' ? 'Ditukar' : 'Berlaku sampai'}
                  </dt>
                  <dd className="font-bold">
                    {voucher.status === 'redeemed' ? formatDateTime(voucher.redeemedAt) : formatDateTime(voucher.expiresAt)}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
