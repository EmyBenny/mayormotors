import { useRef, useState } from 'react';
import { ImagePlus, Star, Trash2, Upload } from 'lucide-react';
import type { VehiclePhoto } from '../types/domain.ts';
import {
  MAX_VEHICLE_PHOTOS,
  MIN_VEHICLE_PHOTOS,
  STUDIO_IMAGE_OPTIONS,
} from '../lib/constants.ts';
import { getAuthHeaders } from '../services/authAdapter.ts';
import { isApiUnavailableResponse } from '../lib/previewStore.ts';
import { VehicleImage } from './VehicleImage.tsx';

interface VehiclePhotoManagerProps {
  photos: VehiclePhoto[];
  onChange: (next: VehiclePhoto[]) => void;
  onNotify?: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function VehiclePhotoManager({
  photos,
  onChange,
  onNotify,
}: VehiclePhotoManagerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [studioChoice, setStudioChoice] = useState<string>(STUDIO_IMAGE_OPTIONS[0].url);
  const [error, setError] = useState<string | null>(null);

  const meetsMinimum = photos.length >= MIN_VEHICLE_PHOTOS;

  function fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read file'));
      reader.readAsDataURL(file);
    });
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setError(null);
    const remainingSlots = MAX_VEHICLE_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setError(`Maximum of ${MAX_VEHICLE_PHOTOS} photos allowed per vehicle.`);
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    setUploading(true);
    const uploaded: VehiclePhoto[] = [];

    try {
      for (const file of toProcess) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          setError('Please select JPEG, PNG, or WebP images only.');
          continue;
        }
        if (file.size > 4 * 1024 * 1024) {
          setError(`${file.name} exceeds 4 MB limit.`);
          continue;
        }
        const dataUrl = await fileToDataUrl(file);
        const cleanLabel = file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[_\-]+/g, ' ')
          .slice(0, 60);

        try {
          const response = await fetch('/api/uploads', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ dataUrl, label: cleanLabel || 'Uploaded Photo' }),
          });
          if (isApiUnavailableResponse(response)) {
            uploaded.push({ url: dataUrl, label: cleanLabel || 'Uploaded Photo' });
            continue;
          }
          const data = await response.json();
          if (!response.ok) {
            setError(data.error || `Failed to upload ${file.name}.`);
            continue;
          }
          uploaded.push({ url: data.url as string, label: data.label as string });
        } catch {
          uploaded.push({ url: dataUrl, label: cleanLabel || 'Uploaded Photo' });
        }
      }

      if (uploaded.length > 0) {
        onChange([...photos, ...uploaded]);
        onNotify?.(
          `Uploaded ${uploaded.length} photo${uploaded.length === 1 ? '' : 's'}.`,
          'success',
        );
      }
    } catch {
      setError('Could not read the selected image file.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function addStudioPreset() {
    if (photos.length >= MAX_VEHICLE_PHOTOS) {
      setError(`Maximum of ${MAX_VEHICLE_PHOTOS} photos reached.`);
      return;
    }
    const found = STUDIO_IMAGE_OPTIONS.find((o) => o.url === studioChoice);
    if (!found) return;
    setError(null);
    onChange([...photos, { url: found.url, label: found.label }]);
  }

  function removePhoto(index: number) {
    onChange(photos.filter((_, i) => i !== index));
  }

  function makeCover(index: number) {
    if (index === 0) return;
    const picked = photos[index];
    const rest = photos.filter((_, i) => i !== index);
    onChange([picked, ...rest]);
  }

  function updateCaption(index: number, label: string) {
    onChange(photos.map((p, i) => (i === index ? { ...p, label } : p)));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-white">Vehicle Photo Gallery</p>
          <p
            className={`text-xs ${
              meetsMinimum ? 'text-[#22C55E]' : 'text-[#EF4444]'
            }`}
          >
            {photos.length} / {MIN_VEHICLE_PHOTOS} minimum photos uploaded
            {meetsMinimum ? ' — Requirement met' : ` — Add ${MIN_VEHICLE_PHOTOS - photos.length} more`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading || photos.length >= MAX_VEHICLE_PHOTOS}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#1D4ED8] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {uploading ? 'Uploading...' : 'Upload from Device'}
          </button>
        </div>
      </div>

      {/* Add Studio Angle Helper */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#15181E] p-3">
        <ImagePlus className="h-4 w-4 shrink-0 text-zinc-400" />
        <select
          aria-label="Add showroom photo angle"
          value={studioChoice}
          onChange={(e) => setStudioChoice(e.target.value)}
          className="min-w-[180px] flex-1 rounded-md border border-white/15 bg-[#0A0C0F] px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none"
        >
          {STUDIO_IMAGE_OPTIONS.map((opt) => (
            <option key={opt.url} value={opt.url}>
              {opt.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={addStudioPreset}
          className="rounded-md border border-white/20 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap hover:bg-white/10"
        >
          Add Angle
        </button>
      </div>

      {error && <p className="text-xs text-[#EF4444]">{error}</p>}

      {/* Photo Grid */}
      {photos.length === 0 ? (
        <div className="rounded-lg border border-dashed border-white/20 bg-[#0A0C0F] py-8 text-center text-xs text-zinc-400">
          No photos added yet. Upload at least {MIN_VEHICLE_PHOTOS} photos (exterior angles, interior cockpit, rear seats, engine bay, wheels).
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo, idx) => (
            <div
              key={`${photo.url}-${idx}`}
              className="overflow-hidden rounded-lg border border-white/10 bg-[#14171D]"
            >
              <div className="relative aspect-[4/3] w-full bg-[#060608]">
                <VehicleImage
                  src={photo.url}
                  alt={photo.label}
                  className="h-full w-full object-cover"
                />
                {idx === 0 && (
                  <span className="absolute top-2 left-2 rounded bg-[#060608]/85 px-2 py-0.5 text-[10px] font-semibold text-[#22C55E]">
                    Cover Photo
                  </span>
                )}
              </div>
              <div className="space-y-2 p-2.5">
                <input
                  type="text"
                  aria-label={`Caption for photo ${idx + 1}`}
                  value={photo.label}
                  onChange={(e) => updateCaption(idx, e.target.value)}
                  className="w-full rounded border border-white/10 bg-[#0A0C0F] px-2 py-1 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  {idx === 0 ? (
                    <span className="text-zinc-500">Main display image</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => makeCover(idx)}
                      className="inline-flex items-center gap-1 text-[#3B82F6] hover:underline"
                    >
                      <Star className="h-3 w-3" />
                      Set as Cover
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removePhoto(idx)}
                    aria-label={`Remove photo ${idx + 1}`}
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-[#EF4444]"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
