import { useMemo, useRef } from "react";
import { QRCode } from "react-qrcode-logo";
import qrGenerator from "qrcode-generator";
import { Download } from "lucide-react";
import { buildDynamicQrisPayload } from "../utils/qris";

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
}

export const DynamicQris = ({
  amount,
  size = 192,
  downloadLabel,
  fileName,
  ariaLabel,
}: DynamicQrisProps) => {
  const qrRef = useRef<QRCode>(null);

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

  const roundedAmount = Math.round(amount);
  const amountLabel = formatRupiah(roundedAmount);

  return (
    <>
      <div className="bg-white p-4 pb-3 rounded-2xl border-2 border-brand-black shadow-inner mb-4 flex flex-col items-center">
        <div role="img" aria-label={ariaLabel ?? `QRIS ${amountLabel}`}>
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
        <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-brand-black px-3 py-1 text-[10px] font-black uppercase tracking-wider text-brand-yellow">
          QRIS · {amountLabel}
        </span>
      </div>

      {downloadLabel && (
        <button
          type="button"
          onClick={() =>
            qrRef.current?.download(
              "png",
              fileName ?? `QRIS-Martabak-Gresik-${roundedAmount}.png`
            )
          }
          className="mb-4 bg-brand-black text-white px-6 py-3 rounded-xl font-bold text-sm uppercase flex items-center gap-2 hover:bg-brand-orange transition-colors active:scale-95 shadow-md"
        >
          <Download className="w-4 h-4" />
          {downloadLabel}
        </button>
      )}
    </>
  );
};
