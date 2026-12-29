import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Globe,
  KeyRound,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type {
  CurrencyCode,
  DealershipLocation,
  LocationId,
  StoreSnapshot,
  Vehicle,
  VehicleCategory,
  VehicleCondition,
  VehiclePhoto,
  VehicleStatus,
} from '../types/domain.ts';
import {
  BRAND_ASSETS,
  buildDefaultGallery,
  formatCompactNgn,
  formatMoney,
  getOnlineAvailableUnits,
  getTotalPhysicalStock,
  MIN_VEHICLE_PHOTOS,
} from '../lib/constants.ts';
import {
  addPreviewVehicle,
  adjustPreviewStock,
  isApiUnavailableResponse,
  transferPreviewStock,
  updatePreviewVehicle,
} from '../lib/previewStore.ts';
import { getAuthHeaders } from '../services/authAdapter.ts';
import { VehiclePhotoManager } from './VehiclePhotoManager.tsx';
import { VehicleEditorModal } from './VehicleEditorModal.tsx';

interface InventorySyncDashboardProps {
  snapshot: StoreSnapshot;
  currency: CurrencyCode;
  connected: boolean;
  onSyncSnapshot: (next: StoreSnapshot) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function InventorySyncDashboard({
  snapshot,
  currency,
  connected,
  onSyncSnapshot,
  onNotify,
}: InventorySyncDashboardProps) {
  const { vehicles, locations, syncLog } = snapshot;

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [transferVehicleId, setTransferVehicleId] = useState<string>(vehicles[0]?.id ?? '');
  const [transferFrom, setTransferFrom] = useState<LocationId>('lagos_yard');
  const [transferTo, setTransferTo] = useState<LocationId>('agbor_hq');
  const [transferQty, setTransferQty] = useState<number>(1);
  const [transferError, setTransferError] = useState<string | null>(null);

  // Add Vehicle form state
  const [make, setMake] = useState('Toyota');
  const [model, setModel] = useState('');
  const [trim, setTrim] = useState('');
  const [year, setYear] = useState<number>(2024);
  const [vin, setVin] = useState('');
  const [category, setCategory] = useState<VehicleCategory>('SUV');
  const [condition, setCondition] = useState<VehicleCondition>('Foreign Used');
  const [priceNgn, setPriceNgn] = useState<number>(48000000);
  const [mileageKm, setMileageKm] = useState<number>(15000);
  const [color, setColor] = useState('Obsidian Black');
  const [description, setDescription] = useState('');
  const [addPhotos, setAddPhotos] = useState<VehiclePhoto[]>(() =>
    buildDefaultGallery(BRAND_ASSETS.carHighlanderWhite),
  );
  const [stockAgbor, setStockAgbor] = useState<number>(1);
  const [stockAsaba, setStockAsaba] = useState<number>(1);
  const [stockLagos, setStockLagos] = useState<number>(0);
  const [formError, setFormError] = useState<string | null>(null);

  const editingVehicle = useMemo(
    () => vehicles.find((v) => v.id === editingVehicleId) ?? null,
    [vehicles, editingVehicleId],
  );

  const metrics = useMemo(() => {
    let totalPhysical = 0;
    let totalOnline = 0;
    let totalReserved = 0;
    let totalValueNgn = 0;
    const byBranch: Record<LocationId, number> = {
      agbor_hq: 0,
      asaba_hub: 0,
      lagos_yard: 0,
    };

    for (const v of vehicles) {
      const phys = getTotalPhysicalStock(v);
      totalPhysical += phys;
      totalOnline += getOnlineAvailableUnits(v);
      totalReserved += v.reservedUnits;
      totalValueNgn += phys * v.priceNgn;
      byBranch.agbor_hq += v.stockByLocation.agbor_hq;
      byBranch.asaba_hub += v.stockByLocation.asaba_hub;
      byBranch.lagos_yard += v.stockByLocation.lagos_yard;
    }

    return { totalPhysical, totalOnline, totalReserved, totalValueNgn, byBranch };
  }, [vehicles]);

  async function adjustBranchStock(vehicleId: string, locationId: LocationId, delta: number) {
    const key = `${vehicleId}:${locationId}`;
    setBusyKey(key);
    try {
      const response = await fetch('/api/inventory/adjust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ vehicleId, locationId, delta }),
      });
      if (isApiUnavailableResponse(response)) {
        const next = adjustPreviewStock(vehicleId, locationId, delta);
        if (next) {
          onSyncSnapshot(next);
          onNotify(`Branch stock updated (${delta > 0 ? `+${delta}` : delta}).`, 'success');
        }
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        onNotify(data.error || 'Could not update branch stock.', 'error');
        return;
      }
      onSyncSnapshot(data.snapshot);
      onNotify(`Branch stock synced (${delta > 0 ? `+${delta}` : delta}).`, 'success');
    } catch {
      const next = adjustPreviewStock(vehicleId, locationId, delta);
      if (next) {
        onSyncSnapshot(next);
        onNotify(`Branch stock updated (${delta > 0 ? `+${delta}` : delta}).`, 'success');
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function patchVehicle(
    vehicleId: string,
    patch: Partial<Pick<Vehicle, 'onlineListed' | 'onlineAllocation' | 'status' | 'priceNgn'>>,
  ) {
    setBusyKey(`patch:${vehicleId}`);
    try {
      const response = await fetch(`/api/vehicles/${vehicleId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(patch),
      });
      if (isApiUnavailableResponse(response)) {
        const res = updatePreviewVehicle(vehicleId, patch);
        if (res.ok) {
          onSyncSnapshot(res.snapshot);
          onNotify('Online storefront updated.', 'success');
        } else {
          onNotify(res.error, 'error');
        }
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        onNotify(data.error || 'Could not update vehicle.', 'error');
        return;
      }
      onSyncSnapshot(data.snapshot);
      onNotify('Online storefront synced live.', 'success');
    } catch {
      const res = updatePreviewVehicle(vehicleId, patch);
      if (res.ok) {
        onSyncSnapshot(res.snapshot);
        onNotify('Online storefront updated.', 'success');
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    setTransferError(null);
    const activeId = transferVehicleId || vehicles[0]?.id;
    if (!activeId) return;
    setBusyKey('transfer');
    try {
      const response = await fetch('/api/inventory/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          vehicleId: activeId,
          fromLocationId: transferFrom,
          toLocationId: transferTo,
          quantity: transferQty,
        }),
      });
      if (isApiUnavailableResponse(response)) {
        const res = transferPreviewStock(activeId, transferFrom, transferTo, transferQty);
        if (!res.ok) {
          setTransferError(res.error);
          return;
        }
        onSyncSnapshot(res.snapshot);
        onNotify('Inter-branch stock transfer updated.', 'success');
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setTransferError(data.error || 'Transfer failed.');
        return;
      }
      onSyncSnapshot(data.snapshot);
      onNotify('Inter-branch stock transfer synced across locations.', 'success');
    } catch {
      const res = transferPreviewStock(activeId, transferFrom, transferTo, transferQty);
      if (!res.ok) {
        setTransferError(res.error);
        return;
      }
      onSyncSnapshot(res.snapshot);
      onNotify('Inter-branch stock transfer updated.', 'success');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAddVehicle(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (addPhotos.length < MIN_VEHICLE_PHOTOS) {
      setFormError(`Please upload or add at least ${MIN_VEHICLE_PHOTOS} photos before publishing.`);
      return;
    }
    setBusyKey('add_vehicle');
    const localAdd = () => {
      const res = addPreviewVehicle({
        make,
        model,
        trim,
        year,
        vin,
        category,
        condition,
        priceNgn,
        mileageKm,
        color,
        transmission: 'Automatic',
        fuelType: 'Petrol',
        engine: 'Standard Showroom Spec',
        drivetrain: 'AWD',
        seats: 5,
        description: description || `${year} ${make} ${model} ${trim} inspected by Mayor Motors.`,
        imageUrl: addPhotos[0].url,
        gallery: addPhotos,
        specs: {
          horsepower: 'Standard',
          torque: 'Standard',
          cylinders: 'Verified at inspection',
          fuelEconomy: 'Optimized',
          fuelTankLiters: 65,
          doors: 4,
          groundClearance: 'Standard',
          cargoCapacity: 'Standard',
          interiorColor: 'Charcoal Black',
          upholstery: 'Leather',
        },
        history: {
          origin: condition === 'Brand New' ? 'Factory Brand New' : 'Clean Import',
          customsStatus: 'Duty Paid & Verified',
          registrationStatus: condition === 'Nigerian Used' ? 'Registered' : 'Unregistered',
          accidentHistory: 'Clean',
          serviceHistory: 'Okobist Certified',
          keysIncluded: 2,
          warranty: '12-Month Okobist Powertrain Cover',
        },
        safetyFeatures: ['ABS & Stability Control', 'Multi-Airbag Protection', 'Reverse Camera'],
        comfortFeatures: ['Automatic Climate Control', 'Apple CarPlay & Android Auto', 'Keyless Start'],
        highlights: ['Verified Inspection', 'Duty Paid'],
        onlineListed: true,
        onlineAllocation: stockAgbor + stockAsaba + stockLagos,
        stockByLocation: {
          agbor_hq: stockAgbor,
          asaba_hub: stockAsaba,
          lagos_yard: stockLagos,
        },
      });
      if (!res.ok) {
        setFormError(res.error);
        return;
      }
      onSyncSnapshot(res.snapshot);
      onNotify(`${year} ${make} ${model} added with ${addPhotos.length} photos.`, 'success');
      setShowAddForm(false);
      setModel('');
      setTrim('');
      setVin('');
      setDescription('');
    };

    try {
      const response = await fetch('/api/vehicles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          make,
          model,
          trim,
          year,
          vin,
          category,
          condition,
          priceNgn,
          mileageKm,
          color,
          description,
          imageUrl: addPhotos[0].url,
          gallery: addPhotos,
          requireMinPhotos: true,
          onlineListed: true,
          onlineAllocation: stockAgbor + stockAsaba + stockLagos,
          stockByLocation: {
            agbor_hq: stockAgbor,
            asaba_hub: stockAsaba,
            lagos_yard: stockLagos,
          },
        }),
      });
      if (isApiUnavailableResponse(response)) {
        localAdd();
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setFormError(data.error || 'Unable to add vehicle.');
        return;
      }
      onSyncSnapshot(data.snapshot);
      onNotify(`${year} ${make} ${model} added with ${addPhotos.length} photos.`, 'success');
      setShowAddForm(false);
      setModel('');
      setTrim('');
      setVin('');
      setDescription('');
    } catch {
      localAdd();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <section id="inventory" className="mx-auto max-w-7xl px-6 py-16">
      <div className="mb-8 flex flex-col justify-between gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium text-[#22C55E]">
            {connected ? 'Real-Time Sync Connected' : 'Local Preview Sync Ready'} · Version {snapshot.version}
          </p>
          <h2 className="font-display mt-1 text-4xl font-bold tracking-tight text-white">
            Multi-Location Inventory Sync
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            Manage physical vehicles across Agbor HQ, Asaba Hub, and Lagos Import Yard together with online storefront availability. Every change updates all open sessions immediately.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="rounded-lg bg-[#DC2626] px-4 py-2.5 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#B91C1C]"
          >
            {showAddForm ? 'Close Add Form' : 'Add Vehicle'}
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#0E1014] p-5">
          <p className="text-xs text-zinc-400">Total Physical Stock</p>
          <p className="font-mono mt-1 text-3xl font-semibold tabular-nums text-white">
            {metrics.totalPhysical}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Agbor {metrics.byBranch.agbor_hq} · Asaba {metrics.byBranch.asaba_hub} · Lagos {metrics.byBranch.lagos_yard}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0E1014] p-5">
          <p className="text-xs text-zinc-400">Online Storefront Live</p>
          <p className="font-mono mt-1 text-3xl font-semibold tabular-nums text-[#3B82F6]">
            {metrics.totalOnline}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Immediately purchasable online
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0E1014] p-5">
          <p className="text-xs text-zinc-400">Reserved Units</p>
          <p className="font-mono mt-1 text-3xl font-semibold tabular-nums text-[#22C55E]">
            {metrics.totalReserved}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            10% deposit holds pending pickup
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0E1014] p-5">
          <p className="text-xs text-zinc-400">Gross Stock Valuation</p>
          <p className="font-mono mt-1 text-3xl font-semibold tabular-nums text-white">
            {currency === 'NGN'
              ? formatCompactNgn(metrics.totalValueNgn)
              : formatMoney(metrics.totalValueNgn, 'USD')}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Synced {new Date(snapshot.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      </div>

      {/* Add Vehicle Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddVehicle}
          className="mb-8 rounded-xl border border-white/15 bg-[#0E1014] p-6"
        >
          <h3 className="text-lg font-semibold text-white">Add Vehicle to Dealership & Online Catalog</h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <input
              required
              type="text"
              placeholder="Make (e.g. Toyota)"
              value={make}
              onChange={(e) => setMake(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
            />
            <input
              required
              type="text"
              placeholder="Model (e.g. Land Cruiser)"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
            />
            <input
              required
              type="text"
              placeholder="Trim (e.g. Prado TXL)"
              value={trim}
              onChange={(e) => setTrim(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
            />
            <input
              required
              type="text"
              placeholder="VIN (17 chars)"
              value={vin}
              onChange={(e) => setVin(e.target.value.toUpperCase())}
              className="font-mono rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm uppercase text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
            />
            <input
              required
              type="number"
              min={1995}
              max={2028}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="font-mono rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm tabular-nums text-white focus:border-[#2563EB] focus:outline-none"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as VehicleCategory)}
              className="rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm text-white focus:border-[#2563EB] focus:outline-none"
            >
              {(['Sedan', 'SUV', 'Pickup & Truck', 'Luxury', 'Bus & Van'] as VehicleCategory[]).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as VehicleCondition)}
              className="rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm text-white focus:border-[#2563EB] focus:outline-none"
            >
              {(['Brand New', 'Foreign Used', 'Nigerian Used'] as VehicleCondition[]).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input
              required
              type="number"
              min={500000}
              step={500000}
              placeholder="Price (NGN)"
              value={priceNgn}
              onChange={(e) => setPriceNgn(Number(e.target.value))}
              className="font-mono rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm tabular-nums text-white focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="number"
              min={0}
              placeholder="Mileage (km)"
              value={mileageKm}
              onChange={(e) => setMileageKm(Math.max(0, Number(e.target.value) || 0))}
              className="font-mono rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm tabular-nums text-white focus:border-[#2563EB] focus:outline-none"
            />
            <input
              type="text"
              placeholder="Exterior color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm text-white focus:border-[#2563EB] focus:outline-none"
            />
            <textarea
              rows={2}
              placeholder="Full vehicle overview, condition notes, customs & features..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none sm:col-span-2"
            />
          </div>

          <div className="mt-6 border-t border-white/10 pt-5">
            <VehiclePhotoManager
              photos={addPhotos}
              onChange={setAddPhotos}
              onNotify={onNotify}
            />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-4 max-w-md">
            <label className="text-xs text-zinc-400">
              Agbor HQ Qty
              <input
                type="number"
                min={0}
                max={20}
                value={stockAgbor}
                onChange={(e) => setStockAgbor(Math.max(0, Number(e.target.value) || 0))}
                className="font-mono mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm tabular-nums text-white"
              />
            </label>
            <label className="text-xs text-zinc-400">
              Asaba Hub Qty
              <input
                type="number"
                min={0}
                max={20}
                value={stockAsaba}
                onChange={(e) => setStockAsaba(Math.max(0, Number(e.target.value) || 0))}
                className="font-mono mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm tabular-nums text-white"
              />
            </label>
            <label className="text-xs text-zinc-400">
              Lagos Yard Qty
              <input
                type="number"
                min={0}
                max={20}
                value={stockLagos}
                onChange={(e) => setStockLagos(Math.max(0, Number(e.target.value) || 0))}
                className="font-mono mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm tabular-nums text-white"
              />
            </label>
          </div>
          {formError && <p className="mt-3 text-xs text-[#EF4444]">{formError}</p>}
          <div className="mt-5 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-white/15 px-4 py-2 text-sm text-zinc-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyKey === 'add_vehicle'}
              className="rounded-lg bg-[#16A34A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60"
            >
              {busyKey === 'add_vehicle' ? 'Saving...' : 'Publish to All Locations'}
            </button>
          </div>
        </form>
      )}

      {/* Multi-Location Stock Matrix Table */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0E1014]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 bg-[#14171D] text-xs text-zinc-400">
                <th className="px-4 py-3 font-medium">Vehicle / Code</th>
                <th className="px-3 py-3 font-medium">Price</th>
                <th className="px-3 py-3 text-center font-medium">Agbor HQ</th>
                <th className="px-3 py-3 text-center font-medium">Asaba Hub</th>
                <th className="px-3 py-3 text-center font-medium">Lagos Yard</th>
                <th className="px-3 py-3 text-center font-medium">Online Store</th>
                <th className="px-4 py-3 text-right font-medium">Status & Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {vehicles.map((v) => {
                const totalPhys = getTotalPhysicalStock(v);
                const onlineAvail = getOnlineAvailableUnits(v);
                return (
                  <tr key={v.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-white">
                        {v.year} {v.make} {v.model}
                      </div>
                      <div className="mt-0.5 text-xs text-zinc-400">
                        {v.stockCode} · {v.trim} · {totalPhys} total · {v.gallery?.length || 0} photos
                      </div>
                    </td>
                    <td className="px-3 py-3.5 font-mono text-xs tabular-nums text-white">
                      {formatMoney(v.priceNgn, currency)}
                    </td>
                    {locations.map((loc: DealershipLocation) => {
                      const qty = v.stockByLocation[loc.id];
                      const isBusy = busyKey === `${v.id}:${loc.id}`;
                      return (
                        <td key={loc.id} className="px-3 py-3.5">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              aria-label={`Decrease ${v.model} stock at ${loc.shortName}`}
                              disabled={isBusy || qty === 0}
                              onClick={() => adjustBranchStock(v.id, loc.id, -1)}
                              className="flex h-7 w-7 items-center justify-center rounded border border-white/10 text-zinc-300 transition-colors hover:border-white/30 hover:text-white disabled:opacity-30"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span
                              className={`w-6 text-center font-mono text-sm font-medium tabular-nums ${
                                qty > 0 ? 'text-white' : 'text-zinc-600'
                              }`}
                            >
                              {qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase ${v.model} stock at ${loc.shortName}`}
                              disabled={isBusy}
                              onClick={() => adjustBranchStock(v.id, loc.id, 1)}
                              className="flex h-7 w-7 items-center justify-center rounded border border-white/10 text-zinc-300 transition-colors hover:border-white/30 hover:text-white disabled:opacity-30"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                      );
                    })}
                    <td className="px-3 py-3.5">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => patchVehicle(v.id, { onlineListed: !v.onlineListed })}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                            v.onlineListed
                              ? 'border-[#2563EB]/60 bg-[#2563EB]/15 text-[#93C5FD]'
                              : 'border-white/10 bg-[#0A0C0F] text-zinc-400 hover:text-white'
                          }`}
                        >
                          <Globe className="h-3 w-3" />
                          {v.onlineListed ? `Live (${onlineAvail})` : 'Paused'}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingVehicleId(v.id)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#15181E] px-2.5 py-1.5 text-xs font-medium text-zinc-200 whitespace-nowrap transition-colors hover:border-[#2563EB] hover:text-white"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit / Photos
                        </button>
                        <select
                          aria-label={`Status for ${v.year} ${v.make} ${v.model}`}
                          value={v.status}
                          onChange={(e) =>
                            patchVehicle(v.id, { status: e.target.value as VehicleStatus })
                          }
                          className="rounded-md border border-white/15 bg-[#15181E] px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                        >
                          <option value="Available">Available</option>
                          <option value="Reserved">Reserved</option>
                          <option value="In Transit">In Transit</option>
                          <option value="Sold">Sold</option>
                        </select>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Grid: Inter-Branch Transfer, Sync Feed & OAuth Preview Notice */}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Transfer Form */}
        <form
          onSubmit={handleTransfer}
          className="rounded-xl border border-white/10 bg-[#0E1014] p-6 lg:col-span-5"
        >
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4 text-[#2563EB]" />
            <h3 className="text-base font-semibold text-white">Inter-Branch Stock Transfer</h3>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Atomically move vehicles between dealership lots without risking double-selling online.
          </p>

          <div className="mt-4 space-y-3">
            <select
              value={transferVehicleId || vehicles[0]?.id || ''}
              onChange={(e) => setTransferVehicleId(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm text-white focus:border-[#2563EB] focus:outline-none"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.year} {v.make} {v.model} (A:{v.stockByLocation.agbor_hq} · S:{v.stockByLocation.asaba_hub} · L:{v.stockByLocation.lagos_yard})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-zinc-400">
                From Branch
                <select
                  value={transferFrom}
                  onChange={(e) => setTransferFrom(e.target.value as LocationId)}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm text-white"
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.shortName}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-zinc-400">
                To Branch
                <select
                  value={transferTo}
                  onChange={(e) => setTransferTo(e.target.value as LocationId)}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm text-white"
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>{l.shortName}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block text-xs text-zinc-400">
              Units to Transfer
              <input
                type="number"
                min={1}
                max={10}
                value={transferQty}
                onChange={(e) => setTransferQty(Math.max(1, Number(e.target.value) || 1))}
                className="font-mono mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm tabular-nums text-white"
              />
            </label>

            {transferError && <p className="text-xs text-[#EF4444]">{transferError}</p>}

            <button
              type="submit"
              disabled={busyKey === 'transfer'}
              className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {busyKey === 'transfer' ? 'Transferring...' : 'Transfer Stock Now'}
            </button>
          </div>

          {/* Open Preview Auth Readiness */}
          <div className="mt-6 border-t border-white/10 pt-5">
            <div className="flex items-start gap-2.5 text-xs text-zinc-400">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]" />
              <div>
                <p className="font-medium text-zinc-200">{snapshot.authMode.providerLabel}</p>
                <p className="mt-0.5 leading-relaxed">
                  Authentication is left open for preview. OAuth 2.0 client and session middleware seams are wired cleanly for future role-based dealership sign-in.
                </p>
              </div>
            </div>
          </div>
        </form>

        {/* Live Sync Audit Feed */}
        <div className="rounded-xl border border-white/10 bg-[#0E1014] p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-[#22C55E]" />
              <h3 className="text-base font-semibold text-white">Recent Sync Events</h3>
            </div>
            <span className="text-xs text-zinc-400">{syncLog.length} logged</span>
          </div>

          <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
            {syncLog.slice(0, 18).map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col justify-between gap-1 border-b border-white/5 pb-2.5 text-xs sm:flex-row sm:items-start"
              >
                <div className="min-w-0">
                  <p className="text-zinc-200">{entry.summary}</p>
                  <p className="mt-0.5 text-zinc-500">
                    {entry.actor}
                    {entry.location ? ` · ${entry.location}` : ''}
                  </p>
                </div>
                <span className="shrink-0 font-mono tabular-nums text-zinc-500">
                  {new Date(entry.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {editingVehicle && (
        <VehicleEditorModal
          vehicle={editingVehicle}
          onClose={() => setEditingVehicleId(null)}
          onSaved={onSyncSnapshot}
          onNotify={onNotify}
        />
      )}
    </section>
  );
}
