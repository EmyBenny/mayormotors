import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Mail, MapPin, Phone } from 'lucide-react';
import type {
  CurrencyCode,
  LocationId,
  OrderStatus,
  StoreSnapshot,
  Vehicle,
} from '../types/domain.ts';
import {
  COMPANY_INFO,
  formatMoney,
  getLocationName,
} from '../lib/constants.ts';
import {
  createPreviewInspection,
  isApiUnavailableResponse,
  updatePreviewOrderStatus,
} from '../lib/previewStore.ts';
import { getAuthHeaders } from '../services/authAdapter.ts';

interface OrdersAndVisitProps {
  snapshot: StoreSnapshot;
  currency: CurrencyCode;
  inspectionPreset: { vehicle?: Vehicle; locationId?: LocationId } | null;
  onSyncSnapshot: (next: StoreSnapshot) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function OrdersAndVisit({
  snapshot,
  currency,
  inspectionPreset,
  onSyncSnapshot,
  onNotify,
}: OrdersAndVisitProps) {
  const { orders, inspections, locations, vehicles } = snapshot;

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [vehicleId, setVehicleId] = useState<string>(inspectionPreset?.vehicle?.id ?? '');
  const [locationId, setLocationId] = useState<LocationId>(
    inspectionPreset?.locationId ?? 'agbor_hq',
  );
  const [preferredDate, setPreferredDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [notes, setNotes] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingConfirmed, setBookingConfirmed] = useState<string | null>(null);

  useEffect(() => {
    if (inspectionPreset?.vehicle) {
      setVehicleId(inspectionPreset.vehicle.id);
    }
    if (inspectionPreset?.locationId) {
      setLocationId(inspectionPreset.locationId);
    }
  }, [inspectionPreset]);

  async function updateOrderStatus(orderId: string, status: OrderStatus) {
    const localUpdate = () => {
      const next = updatePreviewOrderStatus(orderId, status);
      if (next) {
        onSyncSnapshot(next);
        onNotify(
          status === 'Cancelled'
            ? 'Order cancelled and stock automatically restored.'
            : `Order updated to ${status}.`,
          'success',
        );
      }
    };
    try {
      const response = await fetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ status }),
      });
      if (isApiUnavailableResponse(response)) {
        localUpdate();
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        onNotify(data.error || 'Could not update order.', 'error');
        return;
      }
      onSyncSnapshot(data.snapshot);
      onNotify(
        status === 'Cancelled'
          ? 'Order cancelled and stock automatically restored.'
          : `Order updated to ${status}.`,
        'success',
      );
    } catch {
      localUpdate();
    }
  }

  async function submitInspection(e: React.FormEvent) {
    e.preventDefault();
    setBookingBusy(true);
    setBookingConfirmed(null);
    const chosenVehicle = vehicles.find((v) => v.id === vehicleId);
    const vehicleTitle = chosenVehicle
      ? `${chosenVehicle.year} ${chosenVehicle.make} ${chosenVehicle.model}`
      : 'General Showroom Visit';
    const localBook = () => {
      const res = createPreviewInspection({
        customerName,
        customerPhone,
        customerEmail,
        vehicleId: chosenVehicle?.id,
        vehicleTitle,
        locationId,
        preferredDate,
        notes,
      });
      onSyncSnapshot(res.snapshot);
      setBookingConfirmed(res.inspection.reference);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerEmail('');
      setNotes('');
      onNotify(`Inspection ${res.inspection.reference} booked.`, 'success');
    };
    try {
      const response = await fetch('/api/inspections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          customerName,
          customerPhone,
          customerEmail,
          vehicleId: chosenVehicle?.id,
          vehicleTitle,
          locationId,
          preferredDate,
          notes,
        }),
      });
      if (isApiUnavailableResponse(response)) {
        localBook();
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        onNotify(data.error || 'Could not schedule inspection.', 'error');
        return;
      }
      onSyncSnapshot(data.snapshot);
      setBookingConfirmed(data.inspection.reference);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerEmail('');
      setNotes('');
      onNotify(`Inspection ${data.inspection.reference} booked.`, 'success');
    } catch {
      localBook();
    } finally {
      setBookingBusy(false);
    }
  }

  return (
    <>
      {/* Orders, Reservations & Inspections Desk */}
      <section id="orders" className="mx-auto max-w-7xl px-6 py-16">
        <div className="mb-8 border-b border-white/10 pb-6">
          <p className="text-xs font-medium text-[#DC2626]">Sales & Reservations</p>
          <h2 className="font-display mt-1 text-4xl font-bold tracking-tight text-white">
            Orders & Inspections Desk
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Track online vehicle purchases, 10% branch deposit holds, and inspection bookings. Cancelling an order restores branch inventory automatically.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <h3 className="text-sm font-semibold text-white">
              Vehicle Orders & Deposit Holds ({orders.length})
            </h3>
            {orders.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0E1014] p-8 text-center text-sm text-zinc-400">
                No orders placed yet. Add any vehicle to your cart to test live checkout and instant stock deduction.
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-xl border border-white/10 bg-[#0E1014] p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs text-zinc-400">
                          {order.reference} · {order.paymentStatus}
                          {order.maskedCardLast4 ? ` · ${order.cardBrand} •••• ${order.maskedCardLast4}` : ''}
                          {order.bankTransferCode ? ` · Ref ${order.bankTransferCode}` : ''}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-white">
                          {order.customerName} · {order.customerPhone}
                        </p>
                      </div>
                      <select
                        aria-label={`Order status for ${order.reference}`}
                        value={order.status}
                        disabled={order.status === 'Cancelled'}
                        onChange={(e) =>
                          updateOrderStatus(order.id, e.target.value as OrderStatus)
                        }
                        className="rounded-md border border-white/15 bg-[#15181E] px-2.5 py-1.5 text-xs text-white focus:border-[#2563EB] focus:outline-none disabled:opacity-60"
                      >
                        <option value="Pending Verification">Pending Verification</option>
                        <option value="Confirmed">Confirmed</option>
                        <option value="Preparing Delivery">Preparing Delivery</option>
                        <option value="Ready for Pickup">Ready for Pickup</option>
                        <option value="Completed">Completed</option>
                        <option value="Cancelled">Cancelled (Restock)</option>
                      </select>
                    </div>
                    <div className="mt-3 space-y-1 border-t border-white/10 pt-3 text-xs text-zinc-300">
                      {order.items.map((item) => (
                        <div key={`${item.vehicleId}-${item.vin}`} className="flex justify-between gap-3">
                          <span className="truncate">
                            {item.vehicleTitle} ({getLocationName(item.sourceLocationId)} · {item.purchaseType === 'deposit_hold' ? '10% Hold' : 'Full'})
                          </span>
                          <span className="shrink-0 font-mono tabular-nums text-white">
                            {formatMoney(item.amountChargedNgn, currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex justify-between border-t border-white/5 pt-2.5 text-xs">
                      <span className="text-zinc-500">
                        {new Date(order.createdAt).toLocaleString()}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-white">
                        Total {formatMoney(order.totalChargedNgn, currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-4 lg:col-span-5">
            <h3 className="text-sm font-semibold text-white">
              Scheduled Inspections ({inspections.length})
            </h3>
            {inspections.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0E1014] p-8 text-center text-xs text-zinc-400">
                No inspections scheduled yet.
              </div>
            ) : (
              <div className="space-y-3">
                {inspections.map((ins) => (
                  <div
                    key={ins.id}
                    className="rounded-xl border border-white/10 bg-[#0E1014] p-4 text-xs"
                  >
                    <p className="font-mono text-zinc-400">
                      {ins.reference} · {getLocationName(ins.locationId)} · {ins.preferredDate}
                    </p>
                    <p className="mt-0.5 font-semibold text-white">
                      {ins.customerName} ({ins.customerPhone})
                    </p>
                    <p className="text-zinc-400">{ins.vehicleTitle}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Visit Agbor Head Office & Official Showroom Flyers */}
      <section id="visit" className="mx-auto max-w-7xl border-t border-white/10 px-6 py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div>
              <p className="text-xs font-medium text-[#22C55E]">Head Office & Showroom</p>
              <h2 className="font-display mt-1 text-4xl font-bold tracking-tight text-white">
                Visit Mayor Motors Agbor
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                A division of {COMPANY_INFO.parentCompany}. Importer and dealer of genuine clean, durable modern cars, buses, and trucks across Delta State and nationwide.
              </p>
            </div>

            <div className="space-y-3.5 border-t border-white/10 pt-5 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
                <div>
                  <p className="font-medium text-white">{COMPANY_INFO.address}</p>
                  <p className="text-xs text-zinc-400">{COMPANY_INFO.hours}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-5 w-5 shrink-0 text-[#22C55E]" />
                <div className="space-y-0.5">
                  <a
                    href={`tel:${COMPANY_INFO.primaryPhone}`}
                    className="font-mono block font-medium text-white hover:text-[#22C55E]"
                  >
                    {COMPANY_INFO.primaryPhone} ({COMPANY_INFO.primaryPhoneIntl})
                  </a>
                  <p className="font-mono text-xs text-zinc-400">
                    {COMPANY_INFO.secondaryPhones.join(' · ')}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#3B82F6]" />
                <div>
                  <a
                    href={`mailto:${COMPANY_INFO.email}`}
                    className="font-medium text-white hover:text-[#3B82F6]"
                  >
                    {COMPANY_INFO.email}
                  </a>
                  <p className="text-xs text-zinc-400">Social: {COMPANY_INFO.socialHandle}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 border-t border-white/10 pt-5 text-xs text-zinc-400">
              {locations.map((loc) => (
                <div key={loc.id} className="flex justify-between border-b border-white/5 pb-1.5">
                  <span className="font-medium text-zinc-200">{loc.shortName}</span>
                  <span>{loc.city}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Book Physical Inspection Form */}
          <form
            onSubmit={submitInspection}
            className="h-fit rounded-xl border border-white/10 bg-[#0E1014] p-6 lg:col-span-6"
          >
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-[#DC2626]" />
              <h3 className="text-xl font-semibold text-white">Book a Showroom Inspection</h3>
            </div>
            <p className="mt-1 text-sm text-zinc-400">
              Schedule a test drive or mechanic inspection at Agbor HQ, Asaba Hub, or Lagos Yard.
            </p>

            {bookingConfirmed && (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-[#16A34A]/40 bg-[#16A34A]/10 px-4 py-3 text-xs text-[#22C55E]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Inspection scheduled — reference {bookingConfirmed}.</span>
              </div>
            )}

            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs text-zinc-300">
                  Full Name
                  <input
                    required
                    type="text"
                    placeholder="Your name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>
                <label className="block text-xs text-zinc-300">
                  Phone Number
                  <input
                    required
                    type="tel"
                    placeholder="09027418775"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                  />
                </label>
              </div>
              <label className="block text-xs text-zinc-300">
                Email Address (optional)
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                />
              </label>
              <label className="block text-xs text-zinc-300">
                Vehicle of Interest
                <select
                  value={vehicleId}
                  onChange={(e) => setVehicleId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2.5 text-sm text-white focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="">General Showroom Tour</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.year} {v.make} {v.model} ({v.stockCode})
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs text-zinc-300">
                  Preferred Branch
                  <select
                    value={locationId}
                    onChange={(e) => setLocationId(e.target.value as LocationId)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2.5 text-sm text-white focus:border-[#2563EB] focus:outline-none"
                  >
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs text-zinc-300">
                  Preferred Date
                  <input
                    required
                    type="date"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2.5 text-sm text-white focus:border-[#2563EB] focus:outline-none"
                  />
                </label>
              </div>
              <label className="block text-xs text-zinc-300">
                Notes (optional)
                <textarea
                  rows={2}
                  placeholder="Trade-in vehicle details or preferred time"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                />
              </label>
              <button
                type="submit"
                disabled={bookingBusy}
                className="w-full rounded-lg bg-[#DC2626] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60"
              >
                {bookingBusy ? 'Booking Inspection...' : 'Confirm Inspection Appointment'}
              </button>
            </div>
          </form>
        </div>
      </section>
    </>
  );
}
