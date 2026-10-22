/**
 * Identifier consumed by the custom Android Navigation SDK bitmap patch.
 * Real prices from Hotelbeds only; never misrepresent another currency as $.
 */
const DOLLAR_CURRENCIES = new Set(['AUD', 'USD', 'NZD', 'CAD']);

export function buildHotelMarkerImage(
  price: number | null,
  currency: string | null,
  platform: string,
): string | undefined {
  if (platform !== 'android') return undefined;
  if (price == null || !Number.isFinite(price) || price < 0 ||
      !DOLLAR_CURRENCIES.has((currency ?? '').toUpperCase())) {
    return 'godrivin-hotel-price://NA';
  }
  return `godrivin-hotel-price://${currency!.toUpperCase()}:${Math.min(99999, Math.round(price))}`;
}
