import type { CurrencyCode, DealershipLocation, FulfillmentOption, LocationId, Vehicle } from '../types/domain.ts';

export const COMPANY_INFO = {
  name: 'Mayor Motors',
  parentCompany: 'Okobist Auto Dealers Nig. Ltd.',
  tagline: 'Your Drive, Our Pride',
  subtitle: 'Importer & Dealer of Modern Cars, Buses, and Trucks',
  address: '165 Old Lagos/Asaba Rd., Boji-Boji Owa, Agbor, Delta State',
  shortAddress: '165 Old Lagos/Asaba Rd., Agbor',
  primaryPhone: '09027418775',
  primaryPhoneIntl: '+234 902 741 8775',
  secondaryPhones: ['+234 803 889 1109', '+234 805 488 3757'],
  email: 'okobist@yahoo.com',
  socialHandle: '@engrmayor01',
  hours: 'Mon – Sat · 8:00 AM – 6:30 PM',
  bankDetails: {
    bankName: 'Zenith Bank Plc',
    accountName: 'Okobist Auto Dealers Nig. Ltd. (Mayor Motors)',
    accountNumber: '1220489135',
  },
} as const;

export const BRAND_ASSETS = {
  logoBlueGreen: '/assets/aistudio/WhatsApp_Image_2026-12-28_at_10.16.59_AM__1__57f2cfd7.jpeg',
  logoRed: '/assets/aistudio/WhatsApp_Image_2026-12-28_at_10.16.59_AM_ee90d621.jpeg',
  posterVertical: '/assets/aistudio/WhatsApp_Image_2026-12-28_at_10.16.58_AM__1__1aa58c11.jpeg',
  bannerHorizontal: '/assets/aistudio/WhatsApp_Image_2026-12-28_at_10.16.58_AM__2__1f1c8495.jpeg',
  heroShowroom: '/src/assets/images/hero_mayor_showroom_1798531801834.jpg',
  carCamryRed: '/src/assets/images/car_camry_red_1798531803442.jpg',
  carHighlanderWhite: '/src/assets/images/car_highlander_white_1798531803780.jpg',
  carLexusBlue: '/src/assets/images/car_lexus_blue_1798531804170.jpg',
  carMercedesBlack: '/src/assets/images/car_mercedes_black_1798531804254.jpg',
  carHiluxGreen: '/src/assets/images/car_hilux_green_1798531805452.jpg',
  detailCockpit: '/src/assets/images/car_interior_cockpit_1798545667697.jpg',
  detailRearCabin: '/src/assets/images/car_interior_rear_cabin_1798545668485.jpg',
  detailRearExterior: '/src/assets/images/car_rear_three_quarter_1798545668422.jpg',
  detailEngineBay: '/src/assets/images/car_engine_bay_detail_1798545669523.jpg',
  detailWheelBrake: '/src/assets/images/car_wheel_brake_detail_1798545670090.jpg',
} as const;

export const MIN_VEHICLE_PHOTOS = 5;
export const MAX_VEHICLE_PHOTOS = 12;

export function buildDefaultGallery(primaryUrl: string): { url: string; label: string }[] {
  return [
    { url: primaryUrl, label: 'Exterior Front 3/4 View' },
    { url: BRAND_ASSETS.detailRearExterior, label: 'Rear Quarter & LED Taillights' },
    { url: BRAND_ASSETS.detailCockpit, label: 'Driver Cockpit & Digital Cluster' },
    { url: BRAND_ASSETS.detailRearCabin, label: 'Rear Passenger Cabin & Roof' },
    { url: BRAND_ASSETS.detailEngineBay, label: 'Inspected Engine Bay' },
    { url: BRAND_ASSETS.detailWheelBrake, label: 'Alloy Wheel & Braking Assembly' },
  ];
}

export const STUDIO_IMAGE_OPTIONS = [
  { label: 'Mercedes-Benz Showroom (Black)', url: BRAND_ASSETS.heroShowroom },
  { label: 'Toyota Camry XSE (Red)', url: BRAND_ASSETS.carCamryRed },
  { label: 'Toyota Highlander SUV (White)', url: BRAND_ASSETS.carHighlanderWhite },
  { label: 'Lexus IS 350 Sport (Blue)', url: BRAND_ASSETS.carLexusBlue },
  { label: 'Mercedes-Benz GLE SUV (Black)', url: BRAND_ASSETS.carMercedesBlack },
  { label: 'Toyota Hilux Pickup (Green)', url: BRAND_ASSETS.carHiluxGreen },
  { label: 'Luxury Cockpit Interior', url: BRAND_ASSETS.detailCockpit },
  { label: 'Rear Passenger Cabin', url: BRAND_ASSETS.detailRearCabin },
  { label: 'Rear Exterior Quarter', url: BRAND_ASSETS.detailRearExterior },
  { label: 'Inspected Engine Bay', url: BRAND_ASSETS.detailEngineBay },
  { label: 'Alloy Wheel & Brake Detail', url: BRAND_ASSETS.detailWheelBrake },
] as const;

export const DEALERSHIP_LOCATIONS: DealershipLocation[] = [
  {
    id: 'agbor_hq',
    name: 'Agbor Head Office Showroom',
    shortName: 'Agbor HQ',
    address: '165 Old Lagos/Asaba Rd., Boji-Boji Owa, Agbor, Delta State',
    city: 'Agbor',
    phone: '+234 902 741 8775',
    hours: 'Mon – Sat · 8:00 AM – 6:30 PM',
  },
  {
    id: 'asaba_hub',
    name: 'Asaba Express Delivery Hub',
    shortName: 'Asaba Hub',
    address: 'Nnebisi Road Commercial Corridor, Asaba, Delta State',
    city: 'Asaba',
    phone: '+234 803 889 1109',
    hours: 'Mon – Sat · 8:30 AM – 6:00 PM',
  },
  {
    id: 'lagos_yard',
    name: 'Lagos Port & Import Yard',
    shortName: 'Lagos Yard',
    address: 'Apapa / Berger Auto Clearing Terminal, Lagos',
    city: 'Lagos',
    phone: '+234 805 488 3757',
    hours: 'Mon – Fri · 8:00 AM – 5:30 PM',
  },
];

export const NGN_TO_USD_RATE = 1550;
export const DEPOSIT_RATE = 0.1;
export const DOCUMENTATION_FEE_NGN = 250000;
export const NATIONWIDE_DELIVERY_FEE_NGN = 450000;

export function getFulfillmentFee(option: FulfillmentOption): number {
  return option === 'delivery_nationwide' ? NATIONWIDE_DELIVERY_FEE_NGN : 0;
}

export function getTotalPhysicalStock(vehicle: Vehicle): number {
  return (
    vehicle.stockByLocation.agbor_hq +
    vehicle.stockByLocation.asaba_hub +
    vehicle.stockByLocation.lagos_yard
  );
}

export function getOnlineAvailableUnits(vehicle: Vehicle): number {
  if (!vehicle.onlineListed || vehicle.status === 'Sold') return 0;
  const physical = getTotalPhysicalStock(vehicle);
  return Math.max(0, Math.min(vehicle.onlineAllocation, physical));
}

export function getLocationName(id: LocationId): string {
  return DEALERSHIP_LOCATIONS.find((l) => l.id === id)?.shortName ?? id;
}

export function formatMoney(amountNgn: number, currency: CurrencyCode = 'NGN'): string {
  if (currency === 'USD') {
    const usd = Math.round(amountNgn / NGN_TO_USD_RATE);
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(usd);
  }
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(Math.round(amountNgn));
}

export function formatCompactNgn(amountNgn: number): string {
  if (amountNgn >= 1_000_000_000) {
    return `₦${(amountNgn / 1_000_000_000).toFixed(2)}B`;
  }
  if (amountNgn >= 1_000_000) {
    return `₦${(amountNgn / 1_000_000).toFixed(1)}M`;
  }
  return `₦${Math.round(amountNgn / 1000)}K`;
}

export interface FinancingCalculation {
  loanAmountNgn: number;
  monthlyPaymentNgn: number;
  totalInterestNgn: number;
  totalLoanRepaymentNgn: number;
  totalCostNgn: number;
  ltvPercent: number;
  schedule: {
    month: number;
    payment: number;
    principal: number;
    interest: number;
    balance: number;
  }[];
}

export function calculateFinancing(params: {
  vehiclePriceNgn: number;
  downPaymentNgn: number;
  tradeInNgn: number;
  extraFeesNgn?: number;
  termMonths: number;
  aprPercent: number;
}): FinancingCalculation {
  const safePrice = Math.max(0, Number.isFinite(params.vehiclePriceNgn) ? params.vehiclePriceNgn : 0);
  const safeDown = Math.max(0, Number.isFinite(params.downPaymentNgn) ? params.downPaymentNgn : 0);
  const safeTrade = Math.max(0, Number.isFinite(params.tradeInNgn) ? params.tradeInNgn : 0);
  const safeFees = Math.max(0, Number.isFinite(params.extraFeesNgn ?? 0) ? (params.extraFeesNgn ?? 0) : 0);
  const term = Math.max(6, Math.min(84, Math.round(params.termMonths || 36)));
  const apr = Math.max(0, Math.min(45, Number.isFinite(params.aprPercent) ? params.aprPercent : 18));

  const loanAmountNgn = Math.max(0, safePrice + safeFees - safeDown - safeTrade);
  const monthlyRate = apr / 100 / 12;

  let monthlyPaymentNgn = 0;
  if (loanAmountNgn > 0) {
    if (monthlyRate === 0) {
      monthlyPaymentNgn = loanAmountNgn / term;
    } else {
      const factor = Math.pow(1 + monthlyRate, term);
      monthlyPaymentNgn = (loanAmountNgn * monthlyRate * factor) / (factor - 1);
    }
  }

  const schedule: FinancingCalculation['schedule'] = [];
  let balance = loanAmountNgn;
  let totalInterestNgn = 0;

  for (let m = 1; m <= term; m++) {
    const interest = balance * monthlyRate;
    const principal = m === term ? balance : Math.min(balance, monthlyPaymentNgn - interest);
    balance = Math.max(0, balance - principal);
    totalInterestNgn += interest;
    schedule.push({
      month: m,
      payment: Math.round(principal + interest),
      principal: Math.round(principal),
      interest: Math.round(interest),
      balance: Math.round(balance),
    });
  }

  const totalLoanRepaymentNgn = Math.round(loanAmountNgn + totalInterestNgn);
  const totalCostNgn = Math.round(safeDown + safeTrade + totalLoanRepaymentNgn);
  const ltvPercent = safePrice > 0 ? Math.min(100, Math.round((loanAmountNgn / safePrice) * 100)) : 0;

  return {
    loanAmountNgn: Math.round(loanAmountNgn),
    monthlyPaymentNgn: Math.round(monthlyPaymentNgn),
    totalInterestNgn: Math.round(totalInterestNgn),
    totalLoanRepaymentNgn,
    totalCostNgn,
    ltvPercent,
    schedule,
  };
}

export function estimateMonthlyPayment(priceNgn: number): number {
  return calculateFinancing({
    vehiclePriceNgn: priceNgn,
    downPaymentNgn: Math.round(priceNgn * 0.25),
    tradeInNgn: 0,
    termMonths: 48,
    aprPercent: 18,
  }).monthlyPaymentNgn;
}
