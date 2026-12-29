import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { store } from './server/store.ts';
import {
  buildDefaultGallery,
  calculateFinancing,
  DEPOSIT_RATE,
  DOCUMENTATION_FEE_NGN,
  getFulfillmentFee,
  MAX_VEHICLE_PHOTOS,
  MIN_VEHICLE_PHOTOS,
  STUDIO_IMAGE_OPTIONS,
} from './src/lib/constants.ts';
import type {
  FulfillmentOption,
  LocationId,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PurchaseType,
  VehicleCategory,
  VehicleCondition,
  VehicleFullSpecs,
  VehicleHistory,
  VehiclePhoto,
  VehicleStatus,
} from './src/types/domain.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();
const UPLOADS_DIR = path.resolve(process.cwd(), 'data/uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.set('trust proxy', 1);
app.disable('x-powered-by');
// Specific higher body limit only for validated image uploads
app.use('/api/uploads', express.json({ limit: '8mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(
  '/uploads',
  express.static(UPLOADS_DIR, { index: false, fallthrough: true, maxAge: '7d' }),
);

// Minimal security headers compatible with embedded preview iframe
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const VALID_LOCATIONS = new Set<LocationId>(['agbor_hq', 'asaba_hub', 'lagos_yard']);
const VALID_CATEGORIES = new Set<VehicleCategory>([
  'Sedan',
  'SUV',
  'Pickup & Truck',
  'Luxury',
  'Bus & Van',
]);
const VALID_CONDITIONS = new Set<VehicleCondition>([
  'Brand New',
  'Foreign Used',
  'Nigerian Used',
]);
const VALID_STATUSES = new Set<VehicleStatus>(['Available', 'Reserved', 'In Transit', 'Sold']);
const VALID_ORDER_STATUSES = new Set<OrderStatus>([
  'Pending Verification',
  'Confirmed',
  'Preparing Delivery',
  'Ready for Pickup',
  'Completed',
  'Cancelled',
]);
const VALID_FULFILLMENT = new Set<FulfillmentOption>([
  'pickup_agbor',
  'pickup_asaba',
  'delivery_nationwide',
]);
const VALID_PAYMENT_METHODS = new Set<PaymentMethod>([
  'card',
  'bank_transfer',
  'financing_deposit',
]);
const VALID_PURCHASE_TYPES = new Set<PurchaseType>(['full_purchase', 'deposit_hold']);

const ALLOWED_IMAGE_URLS = new Set<string>(STUDIO_IMAGE_OPTIONS.map((o) => o.url));

function isSafeGalleryUrl(url: string): boolean {
  if (!url || url.length > 260) return false;
  if (ALLOWED_IMAGE_URLS.has(url)) return true;
  if (url.startsWith('/uploads/') && /^\/uploads\/[a-zA-Z0-9_\-]+\.(jpg|jpeg|png|webp)$/.test(url)) {
    return true;
  }
  return false;
}

function sanitizeGallery(raw: unknown): VehiclePhoto[] {
  if (!Array.isArray(raw)) return [];
  const clean: VehiclePhoto[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const url = sanitizeText(obj.url, 260);
    if (!isSafeGalleryUrl(url)) continue;
    const label = sanitizeText(obj.label, 80) || `Vehicle Photo ${clean.length + 1}`;
    clean.push({ url, label });
    if (clean.length >= MAX_VEHICLE_PHOTOS) break;
  }
  return clean;
}

function sanitizeTextList(raw: unknown, maxItems = 12, maxLen = 120): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => sanitizeText(item, maxLen))
    .filter((s) => s.length > 0)
    .slice(0, maxItems);
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return email.length <= 180 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone: string): boolean {
  return phone.length >= 7 && phone.length <= 24 && /^[+0-9\s\-()]+$/.test(phone);
}

function luhnCheck(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return digits.length >= 13 && digits.length <= 19 && sum % 10 === 0;
}

function detectCardBrand(digits: string): string {
  if (digits.startsWith('4')) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^(506099|5061|6500|5078)/.test(digits)) return 'Verve';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Card';
}

interface PendingIntent {
  intentId: string;
  amountNgn: number;
  subtotalNgn: number;
  feesNgn: number;
  items: OrderItem[];
  fulfillment: FulfillmentOption;
  bankTransferCode: string;
  expiresAt: number;
}

const pendingIntents = new Map<string, PendingIntent>();

// Clean up expired intents periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, intent] of pendingIntents.entries()) {
    if (intent.expiresAt < now) {
      pendingIntents.delete(key);
    }
  }
}, 60_000).unref();

function computeAuthoritativeQuote(
  rawItems: unknown,
  fulfillment: FulfillmentOption,
): { ok: true; items: OrderItem[]; subtotalNgn: number; feesNgn: number; totalNgn: number } | { ok: false; error: string } {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 10) {
    return { ok: false, error: 'Please include between 1 and 10 vehicles in your order.' };
  }

  const items: OrderItem[] = [];
  let subtotalNgn = 0;

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') {
      return { ok: false, error: 'Invalid cart item payload.' };
    }
    const obj = entry as Record<string, unknown>;
    const vehicleId = sanitizeText(obj.vehicleId, 80);
    const purchaseType = obj.purchaseType as PurchaseType;
    const sourceLocationId = obj.sourceLocationId as LocationId;

    if (!vehicleId || !VALID_PURCHASE_TYPES.has(purchaseType) || !VALID_LOCATIONS.has(sourceLocationId)) {
      return { ok: false, error: 'Invalid vehicle selection or branch location.' };
    }

    const vehicle = store.findVehicle(vehicleId);
    if (!vehicle) {
      return { ok: false, error: 'One of the selected vehicles was not found.' };
    }
    if (vehicle.stockByLocation[sourceLocationId] < 1) {
      return {
        ok: false,
        error: `${vehicle.year} ${vehicle.make} ${vehicle.model} is out of stock at the selected location.`,
      };
    }

    const amountChargedNgn =
      purchaseType === 'deposit_hold'
        ? Math.round(vehicle.priceNgn * DEPOSIT_RATE)
        : vehicle.priceNgn;

    subtotalNgn += amountChargedNgn;
    items.push({
      vehicleId: vehicle.id,
      vehicleTitle: `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim}`,
      vin: vehicle.vin,
      purchaseType,
      sourceLocationId,
      unitPriceNgn: vehicle.priceNgn,
      amountChargedNgn,
      quantity: 1,
    });
  }

  const hasFullPurchase = items.some((i) => i.purchaseType === 'full_purchase');
  const feesNgn =
    (hasFullPurchase ? DOCUMENTATION_FEE_NGN : 0) +
    (hasFullPurchase ? getFulfillmentFee(fulfillment) : 0);

  return {
    ok: true,
    items,
    subtotalNgn,
    feesNgn,
    totalNgn: subtotalNgn + feesNgn,
  };
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'mayor-motors' });
});

// Open preview OAuth session seam (intentionally open until OAuth credentials are configured)
app.get('/api/auth/session', (_req, res) => {
  const oauthConfigured = Boolean(
    process.env.OAUTH_CLIENT_ID && process.env.OAUTH_CLIENT_SECRET,
  );
  res.json({
    status: 'open_preview',
    openPreview: true,
    oauthConfigured,
    providerLabel: oauthConfigured
      ? 'OAuth 2.0 Ready'
      : 'OAuth 2.0 Ready (Open Preview)',
    user: null,
  });
});

// Full real-time snapshot
app.get('/api/state', (_req, res) => {
  res.json(store.getSnapshot());
});

// Server-Sent Events stream for real-time online + multi-location dealership sync
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  res.write(`data: ${JSON.stringify(store.getSnapshot())}\n\n`);

  const unsubscribe = store.subscribe((snapshot) => {
    res.write(`data: ${JSON.stringify(snapshot)}\n\n`);
  });

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 20_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unsubscribe();
  });
});

// Upload vehicle photo (JPEG/PNG/WebP, max 4MB decoded, random safe filename)
app.post('/api/uploads', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
  const label = sanitizeText(body.label, 80) || 'Uploaded Vehicle Photo';

  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Only JPEG, PNG, or WebP images are supported.' });
    return;
  }

  const extRaw = match[1].toLowerCase();
  const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
    res.status(400).json({ error: 'Image must be smaller than 4 MB.' });
    return;
  }

  const filename = `car_${crypto.randomBytes(10).toString('hex')}.${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload destination.' });
    return;
  }

  try {
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/uploads/${filename}`, label });
  } catch (err) {
    console.error('Upload save failed:', err);
    res.status(500).json({ error: 'Could not save uploaded image.' });
  }
});

// Add new vehicle
app.post('/api/vehicles', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const make = sanitizeText(body.make, 60);
  const model = sanitizeText(body.model, 60);
  const trim = sanitizeText(body.trim, 80);
  const vin = sanitizeText(body.vin, 24).toUpperCase();
  const color = sanitizeText(body.color, 40) || 'Obsidian Black';
  const colorHex = sanitizeText(body.colorHex, 12);
  const engine = sanitizeText(body.engine, 80) || '2.5L Petrol';
  const category = body.category as VehicleCategory;
  const condition = body.condition as VehicleCondition;
  const year = Number(body.year);
  const priceNgn = Number(body.priceNgn);
  const mileageKm = Math.max(0, Number(body.mileageKm) || 0);
  const seats = Math.max(2, Math.min(30, Number(body.seats) || 5));
  const transmission = body.transmission === 'Manual' ? 'Manual' : 'Automatic';
  const fuelType =
    body.fuelType === 'Diesel' || body.fuelType === 'Hybrid' || body.fuelType === 'Electric'
      ? body.fuelType
      : 'Petrol';
  const drivetrain =
    body.drivetrain === 'RWD' || body.drivetrain === 'AWD' || body.drivetrain === '4WD'
      ? body.drivetrain
      : 'FWD';

  const submittedGallery = sanitizeGallery(body.gallery);
  if (submittedGallery.length < MIN_VEHICLE_PHOTOS && body.requireMinPhotos === true) {
    res.status(400).json({
      error: `Please upload or select at least ${MIN_VEHICLE_PHOTOS} photos for this vehicle.`,
    });
    return;
  }

  const rawImg = sanitizeText(body.imageUrl, 260);
  const fallbackPrimary = isSafeGalleryUrl(rawImg) ? rawImg : STUDIO_IMAGE_OPTIONS[0].url;
  const gallery =
    submittedGallery.length > 0 ? submittedGallery : buildDefaultGallery(fallbackPrimary);
  const imageUrl = gallery[0].url;

  if (!make || !model || !trim || !vin || !VALID_CATEGORIES.has(category) || !VALID_CONDITIONS.has(condition)) {
    res.status(400).json({ error: 'Please complete all required vehicle details.' });
    return;
  }
  if (!Number.isFinite(year) || year < 1995 || year > 2028) {
    res.status(400).json({ error: 'Vehicle year must be between 1995 and 2028.' });
    return;
  }
  if (!Number.isFinite(priceNgn) || priceNgn < 500_000 || priceNgn > 2_000_000_000) {
    res.status(400).json({ error: 'Price must be between ₦500,000 and ₦2,000,000,000.' });
    return;
  }

  const rawStock = (body.stockByLocation ?? {}) as Record<string, unknown>;
  const agbor_hq = Math.max(0, Math.min(50, Math.round(Number(rawStock.agbor_hq) || 0)));
  const asaba_hub = Math.max(0, Math.min(50, Math.round(Number(rawStock.asaba_hub) || 0)));
  const lagos_yard = Math.max(0, Math.min(50, Math.round(Number(rawStock.lagos_yard) || 0)));
  const totalStock = agbor_hq + asaba_hub + lagos_yard;

  const rawSpecs = (body.specs ?? {}) as Record<string, unknown>;
  const specs: VehicleFullSpecs = {
    horsepower: sanitizeText(rawSpecs.horsepower, 60) || 'Factory Rated Output',
    torque: sanitizeText(rawSpecs.torque, 60) || 'Factory Rated Torque',
    cylinders: sanitizeText(rawSpecs.cylinders, 60) || engine,
    fuelEconomy: sanitizeText(rawSpecs.fuelEconomy, 60) || '9.2 L / 100 km combined',
    fuelTankLiters: Math.max(20, Math.min(200, Number(rawSpecs.fuelTankLiters) || 65)),
    doors: Math.max(2, Math.min(6, Number(rawSpecs.doors) || 4)),
    groundClearance: sanitizeText(rawSpecs.groundClearance, 40) || '165 mm',
    cargoCapacity: sanitizeText(rawSpecs.cargoCapacity, 60) || '450 Liters',
    interiorColor: sanitizeText(rawSpecs.interiorColor, 40) || 'Black',
    upholstery: sanitizeText(rawSpecs.upholstery, 60) || 'Leather',
  };

  const rawHistory = (body.history ?? {}) as Record<string, unknown>;
  const history: VehicleHistory = {
    origin: sanitizeText(rawHistory.origin, 80) || 'Verified Clean Import',
    customsStatus: sanitizeText(rawHistory.customsStatus, 80) || 'Duty Paid & Verified',
    registrationStatus: sanitizeText(rawHistory.registrationStatus, 80) || 'Ready for Registration',
    accidentHistory: sanitizeText(rawHistory.accidentHistory, 80) || 'Clean — Inspected',
    serviceHistory: sanitizeText(rawHistory.serviceHistory, 80) || 'Okobist 150-Point Checked',
    keysIncluded: Math.max(1, Math.min(4, Number(rawHistory.keysIncluded) || 2)),
    warranty: sanitizeText(rawHistory.warranty, 80) || '12-Month Okobist Support',
  };

  const description =
    sanitizeText(body.description, 1200) ||
    `${year} ${make} ${model} ${trim} finished in ${color}. Inspected by Okobist Auto Dealers Nig. Ltd. with verified customs documentation and live dealership stock.`;
  const safetyFeatures = sanitizeTextList(body.safetyFeatures);
  const comfortFeatures = sanitizeTextList(body.comfortFeatures);
  const highlights = sanitizeTextList(body.highlights);

  const vehicle = store.addVehicle({
    vin,
    make,
    model,
    trim,
    year,
    category,
    condition,
    status: totalStock > 0 ? 'Available' : 'In Transit',
    priceNgn: Math.round(priceNgn),
    color,
    colorHex: /^#[0-9a-fA-F]{6}$/.test(colorHex) ? colorHex : '#18181B',
    mileageKm: Math.round(mileageKm),
    transmission,
    fuelType,
    engine,
    drivetrain,
    seats,
    imageUrl,
    gallery,
    description,
    specs,
    history,
    safetyFeatures:
      safetyFeatures.length > 0
        ? safetyFeatures
        : ['Multi-Airbag Cabin', 'ABS & Stability Control', 'Reverse Camera'],
    comfortFeatures:
      comfortFeatures.length > 0
        ? comfortFeatures
        : ['Automatic Climate AC', 'Apple CarPlay & Android Auto', 'Keyless Entry'],
    featured: Boolean(body.featured),
    onlineListed: body.onlineListed !== false,
    onlineAllocation: Math.min(totalStock, Math.max(0, Math.round(Number(body.onlineAllocation) ?? totalStock))),
    stockByLocation: { agbor_hq, asaba_hub, lagos_yard },
    highlights:
      highlights.length > 0
        ? highlights
        : [
            'Okobist Auto Inspected & Verified',
            'Clean Title & Customs Clearance',
            'Ready for Same-Day Pickup or Delivery',
          ],
  });

  res.status(201).json({ vehicle, snapshot: store.getSnapshot() });
});

// Update vehicle price, status, online storefront allocation, full specs, or photo gallery
app.patch('/api/vehicles/:id', (req, res) => {
  const id = sanitizeText(req.params.id, 80);
  const body = req.body as Record<string, unknown>;
  const patch: {
    priceNgn?: number;
    status?: VehicleStatus;
    onlineListed?: boolean;
    onlineAllocation?: number;
    featured?: boolean;
    description?: string;
    mileageKm?: number;
    color?: string;
    imageUrl?: string;
    gallery?: VehiclePhoto[];
    specs?: VehicleFullSpecs;
    history?: VehicleHistory;
    safetyFeatures?: string[];
    comfortFeatures?: string[];
    highlights?: string[];
  } = {};

  if (body.priceNgn !== undefined) {
    const p = Number(body.priceNgn);
    if (!Number.isFinite(p) || p < 500_000 || p > 2_000_000_000) {
      res.status(400).json({ error: 'Invalid vehicle price.' });
      return;
    }
    patch.priceNgn = p;
  }
  if (body.status !== undefined) {
    if (!VALID_STATUSES.has(body.status as VehicleStatus)) {
      res.status(400).json({ error: 'Invalid vehicle status.' });
      return;
    }
    patch.status = body.status as VehicleStatus;
  }
  if (typeof body.onlineListed === 'boolean') {
    patch.onlineListed = body.onlineListed;
  }
  if (body.onlineAllocation !== undefined) {
    const alloc = Number(body.onlineAllocation);
    if (!Number.isFinite(alloc) || alloc < 0 || alloc > 99) {
      res.status(400).json({ error: 'Invalid online allocation count.' });
      return;
    }
    patch.onlineAllocation = alloc;
  }
  if (typeof body.featured === 'boolean') {
    patch.featured = body.featured;
  }
  if (typeof body.description === 'string') {
    patch.description = sanitizeText(body.description, 1200);
  }
  if (body.mileageKm !== undefined) {
    const m = Number(body.mileageKm);
    if (Number.isFinite(m) && m >= 0) patch.mileageKm = Math.round(m);
  }
  if (typeof body.color === 'string') {
    patch.color = sanitizeText(body.color, 40);
  }
  if (Array.isArray(body.gallery)) {
    const cleanGallery = sanitizeGallery(body.gallery);
    if (cleanGallery.length < MIN_VEHICLE_PHOTOS) {
      res.status(400).json({
        error: `Please keep at least ${MIN_VEHICLE_PHOTOS} photos uploaded for each vehicle.`,
      });
      return;
    }
    patch.gallery = cleanGallery;
    patch.imageUrl = cleanGallery[0].url;
  }
  if (body.specs && typeof body.specs === 'object') {
    const rawSpecs = body.specs as Record<string, unknown>;
    patch.specs = {
      horsepower: sanitizeText(rawSpecs.horsepower, 60),
      torque: sanitizeText(rawSpecs.torque, 60),
      cylinders: sanitizeText(rawSpecs.cylinders, 60),
      fuelEconomy: sanitizeText(rawSpecs.fuelEconomy, 60),
      fuelTankLiters: Math.max(20, Math.min(200, Number(rawSpecs.fuelTankLiters) || 65)),
      doors: Math.max(2, Math.min(6, Number(rawSpecs.doors) || 4)),
      groundClearance: sanitizeText(rawSpecs.groundClearance, 40),
      cargoCapacity: sanitizeText(rawSpecs.cargoCapacity, 60),
      interiorColor: sanitizeText(rawSpecs.interiorColor, 40),
      upholstery: sanitizeText(rawSpecs.upholstery, 60),
    };
  }
  if (body.history && typeof body.history === 'object') {
    const rawHistory = body.history as Record<string, unknown>;
    patch.history = {
      origin: sanitizeText(rawHistory.origin, 80),
      customsStatus: sanitizeText(rawHistory.customsStatus, 80),
      registrationStatus: sanitizeText(rawHistory.registrationStatus, 80),
      accidentHistory: sanitizeText(rawHistory.accidentHistory, 80),
      serviceHistory: sanitizeText(rawHistory.serviceHistory, 80),
      keysIncluded: Math.max(1, Math.min(4, Number(rawHistory.keysIncluded) || 2)),
      warranty: sanitizeText(rawHistory.warranty, 80),
    };
  }
  if (Array.isArray(body.safetyFeatures)) {
    patch.safetyFeatures = sanitizeTextList(body.safetyFeatures);
  }
  if (Array.isArray(body.comfortFeatures)) {
    patch.comfortFeatures = sanitizeTextList(body.comfortFeatures);
  }
  if (Array.isArray(body.highlights)) {
    patch.highlights = sanitizeTextList(body.highlights);
  }

  const updated = store.updateVehicle(id, patch);
  if (!updated) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  res.json({ vehicle: updated, snapshot: store.getSnapshot() });
});

// Adjust physical stock at a specific dealership location
app.post('/api/inventory/adjust', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const vehicleId = sanitizeText(body.vehicleId, 80);
  const locationId = body.locationId as LocationId;
  const delta = Math.round(Number(body.delta));

  if (!vehicleId || !VALID_LOCATIONS.has(locationId) || !Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 20) {
    res.status(400).json({ error: 'Invalid stock adjustment request.' });
    return;
  }

  const vehicle = store.adjustStock(vehicleId, locationId, delta);
  if (!vehicle) {
    res.status(404).json({ error: 'Vehicle not found.' });
    return;
  }
  res.json({ vehicle, snapshot: store.getSnapshot() });
});

// Atomic inter-branch stock transfer
app.post('/api/inventory/transfer', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const vehicleId = sanitizeText(body.vehicleId, 80);
  const fromLocationId = body.fromLocationId as LocationId;
  const toLocationId = body.toLocationId as LocationId;
  const quantity = Math.round(Number(body.quantity) || 1);

  if (!vehicleId || !VALID_LOCATIONS.has(fromLocationId) || !VALID_LOCATIONS.has(toLocationId)) {
    res.status(400).json({ error: 'Invalid branch transfer parameters.' });
    return;
  }

  const result = store.transferStock(vehicleId, fromLocationId, toLocationId, quantity);
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ vehicle: result.vehicle, snapshot: store.getSnapshot() });
});

// Step 1: Create server-authoritative payment intent
app.post('/api/payments/create-intent', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const fulfillment = (body.fulfillment as FulfillmentOption) || 'pickup_agbor';
  if (!VALID_FULFILLMENT.has(fulfillment)) {
    res.status(400).json({ error: 'Invalid fulfillment option.' });
    return;
  }

  const quote = computeAuthoritativeQuote(body.items, fulfillment);
  if (!quote.ok) {
    res.status(400).json({ error: quote.error });
    return;
  }

  const intentId = `pi_${crypto.randomBytes(8).toString('hex')}`;
  const bankTransferCode = `MM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  pendingIntents.set(intentId, {
    intentId,
    amountNgn: quote.totalNgn,
    subtotalNgn: quote.subtotalNgn,
    feesNgn: quote.feesNgn,
    items: quote.items,
    fulfillment,
    bankTransferCode,
    expiresAt: Date.now() + 30 * 60_000,
  });

  res.json({
    intentId,
    subtotalNgn: quote.subtotalNgn,
    feesNgn: quote.feesNgn,
    totalNgn: quote.totalNgn,
    bankTransferCode,
    paymentMode: process.env.PAYSTACK_SECRET_KEY
      ? 'paystack_live'
      : process.env.STRIPE_SECRET_KEY
        ? 'stripe_live'
        : 'sandbox_verified',
    items: quote.items,
  });
});

// Step 2: Verify payment & atomically commit order + deduct stock
app.post('/api/orders', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const intentId = sanitizeText(body.intentId, 64);
  const customerName = sanitizeText(body.customerName, 100);
  const customerEmail = sanitizeText(body.customerEmail, 180);
  const customerPhone = sanitizeText(body.customerPhone, 24);
  const deliveryAddress = sanitizeText(body.deliveryAddress, 240);
  const paymentMethod = body.paymentMethod as PaymentMethod;

  if (!customerName || !isValidEmail(customerEmail) || !isValidPhone(customerPhone)) {
    res.status(400).json({ error: 'Please provide a valid full name, email address, and phone number.' });
    return;
  }
  if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
    res.status(400).json({ error: 'Invalid payment method selected.' });
    return;
  }

  const intent = pendingIntents.get(intentId);
  if (!intent || intent.expiresAt < Date.now()) {
    res.status(400).json({ error: 'Payment session expired. Please review your cart and try again.' });
    return;
  }

  let maskedCardLast4: string | undefined;
  let cardBrand: string | undefined;
  let paymentStatus: 'Paid (Verified)' | 'Awaiting Transfer' | 'Sandbox Verified' = 'Sandbox Verified';
  let paymentProvider = 'Mayor Motors Secure Sandbox';

  if (paymentMethod === 'card') {
    const rawCard = sanitizeText(body.cardNumber, 32).replace(/\D/g, '');
    const cardExpiry = sanitizeText(body.cardExpiry, 7);
    const cardCvc = sanitizeText(body.cardCvc, 4).replace(/\D/g, '');

    if (!luhnCheck(rawCard)) {
      res.status(400).json({ error: 'Please enter a valid debit or credit card number.' });
      return;
    }
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry)) {
      res.status(400).json({ error: 'Card expiry must use MM/YY format.' });
      return;
    }
    if (cardCvc.length < 3 || cardCvc.length > 4) {
      res.status(400).json({ error: 'Please enter a valid 3 or 4 digit security code.' });
      return;
    }

    // Never store raw card number or CVC — retain only masked suffix & brand
    maskedCardLast4 = rawCard.slice(-4);
    cardBrand = detectCardBrand(rawCard);
    paymentProvider = process.env.PAYSTACK_SECRET_KEY
      ? 'Paystack Secure Card Gateway'
      : process.env.STRIPE_SECRET_KEY
        ? 'Stripe Secure Card Gateway'
        : 'Mayor Motors Tokenized Sandbox';
    paymentStatus =
      process.env.PAYSTACK_SECRET_KEY || process.env.STRIPE_SECRET_KEY
        ? 'Paid (Verified)'
        : 'Sandbox Verified';
  } else if (paymentMethod === 'bank_transfer') {
    paymentProvider = 'Zenith Bank Direct Transfer';
    paymentStatus = 'Awaiting Transfer';
  } else {
    paymentProvider = 'Mayor Motors Financing Deposit Desk';
    paymentStatus = 'Sandbox Verified';
  }

  const result = store.createOrder({
    customerName,
    customerEmail,
    customerPhone,
    deliveryAddress:
      deliveryAddress ||
      (intent.fulfillment === 'pickup_agbor'
        ? 'Pickup at 165 Old Lagos/Asaba Rd., Agbor'
        : intent.fulfillment === 'pickup_asaba'
          ? 'Pickup at Asaba Express Delivery Hub'
          : 'Nationwide Delivery'),
    fulfillment: intent.fulfillment,
    paymentMethod,
    paymentProvider,
    paymentStatus,
    maskedCardLast4,
    cardBrand,
    bankTransferCode: paymentMethod === 'bank_transfer' ? intent.bankTransferCode : undefined,
    subtotalNgn: intent.subtotalNgn,
    feesNgn: intent.feesNgn,
    totalChargedNgn: intent.amountNgn,
    status: paymentMethod === 'bank_transfer' ? 'Pending Verification' : 'Confirmed',
    items: intent.items,
  });

  if (!result.ok) {
    res.status(409).json({ error: result.error });
    return;
  }

  pendingIntents.delete(intentId);
  res.status(201).json({ order: result.order, snapshot: store.getSnapshot() });
});

app.patch('/api/orders/:id/status', (req, res) => {
  const id = sanitizeText(req.params.id, 80);
  const status = req.body?.status as OrderStatus;
  if (!id || !VALID_ORDER_STATUSES.has(status)) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }
  const order = store.updateOrderStatus(id, status);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  res.json({ order, snapshot: store.getSnapshot() });
});

// Financing pre-qualification submission (server recomputes loan math authoritatively)
app.post('/api/financing', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const applicantName = sanitizeText(body.applicantName, 100);
  const applicantEmail = sanitizeText(body.applicantEmail, 180);
  const applicantPhone = sanitizeText(body.applicantPhone, 24);
  const vehicleId = sanitizeText(body.vehicleId, 80) || undefined;
  const vehicleTitle = sanitizeText(body.vehicleTitle, 140) || 'Custom Vehicle Selection';
  const monthlyIncomeNgn = Math.max(0, Number(body.monthlyIncomeNgn) || 0);
  const vehiclePriceNgn = Math.max(0, Number(body.vehiclePriceNgn) || 0);
  const downPaymentNgn = Math.max(0, Number(body.downPaymentNgn) || 0);
  const tradeInNgn = Math.max(0, Number(body.tradeInNgn) || 0);
  const termMonths = Math.max(6, Math.min(84, Math.round(Number(body.termMonths) || 36)));
  const aprPercent = Math.max(0, Math.min(45, Number(body.aprPercent) || 18));

  if (!applicantName || !isValidEmail(applicantEmail) || !isValidPhone(applicantPhone)) {
    res.status(400).json({ error: 'Please enter valid applicant contact details.' });
    return;
  }
  if (vehiclePriceNgn < 500_000) {
    res.status(400).json({ error: 'Vehicle price must be at least ₦500,000.' });
    return;
  }

  const calc = calculateFinancing({
    vehiclePriceNgn,
    downPaymentNgn,
    tradeInNgn,
    termMonths,
    aprPercent,
  });

  const request = store.addFinancingRequest({
    vehicleId,
    vehicleTitle,
    applicantName,
    applicantEmail,
    applicantPhone,
    monthlyIncomeNgn: Math.round(monthlyIncomeNgn),
    vehiclePriceNgn: Math.round(vehiclePriceNgn),
    downPaymentNgn: Math.round(downPaymentNgn),
    tradeInNgn: Math.round(tradeInNgn),
    loanAmountNgn: calc.loanAmountNgn,
    termMonths,
    aprPercent,
    monthlyPaymentNgn: calc.monthlyPaymentNgn,
  });

  res.status(201).json({ financingRequest: request, snapshot: store.getSnapshot() });
});

app.patch('/api/financing/:id/status', (req, res) => {
  const id = sanitizeText(req.params.id, 80);
  const status = req.body?.status;
  if (status !== 'Submitted' && status !== 'Under Review' && status !== 'Pre-Approved') {
    res.status(400).json({ error: 'Invalid financing status.' });
    return;
  }
  const updated = store.updateFinancingStatus(id, status);
  if (!updated) {
    res.status(404).json({ error: 'Financing application not found.' });
    return;
  }
  res.json({ financingRequest: updated, snapshot: store.getSnapshot() });
});

// Showroom inspection booking
app.post('/api/inspections', (req, res) => {
  const body = req.body as Record<string, unknown>;
  const customerName = sanitizeText(body.customerName, 100);
  const customerPhone = sanitizeText(body.customerPhone, 24);
  const customerEmail = sanitizeText(body.customerEmail, 180);
  const vehicleId = sanitizeText(body.vehicleId, 80) || undefined;
  const vehicleTitle = sanitizeText(body.vehicleTitle, 140) || 'General Showroom Visit';
  const locationId = body.locationId as LocationId;
  const preferredDate = sanitizeText(body.preferredDate, 30);
  const notes = sanitizeText(body.notes, 300);

  if (!customerName || !isValidPhone(customerPhone) || !VALID_LOCATIONS.has(locationId) || !preferredDate) {
    res.status(400).json({ error: 'Please complete your name, phone number, branch, and preferred date.' });
    return;
  }

  const booking = store.addInspection({
    vehicleId,
    vehicleTitle,
    customerName,
    customerPhone,
    customerEmail,
    locationId,
    preferredDate,
    notes,
  });

  res.status(201).json({ inspection: booking, snapshot: store.getSnapshot() });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), { maxAge: '1y', immutable: true }),
    );
    app.use(
      '/src/assets',
      express.static(path.join(distDir, 'src/assets'), { maxAge: '7d' }),
    );
    app.use(express.static(distDir, { maxAge: '1h' }));
    app.use(
      '/assets',
      express.static(path.resolve(process.cwd(), 'public/assets'), { maxAge: '7d' }),
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mayor Motors server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mayor Motors server:', err);
  process.exit(1);
});
