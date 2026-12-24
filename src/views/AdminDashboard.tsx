import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Save, AlertCircle, CheckCircle2, Lock, ArrowLeft, Settings, Pizza, EggFried, Eye, EyeOff, Download, Upload, Plus, Trash2, Search, Image, Star, LayoutDashboard, Sparkles, Loader2, ChevronDown, Calendar, Truck, Ticket } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import DatePicker, { registerLocale } from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { format, parseISO } from 'date-fns';
import { id } from 'date-fns/locale';
import Papa from 'papaparse';

// Register Indonesian locale for the calendar
registerLocale('id', id);
import { MENU_SWEET, MENU_SAVORY, ADDONS_SWEET, ADDONS_SAVORY } from '../data/config';
import { useAppStore } from '../store/useAppStore';
import { isAiImageUrl } from '../utils/aiImage';
import { VoucherAdmin } from '../features/vouchers/admin/VoucherAdmin';

export const AdminDashboard = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [config, setConfig] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  
  useEffect(() => {
    const savedAuth = localStorage.getItem('mg_auth');
    if (savedAuth) {
      try {
        const { pass, expiresAt } = JSON.parse(savedAuth);
        if (Date.now() < expiresAt) {
          setPassword(pass);
          setIsAuthenticated(true);
        } else {
          localStorage.removeItem('mg_auth');
        }
      } catch (e) {
        localStorage.removeItem('mg_auth');
      }
    }
  }, []);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  const [activeTab, setActiveTab] = useState<'overview' | 'umum' | 'sweet' | 'savory' | 'addons' | 'voucher'>('overview');
  
  // Filter states
  const [searchSweet, setSearchSweet] = useState('');
  const [searchSavory, setSearchSavory] = useState('');
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importType, setImportType] = useState<'sweet'|'savory'|null>(null);
  
  // Mass price update state
  const [massUpdatePercent, setMassUpdatePercent] = useState<number | string>(10);

  // Confirm dialog state
  const [confirmDialog, setConfirmDialog] = useState<{ isOpen: boolean, title: string, message: string, onConfirm: () => void } | null>(null);

  // Drag and Drop state
  const [draggedSweetCat, setDraggedSweetCat] = useState<number | null>(null);
  const [draggedSweetItem, setDraggedSweetItem] = useState<{catIdx: number, itemIdx: number} | null>(null);
  const [draggedSavoryCat, setDraggedSavoryCat] = useState<number | null>(null);
  const [draggedSavoryVariant, setDraggedSavoryVariant] = useState<{catIdx: number, varIdx: number} | null>(null);

  // Accordion state
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({
    profil: true, promo: false, ongkir: false, jam: false, modal: false, admin: false, masal: false, libur: false
  });
  const toggleAccordion = (id: string) => setOpenAccordions(prev => ({...prev, [id]: !prev[id]}));

  // AI Generator state
  const [isGeneratingTitle, setIsGeneratingTitle] = useState(false);
  const [isGeneratingContent, setIsGeneratingContent] = useState(false);
  const [isGeneratingImageField, setIsGeneratingImageField] = useState(false);
  const [isImageLoading, setIsImageLoading] = useState(false);
  const [showAiImagePreview, setShowAiImagePreview] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");

  const generateDynamicTitle = async () => {
    setIsGeneratingTitle(true);
    const currentTitle = config.storeSettings.eventModalTitle?.trim();
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: currentTitle
            ? `Berikan 1 ide judul promosi BARU yang sangat kreatif dan BERBEDA gaya bahasanya dari judul ini: "${currentTitle}". Konteks tema: ${aiPrompt || 'Bebas'}. Singkat maksimal 6 kata. (Seed acak: ${Math.random().toString(36).substring(7)})`
            : `Buat 1 judul event/promo super menarik dan singkat (maksimal 5 kata) untuk toko martabak. Tema / Konteks: ${aiPrompt || 'Promo Spesial'}. Buat relevan dengan tema! (Seed acak: ${Math.random().toString(36).substring(7)})`,
          systemPrompt: "Kamu adalah copywriter jenius. Jawab HANYA dengan judul tanpa tanda kutip."
        })
      });
      const data = await res.json();
      if (data?.choices?.[0]?.message?.content) {
        updateStoreSetting('eventModalTitle', data.choices[0].message.content.replace(/["*]/g, ''));
      }
    } catch (e) {}
    setIsGeneratingTitle(false);
  };

  const generateDynamicContent = async () => {
    setIsGeneratingContent(true);
    const currentTitle = config.storeSettings.eventModalTitle?.trim();
    const currentContent = config.storeSettings.eventModalContent?.trim();
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: currentContent
            ? `Tulis ulang draf pesan ini dengan gaya bahasa yang SAMA SEKALI BERBEDA (lebih segar/memikat): "${currentContent}". (Konteks event: ${currentTitle || aiPrompt || 'Promo'}). Ajak mereka membeli. (Seed acak: ${Math.random().toString(36).substring(7)})`
            : `Buat 1 pesan promo singkat (2-3 kalimat) yang sangat memikat untuk toko martabak. Tema event: ${currentTitle || aiPrompt || 'Promo Spesial'}. Ajak pelanggan segera membeli. (Seed acak: ${Math.random().toString(36).substring(7)})`,
          systemPrompt: "Kamu adalah copywriter jenius. Jawab HANYA dengan pesan tanpa basa-basi."
        })
      });
      const data = await res.json();
      if (data?.choices?.[0]?.message?.content) {
        updateStoreSetting('eventModalContent', data.choices[0].message.content.replace(/["*]/g, ''));
      }
    } catch (e) {}
    setIsGeneratingContent(false);
  };

  const generateDynamicImage = async () => {
    setIsGeneratingImageField(true);
    const currentTitle = config.storeSettings.eventModalTitle?.trim();
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `Buat 1 prompt gambar (maksimal 20 kata, dalam bahasa Inggris) untuk banner toko. Tema Utama: ${aiPrompt || currentTitle || 'Menarik, menggugah selera'}. Gambar HARUS menonjolkan elemen tema ini secara dominan, dengan tambahan sedikit elemen makanan (pancake).`,
          systemPrompt: "Jawab HANYA dengan deskripsi bahasa Inggris, tanpa tanda kutip, tanpa basa-basi."
        })
      });
      const data = await res.json();
      if (data?.choices?.[0]?.message?.content) {
        let aiPromptStr = data.choices[0].message.content.replace(/["*]/g, '').trim();
        const safePrompt = encodeURIComponent(aiPromptStr);
        setShowAiImagePreview(true);
        updateStoreSetting('eventModalImage', `/api/image?prompt=${safePrompt}&model=${selectedImageModel}&width=800&height=400&seed=${Math.floor(Math.random()*1000000)}`);
      }
    } catch (e) {}
    setIsGeneratingImageField(false);
  };
  const [imageModels, setImageModels] = useState<any[]>([]);
  const [selectedImageModel, setSelectedImageModel] = useState("nanobanana");
  const [isGeneratingMaint, setIsGeneratingMaint] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      fetchConfig();
    }
  }, [isAuthenticated]);

  const fetchImageModels = async () => {
    try {
      const res = await fetch('https://gen.pollinations.ai/models');
      if (res.ok) {
        const data = await res.json();
        const imageOnly = data.filter((m: any) => m.type === 'image' || m.category === 'image');
        setImageModels(imageOnly.length > 0 ? imageOnly : data);
      } else {
        const resImg = await fetch('https://gen.pollinations.ai/image/models');
        if (resImg.ok) {
          const data = await resImg.json();
          setImageModels(data);
        }
      }
    } catch (e) {
      console.error('Failed to fetch image models', e);
    }
  };

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/config?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (!data.menuSweet) data.menuSweet = [];
        if (!data.menuSavory) data.menuSavory = [];
        if (!data.storeSettings) data.storeSettings = {};
        if (!data.storeSettings.holidays) data.storeSettings.holidays = [];
        setConfig(data);
      }
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setMessage({ type: 'error', text: 'Password diperlukan.' });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminPassword: password })
      });
      const result = await res.json();
      if (res.ok && result.success) {
        setIsAuthenticated(true);
        localStorage.setItem('mg_auth', JSON.stringify({ pass: password, expiresAt: Date.now() + 3600000 }));
        setMessage(null);
      } else {
        setMessage({ type: 'error', text: 'Password salah!' });
      }
    } catch (e) {
      setMessage({ type: 'error', text: 'Terjadi kesalahan jaringan.' });
    }
    setLoading(false);
  };

  const handleSave = async () => {
    if (!password) {
      setMessage({ type: 'error', text: 'Password diperlukan untuk menyimpan.' });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminPassword: password,
          configData: config
        })
      });
      const result = await res.json();
      if (res.ok && result.success) {
        setMessage({ type: 'success', text: 'Semua perubahan berhasil disimpan!' });
        setIsAuthenticated(true);
        // Refresh global store data behind the scenes so "Kembali ke Katalog" works instantly
        useAppStore.getState().fetchConfig();
      } else {
        setMessage({ type: 'error', text: result.error || 'Gagal menyimpan. Password salah?' });
      }
    } catch (e) {
      setMessage({ type: 'error', text: 'Terjadi kesalahan jaringan.' });
    }
    setSaving(false);
  };

  const updateStoreSetting = (key: string, value: any) => {
    if (key === 'eventModalImage') {
      setIsImageLoading(true);
    }
    setConfig({
      ...config,
      storeSettings: {
        ...config.storeSettings,
        [key]: value
      }
    });
  };

  // HOLIDAY MANAGEMENT
  const addHoliday = () => {
    const newHolidays = [...(config.storeSettings.holidays || []), { start: "2026-01-01", end: "2026-01-01" }];
    updateStoreSetting('holidays', newHolidays);
  };

  const updateHoliday = (index: number, field: 'start' | 'end', val: string) => {
    const newHolidays = [...config.storeSettings.holidays];
    newHolidays[index] = { ...newHolidays[index], [field]: val };
    updateStoreSetting('holidays', newHolidays);
  };

  const removeHoliday = (index: number) => {
    const newHolidays = config.storeSettings.holidays.filter((_: any, i: number) => i !== index);
    updateStoreSetting('holidays', newHolidays);
  };


  // CSV EXPORT
  const exportCSV = (type: 'sweet' | 'savory') => {
    let csv = '';
    if (type === 'sweet') {
      csv = Papa.unparse(
        config.menuSweet.flatMap((cat: any) => 
          cat.items.map((item: any) => ({
            Kategori: cat.category,
            Nama: item.name,
            Harga: item.price,
            Deskripsi: item.description || ''
          }))
        )
      );
    } else {
      csv = Papa.unparse(
        config.menuSavory.flatMap((cat: any) => 
          cat.variants.flatMap((variant: any) =>
            variant.prices.map((p: any) => ({
              Kategori: cat.title,
              Tipe: variant.type,
              Telor: p.qty,
              Harga: p.price
            }))
          )
        )
      );
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `martabak_menu_${type}.csv`;
    link.click();
  };

  // CSV IMPORT
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !importType) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const data = results.data as any[];
        const newConfig = { ...config };

        if (importType === 'sweet') {
          const map = new Map<string, any>();
          data.forEach(row => {
            if (!map.has(row.Kategori)) map.set(row.Kategori, { category: row.Kategori, items: [] });
            map.get(row.Kategori).items.push({
              name: row.Nama,
              price: row.Harga ? parseInt(row.Harga) : 0,
              description: row.Deskripsi || ''
            });
          });
          newConfig.menuSweet = Array.from(map.values());
        } else {
          const catMap = new Map<string, any>();
          data.forEach(row => {
            if (!catMap.has(row.Kategori)) catMap.set(row.Kategori, { title: row.Kategori, variants: [] });
            const cat = catMap.get(row.Kategori);
            let varObj = cat.variants.find((v: any) => v.type === row.Tipe);
            if (!varObj) {
              varObj = { type: row.Tipe, prices: [] };
              cat.variants.push(varObj);
            }
            varObj.prices.push({
              qty: parseInt(row.Telor),
              price: row.Harga ? parseInt(row.Harga) : 0
            });
          });
          newConfig.menuSavory = Array.from(catMap.values());
        }

        setConfig(newConfig);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setImportType(null);
        setMessage({ type: 'success', text: `Data CSV berhasil di-import!` });
      }
    });
  };

  const handleMassUpdate = (target: 'sweet' | 'savory' | 'all') => {
    if (massUpdatePercent === 0 || massUpdatePercent === '') return;
    const multiplier = 1 + (Number(massUpdatePercent) / 100);
    const newConfig = { ...config };
    
    if (target === 'sweet' || target === 'all') {
      newConfig.menuSweet = newConfig.menuSweet.map((cat: any) => ({
        ...cat,
        items: cat.items.map((item: any) => ({
          ...item,
          price: item.price ? Math.round(item.price * multiplier) : item.price
        }))
      }));
    }
    
    if (target === 'savory' || target === 'all') {
      newConfig.menuSavory = newConfig.menuSavory.map((cat: any) => ({
        ...cat,
        variants: cat.variants.map((v: any) => ({
          ...v,
          prices: v.prices.map((p: any) => ({
            ...p,
            price: p.price ? Math.round(p.price * multiplier) : p.price
          }))
        }))
      }));
    }
    
    setConfig(newConfig);
    setMessage({ type: 'success', text: `Berhasil mengubah harga ${target === 'all' ? 'semua menu' : target === 'sweet' ? 'terang bulan' : 'martabak telor'} sebesar ${massUpdatePercent}%. Jangan lupa klik Simpan Pengaturan.` });
  };

  const handleResetToDefault = (target: 'sweet' | 'savory' | 'all') => {
    const newConfig = { ...config };
    if (target === 'sweet' || target === 'all') {
      newConfig.menuSweet = JSON.parse(JSON.stringify(MENU_SWEET));
      newConfig.addonsSweet = JSON.parse(JSON.stringify(ADDONS_SWEET));
    }
    if (target === 'savory' || target === 'all') {
      newConfig.menuSavory = JSON.parse(JSON.stringify(MENU_SAVORY));
      newConfig.addonsSavory = JSON.parse(JSON.stringify(ADDONS_SAVORY));
    }
    if (target === 'all') {
      newConfig.storeSettings = { ...newConfig.storeSettings, activePromoPercent: 10 };
    }
    setConfig(newConfig);
    setMessage({ type: 'success', text: `Berhasil mereset harga ${target === 'all' ? 'semua menu' : target === 'sweet' ? 'terang bulan' : 'martabak telor'} ke bawaan pabrik. Jangan lupa klik Simpan Pengaturan.` });
  };

  // SWEET MANAGEMENT
  const addSweetCategory = () => {
    setConfig({ ...config, menuSweet: [{ category: 'Kategori Baru', items: [] }, ...config.menuSweet] });
  };
  const removeSweetCategory = (idx: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Hapus Kategori',
      message: 'Yakin ingin menghapus kategori ini beserta semua menunya?',
      onConfirm: () => {
        const newMenu = config.menuSweet.filter((_: any, i: number) => i !== idx);
        setConfig({ ...config, menuSweet: newMenu });
        setConfirmDialog(null);
      }
    });
  };
  const addSweetItem = (catIdx: number) => {
    const newMenu = [...config.menuSweet];
    newMenu[catIdx].items.push({ name: 'Menu Baru', price: '' });
    setConfig({ ...config, menuSweet: newMenu });
  };
  const removeSweetItem = (catIdx: number, itemIdx: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Hapus Menu',
      message: 'Yakin ingin menghapus menu ini?',
      onConfirm: () => {
        const newMenu = [...config.menuSweet];
        newMenu[catIdx].items.splice(itemIdx, 1);
        setConfig({ ...config, menuSweet: newMenu });
        setConfirmDialog(null);
      }
    });
  };

  const toggleSweetBestSeller = (catIdx: number, itemIdx: number) => {
    const newMenu = [...config.menuSweet];
    newMenu[catIdx].items[itemIdx].isBestSeller = !newMenu[catIdx].items[itemIdx].isBestSeller;
    setConfig({ ...config, menuSweet: newMenu });
  };

  // Drag and drop handlers - Sweet
  const handleSweetCatDrop = (idx: number) => {
    if (draggedSweetCat !== null && draggedSweetCat !== idx && searchSweet === '') {
      const newMenu = [...config.menuSweet];
      const draggedItem = newMenu.splice(draggedSweetCat, 1)[0];
      newMenu.splice(idx, 0, draggedItem);
      setConfig({ ...config, menuSweet: newMenu });
    }
    setDraggedSweetCat(null);
  };

  const handleSweetItemDrop = (catIdx: number, itemIdx: number) => {
    if (draggedSweetItem !== null && searchSweet === '') {
      if (draggedSweetItem.catIdx === catIdx && draggedSweetItem.itemIdx === itemIdx) {
        setDraggedSweetItem(null);
        return;
      }
      const newMenu = [...config.menuSweet];
      const draggedItem = newMenu[draggedSweetItem.catIdx].items.splice(draggedSweetItem.itemIdx, 1)[0];
      newMenu[catIdx].items.splice(itemIdx, 0, draggedItem);
      setConfig({ ...config, menuSweet: newMenu });
    }
    setDraggedSweetItem(null);
  };

  // SAVORY MANAGEMENT
  const addSavoryCategory = () => {
    setConfig({ ...config, menuSavory: [{ title: 'Kategori Baru', variants: [] }, ...config.menuSavory] });
  };
  const removeSavoryCategory = (idx: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Hapus Kategori',
      message: 'Yakin ingin menghapus kategori ini beserta semua variannya?',
      onConfirm: () => {
        const newMenu = config.menuSavory.filter((_: any, i: number) => i !== idx);
        setConfig({ ...config, menuSavory: newMenu });
        setConfirmDialog(null);
      }
    });
  };
  const addSavoryVariant = (catIdx: number) => {
    const newMenu = [...config.menuSavory];
    newMenu[catIdx].variants.push({ type: 'Varian Baru', prices: [{ qty: 1, price: '' }] });
    setConfig({ ...config, menuSavory: newMenu });
  };
  const removeSavoryVariant = (catIdx: number, varIdx: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Hapus Varian',
      message: 'Yakin ingin menghapus varian ini?',
      onConfirm: () => {
        const newMenu = [...config.menuSavory];
        newMenu[catIdx].variants = newMenu[catIdx].variants.filter((_: any, i: number) => i !== varIdx);
        setConfig({ ...config, menuSavory: newMenu });
        setConfirmDialog(null);
      }
    });
  };
  const addSavoryPrice = (catIdx: number, varIdx: number) => {
    const newMenu = [...config.menuSavory];
    newMenu[catIdx].variants[varIdx].prices.push({ qty: 2, price: '' });
    setConfig({ ...config, menuSavory: newMenu });
  };
  const removeSavoryPrice = (catIdx: number, varIdx: number, priceIdx: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Hapus Harga',
      message: 'Yakin ingin menghapus harga ini?',
      onConfirm: () => {
        const newMenu = [...config.menuSavory];
        newMenu[catIdx].variants[varIdx].prices = newMenu[catIdx].variants[varIdx].prices.filter((_: any, i: number) => i !== priceIdx);
        setConfig({ ...config, menuSavory: newMenu });
        setConfirmDialog(null);
      }
    });
  };

  // Drag and drop handlers - Savory
  const handleSavoryCatDrop = (idx: number) => {
    if (draggedSavoryCat !== null && draggedSavoryCat !== idx && searchSavory === '') {
      const newMenu = [...config.menuSavory];
      const draggedItem = newMenu.splice(draggedSavoryCat, 1)[0];
      newMenu.splice(idx, 0, draggedItem);
      setConfig({ ...config, menuSavory: newMenu });
    }
    setDraggedSavoryCat(null);
  };

  const handleSavoryVariantDrop = (catIdx: number, varIdx: number) => {
    if (draggedSavoryVariant !== null && searchSavory === '') {
      if (draggedSavoryVariant.catIdx === catIdx && draggedSavoryVariant.varIdx === varIdx) {
        setDraggedSavoryVariant(null);
        return;
      }
      const newMenu = [...config.menuSavory];
      const draggedItem = newMenu[draggedSavoryVariant.catIdx].variants.splice(draggedSavoryVariant.varIdx, 1)[0];
      newMenu[catIdx].variants.splice(varIdx, 0, draggedItem);
      setConfig({ ...config, menuSavory: newMenu });
    }
    setDraggedSavoryVariant(null);
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-brand-yellow/10 dark:bg-zinc-900 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-brand-black p-8 md:p-12 rounded-[2rem] shadow-2xl max-w-md w-full border border-black/5 dark:border-white/10 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-2 bg-brand-orange"></div>
          
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-brand-orange/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <Lock className="w-8 h-8 text-brand-orange" />
            </div>
            <h1 className="text-3xl font-black uppercase tracking-tight">Admin<span className="text-brand-orange">Panel</span></h1>
            <p className="opacity-60 mt-2 font-medium">Silakan masukkan password admin untuk melanjutkan.</p>
          </div>

          <AnimatePresence>
            {message && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`p-4 rounded-xl mb-6 font-bold text-center text-sm ${message.type === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                {message.text}
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleLogin} className="space-y-6">
            <div className="relative">
              <input 
                type={showPassword ? "text" : "password"} 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan Password"
                className="w-full bg-black/5 dark:bg-white/5 border border-transparent focus:border-brand-orange/50 rounded-xl p-4 pr-12 font-bold focus:outline-none transition-all"
              />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-brand-orange transition-colors cursor-pointer">
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
            <button type="submit" disabled={loading || !password} className="w-full bg-brand-orange text-white py-4 rounded-xl font-bold uppercase tracking-wider hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer">
              {loading ? 'Memeriksa...' : 'Login Ke Dashboard'}
            </button>
          </form>
          
          <button onClick={() => navigate('/')} className="w-full mt-6 flex items-center justify-center gap-2 text-sm font-bold opacity-50 hover:opacity-100 transition-opacity cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Kembali ke Katalog
          </button>
        </div>
      </div>
    );
  }

  if (loading || !config) {
    return (
      <div className="min-h-screen bg-brand-yellow/10 dark:bg-zinc-900 flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-brand-orange border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  // Filters
  const filteredSweet = config.menuSweet.map((cat: any) => ({
    ...cat,
    items: cat.items.filter((item: any) => item.name.toLowerCase().includes(searchSweet.toLowerCase()))
  })).filter((cat: any) => cat.items.length > 0 || cat.category.toLowerCase().includes(searchSweet.toLowerCase()));

  const filteredSavory = config.menuSavory.map((cat: any) => ({
    ...cat,
    variants: cat.variants.filter((v: any) => v.type.toLowerCase().includes(searchSavory.toLowerCase()) || cat.title.toLowerCase().includes(searchSavory.toLowerCase()))
  })).filter((cat: any) => cat.variants.length > 0 || cat.title.toLowerCase().includes(searchSavory.toLowerCase()));

  return (
    <div className="min-h-screen bg-brand-yellow/10 dark:bg-zinc-900 pt-20 pb-24 px-4 md:px-8 text-brand-black dark:text-brand-yellow font-sans">
      <input type="file" accept=".csv" ref={fileInputRef} className="hidden" onChange={handleFileChange} />
      
      <div className="max-w-5xl mx-auto relative z-10">
        
        {/* Header & Notifications */}
        <AnimatePresence>
          {message && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.9 }}
              className={`fixed top-6 right-6 px-5 py-4 rounded-2xl shadow-2xl z-[999] flex items-center gap-4 font-bold border-l-4 bg-white dark:bg-zinc-800 text-brand-black dark:text-white border-y border-r border-black/5 dark:border-white/5 ${
                message.type === 'success' ? 'border-l-green-500' : 'border-l-red-500'
              }`}
            >
              {message.type === 'success' ? (
                <div className="p-2 bg-green-500/10 rounded-xl">
                  <CheckCircle2 className="w-5 h-5 text-green-500" />
                </div>
              ) : (
                <div className="p-2 bg-red-500/10 rounded-xl">
                  <AlertCircle className="w-5 h-5 text-red-500" />
                </div>
              )}
              <span className="text-sm">{message.text}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col md:flex-row justify-between items-center mb-10 gap-6">
          <div className="flex items-center gap-4 cursor-pointer hover:opacity-80 transition-opacity" onClick={() => navigate('/')}>
            <div className="bg-brand-orange text-white p-3 rounded-2xl">
              <ArrowLeft className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-3xl md:text-4xl font-black uppercase tracking-tight">Admin<span className="text-brand-orange">Panel</span></h1>
              <p className="font-medium opacity-60">Kelola Menu & Pengaturan</p>
            </div>
          </div>
          
          <div className="flex items-center">
            <button onClick={() => {setIsAuthenticated(false); setPassword(''); localStorage.removeItem('mg_auth');}} className="bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 text-brand-black dark:text-brand-yellow px-6 py-3 rounded-full font-bold transition-all flex items-center justify-center gap-2 cursor-pointer text-sm">
              <Lock className="w-4 h-4" />
              Logout
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2 p-2 bg-white/40 dark:bg-black/20 rounded-2xl border border-black/5 dark:border-white/5 mb-8">
          <button 
            onClick={() => setActiveTab('overview')}
            className={`flex-1 min-w-[120px] px-4 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${activeTab === 'overview' ? 'bg-white dark:bg-brand-black shadow-md text-brand-orange scale-[1.02]' : 'opacity-60 hover:bg-white/50 dark:hover:bg-white/5 hover:opacity-100'}`}
          >
            <LayoutDashboard className="w-5 h-5" />
            Ringkasan
          </button>
          <button 
            onClick={() => setActiveTab('umum')}
            className={`flex-1 min-w-[120px] px-4 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${activeTab === 'umum' ? 'bg-white dark:bg-brand-black shadow-md text-brand-orange scale-[1.02]' : 'opacity-60 hover:bg-white/50 dark:hover:bg-white/5 hover:opacity-100'}`}
          >
            <Settings className="w-5 h-5" />
            Umum
          </button>
          <button 
            onClick={() => setActiveTab('sweet')}
            className={`flex-1 min-w-[120px] px-4 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${activeTab === 'sweet' ? 'bg-white dark:bg-brand-black shadow-md text-brand-orange scale-[1.02]' : 'opacity-60 hover:bg-white/50 dark:hover:bg-white/5 hover:opacity-100'}`}
          >
            <Pizza className="w-5 h-5" />
            Terang Bulan
          </button>
          <button 
            onClick={() => setActiveTab('savory')}
            className={`flex-1 min-w-[120px] px-4 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${activeTab === 'savory' ? 'bg-white dark:bg-brand-black shadow-md text-brand-orange scale-[1.02]' : 'opacity-60 hover:bg-white/50 dark:hover:bg-white/5 hover:opacity-100'}`}
          >
            <EggFried className="w-5 h-5" />
            Martabak Telor
          </button>
          <button 
            onClick={() => setActiveTab('addons')}
            className={`flex-1 min-w-[120px] px-4 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${activeTab === 'addons' ? 'bg-white dark:bg-brand-black shadow-md text-brand-orange scale-[1.02]' : 'opacity-60 hover:bg-white/50 dark:hover:bg-white/5 hover:opacity-100'}`}
          >
            <Plus className="w-5 h-5" />
            Addons
          </button>
          <button 
            onClick={() => setActiveTab('voucher')}
            className={`flex-1 min-w-[120px] px-4 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${activeTab === 'voucher' ? 'bg-white dark:bg-brand-black shadow-md text-brand-orange scale-[1.02]' : 'opacity-60 hover:bg-white/50 dark:hover:bg-white/5 hover:opacity-100'}`}
          >
            <Ticket className="w-5 h-5" />
            Voucher
          </button>
        </div>

        {/* Content Area */}
        <div className="bg-white dark:bg-brand-black rounded-[2rem] p-6 md:p-10 shadow-lg border border-black/5 dark:border-white/10 relative">
          
          {activeTab === 'overview' && (
            <motion.div initial={{opacity:0, y:10}} animate={{opacity:1, y:0}} transition={{duration:0.3}}>
              <div className="mb-8">
                <h2 className="text-2xl font-black uppercase flex items-center gap-3">
                  <span className="w-2 h-8 bg-brand-orange rounded-full"></span>
                  Ringkasan Toko
                </h2>
                <p className="opacity-60 font-medium mt-2">Ringkasan status toko dan statistik menu saat ini.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                <div className="bg-white/50 dark:bg-white/5 p-6 rounded-2xl border border-black/5 dark:border-white/5 shadow-sm flex flex-col gap-2">
                  <div className="w-10 h-10 rounded-full bg-brand-orange/10 text-brand-orange flex justify-center items-center mb-2">
                    <Pizza className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold opacity-60">Total Terang Bulan</span>
                  <span className="text-3xl font-black">{config.menuSweet?.reduce((acc: number, cat: any) => acc + (cat.items?.length || 0), 0) || 0} Menu</span>
                </div>
                
                <div className="bg-white/50 dark:bg-white/5 p-6 rounded-2xl border border-black/5 dark:border-white/5 shadow-sm flex flex-col gap-2">
                  <div className="w-10 h-10 rounded-full bg-brand-orange/10 text-brand-orange flex justify-center items-center mb-2">
                    <EggFried className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold opacity-60">Total Martabak Telor</span>
                  <span className="text-3xl font-black">{config.menuSavory?.reduce((acc: number, cat: any) => acc + (cat.variants?.reduce((varAcc: number, v: any) => varAcc + (v.prices?.length || 0), 0) || 0), 0) || 0} Varian</span>
                </div>

                <div className="bg-white/50 dark:bg-white/5 p-6 rounded-2xl border border-black/5 dark:border-white/5 shadow-sm flex flex-col gap-2">
                  <div className="w-10 h-10 rounded-full bg-brand-orange/10 text-brand-orange flex justify-center items-center mb-2">
                    <Settings className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold opacity-60">Jam Operasional</span>
                  <span className="text-xl font-black">
                    {(() => {
                      const todayIdx = new Date().getDay();
                      const todaySettings = config.storeSettings?.dailyHours?.find((h: any) => h.day === todayIdx);
                      const displayOpen = todaySettings?.open || config.storeSettings?.openHour || "15:00";
                      const displayClose = todaySettings?.close || config.storeSettings?.closeHour || "23:00";
                      return `${displayOpen} - ${displayClose} WIB`;
                    })()}
                  </span>
                </div>

                <div className="bg-white/50 dark:bg-white/5 p-6 rounded-2xl border border-black/5 dark:border-white/5 shadow-sm flex flex-col gap-2">
                  <div className="w-10 h-10 rounded-full bg-brand-orange/10 text-brand-orange flex justify-center items-center mb-2">
                    <AlertCircle className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-bold opacity-60">Status Toko Saat Ini</span>
                  <span className="text-xl font-black flex items-center gap-2">
                    {(() => {
                      const now = new Date();
                      const dateString = now.toISOString().split('T')[0];
                      const hour = now.getHours();
                      const holidays = config.storeSettings?.holidays || [];
                      const isEmergencyClosed = config.storeSettings?.isEmergencyClosed;
                      const openTimeStr = String(config.storeSettings?.openHour || "15:00");
                      const closeTimeStr = String(config.storeSettings?.closeHour || "23:00");
                      const [oH, oM] = openTimeStr.split(':').map(Number);
                      const [cH, cM] = closeTimeStr.split(':').map(Number);
                      
                      const currentMins = hour * 60 + now.getMinutes();
                      const openMins = (oH || 0) * 60 + (oM || 0);
                      const closeMins = (cH || 0) * 60 + (cM || 0);

                      const isHoliday = holidays.some((h: any) => h === dateString);
                      
                      let isOpen = false;
                      if (closeMins < openMins) {
                        isOpen = !isHoliday && !isEmergencyClosed && (currentMins >= openMins || currentMins < closeMins);
                      } else {
                        isOpen = !isHoliday && !isEmergencyClosed && (currentMins >= openMins && currentMins < closeMins);
                      }

                      if (isEmergencyClosed) return <><span className="w-3 h-3 rounded-full bg-red-500"></span>Tutup Darurat</>;
                      if (isHoliday) return <><span className="w-3 h-3 rounded-full bg-gray-500"></span>Libur</>;
                      if (isOpen) return <><span className="w-3 h-3 rounded-full bg-green-500"></span>Buka</>;
                      return <><span className="w-3 h-3 rounded-full bg-orange-500"></span>Tutup (Luar Jam Kerja)</>;
                    })()}
                  </span>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'umum' && (
            <motion.div initial={{opacity:0, y:10}} animate={{opacity:1, y:0}} transition={{duration:0.3}}>
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-8 gap-4">
                <h2 className="text-2xl font-black uppercase flex items-center gap-3">
                  <span className="w-2 h-8 bg-brand-orange rounded-full"></span>
                  Pengaturan Toko
                </h2>
                <button onClick={handleSave} disabled={saving || !password} className="bg-brand-orange text-white px-8 py-4 rounded-xl font-black uppercase tracking-wider shadow-lg hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50 w-full md:w-auto flex items-center justify-center gap-2 cursor-pointer">
                  <Save className="w-5 h-5" />
                  {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
                </button>
              </div>
              
              <div className="flex flex-col gap-4 mb-8">
                {/* Tutup Toko Manual */}
                <div className="bg-white/50 dark:bg-white/5 p-6 rounded-2xl border border-red-500/50 shadow-sm flex items-center justify-between gap-4">
                  <div>
                    <h4 className="text-base font-bold uppercase text-red-600 dark:text-red-400">Tutup Toko Manual</h4>
                    <p className="text-sm opacity-70">Aktifkan untuk menutup toko secara manual sekarang juga tanpa memengaruhi jam operasional.</p>
                    {config.storeSettings.isStoreClosed && (
                      <p className="text-sm font-bold text-red-600 mt-1">Toko sedang DITUTUP MANUAL.</p>
                    )}
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={config.storeSettings.isStoreClosed ?? false}
                      onChange={(e) => updateStoreSetting('isStoreClosed', e.target.checked)}
                    />
                    <div className="w-14 h-7 bg-black/20 peer-focus:outline-none rounded-full peer dark:bg-white/10 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-red-500"></div>
                  </label>
                </div>

                {/* Jam Operasional Harian */}
                <div className="bg-yellow-50/50 dark:bg-yellow-900/10 rounded-2xl shadow-sm border border-transparent hover:border-yellow-500/30 transition-all overflow-hidden">
                  <button onClick={() => toggleAccordion('jam')} className="w-full p-6 flex justify-between items-center text-left">
                    <span className="text-sm font-bold uppercase opacity-80">Jam Operasional Harian</span>
                    <ChevronDown className={`w-5 h-5 opacity-50 transition-transform ${openAccordions['jam'] ? 'rotate-180' : ''}`} />
                  </button>
                  <AnimatePresence>
                    {openAccordions['jam'] && (
                      <motion.div initial={{height: 0, opacity: 0}} animate={{height: 'auto', opacity: 1}} exit={{height: 0, opacity: 0}} className="px-6 pb-6 overflow-hidden">
                        <div className="flex flex-col gap-3 pt-4 border-t border-black/5 dark:border-white/5">
                          {['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((dayName, dayIndex) => {
                            const defaultHours = config.storeSettings.dailyHours || [];
                            const daySettings = defaultHours.find((h: any) => h.day === dayIndex) || { day: dayIndex, open: config.storeSettings.openHour || "15:00", close: config.storeSettings.closeHour || "23:00", isClosed: false };
                            
                            const updateDay = (field: string, value: any) => {
                              const newHours = [...(config.storeSettings.dailyHours || Array.from({length: 7}).map((_, i) => ({ day: i, open: config.storeSettings.openHour || "15:00", close: config.storeSettings.closeHour || "23:00", isClosed: false })))];
                              const idx = newHours.findIndex(h => h.day === dayIndex);
                              if (idx !== -1) {
                                newHours[idx] = { ...newHours[idx], [field]: value };
                              } else {
                                newHours.push({ ...daySettings, [field]: value });
                              }
                              updateStoreSetting('dailyHours', newHours);
                            };

                            return (
                              <div key={dayIndex} className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-4 bg-white/50 dark:bg-black/20 rounded-xl border border-black/5 dark:border-white/5 hover:border-brand-orange/50 transition-colors">
                                <div className="flex items-center gap-3 w-32">
                                  <span className="font-bold text-lg">{dayName}</span>
                                </div>
                                <div className="flex items-center gap-3 flex-wrap">
                                  <label className="flex items-center gap-2 cursor-pointer bg-black/5 dark:bg-white/5 px-3 py-1.5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 transition-colors">
                                    <input type="checkbox" checked={Boolean(daySettings.isClosed)} onChange={e => updateDay('isClosed', e.target.checked)} className="w-5 h-5 rounded accent-brand-orange cursor-pointer" />
                                    <span className="font-bold opacity-80 text-sm">Libur</span>
                                  </label>
                                  
                                  {!daySettings.isClosed && (
                                    <div className="flex items-center gap-2">
                                      <div className="flex items-center gap-1 bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-2 py-1">
                                        <select 
                                          value={(daySettings.open ?? "15:00").split(':')[0]}
                                          onChange={(e) => updateDay('open', `${e.target.value}:${(daySettings.open ?? "15:00").split(':')[1]}`)}
                                          className="bg-transparent font-bold focus:outline-none text-center cursor-pointer hover:text-brand-orange appearance-none"
                                        >
                                          {Array.from({length: 24}).map((_, i) => <option className="text-black" key={i} value={i.toString().padStart(2, '0')}>{i.toString().padStart(2, '0')}</option>)}
                                        </select>
                                        <span className="font-bold opacity-50">:</span>
                                        <select 
                                          value={(daySettings.open ?? "15:00").split(':')[1]}
                                          onChange={(e) => updateDay('open', `${(daySettings.open ?? "15:00").split(':')[0]}:${e.target.value}`)}
                                          className="bg-transparent font-bold focus:outline-none text-center cursor-pointer hover:text-brand-orange appearance-none"
                                        >
                                          {Array.from({length: 60}).map((_, i) => <option className="text-black" key={i} value={i.toString().padStart(2, '0')}>{i.toString().padStart(2, '0')}</option>)}
                                        </select>
                                      </div>
                                      <span className="font-bold opacity-50">-</span>
                                      <div className="flex items-center gap-1 bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-2 py-1">
                                        <select 
                                          value={(daySettings.close ?? "23:00").split(':')[0]}
                                          onChange={(e) => updateDay('close', `${e.target.value}:${(daySettings.close ?? "23:00").split(':')[1]}`)}
                                          className="bg-transparent font-bold focus:outline-none text-center cursor-pointer hover:text-brand-orange appearance-none"
                                        >
                                          {Array.from({length: 24}).map((_, i) => <option className="text-black" key={i} value={i.toString().padStart(2, '0')}>{i.toString().padStart(2, '0')}</option>)}
                                        </select>
                                        <span className="font-bold opacity-50">:</span>
                                        <select 
                                          value={(daySettings.close ?? "23:00").split(':')[1]}
                                          onChange={(e) => updateDay('close', `${(daySettings.close ?? "23:00").split(':')[0]}:${e.target.value}`)}
                                          className="bg-transparent font-bold focus:outline-none text-center cursor-pointer hover:text-brand-orange appearance-none"
                                        >
                                          {Array.from({length: 60}).map((_, i) => <option className="text-black" key={i} value={i.toString().padStart(2, '0')}>{i.toString().padStart(2, '0')}</option>)}
                                        </select>
                                      </div>
                                      <span className="font-bold opacity-50 text-sm hidden md:inline-block">WIB</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Store Profile Settings */}
                <div className="bg-blue-50/50 dark:bg-blue-900/10 rounded-2xl shadow-sm border border-transparent hover:border-blue-500/30 transition-all overflow-hidden">
                  <button onClick={() => toggleAccordion('profil')} className="w-full p-6 flex justify-between items-center text-left">
                    <span className="text-sm font-bold uppercase opacity-80">Profil & Kontak Toko</span>
                    <ChevronDown className={`w-5 h-5 opacity-50 transition-transform ${openAccordions['profil'] ? 'rotate-180' : ''}`} />
                  </button>
                  <AnimatePresence>
                    {openAccordions['profil'] && (
                      <motion.div initial={{height: 0, opacity: 0}} animate={{height: 'auto', opacity: 1}} exit={{height: 0, opacity: 0}} className="px-6 pb-6 overflow-hidden">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-black/5 dark:border-white/5">
                          <div>
                            <label className="block text-xs font-bold mb-2 opacity-70">Nama Toko</label>
                            <input 
                              type="text" 
                              value={config.storeSettings.storeName || ''}
                              onChange={(e) => updateStoreSetting('storeName', e.target.value)}
                              className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all"
                              placeholder="Contoh: Martabak Gresik"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold mb-2 opacity-70">Nomor WhatsApp</label>
                            <input 
                              type="text" 
                              value={config.storeSettings.storePhone || ''}
                              onChange={(e) => updateStoreSetting('storePhone', e.target.value)}
                              className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all"
                              placeholder="Contoh: 6281234567890"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-xs font-bold mb-2 opacity-70">Alamat Lengkap</label>
                            <textarea 
                              value={config.storeSettings.storeAddress || ''}
                              onChange={(e) => updateStoreSetting('storeAddress', e.target.value)}
                              className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all"
                              placeholder="Masukkan alamat lengkap toko..."
                              rows={3}
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-xs font-bold mb-2 opacity-70">URL Logo Toko</label>
                            <input 
                              type="text" 
                              value={config.storeSettings.storeLogo || ''}
                              onChange={(e) => updateStoreSetting('storeLogo', e.target.value)}
                              className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all"
                              placeholder="/logo.webp atau https://..."
                            />
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Promo Setting */}
                <div className="bg-green-50/50 dark:bg-green-900/10 rounded-2xl shadow-sm border border-transparent hover:border-green-500/30 transition-all overflow-hidden">
                  <button onClick={() => toggleAccordion('promo')} className="w-full p-6 flex justify-between items-center text-left">
                    <span className="text-sm font-bold uppercase opacity-80">Pengaturan Promo Banner</span>
                    <ChevronDown className={`w-5 h-5 opacity-50 transition-transform ${openAccordions['promo'] ? 'rotate-180' : ''}`} />
                  </button>
                  <AnimatePresence>
                    {openAccordions['promo'] && (
                      <motion.div initial={{height: 0, opacity: 0}} animate={{height: 'auto', opacity: 1}} exit={{height: 0, opacity: 0}} className="px-6 pb-6 overflow-hidden">
                        <div className="flex flex-col md:flex-row gap-4 pt-2 border-t border-black/5 dark:border-white/5">
                          <div className="flex-1">
                            <label className="block text-xs font-bold mb-2 opacity-70">Kode Promo (Kosongkan untuk menonaktifkan banner)</label>
                            <input 
                              type="text" 
                              value={config.storeSettings.activePromoCode || ''}
                              onChange={(e) => updateStoreSetting('activePromoCode', e.target.value)}
                              className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all uppercase"
                              placeholder="Contoh: MARTABAKBARU"
                            />
                          </div>
                          <div className="w-full md:w-1/4">
                            <label className="block text-xs font-bold mb-2 opacity-70">Diskon (%)</label>
                            <div className="relative">
                              <input 
                                type="number" 
                                min="0" max="100"
                                value={config.storeSettings.activePromoPercent || ''}
                                onChange={(e) => updateStoreSetting('activePromoPercent', e.target.value === '' ? 0 : Number(e.target.value))}
                                className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all"
                                placeholder="0"
                              />
                              <span className="absolute right-4 top-1/2 -translate-y-1/2 font-bold opacity-50">%</span>
                            </div>
                          </div>
                        </div>
                        
                        <div className="flex flex-col md:flex-row gap-4 pt-4 mt-2 border-t border-black/5 dark:border-white/5">
                          <div className="flex-1">
                            <label className="block text-xs font-bold mb-2 opacity-70">Waktu Mulai Promo (Opsional)</label>
                            <input 
                              type="datetime-local" 
                              value={config.storeSettings.promoStartAt || ''}
                              onChange={(e) => updateStoreSetting('promoStartAt', e.target.value)}
                              className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all"
                            />
                          </div>
                          <div className="flex-1">
                            <label className="block text-xs font-bold mb-2 opacity-70">Waktu Berakhir Promo (Opsional)</label>
                            <input 
                              type="datetime-local" 
                              value={config.storeSettings.promoEndAt || ''}
                              onChange={(e) => updateStoreSetting('promoEndAt', e.target.value)}
                              className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all"
                            />
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Tutup Darurat (Maintenance) */}
                <div className="p-6 bg-white/50 dark:bg-white/5 rounded-2xl shadow-sm border border-transparent hover:border-brand-orange/30 transition-all md:col-span-2 mt-4 mb-4 border-l-4 border-l-red-500">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="font-bold text-lg text-red-600 dark:text-red-400">Mode Tutup Darurat / Maintenance</h3>
                      <p className="text-sm opacity-70 mt-1">Aktifkan ini jika toko harus ditutup mendadak (misalnya bahan habis atau sistem maintenance). Mode ini akan memblokir semua akses pengunjung.</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input 
                        type="checkbox" 
                        className="sr-only peer"
                        checked={config.storeSettings.isEmergencyClosed ? true : false}
                        onChange={(e) => updateStoreSetting('isEmergencyClosed', e.target.checked ? 1 : 0)}
                      />
                      <div className="w-14 h-7 bg-black/20 peer-focus:outline-none rounded-full peer dark:bg-white/10 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-red-500"></div>
                    </label>
                  </div>
                  
                  {config.storeSettings.isEmergencyClosed ? (
                    <div className="mt-4 pt-4 border-t border-black/10 dark:border-white/10 animate-fade-in flex flex-col gap-4">
                      <div>
                        <label className="block text-sm font-bold mb-2 opacity-80">Kapan Aktif Kembali?</label>
                        <div className="relative group">
                          <DatePicker
                            selected={config.storeSettings.maintenanceEndTime ? parseISO(config.storeSettings.maintenanceEndTime) : null}
                            onChange={(date) => updateStoreSetting('maintenanceEndTime', date ? format(date, "yyyy-MM-dd'T'HH:mm") : '')}
                            showTimeSelect
                            timeFormat="HH:mm"
                            timeIntervals={15}
                            dateFormat="d MMMM yyyy, HH:mm"
                            locale="id"
                            placeholderText="Pilih tanggal & waktu..."
                            className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl pl-11 pr-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-red-500/50 transition-all dark:[color-scheme:dark]"
                          />
                          <Calendar className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 opacity-50 group-hover:opacity-100 transition-opacity pointer-events-none z-10" />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between items-center mb-2">
                          <label className="block text-sm font-bold opacity-80">URL Icon / Logo Maintenance</label>
                        </div>
                        <input 
                          type="text"
                          value={config.storeSettings.maintenanceLogo || ''}
                          onChange={(e) => updateStoreSetting('maintenanceLogo', e.target.value)}
                          className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 mb-2 font-medium focus:outline-none focus:ring-2 focus:ring-red-500/50 transition-all"
                          placeholder="Kosongkan untuk menggunakan Logo Toko utama"
                        />
                        <div className="flex flex-wrap gap-2 mb-4">
                          <button
                            type="button"
                            onClick={() => updateStoreSetting('maintenanceLogo', '/maintenance.png')}
                            className="px-3 py-1.5 text-xs font-bold bg-black/5 dark:bg-white/10 rounded-lg hover:bg-brand-orange hover:text-white transition-colors"
                          >
                            Pakai /maintenance.png
                          </button>
                          <button
                            type="button"
                            onClick={() => updateStoreSetting('maintenanceLogo', '')}
                            className="px-3 py-1.5 text-xs font-bold bg-black/5 dark:bg-white/10 rounded-lg hover:bg-brand-orange hover:text-white transition-colors"
                          >
                            Gunakan Logo Utama
                          </button>
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between items-center mb-2">
                          <label className="block text-sm font-bold opacity-80">Judul Pengumuman</label>
                        </div>
                        <input 
                          type="text"
                          value={config.storeSettings.maintenanceTitle || ''}
                          onChange={(e) => updateStoreSetting('maintenanceTitle', e.target.value)}
                          className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 mb-4 font-medium focus:outline-none focus:ring-2 focus:ring-red-500/50 transition-all"
                          placeholder="Contoh: Toko Sedang Tutup Sementara"
                        />
                        <div className="flex justify-between items-center mb-2">
                          <label className="block text-sm font-bold opacity-80">Deskripsi / Alasan Tutup</label>
                          <button 
                            onClick={async () => {
                              setIsGeneratingMaint(true);
                              
                              try {
                                const res = await fetch('/api/chat', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    prompt: 'Buatkan 1 kalimat (maksimal 20 kata) yang profesional, sopan, dan jelas untuk menginformasikan pelanggan bahwa layanan toko Martabak Gresik sedang ditutup sementara (bisa karena pemeliharaan rutin, kehabisan bahan, atau cuaca buruk). Jangan gunakan tanda kutip.',
                                    model: 'openai'
                                  })
                                });
                                const data = await res.json();
                                const aiText = data.choices?.[0]?.message?.content || data.response;
                                if (aiText) {
                                  updateStoreSetting('maintenanceReason', aiText);
                                } else {
                                  alert('Gagal menghasilkan teks AI: ' + (data.error || JSON.stringify(data)));
                                }
                              } catch (e: any) {
                                alert('Error: ' + e.message);
                              } finally {
                                setIsGeneratingMaint(false);
                              }
                            }}
                            disabled={isGeneratingMaint}
                            id="btn-ai-maint"
                            className="text-xs bg-brand-orange text-white px-3 py-1 rounded-full font-bold hover:bg-brand-orange/80 transition-colors disabled:opacity-50 flex items-center justify-center"
                          >
                            {isGeneratingMaint ? (
                              <>
                                <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                Menghasilkan...
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3 h-3 mr-1" />
                                Buat dengan AI
                              </>
                            )}
                          </button>
                        </div>
                        <textarea 
                          value={config.storeSettings.maintenanceReason || ''}
                          onChange={(e) => updateStoreSetting('maintenanceReason', e.target.value)}
                          className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-red-500/50 transition-all min-h-[100px]"
                          placeholder="Contoh: Mohon maaf, layanan kami saat ini sedang tidak tersedia karena pemeliharaan sistem rutin."
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
                
                {/* Shipping Rate */}
                <div className="bg-indigo-50/50 dark:bg-indigo-900/10 rounded-2xl shadow-sm border border-transparent hover:border-indigo-500/30 transition-all overflow-hidden">
                  <button onClick={() => toggleAccordion('ongkir')} className="w-full p-6 flex justify-between items-center text-left">
                    <span className="text-sm font-bold uppercase opacity-80">Tarif Ongkir / KM</span>
                    <ChevronDown className={`w-5 h-5 opacity-50 transition-transform ${openAccordions['ongkir'] ? 'rotate-180' : ''}`} />
                  </button>
                  <AnimatePresence>
                    {openAccordions['ongkir'] && (
                      <motion.div initial={{height: 0, opacity: 0}} animate={{height: 'auto', opacity: 1}} exit={{height: 0, opacity: 0}} className="px-6 pb-6 overflow-hidden">
                        <div className="flex flex-col gap-4 pt-2 border-t border-black/5 dark:border-white/5">
                          <div className="flex items-center justify-between pb-4 border-b border-black/5 dark:border-white/5">
                            <div>
                              <h4 className="text-sm font-bold opacity-80">Gunakan API Kurir (Gojek/Grab)</h4>
                              <p className="text-xs opacity-60 mt-1">Jika aktif, ongkir dihitung otomatis via API Biteship. Jika mati, ongkir dihitung per KM.</p>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                className="sr-only peer"
                                checked={config.storeSettings.useShippingAPI ?? false}
                                onChange={(e) => updateStoreSetting('useShippingAPI', e.target.checked)}
                              />
                              <div className="w-14 h-7 bg-black/20 peer-focus:outline-none rounded-full peer dark:bg-white/10 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-brand-orange"></div>
                            </label>
                          </div>
                          <AnimatePresence>
                            {!config.storeSettings.useShippingAPI && (
                              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="flex flex-col md:flex-row gap-4 overflow-hidden">
                                <div className="flex-1">
                                  <label className="block text-xs font-bold mb-2 opacity-70">Tarif per KM</label>
                                  <div className="relative">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold opacity-50 text-xl">Rp</span>
                                    <input 
                                      type="number" 
                                      value={config.storeSettings.shippingRate === '' ? '' : (config.storeSettings.shippingRate || 0)}
                                      onFocus={(e) => e.target.select()}
                                      onChange={(e) => updateStoreSetting('shippingRate', e.target.value === '' ? '' : Number(e.target.value))}
                                      className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl p-4 pl-14 font-bold text-xl focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all"
                                    />
                                  </div>
                                </div>
                                <div className="w-full md:w-1/3">
                                  <label className="block text-xs font-bold mb-2 opacity-70">Jarak Maksimal</label>
                                  <div className="relative">
                                    <input 
                                      type="number" 
                                      value={config.storeSettings.maxDistance === '' ? '' : (config.storeSettings.maxDistance || 0)}
                                      onFocus={(e) => e.target.select()}
                                      onChange={(e) => updateStoreSetting('maxDistance', e.target.value === '' ? '' : Number(e.target.value))}
                                      className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl p-4 font-bold text-xl focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all"
                                    />
                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 font-bold opacity-50">KM</span>
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Bagian Jam Buka & Tutup dan Tutup Toko Manual sudah dipindah ke atas */}

                {/* Event Modal Pengumuman */}
                <div className="bg-purple-50/50 dark:bg-purple-900/10 rounded-2xl shadow-sm border border-transparent hover:border-purple-500/30 transition-all overflow-visible">
                  <button onClick={() => toggleAccordion('modal')} className="w-full p-6 flex justify-between items-center text-left">
                    <div className="flex flex-col">
                      <span className="text-sm font-bold uppercase opacity-80">Pengumuman / Modal Event</span>
                      <span className="text-xs opacity-60 mt-1">Munculkan modal otomatis untuk hari raya, event, dll.</span>
                    </div>
                    <ChevronDown className={`w-5 h-5 opacity-50 transition-transform ${openAccordions['modal'] ? 'rotate-180' : ''}`} />
                  </button>
                  <AnimatePresence>
                    {openAccordions['modal'] && (
                      <motion.div initial={{height: 0, opacity: 0}} animate={{height: 'auto', opacity: 1}} exit={{height: 0, opacity: 0}} className="px-6 pb-6 overflow-visible">
                        <div className="flex items-center justify-between pt-2 border-t border-black/5 dark:border-white/5 pb-4">
                          <label className="text-sm font-bold opacity-70">Aktifkan Modal</label>
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input 
                              type="checkbox" 
                              className="sr-only peer"
                              checked={config.storeSettings.eventModalActive ? true : false}
                              onChange={(e) => updateStoreSetting('eventModalActive', e.target.checked)}
                            />
                            <div className="w-14 h-7 bg-black/20 peer-focus:outline-none rounded-full peer dark:bg-white/10 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-brand-orange"></div>
                          </label>
                        </div>
                        
                        {config.storeSettings.eventModalActive && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2 animate-fade-in">
                            <div className="md:col-span-2 flex flex-col gap-2 bg-brand-orange/5 border border-brand-orange/20 p-3 rounded-xl mb-2">
                              <label className="block text-[10px] font-bold text-brand-orange uppercase tracking-wider">Konteks AI (Tema Event)</label>
                              <input 
                                type="text" 
                                value={aiPrompt}
                                onChange={(e) => setAiPrompt(e.target.value)}
                                className="w-full bg-white dark:bg-black/50 border border-brand-orange/30 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all placeholder:text-brand-orange/40"
                                placeholder="Contoh: 17 Agustus, Idul Fitri, Gajian, Weekend..."
                              />
                              <p className="text-[10px] opacity-60 italic">Ketik tema event di sini, lalu klik ikon ✨ di kolom bawah untuk memandu AI.</p>
                            </div>

                            <div className="md:col-span-2">
                              <label className="block text-xs font-bold mb-2 opacity-70">Judul Event</label>
                              <div className="flex flex-col gap-2 relative group">
                                <input 
                                  type="text" 
                                  value={config.storeSettings.eventModalTitle || ''}
                                  onChange={(e) => updateStoreSetting('eventModalTitle', e.target.value)}
                                  className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 pr-12 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all"
                                  placeholder="Contoh: Selamat Hari Raya Idul Fitri"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => { e.preventDefault(); generateDynamicTitle(); }}
                                  disabled={isGeneratingTitle}
                                  title="Bantu isi dengan AI"
                                  className="absolute right-3 top-2.5 text-brand-orange hover:text-brand-orange/80 disabled:opacity-50 transition-all bg-brand-orange/10 rounded-full p-1.5 hover:scale-110 active:scale-95"
                                >
                                  {isGeneratingTitle ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>

                            <div className="md:col-span-2">
                              <label className="block text-xs font-bold mb-2 opacity-70">Pesan / Konten</label>
                              <div className="flex flex-col gap-2 relative group">
                                <textarea 
                                  value={config.storeSettings.eventModalContent || ''}
                                  onChange={(e) => updateStoreSetting('eventModalContent', e.target.value)}
                                  className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 pr-12 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all min-h-[80px]"
                                  placeholder="Pesan untuk pelanggan..."
                                />
                                <button
                                  type="button"
                                  onClick={(e) => { e.preventDefault(); generateDynamicContent(); }}
                                  disabled={isGeneratingContent}
                                  title="Bantu isi dengan AI"
                                  className="absolute right-3 top-3 text-brand-orange hover:text-brand-orange/80 disabled:opacity-50 transition-all bg-brand-orange/10 rounded-full p-1.5 hover:scale-110 active:scale-95"
                                >
                                  {isGeneratingContent ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>
                            <div className="md:col-span-2">
                              <div className="flex items-center justify-between mb-2">
                                <label className="block text-xs font-bold opacity-70">URL Gambar Banner (Opsional)</label>
                                <button type="button" onClick={fetchImageModels} className="text-xs font-bold text-brand-orange">
                                  Muat daftar model AI
                                </button>
                                <select
                                  value={selectedImageModel}
                                  onChange={(e) => {
                                    const newModel = e.target.value;
                                    setSelectedImageModel(newModel);
                                    if (config.storeSettings.eventModalImage?.includes('/api/image')) {
                                      try {
                                        const urlObj = new URL(config.storeSettings.eventModalImage, window.location.origin);
                                        urlObj.searchParams.set('model', newModel);
                                        urlObj.searchParams.set('seed', Math.floor(Math.random() * 1000000).toString());
                                        updateStoreSetting('eventModalImage', urlObj.pathname + urlObj.search);
                                      } catch (err) {}
                                    }
                                  }}
                                  className="bg-transparent border-none text-[10px] font-bold opacity-60 focus:outline-none cursor-pointer"
                                  title="Model AI untuk membuat gambar"
                                >
                                  <option value="nanobanana">Model: nanobanana</option>
                                  {imageModels.map((model: any) => {
                                    const val = model.name || model.id || model;
                                    if (typeof val !== 'string') return null;
                                    if (val === 'nanobanana') return null;
                                    if (val.toLowerCase().includes('video') || val.toLowerCase().includes('text')) return null;
                                    return <option key={val} value={val}>Model: {val}</option>;
                                  })}
                                </select>
                              </div>
                              <div className="flex flex-col gap-2 relative group">
                                <input 
                                  type="text" 
                                  value={config.storeSettings.eventModalImage || ''}
                                  onChange={(e) => updateStoreSetting('eventModalImage', e.target.value)}
                                  className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 pr-12 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all"
                                  placeholder="/images/promo/lebaran.webp atau https://..."
                                />
                                <button
                                  type="button"
                                  onClick={(e) => { e.preventDefault(); generateDynamicImage(); }}
                                  disabled={isGeneratingImageField}
                                  title="Buat gambar otomatis dengan AI"
                                  className="absolute right-3 top-2.5 text-brand-orange hover:text-brand-orange/80 disabled:opacity-50 transition-all bg-brand-orange/10 rounded-full p-1.5 hover:scale-110 active:scale-95"
                                >
                                  {isGeneratingImageField ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                                </button>
                              </div>
                              {isAiImageUrl(config.storeSettings.eventModalImage) && !showAiImagePreview && (
                                <button type="button" onClick={() => setShowAiImagePreview(true)} className="mt-4 text-sm font-bold text-brand-orange">
                                  Muat pratinjau gambar AI
                                </button>
                              )}
                              {config.storeSettings.eventModalImage && (!isAiImageUrl(config.storeSettings.eventModalImage) || showAiImagePreview) && (
                                <div className="mt-4 rounded-xl overflow-hidden border border-black/10 dark:border-white/10 relative bg-black/5 dark:bg-white/5 flex flex-col items-center justify-center p-2 min-h-[150px]">
                                  {isImageLoading && (
                                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/20 dark:bg-black/60 backdrop-blur-sm">
                                      <Loader2 className="w-8 h-8 animate-spin mb-2 text-brand-orange" />
                                      <span className="text-[10px] font-bold text-white uppercase tracking-wider animate-pulse bg-black/50 px-3 py-1 rounded-full">Memuat Gambar AI...</span>
                                    </div>
                                  )}
                                  <span className="text-xs font-bold opacity-50 mb-2 uppercase tracking-wider">Preview Gambar</span>
                                  <img 
                                    src={config.storeSettings.eventModalImage} 
                                    alt="Preview Banner" 
                                    className={`w-full max-h-[300px] object-cover rounded-lg shadow-sm transition-opacity duration-300 ${isImageLoading ? 'opacity-0' : 'opacity-100'}`}
                                    onError={(e) => {
                                      setIsImageLoading(false);
                                      (e.target as HTMLImageElement).style.display = 'none';
                                      const parent = (e.target as HTMLImageElement).parentElement;
                                      if (parent) {
                                        let errDiv = parent.querySelector('.img-error');
                                        if (!errDiv) {
                                          errDiv = document.createElement('div');
                                          errDiv.className = 'img-error text-sm font-bold text-red-500 p-4 text-center';
                                          errDiv.innerHTML = '⚠️ Gagal memuat gambar dari URL tersebut.';
                                          parent.appendChild(errDiv);
                                        }
                                      }
                                    }}
                                    onLoad={(e) => {
                                      setIsImageLoading(false);
                                      (e.target as HTMLImageElement).style.display = 'block';
                                      const parent = (e.target as HTMLImageElement).parentElement;
                                      if (parent) {
                                        const errDiv = parent.querySelector('.img-error');
                                        if (errDiv) errDiv.remove();
                                      }
                                    }}
                                  />
                                </div>
                              )}
                            </div>
                            <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="relative">
                                <label className="block text-xs font-bold mb-2 opacity-70">Mulai Aktif</label>
                                <div className="relative group flex flex-col">
                                  <DatePicker
                                    selected={config.storeSettings.eventModalStart ? parseISO(config.storeSettings.eventModalStart) : null}
                                    onChange={(date) => updateStoreSetting('eventModalStart', date ? format(date, "yyyy-MM-dd'T'HH:mm") : '')}
                                    showTimeSelect
                                    timeFormat="HH:mm"
                                    timeIntervals={15}
                                    dateFormat="d MMM yyyy, HH:mm"
                                    locale="id"
                                    placeholderText="Pilih tanggal mulai..."
                                    className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl pl-10 pr-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all dark:[color-scheme:dark]"
                                  />
                                  <Calendar className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 opacity-50 group-hover:opacity-100 transition-opacity pointer-events-none z-10" />
                                </div>
                              </div>
                              <div className="relative">
                                <label className="block text-xs font-bold mb-2 opacity-70">Selesai (Akhir)</label>
                                <div className="relative group flex flex-col">
                                  <DatePicker
                                    selected={config.storeSettings.eventModalEnd ? parseISO(config.storeSettings.eventModalEnd) : null}
                                    onChange={(date) => updateStoreSetting('eventModalEnd', date ? format(date, "yyyy-MM-dd'T'HH:mm") : '')}
                                    showTimeSelect
                                    timeFormat="HH:mm"
                                    timeIntervals={15}
                                    dateFormat="d MMM yyyy, HH:mm"
                                    locale="id"
                                    placeholderText="Pilih tanggal selesai..."
                                    className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl pl-10 pr-4 py-3 font-medium focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all dark:[color-scheme:dark]"
                                  />
                                  <Calendar className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 opacity-50 group-hover:opacity-100 transition-opacity pointer-events-none z-10" />
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Admin Management */}
                <div className="bg-slate-50/50 dark:bg-slate-800/30 rounded-2xl shadow-sm border border-transparent hover:border-slate-500/30 transition-all overflow-hidden">
                  <button onClick={() => toggleAccordion('admin')} className="w-full p-6 flex justify-between items-center text-left">
                    <span className="text-sm font-bold uppercase opacity-80">Pengaturan Akun Admin</span>
                    <ChevronDown className={`w-5 h-5 opacity-50 transition-transform ${openAccordions['admin'] ? 'rotate-180' : ''}`} />
                  </button>
                  <AnimatePresence>
                    {openAccordions['admin'] && (
                      <motion.div initial={{height: 0, opacity: 0}} animate={{height: 'auto', opacity: 1}} exit={{height: 0, opacity: 0}} className="px-6 pb-6 overflow-hidden">
                        <div className="flex flex-col md:flex-row gap-4 items-center pt-2 border-t border-black/5 dark:border-white/5">
                          <div className="flex-1 w-full">
                            <p className="text-sm font-medium opacity-80 mb-2">Untuk mengubah password admin, Anda harus mengupdate variabel <code className="bg-black/10 dark:bg-white/10 px-1 rounded">ADMIN_PASSWORD</code> di dashboard Cloudflare Pages atau file <code className="bg-black/10 dark:bg-white/10 px-1 rounded">.env.local</code>.</p>
                            <input 
                              type="password"
                              disabled
                              value="********"
                              className="w-full bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 font-medium focus:outline-none opacity-50 cursor-not-allowed"
                              placeholder="Password Baru"
                            />
                          </div>
                          <div className="w-full md:w-auto">
                            <button disabled className="w-full bg-black/20 dark:bg-white/20 text-brand-black dark:text-white px-6 py-3 rounded-xl font-bold cursor-not-allowed opacity-50">
                              Ubah Password
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Mass Price Update */}
                <div className="bg-white/50 dark:bg-white/5 rounded-2xl shadow-sm border border-brand-orange/20 hover:border-brand-orange/50 transition-all overflow-hidden">
                  <button onClick={() => toggleAccordion('masal')} className="w-full p-6 flex justify-between items-center text-left">
                    <span className="text-sm font-bold uppercase text-brand-orange">Manajemen Harga Massal</span>
                    <ChevronDown className={`w-5 h-5 opacity-50 text-brand-orange transition-transform ${openAccordions['masal'] ? 'rotate-180' : ''}`} />
                  </button>
                  <AnimatePresence>
                    {openAccordions['masal'] && (
                      <motion.div initial={{height: 0, opacity: 0}} animate={{height: 'auto', opacity: 1}} exit={{height: 0, opacity: 0}} className="px-6 pb-6 overflow-hidden">
                        <div className="flex flex-col md:flex-row gap-4 items-end pt-2 border-t border-brand-orange/10">
                          <div className="flex-1 w-full">
                            <label className="block text-xs font-bold mb-2 opacity-70">Persentase Kenaikan / Penurunan (%)</label>
                            <div className="relative">
                              <input 
                                type="number"
                                value={massUpdatePercent}
                                onChange={(e) => setMassUpdatePercent(e.target.value === '' ? '' : Number(e.target.value))}
                                className="w-full bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl px-4 py-3 font-bold focus:outline-none focus:ring-2 focus:ring-brand-orange/50 transition-all text-lg"
                                placeholder="Misal: 10 atau -10"
                              />
                              <span className="absolute right-4 top-1/2 -translate-y-1/2 font-bold opacity-50">%</span>
                            </div>
                            <p className="text-xs font-medium opacity-60 mt-2">Gunakan angka minus (misal: -10) untuk menurunkan harga.</p>
                          </div>
                          <div className="flex flex-col gap-2 w-full md:w-auto">
                            <div className="flex flex-wrap gap-2 w-full">
                              <button onClick={() => handleMassUpdate('sweet')} className="flex-1 md:flex-none bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 px-4 py-3 rounded-xl font-bold text-sm transition-all border border-black/5 dark:border-white/5 text-center">
                                Terapkan ke <br/>Terang Bulan
                              </button>
                              <button onClick={() => handleMassUpdate('savory')} className="flex-1 md:flex-none bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 px-4 py-3 rounded-xl font-bold text-sm transition-all border border-black/5 dark:border-white/5 text-center">
                                Terapkan ke <br/>Martabak Telor
                              </button>
                              <button onClick={() => handleMassUpdate('all')} className="flex-1 md:flex-none bg-brand-orange hover:bg-brand-orange/90 text-white px-4 py-3 rounded-xl font-bold text-sm transition-all shadow-md text-center">
                                Terapkan ke <br/>Semua Menu
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-2 w-full mt-2 pt-4 border-t border-black/5 dark:border-white/5">
                              <button onClick={() => handleResetToDefault('sweet')} className="flex-1 md:flex-none bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 px-4 py-2 rounded-xl font-bold text-xs transition-all text-center">
                                Reset Terang Bulan
                              </button>
                              <button onClick={() => handleResetToDefault('savory')} className="flex-1 md:flex-none bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 px-4 py-2 rounded-xl font-bold text-xs transition-all text-center">
                                Reset Martabak Telor
                              </button>
                              <button onClick={() => handleResetToDefault('all')} className="flex-1 md:flex-none bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 px-4 py-2 rounded-xl font-bold text-xs transition-all text-center">
                                Reset Semua Menu
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Holiday Management */}
              <div className="bg-teal-50/50 dark:bg-teal-900/10 rounded-2xl shadow-sm border border-transparent hover:border-teal-500/30 transition-all mb-8">
                <button onClick={() => toggleAccordion('libur')} className="w-full p-6 flex justify-between items-center text-left">
                  <span className="text-sm font-bold uppercase opacity-80">Jadwal Libur Toko</span>
                  <ChevronDown className={`w-5 h-5 opacity-50 transition-transform ${openAccordions['libur'] ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                  {openAccordions['libur'] && (
                    <motion.div initial={{height: 0, opacity: 0}} animate={{height: 'auto', opacity: 1}} exit={{height: 0, opacity: 0}} className="px-6 pb-6 overflow-visible">
                      <div className="flex justify-end mb-5 pt-2 border-t border-black/5 dark:border-white/5">
                        <button onClick={addHoliday} className="flex items-center gap-1 text-sm bg-brand-orange/10 text-brand-orange px-3 py-1.5 rounded-lg hover:bg-brand-orange hover:text-white transition-colors cursor-pointer font-bold">
                          <Plus className="w-4 h-4" /> Tambah Libur
                        </button>
                      </div>
                      {(!config.storeSettings.holidays || config.storeSettings.holidays.length === 0) ? (
                        <p className="text-sm opacity-50 italic">Belum ada tanggal libur yang diatur.</p>
                      ) : (
                        <div className="flex flex-wrap gap-3">
                          {config.storeSettings.holidays.map((dateObj: any, idx: number) => {
                            const start = typeof dateObj === 'string' ? dateObj : (dateObj?.start || '');
                            const end = typeof dateObj === 'string' ? dateObj : (dateObj?.end || '');
                            return (
                            <div key={idx} className="flex flex-col gap-2 bg-white dark:bg-black/50 border border-black/10 dark:border-white/10 rounded-xl p-3 w-full md:w-auto">
                              <div className="flex items-center justify-between gap-2 border-b border-black/5 dark:border-white/5 pb-2">
                                <span className="text-xs font-bold opacity-60">Libur #{idx + 1}</span>
                                <button onClick={() => removeHoliday(idx)} className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg transition-colors cursor-pointer" title="Hapus"><Trash2 className="w-4 h-4" /></button>
                              </div>
                              <div className="flex flex-col sm:flex-row items-center gap-3">
                                <div className="flex flex-col w-full">
                                  <span className="text-[10px] opacity-50 font-bold ml-1 mb-1">Mulai</span>
                                  <div className="relative group flex flex-col">
                                    <DatePicker
                                      selected={start ? parseISO(start) : null}
                                      onChange={(date) => updateHoliday(idx, 'start', date ? format(date, 'yyyy-MM-dd') : '')}
                                      dateFormat="d MMM yyyy"
                                      locale="id"
                                      placeholderText="Pilih tgl..."
                                      className="w-full bg-black/5 dark:bg-white/5 border border-transparent hover:border-black/10 dark:hover:border-white/10 focus:outline-none focus:ring-2 focus:ring-brand-orange/50 text-sm font-bold pl-9 pr-3 py-2 rounded-lg transition-all dark:[color-scheme:dark]"
                                    />
                                    <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-40 group-hover:opacity-80 transition-opacity pointer-events-none z-10" />
                                  </div>
                                </div>
                                <span className="opacity-30 mt-4 hidden sm:block">➔</span>
                                <div className="flex flex-col w-full">
                                  <span className="text-[10px] opacity-50 font-bold ml-1 mb-1">Selesai</span>
                                  <div className="relative group flex flex-col">
                                    <DatePicker
                                      selected={end ? parseISO(end) : null}
                                      onChange={(date) => updateHoliday(idx, 'end', date ? format(date, 'yyyy-MM-dd') : '')}
                                      dateFormat="d MMM yyyy"
                                      locale="id"
                                      placeholderText="Pilih tgl..."
                                      className="w-full bg-black/5 dark:bg-white/5 border border-transparent hover:border-black/10 dark:hover:border-white/10 focus:outline-none focus:ring-2 focus:ring-brand-orange/50 text-sm font-bold pl-9 pr-3 py-2 rounded-lg transition-all dark:[color-scheme:dark]"
                                    />
                                    <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-40 group-hover:opacity-80 transition-opacity pointer-events-none z-10" />
                                  </div>
                                </div>
                              </div>
                            </div>
                          )})}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>


            </motion.div>
          )}

          {activeTab === 'sweet' && (
            <motion.div initial={{opacity:0, y:10}} animate={{opacity:1, y:0}} transition={{duration:0.3}}>
              <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between mb-8 gap-4">
                <h2 className="text-2xl font-black uppercase flex items-center gap-3">
                  <span className="w-2 h-8 bg-brand-orange rounded-full"></span>
                  Harga Terang Bulan
                </h2>
                <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto">
                  <div className="relative flex-grow md:flex-grow-0 w-full md:w-auto">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                    <input type="text" placeholder="Cari menu..." value={searchSweet} onChange={e => setSearchSweet(e.target.value)} className="w-full md:w-48 pl-9 pr-3 py-2 bg-black/5 dark:bg-white/5 rounded-xl font-medium text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange/50" />
                  </div>
                  <div className="flex flex-wrap gap-2 w-full xl:w-auto">
                    <button onClick={() => exportCSV('sweet')} className="flex-1 md:flex-none flex justify-center items-center gap-1 bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 px-4 py-2 rounded-xl font-bold text-sm transition-all cursor-pointer">
                      <Download className="w-4 h-4" /> Export CSV
                    </button>
                    <button onClick={() => { setImportType('sweet'); fileInputRef.current?.click(); }} className="flex-1 md:flex-none flex justify-center items-center gap-1 bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 px-4 py-2 rounded-xl font-bold text-sm transition-all cursor-pointer">
                      <Upload className="w-4 h-4" /> Import CSV
                    </button>
                    <button onClick={addSweetCategory} className="flex-1 md:flex-none flex justify-center items-center gap-1 bg-brand-black text-brand-yellow px-4 py-2 rounded-xl font-bold text-sm hover:opacity-90 transition-all cursor-pointer">
                      <Plus className="w-4 h-4" /> Tambah Kategori
                    </button>
                  </div>
                </div>
              </div>
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-10">
                {filteredSweet.map((cat: any, catIdx: number) => {
                  const originalCatIdx = config.menuSweet.findIndex((c: any) => c.category === cat.category);
                  return (
                  <div key={catIdx} className="bg-white/40 dark:bg-white/5 p-6 rounded-3xl border border-white/60 dark:border-white/5 relative group">
                    <button onClick={() => removeSweetCategory(originalCatIdx)} className="absolute top-4 right-4 p-2 text-red-500 opacity-0 group-hover:opacity-100 hover:bg-red-500/10 rounded-xl transition-all cursor-pointer"><Trash2 className="w-4 h-4"/></button>
                    
                    <div className="flex items-center gap-2 mb-6 pr-8">
                      <input 
                        type="text" 
                        value={cat.category} 
                        onChange={e => {
                          const newMenu = [...config.menuSweet];
                          newMenu[originalCatIdx].category = e.target.value;
                          setConfig({ ...config, menuSweet: newMenu });
                        }}
                        className="font-bold text-xl bg-transparent border-b border-transparent hover:border-black/20 focus:border-brand-orange focus:outline-none px-1 py-0.5 w-full transition-all"
                      />
                      <button onClick={handleSave} className="p-2 text-brand-orange hover:bg-brand-orange/10 rounded-lg transition-all cursor-pointer flex-shrink-0" title="Simpan Kategori">
                        <Save className="w-5 h-5" />
                      </button>
                    </div>
                    
                    <div className="space-y-3">
                      {cat.items.map((item: any, itemIdx: number) => {
                        const originalItemIdx = config.menuSweet[originalCatIdx].items.findIndex((i: any) => i.name === item.name);
                        return (
                        <div 
                          key={itemIdx} 
                          draggable={searchSweet === ''}
                          onDragStart={(e) => {
                            e.stopPropagation();
                            searchSweet === '' && setDraggedSweetItem({catIdx: originalCatIdx, itemIdx: originalItemIdx});
                          }}
                          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                          onDrop={(e) => {
                            e.stopPropagation();
                            handleSweetItemDrop(originalCatIdx, originalItemIdx);
                          }}
                          onDragEnd={(e) => {
                            e.stopPropagation();
                            setDraggedSweetItem(null);
                          }}
                          className={`flex flex-col gap-4 p-4 bg-white/60 dark:bg-black/40 rounded-2xl border border-transparent hover:border-brand-orange/30 transition-all shadow-sm group/item ${draggedSweetItem?.catIdx === originalCatIdx && draggedSweetItem?.itemIdx === originalItemIdx ? 'opacity-50 scale-95' : ''}`}
                        >
                          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 mb-3">
                            <div className="flex items-center gap-3 flex-grow w-full">
                              <button onClick={() => toggleSweetBestSeller(originalCatIdx, originalItemIdx)} className={`p-2 rounded-xl transition-all cursor-pointer flex-shrink-0 ${item.isBestSeller ? 'bg-brand-orange text-white' : 'bg-black/5 dark:bg-white/5 text-black/40 dark:text-white/40 hover:bg-black/10'}`} title={item.isBestSeller ? 'Hapus dari Best Seller' : 'Jadikan Best Seller'}>
                                <Star className={`w-4 h-4 ${item.isBestSeller ? 'fill-current' : ''}`} />
                              </button>
                              <div className="flex flex-col w-full gap-2">
                                <input
                                  type="text"
                                  value={item.name}
                                  onChange={e => {
                                    const newMenu = [...config.menuSweet];
                                    newMenu[originalCatIdx].items[originalItemIdx].name = e.target.value;
                                    setConfig({ ...config, menuSweet: newMenu });
                                  }}
                                  className="font-bold text-base opacity-90 bg-transparent border-b border-transparent hover:border-black/20 focus:border-brand-orange focus:outline-none w-full"
                                  placeholder="Nama Menu"
                                />
                                <div className="flex items-center gap-2">
                                  <Image className="w-3 h-3 opacity-40" />
                                  <input
                                    type="text"
                                    value={item.image || ''}
                                    onChange={e => {
                                      const newMenu = [...config.menuSweet];
                                      newMenu[originalCatIdx].items[originalItemIdx].image = e.target.value;
                                      setConfig({ ...config, menuSweet: newMenu });
                                    }}
                                    className="text-xs font-medium opacity-60 bg-transparent border-b border-transparent hover:border-black/20 focus:border-brand-orange focus:outline-none w-full"
                                    placeholder="URL Gambar (Opsional)"
                                  />
                                </div>
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-2 self-end md:self-auto w-full md:w-auto justify-end mt-2 md:mt-0">
                              <div className="flex items-center bg-black/5 dark:bg-white/5 rounded-xl p-1 pr-1">
                                <span className="text-xs font-bold opacity-50 pl-2">Rp</span>
                                <input
                                  type="number"
                                  value={item.price === '' ? '' : item.price}
                                  onFocus={(e) => e.target.select()}
                                  onChange={(e) => {
                                    const newMenu = [...config.menuSweet];
                                    newMenu[originalCatIdx].items[originalItemIdx].price = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                                    setConfig({ ...config, menuSweet: newMenu });
                                  }}
                                  className="w-24 md:w-28 bg-white dark:bg-black/80 border-none rounded-lg p-2 font-bold focus:ring-2 focus:ring-brand-orange/50 outline-none text-right transition-all"
                                />
                              </div>
                              <button onClick={handleSave} className="p-2 text-brand-orange hover:bg-brand-orange/10 rounded-lg transition-all cursor-pointer flex-shrink-0" title="Simpan Menu">
                                <Save className="w-4 h-4" />
                              </button>
                              <button onClick={() => removeSweetItem(originalCatIdx, originalItemIdx)} className="p-2 text-red-500 opacity-0 group-hover/item:opacity-100 hover:bg-red-500/10 rounded-lg transition-all cursor-pointer"><Trash2 className="w-4 h-4"/></button>
                            </div>
                          </div>
                        </div>
                      )})}
                      <button onClick={() => addSweetItem(originalCatIdx)} className="w-full mt-2 py-3 border-2 border-dashed border-black/10 dark:border-white/10 rounded-2xl flex justify-center items-center gap-2 text-sm font-bold opacity-60 hover:opacity-100 hover:border-brand-orange hover:text-brand-orange transition-all cursor-pointer">
                        <Plus className="w-4 h-4" /> Tambah Menu
                      </button>
                    </div>
                  </div>
                )})}

                {/* BIG Add Category Button at the end */}
                <div className="bg-white/20 dark:bg-black/10 border-2 border-dashed border-black/10 dark:border-white/10 p-6 rounded-3xl flex flex-col justify-center items-center gap-4 hover:border-brand-orange hover:bg-brand-orange/5 transition-all cursor-pointer" onClick={addSweetCategory}>
                  <div className="w-16 h-16 bg-brand-orange/20 text-brand-orange rounded-full flex justify-center items-center">
                    <Plus className="w-8 h-8" />
                  </div>
                  <div className="text-center">
                    <h3 className="font-bold text-lg">Tambah Kategori Baru</h3>
                    <p className="text-sm opacity-60">Misal: Terang Bulan Tipker</p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'savory' && (
            <motion.div initial={{opacity:0, y:10}} animate={{opacity:1, y:0}} transition={{duration:0.3}}>
              <div className="flex flex-col xl:flex-row items-start xl:items-center justify-between mb-8 gap-4">
                <h2 className="text-2xl font-black uppercase flex items-center gap-3">
                  <span className="w-2 h-8 bg-brand-orange rounded-full"></span>
                  Harga Martabak Telor
                </h2>
                <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto">
                  <div className="relative flex-grow md:flex-grow-0 w-full md:w-auto">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                    <input type="text" placeholder="Cari kategori/varian..." value={searchSavory} onChange={e => setSearchSavory(e.target.value)} className="w-full md:w-48 pl-9 pr-3 py-2 bg-black/5 dark:bg-white/5 rounded-xl font-medium text-sm focus:outline-none focus:ring-2 focus:ring-brand-orange/50" />
                  </div>
                  <div className="flex flex-wrap gap-2 w-full xl:w-auto">
                    <button onClick={() => exportCSV('savory')} className="flex-1 md:flex-none flex justify-center items-center gap-1 bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 px-4 py-2 rounded-xl font-bold text-sm transition-all cursor-pointer">
                      <Download className="w-4 h-4" /> Export CSV
                    </button>
                    <button onClick={() => { setImportType('savory'); fileInputRef.current?.click(); }} className="flex-1 md:flex-none flex justify-center items-center gap-1 bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 px-4 py-2 rounded-xl font-bold text-sm transition-all cursor-pointer">
                      <Upload className="w-4 h-4" /> Import CSV
                    </button>
                    <button onClick={addSavoryCategory} className="flex-1 md:flex-none flex justify-center items-center gap-1 bg-brand-black text-brand-yellow px-4 py-2 rounded-xl font-bold text-sm hover:opacity-90 transition-all cursor-pointer">
                      <Plus className="w-4 h-4" /> Tambah Kategori
                    </button>
                  </div>
                </div>
              </div>
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-10">
                {filteredSavory.map((cat: any, catIdx: number) => {
                  const originalCatIdx = config.menuSavory.findIndex((c: any) => c.title === cat.title);
                  return (
                  <div key={catIdx} className="bg-white/40 dark:bg-white/5 p-6 rounded-3xl border border-white/60 dark:border-white/5 relative group">
                    <button onClick={() => removeSavoryCategory(originalCatIdx)} className="absolute top-4 right-4 p-2 text-red-500 opacity-0 group-hover:opacity-100 hover:bg-red-500/10 rounded-xl transition-all cursor-pointer"><Trash2 className="w-4 h-4"/></button>
                    
                    <div className="flex items-center gap-2 mb-6 pr-8">
                      <input 
                        type="text" 
                        value={cat.title} 
                        onChange={e => {
                          const newMenu = [...config.menuSavory];
                          newMenu[originalCatIdx].title = e.target.value;
                          setConfig({ ...config, menuSavory: newMenu });
                        }}
                        className="font-bold text-xl bg-transparent border-b border-transparent hover:border-black/20 focus:border-brand-orange focus:outline-none px-1 py-0.5 w-full transition-all"
                      />
                      <button onClick={handleSave} className="p-2 text-brand-orange hover:bg-brand-orange/10 rounded-lg transition-all cursor-pointer flex-shrink-0" title="Simpan Kategori">
                        <Save className="w-5 h-5" />
                      </button>
                    </div>
                    
                    <div className="space-y-6">
                      {cat.variants.map((variant: any, varIdx: number) => {
                        const originalVarIdx = config.menuSavory[originalCatIdx].variants.findIndex((v: any) => v.type === variant.type);
                        return (
                        <div key={varIdx} className="bg-white/30 dark:bg-black/20 p-4 rounded-2xl border border-black/5 dark:border-white/5 relative group/var">
                          <div className="flex items-center justify-between mb-3 border-b border-black/5 dark:border-white/5 pb-2">
                            <div className="flex items-center gap-2 flex-grow">
                              <input
                                type="text"
                                value={variant.type}
                                onChange={e => {
                                  const newMenu = [...config.menuSavory];
                                  newMenu[originalCatIdx].variants[originalVarIdx].type = e.target.value;
                                  setConfig({ ...config, menuSavory: newMenu });
                                }}
                                className="font-bold text-sm opacity-80 uppercase tracking-wider bg-transparent outline-none border-b border-transparent focus:border-brand-orange/50"
                              />
                              <button onClick={handleSave} className="p-1 text-brand-orange hover:bg-brand-orange/10 rounded-lg transition-all cursor-pointer flex-shrink-0" title="Simpan Tipe">
                                <Save className="w-4 h-4" />
                              </button>
                            </div>
                            <button onClick={() => removeSavoryVariant(originalCatIdx, originalVarIdx)} className="p-1.5 text-red-500 opacity-0 group-hover/var:opacity-100 hover:bg-red-500/10 rounded-lg transition-all cursor-pointer"><Trash2 className="w-3 h-3"/></button>
                          </div>
                          
                          <div className="space-y-2">
                            {variant.prices.map((p: any, priceIdx: number) => {
                              const originalPriceIdx = priceIdx; // Index matches since we don't filter prices
                              return (
                              <div key={priceIdx} className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2 group/price bg-white/50 dark:bg-black/20 p-2 rounded-xl">
                                <div className="flex flex-col flex-grow w-full gap-2">
                                  <div className="flex items-center gap-2">
                                    <input 
                                      type="number"
                                      value={p.qty}
                                      onChange={e => {
                                        const newMenu = [...config.menuSavory];
                                        newMenu[originalCatIdx].variants[originalVarIdx].prices[originalPriceIdx].qty = parseInt(e.target.value) || 0;
                                        setConfig({ ...config, menuSavory: newMenu });
                                      }}
                                      className="w-12 text-center font-bold text-sm bg-white dark:bg-black/40 rounded-lg py-1 px-1 outline-none border border-black/10 dark:border-white/10 focus:border-brand-orange"
                                    />
                                    <span className="text-sm font-bold opacity-60">Telor</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Image className="w-3 h-3 opacity-40" />
                                    <input
                                      type="text"
                                      value={p.image || ''}
                                      onChange={e => {
                                        const newMenu = [...config.menuSavory];
                                        newMenu[originalCatIdx].variants[originalVarIdx].prices[originalPriceIdx].image = e.target.value;
                                        setConfig({ ...config, menuSavory: newMenu });
                                      }}
                                      className="text-xs font-medium opacity-60 bg-transparent border-b border-transparent hover:border-black/20 focus:border-brand-orange focus:outline-none w-full"
                                      placeholder="URL Gambar (Opsional)"
                                    />
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 self-end w-full md:w-auto justify-end">
                                  <div className="flex items-center bg-black/5 dark:bg-white/5 rounded-xl p-1">
                                    <span className="text-xs font-bold opacity-50 pl-2">Rp</span>
                                    <input
                                      type="number"
                                      value={p.price === '' ? '' : p.price}
                                      onFocus={(e) => e.target.select()}
                                      onChange={(e) => {
                                        const newMenu = [...config.menuSavory];
                                        newMenu[originalCatIdx].variants[originalVarIdx].prices[originalPriceIdx].price = e.target.value === '' ? '' : parseInt(e.target.value, 10);
                                        setConfig({ ...config, menuSavory: newMenu });
                                      }}
                                      className="w-24 md:w-28 bg-white dark:bg-black/80 border-none rounded-lg p-1.5 font-bold focus:ring-2 focus:ring-brand-orange/50 outline-none text-right transition-all text-sm"
                                    />
                                  </div>
                                  <button onClick={handleSave} className="p-1.5 text-brand-orange hover:bg-brand-orange/10 rounded-lg transition-all cursor-pointer flex-shrink-0" title="Simpan Harga">
                                    <Save className="w-3 h-3" />
                                  </button>
                                  <button onClick={() => removeSavoryPrice(originalCatIdx, originalVarIdx, originalPriceIdx)} className="p-1.5 text-red-500 opacity-0 group-hover/price:opacity-100 hover:bg-red-500/10 rounded-lg transition-all cursor-pointer"><Trash2 className="w-3 h-3"/></button>
                                </div>
                              </div>
                            )})}
                            <button onClick={() => addSavoryPrice(originalCatIdx, originalVarIdx)} className="mt-2 text-xs font-bold text-brand-orange hover:text-white hover:bg-brand-orange px-2 py-1 rounded transition-colors cursor-pointer flex items-center gap-1">
                              <Plus className="w-3 h-3" /> Tambah Harga
                            </button>
                          </div>
                        </div>
                      )})}
                      <button onClick={() => addSavoryVariant(originalCatIdx)} className="w-full py-2 border-2 border-dashed border-black/10 dark:border-white/10 rounded-xl flex justify-center items-center gap-2 text-sm font-bold opacity-60 hover:opacity-100 hover:border-brand-orange hover:text-brand-orange transition-all cursor-pointer">
                        <Plus className="w-4 h-4" /> Tambah Tipe
                      </button>
                    </div>
                  </div>
                )})}

                {/* BIG Add Category Button at the end */}
                <div className="bg-white/20 dark:bg-black/10 border-2 border-dashed border-black/10 dark:border-white/10 p-6 rounded-3xl flex flex-col justify-center items-center gap-4 hover:border-brand-orange hover:bg-brand-orange/5 transition-all cursor-pointer" onClick={addSavoryCategory}>
                  <div className="w-16 h-16 bg-brand-orange/20 text-brand-orange rounded-full flex justify-center items-center">
                    <Plus className="w-8 h-8" />
                  </div>
                  <div className="text-center">
                    <h3 className="font-bold text-lg">Tambah Kategori Baru</h3>
                    <p className="text-sm opacity-60">Misal: Martabak Sultan</p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'addons' && (
            <motion.div initial={{opacity:0, y:10}} animate={{opacity:1, y:0}} transition={{duration:0.3}}>
              <div className="mb-8">
                <h2 className="text-2xl font-black uppercase flex items-center gap-3">
                  <span className="w-2 h-8 bg-brand-orange rounded-full"></span>
                  Harga Add-ons / Topping
                </h2>
                <p className="opacity-60 font-medium mt-2">Kelola topping tambahan untuk Terang Bulan dan Martabak Telor.</p>
              </div>

              <div className="grid md:grid-cols-2 gap-8">
                {/* SWEET ADDONS */}
                <div className="bg-white/50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-[2rem] p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-black flex items-center gap-2 text-brand-orange">
                      <Pizza className="w-6 h-6" />
                      Topping Manis
                    </h3>
                    <button onClick={() => {
                      setConfig({...config, addonsSweet: [...(config.addonsSweet || []), { name: 'Topping Baru', price: 0, minQty: 1, maxQty: 20, defaultQty: 1, disabled: false }]});
                    }} className="bg-brand-orange/10 hover:bg-brand-orange/20 text-brand-orange p-2 rounded-xl transition-colors">
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="space-y-4">
                    {(config.addonsSweet || []).map((addon: any, idx: number) => (
                      <div key={idx} className="bg-white dark:bg-black/20 border border-black/5 dark:border-white/5 rounded-2xl p-4 flex flex-col gap-3 group relative">
                        <div className="flex justify-between items-start gap-2">
                          <input
                            type="text"
                            value={addon.name}
                            onChange={(e) => {
                              const newAddons = [...config.addonsSweet];
                              newAddons[idx].name = e.target.value;
                              setConfig({...config, addonsSweet: newAddons});
                            }}
                            className="font-bold text-lg bg-transparent border-b border-transparent focus:border-brand-orange focus:outline-none flex-1"
                            placeholder="Nama Topping"
                          />
                          <button onClick={() => {
                            const newAddons = [...config.addonsSweet];
                            newAddons.splice(idx, 1);
                            setConfig({...config, addonsSweet: newAddons});
                          }} className="text-red-500 opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-red-500/10 rounded-lg">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="flex flex-col flex-1">
                            <span className="text-[10px] font-bold opacity-50 uppercase">Harga (+Rp)</span>
                            <input
                              type="number"
                              value={addon.price}
                              onChange={(e) => {
                                const newAddons = [...config.addonsSweet];
                                newAddons[idx].price = parseInt(e.target.value) || 0;
                                setConfig({...config, addonsSweet: newAddons});
                              }}
                              className="font-black text-brand-orange bg-transparent focus:outline-none"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="text-xs font-bold opacity-60 flex items-center gap-1 cursor-pointer">
                              <input 
                                type="checkbox" 
                                checked={!addon.disabled}
                                onChange={(e) => {
                                  const newAddons = [...config.addonsSweet];
                                  newAddons[idx].disabled = !e.target.checked;
                                  setConfig({...config, addonsSweet: newAddons});
                                }}
                                className="accent-brand-orange"
                              /> Tersedia
                            </label>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2 border-t border-black/5 dark:border-white/5 pt-3 mt-1">
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold opacity-50 uppercase mb-1">Min Qty</span>
                            <input type="number" value={addon.minQty} onChange={e => { const n = [...config.addonsSweet]; n[idx].minQty = parseInt(e.target.value)||1; setConfig({...config, addonsSweet: n})}} className="bg-black/5 dark:bg-white/5 rounded-md px-2 py-1 text-sm font-bold text-center outline-none focus:ring-1 ring-brand-orange" />
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold opacity-50 uppercase mb-1">Max Qty</span>
                            <input type="number" value={addon.maxQty} onChange={e => { const n = [...config.addonsSweet]; n[idx].maxQty = parseInt(e.target.value)||20; setConfig({...config, addonsSweet: n})}} className="bg-black/5 dark:bg-white/5 rounded-md px-2 py-1 text-sm font-bold text-center outline-none focus:ring-1 ring-brand-orange" />
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold opacity-50 uppercase mb-1">Default Qty</span>
                            <input type="number" value={addon.defaultQty} onChange={e => { const n = [...config.addonsSweet]; n[idx].defaultQty = parseInt(e.target.value)||1; setConfig({...config, addonsSweet: n})}} className="bg-black/5 dark:bg-white/5 rounded-md px-2 py-1 text-sm font-bold text-center outline-none focus:ring-1 ring-brand-orange" />
                          </div>
                        </div>
                      </div>
                    ))}
                    {(config.addonsSweet?.length === 0) && (
                      <div className="text-center p-6 opacity-50 font-bold border-2 border-dashed border-black/10 rounded-xl">Belum ada topping manis</div>
                    )}
                  </div>
                </div>

                {/* SAVORY ADDONS */}
                <div className="bg-white/50 dark:bg-white/5 border border-black/10 dark:border-white/10 rounded-[2rem] p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-xl font-black flex items-center gap-2 text-brand-orange">
                      <EggFried className="w-6 h-6" />
                      Topping Asin
                    </h3>
                    <button onClick={() => {
                      setConfig({...config, addonsSavory: [...(config.addonsSavory || []), { name: 'Topping Baru', price: 0, minQty: 1, maxQty: 20, defaultQty: 1, disabled: false }]});
                    }} className="bg-brand-orange/10 hover:bg-brand-orange/20 text-brand-orange p-2 rounded-xl transition-colors">
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                  <div className="space-y-4">
                    {(config.addonsSavory || []).map((addon: any, idx: number) => (
                      <div key={idx} className="bg-white dark:bg-black/20 border border-black/5 dark:border-white/5 rounded-2xl p-4 flex flex-col gap-3 group relative">
                        <div className="flex justify-between items-start gap-2">
                          <input
                            type="text"
                            value={addon.name}
                            onChange={(e) => {
                              const newAddons = [...config.addonsSavory];
                              newAddons[idx].name = e.target.value;
                              setConfig({...config, addonsSavory: newAddons});
                            }}
                            className="font-bold text-lg bg-transparent border-b border-transparent focus:border-brand-orange focus:outline-none flex-1"
                            placeholder="Nama Topping"
                          />
                          <button onClick={() => {
                            const newAddons = [...config.addonsSavory];
                            newAddons.splice(idx, 1);
                            setConfig({...config, addonsSavory: newAddons});
                          }} className="text-red-500 opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-red-500/10 rounded-lg">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="flex flex-col flex-1">
                            <span className="text-[10px] font-bold opacity-50 uppercase">Harga (+Rp)</span>
                            <input
                              type="number"
                              value={addon.price}
                              onChange={(e) => {
                                const newAddons = [...config.addonsSavory];
                                newAddons[idx].price = parseInt(e.target.value) || 0;
                                setConfig({...config, addonsSavory: newAddons});
                              }}
                              className="font-black text-brand-orange bg-transparent focus:outline-none"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <label className="text-xs font-bold opacity-60 flex items-center gap-1 cursor-pointer">
                              <input 
                                type="checkbox" 
                                checked={!addon.disabled}
                                onChange={(e) => {
                                  const newAddons = [...config.addonsSavory];
                                  newAddons[idx].disabled = !e.target.checked;
                                  setConfig({...config, addonsSavory: newAddons});
                                }}
                                className="accent-brand-orange"
                              /> Tersedia
                            </label>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2 border-t border-black/5 dark:border-white/5 pt-3 mt-1">
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold opacity-50 uppercase mb-1">Min Qty</span>
                            <input type="number" value={addon.minQty} onChange={e => { const n = [...config.addonsSavory]; n[idx].minQty = parseInt(e.target.value)||1; setConfig({...config, addonsSavory: n})}} className="bg-black/5 dark:bg-white/5 rounded-md px-2 py-1 text-sm font-bold text-center outline-none focus:ring-1 ring-brand-orange" />
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold opacity-50 uppercase mb-1">Max Qty</span>
                            <input type="number" value={addon.maxQty} onChange={e => { const n = [...config.addonsSavory]; n[idx].maxQty = parseInt(e.target.value)||20; setConfig({...config, addonsSavory: n})}} className="bg-black/5 dark:bg-white/5 rounded-md px-2 py-1 text-sm font-bold text-center outline-none focus:ring-1 ring-brand-orange" />
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold opacity-50 uppercase mb-1">Default Qty</span>
                            <input type="number" value={addon.defaultQty} onChange={e => { const n = [...config.addonsSavory]; n[idx].defaultQty = parseInt(e.target.value)||1; setConfig({...config, addonsSavory: n})}} className="bg-black/5 dark:bg-white/5 rounded-md px-2 py-1 text-sm font-bold text-center outline-none focus:ring-1 ring-brand-orange" />
                          </div>
                        </div>
                      </div>
                    ))}
                    {(config.addonsSavory?.length === 0) && (
                      <div className="text-center p-6 opacity-50 font-bold border-2 border-dashed border-black/10 rounded-xl">Belum ada topping asin</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-8 flex justify-end">
                <button 
                  onClick={handleSave} 
                  disabled={saving}
                  className="bg-brand-orange text-white px-8 py-4 rounded-2xl font-black uppercase tracking-wider hover:opacity-90 transition-all flex items-center gap-3 shadow-xl shadow-brand-orange/20 hover:-translate-y-1 active:translate-y-0 disabled:opacity-50"
                >
                  {saving ? (
                    <><Loader2 className="w-6 h-6 animate-spin" /> MENYIMPAN...</>
                  ) : (
                    <><Save className="w-6 h-6" /> SIMPAN ADD-ONS</>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'voucher' && (
            <VoucherAdmin password={password} onNotify={setMessage} />
          )}

        </div>
      </div>

      {/* Confirm Dialog Modal */}
      <AnimatePresence>
        {confirmDialog?.isOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setConfirmDialog(null)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative bg-white dark:bg-zinc-900 rounded-3xl p-6 md:p-8 max-w-sm w-full shadow-2xl border border-black/10 dark:border-white/10"
            >
              <div className="w-16 h-16 bg-red-500/10 text-red-500 rounded-full flex items-center justify-center mb-6 mx-auto">
                <AlertCircle className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-black text-center mb-2">{confirmDialog.title}</h3>
              <p className="text-center opacity-70 font-medium mb-8">
                {confirmDialog.message}
              </p>
              <div className="flex gap-4">
                <button
                  onClick={() => setConfirmDialog(null)}
                  className="flex-1 py-3 px-4 rounded-xl font-bold bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 transition-all"
                >
                  Batal
                </button>
                <button
                  onClick={confirmDialog.onConfirm}
                  className="flex-1 py-3 px-4 rounded-xl font-bold bg-red-500 hover:bg-red-600 text-white shadow-lg shadow-red-500/30 transition-all"
                >
                  Ya, Hapus
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
