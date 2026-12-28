import { useEffect, useMemo, useRef, useState } from "react";
import { QRCode } from "react-qrcode-logo";
import qrGenerator from "qrcode-generator";
import { Clock, Download, RotateCcw } from "lucide-react";
import { buildDynamicQrisPayload, formatQrisCountdown, QRIS_VALIDITY_SECONDS } from "../utils/qris";
import { useAppStore } from "../store/useAppStore";

const EC_LEVEL = "M";
const QUIET_ZONE_MODULES = 4;

const formatRupiah = (amount: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);

const countModules = (value: string): number => {
  const qr = qrGenerator(0, EC_LEVEL);
  qr.addData(value);
  qr.make();
  return qr.getModuleCount();
};

interface DynamicQrisProps {
  amount: number;
  /** Ukuran target kira-kira untuk area QR (px). Ukuran akhir dibulatkan agar tiap modul QR pas di piksel. */
  size?: number;
  downloadLabel?: string;
  fileName?: string;
  ariaLabel?: string;
  /** Masa berlaku QR dalam detik. Isi 0 untuk menonaktifkan hitung mundur. */
  validitySeconds?: number;
}

export const DynamicQris = ({
  amount,
  size = 192,
  downloadLabel,
  fileName,
  ariaLabel,
  validitySeconds = QRIS_VALIDITY_SECONDS,
}: DynamicQrisProps) => {
  const qrRef = useRef<QRCode>(null);
  const t = useAppStore((state) => state.t);

  const roundedAmount = Math.round(amount);
  const validity = Math.max(0, Math.floor(validitySeconds));

  const [expiresAt, setExpiresAt] = useState(() => Date.now() + validity * 1000);
  const [now, setNow] = useState(() => Date.now());

  const payload = useMemo(() => {
    try {
      return buildDynamicQrisPayload(amount);
    } catch {
      return null;
    }
  }, [amount]);

  const layout = useMemo(() => {
    if (!payload) return null;

    // Modul QR harus berukuran piksel bulat supaya polanya tajam dan mudah di-scan.
    const modules = countModules(payload);
    const cellSize = Math.max(2, Math.floor(size / modules));
    return {
      modules,
      size: modules * cellSize,
      quietZone: QUIET_ZONE_MODULES * cellSize,
    };
  }, [payload, size]);

  // Nominal berubah berarti QR berbeda, jadi masa berlakunya dimulai ulang.
  useEffect(() => {
    const startedAt = Date.now();
    setExpiresAt(startedAt + validity * 1000);
    setNow(startedAt);
  }, [roundedAmount, validity]);

  const secondsLeft = validity > 0 ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : 0;
  const isExpired = validity > 0 && secondsLeft === 0;

  useEffect(() => {
    if (validity <= 0 || isExpired) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [validity, isExpired]);

  const renewQris = () => {
    const startedAt = Date.now();
    setExpiresAt(startedAt + validity * 1000);
    setNow(startedAt);
  };

  if (!payload || !layout) {
    return (
      <div className="bg-white p-4 rounded-2xl border-2 border-brand-black shadow-inner mb-4">
        <img
          src="/qris.png"
          alt="QRIS Martabak Gresik"
          className="w-48 h-48 object-contain mx-auto"
        />
      </div>
    );
  }

  const amountLabel = formatRupiah(roundedAmount);
  const countdownUrgent = !isExpired && secondsLeft <= 60;

  return (
    <>
      <div className="bg-white p-4 pb-3 rounded-2xl border-2 border-brand-black shadow-inner mb-4 flex flex-col items-center">
        <div className="relative">
          <div
            role="img"
            aria-label={
              isExpired ? t.qrisExpiredAriaLabel : ariaLabel ?? `QRIS ${amountLabel}`
            }
            className={`transition-all duration-300 ${isExpired ? "blur-[3px] opacity-25 select-none" : ""}`}
          >
            <QRCode
              ref={qrRef}
              value={payload}
              size={layout.size}
              quietZone={layout.quietZone}
              bgColor="#FFFFFF"
              fgColor="#1A1A1A"
              ecLevel={EC_LEVEL}
              qrStyle="squares"
            />
          </div>

          {isExpired && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-2 text-center">
              <Clock className="w-7 h-7 text-brand-orange" aria-hidden="true" />
              <p className="text-xs font-black uppercase leading-tight text-brand-black">
                {t.qrisExpired}
              </p>
              <button
                type="button"
                onClick={renewQris}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-brand-black px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white transition-colors hover:bg-brand-orange active:scale-95"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                {t.qrisRenew}
              </button>
            </div>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-black px-3 py-1 text-[10px] font-black uppercase tracking-wider text-brand-yellow">
            QRIS · {amountLabel}
          </span>
          {validity > 0 && !isExpired && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider tabular-nums ${
                countdownUrgent ? "bg-brand-orange text-white" : "bg-brand-black/5 text-brand-black"
              }`}
            >
              <Clock className="w-3 h-3" aria-hidden="true" />
              {`${t.qrisValidFor} ${formatQrisCountdown(secondsLeft)}`}
            </span>
          )}
        </div>

        {isExpired && (
          <p className="mt-2 text-center text-[10px] font-bold leading-tight text-brand-black/70">
            {t.qrisExpiredHint}
          </p>
        )}
      </div>

      {downloadLabel && (
        <button
          type="button"
          disabled={isExpired}
          onClick={() =>
            qrRef.current?.download(
              "png",
              fileName ?? `QRIS-Martabak-Gresik-${roundedAmount}.png`
            )
          }
          className={`mb-4 bg-brand-black text-white px-6 py-3 rounded-xl font-bold text-sm uppercase flex items-center gap-2 transition-colors shadow-md ${
            isExpired
              ? "opacity-40 cursor-not-allowed"
              : "hover:bg-brand-orange active:scale-95"
          }`}
        >
          <Download className="w-4 h-4" />
          {downloadLabel}
        </button>
      )}
    </>
  );
};
