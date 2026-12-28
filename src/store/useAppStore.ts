import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import { 
  STORE_NAME, 
  STORE_ADDRESS, 
  STORE_PHONE, 
  OPEN_HOUR, 
  CLOSE_HOUR, 
  PROMO_CODE, 
  PROMO_PERCENT, 
  SHIPPING_RATE_PER_KM, 
  MAX_SHIPPING_DISTANCE,
  HOLIDAYS,
  MENU_SWEET,
  MENU_SAVORY,
  ADDONS_SWEET,
  ADDONS_SAVORY
} from '../data/config';
import { UI_COPY } from '../data/i18n/appCopy';

export type UiLang = "id" | "en";

export interface DailyHour {
  day: number;
  open: string;
  close: string;
  isClosed: number | boolean;
}

const detectBrowserLanguage = (): UiLang => {
  return "id";
};

interface StoreSettings {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  openHour: string;
  closeHour: string;
  activePromoCode: string;
  activePromoPercent: number;
  shippingRate: number;
  maxDistance: number;
  holidays: { start: string; end: string }[];
  isEmergencyClosed: boolean;
  isStoreClosed: boolean;
  promoStartAt: string | null;
  promoEndAt: string | null;
  maintenanceEndTime?: string | null;
  maintenanceReason?: string | null;
  eventModalActive: boolean;
  eventModalTitle: string;
  eventModalContent: string;
  eventModalImage: string;
  eventModalStart: string;
  eventModalEnd: string;
  maintenanceTitle?: string | null;
  maintenanceLogo?: string | null;
  storeLogo: string;
  useShippingAPI?: boolean;
  dailyHours?: DailyHour[] | null;
}

interface MenuState {
  menuSweet: any[];
  menuSavory: any[];
  addonsSweet: any[];
  addonsSavory: any[];
}

interface UIState {
  isDarkMode: boolean;
  isCartOpen: boolean;
  activeTab: 'cart' | 'favorites';
  showPromo: boolean;
  isCheckoutPhase: boolean;
  currentView: 'catalog' | 'blog' | 'about' | 'faq' | 'terms' | 'privacy' | 'deletion' | 'app-download' | 'cart' | 'favorites';
  isOpen: boolean;
  isHoliday: boolean;
  showBackToTop: boolean;
  showCookieConsent: boolean;
  uiLang: UiLang;
  searchQuery: string;
  isSearchOpen: boolean;
  isGeneralShareOpen: boolean;
  isOrderConfirmationOpen: boolean;
  isMapOpen: boolean;
  shareItem: { name: string; price: number; category?: string } | null;
  zoomedImage: { src: string; alt: string } | null;
  copied: boolean;
  isConfigLoaded: boolean;
  isEventModalOpen: boolean;
}

interface CheckoutState {
  customerName: string;
  customerAddress: string;
  deliveryMethod: 'delivery' | 'pickup';
  distance: number;
  coordinates: { lat: number, lng: number } | null;
  addressNotes: string;
  promoCodeInput: string;
  promoMessage: { status: 'success' | 'error', text: string } | null;
  isAiProcessing: boolean;
  isLocationConfirmed: boolean;
  availableCouriers: any[];
  selectedCourier: any | null;
  isLoadingShipping: boolean;
  preorderTime: string;
}

interface AppState {
  // Store Settings
  storeSettings: StoreSettings;
  setStoreSettings: (settings: Partial<StoreSettings>) => void;

  // Menu Data
  menuState: MenuState;
  setMenuState: (state: Partial<MenuState>) => void;

  // UI State
  uiState: UIState;
  setUiState: (state: Partial<UIState>) => void;
  toggleDarkMode: () => void;
  toggleCartOpen: () => void;
  setCurrentView: (view: UIState['currentView']) => void;
  setUiLang: (lang: UiLang) => void;
  setSearchQuery: (query: string) => void;
  t: any; // Type-safe translation object

  // Checkout State
  checkoutState: CheckoutState;
  setCheckoutState: (state: Partial<CheckoutState>) => void;
  
  // App Config
  fetchConfig: () => Promise<void>;
}

export const useAppStore = create<AppState>()(
  devtools(
    persist(
      (set, get) => ({
        storeSettings: {
          storeName: STORE_NAME,
          storeAddress: STORE_ADDRESS,
          storePhone: STORE_PHONE,
          openHour: OPEN_HOUR,
          closeHour: CLOSE_HOUR,
          activePromoCode: PROMO_CODE,
          activePromoPercent: PROMO_PERCENT,
          shippingRate: SHIPPING_RATE_PER_KM,
          maxDistance: MAX_SHIPPING_DISTANCE,
          holidays: [...HOLIDAYS],
          isEmergencyClosed: false,
          isStoreClosed: false,
          promoStartAt: null,
          promoEndAt: null,
          maintenanceEndTime: null,
          maintenanceReason: null,
          eventModalActive: false,
          eventModalTitle: "",
          eventModalContent: "",
          eventModalImage: "",
          eventModalStart: "",
          eventModalEnd: "",
          maintenanceTitle: null,
          maintenanceLogo: null,
          storeLogo: "/logo.webp",
          useShippingAPI: false,
          dailyHours: null,
        },
        
        setStoreSettings: (settings) =>
          set((state) => ({
            storeSettings: { ...state.storeSettings, ...settings },
          })),

        menuState: {
          menuSweet: [...MENU_SWEET],
          menuSavory: [...MENU_SAVORY],
          addonsSweet: [...ADDONS_SWEET],
          addonsSavory: [...ADDONS_SAVORY],
        },

        setMenuState: (state) =>
          set((menuState) => ({
            menuState: { ...menuState.menuState, ...state },
          })),

        uiState: {
          isDarkMode: false,
          isCartOpen: false,
          activeTab: 'cart' as const,
          showPromo: true,
          isCheckoutPhase: false,
          currentView: 'catalog' as const,
          isOpen: false,
          isHoliday: false,
          showBackToTop: false,
          showCookieConsent: false,
          uiLang: detectBrowserLanguage(),
          searchQuery: "",
          isSearchOpen: false,
          isGeneralShareOpen: false,
          isOrderConfirmationOpen: false,
          isMapOpen: false,
          shareItem: null,
          zoomedImage: null,
          copied: false,
          isConfigLoaded: false,
          isEventModalOpen: false,
        },

        checkoutState: {
          customerName: "",
          customerAddress: "",
          deliveryMethod: 'delivery',
          distance: 0,
          coordinates: null,
          addressNotes: "",
          promoCodeInput: "",
          promoMessage: null,
          isAiProcessing: false,
          isLocationConfirmed: false,
          availableCouriers: [],
          selectedCourier: null,
          isLoadingShipping: false,
          preorderTime: "",
        },

        setCheckoutState: (state) =>
          set((current) => ({
            checkoutState: { ...current.checkoutState, ...state }
          })),

        t: UI_COPY[detectBrowserLanguage()] || UI_COPY["id"],

        setUiState: (state) =>
          set((current) => ({
            uiState: { ...current.uiState, ...state },
          })),

        toggleDarkMode: () =>
          set((state) => ({
            uiState: { ...state.uiState, isDarkMode: !state.uiState.isDarkMode },
          })),

        toggleCartOpen: () =>
          set((state) => ({
            uiState: { ...state.uiState, isCartOpen: !state.uiState.isCartOpen }
          })),

        setCurrentView: (view) =>
          set((state) => ({
            uiState: { ...state.uiState, currentView: view },
          })),

        setUiLang: (lang) => {
          const validatedLang = (lang === "id" || lang === "en") ? lang : "id";
          set((state) => ({
            uiState: { ...state.uiState, uiLang: validatedLang },
            t: UI_COPY[validatedLang] || UI_COPY["id"]
          }));
          document.documentElement.lang = validatedLang;
        },

        setSearchQuery: (query) =>
          set((state) => ({
            uiState: { ...state.uiState, searchQuery: query }
          })),

        fetchConfig: async () => {
          try {
            // Tambahkan cache buster agar browser selalu mengambil config terbaru
            const res = await fetch(`/api/config?t=${Date.now()}`, {
              cache: 'no-store'
            });
            if (res.ok) {
              const data = await res.json();
              if (data.storeSettings) get().setStoreSettings(data.storeSettings);
              if (data.menuSweet || data.menuSavory || data.addonsSweet || data.addonsSavory) {
                get().setMenuState({
                  menuSweet: data.menuSweet || get().menuState.menuSweet,
                  menuSavory: data.menuSavory || get().menuState.menuSavory,
                  addonsSweet: data.addonsSweet || get().menuState.addonsSweet,
                  addonsSavory: data.addonsSavory || get().menuState.addonsSavory
                });
              }
            }
          } catch (e) {
            console.error('Failed to fetch config:', e);
          } finally {
            set((state) => ({
              uiState: { ...state.uiState, isConfigLoaded: true }
            }));
          }
        },
      }),
      {
        name: 'martabak-app-store-v2',
        partialize: (state) => ({
          uiState: {
            isDarkMode: state.uiState.isDarkMode,
            uiLang: state.uiState.uiLang,
          },
          checkoutState: {
            customerName: state.checkoutState.customerName,
            customerAddress: state.checkoutState.customerAddress,
            addressNotes: state.checkoutState.addressNotes,
            coordinates: state.checkoutState.coordinates,
            distance: state.checkoutState.distance,
            isLocationConfirmed: state.checkoutState.isLocationConfirmed,
            preorderTime: state.checkoutState.preorderTime,
          }
        }),
      }
    )
  )
);

/** 
 * Hook helper untuk menghitung status promo & toko secara reaktif
 */
export const useStoreComputed = () => {
  const { uiState, storeSettings } = useAppStore();
  const { isHoliday, isOpen } = uiState;
  const { promoStartAt, promoEndAt, isEmergencyClosed } = storeSettings;

  const isPromoScheduledActive = (() => {
    if (isHoliday || isEmergencyClosed) return false;
    if (!promoStartAt && !promoEndAt) return true;
    const now = new Date();
    const start = promoStartAt ? new Date(promoStartAt) : null;
    const end = promoEndAt ? new Date(promoEndAt) : null;
    if (start && now < start) return false;
    if (end && now > end) return false;
    return true;
  })();

  return { isPromoScheduledActive };
};
