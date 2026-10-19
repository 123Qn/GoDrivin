export type GpsPoint = { latitude: number; longitude: number };
export const HOTEL_RADII = [1, 5, 10, 25] as const;
export type HotelRadius = (typeof HOTEL_RADII)[number];
export const DEFAULT_HOTEL_RADIUS: HotelRadius = 5;

// The SDK uses a LatLng object; accept common Location wrapper shapes too.
// A missing or malformed GPS fix must NEVER silently become the tour's first POI.
export function pointFromNavigationEvent(event: unknown): GpsPoint | null {
  const wrapper = event as { location?: unknown } | null;
  const location = (wrapper?.location ?? event) as
    | { lat?: number; lng?: number; latitude?: number; longitude?: number;
        coords?: { latitude?: number; longitude?: number } }
    | null;
  if (!location) return null;
  const latitude = Number(location.lat ?? location.latitude ?? location.coords?.latitude);
  const longitude = Number(location.lng ?? location.longitude ?? location.coords?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return { latitude, longitude };
}

export function distanceKm(a: GpsPoint, b: GpsPoint): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dlat = radians(b.latitude - a.latitude);
  const dlng = radians(b.longitude - a.longitude);
  const h = Math.sin(dlat / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dlng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(Math.min(1, h)), Math.sqrt(Math.max(0, 1 - h)));
}

export function withinHotelRadius<T extends GpsPoint>(
  hotels: T[], user: GpsPoint | null, radius: HotelRadius, enabled: boolean,
): T[] {
  if (!enabled || !user) return [];
  return hotels.filter((hotel) => distanceKm(user, hotel) <= radius)
    .sort((a, b) => distanceKm(user, a) - distanceKm(user, b));
}
