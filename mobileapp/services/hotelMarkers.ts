import { Platform } from 'react-native';
import { buildHotelMarkerImage } from './hotelMarkerFormat';
import type { HotelMapItem } from './hotelApi';

/** Shared marker naming/formatting for overview and live navigation. */
export function hotelMarkerId(hotelCode: string): string {
  return `hotel-${hotelCode}`;
}

/** Android has a compact custom bitmap renderer; iOS still uses default SDK pins. */
export function hotelMarkerImage(
  price: number | null,
  currency: string | null,
  platform: string = Platform.OS,
): string | undefined {
  return buildHotelMarkerImage(price, currency, platform);
}

export function hotelPriceDescription(hotel: HotelMapItem): string {
  if (hotel.price == null || !Number.isFinite(Number(hotel.price))) return 'Rate not confirmed';
  return `${hotel.currency ?? 'Currency unknown'} ${Math.round(Number(hotel.price))}`;
}
