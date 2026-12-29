import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  X,
} from 'lucide-react';
import type {
  CurrencyCode,
  DealershipLocation,
  LocationId,
  PurchaseType,
  Vehicle,
} from '../types/domain.ts';
import {
  buildDefaultGallery,
  DEPOSIT_RATE,
  formatMoney,
  getOnlineAvailableUnits,
  getTotalPhysicalStock,
} from '../lib/constants.ts';
import { VehicleImage } from './VehicleImage.tsx';

interface VehicleDetailModalProps {
  vehicle: Vehicle | null;
  locations: DealershipLocation[];
  currency: CurrencyCode;
  onClose: () => void;
  onAddToCart: (vehicleId: string, purchaseType: PurchaseType, sourceLocationId: LocationId) => void;
  onBookInspection: (vehicle: Vehicle, locationId: LocationId) => void;
}

export function VehicleDetailModal({
  vehicle,
  locations,
  currency,
  onClose,
  onAddToCart,
  onBookInspection,
}: VehicleDetailModalProps) {
  const firstInStock = useMemo<LocationId>(() => {
    if (!vehicle) return 'agbor_hq';
    for (const loc of locations) {
      if (vehicle.stockByLocation[loc.id] > 0) return loc.id;
    }
    return 'agbor_hq';
  }, [vehicle, locations]);

  const [selectedLocation, setSelectedLocation] = useState<LocationId>(firstInStock);
  const [purchaseType, setPurchaseType] = useState<PurchaseType>('full_purchase');
  const [photoIndex, setPhotoIndex] = useState(0);

  const gallery = useMemo(() => {
    if (!vehicle) return [];
    if (Array.isArray(vehicle.gallery) && vehicle.gallery.length > 0) {
      return vehicle.gallery;
    }
    return buildDefaultGallery(vehicle.imageUrl);
  }, [vehicle]);

  useEffect(() => {
    setPhotoIndex(0);
    setSelectedLocation(firstInStock);
  }, [vehicle?.id, firstInStock]);

  useEffect(() => {
    if (!vehicle || gallery.length <= 1) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') {
        setPhotoIndex((i) => (i + 1) % gallery.length);
      } else if (e.key === 'ArrowLeft') {
        setPhotoIndex((i) => (i - 1 + gallery.length) % gallery.length);
      } else if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [vehicle, gallery.length, onClose]);

  if (!vehicle) return null;

  const activePhoto = gallery[photoIndex] ?? gallery[0];
  const activeLocation: LocationId =
    vehicle.stockByLocation[selectedLocation] > 0 ? selectedLocation : firstInStock;

  const totalPhysical = getTotalPhysicalStock(vehicle);
  const onlineAvailable = getOnlineAvailableUnits(vehicle);
  const branchStock = vehicle.stockByLocation[activeLocation];
  const canBuy = totalPhysical > 0 && vehicle.status !== 'Sold' && branchStock > 0;
  const depositAmount = Math.round(vehicle.priceNgn * DEPOSIT_RATE);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${vehicle.year} ${vehicle.make} ${vehicle.model} details`}
      onClick={onClose}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-xl border border-white/10 bg-[#0E1014] text-[#F8FAFC] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#0E1014]/95 px-6 py-4 backdrop-blur-sm">
          <div className="min-w-0">
            <p className="text-xs text-zinc-400">
              {vehicle.stockCode} · VIN {vehicle.vin} · {gallery.length} Photos
            </p>
            <h2 className="font-display truncate text-2xl font-bold tracking-tight text-white">
              {vehicle.year} {vehicle.make} {vehicle.model} {vehicle.trim}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vehicle details"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 text-zinc-300 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-12">
          {/* Left: Interactive 6+ Photo Gallery & Complete Specs */}
          <div className="space-y-7 lg:col-span-8">
            <div className="space-y-3">
              <div className="relative overflow-hidden rounded-lg bg-[#060608] ring-1 ring-white/10">
                <VehicleImage
                  src={activePhoto.url}
                  alt={activePhoto.label}
                  loading="eager"
                  fetchPriority="high"
                  className="aspect-[4/3] w-full object-cover"
                />
                {gallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoIndex((i) => (i - 1 + gallery.length) % gallery.length)
                      }
                      aria-label="Previous photo"
                      className="absolute top-1/2 left-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/65 text-white transition-colors hover:bg-black/90"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoIndex((i) => (i + 1) % gallery.length)}
                      aria-label="Next photo"
                      className="absolute top-1/2 right-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/65 text-white transition-colors hover:bg-black/90"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
                <div className="flex items-center justify-between bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 py-3 text-xs text-white absolute inset-x-0 bottom-0">
                  <span className="font-medium">{activePhoto.label}</span>
                  <span className="font-mono tabular-nums text-zinc-200">
                    {photoIndex + 1} / {gallery.length}
                  </span>
                </div>
              </div>

              {/* Thumbnail Strip */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {gallery.map((photo, idx) => (
                  <button
                    key={`${photo.url}-${idx}`}
                    type="button"
                    onClick={() => setPhotoIndex(idx)}
                    aria-label={`View photo ${idx + 1}: ${photo.label}`}
                    className={`overflow-hidden rounded-md bg-[#060608] ring-2 transition-all ${
                      idx === photoIndex
                        ? 'ring-[#DC2626] opacity-100'
                        : 'ring-white/10 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <VehicleImage
                      src={photo.url}
                      alt={photo.label}
                      className="aspect-[4/3] w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Full Description */}
            <div className="border-t border-white/10 pt-5">
              <h3 className="text-base font-semibold text-white">Vehicle Overview</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                {vehicle.description}
              </p>
            </div>

            {/* Complete Technical Specification Sheet */}
            <div className="border-t border-white/10 pt-5">
              <h3 className="mb-4 text-base font-semibold text-white">
                Complete Specifications
              </h3>
              <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-zinc-400">Condition</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{vehicle.condition}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Mileage</p>
                  <p className="font-mono mt-0.5 text-sm tabular-nums text-white">
                    {vehicle.mileageKm.toLocaleString('en-NG')} km
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Transmission</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{vehicle.transmission}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Engine</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{vehicle.engine}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Horsepower</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{vehicle.specs.horsepower}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Torque</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{vehicle.specs.torque}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Fuel / Drivetrain</p>
                  <p className="mt-0.5 text-sm font-medium text-white">
                    {vehicle.fuelType} · {vehicle.drivetrain}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Fuel Economy</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{vehicle.specs.fuelEconomy}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Fuel Tank</p>
                  <p className="font-mono mt-0.5 text-sm tabular-nums text-white">
                    {vehicle.specs.fuelTankLiters} L
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Ground Clearance</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{vehicle.specs.groundClearance}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Cargo / Payload</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{vehicle.specs.cargoCapacity}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Doors / Seating</p>
                  <p className="font-mono mt-0.5 text-sm tabular-nums text-white">
                    {vehicle.specs.doors} doors · {vehicle.seats} seats
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Exterior Color</p>
                  <p className="mt-0.5 flex items-center gap-2 text-sm font-medium text-white">
                    <span
                      className="inline-block h-3 w-3 rounded-sm ring-1 ring-white/25"
                      style={{ backgroundColor: vehicle.colorHex }}
                    />
                    {vehicle.color}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Interior Color</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{vehicle.specs.interiorColor}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Upholstery</p>
                  <p className="mt-0.5 text-sm font-medium text-white">{vehicle.specs.upholstery}</p>
                </div>
              </div>
            </div>

            {/* Origin, Customs, Accident & Warranty History */}
            <div className="border-t border-white/10 pt-5">
              <h3 className="mb-4 text-base font-semibold text-white">
                Documentation, Origin & Inspection History
              </h3>
              <div className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-lg border border-white/10 bg-[#14171D] p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-zinc-400">Origin / Import</p>
                  <p className="mt-0.5 text-white">{vehicle.history.origin}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Customs Duty Status</p>
                  <p className="mt-0.5 text-[#22C55E]">{vehicle.history.customsStatus}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Registration Status</p>
                  <p className="mt-0.5 text-white">{vehicle.history.registrationStatus}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Accident History</p>
                  <p className="mt-0.5 text-white">{vehicle.history.accidentHistory}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Service History</p>
                  <p className="mt-0.5 text-white">{vehicle.history.serviceHistory}</p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Keys & Warranty</p>
                  <p className="mt-0.5 text-white">
                    {vehicle.history.keysIncluded} keys · {vehicle.history.warranty}
                  </p>
                </div>
              </div>
            </div>

            {/* Safety & Comfort Feature Lists */}
            <div className="grid grid-cols-1 gap-6 border-t border-white/10 pt-5 sm:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Safety & Driver Assistance</h3>
                <ul className="mt-3 space-y-2">
                  {vehicle.safetyFeatures.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs text-zinc-300">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#22C55E]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Comfort & Technology</h3>
                <ul className="mt-3 space-y-2">
                  {vehicle.comfortFeatures.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-xs text-zinc-300">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="lg:col-span-4">
            <div className="sticky top-24 rounded-lg border border-white/10 bg-[#14171D] p-5">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <p className="text-xs text-zinc-400">Showroom & Online Price</p>
                  <p className="font-mono mt-1 text-2xl font-semibold tabular-nums text-white">
                    {formatMoney(vehicle.priceNgn, currency)}
                  </p>
                </div>
                <span
                  className={`text-xs font-medium ${
                    vehicle.status === 'Available' && totalPhysical > 0
                      ? 'text-[#22C55E]'
                      : vehicle.status === 'Reserved'
                        ? 'text-[#3B82F6]'
                        : 'text-[#EF4444]'
                  }`}
                >
                  {vehicle.status} · {onlineAvailable} Online
                </span>
              </div>

              {/* Multi-location real-time availability selector */}
              <div className="mt-5 border-t border-white/10 pt-4">
                <p className="mb-2.5 text-xs font-medium text-zinc-300">
                  Select pickup / fulfillment branch (live stock)
                </p>
                <div className="space-y-2">
                  {locations.map((loc) => {
                    const count = vehicle.stockByLocation[loc.id];
                    const selected = activeLocation === loc.id;
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        disabled={count === 0}
                        onClick={() => setSelectedLocation(loc.id)}
                        className={`flex w-full items-center justify-between rounded-md border px-3 py-2.5 text-left text-sm transition-colors ${
                          selected
                            ? 'border-[#2563EB] bg-[#2563EB]/15 text-white'
                            : count > 0
                              ? 'border-white/10 bg-[#0E1014] text-zinc-200 hover:border-white/25'
                              : 'cursor-not-allowed border-white/5 bg-[#0A0C0F] text-zinc-500'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <MapPin className="h-4 w-4 shrink-0 text-zinc-400" />
                          <span className="truncate font-medium">{loc.name}</span>
                        </span>
                        <span
                          className={`ml-2 shrink-0 font-mono text-xs tabular-nums ${
                            count > 0 ? 'text-[#22C55E]' : 'text-zinc-500'
                          }`}
                        >
                          {count} {count === 1 ? 'unit' : 'units'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Full purchase vs 10% Deposit Hold */}
              <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-[#0A0C0F] p-1">
                <button
                  type="button"
                  onClick={() => setPurchaseType('full_purchase')}
                  className={`rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    purchaseType === 'full_purchase'
                      ? 'bg-white text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Full Purchase
                </button>
                <button
                  type="button"
                  onClick={() => setPurchaseType('deposit_hold')}
                  className={`rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    purchaseType === 'deposit_hold'
                      ? 'bg-white text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  10% Deposit Hold
                </button>
              </div>

              <div className="mt-4 flex items-center justify-between text-xs text-zinc-400">
                <span>
                  {purchaseType === 'deposit_hold'
                    ? 'Refundable 72-hour branch reservation'
                    : 'Immediate invoice & delivery clearance'}
                </span>
                <span className="font-mono font-medium tabular-nums text-white">
                  {formatMoney(
                    purchaseType === 'deposit_hold' ? depositAmount : vehicle.priceNgn,
                    currency,
                  )}
                </span>
              </div>

              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => {
                    onAddToCart(vehicle.id, purchaseType, activeLocation);
                    onClose();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#DC2626] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500"
                >
                  <ShoppingBag className="h-4 w-4" />
                  {canBuy
                    ? purchaseType === 'deposit_hold'
                      ? 'Reserve with 10% Deposit'
                      : 'Add Vehicle to Cart'
                    : 'Currently Out of Stock'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onBookInspection(vehicle, activeLocation);
                  }}
                  className="w-full rounded-lg border border-white/15 bg-transparent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:border-white/35 hover:bg-white/5"
                >
                  Book Physical Inspection
                </button>
              </div>

              <div className="mt-4 flex items-center gap-2 text-xs text-zinc-400">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#22C55E]" />
                <span>Real-time reservation syncs instantly across all branches</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
