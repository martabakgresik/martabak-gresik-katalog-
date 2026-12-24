import React, { useRef } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { CalendarDays, Download, QrCode } from 'lucide-react';
import type { BuyerVoucher } from './types';
import { formatDate, formatDateTime, formatRupiah } from './format';

/** Garis sobekan tiket dengan dua lubang setengah lingkaran di tepinya. */
export function TicketDivider({ notchClassName = 'bg-brand-black' }: { notchClassName?: string }) {
  return (
    <div className="relative h-0 border-t-2 border-dashed border-brand-black/15" aria-hidden="true">
      <span className={`absolute -left-3 -top-3 h-6 w-6 rounded-full ${notchClassName}`} />
      <span className={`absolute -right-3 -top-3 h-6 w-6 rounded-full ${notchClassName}`} />
    </div>
  );
}

interface ProductTicketProps {
  name: string;
  description: string;
  price: number;
  valueAmount: number;
  image: string;
  expiryDays: number;
  onBuy: () => void;
}

export function ProductTicket({ name, description, price, valueAmount, image, expiryDays, onBuy }: ProductTicketProps) {
  const saving = valueAmount - price;
  return (
    <article className="relative bg-white text-brand-black rounded-3xl flex flex-col shadow-xl shadow-black/30">
      <div className="relative rounded-t-3xl overflow-hidden aspect-[16/10] bg-brand-black/5">
        {image ? (
          <img src={image} alt={name} loading="lazy" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-brand-yellow text-brand-black font-display font-black text-2xl uppercase px-6 text-center">
            {name}
          </div>
        )}
        {saving > 0 && (
          <span className="absolute top-3 left-3 bg-brand-yellow text-brand-black text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full">
            Hemat {formatRupiah(saving)}
          </span>
        )}
      </div>

      <div className="px-5 pt-5 pb-4 flex-1 flex flex-col">
        <h3 className="font-display font-black uppercase text-xl leading-[1.05] tracking-tight text-balance">{name}</h3>
        <p className="text-sm text-brand-black/65 mt-2 leading-relaxed flex-1">{description}</p>
        <div className="mt-5 flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-black/45">Harga</p>
            <p className="font-display font-black text-2xl leading-none">{formatRupiah(price)}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-black/45">Nilai voucher</p>
            <p className="font-display font-black text-2xl leading-none text-brand-orange">{formatRupiah(valueAmount)}</p>
          </div>
        </div>
      </div>

      <TicketDivider />

      <div className="px-5 py-4 flex items-center justify-between gap-3">
        <span className="text-[11px] font-bold text-brand-black/50 leading-snug">
          Berlaku {expiryDays} hari<br />setelah voucher terbit
        </span>
        <button
          type="button"
          onClick={onBuy}
          className="bg-brand-black text-white hover:bg-brand-orange transition-colors px-5 py-3 rounded-full font-black uppercase tracking-wider text-xs flex items-center gap-2"
        >
          Beli Voucher
        </button>
      </div>
    </article>
  );
}

interface VoucherTicketProps {
  voucher: BuyerVoucher;
  merchantName: string;
}

const STAMP_COPY: Record<string, { title: string; note: string }> = {
  redeemed: { title: 'Sudah Dipakai', note: 'Voucher ini sudah ditukarkan di toko.' },
  expired: { title: 'Kedaluwarsa', note: 'Masa berlaku voucher sudah habis.' },
  void: { title: 'Dibatalkan', note: 'Voucher ini dibatalkan oleh toko.' },
};

export function VoucherTicket({ voucher, merchantName }: VoucherTicketProps) {
  const exportQrRef = useRef<HTMLCanvasElement>(null);
  const isActive = voucher.status === 'active';
  const stamp = STAMP_COPY[voucher.status];

  const handleDownload = () => {
    const qrCanvas = exportQrRef.current;
    if (!qrCanvas) return;
    const width = 760;
    const height = 920;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#1A1A1A';
    ctx.fillRect(0, 0, width, 150);
    ctx.fillStyle = '#FFD700';
    ctx.font = '900 46px Outfit, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('VOUCHER HADIAH', 56, 78);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 26px Inter, Arial, sans-serif';
    ctx.fillText(merchantName.toUpperCase(), 56, 118);
    ctx.drawImage(qrCanvas, 130, 210, 500, 500);
    ctx.fillStyle = '#1A1A1A';
    ctx.textAlign = 'center';
    ctx.font = '900 44px Outfit, Arial, sans-serif';
    ctx.fillText(voucher.code, width / 2, 770);
    ctx.font = '600 24px Inter, Arial, sans-serif';
    ctx.fillStyle = '#555555';
    ctx.fillText(voucher.productName, width / 2, 812);
    ctx.fillText(`Berlaku sampai ${formatDate(voucher.expiresAt)}`, width / 2, 852);
    ctx.fillText('Tunjukkan QR ini ke kasir.', width / 2, 892);

    const link = document.createElement('a');
    link.download = `voucher-${voucher.code}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <article className="relative bg-white text-brand-black rounded-3xl shadow-2xl shadow-black/40">
      <div className="bg-brand-yellow rounded-t-3xl px-6 py-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-brand-black/60">Voucher Hadiah</p>
          <h2 className="font-display font-black uppercase text-2xl md:text-3xl leading-[0.95] tracking-tight mt-1 text-balance">
            {voucher.productName}
          </h2>
        </div>
        <p className="font-display font-black text-3xl md:text-4xl leading-none whitespace-nowrap">
          {formatRupiah(voucher.valueAmount)}
        </p>
      </div>

      <div className="px-6 py-6 grid sm:grid-cols-[1fr_auto] gap-6 items-center">
        <dl className="space-y-4 text-sm">
          <div>
            <dt className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-black/45">Atas nama</dt>
            <dd className="font-bold text-base mt-0.5">{voucher.buyerName}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-black/45">Kode voucher</dt>
            <dd className="font-mono font-bold text-lg tracking-wider mt-0.5">{voucher.code}</dd>
          </div>
          <div className="flex items-start gap-2">
            <CalendarDays className="w-4 h-4 text-brand-orange mt-0.5 shrink-0" />
            <div>
              <dt className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-black/45">Berlaku sampai</dt>
              <dd className="font-bold text-base mt-0.5">{formatDate(voucher.expiresAt)}</dd>
            </div>
          </div>
        </dl>

        <div className="justify-self-center flex flex-col items-center">
          {isActive && voucher.redeemToken ? (
            <>
              <div className="border-4 border-brand-black rounded-2xl p-3 bg-white">
                <div className="w-52 h-52 md:w-56 md:h-56">
                  <QRCodeSVG
                    value={voucher.redeemToken}
                    size={448}
                    level="M"
                    marginSize={0}
                    style={{ width: '100%', height: '100%', display: 'block' }}
                    title={`QR voucher ${voucher.code}`}
                  />
                </div>
              </div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-brand-black/60 mt-3 flex items-center gap-1.5 text-center">
                <QrCode className="w-3.5 h-3.5" />
                Tunjukkan QR ini ke kasir
              </p>
              <div className="hidden" aria-hidden="true">
                <QRCodeCanvas ref={exportQrRef} value={voucher.redeemToken} size={1000} level="M" marginSize={2} />
              </div>
            </>
          ) : (
            <div className="border-4 border-dashed border-brand-black/20 rounded-2xl w-[226px] h-[226px] flex items-center justify-center text-center px-6 text-xs font-bold text-brand-black/40 uppercase tracking-widest">
              QR tidak tersedia
            </div>
          )}
        </div>
      </div>

      <TicketDivider />

      <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-brand-black/60 leading-relaxed max-w-md">
          Tukarkan di {merchantName}. Voucher hanya bisa dipakai sekali dan tidak bisa diuangkan.
        </p>
        {isActive && voucher.redeemToken && (
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-2 bg-brand-black text-white hover:bg-brand-orange transition-colors px-4 py-2.5 rounded-full font-bold text-xs uppercase tracking-wider shrink-0"
          >
            <Download className="w-4 h-4" />
            Unduh QR
          </button>
        )}
      </div>

      {!isActive && stamp && (
        <div className="absolute inset-0 rounded-3xl bg-white/80 backdrop-blur-[1px] flex items-center justify-center p-6" role="status">
          <div className="text-center -rotate-6">
            <p className="inline-block border-[6px] border-brand-orange text-brand-orange font-display font-black uppercase text-3xl md:text-5xl tracking-tight px-5 py-2 rounded-xl">
              {stamp.title}
            </p>
            <p className="mt-4 text-sm font-bold text-brand-black/70 max-w-xs mx-auto text-balance">{stamp.note}</p>
            {voucher.redeemedAt && (
              <p className="mt-1 text-xs font-bold text-brand-black/50">Ditukar {formatDateTime(voucher.redeemedAt)}</p>
            )}
            <p className="mt-3 font-mono text-xs font-bold text-brand-black/50">{voucher.code}</p>
          </div>
        </div>
      )}
    </article>
  );
}
