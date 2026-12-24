/**
 * Utilitas QRIS (EMVCo Merchant-Presented QR).
 * Static QRIS milik toko diubah menjadi QRIS dinamis dengan nominal terkunci
 * (tag 01 = 12, tag 54 = nominal) lalu CRC16 dihitung ulang.
 */

export interface TlvField {
  tag: string;
  value: string;
}

export function crc16ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(tag: string, value: string): string {
  return `${tag}${String(value.length).padStart(2, '0')}${value}`;
}

export function parseTlv(payload: string): TlvField[] | null {
  const fields: TlvField[] = [];
  let index = 0;
  while (index < payload.length) {
    if (index + 4 > payload.length) return null;
    const tag = payload.slice(index, index + 2);
    const lengthText = payload.slice(index + 2, index + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lengthText)) return null;
    const length = Number(lengthText);
    const start = index + 4;
    const end = start + length;
    if (end > payload.length) return null;
    fields.push({ tag, value: payload.slice(start, end) });
    index = end;
  }
  return fields;
}

function serialize(fields: TlvField[]): string {
  return fields.map((field) => tlv(field.tag, field.value)).join('');
}

function withCrc(fields: TlvField[]): string {
  const body = `${serialize(fields)}6304`;
  return `${body}${crc16ccitt(body)}`;
}

/** Kembalikan pesan kesalahan bila payload QRIS tidak valid, atau null bila valid. */
export function validateStaticQris(raw: string): string | null {
  const payload = raw.replace(/[\r\n\t]+/g, '').trim();
  if (!payload) return 'QRIS kosong.';
  if (!payload.startsWith('000201')) return 'Payload QRIS harus diawali "000201".';
  if (payload.length > 1024) return 'Payload QRIS terlalu panjang.';
  const fields = parseTlv(payload);
  if (!fields) return 'Struktur TLV QRIS tidak bisa dibaca.';
  const crcField = fields.find((field) => field.tag === '63');
  if (!crcField || !/^[0-9A-Fa-f]{4}$/.test(crcField.value)) return 'Tag CRC (63) tidak ditemukan.';
  const expected = crc16ccitt(payload.slice(0, payload.length - 4));
  if (expected !== crcField.value.toUpperCase()) return 'CRC QRIS tidak cocok. Pastikan menyalin QRIS utuh tanpa diubah.';
  if (!fields.some((field) => field.tag === '58')) return 'Tag negara (58) tidak ditemukan.';
  if (!fields.some((field) => field.tag === '59')) return 'Nama merchant (59) tidak ditemukan.';
  return null;
}

/** Ubah QRIS statis toko menjadi QRIS dinamis dengan nominal tertentu. */
export function buildDynamicQris(staticQris: string, amount: number): string {
  const fields = parseTlv(staticQris.replace(/[\r\n\t]+/g, '').trim());
  if (!fields) throw new Error('QRIS tidak valid');

  const kept = fields.filter((field) => !['01', '54', '55', '56', '57', '63'].includes(field.tag));
  const result: TlvField[] = [];
  for (const field of kept) {
    if (field.tag === '58') {
      if (!kept.some((f) => f.tag === '53')) result.push({ tag: '53', value: '360' });
      result.push({ tag: '54', value: String(Math.max(1, Math.round(amount))) });
    }
    result.push(field);
  }
  if (!result.some((field) => field.tag === '54')) {
    result.push({ tag: '54', value: String(Math.max(1, Math.round(amount))) });
  }

  const payloadFieldIndex = result.findIndex((field) => field.tag === '00');
  result.splice(payloadFieldIndex + 1, 0, { tag: '01', value: '12' });
  result.forEach((field) => {
    if (field.tag === '01') field.value = '12';
  });

  return withCrc(result);
}

function toAsciiMerchantName(name: string): string {
  const cleaned = name
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[^A-Za-z0-9 .'-]/g, '')
    .trim()
    .toUpperCase()
    .slice(0, 25);
  return cleaned || 'MARTABAK GRESIK';
}

/**
 * QRIS contoh berformat standar untuk mode demo sebelum pemilik toko
 * menempelkan QRIS aslinya. Tidak akan diterima aplikasi dompet digital.
 */
export function buildDemoQris(merchantName: string, amount: number): string {
  const name = toAsciiMerchantName(merchantName);
  const merchantAccount = [
    tlv('00', 'ID.CO.QRIS.WWW'),
    tlv('01', '936000000000000000'),
    tlv('02', 'ID.DEMO.MG000001'),
    tlv('03', 'UMI'),
  ].join('');
  const fields: TlvField[] = [
    { tag: '00', value: '01' },
    { tag: '01', value: '12' },
    { tag: '26', value: merchantAccount },
    { tag: '52', value: '5812' },
    { tag: '53', value: '360' },
    { tag: '54', value: String(Math.max(1, Math.round(amount))) },
    { tag: '58', value: 'ID' },
    { tag: '59', value: name },
    { tag: '60', value: 'GRESIK' },
    { tag: '61', value: '61121' },
  ];
  return withCrc(fields);
}
