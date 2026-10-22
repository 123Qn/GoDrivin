/**
 * Identifier consumed by the custom Android Navigation SDK bitmap patch.
 * Real prices from Hotelbeds only; never misrepresent another currency as $.
 */
const DOLLAR_CURRENCIES = new Set(['AUD', 'USD', 'NZD', 'CAD']);

export function buildHotelMarkerImage(
  price: number | string | null,
  currency: string | null,
  platform: string,
): string | undefined {
  if (platform !== 'android') return undefined;
  const amount = price == null || String(price).trim() === '' ? NaN : Number(price);
  if (!Number.isFinite(amount) || amount < 0 ||
      !DOLLAR_CURRENCIES.has((currency ?? '').toUpperCase())) {
    return 'godrivin-hotel-price://NA';
  }
  return `godrivin-hotel-price://${currency!.toUpperCase()}:${Math.min(99999, Math.round(amount))}`;
}
