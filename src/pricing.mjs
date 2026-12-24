// All amounts and rules are synthetic examples. No I/O, persistence or payment.
const TARIFF = Object.freeze({
  dailyCents: 12000,
  monthlyCents: 240000,
  extraKmCents: 175,
  transferCents: 8500,
  pixDiscountBasisPoints: 300,
});
const DAY_MS = 86400000;
const ALLOWED_FIELDS = new Set([
  'pickup', 'dropoff', 'billingMode', 'extraKm', 'differentReturnLocation', 'paymentMethod',
]);

function parseUtc(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\dZ$/.test(value)) return null;
  const date = Date.parse(value);
  if (!Number.isFinite(date)) return null;
  if (new Date(date).toISOString().replace('.000Z', 'Z') !== value) return null;
  return date;
}

// Nonnegative amounts bounded by request limits: integer arithmetic, half-up cent rounding.
function discountCents(amountCents, basisPoints) {
  return Math.floor((amountCents * basisPoints + 5000) / 10000);
}

export function calculatePricing(input) {
  const fail = code => ({ok: false, code, simulation: true, externalWrite: false});
  if (!input || typeof input !== 'object' || Array.isArray(input)) return fail('INVALID_INPUT');
  if (Object.keys(input).some(key => !ALLOWED_FIELDS.has(key))) return fail('UNKNOWN_FIELD');

  const pickupMs = parseUtc(input.pickup);
  const dropoffMs = parseUtc(input.dropoff);
  if (pickupMs === null || dropoffMs === null || dropoffMs <= pickupMs) return fail('INVALID_PERIOD');
  const elapsedSeconds = (dropoffMs - pickupMs) / 1000;
  const days = Math.ceil((dropoffMs - pickupMs) / DAY_MS);
  if (days > 365) return fail('PERIOD_LIMIT');

  const {billingMode, paymentMethod} = input;
  if (!['daily', 'monthly'].includes(billingMode)) return fail('INVALID_BILLING_MODE');
  if (billingMode === 'monthly' && days < 30) return fail('MONTHLY_MINIMUM');
  if (!['card','pix'].includes(paymentMethod)) return fail('INVALID_PAYMENT_METHOD');
  const extraKm = input.extraKm === undefined ? 0 : input.extraKm;
  const differentReturnLocation = input.differentReturnLocation === undefined ? false : input.differentReturnLocation;
  if (!Number.isSafeInteger(extraKm) || extraKm < 0 || extraKm > 10000) return fail('INVALID_EXTRA_KM');
  if (typeof differentReturnLocation !== 'boolean') return fail('INVALID_TRANSFER');

  const months = billingMode === 'monthly' ? Math.floor(days / 30) : 0;
  const dailyUnits = days - months * 30;
  const lines = [];
  function add(code, quantity, unitCents) {
    if (quantity > 0) lines.push({code, quantity, unitCents, amountCents: quantity * unitCents});
  }
  add('MONTHLY_BLOCK', months, TARIFF.monthlyCents);
  add('DAILY', dailyUnits, TARIFF.dailyCents);
  add('PREPURCHASED_EXTRA_KM', extraKm, TARIFF.extraKmCents);
  add('ONE_WAY_TRANSFER', Number(differentReturnLocation), TARIFF.transferCents);
  const subtotalCents = lines.reduce((sum, line) => sum + line.amountCents, 0);
  const discountBasisPoints = paymentMethod === 'pix' ? TARIFF.pixDiscountBasisPoints : 0;
  const paymentDiscountCents = discountCents(subtotalCents, discountBasisPoints);

  return {
    ok: true,
    receipt: {
      type: 'SIMULATED_QUOTE', currency: 'BRL', tariffVersion: 'fixture-v1',
      period: {pickup: input.pickup, dropoff: input.dropoff, elapsedSeconds, days},
      billingMode, paymentMethod, lines, subtotalCents,
      discountBasisPoints, paymentDiscountCents,
      totalCents: subtotalCents - paymentDiscountCents,
    },
    simulation: true, externalWrite: false, paid: false, reserved: false,
  };
}
