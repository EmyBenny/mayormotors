import { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  Printer,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CartItem,
  CurrencyCode,
  FulfillmentOption,
  OrderRecord,
  PaymentMethod,
  PurchaseType,
  StoreSnapshot,
  Vehicle,
} from '../types/domain.ts';
import {
  COMPANY_INFO,
  DEPOSIT_RATE,
  DOCUMENTATION_FEE_NGN,
  formatMoney,
  getFulfillmentFee,
  getLocationName,
} from '../lib/constants.ts';
import { createPreviewOrder, isApiUnavailableResponse } from '../lib/previewStore.ts';
import { getAuthHeaders } from '../services/authAdapter.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface CartCheckoutDrawerProps {
  open: boolean;
  cart: CartItem[];
  vehicles: Vehicle[];
  currency: CurrencyCode;
  paymentGatewayLabel: string;
  onClose: () => void;
  onRemoveItem: (index: number) => void;
  onTogglePurchaseType: (index: number, next: PurchaseType) => void;
  onOrderCompleted: (order: OrderRecord, snapshot: StoreSnapshot) => void;
}

interface PaymentIntentResponse {
  intentId: string;
  subtotalNgn: number;
  feesNgn: number;
  totalNgn: number;
  bankTransferCode: string;
  paymentMode: string;
}

export function CartCheckoutDrawer({
  open,
  cart,
  vehicles,
  currency,
  paymentGatewayLabel,
  onClose,
  onRemoveItem,
  onTogglePurchaseType,
  onOrderCompleted,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<'cart' | 'checkout' | 'receipt'>('cart');
  const [fulfillment, setFulfillment] = useState<FulfillmentOption>('pickup_agbor');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('card');
  const [intent, setIntent] = useState<PaymentIntentResponse | null>(null);
  const [completedOrder, setCompletedOrder] = useState<OrderRecord | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');

  // Raw card values stay strictly in memory for the single checkout submission and are never persisted.
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enrichedCart = useMemo(() => {
    return cart
      .map((item, idx) => {
        const vehicle = vehicles.find((v) => v.id === item.vehicleId);
        if (!vehicle) return null;
        const unitCharge =
          item.purchaseType === 'deposit_hold'
            ? Math.round(vehicle.priceNgn * DEPOSIT_RATE)
            : vehicle.priceNgn;
        return { ...item, idx, vehicle, unitCharge };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [cart, vehicles]);

  const subtotalNgn = enrichedCart.reduce((acc, row) => acc + row.unitCharge, 0);
  const hasFullPurchase = enrichedCart.some((r) => r.purchaseType === 'full_purchase');
  const feesNgn =
    (hasFullPurchase ? DOCUMENTATION_FEE_NGN : 0) +
    (hasFullPurchase ? getFulfillmentFee(fulfillment) : 0);
  const totalNgn = subtotalNgn + feesNgn;

  if (!open) return null;

  async function proceedToCheckout() {
    setError(null);
    setLoading(true);
    const localIntent = () => {
      setIntent({
        intentId: `preview_intent_${Date.now()}`,
        subtotalNgn,
        feesNgn,
        totalNgn,
        bankTransferCode: `OKB-${Math.floor(100000 + Math.random() * 900000)}`,
        paymentMode: 'Preview Sandbox Checkout',
      });
      setStep('checkout');
    };
    try {
      const response = await fetch('/api/payments/create-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          fulfillment,
          items: cart,
        }),
      });
      if (isApiUnavailableResponse(response)) {
        localIntent();
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Could not initialize secure checkout.');
        return;
      }
      setIntent(data as PaymentIntentResponse);
      setStep('checkout');
    } catch {
      localIntent();
    } finally {
      setLoading(false);
    }
  }

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!intent) return;
    setError(null);
    setLoading(true);

    const localOrder = () => {
      const digits = cardNumber.replace(/\D/g, '');
      const res = createPreviewOrder({
        cart,
        customerName,
        customerEmail,
        customerPhone,
        deliveryAddress,
        fulfillment,
        paymentMethod,
        maskedCardLast4: paymentMethod === 'card' ? digits.slice(-4) : undefined,
        cardBrand: paymentMethod === 'card' ? (digits.startsWith('4') ? 'Visa' : 'Card') : undefined,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCardNumber('');
      setCardExpiry('');
      setCardCvc('');
      setCompletedOrder(res.order);
      setStep('receipt');
      onOrderCompleted(res.order, res.snapshot);
    };

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          intentId: intent.intentId,
          customerName,
          customerEmail,
          customerPhone,
          deliveryAddress,
          paymentMethod,
          cardNumber: paymentMethod === 'card' ? cardNumber : undefined,
          cardExpiry: paymentMethod === 'card' ? cardExpiry : undefined,
          cardCvc: paymentMethod === 'card' ? cardCvc : undefined,
        }),
      });
      if (isApiUnavailableResponse(response)) {
        localOrder();
        return;
      }
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Payment verification failed.');
        return;
      }
      // Immediately wipe raw card inputs from memory
      setCardNumber('');
      setCardExpiry('');
      setCardCvc('');
      setCompletedOrder(data.order as OrderRecord);
      setStep('receipt');
      onOrderCompleted(data.order as OrderRecord, data.snapshot as StoreSnapshot);
    } catch {
      localOrder();
    } finally {
      setLoading(false);
    }
  }

  function resetAndClose() {
    setError(null);
    setStep('cart');
    setCompletedOrder(null);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping cart and secure checkout"
      onClick={resetAndClose}
    >
      <div
        className="flex h-full w-full max-w-lg flex-col border-l border-white/10 bg-[#0E1014] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-[#DC2626]" />
            <h2 className="font-display text-2xl font-bold tracking-tight">
              {step === 'cart'
                ? `Your Cart (${enrichedCart.length})`
                : step === 'checkout'
                  ? 'Secure Checkout'
                  : 'Order Confirmed'}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close cart"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-zinc-300 hover:border-white/30 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 'cart' && (
            <>
              {enrichedCart.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <ShoppingBag className="mb-3 h-10 w-10 text-zinc-700" />
                  <p className="text-base font-medium text-zinc-200">Your cart is empty</p>
                  <p className="mt-1 max-w-xs text-sm text-zinc-500">
                    Select any vehicle from the Mayor Motors showroom for full purchase or a 10% refundable reservation hold.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {enrichedCart.map((row) => (
                    <div
                      key={`${row.vehicleId}-${row.idx}`}
                      className="rounded-lg border border-white/10 bg-[#14171D] p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs text-zinc-400">
                            {row.vehicle.stockCode} · {getLocationName(row.sourceLocationId)}
                          </p>
                          <p className="mt-0.5 truncate text-sm font-semibold text-white">
                            {row.vehicle.year} {row.vehicle.make} {row.vehicle.model}
                          </p>
                          <p className="font-mono mt-1 text-sm font-medium tabular-nums text-white">
                            {formatMoney(row.unitCharge, currency)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(row.idx)}
                          aria-label={`Remove ${row.vehicle.model}`}
                          className="text-zinc-500 transition-colors hover:text-[#EF4444]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-1 rounded-md bg-[#0A0C0F] p-1">
                        <button
                          type="button"
                          onClick={() => onTogglePurchaseType(row.idx, 'full_purchase')}
                          className={`rounded py-1.5 text-xs font-medium transition-colors ${
                            row.purchaseType === 'full_purchase'
                              ? 'bg-white text-black'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          Full Purchase
                        </button>
                        <button
                          type="button"
                          onClick={() => onTogglePurchaseType(row.idx, 'deposit_hold')}
                          className={`rounded py-1.5 text-xs font-medium transition-colors ${
                            row.purchaseType === 'deposit_hold'
                              ? 'bg-white text-black'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          10% Deposit Hold
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className="border-t border-white/10 pt-4">
                    <p className="mb-2 text-xs font-medium text-zinc-300">Pickup or Delivery</p>
                    <div className="space-y-2">
                      {(
                        [
                          { id: 'pickup_agbor', label: 'Pickup — Agbor HQ (Free)', sub: '165 Old Lagos/Asaba Rd., Agbor' },
                          { id: 'pickup_asaba', label: 'Pickup — Asaba Hub (Free)', sub: 'Nnebisi Road Commercial Corridor' },
                          { id: 'delivery_nationwide', label: `Insured Nationwide Delivery (${formatMoney(450000, currency)})`, sub: 'Enclosed carrier dispatch across Nigeria' },
                        ] as { id: FulfillmentOption; label: string; sub: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFulfillment(opt.id)}
                          className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                            fulfillment === opt.id
                              ? 'border-[#2563EB] bg-[#2563EB]/15'
                              : 'border-white/10 bg-[#14171D] hover:border-white/25'
                          }`}
                        >
                          <div className="text-xs font-medium text-white">{opt.label}</div>
                          <div className="text-[11px] text-zinc-400">{opt.sub}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {error && <p className="mt-4 text-xs text-[#EF4444]">{error}</p>}
            </>
          )}

          {step === 'checkout' && intent && (
            <form id="mayor-checkout-form" onSubmit={submitOrder} className="space-y-5">
              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#14171D] px-4 py-3 text-xs">
                <span className="flex items-center gap-2 text-zinc-300">
                  <Lock className="h-3.5 w-3.5 text-[#22C55E]" />
                  {paymentGatewayLabel}
                </span>
                <span className="font-mono font-semibold tabular-nums text-white">
                  {formatMoney(intent.totalNgn, currency)}
                </span>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-semibold text-zinc-200">Buyer Details</p>
                <input
                  required
                  type="text"
                  placeholder="Full legal name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    required
                    type="email"
                    placeholder="Email address"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                  />
                  <input
                    required
                    type="tel"
                    placeholder="Phone number"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                {fulfillment === 'delivery_nationwide' && (
                  <input
                    required
                    type="text"
                    placeholder="Street delivery address & city"
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#15181E] px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                  />
                )}
              </div>

              <div className="space-y-3 border-t border-white/10 pt-4">
                <p className="text-xs font-semibold text-zinc-200">Payment Method</p>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#060608] p-1">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`rounded-md px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                      paymentMethod === 'card'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Debit / Credit Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bank_transfer')}
                    className={`rounded-md px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                      paymentMethod === 'bank_transfer'
                        ? 'bg-[#2563EB] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Bank Transfer
                  </button>
                </div>

                {paymentMethod === 'card' && (
                  <div className="space-y-3 rounded-lg border border-white/10 bg-[#14171D] p-4">
                    <div className="flex items-center gap-2 text-xs text-zinc-400">
                      <CreditCard className="h-4 w-4 text-zinc-300" />
                      <span>Tokenized check — raw card numbers are never stored.</span>
                    </div>
                    <input
                      required
                      type="text"
                      inputMode="numeric"
                      autoComplete="cc-number"
                      placeholder="Card number (e.g. 4242 4242 4242 4242)"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      className="font-mono w-full rounded-lg border border-white/15 bg-[#0A0C0F] px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#2563EB] focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        required
                        type="text"
                        placeholder="MM/YY"
                        maxLength={5}
                        autoComplete="cc-exp"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        className="font-mono rounded-lg border border-white/15 bg-[#0A0C0F] px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#2563EB] focus:outline-none"
                      />
                      <input
                        required
                        type="text"
                        inputMode="numeric"
                        placeholder="CVC"
                        maxLength={4}
                        autoComplete="cc-csc"
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value)}
                        className="font-mono rounded-lg border border-white/15 bg-[#0A0C0F] px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#2563EB] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {paymentMethod === 'bank_transfer' && (
                  <div className="space-y-2 rounded-lg border border-white/10 bg-[#14171D] p-4 text-xs text-zinc-300">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <Building2 className="h-4 w-4 text-[#22C55E]" />
                      Direct Bank Transfer Instructions
                    </div>
                    <p>Bank: <strong className="text-white">{COMPANY_INFO.bankDetails.bankName}</strong></p>
                    <p>Account: <strong className="text-white">{COMPANY_INFO.bankDetails.accountName}</strong></p>
                    <p>Number: <strong className="font-mono text-white">{COMPANY_INFO.bankDetails.accountNumber}</strong></p>
                    <p>
                      Reference Code:{' '}
                      <strong className="font-mono text-[#3B82F6]">{intent.bankTransferCode}</strong>
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      Include the reference code on your transfer narration. Your unit is locked immediately pending bank confirmation.
                    </p>
                  </div>
                )}
              </div>

              {error && <p className="text-xs text-[#EF4444]">{error}</p>}
            </form>
          )}

          {step === 'receipt' && completedOrder && (
            <div className="space-y-5">
              <div className="rounded-xl border border-[#16A34A]/40 bg-[#16A34A]/10 p-5">
                <div className="flex items-center gap-2 text-base font-semibold text-[#22C55E]">
                  <CheckCircle2 className="h-5 w-5" />
                  Order {completedOrder.reference} Confirmed
                </div>
                <p className="mt-1 text-xs text-zinc-300">
                  Inventory has been deducted in real time across the online storefront and physical dealership branch.
                </p>
              </div>

              <div className="space-y-3 rounded-xl border border-white/10 bg-[#14171D] p-5 text-sm">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <BrandLogo variant="red" size="sm" />
                  <span className="font-mono text-xs text-zinc-400">{completedOrder.reference}</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-zinc-400">Customer</p>
                    <p className="mt-0.5 font-medium text-white">{completedOrder.customerName}</p>
                    <p className="text-zinc-400">{completedOrder.customerPhone}</p>
                  </div>
                  <div>
                    <p className="text-zinc-400">Payment</p>
                    <p className="mt-0.5 font-medium text-white">{completedOrder.paymentStatus}</p>
                    <p className="text-zinc-400">
                      {completedOrder.maskedCardLast4
                        ? `${completedOrder.cardBrand} •••• ${completedOrder.maskedCardLast4}`
                        : completedOrder.bankTransferCode
                          ? `Ref ${completedOrder.bankTransferCode}`
                          : completedOrder.paymentProvider}
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-white/10 border-t border-white/10 pt-3">
                  {completedOrder.items.map((item) => (
                    <div key={`${item.vehicleId}-${item.vin}`} className="flex justify-between py-2 text-xs">
                      <div>
                        <p className="font-medium text-white">{item.vehicleTitle}</p>
                        <p className="text-zinc-400">
                          {item.purchaseType === 'deposit_hold' ? '10% Deposit Hold' : 'Full Purchase'} · {getLocationName(item.sourceLocationId)}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-white">
                        {formatMoney(item.amountChargedNgn, currency)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-between border-t border-white/10 pt-3 text-sm font-semibold">
                  <span>Total Charged</span>
                  <span className="font-mono tabular-nums text-white">
                    {formatMoney(completedOrder.totalChargedNgn, currency)}
                  </span>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/5"
                >
                  <Printer className="h-4 w-4" />
                  Print Receipt
                </button>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="flex-1 rounded-lg bg-[#DC2626] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B91C1C]"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {step === 'cart' && enrichedCart.length > 0 && (
          <div className="border-t border-white/10 bg-[#0A0C0F] px-6 py-5">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-zinc-400">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums text-zinc-200">
                  {formatMoney(subtotalNgn, currency)}
                </span>
              </div>
              {feesNgn > 0 && (
                <div className="flex justify-between text-zinc-400">
                  <span>Docs & Fulfillment</span>
                  <span className="font-mono tabular-nums text-zinc-200">
                    {formatMoney(feesNgn, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-semibold text-white">
                <span>Total Due Today</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(totalNgn, currency)}
                </span>
              </div>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={proceedToCheckout}
              className="mt-4 w-full rounded-lg bg-[#DC2626] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60"
            >
              {loading ? 'Locking Live Quote...' : 'Proceed to Secure Checkout'}
            </button>
          </div>
        )}

        {step === 'checkout' && intent && (
          <div className="flex gap-3 border-t border-white/10 bg-[#0A0C0F] px-6 py-4">
            <button
              type="button"
              onClick={() => setStep('cart')}
              className="rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-zinc-300 hover:text-white"
            >
              Back
            </button>
            <button
              type="submit"
              form="mayor-checkout-form"
              disabled={loading}
              className="flex-1 rounded-lg bg-[#16A34A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#15803D] disabled:opacity-60"
            >
              {loading
                ? 'Verifying & Deducting Stock...'
                : paymentMethod === 'bank_transfer'
                  ? 'Confirm Reservation & Lock Stock'
                  : `Pay ${formatMoney(intent.totalNgn, currency)} Securely`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
