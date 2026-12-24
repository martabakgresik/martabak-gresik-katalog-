export function formatRupiah(value: number): string {
  return `Rp ${new Intl.NumberFormat('id-ID').format(Math.round(value || 0))}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(date);
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(date);
}

export function formatDuration(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSeconds = Math.floor(safe / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function formatPhoneDisplay(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.startsWith('62')) return `0${digits.slice(2)}`;
  return digits;
}

/** Tautan WhatsApp toko dengan pesan opsional (nomor format 08xx / 62xx / +62xx). */
export function buildWhatsappLink(phone: string, message?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits.startsWith('8') ? `62${digits}` : digits;
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${normalized}${query}`;
}

export function orderStatusLabel(status: string): string {
  switch (status) {
    case 'pending_payment':
      return 'Menunggu pembayaran';
    case 'awaiting_verification':
      return 'Menunggu verifikasi toko';
    case 'paid':
      return 'Lunas';
    case 'rejected':
      return 'Pembayaran ditolak';
    case 'cancelled':
      return 'Dibatalkan';
    case 'expired':
      return 'Kedaluwarsa';
    default:
      return status;
  }
}

export function voucherStatusLabel(status: string): string {
  switch (status) {
    case 'active':
      return 'Aktif';
    case 'redeemed':
      return 'Sudah dipakai';
    case 'expired':
      return 'Kedaluwarsa';
    case 'void':
      return 'Dibatalkan';
    default:
      return status;
  }
}
