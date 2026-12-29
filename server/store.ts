import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  FinancingRequest,
  InspectionBooking,
  LocationId,
  OrderRecord,
  StoreSnapshot,
  SyncEventLog,
  Vehicle,
  VehicleFullSpecs,
  VehicleHistory,
  VehiclePhoto,
} from '../src/types/domain.ts';
import {
  BRAND_ASSETS,
  buildDefaultGallery,
  DEALERSHIP_LOCATIONS,
  NGN_TO_USD_RATE,
} from '../src/lib/constants.ts';
import { createSeedVehicles } from '../src/lib/seedCatalog.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'mayor-motors-store.json');

interface PersistedDatabase {
  version: number;
  lastSyncedAt: string;
  vehicles: Vehicle[];
  orders: OrderRecord[];
  financingRequests: FinancingRequest[];
  inspections: InspectionBooking[];
  syncLog: SyncEventLog[];
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

interface VehicleEnrichment {
  description: string;
  specs: VehicleFullSpecs;
  history: VehicleHistory;
  safetyFeatures: string[];
  comfortFeatures: string[];
  gallery: VehiclePhoto[];
}

const ENRICHMENT_BY_ID: Record<string, Partial<VehicleEnrichment>> = {
  veh_s500_2023: {
    description:
      'Flagship Obsidian Black Mercedes-Benz S 500 4MATIC Executive imported clean with full customs duty clearance. Finished with executive rear lounge seating, Burmester 4D surround audio, panoramic glass roof, and verified service documentation ready for immediate pickup at Agbor HQ.',
    specs: {
      horsepower: '429 hp @ 5,500 rpm',
      torque: '521 Nm @ 1,800 rpm',
      cylinders: 'Inline-6 Turbo Mild Hybrid',
      fuelEconomy: '9.8 L / 100 km combined',
      fuelTankLiters: 76,
      doors: 4,
      groundClearance: '132 mm (AirMatic adjustable)',
      cargoCapacity: '550 Liters',
      interiorColor: 'Anthracite Nappa Black',
      upholstery: 'Diamond-Quilted Nappa Leather',
    },
    history: {
      origin: 'Germany / US Clean Title Import',
      customsStatus: 'Duty Fully Paid (C-Number Verified)',
      registrationStatus: 'Unregistered Foreign Used (Tokunbo)',
      accidentHistory: 'Clean — Zero Accidents Reported',
      serviceHistory: 'Full Dealer Maintenance Records',
      keysIncluded: 2,
      warranty: '12-Month Okobist Powertrain Cover',
    },
    safetyFeatures: [
      '360° Active Surround Camera & Park Assist',
      'Adaptive Cruise Control with Lane Keep',
      'Blind Spot & Rear Cross-Traffic Alert',
      '9 Airbags with Pre-Safe Impulse Side',
      'Night View Assist & LED Digital Light',
      'ABS, EBD & Active Brake Assist',
    ],
    comfortFeatures: [
      'Burmester 4D High-End Surround Audio',
      'Heated, Ventilated & Massage Front/Rear Seats',
      'Quad-Zone Automatic Climate Control',
      'Executive Rear Footrest & Folding Table',
      'Soft-Close Doors & Power Trunk',
      'Wireless Apple CarPlay & Android Auto',
    ],
  },
  veh_camry_2024: {
    description:
      'Brand new 2024 Toyota Camry XSE V6 dressed in Supersonic Red with contrasting black roof. Delivers sharp athletic handling, effortless V6 power, panoramic glass roof, and rock-solid Toyota reliability suited for both executive daily commuting and highway travel.',
    specs: {
      horsepower: '301 hp @ 6,600 rpm',
      torque: '362 Nm @ 4,700 rpm',
      cylinders: '3.5L V6 DOHC 24-Valve',
      fuelEconomy: '8.7 L / 100 km combined',
      fuelTankLiters: 60,
      doors: 4,
      groundClearance: '145 mm',
      cargoCapacity: '428 Liters',
      interiorColor: 'Charcoal Black with Red Stitch',
      upholstery: 'Perforated Sport Leather',
    },
    history: {
      origin: 'Factory Brand New Allocation',
      customsStatus: 'Full Port Duty Cleared',
      registrationStatus: 'First Registration Ready',
      accidentHistory: 'Zero Mileage · Factory New',
      serviceHistory: 'Pre-Delivery Okobist Certified',
      keysIncluded: 2,
      warranty: '36-Month Mayor Motors Support',
    },
    safetyFeatures: [
      'Toyota Safety Sense 2.5+ Suite',
      'Pre-Collision Braking & Pedestrian Detect',
      'Lane Tracing & Road Sign Assist',
      '10 Airbags & Electronic Stability Control',
      'Blind Spot Monitor & Backup Camera',
    ],
    comfortFeatures: [
      'Panoramic Glass Moonroof',
      'Dual-Zone Climate with Rear Vents',
      '9-Inch Touchscreen with CarPlay/Android Auto',
      'Wireless Smartphone Charging Pad',
      'Smart Key Entry & Push-Button Start',
      'Heated Power Sport Front Seats',
    ],
  },
  veh_highlander_2023: {
    description:
      'Pearl white 2023 Toyota Highlander Limited AWD 7-seater combining family space with modern turbocharged efficiency. Features captain/bench three-row comfort, surround-view camera, hands-free power tailgate, and spotless verified import papers.',
    specs: {
      horsepower: '265 hp @ 6,000 rpm',
      torque: '420 Nm @ 1,700 rpm',
      cylinders: '2.4L Turbo Inline-4',
      fuelEconomy: '9.8 L / 100 km combined',
      fuelTankLiters: 68,
      doors: 5,
      groundClearance: '203 mm',
      cargoCapacity: '453 – 2,387 Liters (seats folded)',
      interiorColor: 'Graphite Black',
      upholstery: 'SofTex / Perforated Leather',
    },
    history: {
      origin: 'North America Clean Title Import',
      customsStatus: 'Duty Fully Paid',
      registrationStatus: 'Tokunbo · First Reg Ready',
      accidentHistory: 'Clean CARFAX — No Accidents',
      serviceHistory: 'Verified Routine Oil & Filter Logs',
      keysIncluded: 2,
      warranty: '12-Month Okobist Powertrain Cover',
    },
    safetyFeatures: [
      '360° Bird’s-Eye Parking Camera',
      'Rear Cross-Traffic Auto Braking',
      'Full-Speed Radar Cruise Control',
      '8 Airbags across 3 Seating Rows',
      'Tire Pressure Monitoring System',
    ],
    comfortFeatures: [
      'Tri-Zone Automatic Climate Control',
      'Hands-Free Power Tailgate',
      'JBL 11-Speaker Premium Audio',
      '12.3-Inch Multimedia Display',
      'Ventilated Front Seats & Sunroof',
      'Rear Door Sunshades',
    ],
  },
  veh_lexus_is350_2023: {
    description:
      'Metallic Cobalt Blue 2023 Lexus IS 350 F Sport engineered for responsive rear-wheel-drive balance and unmistakable street presence. Comes equipped with Mark Levinson audio, adaptive variable suspension, and fresh Lagos port clearance.',
    specs: {
      horsepower: '311 hp @ 6,600 rpm',
      torque: '380 Nm @ 4,800 rpm',
      cylinders: '3.5L Naturally Aspirated V6',
      fuelEconomy: '10.2 L / 100 km combined',
      fuelTankLiters: 66,
      doors: 4,
      groundClearance: '140 mm',
      cargoCapacity: '306 Liters',
      interiorColor: 'Obsidian Black F Sport',
      upholstery: 'NuLuxe Sport Bolstered Leather',
    },
    history: {
      origin: 'Japan / US Clean Title Import',
      customsStatus: 'Lagos Port Duty Verified',
      registrationStatus: 'Tokunbo · Ready to Register',
      accidentHistory: 'Clean — Zero Structural Issues',
      serviceHistory: 'Complete Lexus Dealer Logs',
      keysIncluded: 2,
      warranty: '12-Month Engine & Gearbox Support',
    },
    safetyFeatures: [
      'Lexus Safety System+ 2.5',
      'Adaptive High-Beam Triple LED Lamps',
      'Lane Departure Alert with Steering Assist',
      '10 Airbags & Traction Control',
      'Front & Rear Parking Sonar',
    ],
    comfortFeatures: [
      'Mark Levinson 17-Speaker Surround Audio',
      'F Sport Sliding Digital Gauge Cluster',
      'Heated & Ventilated Front Seats',
      'Dual-Zone Automatic AC',
      'Power Tilt/Slide Moonroof',
      'Paddle Shifters & Drive Mode Select',
    ],
  },
  veh_gle450_2022: {
    description:
      'Obsidian Black 2022 Mercedes-Benz GLE 450 AMG Line 4MATIC combining effortless EQ Boost mild-hybrid torque, airy dual-row SUV comfort, dual 12.3-inch MBUX displays, and AirMatic ride height control ideal for Nigerian expressways and rough corridors.',
    specs: {
      horsepower: '362 hp + 21 hp EQ Boost',
      torque: '500 Nm @ 1,600 rpm',
      cylinders: '3.0L Inline-6 Mild Hybrid',
      fuelEconomy: '10.7 L / 100 km combined',
      fuelTankLiters: 85,
      doors: 5,
      groundClearance: '200 – 255 mm (AirMatic)',
      cargoCapacity: '630 – 2,055 Liters',
      interiorColor: 'AMG Black Leather',
      upholstery: 'MB-Tex / Genuine Leather',
    },
    history: {
      origin: 'Clean US Title Import',
      customsStatus: 'Customs Duty Fully Paid',
      registrationStatus: 'Tokunbo · Ready for Plates',
      accidentHistory: 'Clean — Inspected Accident-Free',
      serviceHistory: 'Mercedes Digital Service Sheet',
      keysIncluded: 2,
      warranty: '12-Month Okobist Support',
    },
    safetyFeatures: [
      'Active Brake Assist & Attention Assist',
      'Surround View 360° Camera',
      'Blind Spot & Exit Warning',
      'Electronic 4MATIC Stability Control',
      'ISOFIX Child Seat Anchors',
    ],
    comfortFeatures: [
      'Dual 12.3-Inch MBUX Widescreen Cockpit',
      '64-Color Ambient Cabin Lighting',
      'Panoramic Sliding Glass Sunroof',
      'Burmester Surround Sound',
      'Power Liftgate & Memory Seats',
      'Wireless Charging & CarPlay',
    ],
  },
  veh_hilux_2024: {
    description:
      'Brand new 2024 Toyota Hilux Adventure Double Cab 4WD finished in Forest Emerald Green. Built for Delta State project sites, corporate fleets, agriculture, and heavy-duty highway haulage with rear differential lock and legendary 2.8L turbo-diesel durability.',
    specs: {
      horsepower: '201 hp @ 3,400 rpm',
      torque: '500 Nm @ 1,600 rpm',
      cylinders: '2.8L D-4D Turbo Diesel I4',
      fuelEconomy: '8.0 L / 100 km combined',
      fuelTankLiters: 80,
      doors: 4,
      groundClearance: '286 mm',
      cargoCapacity: '1,000 kg Payload Deck',
      interiorColor: 'Black Utility Leather',
      upholstery: 'Durable Perforated Leather',
    },
    history: {
      origin: 'Factory Brand New Stock',
      customsStatus: 'Duty Cleared · Full Form',
      registrationStatus: 'Brand New · First Reg Ready',
      accidentHistory: 'Factory New · Zero Incidents',
      serviceHistory: 'Pre-Delivery Fleet Inspected',
      keysIncluded: 2,
      warranty: '36-Month Powertrain Support',
    },
    safetyFeatures: [
      'Rear Differential Lock & Downhill Assist',
      '7 Airbags & Reinforced Ladder Chassis',
      'Trailer Sway & Vehicle Stability Control',
      'Reverse Camera & Rear Sensors',
      'All-Terrain Heavy-Duty Braking',
    ],
    comfortFeatures: [
      '8-Inch Touchscreen with CarPlay/Android Auto',
      'Automatic Dual-Zone Climate Control',
      'Side Steps & Factory Bed Liner',
      'Cruise Control & Steering Audio Controls',
      'Rear Cabin Ventilation Ducts',
      'Power Folding Wing Mirrors',
    ],
  },
  veh_camry_se_2021: {
    description:
      'Clean Nigerian-used 2021 Toyota Camry SE Nightshade Edition in Ruby Flare Red. Single careful owner with full maintenance history, cold factory AC, untouched original paint, smooth automatic transmission, and immediate title transfer papers.',
    specs: {
      horsepower: '203 hp @ 6,600 rpm',
      torque: '250 Nm @ 5,000 rpm',
      cylinders: '2.5L Dynamic Force I4',
      fuelEconomy: '7.4 L / 100 km combined',
      fuelTankLiters: 60,
      doors: 4,
      groundClearance: '145 mm',
      cargoCapacity: '428 Liters',
      interiorColor: 'Jet Black Sport Trim',
      upholstery: 'Leatherette & Fabric Sport',
    },
    history: {
      origin: 'Single-Owner Local Vehicle',
      customsStatus: 'Verified Original Customs Papers',
      registrationStatus: 'Delta State Title Ready for Transfer',
      accidentHistory: 'Clean Original Body & Paint',
      serviceHistory: 'Full Agbor Service Book',
      keysIncluded: 2,
      warranty: '6-Month Mayor Motors Engine Cover',
    },
    safetyFeatures: [
      'Toyota Safety Sense P Suite',
      'Backup Camera with Dynamic Grid',
      '10 Airbags & ABS Disc Brakes',
      'Traction & Stability Control',
    ],
    comfortFeatures: [
      'Ice-Cold Dual-Zone Climate AC',
      'Bluetooth & Apple CarPlay Audio',
      'Sport-Tuned Suspension & Paddles',
      'Keyless Entry & Alloy Wheels',
    ],
  },
  veh_hiace_commuter_2023: {
    description:
      'High-roof 15-seat 2023 Toyota HiAce Commuter turbo-diesel bus tailored for intercity passenger transport, corporate staff shuttles, school runs, and church fleets. Fully serviced with dual rear cabin air conditioning vents and complete port clearance documents.',
    specs: {
      horsepower: '174 hp @ 3,400 rpm',
      torque: '420 Nm @ 1,400 rpm',
      cylinders: '2.8L Turbo Diesel I4',
      fuelEconomy: '8.9 L / 100 km combined',
      fuelTankLiters: 70,
      doors: 4,
      groundClearance: '185 mm',
      cargoCapacity: '15 Passengers + Rear Luggage',
      interiorColor: 'Charcoal Fleet Grey',
      upholstery: 'Heavy-Duty Wipe-Clean Fabric',
    },
    history: {
      origin: 'Clean Commercial Import',
      customsStatus: 'Full Port Duty Cleared',
      registrationStatus: 'Tokunbo · Commercial/Private Reg Ready',
      accidentHistory: 'Clean — Straight Chassis Verified',
      serviceHistory: 'Inspected Timing & Injectors',
      keysIncluded: 2,
      warranty: '12-Month Okobist Fleet Support',
    },
    safetyFeatures: [
      'ABS, Brake Assist & Hill-Start Control',
      '3-Point Seatbelts for All 15 Seats',
      'Dual Front Airbags & Side Impact Beams',
      'High-Mount LED Stop Lamp & Rear Camera',
    ],
    comfortFeatures: [
      'Full-Length Dual Roof AC Vents',
      'High-Roof Standing Headroom',
      'Sliding Side Door with Step Well',
      'USB Power Ports Across Cabin',
      'Heavy-Duty Suspension for Intercity Roads',
    ],
  },
};

function defaultEnrichmentForVehicle(v: {
  make: string;
  model: string;
  year: number;
  imageUrl: string;
  color: string;
  seats: number;
  engine: string;
}): VehicleEnrichment {
  return {
    description: `${v.year} ${v.make} ${v.model} finished in ${v.color}. Inspected by Okobist Auto Dealers Nig. Ltd. with verified customs documentation, clean cabin, and live branch stock availability ready for inspection or nationwide delivery.`,
    specs: {
      horsepower: 'Factory Rated Output',
      torque: 'Factory Rated Torque',
      cylinders: v.engine,
      fuelEconomy: '9.5 L / 100 km combined',
      fuelTankLiters: 65,
      doors: 4,
      groundClearance: '165 mm',
      cargoCapacity: '450 Liters',
      interiorColor: 'Black',
      upholstery: 'Premium Leather',
    },
    history: {
      origin: 'Verified Clean Import',
      customsStatus: 'Duty Paid & Verified',
      registrationStatus: 'Ready for Registration',
      accidentHistory: 'Clean — Inspected',
      serviceHistory: 'Okobist 150-Point Check Completed',
      keysIncluded: 2,
      warranty: '6-Month Mayor Motors Support',
    },
    safetyFeatures: [
      'Multi-Airbag Cabin Protection',
      'ABS & Electronic Stability Control',
      'Reverse Parking Camera',
      'Tire Pressure Monitoring',
    ],
    comfortFeatures: [
      'Automatic Climate Control',
      'Bluetooth & Smartphone Integration',
      'Keyless Entry System',
      `${v.seats}-Seat Spacious Cabin`,
    ],
    gallery: buildDefaultGallery(v.imageUrl),
  };
}

function enrichVehicle(v: Partial<Vehicle> & { id: string; make: string; model: string; year: number; imageUrl: string; color: string; seats: number; engine: string }): Vehicle {
  const fallback = defaultEnrichmentForVehicle(v);
  const preset = ENRICHMENT_BY_ID[v.id];
  const validGallery =
    Array.isArray(v.gallery) && v.gallery.length >= 5
      ? v.gallery
      : preset?.gallery ?? fallback.gallery;

  return {
    ...(v as Vehicle),
    gallery: validGallery,
    description: v.description || preset?.description || fallback.description,
    specs: v.specs || preset?.specs || fallback.specs,
    history: v.history || preset?.history || fallback.history,
    safetyFeatures:
      Array.isArray(v.safetyFeatures) && v.safetyFeatures.length > 0
        ? v.safetyFeatures
        : preset?.safetyFeatures ?? fallback.safetyFeatures,
    comfortFeatures:
      Array.isArray(v.comfortFeatures) && v.comfortFeatures.length > 0
        ? v.comfortFeatures
        : preset?.comfortFeatures ?? fallback.comfortFeatures,
  };
}

function seedVehicles(): Vehicle[] {
  const ts = nowIso();
  const base: Omit<
    Vehicle,
    'gallery' | 'description' | 'specs' | 'history' | 'safetyFeatures' | 'comfortFeatures'
  >[] = [
    {
      id: 'veh_s500_2023',
      stockCode: 'MM-AGB-001',
      vin: 'W1K6G7GB5PA184920',
      make: 'Mercedes-Benz',
      model: 'S-Class',
      trim: 'S 500 4MATIC Executive',
      year: 2023,
      category: 'Luxury',
      condition: 'Foreign Used',
      status: 'Available',
      priceNgn: 148000000,
      priceUsd: Math.round(148000000 / NGN_TO_USD_RATE),
      color: 'Obsidian Black',
      colorHex: '#111318',
      mileageKm: 18400,
      transmission: 'Automatic',
      fuelType: 'Petrol',
      engine: '3.0L Inline-6 Turbo Mild Hybrid',
      drivetrain: 'AWD',
      seats: 5,
      imageUrl: BRAND_ASSETS.heroShowroom,
      featured: true,
      onlineListed: true,
      onlineAllocation: 2,
      reservedUnits: 0,
      stockByLocation: { agbor_hq: 1, asaba_hub: 0, lagos_yard: 1 },
      highlights: [
        'Executive Rear Lounge Package',
        'Burmester 4D Surround Audio',
        'Customs Duty Fully Paid',
        'Full 150-Point Okobist Inspection',
      ],
      updatedAt: ts,
    },
    {
      id: 'veh_camry_2024',
      stockCode: 'MM-AGB-002',
      vin: '4T1K61AK6RU209412',
      make: 'Toyota',
      model: 'Camry',
      trim: 'XSE Sport V6',
      year: 2024,
      category: 'Sedan',
      condition: 'Brand New',
      status: 'Available',
      priceNgn: 46500000,
      priceUsd: Math.round(46500000 / NGN_TO_USD_RATE),
      color: 'Supersonic Red',
      colorHex: '#DC2626',
      mileageKm: 120,
      transmission: 'Automatic',
      fuelType: 'Petrol',
      engine: '3.5L V6 DOHC 24-Valve',
      drivetrain: 'FWD',
      seats: 5,
      imageUrl: BRAND_ASSETS.carCamryRed,
      featured: true,
      onlineListed: true,
      onlineAllocation: 4,
      reservedUnits: 0,
      stockByLocation: { agbor_hq: 2, asaba_hub: 1, lagos_yard: 1 },
      highlights: [
        'Panoramic Glass Roof',
        'Red/Black Two-Tone Exterior',
        'Apple CarPlay & Android Auto',
        '3-Year Mayor Motors Powertrain Support',
      ],
      updatedAt: ts,
    },
    {
      id: 'veh_highlander_2023',
      stockCode: 'MM-AGB-003',
      vin: '5TDGZRBH4PS312805',
      make: 'Toyota',
      model: 'Highlander',
      trim: 'Limited AWD 7-Seater',
      year: 2023,
      category: 'SUV',
      condition: 'Foreign Used',
      status: 'Available',
      priceNgn: 68500000,
      priceUsd: Math.round(68500000 / NGN_TO_USD_RATE),
      color: 'Wind Chill Pearl White',
      colorHex: '#F1F5F9',
      mileageKm: 24600,
      transmission: 'Automatic',
      fuelType: 'Petrol',
      engine: '2.4L Turbocharged I4',
      drivetrain: 'AWD',
      seats: 7,
      imageUrl: BRAND_ASSETS.carHighlanderWhite,
      featured: true,
      onlineListed: true,
      onlineAllocation: 3,
      reservedUnits: 0,
      stockByLocation: { agbor_hq: 2, asaba_hub: 1, lagos_yard: 0 },
      highlights: [
        '3-Row Family Leather Cabin',
        'Hands-Free Power Tailgate',
        '360-Degree Surround Camera',
        'Verified Accident-Free CARFAX',
      ],
      updatedAt: ts,
    },
    {
      id: 'veh_lexus_is350_2023',
      stockCode: 'MM-ASB-004',
      vin: 'JTHGZ1B23P5072418',
      make: 'Lexus',
      model: 'IS 350',
      trim: 'F Sport Performance',
      year: 2023,
      category: 'Luxury',
      condition: 'Foreign Used',
      status: 'Available',
      priceNgn: 54000000,
      priceUsd: Math.round(54000000 / NGN_TO_USD_RATE),
      color: 'Ultrasonic Cobalt Blue',
      colorHex: '#2563EB',
      mileageKm: 19200,
      transmission: 'Automatic',
      fuelType: 'Petrol',
      engine: '3.5L Naturally Aspirated V6',
      drivetrain: 'RWD',
      seats: 5,
      imageUrl: BRAND_ASSETS.carLexusBlue,
      featured: true,
      onlineListed: true,
      onlineAllocation: 2,
      reservedUnits: 0,
      stockByLocation: { agbor_hq: 1, asaba_hub: 1, lagos_yard: 0 },
      highlights: [
        'F Sport Tuned Adaptive Suspension',
        'Mark Levinson Premium Audio',
        'Ventilated Leather Sport Seats',
        'Fresh Lagos Port Clearance',
      ],
      updatedAt: ts,
    },
    {
      id: 'veh_gle450_2022',
      stockCode: 'MM-LGS-005',
      vin: '4JGFB5KB6NA648103',
      make: 'Mercedes-Benz',
      model: 'GLE 450',
      trim: 'AMG Line 4MATIC',
      year: 2022,
      category: 'SUV',
      condition: 'Foreign Used',
      status: 'Available',
      priceNgn: 92000000,
      priceUsd: Math.round(92000000 / NGN_TO_USD_RATE),
      color: 'Jet Black Metallic',
      colorHex: '#18181B',
      mileageKm: 31800,
      transmission: 'Automatic',
      fuelType: 'Hybrid',
      engine: '3.0L EQ Boost Inline-6',
      drivetrain: 'AWD',
      seats: 5,
      imageUrl: BRAND_ASSETS.carMercedesBlack,
      featured: false,
      onlineListed: true,
      onlineAllocation: 2,
      reservedUnits: 0,
      stockByLocation: { agbor_hq: 1, asaba_hub: 0, lagos_yard: 1 },
      highlights: [
        'AMG Exterior Styling Pack',
        'Dual 12.3-Inch MBUX Cockpit',
        'AirMatic Adaptive Air Suspension',
        'Ready for Same-Day Inspection',
      ],
      updatedAt: ts,
    },
    {
      id: 'veh_hilux_2024',
      stockCode: 'MM-AGB-006',
      vin: 'MR0KA3CD801592041',
      make: 'Toyota',
      model: 'Hilux',
      trim: 'Adventure Double Cab 4WD',
      year: 2024,
      category: 'Pickup & Truck',
      condition: 'Brand New',
      status: 'Available',
      priceNgn: 64500000,
      priceUsd: Math.round(64500000 / NGN_TO_USD_RATE),
      color: 'Forest Emerald Green',
      colorHex: '#16A34A',
      mileageKm: 85,
      transmission: 'Automatic',
      fuelType: 'Diesel',
      engine: '2.8L D-4D Turbo Diesel',
      drivetrain: '4WD',
      seats: 5,
      imageUrl: BRAND_ASSETS.carHiluxGreen,
      featured: true,
      onlineListed: true,
      onlineAllocation: 3,
      reservedUnits: 0,
      stockByLocation: { agbor_hq: 1, asaba_hub: 1, lagos_yard: 2 },
      highlights: [
        'Heavy-Duty Off-Road Diff Lock',
        'Built for Fleet & Site Operations',
        'Factory Tow Hitch & Bed Liner',
        'Eligible for Corporate Fleet Orders',
      ],
      updatedAt: ts,
    },
    {
      id: 'veh_camry_se_2021',
      stockCode: 'MM-ASB-007',
      vin: '4T1G11AK4MU541928',
      make: 'Toyota',
      model: 'Camry',
      trim: 'SE Nightshade Edition',
      year: 2021,
      category: 'Sedan',
      condition: 'Nigerian Used',
      status: 'Available',
      priceNgn: 24800000,
      priceUsd: Math.round(24800000 / NGN_TO_USD_RATE),
      color: 'Ruby Flare Red',
      colorHex: '#B91C1C',
      mileageKm: 58400,
      transmission: 'Automatic',
      fuelType: 'Petrol',
      engine: '2.5L Dynamic Force I4',
      drivetrain: 'FWD',
      seats: 5,
      imageUrl: BRAND_ASSETS.carCamryRed,
      featured: false,
      onlineListed: true,
      onlineAllocation: 2,
      reservedUnits: 0,
      stockByLocation: { agbor_hq: 1, asaba_hub: 1, lagos_yard: 0 },
      highlights: [
        'Single Owner · Full Service Book',
        'Original Paint & Cold AC',
        'Immediate Title Transfer Ready',
        'Verified Delta State Papers',
      ],
      updatedAt: ts,
    },
    {
      id: 'veh_hiace_commuter_2023',
      stockCode: 'MM-LGS-008',
      vin: 'JTFRX22P900091843',
      make: 'Toyota',
      model: 'HiAce',
      trim: 'High-Roof Executive Bus (15-Seat)',
      year: 2023,
      category: 'Bus & Van',
      condition: 'Foreign Used',
      status: 'Available',
      priceNgn: 57500000,
      priceUsd: Math.round(57500000 / NGN_TO_USD_RATE),
      color: 'Pure Fleet White',
      colorHex: '#E2E8F0',
      mileageKm: 34200,
      transmission: 'Manual',
      fuelType: 'Diesel',
      engine: '2.8L Turbo Diesel Commercial',
      drivetrain: 'RWD',
      seats: 15,
      imageUrl: BRAND_ASSETS.carHighlanderWhite,
      featured: false,
      onlineListed: true,
      onlineAllocation: 2,
      reservedUnits: 0,
      stockByLocation: { agbor_hq: 0, asaba_hub: 1, lagos_yard: 1 },
      highlights: [
        'Ideal for Intercity & School Fleet',
        'Rear Cabin Dual AC Vents',
        'Duty Paid · Complete Papers',
        'Corporate Bulk Pricing Available',
      ],
      updatedAt: ts,
    },
  ];

  return base.map((item) => enrichVehicle(item));
}

function createInitialDb(): PersistedDatabase {
  const ts = nowIso();
  return {
    version: 1,
    lastSyncedAt: ts,
    vehicles: createSeedVehicles(),
    orders: [],
    financingRequests: [],
    inspections: [],
    syncLog: [
      {
        id: makeId('log'),
        timestamp: ts,
        type: 'vehicle_added',
        summary: 'Initialized multi-location inventory sync across Agbor HQ, Asaba Hub, and Lagos Yard (30 models, 6 photos each).',
        actor: 'System Sync',
        location: 'All Branches',
      },
    ],
  };
}

class MayorMotorsStore {
  private db: PersistedDatabase;
  private listeners: Set<(snapshot: StoreSnapshot) => void> = new Set();

  constructor() {
    this.db = this.loadFromDisk();
  }

  private loadFromDisk(): PersistedDatabase {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
        if (Array.isArray(parsed.vehicles) && parsed.vehicles.length > 0) {
          const upgraded = parsed.vehicles.map((v) => enrichVehicle(v));
          const existingIds = new Set(upgraded.map((v) => v.id));
          const seeds = createSeedVehicles();
          for (const seed of seeds) {
            if (!existingIds.has(seed.id)) {
              upgraded.push(seed);
            }
          }
          const db: PersistedDatabase = {
            version: typeof parsed.version === 'number' ? parsed.version : 1,
            lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : nowIso(),
            vehicles: upgraded,
            orders: Array.isArray(parsed.orders) ? parsed.orders : [],
            financingRequests: Array.isArray(parsed.financingRequests) ? parsed.financingRequests : [],
            inspections: Array.isArray(parsed.inspections) ? parsed.inspections : [],
            syncLog: Array.isArray(parsed.syncLog) ? parsed.syncLog : [],
          };
          this.saveToDisk(db);
          return db;
        }
      }
    } catch (err) {
      console.error('Failed to read store file, initializing fresh inventory:', err);
    }
    const fresh = createInitialDb();
    this.saveToDisk(fresh);
    return fresh;
  }

  private saveToDisk(data: PersistedDatabase): void {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmp, DATA_FILE);
    } catch (err) {
      console.error('Failed to persist store file:', err);
    }
  }

  private commit(logEntry?: Omit<SyncEventLog, 'id' | 'timestamp'>): StoreSnapshot {
    const ts = nowIso();
    this.db.version += 1;
    this.db.lastSyncedAt = ts;
    if (logEntry) {
      this.db.syncLog.unshift({
        id: makeId('log'),
        timestamp: ts,
        ...logEntry,
      });
      if (this.db.syncLog.length > 60) {
        this.db.syncLog = this.db.syncLog.slice(0, 60);
      }
    }
    this.saveToDisk(this.db);
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        // Ignore broken client stream; SSE close handler cleans it up.
      }
    }
    return snap;
  }

  subscribe(listener: (snapshot: StoreSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): StoreSnapshot {
    const paystackConfigured = Boolean(process.env.PAYSTACK_SECRET_KEY);
    const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY);
    const oauthConfigured = Boolean(
      process.env.OAUTH_CLIENT_ID && process.env.OAUTH_CLIENT_SECRET,
    );

    return {
      version: this.db.version,
      lastSyncedAt: this.db.lastSyncedAt,
      persistenceMode: 'local_sse',
      paymentGatewayMode: {
        paystackConfigured,
        stripeConfigured,
        label:
          paystackConfigured || stripeConfigured
            ? `Live Gateway (${[paystackConfigured ? 'Paystack' : '', stripeConfigured ? 'Stripe' : ''].filter(Boolean).join(' + ')})`
            : 'Verified Sandbox Checkout (Live Keys Ready)',
      },
      authMode: {
        openPreview: !oauthConfigured,
        oauthConfigured,
        providerLabel: oauthConfigured
          ? 'OAuth 2.0 Configured'
          : 'Open Preview Mode · OAuth 2.0 Ready',
      },
      locations: DEALERSHIP_LOCATIONS,
      vehicles: this.db.vehicles,
      orders: this.db.orders,
      financingRequests: this.db.financingRequests,
      inspections: this.db.inspections,
      syncLog: this.db.syncLog,
    };
  }

  findVehicle(id: string): Vehicle | undefined {
    return this.db.vehicles.find((v) => v.id === id);
  }

  addVehicle(
    vehicle: Omit<
      Vehicle,
      'id' | 'stockCode' | 'priceUsd' | 'reservedUnits' | 'updatedAt'
    >,
  ): Vehicle {
    const ts = nowIso();
    const index = String(this.db.vehicles.length + 1).padStart(3, '0');
    const created: Vehicle = {
      ...vehicle,
      id: makeId('veh'),
      stockCode: `MM-NEW-${index}`,
      priceUsd: Math.round(vehicle.priceNgn / NGN_TO_USD_RATE),
      reservedUnits: 0,
      updatedAt: ts,
    };
    this.db.vehicles.unshift(created);
    this.commit({
      type: 'vehicle_added',
      summary: `Added ${created.year} ${created.make} ${created.model} (${created.gallery.length} photos) to live inventory.`,
      actor: 'Inventory Desk',
      location: 'Multi-Location',
    });
    return created;
  }

  updateVehicle(
    id: string,
    patch: Partial<
      Pick<
        Vehicle,
        | 'priceNgn'
        | 'status'
        | 'onlineListed'
        | 'onlineAllocation'
        | 'featured'
        | 'description'
        | 'mileageKm'
        | 'color'
        | 'imageUrl'
        | 'gallery'
        | 'specs'
        | 'history'
        | 'safetyFeatures'
        | 'comfortFeatures'
        | 'highlights'
      >
    >,
  ): Vehicle | null {
    const vehicle = this.findVehicle(id);
    if (!vehicle) return null;
    const changes: string[] = [];

    if (typeof patch.priceNgn === 'number' && patch.priceNgn > 0) {
      vehicle.priceNgn = Math.round(patch.priceNgn);
      vehicle.priceUsd = Math.round(vehicle.priceNgn / NGN_TO_USD_RATE);
      changes.push(`price updated to ₦${vehicle.priceNgn.toLocaleString('en-NG')}`);
    }
    if (patch.status) {
      vehicle.status = patch.status;
      changes.push(`status set to ${patch.status}`);
    }
    if (typeof patch.onlineListed === 'boolean') {
      vehicle.onlineListed = patch.onlineListed;
      changes.push(patch.onlineListed ? 'listed online' : 'paused online');
    }
    if (typeof patch.onlineAllocation === 'number' && patch.onlineAllocation >= 0) {
      const totalPhysical =
        vehicle.stockByLocation.agbor_hq +
        vehicle.stockByLocation.asaba_hub +
        vehicle.stockByLocation.lagos_yard;
      vehicle.onlineAllocation = Math.min(Math.round(patch.onlineAllocation), totalPhysical);
      changes.push(`online allocation set to ${vehicle.onlineAllocation}`);
    }
    if (typeof patch.featured === 'boolean') {
      vehicle.featured = patch.featured;
    }
    if (typeof patch.description === 'string') {
      vehicle.description = patch.description;
      changes.push('description updated');
    }
    if (typeof patch.mileageKm === 'number' && patch.mileageKm >= 0) {
      vehicle.mileageKm = Math.round(patch.mileageKm);
      changes.push('mileage updated');
    }
    if (typeof patch.color === 'string' && patch.color.trim()) {
      vehicle.color = patch.color.trim();
    }
    if (Array.isArray(patch.gallery) && patch.gallery.length > 0) {
      vehicle.gallery = patch.gallery;
      vehicle.imageUrl = patch.imageUrl || patch.gallery[0].url;
      changes.push(`gallery updated (${patch.gallery.length} photos)`);
    } else if (patch.imageUrl) {
      vehicle.imageUrl = patch.imageUrl;
    }
    if (patch.specs) {
      vehicle.specs = { ...vehicle.specs, ...patch.specs };
      changes.push('specs updated');
    }
    if (patch.history) {
      vehicle.history = { ...vehicle.history, ...patch.history };
      changes.push('history updated');
    }
    if (Array.isArray(patch.safetyFeatures)) {
      vehicle.safetyFeatures = patch.safetyFeatures;
    }
    if (Array.isArray(patch.comfortFeatures)) {
      vehicle.comfortFeatures = patch.comfortFeatures;
    }
    if (Array.isArray(patch.highlights)) {
      vehicle.highlights = patch.highlights;
    }

    vehicle.updatedAt = nowIso();
    this.commit({
      type: changes.some((c) => c.includes('online')) ? 'online_allocation' : 'vehicle_updated',
      summary: `${vehicle.year} ${vehicle.make} ${vehicle.model}: ${changes.join(', ') || 'updated'}.`,
      actor: 'Inventory Desk',
      location: 'Online + Branches',
    });
    return vehicle;
  }

  adjustStock(vehicleId: string, locationId: LocationId, delta: number): Vehicle | null {
    const vehicle = this.findVehicle(vehicleId);
    if (!vehicle) return null;
    const current = vehicle.stockByLocation[locationId];
    const next = Math.max(0, Math.min(99, current + delta));
    if (next === current) return vehicle;

    vehicle.stockByLocation[locationId] = next;
    const totalPhysical =
      vehicle.stockByLocation.agbor_hq +
      vehicle.stockByLocation.asaba_hub +
      vehicle.stockByLocation.lagos_yard;

    if (delta > 0 && vehicle.onlineListed) {
      vehicle.onlineAllocation = Math.min(totalPhysical, vehicle.onlineAllocation + delta);
    } else if (vehicle.onlineAllocation > totalPhysical) {
      vehicle.onlineAllocation = totalPhysical;
    }

    if (totalPhysical === 0) {
      vehicle.status = 'Sold';
    } else if (vehicle.status === 'Sold' && totalPhysical > 0) {
      vehicle.status = 'Available';
    }

    vehicle.updatedAt = nowIso();
    const locName = DEALERSHIP_LOCATIONS.find((l) => l.id === locationId)?.shortName ?? locationId;
    this.commit({
      type: 'stock_adjusted',
      summary: `${vehicle.make} ${vehicle.model} stock at ${locName} adjusted ${delta > 0 ? `+${delta}` : delta} (now ${next}).`,
      actor: 'Floor Manager',
      location: locName,
    });
    return vehicle;
  }

  transferStock(
    vehicleId: string,
    fromLocationId: LocationId,
    toLocationId: LocationId,
    quantity: number,
  ): { ok: true; vehicle: Vehicle } | { ok: false; error: string } {
    if (fromLocationId === toLocationId) {
      return { ok: false, error: 'Source and destination branches must be different.' };
    }
    const vehicle = this.findVehicle(vehicleId);
    if (!vehicle) return { ok: false, error: 'Vehicle not found.' };
    if (quantity <= 0) return { ok: false, error: 'Transfer quantity must be at least 1.' };
    if (vehicle.stockByLocation[fromLocationId] < quantity) {
      return { ok: false, error: 'Insufficient stock at source dealership branch.' };
    }

    vehicle.stockByLocation[fromLocationId] -= quantity;
    vehicle.stockByLocation[toLocationId] += quantity;
    vehicle.updatedAt = nowIso();

    const fromName = DEALERSHIP_LOCATIONS.find((l) => l.id === fromLocationId)?.shortName ?? fromLocationId;
    const toName = DEALERSHIP_LOCATIONS.find((l) => l.id === toLocationId)?.shortName ?? toLocationId;

    this.commit({
      type: 'stock_transferred',
      summary: `Transferred ${quantity}× ${vehicle.make} ${vehicle.model} from ${fromName} to ${toName}.`,
      actor: 'Logistics Sync',
      location: `${fromName} → ${toName}`,
    });
    return { ok: true, vehicle };
  }

  createOrder(order: Omit<OrderRecord, 'id' | 'reference' | 'createdAt' | 'updatedAt'>):
    | { ok: true; order: OrderRecord }
    | { ok: false; error: string } {
    for (const item of order.items) {
      const v = this.findVehicle(item.vehicleId);
      if (!v) return { ok: false, error: `Vehicle ${item.vehicleTitle} is no longer available.` };
      if (v.stockByLocation[item.sourceLocationId] < item.quantity) {
        const loc = DEALERSHIP_LOCATIONS.find((l) => l.id === item.sourceLocationId)?.shortName ?? item.sourceLocationId;
        return {
          ok: false,
          error: `Insufficient stock for ${v.year} ${v.make} ${v.model} at ${loc}. Inventory just updated.`,
        };
      }
    }

    const ts = nowIso();
    const orderNum = 1041 + this.db.orders.length;
    const created: OrderRecord = {
      ...order,
      id: makeId('ord'),
      reference: `MM-2026-${orderNum}`,
      createdAt: ts,
      updatedAt: ts,
    };

    for (const item of order.items) {
      const v = this.findVehicle(item.vehicleId)!;
      v.stockByLocation[item.sourceLocationId] = Math.max(
        0,
        v.stockByLocation[item.sourceLocationId] - item.quantity,
      );
      const totalPhysical =
        v.stockByLocation.agbor_hq +
        v.stockByLocation.asaba_hub +
        v.stockByLocation.lagos_yard;
      v.onlineAllocation = Math.min(totalPhysical, Math.max(0, v.onlineAllocation - item.quantity));
      if (item.purchaseType === 'deposit_hold') {
        v.reservedUnits += item.quantity;
      }
      if (totalPhysical === 0) {
        v.status = item.purchaseType === 'deposit_hold' ? 'Reserved' : 'Sold';
      }
      v.updatedAt = ts;
    }

    this.db.orders.unshift(created);
    this.commit({
      type: 'order_created',
      summary: `Order ${created.reference} placed by ${created.customerName} (${created.items.length} vehicle${created.items.length === 1 ? '' : 's'}) — stock deducted live.`,
      actor: 'Online Storefront',
      location: created.fulfillment === 'pickup_agbor' ? 'Agbor HQ' : created.fulfillment === 'pickup_asaba' ? 'Asaba Hub' : 'Nationwide',
    });
    return { ok: true, order: created };
  }

  updateOrderStatus(orderId: string, status: OrderRecord['status']): OrderRecord | null {
    const order = this.db.orders.find((o) => o.id === orderId);
    if (!order) return null;
    if (order.status === 'Cancelled') return order;

    order.status = status;
    order.updatedAt = nowIso();

    if (status === 'Cancelled') {
      for (const item of order.items) {
        const v = this.findVehicle(item.vehicleId);
        if (v) {
          v.stockByLocation[item.sourceLocationId] += item.quantity;
          v.onlineAllocation += item.quantity;
          if (item.purchaseType === 'deposit_hold') {
            v.reservedUnits = Math.max(0, v.reservedUnits - item.quantity);
          }
          v.status = 'Available';
          v.updatedAt = nowIso();
        }
      }
    }

    this.commit({
      type: 'order_status',
      summary:
        status === 'Cancelled'
          ? `Order ${order.reference} cancelled — units automatically restocked online and in branch.`
          : `Order ${order.reference} status updated to ${status}.`,
      actor: 'Sales Operations',
    });
    return order;
  }

  addFinancingRequest(req: Omit<FinancingRequest, 'id' | 'reference' | 'status' | 'createdAt'>): FinancingRequest {
    const created: FinancingRequest = {
      ...req,
      id: makeId('fin'),
      reference: `MM-FIN-${201 + this.db.financingRequests.length}`,
      status: 'Submitted',
      createdAt: nowIso(),
    };
    this.db.financingRequests.unshift(created);
    this.commit({
      type: 'financing_submitted',
      summary: `Financing request ${created.reference} submitted by ${created.applicantName} for ${created.vehicleTitle}.`,
      actor: 'Finance Desk',
    });
    return created;
  }

  updateFinancingStatus(id: string, status: FinancingRequest['status']): FinancingRequest | null {
    const req = this.db.financingRequests.find((f) => f.id === id);
    if (!req) return null;
    req.status = status;
    this.commit({
      type: 'financing_submitted',
      summary: `Financing request ${req.reference} marked as ${status}.`,
      actor: 'Finance Desk',
    });
    return req;
  }

  addInspection(booking: Omit<InspectionBooking, 'id' | 'reference' | 'status' | 'createdAt'>): InspectionBooking {
    const created: InspectionBooking = {
      ...booking,
      id: makeId('ins'),
      reference: `MM-INS-${301 + this.db.inspections.length}`,
      status: 'Scheduled',
      createdAt: nowIso(),
    };
    this.db.inspections.unshift(created);
    const locName = DEALERSHIP_LOCATIONS.find((l) => l.id === booking.locationId)?.shortName ?? booking.locationId;
    this.commit({
      type: 'inspection_booked',
      summary: `Inspection ${created.reference} booked by ${created.customerName} at ${locName}.`,
      actor: 'Showroom Booking',
      location: locName,
    });
    return created;
  }
}

export const store = new MayorMotorsStore();
