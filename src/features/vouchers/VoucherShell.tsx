import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MessageCircle } from 'lucide-react';
import { STORE_ADDRESS, STORE_PHONE } from '../../data/storeRules';
import { buildWhatsappLink } from './format';

interface VoucherShellProps {
  children: React.ReactNode;
  helpWhatsapp?: string;
}

export function VoucherShell({ children, helpWhatsapp }: VoucherShellProps) {
  const waNumber = helpWhatsapp || STORE_PHONE;
  const waLink = buildWhatsappLink(waNumber, 'Halo Martabak Gresik, saya butuh bantuan soal voucher.');

  return (
    <div className="min-h-screen bg-brand-black text-white font-sans flex flex-col">
      <header className="border-b border-white/10">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img src="/logo.webp" alt="Logo Martabak Gresik" className="w-9 h-9 sm:w-10 sm:h-10 object-contain shrink-0" />
            <span className="font-display font-black uppercase tracking-tight leading-none min-w-0">
              <span className="text-brand-yellow text-sm sm:text-base whitespace-nowrap">Martabak Gresik</span>
              <span className="hidden sm:block text-[10px] font-bold tracking-[0.25em] text-white/50 mt-1">Voucher Hadiah</span>
            </span>
          </Link>
          <nav className="flex items-center gap-1 sm:gap-2 text-xs font-bold uppercase tracking-wider shrink-0">
            <Link to="/" className="px-2.5 sm:px-3 py-2 rounded-full text-white/70 hover:text-brand-yellow hover:bg-white/5 transition-colors flex items-center gap-1.5">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Menu</span>
            </Link>
            <Link to="/voucher#cek-voucher" className="hidden sm:inline-flex px-3 py-2 rounded-full text-white/70 hover:text-brand-yellow hover:bg-white/5 transition-colors">
              Cek Voucher
            </Link>
            <Link
              to="/admin"
              title="Panel admin toko"
              className="px-3 py-2 rounded-full bg-brand-yellow text-brand-black hover:bg-brand-orange transition-colors"
            >
              Admin
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-5 py-10 md:py-14">{children}</main>

      <footer className="border-t border-white/10 mt-10">
        <div className="max-w-6xl mx-auto px-5 py-8 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs text-white/50">
          <div className="space-y-1">
            <p className="font-bold text-white/80 uppercase tracking-widest text-[10px]">Martabak Gresik</p>
            <p>{STORE_ADDRESS}</p>
            <p>{STORE_PHONE}</p>
          </div>
          <div className="flex flex-col md:items-end gap-2">
            {waLink && (
              <a
                href={waLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 font-bold text-brand-yellow hover:text-brand-orange transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Butuh bantuan? Chat toko
              </a>
            )}
            <p>Voucher tidak bisa diuangkan dan hanya berlaku di toko.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
