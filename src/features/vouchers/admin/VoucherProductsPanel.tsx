import React, { useState } from 'react';
import useSWR from 'swr';
import { AlertCircle, Edit3, ImageIcon, Loader2, Plus, Save, Ticket, Trash2, X } from 'lucide-react';
import { apiSend, errorMessage } from '../api';
import { formatRupiah } from '../format';
import type { VoucherProduct } from '../types';
import { adminFetcher, adminKey, PRODUCTS_PATH } from './adminApi';

interface VoucherProductsPanelProps {
  token: string;
  onNotify: (message: { type: 'success' | 'error'; text: string }) => void;
}

interface ProductFormValues {
  name: string;
  description: string;
  terms: string;
  price: string;
  valueAmount: string;
  image: string;
  sortOrder: string;
  isActive: boolean;
}

const IMAGE_SUGGESTIONS = [
  '/images/sweet/blackforest-kacang-coklat-keju.webp',
  '/images/sweet/keju-coklat.webp',
  '/images/sweet/pandan-keju.webp',
  '/images/savory/martabak.webp',
  '/images/savory/samyang-pedas.webp',
];

const EMPTY_FORM: ProductFormValues = {
  name: '',
  description: '',
  terms: '',
  price: '45000',
  valueAmount: '50000',
  image: IMAGE_SUGGESTIONS[0],
  sortOrder: '0',
  isActive: true,
};

function toFormValues(product: VoucherProduct): ProductFormValues {
  return {
    name: product.name,
    description: product.description,
    terms: product.terms,
    price: String(product.price),
    valueAmount: String(product.valueAmount),
    image: product.image,
    sortOrder: String(product.sortOrder),
    isActive: product.isActive,
  };
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-[10px] font-black uppercase tracking-widest opacity-60 mb-1.5">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs opacity-50 mt-1.5 leading-relaxed">{hint}</p>}
    </div>
  );
}

const inputClass =
  'w-full bg-black/5 dark:bg-white/5 rounded-xl px-4 py-3 font-bold text-sm outline-none focus:ring-2 ring-brand-orange placeholder:opacity-40';

export function VoucherProductsPanel({ token, onNotify }: VoucherProductsPanelProps) {
  const { data, error, isLoading, mutate } = useSWR<{ products: VoucherProduct[] }>(
    adminKey(PRODUCTS_PATH, token),
    adminFetcher<{ products: VoucherProduct[] }>,
  );
  const [editingId, setEditingId] = useState<number | 'new' | null>(null);
  const [form, setForm] = useState<ProductFormValues>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const products = data?.products ?? [];

  const openEditor = (product: VoucherProduct | null) => {
    setFormError('');
    if (product) {
      setEditingId(product.id);
      setForm(toFormValues(product));
    } else {
      setEditingId('new');
      setForm({ ...EMPTY_FORM, sortOrder: String(products.length + 1) });
    }
  };

  const closeEditor = () => {
    setEditingId(null);
    setFormError('');
  };

  const updateField = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError('');
    const price = Number(form.price);
    const valueAmount = Number(form.valueAmount);
    if (form.name.trim().length < 2) {
      setFormError('Nama voucher minimal 2 karakter.');
      return;
    }
    if (!Number.isFinite(price) || price < 1000) {
      setFormError('Harga jual minimal Rp 1.000.');
      return;
    }
    if (!Number.isFinite(valueAmount) || valueAmount < price) {
      setFormError('Nilai voucher tidak boleh lebih kecil dari harga jual.');
      return;
    }
    setSaving(true);
    try {
      await apiSend(
        PRODUCTS_PATH,
        'POST',
        {
          id: editingId === 'new' ? undefined : editingId ?? undefined,
          name: form.name.trim(),
          description: form.description.trim(),
          terms: form.terms.trim(),
          price,
          valueAmount,
          image: form.image.trim(),
          sortOrder: Number(form.sortOrder) || 0,
          isActive: form.isActive,
        },
        token,
      );
      onNotify({ type: 'success', text: editingId === 'new' ? 'Produk voucher baru ditambahkan.' : 'Produk voucher diperbarui.' });
      closeEditor();
      await mutate();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product: VoucherProduct) => {
    if (busyId) return;
    setBusyId(product.id);
    try {
      const result = await apiSend<{ success: boolean; deactivated: boolean }>(
        `${PRODUCTS_PATH}/${product.id}`,
        'DELETE',
        undefined,
        token,
      );
      onNotify({
        type: 'success',
        text: result.deactivated
          ? 'Produk sudah pernah dipesan, jadi dinonaktifkan (riwayat pesanan tetap aman).'
          : 'Produk voucher dihapus.',
      });
      setDeletingId(null);
      if (editingId === product.id) closeEditor();
      await mutate();
    } catch (err) {
      onNotify({ type: 'error', text: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black uppercase flex items-center gap-3">
            <span className="w-2 h-8 bg-brand-orange rounded-full" />
            Produk Voucher
          </h2>
          <p className="opacity-60 font-medium mt-2 max-w-2xl">
            Atur voucher yang dijual di halaman voucher publik: nama, harga jual, nilai tukar, dan ketentuan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openEditor(null)}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-brand-orange text-white hover:bg-brand-orange/90 font-black uppercase tracking-wider text-xs shadow-lg shadow-brand-orange/20 transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" /> Tambah Voucher
        </button>
      </div>

      {editingId !== null && (
        <form onSubmit={handleSave} className="rounded-2xl border-2 border-brand-orange/40 bg-brand-orange/5 p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-black uppercase text-sm">{editingId === 'new' ? 'Voucher Baru' : 'Ubah Voucher'}</p>
            <button type="button" onClick={closeEditor} aria-label="Tutup form" className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <Field id="product-name" label="Nama voucher">
              <input id="product-name" type="text" value={form.name} onChange={(e) => updateField('name', e.target.value)} placeholder="Voucher Terang Bulan Spesial" maxLength={80} className={inputClass} />
            </Field>
            <Field id="product-image" label="Gambar" hint="Tempel path gambar dari folder /public atau URL https.">
              <input id="product-image" type="text" list="voucher-image-options" value={form.image} onChange={(e) => updateField('image', e.target.value)} placeholder="/images/sweet/keju.webp" className={`${inputClass} font-mono text-xs`} />
              <datalist id="voucher-image-options">
                {IMAGE_SUGGESTIONS.map((src) => (
                  <option key={src} value={src} />
                ))}
              </datalist>
            </Field>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <Field id="product-price" label="Harga jual (Rp)">
              <input id="product-price" type="number" inputMode="numeric" min={1000} step={500} value={form.price} onChange={(e) => updateField('price', e.target.value)} className={inputClass} />
            </Field>
            <Field id="product-value" label="Nilai voucher (Rp)">
              <input id="product-value" type="number" inputMode="numeric" min={1000} step={500} value={form.valueAmount} onChange={(e) => updateField('valueAmount', e.target.value)} className={inputClass} />
            </Field>
            <Field id="product-sort" label="Urutan tampil">
              <input id="product-sort" type="number" inputMode="numeric" min={0} max={999} value={form.sortOrder} onChange={(e) => updateField('sortOrder', e.target.value)} className={inputClass} />
            </Field>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <Field id="product-description" label="Deskripsi singkat" hint="Tampil di kartu voucher publik.">
              <textarea id="product-description" rows={3} value={form.description} onChange={(e) => updateField('description', e.target.value)} maxLength={500} className={`${inputClass} font-medium resize-y`} />
            </Field>
            <Field id="product-terms" label="Ketentuan" hint="Tampil di detail voucher. Jelaskan masa berlaku, batasan, dan hal yang tidak berlaku.">
              <textarea id="product-terms" rows={3} value={form.terms} onChange={(e) => updateField('terms', e.target.value)} maxLength={1000} className={`${inputClass} font-medium resize-y`} />
            </Field>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {form.image && (
                <img
                  src={form.image}
                  alt="Pratinjau gambar voucher"
                  className="w-24 h-16 object-cover rounded-xl border border-black/10 dark:border-white/10"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
                  }}
                />
              )}
              <label className="inline-flex items-center gap-2 text-sm font-bold cursor-pointer">
                <input type="checkbox" checked={form.isActive} onChange={(e) => updateField('isActive', e.target.checked)} className="accent-brand-orange w-4 h-4" />
                Tampilkan di halaman voucher
              </label>
            </div>
            <div className="flex items-center gap-2">
              {form.price && form.valueAmount && Number(form.valueAmount) >= Number(form.price) && (
                <span className="text-xs font-bold opacity-60 mr-2">
                  {formatRupiah(Number(form.price))} → nilai {formatRupiah(Number(form.valueAmount))}
                </span>
              )}
              <button type="button" onClick={closeEditor} className="px-5 py-3 rounded-xl font-bold text-xs bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 transition-colors">
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-black uppercase tracking-wider text-xs bg-brand-black text-brand-yellow dark:bg-brand-yellow dark:text-brand-black hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving ? 'Menyimpan...' : 'Simpan Voucher'}
              </button>
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-sm font-bold text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {formError}
            </p>
          )}
        </form>
      )}

      {isLoading && !data && (
        <div className="space-y-3" aria-hidden="true">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-24 rounded-2xl bg-black/5 dark:bg-white/5 animate-pulse" />
          ))}
        </div>
      )}

      {error && !data && (
        <div className="rounded-2xl border-2 border-red-500/30 bg-red-500/10 p-5 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">Produk voucher gagal dimuat</p>
            <p className="text-sm opacity-70 mt-1">{errorMessage(error)}</p>
          </div>
        </div>
      )}

      {data && products.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-black/10 dark:border-white/10 p-10 text-center">
          <Ticket className="w-8 h-8 mx-auto opacity-30" />
          <p className="font-bold mt-3 opacity-60">Belum ada produk voucher. Tambahkan yang pertama.</p>
        </div>
      )}

      {data && products.length > 0 && (
        <ul className="space-y-3">
          {products.map((product) => (
            <li key={product.id} className="rounded-2xl border border-black/5 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-4 flex flex-col sm:flex-row gap-4">
              <div className="w-full sm:w-32 h-24 rounded-xl overflow-hidden bg-black/5 dark:bg-white/5 shrink-0 flex items-center justify-center">
                {product.image ? (
                  <img src={product.image} alt="" className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="w-6 h-6 opacity-30" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-black text-lg leading-tight">{product.name}</p>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${product.isActive ? 'bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30' : 'bg-black/5 dark:bg-white/10 opacity-60 border-black/10 dark:border-white/10'}`}>
                    {product.isActive ? 'Tayang' : 'Disembunyikan'}
                  </span>
                </div>
                <p className="text-sm opacity-65 mt-1 line-clamp-2">{product.description || 'Tanpa deskripsi.'}</p>
                <p className="text-sm font-bold mt-2">
                  Harga <span className="text-brand-orange">{formatRupiah(product.price)}</span>
                  <span className="opacity-40 mx-2">•</span>
                  Nilai <span className="text-brand-orange">{formatRupiah(product.valueAmount)}</span>
                  <span className="opacity-40 mx-2">•</span>
                  Urutan {product.sortOrder}
                </p>
              </div>
              <div className="flex sm:flex-col gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditor(product)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 transition-colors"
                >
                  <Edit3 className="w-4 h-4" /> Ubah
                </button>
                {deletingId === product.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDelete(product)}
                      disabled={busyId === product.id}
                      className="px-3 py-2.5 rounded-xl font-bold text-xs bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {busyId === product.id ? 'Menghapus...' : 'Yakin hapus?'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingId(null)}
                      className="px-3 py-2.5 rounded-xl font-bold text-xs bg-black/5 dark:bg-white/10"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDeletingId(product.id)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" /> Hapus
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
