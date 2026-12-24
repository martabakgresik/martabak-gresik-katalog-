import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  BadgeCheck,
  Camera,
  CameraOff,
  CheckCircle2,
  Keyboard,
  Loader2,
  ScanLine,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { apiSend, errorMessage } from '../api';
import { formatDateTime, formatPhoneDisplay, formatRupiah, voucherStatusLabel } from '../format';
import type { AdminRedeemResponse, AdminValidateResponse, AdminVoucher } from '../types';

interface VoucherScanPanelProps {
  token: string;
  onNotify: (message: { type: 'success' | 'error'; text: string }) => void;
}

type ScanResult =
  | { kind: 'redeemable'; voucher: AdminVoucher }
  | { kind: 'blocked'; voucher: AdminVoucher }
  | { kind: 'success'; voucher: AdminVoucher };

const STATUS_BADGE: Record<string, string> = {
  active: 'bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30',
  redeemed: 'bg-brand-orange/15 text-brand-orange border-brand-orange/40',
  expired: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30',
  void: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30',
};

export function VoucherScanPanel({ token, onNotify }: VoucherScanPanelProps) {
  const [manualCode, setManualCode] = useState('');
  const [busy, setBusy] = useState<'validate' | 'redeem' | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const busyRef = useRef(false);
  const resultRef = useRef<ScanResult | null>(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;
  busyRef.current = busy !== null;

  const stopCamera = () => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
  };

  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const validateCode = async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    if (busyRef.current || resultRef.current) return;
    setLookupError('');
    setBusy('validate');
    try {
      const data = await apiSend<AdminValidateResponse>('/api/vouchers/admin/validate', 'POST', { code: trimmed }, tokenRef.current);
      const next: ScanResult = data.redeemable
        ? { kind: 'redeemable', voucher: data.voucher }
        : { kind: 'blocked', voucher: data.voucher };
      resultRef.current = next;
      setResult(next);
      stopCamera();
      if (data.redeemable) onNotify({ type: 'success', text: `Voucher ${data.voucher.code} valid. Tekan "Tukarkan Sekarang" untuk memakai.` });
    } catch (error) {
      setLookupError(errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    setLookupError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser ini tidak mendukung akses kamera. Gunakan input kode manual di bawah.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOn(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      const tick = () => {
        const video = videoRef.current;
        if (!streamRef.current) return;
        if (video && video.readyState >= 2 && video.videoWidth > 0) {
          if (!canvasRef.current) canvasRef.current = document.createElement('canvas');
          const canvas = canvasRef.current;
          const scale = Math.min(1, 640 / video.videoWidth);
          canvas.width = Math.floor(video.videoWidth * scale);
          canvas.height = Math.floor(video.videoHeight * scale);
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
            if (decoded?.data?.trim()) {
              // Hentikan kamera dulu supaya QR yang sama tidak diproses berulang kali.
              stopCamera();
              void validateCode(decoded.data.trim());
              return;
            }
          }
        }
        frameRef.current = requestAnimationFrame(tick);
      };
      frameRef.current = requestAnimationFrame(tick);
    } catch {
      setCameraError('Kamera tidak bisa diakses. Izinkan kamera di browser atau pakai input kode manual.');
      stopCamera();
    }
  };

  const handleRedeem = async () => {
    if (!result || result.kind !== 'redeemable' || busyRef.current) return;
    setLookupError('');
    setBusy('redeem');
    try {
      const data = await apiSend<AdminRedeemResponse>('/api/vouchers/admin/redeem', 'POST', { code: result.voucher.code }, tokenRef.current);
      if (data.redeemed) {
        const next: ScanResult = { kind: 'success', voucher: data.voucher };
        resultRef.current = next;
        setResult(next);
        onNotify({ type: 'success', text: `Voucher ${data.voucher.code} berhasil ditukar.` });
      } else {
        const next: ScanResult = { kind: 'blocked', voucher: data.voucher };
        resultRef.current = next;
        setResult(next);
        onNotify({ type: 'error', text: `Voucher tidak bisa ditukar: ${voucherStatusLabel(data.voucher.status)}.` });
      }
    } catch (error) {
      onNotify({ type: 'error', text: errorMessage(error) });
    } finally {
      setBusy(null);
    }
  };

  const resetScan = () => {
    resultRef.current = null;
    setResult(null);
    setLookupError('');
    setManualCode('');
  };

  const handleManualSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void validateCode(manualCode);
  };

  const voucher = result?.voucher;
  const badgeClass = voucher ? STATUS_BADGE[voucher.status] ?? STATUS_BADGE.void : '';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-black uppercase flex items-center gap-3">
          <span className="w-2 h-8 bg-brand-orange rounded-full" />
          Scan &amp; Tukar Voucher
        </h2>
        <p className="opacity-60 font-medium mt-2">
          Pindai QR voucher yang ditunjukkan pembeli. Setelah valid, tekan &ldquo;Tukarkan Sekarang&rdquo; — voucher langsung hangus dan tidak bisa dipakai dua kali.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="rounded-2xl border border-black/5 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-4">
          <div className="relative aspect-square rounded-2xl overflow-hidden bg-brand-black">
            <video ref={videoRef} playsInline muted className={`w-full h-full object-cover ${cameraOn ? 'opacity-100' : 'opacity-0'}`} />
            {cameraOn && (
              <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-brand-yellow/90 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" aria-hidden="true" />
            )}
            {!cameraOn && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center px-6">
                <ScanLine className="w-12 h-12 text-brand-yellow" />
                <p className="text-white font-bold text-sm">Arahkan kamera ke QR voucher pembeli</p>
                <p className="text-white/50 text-xs">Gambar diproses di perangkat ini dan tidak dikirim ke mana pun.</p>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-col sm:flex-row gap-2">
            {cameraOn ? (
              <button
                type="button"
                onClick={stopCamera}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-sm bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 transition-colors"
              >
                <CameraOff className="w-4 h-4" /> Matikan Kamera
              </button>
            ) : (
              <button
                type="button"
                onClick={startCamera}
                disabled={Boolean(result)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-sm bg-brand-orange text-white hover:bg-brand-orange/90 disabled:opacity-50 transition-colors"
              >
                <Camera className="w-4 h-4" /> Aktifkan Kamera
              </button>
            )}
            <button
              type="button"
              onClick={() => { stopCamera(); resetScan(); }}
              className="px-4 py-3 rounded-xl font-bold text-sm bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 transition-colors"
            >
              Reset
            </button>
          </div>
          {cameraError && (
            <p role="alert" className="mt-3 text-xs font-bold text-red-600 dark:text-red-400 leading-relaxed">{cameraError}</p>
          )}
        </div>

        <div className="space-y-4">
          {busy === 'validate' && !result && (
            <div className="rounded-2xl border border-black/5 dark:border-white/10 p-6 flex items-center gap-3 font-bold">
              <Loader2 className="w-5 h-5 animate-spin text-brand-orange" /> Memeriksa kode voucher...
            </div>
          )}

          {lookupError && (
            <div role="alert" className="rounded-2xl border-2 border-red-500/30 bg-red-500/10 p-5 flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-black uppercase text-sm text-red-600 dark:text-red-400">Voucher tidak valid</p>
                <p className="text-sm font-medium mt-1 opacity-80">{lookupError}</p>
              </div>
            </div>
          )}

          {voucher && (
            <div
              className={`rounded-2xl border-2 p-5 space-y-4 ${
                result?.kind === 'success'
                  ? 'border-green-500/40 bg-green-500/10'
                  : result?.kind === 'redeemable'
                    ? 'border-brand-orange/50 bg-brand-orange/5'
                    : 'border-red-500/30 bg-red-500/10'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] opacity-60">
                    {result?.kind === 'success' ? 'Voucher berhasil ditukar' : result?.kind === 'redeemable' ? 'Voucher valid — siap ditukar' : 'Voucher tidak bisa ditukar'}
                  </p>
                  <p className="font-black text-xl leading-tight mt-0.5">{voucher.productName}</p>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border shrink-0 ${badgeClass}`}>
                  {result?.kind === 'success' ? <CheckCircle2 className="w-3.5 h-3.5" /> : result?.kind === 'blocked' ? <XCircle className="w-3.5 h-3.5" /> : <BadgeCheck className="w-3.5 h-3.5" />}
                  {voucherStatusLabel(voucher.status)}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-[10px] font-black uppercase tracking-widest opacity-50">Kode</dt>
                  <dd className="font-mono font-bold tracking-wider">{voucher.code}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-black uppercase tracking-widest opacity-50">Nilai</dt>
                  <dd className="font-black text-brand-orange">{formatRupiah(voucher.valueAmount)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-black uppercase tracking-widest opacity-50">Pembeli</dt>
                  <dd className="font-bold">{voucher.buyerName}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-black uppercase tracking-widest opacity-50">WhatsApp</dt>
                  <dd className="font-bold">{formatPhoneDisplay(voucher.buyerPhone)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-black uppercase tracking-widest opacity-50">Berlaku sampai</dt>
                  <dd className="font-bold">{formatDateTime(voucher.expiresAt)}</dd>
                </div>
                {voucher.redeemedAt && (
                  <div>
                    <dt className="text-[10px] font-black uppercase tracking-widest opacity-50">Ditukar pada</dt>
                    <dd className="font-bold">{formatDateTime(voucher.redeemedAt)}</dd>
                  </div>
                )}
              </dl>

              {result?.kind === 'redeemable' ? (
                <button
                  type="button"
                  onClick={handleRedeem}
                  disabled={busy === 'redeem'}
                  className="w-full inline-flex items-center justify-center gap-2 bg-brand-orange text-white px-6 py-4 rounded-xl font-black uppercase tracking-wider hover:bg-brand-orange/90 disabled:opacity-60 transition-colors"
                >
                  {busy === 'redeem' ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                  {busy === 'redeem' ? 'Menukarkan...' : 'Tukarkan Sekarang'}
                </button>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2">
                  {result?.kind === 'blocked' && voucher.status === 'redeemed' && voucher.redeemedAt && (
                    <p className="flex-1 text-xs font-bold opacity-70 leading-relaxed">
                      Voucher sudah dipakai pada {formatDateTime(voucher.redeemedAt)}. Tolak permintaan tukar pembeli ini.
                    </p>
                  )}
                  {result?.kind === 'blocked' && voucher.status !== 'redeemed' && (
                    <p className="flex-1 text-xs font-bold opacity-70 leading-relaxed">
                      Status voucher: {voucherStatusLabel(voucher.status)}. Voucher tidak bisa ditukar.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={resetScan}
                    className="px-5 py-3 rounded-xl font-bold text-sm bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 transition-colors shrink-0"
                  >
                    Scan Voucher Lain
                  </button>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="rounded-2xl border border-black/5 dark:border-white/10 p-5 space-y-3">
            <label htmlFor="manual-voucher-code" className="flex items-center gap-2 text-xs font-black uppercase tracking-widest opacity-60">
              <Keyboard className="w-4 h-4" /> Input kode manual
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="manual-voucher-code"
                type="text"
                value={manualCode}
                onChange={(event) => setManualCode(event.target.value.toUpperCase())}
                placeholder="MG-XXXX-XXXX"
                autoComplete="off"
                autoCapitalize="characters"
                disabled={Boolean(result)}
                className="flex-1 min-w-0 bg-black/5 dark:bg-white/5 rounded-xl px-4 py-3 font-mono font-bold tracking-wider outline-none focus:ring-2 ring-brand-orange disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={busy !== null || !manualCode.trim() || Boolean(result)}
                className="px-5 py-3 rounded-xl font-black uppercase tracking-wider text-xs bg-brand-black text-brand-yellow dark:bg-brand-yellow dark:text-brand-black hover:opacity-90 disabled:opacity-40 transition-opacity shrink-0"
              >
                {busy === 'validate' && !result ? 'Memeriksa...' : 'Cek Voucher'}
              </button>
            </div>
            <p className="text-xs opacity-50 leading-relaxed">
              Gunakan bila kamera tidak tersedia atau QR rusak. Minta pembeli menunjukkan kode voucher di halaman vouchernya.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
