import React, { useState } from 'react';
import useSWR from 'swr';
import { AlertCircle, CheckCircle2, Loader2, QrCode, Save, ShieldCheck, TriangleAlert } from 'lucide-react';
import { apiSend, errorMessage } from '../api';
import type { VoucherAdminSettings } from '../types';
import { adminFetcher, adminKey, SETTINGS_PATH } from './adminApi';

interface VoucherSettingsPanelProps {
  token: string;
  onNotify: (message: { type: 'success' | 'error'; text: string }) => void;
}

const inputClass =
  'w-full bg-black/5 dark:bg-white/5 rounded-xl px-4 py-3 font-bold text-sm outline-none focus:ring-2 ring-brand-orange placeholder:opacity-40';

function SettingsForm({
  initial,
  token,
  onNotify,
  onSaved,
}: {
  initial: VoucherAdminSettings;
  token: string;
  onNotify: VoucherSettingsPanelProps['onNotify'];
  onSaved: () => Promise<unknown> | void;
}) {
  const [merchantName, setMerchantName] = useState(initial.merchantName);
  const [helpWhatsapp, setHelpWhatsapp] = useState(initial.helpWhatsapp);
  const [expiryDays, setExpiryDays] = useState(String(initial.expiryDays));
  const [paymentWindowMinutes, setPaymentWindowMinutes] = useState(String(initial.paymentWindowMinutes));
  const [qrisStaticString, setQrisStaticString] = useState(initial.qrisStaticString);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError('');
    setSaving(true);
    try {
      await apiSend(
        SETTINGS_PATH,
        'POST',
        {
          merchantName: merchantName.trim(),
          helpWhatsapp: helpWhatsapp.trim(),
          expiryDays: Number(expiryDays),
          paymentWindowMinutes: Number(paymentWindowMinutes),
          qrisStaticString: qrisStaticString.trim(),
        },
        token,
      );
      onNotify({ type: 'success', text: 'Pengaturan voucher tersimpan. Pesanan baru langsung memakai pengaturan ini.' });
      await onSaved();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
      <form onSubmit={handleSubmit} className="rounded-2xl border border-black/5 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-5 space-y-5">
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="settings-merchant" className="block text-[10px] font-black uppercase tracking-widest opacity-60 mb-1.5">
              Nama merchant
            </label>
            <input id="settings-merchant" type="text" value={merchantName} onChange={(e) => setMerchantName(e.target.value)} maxLength={40} className={inputClass} />
            <p className="text-xs opacity-50 mt-1.5">Tampil di instruksi pembayaran dan tiket voucher.</p>
          </div>
          <div>
            <label htmlFor="settings-whatsapp" className="block text-[10px] font-black uppercase tracking-widest opacity-60 mb-1.5">
              WhatsApp bantuan (opsional)
            </label>
            <input id="settings-whatsapp" type="tel" inputMode="tel" value={helpWhatsapp} onChange={(e) => setHelpWhatsapp(e.target.value)} placeholder="081330763633" maxLength={20} className={inputClass} />
            <p className="text-xs opacity-50 mt-1.5">Nomor yang dihubungi pembeli kalau pembayaran belum terverifikasi.</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="settings-expiry" className="block text-[10px] font-black uppercase tracking-widest opacity-60 mb-1.5">
              Masa berlaku voucher (hari)
            </label>
            <input id="settings-expiry" type="number" inputMode="numeric" min={1} max={365} value={expiryDays} onChange={(e) => setExpiryDays(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="settings-window" className="block text-[10px] font-black uppercase tracking-widest opacity-60 mb-1.5">
              Batas waktu bayar (menit)
            </label>
            <input id="settings-window" type="number" inputMode="numeric" min={5} max={240} value={paymentWindowMinutes} onChange={(e) => setPaymentWindowMinutes(e.target.value)} className={inputClass} />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-3 mb-1.5">
            <label htmlFor="settings-qris" className="block text-[10px] font-black uppercase tracking-widest opacity-60">
              QRIS statis toko
            </label>
            {initial.qrisConfigured ? (
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-green-700 dark:text-green-400">
                <CheckCircle2 className="w-3.5 h-3.5" /> QRIS asli terpasang
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-brand-orange">
                <TriangleAlert className="w-3.5 h-3.5" /> Masih mode demo
              </span>
            )}
          </div>
          <textarea
            id="settings-qris"
            rows={5}
            value={qrisStaticString}
            onChange={(e) => setQrisStaticString(e.target.value)}
            placeholder="Tempel payload QRIS statis di sini, diawali 000201..."
            spellCheck={false}
            className={`${inputClass} font-mono text-xs font-medium break-all resize-y`}
          />
          <p className="text-xs opacity-50 mt-1.5 leading-relaxed">
            Salin payload QRIS statis dari aplikasi merchant. Sistem mengubahnya menjadi QRIS dinamis dengan nominal terkunci per pesanan dan menghitung ulang CRC. Kosongkan untuk memakai QRIS demo.
          </p>
        </div>

        {formError && (
          <p role="alert" className="text-sm font-bold text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {formError}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-black uppercase tracking-wider text-xs bg-brand-orange text-white hover:bg-brand-orange/90 disabled:opacity-60 shadow-lg shadow-brand-orange/20 transition-colors"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>

      <aside className="space-y-4">
        <div className="rounded-2xl border border-black/5 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-5">
          <p className="font-black uppercase text-sm flex items-center gap-2">
            <QrCode className="w-4 h-4 text-brand-orange" /> Cara memasang QRIS asli
          </p>
          <ol className="mt-3 space-y-2.5 text-xs opacity-70 leading-relaxed list-decimal pl-4">
            <li>Buka aplikasi merchant QRIS kamu (GoPay Merchant, DANA Bisnis, m-banking, dsb).</li>
            <li>Pilih menu QRIS, lalu unduh atau salin payload QRIS statis — teks panjang yang diawali <span className="font-mono font-bold">000201</span>.</li>
            <li>Tempel di kolom QRIS statis lalu simpan. Pengaturan berlaku untuk pesanan baru.</li>
          </ol>
          <p className="mt-3 text-xs opacity-60 leading-relaxed">
            Tanpa QRIS asli, pembeli melihat QRIS demo yang tidak bisa dibayar dengan e-wallet sungguhan. Verifikasi pembayaran tetap dilakukan manual oleh toko di tab Pesanan.
          </p>
        </div>

        <div className="rounded-2xl border border-brand-yellow/40 bg-brand-yellow/10 p-5">
          <p className="font-black uppercase text-sm flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> Keamanan toko
          </p>
          <ul className="mt-2.5 space-y-2 text-xs opacity-75 leading-relaxed list-disc pl-4">
            <li>QR voucher hanya bisa ditukar sekali; pemindaian kedua ditolak otomatis.</li>
            <li>Verifikasi pembayaran dan penukaran voucher butuh login admin.</li>
            <li>Ganti <span className="font-mono font-bold">ADMIN_PASSWORD</span> di dashboard hosting secara berkala, jangan pakai kata sandi bawaan.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}

export function VoucherSettingsPanel({ token, onNotify }: VoucherSettingsPanelProps) {
  const { data, error, isLoading, mutate } = useSWR<{ settings: VoucherAdminSettings }>(
    adminKey(SETTINGS_PATH, token),
    adminFetcher<{ settings: VoucherAdminSettings }>,
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-black uppercase flex items-center gap-3">
          <span className="w-2 h-8 bg-brand-orange rounded-full" />
          Pengaturan Voucher
        </h2>
        <p className="opacity-60 font-medium mt-2 max-w-2xl">
          Hubungkan QRIS merchant milikmu dan atur masa berlaku voucher serta batas waktu pembayaran.
        </p>
      </div>

      {isLoading && !data && (
        <div className="h-80 rounded-2xl bg-black/5 dark:bg-white/5 animate-pulse" aria-hidden="true" />
      )}

      {error && !data && (
        <div className="rounded-2xl border-2 border-red-500/30 bg-red-500/10 p-5 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Pengaturan gagal dimuat</p>
            <p className="text-sm opacity-70 mt-1">{errorMessage(error)}</p>
          </div>
        </div>
      )}

      {data && (
        <SettingsForm
          key={data.settings.updatedAt || 'initial'}
          initial={data.settings}
          token={token}
          onNotify={onNotify}
          onSaved={() => mutate()}
        />
      )}
    </div>
  );
}
