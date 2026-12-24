import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2, X } from 'lucide-react';
import type { OrderView, VoucherProduct } from './types';
import { apiSend, errorMessage } from './api';
import { formatRupiah } from './format';

interface CheckoutDialogProps {
  product: VoucherProduct;
  paymentWindowMinutes: number;
  onClose: () => void;
}

export function CheckoutDialog({ product, paymentWindowMinutes, onClose }: CheckoutDialogProps) {
  const navigate = useNavigate();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = Math.max(0, product.valueAmount - product.price);

  useEffect(() => {
    nameInputRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (buyerName.trim().length < 2) {
      setError('Nama pembeli minimal 2 karakter.');
      return;
    }
    const digits = buyerPhone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) {
      setError('Nomor WhatsApp tidak valid. Contoh: 081234567890.');
      return;
    }
    setBusy(true);
    try {
      const data = await apiSend<OrderView>('/api/vouchers/orders', 'POST', {
        productId: product.id,
        buyerName: buyerName.trim(),
        buyerPhone: buyerPhone.trim(),
      });
      onClose();
      navigate(`/voucher/pesanan/${data.order.publicId}?t=${encodeURIComponent(data.viewToken || '')}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
      <button
        type="button"
        aria-label="Tutup checkout"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm cursor-default"
        tabIndex={-1}
      />
      <div className="relative w-full sm:max-w-md bg-white text-brand-black rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="bg-brand-yellow rounded-t-3xl px-6 py-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-black/60">Checkout Voucher</p>
            <h2 id="checkout-title" className="font-display font-black uppercase text-2xl leading-[0.95] mt-1 text-balance">
              {product.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 rounded-full bg-brand-black/10 hover:bg-brand-black/20 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-6 space-y-5">
          <dl className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-brand-black/60">Harga jual</dt>
              <dd className="font-bold">{formatRupiah(product.price)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-brand-black/60">Nilai voucher</dt>
              <dd className="font-bold">{formatRupiah(product.valueAmount)}</dd>
            </div>
            {saving > 0 && (
              <div className="flex items-center justify-between text-brand-orange">
                <dt className="font-bold">Kamu hemat</dt>
                <dd className="font-black">{formatRupiah(saving)}</dd>
              </div>
            )}
            <div className="flex items-center justify-between border-t-2 border-dashed border-brand-black/15 pt-3">
              <dt className="font-display font-black uppercase tracking-wide">Total bayar</dt>
              <dd className="font-display font-black text-2xl">{formatRupiah(product.price)}</dd>
            </div>
          </dl>

          <div className="space-y-3">
            <div>
              <label htmlFor="checkout-name" className="block text-[10px] font-black uppercase tracking-[0.2em] text-brand-black/50 mb-1.5">
                Nama pembeli
              </label>
              <input
                ref={nameInputRef}
                id="checkout-name"
                type="text"
                autoComplete="name"
                value={buyerName}
                onChange={(event) => setBuyerName(event.target.value)}
                placeholder="Contoh: Budi Santoso"
                maxLength={60}
                className="w-full bg-brand-black/5 border-2 border-transparent focus:border-brand-black rounded-xl px-4 py-3 font-bold outline-none transition-colors placeholder:text-brand-black/35 placeholder:font-medium"
              />
            </div>
            <div>
              <label htmlFor="checkout-phone" className="block text-[10px] font-black uppercase tracking-[0.2em] text-brand-black/50 mb-1.5">
                Nomor WhatsApp
              </label>
              <input
                id="checkout-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={buyerPhone}
                onChange={(event) => setBuyerPhone(event.target.value)}
                placeholder="0812xxxxxxx"
                maxLength={20}
                className="w-full bg-brand-black/5 border-2 border-transparent focus:border-brand-black rounded-xl px-4 py-3 font-bold outline-none transition-colors placeholder:text-brand-black/35 placeholder:font-medium"
              />
              <p className="text-xs text-brand-black/50 mt-1.5 leading-relaxed">
                Dipakai untuk verifikasi pembayaran dan membuka kembali voucher.
              </p>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-brand-black text-white hover:bg-brand-orange disabled:opacity-60 disabled:hover:bg-brand-black transition-colors rounded-xl py-4 font-black uppercase tracking-wider flex items-center justify-center gap-2"
          >
            {busy ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" /> Memproses...
              </>
            ) : (
              <>
                Lanjut Bayar QRIS <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
          <p className="text-[11px] text-brand-black/50 text-center leading-relaxed">
            Batas waktu pembayaran {paymentWindowMinutes} menit. Voucher aktif setelah toko memverifikasi pembayaran QRIS.
          </p>
        </form>
      </div>
    </div>
  );
}
