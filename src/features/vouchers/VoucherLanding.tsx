import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import useSWR from 'swr';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowDown, ArrowRight, Loader2, QrCode, Search, Ticket, TriangleAlert } from 'lucide-react';
import { VoucherShell } from './VoucherShell';
import { ProductTicket } from './VoucherTicket';
import { CheckoutDialog } from './CheckoutDialog';
import { apiGet, apiSend, errorMessage } from './api';
import { formatRupiah } from './format';
import type { OrderView, VoucherCatalog, VoucherProduct } from './types';

const STEPS = [
  { title: 'Pilih voucher', text: 'Pilih nominal yang pas buat hadiah atau buat sendiri.' },
  { title: 'Bayar QRIS', text: 'Scan QRIS dari e-wallet atau m-banking, nominal sudah terkunci.' },
  { title: 'Tukar di toko', text: 'Tunjukkan QR voucher ke kasir, sekali scan langsung terpakai.' },
];

function HeroTicket() {
  const voucherUrl = typeof window !== 'undefined' ? `${window.location.origin}/voucher` : '/voucher';
  return (
    <div className="relative w-full max-w-sm -rotate-2 bg-brand-yellow text-brand-black rounded-3xl shadow-2xl shadow-brand-orange/20">
      <div className="px-6 pt-6 pb-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-black/60">Voucher Hadiah</p>
          <p className="font-display font-black uppercase leading-[0.88] text-4xl mt-1.5">
            Martabak<br />Gresik
          </p>
        </div>
        <div className="bg-brand-black text-brand-yellow rounded-2xl p-3">
          <Ticket className="w-7 h-7" />
        </div>
      </div>

      <div className="relative mx-6 h-0 border-t-2 border-dashed border-brand-black/30" aria-hidden="true">
        <span className="absolute -left-9 -top-3 h-6 w-6 rounded-full bg-brand-black" />
        <span className="absolute -right-9 -top-3 h-6 w-6 rounded-full bg-brand-black" />
      </div>

      <div className="px-6 py-5 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.25em] text-brand-black/60">Contoh nilai</p>
          <p className="font-display font-black text-3xl sm:text-4xl leading-none mt-1 whitespace-nowrap">{formatRupiah(50000)}</p>
          <p className="text-xs font-bold text-brand-black/60 mt-2">Berlaku di toko, tidak bisa diuangkan.</p>
        </div>
        <div className="bg-white border-4 border-brand-black rounded-2xl p-2 shrink-0">
          <QRCodeSVG value={voucherUrl} size={80} level="M" title="QR menuju halaman voucher" />
        </div>
      </div>

      <div className="rounded-b-3xl bg-brand-black text-brand-yellow px-6 py-4 flex items-center justify-between gap-3 text-[10px] font-black uppercase tracking-[0.25em]">
        <span>Bayar QRIS</span>
        <ArrowRight className="w-4 h-4" />
        <span>Scan di toko</span>
      </div>
    </div>
  );
}

export function VoucherLanding() {
  const location = useLocation();
  const navigate = useNavigate();
  const { data, error, isLoading, mutate } = useSWR<VoucherCatalog>('/api/vouchers/products', apiGet);
  const [selected, setSelected] = useState<VoucherProduct | null>(null);

  const [lookupCode, setLookupCode] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const lookupSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (location.hash === '#cek-voucher') {
      const timer = window.setTimeout(() => {
        document.getElementById('cek-voucher')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return () => window.clearTimeout(timer);
    }
    if (location.hash === '#pilih-voucher') {
      const timer = window.setTimeout(() => {
        document.getElementById('pilih-voucher')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [location.hash]);

  const handleLookup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (lookupBusy) return;
    setLookupError('');
    if (!lookupCode.trim() || !lookupPhone.trim()) {
      setLookupError('Isi kode pesanan dan nomor WhatsApp.');
      return;
    }
    setLookupBusy(true);
    try {
      const view = await apiSend<OrderView>('/api/vouchers/orders/lookup', 'POST', {
        code: lookupCode.trim(),
        phone: lookupPhone.trim(),
      });
      navigate(`/voucher/pesanan/${view.order.publicId}?t=${encodeURIComponent(view.order.viewToken || '')}`);
    } catch (err) {
      setLookupError(errorMessage(err));
    } finally {
      setLookupBusy(false);
    }
  };

  const settings = data?.settings;
  const products = data?.products ?? [];

  return (
    <VoucherShell helpWhatsapp={settings?.helpWhatsapp}>
      <section className="grid lg:grid-cols-[1.05fr_0.95fr] gap-10 lg:gap-14 items-center">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-yellow/30 bg-brand-yellow/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.25em] text-brand-yellow">
            <Ticket className="w-3.5 h-3.5" />
            Voucher Hadiah
          </span>
          <h1 className="mt-5 font-display font-black uppercase leading-[0.88] tracking-tight text-4xl sm:text-5xl lg:text-6xl text-balance">
            Beli voucher,
            <br />
            tukar martabak <span className="text-brand-yellow">kapan aja.</span>
          </h1>
          <p className="mt-5 text-white/70 text-base md:text-lg leading-relaxed max-w-lg text-pretty">
            Kirim voucher sebagai hadiah atau simpan buat akhir pekan. Bayar pakai QRIS, dapat QR voucher, lalu tunjukkan ke kasir saat mampir ke toko.
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <a
              href="#pilih-voucher"
              className="inline-flex items-center gap-2 bg-brand-orange text-white px-6 py-3.5 rounded-full font-black uppercase tracking-wider text-sm hover:bg-brand-yellow hover:text-brand-black transition-colors shadow-lg"
            >
              Lihat pilihan voucher <ArrowDown className="w-4 h-4" />
            </a>
            <a
              href="#cek-voucher"
              className="inline-flex items-center gap-2 border-2 border-white/20 text-white px-6 py-3.5 rounded-full font-black uppercase tracking-wider text-sm hover:border-brand-yellow hover:text-brand-yellow transition-colors"
            >
              Cek voucher saya
            </a>
          </div>

          <ol className="mt-9 grid sm:grid-cols-3 gap-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="border-l-2 border-brand-orange/70 pl-3">
                <span className="text-[10px] font-black tracking-[0.2em] text-brand-orange">0{index + 1}</span>
                <p className="font-display font-black uppercase text-sm mt-0.5 leading-tight">{step.title}</p>
                <p className="text-xs text-white/55 mt-1 leading-relaxed">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex justify-center lg:justify-end">
          <HeroTicket />
        </div>
      </section>

      <section id="pilih-voucher" className="mt-16 md:mt-24 scroll-mt-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-7">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-orange">Pilih Voucher</p>
            <h2 className="font-display font-black uppercase text-3xl md:text-4xl leading-none tracking-tight mt-2 text-balance">
              Pilih nominalnya, sisanya gampang.
            </h2>
          </div>
          <p className="text-sm text-white/50 max-w-md leading-relaxed">
            Harga sudah termasuk promo. Voucher aktif setelah toko memverifikasi pembayaran QRIS{settings ? ` dan berlaku ${settings.expiryDays} hari` : ''}.
          </p>
        </div>

        {isLoading && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-hidden="true">
            {[0, 1, 2].map((key) => (
              <div key={key} className="h-[460px] rounded-3xl bg-white/5 animate-pulse" />
            ))}
          </div>
        )}

        {!isLoading && error && (
          <div className="bg-white/5 border border-white/10 rounded-3xl p-8 text-center">
            <TriangleAlert className="w-8 h-8 text-brand-orange mx-auto" />
            <p className="font-display font-black uppercase text-xl mt-3">Katalog belum bisa dimuat</p>
            <p className="text-sm text-white/60 mt-2">{errorMessage(error)}</p>
            <button
              type="button"
              onClick={() => mutate()}
              className="mt-5 bg-brand-yellow text-brand-black px-6 py-3 rounded-full font-black uppercase tracking-wider text-xs hover:bg-brand-orange transition-colors"
            >
              Coba lagi
            </button>
          </div>
        )}

        {!isLoading && !error && products.length === 0 && (
          <div className="bg-white/5 border border-white/10 rounded-3xl p-8 text-center">
            <p className="font-display font-black uppercase text-xl">Belum ada voucher yang dijual</p>
            <p className="text-sm text-white/60 mt-2">Pemilik toko belum mengaktifkan produk voucher. Cek lagi nanti, ya.</p>
          </div>
        )}

        {!isLoading && !error && products.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {products.map((product) => (
              <ProductTicket
                key={product.id}
                name={product.name}
                description={product.description}
                price={product.price}
                valueAmount={product.valueAmount}
                image={product.image}
                expiryDays={settings?.expiryDays ?? 30}
                onBuy={() => setSelected(product)}
              />
            ))}
          </div>
        )}
      </section>

      <section id="cek-voucher" ref={lookupSectionRef} className="mt-16 md:mt-24 scroll-mt-24">
        <div className="bg-white/5 border border-white/10 rounded-3xl p-6 md:p-8 grid md:grid-cols-[1fr_minmax(0,420px)] gap-7 items-center">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-orange">Voucher Saya</p>
            <h2 className="font-display font-black uppercase text-2xl md:text-3xl leading-none tracking-tight mt-2 text-balance">
              Sudah beli voucher?
            </h2>
            <p className="text-sm text-white/60 mt-3 leading-relaxed max-w-md">
              Masukkan kode pesanan dan nomor WhatsApp yang dipakai saat membeli untuk membuka lagi QR voucher atau mengecek status pembayaran.
            </p>
            <p className="text-xs text-white/40 mt-3 flex items-center gap-2">
              <QrCode className="w-4 h-4" />
              Kode pesanan ada di halaman pembayaran dan tercantum di struk WhatsApp toko.
            </p>
          </div>

          <form onSubmit={handleLookup} className="space-y-4">
            <div>
              <label htmlFor="lookup-code" className="block text-[10px] font-black uppercase tracking-[0.2em] text-white/50 mb-1.5">
                Kode pesanan
              </label>
              <input
                id="lookup-code"
                type="text"
                value={lookupCode}
                onChange={(event) => setLookupCode(event.target.value.toUpperCase())}
                placeholder="VCH-XXXXXX"
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={20}
                className="w-full bg-white/10 border-2 border-transparent focus:border-brand-yellow rounded-xl px-4 py-3 font-mono font-bold tracking-wider text-white placeholder:text-white/30 outline-none transition-colors"
              />
            </div>
            <div>
              <label htmlFor="lookup-phone" className="block text-[10px] font-black uppercase tracking-[0.2em] text-white/50 mb-1.5">
                Nomor WhatsApp
              </label>
              <input
                id="lookup-phone"
                type="tel"
                inputMode="tel"
                value={lookupPhone}
                onChange={(event) => setLookupPhone(event.target.value)}
                placeholder="0812xxxxxxx"
                autoComplete="tel"
                maxLength={20}
                className="w-full bg-white/10 border-2 border-transparent focus:border-brand-yellow rounded-xl px-4 py-3 font-bold text-white placeholder:text-white/30 outline-none transition-colors"
              />
            </div>
            {lookupError && (
              <p role="alert" className="text-sm font-bold text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3">
                {lookupError}
              </p>
            )}
            <button
              type="submit"
              disabled={lookupBusy}
              className="w-full bg-brand-yellow text-brand-black hover:bg-brand-orange disabled:opacity-60 transition-colors rounded-xl py-3.5 font-black uppercase tracking-wider flex items-center justify-center gap-2"
            >
              {lookupBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-4 h-4" />}
              {lookupBusy ? 'Mencari...' : 'Cek voucher'}
            </button>
          </form>
        </div>
        <p className="text-xs text-white/40 mt-4">
          Punya kode voucher (MG-XXXX-XXXX)? Tunjukkan kode atau QR-nya langsung ke kasir saat menukar di toko.
        </p>
      </section>

      {selected && (
        <CheckoutDialog
          product={selected}
          paymentWindowMinutes={settings?.paymentWindowMinutes ?? 30}
          onClose={() => setSelected(null)}
        />
      )}

      <div className="mt-14 flex justify-center">
        <Link to="/" className="text-xs font-bold uppercase tracking-widest text-white/50 hover:text-brand-yellow transition-colors">
          Kembali ke menu utama
        </Link>
      </div>
    </VoucherShell>
  );
}
