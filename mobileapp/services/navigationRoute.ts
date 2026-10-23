/** Validation and route construction independent of the native SDK. */
export type TourStop = {
  name: string;
  latitude: number;
  longitude: number;
};

export function poiLabelImagePath(name: string, zoomLevel = 12): string {
  const zoom = Number.isFinite(zoomLevel) ? Math.round(zoomLevel) : 12;
  return `godrivin-poi-label://${zoom}/${encodeURIComponent(name)}`;
}

export function parseTourStops(raw?: string): TourStop[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.map((value): TourStop => {
      const item = value && typeof value === 'object'
        ? value as Record<string, unknown> : {};
      return {
        name: String(item.name ?? '').trim(),
        latitude: Number(item.latitude),
        longitude: Number(item.longitude),
      };
    }).filter((point) => point.name.length > 0 &&
      Number.isFinite(point.latitude) && Number.isFinite(point.longitude) &&
      Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180);
  } catch {
    return [];
  }
}

/** Stopovers trigger arrival callbacks; pass-through points do not. */
export function makeTourWaypoints(points: TourStop[]) {
  return points.map(({ name, latitude, longitude }) => ({
    title: name,
    vehicleStopover: true,
    position: { lat: latitude, lng: longitude },
  }));
}
