import React, { useState } from 'react';
import { motion } from 'motion/react';
import useSWR from 'swr';
import { AlertCircle, History, Loader2, ScanLine, Settings2, Ticket, Wallet } from 'lucide-react';
import { VoucherScanPanel } from './VoucherScanPanel';
import { VoucherOrdersPanel } from './VoucherOrdersPanel';
import { VoucherProductsPanel } from './VoucherProductsPanel';
import { VoucherHistoryPanel } from './VoucherHistoryPanel';
import { VoucherSettingsPanel } from './VoucherSettingsPanel';
import { useAdminToken } from './useAdminToken';
import { adminFetcher, adminKey, ORDERS_PATH } from './adminApi';
import type { AdminOrdersResponse } from '../types';

type VoucherTab = 'orders' | 'scan' | 'products' | 'history' | 'settings';

interface VoucherAdminProps {
  password: string;
  onNotify: (message: { type: 'success' | 'error'; text: string }) => void;
}

const TABS: Array<{ id: VoucherTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'orders', label: 'Pesanan', icon: Wallet },
  { id: 'scan', label: 'Scan & Tukar', icon: ScanLine },
  { id: 'products', label: 'Produk', icon: Ticket },
  { id: 'history', label: 'Riwayat', icon: History },
  { id: 'settings', label: 'Pengaturan', icon: Settings2 },
];

export function VoucherAdmin({ password, onNotify }: VoucherAdminProps) {
  const { token, error } = useAdminToken(password);
  const [tab, setTab] = useState<VoucherTab>('orders');
  const { data: ordersData } = useSWR<AdminOrdersResponse>(
    token ? adminKey(ORDERS_PATH, token) : null,
    adminFetcher<AdminOrdersResponse>,
    { refreshInterval: 15000 },
  );
  const pendingCount = ordersData?.counts?.awaiting_verification ?? 0;

  if (error) {
    return (
      <div className="rounded-2xl border-2 border-red-500/30 bg-red-500/10 p-6 flex items-start gap-3">
        <AlertCircle className="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
        <div>
          <p className="font-black uppercase">Panel voucher belum bisa dibuka</p>
          <p className="text-sm font-medium opacity-80 mt-1">{error}</p>
          <p className="text-xs opacity-60 mt-2">Coba logout lalu login ulang ke dashboard admin.</p>
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-center">
        <Loader2 className="w-7 h-7 animate-spin text-brand-orange" />
        <p className="text-sm font-bold opacity-60">Menyiapkan panel voucher...</p>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <div className="flex flex-wrap gap-2 p-2 bg-black/5 dark:bg-white/5 rounded-2xl mb-8" role="tablist" aria-label="Menu voucher">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`flex-1 min-w-[130px] px-4 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all relative ${
                active
                  ? 'bg-white dark:bg-brand-black shadow-md text-brand-orange'
                  : 'opacity-60 hover:bg-white/50 dark:hover:bg-white/5 hover:opacity-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
              {item.id === 'orders' && pendingCount > 0 && (
                <span className="ml-1 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-brand-orange text-white text-[10px] font-black">
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {tab === 'orders' && <VoucherOrdersPanel token={token} onNotify={onNotify} />}
      {tab === 'scan' && <VoucherScanPanel token={token} onNotify={onNotify} />}
      {tab === 'products' && <VoucherProductsPanel token={token} onNotify={onNotify} />}
      {tab === 'history' && <VoucherHistoryPanel token={token} />}
      {tab === 'settings' && <VoucherSettingsPanel token={token} onNotify={onNotify} />}
    </motion.div>
  );
}
