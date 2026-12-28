// Payload QRIS statis milik Martabak Gresik, hasil decode dari public/qris.png.
// Tag 01 = "11" (statis), NMID ada di tag 51.
export const QRIS_STATIC_PAYLOAD =
  "00020101021126610014COM.GO-JEK.WWW01189360091432488252770210G2488252770303UKE51440014ID.CO.QRIS.WWW0215ID10200516421290303UKE5204581253033605802ID5925Martabak Gresik, Drojogan6006GRESIK61056111862070703A0163042DC3";

export const QRIS_MERCHANT_NAME = "Martabak Gresik";

export interface QrisField {
  tag: string;
  value: string;
}

/** Parse string QRIS (EMVCo TLV) menjadi daftar field tag-panjang-nilai. */
export const parseQrisFields = (payload: string): QrisField[] => {
  const fields: QrisField[] = [];
  let cursor = 0;

  while (cursor < payload.length) {
    if (cursor + 4 > payload.length) {
      throw new Error("Payload QRIS terpotong");
    }

    const tag = payload.slice(cursor, cursor + 2);
    const lengthText = payload.slice(cursor + 2, cursor + 4);
    const length = Number(lengthText);

    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lengthText) || !Number.isInteger(length)) {
      throw new Error("Format TLV QRIS tidak valid");
    }

    const valueStart = cursor + 4;
    const valueEnd = valueStart + length;
    if (valueEnd > payload.length) {
      throw new Error("Panjang field QRIS tidak valid");
    }

    fields.push({ tag, value: payload.slice(valueStart, valueEnd) });
    cursor = valueEnd;
  }

  return fields;
};

/** CRC16-CCITT (poly 0x1021, init 0xFFFF) yang dipakai QRIS pada tag 63. */
export const crc16Ccitt = (input: string): string => {
  let crc = 0xffff;

  for (let i = 0; i < input.length; i += 1) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }

  return crc.toString(16).toUpperCase().padStart(4, "0");
};

const encodeFields = (fields: QrisField[]): string =>
  fields
    .map(({ tag, value }) => `${tag}${String(value.length).padStart(2, "0")}${value}`)
    .join("");

/**
 * Ubah QRIS statis menjadi QRIS dinamis dengan nominal terkunci.
 * Tag 01 diubah ke "12" (dynamic) lalu tag 54 (transaction amount) disisipkan
 * dan CRC tag 63 dihitung ulang.
 */
export const buildDynamicQrisPayload = (
  amount: number,
  basePayload: string = QRIS_STATIC_PAYLOAD
): string => {
  const rupiah = Math.round(amount);
  if (!Number.isFinite(amount) || rupiah < 1) {
    throw new Error("Nominal QRIS harus lebih dari 0");
  }

  const amountValue = String(rupiah);
  if (amountValue.length > 13) {
    throw new Error("Nominal QRIS melebihi batas 13 digit");
  }

  const baseFields = parseQrisFields(basePayload).filter(
    ({ tag }) => tag !== "54" && tag !== "63"
  );

  const fields = baseFields.some(({ tag }) => tag === "01")
    ? baseFields.map((field) => (field.tag === "01" ? { ...field, value: "12" } : field))
    : [...baseFields, { tag: "01", value: "12" }];

  fields.push({ tag: "54", value: amountValue });
  fields.sort((a, b) => Number(a.tag) - Number(b.tag));

  const body = `${encodeFields(fields)}6304`;
  return `${body}${crc16Ccitt(body)}`;
};

/**
 * Masa berlaku QRIS dinamis yang ditampilkan ke pembeli (detik).
 * QRIS tidak punya field kedaluwarsa baku di payload, jadi batas waktu ini
 * dijaga di sisi aplikasi: setelah habis, QR disembunyikan dan dibuat ulang.
 */
export const QRIS_VALIDITY_SECONDS = 15 * 60;

/** Format sisa waktu (detik) menjadi mm:ss untuk hitung mundur masa berlaku QRIS. */
export const formatQrisCountdown = (totalSeconds: number): string => {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
};

/** Cek struktur TLV dan CRC sebuah payload QRIS. */
export const isValidQrisPayload = (payload: string): boolean => {
  if (!payload.startsWith("000201") || payload.length < 8) return false;

  try {
    parseQrisFields(payload);
  } catch {
    return false;
  }

  const body = payload.slice(0, -4);
  return crc16Ccitt(body) === payload.slice(-4).toUpperCase();
};
