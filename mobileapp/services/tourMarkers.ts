import { Platform } from 'react-native';
import type { MapViewController } from '@googlemaps/react-native-navigation-sdk';
import type { HotelMapItem } from './hotelApi';
import type { DbActivity } from './activityApi';
import type { BookedHotelState } from './bookedHotels';

// Avoid dozens of identical native image warnings when a stale APK lacks the renderer.
const warnedMarkerKinds = new Set<string>();

export type TourPin = {
  id: string;
  position: { lat: number; lng: number };
  title: string;
  snippet: string;
  imgPath?: string;
  anchor: { u: number; v: number };
};

function amountLabel(price: number | string | null, currency: string | null): string {
  if (price == null || !Number.isFinite(Number(price))) return 'Price unavailable';
  return `${currency || 'AUD'} ${Number(price).toFixed(0)}`;
}

/** Shared ID and visual signature let React update a marker when its price or booking changes. */
export function hotelPin(hotel: HotelMapItem, booked: BookedHotelState): TourPin {
  const mode = booked[String(hotel.code)] ?? 'normal';
  const price = hotel.price == null || !Number.isFinite(Number(hotel.price))
    ? 'NA' : `${hotel.currency || 'AUD'}:${Math.max(0, Math.min(99999, Math.round(Number(hotel.price))))}`;
  const prefix = mode === 'normal' ? 'godrivin-hotel-price' : 'godrivin-hotel-booked';
  return {
    id: `hotel-${hotel.code}`,
    position: { lat: hotel.latitude, lng: hotel.longitude },
    title: hotel.name,
    snippet: `${amountLabel(hotel.price, hotel.currency)}${!hotel.availabilityConfirmed ? ' · Indicative demo price (no confirmed rate)' : ''}${mode === 'normal' ? '' : mode === 'demo' ? ' · Demo booking confirmed' : ' · Booked'} · tap for details`,
    ...(Platform.OS === 'android' ? { imgPath: `${prefix}://${price}` } : {}),
    anchor: { u: 0.5, v: 1 },
  };
}

export function activityPin(activity: DbActivity): TourPin {
  const price = activity.price == null || !Number.isFinite(Number(activity.price))
    ? 'NA' : `AUD:${Math.max(0, Math.min(99999, Math.round(Number(activity.price))))}`;
  return {
    id: `activity-${activity.id}`,
    position: { lat: activity.latitude, lng: activity.longitude },
    title: activity.name,
    snippet: `${amountLabel(activity.price, activity.currency)} · Information only`,
    ...(Platform.OS === 'android' ? { imgPath: `godrivin-activity://${price}` } : {}),
    anchor: { u: 0.5, v: 1 },
  };
}

export function pinSignature(pin: TourPin): string {
  return JSON.stringify([pin.position, pin.title, pin.snippet, pin.imgPath]);
}

/** Reconcile markers without clearing road polylines or curated-tour markers. */
export async function syncTourPins(
  controller: MapViewController, pins: TourPin[], drawn: Map<string, string>
): Promise<void> {
  const wanted = new Map(pins.map(pin => [pin.id, pin]));
  for (const id of [...drawn.keys()]) {
    if (!wanted.has(id)) {
      await controller.removeMarker(id);
      drawn.delete(id);
    }
  }
  for (const pin of pins) {
    const signature = pinSignature(pin);
    if (drawn.get(pin.id) === signature) continue;
    if (drawn.has(pin.id)) {
      await controller.removeMarker(pin.id);
      drawn.delete(pin.id);
    }
    try {
      await controller.addMarker(pin);
    } catch (error) {
      // Preserve tappability if a running APK does not include the native bitmap renderer.
      // Log once per icon type, not once for every nearby hotel/activity.
      const markerKind = pin.imgPath?.split('://', 1)[0] || 'default-marker';
      if (!warnedMarkerKinds.has(markerKind)) {
        warnedMarkerKinds.add(markerKind);
        console.warn(
          `Custom ${markerKind} bitmap unavailable. Verify the Android SDK patch and ` +
          'rebuild the native app (a Metro reload is insufficient).', error,
        );
      }
      const { imgPath: _ignored, ...fallback } = pin;
      await controller.addMarker(fallback);
    }
    drawn.set(pin.id, signature);
  }
}
