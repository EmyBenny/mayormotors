import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Menu,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import type {
  CartItem,
  CurrencyCode,
  LocationId,
  OrderRecord,
  PurchaseType,
  StoreSnapshot,
  Vehicle,
  VehicleCategory,
  VehicleCondition,
} from './types/domain.ts';
import {
  BRAND_ASSETS,
  COMPANY_INFO,
  formatMoney,
  getOnlineAvailableUnits,
  getTotalPhysicalStock,
} from './lib/constants.ts';
import { isApiUnavailableResponse, loadPreviewSnapshot } from './lib/previewStore.ts';
import { BrandLogo } from './components/BrandLogo.tsx';
import { VehicleImage } from './components/VehicleImage.tsx';

const VehicleDetailModal = lazy(() =>
  import('./components/VehicleDetailModal.tsx').then((m) => ({ default: m.VehicleDetailModal })),
);
const InventorySyncDashboard = lazy(() =>
  import('./components/InventorySyncDashboard.tsx').then((m) => ({
    default: m.InventorySyncDashboard,
  })),
);
const CartCheckoutDrawer = lazy(() =>
  import('./components/CartCheckoutDrawer.tsx').then((m) => ({ default: m.CartCheckoutDrawer })),
);
const OrdersAndVisit = lazy(() =>
  import('./components/OrdersAndVisit.tsx').then((m) => ({ default: m.OrdersAndVisit })),
);

const CATEGORIES: ('All' | VehicleCategory)[] = [
  'All',
  'Sedan',
  'SUV',
  'Luxury',
  'Pickup & Truck',
  'Bus & Van',
];

const CONDITIONS: ('All' | VehicleCondition)[] = [
  'All',
  'Brand New',
  'Foreign Used',
  'Nigerian Used',
];

type AppPage = 'storefront' | 'inventory';

interface ToastState {
  message: string;
  tone: 'success' | 'error' | 'info';
}

function getInitialPage(): AppPage {
  if (typeof window !== 'undefined' && window.location.hash === '#/inventory') {
    return 'inventory';
  }
  return 'storefront';
}

export default function App() {
  const [snapshot, setSnapshot] = useState<StoreSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<AppPage>(getInitialPage);
  const [currency, setCurrency] = useState<CurrencyCode>('NGN');
  const [logoVariant, setLogoVariant] = useState<'blue_green' | 'red'>('blue_green');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | VehicleCategory>('All');
  const [conditionFilter, setConditionFilter] = useState<'All' | VehicleCondition>('All');
  const [locationFilter, setLocationFilter] = useState<'all' | LocationId>('all');

  // Interactive panels
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [inspectionPreset, setInspectionPreset] = useState<{
    vehicle?: Vehicle;
    locationId?: LocationId;
  } | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'info') => {
      setToast({ message, tone });
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  // Keep page route synced with hash for shareable / reloadable Inventory Portal URL
  useEffect(() => {
    function handleHashChange() {
      setActivePage(window.location.hash === '#/inventory' ? 'inventory' : 'storefront');
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Load live backend state with automatic seamless fallback to 30-car preview store (e.g. static Vercel deployment)
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    let source: EventSource | null = null;

    const activatePreviewFallback = () => {
      if (!active) return;
      setSnapshot((prev) => prev ?? loadPreviewSnapshot());
      setConnected(false);
      setLoadError(null);
    };

    fetch('/api/state', { signal: controller.signal })
      .then(async (res) => {
        if (isApiUnavailableResponse(res)) {
          activatePreviewFallback();
          return;
        }
        if (!res.ok) {
          activatePreviewFallback();
          return;
        }
        const data = (await res.json()) as StoreSnapshot;
        if (!active) return;
        setSnapshot(data);
        setLoadError(null);
        setConnected(true);

        // Only open SSE when the live backend responded successfully
        source = new EventSource('/api/events');
        source.onopen = () => {
          if (active) setConnected(true);
        };
        source.onmessage = (event) => {
          try {
            const next = JSON.parse(event.data) as StoreSnapshot;
            if (active && Array.isArray(next.vehicles)) {
              setSnapshot(next);
              setConnected(true);
              setLoadError(null);
            }
          } catch {
            // Ignore heartbeat or malformed packet
          }
        };
        source.onerror = () => {
          if (active) setConnected(false);
        };
      })
      .catch((err) => {
        if (active && !(err instanceof DOMException && err.name === 'AbortError')) {
          activatePreviewFallback();
        }
      });

    return () => {
      active = false;
      controller.abort();
      source?.close();
    };
  }, []);

  const vehicles = snapshot?.vehicles ?? [];
  const locations = snapshot?.locations ?? [];

  // Fallback hero list before API responds so hero never renders blank
  const heroVehicles = useMemo(() => {
    if (vehicles.length > 0) return vehicles;
    return [
      { id: 'h1', year: 2023, make: 'Mercedes-Benz', model: 'S-Class', trim: 'S 500 4MATIC', priceNgn: 148000000, imageUrl: BRAND_ASSETS.heroShowroom },
      { id: 'h2', year: 2024, make: 'Toyota', model: 'Camry', trim: 'XSE Sport V6', priceNgn: 46500000, imageUrl: BRAND_ASSETS.carCamryRed },
      { id: 'h3', year: 2023, make: 'Toyota', model: 'Highlander', trim: 'Limited AWD', priceNgn: 68500000, imageUrl: BRAND_ASSETS.carHighlanderWhite },
      { id: 'h4', year: 2023, make: 'Lexus', model: 'IS 350', trim: 'F Sport', priceNgn: 54000000, imageUrl: BRAND_ASSETS.carLexusBlue },
      { id: 'h5', year: 2022, make: 'Mercedes-Benz', model: 'GLE 450', trim: 'AMG Line', priceNgn: 92000000, imageUrl: BRAND_ASSETS.carMercedesBlack },
      { id: 'h6', year: 2024, make: 'Toyota', model: 'Hilux', trim: 'Adventure 4WD', priceNgn: 64500000, imageUrl: BRAND_ASSETS.carHiluxGreen },
    ];
  }, [vehicles]);

  const safeHeroIndex = heroVehicles.length > 0 ? heroSlideIndex % heroVehicles.length : 0;
  const activeHeroCar = heroVehicles[safeHeroIndex];

  // Auto-advance hero car one at a time every 12 seconds
  useEffect(() => {
    if (activePage !== 'storefront' || heroVehicles.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIndex((prev) => (prev + 1) % heroVehicles.length);
    }, 12000);
    return () => window.clearInterval(timer);
  }, [activePage, heroVehicles.length, safeHeroIndex]);

  // Preload only the next hero car image in the background for smooth transitions
  useEffect(() => {
    if (activePage !== 'storefront' || heroVehicles.length <= 1) return;
    const nextCar = heroVehicles[(safeHeroIndex + 1) % heroVehicles.length];
    if (!nextCar?.imageUrl) return;
    const preloader = new Image();
    preloader.decoding = 'async';
    preloader.src = nextCar.imageUrl;
  }, [activePage, heroVehicles, safeHeroIndex]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) ?? null,
    [vehicles, selectedVehicleId],
  );

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (categoryFilter !== 'All' && v.category !== categoryFilter) return false;
      if (conditionFilter !== 'All' && v.condition !== conditionFilter) return false;
      if (locationFilter !== 'all' && v.stockByLocation[locationFilter] === 0) return false;
      if (q) {
        const hay = `${v.year} ${v.make} ${v.model} ${v.trim} ${v.vin} ${v.stockCode} ${v.color}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vehicles, search, categoryFilter, conditionFilter, locationFilter]);

  const heroStats = useMemo(() => {
    let totalUnits = 0;
    let onlineUnits = 0;
    let agborUnits = 0;
    for (const v of vehicles) {
      totalUnits += getTotalPhysicalStock(v);
      onlineUnits += getOnlineAvailableUnits(v);
      agborUnits += v.stockByLocation.agbor_hq;
    }
    return {
      totalUnits,
      onlineUnits,
      agborUnits,
      branchesCount: locations.length || 3,
    };
  }, [vehicles, locations]);

  function openInventoryPortal() {
    setMobileMenuOpen(false);
    setActivePage('inventory');
    if (window.location.hash !== '#/inventory') {
      window.location.hash = '#/inventory';
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openStorefrontSection(sectionId: string) {
    setMobileMenuOpen(false);
    const wasPortal = activePage !== 'storefront';
    setActivePage('storefront');
    if (window.location.hash === '#/inventory') {
      window.location.hash = '#/';
    }
    const doScroll = () => {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    if (wasPortal) {
      requestAnimationFrame(() => setTimeout(doScroll, 40));
    } else {
      doScroll();
    }
  }

  function handleAddToCart(
    vehicleId: string,
    purchaseType: PurchaseType = 'full_purchase',
    preferredLocation?: LocationId,
  ) {
    const vehicle = vehicles.find((v) => v.id === vehicleId);
    if (!vehicle) return;
    const chosenLocation: LocationId =
      preferredLocation && vehicle.stockByLocation[preferredLocation] > 0
        ? preferredLocation
        : locations.find((l) => vehicle.stockByLocation[l.id] > 0)?.id ?? 'agbor_hq';

    if (vehicle.stockByLocation[chosenLocation] < 1) {
      notify('This vehicle is currently out of stock across branches.', 'error');
      return;
    }

    setCart((prev) => [...prev, { vehicleId, purchaseType, sourceLocationId: chosenLocation }]);
    setCartOpen(true);
    notify(
      `${vehicle.year} ${vehicle.make} ${vehicle.model} added to cart (${purchaseType === 'deposit_hold' ? '10% Hold' : 'Full Purchase'}).`,
      'success',
    );
  }

  function handleRemoveCartItem(index: number) {
    setCart((prev) => prev.filter((_, idx) => idx !== index));
  }

  function handleTogglePurchaseType(index: number, next: PurchaseType) {
    setCart((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, purchaseType: next } : item)),
    );
  }

  function handleOrderCompleted(order: OrderRecord, nextSnapshot: StoreSnapshot) {
    setSnapshot(nextSnapshot);
    setCart([]);
    notify(`Order ${order.reference} confirmed — inventory synced live.`, 'success');
  }

  return (
    <div className="min-h-screen bg-[#060608] text-[#F8FAFC]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#060608]/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:gap-8 sm:px-6">
          {/* Zone 1: Brand Mark */}
          <a
            href="#/"
            onClick={(e) => {
              e.preventDefault();
              openStorefrontSection('showroom');
            }}
            className="flex shrink-0 items-center gap-3 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563EB]"
          >
            <BrandLogo variant={logoVariant} size="sm" />
            <span className="font-display text-2xl font-bold tracking-wide text-white">
              Mayor Motors
            </span>
          </a>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav className="hidden items-center gap-7 text-sm font-medium text-zinc-300 md:flex">
            <button
              type="button"
              onClick={() => openStorefrontSection('catalog')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                activePage === 'storefront' ? 'text-white' : 'text-zinc-400'
              }`}
            >
              Showroom
            </button>
            <button
              type="button"
              onClick={openInventoryPortal}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                activePage === 'inventory'
                  ? 'text-[#22C55E] underline underline-offset-8'
                  : 'text-zinc-300'
              }`}
            >
              Inventory Portal
            </button>
            <button
              type="button"
              onClick={() => openStorefrontSection('orders')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white"
            >
              Orders
            </button>
            <button
              type="button"
              onClick={() => openStorefrontSection('visit')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white"
            >
              Visit Agbor
            </button>
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              aria-label={`Open cart (${cart.length} ${cart.length === 1 ? 'item' : 'items'})`}
              onClick={() => setCartOpen(true)}
              className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 text-[#DC2626] transition-colors hover:bg-[#DC2626]/20 sm:h-auto sm:w-auto sm:gap-2 sm:border-transparent sm:bg-[#DC2626] sm:px-4 sm:py-2 sm:text-sm sm:font-semibold sm:text-white sm:whitespace-nowrap sm:hover:bg-[#B91C1C]"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Cart ({cart.length})</span>
              {cart.length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 font-mono text-[10px] font-semibold leading-none text-white sm:hidden">
                  {cart.length}
                </span>
              )}
            </button>
            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-zinc-200 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <nav className="border-t border-white/10 bg-[#0A0C0F] px-6 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium text-zinc-200">
              <button type="button" onClick={() => openStorefrontSection('catalog')} className="py-1.5 text-left">
                Showroom
              </button>
              <button
                type="button"
                onClick={openInventoryPortal}
                className={`py-1.5 text-left ${activePage === 'inventory' ? 'text-[#22C55E]' : ''}`}
              >
                Inventory Portal
              </button>
              <button type="button" onClick={() => openStorefrontSection('orders')} className="py-1.5 text-left">
                Orders
              </button>
              <button type="button" onClick={() => openStorefrontSection('visit')} className="py-1.5 text-left">
                Visit Agbor
              </button>
            </div>
          </nav>
        )}
      </header>

      {activePage === 'inventory' ? (
        /* DEDICATED MULTI-LOCATION INVENTORY MANAGEMENT PORTAL PAGE */
        <main className="min-h-[calc(100vh-4rem)] bg-[#060608]">
          <div className="border-b border-white/10 bg-[#0B0D11]">
            <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-6 py-6 sm:flex-row sm:items-center">
              <div>
                <button
                  type="button"
                  onClick={() => openStorefrontSection('showroom')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Customer Storefront
                </button>
                <p className="mt-2 text-xs text-[#22C55E]">
                  {COMPANY_INFO.name} Operations Portal · {connected ? 'Live Sync Active' : 'Local Preview Sync Ready'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center rounded-lg bg-[#0E1014] p-1 ring-1 ring-white/10">
                  <button
                    type="button"
                    onClick={() => setCurrency('NGN')}
                    className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                      currency === 'NGN' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    ₦ NGN
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency('USD')}
                    className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                      currency === 'USD' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    $ USD
                  </button>
                </div>
              </div>
            </div>
          </div>

          {loadError && (
            <div className="mx-auto max-w-7xl px-6 pt-8">
              <div className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-4 py-3 text-sm text-[#FCA5A5]">
                {loadError}
              </div>
            </div>
          )}

          {!snapshot ? (
            <div className="mx-auto max-w-7xl px-6 py-16">
              <div className="h-80 animate-pulse rounded-xl border border-white/10 bg-[#0E1014]" />
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="mx-auto max-w-7xl px-6 py-16">
                  <div className="h-80 animate-pulse rounded-xl border border-white/10 bg-[#0E1014]" />
                </div>
              }
            >
              <InventorySyncDashboard
                snapshot={snapshot}
                currency={currency}
                connected={connected}
                onSyncSnapshot={setSnapshot}
                onNotify={notify}
              />
            </Suspense>
          )}
        </main>
      ) : (
        /* CUSTOMER STOREFRONT PAGE */
        <main>
          {/* Hero Showroom Section — Single-Car Bright Crossfade Slideshow (12s interval) */}
          <section id="showroom" className="relative overflow-hidden border-b border-white/10">
            <div className="relative min-h-[600px] w-full bg-[#0A0C10]">
              {heroVehicles.map((car, idx) => {
                const isActive = idx === safeHeroIndex;
                const isPrev =
                  heroVehicles.length > 1 &&
                  idx === (safeHeroIndex - 1 + heroVehicles.length) % heroVehicles.length;
                if (!isActive && !isPrev) return null;
                return (
                  <div
                    key={car.id}
                    aria-hidden={!isActive}
                    className={`absolute inset-0 will-change-opacity transition-opacity duration-1000 ease-in-out ${
                      isActive ? 'opacity-100' : 'pointer-events-none opacity-0'
                    }`}
                  >
                    <VehicleImage
                      src={car.imageUrl}
                      alt={`${car.year} ${car.make} ${car.model}`}
                      loading={isActive ? 'eager' : 'lazy'}
                      decoding="async"
                      fetchPriority={isActive && safeHeroIndex === 0 ? 'high' : 'auto'}
                      className="h-full w-full object-cover object-center brightness-[1.12] contrast-[1.03]"
                    />
                  </div>
                );
              })}

              {/* Subtle localized scrims: bright showcase car, crisp legible headline */}
              <div className="absolute inset-0 bg-gradient-to-r from-[#060608]/75 via-[#060608]/25 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#060608]/72 via-transparent to-[#060608]/15" />

              {/* Subtle Slide Navigation Arrows */}
              {heroVehicles.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous featured vehicle"
                    onClick={() =>
                      setHeroSlideIndex(
                        (prev) => (prev - 1 + heroVehicles.length) % heroVehicles.length,
                      )
                    }
                    className="absolute top-1/2 left-4 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur-xs transition-colors hover:bg-black/65 sm:flex"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next featured vehicle"
                    onClick={() =>
                      setHeroSlideIndex((prev) => (prev + 1) % heroVehicles.length)
                    }
                    className="absolute top-1/2 right-4 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/35 text-white backdrop-blur-xs transition-colors hover:bg-black/65 sm:flex"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}

              <div className="relative z-10 mx-auto flex min-h-[600px] max-w-7xl flex-col justify-end px-6 py-14 lg:py-20">
                <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
                  <div className="max-w-2xl">
                    <p className="text-xs font-medium text-zinc-100 drop-shadow-sm">
                      {COMPANY_INFO.parentCompany} · {COMPANY_INFO.shortAddress} · {COMPANY_INFO.primaryPhone}
                    </p>
                    <h1 className="font-display mt-3 text-[clamp(2.75rem,6vw,4.75rem)] font-bold leading-[0.98] tracking-tight text-white drop-shadow-md">
                      Quality Cars, Trusted Service.
                    </h1>
                    <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-100 drop-shadow-sm">
                      Genuine clean sedans, SUVs, luxury editions, pickups, and commercial buses synced in real time between our Agbor showroom, regional lots, and online checkout.
                    </p>
                    <div className="mt-8 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openStorefrontSection('catalog')}
                        className="rounded-lg bg-[#DC2626] px-6 py-3 text-sm font-semibold text-white whitespace-nowrap shadow-lg transition-colors hover:bg-[#B91C1C]"
                      >
                        Explore Showroom
                      </button>
                    </div>
                  </div>

                  {/* Active Featured Car Label & Slide Indicators */}
                  {activeHeroCar && (
                    <div className="flex flex-col items-start gap-3 lg:items-end">
                      <button
                        type="button"
                        onClick={() => {
                          if (vehicles.some((v) => v.id === activeHeroCar.id)) {
                            setSelectedVehicleId(activeHeroCar.id);
                          }
                        }}
                        className="rounded-lg border border-white/20 bg-black/45 px-4 py-2.5 text-left backdrop-blur-sm transition-colors hover:bg-black/65 lg:text-right"
                      >
                        <p className="text-[11px] text-zinc-300">
                          Now Showing · {safeHeroIndex + 1} of {heroVehicles.length}
                        </p>
                        <p className="text-sm font-semibold text-white">
                          {activeHeroCar.year} {activeHeroCar.make} {activeHeroCar.model} {activeHeroCar.trim}
                        </p>
                        <p className="font-mono text-xs tabular-nums text-[#22C55E]">
                          {formatMoney(activeHeroCar.priceNgn, currency)}
                        </p>
                      </button>
                      <div className="flex w-full max-w-[260px] flex-col gap-2 lg:items-end">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                          <div
                            className="h-full rounded-full bg-[#DC2626] transition-all duration-500"
                            style={{
                              width: `${((safeHeroIndex + 1) / heroVehicles.length) * 100}%`,
                            }}
                          />
                        </div>
                        <div className="flex items-center gap-1.5" role="tablist" aria-label="Featured vehicles">
                          <button
                            type="button"
                            onClick={() =>
                              setHeroSlideIndex(
                                (prev) => (prev - 1 + heroVehicles.length) % heroVehicles.length,
                              )
                            }
                            aria-label="Previous hero vehicle"
                            className="rounded border border-white/20 bg-black/40 px-2 py-0.5 text-[11px] text-white hover:bg-black/70"
                          >
                            Prev
                          </button>
                          <span className="font-mono text-[11px] tabular-nums text-zinc-200">
                            {safeHeroIndex + 1} / {heroVehicles.length}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setHeroSlideIndex((prev) => (prev + 1) % heroVehicles.length)
                            }
                            aria-label="Next hero vehicle"
                            className="rounded border border-white/20 bg-black/40 px-2 py-0.5 text-[11px] text-white hover:bg-black/70"
                          >
                            Next
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Full-width 4-column summary strip below Hero */}
            <div className="border-t border-white/10 bg-[#0B0D11]">
              <div className="mx-auto grid max-w-7xl grid-cols-2 divide-y divide-white/10 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                <div className="px-6 py-5">
                  <p className="text-xs text-zinc-400">Units In Stock</p>
                  <p className="font-mono mt-1 text-2xl font-semibold tabular-nums text-white">
                    {heroStats.totalUnits}
                  </p>
                </div>
                <div className="px-6 py-5">
                  <p className="text-xs text-zinc-400">Available Online Now</p>
                  <p className="font-mono mt-1 text-2xl font-semibold tabular-nums text-[#3B82F6]">
                    {heroStats.onlineUnits}
                  </p>
                </div>
                <div className="px-6 py-5">
                  <p className="text-xs text-zinc-400">Agbor Head Office</p>
                  <p className="font-mono mt-1 text-2xl font-semibold tabular-nums text-[#22C55E]">
                    {heroStats.agborUnits}
                  </p>
                </div>
                <div className="px-6 py-5">
                  <p className="text-xs text-zinc-400">Synced Branches</p>
                  <p className="font-mono mt-1 text-2xl font-semibold tabular-nums text-white">
                    {heroStats.branchesCount}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Loading / Error State */}
          {loadError && (
            <div className="mx-auto max-w-7xl px-6 py-8">
              <div className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 px-4 py-3 text-sm text-[#FCA5A5]">
                {loadError}
              </div>
            </div>
          )}

          {/* Vehicle Showroom Catalog */}
          <section id="catalog" className="mx-auto max-w-7xl px-6 py-16">
            <div className="mb-8 flex flex-col justify-between gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end">
              <div>
                <p className="text-xs font-medium text-[#DC2626]">Online & Showroom Stock</p>
                <h2 className="font-display mt-1 text-4xl font-bold tracking-tight text-white">
                  Available Vehicles
                </h2>
              </div>

              {/* Currency & Official Logo Color Switch */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center rounded-lg bg-[#0E1014] p-1 ring-1 ring-white/10">
                  <button
                    type="button"
                    onClick={() => setCurrency('NGN')}
                    className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                      currency === 'NGN' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    ₦ NGN
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency('USD')}
                    className={`rounded-md px-3 py-1.5 font-mono text-xs font-medium transition-colors ${
                      currency === 'USD' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    $ USD
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setLogoVariant((prev) => (prev === 'blue_green' ? 'red' : 'blue_green'))
                  }
                  className="rounded-lg border border-white/15 bg-[#0E1014] px-3 py-2 text-xs font-medium text-zinc-300 whitespace-nowrap transition-colors hover:border-white/30 hover:text-white"
                >
                  Logo: {logoVariant === 'blue_green' ? 'Blue / Green' : 'Red'}
                </button>
              </div>
            </div>

            {/* Interactive Filters Toolbar */}
            <div className="mb-8 space-y-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0E1014] p-1 ring-1 ring-white/10">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        categoryFilter === cat
                          ? 'bg-[#2563EB] text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative min-w-[220px] flex-1 sm:flex-initial">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="search"
                      placeholder="Search make, model, VIN..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#0E1014] py-2 pr-3 pl-9 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <select
                    aria-label="Filter by condition"
                    value={conditionFilter}
                    onChange={(e) => setConditionFilter(e.target.value as 'All' | VehicleCondition)}
                    className="rounded-lg border border-white/15 bg-[#0E1014] px-3 py-2 text-xs text-zinc-200 focus:border-[#2563EB] focus:outline-none"
                  >
                    {CONDITIONS.map((cond) => (
                      <option key={cond} value={cond}>
                        {cond === 'All' ? 'All Conditions' : cond}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter by dealership branch"
                    value={locationFilter}
                    onChange={(e) => setLocationFilter(e.target.value as 'all' | LocationId)}
                    className="rounded-lg border border-white/15 bg-[#0E1014] px-3 py-2 text-xs text-zinc-200 focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="all">All Branches</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        In Stock: {loc.shortName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* 3-Column Uniform Vehicle Grid */}
            {!snapshot ? (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    className="h-96 animate-pulse rounded-xl border border-white/10 bg-[#0E1014]"
                  />
                ))}
              </div>
            ) : filteredVehicles.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0E1014] py-16 text-center">
                <p className="text-base font-medium text-white">No vehicles match your filters</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('All');
                    setConditionFilter('All');
                    setLocationFilter('all');
                  }}
                  className="mt-3 text-sm font-medium text-[#3B82F6] hover:underline"
                >
                  Reset all filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filteredVehicles.map((v) => {
                  const totalPhys = getTotalPhysicalStock(v);
                  const onlineAvail = getOnlineAvailableUnits(v);
                  const inStock = totalPhys > 0 && v.status !== 'Sold';

                  return (
                    <article
                      key={v.id}
                      className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0E1014] transition-transform duration-200 hover:-translate-y-0.5 hover:border-white/25"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedVehicleId(v.id)}
                        className="block aspect-[4/3] w-full overflow-hidden bg-[#060608] text-left"
                      >
                        <VehicleImage
                          src={v.imageUrl}
                          alt={`${v.year} ${v.make} ${v.model} ${v.trim}`}
                          className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </button>

                      <div className="flex flex-1 flex-col p-5">
                        <p className="text-xs text-zinc-400">
                          {v.year} · {v.category} · {v.condition} · {(v.gallery?.length || 1)} photos
                        </p>
                        <h3 className="mt-1 text-lg font-semibold leading-snug text-white">
                          <button
                            type="button"
                            onClick={() => setSelectedVehicleId(v.id)}
                            className="text-left hover:underline"
                          >
                            {v.make} {v.model}{' '}
                            <span className="font-normal text-zinc-400">{v.trim}</span>
                          </button>
                        </h3>

                        <div className="mt-3 flex items-baseline justify-between gap-2">
                          <span className="font-mono text-xl font-semibold tabular-nums text-white">
                            {formatMoney(v.priceNgn, currency)}
                          </span>
                          <span className="text-xs text-zinc-400">
                            {v.transmission} · {v.fuelType}
                          </span>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                          <span
                            className={
                              inStock
                                ? 'font-medium text-[#22C55E]'
                                : v.status === 'Reserved'
                                  ? 'font-medium text-[#3B82F6]'
                                  : 'font-medium text-[#EF4444]'
                            }
                          >
                            {inStock ? `${totalPhys} In Stock` : v.status}
                          </span>
                          <span className="font-mono tabular-nums text-zinc-400">
                            Agbor {v.stockByLocation.agbor_hq} · Online {onlineAvail}
                          </span>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedVehicleId(v.id)}
                            className="rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-white whitespace-nowrap transition-colors hover:border-white/35 hover:bg-white/5"
                          >
                            View Details
                          </button>
                          <button
                            type="button"
                            disabled={!inStock}
                            onClick={() => handleAddToCart(v.id, 'full_purchase')}
                            className="rounded-lg bg-[#DC2626] px-3 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
                          >
                            {inStock ? 'Add to Cart' : 'Unavailable'}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Orders Tracker & Visit Agbor Section */}
          {snapshot && (
            <div className="border-t border-white/10 bg-[#08090C] [content-visibility:auto] [contain-intrinsic-size:auto_700px]">
              <Suspense
                fallback={
                  <div className="mx-auto max-w-7xl px-6 py-16">
                    <div className="h-64 animate-pulse rounded-xl border border-white/10 bg-[#0E1014]" />
                  </div>
                }
              >
                <OrdersAndVisit
                  snapshot={snapshot}
                  currency={currency}
                  inspectionPreset={inspectionPreset}
                  onSyncSnapshot={setSnapshot}
                  onNotify={notify}
                />
              </Suspense>
            </div>
          )}
        </main>
      )}

      {/* Clean Footer */}
      <footer className="border-t border-white/10 bg-[#060608] py-12">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 px-6 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <BrandLogo variant={logoVariant === 'red' ? 'blue_green' : 'red'} size="md" />
            <div>
              <p className="font-display text-2xl font-bold text-white">{COMPANY_INFO.name}</p>
              <p className="text-xs text-zinc-400">
                {COMPANY_INFO.parentCompany} · {COMPANY_INFO.tagline}
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                {COMPANY_INFO.address} · Tel: {COMPANY_INFO.primaryPhone} · {COMPANY_INFO.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-zinc-400">
            <button type="button" onClick={() => openStorefrontSection('catalog')} className="hover:text-white">
              Showroom
            </button>
            <button type="button" onClick={openInventoryPortal} className="hover:text-white">
              Inventory Portal
            </button>
            <button type="button" onClick={() => openStorefrontSection('orders')} className="hover:text-white">
              Orders
            </button>
            <button type="button" onClick={() => openStorefrontSection('visit')} className="hover:text-white">
              Agbor Showroom
            </button>
            <span className="text-zinc-600">© {new Date().getFullYear()} Mayor Motors</span>
          </div>
        </div>
      </footer>

      {/* Modals & Drawers — loaded on demand */}
      {selectedVehicle && (
        <Suspense fallback={null}>
          <VehicleDetailModal
            vehicle={selectedVehicle}
            locations={locations}
            currency={currency}
            onClose={() => setSelectedVehicleId(null)}
            onAddToCart={handleAddToCart}
            onBookInspection={(vehicle, locationId) => {
              setInspectionPreset({ vehicle, locationId });
              openStorefrontSection('visit');
            }}
          />
        </Suspense>
      )}

      {cartOpen && (
        <Suspense fallback={null}>
          <CartCheckoutDrawer
            open={cartOpen}
            cart={cart}
            vehicles={vehicles}
            currency={currency}
            paymentGatewayLabel={
              snapshot?.paymentGatewayMode.label ?? 'Verified Sandbox Checkout'
            }
            onClose={() => setCartOpen(false)}
            onRemoveItem={handleRemoveCartItem}
            onTogglePurchaseType={handleTogglePurchaseType}
            onOrderCompleted={handleOrderCompleted}
          />
        </Suspense>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-5 bottom-5 z-50 max-w-sm rounded-lg border px-4 py-3 text-sm font-medium shadow-xl ${
            toast.tone === 'success'
              ? 'border-[#16A34A]/50 bg-[#0E1611] text-[#86EFAC]'
              : toast.tone === 'error'
                ? 'border-[#DC2626]/50 bg-[#1A0E0E] text-[#FCA5A5]'
                : 'border-[#2563EB]/50 bg-[#0E121A] text-[#93C5FD]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
