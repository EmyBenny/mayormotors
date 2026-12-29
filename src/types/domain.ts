export type VehicleCategory =
  | 'Sedan'
  | 'SUV'
  | 'Pickup & Truck'
  | 'Luxury'
  | 'Bus & Van';

export type VehicleCondition = 'Brand New' | 'Foreign Used' | 'Nigerian Used';

export type VehicleStatus = 'Available' | 'Reserved' | 'In Transit' | 'Sold';

export type LocationId = 'agbor_hq' | 'asaba_hub' | 'lagos_yard';

export interface DealershipLocation {
  id: LocationId;
  name: string;
  shortName: string;
  address: string;
  city: string;
  phone: string;
  hours: string;
}

export interface VehicleLocationStock {
  agbor_hq: number;
  asaba_hub: number;
  lagos_yard: number;
}

export interface VehiclePhoto {
  url: string;
  label: string;
}

export interface VehicleFullSpecs {
  horsepower: string;
  torque: string;
  cylinders: string;
  fuelEconomy: string;
  fuelTankLiters: number;
  doors: number;
  groundClearance: string;
  cargoCapacity: string;
  interiorColor: string;
  upholstery: string;
}

export interface VehicleHistory {
  origin: string;
  customsStatus: string;
  registrationStatus: string;
  accidentHistory: string;
  serviceHistory: string;
  keysIncluded: number;
  warranty: string;
}

export interface Vehicle {
  id: string;
  stockCode: string;
  vin: string;
  make: string;
  model: string;
  trim: string;
  year: number;
  category: VehicleCategory;
  condition: VehicleCondition;
  status: VehicleStatus;
  priceNgn: number;
  priceUsd: number;
  color: string;
  colorHex: string;
  mileageKm: number;
  transmission: 'Automatic' | 'Manual';
  fuelType: 'Petrol' | 'Diesel' | 'Hybrid' | 'Electric';
  engine: string;
  drivetrain: 'FWD' | 'RWD' | 'AWD' | '4WD';
  seats: number;
  imageUrl: string;
  gallery: VehiclePhoto[];
  description: string;
  specs: VehicleFullSpecs;
  history: VehicleHistory;
  safetyFeatures: string[];
  comfortFeatures: string[];
  featured: boolean;
  onlineListed: boolean;
  onlineAllocation: number;
  reservedUnits: number;
  stockByLocation: VehicleLocationStock;
  highlights: string[];
  updatedAt: string;
}

export type PaymentMethod = 'card' | 'bank_transfer' | 'financing_deposit';
export type PurchaseType = 'full_purchase' | 'deposit_hold';
export type FulfillmentOption = 'pickup_agbor' | 'pickup_asaba' | 'delivery_nationwide';
export type OrderStatus =
  | 'Pending Verification'
  | 'Confirmed'
  | 'Preparing Delivery'
  | 'Ready for Pickup'
  | 'Completed'
  | 'Cancelled';

export interface OrderItem {
  vehicleId: string;
  vehicleTitle: string;
  vin: string;
  purchaseType: PurchaseType;
  sourceLocationId: LocationId;
  unitPriceNgn: number;
  amountChargedNgn: number;
  quantity: number;
}

export interface OrderRecord {
  id: string;
  reference: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  fulfillment: FulfillmentOption;
  paymentMethod: PaymentMethod;
  paymentProvider: string;
  paymentStatus: 'Paid (Verified)' | 'Awaiting Transfer' | 'Sandbox Verified';
  maskedCardLast4?: string;
  cardBrand?: string;
  bankTransferCode?: string;
  subtotalNgn: number;
  feesNgn: number;
  totalChargedNgn: number;
  status: OrderStatus;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface FinancingRequest {
  id: string;
  reference: string;
  vehicleId?: string;
  vehicleTitle: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  monthlyIncomeNgn: number;
  vehiclePriceNgn: number;
  downPaymentNgn: number;
  tradeInNgn: number;
  loanAmountNgn: number;
  termMonths: number;
  aprPercent: number;
  monthlyPaymentNgn: number;
  status: 'Submitted' | 'Under Review' | 'Pre-Approved';
  createdAt: string;
}

export interface InspectionBooking {
  id: string;
  reference: string;
  vehicleId?: string;
  vehicleTitle: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  locationId: LocationId;
  preferredDate: string;
  notes: string;
  status: 'Scheduled' | 'Completed';
  createdAt: string;
}

export interface SyncEventLog {
  id: string;
  timestamp: string;
  type:
    | 'stock_adjusted'
    | 'stock_transferred'
    | 'online_allocation'
    | 'vehicle_added'
    | 'vehicle_updated'
    | 'order_created'
    | 'order_status'
    | 'financing_submitted'
    | 'inspection_booked';
  summary: string;
  actor: string;
  location?: string;
}

export interface StoreSnapshot {
  version: number;
  lastSyncedAt: string;
  persistenceMode: 'local_sse' | 'firestore_ready';
  paymentGatewayMode: {
    paystackConfigured: boolean;
    stripeConfigured: boolean;
    label: string;
  };
  authMode: {
    openPreview: boolean;
    oauthConfigured: boolean;
    providerLabel: string;
  };
  locations: DealershipLocation[];
  vehicles: Vehicle[];
  orders: OrderRecord[];
  financingRequests: FinancingRequest[];
  inspections: InspectionBooking[];
  syncLog: SyncEventLog[];
}

export interface CartItem {
  vehicleId: string;
  purchaseType: PurchaseType;
  sourceLocationId: LocationId;
}

export type CurrencyCode = 'NGN' | 'USD';

export type AppSection =
  | 'showroom'
  | 'financing'
  | 'inventory'
  | 'orders'
  | 'visit';
