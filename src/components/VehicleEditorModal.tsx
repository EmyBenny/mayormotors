import { useState } from 'react';
import { X } from 'lucide-react';
import type {
  StoreSnapshot,
  Vehicle,
  VehicleFullSpecs,
  VehicleHistory,
  VehiclePhoto,
} from '../types/domain.ts';
import { MIN_VEHICLE_PHOTOS } from '../lib/constants.ts';
import { isApiUnavailableResponse, updatePreviewVehicle } from '../lib/previewStore.ts';
import { getAuthHeaders } from '../services/authAdapter.ts';
import { VehiclePhotoManager } from './VehiclePhotoManager.tsx';

interface VehicleEditorModalProps {
  vehicle: Vehicle;
  onClose: () => void;
  onSaved: (snapshot: StoreSnapshot) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function VehicleEditorModal({
  vehicle,
  onClose,
  onSaved,
  onNotify,
}: VehicleEditorModalProps) {
  const [priceNgn, setPriceNgn] = useState<number>(vehicle.priceNgn);
  const [mileageKm, setMileageKm] = useState<number>(vehicle.mileageKm);
  const [color, setColor] = useState<string>(vehicle.color);
  const [description, setDescription] = useState<string>(vehicle.description);
  const [photos, setPhotos] = useState<VehiclePhoto[]>(vehicle.gallery);
  const [specs, setSpecs] = useState<VehicleFullSpecs>({ ...vehicle.specs });
  const [history, setHistory] = useState<VehicleHistory>({ ...vehicle.history });
  const [safetyText, setSafetyText] = useState<string>(vehicle.safetyFeatures.join('\n'));
  const [comfortText, setComfortText] = useState<string>(vehicle.comfortFeatures.join('\n'));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (photos.length < MIN_VEHICLE_PHOTOS) {
      setError(`Each vehicle must have at least ${MIN_VEHICLE_PHOTOS} photos before saving.`);
      return;
    }

    const payload = {
      priceNgn,
      mileageKm,
      color,
      description,
      imageUrl: photos[0].url,
      gallery: photos,
      specs,
      history,
      safetyFeatures: safetyText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      comfortFeatures: comfortText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    };

    const saveLocal = () => {
      const res = updatePreviewVehicle(vehicle.id, payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onSaved(res.snapshot);
      onNotify(
        `Saved ${vehicle.year} ${vehicle.make} ${vehicle.model} (${photos.length} photos).`,
        'success',
      );
      onClose();
    };

    setSaving(true);
    try {
      const response = await fetch(`/api/vehicles/${vehicle.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(payload),
      });
      if (isApiUnavailableResponse(response)) {
        saveLocal();
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Could not save vehicle updates.');
        return;
      }
      onSaved(data.snapshot as StoreSnapshot);
      onNotify(
        `Saved ${vehicle.year} ${vehicle.make} ${vehicle.model} (${photos.length} photos).`,
        'success',
      );
      onClose();
    } catch {
      saveLocal();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${vehicle.year} ${vehicle.make} ${vehicle.model}`}
      onClick={onClose}
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0E1014] text-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <p className="text-xs text-zinc-400">{vehicle.stockCode} · VIN {vehicle.vin}</p>
            <h2 className="font-display text-2xl font-bold tracking-tight">
              Edit Details & Photos — {vehicle.year} {vehicle.make} {vehicle.model}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-zinc-300 hover:border-white/30 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
          {/* Photos Manager */}
          <VehiclePhotoManager
            photos={photos}
            onChange={setPhotos}
            onNotify={onNotify}
          />

          {/* Core Details */}
          <div className="space-y-4 border-t border-white/10 pt-6">
            <h3 className="text-sm font-semibold text-white">Overview & Pricing</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="text-xs text-zinc-400">
                Price (NGN)
                <input
                  required
                  type="number"
                  min={500000}
                  step={500000}
                  value={priceNgn}
                  onChange={(e) => setPriceNgn(Number(e.target.value))}
                  className="font-mono mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm tabular-nums text-white"
                />
              </label>
              <label className="text-xs text-zinc-400">
                Mileage (km)
                <input
                  required
                  type="number"
                  min={0}
                  value={mileageKm}
                  onChange={(e) => setMileageKm(Math.max(0, Number(e.target.value) || 0))}
                  className="font-mono mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm tabular-nums text-white"
                />
              </label>
              <label className="text-xs text-zinc-400">
                Exterior Color
                <input
                  required
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm text-white"
                />
              </label>
            </div>
            <label className="block text-xs text-zinc-400">
              Vehicle Description
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-sm leading-relaxed text-white"
              />
            </label>
          </div>

          {/* Full Technical Specs */}
          <div className="space-y-4 border-t border-white/10 pt-6">
            <h3 className="text-sm font-semibold text-white">Powertrain & Dimensions</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs text-zinc-400">
                Horsepower
                <input
                  type="text"
                  value={specs.horsepower}
                  onChange={(e) => setSpecs({ ...specs, horsepower: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-zinc-400">
                Torque
                <input
                  type="text"
                  value={specs.torque}
                  onChange={(e) => setSpecs({ ...specs, torque: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-zinc-400">
                Fuel Economy
                <input
                  type="text"
                  value={specs.fuelEconomy}
                  onChange={(e) => setSpecs({ ...specs, fuelEconomy: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-zinc-400">
                Ground Clearance
                <input
                  type="text"
                  value={specs.groundClearance}
                  onChange={(e) => setSpecs({ ...specs, groundClearance: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-zinc-400">
                Cargo / Trunk
                <input
                  type="text"
                  value={specs.cargoCapacity}
                  onChange={(e) => setSpecs({ ...specs, cargoCapacity: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-zinc-400">
                Interior / Upholstery
                <input
                  type="text"
                  value={specs.upholstery}
                  onChange={(e) => setSpecs({ ...specs, upholstery: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs text-white"
                />
              </label>
            </div>
          </div>

          {/* History & Documentation */}
          <div className="space-y-4 border-t border-white/10 pt-6">
            <h3 className="text-sm font-semibold text-white">Origin, Customs & Warranty</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="text-xs text-zinc-400">
                Origin
                <input
                  type="text"
                  value={history.origin}
                  onChange={(e) => setHistory({ ...history, origin: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-zinc-400">
                Customs Status
                <input
                  type="text"
                  value={history.customsStatus}
                  onChange={(e) => setHistory({ ...history, customsStatus: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-zinc-400">
                Accident History
                <input
                  type="text"
                  value={history.accidentHistory}
                  onChange={(e) => setHistory({ ...history, accidentHistory: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs text-white"
                />
              </label>
              <label className="text-xs text-zinc-400">
                Warranty Support
                <input
                  type="text"
                  value={history.warranty}
                  onChange={(e) => setHistory({ ...history, warranty: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs text-white"
                />
              </label>
            </div>
          </div>

          {/* Feature Lists */}
          <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-6 sm:grid-cols-2">
            <label className="text-xs text-zinc-400">
              Safety Features (one per line)
              <textarea
                rows={4}
                value={safetyText}
                onChange={(e) => setSafetyText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs leading-relaxed text-white"
              />
            </label>
            <label className="text-xs text-zinc-400">
              Comfort & Tech Features (one per line)
              <textarea
                rows={4}
                value={comfortText}
                onChange={(e) => setComfortText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2 text-xs leading-relaxed text-white"
              />
            </label>
          </div>

          {error && <p className="text-xs text-[#EF4444]">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-white/10 bg-[#0A0C0F] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 px-4 py-2 text-sm text-zinc-300 hover:text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#16A34A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#15803D] disabled:opacity-60"
          >
            {saving ? 'Saving Changes...' : 'Save Vehicle & Photos'}
          </button>
        </div>
      </form>
    </div>
  );
}
