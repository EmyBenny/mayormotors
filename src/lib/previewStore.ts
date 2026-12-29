import {
  buildDefaultGallery,
  DEALERSHIP_LOCATIONS,
  DEPOSIT_RATE,
  DOCUMENTATION_FEE_NGN,
  getFulfillmentFee,
  MIN_VEHICLE_PHOTOS,
} from './constants.ts';
import { createSeedSnapshot, createSeedVehicles } from './seedCatalog.ts';
import type {
  CartItem,
  FulfillmentOption,
  InspectionBooking,
  LocationId,
  OrderItem,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  StoreSnapshot,
  SyncEventLog,
  Vehicle,
} from '../types/domain.ts';

const STORAGE_KEY = 'mayor_motors_preview_store_v2';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function isApiUnavailableResponse(res: Response): boolean {
  const contentType = res.headers.get('content-type') || '';
  if (res.status === 404 || res.status === 405 || res.status === 502 || res.status === 503) {
    return true;
  }
  if (!res.ok && !contentType.includes('application/json')) {
    return true;
  }
  if (res.ok && !contentType.includes('application/json')) {
    // Static hosts sometimes return index.html (200 text/html) for unknown routes
    return true;
  }
  return false;
}

export function loadPreviewSnapshot(): StoreSnapshot {
  if (typeof window === 'undefined') {
    return createSeedSnapshot();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoreSnapshot>;
      if (Array.isArray(parsed.vehicles) && parsed.vehicles.length > 0) {
        // Ensure all 30 seeded vehicles exist while preserving any local edits
        const seed = createSeedVehicles();
        const existingIds = new Set(parsed.vehicles.map((v) => v.id));
        const merged = [...parsed.vehicles];
        for (const item of seed) {
          if (!existingIds.has(item.id)) {
            merged.push(item);
          }
        }
        const snap: StoreSnapshot = {
          ...createSeedSnapshot(),
          ...parsed,
          locations: DEALERSHIP_LOCATIONS,
          vehicles: merged,
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
          inspections: Array.isArray(parsed.inspections) ? parsed.inspections : [],
          syncLog: Array.isArray(parsed.syncLog) ? parsed.syncLog : [],
        };
        savePreviewSnapshot(snap);
        return snap;
      }
    }
  } catch {
    // Ignore storage errors and return fresh seed snapshot
  }
  const fresh = createSeedSnapshot();
  savePreviewSnapshot(fresh);
  return fresh;
}

export function savePreviewSnapshot(snapshot: StoreSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors (e.g. very large local image data URLs)
  }
}

function commitPreview(
  snap: StoreSnapshot,
  entry: Omit<SyncEventLog, 'id' | 'timestamp'>,
): StoreSnapshot {
  const ts = nowIso();
  const next: StoreSnapshot = {
    ...snap,
    version: snap.version + 1,
    lastSyncedAt: ts,
    syncLog: [
      { id: makeId('log'), timestamp: ts, ...entry },
      ...snap.syncLog,
    ].slice(0, 60),
  };
  savePreviewSnapshot(next);
  return next;
}

export function adjustPreviewStock(
  vehicleId: string,
  locationId: LocationId,
  delta: number,
): StoreSnapshot | null {
  const snap = loadPreviewSnapshot();
  const idx = snap.vehicles.findIndex((v) => v.id === vehicleId);
  if (idx < 0) return null;
  const v = { ...snap.vehicles[idx], stockByLocation: { ...snap.vehicles[idx].stockByLocation } };
  const current = v.stockByLocation[locationId];
  const nextCount = Math.max(0, Math.min(99, current + delta));
  if (nextCount === current) return snap;

  v.stockByLocation[locationId] = nextCount;
  const total =
    v.stockByLocation.agbor_hq + v.stockByLocation.asaba_hub + v.stockByLocation.lagos_yard;
  if (delta > 0 && v.onlineListed) {
    v.onlineAllocation = Math.min(total, v.onlineAllocation + delta);
  } else if (v.onlineAllocation > total) {
    v.onlineAllocation = total;
  }
  v.status = total === 0 ? 'Sold' : v.status === 'Sold' ? 'Available' : v.status;
  v.updatedAt = nowIso();

  const vehicles = [...snap.vehicles];
  vehicles[idx] = v;
  const locName = DEALERSHIP_LOCATIONS.find((l) => l.id === locationId)?.shortName ?? locationId;
  return commitPreview(
    { ...snap, vehicles },
    {
      type: 'stock_adjusted',
      summary: `${v.make} ${v.model} stock at ${locName} adjusted ${delta > 0 ? `+${delta}` : delta} (now ${nextCount}).`,
      actor: 'Floor Manager',
      location: locName,
    },
  );
}

export function updatePreviewVehicle(
  vehicleId: string,
  patch: Partial<Vehicle>,
): { ok: true; snapshot: StoreSnapshot; vehicle: Vehicle } | { ok: false; error: string } {
  const snap = loadPreviewSnapshot();
  const idx = snap.vehicles.findIndex((v) => v.id === vehicleId);
  if (idx < 0) return { ok: false, error: 'Vehicle not found.' };
  if (Array.isArray(patch.gallery) && patch.gallery.length < MIN_VEHICLE_PHOTOS) {
    return { ok: false, error: `Please keep at least ${MIN_VEHICLE_PHOTOS} photos for this vehicle.` };
  }
  const existing = snap.vehicles[idx];
  const updated: Vehicle = {
    ...existing,
    ...patch,
    specs: patch.specs ? { ...existing.specs, ...patch.specs } : existing.specs,
    history: patch.history ? { ...existing.history, ...patch.history } : existing.history,
    updatedAt: nowIso(),
  };
  const vehicles = [...snap.vehicles];
  vehicles[idx] = updated;
  const next = commitPreview(
    { ...snap, vehicles },
    {
      type: 'vehicle_updated',
      summary: `${updated.year} ${updated.make} ${updated.model} updated.`,
      actor: 'Inventory Desk',
      location: 'Online + Branches',
    },
  );
  return { ok: true, snapshot: next, vehicle: updated };
}

export function transferPreviewStock(
  vehicleId: string,
  fromLocationId: LocationId,
  toLocationId: LocationId,
  quantity: number,
): { ok: true; snapshot: StoreSnapshot } | { ok: false; error: string } {
  if (fromLocationId === toLocationId) {
    return { ok: false, error: 'Source and destination branches must be different.' };
  }
  const snap = loadPreviewSnapshot();
  const idx = snap.vehicles.findIndex((v) => v.id === vehicleId);
  if (idx < 0) return { ok: false, error: 'Vehicle not found.' };
  const v = { ...snap.vehicles[idx], stockByLocation: { ...snap.vehicles[idx].stockByLocation } };
  if (v.stockByLocation[fromLocationId] < quantity) {
    return { ok: false, error: 'Insufficient stock at source dealership branch.' };
  }
  v.stockByLocation[fromLocationId] -= quantity;
  v.stockByLocation[toLocationId] += quantity;
  v.updatedAt = nowIso();
  const vehicles = [...snap.vehicles];
  vehicles[idx] = v;
  const fromName = DEALERSHIP_LOCATIONS.find((l) => l.id === fromLocationId)?.shortName ?? fromLocationId;
  const toName = DEALERSHIP_LOCATIONS.find((l) => l.id === toLocationId)?.shortName ?? toLocationId;
  const next = commitPreview(
    { ...snap, vehicles },
    {
      type: 'stock_transferred',
      summary: `Transferred ${quantity}x ${v.make} ${v.model} from ${fromName} to ${toName}.`,
      actor: 'Logistics Desk',
      location: `${fromName} → ${toName}`,
    },
  );
  return { ok: true, snapshot: next };
}

export function addPreviewVehicle(
  input: Omit<Vehicle, 'id' | 'stockCode' | 'updatedAt' | 'status' | 'priceUsd' | 'colorHex' | 'featured' | 'reservedUnits'>,
): { ok: true; snapshot: StoreSnapshot; vehicle: Vehicle } | { ok: false; error: string } {
  const snap = loadPreviewSnapshot();
  const gallery =
    Array.isArray(input.gallery) && input.gallery.length >= MIN_VEHICLE_PHOTOS
      ? input.gallery
      : buildDefaultGallery(input.imageUrl);
  const total =
    input.stockByLocation.agbor_hq +
    input.stockByLocation.asaba_hub +
    input.stockByLocation.lagos_yard;
  const newVehicle: Vehicle = {
    ...input,
    id: makeId('veh'),
    stockCode: `MM-${input.category.slice(0, 3).toUpperCase()}-${String(snap.vehicles.length + 1).padStart(3, '0')}`,
    priceUsd: Math.round(input.priceNgn / 1550),
    colorHex: '#18181B',
    featured: false,
    reservedUnits: 0,
    imageUrl: gallery[0].url,
    gallery,
    status: total > 0 ? 'Available' : 'In Transit',
    updatedAt: nowIso(),
  };
  const next = commitPreview(
    { ...snap, vehicles: [newVehicle, ...snap.vehicles] },
    {
      type: 'vehicle_added',
      summary: `Added ${newVehicle.year} ${newVehicle.make} ${newVehicle.model} (${newVehicle.stockCode}).`,
      actor: 'Inventory Desk',
      location: 'Online + Branches',
    },
  );
  return { ok: true, snapshot: next, vehicle: newVehicle };
}

export function createPreviewOrder(params: {
  cart: CartItem[];
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  deliveryAddress: string;
  fulfillment: FulfillmentOption;
  paymentMethod: PaymentMethod;
  maskedCardLast4?: string;
  cardBrand?: string;
}): { ok: true; order: OrderRecord; snapshot: StoreSnapshot } | { ok: false; error: string } {
  const snap = loadPreviewSnapshot();
  const vehicles = snap.vehicles.map((v) => ({ ...v, stockByLocation: { ...v.stockByLocation } }));
  const items: OrderItem[] = [];
  let subtotal = 0;

  for (const ci of params.cart) {
    const v = vehicles.find((x) => x.id === ci.vehicleId);
    if (!v) return { ok: false, error: 'A vehicle in your cart is no longer available.' };
    if (v.stockByLocation[ci.sourceLocationId] < 1) {
      return { ok: false, error: `${v.make} ${v.model} is out of stock at the selected branch.` };
    }
    v.stockByLocation[ci.sourceLocationId] -= 1;
    const total = v.stockByLocation.agbor_hq + v.stockByLocation.asaba_hub + v.stockByLocation.lagos_yard;
    v.onlineAllocation = Math.min(v.onlineAllocation, total);
    if (total === 0) v.status = 'Sold';
    v.updatedAt = nowIso();

    const charged =
      ci.purchaseType === 'deposit_hold' ? Math.round(v.priceNgn * DEPOSIT_RATE) : v.priceNgn;
    subtotal += charged;
    items.push({
      vehicleId: v.id,
      vehicleTitle: `${v.year} ${v.make} ${v.model} ${v.trim}`,
      vin: v.vin,
      sourceLocationId: ci.sourceLocationId,
      purchaseType: ci.purchaseType,
      unitPriceNgn: v.priceNgn,
      amountChargedNgn: charged,
      quantity: 1,
    });
  }

  const feesNgn = DOCUMENTATION_FEE_NGN + getFulfillmentFee(params.fulfillment);
  const ts = nowIso();
  const order: OrderRecord = {
    id: makeId('ord'),
    reference: `MM-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`,
    createdAt: ts,
    updatedAt: ts,
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    customerEmail: params.customerEmail,
    deliveryAddress: params.deliveryAddress,
    fulfillment: params.fulfillment,
    paymentMethod: params.paymentMethod,
    paymentProvider: 'Preview Sandbox Gateway',
    paymentStatus: params.paymentMethod === 'card' ? 'Sandbox Verified' : 'Awaiting Transfer',
    maskedCardLast4: params.maskedCardLast4,
    cardBrand: params.cardBrand,
    bankTransferCode:
      params.paymentMethod === 'bank_transfer'
        ? `OKB-${Math.floor(100000 + Math.random() * 900000)}`
        : undefined,
    status: params.paymentMethod === 'card' ? 'Confirmed' : 'Pending Verification',
    items,
    subtotalNgn: subtotal,
    feesNgn,
    totalChargedNgn: subtotal + feesNgn,
  };

  const next = commitPreview(
    { ...snap, vehicles, orders: [order, ...snap.orders] },
    {
      type: 'order_created',
      summary: `Order ${order.reference} placed by ${order.customerName} (${items.length} vehicle${items.length > 1 ? 's' : ''}).`,
      actor: 'Online Checkout',
      location: 'Storefront',
    },
  );
  return { ok: true, order, snapshot: next };
}

export function updatePreviewOrderStatus(orderId: string, status: OrderStatus): StoreSnapshot | null {
  const snap = loadPreviewSnapshot();
  const idx = snap.orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return null;
  const order = { ...snap.orders[idx] };
  if (order.status === 'Cancelled') return snap;
  order.status = status;
  order.updatedAt = nowIso();

  const vehicles = snap.vehicles.map((v) => ({ ...v, stockByLocation: { ...v.stockByLocation } }));
  if (status === 'Cancelled') {
    for (const item of order.items) {
      const v = vehicles.find((x) => x.id === item.vehicleId);
      if (v) {
        v.stockByLocation[item.sourceLocationId] += 1;
        if (v.onlineListed) v.onlineAllocation += 1;
        if (v.status === 'Sold') v.status = 'Available';
        v.updatedAt = nowIso();
      }
    }
  }
  const orders = [...snap.orders];
  orders[idx] = order;
  return commitPreview(
    { ...snap, vehicles, orders },
    {
      type: 'order_status',
      summary: `Order ${order.reference} updated to ${status}.`,
      actor: 'Sales Desk',
      location: 'Agbor HQ',
    },
  );
}

export function createPreviewInspection(params: {
  vehicleId?: string;
  vehicleTitle: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  locationId: LocationId;
  preferredDate: string;
  notes: string;
}): { inspection: InspectionBooking; snapshot: StoreSnapshot } {
  const snap = loadPreviewSnapshot();
  const inspection: InspectionBooking = {
    id: makeId('ins'),
    reference: `INS-${Math.floor(10000 + Math.random() * 90000)}`,
    createdAt: nowIso(),
    status: 'Scheduled',
    ...params,
  };
  const next = commitPreview(
    { ...snap, inspections: [inspection, ...snap.inspections] },
    {
      type: 'inspection_booked',
      summary: `Inspection ${inspection.reference} booked by ${inspection.customerName}.`,
      actor: 'Showroom Desk',
      location: DEALERSHIP_LOCATIONS.find((l) => l.id === params.locationId)?.shortName ?? 'Agbor HQ',
    },
  );
  return { inspection, snapshot: next };
}
